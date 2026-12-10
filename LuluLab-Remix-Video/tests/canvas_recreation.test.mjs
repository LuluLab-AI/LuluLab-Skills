import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildTask } from '../hosts/lululab/canvas-recreation/recreation_task.mjs';

const source = { id: '12345678-1234-4321-8765-123456789abc', url: 'https://example.test/source.mp4', mimeType: 'video/mp4' };
const product = { url: 'https://example.test/product.png', mimeType: 'image/png' };
const person = { url: 'https://example.test/person.png', mimeType: 'image/png' };
const background = { url: 'https://example.test/background.png', mimeType: 'image/png' };
const voice = { url: 'https://example.test/voice.mp3', mimeType: 'audio/mpeg' };
const defaults = { mode: 'storyboard', source, sourceDuration: 12.25, interactionLocale: 'en-US' };
const builtIn = new URL('../../../LuluLab-service/customer/src/Customer.Web/BuiltInSkills/canvas-recreation/', import.meta.url);

function build(overrides = {}) {
  return buildTask({ ...defaults, ...overrides });
}

function invoke(stage, data) {
  const process = spawnSync(processPath, [fileURLToPath(new URL('run.mjs', builtIn))], {
    input: JSON.stringify({ stage, data }), encoding: 'utf8', timeout: 5000,
  });
  assert.ifError(process.error);
  assert.equal(process.status, 0, process.stderr);
  assert.equal(process.stderr, '');
  return JSON.parse(process.stdout);
}

const processPath = process.execPath;

test('storyboard defaults and model settings', () => {
  const { workflowId, input } = build();
  assert.equal(workflowId, 'StoryboardRecreationV1');
  assert.equal(input.settings.videoModel, 'seedance-2-5-flash');
  assert.equal(input.settings.resolution, '480p');
  assert.equal(input.settings.aspectRatio, '9:16');
  assert.equal(build({ model: 'wan-3' }).input.settings.resolution, '720p');
  for (const aspectRatio of ['16:9', '9:16', '1:1']) {
    for (const resolution of ['480p', '720p']) {
      assert.equal(build({ model: 'grok-imagine-1-5-preview', aspectRatio, resolution }).input.settings.aspectRatio, aspectRatio);
    }
  }
  assert.throws(() => build({ model: 'grok-imagine-1-5-preview', aspectRatio: '4:3' }), /aspect ratio/);
  assert.throws(() => build({ model: 'grok-imagine-1-5-preview', resolution: '1080p' }), /resolution/);
});

test('storyboard payload matches Dispatcher contract', () => {
  const { input } = build({ productImages: [product], personImages: [person], backgroundImages: [background],
    referenceAudios: [voice], requirement: ' Show details ', targetLanguage: 'en', targetCountry: 'US' });
  const shared = { interactionLocale: 'en-US', targetLanguage: 'en', targetCountry: 'US', customRequirement: 'Show details' };
  assert.deepEqual(input, {
    schemaVersion: 'lululab.recreate.video.v1', recreateMode: 'storyboard',
    benchmarkVideo: { url: source.url, mimeType: source.mimeType, assetId: source.id, duration: 12.25 },
    userConfig: { model: 'seedance-2-5-flash', sourceDuration: 12.25, targetDuration: 13, targetDurationSource: 'source_nearest_integer', ...shared },
    product: { mode: 'replace', images: [product] },
    creator: { mode: 'user_provided', images: [person] },
    assets: { backgroundMode: 'user_provided', backgroundImages: [background], referenceAudios: [voice] },
    settings: { videoModel: 'seedance-2-5-flash', durationMode: 'source', aspectRatio: '9:16', resolution: '480p', generateAudio: true, ...shared },
  });
});

for (const [mode, files, image] of [['creatorMode', 'personImages', person], ['backgroundMode', 'backgroundImages', background]]) {
  test(`storyboard validates ${mode}`, () => {
    assert.throws(() => build({ [mode]: 'invalid' }), new RegExp(mode));
    assert.throws(() => build({ [mode]: 'user_provided' }), /requires/);
    assert.throws(() => build({ [mode]: 'keep_source', [files]: [image] }), /user_provided/);
    assert.doesNotThrow(() => build({ [mode]: 'keep_source' }));
  });
}

test('element replacement audio modes and task contract', () => {
  const config = { mode: 'element_replace', model: 'wan-3', referenceAudios: [voice] };
  const { workflowId, input } = build(config);
  assert.equal(workflowId, 'ElementReplacementV1');
  assert.equal(input.sourceAssetId, source.id);
  assert.equal(input.sourceDurationMs, 12250);
  assert.equal(input.modelDurationLimitMs, 15000);
  assert.equal(input.generateAudio, true);
  assert.deepEqual(input.referenceAudios, [voice]);
  const muted = build({ ...config, outputAudioMode: 'mute' }).input;
  assert.equal(muted.generateAudio, false);
  assert.equal(muted.referenceAudios, undefined);
  assert.throws(() => build({ ...config, outputAudioMode: 'source' }), /generate or mute/);
});

function images(count) {
  return Array.from({ length: count }, (_, index) => ({ ...product, url: `https://example.test/${index}.png` }));
}

test('storyboard reserves an anchor image and supports one voice reference', () => {
  const config = { model: 'wan-3' };
  assert.doesNotThrow(() => build({ ...config, productImages: images(9) }));
  assert.throws(() => build({ ...config, productImages: images(10) }), /reference images, limit 9/);
  assert.throws(() => build({ ...config, referenceAudios: [voice, voice] }), /reference audio files, limit 1/);
});

for (const [label, overrides, error] of [
  ['JFIF', { productImages: [{ ...product, fileName: 'invalid.jfif', mimeType: 'image/jpeg' }] }, /JFIF/],
  ['GIF', { personImages: [{ ...person, mimeType: 'image/gif' }] }, /格式不支持/],
  ['expired media', { source: { ...source, expiresAt: '2000-01-01T00:00:00Z' } }, /expired/],
  ['HTTP media', { backgroundImages: [{ ...background, url: 'http://example.test/image.png' }] }, /HTTPS/],
  ['under 4 seconds', { sourceDuration: 3.999 }, /4–60/],
  ['over 60 seconds', { sourceDuration: 60.001 }, /4–60/],
  ['model image limit', { model: 'grok-imagine-1-5-preview', productImages: images(7) }, /reference images, limit 6/],
  ['promptOnly', { promptOnly: true }, /Prompt-only/],
]) {
  test(`rejects ${label}`, () => assert.throws(() => build(overrides), error));
}

test('source duration endpoints are inclusive', () => {
  assert.equal(build({ sourceDuration: 4 }).input.userConfig.sourceDuration, 4);
  assert.equal(build({ sourceDuration: 60 }).input.userConfig.sourceDuration, 60);
});

test('hosted process prepares, revises, and resumes the same proposal', () => {
  const prepared = invoke('prepare', { ...defaults, referenceAudios: [voice] });
  assert.equal(prepared.result?.workflowId, 'StoryboardRecreationV1');
  assert.equal(prepared.result.settings.model, 'seedance-2-5-flash');
  const revise = (checkpoint, settings) => {
    const response = invoke('revise', { ...checkpoint, settings });
    assert.ok(response.result, response.error);
    return { ...checkpoint, ...response.result };
  };
  const wan = revise(prepared.result, { model: 'wan-3', resolution: '720p', aspectRatio: '16:9', generateAudio: false });
  assert.equal(wan.input.settings.videoModel, 'wan-3');
  assert.equal(wan.input.settings.aspectRatio, '16:9');
  assert.equal(wan.input.settings.generateAudio, false);
  assert.deepEqual(wan.input.assets.referenceAudios, []);
  const unmuted = revise(wan, { model: 'wan-3', resolution: '720p', aspectRatio: '16:9', generateAudio: true });
  assert.deepEqual(unmuted.input.assets.referenceAudios, [voice]);
  assert.match(invoke('revise', { ...unmuted, settings: { model: 'grok-imagine-1-5-preview', resolution: '480p',
    aspectRatio: '1:1', generateAudio: true } }).error, /reference audio files/);
  const grok = revise(unmuted, { model: 'grok-imagine-1-5-preview', resolution: '480p', aspectRatio: '1:1', generateAudio: false });
  assert.equal(grok.input.settings.videoModel, 'grok-imagine-1-5-preview');
  assert.equal(grok.input.userConfig.model, grok.input.settings.videoModel);
  assert.equal(grok.editorSnapshot.aspectRatio, '1:1');
  const checkpoint = { workflowId: grok.workflowId, input: grok.input };
  assert.deepEqual(invoke('resume', checkpoint), { result: checkpoint });
  assert.match(invoke('resume', { ...checkpoint, workflowId: 'ElementReplacementV1', interactionLocale: 'en' }).error, /no longer valid/);
});

test('hosted process completes with a playable video', () => {
  const video = { url: 'https://example.test/result.mp4', mimeType: 'video/mp4' };
  assert.deepEqual(invoke('complete', { status: 'Succeeded', output: { video } }), { result: { status: 'Succeeded', video } });
});

for (const [locale, missing, failed, cancelled] of [
  ['en-US', /no playable output/, /did not succeed/, /was cancelled/],
  ['zh-CN', /没有找到可播放/, /复刻未成功/, /复刻已取消/],
]) {
  test(`hosted process reports unsuccessful completion in ${locale}`, () => {
    for (const [status, message] of [['Succeeded', missing], ['Failed', failed], ['Cancelled', cancelled]]) {
      const { result } = invoke('complete', { status, interactionLocale: locale, output: {} });
      assert.equal(result.status, status === 'Succeeded' ? 'Failed' : status);
      assert.match(result.error, message);
    }
  });
}

test('website package matches the independent skill byte for byte', () => {
  for (const filename of ['SKILL.md', 'run.mjs', 'recreation_task.mjs']) {
    assert.deepEqual(readFileSync(new URL(filename, builtIn)),
      readFileSync(new URL(`../hosts/lululab/canvas-recreation/${filename}`, import.meta.url)), filename);
  }
  assert.throws(() => readFileSync(new URL('LuluLab-Recreate-Video.md', builtIn)), { code: 'ENOENT' });
});
