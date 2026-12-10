#!/usr/bin/env node
import { createWriteStream } from 'node:fs';
import { link, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { apiBaseUrl } from './lululab_cli.mjs';

const chunkBytes = 8 * 1024 * 1024;
const extensions = new Set(['mp4', 'mov', 'avi', 'mkv', 'flv', 'webm']);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function secureUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('HTTPS_URL_REQUIRED');
  return url;
}

function identifier(value) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new Error('INVALID_ID');
  return value;
}

class CustomerError extends Error {
  constructor(status) {
    super(`CUSTOMER_HTTP_${status}`);
    this.status = status;
  }
}

class CustomerClient {
  constructor(key) {
    this.base = apiBaseUrl(process.env.LULULAB_API_BASE_URL);
    this.key = key;
  }

  async request(path, body) {
    const headers = { Accept: 'application/json', Authorization: this.key };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(this.base + path, {
        method: body === undefined ? 'GET' : 'POST', headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error', signal: AbortSignal.timeout(120_000),
      });
    } catch { throw new Error('CUSTOMER_REQUEST_UNCONFIRMED'); }
    if (!response.ok) throw new CustomerError(response.status);
    try { return await response.json(); }
    catch { throw new Error('CUSTOMER_RESPONSE_INVALID'); }
  }

  async job(id) {
    const job = await this.request('/video-tools/jobs/' + identifier(id));
    if (job.id !== id || job.kind !== 'translate' || !['processing', 'completed', 'failed'].includes(job.status))
      throw new Error('TRANSLATION_JOB_RESPONSE_INVALID');
    return job;
  }
}

async function uploadPart(url, offset, bytes) {
  url.searchParams.set('offset', String(offset));
  const form = new FormData();
  form.append('file', new Blob([bytes]), 'part');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(120_000),
    }).catch(() => null);
    if (response?.ok) {
      const receipt = await response.json().catch(() => null);
      if (receipt) return receipt;
    }
    if (response && !response.ok && response.status < 500 && response.status !== 429)
      throw new Error(`UPLOAD_HTTP_${response.status}`);
    if (attempt < 2) await pause(500 * (attempt + 1));
  }
  throw new Error('UPLOAD_PART_UNCONFIRMED');
}

async function upload(client, filename) {
  const extension = extname(filename).slice(1).toLowerCase();
  if (!extensions.has(extension)) throw new Error('UNSUPPORTED_VIDEO_EXTENSION');
  const input = await open(filename, 'r');
  try {
    const { size, mtimeMs, ctimeMs } = await input.stat();
    if (size < 1 || size > 500_000_000) throw new Error('UNSUPPORTED_VIDEO_SIZE');
    const ticket = await client.request('/video-tools/translate/uploads?temporary=true', { size, extension });
    const sourceFileId = identifier(ticket.id);
    const url = secureUrl(ticket.presignedUrl);
    let receipt;
    for (let offset = 0; offset < size; offset += chunkBytes) {
      const bytes = Buffer.alloc(Math.min(chunkBytes, size - offset));
      for (let length = 0; length < bytes.length;) {
        const { bytesRead } = await input.read(bytes, length, bytes.length - length, offset + length);
        if (!bytesRead) throw new Error('SOURCE_FILE_CHANGED');
        length += bytesRead;
      }
      receipt = await uploadPart(url, offset, bytes);
      if (receipt.uploadedBytes !== offset + bytes.length) throw new Error('UPLOAD_OFFSET_MISMATCH');
    }
    const finalStat = await input.stat();
    if (finalStat.size !== size || finalStat.mtimeMs !== mtimeMs || finalStat.ctimeMs !== ctimeMs)
      throw new Error('SOURCE_FILE_CHANGED');
    if (receipt.file?.id !== sourceFileId || receipt.file.size !== size) throw new Error('UPLOAD_RECEIPT_INVALID');
    return { sourceFileId, name: basename(filename) };
  } finally { await input.close(); }
}

async function configuration(filename) {
  const value = JSON.parse(await readFile(filename, 'utf8'));
  const { sourceFileId, targetLanguage, lipSync = true, dynamicDuration = true, burnSubtitles = false } = value;
  if (typeof targetLanguage !== 'string' || !/^[a-z]{2,3}-[A-Z]{2}$/.test(targetLanguage))
    throw new Error('TARGET_LANGUAGE_REQUIRED');
  if (![lipSync, dynamicDuration, burnSubtitles].every(flag => typeof flag === 'boolean') ||
      Object.keys(value).some(key => !['sourceFileId', 'targetLanguage', 'lipSync', 'dynamicDuration', 'burnSubtitles'].includes(key)))
    throw new Error('INVALID_TRANSLATION_CONFIGURATION');
  return { sourceFileId: identifier(sourceFileId), targetLanguage, lipSync, dynamicDuration, burnSubtitles };
}

function parseCreditCents(value) {
  if (typeof value !== 'string' &&
      (typeof value !== 'number' || !Number.isSafeInteger(Math.trunc(value)))) return null;
  const text = String(value);
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match || match[0] !== text) return null;
  const [, whole, fraction = ''] = match;
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

async function submit(client, config, state, maxCredits) {
  const quote = await client.request('/video-tools/translate/quote', config);
  const quotedCents = parseCreditCents(quote?.creditsExact ?? quote?.credits);
  if (quotedCents === null) throw new Error('TRANSLATION_QUOTE_INVALID');
  if (quotedCents > parseCreditCents(maxCredits)) throw new Error('TRANSLATION_QUOTE_EXCEEDS_APPROVAL');
  const pending = { config, maxCredits, startedAt: new Date().toISOString(), status: 'submission-unconfirmed' };
  await writeFile(state, JSON.stringify(pending), { flag: 'wx', mode: 0o600 });
  let job;
  try {
    job = await client.request('/video-tools/jobs/translate', { ...config, maxCredits });
    if (job.kind !== 'translate') throw new Error('TRANSLATION_JOB_RESPONSE_INVALID');
    identifier(job.id);
  } catch (error) {
    if (error instanceof CustomerError && [400, 401, 402, 403, 404, 409, 422].includes(error.status)) throw error;
    throw new Error('TRANSLATION_SUBMISSION_UNCONFIRMED_CHECK_HISTORY');
  }
  const temporary = `${state}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify({ ...pending, status: 'submitted', id: job.id }), { flag: 'wx', mode: 0o600 });
    await rename(temporary, state);
  } catch {
    throw new Error(`TRANSLATION_STATE_SAVE_FAILED_JOB_${job.id}`);
  } finally { await rm(temporary, { force: true }); }
  return summarize(job);
}

function summarize(job) {
  const { id, sourceFileId, status, sourceLanguage, targetLanguage, lipSync, dynamicDuration, burnSubtitles,
    credits, createdAt, error } = job;
  return { id, sourceFileId, status, sourceLanguage, targetLanguage, lipSync, dynamicDuration, burnSubtitles, credits, createdAt, error };
}

async function saveResult(url, output) {
  const temporary = `${output}.${randomUUID()}.tmp`;
  try {
    const response = await fetch(secureUrl(url), { redirect: 'error', signal: AbortSignal.timeout(600_000) });
    if (!response.ok || !response.body) throw new Error(`DOWNLOAD_HTTP_${response.status}`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
    await link(temporary, output);
  } finally { await rm(temporary, { force: true }); }
}

async function jobId(options) {
  if (Boolean(options.id) === Boolean(options.state)) throw new Error('SPECIFY_ID_OR_STATE');
  if (options.id) return identifier(options.id);
  const state = JSON.parse(await readFile(options.state, 'utf8'));
  if (!state.id) throw new Error('TRANSLATION_SUBMISSION_UNCONFIRMED_CHECK_HISTORY');
  return identifier(state.id);
}

const commandOptions = {
  upload: ['file'], quote: ['config'], submit: ['config', 'state', 'max-credits'],
  list: [], status: ['id', 'state'], download: ['id', 'state', 'video', 'srt'],
};

async function main() {
  const command = process.argv[2];
  if (!command || command === '--help') {
    console.log('customer_translate.mjs upload --file VIDEO | quote --config FILE | submit --config FILE --state FILE --max-credits N | list | status (--id ID | --state FILE) | download (--id ID | --state FILE) [--video PATH] [--srt PATH]');
    return;
  }
  if (!Object.hasOwn(commandOptions, command)) throw new Error('UNKNOWN_COMMAND');
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: Object.fromEntries(commandOptions[command].map(name => [name, { type: 'string' }])),
  });
  const key = process.env.LULULAB_API_KEY?.trim();
  if (!key) throw new Error('LULULAB_CREDENTIAL_REQUIRED');
  const client = new CustomerClient(key);
  let result;
  switch (command) {
    case 'upload':
      result = await upload(client, values.file);
      break;
    case 'quote':
      result = await client.request('/video-tools/translate/quote', await configuration(values.config));
      break;
    case 'submit': {
      const rawMaxCredits = values['max-credits'];
      const maxCreditCents = parseCreditCents(rawMaxCredits);
      const maxCredits = Number(rawMaxCredits);
      if (!values.state || maxCreditCents === null || parseCreditCents(maxCredits) !== maxCreditCents)
        throw new Error('STATE_AND_APPROVED_MAX_CREDITS_REQUIRED');
      result = await submit(client, await configuration(values.config), values.state, maxCredits);
      break;
    }
    case 'list':
      result = (await client.request('/video-tools/jobs?kind=translate')).map(summarize);
      break;
    case 'status':
      result = summarize(await client.job(await jobId(values)));
      break;
    case 'download': {
      if (!values.video && !values.srt) throw new Error('OUTPUT_PATH_REQUIRED');
      const job = await client.job(await jobId(values));
      if (job.status !== 'completed') throw new Error('TRANSLATION_NOT_COMPLETED');
      result = { id: job.id };
      if (values.video) {
        await saveResult(job.resultUrl, values.video);
        result.video = values.video;
      }
      if (values.srt) {
        if (job.captionUrl) {
          await saveResult(job.captionUrl, values.srt);
          result.srt = values.srt;
        } else result.srtUnavailable = true;
      }
      break;
    }
  }
  console.log(JSON.stringify(result));
}

main().catch(error => {
  const message = error.message;
  const code = /^[A-Z0-9_-]+$/i.test(message) ? message : (error.code ?? 'TRANSLATION_CLIENT_ERROR');
  console.error(JSON.stringify({ error: code }));
  process.exitCode = 1;
});
