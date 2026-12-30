import type { Project, SubtitleStyle } from '../types';

const PREFIX = 'atlas-video-editor:project:';
const LEGACY_KEY = 'atlas-editor-project';
const FALLBACK_NAME = 'Untitled Project';

const DEFAULT_SUBTITLE: SubtitleStyle = {
  small: '',
  hero: '',
  heroColor: '#ffffff',
  gradient: false,
  scrimOpacity: 0,
  size: 16,
  entrance: 'none',
  sfx: false,
};

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeSubtitle(value: unknown): SubtitleStyle {
  if (!isRecord(value)) return { ...DEFAULT_SUBTITLE };
  return {
    small: asString(value.small, DEFAULT_SUBTITLE.small),
    hero: asString(value.hero, DEFAULT_SUBTITLE.hero),
    heroColor: asString(value.heroColor, DEFAULT_SUBTITLE.heroColor),
    gradient: typeof value.gradient === 'boolean' ? value.gradient : DEFAULT_SUBTITLE.gradient,
    scrimOpacity: asNumber(value.scrimOpacity, DEFAULT_SUBTITLE.scrimOpacity),
    size: asNumber(value.size, DEFAULT_SUBTITLE.size),
    entrance: asString(value.entrance, DEFAULT_SUBTITLE.entrance),
    sfx: typeof value.sfx === 'boolean' ? value.sfx : DEFAULT_SUBTITLE.sfx,
  };
}

/** Returns a well-formed Project, or null if the value cannot be one. */
function normalizeProject(value: unknown): Project | null {
  if (!isRecord(value)) return null;
  if (typeof value.name !== 'string' || !Array.isArray(value.clips)) return null;
  return {
    name: value.name.trim() || FALLBACK_NAME,
    clips: value.clips as Project['clips'],
    subtitle: normalizeSubtitle(value.subtitle),
    preset: asString(value.preset, ''),
    layout: asString(value.layout, ''),
    transition: asString(value.transition, ''),
    musicVolume: asNumber(value.musicVolume, 1),
    sfxVolume: asNumber(value.sfxVolume, 1),
  };
}

function parseProject(raw: string | null): Project | null {
  if (!raw) return null;
  try {
    return normalizeProject(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/**
 * Saves a project to localStorage, keyed by its name.
 * Saving again with the same name overwrites the previous copy.
 * Returns true on success, false if storage is unavailable or full.
 */
export function saveProject(project: Project): boolean {
  const store = storage();
  const normalized = normalizeProject(project);
  if (!store || !normalized) return false;
  try {
    store.setItem(PREFIX + normalized.name, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads a project by name. With no name, returns the first saved project
 * (falling back to the legacy single-project key used by App.tsx).
 * Returns null when nothing matching is stored or the data is corrupt.
 */
export function loadProject(name?: string): Project | null {
  const store = storage();
  if (!store) return null;
  try {
    if (name !== undefined) {
      return parseProject(store.getItem(PREFIX + name.trim()));
    }
    const [first] = listProjects();
    if (first) return first;
    return parseProject(store.getItem(LEGACY_KEY));
  } catch {
    return null;
  }
}

/**
 * Lists every saved project, sorted by name. Corrupt entries are skipped.
 * A project saved under the legacy single-project key is included unless a
 * project with the same name already exists under the current prefix.
 */
export function listProjects(): Project[] {
  const store = storage();
  if (!store) return [];
  const byName = new Map<string, Project>();
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key || !key.startsWith(PREFIX)) continue;
      const project = parseProject(store.getItem(key));
      if (project) byName.set(project.name, project);
    }
    const legacy = parseProject(store.getItem(LEGACY_KEY));
    if (legacy && !byName.has(legacy.name)) byName.set(legacy.name, legacy);
  } catch {
    // Return whatever was collected before storage access failed.
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}
