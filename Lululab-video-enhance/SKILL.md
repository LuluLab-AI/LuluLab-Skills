---
name: Lululab-video-enhance
slug: lululab-video-enhance
version: 2.0.0
displayName: LuluLab 提升画质
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/Lululab-video-enhance
description: 用 LuluLab 提升已有视频的分辨率和清晰度，按需补帧到 30 或 60 FPS，通过与网页版一致的 Customer VideoTools API 执行。
---

# LuluLab 提升画质

在 LuluLab 画布中选择此技能时，使用[画布版指令](hosts/lululab/canvas-video-enhance/SKILL.md)处理当前对话引用的视频。以下流程适用于独立 Agent 会话。

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/customer_video_tool.mjs`（Node.js ≥20，无第三方依赖）直接调用与网页版提升画质（`/video/tools/enhance`）一致的 Customer VideoTools API，无需操作浏览器。

凭证从环境变量 `LULULAB_API_KEY` 读取（不在命令行参数或聊天中粘贴 Key）；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

- 输入视频时长须大于 0 秒且不超过 60 秒（支持 mp4 / mov / avi / mkv / flv / webm，最大 500MB）。
- `version`：`standard`（标准版，默认）、`generative`（大模型版）、`professional`（专业版）。
- `resolution`：`720p`、`1080p`（默认）、`2k`、`4k`（须高于源视频短边）。
- `fps`：`30`（默认）或 `60`。

请求配置示例（`request.json`）：

```json
{
  "sourceFileId": "upload 返回的 sourceFileId",
  "version": "standard",
  "resolution": "1080p",
  "fps": 30
}
```

执行命令：

```bash
node <技能根目录>/scripts/customer_video_tool.mjs upload --file <本地视频>
node <技能根目录>/scripts/customer_video_tool.mjs quote --config request.json
node <技能根目录>/scripts/customer_video_tool.mjs submit --config request.json --state task-state.json --max-credits <已授权积分上限>
node <技能根目录>/scripts/customer_video_tool.mjs status --state task-state.json
node <技能根目录>/scripts/customer_video_tool.mjs download --state task-state.json --output <输出.mp4>
```

提交前必须先运行 `quote`，向用户展示版本、目标分辨率、帧率及服务端返回的真实积分，取得明确授权后再传入 `--max-credits` 提交。若提交结果未知，先运行 `list` 核对同账户历史，避免重复提交。
