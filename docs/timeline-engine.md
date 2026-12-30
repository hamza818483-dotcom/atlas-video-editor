# Timeline engine — first production increment

This change reconnects the existing editor UI to real imported media. It also restores the history and charcoal tokens inadvertently reverted in main's subsequent real-editor layout commit, retaining its fullscreen button, progress counter, responsive preview intent and grouped navigation. Latest Smartboard preset, stock/music libraries, compare mode, frame sizing, zoom/pan, inline subtitle editor, pause-all behavior, speech fixes, legacy single-file storage migration and performance/security changes remain intact. On narrow screens the compact sticky preview is opt-in (Pin preview) so timeline taps are not blocked. Compare and non-timeline graphic overlay cards are preview-only; export renders source-backed timeline clips.

- Media upload creates source-backed clips with measured duration; additional media stays in the app-wide asset list across tool changes. Video, audio and still images can be placed on the existing timeline. The pristine illustrative demo is replaced by the first real import (one undoable edit).
- Immutable clip source offsets, source duration, playback rate and volume/mute persist in project metadata. Splits advance the right-hand source offset; left trims advance/rewind it, right trims respect source length. Ripple delete closes the gap only on the selected track. Clip history is bounded to 100 edits.
- Preview and export share the same canvas compositor and timeline time mapping. Overlapping visuals paint in clip order, active audio streams mix; gaps are black. Source-relative CutMaster cues follow split/moved clips. Text clips retain font, size, color, gradient, shadow and position.
- Media files are stored locally in IndexedDB, where available. Refresh can restore saved files. Missing files can be relinked from Inspector to the original asset's split clips. Browser storage can be evicted, and exported project JSON is not a portable media archive.
- Real-time MediaRecorder export includes canvas video and an AudioContext mix. Resolution, aspect ratio, frame rate, approximate bitrate quality, progress, cancellation and download are available. MP4 is shown only where the browser reports codec support; otherwise WebM is available for conversion.
- This is not a general offline, frame-locked NLE renderer: real-time recording may drop frames under load; backgrounding cancels export. Preview is vertical; nonvertical exports reflow the shared scene. Unsupported effect/transition/graphics placeholders are explicitly identified, not rendered as finished effects. Legacy demo view stays available without source media. Complex preset artwork, transform/keyframe animation, advanced effects, waveform/thumbnails, large-project optimization and complete audio bus controls remain future work. Remote media needs CORS. No physical-device or live deployment verification.

## Checks

Run `npm run build`, `node --test tests/*.test.mjs`, and Python Playwright tests `tests/timeline.browser.py`, `tests/workspace.browser.py`, `tests/composition.browser.py` (CHROMIUM_PATH optional; last test also requires ffmpeg/ffprobe). The composition test generates its own colored video and test tone, verifies timeline source mapping and recovery, downloads actual muxed output and decodes it to verify color and audio.

## Integrated frame-based timeline (schema v2)

The editor merges the previous timeline branch with the more recent main renderer and inspector. Existing seconds-based clip API calls remain supported; timeline commands use integer frames (default 30 fps). The seconds-based bridge re-derives frame fields when legacy clients copy or cut clips. Undo/redo retains the current playhead/zoom. Media is still stored locally in the existing asset database; the timeline project's frame data is also checkpointed in IndexedDB.

Track controls: L = lock edits, M = mute audio, H = hide visual/text, S = solo. Multiple solo tracks can be active. Hide does not mute audio; mute does not hide video. The shared composition evaluator honors the flags in preview and export, including on children of compounds.

Choose **Multi select**, click clips, then **Group** or **Nest**. Groups move together horizontally and delete together (all members must be unlocked); individual trims and splits remain available. Ungroup before ripple deletion if its affected range includes a group. Compound clips contain child tracks and relative clip positions; moving/trimming/splitting the parent changes the visible window non-destructively. **Unnest** expands the visible child intervals back to timeline rows, and can itself be undone. Child clips and media references persist on reload. Compound editing currently uses unnest/re-nest, not a dedicated nested-sequence editor. Compound parents are 1x speed, and track flags affect their descendants. Nesting can change layer ordering relative to unrelated overlapping clips; use Undo if the composition differs. Container transforms, time remapping, effects and independent track layouts are not implemented on compound parents.

Run `npm test` (Node 22+) and `npm run build`. CI also runs real generated-media export and responsive desktop/mobile browser tests. No change to MP4 hardware availability or MediaRecorder realtime timing guarantees.

## Preview selection increment

In the real composition canvas, click a rendered media or timeline text clip to select its timeline item. The selection box comes from the same canvas drawing coordinates used for export. The selected clip toolbar keeps three drag controls separate even when the selected text is very short: Move (drag in two dimensions), Resize (drag horizontally), and Rotate (drag horizontally). A pointer gesture draws a transient preview and commits one undoable edit at release (cancel restores the previous state). Text clips also support the Edit text action in the selected clip toolbar and existing Inspector font/size/colour controls. Text transforms render in preview and export through the shared compositor. Nested child selection resolves to its parent; unnest to edit individual children. Selection is geometric, not alpha/pixel-perfect, and media hit boxes approximate the layout bounds (not mask contours). Global auto-caption overlays and legacy placeholder graphics are separate paths and are not covered by this increment.

### Integrated motion and source comparison

Transform keyframes use source-time coordinates. Each key may specify an outgoing
`easing` (linear, hold, ease-in, ease-out, ease-in-out, cubic-bezier) and an optional
normalized four-number `bezier` tuple. Old projects default to linear. The inspector
plots sampled value and speed curves and permits keyframe navigation, copy/paste,
and five editable transform motion presets. The same evaluator is used for both
canvas preview and export; this is not a separate CSS animation. The graph is
not yet a draggable tangent-handle editor or an arbitrary-effect animation system.

The raw/edited comparison follows the active video's source time and playback
rate. The divider can be dragged or adjusted by arrow keys and its split is
remembered locally. The raw view is deliberately muted to avoid doubling audio.

The SFX library now generates original synthesized PCM WAV assets offline and
inserts them at the captured playhead. They are stored like imported media,
can be trimmed/moved/undone and included in audio export. The transition library
exposes only the entrance effects supported by the shared renderer; remaining
transition definitions are not enabled until their actual compositing support
exists. The existing duration control now updates the selected clip.

Run `npm test`, `npm run build`, then all browser scripts listed in
`.github/workflows/batch-1a.yml`. The new motion/compare/SFX browser test checks
persistent easing and history, seek during playback, split persistence and an
actual decoded non-silent audio stream from the exported video.

### Frame-space compositing and SDR colour

Media clip inspector sections now expose independent crop edges, rectangle or
ellipse masks (position, size, expansion, feather, inversion), eight Canvas
blend modes, RGB colour-key transparency with softness and spill suppression,
and exposure/contrast/highlights/shadows/whites/blacks/temperature/tint/
saturation/vibrance. The normalized optional `layerStyle` is persisted with
the clip, copied/split non-destructively and included in command history.
Old project files need no extra migration and keep their original appearance.
Crop and mask coordinates are output-layer frame-relative, not source tracking.
The processing is CPU-based on a reusable transparent canvas; 1080p and high
frame rates may be slower, especially on mobile. These are SDR corrections,
not an HDR/log colour-management system, and not a full Lumetri replacement.
Pen masks, tracked masks, track mattes, adjustment-layer stacking, HSL secondary
and colour wheels remain follow-up work.
The layer test checks actual decoded export pixels after undo/redo and reload.

### Advanced colour and visual effects

The Colour correction section also has master/R/G/B five-point piecewise-linear
curves and 3D .cube import (2–33 samples per axis, 4 MB input limit, red-fastest
data, optional domain bounds, trilinear interpolation). LUTs are attached to the
actual clip and retained in project history/persistence. The shared renderer
uses cached normalized LUTs. The inspector's signal monitors sample the edited
preview at low resolution while open: RGB histogram, luma waveform and Cb/Cr
vectorscope. These are SDR approximation monitors, not calibrated broadcast/HDR
scopes. The CPU pipeline can reduce playback/export frame rate with heavy grading.

Effects now include steady blur, local-edge sharpen, frame-space vignette,
deterministic source-timed film grain and screen-blended glow in addition to
the original six supported effects. Applied intensity is editable on the
selected clip. Unsupported speed-ramp/freeze entries are hidden until the time
engine supports them. Wipe, wipe up, slide, slide up, iris and zoom-out entrance
effects are enabled in the transition library; these are clip entrances, not
a full two-source overlap/handle-based transition engine. Preview and export
use the same code for the effect and entrance calculations.

### Concurrent main updates and mobile storage

The share-link cue normalization, marker/overlay import, sparse auto-SFX
planning and preview head-tracking additions were reconciled with the
validated timeline engine. Source-less known SFX markers are synthesized to
deterministic local PCM media for actual preview/export without a hidden undo
step, and regenerate after reload. Live head tracking is experimental,
opt-in, requires FaceDetector and follows the preview only; export uses the
current fixed pan until a time-indexed tracking solution exists.

New imported media uses a single canonical IndexedDB store. Legacy library
assets remain readable (including unused assets). On phones, new media blobs
are cached only within a 25 MB budget; over-budget media remains usable in
the current tab with an explicit relink-after-reload warning. Desktop has no
new artificial cap. Automatic cleanup removes duplicate records with a
canonical counterpart but does not discard the only copy or trim project
versions; the explicit confirmed clear-storage action can remove saved media.

### Shared audio DSP and automation

Select a video or audio timeline clip and open the inspector's **Audio effects**.
Three-band EQ (180 Hz shelf, 1.2 kHz bell, 5 kHz shelf), optional high-pass,
threshold/ratio/attack/release compressor, stereo pan and output gain all run
through the same Web Audio graph in preview and MediaRecorder export. The
preview graph unlocks on a user gesture. Effects are non-destructive optional
`audioStyle` properties in the existing schema v2; old projects remain valid.
The Volume / pan keys use source seconds, so moving, trimming or splitting
clips does not retime their automation. Interpolation is linear or hold.
Use the normal Undo/Redo controls for every property edit.

Source peak measurement decodes the selected source range (up to 64 MB encoded
input); the result is sample peak/RMS in dBFS, not integrated LUFS or true peak.
The optional gain suggestion targets −1 dBFS before effects/fades/mix and is
limited to −48…+24 dB. It is not a limiter or a guarantee against clipping.
Codec support depends on browser decodeAudioData; unsupported media returns
an explicit error. Multiple loud clips may overload the mix. No microphone,
AI voice cleanup or spectral denoiser is implied by these controls.

Validation: `npm test` includes schema, source-time automation and measurement;
`python tests/audio-effects.browser.py` checks actual stereo preview, EQ in
decoded export, project reload, and undo/redo. `composition.browser.py` checks
existing split, compound, track visibility/solo and audio/video export.

### Local voiceover recording

Open Audio → Record voiceover. With an unlocked audio track, the recorder
captures the current playhead anchor, pauses playback, and requests microphone
permission. Stop recording, then explicitly Insert voiceover or Discard take.
The take is decoded to a mono, 16-bit PCM WAV so it has finite, seekable source
duration; it uses the existing asset registration and timeline history path.
The recording remains local; the microphone stops as soon as recording stops,
on discard, or if the panel is left. The take limit is 120 seconds. A project
change or locked audio tracks block insertion rather than silently losing the
take. The browser must support secure-context microphone recording and decoding
its MediaRecorder output. This is not play-through recording or AI enhancement.

The voiceover browser regression uses a synthetic test signal and verifies
microphone tracks stop, insertion at the original playhead (even after moving
it), undo/redo, reload and actual exported audio.

### Text clip typography and motion

The Inspector exposes clip-specific weight, tracking (where canvas supports
letterSpacing), leading, outline colour/width and background colour/opacity.
The existing TextAnim preset library now applies to an unlocked selected text
clip, not a global CSS subtitle setting. All sixteen presets render on the
shared timeline canvas; animations are sourced from clip time rather than
wall-clock time and are preserved in optional `textMotion` and `textStyle`
properties. Preview seeks and MediaRecorder export evaluate the same renderer.
Typewriter uses grapheme clusters where Intl.Segmenter is available; fallback
uses whole words instead of splitting combining marks. Karaoke preset is a
visual word sequence, not transcript-derived word timing (the caption track
already has actual transcript timing). The flip preset is a 2D vertical-scale
approximation rather than 3D perspective. Library CSS examples are illustrative.

Export requests each rendered canvas frame explicitly where supported, fixing
a Chromium text-only capture bug that produced files with only the opening
frames. MediaRecorder remains a real-time recorder, not a deterministic
offline frame encoder; keep the tab visible and avoid overloading the device.
Tests check source-time continuity, all preset motion on the preview canvas,
typography, undo/redo, reload and decoded early/middle/late export frames.
