# CutMaster flow (ATLAS version) — hubuhu

User order 2026-12-30 13:20: flow 100% CutMaster-er moto,
automatic paste-er alada flow na. Extra tab/tool/UI delete.
Steps bar: **1 Video → 2 AI → 3 Edit → 4 MP4**.

1. **Video** — style select (pluggable config, paywall nai) +
   video load (browser-ei thake, upload/storage copy nai) +
   ring/framing (ring size default 59, zoom, offset, layout
   ring/full/square-left/mobile) → **Looks right**.
2. **AI** — provider choice **Gemini / AI Studio / Claude /
   ChatGPT**, **Download audio** (16kHz mono, ~2.3s part-e beep
   shoho vag), **Copy prompt** (part count shoho auto prompt),
   JSON paste field **"The AI's answer"**, **Open in editor**.
   AI JSON shape: `{style,lang,title,words:[[n,"word",part]],
   remove,scenes}` — scene type full/chat/counter/chart/toggle/
   steps/network/checks/crowd/compose, `at` word-mark
   `w28` / `w28e` / `w28+0.2`. Muse chaile nije audio shune
   JSON baniye ei field-ei paste kore dite pare — UI oder motoi.
3. **Edit** — 7 tab: Style / Animation / Text / Picture /
   Colour / Sound / Pauses. Animation-e 17 layout (Full screen,
   Message, Write and send, Crowd, Icon, Text on top/middle,
   Zoom in, Floating/Voice message, Two-way chat, Tick list,
   Steps, Going up/down, Crowd thins out, Reels screen) +
   content fit hole Number/Chart/Switch. Scene list: thumb,
   transcript, editable text, drag order, double-click edit,
   remove scene + Undo, hide/bring back, Keep whole video.
   Text: add text scene/whole, drag, size/colour/back/delete,
   voice sync -50..50. Picture: add picture/logo + drop.
   Colour: 10 swatch + own picker + Keep style own colour.
   Sound: effects loudness, Music None/Soft tune/Your own song,
   music loudness, Use cleaned voice. Pauses: Cut short/all/
   nothing duration shoho.
4. **MP4** — **Make MP4**, browser-ei render + download, sound
   shoho, silence cut + remove[] cut apply kore. **Full HD
   1080x1920 default**, HD 720x1280 option, % + ETA + Pause,
   Done time/size, Download MP4, Change it again. Browser avc1
   MP4 record na korle WebM hoy, UI-te honest label thake.

## Pluggable style engine (vitore, extra UI na)

Style = pure config (`src/cutmaster/styleRegistry.ts`): colours,
gradient, font, layout, animation, subtitle, sound defaults,
drawer variant (`classic` / `premium` / `minimal`). Drawer
(`src/cutmaster/sceneDraw.ts`) shudhu config pore, tai notun
style-e preview + MP4 render kaj kore — code rewrite lage na,
paywall-o nai (sob style sobar jonno khola).

Notun style add: `BUILTIN_STYLES`-e config object, ba code theke
`registerStyle(config)` / `importStyleJson(json)` (partial JSON-o
chole, baki field Reel Edit theke fallback, localStorage-e save).

Core logic (`src/cutmaster/cutJson.ts`) pure + unit-tested:
`tests/cutmaster-flow.test.mjs`.
