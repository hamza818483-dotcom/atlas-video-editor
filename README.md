# ATLAS Video Editor

CutMaster flow hubuhu (2026-12-30): **1 Video → 2 AI → 3 Edit → 4 MP4**.
Automatic paste-er alada flow nai, extra tab/tool nai.

- **1 Video**: style select + video load + ring/framing → Looks right.
  Video browser-ei thake, upload/storage copy nai, watermark nai.
- **2 AI**: provider choice Gemini/AI Studio/Claude/ChatGPT,
  Download audio (16kHz mono, beep part), Copy prompt,
  "The AI's answer" JSON paste → Open in editor.
  Muse chaile nije JSON baniye paste kore dite pare, UI oder motoi.
- **3 Edit**: Style/Animation/Text/Picture/Colour/Sound/Pauses,
  17 scene layout + Number/Chart/Switch, scene list/edit,
  silence cut 3 mode + Keep whole video, drag/double-click/
  remove/undo/hide.
- **4 MP4**: Make MP4 browser-ei render+download, sound shoho,
  Full HD 1080x1920 default (HD 720x1280 option), % + ETA + Pause.
- Style card shudhu CutMaster-er 5ta: **Reel Edit FREE +
  Gold/Lime/Neon/Studio Premium** (oder nam-ei, paywall nai,
  click-e apply hoy). Extra style pack/card delete (2026-12-30).
  Pluggable config vitore thake (`src/cutmaster/styleRegistry.ts`),
  kintu UI-te extra card na.
- Design pray same CutMaster: dark stage, rose primary button,
  pill step bar (1 Video · 2 AI · 3 Edit · 4 MP4), pill tab bar,
  rounded style card FREE/Premium badge shoho.

Details: `docs/CUTMASTER_FLOW.md`. Test: `npm test`. Build: `npm run build`.
