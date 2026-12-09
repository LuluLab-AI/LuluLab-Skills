# LuluLab-Remix-Video

Direct and recreate/remix videos with LuluLab — cloud reference-video breakdown (`VideoAnalyzeV1`), creative adaptation, anchor-image (`ImageGenV2`) and video (`VideoGenV2`) generation via the bundled LuluLab CLI, optional ElevenLabs voiceover, local `ffmpeg` assembly, and frame-by-frame visual review.

使用 LuluLab 导演并复刻/二创短视频：云端参考视频深度拆解（`VideoAnalyzeV1`）、创意改编、锚点图（`ImageGenV2`）与视频片段（`VideoGenV2`）生成、可选 ElevenLabs 配音、本地 `ffmpeg` 剪辑合成与逐帧视觉复核。

## Installation / 安装

```bash
npx skills add LuluLab-AI/LuluLab-Remix-Video
```

Or download/clone this repository into your Agent's skills directory as `LuluLab-Remix-Video`.

## Requirements / 环境要求

- Node.js 20+
- `ffmpeg` & `ffprobe` (for local assembly and visual frame review)
- LuluLab account authentication (handled via the bundled CLI scripts)

See [SKILL.md](SKILL.md) for the full workflow, craft playbooks, and CLI usage.
