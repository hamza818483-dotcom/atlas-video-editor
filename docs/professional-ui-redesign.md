# ATLAS professional workspace redesign

## Base and scope

The redesign was initially developed against commit `50070ad3862ff5de34d9e5a319c5d3a87c29b903` and reconciled with the concurrent main updates through `9b83d43bcb5fcb1e09efc987d953c8edbe07571f`. The newer CutMaster tools, updated inspector PropertyRow structure, automatic layout mode and stable navigation behavior are retained. The existing UI_TOKENS.md documents the intermediate theme; this guide describes the final design. The project uses React 18.3, TypeScript 5.5, Vite 5.4, and Tailwind CSS 3.4.19 (declared range ^3.4.10). No dependency or lockfile changes are required.

The original layout was a rounded-card desktop grid (sidebar, active tool panel, preview with nested timeline, and inspector), with a mobile vertical layout. The latest upstream commit changed layout selection to automatic (desktop from 1024px), which is retained. The new CSS grid gives the timeline the entire bottom workspace and keeps all 21 existing tools reachable from the rail or mobile navigation. The dark theme uses #101114, #181A1F, #14161A, #15171B and #FF8A50. Light theme remains supported. Existing card/field/button class names and CSS variable aliases still work.

Desktop defaults at 1440px: 52px top bar, 56px rail, 260px assets, flexible preview, 304px inspector, 300px timeline. Smaller desktop sizes reduce panel widths and timeline height. Advanced tools receive a wider panel when space permits. Mobile retains the vertical editor and now uses a persistent 60px tool strip and its existing navigation drawer. The existing video preview's 9:16 composition and all its rendering, timing, and media handlers are unchanged. The UI does not introduce a new canvas ratio selector.

## Full changed files

- `src/tokens.css`: shared colour, type, spacing, radius, motion, dimension, elevation, and layering tokens.
- `src/index.css`: global/shared controls, workspace grid, responsive rules, scroll and timeline styling; existing content animation keyframes retained.
- `tailwind.config.js`: semantic Tailwind v3 theme additions; no v4 migration.
- `index.html`: additional JetBrains Mono font family.
- `src/App.tsx`: layout structure and full-width timeline; retains latest automatic mode selection and CutMaster panel.
- `src/components/TopBar.tsx`: compact header and actions.
- `src/components/Sidebar.tsx`: scrollable icon rail, accessible labels, mobile navigation and existing JSON actions.
- `src/components/Preview.tsx`: preview frame, playback strip and responsive canvas fit; artwork and playback logic unchanged.
- `src/components/Inspector.tsx`: compact groups and input styling.
- `src/components/Timeline.tsx`: ruler, headers, clip styling, track heights, playhead and right trim handle. Geometry uses one CSS header-width variable so ruler, tracks and playhead stay aligned.
- `src/components/MediaPanel.tsx`: compact import area and assets grid.
- `src/components/LayoutsPanel.tsx`: compact layout choices with readable dark-theme labels.

The existing App handlers, editor API, export implementation, project schema, media engine, shortcut handlers, and library logic are not rewritten. Clip category colours affect presentation only; original stored clip colour is visible as a small swatch and in the inspector. The missing `data-clip-id` attribute was added to the rendered clip to connect the pre-existing App click-capture handler to the inspector. Existing JSON project actions are also reachable in the mobile drawer. No new media or sample audio is included.

## Verified checks

- `npm ci` and `npm run build` completed (TypeScript and Vite).
- Chromium headless checks at 1440x900, 1200x800, 1024x768, 768x1024, 390x844, and 360x640: desktop columns at 1440px were 56/260/820/304px; no body/workspace horizontal overflow; preview kept its 9:16 aspect ratio.
- All 21 editor navigation tools selected successfully.
- PNG media import and JSON project download.
- Project name save and reload through existing buttons.
- Play/pause on the existing preview.
- Timeline clip click selects the inspector, toolbar split, clip move and right trim.
- Existing keyboard split and Ctrl+Z undo route.
- Light/dark theme switching.
- Export panel and its existing WebM preview recording/download.
- Mobile tool navigation and menu drawer selection.
- No uncaught page errors in the smoke test.
- `git diff --check` passed.

## Existing limitations and remaining regression checks

The base app is not a full NLE. Its main preview is 9:16 and its Export panel records a short WebM preview; it provides an FFmpeg command for final rendering, not complete in-browser MP4 export. The smoke test verified the WebM preview download only, not final FFmpeg output.

The existing history implementation only pushes an undo snapshot on keyboard split; no general redo stack exists in App or Timeline. This redesign does not pretend to add redo or make all edits undoable. Existing inspector opacity and scale are local controls rather than clip-persisted transform fields. Existing time snapping is 0.1s, and the timeline supports right-edge trim rather than left-edge trim. No new thumbnails/waveforms, multi-select, keyframe timeline, draggable panel resizing, asset search, or bottom-sheet property editing are added. The newly introduced CutMaster panel and its subcomponents are retained without changing their workflows. Existing advanced tool internals may retain specialised styles, intentionally to preserve their preview artwork and logic.

Before merging, manually test on real devices with representative video/audio imports (including file formats and longer recordings), all panel-specific controls, subtitle/graphics/transition workflows, JSON import and clipboard permissions, project reload after reopening the page, timeline zoom/scroll and keyboard focus, and the FFmpeg export workflow. Verify responsive layout on physical tablet and mobile portrait/landscape devices. Test existing keyboard shortcuts under selected clips and text-input focus. Font loading still uses the existing Google Fonts link plus JetBrains Mono; fallback fonts are defined. Vite reports a >500 kB JS bundle warning; no code splitting was introduced in this UI-only change.

## Run

```sh
npm ci
npm run dev
npm run build
```

Use the branch as a complete set of files rather than mixing snippets with the old layout. Review the diff before merging.

## Reconciliation after PR #2

The current implementation is reconciled against main `79378bf` (including PR #2 at `6c65256`). The original rail and scrolling mobile tool strip described above are superseded by the newer main branch navigation: one grouped bottom dock and an accessible header-triggered tool drawer on both layouts. The three-column desktop workspace and full-width timeline are retained; the latest Home upload, caption timing and preview, project APIs, and all current panel callbacks remain intact.

PR #2 provides the timeline history implementation: 100-entry bounded undo/redo for clip metadata; selection shared with Inspector; safe split, move, right-trim, add, duplicate and delete. The original undo limitation above describes the initial revision only. The merge intentionally retains PR #2 history and source timing limitations.

Verification commands (Node 24; Python Playwright/Chromium required for browser tests): `npm run build`, `node --test tests/clipHistory.test.mjs`, `python tests/timeline.browser.py`, and `python tests/workspace.browser.py` (optionally set CHROMIUM_PATH). Browser emulation is not real-device or final video export testing.

The subsequent performance/security update is retained, including WebP logos, lazy image decoding, HTML boot skeleton and metadata, and Cloudflare Pages cache/security headers.
