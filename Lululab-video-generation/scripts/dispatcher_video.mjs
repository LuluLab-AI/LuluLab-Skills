#!/usr/bin/env node
/** Customer/Dispatcher video generation adapter (VideoGenV2). Node >=20, no dependencies. */
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lookupRouteSelection } from './video_routes.mjs';
import { createHash } from 'node:crypto';
import { LuluLabClient, resolveApiKey, imageMimeType } from './lululab_cli.mjs';
import { parseCreditCents, assertAvailableCredits, quoteTaskBatch, validateBatchResponse } from './credit_batch.mjs';

const SCHEMA = 'lululab.dispatcher.video.v1';
const WORKFLOW_ID = 'VideoGenV2';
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

function normalizeRefs(files, mediaType) {
  if (files == null) return [];
  if (!Array.isArray(files)) throw Error(`${mediaType} references must be an array.`);
  return files.map(file => {
    if (mediaType === 'image') validateImage(file?.mimeType, file?.fileName || file?.name || file?.url || file?.location);
    else if (!file?.mimeType?.startsWith(`${mediaType}/`)) throw Error(`Expected uploaded ${mediaType} references.`);
    const expiredAt = file.expiredAt || file.expiresAt;
    if (expiredAt && (!Number.isFinite(Date.parse(expiredAt)) || Date.parse(expiredAt) <= Date.now())) throw Error('Reference media expired.');
    return { url: url(file.location ?? file.url), mimeType: file.mimeType, ...(expiredAt ? { expiredAt } : {}) };
  });
}

const modelDurations = new Map([
  ['seedance-2', [4, 15]], ['seedance-2-fast', [4, 15]], ['seedance-2-mini', [4, 15]],
  ['minimax-h3', [4, 15]], ['seedance-2-5', [4, 30]], ['seedance-2-5-flash', [4, 30]],
  ['magi-2', [4, 30]], ['wan-3', [2, 30]], ['happywan', [2, 45]],
  ['happywan-prime', [2, 45]], ['google-veo', [8, 8]], ['google-omni', [4, 10]],
  ['grok-imagine-1-5-preview', [1, 15]], ['happyhorse-1-1', [3, 15]],
  ['muse-video-20s', [20, 20]], ['muse-video-40s', [40, 40]],
]);

async function buildForms(raw, client, includeSummary = false) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Configuration object is required.');
  const prompt = String(raw.prompt ?? '').trim();
  if (!prompt || prompt.length > 10000) throw Error('prompt is required (1–10000 characters).');
  const model = String(raw.model ?? 'seedance-2-fast').trim();
  const resolution = String(raw.resolution ?? '720p').trim();
  const aspectRatio = String(raw.aspectRatio ?? '9:16').trim();
  const [min, max] = modelDurations.get(model) ?? [1, 60];
  const allowedDurations = model === 'google-omni' ? [4, 6, 8, 10] : null;
  const duration = raw.duration ?? (allowedDurations?.[0] ?? Math.min(max, Math.max(min, 5)));
  const generateAudio = raw.generateAudio ?? true;
  const count = raw.count ?? 1;
  if (!Number.isInteger(duration) || duration < min || duration > max || (allowedDurations && !allowedDurations.includes(duration))) {
    throw Error(`Invalid duration for ${model}. Allowed seconds: ${allowedDurations?.join(', ') ?? (min === max ? min : `${min}–${max}`)}.`);
  }
  if (typeof generateAudio !== 'boolean') throw Error('generateAudio must be boolean.');
  if (!Number.isInteger(count) || count < 1 || count > 10) throw Error('count must be an integer from 1 to 10.');
  const referenceImages = normalizeRefs(raw.referenceImages, 'image');
  const referenceVideos = normalizeRefs(raw.referenceVideos, 'video');
  const referenceAudios = normalizeRefs(raw.referenceAudios, 'audio');
  const referenceVideoDuration = raw.referenceVideoDuration;
  const hasVideoRef = referenceVideos.length > 0;
  const videoReferenceInput = hasVideoRef ? {
    referenceVideos, ...(referenceVideoDuration != null ? { referenceVideoDuration } : {}),
  } : {};
  const { routeConfig, routeSummary } = await lookupRouteSelection(client.base, {
    model, resolution, hasVideoRef, fetchImpl: client.fetch, includeSummary, duration, count,
  }, raw.routeConfig);
  const routeInput = routeConfig ? { routeConfig } : {};
  const input = {
    taskType: raw.taskType ?? 'reference',
    model,
    prompt,
    resolution,
    aspectRatio,
    duration,
    generateAudio,
    referenceImages,
    ...videoReferenceInput,
    ...(raw.taskType === 'frames' && raw.firstFrame != null ? { firstFrame: raw.firstFrame } : {}),
    ...(raw.taskType === 'frames' && raw.lastFrame != null ? { lastFrame: raw.lastFrame } : {}),
    ...(referenceAudios.length ? { referenceAudios } : {}),
  };
  const form = {
    workflowId: WORKFLOW_ID,
    input,
    attributes: { saveGeneratedAssets: true, creationSource: 'api' },
  };
  const signedForm = raw.routeConfig === undefined ? form : { ...form, input: { ...input, ...routeInput } };
  const signature = createHash('sha256').update(JSON.stringify(Array(count).fill(signedForm))).digest('hex');
  Object.assign(input, routeInput);
  const forms = Array.from({ length: count }, () => structuredClone(form));
  const estimateItems = [{
    workflowId: WORKFLOW_ID, input: { model, resolution, aspectRatio, duration, videoCount: count, ...videoReferenceInput, ...routeInput },
  }];
  return { config: { ...input, count }, forms, estimateItems, routeSummary, signature };
}

export class VideoGenClient extends LuluLabClient {
  async upload(file, requestedMimeType) {
    const bytes = await readFile(file), mimeType = requestedMimeType ?? imageMimeType(bytes);
    const sourceName = basename(file);
    if (!bytes.length || !mimeType || (!mimeType.startsWith('image/') && !/^(?:audio|video)\/[\w.+-]+$/.test(mimeType))) {
      throw Error('Upload requires an image or an explicit audio/video MIME type.');
    }
    if (mimeType.startsWith('image/')) {
      validateImage(mimeType, sourceName);
      if (imageMimeType(bytes) !== mimeType) throw Error('Image MIME type does not match its content.');
    }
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
    process.stdout.write('Dispatcher video generation: routes --model ID [--resolution 720p] [--has-video-ref]; upload --file PATH --output asset.json [--mime-type video/mp4|audio/mpeg]; estimate --config request.json; submit --config request.json --state state.json --generation-approved; poll --state state.json; download --state state.json --output DIR\n');
    return;
  }
  const command = args[0];
  const allowed = {
    routes: ['--model', '--resolution', '--has-video-ref'],
    upload: ['--file', '--output', '--mime-type'], estimate: ['--config'],
    submit: ['--config', '--state', '--generation-approved'],
    poll: ['--state'], download: ['--state', '--output'],
  };
  if (!allowed[command]) throw Error('Unknown command.');
  const flags = {};
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (!allowed[command].includes(flag) || Object.hasOwn(flags, flag)) throw Error('Unknown or repeated flag.');
    if (flag === '--generation-approved' || flag === '--has-video-ref') flags[flag] = true;
    else { if (!args[i + 1] || args[i + 1].startsWith('--')) throw Error('Missing flag value.'); flags[flag] = args[++i]; }
  }
  const path = name => { if (!flags[name]) throw Error(`Missing ${name}.`); return resolve(flags[name]); };
  if (command === 'submit' && !flags['--generation-approved']) throw Error('Existing user authorization is required.');
  const baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai';
  if (command === 'routes') {
    if (!flags['--model']) throw Error('Missing --model.');
    const { routeSummary } = await lookupRouteSelection(baseUrl, {
      model: flags['--model'], resolution: flags['--resolution'] ?? '720p',
      hasVideoRef: Boolean(flags['--has-video-ref']), includeSummary: true,
    });
    process.stdout.write(JSON.stringify(routeSummary, null, 2) + '\n');
    return;
  }
  const client = new VideoGenClient({ apiKey: await resolveApiKey(), baseUrl });

  if (command === 'upload') {
    const asset = await client.upload(path('--file'), flags['--mime-type']);
    await save(path('--output'), asset);
    process.stdout.write(JSON.stringify(asset, null, 2) + '\n');
    return;
  }
  if (command === 'estimate') {
    const { estimateItems, routeSummary } = await buildForms(JSON.parse(await readFile(path('--config'), 'utf8')), client, true);
    const result = await client.request('/billing/estimates', { method: 'POST', body: { items: estimateItems } });
    if (parseCreditCents(result?.credits) === null) throw Error('Billing estimate has no valid credit total.');
    process.stdout.write(JSON.stringify({ ...result, routeSummary }, null, 2) + '\n');
    return;
  }
  const stateFile = path('--state');
  let state;
  if (command === 'submit') {
    const { config, forms, estimateItems, signature } = await buildForms(JSON.parse(await readFile(path('--config'), 'utf8')), client);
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
      if (current?.schema !== SCHEMA) throw Error('No saved video generation state.');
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
      if (current?.schema !== SCHEMA) throw Error('No saved video generation state.');
      await mkdir(outDir, { recursive: true });
      for (const [index, slot] of current.generations.entries()) {
        if (slot.task?.status !== 'Succeeded') continue;
        const payload = record(slot.task.output);
        const result = payload?.video;
        const address = url(typeof result === 'string' ? result : result?.url);
        const response = await client.fetch(address, { redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!response.ok) throw Error(`Download HTTP ${response.status}.`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length) throw Error('Empty output.');
        slot.file = resolve(outDir, `video_${String(index + 1).padStart(2, '0')}.mp4`);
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
