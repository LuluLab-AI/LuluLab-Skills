# Media Inspection, `ffmpeg` Assembly & Voiceover

Use local `ffprobe` / `ffmpeg` for reference analysis, clip preparation, stitching, audio mixing,
and frame-by-frame visual verification.

## 1. Probe media metadata

```bash
ffprobe -v error -show_entries format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate -of json input.mp4
```

## 2. Extract time-labeled contact sheets (Analysis & Review)

Extract a 1-fps contact sheet to inspect every second of a reference video or generated deliverable:

```bash
# Reference analysis (with timestamps burned onto the review grid only)
ffmpeg -y -i ./assets/reference/ref-video.mp4 \
  -vf "fps=1,scale=288:512,drawtext=text='%{pts\:hms}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6,tile=5x3" \
  -frames:v 1 ./analysis/ref-grid-1fps.jpg

# Final deliverable review (clean 1-fps grid)
ffmpeg -y -i ./assets/generated/final.mp4 \
  -vf "fps=1,scale=270:480,tile=4x3" \
  -frames:v 1 ./analysis/final-grid-1fps.jpg
```

Adjust `fps` (e.g. `fps=2` for fast cuts) and `tile=CxR` to fit the clip duration. Always open and
visually inspect the resulting grid before delivering.

## 3. Trim or strip audio from reference clips

```bash
# Trim a specific passage (e.g. 2.0s to 10.0s)
ffmpeg -y -ss 2.0 -to 10.0 -i ./assets/reference/ref-video.mp4 -c copy ./assets/reference/excerpt.mp4

# Strip audio track before uploading to any Seedance model's referenceVideos (avoids copyrighted BGM rejection)
ffmpeg -y -i ./assets/reference/ref-video.mp4 -c:v copy -an ./assets/reference/ref-video-silent.mp4
```

## 4. Stitch multi-segment clips

When a video exceeds a single generation's duration limit, generate sequential segments (carrying
consistent anchor/product references) and concatenate them cleanly:

```bash
# Normalize fps/resolution if needed, then concat via demuxer
printf "file '%s'\n" ./assets/generated/seg1.mp4 ./assets/generated/seg2.mp4 > ./concat.txt
ffmpeg -y -f concat -safe 0 -i ./concat.txt -c:v libx264 -pix_fmt yuv420p -c:a aac -ar 44100 ./assets/generated/final.mp4
```

## 5. Voiceover & audio strategy

Choose the audio path that matches the brief and quality bar:

- **High-realism voiceover (recommended for demanding e-commerce / spoken-ad clients):**
  Use **ElevenLabs** TTS / voice cloning (via `ELEVENLABS_API_KEY` or the user's configured
  ElevenLabs tool/workflow) to produce crisp, natural spoken narration, then align/mix it onto the
  video with `ffmpeg`.
- **Native video-model audio:**
  For simple product demos, pet/lifestyle scenes, or direct speaking-avatar shots where the video
  model's native ambience or speech is sufficient, keep the generated audio track directly.
- **Mixing voiceover + subtle BGM with `ffmpeg`:**
  ```bash
  ffmpeg -y -i ./assets/generated/video.mp4 -i ./assets/generated/voiceover.mp3 -i ./assets/reference/bgm.mp3 \
    -filter_complex "[2:a]volume=0.15[bgm];[1:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]" \
    -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k ./assets/generated/final-mixed.mp4
  ```
- **Pure clean / silent delivery:**
  If the user requests no BGM or plans to add platform music in TikTok/Douyin directly, deliver
  with clean room ambience or strip audio with `-an`.
