/**
 * qa.ts — Module 21/22: validation checks, export guard, mobile + a11y checklists.
 *
 * Pure, dependency-free helpers (only the shared `../types` shapes). Nothing
 * here mutates a project, touches storage, or starts an export: callers run
 * the checks, show the report, and decide. The optional DOM scan only reads.
 */
import type { Clip, Project } from '../types';

/* ------------------------------------------------------------------ types */

export type QaSeverity = 'error' | 'warning' | 'info';
export type QaCategory = 'project' | 'timeline' | 'subtitle' | 'audio' | 'export' | 'mobile' | 'a11y';
export type QaStatus = 'pass' | 'fail' | 'warn' | 'manual';

export interface QaIssue {
  /** Stable machine-readable code, e.g. `clip.negative-start`. */
  code: string;
  severity: QaSeverity;
  category: QaCategory;
  message: string;
  /** How to fix it, in one short sentence. */
  fix?: string;
  /** Clip the issue belongs to, when it is clip-specific. */
  clipId?: string;
}

export interface QaChecklistItem {
  id: string;
  label: string;
  category: QaCategory;
  status: QaStatus;
  detail?: string;
  fix?: string;
}

export interface QaReport {
  ok: boolean;
  errors: QaIssue[];
  warnings: QaIssue[];
  infos: QaIssue[];
  issues: QaIssue[];
  checklist: QaChecklistItem[];
  /** 0–100: 100 = no issues; each error −25, each warning −5 (floored at 0). */
  score: number;
  summary: string;
}

export type ExportFormat = 'mp4' | 'webm';

export interface ExportSettings {
  width: number;
  height: number;
  fps?: number;
  format?: ExportFormat;
  /** x264/vp9 quality; lower is better. ATLAS standard is 17. */
  crf?: number;
  audioBitrateKbps?: number;
  fileName?: string;
}

export interface ExportGuardResult {
  /** True only when there are no blocking errors. Warnings never block. */
  allowed: boolean;
  blockers: QaIssue[];
  warnings: QaIssue[];
  issues: QaIssue[];
  summary: string;
}

export interface Viewport {
  width: number;
  height: number;
  devicePixelRatio?: number;
}

/* -------------------------------------------------------------- constants */

export const MOBILE_BREAKPOINT = 768;
export const MIN_TOUCH_TARGET_PX = 44;
export const MIN_SUBTITLE_SIZE = 12;
export const MAX_SUBTITLE_SIZE = 72;
export const RECOMMENDED_CRF = 17;
export const SUPPORTED_FPS = [24, 25, 30, 60] as const;
/** Vertical resolutions the export panel offers (9:16). */
export const EXPORT_RESOLUTIONS = [
  { width: 1080, height: 1920, label: '1080 x 1920' },
  { width: 720, height: 1280, label: '720 x 1280' },
] as const;
/** Fraction of the frame kept clear of platform UI (top/bottom overlays). */
export const SAFE_ZONE = { top: 0.08, bottom: 0.18, left: 0.04, right: 0.12 } as const;

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const UNSAFE_FILENAME = /[<>:"/\\|?*\u0000-\u001f]/;

function issue(
  code: string,
  severity: QaSeverity,
  category: QaCategory,
  message: string,
  fix?: string,
  clipId?: string,
): QaIssue {
  return { code, severity, category, message, ...(fix ? { fix } : {}), ...(clipId ? { clipId } : {}) };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** End time (seconds) of the last clip; 0 for an empty timeline. */
export function projectDuration(project: Project): number {
  return project.clips.reduce(
    (max, clip) => (isFiniteNumber(clip.start) && isFiniteNumber(clip.duration)
      ? Math.max(max, clip.start + clip.duration)
      : max),
    0,
  );
}

/* -------------------------------------------------------- project checks */

export function validateClips(clips: Clip[]): QaIssue[] {
  const issues: QaIssue[] = [];
  const seenIds = new Set<string>();

  for (const clip of clips) {
    const label = clip.title?.trim() || clip.id || 'Untitled clip';
    if (!clip.id) {
      issues.push(issue('clip.missing-id', 'error', 'timeline', `Clip "${label}" has no id.`, 'Give every clip a unique id.'));
    } else if (seenIds.has(clip.id)) {
      issues.push(issue('clip.duplicate-id', 'error', 'timeline', `Duplicate clip id "${clip.id}".`, 'Rename one of the clips so ids stay unique.', clip.id));
    } else {
      seenIds.add(clip.id);
    }
    if (!clip.title?.trim()) {
      issues.push(issue('clip.empty-title', 'warning', 'timeline', 'A clip has an empty title.', 'Add a title so the timeline stays readable.', clip.id));
    }
    if (!isFiniteNumber(clip.start) || clip.start < 0) {
      issues.push(issue('clip.negative-start', 'error', 'timeline', `Clip "${label}" starts before 0s.`, 'Move the clip to 0s or later.', clip.id));
    }
    if (!isFiniteNumber(clip.duration) || clip.duration <= 0) {
      issues.push(issue('clip.invalid-duration', 'error', 'timeline', `Clip "${label}" has no positive duration.`, 'Set a duration greater than 0s.', clip.id));
    } else if (clip.duration < 0.3) {
      issues.push(issue('clip.very-short', 'warning', 'timeline', `Clip "${label}" is shorter than 0.3s and may flash by unseen.`, 'Lengthen it or remove it.', clip.id));
    }
    if ((clip.track === 'video' || clip.track === 'stock' || clip.track === 'audio') && !clip.src?.trim()) {
      issues.push(issue('clip.missing-src', 'error', 'timeline', `${clip.track} clip "${label}" has no source file.`, 'Attach media or delete the clip.', clip.id));
    }
    if (clip.track === 'text' && !clip.text?.trim() && !clip.hero?.trim()) {
      issues.push(issue('clip.empty-text', 'warning', 'timeline', `Text clip "${label}" has no text.`, 'Type the on-screen text or delete the clip.', clip.id));
    }
    if (clip.color && !HEX_COLOR.test(clip.color)) {
      issues.push(issue('clip.invalid-color', 'warning', 'timeline', `Clip "${label}" colour "${clip.color}" is not a hex colour.`, 'Use a #rrggbb colour.', clip.id));
    }
  }

  // Overlaps on the same track render ambiguously — flag each colliding pair once.
  const byTrack = new Map<string, Clip[]>();
  for (const clip of clips) {
    if (!isFiniteNumber(clip.start) || !isFiniteNumber(clip.duration)) continue;
    const list = byTrack.get(clip.track) ?? [];
    list.push(clip);
    byTrack.set(clip.track, list);
  }
  for (const [track, list] of byTrack) {
    const sorted = [...list].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (curr.start < prev.start + prev.duration - 1e-9) {
        issues.push(issue(
          'clip.overlap', 'warning', 'timeline',
          `"${curr.title || curr.id}" overlaps "${prev.title || prev.id}" on the ${track} track.`,
          'Trim or move one clip so they no longer overlap.',
          curr.id,
        ));
      }
    }
  }
  return issues;
}

export function validateSubtitle(project: Project): QaIssue[] {
  const issues: QaIssue[] = [];
  const sub = project.subtitle;
  if (!sub) {
    return [issue('subtitle.missing', 'error', 'subtitle', 'Project has no subtitle style.', 'Restore the default subtitle style.')];
  }
  if (sub.heroColor && !HEX_COLOR.test(sub.heroColor)) {
    issues.push(issue('subtitle.invalid-color', 'error', 'subtitle', `Subtitle colour "${sub.heroColor}" is not a hex colour.`, 'Pick a #rrggbb colour.'));
  }
  if (!isFiniteNumber(sub.size) || sub.size < MIN_SUBTITLE_SIZE) {
    issues.push(issue('subtitle.too-small', 'warning', 'a11y', `Subtitle size ${sub.size} is below ${MIN_SUBTITLE_SIZE}px and hard to read on a phone.`, `Use at least ${MIN_SUBTITLE_SIZE}px.`));
  } else if (sub.size > MAX_SUBTITLE_SIZE) {
    issues.push(issue('subtitle.too-large', 'warning', 'subtitle', `Subtitle size ${sub.size}px may overflow the safe zone.`, `Keep subtitles at or below ${MAX_SUBTITLE_SIZE}px.`));
  }
  if (!isFiniteNumber(sub.scrimOpacity) || sub.scrimOpacity < 0 || sub.scrimOpacity > 1) {
    issues.push(issue('subtitle.invalid-scrim', 'error', 'subtitle', 'Subtitle scrim opacity must be between 0 and 1.', 'Set scrim opacity within 0–1.'));
  }
  const ratio = contrastRatio(sub.heroColor || '#ffffff', '#000000');
  if (ratio !== null && ratio < 4.5 && sub.scrimOpacity < 0.35) {
    issues.push(issue('subtitle.low-contrast', 'warning', 'a11y', `Subtitle contrast ${ratio.toFixed(2)}:1 on a dark frame is under the 4.5:1 readability bar.`, 'Brighten the text colour or raise the scrim opacity.'));
  }
  return issues;
}

/** Full project validation: name, clips, subtitle, audio levels. */
export function validateProject(project: Project | null | undefined): QaIssue[] {
  if (!project) {
    return [issue('project.missing', 'error', 'project', 'No project to validate.', 'Open or create a project first.')];
  }
  const issues: QaIssue[] = [];
  if (!project.name?.trim()) {
    issues.push(issue('project.empty-name', 'warning', 'project', 'Project has no name.', 'Name the project so exports get a clean file name.'));
  }
  if (!Array.isArray(project.clips) || project.clips.length === 0) {
    issues.push(issue('project.empty-timeline', 'error', 'project', 'Timeline is empty — nothing to export.', 'Add at least one video clip.'));
  } else {
    issues.push(...validateClips(project.clips));
    if (!project.clips.some((c) => c.track === 'video' || c.track === 'stock')) {
      issues.push(issue('project.no-video', 'error', 'project', 'Timeline has no video or stock clip.', 'Add a video clip before exporting.'));
    }
    const duration = projectDuration(project);
    if (duration > 0 && duration < 1) {
      issues.push(issue('project.too-short', 'warning', 'project', `Project is only ${duration.toFixed(2)}s long.`, 'Check the clip durations.'));
    }
    if (duration > 600) {
      issues.push(issue('project.very-long', 'info', 'project', `Project is ${(duration / 60).toFixed(1)} minutes long; export will take a while.`, 'Consider splitting it into parts.'));
    }
  }
  issues.push(...validateSubtitle(project));
  for (const [field, value] of [['musicVolume', project.musicVolume], ['sfxVolume', project.sfxVolume]] as const) {
    if (!isFiniteNumber(value) || value < 0 || value > 1) {
      issues.push(issue(`audio.${field}-range`, 'error', 'audio', `${field} must be between 0 and 1 (got ${value}).`, 'Set the volume within 0–1.'));
    }
  }
  if (project.musicVolume > 0.85) {
    issues.push(issue('audio.music-loud', 'warning', 'audio', 'Music volume above 85% can bury the voice.', 'Lower music under the voice (around 20–40%).'));
  }
  return issues;
}

/* ----------------------------------------------------------- export guard */

export function validateExportSettings(settings: ExportSettings): QaIssue[] {
  const issues: QaIssue[] = [];
  const { width, height } = settings;
  if (!isFiniteNumber(width) || !isFiniteNumber(height) || width <= 0 || height <= 0) {
    issues.push(issue('export.invalid-resolution', 'error', 'export', 'Export width and height must be positive numbers.', 'Pick a resolution such as 1080 x 1920.'));
  } else {
    if (width % 2 !== 0 || height % 2 !== 0) {
      issues.push(issue('export.odd-dimensions', 'error', 'export', `Export size ${width}x${height} has an odd dimension; H.264/yuv420p needs even numbers.`, 'Round both dimensions to even numbers.'));
    }
    const ratio = width / height;
    if (Math.abs(ratio - 9 / 16) > 0.01) {
      issues.push(issue('export.not-vertical', 'warning', 'export', `Export size ${width}x${height} is not 9:16 vertical.`, 'Use 1080 x 1920 or 720 x 1280 for Shorts/Reels.'));
    }
    if (width < 720) {
      issues.push(issue('export.low-resolution', 'warning', 'export', `Export width ${width}px is below 720px and will look soft on phones.`, 'Export at 720 x 1280 or higher.'));
    }
  }
  if (settings.fps !== undefined && !SUPPORTED_FPS.includes(settings.fps as (typeof SUPPORTED_FPS)[number])) {
    issues.push(issue('export.unsupported-fps', 'warning', 'export', `Frame rate ${settings.fps}fps is unusual.`, `Use one of ${SUPPORTED_FPS.join(', ')}fps.`));
  }
  if (settings.crf !== undefined) {
    if (!isFiniteNumber(settings.crf) || settings.crf < 0 || settings.crf > 51) {
      issues.push(issue('export.invalid-crf', 'error', 'export', 'CRF must be between 0 and 51.', `Use CRF ${RECOMMENDED_CRF} for the ATLAS standard.`));
    } else if (settings.crf > 23) {
      issues.push(issue('export.low-quality-crf', 'warning', 'export', `CRF ${settings.crf} will look noticeably compressed.`, `Use CRF ${RECOMMENDED_CRF}–23.`));
    }
  }
  if (settings.audioBitrateKbps !== undefined && settings.audioBitrateKbps < 96) {
    issues.push(issue('export.low-audio-bitrate', 'warning', 'audio', `Audio bitrate ${settings.audioBitrateKbps}kbps is low.`, 'Use 128–192kbps AAC.'));
  }
  if (settings.fileName !== undefined) {
    if (!settings.fileName.trim()) {
      issues.push(issue('export.empty-filename', 'error', 'export', 'Export file name is empty.', 'Name the file, e.g. after the project.'));
    } else if (UNSAFE_FILENAME.test(settings.fileName)) {
      issues.push(issue('export.unsafe-filename', 'warning', 'export', 'File name contains characters some systems reject (< > : " / \\ | ? *).', 'Remove those characters from the file name.'));
    }
  }
  return issues;
}

/**
 * Gate an export: project errors + settings errors block; warnings pass
 * through so the UI can show them without stopping the user.
 */
export function checkExportGuard(
  project: Project | null | undefined,
  settings: ExportSettings = { width: 1080, height: 1920, fps: 30, format: 'mp4', crf: RECOMMENDED_CRF },
): ExportGuardResult {
  const issues = [...validateProject(project), ...validateExportSettings(settings)];
  const blockers = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const allowed = blockers.length === 0;
  return {
    allowed,
    blockers,
    warnings,
    issues,
    summary: allowed
      ? warnings.length
        ? `Export allowed with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`
        : 'Export allowed — no issues found.'
      : `Export blocked by ${blockers.length} error${blockers.length === 1 ? '' : 's'}: ${blockers[0].message}`,
  };
}

/** Alias matching the "guard" naming used by export callers. */
export const guardExport = checkExportGuard;
export const canExport = (project: Project | null | undefined, settings?: ExportSettings): boolean =>
  checkExportGuard(project, settings).allowed;

/* ----------------------------------------------------------------- mobile */

export function isMobileViewport(viewport: Viewport | number): boolean {
  const width = typeof viewport === 'number' ? viewport : viewport.width;
  return isFiniteNumber(width) && width > 0 && width < MOBILE_BREAKPOINT;
}

export function checkTouchTarget(widthPx: number, heightPx: number = widthPx): QaChecklistItem {
  const ok = widthPx >= MIN_TOUCH_TARGET_PX && heightPx >= MIN_TOUCH_TARGET_PX;
  return {
    id: 'mobile.touch-target',
    label: `Touch target at least ${MIN_TOUCH_TARGET_PX}x${MIN_TOUCH_TARGET_PX}px`,
    category: 'mobile',
    status: ok ? 'pass' : 'fail',
    detail: `Measured ${Math.round(widthPx)}x${Math.round(heightPx)}px.`,
    ...(ok ? {} : { fix: `Grow the tap area to ${MIN_TOUCH_TARGET_PX}px or add padding.` }),
  };
}

export function checkMobileViewport(viewport: Viewport): QaIssue[] {
  const issues: QaIssue[] = [];
  if (!isFiniteNumber(viewport.width) || viewport.width <= 0) {
    return [issue('mobile.invalid-viewport', 'error', 'mobile', 'Viewport width is missing or invalid.')];
  }
  if (viewport.width < 320) {
    issues.push(issue('mobile.very-narrow', 'warning', 'mobile', `Viewport ${viewport.width}px is narrower than 320px; panels will squeeze.`, 'Test at 360px and keep controls wrapping.'));
  }
  if (isFiniteNumber(viewport.height) && viewport.height > 0 && viewport.width > viewport.height && isMobileViewport(viewport)) {
    issues.push(issue('mobile.landscape', 'info', 'mobile', 'Phone is in landscape; the vertical preview will be height-limited.', 'Prompt portrait for editing, or shrink the preview.'));
  }
  return issues;
}

/** Static + measured mobile checklist. Items needing a human eye stay `manual`. */
export function mobileChecklist(viewport?: Viewport): QaChecklistItem[] {
  const items: QaChecklistItem[] = [
    { id: 'mobile.no-horizontal-scroll', label: 'No horizontal scrolling at 360px wide', category: 'mobile', status: 'manual', fix: 'Shrink fixed widths; let panels wrap or scroll internally.' },
    { id: 'mobile.touch-targets', label: `All buttons/sliders have ${MIN_TOUCH_TARGET_PX}px+ tap areas`, category: 'mobile', status: 'manual' },
    { id: 'mobile.preview-visible', label: 'Preview stays visible while editing panels scroll', category: 'mobile', status: 'manual' },
    { id: 'mobile.text-readable', label: 'Body text at least 14px, subtitles inside the safe zone', category: 'mobile', status: 'manual', detail: `Safe zone: top ${SAFE_ZONE.top * 100}%, bottom ${SAFE_ZONE.bottom * 100}% of the frame.` },
    { id: 'mobile.no-hover-only', label: 'No hover-only actions (everything works by tap)', category: 'mobile', status: 'manual' },
    { id: 'mobile.pull-to-refresh', label: 'Pull-to-refresh / overscroll does not lose the project', category: 'mobile', status: 'manual' },
  ];
  if (viewport) {
    items.unshift({
      id: 'mobile.viewport',
      label: 'Viewport recognised',
      category: 'mobile',
      status: isFiniteNumber(viewport.width) && viewport.width > 0 ? 'pass' : 'fail',
      detail: `${Math.round(viewport.width)}x${Math.round(viewport.height)}px${isMobileViewport(viewport) ? ' (mobile layout)' : ' (desktop layout)'}.`,
    });
    for (const found of checkMobileViewport(viewport)) {
      items.push({ id: found.code, label: found.message, category: 'mobile', status: found.severity === 'error' ? 'fail' : 'warn', ...(found.fix ? { fix: found.fix } : {}) });
    }
  }
  return items;
}

/* ------------------------------------------------------------------- a11y */

function parseHex(color: string): [number, number, number] | null {
  if (!HEX_COLOR.test(color)) return null;
  const hex = color.slice(1);
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two hex colours, or null if either is invalid. */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseHex(foreground);
  const bg = parseHex(background);
  if (!fg || !bg) return null;
  const [lighter, darker] = [relativeLuminance(fg), relativeLuminance(bg)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

export function checkContrast(
  foreground: string,
  background: string,
  { largeText = false }: { largeText?: boolean } = {},
): QaChecklistItem {
  const required = largeText ? 3 : 4.5;
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) {
    return { id: 'a11y.contrast', label: 'Text contrast', category: 'a11y', status: 'fail', detail: 'Colours must be hex (#rrggbb) to measure contrast.', fix: 'Use hex colours.' };
  }
  const ok = ratio >= required;
  return {
    id: 'a11y.contrast',
    label: `Text contrast at least ${required}:1`,
    category: 'a11y',
    status: ok ? 'pass' : 'fail',
    detail: `${foreground} on ${background} is ${ratio.toFixed(2)}:1.`,
    ...(ok ? {} : { fix: 'Darken/lighten one colour or add a scrim behind the text.' }),
  };
}

/** Project-level accessibility checklist (subtitle readability + captions). */
export function a11yChecklist(project?: Project | null): QaChecklistItem[] {
  const items: QaChecklistItem[] = [
    { id: 'a11y.keyboard', label: 'Every control reachable and operable by keyboard, focus ring visible', category: 'a11y', status: 'manual' },
    { id: 'a11y.labels', label: 'Icon-only buttons and inputs have aria-labels', category: 'a11y', status: 'manual' },
    { id: 'a11y.alt-text', label: 'Images have alt text (decorative ones aria-hidden)', category: 'a11y', status: 'manual' },
    { id: 'a11y.reduced-motion', label: 'prefers-reduced-motion respected for UI animation', category: 'a11y', status: 'manual' },
    { id: 'a11y.color-not-only', label: 'State is never shown by colour alone (add text/icon)', category: 'a11y', status: 'manual' },
  ];
  if (project) {
    const sub = project.subtitle;
    items.unshift(checkContrast(sub?.heroColor || '#ffffff', '#000000', { largeText: true }));
    items.push({
      id: 'a11y.subtitle-size',
      label: `Subtitle size at least ${MIN_SUBTITLE_SIZE}px`,
      category: 'a11y',
      status: isFiniteNumber(sub?.size) && sub.size >= MIN_SUBTITLE_SIZE ? 'pass' : 'fail',
      detail: `Current size ${sub?.size ?? 'unset'}px.`,
    });
    const hasText = project.clips.some((c) => c.track === 'text' && (c.text?.trim() || c.hero?.trim()))
      || Boolean(sub?.small?.trim() || sub?.hero?.trim());
    items.push({
      id: 'a11y.captions-present',
      label: 'Video carries captions/subtitles for muted viewing',
      category: 'a11y',
      status: hasText ? 'pass' : 'warn',
      ...(hasText ? {} : { fix: 'Add subtitles — most students watch muted first.' }),
    });
  }
  return items;
}

/**
 * Read-only DOM scan for common a11y misses. Safe to call outside a browser:
 * with no root and no document it returns an empty list.
 */
export function checkDomA11y(root?: ParentNode | null): QaIssue[] {
  const scope: ParentNode | null = root ?? (typeof document !== 'undefined' ? document : null);
  if (!scope) return [];
  const issues: QaIssue[] = [];

  scope.querySelectorAll('img:not([alt])').forEach((img) => {
    issues.push(issue('a11y.img-missing-alt', 'warning', 'a11y', `Image ${img.getAttribute('src') ?? ''} has no alt attribute.`, 'Add alt text, or alt="" if purely decorative.'));
  });
  scope.querySelectorAll('button, [role="button"]').forEach((el) => {
    const name = (el.getAttribute('aria-label') || el.textContent || '').trim();
    if (!name) issues.push(issue('a11y.button-no-name', 'error', 'a11y', 'A button has no accessible name.', 'Add visible text or an aria-label.'));
  });
  scope.querySelectorAll('input, select, textarea').forEach((el) => {
    const id = el.getAttribute('id');
    const labelled = Boolean(
      el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
      || (id && scope.querySelector(`label[for="${CSS.escape(id)}"]`))
      || el.closest('label'),
    );
    if (!labelled) issues.push(issue('a11y.input-no-label', 'warning', 'a11y', 'A form field has no label.', 'Wrap it in a <label> or add aria-label.'));
  });
  const headings = [...scope.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  let previous = 0;
  for (const heading of headings) {
    const level = Number(heading.tagName.slice(1));
    if (previous && level > previous + 1) {
      issues.push(issue('a11y.heading-skip', 'info', 'a11y', `Heading level jumps from h${previous} to h${level}.`, 'Use heading levels in order.'));
    }
    previous = level;
  }
  return issues;
}

/* --------------------------------------------------------------- checklist */

/** One combined checklist: measured project/export items + mobile + a11y. */
export function buildQaChecklist(
  project?: Project | null,
  options: { settings?: ExportSettings; viewport?: Viewport } = {},
): QaChecklistItem[] {
  const items: QaChecklistItem[] = [];
  if (project) {
    const guard = checkExportGuard(project, options.settings);
    items.push({
      id: 'export.guard',
      label: 'Export guard passes (no blocking errors)',
      category: 'export',
      status: guard.allowed ? (guard.warnings.length ? 'warn' : 'pass') : 'fail',
      detail: guard.summary,
    });
    const duration = projectDuration(project);
    items.push({
      id: 'project.duration',
      label: 'Timeline has a playable duration',
      category: 'project',
      status: duration > 0 ? 'pass' : 'fail',
      detail: duration > 0 ? `${duration.toFixed(1)}s across ${project.clips.length} clips.` : 'No clips with a positive duration.',
    });
    items.push({ id: 'project.first-frame', label: 'First frame is not blank/black', category: 'project', status: 'manual', fix: 'Start on a real frame or title card.' });
    items.push({ id: 'project.audio-levels', label: 'Voice clear over music, no clipping, audio in sync', category: 'audio', status: 'manual' });
  }
  items.push(...mobileChecklist(options.viewport), ...a11yChecklist(project));
  return items;
}

export function summarizeIssues(issues: QaIssue[]): string {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  if (!errors && !warnings) return 'All checks passed.';
  return `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}.`;
}

/** Run everything and return a scored report ready to render. */
export function runQaChecks(
  project: Project | null | undefined,
  options: { settings?: ExportSettings; viewport?: Viewport; domRoot?: ParentNode | null } = {},
): QaReport {
  const issues = [
    ...validateProject(project),
    ...(options.settings ? validateExportSettings(options.settings) : []),
    ...(options.viewport ? checkMobileViewport(options.viewport) : []),
    ...(options.domRoot !== undefined ? checkDomA11y(options.domRoot) : []),
  ];
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const infos = issues.filter((i) => i.severity === 'info');
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    infos,
    issues,
    checklist: buildQaChecklist(project, options),
    score: Math.max(0, 100 - errors.length * 25 - warnings.length * 5),
    summary: summarizeIssues(issues),
  };
}

/** Plain-text report (for logs, clipboard, or a details panel). */
export function formatQaReport(report: QaReport): string {
  const lines = [`QA ${report.ok ? 'PASS' : 'FAIL'} — score ${report.score}/100 — ${report.summary}`];
  for (const found of report.issues) {
    lines.push(`[${found.severity.toUpperCase()}] ${found.code}: ${found.message}${found.fix ? ` Fix: ${found.fix}` : ''}`);
  }
  const manual = report.checklist.filter((c) => c.status === 'manual');
  if (manual.length) {
    lines.push(`Manual checks (${manual.length}):`);
    for (const item of manual) lines.push(`  [ ] ${item.label}`);
  }
  return lines.join('\n');
}
