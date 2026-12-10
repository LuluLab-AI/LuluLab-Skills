# 对标视频改编

## 服务门禁与单次提交

先完成本 Skill 的 LuluLab Key 预检（`scripts/check_lululab_api_key.py check`），再直接使用本 Skill 随包 Node.js LuluLab CLI（`scripts/lululab_cli.mjs`）上传对标视频并调用 `RecreateVideoPromptV3` 完成拆解；本 Skill 保持独立运行，不依赖任何其他 Skill。缺少 Key 时停止并提示用户配置，不能上传视频。

保留同一任务的状态记录与 taskId 恢复机制；状态未知或没有 taskId 时停止核查，禁止猜测未提交并再次上传或提交。错误信息脱敏。

## 读取重点

从 `videoBlueprint` 提炼：爆款逻辑的阶段拆解、爆款资产、逐镜头的画面/构图/角度/动作/产品状态/营销目的/停留原因/keyframes、替换产品时需保留的展示逻辑、视觉风格 DNA。

运行 `scripts/build_reference_ad_logic.py` 生成 `hook`、`stageSequence`、`proofMechanism`、`ctaMechanism`、`visualPatterns`、`strongestAssets`、`reusablePatterns`、`nonTransferableFacts`。最后一项必须覆盖原品牌、产品参数、价格、功效、促销、人物身份和具体承诺，只用于排除。

## Temporal → Spatial

视频以时间升级信息，Carousel 以滑动升级信息。把冲突、问题强化、产品亮相、操作、结果和购买引导重新创作成静态卡片；不是平均抽帧，也不是直接使用视频帧。每张目标卡最多绑定一个关键帧时间，且只参考构图、主体位置、冲突、角度和场景。

用 `scripts/extract_reference_frames.py` 抽取参考帧。参考帧不得作为最终广告图；最终视觉必须围绕用户产品重新生成。
