/** LuluLab host entry point. The website provides all authenticated operations. */
import { buildTask, https, recreationEditAspectRatio, recreationSegmentLimitMs, reference, resolveAudioMode, validateRecreationReferences, validateVideoSettings, WORKFLOWS } from './recreation_task.mjs';

function isChineseLocale(locale) {
  return typeof locale === 'string' && locale.trim().toLowerCase().startsWith('zh');
}

function prepare(config) {
  const zh = isChineseLocale(config?.interactionLocale);
  if (!Object.hasOwn(WORKFLOWS, config?.mode)) {
    throw Error(zh ? '请选择分镜复刻或元素替换。' : 'Choose storyboard recreation or element replacement.');
  }
  const { workflowId, input, editorSnapshot } = buildTask({ ...config, outputAudioMode: config.outputAudioMode ?? undefined });
  const { model, resolution, aspectRatio, duration, generateAudio } = editorSnapshot;
  return { workflowId, input, editorSnapshot, settings: { model, resolution, aspectRatio, duration, generateAudio,
    outputAudioMode: generateAudio ? 'generate' : 'mute' } };
}

function resume(checkpoint) {
  const { workflowId, input } = checkpoint;
  const valid = (workflowId === WORKFLOWS.storyboard && input?.recreateMode === 'storyboard')
    || (workflowId === WORKFLOWS.element_replace && input?.intentVersion === 'lululab.recreation.intent.v1'
      && input.recreateMode === undefined);
  if (!valid) {
    throw Error(isChineseLocale(checkpoint?.interactionLocale) ? '复刻方案已失效，请重新准备。' : 'The recreation proposal is no longer valid. Please prepare a new one.');
  }
  // Resume the quoted input verbatim, including after a package update.
  return { workflowId, input };
}

function revise({ workflowId, input, settings, editorSnapshot, interactionLocale }) {
  resume({ workflowId, input });
  const { model, resolution, aspectRatio } = settings;
  const storyboard = workflowId === WORKFLOWS.storyboard;
  const mode = storyboard ? 'storyboard' : 'element_replace';
  if (settings.outputAudioMode === undefined && typeof settings.generateAudio !== 'boolean') throw Error('Choose an audio setting for recreation.');
  const outputAudioMode = resolveAudioMode(settings);
  const generateAudio = outputAudioMode === 'generate';
  validateVideoSettings(mode, { ...settings, generateAudio });
  const voices = generateAudio ? (editorSnapshot?.selected?.voice ?? input.referenceAudios ?? input.assets?.referenceAudios ?? [])
    .map(file => reference(file, 'audio')) : [];
  const images = storyboard ? (input.product?.images?.length ?? 0) + (input.creator?.images?.length ?? 0) + (input.assets?.backgroundImages?.length ?? 0)
    : (input.referenceImages?.length ?? 0);
  validateRecreationReferences({ mode, model, images, audios: voices.length, interactionLocale });
  if (storyboard) {
    input.userConfig.model = model;
    input.assets.referenceAudios = voices;
    Object.assign(input.settings, { videoModel: model, resolution, aspectRatio, generateAudio });
  } else {
    Object.assign(input, { model, resolution, aspectRatio: recreationEditAspectRatio(model, aspectRatio),
      generateAudio, modelDurationLimitMs: model === 'wan-3' ? 15000 : recreationSegmentLimitMs(model) });
    if (voices.length) input.referenceAudios = voices;
    else delete input.referenceAudios;
  }
  if (editorSnapshot) {
    Object.assign(editorSnapshot, { model, resolution, aspectRatio, generateAudio });
    if (storyboard) {
      editorSnapshot.audioModes = { storyboard: 'generate' };
      editorSnapshot.recreationMuted = { storyboard: outputAudioMode === 'mute' };
    }
  }
  return { input, editorSnapshot };
}

function complete(task) {
  const { status, output, errorMessage } = task;
  const zh = isChineseLocale(task?.interactionLocale);
  if (status !== 'Succeeded') {
    const fallback = status === 'Cancelled'
      ? (zh ? '复刻已取消。' : 'Video recreation was cancelled.')
      : (zh ? '复刻未成功，请查看任务详情。' : 'Video recreation did not succeed. Check the task details.');
    return { status, error: errorMessage || fallback };
  }
  const video = output?.video;
  try {
    if (!video?.url || (video.mimeType && !video.mimeType.startsWith('video/'))) throw Error();
    https(video.url);
  } catch {
    return { status: 'Failed', error: zh ? '复刻已结束，但没有找到可播放的成片。' : 'Video recreation finished, but no playable output video was found.' };
  }
  return { status, video };
}

let request = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) request += chunk;

try {
  const { stage, data } = JSON.parse(request);
  const stages = { prepare, revise, resume, complete };
  if (!Object.hasOwn(stages, stage)) throw Error('Unknown recreation skill stage.');
  process.stdout.write(JSON.stringify({ result: stages[stage](data) }));
} catch (error) {
  process.stdout.write(JSON.stringify({ error: error.message }));
}
