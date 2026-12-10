#!/usr/bin/env node
/** Customer/Dispatcher commerce adapter. Node >=20, no dependencies. */
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { LuluLabClient, resolveApiKey, imageMimeType } from './lululab_cli.mjs';
import { parseCreditCents, assertPlanBudget, quoteTaskBatch, validateBatchResponse } from './credit_batch.mjs';
import { buildPlan, estimateItems, generationTasks, guid, record, refs, url, validateReferenceImage } from './product_video_workflow.mjs';
import { lookupRouteSelection, resolveRouteSelection } from './video_routes.mjs';
export { buildPlan, estimateItems, generationTasks } from './product_video_workflow.mjs';
const SCHEMA = 'lululab.dispatcher.commerce.v1';
const terminal = task => ['Succeeded', 'Failed', 'Cancelled'].includes(task?.status);
export class CommerceClient extends LuluLabClient {
  async upload(file, requestedMimeType) {
    const bytes = await readFile(file), mimeType = requestedMimeType ?? imageMimeType(bytes);
    const sourceName = basename(file);
    if (!bytes.length || !mimeType || (!mimeType.startsWith('image/') && !/^audio\/[\w.+-]+$/.test(mimeType))) throw Error('Upload requires an image or an explicit audio MIME type.');
    if (mimeType.startsWith('image/')) validateReferenceImage(mimeType, sourceName);
    if (mimeType.startsWith('image/') && imageMimeType(bytes) !== mimeType) throw Error('Image MIME type does not match its content.');
    const ticket = await this.request('/uploads', { method: 'POST' });
    if (!guid(ticket.id)) throw Error('Upload ticket ID missing.');
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mimeType }), sourceName);
    const response = await this.fetch(url(ticket.presignedUrl), { method: 'POST', body: form,
      redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs) });
    if (!response.ok) throw Error(`Upload HTTP ${response.status}.`);
    // Like the browser client, confirm the uploaded file through the owned asset
    // library. The transfer response is not a TemporaryFile contract.
    for (let attempt = 0; attempt < 20; attempt++) {
      for (let page = 1; page <= 10; page++) {
        const result = await this.request(`/files?page=${page}&pageSize=100`);
        if (!Array.isArray(result.items)) throw Error('Asset library returned invalid file data.');
        const file = result.items.find(item => item.id === ticket.id);
        if ((file?.location || file?.url) && Number(file.size) === bytes.length) return { id: file.id, ...refs([file], mimeType.startsWith('audio/') ? 'audio' : 'image')[0], ...(mimeType.startsWith('image/') ? { fileName: sourceName } : {}) };
        if (file || page * 100 >= result.total) break;
      }
      await new Promise(done => setTimeout(done, 500));
    }
    throw Error('Uploaded file was not confirmed by the asset library.');
  }
}

async function save(file, state) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 }); await rename(tmp, file);
}
async function load(file) { try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
async function locked(file, action) {
  await mkdir(dirname(file), { recursive: true }); const lock = `${file}.lock`;
  try { await mkdir(lock); } catch (e) { if (e.code === 'EEXIST') throw Error('State locked; verify the old process stopped before removing its lock.'); throw e; }
  try { return await action(); } finally { await rm(lock, { recursive: true }); }
}
async function createTask(state, slot, request, file, client) {
  if (slot.task?.id) return;
  if (slot.submissionUnknown) throw Error('Submission may already exist. Inspect owned task history; do not resubmit.');
  for (const files of [request.input?.referenceImages, request.input?.referenceAudios]) {
    for (const media of files ?? []) {
      const expiry = media.expiredAt || media.expiresAt;
      if (expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) throw Error('Reference expired; no new task was submitted. Preserve the state and existing task IDs.');
    }
  }
  const quote = await client.request('/billing/quotes', { method: 'POST', body: request });
  if (!guid(quote?.id)) throw Error('Quote ID missing.');
  slot.request = request; slot.quoteId = quote.id; slot.submissionUnknown = true;
  await save(file, state);
  const task = await client.request('/tasks', { method: 'POST', body: { ...request, quoteId: quote.id } });
  if (!guid(task?.id)) throw Error('Task ID missing; inspect history before recovery.');
  slot.task = task; slot.submissionUnknown = false; await save(file, state);
}
async function requestProductVideoPlan(config, baseUrl) {
  const response = await fetch(new URL('/product-videos/plan', url(baseUrl)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(config),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!response.ok) throw Error(parsed?.message || `Product video plan failed (HTTP ${response.status}).`);
  return parsed;
}
async function requestProductVideoGenerationTasks(plan, planning, baseUrl) {
  const response = await fetch(new URL('/product-videos/generation-tasks', url(baseUrl)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ plan, planning, creationSource: 'commerce' }),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!response.ok) throw Error(parsed?.message || `Product video generation task build failed (HTTP ${response.status}).`);
  if (!Array.isArray(parsed?.tasks)) throw Error('Server returned invalid generation tasks.');
  return parsed.tasks.map(({ summary: _summary, ...task }) => task);
}

async function preparePlan(config, client, capabilities, baseUrl, includeSummary, previousPlan) {
  if (config?.kind !== 'video') return { plan: buildPlan(config, capabilities) };
  const { routeConfig: explicit, ...request } = config;
  // Reuse the saved selection when resuming an automatically routed request.
  const selection = explicit === undefined && previousPlan
    ? previousPlan.config.routeConfig ?? null
    : explicit;
  let routeConfig, routeSummary;
  if (selection === undefined || includeSummary) {
    const catalog = capabilities ?? JSON.parse(await readFile(new URL('../capabilities.json', import.meta.url), 'utf8'));
    const defaults = catalog.defaults;
    const requestedModel = config.model || defaults.model;
    const model = Object.hasOwn(catalog.aliases, requestedModel) ? catalog.aliases[requestedModel] : requestedModel;
    const resolutions = catalog.models.find(item => item.id === model)?.resolutions ?? [];
    const defaultResolution = resolutions.includes(defaults.resolution) ? defaults.resolution : resolutions[0];
    ({ routeConfig, routeSummary } = await lookupRouteSelection(baseUrl ?? client?.base, {
      model, resolution: config.resolution || defaultResolution || defaults.resolution,
      fetchImpl: client?.fetch, includeSummary, duration: config.duration ?? defaults.duration, count: config.count ?? 1,
    }, selection));
  } else {
    ({ routeConfig } = resolveRouteSelection([], selection));
  }
  if (routeConfig) request.routeConfig = routeConfig;
  const plan = baseUrl ? await requestProductVideoPlan(request, baseUrl) : buildPlan(request, capabilities);
  return { plan, routeSummary };
}

export async function submit(config, file, client, capabilities, baseUrl = client?.baseUrl) {
  return locked(file, async () => {
    let state = await load(file);
    if (state && state.schema !== SCHEMA) throw Error('State belongs to another request or legacy task.');
    const { plan } = await preparePlan(config, client, capabilities, baseUrl, false, state?.plan);
    const signature = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
    if (state && state.signature !== signature) throw Error('State belongs to another request or legacy task.');
    state ??= { schema: SCHEMA, signature, plan, planning: {}, generations: [] };
    const items = Array.isArray(plan.estimateItems) ? plan.estimateItems : estimateItems(plan);
    if (!state.planning.task?.id && !state.planning.submissionUnknown) await assertPlanBudget(client, items);
    await createTask(state, state.planning, plan.task, file, client); return state;
  });
}
export async function advance(file, client, approved = false, baseUrl = client?.baseUrl) {
  return locked(file, async () => {
    const state = await load(file);
    if (state?.schema !== SCHEMA) throw Error('No saved commerce state.');
    for (const slot of [state.planning, ...state.generations]) {
      if (slot.submissionUnknown && !slot.task?.id) throw Error('Uncertain submission; inspect history before recovery.');
      if (slot.task?.id && !terminal(slot.task)) { slot.task = await client.task(slot.task.id); await save(file, state); }
    }
    if (approved && state.planning.task?.status === 'Succeeded') {
      const requests = state.plan?.config?.kind === 'video' && baseUrl
        ? await requestProductVideoGenerationTasks(state.plan, state.planning.task, baseUrl)
        : generationTasks(state.plan, state.planning.task);
      const missing = requests.map((request, index) => ({ request, index })).filter(({ index }) => !state.generations[index]?.task?.id);
      if (missing.length) {
        for (const { request } of missing) {
          for (const media of [...(request.input.referenceImages ?? []), ...(request.input.referenceAudios ?? [])]) {
            const expiry = media.expiredAt || media.expiresAt;
            if (expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) throw Error('Reference expired; no new task was submitted.');
          }
        }
        const quoted = await quoteTaskBatch(client, missing.map(item => item.request));
        missing.forEach(({ request, index }, offset) => {
          state.generations[index] = { request, quoteId: quoted[offset].quoteId, submissionUnknown: true };
        });
        await save(file, state); // Checkpoint all members before the one paid POST.
        const tasks = validateBatchResponse(await client.request('/tasks/batch', { method: 'POST', body: quoted }), missing.length);
        missing.forEach(({ index }, offset) => { state.generations[index].task = tasks[offset]; state.generations[index].submissionUnknown = false; });
        await save(file, state);
      }
    }
    return state;
  });
}
export async function estimate(config, client, capabilities, baseUrl = client?.baseUrl) {
  const { plan, routeSummary } = await preparePlan(config, client, capabilities, baseUrl, true);
  const items = Array.isArray(plan.estimateItems) ? plan.estimateItems : estimateItems(plan);
  const result = await client.request('/billing/estimates', { method: 'POST', body: { items } });
  if (parseCreditCents(result?.credits) === null) throw Error('Billing estimate has no valid credit total. Do not submit.');
  return { ...result, ...(routeSummary ? { routeSummary } : {}) };
}

async function fetchCapabilities(baseUrl) {
  const response = await fetch(new URL('/models/video/product-ads', url(baseUrl)), {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(`Product video capabilities unavailable (HTTP ${response.status}).`);
  return response.json();
}

export async function main(args = process.argv.slice(2)) {
  if (!args.length || args.includes('--help')) {
    process.stdout.write('Dispatcher commerce: models; routes --model ID [--resolution 480p] [--has-video-ref]; upload --file PATH --output asset.json [--mime-type audio/mpeg]; plan --config request.json; estimate --config request.json; submit --config request.json --state state.json --generation-approved; advance --state state.json --generation-approved; poll --state state.json; download --state state.json --output DIR\nmodels, routes and plan read public video settings; poll only reads tasks; advance submits missing generation tasks under the original approval.\n'); return;
  }
  const command = args[0], allowed = { models: [], routes: ['--model', '--resolution', '--has-video-ref'], upload: ['--file', '--output', '--mime-type'], plan: ['--config'], estimate: ['--config'], submit: ['--config', '--state', '--generation-approved'], advance: ['--state', '--generation-approved'], poll: ['--state'], download: ['--state', '--output'] };
  if (!allowed[command]) throw Error('Unknown command.');
  const flags = {};
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (!allowed[command].includes(flag) || Object.hasOwn(flags, flag)) throw Error('Unknown or repeated flag.');
    if (flag === '--generation-approved' || flag === '--has-video-ref') flags[flag] = true;
    else { if (!args[i + 1] || args[i + 1].startsWith('--')) throw Error('Missing flag value.'); flags[flag] = args[++i]; }
  }
  const path = name => { if (!flags[name]) throw Error(`Missing ${name}.`); return resolve(flags[name]); };
  if (['submit', 'advance'].includes(command) && !flags['--generation-approved']) throw Error('Existing user authorization is required.');
  const config = ['plan', 'estimate', 'submit'].includes(command) ? JSON.parse(await readFile(path('--config'), 'utf8')) : null;
  const baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai';
  if (command === 'routes') {
    if (!flags['--model']) throw Error('Missing --model.');
    const { routeSummary } = await lookupRouteSelection(baseUrl, {
      model: flags['--model'], resolution: flags['--resolution'] ?? '480p',
      hasVideoRef: Boolean(flags['--has-video-ref']), includeSummary: true,
    });
    process.stdout.write(JSON.stringify(routeSummary, null, 2) + '\n');
    return;
  }
  const capabilities = command === 'models' ? await fetchCapabilities(baseUrl) : undefined;
  if (command === 'models' || command === 'plan') {
    const result = command === 'models'
      ? capabilities
      : config?.kind === 'video'
        ? await requestProductVideoPlan(config, baseUrl)
        : buildPlan(config, capabilities);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return;
  }
  const stateFile = ['submit', 'advance', 'poll', 'download'].includes(command) ? path('--state') : null;
  const output = ['upload', 'download'].includes(command) ? path('--output') : null;
  const source = command === 'upload' ? path('--file') : null;
  const client = new CommerceClient({ apiKey: await resolveApiKey(), baseUrl });
  let state;
  if (command === 'estimate') state = await estimate(config, client, capabilities, baseUrl);
  else if (command === 'upload') { const asset = await client.upload(source, flags['--mime-type']); await save(output, asset); state = asset; }
  else if (command === 'submit') state = await submit(config, stateFile, client, capabilities, baseUrl);
  else if (command === 'advance' || command === 'poll') state = await advance(stateFile, client, command === 'advance', baseUrl);
  else {
    state = await locked(stateFile, async () => {
      const s = await load(stateFile);
      if (s?.schema !== SCHEMA) throw Error('No saved commerce state.');
      await mkdir(output, { recursive: true });
      for (const [index, slot] of s.generations.entries()) {
        if (slot.task?.status !== 'Succeeded') continue;
        const payload = record(slot.task.output), video = s.plan.config.kind === 'video';
        const result = video ? payload?.video : payload?.image ?? payload?.images?.[0];
        const address = url(typeof result === 'string' ? result : result?.url);
        const response = await client.fetch(address, { redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!response.ok) throw Error(`Download HTTP ${response.status}.`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length) throw Error('Empty output.');
        const mime = response.headers.get('content-type')?.split(';')[0];
        const extension = video ? 'mp4' : ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mime]);
        if (!extension) throw Error('Unsupported output media type.');
        slot.file = resolve(output, `${video ? 'video' : 'card'}_${String(index + 1).padStart(2, '0')}.${extension}`);
        await writeFile(slot.file, bytes); await save(stateFile, s);
      }
      return s;
    });
  }
  process.stdout.write(JSON.stringify(state, null, 2) + '\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
