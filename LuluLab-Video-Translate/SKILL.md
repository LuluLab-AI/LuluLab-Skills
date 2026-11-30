---
name: LuluLab-Video-Translate
description: 使用 LuluLab 翻译视频并配音，支持口型同步、动态时长补偿、SRT 和可选译文硬字幕。 Translate and dub videos with LuluLab.
---

# LuluLab 视频翻译

独立 Skill 调用 [LuluLab 视频翻译工作台](https://www.lululab.ai/video/translate) 使用的 Customer API，共用同一账号的素材、积分和翻译任务。

## 对用户的沟通

- 用用户当前对话语言沟通。围绕源视频、目标语言、翻译选项、所需积分、任务进度和交付结果说明。上传本地视频前，说明「视频会上传到 LuluLab 进行翻译」。此前仅授权本地处理时，先确认用户允许云端处理。
- 在收集素材、报价、进度、报错和交付时，均不提及底层服务商、内部 API、后台任务编排或其他实现细节。把工具诊断转述为用户能理解的状态和可执行的下一步，避免直接粘贴原始日志或错误响应。

## 准备

- 使用 Node.js 20+ 和技能目录下的 `scripts/customer_translate.mjs`。API Key 从本机 `LULULAB_API_KEY` 读取。未配置时，提供 [LuluLab API Keys](https://www.lululab.ai/keys) 并请用户安全配置本机环境。凭证不放入命令行参数、配置文件或对话。
- 取得源视频和明确的目标语言。可使用本地文件或已有的本账号源素材 ID。
- 使用与网页相同的源语种自动识别和默认设置。口型同步和动态时长补偿开启，译文字幕烧录关闭。用户可以指定开关。烧录开关只决定是否把译文写进画面，SRT 由后端单独提供。原字幕擦除和手选音色属于其他流程。

## 提交前确认

拿到报价后，用 Markdown 表格请用户确认。中文列名固定为「项目」「当前配置」「可选配置」，其他语言使用对应译文。逐项填入这次请求的实际配置和报价，下表仅示范默认设置。

| 项目 | 当前配置 | 可选配置 |
| --- | --- | --- |
| 源视频 | 本次视频文件名或素材名称 | 更换视频 |
| 源语言 | 自动识别 | — |
| 目标语言 | 美式英语（示例） | 工作台支持的其他目标语言 |
| 动态时长补偿 | 开启 | 开启 / 关闭 |
| 口型同步 | 开启 | 开启 / 关闭 |
| 译文字幕烧录 | 关闭 | 开启 / 关闭 |
| 所需积分 | 本次实际报价 | — |

表格后请用户确认当前配置及积分支出，或指出要修改的项目。用户修改配置后，按更新后的配置重新报价并展示完整表格，确认后再提交。

## 执行

```sh
node <技能目录>/scripts/customer_translate.mjs upload --file <本地视频>
node <技能目录>/scripts/customer_translate.mjs quote --config request.json
node <技能目录>/scripts/customer_translate.mjs submit --config request.json --state task-state.json --max-credits <已授权积分上限>
node <技能目录>/scripts/customer_translate.mjs status --state task-state.json
node <技能目录>/scripts/customer_translate.mjs download --state task-state.json --video <输出.mp4> --srt <输出.srt>
```

`request.json` 包含上传返回的 `sourceFileId` 或已有素材 ID，及 `targetLanguage`（例如英语为 `en-US`）。可选布尔字段为 `lipSync`、`dynamicDuration`、`burnSubtitles`。目标语言以 [网页工作台](https://www.lululab.ai/video/translate) 为准。

1. 按「提交前确认」展示配置和报价。确认配置和积分支出已获授权，再提交一次。积分上限随请求发给 Customer，在实际预留积分前校验。
2. 使用保存的任务 ID 查询，直到完成、失败或服务阻塞。已存在且成功接受的任务可直接用 `status --id` 或 `download --id`。提交结果不明时使用 `list`，按状态文件中保存的源素材、目标语言、选项和提交时间核对同账户历史。只在唯一匹配时恢复该 ID；无法确认时先查明原提交。
3. 下载完成后交付实际保存的译后视频和可用的 SRT。若 SRT 暂不可下载，保留并交付已保存的视频，说明字幕状态；可用相同任务 ID 单独补下载。

已有本地旧版任务可按 [旧版流程](docs/LEGACY_LOCAL_WORKFLOW.md) 恢复。
