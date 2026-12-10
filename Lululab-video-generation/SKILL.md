---
name: Lululab-video-generation
slug: lululab-video-generation
version: 1.1.0
displayName: LuluLab 视频生成
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/Lululab-video-generation
description: Create a video node from a brief and references
metadata:
  host: LuluLab canvas
  version: "2"
  title-zh: 视频生成
  title-en: Video generation
  description-zh: 根据描述和参考素材创建视频节点
---

In the first user-facing reply for this skill in a conversation, include one short note in the conversation language: “For API access, sign in to [LuluLab API Keys](https://www.lululab.ai/keys) to get an API key. The canvas uses your signed-in account.” Keep the workflow moving. Share the link again if the user asks, and never ask them to paste a key in chat.

Prepare one short video node using the user's current brief and owned canvas references. Write a complete prompt without inventing product facts. Show the node, model, specifications and authoritative credit quote before generation. Use prepare_canvas_video only for a video request.

When the proposal offers Smart Route, show available routes and their credit rates, the selected retry order, and the credit reservation shown by the quote. Up to three selected routes are attempted from lowest to highest price, with official direct service available as a fallback. Failed routes charge zero credits. The system reserves credits at the highest selected rate and refunds the difference after settlement at the successful route's rate.

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/dispatcher_video.mjs`（Node.js ≥20，无第三方依赖）直接调用 Customer / Dispatcher `VideoGenV2` 工作流。

凭证从环境变量 `LULULAB_API_KEY` 读取；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

按模型选择整数秒时长：

| 模型 ID | 时长（秒） |
| --- | --- |
| `seedance-2`、`seedance-2-fast`、`seedance-2-mini`、`minimax-h3` | 4–15 |
| `seedance-2-5`、`seedance-2-5-flash`、`magi-2` | 4–30 |
| `wan-3` | 2–30 |
| `happywan`、`happywan-prime` | 2–45 |
| `google-veo` | 8 |
| `google-omni` | 4、6、8、10 |
| `grok-imagine-1-5-preview` | 1–15 |
| `happyhorse-1-1` | 3–15 |
| `muse-video-20s`、`muse-video-40s` | 分别为 20、40 |

其他新模型的 1–60 秒配置交由服务端校验。MiniMax H3 请求使用 `720p` 或 `1440p`，线路目录分别按 `768p`、`2k` 查询。`taskType: "frames"` 可填写 `firstFrame`、`lastFrame`。HappyWan 和 HappyWan Prime 使用参考视频时，填入 `referenceVideoDuration`（输入参考视频总秒数，上限 45 秒）用于计费。

省略 `routeConfig` 默认启用 Smart Route，自动选最多 3 条可用线路，优先选择低价并保留可用的官方直连兜底。可写入 `"routeConfig": {"routeIds": ["线路ID"]}` 手动选路，或写入 `"routeConfig": null` 仅走官方直连。查询不到可用线路时回退官方直连。查询带视频参考的线路时加 `--has-video-ref`。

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
node <技能根目录>/scripts/dispatcher_video.mjs routes --model happywan --resolution 720p --has-video-ref
node <技能根目录>/scripts/dispatcher_video.mjs upload --file <素材路径> --output asset.json [--mime-type video/mp4|audio/mpeg]
node <技能根目录>/scripts/dispatcher_video.mjs estimate --config request.json
node <技能根目录>/scripts/dispatcher_video.mjs submit --config request.json --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_video.mjs poll --state state.json
node <技能根目录>/scripts/dispatcher_video.mjs download --state state.json --output <交付目录>
```

提交前必须先运行 `estimate`。展示模型、清晰度、比例、时长、声音开关、条数、`routeSummary` 中的可用线路及积分单价、节省比例、本次选中的线路尝试顺序，以及服务端预估的预冻结上限积分。说明最多 3 条线路按价格从低到高尝试，失败线路 0 扣费，按最高单价预冻结，最终按实际成功线路结算并退回差额。把已报价的线路 ID（官方直连时用 `null`）写回请求，取得明确确认后再传入 `--generation-approved`，避免重新选路改变报价。

