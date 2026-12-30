# CutMaster flow (ATLAS version)

Editor-e shudhu ei flow (user order 2026-12-30) — extra tab/tool delete kora.
Steps bar: **1 Video → 2 AI → 3 Edit → 4 MP4**.

1. **Video upload** — browser-ei thake (object URL). Storage copy nai,
   same file abar dile duplicate bane na.
2. **Style select** — pluggable registry (below). Shuru: **Reel Edit**
   (CutMaster free) + **ATLAS Navy Gold** (premium), plus existing auto
   styles ek picker-ei.
3. **Framing / ring** — ring size (default 59), zoom, offset, layout
   (ring / full / square-left / mobile frame) → "Looks right".
4. **Auto audio / prompt / AI JSON** — 16kHz mono audio auto ber hoy,
   ~2.3s part-e vag hoy beep shoho, prompt auto bane. User paste dekhe
   na: script likhle VAD-align, phone-whisper opt-in, ar browser-e AI
   call na hole **Pipeline JSON import (auto-apply)** fallback
   (Advanced/Pipeline details-e audio download + prompt copy shoho).
   AI JSON shape: `{style,lang,title,words:[[n,"word",part]],remove,scenes}`
   — scene type: full/chat/counter/chart/toggle/steps/network/checks/
   crowd/compose, `at` word-mark `w28` / `w28e` / `w28+0.2`.
5. **Scene auto-edit list** — per-scene transcript + editable big lines,
   drag reorder, double-click edit, remove scene, scene type/layout
   change, accent colour. Tabs: Style / Animation / Text / Picture /
   Colour / Sound / Pauses. Silence cut readout + **Keep whole video**
   undo.
6. **Make MP4** — browser-ei render + download, voice + SFX + music
   sound shoho, silence cut + remove[] false-start cut apply kore.
   **Full HD 1080x1920 default**, HD 720x1280 option, % + ETA + Pause,
   Done time/size, Download MP4, Change it again. Browser avc1 MP4
   record na korle WebM hoy ebong UI-te honest label thake.

Animation tab-e 17 scene layout (Full screen, Message, Write and send,
Crowd, Icon, Text on top/middle, Zoom in, Floating/Voice message,
Two-way chat, Tick list, Steps, Going up/down, Crowd thins out,
Reels screen) + content fit hole Number/Chart/Switch. Text tab-e
add text (scene/whole, drag, size/colour/back/delete) + voice sync
-50..50. Picture tab-e add picture/logo + drop. Colour tab-e 10
swatch + own picker + Keep style own colour. Sound-e music
None/Soft tune/Your own song + cleaned voice. Pauses 3 mode
duration shoho (Cut short/all/nothing). Scene thumb, hide/bring
back, remove + Undo.

## Pluggable style engine

Style = pure config (`src/cutmaster/styleRegistry.ts`): colours,
gradient, font, layout, animation, subtitle, sound defaults, drawer
variant (`classic` / `premium` / `minimal`). Drawer
(`src/cutmaster/sceneDraw.ts`) shudhu config pore, tai notun style-e
preview + MP4 render free-tei kaj kore — **code rewrite lage na**.

Notun style add korar 3 upay:

1. Editor-e Style tab → "Notun style add" → config JSON paste/file
   (template deya ache; partial JSON-o chole, baki field Reel Edit
   theke fallback). localStorage-e save hoy, picker-e sathe sathe ashe.
2. `BUILTIN_STYLES` array-te ekta config object add.
3. Code theke `registerStyle(config)` call.

Example minimal config:

```json
{ "id": "my-style", "name": "My Style",
  "colors": { "accent": "#06B6D4", "hero": "#67E8F9" },
  "layout": { "videoMode": "ring", "ringSize": 59 },
  "variant": "premium" }
```

Core logic (`src/cutmaster/cutJson.ts`) pure + unit-tested:
`tests/cutmaster-flow.test.mjs`.
