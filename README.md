# ATLAS Video Editor

Browser-based video editor for ATLAS-Medical Preparation Shorts and reels.
Built for fast, repeatable ATLAS edits: load a clip, apply a saved ATLAS
style, fix subtitles, check the preview, and export — without installing a
desktop editor.

Stack: React 18, TypeScript, Vite, Tailwind CSS. No backend is required for
the editor itself; it runs as a static site on Cloudflare Pages.

## Features

- Load a local video file and preview it in the browser. Files stay on the
  device; nothing is uploaded to a server by the editor.
- Saved ATLAS style presets (see Systems below) so every Short looks like
  ATLAS, not like a random template.
- Subtitle editing with the locked ATLAS subtitle system: Hind Siliguri
  Bold, white text, spoken word highlighted with a purple `#793CD5` box,
  timed to the voice.
- Stock / B-roll placement under the hero clip (hero+stock system).
- Cut controls for trimming dead space and tightening pauses (CutMaster
  system).
- Progress feedback for every long step: loading, processing, and export
  show a visible progress bar and status text. The screen never goes blank
  or white while work is running.
- Responsive layout: full two-column editor on desktop, tab-based editor on
  mobile (see Layout below).

## Systems

### Subtitle system — bottom halka black scrim, never on the face

This is a locked rule, not a preference:

- Subtitles sit at the bottom of the frame, inside the safe zone, clear of
  platform UI (caption, buttons, progress bar on Facebook / YouTube).
- Behind the subtitle there is only a halka (light) black scrim — a soft,
  semi-transparent black gradient at the bottom edge. It exists so white
  text stays readable over bright footage. It is not a solid black bar, not
  a heavy box, and it must never darken the whole frame.
- Subtitles and overlays never cover the speaker's face or body. If the
  speaker is low in frame, move the speaker up or reframe the clip — do not
  move the subtitle up over the face.
- Font: Hind Siliguri Bold, white. The word being spoken right now gets a
  purple `#793CD5` highlight box. Highlight timing must match the voice:
  exact spoken moment, exact subtitle.
- Small text is rendered in code with Hind Siliguri so Bengali spelling
  stays correct. Do not bake small Bengali text into generated images.

### CutMaster system

The approved ATLAS reel cut style (saved 2026-12-30, user confirmed:
"Good, ei font and style ta save rakho").

- Tight cuts on pauses and filler; no dead air at the start — the first
  frame is never blank.
- Speaker centred in frame, speech-matched zoom / punch-in on emphasis.
- Beat length roughly 2.5–4 seconds per visual change; continuous stage,
  real motion, no flat static background, no slide-like screens.
- Logo in the corner, transparent background, original colour — never
  recoloured.
- Premium, clean finish: no rainbow glow, no "AI feel", no decorative
  emoji, no extra explanatory text on screen. Instructions to the editor
  never appear in the video.

### Hero+stock system

- Hero = the main speaker / main clip. It stays the visual anchor and is
  never buried under overlays.
- Stock = supporting B-roll matched to what is being said at that moment.
  When the voice names a thing, that thing is shown at that moment.
- Stock supports the speech; it does not replace the speaker for long
  stretches and never covers the face with text or graphics.
- Use only stock the project has the right to use. Save every stock clip
  and generated asset used in an edit so the edit can be rebuilt later.

### Layout — left square, right panel (desktop)

- Left: square preview area. The preview keeps a fixed square stage so
  framing, safe zones, subtitle position, and logo position can be judged
  exactly as they will export. The preview does not jump, resize, or blank
  out while editing.
- Right: control panel — style preset, cut controls, subtitle editor,
  stock placement, and export. Controls scroll in the panel; the preview
  stays visible.
- Change only what is named in the panel. Applying a preset must not
  silently move the subtitle, resize the logo, or reset unrelated settings.

### Mobile tab system

- On a phone the two columns become tabs: Preview, Edit, Subtitles, Export
  (one job per tab, large tap targets).
- Switching tabs never loses work, never resets the playhead position
  unexpectedly, and never blanks the preview.
- The subtitle safe zone and face rule still apply on mobile preview —
  what you see in the tab is what exports.
- Final check is always on a real phone before publishing. Desktop preview
  alone is not proof.

### Progress system

- Every long operation shows progress: file loading, processing, export.
  Progress means a bar plus plain status text (what is happening now), not
  a spinner alone.
- If a step fails, the editor says what failed and what to do next, and
  keeps the user's edits. A failed step never silently stops the whole job
  and never throws away work.
- Long exports: keep the tab in the foreground. Browsers throttle or pause
  background tabs, which can stall a browser-side export.

## Run locally

Requirements: Node.js 18 or newer, npm.

```bash
cd ~/workspace/atlas-video-editor
npm install
npm run dev
```

Open the local URL Vite prints (default `http://localhost:5173`).

Production preview of the built site:

```bash
npm run build
npm run preview
```

## Build

```bash
npm run build
```

This runs the TypeScript check (`tsc -b`) and then `vite build`. Output
goes to `dist/`. If the TypeScript check fails, fix the reported error —
do not deploy a build that skipped the check.

## Deploy to Cloudflare Pages

The editor is a static site, so Cloudflare Pages free tier is enough.
Two ways to deploy; pick one and stay with it.

### Option A — Wrangler CLI (direct upload)

```bash
npm run build
npx wrangler pages deploy dist --project-name atlas-video-editor
```

First run will ask you to log in to Cloudflare and will create the Pages
project if it does not exist. After deploy, open the printed
`*.pages.dev` URL and test on a phone before sharing the link.

### Option B — Git integration (dashboard)

1. Push this folder to its GitHub repository.
2. Cloudflare dashboard: Workers & Pages, Create, Pages, Connect to Git.
3. Select the repository and set:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: the folder containing `package.json`
     (`atlas-video-editor` if it lives inside a larger repo)
4. Deploy, then test the `*.pages.dev` URL on a phone.

Notes:

- Keep within Cloudflare free-tier limits; this editor needs no Workers,
  no D1, and no cron triggers. Do not add them for the editor.
- A preview deploy is the safe place to test a big change before it
  reaches the production URL.
- Custom domain (optional): Pages project, Custom domains, add the domain
  and follow the DNS prompt. The editor works the same on `*.pages.dev`.

## Honest export note

Read this before promising anyone an exported file:

- Export happens in the browser, on the user's device. There is no server
  render farm behind this editor. Export speed and success depend on the
  device, the browser, clip length, and resolution.
- Browser export is not the same as a desktop FFmpeg render. Depending on
  the browser, output format and codec support vary (for example, WebM is
  widely supported; MP4/H.264 export is not guaranteed in every browser).
  If a platform needs MP4 and the browser produced WebM, convert the file
  afterwards with a trusted local tool — do not assume the upload will
  just work everywhere.
- Some browser exports run in real time (a 60-second clip can take about
  60 seconds). Keep the tab open and in the foreground until the progress
  bar finishes. Locking the phone or switching apps can pause or kill it.
- Very long or very high-resolution clips can run out of browser memory,
  especially on low-end phones. If export fails, shorten the clip, lower
  the export resolution, or export from a desktop browser.
- Always play the exported file start to finish before publishing: check
  subtitle timing against the voice, subtitle position (bottom, halka
  scrim, never on the face), logo, audio level, and first frame. Preview
  looking right is not the same as the exported file being right.
- Target export quality for ATLAS Shorts: 1080p vertical where the source
  allows it, clean audio, `yuv420p` colour format for maximum platform
  compatibility. If the browser cannot produce that, say so plainly and
  use the desktop render path for that video instead of shipping a weak
  file.

## Publishing checklist (ATLAS)

1. Subtitle at bottom, halka black scrim only, face fully clear.
2. Spoken-word highlight matches the voice, Bengali spelling checked.
3. First frame not blank; speaker centred; logo original colour.
4. Exported file played fully on a phone.
5. Thumbnail made separately per platform: Facebook 1080x1080,
   YouTube 1080x1920, headline inside the centre safe zone.
6. Never repost another page's reel or video on the ATLAS Page. Recreate
   it as ATLAS's own, or skip it.

## Sidebar, layout modes, Muse API/MCP (2026-12-30)
- FB auto-reply style left sidebar (Create/Edit/Finish sections, icons, active state);
  panels Media/Subtitle/Text/Stock/Graphics/Layouts/Transitions/Effects/Audio/Progress/Presets/Tools/Export.
- Auto/Mobile/Desktop layout toggle: mobile bottom nav + preview-first sheet layout,
  desktop sidebar+panel+preview/timeline+inspector wide layout, keyboard shortcuts.
- Muse dhuke kaj korte parbe: MCP server `mcp-server/`, JS API
  `window.ATLAS_EDITOR`, postMessage, `#project=` URL, project JSON import/export.
  Full guide: docs/API.md, manifest: /api.json.

## Open Source

MIT License. Live: https://atlas-video-editor.pages.dev/

### Setup
```bash
npm install
npm run dev
npm run build
```

### Features
Timeline, subtitle bottom + soft black shadow, 336 skills connected, ATLAS systems one-click, fine controls exact values, Pro tools (keyframes, masks, chroma key, speed ramp, auto captions, templates, filters/LUT, adjustment layer, markers), stock library Chemistry/Biology/Physics/Study/Motivation/Medical, MCP server for Muse.

### Contributing
Fork, branch, clean UI short labels, no secrets, PR with build proof.
