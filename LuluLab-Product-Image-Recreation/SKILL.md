---
name: LuluLab-Product-Image-Recreation
slug: lululab-product-image-recreation
version: 2.0.0
displayName: LuluLab 商品图复刻
homepage: https://github.com/LuluLab-AI/LuluLab-Skills/tree/main/LuluLab-Product-Image-Recreation
description: 以用户自己的商品图替换参考版式中的产品并生成电商图片，通过与网页版商品图复刻一致的 Customer/Dispatcher ImageGenV2 工作流执行。
---

# LuluLab 商品图复刻

在 LuluLab 画布的「创作图片」中选择「商品图复刻」时，使用[画布版指令](hosts/lululab/canvas-product-image-recreation/SKILL.md)，引用商品图和版式参考图后在画布内准备生成方案。

## 独立 Agent 执行

在独立 Agent（如 Claude Code / Codex）运行时，通过 `scripts/dispatcher_image_clone.mjs`（Node.js ≥20，无第三方依赖）直接调用与网页版商品图复刻（`/image/clone`）一致的 Customer / Dispatcher `ImageGenV2` 工作流（`creationSource: "product-image-clone"`），无需操作浏览器。

凭证从环境变量 `LULULAB_API_KEY` 读取（不在命令行参数或聊天中粘贴 Key）；若缺失或无效，引导用户登录 [LuluLab API Keys](https://www.lululab.ai/keys) 获取并配置。默认 Customer API 为 `https://customer.lululab.ai`，可通过 `LULULAB_API_BASE_URL` 指定测试环境。

- `productImages`：1～4 张商品照片（仅 JPG/PNG/WebP，不支持 JFIF）。
- `layoutReferences`：1～20 张版式参考图，每张参考图各生成一张结果。
- `cloneLevel`：`layout`（参考排版，默认）或 `high`（高度复刻）。
- `copyLanguage`：目标文案语言（如 `en-US`、`zh-CN`）；不需要营销文案时传 `none`（仅保留商品包装自带文字）。
- `model`：`gpt-image-2-5-sunburst`（默认）或 `gpt-image-2-5-flare`；`resolution`：`1K` / `2K`（默认） / `4K`；`aspectRatio`：`1:1`（默认）、`9:16`、`16:9`、`4:3`、`3:4`、`3:2`、`2:3`、`5:4`、`4:5` 等。

请求配置示例（`request.json`）：

```json
{
  "productImages": [{"url": "https://asset.example/product.png", "mimeType": "image/png"}],
  "layoutReferences": [{"url": "https://asset.example/layout.png", "mimeType": "image/png"}],
  "sellingPoints": "用户提供的真实商品卖点",
  "requirements": "",
  "cloneLevel": "layout",
  "targetMarket": "United States",
  "copyLanguage": "en-US",
  "model": "gpt-image-2-5-sunburst",
  "resolution": "2K",
  "aspectRatio": "1:1"
}
```

执行命令：

```bash
node <技能根目录>/scripts/dispatcher_image_clone.mjs upload --file <图片路径> --output asset.json
node <技能根目录>/scripts/dispatcher_image_clone.mjs estimate --config request.json
node <技能根目录>/scripts/dispatcher_image_clone.mjs submit --config request.json --state state.json --generation-approved
node <技能根目录>/scripts/dispatcher_image_clone.mjs poll --state state.json
node <技能根目录>/scripts/dispatcher_image_clone.mjs download --state state.json --output <交付目录>
```

提交前必须先运行 `estimate`，向用户展示待生成张数、模型、分辨率、画幅、复刻程度、文案语言及服务端返回的真实总积分，取得明确确认后才能传入 `--generation-approved` 提交。网络响应未知时核对历史任务，不得删除 `state.json` 后重提。
