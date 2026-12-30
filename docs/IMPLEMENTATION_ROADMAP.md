# ATLAS implementation checkpoint

Audit baseline: main `a4696c1` (2026-12-30). This is a code-level audit, not a claim of end-to-end video rendering. The existing charcoal UI draft PR #1 is separate; this change leaves it and main untouched.

## What is in the current code

- React/TypeScript/Vite, browser-local project JSON, sidebar panels, responsive layout, timeline, preview, API and MCP integration.
- `src/auto/AutoEditPanel.tsx` now invokes audio decoding, speech activity detection, Whisper/manual transcript alignment, scene planning, caption timing import and a canvas/WebM recorder. `docs/AUTO_SYSTEM.md` predates these files and is not an accurate description of the current implementation.
- Studio Pro and legacy CutMaster expose many controls. Several still use descriptive timeline markers or isolated previews rather than a connected render graph (see `App.tsx` panel callbacks). Do not count a button or marker as a completed editing engine.

## Delivered in this checkpoint

- One selected clip state shared by the timeline, inspector and keyboard shortcuts.
- Clip list undo/redo, bounded to 100 changes in memory. One completed move/trim gesture = one history entry; cancelled gestures and no-op changes do not create entries.
- Safe split at the current playhead; selected clip only, or all crossing clips when nothing is selected. Both resulting clips retain duration of the original together. Delete/duplicate/add are undoable.
- Project load resets the undo stack; a deliberately empty timeline stays empty on reload. Native input undo is not intercepted. The API seek uses current duration.

This is **timeline metadata** editing; it does not make every video/audio/stock clip part of the exported composite. Undo/redo does not yet cover style, subtitle text, media files, or other panel settings, and history itself does not survive reload.

## Next work, in dependency order

1. Media persistence and project schema: durable local media references (IndexedDB with graceful recovery), source duration/in/out offsets and asset identity; legacy JSON migration. Verify real local clips survive refresh and that split/trim retain correct source ranges.
2. Shared media composition: use the same render plan and timeline clock for preview and export, including silence removal and caption retiming, actual audio/stock playback, layer transforms and selected transitions. Verify output duration, original audio and caption timestamps against short synthetic fixtures.
3. Reliable auto editing: tie analysis stages to cancellation, retries and explicit progress; prevent stale analysis results when the selected file changes; separate applied operations from proposals. Preserve the approved Hind Siliguri/purple active-word house style consistently in preview and export.
4. Export parity: make the output type/codec, original audio availability, frame dimensions, cancellation and failure states explicit. Keep the existing FFmpeg MP4 path until browser or server MP4 is genuinely validated. Never label a preview as a final MP4.
5. Performance and testing: split heavy panels into lazy chunks, add regression fixtures and CI, run real-device mobile checks. Update the outdated feature and auto-system documentation only after verifying real workflows.

## Verification

- `npm run build` passed (existing Vite bundle-size and duplicate-import warnings remain).
- `node --test tests/clipHistory.test.mjs` passed 5 tests using Node 24.
- With Python Playwright installed, `python tests/timeline.browser.py` runs the production build in Chromium. Set `CHROMIUM_PATH` if using a separately installed Chromium. Desktop 1500×900 and touch-emulated 390×844 passed selection, split, undo/redo, move, right trim, duplicate/delete, reset and empty-timeline reload (desktop), plus tap selection, split and undo (mobile). This is not a real-device or output-render test.
