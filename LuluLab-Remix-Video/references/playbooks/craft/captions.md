# Caption craft

Caption displays the speech as it is being delivered. Its verbal identity and contemporaneous
relationship to that speech matter more than its size, decoration or placement. A striking animated
word can be Caption; a title held long after the phrase to label a section can be Typography even
when those words were also spoken. Their role in the work decides the distinction.

Separating display text from spoken text permits intentional display/pronunciation differences:
“2012” and “twenty twelve” remain one verbal unit. Captions do not require literal equality to a raw
transcript. Independent titles, lower thirds, labels, and editorial paraphrases belong to their own
typography or motion-graphics role.

For a coined name or letter-name reading, use
[Script pronunciation](../../creation/script-and-time.md#choose-the-sound-the-spelling-should-carry):
keep `CSS` on screen while supplying `see ess ess` to the voiceover or dialogue prompt. Choose font
families that genuinely cover the target script (Chinese, Latin, Korean, or mixed-script) and check
actual rendered glyphs before finalizing.

## Direct captions for this video

Use the reference to understand what its captions contribute: how they group speech, emphasize an
idea, establish a speaker or fit around the picture. Carry those relationships into the new work
when they serve its Brief. A new language, performer, product or tone can call for a different face,
grouping, placement or motion. Direct that treatment from the new script's meaning and the video's vibe, and record the choice in
`Treatment.md` and the project's subtitle style settings (e.g. ASS/SRT or overlay config).

A short handoff can land a punchline; a longer phrase can let an explanation breathe. Both are useful
when the viewer can read the thought and follow the picture. The reference, language and intended
energy inform that judgment rather than prescribing a fixed Cue length or one caption look.

Choose the reading phrase, its layout and its emphasis together while keeping their responsibilities
clear. A meaningful phrase may wrap over two lines; one line may stay fully visible while its spoken
word changes color. Hiding a caption for a demonstration changes presentation, not the Script or the
performed speech. The following sections connect these decisions to the actual picture.

## Keep wording and timing in their owners

The adopted script owns display words, speaker attribution, and deliberate cue breaks (`||`); the
accepted audio (measured via transcription or forced alignment) owns exact word timestamps. Reuse
that aligned wording rather than manually retyping spoken lines into disconnected text overlays.

Use the produced performance's normalized and aligned audio. A change to that audio, its speed, or
its cuts can change word timing and requires re-aligning timestamps. A visual-only restyle (font,
color, outline, position) can reuse the exact same aligned timestamps and accepted video clips.

## Design cue rhythm with the caption system

A cue is one timed block of displayed speech. Its caption style determines what that block looks
like; deliberate breaks (`||`) mark an additional handoff between blocks inside the same segment and
speaking turn. Segment and turn boundaries already form new cues. A visual line is different: a
single cue can wrap naturally over two lines without splitting into separate timed blocks.

Choose the grouping from language and picture together. Let one Cue carry a coherent phrase or
thought that the viewer can grasp while still watching the performance. Preserve words whose meaning
depends on each other, and give a payoff or contrast its own handoff when the visual treatment makes
that separation useful. Keep a name, negation, article and noun, preposition and object, phrasal verb,
or quantity and unit together when separating them would make either screen state harder to read.

### Language changes the reading unit

English commonly uses a word as its smallest timed display unit; Chinese uses individual Han
characters. That gives Chinese precise character highlighting, while a Cue still holds a meaningful
phrase. A Chinese Cue can comfortably contain more characters than an English Cue contains words.
Choose its length from meaning, reading time and the space the actual font occupies. A fixed word
or character count cannot make that choice. Count the display side of Dual Text when judging fit.

| Writing | Grouping and presentation |
| --- | --- |
| English | Keep a useful phrase together, including its articles, negation and name or quantity. Word lengths vary, so the chosen face and width matter more than a word count. |
| Chinese | Keep compounds, names, modifiers and their objects together. Let a complete short clause share a Cue when it fits; repeated tiny character groups fragment both meaning and the screen. |
| Korean | Preserve the authored word spaces and keep grammatical phrases readable together. `3개월` and `3 개월` are different authored spellings; the Caption layout follows the chosen one. |
| Mixed Chinese and English | Read the phrase as a whole. A Latin brand name or number can occupy several Han characters' width; its lexical unit count does not predict that width. |

Preserve intentional display spaces in every writing system: write `是的 就是这样` when a deliberate
pause-space is intended, and `3D` or `3개월` when the text should stay joined. Adjust glyph tracking
and word spacing cleanly so mixed scripts stay balanced.

### Choose emphasis independently of grouping

The same timing supports a stable complete cue, current-word or current-character highlight, or a
progressive trail. A stable phrase lets the viewer follow a detailed demonstration while still
reading the speech. An active-word response draws attention to delivery; a whole-expression response
gives a name or punchline one visual accent. Choose from the intended viewing rhythm. Character-level
timing remains available even when the design keeps the whole phrase steady.

For active highlighting, decide between:
- **current-unit highlight** (only the currently spoken word/character changes color) vs. **trail**
  (already spoken units stay highlighted);
- **step activation** (the whole timed word/character switches cleanly at its start) vs. **wipe**
  (a smooth sweep across glyphs).

When a compound, brand name, or short phrase (such as `组件化` or `API`) should highlight as one
unit, group its start-to-end speech interval together rather than flashing individual characters,
while keeping ordinary surrounding characters timed individually.

Text appearing and text changing color are separate choices: showing the complete cue immediately
while highlighting spoken words is easier to read than word-by-word pop-in for dense explanations,
whereas progressive reveal works well for punchy hooks.

### Choose line layout for the picture

A single-line treatment gives successive short cues a stable reading position. Direct it through
phrase grouping, font size, usable width, and spacing together. When a complete thought needs more
room, wrap the same cue over two lines cleanly; reserve independently arranged oversized keywords
for deliberate emphasis treatments. A visual line break alone is not a reason to split into another
timed cue.

Let width-based wrapping handle ordinary flow, and set explicit line or word limits only when a
deliberate counted row serves the design.

## Give captions a place in the visual language

Choose font, size, width, line height, contrast and motion together. If a Cue overflows, inspect both
its authored grouping and its actual Style; do not assume every overflow has the same cause. Lead,
tail and handoff shape visibility while karaoke follows semantic word timing.

Judge weight, outline and shadow from the actual glyphs against the moving picture at delivery size.
A bold outline can give an energetic caption its shape and separation; a compact shadow can separate
a quieter treatment. Keep the internal spaces of dense glyphs legible as the weight grows. The useful
strength depends on font, size, background and intended style, including when changing languages.

Lettering and decoration can share a palette without coloring each word differently. A two-color
accent beneath a steady phrase, a shaped background or an offset shadow can connect Caption to the
film's visual language. Use a reusable subtitle style preset when it expresses that relationship, or design a custom
coordinated text-and-decoration overlay for the project. Let the decoration's extent, position, and
movement answer the text it supports.

Treat captions, icons, flashes, and other graphics as one composition. A guest color and answer
accents can work together without coloring every system identically. Check readability across light
and dark frames, avoid hiding the important face or product, and allow enough space above a tracked
head for the whole cue rather than only its anchor.

Ordinary caption placement holds a stable reading area or responds to the composition without face
boxes. When the user's reference visibly uses head-following captions, or the user asks for that
treatment, use the optional [Caption tracking](caption-tracking.md) approach. A visible face alone
does not call for it.

## Structuring caption styles and parameters

Direct caption presentation through three related layers:

| Choice | What it decides |
| --- | --- |
| **Layout paradigm** | The structural visual language: uniform flowing phrases, oversized keyword callouts, speaker-attached bubbles, or integrated graphic captions. |
| **Style preset** | One coherent visual treatment (font family, weight, palette, outline/shadow, speaker color overrides) saved in the project's subtitle config (such as an ASS header or overlay spec). |
| **Parameters** | Individual per-cue decisions: placement and anchors, usable width, wrapping, active-word response, entrance/exit motion, lead, tail, and handoff. |

Keep a proven style preset in the project directory (for example `./assets/subtitles/style.ass` or
documented in `Treatment.md`) so visual revisions stay consistent across segments without
re-inventing timing or transcripts. Speaker-specific styles can distinguish podcast hosts or
interviewees while sharing one single transcript and timeline.

## Review in the rendered video

Extract frames and 1-fps contact sheets from the rendered cut to inspect actual glyphs, spaces,
outlines, decoration, wrapping, and neighboring visual states. Watch the rendered passage with
sound to judge reading rhythm, emphasis, speaker color assignment, cut transitions, and tracked
movement against speech. Reuse the already-accepted video clips and aligned audio whenever you
re-burn or tweak subtitles.

Repeated tiny handoffs ask the viewer to reacquire text too often; an overfull block asks one
visual state to carry too much. Adjust cue breaks (`||`) when the reading unit needs another
handoff. Adjust the style preset when the reading unit works but its size, wrap, placement, or
motion does not. Check that the resulting treatment works with the actual spoken pace and picture,
including its entrances and exits.
