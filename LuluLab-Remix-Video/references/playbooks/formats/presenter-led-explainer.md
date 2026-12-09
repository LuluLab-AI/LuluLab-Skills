# Presenter-led visual explainers

Read this when a spoken performance carries an explanation while demonstrations, comparisons and
motion graphics develop much of its visual argument. The presenter may lead the frame, share it,
move into an inset or disappear behind another contribution. Complexity comes from relationships
developing together, not from a required number of effects or components.

## Follow the argument through changing objects

Understand what the audience should grasp and how the picture makes it graspable. A comparison
can begin with two alternatives, keep them visible as the explanation examines each, then change
their relationship when a third possibility appears. The continuing objects give the viewer a
memory of the argument. Their entrance, movement, settled state and eventual departure all matter.

Read the reference's speech and picture together through
[transcript-linked grids](../../creation/reference-video.md). Change the range and sampling interval
around the question being investigated: a whole passage reveals the argument, while a short handoff
reveals whether an object was replaced, moved, cropped or covered. Let each observation revise the
whole-piece reading, and share the understanding as it develops. A list of pictured nouns leaves
out the behavior that makes the sequence worth recreating.

For the target, express the useful relationship with its own subject and evidence. A failed action
needs an attempted action and a perceptible consequence. A claim about reuse needs a recognizable
structure whose content changes while its useful behavior survives. Exact wording can stay in
Caption while objects demonstrate what the words mean. Graphic text has a separate job when a label,
number or comparison helps the viewer read that demonstration.

## Compose the performance and its presentation independently

A generated clip supplies accepted performance media, and `ffprobe` establishes its exact duration.
When demonstrations or graphics follow the performed words, transcribe or align the accepted audio
to obtain real word timestamps. The picture's arrangement can change several times during that same
clip: a new layout usually calls for a framing or overlay change in assembly, while a different
spoken line or acted beat calls for new footage. Spoken segment boundaries do not dictate every
visual cut.

Treat the accepted footage as flexible material for the changing picture: it can fill the frame,
appear in an inset, join a side-by-side comparison, or yield to a full-screen demonstration while
its voice continues underneath. Let visual emphasis follow who or what currently carries the idea,
including returning to the presenter for a reaction or direct address.

For example, one work may move its full-frame presenter into a small picture-in-picture window
while a diagram takes over; another may cut straight from the original camera view to an isolated
presenter beside evidence. Both preserve the accepted performance while changing how the viewer
encounters it. The spoken beat motivates the change; whether it cuts, moves, holds, or fades follows
the work's expressive rhythm. Full-frame, inset, and cutout describe appearances, not separate
production pipelines.

Speech sound remains continuous when graphics cover the presenter. Genuinely independent narration
uses the [narration-led relationship](narration-led-demo.md). A montage or silent ending can occupy
planned beat durations in `Timeline.md` without inventing unnecessary spoken lines.

## Direct material for its intended uses

For footage expected to fill the picture much of the time, the final aspect ratio is a useful
starting point for generation. Anticipate the body, gestures, setting and detail the work will need
when the picture changes. A later small or differently shaped viewport can sample that same source;
its destination shape alone does not determine the source ratio. A tight source crop cannot later
supply missing hands or setting. Choose the source view from the actual visual needs across the work.

Recurring graphics and the source framing can support each other. Translate that plan into concrete
camera requirements for image generation: a person positioned to one side, sufficient body extent,
space around gestures, or a particular camera distance. Keep future MG, editorial writing and the
explanation's metaphors with their components. The image request describes only the image being
made. [Graphic composition](../craft/graphic-compositions.md#give-material-and-graphics-room-together)
and [image direction](../craft/image-direction.md#frame-the-image-for-what-it-will-become) own that translation.

Transparency is useful when the design needs the subject's silhouette; preserve opaque footage when
its real setting also matters, and handle compositing explicitly during `ffmpeg` assembly.

## Give events meaning and transitions duration

Identify the spoken idea that motivates each visual change in `Timeline.md`, then anchor the
graphic or layout transition to that measured timestamp. Local durations and easing establish how
the change unfolds. A phrase can start a movement that continues into the next phrase; the settled
state can remain useful long after the entrance finishes.

Design handoffs from the states on both sides: what remains present and where attention should land.
A direct cut selects the new state on the beat; a smooth transition bridges two longer layouts
without interrupting the underlying footage. Match viewport geometry and crop cleanly at transition
boundaries.

## Choose a visual language, then complete its systems

Turn the intended character into palette, type, edge treatment, depth, texture, and motion choices.
Judge them together in a representative passage with actual media. A style change can alter all
these relationships: recoloring a glossy interface alone may leave its old visual character intact.
Keep accepted shared styling decisions documented in `Treatment.md` and project overlay templates so
related scenes evolve together.

Choose the realization that expresses the desired appearance well. A small raster animation can be
right for a stepped pixel flag; a different work may need continuous cloth motion or true geometry.
The reference supplies the appearance and behavior to understand, not a compulsory implementation.

Preserve the detail that makes the scene convincing when simplifying it. Removing a redundant title
changes the remaining layout; a folder still needs readable contents, and a working terminal needs
visible activity while the narration describes it. A demonstration has a designed hold as well as
an entrance. [Motion graphics](../craft/motion-graphics.md) owns how that change reads over time;
[graphic composition](../craft/graphic-compositions.md) owns its hierarchy in the picture.

## Organize the behavior at its useful scale

Separate visual layers that have independent reasons to change, while keeping tightly coupled
elements (such as a pointer, dragged object, and destination) coordinated together so moving a
target moves its connected graphics cleanly. Keep captions independently editable from scene
graphics so typography tweaks never force regenerating footage.

## Develop the work with visible feedback

A screen passage can carry actual interface evidence, an authored explanation, or both.
[Screen demonstrations](../craft/screen-demonstrations.md) owns that choice; generated material
direction and reference relationships belong to their [Craft pages](../index.md#craft).

Review a representative passage with actual media as the design develops. Follow any timestamped
feedback back to its owner: prompt/reference for a weak shot, `Treatment.md` for a creative change,
or subtitle/overlay layout for a presentation fix.

Reuse already-accepted clips in `./assets/generated/` while revising assembly, overlays, or
captions. Test-render the affected segment with `ffmpeg`, inspect its 1-fps contact sheet and
playback, then export the final video once every handoff lands cleanly.
