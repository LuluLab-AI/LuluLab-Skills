#!/usr/bin/env node
/** Customer/Dispatcher local store video adapter (LocalStoreVideoPromptV1 -> VideoCreationV1). Node >=20, no dependencies. */
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { LuluLabClient, resolveApiKey, imageMimeType } from './lululab_cli.mjs';
import { assertPlanBudget, quoteTaskBatch, validateBatchResponse } from './credit_batch.mjs';

const SCHEMA = 'lululab.dispatcher.local-store.v1';
const MARKETING_SCENARIO = 'localStorePromotion';
const CREATION_SOURCE = 'local-store';
const imageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const guid = value => typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const terminal = task => ['Succeeded', 'Failed', 'Cancelled'].includes(task?.status);
const record = value => (typeof value === 'string' ? JSON.parse(value) : value);

function apiUrl(value) {
  const parsed = new URL(value);
  if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw Error('Invalid API URL.');
  if (parsed.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) throw Error('API URL must use HTTPS.');
  return parsed.href;
}

function url(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw Error('Media must use HTTPS without credentials.');
  return parsed.href;
}

function validateReferenceImage(mimeType, name = '') {
  if (!imageMimeTypes.has(String(mimeType ?? '').toLowerCase().split(';')[0].trim()) || /\.jfif(?:$|[?#])/i.test(name)) {
    throw Error(`参考图「${name || '未命名图片'}」格式不支持。请转换为 JPG、PNG 或 WebP 后重新上传；不支持 JFIF。`);
  }
}

function normalizeUploadedRef(file, mediaType) {
  if (mediaType === 'image') validateReferenceImage(file?.mimeType, file?.fileName || file?.attributes?.fileName || file?.name || file?.url || file?.location);
  else if (!file?.mimeType?.startsWith(`${mediaType}/`)) throw Error(`Expected uploaded ${mediaType} references.`);
  const expiredAt = file.expiredAt || file.expiresAt;
  if (expiredAt && (!Number.isFinite(Date.parse(expiredAt)) || Date.parse(expiredAt) <= Date.now())) throw Error('Reference media expired.');
  return { url: url(file.location ?? file.url), mimeType: file.mimeType, ...(expiredAt ? { expiredAt } : {}) };
}

function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Configuration object is required.');
  const config = { ...raw, kind: 'video', marketingScenario: MARKETING_SCENARIO, creationSource: CREATION_SOURCE };
  if (!config.productName && typeof config.storeName === 'string') config.productName = config.storeName;
  if (!config.sellingPoints && typeof config.storeHighlight === 'string') config.sellingPoints = config.storeHighlight;
  if (!config.productImages && Array.isArray(config.storeImages)) config.productImages = config.storeImages;
  delete config.storeName;
  delete config.storeHighlight;
  delete config.storeImages;
  return config;
}

export class LocalStoreClient extends LuluLabClient {
  async upload(file, requestedMimeType) {
    const bytes = await readFile(file), mimeType = requestedMimeType ?? imageMimeType(bytes);
    const sourceName = basename(file);
    if (!bytes.length || !mimeType || (!mimeType.startsWith('image/') && !/^audio\/[\w.+-]+$/.test(mimeType))) {
      throw Error('Upload requires an image or an explicit audio MIME type.');
    }
    if (mimeType.startsWith('image/')) validateReferenceImage(mimeType, sourceName);
    if (mimeType.startsWith('image/') && imageMimeType(bytes) !== mimeType) throw Error('Image MIME type does not match its content.');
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
          return {
            id: uploaded.id,
            ...normalizeUploadedRef(uploaded, mimeType.startsWith('audio/') ? 'audio' : 'image'),
            ...(mimeType.startsWith('image/') ? { fileName: sourceName } : {}),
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

async function load(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

async function locked(file, action) {
  await mkdir(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  try { await mkdir(lock); } catch (e) {
    if (e.code === 'EEXIST') throw Error('State locked; verify the old process stopped before removing its lock.');
    throw e;
  }
  try { return await action(); } finally { await rm(lock, { recursive: true }); }
}

async function createTask(state, slot, request, file, client) {
  if (slot.task?.id) return;
  if (slot.submissionUnknown) throw Error('Submission may already exist. Inspect owned task history; do not resubmit.');
  for (const files of [request.input?.referenceImages, request.input?.referenceAudios]) {
    for (const media of files ?? []) {
      const expiry = media.expiredAt || media.expiresAt;
      if (expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) {
        throw Error('Reference expired; no new task was submitted. Preserve the state and existing task IDs.');
      }
    }
  }
  const quote = await client.request('/billing/quotes', { method: 'POST', body: request });
  if (!guid(quote?.id)) throw Error('Quote ID missing.');
  slot.request = request; slot.quoteId = quote.id; slot.submissionUnknown = true;
  await save(file, state);
  const task = await client.request('/tasks', { method: 'POST', body: { ...request, quoteId: quote.id } });
  if (!guid(task?.id)) throw Error('Task ID missing; inspect history before recovery.');
  slot.task = task; slot.submissionUnknown = false;
  await save(file, state);
}

async function requestPlan(rawConfig, baseUrl) {
  const config = normalizeConfig(rawConfig);
  const response = await fetch(new URL('/product-videos/plan', apiUrl(baseUrl)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(config),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!response.ok) throw Error(parsed?.message || `Local store video plan failed (HTTP ${response.status}).`);
  return parsed;
}

async function requestGenerationTasks(plan, planning, baseUrl) {
  const response = await fetch(new URL('/product-videos/generation-tasks', apiUrl(baseUrl)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ plan, planning, creationSource: CREATION_SOURCE }),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!response.ok) throw Error(parsed?.message || `Local store generation task build failed (HTTP ${response.status}).`);
  if (!Array.isArray(parsed?.tasks)) throw Error('Server returned invalid generation tasks.');
  return parsed.tasks.map(({ summary: _summary, ...task }) => task);
}

export async function estimate(config, client, baseUrl = client?.baseUrl) {
  const plan = await requestPlan(config, baseUrl);
  const result = await client.request('/billing/estimates', { method: 'POST', body: { items: plan.estimateItems } });
  if (!Number.isSafeInteger(result?.credits) || result.credits < 0) throw Error('Billing estimate has no valid credit total. Do not submit.');
  return result;
}

export async function submit(config, file, client, baseUrl = client?.baseUrl) {
  const plan = await requestPlan(config, baseUrl);
  const signature = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  return locked(file, async () => {
    let state = await load(file);
    if (state && (state.schema !== SCHEMA || state.signature !== signature)) throw Error('State belongs to another request.');
    state ??= { schema: SCHEMA, signature, plan, planning: {}, generations: [] };
    if (!state.planning.task?.id && !state.planning.submissionUnknown) await assertPlanBudget(client, plan.estimateItems);
    await createTask(state, state.planning, plan.task, file, client);
    return state;
  });
}

export async function advance(file, client, approved = false, baseUrl = client?.baseUrl) {
  return locked(file, async () => {
    const state = await load(file);
    if (state?.schema !== SCHEMA) throw Error('No saved local store state.');
    for (const slot of [state.planning, ...state.generations]) {
      if (slot.submissionUnknown && !slot.task?.id) throw Error('Uncertain submission; inspect history before recovery.');
      if (slot.task?.id && !terminal(slot.task)) { slot.task = await client.task(slot.task.id); await save(file, state); }
    }
    if (approved && state.planning.task?.status === 'Succeeded') {
      const requests = await requestGenerationTasks(state.plan, state.planning.task, baseUrl);
      const missing = requests.map((request, index) => ({ request, index })).filter(({ index }) => !state.generations[index]?.task?.id);
      if (missing.length) {
        for (const { request } of missing) {
          for (const media of [...(request.input.referenceImages ?? []), ...(request.input.referenceAudios ?? [])]) {
            const expiry = media.expiredAt || media.expiresAt;
            if (expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) {
              throw Error('Reference expired; no new task was submitted.');
            }
          }
        }
        const quoted = await quoteTaskBatch(client, missing.map(item => item.request));
        missing.forEach(({ request, index }, offset) => {
          state.generations[index] = { request, quoteId: quoted[offset].quoteId, submissionUnknown: true };
        });
        await save(file, state);
        const tasks = validateBatchResponse(await client.request('/tasks/batch', { method: 'POST', body: quoted }), missing.length);
        missing.forEach(({ index }, offset) => { state.generations[index].task = tasks[offset]; state.generations[index].submissionUnknown = false; });
        await save(file, state);
      }
    }
    return state;
  });
}

async function fetchCapabilities(baseUrl) {
  const response = await fetch(new URL('/models/video/product-ads', apiUrl(baseUrl)), {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(`Model capabilities unavailable (HTTP ${response.status}).`);
  return response.json();
}

export async function main(args = process.argv.slice(2)) {
  if (!args.length || args.includes('--help')) {
    process.stdout.write('Dispatcher local store: models; upload --file PATH --output asset.json [--mime-type audio/mpeg]; plan --config request.json; estimate --config request.json; submit --config request.json --state state.json --generation-approved; advance --state state.json --generation-approved; poll --state state.json; download --state state.json --output DIR\n');
    return;
  }
  const command = args[0];
  const allowed = {
    models: [], upload: ['--file', '--output', '--mime-type'], plan: ['--config'], estimate: ['--config'],
    submit: ['--config', '--state', '--generation-approved'], advance: ['--state', '--generation-approved'],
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
  if (['submit', 'advance'].includes(command) && !flags['--generation-approved']) throw Error('Existing user authorization is required.');
  const config = ['plan', 'estimate', 'submit'].includes(command) ? JSON.parse(await readFile(path('--config'), 'utf8')) : null;
  const baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai';
  if (command === 'models' || command === 'plan') {
    const result = command === 'models' ? await fetchCapabilities(baseUrl) : await requestPlan(config, baseUrl);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return;
  }
  const stateFile = ['submit', 'advance', 'poll', 'download'].includes(command) ? path('--state') : null;
  const output = ['upload', 'download'].includes(command) ? path('--output') : null;
  const source = command === 'upload' ? path('--file') : null;
  const client = new LocalStoreClient({ apiKey: await resolveApiKey(), baseUrl });
  let state;
  if (command === 'estimate') state = await estimate(config, client, baseUrl);
  else if (command === 'upload') { const asset = await client.upload(source, flags['--mime-type']); await save(output, asset); state = asset; }
  else if (command === 'submit') state = await submit(config, stateFile, client, baseUrl);
  else if (command === 'advance' || command === 'poll') state = await advance(stateFile, client, command === 'advance', baseUrl);
  else {
    state = await locked(stateFile, async () => {
      const s = await load(stateFile);
      if (s?.schema !== SCHEMA) throw Error('No saved local store state.');
      await mkdir(output, { recursive: true });
      for (const [index, slot] of s.generations.entries()) {
        if (slot.task?.status !== 'Succeeded') continue;
        const payload = record(slot.task.output);
        const result = payload?.video;
        const address = url(typeof result === 'string' ? result : result?.url);
        const response = await client.fetch(address, { redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!response.ok) throw Error(`Download HTTP ${response.status}.`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length) throw Error('Empty output.');
        slot.file = resolve(output, `video_${String(index + 1).padStart(2, '0')}.mp4`);
        await writeFile(slot.file, bytes);
        await save(stateFile, s);
      }
      return s;
    });
  }
  process.stdout.write(JSON.stringify(state, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
}
