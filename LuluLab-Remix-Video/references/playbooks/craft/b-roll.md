# Material-led pictures and B-roll

An image or video can carry a passage's visual answer: evidence for a claim, a place to inhabit, an
action to understand, a contrast or a joke. B-roll is a common editorial use of that material while
a performance carries the passage's words and time. The same materials can also lead the picture
through a narrated explanation or a speech-free sequence. Choose their role from what the viewer
needs to see, rather than from whether the source is a still, a moving clip or a person.

## Give the material a reason to appear

Creator-led video often shows the speaker's life while their performed words continue: working,
studying, travelling, using a product or reacting in another situation. Those pictures make the
person and world more tangible. The person visible in a lifestyle image or silent clip may be the
same person whose voice is heard; the placed performance still owns the words. A different passage
may use a visible speaking performance whose own delivery carries the words. [Voice and performance](voice-and-performance.md)
owns that distinction.

An image can hold a product fact while the speaker makes a claim. A moving demonstration can show
the action that proves it. A screenshot can make an interface state readable. One well-chosen
picture may carry the thought more clearly than a new shot for every noun. When the work needs new
material, [image direction](image-direction.md) or [video direction](video-direction.md) owns its
creation; this page owns why and how it appears in the work. When the screen itself carries the
explanation or evidence, [screen demonstrations](screen-demonstrations.md) owns that directing choice.

## Choose the relationship to the thought

**Exact correspondence** serves a claim whose meaning depends on a particular picture being
visible at that point. Give that image or clip the display duration the claim needs. A brief
display can use part of a longer source; the generation request's duration does not set its
display duration.

**A visual thought across several pictures** can convey a habit, history, process or attitude.
The pictures may be separate Clips or scenes inside one generated clip. Their changes can follow
the argument's beats without assigning a cut to every spoken noun. When the reference's exact
picture-to-claim correspondence matters, preserve that closer relationship instead.

A generated multi-scene clip needs clear direction for scene order and meaningful actions in the
video prompt. A direct still image, an existing video clip, or independently arranged media may
serve the same visual purpose without a multi-scene generation.

## Compose material and performance in the same picture

A still can fill the full frame; a video can play beside a moving presenter; either can sit within a
frame, crop, mask, or designed border. The chosen picture can lead attention while the performance
remains visible elsewhere, or it can occupy the whole view while that performance's audio
continues. Its location and layer order follow the composition, not its B-roll name.

When assembling independent pictures or clips with `ffmpeg`, control their placement, scaling,
crop, appearance, and playback explicitly. A still image can be displayed for its planned duration
without converting it into a generated video. A border or animated frame is a presentation choice;
it does not require a new kind of source material.

A video's location sound or action sound can contribute to the mix when it helps the moment.
Picture placement by itself does not replace the performed speech; [sound and mix](sound-mix.md)
owns how those audible contributions meet.

## Let the picture enter and leave on its own terms

A picture answering a spoken claim can follow a spoken span or key moment; a musical beat or
physical action may call for explicit clock timing. Its visual span need not start or end with a
speaker's appearance. A partner may begin speaking while the last lifestyle picture stays up, then
become visible later: the sound-picture handoff forms a J-cut. The audio mix establishes whose
words are heard while the visual edit chooses when views change.

Choose the end by the thought, action, and time needed to read the picture. A still remains present
through its planned span; a moving clip also has its own playback duration. Let a clip finish when
its last action matters, or cut it where the edit gains the better beat. Holding, looping, or
retiming is an expressive choice, not a consequence of the slot being longer than the clip.

Adjacent pictures may meet cleanly on a spoken beat, bridge the pause between words, or
intentionally reveal another view. Inspect the rendered cut and frame-grid contact sheets to catch
any unintended flash, gap, or exhausted clip at cut boundaries.

## When material leads the whole passage

A music-led montage, tactile process film, or visual product explanation can make images and clips
the main sequence. Choose cuts from the visual argument, physical action, or musical phrase. A close
view earns its change when it reveals what the wider view could not; a quiet contact or settling
motion may deserve time to finish. [Sound and mix](sound-mix.md) owns how recorded, generated, or
separately mixed sound supports that material.

A wordless performed passage can supply its own clip boundaries; a passage made entirely of
pictures and graphics can use planned beat timings in `Timeline.md`. Neither requires a hidden
speaking track.
