# Premiere Pro + After Effects + CapCut gap — honest status (updated 2026-12-30 ~09:55 Asia/Dhaka)
True kotha: sob feature ashe nai. Fake claim na. GPT 16 category + Gemini 15 gap serial plan.
Counts re-verified from code at update time; full short-edit inventory: `docs/SHORT_EDIT_SYSTEM.md`.
Legend: LIVE = browser/pipeline-e kaj kore tested · PARTIAL = ache kintu pura na · MISSING = nai, browser-feasible queue · SERVER = server/GPU/ffmpeg lagbe

| # | Category | Status | Ki ache / ki baki |
|---|---|---|---|
|1|Project/media bins, proxies, relink, autosave|PARTIAL|autosave/My Videos live; IndexedDB ekhon ache kintu single `current-video` slot (`src/lib/mediaStore.ts`) — bins/multi-asset/relink/proxy library still MISSING (Top20 #3)|
|2|Timeline dynamic tracks trim/ripple/roll/slip/slide split|PARTIAL|editor drag/trim/split live; pipeline timeline_engine.py dynamic tracks+ripple/roll/slip/slide tested 2026-12-30; UI wiring queue (editor file conflict avoid)|
|3|Preview frame-accurate, scopes, safe margin|LIVE|requestVideoFrameCallback cue, Lumetri scopes pixel, safe zone (8/18/4/12%) + SafeZoneOverlay|
|4|Transform/crop/mask/feather/tracking|PARTIAL|canvas layers/keyframes live; mask params pipeline; tracking partial, face-safe heuristic only (face tracking na)|
|5|Speed ramp/freeze/reverse/optical flow|PARTIAL|ramp/freeze/reverse ache (Effects panel 8-ta); optical flow SERVER/partial (pro2 preview)|
|6|Colour curves/HSL/LUT/wheels/scopes/match|PARTIAL|scopes+match live; ColorWheel panel ache; curves/HSL/LUT pipeline filter tested; wheels full UI partial|
|7|Effects/transitions/filters quality|PARTIAL|MotionPilot 32 transition preview-grade + main panel-e 6 wired (hard-cut/light-leak/white-flash/blur-whip/punch-zoom/fade); effects 8, filters 12; quality-over-quantity batch queue. "32 wired" claim na|
|8|Keyframes/easing/graph editor/expressions|PARTIAL|graph editor live; pipeline bezier eval tested; AE expressions partial (pro2)|
|9|Text/captions SRT Bangla word highlight|LIVE/PARTIAL|word timing + karaoke `#793CD5`, SRT in/out live; browser speech = Web Speech API (browser-dependent, Bangla accuracy guarantee nai), pipeline whisper alada|
|10|Audio waveform/fades/ducking/EQ/denoise|PARTIAL|SFX 9 synthesized kind (pop/whoosh/ding/tick/buzz/click/typing/riser/thud, gain default 70), music catalog 13 track (age "25" bola chilo — vul, corrected), ducking/fades live logic; waveform peaks tested; EQ/denoise partial|
|11|Stickers/overlays/templates/brand kit|LIVE/PARTIAL|graphics slim index 5275 (5243 icon + 18 card + 14 animation; full glyph data off-site atlas-edit-e), presets/templates 13, auto icons 40, gradients 16; brand kit partial|
|12|AI captions/silence/reframe/B-roll|LIVE/PARTIAL|captions+silence analysis live (cut render-e apply, CutMaster-e marker clip); AI JSON paste-back import ache, editor nije AI call kore na; reframe/B-roll suggest partial; BG remove SERVER|
|13|Chroma/blend/stabilise/denoise|PARTIAL|Keylight/blend ache; stabilise partial; temporal denoise SERVER|
|14|Export MP4/WebM queue|PARTIAL|browser canvas WebM (device-dependent) + ffmpeg MP4 crf17 command/pipeline real MP4; render queue UI ache; full browser MP4 sob device-e na|
|15|Collaboration/cloud/API/plugins|PARTIAL|MCP 26 tool + window.ATLAS_EDITOR (api.json 16 method) + postMessage; cloud/realtime MISSING, backend nai|
|16|Mobile/PWA/performance|PARTIAL|mobile nav auto layout live; PWA/offline/proxy MISSING; phone proof per-feature pending|
|17|AE: puppet pin, shape trim/repeater, track matte, Camera3D, particles, paint/clone, roto|PARTIAL|pro2 24 module preview/parameter-level; true roto/3D tracker SERVER|
|18|Gemini gaps: lossless cut, OTIO interchange, whisper.cpp offline, auto-editor, PySceneDetect, stem separation, SAM2, node comp, upscale/interpolate, OCIO, Remotion, review tracking, screen demo, GPU timeline|PARTIAL/MISSING|silence/scene/caption equivalents live; OTIO/node/OCIO/upscale/stem MISSING or SERVER|

## Counts (2026-12-30, code theke verified)
- Panels: components 36 · cutmaster 23 · auto 19 logic + 4 panel · pro2 24
- Presets/templates 13 (7 house + 6 reference) · auto styles 5 · layouts 6 · scene kinds 11 · animation variants 11 + 4 style
- Transitions 32 preview / 6 wired · effects 8 · filters 12 · shapes 12
- SFX 9 synthesized kind · music 13 track (motivational 3 / teaching 3 / calm 7)
- Stock catalog 79 entry (Study 16, Motivation 14, Physics 13, Medical 12, Chemistry 12, Biology 12) — matro 2 R2-playable, 38 localFile, baki search-page link
- Graphics index 5275 (icon 5243, card 18, animation 14) slim only
- LIVE: 1 category pura (preview/scopes/safe margin); captions + stickers/templates LIVE/PARTIAL (browser-dependence + off-site glyph data karone)
- PARTIAL: 15 category · PARTIAL/MISSING: 1 (Gemini gaps)
- MISSING (browser-feasible queue): bins/multi-asset/relink, PWA/offline, cloud versioning, OTIO export, node compositing basic, brand kit pura
- SERVER/GPU limit (fake claim na): true AI BG/roto/content fill, 3D camera tracker, generative extend, AI upscale, voice clone, stem separation quality, full browser MP4 encode sob device-e
## Next serial batch (Top20 order)
1. IndexedDB media bins + relink (single-slot theke multi-asset) 2. Timeline UI ripple/roll/slip wiring 3. Colour wheels UI pura 4. Effects quality 15-25 5. PWA shell 6. OTIO export
Pipeline side done ei batch-e: timeline_engine.py (tracks/trim/ripple/roll/slip/slide/split, keyframe bezier, mask, curves/HSL/LUT, waveform, fades) unit tested.
Note: parallel agent-ra panel add kortese (snapshot-e components 31→36) — quote korar age recount.
