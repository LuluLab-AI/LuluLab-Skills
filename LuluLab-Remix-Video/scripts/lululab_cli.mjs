#!/usr/bin/env node
/** LuluLab API v1 client. Node.js >=20; no external packages. */
import { readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { creditCentsToNumber, parseCreditCents, quoteForms, quoteTaskBatch, validateBatchResponse } from './credit_batch.mjs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeModel } from './model_capabilities.mjs';
import { lookupRouteSelection } from './video_routes.mjs';

export class LuluLabError extends Error {}

const routedWorkflows = new Set([
  'VideoGenV2', 'VideoCreationV1', 'StoryboardRecreationV1', 'ElementReplacementV1',
]);

async function withVideoRoutes(client, form, includeSummary = false) {
  const { workflowId, input } = form ?? {};
  if (!routedWorkflows.has(workflowId) || !input || typeof input !== 'object' || Array.isArray(input)) {
    return { form };
  }
  const { routeConfig: explicit, ...taskInput } = input;
  const model = input.model ?? input.settings?.videoModel;
  const hasVideoRef = workflowId === 'ElementReplacementV1'
    || (workflowId !== 'StoryboardRecreationV1' && Array.isArray(input.referenceVideos) && input.referenceVideos.length > 0);
  const { routeConfig, routeSummary } = await lookupRouteSelection(client.base, {
    model: model ? normalizeModel(model) : undefined,
    resolution: input.resolution ?? input.settings?.resolution ?? '720p',
    hasVideoRef, fetchImpl: client.fetch, includeSummary,
    duration: input.duration ?? input.userConfig?.targetDuration ?? null,
    count: input.videoCount ?? 1,
  }, explicit);
  if (routeConfig) taskInput.routeConfig = routeConfig;
  return { form: { ...form, input: taskInput }, routeSummary };
}

async function routeBatch(client, forms, includeSummary = false) {
  if (!Array.isArray(forms) || !forms.length || forms.length > 100) {
    throw new LuluLabError('A batch requires 1 to 100 tasks.');
  }
  return Promise.all(forms.map(form => withVideoRoutes(client, form, includeSummary)));
}

// Media metadata is distinct from the Content-Type required by a signed upload.
// Inspect bytes rather than trusting an extension or a generic storage MIME type.
export function imageMimeType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'image/jpeg';
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6)))
    return 'image/gif';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    return 'image/webp';
  return null;
}

export const HELP = `LuluLab Node.js CLI (Node >=20)
  node lululab_cli.mjs routes --model <id> [--resolution 720p] [--has-video-ref]
  node lululab_cli.mjs upload <file>
  node lululab_cli.mjs quote --workflow-id <id> --input <JSON>
  node lululab_cli.mjs quote-batch --input <JSON-array>
  node lululab_cli.mjs task submit --workflow-id <id> --input <JSON>
  node lululab_cli.mjs task submit-batch --input <JSON-array>
  node lululab_cli.mjs task fetch --id <id>
  node lululab_cli.mjs user --credits
Credentials: LULULAB_API_KEY or ~/.lululab/config.json. Never pass credentials in command arguments.
Optional: LULULAB_API_BASE_URL (default https://customer.lululab.ai).
`;

export async function resolveApiKey(env = process.env, home = homedir()) {
  if (env.LULULAB_API_KEY?.trim()) return env.LULULAB_API_KEY.trim();
  for (const configPath of [
    join(home, '.lululab', 'config.json'),
    join(home, '.recreate-video-lululab', 'config.json'),
  ]) {
    let config;
    try { config = JSON.parse(await readFile(configPath, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw new LuluLabError('无法读取 LuluLab 本地凭证配置。');
      continue;
    }
    if (typeof config?.apiKey === 'string' && config.apiKey.trim()) return config.apiKey.trim();
  }
  throw new LuluLabError('缺少 LuluLab API Key；请前往 https://www.lululab.ai/keys 获取，并在本机安全配置 LULULAB_API_KEY。不要在聊天中粘贴 Key。');
}

function webUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new LuluLabError(`${label} 缺少有效 URL。`); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new LuluLabError(`${label} URL 不合法。`);
  // HTTP is supported solely for local development and mock testing.
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new LuluLabError(`${label} 必须使用 HTTPS。`);
  return url;
}

export class LuluLabClient {
  constructor({ apiKey, baseUrl = 'https://customer.lululab.ai', fetchImpl = globalThis.fetch,
                timeoutMs = 120000 } = {}) {
    this.base = webUrl(baseUrl, 'API');
    if (this.base.search || this.base.hash || !['', '/'].includes(this.base.pathname))
      throw new LuluLabError('API 地址必须是服务根地址。');
    if (!apiKey?.trim()) throw new LuluLabError('缺少 LuluLab API Key；请前往 https://www.lululab.ai/keys 获取，并在本机安全配置 LULULAB_API_KEY。不要在聊天中粘贴 Key。');
    this.key = apiKey.trim();
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async request(path, { method = 'GET', body } = {}) {
    let response;
    try {
      response = await this.fetch(new URL(path, this.base), {
        method, headers: { Authorization: this.key, Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new LuluLabError(method === 'POST' && ['/tasks', '/tasks/batch'].includes(path)
        ? 'LuluLab 提交响应未确认；任务可能已创建，禁止自动重提。'
        : 'LuluLab API 网络错误或超时。');
    }
    // Do not print server response text, which could contain private data.
    if (!response.ok) throw new LuluLabError([401, 403].includes(response.status)
      ? `LuluLab API HTTP ${response.status}；API Key 无效或无权限。请前往 https://www.lululab.ai/keys 检查或获取 Key，并在本机安全配置。`
      : response.status === 402
        ? `LuluLab API HTTP 402；积分余额不足，请前往 https://www.lululab.ai 充值后再试。`
        : `LuluLab API HTTP ${response.status}。${['/tasks', '/tasks/batch'].includes(path) && method === 'POST' ? '禁止自动重提。' : ''}`);
    try { return await response.json(); }
    catch { throw new LuluLabError('LuluLab API 返回无效 JSON；提交任务时禁止自动重提。'); }
  }

  async upload(file) {
    const bytes = await readFile(file);
    if (!bytes.length) throw new LuluLabError('上传文件为空。');
    const actualMimeType = imageMimeType(bytes);
    const destination = await this.request('/uploads', { method: 'POST' });
    const presigned = webUrl(destination.presignedUrl, '上传');
    if (typeof destination.mimeType !== 'string' || !destination.mimeType.trim())
      throw new LuluLabError('上传响应缺少 mimeType。');
    // Older signed-storage responses provide the final location up front.
    if (destination.location) {
      const location = webUrl(destination.location, '媒体');
      const send = method => this.fetch(presigned, { method, body: bytes,
        headers: { 'Content-Type': destination.mimeType }, redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs) });
      let response;
      try {
        const method = String(destination.method || destination.httpMethod || 'PUT').toUpperCase();
        if (!['PUT', 'POST'].includes(method)) throw new LuluLabError('上传响应含不支持的 HTTP 方法。');
        response = await send(method);
        if (method === 'PUT' && response.status === 405 &&
            /(?:^|,|\s)POST(?:$|,|\s)/i.test(response.headers.get('allow') || '')) {
          response = await send('POST');
        }
      } catch (error) {
        if (error instanceof LuluLabError) throw error;
        throw new LuluLabError('文件上传网络错误或超时。');
      }
      if (response.status === 415 && response.headers.get('allow') !== 'PUT') {
        const form = new FormData();
        form.append('file', new Blob([bytes], { type: destination.mimeType }), basename(file));
        try {
          response = await this.fetch(presigned, { method: 'POST', body: form,
            redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs) });
        } catch { throw new LuluLabError('文件上传网络错误或超时。'); }
      }
      if (!response.ok) throw new LuluLabError(`文件上传 HTTP ${response.status}（主机 ${presigned.hostname}；Allow ${response.headers.get('allow') || '未提供'}）。`);
      // expiresAt describes the upload URL expiry, not the stored media lifetime.
      return { url: location.href, mimeType: actualMimeType || destination.mimeType };
    }
    // The asset endpoint accepts a multipart POST and returns the final media location.
    // The presigned URL is for uploading only and is never used as a media reference.
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: actualMimeType || destination.mimeType }), basename(file));
    let response;
    try {
      response = await this.fetch(presigned, { method: 'POST', body: form,
        redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs) });
    } catch { throw new LuluLabError('文件上传网络错误或超时。'); }
    if (!response.ok) throw new LuluLabError(`文件上传 HTTP ${response.status}（主机 ${presigned.hostname}）。`);
    let result;
    try { result = await response.json(); }
    catch { throw new LuluLabError('文件上传响应不是有效 JSON。'); }
    const location = webUrl(result.location, '媒体');
    if (typeof result.mimeType !== 'string' || !result.mimeType.trim())
      throw new LuluLabError('文件上传响应缺少 mimeType。');
    return { url: location.href, mimeType: actualMimeType || result.mimeType };
  }

  async quote(workflowId, input) {
    if (typeof workflowId !== 'string' || !workflowId.trim()) throw new LuluLabError('workflow ID 不能为空。');
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new LuluLabError('任务 input 必须是 JSON 对象。');
    const result = await this.quoteBatch([{ workflowId: workflowId.trim(), input }]);
    return { ...result.quotes[0], availableCredits: result.availableCredits, sufficient: result.sufficient };
  }

  async quoteBatch(forms) {
    try {
      const routed = await routeBatch(this, forms, true);
      const result = await quoteForms(this, routed.map(item => item.form));
      const routeSummary = routed.map(item => item.routeSummary ?? null);
      if (routeSummary.some(Boolean)) {
        result.routeSummary = routeSummary;
        for (const [index, summary] of routeSummary.entries()) {
          if (summary) result.quotes[index].routeSummary = summary;
        }
      }
      return result;
    } catch (error) {
      if (error instanceof LuluLabError) throw error;
      throw new LuluLabError(error.message);
    }
  }

  async submit(workflowId, input) {
    if (typeof workflowId !== 'string' || !workflowId.trim()) throw new LuluLabError('workflow ID 不能为空。');
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new LuluLabError('任务 input 必须是 JSON 对象。');
    const { form } = await withVideoRoutes(this, { workflowId: workflowId.trim(), input });
    const result = await this.request('/tasks', { method: 'POST', body: form });
    if (typeof result?.id !== 'string' || !result.id.trim())
      throw new LuluLabError('提交响应缺少任务 ID；禁止自动重提。');
    return result;
  }

  async submitBatch(forms) {
    const routed = await routeBatch(this, forms);
    try {
      const quoted = await quoteTaskBatch(this, routed.map(item => item.form));
      const tasks = await this.request('/tasks/batch', { method: 'POST', body: quoted });
      return validateBatchResponse(tasks, forms.length);
    } catch (error) {
      if (error instanceof LuluLabError) throw error;
      const wrapped = new LuluLabError(error.message, error.code);
      wrapped.code = error.code || 'LULULAB_SUBMISSION_UNCERTAIN';
      wrapped.status = error.status;
      throw wrapped;
    }
  }

  async task(id) {
    if (typeof id !== 'string' || !id.trim()) throw new LuluLabError('任务 ID 不能为空。');
    return this.request(`/tasks/${encodeURIComponent(id.trim())}`);
  }

  async credits() {
    let page = 1, seen = 0, balanceCents = 0n;
    for (;;) {
      const result = await this.request(`/credits?page=${page}&pageSize=100`);
      const total = Number(result.total);
      if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(result.items))
        throw new LuluLabError('积分响应缺少有效分页信息。');
      for (const account of result.items) {
        const cents = parseCreditCents(account?.creditsBalanceExact ?? account?.creditsBalance ?? account?.creditsAvailableExact ?? account?.creditsAvailable);
        if (cents === null) throw new LuluLabError('积分响应包含无效 creditsBalance。');
        balanceCents += cents;
      }
      seen += result.items.length;
      if (seen >= total) break;
      if (!result.items.length || page >= 10000) throw new LuluLabError('积分分页未完成。');
      page++;
    }
    try {
      return { balance: creditCentsToNumber(balanceCents) };
    } catch {
      throw new LuluLabError('积分余额超过可精确表示的范围。');
    }
  }
}

export async function main(args = process.argv.slice(2)) {
  if (Number(process.versions.node.split('.')[0]) < 20) throw new LuluLabError('需要 Node.js >=20。');
  if (args.includes('--help') || !args.length) {
    process.stdout.write(HELP); return;
  }
  const option = name => {
    const index = args.indexOf(name);
    if (index < 0 || !args[index + 1] || args[index + 1].startsWith('--')) throw new LuluLabError(`缺少 ${name}。`);
    return args[index + 1];
  };
  const baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai';
  if (args.includes('--api-key')) throw new LuluLabError('请通过本机环境变量配置凭证。');
  if (args[0] === 'routes') {
    const { routeSummary } = await lookupRouteSelection(baseUrl, {
      model: normalizeModel(option('--model')),
      resolution: args.includes('--resolution') ? option('--resolution') : '720p',
      hasVideoRef: args.includes('--has-video-ref'),
      includeSummary: true,
    });
    process.stdout.write(`${JSON.stringify(routeSummary)}\n`);
    return;
  }
  // Validate commands before reading credentials or accessing the network.
  let action;
  if (args[0] === 'upload' && args.length === 2) action = client => client.upload(args[1]);
  else if (args[0] === 'quote') {
    const workflow = option('--workflow-id');
    let input;
    try { input = JSON.parse(option('--input')); } catch { throw new LuluLabError('--input 必须是有效 JSON。'); }
    action = client => client.quote(workflow, input);
  } else if (args[0] === 'quote-batch') {
    if (args.length !== 3 || args[1] !== '--input') throw new LuluLabError('用法：quote-batch --input <JSON数组>');
    let forms;
    try { forms = JSON.parse(args[2]); } catch { throw new LuluLabError('--input 必须是有效 JSON 数组。'); }
    action = client => client.quoteBatch(forms);
  } else if (args[0] === 'task' && args[1] === 'submit-batch') {
    if (args.length !== 4 || args[2] !== '--input') throw new LuluLabError('用法：task submit-batch --input <JSON数组>');
    let forms;
    try { forms = JSON.parse(args[3]); } catch { throw new LuluLabError('--input 必须是有效 JSON 数组。'); }
    action = client => client.submitBatch(forms);
  }
  else if (args[0] === 'user' && args.length === 2 && args[1] === '--credits') action = client => client.credits();
  else if (args[0] === 'task' && args[1] === 'fetch') {
    const id = option('--id'); action = client => client.task(id);
  } else if (args[0] === 'task' && args[1] === 'submit') {
    const workflow = option('--workflow-id');
    let input;
    try { input = JSON.parse(option('--input')); } catch { throw new LuluLabError('--input 必须是有效 JSON。'); }
    action = client => client.submit(workflow, input);
  } else throw new LuluLabError('未知命令；使用 --help 查看用法。');
  const client = new LuluLabClient({ apiKey: await resolveApiKey(), baseUrl });
  process.stdout.write(`${JSON.stringify(await action(client))}\n`);
}

const isMain = () => {
  if (!process.argv[1]) return false;
  try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; }
  catch { return import.meta.url === pathToFileURL(process.argv[1]).href; }
};

if (isMain()) {
  main().catch(error => {
    // Error messages are controlled by this module; filesystem errors can include paths.
    const diagnostic = error instanceof LuluLabError ? error.message : 'LuluLab Node.js invocation failed';
    const errorCode = args => args[0] === 'task' && ['submit', 'submit-batch'].includes(args[1])
      ? 'LULULAB_SUBMISSION_UNCERTAIN' : 'LULULAB_CLI_FAILED';
    process.stderr.write(JSON.stringify({ ok: false, errorCode: errorCode(process.argv.slice(2)), diagnostic }) + '\n');
    process.exitCode = 1;
  });
}
