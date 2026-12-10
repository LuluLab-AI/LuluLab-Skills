import { resolveRouteSelection } from './video_routes.mjs';

export const guid = value => typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const imageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
export function validateReferenceImage(mimeType, name = '') {
  if (!imageMimeTypes.has(String(mimeType ?? '').toLowerCase().split(';')[0].trim()) || /\.jfif(?:$|[?#])/i.test(name))
    throw Error(`参考图「${name || '未命名图片'}」格式不支持。请转换为 JPG、PNG 或 WebP 后重新上传；不支持 JFIF。`);
}
export function url(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw Error('Media must use HTTPS without credentials.');
  return parsed.href;
}
export function refs(files = [], mediaType = 'image') {
  if (!Array.isArray(files)) throw Error('References must be arrays.');
  return files.map(file => {
    if (mediaType === 'image') validateReferenceImage(file?.mimeType, file?.fileName || file?.attributes?.fileName || file?.name || file?.url || file?.location);
    else if (!file?.mimeType?.startsWith(`${mediaType}/`)) throw Error(`Expected uploaded ${mediaType} references.`);
    const expiredAt = file.expiredAt || file.expiresAt;
    if (expiredAt && (!Number.isFinite(Date.parse(expiredAt)) || Date.parse(expiredAt) <= Date.now())) throw Error('Reference image expired.');
    return { url: url(file.location ?? file.url), mimeType: file.mimeType, ...(expiredAt ? { expiredAt } : {}) };
  });
}
function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw Error(`Invalid ${label}: ${min}–${max}.`);
  return value;
}
function videoCreativeBrief(c) {
  const labels = { productPitch: '口播带货', storyDrivenAd: '剧情带货', lifestyleSeeding: '场景种草' };
  const text = value => String(value ?? '').trim();
  if (c.materialDescriptions !== undefined && !Array.isArray(c.materialDescriptions)) throw Error('materialDescriptions must be an array.');
  return [
    c.creativeType === 'auto' ? '创意类型：智能推荐；根据商品与素材从口播带货、剧情带货、场景种草中选择。' : `创意类型：${labels[c.creativeType]}`,
    `口播语言：${c.targetLanguage}；使用该语言的自然口语。`,
    `画面比例：${c.aspectRatio}`, `视频分辨率：${c.resolution}`,
    text(c.category) ? `商品类目：${text(c.category)}` : '',
    text(c.features) ? `产品特性：${text(c.features)}` : '',
    text(c.usageScenarios) ? `使用场景：${text(c.usageScenarios)}` : '',
    ...(c.materialDescriptions ?? []).map((value, index) => text(value) ? `素材${index + 1}：${text(value)}` : ''),
    text(c.creativeRequirement),
  ].filter(Boolean).join('\n');
}
function videoPromptWithVoiceReference(prompt, c) {
  if (!c.referenceAudios?.length) return prompt;
  prompt = prompt.replace(/\n\n【系统音色参考规则】[\s\S]*?【系统音色参考规则结束】$/, '');
  if (c.generateAudio === false) return prompt;
  const rule = "人物说话音色仅参考独立添加的音频素材；默认使用@audio1，多声音时按创作文案明确指定的音频与人物对应关系使用。独立音频的音色优先于任何参考视频中的人声，忽略参考视频原声的音色，不得混合两者。参考视频仍用于人物形象与表现参考。";
  return `${prompt}\n\n【系统音色参考规则】${rule}仅参考人声身份、音色和自然发声特点，不照搬参考素材中的台词、背景音乐或环境声。台词、语言与是否口播遵循本次创作文案，不得因存在声音参考而新增口播。同一人物在所有分段中保持相同音色；每个含该人物口播的分段都必须保留对应的音色参考来源及优先级。以上音色来源优先级覆盖创作文案中与其冲突的音色来源要求。【系统音色参考规则结束】`;
}

export function buildPlan(config, capabilities) {
  if (config?.kind !== 'video') throw Error('This skill requires kind=video.');
  const c = { targetCountry: '美国', targetLanguage: 'en-US', creativeRequirement: '', ...config };
  if (c.routeConfig != null) {
    const { routeConfig } = resolveRouteSelection([], c.routeConfig);
    if (!routeConfig) throw Error('Selected video routes are invalid.');
    c.routeConfig = routeConfig;
  } else {
    delete c.routeConfig;
  }
  if (!['video', 'image'].includes(c.kind)) throw Error('kind must be video or image.');
  c.productImages = refs(c.productImages); c.creatorImages = refs(c.creatorImages);
  if (c.kind === 'video') {
    c.referenceAudios = refs(c.referenceAudios, 'audio');
  }
  if (!c.productImages.length) throw Error('Product images are required.');
  if (c.creatorImages.length > 1 && c.kind === 'image') throw Error('Frontend image mode supports one creator image.');
  if (typeof c.creativeRequirement !== 'string') throw Error('creativeRequirement must be text.');
  if (c.kind === 'video') {
    if (!capabilities?.defaults || !Array.isArray(capabilities.models)) throw Error('Product video capabilities are unavailable.');
    const defaults = capabilities.defaults;
    c.model ??= defaults.model;
    c.model = Object.hasOwn(capabilities.aliases, c.model) ? capabilities.aliases[c.model] : c.model;
    const model = capabilities.models.find(item => item.id === c.model);
    if (!model) throw Error('Unsupported commerce model.');
    c.aspectRatio ??= model.aspectRatios.includes(defaults.aspectRatio) ? defaults.aspectRatio : model.aspectRatios[0];
    c.resolution ??= model.resolutions.includes(defaults.resolution) ? defaults.resolution : model.resolutions[0];
    c.duration ??= defaults.duration;
    c.generateAudio ??= defaults.generateAudio;
    c.count ??= 1;
    c.creativeType ??= 'auto';
    integer(c.duration, capabilities.minDuration, capabilities.maxDuration, 'duration');
    integer(c.count, 1, 20, 'video count');
    if (!['auto', 'productPitch', 'storyDrivenAd', 'lifestyleSeeding'].includes(c.creativeType)) throw Error('Invalid creativeType.');
    if (!model.aspectRatios.includes(c.aspectRatio) || !model.resolutions.includes(c.resolution)) throw Error('Unsupported model settings.');
    if (typeof c.generateAudio !== 'boolean') throw Error('generateAudio must be boolean.');
    const images = c.productImages.length + c.creatorImages.length;
    const audios = c.referenceAudios.length;
    for (const [kind, actual, limit] of [['reference images', images, model.maxImages],
      ['reference audio files', audios, model.maxAudios], ['total references', images + audios, model.total]]) {
      if (limit !== undefined && actual > limit) {
        const unsupported = limit === 0 ? ' The selected model does not support these references.' : '';
        throw Error(`${model.id} (product_video): ${actual} ${kind}, limit ${limit}.${unsupported} Remove ${actual - limit}.`);
      }
    }
    if (model.audioNeedsVisual && audios && !images)
      throw Error(`${model.id} (product_video): ${audios} reference audio files, limit 0 without an image. Remove ${audios} or add a reference image.`);
    const assetItems = (originals, normalized) => normalized.map((file, index) => {
      const asset = { ...originals[index], ...file }, name = asset.fileName || `Reference ${index + 1}`;
      return { id: asset.id || file.url, asset, name, url: file.url };
    });
    const markets = [['US', '美国', 'United States'], ['CN', '中国', 'China'], ['GB', '英国', 'United Kingdom'],
      ['EU', '欧洲', 'Europe'], ['LATAM', '拉丁美洲', 'Latin America'], ['SEA', '东南亚', 'Southeast Asia'],
      ['AS', '亚洲', 'Asia'], ['AU', '澳大利亚', 'Australia'], ['ME', '中东', 'Middle East']];
    const region = markets.find(market => market.includes(c.targetCountry))?.[0] ?? c.targetCountry;
    const editorSnapshot = { productName: c.productName ?? '', creativeNotes: [c.sellingPoints ? `卖点：${c.sellingPoints}` : '', c.targetAudience ? `目标受众：${c.targetAudience}` : '', videoCreativeBrief(c).split('\n').slice(4).join('\n')].filter(Boolean).join('\n'),
      productAssets: assetItems(config.productImages, c.productImages), characterAssets: assetItems(config.creatorImages ?? [], c.creatorImages),
      voiceAssets: assetItems(config.referenceAudios ?? [], c.referenceAudios), region, language: c.targetLanguage,
      videoType: { auto: '智能匹配', productPitch: '口播带货', storyDrivenAd: '剧情带货', lifestyleSeeding: '场景种草' }[c.creativeType],
      videoCount: c.count, model: c.model, aspectRatio: c.aspectRatio, resolution: c.resolution,
      duration: c.duration, generateAudio: c.generateAudio, mentionBindings: [] };
    return { config: c, task: { workflowId: 'SalesVideoPromptV3', editorSnapshot, input: {
      model: c.model, duration: c.duration, videoCount: c.count, aspectRatio: c.aspectRatio,
      resolution: c.resolution, generateAudio: c.generateAudio,
      referenceImages: [...c.productImages, ...c.creatorImages], creativeType: c.creativeType,
      salesRegion: c.targetCountry, speechLanguage: c.targetLanguage,
      productInfo: { name: (c.productName ?? '').trim(), category: (c.category ?? '').trim(), features: (c.features ?? '').trim(),
        sellingPoints: (c.sellingPoints ?? '').trim(), targetAudience: (c.targetAudience ?? '').trim(), usageScenarios: (c.usageScenarios ?? '').trim() },
      creativeBrief: videoCreativeBrief(c),
    } } };
  }
  c.aspectRatio ??= '9:16';
  c.model ??= 'gpt-image-2-5-sunburst'; c.resolution ??= '1K'; c.count ??= 9;
  integer(c.count, 1, 10, 'image count');
  if (!['gpt-image-2-5-sunburst', 'gpt-image-2-5-flare'].includes(c.model) || !['1K', '2K', '4K'].includes(c.resolution)
    || !['9:16', '3:4', '4:5', '1:1', '16:9'].includes(c.aspectRatio)) throw Error('Unsupported frontend image settings.');
  if (c.creativeMode && c.creativeMode !== 'original') throw Error('Benchmark adaptation uses the legacy workflow; the frontend supports original images.');
  return { config: c, task: { workflowId: 'ProductImagePromptV1', input: {
    productBrief: { productName: c.productName ?? '', sellingPoints: Array.isArray(c.sellingPoints) ? c.sellingPoints : (c.sellingPoints ?? '').split('\n').filter(Boolean),
      targetCountry: c.targetCountry, targetAudience: c.targetAudience ?? '', productImages: c.productImages },
    creativeRequirement: c.creativeRequirement,
    userConfig: { creativeMode: 'original', cardsPerSet: c.count, aspectRatio: c.aspectRatio,
      targetLanguage: c.targetLanguage, storyStyle: 'storyDrivenCarousel', imageStyle: 'storyDrivenCarousel' },
    creatorBrief: { creatorMode: c.creatorImages.length ? 'provided' : 'none', creatorImages: c.creatorImages },
  } } };
}
export function record(value) { return typeof value === 'string' ? JSON.parse(value) : value; }
export function generationTasks(plan, planning) {
  if (planning.status !== 'Succeeded' || !guid(planning.id)) throw Error('Planning has not succeeded.');
  const root = record(planning.output), payload = record(root?.output) ?? root;
  if (!payload || root.success === false || payload.success === false) throw Error('Planning output indicates failure.');
  const c = plan.config, images = [...c.productImages, ...c.creatorImages];
  if (c.kind === 'video') {
    const entries = Array.isArray(payload.videos) ? payload.videos : c.count === 1 ? [payload] : [];
    if (entries.length !== c.count) throw Error('Video plan count mismatch.');
    const seen = new Set();
    return entries.map((entry, index) => {
      const v = record(entry), p = record(v?.videoPrompt);
      if ((Array.isArray(payload.videos) && v.videoId !== index + 1) || p?.duration !== c.duration || !p?.prompt?.trim() || !p?.summary?.trim()) throw Error('Invalid full video plan.');
      const signature = p.prompt.replace(/\s+/g, '');
      if (seen.has(signature)) throw Error('Duplicate video plans.'); seen.add(signature);
      return { workflowId: 'VideoCreationV1', editorSnapshot: { ...plan.task.editorSnapshot, planningTaskId: planning.id }, input: { taskType: 'reference', model: c.model, aspectRatio: c.aspectRatio,
        resolution: c.resolution, duration: c.duration, generateAudio: c.generateAudio, prompt: videoPromptWithVoiceReference(p.prompt, c), referenceImages: images,
        ...(c.routeConfig ? { routeConfig: structuredClone(c.routeConfig) } : {}),
        ...(c.referenceAudios?.length ? { referenceAudios: c.referenceAudios } : {}) },
        attributes: { saveGeneratedAssets: true, creationSource: 'commerce' } };
    });
  }
  const cards = record(payload.imagePrompts)?.cards;
  if (!Array.isArray(cards) || cards.length !== c.count) throw Error('Image plan count mismatch.');
  return cards.map((card, index) => {
    card = record(card);
    if (!card?.prompt?.trim()) throw Error('Empty card prompt.');
    return { workflowId: 'ImageGenV2', input: { model: c.model, prompt: card.prompt, aspectRatio: c.aspectRatio,
      resolution: c.resolution, referenceImages: images }, attributes: { saveGeneratedAssets: true,
      creationSource: 'shoppable-images', parentTaskId: planning.id, cardIndex: index } };
  });
}

export function estimateItems(plan) {
  const { kind, model, resolution, duration, count, routeConfig } = plan.config;
  if (kind === 'image') return [{ workflowId: 'ProductImagePromptV1' }, { workflowId: 'ImageGenV2', input: { model, resolution, imageCount: count } }];
  // Match salesVideoCreditEstimateItems: at most ten videos per estimate item.
  return [{ workflowId: 'SalesVideoPromptV3' }, ...Array.from({ length: Math.ceil(count / 10) }, (_, index) => ({
    workflowId: 'VideoCreationV1', input: {
      model, resolution, duration, videoCount: Math.min(10, count - index * 10),
      ...(routeConfig ? { routeConfig: structuredClone(routeConfig) } : {}),
    },
  }))];
}
