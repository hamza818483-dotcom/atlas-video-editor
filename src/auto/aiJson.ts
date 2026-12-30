/**
 * aiJson — AI prompt generation + paste-JSON validate/import.
 *
 * Flow (no API key, no network — works with any chat AI):
 *   1. `buildAiPrompt({ topic })`  → copy the prompt into Gemini / Claude.
 *   2. User pastes the AI's reply back into the editor.
 *   3. `parseAiJson(pasted)`       → validated, normalised scenes
 *      (or a list of human-readable errors to show next to the textarea).
 *   4. `scenesToClips(scenes)`     → timeline `Clip[]` ready to import.
 *
 * The parser is deliberately forgiving about what real chat AIs return:
 * markdown fences, a sentence of prose before/after the JSON, a bare
 * array instead of `{ "scenes": [...] }`, alternate key names
 * (`script`/`subtitle`/`line` for `text`, …) and durations like `"3s"`.
 * It is strict about the things that would break an edit: a scene with
 * no text, an empty scene list, or a non-numeric duration.
 * Recoverable problems (duration out of range, hero word not present in
 * the text, duplicate lines) become warnings, not hard failures.
 */

import type { Clip, TrackKind } from '../types';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type AiProvider = 'gemini' | 'claude' | 'chatgpt' | 'generic';

export interface AiScene {
  /** Full spoken/subtitle line for this scene (proper Bengali script). */
  text: string;
  /** Single most important word/number, copied exactly from `text`. */
  hero?: string;
  /** Seconds on screen. Always present after parsing (defaulted/clamped). */
  duration: number;
  /** 2–4 English keywords for finding matching stock footage. */
  visual?: string;
  /** Optional short label for the timeline clip. */
  title?: string;
}

export interface AiScript {
  title?: string;
  topic?: string;
  scenes: AiScene[];
}

export interface AiPromptOptions {
  topic: string;
  provider?: AiProvider;
  /** Exact scene count to ask for. Omit to ask for a range. */
  sceneCount?: number;
  minScenes?: number;
  maxScenes?: number;
  /** Per-scene seconds. Defaults follow the ATLAS beat: 2.5–4s. */
  minDuration?: number;
  maxDuration?: number;
  /** Spoken language of the scenes. Default: proper Bengali script. */
  language?: string;
  audience?: string;
  /** Free-form style note, e.g. "exam trap / ranking style". */
  style?: string;
  /** Source material the AI must base the script on (notes, book text). */
  sourceText?: string;
  includeHero?: boolean;
  includeVisual?: boolean;
  extraInstructions?: string;
}

export interface AiJsonIssue {
  /** JSON-ish path, e.g. `scenes[2].duration`. */
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export type AiJsonResult =
  | { ok: true; script: AiScript; scenes: AiScene[]; warnings: AiJsonIssue[] }
  | { ok: false; errors: AiJsonIssue[]; warnings: AiJsonIssue[] };

export interface ParseAiJsonOptions {
  maxScenes?: number;
  minDuration?: number;
  maxDuration?: number;
  defaultDuration?: number;
}

export interface ScenesToClipsOptions {
  /** Timeline second the first clip starts at. Default 0. */
  startAt?: number;
  track?: TrackKind;
  color?: string;
  /** Prefix for generated clip ids. Default `ai`. */
  idPrefix?: string;
}

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const AI_JSON_LIMITS = {
  maxScenes: 100,
  minDuration: 1,
  maxDuration: 15,
  defaultDuration: 3,
} as const;

/** The exact shape the prompt asks for — also handy as a UI placeholder. */
export const AI_JSON_EXAMPLE = `{
  "title": "Short video title",
  "scenes": [
    {
      "text": "the full Bengali subtitle line for this scene",
      "hero": "the single most important word or number from text, copied exactly",
      "duration": 3,
      "visual": "2-4 English keywords for matching stock footage"
    }
  ]
}`;

/* ------------------------------------------------------------------ */
/* Prompt generation                                                   */
/* ------------------------------------------------------------------ */

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Build the copy-paste prompt for Gemini / Claude / any chat AI.
 * The reply it asks for is exactly what `parseAiJson` accepts.
 */
export function buildAiPrompt(options: AiPromptOptions): string {
  const topic = options.topic.trim() || '[write your video topic here]';
  const provider = options.provider ?? 'generic';
  const minDuration = options.minDuration ?? 2.5;
  const maxDuration = Math.max(minDuration, options.maxDuration ?? 4);
  const includeHero = options.includeHero ?? true;
  const includeVisual = options.includeVisual ?? true;
  const language = options.language?.trim() || 'proper Bengali script (not Banglish)';
  const audience =
    options.audience?.trim() ||
    'ATLAS Medical Preparation students in Bangladesh (medical admission)';

  const sceneAsk = options.sceneCount
    ? `Write exactly ${clampInt(options.sceneCount, 1, AI_JSON_LIMITS.maxScenes)} scenes.`
    : `Write ${clampInt(options.minScenes ?? 6, 1, AI_JSON_LIMITS.maxScenes)} to ` +
      `${clampInt(options.maxScenes ?? 10, 1, AI_JSON_LIMITS.maxScenes)} scenes.`;

  const fields = [
    '      "text": "the full subtitle line for this scene"',
    ...(includeHero
      ? ['      "hero": "the single most important word or number from text, copied exactly"']
      : []),
    `      "duration": ${AI_JSON_LIMITS.defaultDuration}`,
    ...(includeVisual
      ? ['      "visual": "2-4 English keywords for matching stock footage"']
      : []),
  ].join(',\n');

  const rules = [
    '- "text" is required, non-empty, one short spoken line per scene.',
    ...(includeHero ? ['- "hero" must appear word-for-word inside "text".'] : []),
    `- "duration" is seconds, a number between ${minDuration} and ${maxDuration}.`,
    ...(includeVisual ? ['- "visual" is English keywords only, no sentences.'] : []),
    '- No emoji anywhere. No trailing commas. Double quotes only.',
    '- Do not invent facts, numbers or names that are not certain.',
  ];

  const lines = [
    `You are writing a short vertical video script for ${audience}.`,
    '',
    `Topic: ${topic}`,
    ...(options.style?.trim() ? [`Style: ${options.style.trim()}`] : []),
    '',
    `${sceneAsk} Each scene is one short spoken line in ${language},`,
    `simple enough to read as a subtitle in ${minDuration} to ${maxDuration} seconds.`,
    'Start with a strong hook in scene 1, teach one clear point per scene,',
    'and end with a short call to action.',
  ];

  if (options.sourceText?.trim()) {
    lines.push(
      '',
      'Base the script ONLY on this source material. Do not add facts from outside it:',
      '"""',
      options.sourceText.trim(),
      '"""',
    );
  }
  if (options.extraInstructions?.trim()) {
    lines.push('', options.extraInstructions.trim());
  }

  lines.push(
    '',
    provider === 'claude'
      ? 'Reply with ONLY the JSON below — no preamble, no explanation, no markdown fences:'
      : 'Reply with ONLY valid JSON, no markdown fences and no explanation, in exactly this shape:',
    '',
    '{',
    '  "title": "short video title",',
    '  "scenes": [',
    '    {',
    fields,
    '    }',
    '  ]',
    '}',
    '',
    'Rules:',
    ...rules,
  );

  return lines.join('\n');
}

/** Alias — reads naturally next to a "Generate prompt" button. */
export const generateAiPrompt = buildAiPrompt;

export function buildGeminiPrompt(options: Omit<AiPromptOptions, 'provider'>): string {
  return buildAiPrompt({ ...options, provider: 'gemini' });
}

export function buildClaudePrompt(options: Omit<AiPromptOptions, 'provider'>): string {
  return buildAiPrompt({ ...options, provider: 'claude' });
}

/** Copy text to the clipboard; resolves false when the browser refuses. */
export async function copyAiPrompt(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Paste-JSON extraction                                               */
/* ------------------------------------------------------------------ */

/**
 * Pull the JSON payload out of a pasted AI reply: strips markdown
 * fences and any prose around the first balanced `{…}` / `[…]`
 * (string-aware, so braces inside Bengali text don't end it early).
 * Returns null when there is no JSON-looking payload at all.
 */
export function extractJson(raw: string): string | null {
  const unfenced = raw
    .trim()
    .replace(/^```(?:json|javascript|js)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!unfenced) return null;

  const start = unfenced.search(/[{[]/);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < unfenced.length; i += 1) {
    const ch = unfenced[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') {
      depth -= 1;
      if (depth === 0) return unfenced.slice(start, i + 1);
    }
  }
  // Unbalanced (truncated paste): hand the rest to JSON.parse so the
  // user gets its precise syntax error instead of a vague one.
  return unfenced.slice(start);
}

/* ------------------------------------------------------------------ */
/* Validation / import                                                 */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

/** Accepts 3, "3", "3s", "3.5 seconds". NaN when unusable. */
function parseDuration(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)?$/i);
    if (match) return Number(match[1]);
  }
  return NaN;
}

const TEXT_KEYS = ['text', 'script', 'narration', 'subtitle', 'line', 'caption', 'content'];
const HERO_KEYS = ['hero', 'highlight', 'keyword', 'heroWord', 'emphasis'];
const VISUAL_KEYS = ['visual', 'stock', 'footage', 'image', 'broll', 'bRoll', 'visualKeywords'];
const LIST_KEYS = ['scenes', 'script', 'items', 'lines', 'clips', 'segments'];

/**
 * Validate + normalise a pasted Gemini/Claude JSON reply.
 * Never throws — show `errors[0].message` (or all of them) in the UI,
 * and surface `warnings` as non-blocking notes after a good import.
 */
export function parseAiJson(raw: string, options: ParseAiJsonOptions = {}): AiJsonResult {
  const errors: AiJsonIssue[] = [];
  const warnings: AiJsonIssue[] = [];
  const fail = (path: string, message: string): AiJsonResult => {
    errors.push({ path, message, severity: 'error' });
    return { ok: false, errors, warnings };
  };

  const maxScenes = options.maxScenes ?? AI_JSON_LIMITS.maxScenes;
  const minDuration = options.minDuration ?? AI_JSON_LIMITS.minDuration;
  const maxDuration = Math.max(minDuration, options.maxDuration ?? AI_JSON_LIMITS.maxDuration);
  const defaultDuration = options.defaultDuration ?? AI_JSON_LIMITS.defaultDuration;

  const payload = extractJson(raw ?? '');
  if (!payload) {
    return fail('$', 'Paste the JSON reply from Gemini / Claude first.');
  }

  let data: unknown;
  try {
    data = JSON.parse(payload) as unknown;
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unknown error';
    return fail('$', `Invalid JSON: ${detail}. Ask the AI to reply with JSON only, then paste again.`);
  }

  const root = isRecord(data) ? data : null;
  let list: unknown = Array.isArray(data) ? data : undefined;
  if (list === undefined && root) {
    for (const key of LIST_KEYS) {
      if (Array.isArray(root[key])) {
        list = root[key];
        break;
      }
    }
  }
  if (!Array.isArray(list)) {
    return fail('$', 'Expected a JSON array, or an object with a "scenes" array.');
  }
  if (list.length === 0) return fail('scenes', '"scenes" is empty — nothing to import.');
  if (list.length > maxScenes) {
    return fail('scenes', `Too many scenes (${list.length}). Maximum is ${maxScenes}.`);
  }

  const scenes: AiScene[] = [];
  const seenText = new Set<string>();

  for (let i = 0; i < list.length; i += 1) {
    const item: unknown = list[i];
    const path = `scenes[${i}]`;
    const n = i + 1;

    if (typeof item === 'string') {
      const text = item.trim();
      if (!text) return fail(path, `Scene ${n} is empty.`);
      scenes.push({ text, duration: defaultDuration });
      continue;
    }
    if (!isRecord(item)) {
      return fail(path, `Scene ${n} must be an object or a string.`);
    }

    const text = pickString(item, TEXT_KEYS);
    if (!text) {
      return fail(`${path}.text`, `Scene ${n} has no "text" (non-empty string required).`);
    }

    const scene: AiScene = { text, duration: defaultDuration };

    const title = pickString(item, ['title', 'label', 'name']);
    if (title && title !== text) scene.title = title;

    const hero = pickString(item, HERO_KEYS);
    if (hero) {
      if (text.includes(hero)) {
        scene.hero = hero;
      } else {
        warnings.push({
          path: `${path}.hero`,
          message: `Scene ${n}: hero "${hero}" is not inside the text, so it was dropped.`,
          severity: 'warning',
        });
      }
    }

    const visual = pickString(item, VISUAL_KEYS);
    if (visual) scene.visual = visual;

    const rawDuration = item.duration ?? item.seconds ?? item.time;
    if (rawDuration !== undefined && rawDuration !== null && rawDuration !== '') {
      const duration = parseDuration(rawDuration);
      if (!Number.isFinite(duration) || duration <= 0) {
        return fail(
          `${path}.duration`,
          `Scene ${n}: "duration" must be a positive number of seconds.`,
        );
      }
      const clamped = Math.min(maxDuration, Math.max(minDuration, duration));
      if (clamped !== duration) {
        warnings.push({
          path: `${path}.duration`,
          message: `Scene ${n}: duration ${duration}s clamped to ${clamped}s.`,
          severity: 'warning',
        });
      }
      scene.duration = Math.round(clamped * 100) / 100;
    }

    if (seenText.has(text)) {
      warnings.push({
        path: `${path}.text`,
        message: `Scene ${n} repeats an earlier line.`,
        severity: 'warning',
      });
    }
    seenText.add(text);
    scenes.push(scene);
  }

  const script: AiScript = { scenes };
  if (root) {
    const title = pickString(root, ['title', 'name']);
    if (title) script.title = title;
    const topic = pickString(root, ['topic', 'subject']);
    if (topic) script.topic = topic;
  }

  return { ok: true, script, scenes, warnings };
}

/** Alias — validation is the same pass as parsing here. */
export const validateAiJson = parseAiJson;

/** Alias — "import" naming for the paste box handler. */
export const importAiJson = parseAiJson;

/** One-line summary for a status label, e.g. `8 scenes · 24s ready`. */
export function describeAiJsonResult(result: AiJsonResult): string {
  if (!result.ok) return result.errors[0]?.message ?? 'Invalid JSON.';
  const total = totalDuration(result.scenes);
  const count = result.scenes.length;
  return `${count} scene${count === 1 ? '' : 's'} · ${total}s ready to import.`;
}

export function totalDuration(scenes: readonly AiScene[]): number {
  const total = scenes.reduce((sum, scene) => sum + scene.duration, 0);
  return Math.round(total * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Scenes → timeline clips                                             */
/* ------------------------------------------------------------------ */

let clipSeq = 0;

function clipId(prefix: string): string {
  clipSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${clipSeq}`;
}

/**
 * Convert validated scenes into sequential timeline text clips
 * (each starts where the previous ends). Stock `visual` keywords are
 * kept on the clip title suffix only when there is no real title, so
 * the Stock panel / user can still see what footage to look for.
 */
export function scenesToClips(
  scenes: readonly AiScene[],
  options: ScenesToClipsOptions = {},
): Clip[] {
  const track = options.track ?? 'text';
  const color = options.color ?? '#793CD5';
  const prefix = options.idPrefix ?? 'ai';
  let cursor = Math.max(0, options.startAt ?? 0);

  return scenes.map((scene) => {
    const clip: Clip = {
      id: clipId(prefix),
      track,
      title: scene.title ?? scene.text.slice(0, 48),
      start: Math.round(cursor * 100) / 100,
      duration: scene.duration,
      color,
      text: scene.text,
    };
    if (scene.hero) clip.hero = scene.hero;
    cursor += scene.duration;
    return clip;
  });
}

export function scriptToClips(
  script: AiScript,
  options: ScenesToClipsOptions = {},
): Clip[] {
  return scenesToClips(script.scenes, options);
}
