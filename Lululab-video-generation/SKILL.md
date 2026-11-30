---
name: Lululab-video-generation
slug: lululab-video-generation
version: 1.0.0
displayName: LuluLab 视频生成
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/Lululab-video-generation
description: Create a video node from a brief and references
metadata:
  host: LuluLab canvas
  version: "1"
  title-zh: 视频生成
  title-en: Video generation
  description-zh: 根据描述和参考素材创建视频节点
---

In the first user-facing reply for this skill in a conversation, include one short note in the conversation language: “For API access, sign in to [LuluLab API Keys](https://www.lululab.ai/keys) to get an API key. The canvas uses your signed-in account.” Keep the workflow moving. Share the link again if the user asks, and never ask them to paste a key in chat.

Prepare one short video node using the user's current brief and owned canvas references. Write a complete prompt without inventing product facts. Show the node, model, specifications and authoritative credit quote before generation. Use prepare_canvas_video only for a video request.

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/dispatcher_video.mjs`（Node.js ≥20，无第三方依赖）直接调用 Customer / Dispatcher `VideoGenV2` 工作流。

凭证从环境变量 `LULULAB_API_KEY` 读取；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

请求配置示例（`request.json`）：

```json
{
  "prompt": "完整的视频生成提示词",
  "referenceImages": [],
  "referenceVideos": [],
  "referenceAudios": [],
  "model": "seedance-2-fast",
  "resolution": "720p",
  "aspectRatio": "9:16",
  "duration": 5,
  "generateAudio": true,
  "count": 1
}
```

执行命令：

```bash
node <技能根目录>/scripts/dispatcher_video.mjs upload --file <素材路径> --output asset.json [--mime-type video/mp4|audio/mpeg]
node <技能根目录>/scripts/dispatcher_video.mjs estimate --config request.json
node <技能根目录>/scripts/dispatcher_video.mjs submit --config request.json --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_video.mjs poll --state state.json
node <技能根目录>/scripts/dispatcher_video.mjs download --state state.json --output <交付目录>
```

提交前必须先运行 `estimate`，展示模型、清晰度、比例、时长、声音开关、条数及服务端真实积分预估并取得明确确认后，再传入 `--generation-approved` 提交。

