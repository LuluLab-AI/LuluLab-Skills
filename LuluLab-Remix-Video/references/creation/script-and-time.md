# Script and semantic time

Read this when deciding the target wording, pronunciation, performable passages, and the moments
that picture, captions, and sound should follow. It also covers estimated delivery duration and
wordless passages.

## Script is the target's sole verbal authority

Maintain one authoritative spoken script for the target video (in `Treatment.md` or a dedicated
`script.md`). Keep it focused on the words the target video will actually say—separate from
reference timecodes, low-level ffmpeg flags, or raw prompt boilerplate. `Brief.md` preserves
mandatory claims and exact user-supplied phrases; `Treatment.md` describes what each passage must
accomplish; the adopted script owns the final spoken wording.

Choose script structure from the thought being expressed and the performance carrying it:

- a **segment** groups a performable passage around its thought, delivery, and action (often one
  generated clip or one continuous voiceover beat);
- a **speaker cue** assigns a spoken turn to a performer so dialogue prompts and captions stay
  attributed cleanly;
- **display vs. spoken wording** separates on-screen spelling from spoken pronunciation when a
  brand, acronym, or number needs explicit reading guidance;
- **caption breaks** (`||`) mark where one on-screen caption block should deliberately hand off to
  the next;
- **word emphasis** marks key words that deserve visual highlight in captions or typography;
- a **semantic span** marks the spoken range an overlay or B-roll cut serves (such as a demo
  covering an explanation or a comparison held through a claim);
- a **key moment** marks an event such as an answer, reveal, or verdict where graphics, sound, or
  effects respond together.

For example, the viewer may read `API` on screen while the voiceover or dialogue prompt receives
`A P I`. Keeping display text and spoken text linked prevents drift between subtitles and speech.

A caption cue is a timed block of displayed speech, not merely a raw line wrap. Its caption style
decides how that block wraps over one or more lines, reveals or highlights words, and enters or
exits. Segment boundaries and speaker turns naturally separate cues; use deliberate cue breaks when
the same speaker still needs a crisp reading handoff. See
[Caption craft](../playbooks/craft/captions.md#design-cue-rhythm-with-the-caption-system) for how
picture, language, and pacing shape that decision.

## Write the intended pronunciation

Choose pronunciation while writing the Script. For coined names, unfamiliar brands and abbreviations
whose reading needs direction, use Dual Text to keep the intended display spelling and give the
performer a clear spoken form. Write that form as readable words, syllables or letter names in the
performed language. Familiar word sounds, phonetic respellings and homophones can make an unfamiliar
name's intended sound concrete while its display spelling stays intact. Keep ordinary spelling when
it already expresses the intended reading; an English name inside Chinese speech does not
automatically need a phonetic replacement. Choose the reading for this language and character,
retaining the user's chosen display spelling.

### Choose the sound the spelling should carry

These examples illustrate pronunciation choices to pass to a TTS engine (such as ElevenLabs) or a
video model's dialogue prompt while keeping clean display text for captions:

| Intended reading | On-screen caption displays | Spoken text sent to voice/video |
| --- | --- | --- |
| Name the letter S | `S` | `ess` |
| Say each letter of CSS by name | `CSS` | `see ess ess` |
| Spell out an abbreviation using separated letters | `API` | `A P I` |
| Say SQL as the word “sequel” | `SQL` | `sequel` |
| Give a coined name familiar syllables, when “zoo no” is the chosen reading | `Zuno` | `zoo no` |
| Give a name a chosen Mandarin homophonic reading | `Lumi` | `露米` |

Letter names, letter sounds and an acronym pronounced as a word are different choices. `ess` names
S; it does not ask for a sustained /s/ sound. Likewise, `sequel` chooses one reading of SQL; use the
intended letter names when the character should spell it out instead. Choose natural phrasing for
the whole expression rather than inserting artificial pauses between every letter or syllable.

Phonetic notation, including IPA, can guide a model that understands it. Script forwards the written
form literally; it does not interpret IPA or expose a phoneme-control API. The spoken projection also
feeds duration estimation and semantic preparation, so choose a representation usable by that production's
speech path. Any model-specific pronunciation feature belongs to that model's documented inputs.
Keep a reading aid such as `ess` on the spoken side; prose instructions such as “pronounce this as”
belong in performance direction when needed, not among the words the Script asks the character to say.

### Carry the chosen reading through the work

Carry the chosen spoken form into every occurrence of the name across all segments so separately
generated performances receive the same direction. Pass the spoken form to the TTS or video dialogue
prompt, while keeping the clean display spelling in captions. Settle these readings before
estimating the script's duration and requesting its performance.

The same distinction helps Chinese copy express numbers and names clearly: for example, displaying
`2026年` while specifying `二零二六年` for speech, or displaying `¥19.9` while specifying `十九块九`
for a conversational price reading. Choose the spoken form for this sentence's meaning and delivery,
and count the full spoken syllables when estimating duration. Captions retain the intended
simplified or traditional characters; alignment or transcription supplies timing rather than
rewriting the display text.

## Choose performable passages

Feed the spoken form (with speaker attribution when multiple people speak) into the speaking or TTS
prompt, and keep the display form for subtitles so revising copy never causes drift.

Wordless passages (such as a product detail shot or visual montage) belong in the same timeline plan
with clear roles and target durations—no speech is required for a segment to have structure.

Choose segment boundaries from natural production passages and delivery length, not from every
picture cut. One segment and one generated clip can carry several speaking turns, camera cuts, or a
split-screen conversation. One continuous narration can carry many B-roll changes across semantic
spans. Edited UGC can deliberately use several generated clips driven by the same character-and-scene
anchor image; a natural cut is often part of its appeal. A speaker turn or caption break does not
require another generation.
When retained recorded speech carries the passage, a file cut changes that performed material but
does not automatically create a new segment. Write the script for the final performed words and,
when downstream edits or captions need exact word timestamps, measure or transcribe the accepted
audio directly.

## Time an authored animation

For speech-led work, a graphic's timing usually follows what it explains: a reveal lands on its key
spoken moment, and coverage spans the spoken explanation. Rewriting the argument or changing the
performance then carries the design into the target's actual timing. Reference seconds document what
you observed; the target script and accepted audio establish what the new graphic follows.

For wordless motion graphics, chat animations, or kinetic-text pieces, choose explicit beat timings
based on how long the viewer needs to read each state. Record those planned timings in `Timeline.md`.
Separate an event's trigger time from its entrance duration (for example, triggering an answer card
at a beat while giving its pop-in animation 0.3 seconds to settle).

## Estimate before choosing durations

For a new or revised A-roll performance, choose time from the target's words, delivery, and action.
The reference timeline remains useful for understanding rhythm and relationships; the new performance
establishes their actual timing. Even unchanged words may take a different amount of time with a new
speaker or delivery.

Estimate speaking duration from the target wording and intended delivery pace before choosing clip
durations:
- **Mandarin Chinese:** roughly 3.5–4.5 characters/second for normal conversational delivery, 4.5–5.5
  characters/second for brisk social-video delivery (counting embedded English words by syllables).
- **English:** roughly 2.5–3.2 words/second for normal conversational delivery, 3.2–4.0 words/second
  for brisk social delivery.
- Add padding for intended reactions, physical demonstrations, or held pauses, and round to the
  nearest whole second supported by the chosen video model (or measure the exact duration of the
  generated ElevenLabs voiceover with `ffprobe` first).

An energetic performance can still give a dense explanation room to breathe. Use the reference's
pronunciation-unit count over its spoken passages to inform a candidate rate, then choose for the target's language,
terminology and actions. Inspect the effective density after rounding each request: fitting every
line into the shortest supported duration can make the whole delivery rushed. Keep the chosen rate
and meaningful padding with the production's direction so later Segments follow the same decision.

Let that estimate inform the shape of the passage. A short line may belong with the next response,
benefit from a little fuller wording, or leave room for a meaningful action. A long passage may read
better with tighter copy or a split at a natural change of thought. Preserve the intended meaning and
energy while finding a performable shape, then estimate the affected wording again. The
[Generated video direction](../playbooks/craft/video-direction.md#size-the-request-around-the-delivery)
applies this judgment to the selected model's request range.

The estimate balances the intended speaking density and sizes generation; it is not a rigid final
timestamp. Once a generated clip or voiceover is accepted, measure its real duration with `ffprobe`
and use that actual timing for assembly. When captions, B-roll, graphics, or sound effects need
word-level positions, transcribe or time-align the accepted audio directly rather than distributing
words evenly across an estimate.

For a wordless segment, choose the requested duration from the action, music, or visual rhythm; the
resulting accepted clip still determines its final span.

## Bind meaning to script moments

For a picture, caption treatment, graphic state, sound, or effect that belongs to spoken meaning,
tie it to the spoken span or key moment it serves in `Timeline.md`, and compute its exact timestamps
from the accepted audio. Use direct clock timings only for genuinely clock-based or speechless
designs.

Choose an anchor by the event it serves, including which side owns a pause. For adjacent B-roll,
one span can end where the next begins; for a held reaction, a span can include the silence before
the next word.

Reference notes keep original seconds and explain which original words or content events an item
serves. The target plan names the intended relation against the target script. After the target's
actual audio is produced and measured, those real timestamps drive the `ffmpeg` edit and subtitle
file. Do not copy a reference timestamp blindly into the target or preserve an incidental lead/lag
unless that offset itself is part of the design.

## Connect reference understanding to audiovisual assembly

Timing seen in a rendered cut or contact sheet may expose one of several different problems. A wrong
caption break or anchor changes the script or subtitle file. A sound performance that changes the
intended rhythm may change the duration choice or `Treatment.md`. A well-timed graphic rendered
badly changes the overlay layout or styling. An unusable generated clip changes its prompt,
reference, selected take, or shot design. Put each correction where its fact is owned.
