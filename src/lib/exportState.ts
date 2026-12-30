/**
 * exportState.ts — serialisable export-burn state (background / logo /
 * progress bar / overlays) so panel settings survive tab switches,
 * reloads and project save/load, and TimelineRenderer can burn them
 * even before App lifts the panel state into Composition.
 *
 * Wiring (App.tsx, one owner):
 *   const [chrome, setChrome] = useState(() => loadExportState());
 *   <BackgroundPanel value={chrome.background}
 *     onChange={(background) => setChrome(saveExportState({ ...chrome, background }))} />
 *   // same for LogoWatermarkPanel (logo) / ProgressBarPanel (progressBar)
 *   const composition = { ..., background: chrome.background,
 *     logo: chrome.logo, progressBar: chrome.progressBar, overlays: chrome.overlays };
 *   // project save: withExportState(project, chrome)
 *   // project load: setChrome(exportStateFromProject(project))
 *
 * Until that lands, TimelineRenderer falls back to loadExportState()
 * (localStorage) + the stored preview overlay, so anything saved here
 * already burns in preview and export.
 */

import {
  normalizeBurnBackground,
  normalizeBurnLogo,
  normalizeBurnProgress,
  type BurnBackgroundConfig,
  type BurnLogoSettings,
  type BurnOverlay,
  type BurnProgressSettings,
} from './exportBurn.ts';

export const EXPORT_STATE_KEY = 'atlas-export-chrome-v1';

export interface ExportChromeState {
  background?: BurnBackgroundConfig;
  logo?: BurnLogoSettings;
  progressBar?: BurnProgressSettings;
  /** Serializable overlays (graphic/card/icon/image/video). `source`
   *  elements are stripped on save; src URLs are kept. */
  overlays?: BurnOverlay[];
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

const KINDS = ['text', 'card', 'icon', 'image', 'video'] as const;

/** Validate one parsed overlay; Infinity end is stored as null in JSON. */
function parseOverlay(raw: unknown): BurnOverlay | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!KINDS.includes(o.kind as (typeof KINDS)[number])) return null;
  const start = typeof o.start === 'number' && Number.isFinite(o.start) ? o.start : 0;
  const end = typeof o.end === 'number' && Number.isFinite(o.end) ? o.end : Infinity;
  if (end <= start) return null;
  const { source: _source, ...rest } = o;
  return { ...rest, start, end } as BurnOverlay;
}

/** Normalize a partial/parsed state; unknown fields are dropped. */
export function normalizeExportState(input?: Partial<ExportChromeState> | null): ExportChromeState {
  if (!input || typeof input !== 'object') return {};
  const out: ExportChromeState = {};
  if (input.background) out.background = normalizeBurnBackground(input.background);
  if (input.logo) out.logo = normalizeBurnLogo(input.logo);
  if (input.progressBar) out.progressBar = normalizeBurnProgress(input.progressBar);
  if (Array.isArray(input.overlays)) {
    out.overlays = input.overlays
      .map(parseOverlay)
      .filter((o): o is BurnOverlay => o !== null);
  }
  return out;
}

/** JSON string for project files / localStorage (Infinity end -> null). */
export function serializeExportState(state: Partial<ExportChromeState>): string {
  return JSON.stringify(normalizeExportState(state), (_key, value) =>
    value === Infinity ? null : value);
}

/** Parse serializeExportState output (or any object); never throws. */
export function parseExportState(raw: string | object | null | undefined): ExportChromeState {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return normalizeExportState(parsed as Partial<ExportChromeState>);
  } catch {
    return {};
  }
}

/** Persist + return the normalized state (for setState chaining). */
export function saveExportState(
  state: Partial<ExportChromeState>,
  storage: StorageLike | null = defaultStorage(),
): ExportChromeState {
  const normalized = normalizeExportState(state);
  try {
    storage?.setItem(EXPORT_STATE_KEY, serializeExportState(normalized));
  } catch {
    // Quota/private mode: state still returned for in-memory use.
  }
  return normalized;
}

export function loadExportState(
  storage: StorageLike | null = defaultStorage(),
): ExportChromeState {
  try {
    return parseExportState(storage?.getItem(EXPORT_STATE_KEY));
  } catch {
    return {};
  }
}

export function clearExportState(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(EXPORT_STATE_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Attach chrome state to a project object for save (non-mutating). */
export function withExportState<T extends object>(
  project: T,
  state: Partial<ExportChromeState>,
): T & { exportChrome: ExportChromeState } {
  return { ...project, exportChrome: normalizeExportState(state) };
}

/** Read chrome state back from a loaded project ({} when absent). */
export function exportStateFromProject(project: unknown): ExportChromeState {
  if (!project || typeof project !== 'object') return {};
  return parseExportState((project as { exportChrome?: unknown }).exportChrome as object);
}
