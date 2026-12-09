# UGC and talking-head performance

A compelling person speaks to the viewer. Their attitude carries the piece; Caption, evidence and MG
help the viewer follow it. A ranking board is one possible companion, not a requirement of UGC.
For that relationship, combine this page with [Ranking](ranking-listicle.md).
When evolving demonstrations and MG carry much of the argument, use
[Presenter-led visual explainers](presenter-led-explainer.md) for their relationship to that performance.
This relationship follows the speaking performance, whether its footage is newly made or retained
from a recording.

## One useful image can carry the whole performance

Make a character-and-scene image with the presence, camera distance, posture and available graphic
space the video needs. For a performance expected to stay mostly full-frame, its final aspect ratio
is a useful starting point. Preserve the body and gesture room needed across its later uses;
destination viewports can change around the same footage. [Image direction](../craft/image-direction.md)
owns that craft. A person placed slightly right can leave room for an icon on the left; the image
prompt describes the person and visible setting, while the icon belongs to its component. A table
or the direction of their seated body can make that placement feel inhabited. Choose it for this work.

For a reusable frontal speaking image, explicitly keep the face toward the lens, with no head tilt
or rotation. A vivid attitude and an easy speaking gesture give this settled view life. The
[idle principle](../craft/image-direction.md#choose-an-idle-state-for-the-encounter) relates that pose
to addressing the viewer; the generated performance can move and react within the encounter.

Cast the person's vocal appeal with [Voice direction](../craft/voice-direction.md).
Use that same image and the person's recurring voice reference for every ordinary talking clip.
Each clip can return to the same useful visual premise and contribute another piece of the edited
performance.

Natural cuts are part of the desired result. A small change in pose between passages can make the
video feel like a creator's edited recording. Stable character-and-scene references can support each
clip independently because this work wants edited speech rather than an unbroken simulated recording.

## Direct the edited talking-head passage

For a single presenter returning to one useful camera image through natural edited cuts, pass the
character-and-scene anchor image (and voice reference when applicable) to `VideoGenV2` along with
the segment's exact dialogue and concise performance direction.
[Generated video direction](../craft/video-direction.md) explains what the image, voice, dialogue,
and passage direction each contribute.

For this edited talking-head form, direct a crisp creator-style jump-cut rhythm (trimming dead
pauses while keeping the camera steady and the performer expressive).
[Video direction](../craft/video-direction.md#direct-camera-and-cuts-as-part-of-the-passage)
explains choosing the cut rhythm for the passage.

Action supplies what the scene means to this person. For a teasing ranking host, amused disbelief,
a knowing look and a compact dismissive gesture are more useful than a limb-by-limb animation plan.
Give a few actions a reason: a shrug dismisses an argument; a quick lean makes a punchline personal.
Let speech, Caption or MG carry exact numbers while the hand makes a readable emphatic gesture.

One useful action direction, alongside Script dialogue, is:

```text
Play this as an affectionate roast from someone who knows the subject well. Start with amused
certainty, let the comparison earn a brief disbelieving look, and land the last line with a small
knowing shrug. The free hand makes relaxed emphatic gestures; keep the microphone easy and steady.
```

This illustrates attitude and a few visible beats; it does not prescribe every creator's personality.
See [Generated video direction](../craft/video-direction.md) for listeners, gestures and cuts.

## Let speech and graphics do different work

Write natural stages in the script. For newly generated clips, estimate each segment's duration
before choosing a literal generation length. When the work retains recorded speech, its edited
delivery supplies the actual duration. A segment can contain several edited shots, caption cue
breaks, graphic changes, and speaking turns. Choose its boundaries from the performance it carries.

Measure the accepted speaking clip with `ffprobe`, align or transcribe its audio when captions or
overlays need exact word timestamps, and keep that performance's sound underneath when B-roll
covers its picture. Place evidence over the relevant spoken spans and trigger reveals on their
measured beats. A persistent board can continue through a cut while the current portrait, evidence
image, and caption change.

Watch whether the person feels engaged and whether the visual layers support that engagement.
Stable identity and a coherent setting matter; identical pose at every seam does not. A static
expression, mechanically repeated gestures or relentless intensity can undermine the result even
when every requested word is present.
