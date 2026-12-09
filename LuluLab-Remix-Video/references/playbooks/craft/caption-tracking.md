# Caption above a moving head

Read this when the user's reference visibly uses captions that follow a speaking person's moving
head, or the user asks for that treatment. Ordinary captions use a fixed layout and style
placement; the presence of a face does not by itself call for head boxes. Measured or authored
head regions answer where this particular speaker's words should appear in the actual picture.

## Resolve who, where and when

The speaker role identifies who says the cue. The intended view of that person in the final video
determines where the cue follows them; face-detector track IDs do not establish identity. The speech
and directed caption treatment determine when it appears. In ordinary turn-taking, the previous
speaker's caption hands off as the next speaker starts. Their face remaining visible is not a reason
to keep their earlier words on screen.

Measure whichever available picture lets those relationships be mapped accurately:

- A supplied or prepared clip gives source-local positions that must follow its placement,
  playback, crop and any moving view into the composition.
- A composed view already contains its camera framing and program time, provided graphics do not
  obscure the person being measured.

Retain the relation between the measured source and its use. A source timestamp can change meaning
after trim or retiming, and a face box can move after crop or reframing. A presenter shrinking into an
inset needs positions that follow that actual transformation. When the same person appears in several views simultaneously, choose the view this caption follows
so each speaker has one clear anchor per frame.

Leave room for the complete Cue and nearby graphics. A correctly measured head can still be an
awkward place to put a long phrase; the work may instead use ordinary Caption placement there.

## Read face observations

The worked method used Google Video Intelligence. Its face feature can return bounding boxes when
`FACE_DETECTION` is requested with `includeBoundingBoxes` enabled; facial attributes are unnecessary
for this placement task. Use the installed tool or the provider's
[face-detection example](https://docs.cloud.google.com/video-intelligence/docs/samples/video-detect-faces)
for actual invocation and existing authorization for any paid request. Another suitable detector or
manual measurement can supply the same authored data. The stable LuluLab input is the resulting
Region Evidence, so detector invocation can remain an external, project-side preparation step.

GVI's timestamped boxes are observations, not Script Roles or ready-to-use LuluLab head tracks. Its
[response schema](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/v1/AnnotateVideoResponse#TimestampedObject)
expresses `timeOffset` relative to the input video and the rectangle as `normalizedBoundingBox`.
Use all relevant observations, not just the first box printed by a sample program.

Treat the returned face tracks as candidate observations. Inspect representative frames from each
track and associate useful fragments with the intended Script Role. A detector track is not a global
person identity: a cut can split one guest across several tracks, and one shared shot can contain
several people. Combine the fragments that visibly belong to the Role in final program time. Selecting
the first or largest face alone can attach the guest's Caption to the interviewer.

## Map observations into the composition

Transform the useful observations into ordinary project data, with these decisions explicit:

- **Clock:** sample the observations on the final edit's frame clock using the actual clip placement
  and trim offsets. Measurements run on the assembled video already share the program clock.
- **Geometry:** convert detector edges to `[x, y, width, height]` using width `right - left` and height
  `bottom - top`. If measurement used another resolution, crop, inset, or split-screen panel, map the
  box through that actual placement before normalizing it to the final video frame. Update this mapping
  through a moving or resizing view; a single fixed rectangle cannot describe that movement.
- **Head extent:** expand the face region to include the relevant hair, hat, and desired clearance.
  For face `(x,y,w,h)`, authored padding fractions can produce
  `(x - pL*w, y - pT*h, w*(1+pL+pR), h*(1+pT+pB))`. Choose those fractions from the visible head;
  there is no universal face-to-head multiplier. Keep the resulting region valid inside the video frame.
- **Missing observations:** make any interpolation or smoothing an explicit preparation choice
  within a continuous shot and the same person. Inspect it, stop at cuts and occlusion, and write
  `null` when no usable region exists.

Each speaker's final tracking array has one box or `null` per frame. Save it as structured project
data (for example `./analysis/head-tracking.json`) and use a small script to generate positioned
ASS subtitles (`\pos(x,y)`) or overlay coordinates for `ffmpeg`. Changing the camera crop or cut
requires remapping those positions.

## Place only the intended speaker's caption

Keep speaker attribution aligned with the timed cues; the tracking array supplies the head position
only for frames where this treatment follows them. A `null` region hides the tracked caption on that
frame or falls back to ordinary placement if intentionally designed. End a cue cleanly at the
speaker handoff so old words never linger over the next speaker. Neither a detector track nor the
mere presence of a listening face extends someone's speech.

Anchor each tracked cue centered horizontally above the head box's top edge (bottom-center anchor on
the text) while keeping consistent font size, width, and outline.

## Inspect the actual placement

Extract frames and contact sheets around camera changes and speaker handoffs to inspect the actual
rendered video. Check the first and last frames of each tracked cue, the whole cue's clearance above
hair or hats, top-edge clipping, and collisions with graphics. Watch the rendered passage with
speech to judge jitter, wrong-person jumps, and reading rhythm. When source timing or visual
presentation changes, remap the affected observations rather than carrying stale coordinates forward.
