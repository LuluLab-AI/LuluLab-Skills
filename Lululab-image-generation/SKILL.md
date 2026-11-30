---
name: Lululab-image-generation
slug: lululab-image-generation
version: 1.0.0
displayName: LuluLab 图片生成
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/Lululab-image-generation
description: Create an image node from a brief and references
metadata:
  host: LuluLab canvas
  version: "1"
  title-zh: 图片生成
  title-en: Image generation
  description-zh: 根据描述和参考素材创建图片节点
---

In the first user-facing reply for this skill in a conversation, include one short note in the conversation language: “For API access, sign in to [LuluLab API Keys](https://www.lululab.ai/keys) to get an API key. The canvas uses your signed-in account.” Keep the workflow moving. Share the link again if the user asks, and never ask them to paste a key in chat.

Prepare one image node using the user's current brief and owned canvas references. Write a complete prompt without inventing product facts. Show the node, model, specifications and authoritative credit quote before generation. Use prepare_canvas_image only for an image request.

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/dispatcher_image.mjs`（Node.js ≥20，无第三方依赖）直接调用 Customer / Dispatcher `ImageGenV2` 工作流。

凭证从环境变量 `LULULAB_API_KEY` 读取；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

请求配置示例（`request.json`）：

```json
{
  "prompt": "完整的英文或中文生图提示词",
  "referenceImages": [],
  "model": "gpt-image-2-5-sunburst",
  "resolution": "1K",
  "aspectRatio": "1:1",
  "count": 1
}
```

执行命令：

```bash
node <技能根目录>/scripts/dispatcher_image.mjs upload --file <参考图路径> --output asset.json
node <技能根目录>/scripts/dispatcher_image.mjs estimate --config request.json
node <技能根目录>/scripts/dispatcher_image.mjs submit --config request.json --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_image.mjs poll --state state.json
node <技能根目录>/scripts/dispatcher_image.mjs download --state state.json --output <交付目录>
```

提交前必须先运行 `estimate`，展示模型、分辨率、画幅、张数及服务端真实积分预估并取得明确确认后，再传入 `--generation-approved` 提交。

