#!/usr/bin/env node
/** Submit or resume one VideoAnalyzeV1 task without risking a duplicate paid submission. */
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, stat, open, unlink } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import * as cli from './local_video_cli_lululab.mjs';

export const ANALYZE_WORKFLOW = 'VideoAnalyzeV1';
const expand = value => resolve(String(value).replace(/^~(?=\/|$)/, homedir()));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const exists = async path => (await stat(path).catch(() => null))?.isFile() ?? false;
const object = value => value && typeof value === 'object' && !Array.isArray(value);

async function saveJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n');
  await rename(temporary, path);
}

async function saveText(path, text) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, String(text).trimEnd() + '\n', 'utf8');
  await rename(temporary, path);
}

async function lock(path) {
  await mkdir(dirname(path), { recursive: true });
  try {
    const handle = await open(path, 'wx');
    await handle.writeFile(JSON.stringify({ pid: process.pid, acquiredAt: Date.now() }) + '\n');
    return handle;
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('同一视频拆解任务已有进程在运行；请继续原进程。');
    throw error;
  }
}

export function extractAnalysis(raw) {
  const queue = [raw];
  while (queue.length) {
    const item = queue.shift();
    if (object(item)) {
      if (typeof item.analysisMarkdown === 'string' && typeof item.timelineMarkdown === 'string') {
        return item;
      }
      for (const key of ['output', 'result', 'data', 'analysis']) {
        if (object(item[key])) queue.push(item[key]);
      }
    }
  }
  throw Error('视频拆解结果缺少 analysisMarkdown 或 timelineMarkdown。');
}

export function analyzeWorkflowId() {
  const id = (process.env.LULULAB_ANALYZE_WORKFLOW_ID || ANALYZE_WORKFLOW).trim();
  if (!id) throw Error('视频拆解 workflow ID 不能为空。');
  return id;
}

export async function execute(args, dependencies = cli) {
  if (args.quoteOnly) {
    return executeQuoteOnly(args, dependencies);
  }
  const reportPath = expand(args.report);
  const analysisOut = expand(args.analysisOut);
  const timelineOut = expand(args.timelineOut);
  const jsonOut = expand(args.jsonOut);
  const lockPath = `${reportPath}.lock`;
  const handle = await lock(lockPath);
  try {
    const result = await executeLocked(args, reportPath, analysisOut, timelineOut, jsonOut, dependencies);
    await saveJson(reportPath, result.report);
    return result;
  } finally {
    await handle.close();
    await unlink(lockPath).catch(() => {});
  }
}

async function executeQuoteOnly(args, dependencies) {
  const videoPath = expand(args.video);
  const info = await stat(videoPath).catch(() => null);
  if (!info?.isFile() || !info.size) throw Error(`参考视频不存在或为空：${videoPath}`);

  const language = String(args.language || 'zh').trim();
  const userGoal = String(args.userGoal || '').trim();
  const focus = String(args.focus || '').trim();
  const workflowId = analyzeWorkflowId();
  const api = await dependencies.client();
  const uploaded = args.uploadedUrl
    ? { url: String(args.uploadedUrl).trim(), mimeType: String(args.uploadedMime || 'video/mp4').trim() }
    : await api.upload(videoPath);
  const input = {
    referenceVideo: uploaded,
    language,
    ...(userGoal ? { userGoal } : {}),
    ...(focus ? { focus } : {}),
  };
  const quote = await api.quote(workflowId, input);
  return {
    code: 0,
    report: {
      status: 'quoted',
      provider: 'lululab_cli',
      workflowId,
      quote,
      uploaded,
    },
  };
}

async function executeLocked(args, reportPath, analysisOut, timelineOut, jsonOut, dependencies) {
  const videoPath = expand(args.video);
  const info = await stat(videoPath).catch(() => null);
  if (!info?.isFile() || !info.size) throw Error(`参考视频不存在或为空：${videoPath}`);

  const language = String(args.language || 'zh').trim();
  const userGoal = String(args.userGoal || '').trim();
  const focus = String(args.focus || '').trim();
  const videoSha256 = sha(await readFile(videoPath));
  const evidence = { videoSha256, language, userGoal, focus };

  let taskId = String(args.resumeTaskId || '').trim();
  if (await exists(reportPath)) {
    const previous = JSON.parse(await readFile(reportPath, 'utf8'));
    if (['videoSha256', 'language', 'userGoal', 'focus'].some(key =>
      Object.hasOwn(previous, key) && JSON.stringify(previous[key]) !== JSON.stringify(evidence[key]))) {
      throw Error('恢复视频拆解任务的输入视频或参数与原提交不一致。');
    }
    if (taskId && previous.taskId && taskId !== previous.taskId) {
      throw Error('恢复任务 ID 与已保存的视频拆解任务不一致。');
    }
    if (!taskId && (previous.taskId || ['submit_pending', 'submit_outcome_unknown', 'success'].includes(previous.status))) {
      throw Error('该拆解输出已有提交记录；只能使用 --resume-task-id 恢复原任务，禁止重复提交。');
    }
  }

  const base = {
    ...evidence,
    taskId,
    provider: 'lululab_cli',
    workflowId: analyzeWorkflowId(),
    analysisOut,
    timelineOut,
    jsonOut,
  };

  const api = await dependencies.client();
  if (!taskId) {
    await saveJson(reportPath, { ...base, status: 'submit_pending' });
    try {
      const uploaded = args.uploadedUrl
        ? { url: String(args.uploadedUrl).trim(), mimeType: String(args.uploadedMime || 'video/mp4').trim() }
        : await api.upload(videoPath);
      const input = {
        referenceVideo: uploaded,
        language,
        ...(userGoal ? { userGoal } : {}),
        ...(focus ? { focus } : {}),
      };
      const task = await api.submit(base.workflowId, input);
      taskId = String(task?.id ?? task?.taskId ?? '').trim();
      if (!taskId) throw Error('submit 响应缺少任务 ID。');
    } catch (error) {
      if (error instanceof Error) {
        return {
          code: 3,
          report: {
            ...base,
            status: 'submit_outcome_unknown',
            message: error.message || 'LuluLab 视频拆解提交失败。',
          },
        };
      }
      throw error;
    }
    base.taskId = taskId;
    await saveJson(reportPath, { ...base, status: 'submitted' });
  }

  try {
    const raw = await dependencies.pollTask(id => api.task(id), taskId, { timeoutMs: 1800000 });
    const analysis = extractAnalysis(raw);
    await saveText(analysisOut, analysis.analysisMarkdown);
    await saveText(timelineOut, analysis.timelineMarkdown);
    await saveJson(jsonOut, {
      taskId,
      summary: analysis.summary || {},
      transcript: Array.isArray(analysis.transcript) ? analysis.transcript : [],
      shots: Array.isArray(analysis.shots) ? analysis.shots : [],
    });
    return {
      code: 0,
      report: {
        ...base,
        status: 'success',
        summary: analysis.summary || {},
        shotCount: Array.isArray(analysis.shots) ? analysis.shots.length : 0,
        transcriptCount: Array.isArray(analysis.transcript) ? analysis.transcript.length : 0,
      },
    };
  } catch (error) {
    if (error instanceof cli.TaskFailedError) {
      return { code: 2, report: { ...base, status: 'terminal_failed', message: error.message } };
    }
    return {
      code: 3,
      report: {
        ...base,
        status: 'poll_unknown',
        message: error.message || 'LuluLab 视频拆解任务查询失败。',
      },
    };
  }
}

export function parseArgs(args) {
  const out = {
    language: 'zh',
    analysisOut: './Analysis.md',
    timelineOut: './Timeline.md',
    jsonOut: './analysis/breakdown.json',
    quoteOnly: false,
  };
  const names = {
    '--video': 'video',
    '--language': 'language',
    '--user-goal': 'userGoal',
    '--focus': 'focus',
    '--analysis-out': 'analysisOut',
    '--timeline-out': 'timelineOut',
    '--json-out': 'jsonOut',
    '--report': 'report',
    '--resume-task-id': 'resumeTaskId',
    '--uploaded-url': 'uploadedUrl',
    '--uploaded-mime': 'uploadedMime',
  };
  for (let i = 0; i < args.length; i++) {
    const name = args[i];
    if (name === '--quote-only') {
      out.quoteOnly = true;
      continue;
    }
    const value = args[++i];
    if (!value) throw Error(`缺少 ${name} 的值。`);
    if (names[name]) out[names[name]] = value;
    else throw Error(`未知参数：${name}`);
  }
  if (!out.video || (!out.quoteOnly && !out.report)) {
    throw Error(out.quoteOnly
      ? '需要 --video <参考视频路径>。'
      : '需要 --video <参考视频路径> 与 --report <报告路径>。');
  }
  return out;
}

const isMain = () => {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); }
  catch { return resolve(process.argv[1]) === fileURLToPath(import.meta.url); }
};

if (isMain()) {
  let code = 1, report;
  try {
    ({ code, report } = await execute(parseArgs(process.argv.slice(2))));
  } catch (error) {
    report = { status: 'invalid_input', taskId: '', message: error.message };
  }
  process.stdout.write(JSON.stringify(report) + '\n');
  process.exitCode = code;
}
