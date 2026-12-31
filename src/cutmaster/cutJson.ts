/**
 * cutJson — CutMaster auto-edit core (pure, testable, no DOM).
 *
 * Pipeline: video → 16kHz mono audio → split into ~2–2.5s parts with a
 * beep between parts → auto prompt → AI returns ONE JSON
 * {style,lang,title,words,remove,scenes} → validate → resolve word
 * marks (w28 / w28e / w28+0.2) to real seconds → scenes auto-edit.
 *
 * The user never sees the prompt/JSON in the normal flow; the editor
 * generates both sides itself and only exposes a pipeline import for
 * when no in-browser AI call is available.
 */

export type CutSceneType =
  | 'full' | 'chat' | 'counter' | 'chart' | 'toggle'
  | 'steps' | 'network' | 'checks' | 'crowd' | 'compose';

export const CUT_SCENE_TYPES: readonly CutSceneType[] = [
  'full', 'chat', 'counter', 'chart', 'toggle',
  'steps', 'network', 'checks', 'crowd', 'compose',
] as const;

export const CUT_SCENE_LABEL: Record<CutSceneType, string> = {
  full: 'Full', chat: 'Message', counter: 'Number', chart: 'Chart',
  toggle: 'Toggle', steps: 'Steps', network: 'Network', checks: 'Checks',
  crowd: 'Crowd', compose: 'Write & Send',
};

/** One display word inside a scene line. k = big/bold, x = big + accent. */
export interface LineWord { t: string; k?: boolean; x?: boolean }
export interface CutLine { words: LineWord[] }

export interface CutWord { n: number; word: string; part: number }

export interface CutScene {
  type: CutSceneType;
  /** Word mark: "w28", "w28e" (end of word 28), "w28+0.2", or 0 for first. */
  at: string | number;
  lines?: CutLine[];
  // type payloads (all optional, drawer tolerates missing)
  messages?: { text: string; side?: 'left' | 'right'; at?: string }[];
  from?: number; to?: number; hit?: string; suffix?: string;
  direction?: 'up' | 'down'; bars?: { label: string; value: number }[];
  off?: string; on?: string; flip?: string; tone?: string;
  count?: number; marks?: string[];
  nodes?: { icon: string; label: string; at?: string }[];
  rows?: { text: string; ok: boolean }[];
  crowd?: 'wave' | 'vanish';
  text?: string; send?: string;
  /** Animation-tab layout id (JSON alias thekeo ashte pare). */
  layoutName?: string;
  [key: string]: unknown;
}

export interface CutScript {
  style: string;
  lang: string;
  title: string;
  /** Class topic name — uporer topic box-e jabe. */
  topic?: string;
  words: CutWord[];
  remove: [string, string][];
  scenes: CutScene[];
}

/** Scene resolved onto the real timeline (seconds, source time). */
export interface ResolvedScene {
  id: string;
  index: number;
  type: CutSceneType;
  start: number;
  end: number;
  /** Exact spoken transcript of this scene (editable in UI). */
  transcript: string;
  lines: CutLine[];
  wordStart: number;
  wordEnd: number;
  payload: CutScene;
  /** Per-scene layout override; falls back to style layout. */
  layout?: 'full' | 'ring' | 'square-left' | 'mobile';
  /** Animation-tab layout id (SCENE_LAYOUTS). */
  layoutName?: string;
  accent?: string;
  /** Hidden scene graphics (Bring back hidden diye fere). */
  hidden?: boolean;
  /** Per-scene text size multiplier. */
  textScale?: number;
}

export interface TimedCutWord { n: number; word: string; start: number; end: number }

/* ------------------------------------------------------------------ */
/* Parts: split duration into ~2–2.5s beep-separated parts             */
/* ------------------------------------------------------------------ */

export interface AudioPart { index: number; start: number; end: number }

/**
 * Split [0,duration] into parts of about `targetSec`, snapping each cut
 * to the nearest silence midpoint (from VAD gaps) so a word is not
 * sliced in half. Part numbers are 1-based, matching the AI prompt.
 */
export function splitParts(
  duration: number,
  speech: { start: number; end: number }[] = [],
  targetSec = 2.33,
): AudioPart[] {
  if (!(duration > 0)) return [];
  const gaps: number[] = [];
  const sorted = [...speech].sort((a, b) => a.start - b.start);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const mid = (sorted[i].end + sorted[i + 1].start) / 2;
    if (mid > 0.4 && mid < duration - 0.4) gaps.push(mid);
  }
  // CutMaster part length ~2.33s: 79.32s -> 34 part, 25s -> 11 part.
  // Count fixed age, gap snap shudhu kachakachi — short part diye count bare na.
  const count = Math.max(1, Math.round(duration / targetSec));
  const parts: AudioPart[] = [];
  let start = 0;
  for (let i = 1; i < count; i++) {
    const ideal = (duration * i) / count;
    let cut = ideal;
    let best = Infinity;
    for (const g of gaps) {
      const d = Math.abs(g - ideal);
      if (g > start + 1.5 && g < duration - (count - i) * 1.5 && d < best && d < 0.45) { best = d; cut = g; }
    }
    parts.push({ index: parts.length + 1, start, end: cut });
    start = cut;
  }
  parts.push({ index: parts.length + 1, start, end: duration });
  return parts;
}

/**
 * Build the beep-separated 16kHz mono 16-bit WAV the AI listens to.
 * Pure bytes so it is unit-testable; wrap in a Blob in the UI.
 * A short 880Hz beep (120ms) is inserted between parts.
 */
export function buildBeepWav(
  samples: Float32Array,
  parts: AudioPart[],
  sampleRate = 16000,
): Uint8Array {
  const beepLen = Math.floor(sampleRate * 0.12);
  const gapLen = Math.floor(sampleRate * 0.06);
  const segments: Float32Array[] = [];
  parts.forEach((p, i) => {
    if (i > 0) {
      const beep = new Float32Array(gapLen + beepLen + gapLen);
      for (let j = 0; j < beepLen; j++) {
        const t = j / sampleRate;
        const env = Math.min(1, j / 160, (beepLen - j) / 160);
        beep[gapLen + j] = Math.sin(2 * Math.PI * 880 * t) * 0.35 * Math.max(0, env);
      }
      segments.push(beep);
    }
    const a = Math.max(0, Math.floor(p.start * sampleRate));
    const b = Math.min(samples.length, Math.ceil(p.end * sampleRate));
    segments.push(samples.subarray(a, Math.max(a, b)));
  });
  const total = segments.reduce((n, s) => n + s.length, 0);
  const out = new Uint8Array(44 + total * 2);
  const view = new DataView(out.buffer);
  const ascii = (off: number, s: string) => { for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + total * 2, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); ascii(36, 'data'); view.setUint32(40, total * 2, true);
  let off = 44;
  for (const seg of segments) {
    for (let i = 0; i < seg.length; i++) {
      const v = Math.max(-1, Math.min(1, seg[i]));
      view.setInt16(off, Math.round(v * 32767), true);
      off += 2;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Auto prompt (exact CutMaster structure)                             */
/* ------------------------------------------------------------------ */

export function buildCutPrompt(opts: { parts: number; lang?: string; styleId?: string; templateId?: string; promptVariant?: string }): string {
  const n = Math.max(1, Math.round(opts.parts));
  const lang = opts.lang || 'bn';
  const isClass = opts.promptVariant === 'class' || opts.templateId === 'class-shorts' || opts.styleId === 'class-shorts';
  const classRules = isClass ? [
    '',
    'CLASS SHORTS template (Facebook + YouTube class video):',
    '- This is a teaching/class clip. "topic" = the class topic name in',
    '  2-5 words, from the speaker\'s own words (shown in the top box).',
    '- Prefer teaching visuals: steps for a process/list, checks for',
    '  right/wrong or true/false, counter for a spoken number/marks,',
    '  chart for increase/decrease, network for related terms.',
    '- lines = the KEY point only (1-3 short lines), never the full',
    '  sentence — the bottom box already shows the spoken words.',
    '- When a platform is named (Facebook, YouTube, Telegram, WhatsApp),',
    '  keep that exact word in lines so its logo icon shows with it.',
    '- Improvement/progress words suit chart/counter; before/after or',
    '  change words suit toggle/chart. Match the visual to the word.',
  ] : [];
  return [
    'You are the editor of a short vertical reel. The attached audio is ONE person talking,',
    `split into ${n} parts separated by beeps. Listen to the whole audio first.`,
    '',
    'STEP 1 — words: write EVERY spoken word as [number,"word",part].',
    `- Numbers start at 0 and increase by 1. Part is 1..${n}: count the beeps,`,
    `  words before the first beep are part 1, the last part is ${n}.`,
    '- A word split by a beep is written once, in the part where it starts.',
    '- No timestamps. Bangla in Bangla script as spoken, Hindi in Devanagari,',
    '  English in Latin letters. Never skip, translate, tidy or add words.',
    '',
    'STEP 2 — remove: repeated takes / false starts only, as word-mark pairs',
    'like [["w40","w47"]]. Usually []. Never remove real content.',
    '',
    'STEP 3 — scenes: a chain covering all words, one scene per thought,',
    'about 20 scenes, 5–14 words each, never longer. The last scene covers',
    'the last words. Scene start "at" is a word mark: "w28" (start of word',
    '28), "w28e" (end of word 28), "w28+0.2" (0.2s after word 28 starts).',
    'The first scene is at:0.',
    '',
    'Scene types:',
    '- full: big words in lines. lines = 1–3 lines, 1–4 words per line.',
    '  Each line: {"t":"key words"} normal, {"t":"key words","k":"b"} big,',
    '  {"t":"key words","k":"x"} big + coloured (max once per scene).',
    '- chat: messages [{"t":"...","at":"w22","typing":0.5}] chat bubbles.',
    '- counter: {from,to,hit,suffix} a number counting to the spoken value.',
    '- chart: {"dir":"up"|"down",lines:[...]} going up or down.',
    '- toggle: {off,on,flip,tone:"blue"|"red"} switch flipping at flip mark.',
    '- steps: {count,marks:[word marks]} numbered steps revealing in order.',
    '- network: {nodes:[{icon,label,at}]} 2-5 nodes; icon from:',
    '  facebook instagram linkedin whatsapp tiktok youtube google pen code',
    '  camera ai chart book bulb chat money globe phone star gear heart search box atom leaf flask.',
    '- checks: {rows:[{"t":"...","ok":true}]} 2-3 right/wrong rows.',
    '- crowd: {mode:"wave"|"vanish",wave:"w49",lines:[...]} people reacting.',
    '- compose: {text,send} text being typed then sent.',
    '',
    'Rules:',
    '- full is the DEFAULT: at least half of all scenes are full.',
    '- Open and close with full. Use a non-full type only when its visual',
    '  truly helps (a real number, list, chat, switch or reaction).',
    '- Keep at least one full scene between non-full scenes, so the',
    '  screen does not shrink and grow again and again.',
    '- Never use the same non-full type twice in a row.',
    '- Lines are KEY words, not subtitles. Use the speaker\'s own words,',
    '  correct spelling, no added claim, number, name or brand.',
    '- Every scene except chat/compose/checks also has lines.',
    ...classRules,
    '',
    'Output ONLY valid JSON, no markdown, no explanation:',
    isClass
      ? `{"style":"reel","lang":"${lang}","title":"...","topic":"...","words":[[0,"...",1]],"remove":[],"scenes":[{"type":"full","at":0,"lines":[{"t":"...","k":"x"}]}]}`
      : `{"style":"reel","lang":"${lang}","title":"...","words":[[0,"...",1]],"remove":[],"scenes":[{"type":"full","at":0,"lines":[{"t":"...","k":"x"}]}]}`,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Parse + validate AI JSON                                            */
/* ------------------------------------------------------------------ */

export type CutParseResult =
  | { ok: true; script: CutScript; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

function extractJsonText(raw: string): string | null {
  const text = raw.replace(/```(?:json)?/gi, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  return text.slice(start, end + 1);
}

function parseLines(raw: unknown): CutLine[] {
  if (!Array.isArray(raw)) return [];
  const lines: CutLine[] = [];
  for (const line of raw) {
    // CutMaster shape: {"t":"একটা জিনিস","k":"x"} ek line = ek object.
    if (line && typeof line === 'object' && !Array.isArray(line) && typeof (line as any).t === 'string') {
      const k = (line as any).k;
      const words = String((line as any).t).trim().split(/\s+/).filter(Boolean)
        .map((t, i, arr) => ({ t, k: k === 'b' || k === true, x: k === 'x' && i === arr.length - 1 }));
      if (words.length) lines.push({ words });
      continue;
    }
    const wordsRaw = Array.isArray(line) ? line : (line as any)?.words;
    if (!Array.isArray(wordsRaw)) continue;
    const words: LineWord[] = [];
    for (const w of wordsRaw) {
      if (typeof w === 'string' && w.trim()) words.push({ t: w.trim() });
      else if (w && typeof w === 'object' && typeof (w as any).t === 'string' && (w as any).t.trim()) {
        words.push({ t: (w as any).t.trim(), k: (w as any).k === 'b' || (w as any).k === true, x: (w as any).k === 'x' || !!(w as any).x });
      }
    }
    if (words.length) lines.push({ words });
  }
  return lines.slice(0, 3);
}

function normalizeScene(s: any): any {
  const out = { ...s };
  if (Array.isArray(s.messages)) out.messages = s.messages.map((m: any) => ({
    text: String(m?.text ?? m?.t ?? ''), side: m?.side, at: m?.at, typing: m?.typing,
  })).filter((m: any) => m.text);
  if (Array.isArray(s.rows)) out.rows = s.rows.map((r: any) => ({ text: String(r?.text ?? r?.t ?? ''), ok: !!r?.ok })).filter((r: any) => r.text);
  if (!out.direction && (s.dir === 'up' || s.dir === 'down')) out.direction = s.dir;
  if (Array.isArray(s.bars)) out.bars = s.bars.map((b: any) => ({ label: String(b?.label ?? b?.t ?? ''), value: Number(b?.value ?? b?.v ?? 0) })).filter((b: any) => b.label || b.value);
  if (Array.isArray(s.nodes)) out.nodes = s.nodes.map((n: any) => ({ icon: String(n?.icon ?? 'star'), label: String(n?.label ?? n?.t ?? ''), at: n?.at })).filter((n: any) => n.label);
  if (Array.isArray(s.marks)) out.marks = s.marks.map(String);
  if (typeof s.count === 'number') out.count = s.count;
  if (!out.crowd && (s.mode === 'wave' || s.mode === 'vanish')) out.crowd = s.mode;
  return out;
}

/** JSON scene type alias: Animation-tab nam -> asol type + layout. */
export const SCENE_TYPE_ALIASES: Record<string, { type: CutSceneType; layoutName: string; patch?: Partial<CutScene> }> = {
  number: { type: 'counter', layoutName: 'number' },
  message: { type: 'chat', layoutName: 'message' },
  icon: { type: 'network', layoutName: 'icon', patch: { iconMode: true } },
  list: { type: 'steps', layoutName: 'list', patch: { list: true } },
  switch: { type: 'toggle', layoutName: 'switch' },
  tick: { type: 'checks', layoutName: 'tick-list' },
  'tick-list': { type: 'checks', layoutName: 'tick-list' },
  'right-or-wrong': { type: 'checks', layoutName: 'right-wrong', patch: { rightWrong: true } },
  'right-wrong': { type: 'checks', layoutName: 'right-wrong', patch: { rightWrong: true } },
  'before-after': { type: 'toggle', layoutName: 'before-after', patch: { beforeAfter: true } },
  'before / after': { type: 'toggle', layoutName: 'before-after', patch: { beforeAfter: true } },
  'going-up': { type: 'chart', layoutName: 'going-up', patch: { direction: 'up', lineChart: true } },
  'going-down': { type: 'chart', layoutName: 'going-down', patch: { direction: 'down', lineChart: true } },
  'floating-message': { type: 'chat', layoutName: 'floating-message', patch: { floating: true } },
  floating: { type: 'chat', layoutName: 'floating-message', patch: { floating: true } },
  'voice-message': { type: 'chat', layoutName: 'voice-message', patch: { voice: true } },
  voice: { type: 'chat', layoutName: 'voice-message', patch: { voice: true } },
  'two-way-chat': { type: 'chat', layoutName: 'two-way-chat', patch: { twoWay: true } },
  'write-and-send': { type: 'compose', layoutName: 'write-send' },
  write: { type: 'compose', layoutName: 'write-send' },
  zoom: { type: 'full', layoutName: 'zoom-in', patch: { zoom: true } },
  'zoom-in': { type: 'full', layoutName: 'zoom-in', patch: { zoom: true } },
  'text-top': { type: 'full', layoutName: 'text-top', patch: { position: 'top' } },
  'text-on-top': { type: 'full', layoutName: 'text-top', patch: { position: 'top' } },
  'text-middle': { type: 'full', layoutName: 'text-middle', patch: { position: 'middle' } },
  'text-in-middle': { type: 'full', layoutName: 'text-middle', patch: { position: 'middle' } },
  reels: { type: 'full', layoutName: 'reels-screen' },
  'reels-screen': { type: 'full', layoutName: 'reels-screen' },
  'full-screen': { type: 'full', layoutName: 'full-screen' },
  'crowd-thins': { type: 'crowd', layoutName: 'crowd-thins', patch: { crowd: 'vanish' } },
};

export function parseCutJson(raw: string): CutParseResult {
  const warnings: string[] = [];
  const jsonText = extractJsonText(raw || '');
  if (!jsonText) return { ok: false, errors: ['JSON পাওয়া যায়নি — pipeline JSON file/paste দেখুন'], warnings };
  let data: any;
  try { data = JSON.parse(jsonText); } catch (e: any) {
    return { ok: false, errors: ['JSON parse হয়নি: ' + (e?.message || e)], warnings };
  }
  const errors: string[] = [];
  // words: [[n,"word",part], ...] or [{n,word,part}]
  const words: CutWord[] = [];
  if (!Array.isArray(data.words) || !data.words.length) errors.push('words[] খালি');
  else {
    data.words.forEach((w: any, i: number) => {
      if (Array.isArray(w) && typeof w[1] === 'string') {
        words.push({ n: Number.isFinite(+w[0]) ? +w[0] : i, word: String(w[1]), part: Math.max(1, +w[2] || 1) });
      } else if (w && typeof w === 'object' && typeof (w.word ?? w.t ?? w.text) === 'string') {
        words.push({ n: Number.isFinite(+w.n) ? +w.n : i, word: String(w.word ?? w.t ?? w.text), part: Math.max(1, +w.part || 1) });
      } else warnings.push(`words[${i}] ভুল shape, বাদ`);
    });
    words.sort((a, b) => a.n - b.n);
    words.forEach((w, i) => { if (w.n !== i) { warnings.push('word number gap — renumber করা হলো'); w.n = i; } });
  }
  const remove: [string, string][] = [];
  if (Array.isArray(data.remove)) {
    for (const r of data.remove) {
      if (Array.isArray(r) && r.length >= 2) remove.push([String(r[0]), String(r[1])]);
    }
  }
  const scenes: CutScene[] = [];
  if (!Array.isArray(data.scenes) || !data.scenes.length) errors.push('scenes[] খালি');
  else {
    data.scenes.forEach((s: any, i: number) => {
      if (!s || typeof s !== 'object') { warnings.push(`scenes[${i}] ভুল shape, বাদ`); return; }
      // Animation-tab nam JSON type hishebe ashle coerce kore
      // Full/Reels banano jabe na — sothik type+layout-e map hobe
      // (number/message/icon scene JSON diyei banano jabe).
      const alias = SCENE_TYPE_ALIASES[String(s.type || '').toLowerCase()];
      const type = CUT_SCENE_TYPES.includes(s.type) ? s.type as CutSceneType : alias?.type || null;
      if (!type) { warnings.push(`scenes[${i}] type "${s.type}" অজানা — full করা হলো`); }
      const scene: CutScene = { ...normalizeScene(s), type: type || 'full', at: s.at ?? (i === 0 ? 0 : 'w0'), lines: parseLines(s.lines) };
      if (alias) {
        Object.assign(scene, alias.patch || {});
        scene.layoutName = alias.layoutName;
        if (alias.type === 'counter' && typeof scene.to !== 'number') {
          const n = bnNumber(JSON.stringify(s.lines || '') + ' ' + (s.text || ''));
          if (n !== null) { scene.from = scene.from ?? 0; scene.to = n; }
        }
      }
      scenes.push(scene);
    });
  }
  if (errors.length) return { ok: false, errors, warnings };
  return {
    ok: true,
    warnings,
    script: {
      style: String(data.style || 'reel'),
      lang: String(data.lang || 'bn'),
      title: String(data.title || ''),
      topic: typeof data.topic === 'string' ? data.topic.trim() : undefined,
      words, remove, scenes,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Resolve word marks → seconds                                        */
/* ------------------------------------------------------------------ */

/**
 * Estimate each word's real time: words of a part are spread across the
 * part's speech (VAD segments inside the part when available, else the
 * whole part span), proportional to word length.
 */
export function timeWords(
  words: CutWord[],
  parts: AudioPart[],
  speech: { start: number; end: number }[] = [],
): TimedCutWord[] {
  const byPart = new Map<number, CutWord[]>();
  for (const w of words) {
    const list = byPart.get(w.part) || [];
    list.push(w); byPart.set(w.part, list);
  }
  // JSON-er part count (CutMaster audio) amader part count-er sathe na mille
  // part gula duration-er upor soman bhabe rescale — na hole sesher part-er
  // shob word last part-e jome scene start sore jay.
  const maxPart = Math.max(1, ...words.map((w) => w.part));
  const duration = parts.length ? parts[parts.length - 1].end : 0;
  const effParts: AudioPart[] = maxPart !== parts.length && duration > 0
    ? Array.from({ length: maxPart }, (_, i) => ({
        index: i + 1,
        start: (duration * i) / maxPart,
        end: (duration * (i + 1)) / maxPart,
      }))
    : parts;
  const out: TimedCutWord[] = [];
  for (const [partNo, list] of [...byPart.entries()].sort((a, b) => a[0] - b[0])) {
    const part = effParts[partNo - 1] || effParts[effParts.length - 1] || { start: 0, end: 1 };
    const segs = speech.filter((s) => s.end > part.start && s.start < part.end)
      .map((s) => ({ start: Math.max(s.start, part.start), end: Math.min(s.end, part.end) }))
      .filter((s) => s.end > s.start);
    const spans = segs.length ? segs : [{ start: part.start, end: part.end }];
    const totalSpeech = spans.reduce((n, s) => n + (s.end - s.start), 0) || 0.001;
    const weights = list.map((w) => Math.max(2, w.word.length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let cursor = 0; // seconds into the speech spans
    const at = (offset: number): number => {
      let rest = Math.min(offset, totalSpeech);
      for (const span of spans) {
        const len = span.end - span.start;
        if (rest <= len) return span.start + rest;
        rest -= len;
      }
      return spans[spans.length - 1].end;
    };
    list.forEach((w, i) => {
      const dur = (weights[i] / totalWeight) * totalSpeech;
      const start = at(cursor);
      const end = Math.max(start + 0.05, at(cursor + dur));
      out.push({ n: w.n, word: w.word, start, end });
      cursor += dur;
    });
  }
  return out.sort((a, b) => a.n - b.n);
}

/** Parse a word mark: 0 | "w28" | "w28e" | "w28+0.2" → seconds. */
export function markToSeconds(mark: string | number | undefined, timed: TimedCutWord[], duration: number): number {
  if (mark === undefined || mark === null || mark === 0 || mark === '0') return 0;
  if (typeof mark === 'number') return Math.min(duration, Math.max(0, mark));
  const m = String(mark).trim().match(/^w(\d+)(e)?(?:\+([\d.]+))?$/i);
  if (!m) {
    const asNum = Number(mark);
    return Number.isFinite(asNum) ? Math.min(duration, Math.max(0, asNum)) : 0;
  }
  const word = timed[Number(m[1])] || timed[timed.length - 1];
  if (!word) return 0;
  const base = m[2] ? word.end : word.start;
  return Math.min(duration, Math.max(0, base + (m[3] ? Number(m[3]) || 0 : 0)));
}

function linesFromTranscript(text: string): CutLine[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const heroIdx = words.findIndex((w) => /[0-9০-৯]/.test(w));
  const picked = words.slice(0, 8);
  const lines: CutLine[] = [];
  for (let i = 0; i < picked.length; i += 3) {
    lines.push({
      words: picked.slice(i, i + 3).map((t, j) => ({
        t, k: i + j === heroIdx || t.length > 6, x: i + j === heroIdx,
      })),
    });
    if (lines.length >= 3) break;
  }
  return lines;
}

/** Resolve a parsed CutScript onto the timeline. */
export function resolveScenes(
  script: CutScript,
  parts: AudioPart[],
  duration: number,
  speech: { start: number; end: number }[] = [],
): { scenes: ResolvedScene[]; timedWords: TimedCutWord[]; warnings: string[] } {
  const warnings: string[] = [];
  const timedWords = timeWords(script.words, parts, speech);
  const starts = script.scenes.map((s) => markToSeconds(s.at, timedWords, duration));
  starts[0] = 0;
  for (let i = 1; i < starts.length; i++) {
    if (starts[i] <= starts[i - 1]) {
      starts[i] = Math.min(duration, starts[i - 1] + 0.4);
    }
  }
  const scenes: ResolvedScene[] = script.scenes.map((s, i) => {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : duration;
    const inScene = timedWords.filter((w) => w.start >= start - 0.01 && w.start < end - 0.01);
    const transcript = inScene.map((w) => w.word).join(' ');
    const lines = s.lines && s.lines.length ? s.lines : linesFromTranscript(transcript);
    return {
      id: 'scene-' + (i + 1) + '-' + Math.round(start * 100),
      index: i, type: s.type, start, end: Math.max(start + 0.3, end),
      transcript, lines,
      wordStart: inScene[0]?.n ?? 0,
      wordEnd: inScene[inScene.length - 1]?.n ?? 0,
      // Auto scene: video full screen thake, graphic content screen-er
      // upore overlay hoy — ghono ghono box-e choto/boro hoy na.
      // User Animation tab theke ring layout nile tokhoni box hobe.
      // JSON-e layout nam thakle shetai thakbe (coerce na).
      layout: s.layoutName ? (LAYOUT_VIDEO_MODE[s.layoutName] || 'full') : 'full',
      layoutName: s.layoutName,
      payload: s,
    };
  });
  return { scenes, timedWords, warnings };
}

/* ------------------------------------------------------------------ */
/* Local auto planner (no AI needed when words are known)              */
/* ------------------------------------------------------------------ */

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const BN_NUM_WORDS: Record<string, number> = {
  'শূন্য': 0, 'এক': 1, 'দুই': 2, 'তিন': 3, 'চার': 4, 'পাঁচ': 5,
  'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'দশ': 10, 'বিশ': 20,
  'ত্রিশ': 30, 'চল্লিশ': 40, 'পঞ্চাশ': 50, 'ষাট': 60, 'সত্তর': 70,
  'আশি': 80, 'নব্বই': 90, 'শত': 100, 'হাজার': 1000,
  'লাখ': 100000, 'লক্ষ': 100000, 'কোটি': 10000000,
};
export function bnNumber(text: string): number | null {
  const ascii = text.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  const m = ascii.match(/(\d+(?:\.\d+)?)/);
  if (m) {
    let v = Number(m[1]);
    if (/লাখ|লক্ষ/.test(text)) v *= 100000;
    else if (/হাজার/.test(text)) v *= 1000;
    else if (/কোটি/.test(text)) v *= 10000000;
    return v;
  }
  // Kothay bola number: "দুই লাখ" -> 200000, "পাঁচ হাজার" -> 5000
  const words = text.split(/\s+/).map((w) => w.replace(/[।.,!?]/g, ''));
  let best: number | null = null;
  for (let i = 0; i < words.length; i++) {
    const v = BN_NUM_WORDS[words[i]];
    if (v === undefined) continue;
    const next = BN_NUM_WORDS[words[i + 1] || ''];
    const val = next !== undefined && next >= 100 ? v * next : v;
    if (best === null || val > best) best = val;
  }
  return best;
}

function classify(text: string, prev: CutSceneType | null, index: number): CutSceneType {
  const t = text.toLowerCase();
  let type: CutSceneType = 'full';
  if (/(প্রথমে|তারপর|শেষে|ধাপ|step|first|then|finally)/.test(t)) type = 'steps';
  else if (/(চ্যাট|মেসেজ|message|chat|ইনবক্স)/.test(t)) type = 'chat';
  else if (/(লিখে|পাঠাও|send|টাইপ|কমেন্টে লেখো)/.test(t)) type = 'compose';
  else if (/(বাড়|কমে|বৃদ্ধি|হ্রাস|up|down|গ্রাফ|চার্ট|আগায়|এগিয়ে|উপরে উঠ)/.test(t)) type = 'chart';
  else if (/(চালু|বন্ধ|অন|অফ|on|off|সুইচ)/.test(t)) type = 'toggle';
  else if (/(সঠিক|ভুল|right|wrong|✓|✗|তুলনা|বাধা)/.test(t)) type = 'checks';
  else if (/(সবাই|শিক্ষার্থী|মানুষ|crowd|লোক)/.test(t)) type = 'crowd';
  else if (/(যুক্ত|সংযোগ|নেটওয়ার্ক|connect|সব বিষয়|প্ল্যাটফর্ম|ফেসবুক|ইউটিউব|টেলিগ্রাম)/.test(t)) type = 'network';
  else if ((bnNumber(t) ?? 0) >= 2 || /%|শতাংশ|মার্ক/.test(t)) type = 'counter';
  if (index === 0) return 'full';
  // Full beshi: graphic scene shudhu majhe majhe (proti 4 scene-e 1ta),
  // screen ghono ghono choto-boro hobe na.
  if (index % 3 !== 2) return 'full';
  if (type !== 'full' && type === prev) return 'full';
  return type;
}

/**
 * Build scenes locally from timed words (typed script aligned to VAD,
 * or whisper words): 5–14 words per scene, type by cue, key-word lines.
 * This is the no-paste fallback; AI JSON replaces it when imported.
 */
export function autoScenesFromWords(timed: TimedCutWord[], duration: number): ResolvedScene[] {
  if (!timed.length) return [];
  const chunks: TimedCutWord[][] = [];
  let cur: TimedCutWord[] = [];
  for (const w of timed) {
    cur.push(w);
    const sentenceEnd = /[।.!?]$/.test(w.word);
    if ((cur.length >= 5 && sentenceEnd) || cur.length >= 12) { chunks.push(cur); cur = []; }
  }
  if (cur.length) {
    if (cur.length < 4 && chunks.length) chunks[chunks.length - 1].push(...cur);
    else chunks.push(cur);
  }
  const scenes: ResolvedScene[] = [];
  let prev: CutSceneType | null = null;
  chunks.forEach((chunk, i) => {
    const transcript = chunk.map((w) => w.word).join(' ');
    const type = classify(transcript, prev, i);
    prev = type;
    const start = i === 0 ? 0 : chunk[0].start;
    const end = i + 1 < chunks.length ? chunks[i + 1][0].start : duration;
    const num = bnNumber(transcript);
    const payload: CutScene = { type, at: 'w' + chunk[0].n };
    if (type === 'counter' && num !== null) { payload.from = 0; payload.to = num; payload.suffix = /%|শতাংশ/.test(transcript) ? '%' : ''; }
    if (type === 'steps') payload.count = Math.min(4, Math.max(2, Math.round(chunk.length / 3)));
    if (type === 'checks') payload.rows = [{ text: chunk.slice(0, 4).map((w) => w.word).join(' '), ok: !/ভুল/.test(transcript) }];
    if (type === 'chat') payload.messages = [{ text: transcript, side: 'left' }];
    if (type === 'compose') { payload.text = transcript; payload.send = 'পাঠাও'; }
    if (type === 'crowd') payload.crowd = /কমে|হারিয়ে/.test(transcript) ? 'vanish' : 'wave';
    if (type === 'chart') payload.direction = /কমে|হ্রাস|down/.test(transcript) ? 'down' : 'up';
    if (type === 'toggle') { payload.off = 'বন্ধ'; payload.on = 'চালু'; }
    if (type === 'network') payload.nodes = chunk.filter((w) => w.word.length > 3).slice(0, 4).map((w) => ({ icon: 'star', label: w.word }));
    scenes.push({
      id: 'scene-' + (i + 1) + '-' + Math.round(start * 100),
      index: i, type, start, end: Math.max(start + 0.3, end),
      transcript, lines: linesFromTranscript(transcript),
      wordStart: chunk[0].n, wordEnd: chunk[chunk.length - 1].n, layout: 'full', payload,
    });
  });
  return scenes;
}

/**
 * Auto button-er JSON: TinyASR word + rule scene diye CutScript JSON
 * banay, jate Saved/paste flow-teo eki JSON thake. Word-er part
 * timestamp theke part number-e map kora.
 */
export function autoScriptJson(
  timed: TimedCutWord[],
  scenes: ResolvedScene[],
  parts: AudioPart[],
  title: string,
): string {
  const partOf = (t: number) => {
    const p = parts.find((x) => t >= x.start && t < x.end);
    return p ? p.index : Math.max(1, parts.length);
  };
  return JSON.stringify({
    style: 'reel', lang: 'bn', title,
    words: timed.map((w) => [w.n, w.word, partOf(w.start)]),
    remove: [],
    scenes: scenes.map((s, i) => ({
      ...s.payload,
      type: s.type,
      at: i === 0 ? 0 : 'w' + s.wordStart,
      lines: s.lines.map((l) => ({
        t: l.words.map((w) => w.t).join(' '),
        ...(l.words.some((w) => w.x) ? { k: 'x' }
          : l.words.some((w) => w.k) ? { k: 'b' } : {}),
      })),
    })),
  }, null, 1);
}

/** VAD-only scenes when no words are known yet (editable placeholders). */
export function scenesFromSpeech(
  speech: { start: number; end: number }[],
  duration: number,
): ResolvedScene[] {
  const spans = speech.length ? speech : [{ start: 0, end: duration }];
  const merged: { start: number; end: number }[] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.start - last.end < 0.6 && s.end - last.start < 4) last.end = s.end;
    else merged.push({ ...s });
  }
  return merged.map((s, i) => ({
    id: 'scene-' + (i + 1) + '-' + Math.round(s.start * 100),
    index: i, type: i % 3 === 2 ? 'steps' : 'full', layout: 'full',
    start: i === 0 ? 0 : s.start,
    end: i + 1 < merged.length ? merged[i + 1].start : duration,
    transcript: '', lines: [], wordStart: 0, wordEnd: 0,
    payload: { type: 'full', at: 0 },
  }));
}

/* ------------------------------------------------------------------ */
/* 24 scene layouts (Animation tab, per-scene filtered 11-15)          */
/* ------------------------------------------------------------------ */

export interface SceneLayoutDef {
  id: string;
  label: string;
  type: CutSceneType;
  layout?: ResolvedScene['layout'];
  /** Payload patch applied when the layout is chosen. */
  patch?: Partial<CutScene>;
}

/** CutMaster Animation union (23) + Side text (user 2026-12-31: screen pashe, lekha dane). */
export const SCENE_LAYOUTS: SceneLayoutDef[] = [
  { id: 'full-screen', label: 'Full screen', type: 'full', layout: 'full' },
  { id: 'message', label: 'Message', type: 'chat', layout: 'ring' },
  { id: 'write-send', label: 'Write and send', type: 'compose', layout: 'ring' },
  { id: 'crowd', label: 'Crowd', type: 'crowd', layout: 'ring', patch: { crowd: 'wave' } },
  { id: 'crowd-thins', label: 'Crowd thins out', type: 'crowd', layout: 'ring', patch: { crowd: 'vanish' } },
  { id: 'icon', label: 'Icon', type: 'network', layout: 'ring', patch: { iconMode: true } },
  { id: 'text-top', label: 'Text on top', type: 'full', layout: 'full', patch: { position: 'top' } },
  { id: 'text-middle', label: 'Text in middle', type: 'full', layout: 'ring', patch: { position: 'middle' } },
  { id: 'zoom-in', label: 'Zoom in', type: 'full', layout: 'full', patch: { zoom: true } },
  { id: 'floating-message', label: 'Floating message', type: 'chat', layout: 'full', patch: { floating: true } },
  { id: 'voice-message', label: 'Voice message', type: 'chat', layout: 'ring', patch: { voice: true } },
  { id: 'two-way-chat', label: 'Two-way chat', type: 'chat', layout: 'ring', patch: { twoWay: true } },
  { id: 'tick-list', label: 'Tick list', type: 'checks', layout: 'ring' },
  { id: 'list', label: 'List', type: 'steps', layout: 'ring', patch: { list: true } },
  { id: 'before-after', label: 'Before / after', type: 'toggle', layout: 'ring', patch: { beforeAfter: true } },
  { id: 'going-up', label: 'Going up', type: 'chart', layout: 'ring', patch: { direction: 'up', lineChart: true } },
  { id: 'going-down', label: 'Going down', type: 'chart', layout: 'ring', patch: { direction: 'down', lineChart: true } },
  { id: 'reels-screen', label: 'Reels screen', type: 'full', layout: 'mobile' },
  { id: 'side-text', label: 'Side text', type: 'full', layout: 'square-left' },
  { id: 'number', label: 'Number', type: 'counter', layout: 'ring' },
  { id: 'steps', label: 'Steps', type: 'steps', layout: 'ring' },
  { id: 'chart', label: 'Chart', type: 'chart', layout: 'ring' },
  { id: 'right-wrong', label: 'Right or wrong', type: 'checks', layout: 'ring', patch: { rightWrong: true } },
  { id: 'switch', label: 'Switch', type: 'toggle', layout: 'ring' },
];

export const LAYOUT_VIDEO_MODE: Record<string, ResolvedScene['layout']> =
  Object.fromEntries(SCENE_LAYOUTS.map((l) => [l.id, l.layout || 'full']));

/** Per-scene content onujayi filter (CutMaster moto 11-15, fixed 17 na,
 *  duplicate na). Current layout list-e thakbei (highlight-er jonno). */
const LAYOUT_SETS: Record<CutSceneType, string[]> = {
  full: ['full-screen', 'message', 'write-send', 'side-text', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'voice-message', 'two-way-chat', 'tick-list', 'steps', 'before-after', 'reels-screen'],
  chat: ['full-screen', 'message', 'write-send', 'side-text', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'voice-message', 'two-way-chat', 'tick-list', 'steps', 'reels-screen'],
  compose: ['full-screen', 'message', 'write-send', 'side-text', 'icon', 'text-top', 'zoom-in', 'floating-message', 'voice-message', 'two-way-chat', 'steps', 'reels-screen'],
  counter: ['full-screen', 'message', 'side-text', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'steps', 'list', 'going-up', 'going-down', 'chart', 'number', 'reels-screen'],
  chart: ['full-screen', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'steps', 'list', 'going-up', 'going-down', 'chart', 'before-after', 'reels-screen'],
  toggle: ['full-screen', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'tick-list', 'steps', 'before-after', 'switch', 'right-wrong'],
  steps: ['full-screen', 'message', 'side-text', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'tick-list', 'list', 'steps', 'number', 'chart', 'reels-screen'],
  network: ['full-screen', 'message', 'crowd', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'tick-list', 'steps', 'list', 'reels-screen'],
  checks: ['full-screen', 'message', 'side-text', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'tick-list', 'steps', 'list', 'before-after', 'right-wrong', 'reels-screen'],
  crowd: ['full-screen', 'message', 'crowd', 'crowd-thins', 'icon', 'text-top', 'text-middle', 'zoom-in', 'floating-message', 'voice-message', 'tick-list', 'steps', 'reels-screen'],
};

export function layoutsForScene(scene: ResolvedScene): SceneLayoutDef[] {
  const ids = [...(LAYOUT_SETS[scene.type] || LAYOUT_SETS.full)];
  // Kothay number thakle Number option ashbe (15-er beshi na kore)
  const hasNumber = bnNumber(scene.transcript + ' ' + scene.lines.flatMap((l) => l.words.map((w) => w.t)).join(' ')) !== null;
  if (hasNumber && !ids.includes('number')) {
    if (ids.length < 15) ids.push('number');
    else ids[ids.indexOf('crowd') >= 0 ? ids.indexOf('crowd') : ids.length - 1] = 'number';
  }
  const current = currentLayoutId(scene);
  if (!ids.includes(current)) {
    if (ids.length < 15) ids.push(current);
    else ids[ids.length - 1] = current;
  }
  const wanted = new Set(ids);
  return SCENE_LAYOUTS.filter((l) => wanted.has(l.id));
}

/** Scene-er current layout id — layoutName na thakle type/payload
 *  theke bujhe ney, jate picker-e checked/highlight sobsomoy thake
 *  ar strip/list label stale na hoy. */
export function currentLayoutId(scene: ResolvedScene): string {
  if (scene.layoutName && SCENE_LAYOUTS.some((l) => l.id === scene.layoutName)) return scene.layoutName;
  const pay = scene.payload || ({} as CutScene);
  switch (scene.type) {
    case 'chat': return pay.voice ? 'voice-message' : pay.twoWay ? 'two-way-chat' : pay.floating ? 'floating-message' : 'message';
    case 'compose': return 'write-send';
    case 'crowd': return pay.crowd === 'vanish' ? 'crowd-thins' : 'crowd';
    case 'network': return 'icon';
    case 'checks': return pay.rightWrong ? 'right-wrong' : 'tick-list';
    case 'steps': return pay.list ? 'list' : 'steps';
    case 'chart': return pay.lineChart ? (pay.direction === 'down' ? 'going-down' : 'going-up') : 'chart';
    case 'counter': return 'number';
    case 'toggle': return pay.beforeAfter ? 'before-after' : 'switch';
    default:
      if (scene.layout === 'mobile') return 'reels-screen';
      if (scene.layout === 'square-left') return 'side-text';
      if (pay.position === 'top') return 'text-top';
      if (pay.position === 'middle') return 'text-middle';
      if (pay.zoom) return 'zoom-in';
      return 'full-screen';
  }
}

const PLATFORM_NODE_ICON: Record<string, string> = {
  facebook: 'facebook', youtube: 'youtube', whatsapp: 'whatsapp', instagram: 'instagram',
  telegram: 'telegram', tiktok: 'tiktok', google: 'google',
  'ফেসবুক': 'facebook', 'ইউটিউব': 'youtube', 'টেলিগ্রাম': 'telegram', 'হোয়াটসঅ্যাপ': 'whatsapp',
};

/** Apply an Animation-tab layout to a scene (pure — returns new scene).
 *  Prottek layout-er content payload-e ready kore dey, jate click
 *  korlei preview-te clear visible change ashe (faint/khali na). */
export function applySceneLayout(scene: ResolvedScene, def: SceneLayoutDef): ResolvedScene {
  const payload: CutScene = { ...scene.payload, type: def.type, ...(def.patch || {}) };
  for (const flag of ['position', 'zoom', 'floating', 'voice', 'twoWay', 'list', 'beforeAfter', 'rightWrong', 'iconMode', 'lineChart'] as const) {
    if (!(def.patch as any)?.[flag]) delete payload[flag];
  }
  const lineText = scene.lines.flatMap((l) => l.words.map((w) => w.t)).join(' ');
  const spoken = scene.transcript || lineText;
  if (def.type === 'counter') {
    if (typeof payload.to !== 'number') {
      const n = bnNumber(spoken);
      payload.from = 0; payload.to = n !== null ? n : 100;
      if (n === null && !payload.suffix) payload.suffix = '%';
    }
    if (typeof payload.from !== 'number') payload.from = 0;
  }
  if (def.type === 'chat') {
    if (def.patch?.twoWay) {
      const words = spoken.split(/\s+/).filter(Boolean);
      const half = Math.max(1, Math.ceil(words.length / 2));
      payload.messages = [
        { text: words.slice(0, half).join(' ') || spoken || 'হ্যালো', side: 'left' },
        { text: words.slice(half).join(' ') || 'ঠিক আছে', side: 'right' },
      ];
    } else if (!payload.messages?.length) {
      payload.messages = [{ text: spoken || 'হ্যালো', side: 'left' }];
    }
  }
  if (def.type === 'compose' && !payload.text) payload.text = spoken;
  if (def.type === 'checks') {
    if (def.patch?.rightWrong) {
      const rows = (payload.rows || []).filter((r) => r.text);
      payload.rows = rows.length >= 2 ? rows
        : [{ text: rows[0]?.text || spoken || 'সঠিক উত্তর', ok: true }, { text: 'ভুল উত্তর', ok: false }];
    } else if (!payload.rows?.length) {
      payload.rows = [{ text: spoken || 'সঠিক', ok: !/ভুল/.test(spoken) }];
    }
  }
  if (def.type === 'steps' && !payload.count) {
    payload.count = Math.min(4, Math.max(2, scene.lines.length || 3));
  }
  if (def.type === 'toggle') {
    if (def.patch?.beforeAfter) { payload.off = payload.off || 'আগে'; payload.on = payload.on || 'এখন'; }
    else { payload.off = payload.off || 'বন্ধ'; payload.on = payload.on || 'চালু'; }
  }
  if (def.type === 'chart' && !payload.bars?.length) {
    const down = payload.direction === 'down';
    payload.bars = [
      { label: 'আগে', value: down ? 85 : 30 },
      { label: 'এখন', value: down ? 30 : 90 },
    ];
  }
  if (def.type === 'network' && !payload.nodes?.length) {
    const words = spoken.split(/\s+/).filter(Boolean);
    const picked = (words.filter((w) => w.length > 3).length ? words.filter((w) => w.length > 3) : words).slice(0, 4);
    payload.nodes = (picked.length ? picked : ['ATLAS']).map((label) => ({
      icon: PLATFORM_NODE_ICON[label.toLowerCase()] || 'star', label,
    }));
  }
  if (def.type === 'crowd' && !payload.crowd) payload.crowd = 'wave';
  payload.layoutName = def.id;
  return { ...scene, type: def.type, layout: def.layout, layoutName: def.id, payload };
}

/** remove[] word-mark pairs → source-time ranges to cut (false starts). */
export function removeRanges(
  script: CutScript, timed: TimedCutWord[], duration: number,
): { start: number; end: number }[] {
  return (script.remove || []).map(([a, b]) => ({
    start: markToSeconds(a, timed, duration),
    end: Math.max(markToSeconds(a, timed, duration), markToSeconds(b, timed, duration)),
  })).filter((r) => r.end > r.start);
}

/* ------------------------------------------------------------------ */
/* Android direct-app Send (chooser chara)                             */
/* ------------------------------------------------------------------ */

/** Model app package (AI Studio-r app nai — web fallback). */
export const PROVIDER_PACKAGES: Record<string, string> = {
  gemini: 'com.google.android.apps.bard',
  chatgpt: 'com.openai.chatgpt',
  claude: 'com.anthropic.claude',
};

/**
 * Targeted SEND intent: nirdishto package-ei jabe, share chooser
 * ashbe na. Prompt EXTRA_TEXT-e, app na thakle browser_fallback_url
 * (web version prompt shoho). Audio stream URI web theke deya jay
 * na (blob URI onno app porte pare na) — tai audio download kore
 * rakha hoy attach-er jonno, prompt clipboard-eo thake.
 */
export function androidSendIntent(pkg: string, prompt: string, fallbackUrl: string): string {
  return 'intent://send#Intent;action=android.intent.action.SEND;type=text/plain'
    + `;package=${pkg}`
    + `;S.android.intent.extra.TEXT=${encodeURIComponent(prompt)}`
    + `;S.browser_fallback_url=${encodeURIComponent(fallbackUrl)}`
    + ';end';
}

/** APK native bridge (window.AtlasNative) — thakle Send direct app-e
 *  audio attached + prompt lekha jabe, web limit nai. */
export interface AtlasNativeBridge {
  isNative?: () => boolean;
  appVersionCode?: () => number;
  sendToApp: (pkg: string, prompt: string, audioBase64: string,
              filename: string, mime: string) => boolean;
}

export function nativeBridge(win: unknown): AtlasNativeBridge | null {
  const b = (win as { AtlasNative?: AtlasNativeBridge } | null)?.AtlasNative;
  return b && typeof b.sendToApp === 'function' ? b : null;
}

/** Installed APK versionCode: bridge theke, na hole UA theke
 *  (purono APK UA "AtlasVideoEditorApp/1.0" = code 1). Browser-e 0. */
export function installedAppVersionCode(win: unknown, ua: string): number {
  const b = nativeBridge(win);
  if (b) {
    try {
      const code = b.appVersionCode?.();
      if (typeof code === 'number' && code > 0) return code;
    } catch { /* purono bridge */ }
  }
  // Bridge detect fail holeo UA diye purono APK chinbe — popup miss na.
  const m = /AtlasVideoEditorApp\/(\d+)\.(\d+)/.exec(ua || '');
  if (m) return Number(m[2]) + 1; // 1.0 -> 1, 1.1 -> 2, 1.2 -> 3
  return b ? 1 : 0;
}

/** Update popup dekhabe kina: APK-te latest boro hole, Pore bola
 *  version-er jonno chup. Browser-e (installed 0) kokhono na. */
export function shouldShowAppUpdate(installed: number, latest: number,
                                    dismissed: number): boolean {
  return installed > 0 && latest > installed && dismissed < latest;
}

/** Uint8Array → base64, boro file-eo stack overflow chara chunk-e. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 262143) { // 3-er multiple, padding majhe na
    const chunk = bytes.subarray(i, i + 262143);
    let s = '';
    for (let j = 0; j < chunk.length; j += 8192) {
      s += String.fromCharCode.apply(null, Array.from(chunk.subarray(j, j + 8192)));
    }
    out += btoa(s);
  }
  return out;
}

/** Fresh edit-er full steps (user 2026-12-31): Edit a video chaple
 *  ei 7 step upore dekhabe, current highlight. */
export const FRESH_EDIT_STEPS = [
  'Template choose', 'Video upload', 'Frame', 'Model Send',
  'JSON paste', 'Edit', 'MP4',
] as const;

export function freshEditStepIndex(s: {
  templateChosen: boolean; fileLoaded: boolean; step: number;
  sentToAi: boolean; hasScenes: boolean; exporting: boolean;
}): number {
  if (s.exporting) return 6;
  if (s.step >= 2 || s.hasScenes) return 5;
  if (s.step === 1) return s.sentToAi ? 4 : 3;
  if (s.fileLoaded) return 2;
  if (s.templateChosen) return 1;
  return 0;
}
