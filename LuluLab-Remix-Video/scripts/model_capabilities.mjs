export const MODEL_CAPABILITIES={
 'seedance-2-mini':{minDuration:4,maxDuration:15,resolutions:['480p','720p'],maxImages:9},
 'seedance-2-fast':{minDuration:4,maxDuration:15,resolutions:['480p','720p'],maxImages:9},
 'seedance-2':{minDuration:4,maxDuration:15,resolutions:['480p','720p'],maxImages:9},
 'seedance-2-5-flash':{minDuration:4,maxDuration:30,resolutions:['480p','720p'],maxImages:9},
 'seedance-2-5':{minDuration:4,maxDuration:30,resolutions:['480p','720p','1080p'],maxImages:9},
 'minimax-h3':{minDuration:4,maxDuration:15,resolutions:['720p','1440p'],maxImages:9},
 'wan-3':{minDuration:2,maxDuration:30,maxReferenceVideoDuration:15,maxCombinedVideoDuration:30,maxReferenceVideos:5,disallowReferenceVideoWithFirstLastFrame:true,resolutions:['480p','720p','1080p'],maxImages:9},
 'happywan':{minDuration:2,maxDuration:45,maxReferenceVideoDuration:45,maxReferenceVideos:10,resolutions:['480p','720p','1080p'],maxImages:50},
 'happywan-prime':{minDuration:2,maxDuration:45,maxReferenceVideoDuration:45,maxReferenceVideos:10,resolutions:['480p','720p','1080p'],maxImages:50},
 'google-omni':{minDuration:4,maxDuration:10,allowedDurations:[4,6,8,10],resolutions:['720p','1080p'],maxImages:5},
 'google-veo':{minDuration:8,maxDuration:8,resolutions:['720p'],maxImages:3},
 'grok-imagine-1-5-preview':{minDuration:1,maxDuration:15,resolutions:['480p','720p'],maxImages:7},
 'happyhorse-1-1':{minDuration:3,maxDuration:15,resolutions:['720p'],maxImages:1},
 'muse-video-20s':{minDuration:20,maxDuration:20,resolutions:['720p'],maxImages:4},
 'muse-video-40s':{minDuration:40,maxDuration:40,resolutions:['720p'],maxImages:4},
};
const aliases = {
 'seedance 2.5 fast':'seedance-2-5-flash','seedance 2 5 fast':'seedance-2-5-flash',
 'seedance 2.5 flash':'seedance-2-5-flash','seedance 2.5':'seedance-2-5',
 'wan 3.0':'wan-3','omini':'google-omni','omni':'google-omni','veo':'google-veo',
 'happy wan':'happywan','happy wan prime':'happywan-prime',
 'happy horse 1.1':'happyhorse-1-1','happyhorse 1.1':'happyhorse-1-1',
 'grok imagine 1.5 preview':'grok-imagine-1-5-preview',
};
export function normalizeModel(value) {
 const raw = String(value).trim();
 const key = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
 const id = key.replaceAll(' ', '-');
 if (Object.hasOwn(aliases, key)) return aliases[key];
 return Object.hasOwn(MODEL_CAPABILITIES, id) ? id : raw;
}
export function capability(model) {
 const id = normalizeModel(model);
 return Object.hasOwn(MODEL_CAPABILITIES, id) ? MODEL_CAPABILITIES[id] : null;
}
export function validateGeneration(model,duration,resolution='720p',options={}){
 const id=normalizeModel(model),limits=capability(id);
 if(!limits)throw new Error(`不支持的视频模型：${id}。`);
 const numeric=Number(duration);
 if(!Number.isFinite(numeric)||!Number.isInteger(numeric))throw new Error(`${id} Segment 时长必须是整数秒。`);
 if(limits.allowedDurations&&!limits.allowedDurations.includes(numeric))throw new Error(`${id} Segment 时长必须是 ${limits.allowedDurations.join('、')} 秒。`);
 if(numeric<limits.minDuration||numeric>limits.maxDuration)throw new Error(`${id} Segment 时长必须是 ${limits.minDuration}-${limits.maxDuration} 秒。`);
 if(!limits.resolutions.includes(resolution))throw new Error(`${id} 不支持 ${resolution}；允许分辨率：${limits.resolutions.join('、')}。`);
 const refDurations=Array.isArray(options.referenceVideoDurations)?options.referenceVideoDurations.map(Number):[];
 if(refDurations.some(d=>!Number.isFinite(d)||d<=0))throw new Error(`${id} 参考视频时长必须是大于 0 的数字（秒）。`);
 const refCount=Math.max(refDurations.length,Number(options.referenceVideoCount||0));
 const hasRefVideo=Boolean(options.hasReferenceVideo||refCount>0);
 if(hasRefVideo){
  if(limits.disallowReferenceVideoWithFirstLastFrame&&options.hasFirstOrLastFrame){
   throw new Error(`${id} 使用 referenceVideos（视频参考/编辑模式）时不能与首尾帧控制（first_frame / last_frame）混用。`);
  }
  if(limits.maxReferenceVideos&&refCount>limits.maxReferenceVideos){
   throw new Error(`${id} 最多支持传入 ${limits.maxReferenceVideos} 段参考视频，当前为 ${refCount} 段。`);
  }
  if(refDurations.length>0){
   const totalRefDuration=refDurations.reduce((sum,d)=>sum+d,0);
   if(limits.maxReferenceVideoDuration&&totalRefDuration>limits.maxReferenceVideoDuration){
    throw new Error(`${id} 参考视频总时长不能超过 ${limits.maxReferenceVideoDuration} 秒（当前 ${totalRefDuration.toFixed(2)} 秒）；请按镜头切点分段裁剪。`);
   }
   if(limits.maxCombinedVideoDuration&&totalRefDuration+numeric>limits.maxCombinedVideoDuration){
    throw new Error(`${id} 带参考视频时需满足「输入参考视频总时长 + 输出时长 ≤ ${limits.maxCombinedVideoDuration} 秒」（当前 ${totalRefDuration.toFixed(2)} + ${numeric} = ${(totalRefDuration+numeric).toFixed(2)} 秒）；1:1 等长编辑/复刻单段上限为 ${Math.floor(limits.maxCombinedVideoDuration/2)} 秒。`);
   }
  }
 }
 return {model:id,duration:numeric,resolution,...limits};
}
export function minimumSegmentCount(model,totalDuration,options={}){
 const limits=capability(model);
 if(!limits)throw new Error(`不支持的视频模型：${normalizeModel(model)}。`);
 let effectiveMax=limits.maxDuration;
 if(options.sameLengthReferenceVideo||options.mode==='edit'){
  effectiveMax=Math.min(
   limits.maxDuration,
   limits.maxReferenceVideoDuration??limits.maxDuration,
   limits.maxCombinedVideoDuration?Math.floor(limits.maxCombinedVideoDuration/2):limits.maxDuration,
  );
 }else if(options.referenceVideoDuration!=null){
  const refDur=Number(options.referenceVideoDuration);
  if(!Number.isFinite(refDur)||refDur<0)throw new Error(`${normalizeModel(model)} referenceVideoDuration 必须是非负数字（秒）。`);
  if(refDur>0){
   if(limits.maxReferenceVideoDuration&&refDur>limits.maxReferenceVideoDuration){
    throw new Error(`${normalizeModel(model)} 参考视频总时长不能超过 ${limits.maxReferenceVideoDuration} 秒（当前 ${refDur} 秒）。`);
   }
   if(limits.maxCombinedVideoDuration){
    effectiveMax=Math.min(limits.maxDuration,Math.floor(limits.maxCombinedVideoDuration-refDur));
   }
  }
 }
 if(effectiveMax<limits.minDuration){
  throw new Error(`${normalizeModel(model)} 当前参考视频时长下剩余可生成时长（${effectiveMax} 秒）小于最小生成时长 ${limits.minDuration} 秒。`);
 }
 return Math.max(1,Math.floor((Math.trunc(Number(totalDuration))+effectiveMax-1)/effectiveMax));
}
