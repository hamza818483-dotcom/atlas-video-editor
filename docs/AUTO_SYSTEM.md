# CutMaster Auto System — what it does, its API, and its honest limits

The CutMaster tab (অটো এডিট / "Auto Edit") is the ATLAS reel auto-edit
surface in this editor. This document describes the system **as it exists
in the code today** (`src/components/CutMasterPanel.tsx` +
`src/cutmaster/*.tsx`), not as marketing. Where a panel only previews,
simulates, or records a marker, it says so plainly.

Related docs: `docs/API.md` (Muse JS API / MCP), `docs/FEATURE_GAP.md`
(browser limits vs CapCut/Premiere/AE), `README.md` (CutMaster style
rules + honest export note).

## 1. Shape of the system

- Entry point: the `CutMaster` tab in `src/App.tsx`, rendered by
  `src/components/CutMasterPanel.tsx`.
- The panel is a 9-section switcher — `Video`, `AI`, `Edit`, `MP4`,
  `Style`, `Scenes`, `Text`, `Sound`, `More` — with a 4-step flow header
  (`StepFlow`: Video → AI → Edit → MP4), a Bangla/English toggle
  (`LangToggle`, default Bangla), and the always-visible
  `CutMasterExact` strip (style/font/colour/SFX/music/pause controls).
- There is **no backend and no `src/auto/` code**: everything runs in the
  browser tab on the user's device. The site is a static Cloudflare
  Pages deploy; the CutMaster panels make no network calls of their own.
- The house style it encodes (approved 2026-12-30): tight cuts on
  pauses, no dead/blank first frame, speaker centred with
  speech-matched punch-in, 2.5–4s beats, subtitle at the bottom over a
  halka (light) black scrim, never over the face, Hind Siliguri Bold
  white with the spoken word in a purple `#793CD5` box (the `cutmaster`
  preset variant uses deep-red `#C81E1E` hero text, hard cuts,
  `full-bleed-cuts` layout — see `src/presets/presets.ts`).

### Section → components map

| Section | Components (`src/cutmaster/`) | What the user gets |
|---|---|---|
| Video | `UploadSample`, `StylePicker` | Load a local video (or a generated sample), pick a house style |
| AI | `AiPrompt` | Build a script prompt, paste back JSON scenes, add them |
| Edit | `SceneEditor`, `SceneTypes`, `InspectorCM`, `DragResize` | Scene list, scene-type picker, inspector, drag/resize stage |
| MP4 | `RenderPanel`, `MyVideos` | Render settings + ffmpeg command; saved video list |
| Style | `StylePicker`, `ColourBg`, `AnimationVariants` | Style, colour background, animation variants |
| Scenes | `SceneTypes`, `ChartTicket`, `RightWrong` | Scene builders: chart/ticket, right-vs-wrong |
| Text | `BanglaText`, `WordCaptions`, `FaceSafe`, `PictureIcon` | Bangla text styles, word-timed captions, face-safe checks, picture/icons |
| Sound | `SoundPanel`, `PausesPanel`, `SilenceCut` | Sound/SFX preview, pause tightening, silence-cut waveform |
| More | `MyVideos`, `PictureIcon`, `FaceSafe` | Saved list + repeat of icon/face-safe tools |
| Always | `StepFlow`, `LangToggle`, `CutMasterExact` | Step header, language, exact style/SFX/audio-guard strip |

## 2. Internal API (component contract)

Every CutMaster component talks to the editor through two optional
callbacks. There is no other shared state bus between panels.

```ts
// The one contract almost every panel uses:
interface CutMasterPanelProps {
  onAdd?: (title: string) => void;   // add a graphic clip with this title
  onVideo?: (objectUrl: string) => void; // UploadSample only: set preview video
}
```

Wiring in `src/App.tsx`:

```tsx
<CutMasterPanel
  onAdd={(t: string) => add(t, 'graphic')}   // add() = addClip({title: t, track: 'graphic',
                                             //   start: min(playhead, 24), duration: 4})
  onVideo={(u: string) => setVideoSrc(u)}
/>
```

Consequences of that contract, stated honestly:

- **Applying a CutMaster action adds a 4-second graphic clip whose
  title describes the action** (e.g. `Style: <name>`,
  `Silence cut (-12.4s, 8 gaps)`,
  `pauses:normal:thresholdDb=-40:minPause=0.50:keepPause=0.18:keepWholeVideo=1`,
  `CutMaster SFX pop word-sync 60%`, `MP4 Render · <outputName>`).
  It records intent on the timeline; it does not by itself re-cut the
  source video, move subtitle timing, or mix audio. The real edit is
  finished with the editor's timeline/subtitle/export tools or the
  ffmpeg path below.
- Panels are independent: changing a value in one panel does not update
  another panel's preview, except through the timeline clip it adds and
  the `localStorage` keys below.
- `onAdd`/`onVideo` are optional so panels can render standalone; with
  no handler, buttons still preview but add nothing (some panels say so
  in their status line).

### Persistence (browser `localStorage` only)

| Key | Owner | Contents |
|---|---|---|
| `atlas-cm-style` | `StylePicker` | Selected house-style id |
| `atlas-cutmaster-scenes-v1` | `SceneEditor` | Scene list (debounced autosave) |
| `atlas-cutmaster:my-videos:v1` | `MyVideos` | Saved video list (titles/links, not video bytes) |
| `atlas-cutmaster:my-videos:draft:v1` | `MyVideos` | In-progress draft text |
| `atlas-cutmaster-sample` | `CutMasterExact` | Style/font/colour/SFX/music/duck/fade/pause sample settings |

Nothing is uploaded; clearing site data clears these. Uploaded video
files are held as in-memory object URLs (`URL.createObjectURL`) and do
not survive a reload.

## 3. External API (driving CutMaster from outside)

CutMaster has no dedicated HTTP API — the site is static and has no
server write endpoints. It is driven through the editor's existing
access routes (full detail in `docs/API.md`):

1. **Preset / system apply**
   - JS: `window.ATLAS_EDITOR.setPreset('cutmaster')`
   - MCP: `apply_system {name, system: 'cutmaster'}` (also
     `list_systems`) — applies preset + layout + transition + subtitle
     style + volumes to a project JSON, keeping existing small/hero
     text. `setPreset` alone only switches the preset id in the open
     editor.
   - URL: `?preset=cutmaster&tab=CutMaster`, or a full project via
     `#project=<base64url JSON>`.
2. **JS API** (`window.ATLAS_EDITOR`): `getProject`, `createProject`,
   `loadProject`, `addClip`, `addSubtitle`, `addStock`, `setLayout`,
   `setPreset`, `setTransition`, `setTab('CutMaster')`, `seek`, `play`,
   `pause`, `exportProject`, `export`, `setToken`. Note `export()`
   only opens the Export panel and returns project JSON + URL — browser
   WebM export still needs a user click.
3. **postMessage / CustomEvent**: `{type:'atlas-editor', requestId,
   method, args}` → `{type:'atlas-editor-result', requestId, ok,
   result}`; events `atlas-editor-command` / `atlas-editor-result` /
   `atlas-editor-ready`. If a local token was set with `setToken`,
   postMessage commands without it are rejected.
4. **MCP server** (`mcp-server/server.mjs`, stdio, 26 tools): project
   JSON is the interchange format; every tool returns an editor URL
   with `#project=…`. The MCP server **does not render video** — it
   writes project JSON under `mcp-server/projects/`.
5. **Project JSON import/export** (sidebar footer): `{name, clips[],
   subtitle{}, preset, layout, transition, musicVolume, sfxVolume}`.
   CutMaster marker clips travel inside `clips[]` as graphic clips with
   descriptive titles; panel-local state (scene list, style choice,
   My Videos) does **not** travel in project JSON.

There is no API to run a CutMaster panel headlessly (no
`runSilenceCut()`, no `autoEdit(video)`): automation composes project
JSON / preset / clips through the routes above, and a human (or the
browser) does the visual check.

## 4. What is real, what is preview, what is simulated

### Real (works on the user's actual input, in-browser)

- **Upload** (`UploadSample`): file picker / drop, object-URL preview,
  duration/resolution probe from the file itself. Files stay on the
  device.
- **Generated sample**: a real 3s, 540×960 canvas animation recorded
  with `MediaRecorder` into an actual WebM blob (where the browser
  supports `canvas.captureStream` + `MediaRecorder`; otherwise it says
  so and only adds the sample note).
- **AI scene import** (`AiPrompt`): builds a copy-paste prompt asking
  an external AI for 6–10 Bengali scenes as strict JSON
  (`{scenes:[{text, hero, duration, visual}]}`), then validates pasted
  JSON locally (array or `scenes` object, max 100 scenes, `text`
  required, `duration` 0–60s, markdown fences stripped) and adds each
  scene's `text` via `onAdd`. **No AI model is called by this editor**
  — the user runs the prompt elsewhere and pastes the reply.
- **Previews that genuinely render**: Bangla text styles, colour
  backgrounds, animation variants, chart/ticket and right/wrong scene
  builders, drag/resize with face-safe zone, word-caption karaoke
  preview, face-safe subtitle-band checks. These render real
  HTML/CSS/SVG previews; applying them adds the marker clip described
  in §2.
- **Sound preview** (`SoundPanel`, `CutMasterExact`): WebAudio
  oscillators synthesize SFX (pop/whoosh/ding/tick/buzz/click/typing)
  and pad/music beds for audition, with volume/duck/fade controls and
  an audio guard (pass only if SFX ≤ 85%, music ≤ 40%, ducking on).
- **Settings persistence** per the `localStorage` table in §2.

### Preview / estimate only (does not analyse your video)

- **Silence cut** (`SilenceCut`): the waveform is a **deterministic
  synthetic speech pattern** (72s, fixed speech bursts), not decoded
  from the uploaded file. Threshold (default −35 dB), minimum silence
  (Gentle −42 dB/0.9s, Balanced −35 dB/0.6s, Tight −28 dB/0.3s) and
  padding sliders recompute segments on that sample waveform so the
  user can tune the feel; Apply adds a summary marker clip. It does
  not cut the real audio track.
- **Pauses** (`PausesPanel`): preset/threshold controls produce an
  estimated saving and a stable settings string
  (`pauses:<preset>:thresholdDb=…:minPause=…:keepPause=…:keepWholeVideo=…`)
  for the real render step to honour. No audio is analysed.
- **Face-safe** (`FaceSafe`, `DragResize`): geometric checks against a
  fixed face-safe box and the bottom ~10% platform-UI band. There is
  **no face detection** — if the speaker is not where the box assumes,
  the check cannot know.
- **Word captions** (`WordCaptions`): timing is edited/previewed
  manually (split, hero word, karaoke playhead). There is **no speech
  recognition / auto-transcription** in the CutMaster tab; caption text
  and timing come from the user or the AI-prompt JSON.

### Simulated (labelled in the UI, creates nothing)

- **Render MP4** (`RenderPanel`): the progress bar is a timer
  simulation — the panel itself says "Simulated preview … no MP4 file
  is created or downloaded in the browser." The real deliverable of
  the panel is a copyable ffmpeg command, e.g.
  `ffmpeg -i input.mp4 -vf "scale=…:…,pad=…:…,fps=…" -c:v libx264
  -crf … -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k
  -movflags +faststart "<outputName>"`, to run locally. It scales/pads
  and re-encodes; it does not yet encode the timeline's cuts,
  subtitles, or SFX — those must be added to the command or done in
  the editor's Export panel (browser WebM preview download).

## 5. Honest limits (do not promise past these)

1. **No one-click auto-edit of a real video.** "Auto" = guided panels,
   house-style presets, marker clips, and settings strings. A finished
   reel still needs the timeline/subtitle pass and an export check.
2. **No server/GPU work**: no AI generation, transcription, face or
   object tracking, background removal, voice clone, or MP4 render
   farm. Anything needing those goes through the external-AI prompt
   flow, a local ffmpeg run, or a desktop tool (see
   `docs/FEATURE_GAP.md`).
3. **Browser export limits** (from `README.md`): export runs on the
   user's device, may be real-time, WebM is the reliable browser
   format and MP4/H.264 is not guaranteed in every browser, long or
   high-resolution clips can exhaust phone memory, and backgrounding
   the tab can stall it. Target remains 1080p vertical, `yuv420p`,
   clean audio — if the browser cannot produce that, say so and use
   the ffmpeg path.
4. **Audio is audition-only**: synthesized SFX/music previews are not
   mixed into any export by these panels; volumes/ducking are recorded
   as settings/markers for the render step.
5. **State is local and partial**: panel state lives in `localStorage`
   on one browser; project JSON carries clips/subtitle/preset, not
   panel state; uploaded files are session-only object URLs. There is
   no account, sync, or cloud project storage.
6. **Style rules are guidance, not enforcement**: panels encode the
   ATLAS rules (bottom subtitle, halka scrim, face clear, original
   logo colour, no blank first frame), but nothing blocks a user from
   dragging an overlay over the face or exporting without checking.
   Final proof is always playing the exported file on a real phone.
7. **Numbers are estimates** where labelled: pause/silence savings,
   render progress, and affected-share figures are computed from
   presets/sample data, not measured from the user's clip.

## 6. Safe usage checklist

1. Upload the speaker video (Video) or generate the sample to learn
   the flow; pick the house style.
2. AI tab: copy the prompt, run it in your AI of choice, paste the
   JSON back, fix any validation error it reports, add scenes.
3. Edit/Scenes/Text: arrange scenes, set Bangla text and word
   captions, keep subtitles in the bottom face-safe band.
4. Sound: audition SFX/music, set pause/silence settings, pass the
   audio guard (SFX ≤ 85%, music ≤ 40%, duck on).
5. MP4: copy the ffmpeg command for a real MP4, or use the Export
   panel's WebM preview; never treat the simulated progress as a
   finished file.
6. Play the exported file start to finish on a phone: first frame not
   blank, subtitle timing matches the voice, face clear, logo
   original colour, audio level sane. Only then publish.
