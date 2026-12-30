# ATLAS Short Edit System — feature inventory (snapshot 2026-12-30 ~09:55 Asia/Dhaka)

Honest inventory of the short/reel edit system in this repo, counted from
code at snapshot time (parallel work may add panels after this; recount
before quoting). No marketing numbers: every count below was grepped /
parsed from the named file. Related: `docs/FEATURE_GAP.md` (Premiere/AE/
CapCut gap), `docs/AUTO_SYSTEM.md` (CutMaster contract + limits),
`docs/API.md` (MCP / JS API).

Legend: LIVE = works in browser/pipeline · PREVIEW = panel previews or
records a marker clip, real render elsewhere · SERVER = needs
server/GPU/ffmpeg outside the browser tab.

## 1. Surfaces (panels in code)

- `src/components/` — 36 panels: Home, Media, Stock, StockPanel2,
  Graphics, GraphicsBrowser, Text, Subtitle, Audio, MusicPanel2,
  SfxLibrary, Effects, Transitions, Layouts, Presets, Templates,
  Thumbnail, Timeline, Preview, CanvasStage, Inspector, FineControls,
  Tools, Progress, Export, CutMaster, MotionPilot, Pro, StudioPro,
  Skills, Systems, ColorWheel, SafeZoneOverlay, Sidebar, BottomNav, TopBar.
- `src/cutmaster/` — 23 CutMaster components (9 sections: Video, AI,
  Edit, MP4, Style, Scenes, Text, Sound, More; 4-step flow; Bangla/
  English toggle, default Bangla).
- `src/auto/` — 19 logic modules + 4 panels (AutoEdit, AutoPreview,
  PauseControls, TranscriptEditor): pipeline, captions, silence, scenes,
  dataScenes, animations, gradients, icons, keyword, speechSync,
  faceSafe, timelineRemap, aiJson, exporter, qa, projectStore, styles,
  music, sfx.
- `src/pro2/` — 24 Studio Pro modules (preview-level mostly, see §9):
  AudioRemix, AutoReframe, Camera3D, CaptionTools, ColorMatch,
  EssentialSound, Expressions, GraphEditor, Keylight, LumetriScopes,
  MulticamSync, OpticalFlow, PaintClone, Particles, ProxyWorkflow,
  PuppetPin, RenderQueue, RotoMask, SceneDetection, ShapeLayers,
  TextBasedEditing, TrackMatte, VoiceTTS, WarpStabilize.

## 2. Presets / templates / styles

- Editor presets (`src/presets/presets.ts`): **13** = 7 house presets
  (Motivational, Teaching, Hero + Stock, Cutmaster, Faceless, Sabbir,
  Smartboard Class) + 6 reference presets (CutMaster Gradient Subtitle,
  Mohai Card-Wipe, মাত্র ২ মার্ক V4, Small Video Left + Text Right,
  MotoCOP Beat, Mobile Layer Frame). Each bundles subtitle defaults,
  layout, transition, music/SFX volume, font; MotoCOP adds beat
  (3.2s interval, 140ms hold).
- Templates panel mirrors the same 13 names — not a second library.
- Auto styles (`src/auto/styles.ts`): **5** (reel, gold, lime, neon,
  studio) with brand/font tokens.
- Layouts (`LayoutsPanel`): **6** (full-speaker, mobile-tab-zoom-out,
  left-square-right-content, cream-motion-cards, speaker-stock-split,
  closing-lower-third). Presets also reference layout ids
  (speaker-centered, smartboard, hero-stock-split, full-bleed-cuts,
  stock-fullscreen, full) — layout vocabulary is not fully unified.
- House subtitle rule encoded: bottom, halka black scrim, Hind Siliguri
  Bold white, spoken word purple `#793CD5` box, never over face;
  Cutmaster preset variant: deep-red `#C81E1E` hero, hard cuts.

## 3. Captions / text

- Word-timed captions + karaoke highlight (`src/auto/captions.ts`,
  `animations.ts` KARAOKE), SRT parse/generate in/out, keyword
  detection + hero keyword, Bangla/English language detect.
- Speech recognition: browser Web Speech API where supported
  (`isSpeechRecognitionSupported`) — **browser-dependent**, not a
  bundled Whisper model; pipeline-side whisper timing is separate.
- Animation variants (`src/auto/animations.ts`): **11** scene variants
  (fade-rise-blur, word-stagger, karaoke, card-wipe, card-rise,
  blur-zoom, pop-blur, slide-blur, line-wipe, invert, invert-flash)
  + none; 4 animation styles (soft, caption, card, punch); easings.
- Scene kinds (`src/auto/scenes.ts`): **11** (message, fullscreen,
  number, steps, chart, icon, right-wrong, switch, write-send, list,
  ticket) with auto scene-kind detection/planning from transcript;
  data scenes (chart/number/steps/ticket) extracted from text incl.
  Bangla digit normalisation.
- AI JSON import (`aiJson.ts`): prompt builders for Gemini/Claude/
  ChatGPT/generic, paste-back JSON scenes validated → clips. No AI
  call is made by the editor itself.
- Gradients (`src/auto/gradients.ts`): **16** presets (bg / gradient /
  scrim / text-gradient families, gold/purple/blue/orange).
- Auto icons (`src/auto/icons.ts`): **40** topic icons (marks, exam,
  MCQ, DNA, flask, atom, heart, brain, …).

## 4. Graphics catalog

- `public/graphics-index.json`: **5,275** entries = 5,243 icons
  (3,436 icon-path + 1,744 lucide + 63 MotionPilot) + **18 cards** +
  **14 animations**. Slim index only (id/name/category/type); full
  path/glyph/licence data stays in `~/workspace/atlas-edit/
  graphics-catalog.json` and is resolved by id/name on add — so the
  deployed site alone does not carry full glyph data for every entry.

## 5. Transitions / effects / filters

- MotionPilot transitions (`src/lib/motionpilot.ts`): **32** (zoom-blur,
  whip-pan, light-leak, film-burn, glitch, cube, doors, fade, dissolve,
  slide, push, spin, flip, ripple, pixelate, mosaic, radial, iris,
  clock-wipe, barn-doors, venetian, checker, diamond, circle, heart,
  star, cross-zoom, swirl, page-curl, shatter, morph, dip B/W) —
  CSS-preview grade; Smart Transitions picks one at random.
- Main Transitions panel: **6** wired transitions (hard-cut, light-leak,
  white-flash, blur-whip, punch-zoom, fade) with validated durations.
  The 32 and the 6 are different sets — do not quote "32 wired
  transitions" for the main timeline.
- Effects panel: **8** (punch-zoom, speed-ramp, freeze-frame, blur-whip,
  warm-grade, light-leak, white-flash, background-blur).
- MotionPilot extras: 12 filters, 12 shapes, 5 sizes (16:9, 9:16, 1:1,
  4:5, 21:9), 7 text anims, 7 SFX presets, 6 reels presets, 6 quick
  tools (razor, undo, voice enhance, smart transitions, auto reframe,
  silence cut).

## 6. Audio: SFX / music / silence

- SFX (`src/auto/sfx.ts`): **9 synthesized kinds** — pop, whoosh, ding,
  tick, buzz, click, typing, riser, thud. Web Audio oscillators/noise,
  **no audio files**; default gain 70 (percent), per-kind mute, aliases,
  scheduling. `src/lib/sfx.ts` is a smaller 3-sound UI set (pop/whoosh/
  click) — duplicate surface, not extra kinds.
- Music catalog (`public/music-catalog.json`): **13 tracks**, ATLAS own
  procedural beds, rights-cleared, 90s each, R2-hosted (motivational 3,
  teaching 3, calm 7). Not 25 — older doc claim corrected.
- Music logic (`src/auto/music.ts`): ducking (dB), fade in/out, gain
  automation, synth loop fallback. Preset defaults: music ~0.20–0.25,
  SFX ~0.5–0.7.
- Silence/pause (`src/auto/silence.ts`): RMS window analysis, silence
  detection, keep/cut segments, 3 pause modes (short/all/none), time
  remapping so captions follow cuts. Analysis is real; applying the
  cut to source video happens at render (ffmpeg/pipeline), and in
  CutMaster it records a marker clip (see §10).

## 7. Stock

- `src/lib/stockData.ts`: **79 items** — Study 16, Motivation 14,
  Physics 13, Medical 12, Chemistry 12, Biology 12.
- Of these, 38 carry a `localFile` (Mixkit free licence clips on disk in
  `~/workspace/stock-library/`, 34 mp4 files present at snapshot) and
  only 2 carry an `r2Url`. The rest are curated Pexels/Pixabay/Mixkit
  **search-page links** — pick + download there, then import. No
  fabricated direct file URLs. So "79 stock clips in the editor" is
  false; 79 catalog entries, ~2 directly playable from R2.

## 8. Timeline / preview / project

- Timeline drag/trim/split, canvas layers + keyframes, frame-accurate
  preview cue (requestVideoFrameCallback), safe-zone overlay
  (top 8% / bottom 18% / left 4% / right 12%), Lumetri scopes (pixel),
  colour match, ColorWheel panel.
- Autosave + My Videos; uploaded video blob persisted in IndexedDB
  (`src/lib/mediaStore.ts`, single `current-video` slot — reload keeps
  video + edit; **not** media bins, no multi-asset library, no relink).
- QA (`src/auto/qa.ts`): clip/subtitle/export validation, audio guard,
  mobile/touch-target/contrast checks, crf17 recommendation,
  24/25/30/60 fps, export resolutions.
- Face-safe checks (`faceSafe.ts`) + speech-sync helpers — heuristic,
  not face tracking.

## 9. Studio Pro (pro2) — honest level

24 modules exist as panels (list in §1): graph editor, scopes, keylight/
chroma, track matte, shape layers, particles, puppet pin, paint/clone,
roto mask, camera 3D, expressions, optical flow, warp stabilise, auto
reframe, multicam sync, scene detection, text-based editing, caption
tools, essential sound, audio remix, voice TTS, proxy workflow, render
queue, colour match. Level: **preview/parameter level** in browser.
True roto, 3D camera tracking, optical-flow quality, AI BG remove,
stem separation, upscale = SERVER/GPU, not claimed.

## 10. Export + API

- Browser export: canvas capture → **WebM** where supported
  (`exporter.ts`, mime picking, audio guard). Real **MP4 (crf17)** is
  via generated ffmpeg command / pipeline render outside the tab —
  full MP4 encode in every browser is NOT claimed.
- CutMaster contract (honest): applying a CutMaster action adds a
  4-second graphic **marker clip** recording intent; it does not by
  itself re-cut source video, move subtitle timing, or mix audio
  (detail: `docs/AUTO_SYSTEM.md` §2).
- MCP server (`mcp-server/server.mjs`): **26 tools** (project/clip/
  subtitle/stock/preset/transition/export + skills/systems/stock search
  + fine exact-value tools); skills.json generated from custom-skills.
- JS API: `window.ATLAS_EDITOR` + postMessage; `public/api.json` lists
  16 methods. Static Cloudflare Pages site, no backend, no secrets.

## 11. Honest limits (do not over-claim)

1. No backend: everything runs in the tab; no cloud projects, realtime
   collaboration, or server render queue.
2. MP4 = ffmpeg/pipeline; browser-only path is WebM (device-dependent).
3. Speech-to-text in browser = Web Speech API availability/quality;
   Bangla accuracy not guaranteed there.
4. Stock: 79 catalog entries, mostly search links; 2 R2-playable.
5. Graphics: 5,275 slim-index entries; full glyph data off-site.
6. Music: 13 beds only; SFX: 9 synthesized kinds, no recorded library.
7. Transitions: 32 preview-grade (MotionPilot) vs 6 wired (main panel).
8. IndexedDB holds one current video; no bins/proxies/relink library.
9. pro2 AE-style modules are preview-level; SERVER items in §9.
10. No PWA/offline shell yet; mobile layout exists, phone proof pending
    per feature.
