---
name: Lululab-brand-ad
slug: lululab-brand-ad
version: 2.0.0
displayName: LuluLab 品牌广告
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/Lululab-brand-ad
description: Plan and generate a brand ad video from brand assets, campaign message, and target audience.
compatibility: Requires the LuluLab canvas agent and its brand advertising workflow tools.
metadata:
  version: "3"
  title-zh: 品牌广告
  title-en: Brand ad
  description-zh: 根据品牌素材、受众和传播主张策划并生成品牌广告视频。
---

# 品牌广告

In the first user-facing reply for this skill in a conversation, include one short note in the conversation language: “For API access, sign in to [LuluLab API Keys](https://www.lululab.ai/keys) to get an API key. The canvas uses your signed-in account.” Keep the workflow moving. Share the link again if the user asks, and never ask them to paste a key in chat.

## Shared rules

Brand ad videos always use `BrandAdvertisingPromptV1 → VideoCreationV1`, matching the standalone Brand Ads page. The planner produces the complete video prompt, and the dispatcher segments, generates, and stitches each video.

Inspect visible brand and product facts from the supplied brand assets. Ask for at least one brand or product reference image if none are provided. Use only the supplied brand name, logo, colors, product appearance, campaign message, and approved wording; never invent claims or unverified endorsements. Place brand or product reference images before talent/presenter reference photos. When no talent reference photo is provided, the planner decides the on-screen presenter or visual subject.

Handle target market and spoken video language separately. Preserve any market or language explicitly specified by the user; when missing, US and `en-US` may be used as pending defaults for confirmation. When the user explicitly asks for no voice-over or dialogue, preserve that requirement in the creative brief. Conversation language is determined by the chat session and interface locale; always present configuration, pricing, and progress to the user in the conversation language.

Default to 1 video; other defaults and supported models come from Customer's `/models/video/product-ads` catalog, matching the standalone Brand Ads page. Supported `creativeType` values are `auto` (smart match), `brandStatement` (brand message), `brandStory` (brand story), `brandLifestyle` (lifestyle ad), and `creativeConcept` (creative concept). Honor the requested type; otherwise let the planner choose the best fit for the assets.

Use model ID `seedance-2-5-flash` for both Seedance 2.5 Fast and Seedance 2.5 Flash. Follow the catalog for supported models, aspect ratios, resolutions, durations, and per-model reference asset limits. Present the configuration and server-side credit estimate before submission, covering both script planning and video generation. Re-quote and re-confirm whenever settings change or cost increases.

## Canvas execution

Canvas uses the signed-in website session for auth, approval, and result sync. For a first proposal or after the user confirms creating a new proposal, call `prepare_canvas_brand_ad` with the `brandName`, known `campaignMessage`, `targetAudience`, `targetCountry`, `targetLanguage`, `creativeType`, and any explicitly requested specifications. Extract only grounded brand facts. Customer passes the user's raw creative brief directly to the planner, preserving requested tone, visual style, shots, voice-over, and final brand reveal. Use verified image file IDs from the current turn for `creatorImageIds`; remaining images are treated as brand or product references. Ask first if asset roles are ambiguous. Canvas submits one video per proposal.

When a pending proposal already exists, use `revise_product_video_proposal` to update only the fields requested by the user; if edit details are missing, pass only `question` so the follow-up stays bound to that proposal. When the user explicitly asks to create another separate brand ad video, call `request_new_product_video` to show the creation button—only create a second pending proposal after the user clicks it.

After planning completes, the canvas can display the actual prompt submitted to the generator. When the user only wants a concept, copy, or shot script, use `create_canvas_text`. When assets or essential details are missing, use `ask_user` in the conversation language. The canvas approval card shows brand details, assets, market and audience, creative type, generation specs, and credit breakdown. Customer submits the task only after the user approves the configuration and cost.

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/dispatcher_brand_ad.mjs`（Node.js ≥20，无第三方依赖）直接调用与网页版品牌广告一致的 Customer / Dispatcher 后端工作流（`/product-videos/plan` → `BrandAdvertisingPromptV1` → `/product-videos/generation-tasks` → `VideoCreationV1`）。

凭证从环境变量 `LULULAB_API_KEY` 读取（不在命令行参数或聊天中粘贴 Key）；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

请求配置示例（`request.json`，`brandImages` / `creatorImages` 填 `upload` 返回的对象）：

```json
{
  "brandName": "品牌或产品名称",
  "campaignMessage": "核心品牌主张或卖点",
  "targetAudience": "目标受众",
  "brandImages": [{"url": "https://asset.example/brand.png", "mimeType": "image/png"}],
  "creatorImages": [],
  "targetCountry": "United States",
  "targetLanguage": "en-US",
  "creativeType": "auto",
  "creativeRequirement": "",
  "model": "seedance-2-5-flash",
  "duration": 15,
  "count": 1,
  "aspectRatio": "9:16",
  "resolution": "480p",
  "generateAudio": true
}
```

支持 1～20 条视频，成片时长 4～60 秒（受所选模型目录限制）。仅接受真实 JPEG/PNG/WebP 图片（不支持 JFIF）；音频参考可通过 `--mime-type audio/mpeg` 上传。

执行命令：

```bash
node <技能根目录>/scripts/dispatcher_brand_ad.mjs models
node <技能根目录>/scripts/dispatcher_brand_ad.mjs upload --file <品牌参考图路径> --output asset_01.json
node <技能根目录>/scripts/dispatcher_brand_ad.mjs plan --config request.json
node <技能根目录>/scripts/dispatcher_brand_ad.mjs estimate --config request.json
node <技能根目录>/scripts/dispatcher_brand_ad.mjs submit --config request.json --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_brand_ad.mjs poll --state state.json
node <技能根目录>/scripts/dispatcher_brand_ad.mjs advance --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_brand_ad.mjs download --state state.json --output <交付目录>
```

提交前必须先运行 `plan` 与 `estimate`，向用户用交互语言展示完整配置摘要（品牌信息、素材、市场与受众、创意类型及可选项、生成规格）与服务端返回的真实积分预估（含策划与视频生成明细），取得明确确认后才能传入 `--generation-approved` 执行 `submit` 与 `advance`。生成阶段由 `/tasks/batch` 一次性冻结整批积分；网络响应未知时核对历史任务，不得删除 `state.json` 后重提。

