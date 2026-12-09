# Sound and mix

Read this when deciding what the audience should hear across a passage or the complete Film, and
how the work's existing sound relates to added music or effects. [Voice and performance](voice-and-performance.md)
owns who performs the words and where that voice comes from.

## Start with the sound the material already carries

In speaking-video A-roll, the person's picture, words and voice belong to the same performed media.
Its sound continues at the current Timeline position while B-roll, graphics or a different view
changes the picture. Audio-only A-roll likewise supplies performed speech, with its picture assembled separately. A
wordless performance may carry its own sound or be silent. Include or mute each clip's audio track
explicitly in `ffmpeg` according to what this passage should actually play.

B-roll can be a still, a silent video, or video with useful source sound. Its visual role alone does
not decide whether the audience hears that sound. A lifestyle shot might contribute a particular
door, footstep, or burst of laughter; a picture covering a presenter's explanation may contribute no
audio at all. Controlling audio routing explicitly during assembly leaves the main performance voice
clean beneath silent B-roll.

Listen to what the chosen material already contributes before adding sound. Music can carry pace,
mood or a change of thought; a short effect can give contact, reveal or transition an audible edge.
A sustained environmental sound can locate a place or connect cuts when the material itself does not.
These describe jobs in the work, not separate layers to fill. Environment may already be audible in
the performance; its duration alone does not make it a different kind of asset from an effect.
Designed quiet can be just as expressive as an added sound.

LuluLab provides ways to prepare, place and mix audio, not a maintained stock collection of BGM,
short effects or long environmental sounds. Choose or make the particular material the work calls
for from supplied, recorded, generated, or otherwise available audio files. `Treatment.md` captures
why it belongs; `Timeline.md` and the `ffmpeg` mix command express its placement and level.

## Shape what leads the ear

When speech carries the idea, let the important words be readily understood in the finished mix.
Music and effects can yield around a name, number, claim, punchline or quiet reaction, then take
more space in a pause or a passage led by action or music. Set that relationship through level,
placement, fades, arrangement and the selected source, rather than assuming every moment needs the
same balance. Normalization prepares a source; the audible balance is decided in the composition.

Give each added sound an expressive reason. A comparison can share a motif; a reveal may earn one
precise accent. A tactile process may be better carried by its small contact sounds than by a large
impact. Repeating an effect because another cut occurred can exhaust its meaning; variation is useful
when the event's dramatic role changes. Let the piece's character guide the palette.

## Attach sound to the event it answers

A sound responding to spoken meaning can follow a spoken span or key moment in the script, so it
moves with the accepted performance. A sound belonging to a graphic entrance, state change, or
handoff can follow that visual beat. Music or another independently directed bed can occupy its
planned span of the final cut. Choose the time relationship from what makes the sound happen; the
same visual and audible event can share a cause without being forced into separate timing schemes.

Keep each audio layer (dialogue/voiceover, location/action sound, SFX, music bed) distinct during
assembly so levels, ducking, and fades can be tuned cleanly in `ffmpeg` without re-generating video.

## Preserve continuity across picture changes

A picture cut need not cut the acoustic world. Room tone can continue across views of one place,
music can bind a montage, and a speaking performance can remain audible as another picture takes the frame.
A change of place, speaker perspective or narrative state may instead call for an audible handoff
even when the picture changes gently. Follow the listener's sense of the encounter.

Let speech, source action and effect tails meet in the rhythm the scene needs. Use silence, fades or
overlaps where they make that handoff audible. Review the actual Film where these sounds coexist:
the chosen voice remains clear when it carries meaning, an effect belongs to its event, and the
soundtrack retains the work's intended character across the passage.
