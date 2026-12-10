#!/usr/bin/env node
/** Customer/Dispatcher image generation adapter (ImageGenV2). Node >=20, no dependencies. */
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { LuluLabClient, resolveApiKey, imageMimeType } from './lululab_cli.mjs';
import { parseCreditCents, assertAvailableCredits, quoteTaskBatch, validateBatchResponse } from './credit_batch.mjs';

const SCHEMA = 'lululab.dispatcher.image.v1';
const WORKFLOW_ID = 'ImageGenV2';
const SUPPORTED_MODELS = new Set(['gpt-image-2-5-sunburst', 'gpt-image-2-5-flare']);
const SUPPORTED_RESOLUTIONS = new Set(['1K', '2K', '4K']);
const SUPPORTED_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '2:1', '1:2', '21:9', '9:21']);
const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const guid = value => typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const terminal = task => ['Succeeded', 'Failed', 'Cancelled'].includes(task?.status);
const record = value => (typeof value === 'string' ? JSON.parse(value) : value);

function url(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw Error('Media must use HTTPS without credentials.');
  return parsed.href;
}

function validateImage(mimeType, name = '') {
  if (!IMAGE_MIMES.has(String(mimeType ?? '').toLowerCase().split(';')[0].trim()) || /\.jfif(?:$|[?#])/i.test(name)) {
    throw Error(`参考图「${name || '未命名图片'}」格式不支持。请转换为 JPG、PNG 或 WebP 后重新上传；不支持 JFIF。`);
  }
}

function buildForms(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Configuration object is required.');
  const prompt = String(raw.prompt ?? '').trim();
  if (!prompt || prompt.length > 10000) throw Error('prompt is required (1–10000 characters).');
  const model = raw.model ?? 'gpt-image-2-5-sunburst';
  const resolution = raw.resolution ?? '1K';
  const aspectRatio = raw.aspectRatio ?? '1:1';
  const count = raw.count ?? 1;
  if (!SUPPORTED_MODELS.has(model)) throw Error('Unsupported image model.');
  if (!SUPPORTED_RESOLUTIONS.has(resolution)) throw Error('Unsupported resolution (1K, 2K, 4K).');
  if (!SUPPORTED_RATIOS.has(aspectRatio)) throw Error('Unsupported aspectRatio.');
  if (!Number.isInteger(count) || count < 1 || count > 10) throw Error('count must be an integer from 1 to 10.');
  const referenceImages = (raw.referenceImages ?? []).map(file => {
    validateImage(file?.mimeType, file?.fileName || file?.name || file?.url || file?.location);
    const expiredAt = file.expiredAt || file.expiresAt;
    if (expiredAt && (!Number.isFinite(Date.parse(expiredAt)) || Date.parse(expiredAt) <= Date.now())) throw Error('Reference image expired.');
    return { url: url(file.location ?? file.url), mimeType: file.mimeType, ...(expiredAt ? { expiredAt } : {}) };
  });
  const form = {
    workflowId: WORKFLOW_ID,
    input: { model, prompt, resolution, aspectRatio, referenceImages },
    attributes: { saveGeneratedAssets: true, creationSource: 'api' },
  };
  const forms = Array.from({ length: count }, () => structuredClone(form));
  const estimateItems = [{ workflowId: WORKFLOW_ID, input: { model, resolution, imageCount: count } }];
  return { config: { prompt, model, resolution, aspectRatio, count, referenceImages }, forms, estimateItems };
}

export class ImageGenClient extends LuluLabClient {
  async upload(file) {
    const bytes = await readFile(file), mimeType = imageMimeType(bytes);
    const sourceName = basename(file);
    if (!bytes.length || !mimeType) throw Error('Upload requires a JPG, PNG, or WebP image.');
    validateImage(mimeType, sourceName);
    const ticket = await this.request('/uploads', { method: 'POST' });
    if (!guid(ticket.id)) throw Error('Upload ticket ID missing.');
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mimeType }), sourceName);
    const response = await this.fetch(url(ticket.presignedUrl), {
      method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw Error(`Upload HTTP ${response.status}.`);
    for (let attempt = 0; attempt < 20; attempt++) {
      for (let page = 1; page <= 10; page++) {
        const result = await this.request(`/files?page=${page}&pageSize=100`);
        if (!Array.isArray(result.items)) throw Error('Asset library returned invalid file data.');
        const uploaded = result.items.find(item => item.id === ticket.id);
        if ((uploaded?.location || uploaded?.url) && Number(uploaded.size) === bytes.length) {
          const expiredAt = uploaded.expiredAt || uploaded.expiresAt;
          return {
            id: uploaded.id,
            url: url(uploaded.location ?? uploaded.url),
            mimeType: uploaded.mimeType,
            fileName: sourceName,
            ...(expiredAt ? { expiredAt } : {}),
          };
        }
        if (uploaded || page * 100 >= result.total) break;
      }
      await new Promise(done => setTimeout(done, 500));
    }
    throw Error('Uploaded file was not confirmed by the asset library.');
  }
}

async function save(file, state) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  await rename(tmp, file);
}
async function load(file) { try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
async function locked(file, action) {
  await mkdir(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  try { await mkdir(lock); } catch (e) { if (e.code === 'EEXIST') throw Error('State locked; verify the old process stopped before removing its lock.'); throw e; }
  try { return await action(); } finally { await rm(lock, { recursive: true }); }
}

export async function main(args = process.argv.slice(2)) {
  if (!args.length || args.includes('--help')) {
    process.stdout.write('Dispatcher image generation: upload --file PATH --output asset.json; estimate --config request.json; submit --config request.json --state state.json --generation-approved; poll --state state.json; download --state state.json --output DIR\n');
    return;
  }
  const command = args[0];
  const allowed = {
    upload: ['--file', '--output'], estimate: ['--config'],
    submit: ['--config', '--state', '--generation-approved'],
    poll: ['--state'], download: ['--state', '--output'],
  };
  if (!allowed[command]) throw Error('Unknown command.');
  const flags = {};
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (!allowed[command].includes(flag) || Object.hasOwn(flags, flag)) throw Error('Unknown or repeated flag.');
    if (flag === '--generation-approved') flags[flag] = true;
    else { if (!args[i + 1] || args[i + 1].startsWith('--')) throw Error('Missing flag value.'); flags[flag] = args[++i]; }
  }
  const path = name => { if (!flags[name]) throw Error(`Missing ${name}.`); return resolve(flags[name]); };
  if (command === 'submit' && !flags['--generation-approved']) throw Error('Existing user authorization is required.');
  const baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai';
  const client = new ImageGenClient({ apiKey: await resolveApiKey(), baseUrl });

  if (command === 'upload') {
    const asset = await client.upload(path('--file'));
    await save(path('--output'), asset);
    process.stdout.write(JSON.stringify(asset, null, 2) + '\n');
    return;
  }
  if (command === 'estimate') {
    const { estimateItems } = buildForms(JSON.parse(await readFile(path('--config'), 'utf8')));
    const result = await client.request('/billing/estimates', { method: 'POST', body: { items: estimateItems } });
    if (parseCreditCents(result?.credits) === null) throw Error('Billing estimate has no valid credit total.');
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return;
  }
  const stateFile = path('--state');
  let state;
  if (command === 'submit') {
    const { config, forms, estimateItems } = buildForms(JSON.parse(await readFile(path('--config'), 'utf8')));
    const signature = createHash('sha256').update(JSON.stringify(forms)).digest('hex');
    state = await locked(stateFile, async () => {
      let current = await load(stateFile);
      if (current && (current.schema !== SCHEMA || current.signature !== signature)) throw Error('State belongs to another request.');
      current ??= { schema: SCHEMA, signature, config, generations: [] };
      if (current.generations.some(slot => slot?.submissionUnknown && !slot.task?.id)) throw Error('Uncertain submission; inspect history before recovery.');
      if (!current.generations.length) {
        const est = await client.request('/billing/estimates', { method: 'POST', body: { items: estimateItems } });
        await assertAvailableCredits(client, est.credits);
        const quoted = await quoteTaskBatch(client, forms);
        current.generations = forms.map((request, index) => ({ request, quoteId: quoted[index].quoteId, submissionUnknown: true }));
        await save(stateFile, current);
        const tasks = validateBatchResponse(await client.request('/tasks/batch', { method: 'POST', body: quoted }), forms.length);
        tasks.forEach((task, index) => { current.generations[index].task = task; current.generations[index].submissionUnknown = false; });
        await save(stateFile, current);
      }
      return current;
    });
  } else if (command === 'poll') {
    state = await locked(stateFile, async () => {
      const current = await load(stateFile);
      if (current?.schema !== SCHEMA) throw Error('No saved image generation state.');
      for (const slot of current.generations) {
        if (slot.submissionUnknown && !slot.task?.id) throw Error('Uncertain submission; inspect history before recovery.');
        if (slot.task?.id && !terminal(slot.task)) { slot.task = await client.task(slot.task.id); await save(stateFile, current); }
      }
      return current;
    });
  } else {
    const outDir = path('--output');
    state = await locked(stateFile, async () => {
      const current = await load(stateFile);
      if (current?.schema !== SCHEMA) throw Error('No saved image generation state.');
      await mkdir(outDir, { recursive: true });
      for (const [index, slot] of current.generations.entries()) {
        if (slot.task?.status !== 'Succeeded') continue;
        const payload = record(slot.task.output);
        const result = payload?.image ?? payload?.images?.[0];
        const address = url(typeof result === 'string' ? result : result?.url);
        const response = await client.fetch(address, { redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!response.ok) throw Error(`Download HTTP ${response.status}.`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length) throw Error('Empty output.');
        const mime = response.headers.get('content-type')?.split(';')[0];
        const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mime] ?? 'png';
        slot.file = resolve(outDir, `image_${String(index + 1).padStart(2, '0')}.${ext}`);
        await writeFile(slot.file, bytes);
        await save(stateFile, current);
      }
      return current;
    });
  }
  process.stdout.write(JSON.stringify(state, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
}
