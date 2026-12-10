# LuluLab CLI Execution (`VideoAnalyzeV1`, `ImageGenV2` & `VideoGenV2`)

This skill bundles the zero-dependency LuluLab Node.js CLI under `<skill-root>/scripts/`
(relative to this file: `../../scripts/`). Node.js ≥ 20 is required; no `npm install` is needed.

## Bundled scripts

- `scripts/lululab_cli.mjs` — Core client (`LuluLabClient`, `resolveApiKey`, CLI entrypoint)
- `scripts/lululab_analyze.mjs` — Safe cloud reference-video breakdown (`VideoAnalyzeV1`) with lock, receipt, polling, and `Analysis.md`/`Timeline.md` output
- `scripts/lululab_image_generate.mjs` — Safe single-image runner (`ImageGenV2`) with lock, receipt, polling, and download
- `scripts/local_video_cli_lululab.mjs` — Task polling (`pollTask`), media extraction (`media`), and download (`downloadMedia`)
- `scripts/credit_batch.mjs` — Atomic batch quoting (`/billing/quotes`) and available-balance validation
- `scripts/model_capabilities.mjs` — Model parameter validation helpers

## 1. Credentials & balance check

Credentials resolve automatically from `LULULAB_API_KEY` (or `~/.lululab/config.json`).
Default API base URL is `https://customer.lululab.ai` (override with `LULULAB_API_BASE_URL`).
Never print or pass API keys in command arguments or chat.

If credentials are missing or invalid, guide the user to get an API key at
[LuluLab API Keys](https://www.lululab.ai/keys) and configure `LULULAB_API_KEY` locally.

Check current balance:

```bash
node <skill-root>/scripts/lululab_cli.mjs user --credits
```

## 2. Upload local reference media

Upload local reference images (real JPEG, PNG, or WebP) or reference videos (MP4/MOV):

```bash
node <skill-root>/scripts/lululab_cli.mjs upload /path/to/file.png
```

Returns `{ "url": "https://...", "mimeType": "image/png" }` (or `video/mp4`).

## 3. Quote credits before paid calls

Always query live pricing via the bundled CLI `quote` / `quote-batch` commands (backed by
`/billing/quotes`) before submitting paid tasks (`VideoAnalyzeV1`, `ImageGenV2`, or `VideoGenV2`)
and confirm the estimated credits with the user. Never estimate credits with hardcoded local rates.

The public command below shows available lines, credit rates, savings, and the default selection.

```bash
node <skill-root>/scripts/lululab_cli.mjs routes --model happywan --resolution 720p --has-video-ref
```

Omitting `input.routeConfig` lets quote and submit automatically select up to three available lines,
prioritizing low rates and retaining an available official direct fallback. A missing or empty
directory falls back to official direct service. Use `{"routeIds":["<route-id>"]}` to select lines
or set `input.routeConfig` to `null` for official direct service. For video workflows, read each
quote's `routeSummary` and show available credit rates, the selected try order, and the quoted
maximum reservation. The system attempts routes from cheapest to most expensive, charges zero
credits for failed routes, reserves at the highest selected rate, and refunds the difference
after settlement at the successful rate. Carry the quoted IDs (or `null` for official direct
service) into the submission input to preserve the selection the user approved.

- Single task quote (returns `quoteId`, `credits`, `breakdown`, `expiresAt`, `availableCredits`,
  and `sufficient`):
  ```bash
  node <skill-root>/scripts/lululab_cli.mjs quote \
    --workflow-id VideoGenV2 \
    --input '{"model":"seedance-2-fast","prompt":"...","duration":12,"aspectRatio":"9:16","resolution":"480p","referenceImages":[...],"referenceVideos":[...]}'
  ```
- Batch quote (e.g. compare **2 recommended options** or quote a full multi-shot batch):
  ```bash
  node <skill-root>/scripts/lululab_cli.mjs quote-batch \
    --input '[{"workflowId":"VideoGenV2","input":{...}},{"workflowId":"VideoGenV2","input":{...}}]'
  ```

### Mandatory rule for reference-video mode (`referenceVideos`)

When a shot uses **reference-video transfer (`referenceVideos`)**, backend pricing depends on the
uploaded reference video itself (presence, duration, and model-specific video-input pricing):

1. **Prepare and upload the reference clip first** — trim if needed, and strip audio locally
   (`ffmpeg -c:v copy -an`) for Seedance family models when source BGM may be copyrighted, then run
   `lululab_cli.mjs upload` to get the real `{ url, mimeType }`.
2. **Pass the exact final `input` (including `referenceVideos`) to `quote` / `quote-batch`** —
   never quote a reference-video shot without `referenceVideos` (an image-to-video quote can
   underestimate the real cost charged at `submit-batch`).
3. **Show the user the live quote details** — present **2 recommended options** with exact models,
   resolution, duration, whether `referenceVideos` is included, live `credits` (and `breakdown` if
   returned), and current `availableCredits` while briefly listing other available models.

## 4. Cloud reference-video breakdown (`VideoAnalyzeV1`)

Quote first without creating a task or `.report.json` (also returns the uploaded video object so
you can reuse it and avoid uploading twice):

```bash
node <skill-root>/scripts/lululab_analyze.mjs \
  --video ./assets/reference/ref-video.mp4 \
  --language zh \
  --quote-only
```

After the user confirms the quote, run the safe breakdown wrapper (prevents duplicate submission
via `.report.json` + lockfile, submits `VideoAnalyzeV1`, polls to completion, and writes
`Analysis.md`, `Timeline.md`, and `./analysis/breakdown.json` containing timed `transcript` and
`shots`):

```bash
node <skill-root>/scripts/lululab_analyze.mjs \
  --video ./assets/reference/ref-video.mp4 \
  --language zh \
  --analysis-out ./Analysis.md \
  --timeline-out ./Timeline.md \
  --json-out ./analysis/breakdown.json \
  --report ./.lululab-runs/analyze.report.json
```

Optional flags: `--user-goal "<remix goal>"`, `--focus "<key dimensions>"`,
`--uploaded-url <url>` / `--uploaded-mime <mime>` (to reuse the upload from `--quote-only`), and
`--resume-task-id <taskId>` to resume an interrupted run without resubmitting.

## 5. Generate anchor / keyframe images (`ImageGenV2`)

Use the bundled safe single-image wrapper (uploads references, prevents duplicate submission via
`.report.json` + lockfile, polls to completion, and downloads the PNG):

```bash
node <skill-root>/scripts/lululab_image_generate.mjs \
  --prompt-file ./anchor-prompt.txt \
  --aspect-ratio 9:16 \
  --reference-image ./assets/reference/product.png \
  --output ./assets/generated/anchor-scene.png \
  --report ./.lululab-runs/anchor-scene.report.json
```

Default model: `gpt-image-2-5-sunburst` (`1K`, aspect ratios `9:16`, `16:9`, `1:1`, `3:4`, `4:3`).
Always visually inspect the generated anchor image before proceeding to video generation.

## 6. Generate videos (`VideoGenV2` by default; external channels supported)

By default, generate videos via the bundled LuluLab CLI (`VideoGenV2`). On a user's first run
after installing the skill, briefly remind them that video generation defaults to LuluLab CLI and
that they can switch to any other external video channel at any time.

### Default path: LuluLab CLI (`VideoGenV2`)

Upload reference media first (including trimmed/audio-stripped `referenceVideos` when using
reference-video mode), quote with `lululab_cli.mjs quote` / `quote-batch` using the exact final
`input`, confirm credits with the user, submit via `client.submitBatch([form])`
(which checks available balance and submits atomically via `/tasks/batch`), checkpoint the returned
`taskId` immediately, then poll and download:

```js
const form = {
  workflowId: 'VideoGenV2',
  input: {
    model: 'seedance-2-fast', // or 'wan-3', 'seedance-2', 'seedance-2-mini', 'seedance-2-5-flash', 'seedance-2-5', 'minimax-h3'
    prompt,
    duration: 12,             // integer seconds within model limits (4-15s for Seedance 2, 5-30s for Wan 3 / Seedance 2.5 without referenceVideos; Wan 3 with referenceVideos must satisfy ref<=15s and ref+duration<=30s)
    aspectRatio: '9:16',
    resolution: '480p',       // '480p' or '720p' (1080p where supported)
    referenceImages: [anchor, product],
    // Include referenceVideos only when transferring motion/camera choreography from source footage:
    referenceVideos: [refVideo],
  },
};
```

### Model-specific rules for `referenceVideos`

- **Seedance family (`seedance-*`, including `seedance-2`, `seedance-2-fast`, `seedance-2-mini`, `seedance-2-5`, `seedance-2-5-flash`):**
  When passing `referenceVideos` from social media (e.g. TikTok/Douyin) that contain copyrighted BGM,
  Volcengine Ark's audio policy can reject the job with `OutputAudioSensitiveContentDetected`
  (`content_copyright_restricted`) when `generateAudio` is enabled.
  - **Fix:** Before uploading the reference video for any Seedance model motion transfer, strip its
    audio track locally:
    ```bash
    ffmpeg -y -i ./assets/reference/ref-video.mp4 -c:v copy -an ./assets/reference/ref-video-silent.mp4
    ```
    Or pass `generateAudio: false` when generated audio is not needed.
- **Wan 3 (`wan-3`):**
  - **No audio stripping required:** Does **not** require stripping source BGM audio before uploading as `referenceVideos`.
  - **Duration & routing rules (Alibaba Model Studio `wan3.0-video`):**
    Wan 3 is an All-in-One model with **no separate edit-mode switch** — constraints depend solely on whether `referenceVideos` (`input.media` `type: "reference_video"`) are passed, regardless of whether the prompt performs video editing or reference-guided generation:
    1. **Without `referenceVideos` (text / image / audio reference only):** Output `duration` supports up to **30 seconds**.
    2. **With `referenceVideos` — two hard duration limits:**
       - Total input `referenceVideos` duration **≤ 15 seconds** (up to 5 clips; recommend trimming to **≤ 14.5s** for safety; ≤ 100 MB per file).
       - Combined **`sum(referenceVideoDurations) + outputDuration ≤ 30 seconds`** (e.g. a 5s reference clip allows up to **25s** output; 1:1 same-length editing/recreation caps each segment at **15s**, so a 60s video requires at least 4 segments on shot boundaries).
    3. **No mixing with first/last frame control:** Do not mix `referenceVideos` with `first_frame` / `last_frame` controls in the same request.
    4. **Additive billing:** Billable duration includes both input reference video duration and output duration — always trim reference clips to the exact needed beat via `ffmpeg` and probe duration with `ffprobe` before uploading and quoting.
- **HappyWan (`happywan`) and HappyWan Prime (`happywan-prime`):** Use 480p, 720p, or 1080p for
  2–45 second output segments. Up to 10 reference video clips may total at most 45 seconds. Include
  the measured total seconds as `referenceVideoDuration` in both the quote and submission.

### Alternative path: Switching to external video channels

If the user chooses to run video generation on another provider (e.g. Jimeng/Seedance, Kling, Wan,
Volcengine Ark, or a third-party gateway), export `./video-handoff/` containing:
- Approved anchor & product images (`./assets/generated/*.png`, `./assets/reference/*`);
- Per-shot video prompts and parameters (`./video-handoff/shots.md`);
- Trimmed/audio-stripped reference clips (`ffmpeg -c:v copy -an`) when doing motion transfer on Seedance.

Once the user places the generated clips into `./assets/generated/`, resume local `ffmpeg` assembly
and 1-fps visual verification normally.

## 7. Polling, downloads, and recovery

- Hosted storyboard recreation has a three-hour parent timeout. Use the saved parent ID when resuming polling.
- Poll using `pollTask(id => client.task(id), taskId)` from `scripts/local_video_cli_lululab.mjs`,
  extract the result URL with `media(raw, 'video/mp4')`, and save with `downloadMedia(result, outputPath)`.
- Save `taskId` and request parameters into `./.lululab-runs/<name>.report.json` immediately after
  submission.
- If a polling process is interrupted, **never auto-resubmit**; fetch the saved `taskId` with
  `node <skill-root>/scripts/lululab_cli.mjs task fetch --id <taskId>` and resume downloading.
