import type * as React from "react";

/**
 * Keyword highlight — orange + huge, with number detection.
 *
 * Auto-caption helper: given a subtitle / caption line, find the words that
 * deserve emphasis (explicit keywords, ALL-CAPS / CamelCase terms, quoted
 * terms, long content words) and every number in the line, then hand back
 * tokens the renderer can style. Highlighted tokens render ORANGE and HUGE
 * (see {@link keywordStyle}): the number / keyword pops far larger than the
 * surrounding caption text, CutMaster-style.
 *
 * Numbers are detected in Latin digits, Bengali digits (০-৯) and
 * Arabic-Indic digits, including decimals, thousands separators, percents,
 * fractions, ranges, ratios, times, and trailing units (mg, ml, %, °C,
 * মিনিট, …). English and Bengali number words ("five", "পাঁচ") count too.
 *
 * Pure functions only — no DOM, no state. Token offsets index into the
 * original string, and joining every token's `text` reproduces the input
 * exactly, so callers can render token-by-token without losing spacing
 * or punctuation.
 */

/** The locked highlight orange. */
export const KEYWORD_ORANGE = "#FF7A00";

/** Darker orange for shadows / outlines under the huge highlight. */
export const KEYWORD_ORANGE_DARK = "#B34D00";

/** How much larger a highlighted token renders than body caption text. */
export const KEYWORD_SCALE = 1.65;

/** Numbers pop even harder than keywords. */
export const NUMBER_SCALE = 1.9;

export type KeywordKind = "keyword" | "number" | "plain";

export interface KeywordToken {
  /** Exact slice of the input (joining all tokens reproduces the input). */
  text: string;
  kind: KeywordKind;
  /** Offset of `text` in the original string (inclusive). */
  start: number;
  /** Offset just past `text` in the original string (exclusive). */
  end: number;
  isKeyword: boolean;
  isNumber: boolean;
  /** Emphasis score for keywords (higher = stronger); 0 for plain text. */
  score: number;
  /** Parsed numeric value for number tokens, when one can be derived. */
  value?: number;
  /** Unit attached to a number token ("mg", "%", "°C", "মিনিট", …). */
  unit?: string;
}

export interface NumberMatch {
  text: string;
  start: number;
  end: number;
  /** Parsed value (first value for ranges / ratios / times). */
  value?: number;
  unit?: string;
}

export interface KeywordOptions {
  /** Explicit keywords to always highlight (matched whole-word). */
  keywords?: readonly string[];
  /** Max auto-detected keywords per line. Default 3. Explicit keywords and numbers are never capped. */
  maxKeywords?: number;
  /** Minimum word length for auto-detected keywords. Default 4. */
  minLength?: number;
  /** Detect and highlight numbers. Default true. */
  detectNumbers?: boolean;
  /** Case-sensitive explicit-keyword matching. Default false. */
  caseSensitive?: boolean;
  /** Extra words that must never be auto-highlighted. */
  extraStopwords?: readonly string[];
}

/* ------------------------------------------------------------------ */
/* Digits                                                              */
/* ------------------------------------------------------------------ */

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Bengali / Arabic-Indic digits to Latin digits; other chars pass through. */
export function toLatinDigits(text: string): string {
  return text.replace(/[০-৯٠-٩]/g, (ch) => {
    const bn = BENGALI_DIGITS.indexOf(ch);
    if (bn >= 0) return String(bn);
    return String(ARABIC_INDIC_DIGITS.indexOf(ch));
  });
}

const DIGIT = "[0-9০-৯٠-٩]";
const NUM_CORE = `${DIGIT}(?:[.,]${DIGIT}|${DIGIT})*`;

/** Units that glue onto a preceding number and highlight with it. */
const UNITS = [
  "%", "°C", "°F", "°",
  "mg/dL", "mmol/L", "g/dL", "mg", "mcg", "µg", "kg", "gm", "g",
  "ml", "mL", "L", "cc", "mmHg", "bpm", "IU", "units", "unit",
  "cm", "mm", "km", "m", "ft", "in", "inch", "inches",
  "sec", "secs", "second", "seconds", "min", "mins", "minute", "minutes",
  "hr", "hrs", "hour", "hours", "day", "days", "week", "weeks",
  "month", "months", "year", "years", "times", "x",
  "টাকা", "tk", "BDT", "lakh", "crore", "million", "billion", "thousand",
  "লক্ষ", "কোটি", "হাজার", "শতাংশ", "মিনিট", "সেকেন্ড", "ঘণ্টা",
  "দিন", "সপ্তাহ", "মাস", "বছর", "বার", "টি", "টা", "জন", "মার্ক", "নম্বর",
].sort((a, b) => b.length - a.length);

const UNIT_ALT = UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

/**
 * One number, optionally a range (5-10), ratio (3:1), time (10:30),
 * fraction (1/2), percent, signed, with an attached unit. The unit may be
 * glued ("500mg") or spaced ("500 mg") — but a spaced unit only glues when
 * it is a real unit word, so "5 students" highlights just "5".
 */
const NUMBER_RE = new RegExp(
  [
    // fraction / ratio / time / range of two cores
    `[+-]?${NUM_CORE}\\s*[/:]\\s*${NUM_CORE}(?:\\s*(?:${UNIT_ALT}))?`,
    `[+-]?${NUM_CORE}\\s*[-–—]\\s*${NUM_CORE}(?:\\s*(?:${UNIT_ALT}))?`,
    // plain / decimal / percent / unit
    `[+-]?${NUM_CORE}(?:\\s*(?:${UNIT_ALT}))?`,
  ].join("|"),
  "g",
);

/** English + Bengali number words, detected as numbers too. */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
  million: 1_000_000, billion: 1_000_000_000, dozen: 12, half: 0.5,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
  "শূন্য": 0, "এক": 1, "দুই": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6,
  "সাত": 7, "আট": 8, "নয়": 9, "দশ": 10, "এগারো": 11, "বারো": 12,
  "তেরো": 13, "চৌদ্দ": 14, "পনেরো": 15, "ষোলো": 16, "সতেরো": 17,
  "আঠারো": 18, "ঊনিশ": 19, "বিশ": 20, "ত্রিশ": 30, "চল্লিশ": 40,
  "পঞ্চাশ": 50, "ষাট": 60, "সত্তর": 70, "আশি": 80, "নব্বই": 90,
  "শত": 100, "হাজার": 1000, "লক্ষ": 100_000, "কোটি": 10_000_000,
  "প্রথম": 1, "দ্বিতীয়": 2, "তৃতীয়": 3, "অর্ধেক": 0.5,
};

const MULTIPLIERS: Readonly<Record<string, number>> = {
  thousand: 1_000, হাজার: 1_000, lakh: 100_000, লক্ষ: 100_000,
  million: 1_000_000, crore: 10_000_000, কোটি: 10_000_000,
  billion: 1_000_000_000,
};

/** Parse the numeric value out of a matched number string, if possible. */
export function parseNumberValue(text: string): number | undefined {
  const latin = toLatinDigits(text).trim().toLowerCase();
  const word = NUMBER_WORDS[latin];
  if (word !== undefined) return word;
  const m = latin.match(/[+-]?\d[\d,]*(?:\.\d+)?/);
  if (!m) return undefined;
  let value = Number(m[0].replace(/,/g, ""));
  if (!Number.isFinite(value)) return undefined;
  // Fraction a/b (but not a unit like mg/dL — both sides must be digits).
  const frac = latin.match(/^([+-]?[\d,]+(?:\.\d+)?)\s*\/\s*([\d,]+(?:\.\d+)?)$/);
  if (frac) {
    const denom = Number(frac[2].replace(/,/g, ""));
    if (denom !== 0) value = Number(frac[1].replace(/,/g, "")) / denom;
  }
  for (const [name, mult] of Object.entries(MULTIPLIERS)) {
    if (latin.includes(name)) { value *= mult; break; }
  }
  return value;
}

function splitUnit(text: string): string | undefined {
  const trimmed = text.trim();
  for (const unit of UNITS) {
    if (trimmed.length > unit.length && trimmed.toLowerCase().endsWith(unit.toLowerCase())) {
      const before = trimmed.slice(0, trimmed.length - unit.length).trimEnd();
      if (/[0-9০-৯٠-٩]$/.test(before)) return unit;
    }
  }
  return undefined;
}

/** True when the whole string is a number (digits, percent, unit, number word…). */
export function isNumberToken(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (NUMBER_WORDS[t.toLowerCase()] !== undefined) return true;
  const re = new RegExp(`^(?:${NUMBER_RE.source})$`);
  return re.test(t);
}

/** Find every number in `text`, with offsets, parsed value and unit. */
export function detectNumbers(text: string): NumberMatch[] {
  if (!text) return [];
  const out: NumberMatch[] = [];
  const claimed: Array<[number, number]> = [];

  NUMBER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NUMBER_RE.exec(text)) !== null) {
    if (!m[0]) { NUMBER_RE.lastIndex += 1; continue; }
    // A spaced unit must end at a word edge ("5 min" ok, "5 minutesx" no),
    // and a bare trailing unit letter must not eat the next word ("5x" ok
    // only when x is not starting a word like "xylophone").
    let end = m.index + m[0].length;
    const next = text[end];
    if (next && /[\p{L}\p{M}]/u.test(next)) {
      // Trim back to the last digit / % / ° so the word stays plain text.
      const trimmed = m[0].replace(/\s*[^\d০-৯٠-٩%°]+$/u, "");
      if (!trimmed) continue;
      end = m.index + trimmed.length;
    }
    const slice = text.slice(m.index, end);
    out.push({
      text: slice, start: m.index, end,
      value: parseNumberValue(slice), unit: splitUnit(slice),
    });
    claimed.push([m.index, end]);
    NUMBER_RE.lastIndex = end;
  }

  // Number words not already covered by a digit match.
  for (const w of text.matchAll(/[\p{L}\p{M}]+/gu)) {
    const value = NUMBER_WORDS[w[0].toLowerCase()];
    if (value === undefined) continue;
    const start = w.index ?? 0;
    const end = start + w[0].length;
    if (claimed.some(([s, e]) => start < e && end > s)) continue;
    // "one" / "এক" are often pronouns, not quantities — only count them
    // when a unit or another number word follows.
    if (value === 1) {
      const after = text.slice(end).trimStart().split(/\s+/)[0]?.toLowerCase() ?? "";
      const afterClean = after.replace(/[^\p{L}\p{M}%°]/gu, "");
      if (!UNITS.some((u) => u.toLowerCase() === afterClean) &&
          NUMBER_WORDS[afterClean] === undefined) continue;
    }
    out.push({ text: w[0], start, end, value });
  }

  return out.sort((a, b) => a.start - b.start);
}

/* ------------------------------------------------------------------ */
/* Keywords                                                            */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  // English function words
  "the", "a", "an", "and", "or", "but", "if", "then", "else", "when",
  "while", "of", "at", "by", "for", "with", "about", "into", "through",
  "after", "over", "between", "out", "against", "during", "without",
  "before", "under", "around", "among", "is", "are", "was", "were", "be",
  "been", "being", "have", "has", "had", "do", "does", "did", "will",
  "would", "shall", "should", "can", "could", "may", "might", "must",
  "this", "that", "these", "those", "it", "its", "you", "your", "we",
  "our", "they", "their", "he", "she", "his", "her", "not", "no", "yes",
  "so", "very", "just", "also", "than", "too", "more", "most", "much",
  "many", "how", "what", "why", "which", "who", "whom", "there", "here",
  "all", "any", "each", "every", "both", "few", "own", "same", "only",
  "now", "get", "got", "make", "made", "like", "know", "take", "see",
  // Bengali function words
  "এবং", "বা", "কিন্তু", "যদি", "তাহলে", "যখন", "তখন", "এর", "তে",
  "থেকে", "জন্য", "সাথে", "দিয়ে", "হয়", "হবে", "হচ্ছে", "ছিল", "আছে",
  "নেই", "না", "কি", "কী", "কেন", "কীভাবে", "কোন", "কোনটি", "এই",
  "সেই", "ওই", "যে", "যা", "তার", "তাদের", "আমার", "আমাদের", "তোমার",
  "তুমি", "আমি", "আমরা", "সে", "তারা", "খুব", "আরো", "আরও", "সব",
  "প্রতি", "মধ্যে", "উপর", "নিচে", "করে", "করতে", "করা", "হয়ে",
  "পারে", "পারবে", "চাই", "দরকার", "মানে", "অর্থাৎ", "যেমন", "তেমন",
]);

/** Emphasis words that always deserve the orange pop. */
const EMPHASIS = new Set([
  "important", "warning", "danger", "never", "always", "must", "free",
  "secret", "trick", "note", "remember", "careful", "wrong", "correct",
  "গুরুত্বপূর্ণ", "সাবধান", "কখনো", "সবসময়", "অবশ্যই", "ফ্রি", "মনে",
  "ভুল", "সঠিক", "খেয়াল", "জরুরি",
]);

interface WordSpan { text: string; start: number; end: number }

function wordSpans(text: string): WordSpan[] {
  const out: WordSpan[] = [];
  for (const w of text.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)) {
    const start = w.index ?? 0;
    out.push({ text: w[0], start, end: start + w[0].length });
  }
  return out;
}

function scoreWord(
  word: string,
  opts: Required<Pick<KeywordOptions, "minLength" | "caseSensitive">> & KeywordOptions,
  quoted: boolean,
): number {
  const lower = word.toLowerCase();
  if (opts.keywords?.some((k) =>
    opts.caseSensitive ? k === word : k.toLowerCase() === lower)) return 100;
  if (STOPWORDS.has(lower)) return 0;
  if (opts.extraStopwords?.some((s) => s.toLowerCase() === lower)) return 0;
  if (NUMBER_WORDS[lower] !== undefined) return 0; // numbers handled separately

  let score = 0;
  if (EMPHASIS.has(lower)) score += 60;
  if (quoted) score += 50;
  const letters = word.replace(/[^\p{L}]/gu, "");
  if (letters.length >= 2 && letters === letters.toUpperCase() &&
      letters !== letters.toLowerCase()) score += 45; // ALL CAPS / acronym
  else if (/^\p{Lu}/u.test(word) && /\p{Lu}/u.test(word.slice(1))) score += 30; // CamelCase
  else if (/^\p{Lu}/u.test(word)) score += 12; // Capitalised term
  if (word.length >= opts.minLength) score += Math.min(24, (word.length - opts.minLength + 1) * 4);
  else if (score === 0) return 0;
  // Medical / technical suffixes read as keywords in ATLAS captions.
  if (/(itis|osis|emia|pathy|ology|ectomy|tomy|scopy|gram|genesis|lysis)$/i.test(word)) score += 20;
  return score;
}

/** The auto-detected keyword strings in `text`, strongest first. */
export function detectKeywords(text: string, options: KeywordOptions = {}): string[] {
  return tokenizeKeywords(text, options)
    .filter((t) => t.isKeyword)
    .sort((a, b) => b.score - a.score)
    .map((t) => t.text);
}

/**
 * Split `text` into plain / keyword / number tokens covering the whole
 * string. Numbers always highlight (unless disabled); explicit keywords
 * always highlight; auto keywords are capped at `maxKeywords` per line,
 * strongest first, so the caption never turns fully orange.
 */
export function tokenizeKeywords(text: string, options: KeywordOptions = {}): KeywordToken[] {
  if (!text) return [];
  const maxKeywords = options.maxKeywords ?? 3;
  const minLength = options.minLength ?? 4;
  const caseSensitive = options.caseSensitive ?? false;

  const marks = new Map<number, KeywordToken>(); // keyed by start offset

  if (options.detectNumbers !== false) {
    for (const n of detectNumbers(text)) {
      marks.set(n.start, {
        text: n.text, kind: "number", start: n.start, end: n.end,
        isKeyword: false, isNumber: true, score: 90,
        value: n.value, unit: n.unit,
      });
    }
  }

  const overlapsNumber = (s: number, e: number) =>
    [...marks.values()].some((t) => s < t.end && e > t.start);

  // Multi-word explicit keywords first ("blood pressure").
  const phrases = (options.keywords ?? []).filter((k) => /\s/.test(k.trim()));
  for (const phrase of phrases) {
    const hay = caseSensitive ? text : text.toLowerCase();
    const needle = caseSensitive ? phrase.trim() : phrase.trim().toLowerCase();
    let at = hay.indexOf(needle);
    while (at >= 0) {
      const end = at + needle.length;
      if (!overlapsNumber(at, end)) {
        marks.set(at, {
          text: text.slice(at, end), kind: "keyword", start: at, end,
          isKeyword: true, isNumber: false, score: 100,
        });
      }
      at = hay.indexOf(needle, at + 1);
    }
  }

  const quotedRanges: Array<[number, number]> = [];
  for (const q of text.matchAll(/["“”'‘’]([^"“”'‘’]{2,})["“”'‘’]/g)) {
    const start = (q.index ?? 0) + 1;
    quotedRanges.push([start, start + q[1].length]);
  }

  const candidates = wordSpans(text)
    .filter((w) => !overlapsNumber(w.start, w.end))
    .map((w) => ({
      ...w,
      score: scoreWord(
        w.text,
        { ...options, minLength, caseSensitive },
        quotedRanges.some(([s, e]) => w.start >= s && w.end <= e),
      ),
    }))
    .filter((w) => w.score > 0)
    .sort((a, b) => b.score - a.score || a.start - b.start);

  let autoUsed = 0;
  const seen = new Set<string>();
  for (const c of candidates) {
    const explicit = c.score >= 100;
    const key = c.text.toLowerCase();
    if (!explicit) {
      if (autoUsed >= maxKeywords) continue;
      if (seen.has(key)) continue; // highlight a repeated word once
    }
    seen.add(key);
    if (!explicit) autoUsed += 1;
    marks.set(c.start, {
      text: c.text, kind: "keyword", start: c.start, end: c.end,
      isKeyword: true, isNumber: false, score: c.score,
    });
  }

  // Assemble full-coverage tokens in order.
  const sorted = [...marks.values()].sort((a, b) => a.start - b.start);
  const tokens: KeywordToken[] = [];
  let cursor = 0;
  for (const mark of sorted) {
    if (mark.start < cursor) continue; // defensive: never double-cover
    if (mark.start > cursor) {
      tokens.push({
        text: text.slice(cursor, mark.start), kind: "plain",
        start: cursor, end: mark.start,
        isKeyword: false, isNumber: false, score: 0,
      });
    }
    tokens.push(mark);
    cursor = mark.end;
  }
  if (cursor < text.length) {
    tokens.push({
      text: text.slice(cursor), kind: "plain",
      start: cursor, end: text.length,
      isKeyword: false, isNumber: false, score: 0,
    });
  }
  return tokens;
}

/** Alias matching the auto-highlight naming used by caption renderers. */
export const highlightKeywords = tokenizeKeywords;

/* ------------------------------------------------------------------ */
/* Styling — orange, huge                                              */
/* ------------------------------------------------------------------ */

/**
 * Inline style for a token. Keywords render orange at {@link KEYWORD_SCALE}×,
 * numbers orange at {@link NUMBER_SCALE}× — huge next to body caption text.
 * Pass `progress` (0..1) for a pop-in: the token scales from 0.6× of its
 * huge size with a slight overshoot, settling at full size. Plain tokens
 * get an empty style so callers can spread unconditionally.
 */
export function keywordStyle(
  token: KeywordToken | KeywordKind,
  progress = 1,
): React.CSSProperties {
  const kind = typeof token === "string" ? token : token.kind;
  if (kind === "plain") return {};
  const scale = kind === "number" ? NUMBER_SCALE : KEYWORD_SCALE;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 1;
  // easeOutBack overshoot on the way to full huge size.
  const u = p - 1;
  const eased = p >= 1 ? 1 : 1 + 2.70158 * u * u * u + 1.70158 * u * u;
  const current = scale * (0.6 + 0.4 * eased);
  return {
    display: "inline-block",
    color: KEYWORD_ORANGE,
    fontSize: `${Math.round(current * 1000) / 1000}em`,
    fontWeight: 900,
    lineHeight: 1,
    letterSpacing: kind === "number" ? "0.01em" : undefined,
    textShadow: `0 2px 0 ${KEYWORD_ORANGE_DARK}, 0 4px 14px rgba(255,122,0,0.45)`,
    transformOrigin: "center bottom",
    verticalAlign: "baseline",
    willChange: p > 0 && p < 1 ? "font-size" : undefined,
  };
}

/** CSS class hook mirroring {@link keywordStyle} for stylesheet-driven renderers. */
export function keywordClassName(token: KeywordToken | KeywordKind): string {
  const kind = typeof token === "string" ? token : token.kind;
  if (kind === "number") return "kw-highlight kw-number";
  if (kind === "keyword") return "kw-highlight kw-keyword";
  return "";
}

/** Stylesheet text for `.kw-highlight` (orange + huge), if a renderer wants CSS instead of inline styles. */
export const KEYWORD_CSS = `
.kw-highlight{color:${KEYWORD_ORANGE};font-weight:900;line-height:1;display:inline-block;vertical-align:baseline;text-shadow:0 2px 0 ${KEYWORD_ORANGE_DARK},0 4px 14px rgba(255,122,0,.45)}
.kw-keyword{font-size:${KEYWORD_SCALE}em}
.kw-number{font-size:${NUMBER_SCALE}em;letter-spacing:.01em}
`.trim();
