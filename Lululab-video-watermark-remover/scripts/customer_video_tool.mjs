#!/usr/bin/env node
/** Customer Video Tools adapter for watermark removal (/video-tools/watermark/*). Node >=20, no dependencies. */
import { createWriteStream } from 'node:fs';
import { link, open, readFile, rename, rm, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { resolveApiKey } from './lululab_cli.mjs';
import { creditCentsToNumber, formatCreditCents, parseCreditCents } from './credit_batch.mjs';

const KIND = 'watermark';
const CHUNK_BYTES = 8 * 1024 * 1024;
const EXTENSIONS = new Set(['mp4', 'mov', 'avi', 'mkv', 'flv', 'webm']);
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function secureUrl(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('HTTPS URL required.');
  return parsed;
}

function identifier(value) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error('Invalid UUID identifier.');
  return value;
}

class CustomerError extends Error {
  constructor(status, message) {
    super(message || `Customer HTTP ${status}`);
    this.status = status;
  }
}

class VideoToolClient {
  constructor(key, baseUrl = process.env.LULULAB_API_BASE_URL || 'https://customer.lululab.ai') {
    const parsed = new URL(baseUrl);
    if (parsed.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw new Error('API base URL must use HTTPS.');
    }
    this.base = parsed.origin;
    this.key = key;
  }

  async request(path, body) {
    const headers = { Accept: 'application/json', Authorization: this.key };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(this.base + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      throw new Error('Request outcome unconfirmed. Check job history before retrying.');
    }
    const text = await response.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { /* ignore */ }
    if (!response.ok) throw new CustomerError(response.status, parsed?.message);
    return parsed;
  }
}

async function uploadPart(targetUrl, offset, bytes) {
  targetUrl.searchParams.set('offset', String(offset));
  const form = new FormData();
  form.append('file', new Blob([bytes]), 'part');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(targetUrl, {
      method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(120_000),
    }).catch(() => null);
    if (response?.ok) {
      const receipt = await response.json().catch(() => null);
      if (receipt) return receipt;
    }
    if (response && !response.ok && response.status < 500 && response.status !== 429) {
      throw new Error(`Upload HTTP ${response.status}`);
    }
    if (attempt < 2) await pause(500 * (attempt + 1));
  }
  throw new Error('Upload part unconfirmed.');
}

async function upload(client, filename) {
  const extension = extname(filename).slice(1).toLowerCase();
  if (!EXTENSIONS.has(extension)) throw new Error('Unsupported video extension (use mp4, mov, avi, mkv, flv, webm).');
  const input = await open(filename, 'r');
  try {
    const { size, mtimeMs, ctimeMs } = await input.stat();
    if (size < 1 || size > 500_000_000) throw new Error('Unsupported video size (must be 1B to 500MB).');
    const ticket = await client.request('/video-tools/translate/uploads?temporary=true', { size, extension });
    const sourceFileId = identifier(ticket.id);
    const targetUrl = secureUrl(ticket.presignedUrl);
    let receipt;
    for (let offset = 0; offset < size; offset += CHUNK_BYTES) {
      const bytes = Buffer.alloc(Math.min(CHUNK_BYTES, size - offset));
      for (let length = 0; length < bytes.length;) {
        const { bytesRead } = await input.read(bytes, length, bytes.length - length, offset + length);
        if (!bytesRead) throw new Error('Source file changed during upload.');
        length += bytesRead;
      }
      receipt = await uploadPart(targetUrl, offset, bytes);
      if (receipt.uploadedBytes !== offset + bytes.length) throw new Error('Upload offset mismatch.');
    }
    const finalStat = await input.stat();
    if (finalStat.size !== size || finalStat.mtimeMs !== mtimeMs || finalStat.ctimeMs !== ctimeMs) {
      throw new Error('Source file changed during upload.');
    }
    if (receipt.file?.id !== sourceFileId || receipt.file.size !== size) throw new Error('Invalid upload receipt.');
    return { sourceFileId, name: basename(filename) };
  } finally {
    await input.close();
  }
}

function parseConfig(raw) {
  const sourceFileId = identifier(raw.sourceFileId);
  const regions = raw.regions ?? [];
  if (!Array.isArray(regions) || regions.length > 20) throw new Error('regions must be an array of at most 20 normalized boxes.');
  for (const r of regions) {
    if (!Number.isFinite(r?.topLeftX) || !Number.isFinite(r?.topLeftY) || !Number.isFinite(r?.bottomRightX) || !Number.isFinite(r?.bottomRightY) ||
        r.topLeftX < 0 || r.topLeftY < 0 || r.bottomRightX > 1 || r.bottomRightY > 1 ||
        r.bottomRightX <= r.topLeftX || r.bottomRightY <= r.topLeftY) {
      throw new Error('Each region requires normalized coordinates 0 <= topLeft < bottomRight <= 1.');
    }
  }
  return { sourceFileId, regions };
}

async function saveResult(urlString, outputPath) {
  await mkdir(dirname(outputPath), { recursive: true });
  const temporary = `${outputPath}.${randomUUID()}.tmp`;
  try {
    const response = await fetch(secureUrl(urlString), { redirect: 'error', signal: AbortSignal.timeout(600_000) });
    if (!response.ok || !response.body) throw new Error(`Download HTTP ${response.status}`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
    await link(temporary, outputPath);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function main(args = process.argv.slice(2)) {
  const command = args[0];
  if (!command || args.includes('--help')) {
    process.stdout.write('customer_video_tool.mjs (watermark): upload --file VIDEO | quote --config FILE | submit --config FILE --state FILE --max-credits N | list | status (--id ID | --state FILE) | download (--id ID | --state FILE) --output VIDEO\n');
    return;
  }
  const allowed = {
    upload: ['--file'], quote: ['--config'], submit: ['--config', '--state', '--max-credits'],
    list: [], status: ['--id', '--state'], download: ['--id', '--state', '--output'],
  };
  if (!allowed[command]) throw new Error('Unknown command.');
  const flags = {};
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (!allowed[command].includes(flag) || Object.hasOwn(flags, flag)) throw new Error('Unknown or repeated flag.');
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Missing flag value.');
    flags[flag] = args[++i];
  }
  const client = new VideoToolClient(await resolveApiKey());
  if (command === 'upload') {
    process.stdout.write(JSON.stringify(await upload(client, resolve(flags['--file'])), null, 2) + '\n');
    return;
  }
  if (command === 'quote') {
    const config = parseConfig(JSON.parse(await readFile(resolve(flags['--config']), 'utf8')));
    process.stdout.write(JSON.stringify(await client.request(`/video-tools/${KIND}/quote`, config), null, 2) + '\n');
    return;
  }
  if (command === 'list') {
    process.stdout.write(JSON.stringify(await client.request(`/video-tools/jobs?kind=${KIND}`), null, 2) + '\n');
    return;
  }
  if (command === 'submit') {
    const config = parseConfig(JSON.parse(await readFile(resolve(flags['--config']), 'utf8')));
    const stateFile = resolve(flags['--state']);
    const maxCreditCents = parseCreditCents(flags['--max-credits']);
    if (maxCreditCents === null) throw new Error('Valid --max-credits is required.');
    const maxCredits = creditCentsToNumber(maxCreditCents);
    const quote = await client.request(`/video-tools/${KIND}/quote`, config);
    const quotedCents = parseCreditCents(quote?.creditsExact ?? quote?.credits);
    if (quotedCents === null) throw new Error('Invalid quote response.');
    if (quotedCents > maxCreditCents) {
      throw new Error(`Quote (${formatCreditCents(quotedCents)}) exceeds approved maxCredits (${maxCredits}).`);
    }
    await mkdir(dirname(stateFile), { recursive: true });
    const pending = { kind: KIND, config, maxCredits, startedAt: new Date().toISOString(), status: 'submission-unconfirmed' };
    await writeFile(stateFile, JSON.stringify(pending, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const job = await client.request(`/video-tools/jobs/${KIND}`, config);
    const id = identifier(job?.id);
    const tmp = `${stateFile}.${randomUUID()}.tmp`;
    await writeFile(tmp, JSON.stringify({ ...pending, status: 'submitted', id }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(tmp, stateFile);
    process.stdout.write(JSON.stringify(job, null, 2) + '\n');
    return;
  }
  const id = flags['--id']
    ? identifier(flags['--id'])
    : identifier(JSON.parse(await readFile(resolve(flags['--state']), 'utf8')).id);
  const job = await client.request(`/video-tools/jobs/${id}`);
  if (command === 'status') {
    process.stdout.write(JSON.stringify(job, null, 2) + '\n');
    return;
  }
  if (job.status !== 'completed' || !job.resultUrl) throw new Error(`Job is not completed (status: ${job.status}).`);
  const outputPath = resolve(flags['--output']);
  await saveResult(job.resultUrl, outputPath);
  process.stdout.write(JSON.stringify({ id: job.id, status: job.status, output: outputPath }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
}
