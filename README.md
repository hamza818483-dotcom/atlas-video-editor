# ATLAS Video Editor

Shudhu CutMaster flow: **1 Video → 2 AI → 3 Edit → 4 MP4**.
Extra tab/tool nai. Edit tabs: Style / Animation / Text / Picture /
Colour / Sound / Pauses.

- Video browser-ei thake, upload/storage copy nai, watermark nai.
- Style pluggable config (`src/cutmaster/styleRegistry.ts`): Reel Edit
  free + ATLAS Navy Gold premium + Gold/Lime/Neon/Studio/Doc/Promo/
  Animation/Motion Graphics config style, paywall nai. Notun style
  config JSON diye add hoy, code lage na.
- Auto audio (16kHz mono, beep part) + auto prompt + AI JSON
  {words,remove,scenes} validate/resolve; user paste dekhe na,
  pipeline JSON import fallback.
- 17 scene layout + Number/Chart/Switch, silence cut 3 mode +
  Keep whole video, scene drag/double-click edit/remove/undo/hide.
- Make MP4 browser-ei render+download, sound shoho, Full HD
  1080x1920 default (HD 720x1280 option), % + ETA + Pause.

Details: `docs/CUTMASTER_FLOW.md`. Test: `npm test`. Build: `npm run build`.
