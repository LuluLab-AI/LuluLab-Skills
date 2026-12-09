# Project files

Keep reference evidence, creative decisions, generated assets, and task receipts organized in one
clean project directory so work can resume smoothly across turns without losing progress or
regenerating accepted material.

## Recommended project layout

```text
<project-dir>/
  Brief.md                 # User goal, replacements, constraints, target model & approved credits
  Analysis.md              # Whole-piece reading of why the reference video works
  Timeline.md              # Second-by-second beat breakdown (observed vs planned changes)
  Treatment.md             # Creative answer: cast, product lock, setting, shot plan & audio plan
  assets/
    reference/             # Downloaded reference video, product photos, supplied inputs
    generated/             # Anchor keyframes (PNG) and generated video clips (MP4)
  analysis/                # Cloud breakdown.json & 1-fps contact sheets for reference reading and review
  video-handoff/           # Open multi-channel video pack (anchors, product refs, silent ref clip, shots.md)
  .lululab-runs/           # Task receipts (*.report.json) for polling, auditing, and recovery
```

## Working rules

- **Keep reference truth and target truth separate.** `Analysis.md` and `Timeline.md` describe what
  the reference video does. `Brief.md` and `Treatment.md` describe what the new video will be.
- **Reuse accepted outputs.** Never overwrite or discard a good anchor image or passing video clip
  without reason. Save revisions with clear version suffixes (e.g. `-v2.mp4`) and keep task receipts
  in `.lululab-runs/` so interrupted tasks can always be recovered by `taskId` instead of resubmitted.
- **Keep secrets out of project files.** Never write API keys or private tokens into markdown notes,
  JSON option files, or command arguments.
