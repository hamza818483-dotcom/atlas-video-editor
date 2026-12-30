/**
 * dataScenes — chart / number / steps / ticket data extraction (Module 15/22).
 *
 * Pure, dependency-free extraction of structured "data scene" payloads from a
 * single spoken/subtitle line (Bangla, English, or mixed). Shapes mirror the
 * existing manual builders so an auto pipeline can feed them directly:
 *   - chart  -> cutmaster/ChartTicket.tsx  (title, unit, orientation, bars[])
 *   - ticket -> cutmaster/ChartTicket.tsx  (eventName, venue, date, time,
 *              seat, code, badge, currency, price, oldPrice, perks)
 *   - number -> cutmaster/SceneTypes.tsx   "number" scene (stat counts up)
 *   - steps  -> cutmaster/SceneTypes.tsx   "steps" scene (numbered reveal)
 *
 * Rules: never invent data. Every field is copied or computed from the text;
 * absent fields stay undefined. Bangla digits (০-৯) are understood everywhere
 * and `raw`/`sourceText` always preserve the original wording.
 */

export type DataSceneKind = "chart" | "number" | "steps" | "ticket";

/* ---------------------------------- types --------------------------------- */

export interface ChartBar {
  label: string;
  value: number;
  /** Original value text as written, e.g. "৯২%" or "1,250". */
  raw: string;
}

export interface ChartData {
  kind: "chart";
  title?: string;
  /** Shared suffix of every bar, e.g. "%", "marks", "নম্বর". */
  unit?: string;
  orientation: "vertical" | "horizontal";
  bars: ChartBar[];
  total: number;
  maxValue: number;
  /** Index of the largest bar (the one a renderer would highlight). */
  highlightIndex: number;
  confidence: number;
  sourceText: string;
}

export interface NumberData {
  kind: "number";
  /** Scaled numeric value, e.g. "৫০ হাজার" -> 50000, "42%" -> 42. */
  value: number;
  /** Display form with lakh-style grouping, e.g. "50,000", "42%". */
  display: string;
  /** Original token as written, e.g. "৫০ হাজার", "৳4,999". */
  raw: string;
  prefix?: string;
  suffix?: string;
  unit?: string;
  currency?: string;
  isPercent: boolean;
  /** Short surrounding clause with the number removed, for the caption. */
  label?: string;
  confidence: number;
  sourceText: string;
}

export interface StepItem {
  index: number;
  text: string;
}

export interface StepsData {
  kind: "steps";
  title?: string;
  steps: StepItem[];
  /** How the sequence was signalled in the text. */
  signal: "numbered" | "ordinal" | "arrow";
  confidence: number;
  sourceText: string;
}

export interface TicketData {
  kind: "ticket";
  /** "ticket" stub vs "price" card, matching ChartTicket's TicketStyle. */
  style: "ticket" | "price";
  eventName?: string;
  venue?: string;
  date?: string;
  time?: string;
  seat?: string;
  code?: string;
  badge?: string;
  currency?: string;
  price?: number;
  oldPrice?: number;
  discountPercent?: number;
  perks: string[];
  confidence: number;
  sourceText: string;
}

export type DataScene = ChartData | NumberData | StepsData | TicketData;

export interface ExtractOptions {
  /** Restrict extraction to these kinds. Default: all four. */
  kinds?: DataSceneKind[];
  /** Drop candidates below this confidence (0-1). Default: 0.5. */
  minConfidence?: number;
}

export interface NumberToken {
  value: number;
  raw: string;
  start: number;
  end: number;
  isPercent: boolean;
  currency?: string;
  multiplierWord?: string;
}

/* ------------------------------- primitives ------------------------------- */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Bangla/Arabic-Indic digits -> ASCII. Length-preserving, so indexes hold. */
export function normalizeDigits(text: string): string {
  return text.replace(/[০-৯٠-٩]/g, (ch) => {
    const bn = BN_DIGITS.indexOf(ch);
    return String(bn >= 0 ? bn : AR_DIGITS.indexOf(ch));
  });
}

// No \b here: Bangla letters are not \w, so \b never fires after them.
const MULTIPLIERS: Array<[RegExp, number]> = [
  [/^(?:কোটি|crore)(?=$|[\s,;।])/i, 1e7],
  [/^(?:লাখ|লক্ষ|lakh|lac)(?=$|[\s,;।])/i, 1e5],
  [/^(?:হাজার|thousand|k)(?=$|[\s,;।])/i, 1e3],
  [/^(?:মিলিয়ন|million|m)(?=$|[\s,;।])/i, 1e6],
  [/^(?:বিলিয়ন|billion|b)(?=$|[\s,;।])/i, 1e9],
];

const CURRENCY_RE = /(৳|টাকা|tk\.?|bdt|\$|usd|₹|rs\.?)/i;

function currencyOf(raw: string): string | undefined {
  const m = raw.match(CURRENCY_RE);
  if (!m) return undefined;
  const c = m[1].toLowerCase();
  if (c === "টাকা" || c.startsWith("tk") || c === "bdt") return "৳";
  if (c === "usd") return "$";
  if (c.startsWith("rs")) return "₹";
  return m[1];
}

/** Lakh-style grouping, same as ChartTicket's money(). */
export function formatValue(value: number, isPercent = false): string {
  if (!Number.isFinite(value)) return "0";
  const body = Number.isInteger(value)
    ? value.toLocaleString("en-IN")
    : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return isPercent ? `${body}%` : body;
}

const NUM_RE =
  /(?<![\d.,])[-+]?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?(?![\d]|\.\d)/g;

/** Every number token in the text, with percent/currency/multiplier context. */
export function extractNumbers(text: string): NumberToken[] {
  const norm = normalizeDigits(text);
  const tokens: NumberToken[] = [];
  for (const m of norm.matchAll(NUM_RE)) {
    const start = m.index ?? 0;
    let end = start + m[0].length;
    let value = Number(m[0].replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;

    const after = norm.slice(end, end + 24);
    const pct = after.match(/^\s*(%|শতাংশ|percent\b)/i);
    const isPercent = Boolean(pct);
    if (pct) end += pct[0].length;

    let multiplierWord: string | undefined;
    if (!isPercent) {
      const tail = norm.slice(end).replace(/^\s+/, "");
      for (const [re, factor] of MULTIPLIERS) {
        const hit = tail.match(re);
        if (hit) {
          // Single letters (k/m/b) only count when glued to the number.
          if (hit[0].length === 1 && /^\s/.test(norm.slice(end))) continue;
          value *= factor;
          multiplierWord = hit[0];
          end = norm.length - tail.length + hit[0].length;
          break;
        }
      }
    }

    // Currency only when adjacent, so "1,250 টাকা, 38%" doesn't tag the 38%.
    const before = norm.slice(Math.max(0, start - 8), start);
    const afterCur = norm.slice(end, end + 8);
    const currency = /(?:৳|\$|₹|tk\.?|bdt|টাকা)\s*$/i.test(before)
      ? currencyOf(before)
      : /^\s*(?:৳|টাকা|tk\.?|bdt|\$|₹)/i.test(afterCur)
        ? currencyOf(afterCur)
        : undefined;
    tokens.push({
      value,
      raw: text.slice(start, end).trim(),
      start,
      end,
      isPercent,
      currency,
      multiplierWord,
    });
  }
  return tokens;
}

function cleanLabel(s: string): string {
  return s
    .replace(/^[\s:：=,;।\-–—•·|+]+|[\s:：=,;।\-–—•·|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}

/* ---------------------------------- chart --------------------------------- */

const MAX_BARS = 8; // same cap as ChartTicket
const UNIT_WORDS =
  "%|শতাংশ|marks?|নম্বর|points?|পয়েন্ট|টাকা|tk|৳|students?|শিক্ষার্থী|জন|days?|দিন|hours?|ঘণ্টা";

function parseBarSegment(seg: string): { bar: ChartBar; unit?: string } | null {
  const norm = normalizeDigits(seg).replace(/\u0001/g, ",");
  const num = "(?<![\\d.,])[-+]?(?:\\d{1,3}(?:,\\d{2,3})+|\\d+)(?:\\.\\d+)?";
  // "Label: 92%" / "Label 92" / "Label = 92 marks"
  let m = norm.match(
    new RegExp(`^(.{1,48}?)[\\s:：=\\-–—]*(${num})\\s*(${UNIT_WORDS})?\\s*$`, "i"),
  );
  let label: string, rawNum: string, unit: string | undefined;
  if (m) {
    [, label, rawNum, unit] = m;
  } else {
    // "92% Biology" / "92 marks in Biology"
    m = norm.match(
      new RegExp(
        `^(${num})\\s*(${UNIT_WORDS})?\\s+(?:in\\s+|of\\s+)?(.{1,48})$`,
        "i",
      ),
    );
    if (!m) return null;
    [, rawNum, unit, label] = m;
  }
  label = cleanLabel(label);
  // Reject sentence fragments: too long, verb-heavy, or a bare step marker.
  if (!label || label.length > 40 || label.split(/\s+/).length > 5) return null;
  if (/^(step|ধাপ|part|অধ্যায়|chapter)$/i.test(label)) return null;
  const value = Number(rawNum.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const raw = seg.slice(seg.search(/[\d০-৯]/)).trim();
  return { bar: { label, value, raw }, unit: unit?.toLowerCase() };
}

/**
 * Chart from 2+ label/value pairs:
 * "Biology 92, Chemistry 78, Physics 64" · "জীববিজ্ঞান: ৯২, রসায়ন: ৭৮"
 * Optional title before the first colon/newline: "Marks: Biology 92, ..."
 */
export function extractChart(text: string): ChartData | null {
  // Protect thousands commas, then split into candidate segments.
  const guarded = text.replace(/([\d০-৯]),([\d০-৯])/g, "$1\u0001$2");
  const segments = guarded
    .split(/[\n;।]+|,(?!\u0001)/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length < 2) return null;

  const bars: ChartBar[] = [];
  const units = new Set<string>();
  let title: string | undefined;
  let parsed = 0;

  segments.forEach((seg, i) => {
    // "Title: Label 92" — peel a leading title off the first segment.
    let body = seg;
    if (i === 0) {
      const colon = seg.match(/^([^:：]{2,48})[:：]\s*(.+)$/);
      if (colon && parseBarSegment(colon[2])) {
        title = cleanLabel(colon[1]);
        body = colon[2];
      }
    }
    const hit = parseBarSegment(body);
    if (hit) {
      parsed += 1;
      if (bars.length < MAX_BARS && !bars.some((b) => b.label === hit.bar.label)) {
        bars.push(hit.bar);
        if (hit.unit) units.add(hit.unit);
      }
    } else if (i === 0 && !title && seg.length <= 48 && !/[\d০-৯]/.test(seg)) {
      title = cleanLabel(seg);
    }
  });

  if (bars.length < 2) return null;
  // Most segments must be bars, otherwise this is prose that happens to
  // contain two numbers, not a chart.
  if (parsed / segments.length < 0.6) return null;

  const values = bars.map((b) => b.value);
  const maxValue = Math.max(...values.map(Math.abs), 1);
  const unit = units.size === 1 ? [...units][0] : undefined;
  const longLabels = bars.some((b) => b.label.length > 14);
  return {
    kind: "chart",
    title,
    unit: unit === "শতাংশ" ? "%" : unit,
    orientation: longLabels || bars.length > 5 ? "horizontal" : "vertical",
    bars,
    total: values.reduce((s, v) => s + v, 0),
    maxValue,
    highlightIndex: values.indexOf(Math.max(...values)),
    confidence: clamp01(0.65 + 0.08 * Math.min(bars.length, 4) + (title ? 0.05 : 0)),
    sourceText: text.trim(),
  };
}

/* --------------------------------- number --------------------------------- */

const EMPHASIS_RE =
  /(মাত্র|only|just|মোট|total|সর্বমোট|প্রায়|nearly|almost|over|more than|বেশি|কমপক্ষে|at least|up to|পর্যন্ত)/i;

/** One hero stat: "42% শিক্ষার্থী...", "মাত্র ৫০০ টাকা", "10,000+ students". */
export function extractNumber(text: string): NumberData | null {
  const tokens = extractNumbers(text).filter((t) => {
    // Bare years and tiny counts are not hero stats on their own.
    if (!t.isPercent && !t.currency && !t.multiplierWord) {
      if (t.value >= 1900 && t.value <= 2100 && Number.isInteger(t.value)) return false;
      if (Math.abs(t.value) < 10) return false;
    }
    return true;
  });
  if (!tokens.length) return null;

  const score = (t: NumberToken): number => {
    let s = 0.45;
    if (t.isPercent) s += 0.3;
    if (t.multiplierWord) s += 0.2;
    if (t.currency) s += 0.15;
    if (Math.abs(t.value) >= 1000) s += 0.15;
    else if (Math.abs(t.value) >= 100) s += 0.08;
    const around = text.slice(Math.max(0, t.start - 30), t.end + 30);
    if (EMPHASIS_RE.test(around)) s += 0.12;
    if (/\+/.test(text.slice(t.end, t.end + 2))) s += 0.08;
    return s;
  };
  const best = [...tokens].sort((a, b) => score(b) - score(a))[0];
  const confidence = clamp01(score(best));
  if (confidence < 0.5) return null;

  const plus = /^\s*\+/.test(text.slice(best.end, best.end + 3));
  const label = cleanLabel(
    `${text.slice(0, best.start)} ${text.slice(best.end)}`.replace(/\s+/g, " "),
  );
  return {
    kind: "number",
    value: best.value,
    display: formatValue(best.value, best.isPercent) + (plus ? "+" : ""),
    raw: best.raw,
    prefix: best.currency && text.slice(Math.max(0, best.start - 8), best.start).includes(best.currency)
      ? best.currency
      : undefined,
    suffix: plus ? "+" : best.isPercent ? "%" : undefined,
    unit: best.multiplierWord,
    currency: best.currency,
    isPercent: best.isPercent,
    label: label && label.length <= 70 ? label : undefined,
    confidence,
    sourceText: text.trim(),
  };
}

/* ---------------------------------- steps --------------------------------- */

const MAX_STEPS = 6;
const ORDINALS: Array<[RegExp, number]> = [
  [/^(?:প্রথমে|প্রথমত|first(?:ly)?)(?=$|[\s,;।])/i, 1],
  [/^(?:দ্বিতীয়ত|তারপর|এরপর|second(?:ly)?|then|next)(?=$|[\s,;।])/i, 2],
  [/^(?:তৃতীয়ত|third(?:ly)?)(?=$|[\s,;।])/i, 3],
  [/^(?:চতুর্থত|fourth(?:ly)?)(?=$|[\s,;।])/i, 4],
  [/^(?:পঞ্চমত|fifth(?:ly)?)(?=$|[\s,;।])/i, 5],
  [/^(?:শেষে|সবশেষে|finally|lastly)(?=$|[\s,;।])/i, 6],
];

function toSteps(
  texts: string[],
  signal: StepsData["signal"],
  title: string | undefined,
  confidence: number,
  sourceText: string,
): StepsData | null {
  const steps = texts
    .map((t) => cleanLabel(t))
    .filter((t) => t.length >= 2)
    .slice(0, MAX_STEPS)
    .map((text, i) => ({ index: i + 1, text }));
  if (steps.length < 2) return null;
  return { kind: "steps", title, steps, signal, confidence, sourceText };
}

/**
 * Steps from "1. ... 2. ... 3. ...", "ধাপ ১: ... ধাপ ২: ...",
 * "প্রথমে..., তারপর..., শেষে...", or "A → B → C".
 */
export function extractSteps(text: string): StepsData | null {
  const source = text.trim();
  const norm = normalizeDigits(source);

  // Numbered markers. Sequence must start at 1 and increase.
  const markerRe =
    /(?:^|[\s;।])(?:step|ধাপ|part)?\s*(\d{1,2})\s*[.):\-–—]\s+/gi;
  const marks = [...norm.matchAll(markerRe)];
  if (marks.length >= 2 && Number(marks[0][1]) === 1) {
    const nums = marks.map((m) => Number(m[1]));
    const increasing = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    if (increasing) {
      const firstAt = marks[0].index ?? 0;
      const titleRaw = cleanLabel(source.slice(0, firstAt).replace(/[:：]$/, ""));
      const texts = marks.map((m, i) => {
        const from = (m.index ?? 0) + m[0].length;
        const to = i + 1 < marks.length ? marks[i + 1].index ?? norm.length : norm.length;
        return source.slice(from, to);
      });
      const hit = toSteps(
        texts, "numbered",
        titleRaw && titleRaw.length <= 48 ? titleRaw : undefined,
        0.95, source,
      );
      if (hit) return hit;
    }
  }

  // Ordinal sequence split on commas / দাঁড়ি / semicolons.
  const parts = source.split(/[,;।\n]+/).map((p) => p.trim()).filter(Boolean);
  const ordinalParts = parts
    .map((p) => {
      const hit = ORDINALS.find(([re]) => re.test(normalizeDigits(p)));
      return hit ? { order: hit[1], text: p.replace(/^\S+\s*/, "") } : null;
    })
    .filter((p): p is { order: number; text: string } => Boolean(p));
  if (
    ordinalParts.length >= 2 &&
    ordinalParts[0].order === 1 &&
    ordinalParts.every((p, i) => i === 0 || p.order > ordinalParts[i - 1].order)
  ) {
    const hit = toSteps(ordinalParts.map((p) => p.text), "ordinal", undefined, 0.85, source);
    if (hit) return hit;
  }

  // Arrow chain: "Register → Pay → Start class".
  if (/→|->|=>/.test(source)) {
    const chain = source.split(/\s*(?:→|->|=>)\s*/).filter(Boolean);
    if (chain.length >= 3 && chain.every((c) => c.length <= 60)) {
      const hit = toSteps(chain, "arrow", undefined, 0.78, source);
      if (hit) return hit;
    }
  }
  return null;
}

/* --------------------------------- ticket --------------------------------- */

const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর";
const TICKET_WORDS =
  /(ticket|টিকিট|batch|ব্যাচ|course|কোর্স|class|ক্লাস|admission|ভর্তি|enroll|seat|আসন|offer|অফার|discount|ছাড়)/i;

/**
 * Ticket / price card from an offer line:
 * "ATLAS Medical Batch — ৳4,999 (was ৳7,999, 38% off) · 01 Jan 2027 7:00 PM · Batch A · code ATLAS-2027"
 * Needs a price plus a ticket signal, or a ticket keyword plus date/seat/code,
 * so a lone price stays a number scene instead.
 */
export function extractTicket(text: string): TicketData | null {
  const source = text.trim();
  const norm = normalizeDigits(source);
  const tokens = extractNumbers(source).filter((t) => !t.isPercent);
  const priced = tokens.filter((t) => t.currency);

  let price: number | undefined;
  let oldPrice: number | undefined;
  let currency: string | undefined;
  for (const t of priced) {
    const before = norm.slice(Math.max(0, t.start - 22), t.start).toLowerCase();
    const isOld = /(was|আগে|regular|মূল্য ছিল|~~|strike|instead of)\s*$/.test(before.trimEnd() + " ")
      || /(was|আগে|regular)/.test(before);
    if (isOld && oldPrice === undefined) oldPrice = t.value;
    else if (price === undefined) price = t.value;
    else if (oldPrice === undefined && t.value > (price ?? 0)) oldPrice = t.value;
    currency = currency ?? t.currency;
  }
  if (price !== undefined && oldPrice !== undefined && oldPrice <= price) {
    [price, oldPrice] = [oldPrice, price];
  }

  const offMatch = norm.match(/(\d{1,3})\s*(?:%|শতাংশ)\s*(?:off|ছাড়|discount)?/i);
  let discountPercent =
    price !== undefined && oldPrice !== undefined && oldPrice > price
      ? Math.round(((oldPrice - price) / oldPrice) * 100)
      : offMatch && /(off|ছাড়|discount)/i.test(norm.slice(offMatch.index ?? 0, (offMatch.index ?? 0) + 24))
        ? Number(offMatch[1])
        : undefined;
  if (discountPercent !== undefined && (discountPercent <= 0 || discountPercent >= 100)) {
    discountPercent = undefined;
  }

  const date =
    source.match(new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS})(?:\\s+\\d{4})?\\b`, "i"))?.[0] ??
    source.match(new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2}(?:,?\\s+\\d{4})?\\b`, "i"))?.[0] ??
    norm.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/)?.[0];
  const time =
    norm.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i)?.[0] ??
    source.match(/(?:সকাল|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত)\s*[০-৯\d]{1,2}(?::[০-৯\d]{2})?\s*(?:টা|টায়)?/)?.[0];
  const seat =
    source.match(/\b(?:batch|seat|group)\s*[-#:]?\s*([A-Za-z0-9]{1,3})\b/i)?.[0] ??
    source.match(/(?:ব্যাচ|আসন)\s*[-#:]?\s*([A-Za-z0-9০-৯ক-হ]{1,3})/)?.[0];
  const code =
    source.match(/(?:code|coupon|promo|কোড)\s*[:：]?\s*([A-Z0-9][A-Z0-9_-]{2,})/i)?.[1] ??
    source.match(/\b[A-Z]{2,}[-_]\d{2,}\b/)?.[0];
  const badge = source.match(
    /(limited seats?|সীমিত আসন|early bird|special offer|বিশেষ অফার|last chance|শেষ সুযোগ)/i,
  )?.[0];

  const perks = source
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[✓✔\-•*]\s*/, "").trim())
    .filter((l, i, all) => i > 0 && l.length >= 3 && l.length <= 48 && all.length > 2)
    .slice(0, 5);

  const hasKeyword = TICKET_WORDS.test(source);
  const signals = [date, time, seat, code, badge, discountPercent].filter(
    (v) => v !== undefined,
  ).length;
  const qualifies =
    (price !== undefined && (hasKeyword || signals >= 1)) ||
    (hasKeyword && signals >= 2);
  if (!qualifies) return null;

  // Title: quoted name, else the leading segment before — / : / · when it
  // reads like a name (short, no price inside).
  let eventName = source.match(/["“]([^"”]{3,60})["”]/)?.[1]?.trim();
  if (!eventName) {
    const head = cleanLabel(source.split(/\s+[—–-]\s+|[:：·|]/)[0]);
    if (head && head.length <= 60 && !/[\d০-৯]{2,}/.test(head)) eventName = head;
  }
  const venueMatch = source.match(
    /(?:venue|স্থান|location)\s*[:：]\s*([^·|\n,;]{3,48})/i,
  );

  return {
    kind: "ticket",
    style: seat || code || /\bticket\b|টিকিট/i.test(source) ? "ticket" : "price",
    eventName,
    venue: venueMatch ? cleanLabel(venueMatch[1]) : undefined,
    date: date?.trim(),
    time: time?.trim(),
    seat: seat?.trim(),
    code,
    badge,
    currency,
    price,
    oldPrice,
    discountPercent,
    perks: perks.length >= 2 ? perks : [],
    confidence: clamp01(
      0.55 + (price !== undefined ? 0.15 : 0) + 0.07 * Math.min(signals, 3) + (hasKeyword ? 0.08 : 0),
    ),
    sourceText: source,
  };
}

/* ------------------------------- entry points ------------------------------ */

const EXTRACTORS: Record<DataSceneKind, (text: string) => DataScene | null> = {
  chart: extractChart,
  number: extractNumber,
  steps: extractSteps,
  ticket: extractTicket,
};

/** All data scenes the line supports, best confidence first. */
export function extractDataScenes(
  text: string,
  options: ExtractOptions = {},
): DataScene[] {
  if (!text?.trim()) return [];
  const kinds = options.kinds ?? (Object.keys(EXTRACTORS) as DataSceneKind[]);
  const min = options.minConfidence ?? 0.5;
  return kinds
    .map((k) => EXTRACTORS[k](text))
    .filter((s): s is DataScene => s !== null && s.confidence >= min)
    .sort((a, b) => b.confidence - a.confidence);
}

/** The single best data scene for the line, or null if it carries no data. */
export function extractDataScene(
  text: string,
  options: ExtractOptions = {},
): DataScene | null {
  return extractDataScenes(text, options)[0] ?? null;
}
