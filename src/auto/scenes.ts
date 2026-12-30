/**
 * scenes.ts — Module 3/22: scene planner from words.
 *
 * Turns a word-timed transcript (ASR / TTS alignment / plain script) into a
 * sequence of visual scenes for the ATLAS auto editor. Each scene is one
 * visual beat (target 2.5–4s, speech-synced) classified into one of the
 * eleven CutMaster scene kinds, with a ready-to-render payload and per-item
 * reveal times so a renderer can animate exactly on the spoken word.
 *
 * Kinds (ids match src/cutmaster/SceneTypes.tsx):
 *   message | fullscreen | number | steps | chart | icon |
 *   right-wrong | switch | write-send | list | ticket
 *
 * Detection is cue-based for Bengali (proper script + Bangla digits) and
 * English, because ATLAS narration is Bengali with English terms mixed in.
 * No imports: this module is self-contained so sibling auto/* modules can
 * depend on it without cycles.
 *
 * Usage:
 *   const scenes = planScenes(words, { totalDuration: 42 });
 *   const now = sceneAtTime(scenes, playheadSeconds);
 */

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type SceneKind =
  | "message"
  | "fullscreen"
  | "number"
  | "steps"
  | "chart"
  | "icon"
  | "right-wrong"
  | "switch"
  | "write-send"
  | "list"
  | "ticket";

export const SCENE_KINDS: readonly SceneKind[] = [
  "message",
  "fullscreen",
  "number",
  "steps",
  "chart",
  "icon",
  "right-wrong",
  "switch",
  "write-send",
  "list",
  "ticket",
] as const;

export const SCENE_KIND_META: Record<
  SceneKind,
  { name: string; use: string; multiItem: boolean }
> = {
  message: { name: "Message", use: "Chat bubbles appear one by one", multiItem: true },
  fullscreen: { name: "Fullscreen", use: "One big line fills the screen", multiItem: false },
  number: { name: "Number", use: "A stat counts up, large and bold", multiItem: false },
  steps: { name: "Steps", use: "Numbered steps reveal in order", multiItem: true },
  chart: { name: "Chart", use: "Bars grow to compare values", multiItem: true },
  icon: { name: "Icon", use: "One icon pops in with a label", multiItem: false },
  "right-wrong": { name: "Right / Wrong", use: "Correct vs incorrect side by side", multiItem: true },
  switch: { name: "Switch", use: "A toggle flips on or off", multiItem: false },
  "write-send": { name: "Write & Send", use: "Text types in, then sends", multiItem: false },
  list: { name: "List", use: "Checklist rows tick in", multiItem: true },
  ticket: { name: "Ticket", use: "A ticket stub slides in", multiItem: false },
};

/** Flexible word input: ASR shapes differ, accept the common ones. */
export type WordInput =
  | string
  | {
      text?: string;
      word?: string;
      start?: number;
      end?: number;
      startTime?: number;
      endTime?: number;
      confidence?: number;
    };

export interface TimedWord {
  text: string;
  index: number;
  start: number;
  end: number;
}

export interface SceneItem {
  text: string;
  /** Seconds (absolute) when this item should reveal — on its spoken word. */
  revealAt: number;
  /** Optional numeric value (chart bar / step number / list position). */
  value?: number;
  /** Optional display form of the value, e.g. "৪২%" exactly as spoken. */
  display?: string;
  /** message: which side the bubble sits on. right-wrong: which column. */
  side?: "left" | "right" | "correct" | "wrong";
}

export interface ScenePayload {
  /** Big line / headline for fullscreen, icon label, ticket title. */
  title?: string;
  /** Single most important word or number, copied exactly from the text. */
  hero?: string;
  /** number / ticket price: parsed numeric value. */
  value?: number;
  /** number: display form as spoken, e.g. "৪২%", "১০০ টাকা". */
  display?: string;
  /** number: unit word after the value, e.g. "%", "টাকা", "মার্ক". */
  unit?: string;
  /** number / chart / switch: short label describing the stat or toggle. */
  label?: string;
  /** icon: suggested icon name for the renderer (see ICON_LEXICON values). */
  icon?: string;
  /** switch: final toggle state the narration asks for. */
  switchOn?: boolean;
  /** write-send: text to type into the input box. */
  typedText?: string;
  /** write-send: placeholder shown before typing starts. */
  placeholder?: string;
  /** ticket: extracted fields when present in the narration. */
  ticket?: { seat?: string; date?: string; price?: string; code?: string };
  /** message / steps / list / chart / right-wrong rows, in reveal order. */
  items: SceneItem[];
}

export interface ScenePlan {
  id: string;
  index: number;
  kind: SceneKind;
  /** Alias of kind for renderers that key off `type`. */
  type: SceneKind;
  /** Absolute seconds. Start is lead-in adjusted so the visual lands
   *  a hair before the first spoken word of the beat. */
  start: number;
  end: number;
  duration: number;
  /** Exact spoken text of this beat. */
  text: string;
  words: TimedWord[];
  /** Inclusive word index range in the normalized transcript. */
  wordStart: number;
  wordEnd: number;
  /** 0..1 — how strongly the cues supported this kind. */
  confidence: number;
  /** Human-readable reason, for the editor UI / debugging. */
  reason: string;
  payload: ScenePayload;
}

export interface PlanScenesOptions {
  /** Total audio duration; used to time untimed words and hold the last scene. */
  totalDuration?: number;
  /** Beat length bounds in seconds. Defaults follow the ATLAS rule: 2.5–4s. */
  minSceneSec?: number;
  maxSceneSec?: number;
  targetSceneSec?: number;
  /** Multi-item scenes (steps/list/chart/message) may run longer. */
  maxMultiItemSec?: number;
  /** Pause (seconds) that forces a beat break. Default 0.55. */
  pauseBreakSec?: number;
  /** Fallback speech rate for untimed input. Default 0.38 s/word. */
  secondsPerWord?: number;
  /** Visual lead-in before the first word of a beat. Default 0.08s. */
  leadInSec?: number;
  /** Hold after the last word of the final scene. Default 0.35s. */
  tailHoldSec?: number;
  /** Restrict classification to these kinds (others score 0). */
  allowKinds?: readonly SceneKind[];
  /** Penalize repeating the same kind back-to-back. Default true. */
  avoidRepeat?: boolean;
  /** Force scene 1 to fullscreen when it reads like a hook. Default true. */
  hookFullscreen?: boolean;
}

export interface KindScore {
  kind: SceneKind;
  score: number;
  reason: string;
}

// ---------------------------------------------------------------------------
// Text normalization helpers
// ---------------------------------------------------------------------------

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Bangla digits to ASCII so numbers parse; keep original for display. */
export function bnToAsciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

function cleanWord(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** Lowercased, digit-normalized text for cue matching (Bengali unaffected). */
function norm(text: string): string {
  return bnToAsciiDigits(text).toLowerCase();
}

const SENTENCE_END = /[।.!?…]$/;
const CLAUSE_END = /[,;:—–-]$/;

interface ParsedNumber {
  value: number;
  display: string;
  unit?: string;
  /** Character offset in the (digit-normalized) source text. */
  at: number;
  raw: string;
}

const UNIT_WORDS = [
  "%", "শতাংশ", "টাকা", "৳", "মার্ক", "নম্বর", "দিন", "ঘণ্টা", "মিনিট",
  "সেকেন্ড", "বার", "জন", "টা", "টি", "কেজি", "মিটার", "সেমি", "লিটার",
  "percent", "taka", "marks", "days", "hours", "minutes",
];

/** All numbers in a line, with Bangla digits, decimals, % and unit words. */
export function parseNumbers(text: string): ParsedNumber[] {
  const ascii = bnToAsciiDigits(text);
  const out: ParsedNumber[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)(\s*%|\s*(?:শতাংশ|টাকা|মার্ক|নম্বর|দিন|ঘণ্টা|মিনিট|সেকেন্ড|বার|জন|কেজি|মিটার|percent|taka|marks|days|hours|minutes))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ascii)) !== null) {
    const value = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;
    const unit = m[2]?.trim() || undefined;
    // Display keeps the spoken Bangla digits.
    const display = text.slice(m.index, m.index + m[0].length).trim();
    out.push({ value, display, unit, at: m.index, raw: m[0].trim() });
  }
  // Spoken small numbers that carry a stat: "মাত্র দুই মার্ক".
  if (out.length === 0) {
    const spoken: Record<string, number> = {
      "এক": 1, "দুই": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6,
      "সাত": 7, "আট": 8, "নয়": 9, "দশ": 10, "বিশ": 20, "একশ": 100,
      one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, hundred: 100,
    };
    const unitRe = new RegExp(
      `(${Object.keys(spoken).join("|")})\\s+(${UNIT_WORDS.filter((u) => u.length > 1).join("|")})`,
      "i",
    );
    const sm = norm(text).match(unitRe);
    if (sm) {
      out.push({
        value: spoken[sm[1].toLowerCase()],
        display: sm[0],
        unit: sm[2],
        at: sm.index ?? 0,
        raw: sm[0],
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cue lexicons (Bengali + English). Each hit adds weight; see scoreKinds.
// ---------------------------------------------------------------------------

type Cue = [RegExp, number, string];

const CUES: Record<Exclude<SceneKind, "fullscreen">, Cue[]> = {
  ticket: [
    [/টিকিট|ticket/i, 5, "ticket word"],
    [/প্রবেশপত্র|admit\s*card|বোর্ডিং|boarding/i, 5, "admit/boarding pass"],
    [/সিট\s*(নম্বর|নং|no)|seat\s*(no|number)/i, 4, "seat number"],
    [/বুকিং|booking|রেজিস্ট্রেশন|registration/i, 3, "booking/registration"],
    [/আসন|seat/i, 2, "seat"],
  ],
  "write-send": [
    [/লিখে\s*(পাঠাও|পাঠান|দাও|দিন)|write\s+and\s+send/i, 6, "write and send"],
    [/কমেন্টে\s*(লিখ|জানাও)|comment\s*(কর|below|লিখ)/i, 5, "comment prompt"],
    [/মেসেজ\s*(পাঠাও|করো|দাও)|message\s*(পাঠাও|করো|me)|ইনবক্সে\s*(লিখ|পাঠাও)/i, 5, "send a message"],
    [/রিপ্লাই\s*(দাও|করো)|reply\s*(দাও|করো)/i, 4, "reply prompt"],
    [/টাইপ\s*(কর|করো)|type\s*(কর|it)/i, 3, "type it"],
    [/নিচে\s*লিখ|লিখে\s*জানাও/i, 4, "write below"],
  ],
  "right-wrong": [
    [/সঠিক.*ভুল|ভুল.*সঠিক|ঠিক.*ভুল|ভুল.*ঠিক/i, 6, "right vs wrong pair"],
    [/right\s*(vs|or|and)\s*wrong|correct\s*(vs|or)\s*(incorrect|wrong)/i, 6, "right vs wrong pair"],
    [/ভুল\s*(ধারণা|উত্তর|কর)|common\s*mistake|myth/i, 4, "common mistake"],
    [/এটা\s*নয়.*বরং|নয়,\s*বরং|not\s+.+,\s*but/i, 4, "not X but Y"],
    [/সঠিক\s*(উত্তর|টা)|correct\s*answer/i, 3, "correct answer"],
    [/ভুল|wrong|incorrect/i, 2, "wrong"],
    [/সঠিক|ঠিক|correct|right/i, 1.5, "right"],
  ],
  switch: [
    [/চালু\s*(কর|রাখ)|বন্ধ\s*(কর|রাখ)|turn\s*(on|off)|switch\s*(on|off)/i, 6, "turn on/off"],
    [/অন\s*কর|অফ\s*কর|\bon\b.*\boff\b|toggle/i, 5, "on/off toggle"],
    [/সেটিংস|settings/i, 3, "settings"],
    [/enable|disable|activate|deactivate/i, 4, "enable/disable"],
    [/ফোকাস\s*মোড|focus\s*mode|ডার্ক\s*মোড|dark\s*mode|নোটিফিকেশন|notification/i, 3, "mode/notification toggle"],
    [/চালু|বন্ধ/i, 2, "on/off word"],
  ],
  chart: [
    [/চার্ট|chart|গ্রাফ|graph/i, 5, "chart/graph word"],
    [/তুলনা|compare|comparison|\bvs\b|বনাম/i, 4, "comparison"],
    [/বেড়েছে|কমেছে|বৃদ্ধি|হ্রাস|increase|decrease|growth/i, 3, "increase/decrease"],
    [/বেশি.*কম|কম.*বেশি|more\s+than|less\s+than/i, 3, "more vs less"],
    [/হার|rate|শতাংশ|percent/i, 1.5, "rate/percent"],
  ],
  steps: [
    [/ধাপ|step\s*\d|steps/i, 5, "step word"],
    [/প্রথমে.*(তারপর|এরপর)|first.*then/i, 5, "first…then sequence"],
    [/তারপর|এরপর|অতঃপর|then|next|after\s*that/i, 2.5, "sequence marker"],
    [/শেষে|সবশেষে|finally|lastly/i, 2.5, "final step marker"],
    [/কীভাবে|কিভাবে|how\s+to/i, 2, "how-to"],
    [/আগে.*পরে|before.*after/i, 2.5, "before/after"],
  ],
  list: [
    [/তালিকা|list|চেকলিস্ট|checklist/i, 5, "list word"],
    [/যেমন[:ঃ]|for\s+example|such\s+as|including/i, 3, "example list"],
    [/সবগুলো|প্রতিটা|each\s+of|all\s+of/i, 2, "all/each"],
  ],
  message: [
    [/["“”‘’«»].+["“”‘’«»]/, 4, "quoted dialogue"],
    [/বলল|জিজ্ঞেস\s*করল|জিজ্ঞাসা|asked|replied|বললেন/i, 3.5, "dialogue verb"],
    [/মেসেজ|message|চ্যাট|chat|whatsapp|messenger|telegram/i, 3, "chat/message word"],
    [/প্রশ্ন\s*[:ঃ]|উত্তর\s*[:ঃ]|q\s*[:：]|a\s*[:：]/i, 4, "Q/A format"],
    [/—\s*\S+.*—/, 2.5, "dialogue dashes"],
  ],
  number: [
    [/%|শতাংশ|percent/i, 3.5, "percent stat"],
    [/মাত্র\s*\S+\s*(মার্ক|নম্বর)|only\s+\d+\s*marks/i, 4, "only N marks"],
    [/মোট|total|সর্বমোট/i, 2, "total"],
    [/টাকা|৳|taka/i, 2, "money amount"],
  ],
  icon: [
    [/মনে\s*রাখ|remember|খেয়াল\s*রাখ/i, 2, "remember this"],
    [/গুরুত্বপূর্ণ|important|সাবধান|warning|সতর্ক/i, 2, "important/warning"],
    [/টিপস|tips|কৌশল|trick|শর্টকাট|shortcut/i, 2.5, "tip/trick"],
  ],
};

/** Concept → icon name. First match wins; renderer maps names to glyphs. */
export const ICON_LEXICON: Array<[RegExp, string]> = [
  [/হৃদয়|হার্ট|heart|cardiac/i, "heart"],
  [/মস্তিষ্ক|ব্রেইন|brain|স্নায়ু|nerve/i, "brain"],
  [/বই|বইয়ের|book|পড়া|study|অধ্যায়/i, "book"],
  [/পরীক্ষা|exam|টেস্ট|test/i, "exam"],
  [/সময়|ঘড়ি|time|clock|deadline/i, "clock"],
  [/সাবধান|সতর্ক|warning|বিপদ|danger/i, "warning"],
  [/টাকা|খরচ|money|price|দাম/i, "money"],
  [/ফোন|মোবাইল|phone|mobile|app|অ্যাপ/i, "phone"],
  [/রক্ত|blood/i, "blood"],
  [/হাড়|bone|কঙ্কাল/i, "bone"],
  [/চোখ|eye|দৃষ্টি/i, "eye"],
  [/ওষুধ|medicine|drug|চিকিৎসা/i, "medicine"],
  [/খাবার|food|খাদ্য|পুষ্টি/i, "food"],
  [/ঘুম|sleep/i, "sleep"],
  [/লক্ষ্য|goal|টার্গেট|target|স্বপ্ন/i, "target"],
  [/সাফল্য|success|জয়|win|চান্স/i, "trophy"],
  [/আইডিয়া|idea|বুদ্ধি/i, "idea"],
  [/প্রশ্ন|question|কেন|why/i, "question"],
  [/তারকা|star|সেরা|best/i, "star"],
  [/আগুন|fire|জ্বল/i, "fire"],
];

const HOOK_CUES =
  /মনে\s*রাখ|সাবধান|থামো|শোনো|জানো\s*কি|কখনো|মাত্র|সবচেয়ে|গুরুত্বপূর্ণ|ভুল\s*করো\s*না|stop|listen|never|remember|important/i;
const CTA_CUES =
  /ফলো|follow|সাবস্ক্রাইব|subscribe|শেয়ার|share|জয়েন|join|ভর্তি|enroll|লিংক|link/i;

const STOPWORDS = new Set([
  "এই", "এটা", "সেটা", "একটা", "একটি", "আর", "এবং", "কিন্তু", "তাই",
  "হবে", "হয়", "করে", "করো", "করা", "থেকে", "জন্য", "সাথে", "মধ্যে",
  "the", "a", "an", "is", "are", "to", "of", "and", "or", "in", "on",
  "you", "your", "this", "that", "it", "for", "with", "be", "will",
]);

// ---------------------------------------------------------------------------
// Word normalization + timing
// ---------------------------------------------------------------------------

/**
 * Normalize any accepted word input into timed words. Untimed words are
 * laid out at `secondsPerWord` (longer after punctuation), then stretched
 * to `totalDuration` when given. Timed words are sorted, de-overlapped and
 * given a minimum 0.08s span so downstream math never divides by zero.
 */
export function normalizeWords(
  input: readonly WordInput[] | string,
  opts: PlanScenesOptions = {},
): TimedWord[] {
  const spw = opts.secondsPerWord ?? 0.38;
  const raw: Array<{ text: string; start?: number; end?: number }> = [];

  if (typeof input === "string") {
    for (const w of input.split(/\s+/)) if (w) raw.push({ text: w });
  } else {
    for (const item of input) {
      if (typeof item === "string") {
        for (const w of item.split(/\s+/)) if (w) raw.push({ text: w });
      } else {
        const text = cleanWord(item.text ?? item.word ?? "");
        if (!text) continue;
        // A multi-word chunk keeps its span, split evenly across its words.
        const parts = text.split(/\s+/).filter(Boolean);
        const start = item.start ?? item.startTime;
        const end = item.end ?? item.endTime;
        parts.forEach((part, i) => {
          if (start !== undefined && end !== undefined && end > start) {
            const span = (end - start) / parts.length;
            raw.push({ text: part, start: start + i * span, end: start + (i + 1) * span });
          } else {
            raw.push({ text: part, start, end });
          }
        });
      }
    }
  }
  if (raw.length === 0) return [];

  const timed = raw.filter(
    (w) => w.start !== undefined && w.end !== undefined && w.end > w.start,
  ).length;
  const words: TimedWord[] = [];

  if (timed >= Math.max(1, raw.length * 0.5)) {
    // Mostly timed: trust ASR, fill gaps by interpolation between neighbours.
    let cursor = raw.find((w) => w.start !== undefined)?.start ?? 0;
    raw.forEach((w, i) => {
      const start = w.start !== undefined ? Math.max(w.start, i === 0 ? w.start : cursor) : cursor;
      const end = w.end !== undefined && w.end > start ? w.end : start + spw;
      words.push({ text: w.text, index: i, start, end });
      cursor = end;
    });
  } else {
    let cursor = 0;
    raw.forEach((w, i) => {
      const dur = spw * (SENTENCE_END.test(w.text) ? 1.5 : CLAUSE_END.test(w.text) ? 1.2 : 1);
      words.push({ text: w.text, index: i, start: cursor, end: cursor + dur });
      cursor += dur;
    });
    if (opts.totalDuration && cursor > 0) {
      const scale = opts.totalDuration / cursor;
      for (const w of words) {
        w.start *= scale;
        w.end *= scale;
      }
    }
  }
  for (const w of words) if (w.end - w.start < 0.08) w.end = w.start + 0.08;
  return words;
}

// ---------------------------------------------------------------------------
// Segmentation: words → beats
// ---------------------------------------------------------------------------

interface Beat {
  words: TimedWord[];
  text: string;
  start: number;
  end: number;
}

function beatOf(words: TimedWord[]): Beat {
  return {
    words,
    text: words.map((w) => w.text).join(" "),
    start: words[0].start,
    end: words[words.length - 1].end,
  };
}

/**
 * Split into sentence/clause units first (so multi-item patterns that span
 * sentences can be regrouped), breaking also on long pauses.
 */
function units(words: TimedWord[], pauseBreak: number): Beat[] {
  const out: Beat[] = [];
  let cur: TimedWord[] = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const pause = next ? next.start - w.end : 0;
    if (SENTENCE_END.test(w.text) || pause >= pauseBreak || !next) {
      out.push(beatOf(cur));
      cur = [];
    }
  });
  return out;
}

/** Does this unit continue a multi-item pattern started by the previous one? */
function continuesPattern(prev: Beat, next: Beat): boolean {
  const a = norm(prev.text);
  const b = norm(next.text);
  const seq = /প্রথমে|প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|তারপর|এরপর|শেষে|ধাপ|step|first|second|third|then|finally/;
  if (seq.test(a) && seq.test(b)) return true; // steps chain
  const commaList = (t: string) => (t.match(/,/g) ?? []).length >= 2;
  // Only the *previous* unit introducing a list pulls the next unit in;
  // a list starting in `next` must not swallow the scene before it.
  if (
    commaList(a) &&
    /যেমন|তালিকা|list|সবগুলো/.test(a) &&
    (commaList(b) || (/এবং|আর|and/.test(b) && !/[?？]|বলল|জিজ্ঞেস/.test(b)))
  ) {
    return true;
  }
  if (/যেমন[:ঃ]?\s*$|তালিকা[:ঃ]?\s*$/.test(a) && commaList(b)) return true;
  // Chart: consecutive units each carrying a number under a compare cue.
  if (
    parseNumbers(prev.text).length > 0 &&
    parseNumbers(next.text).length > 0 &&
    /তুলনা|বেশি|কম|শতাংশ|%|হার|compare|vs|বনাম/.test(a + b)
  ) {
    return true;
  }
  // Right/wrong pair split across sentences.
  if (/ভুল|wrong|incorrect/.test(a) && /সঠিক|ঠিক|বরং|correct|right/.test(b)) return true;
  if (/সঠিক|ঠিক|correct|right/.test(a) && /ভুল|wrong|incorrect/.test(b)) return true;
  // Dialogue exchange.
  const dialogue = /["“”]|বলল|জিজ্ঞেস|প্রশ্ন|উত্তর|asked|replied/;
  if (dialogue.test(a) && dialogue.test(b)) return true;
  return false;
}

/**
 * Group units into beats: merge pattern continuations and too-short units,
 * split over-long units at clause boundaries nearest the target length.
 */
function segment(words: TimedWord[], o: Required<Omit<PlanScenesOptions, "allowKinds" | "totalDuration">> & { totalDuration?: number }): Beat[] {
  const rawUnits = units(words, o.pauseBreakSec);
  const grouped: Beat[] = [];
  for (const unit of rawUnits) {
    const prev = grouped[grouped.length - 1];
    const mergedDur = prev ? unit.end - prev.start : 0;
    if (
      prev &&
      ((continuesPattern(prev, unit) && mergedDur <= o.maxMultiItemSec) ||
        (prev.end - prev.start < o.minSceneSec * 0.6 && mergedDur <= o.maxSceneSec))
    ) {
      grouped[grouped.length - 1] = beatOf([...prev.words, ...unit.words]);
    } else {
      grouped.push(unit);
    }
  }

  const beats: Beat[] = [];
  for (const beat of grouped) {
    const dur = beat.end - beat.start;
    const cap = continuesPattern(beat, beat) || dur > o.maxSceneSec ? o.maxMultiItemSec : o.maxSceneSec;
    if (dur <= Math.max(o.maxSceneSec, Math.min(cap, o.maxMultiItemSec)) || beat.words.length <= 4) {
      // Single-pattern beats may exceed maxSceneSec up to the multi cap;
      // anything still longer gets split below.
      if (dur <= o.maxMultiItemSec && (dur <= o.maxSceneSec || scoreKinds(beat.text)[0].score >= 4)) {
        beats.push(beat);
        continue;
      }
    }
    // Split long beat near target length, preferring clause boundaries.
    let rest = beat.words;
    while (rest.length > 0) {
      const restDur = rest[rest.length - 1].end - rest[0].start;
      if (restDur <= o.maxSceneSec || rest.length <= 4) {
        beats.push(beatOf(rest));
        break;
      }
      let cut = rest.findIndex((w) => w.end - rest[0].start >= o.targetSceneSec);
      if (cut < 2) cut = Math.min(rest.length - 2, Math.max(2, Math.floor(rest.length / 2)));
      // Nudge the cut to a clause end within ±3 words when one exists.
      for (let d = 0; d <= 3; d++) {
        if (CLAUSE_END.test(rest[cut + d]?.text ?? "")) { cut = cut + d; break; }
        if (d > 0 && CLAUSE_END.test(rest[cut - d]?.text ?? "")) { cut = cut - d; break; }
      }
      beats.push(beatOf(rest.slice(0, cut + 1)));
      rest = rest.slice(cut + 1);
    }
  }

  // Final pass: absorb a trailing runt into its predecessor.
  if (beats.length > 1) {
    const last = beats[beats.length - 1];
    const prev = beats[beats.length - 2];
    if (last.end - last.start < o.minSceneSec * 0.5 && last.end - prev.start <= o.maxMultiItemSec) {
      beats.splice(beats.length - 2, 2, beatOf([...prev.words, ...last.words]));
    }
  }
  return beats;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

/** Score every kind for a line of text. Sorted best-first. Pure + exported
 *  so the editor UI can show "why this scene" and offer alternatives. */
export function scoreKinds(text: string): KindScore[] {
  const t = norm(text);
  const numbers = parseNumbers(text);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const scores = new Map<SceneKind, { score: number; reasons: string[] }>();
  const add = (kind: SceneKind, pts: number, reason: string) => {
    const cur = scores.get(kind) ?? { score: 0, reasons: [] };
    cur.score += pts;
    if (pts > 0) cur.reasons.push(reason);
    scores.set(kind, cur);
  };

  (Object.keys(CUES) as Array<keyof typeof CUES>).forEach((kind) => {
    for (const [re, pts, reason] of CUES[kind]) {
      if (re.test(t) || re.test(text)) add(kind, pts, reason);
    }
  });

  // Structural signals the cue lists cannot express.
  if (numbers.length === 1) add("number", 3, "one prominent number");
  if (numbers.length >= 2) {
    add("chart", 3.5, `${numbers.length} numbers to compare`);
    add("number", 1, "numbers present");
  }
  const commas = (text.match(/,/g) ?? []).length;
  const ands = (t.match(/\sএবং\s|\sআর\s|\sand\s/g) ?? []).length;
  if (commas >= 2) add("list", 3 + Math.min(2, commas - 2), "comma list");
  else if (commas === 1 && ands >= 1) add("list", 2.5, "a, b and c list");
  const seqMarkers = (t.match(/প্রথমে|তারপর|এরপর|শেষে|ধাপ|step|first|then|finally/g) ?? []).length;
  if (seqMarkers >= 2) add("steps", 2 + seqMarkers, `${seqMarkers} sequence markers`);
  const enumMarkers = (t.match(/(?:^|\s)\d+[.)]\s/g) ?? []).length;
  if (enumMarkers >= 2) {
    add("steps", 4, "numbered enumeration");
    add("list", 2, "numbered enumeration");
  }
  const iconHit = ICON_LEXICON.find(([re]) => re.test(text));
  if (iconHit) add("icon", 2.5, `icon concept: ${iconHit[1]}`);
  if (wordCount <= 7) add("fullscreen", 2.5, "short emphatic line");
  if (/[!！]/.test(text)) add("fullscreen", 2, "exclamation");
  if (HOOK_CUES.test(text)) add("fullscreen", 2, "hook phrasing");
  if (CTA_CUES.test(text)) add("fullscreen", 1.5, "call to action");
  if (wordCount <= 5 && iconHit) add("icon", 1.5, "single concept line");
  // A lone number with a unit is a stat, not a chart, even with % cues.
  if (numbers.length === 1 && numbers[0].unit) add("number", 1.5, "number with unit");

  return SCENE_KINDS.map((kind) => {
    const s = scores.get(kind);
    return {
      kind,
      score: s?.score ?? 0,
      reason: s?.reasons.length ? s.reasons.join(", ") : "no strong cue",
    };
  }).sort((a, b) => b.score - a.score);
}

export function detectSceneKind(text: string): KindScore {
  return scoreKinds(text)[0];
}

// ---------------------------------------------------------------------------
// Payload extraction
// ---------------------------------------------------------------------------

function heroOf(text: string, numbers: ParsedNumber[]): string | undefined {
  if (numbers.length > 0) return numbers[0].display;
  const quoted = text.match(/["“]([^"”]{1,40})["”]/);
  if (quoted) return quoted[1].trim();
  const content = text
    .split(/\s+/)
    .map((w) => w.replace(/[।,.!?…:;()"“”]/g, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w.toLowerCase()));
  content.sort((a, b) => b.length - a.length);
  return content[0];
}

/** Reveal time for an item: start of the word where its text begins,
 *  falling back to even spacing across the beat. */
function revealTimes(items: string[], beat: Beat): number[] {
  const joined = beat.words.map((w) => norm(w.text));
  let searchFrom = 0;
  return items.map((item, i) => {
    const firstWord = norm(item.split(/\s+/)[0] ?? "").replace(/[।,.!?…:;()]/g, "");
    const at = firstWord
      ? joined.findIndex((w, wi) => wi >= searchFrom && w.replace(/[।,.!?…:;()]/g, "") === firstWord)
      : -1;
    if (at >= 0) {
      searchFrom = at + 1;
      return beat.words[at].start;
    }
    const span = beat.end - beat.start;
    return beat.start + (span * i) / Math.max(1, items.length);
  });
}

function splitItems(text: string, kind: SceneKind): string[] {
  const clean = (s: string) => s.replace(/^[\s,।;:—-]+|[\s,।;:—-]+$/g, "").trim();
  let parts: string[] = [];
  if (kind === "steps") {
    parts = text
      .split(/(?=প্রথমে|প্রথমত|দ্বিতীয়ত|তৃতীয়ত|তারপর|এরপর|অতঃপর|শেষে|সবশেষে|ধাপ\s*\d|step\s*\d|first|then|next|finally)/i)
      .map(clean)
      .filter(Boolean);
    if (parts.length < 2) parts = text.split(/[।.!?]+/).map(clean).filter(Boolean);
  } else if (kind === "list") {
    const body = text.replace(/^.*?(যেমন|তালিকা|list)[:ঃ]?\s*/i, "");
    parts = body
      .split(/,|،|\sএবং\s|\sআর\s|\sand\s/i)
      .map(clean)
      .filter((p) => p.length > 0);
    if (parts.length < 2) parts = text.split(/[।.!?]+/).map(clean).filter(Boolean);
  } else if (kind === "message") {
    const quoted = [...text.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1].trim());
    parts = quoted.length >= 2 ? quoted : text.split(/[।.!?]+/).map(clean).filter(Boolean);
  } else if (kind === "right-wrong") {
    // Preferred split: wrong clause first, then the clause that opens with
    // সঠিক/বরং/but — keeps both sides as full readable clauses.
    const clause = text.match(/^(.+?)[,।]\s*((?:সঠিক|ঠিক|বরং|correct|right|but)(?:\s|:|ঃ).+)$/i);
    const pair = text.match(/(.+?)(?:নয়|ভুল|wrong|incorrect)[,।]?\s*(?:বরং|সঠিক|ঠিক|but|correct)?\s*[:ঃ]?\s*(.+)/i);
    if (clause && clause[1] && clause[2]) parts = [clean(clause[1]), clean(clause[2])];
    else if (pair && pair[1] && pair[2]) parts = [clean(pair[1]), clean(pair[2])];
    else parts = text.split(/[।.!?]+/).map(clean).filter(Boolean).slice(0, 2);
  }
  return parts.slice(0, 6);
}

function buildPayload(kind: SceneKind, beat: Beat): ScenePayload {
  const text = beat.text;
  const numbers = parseNumbers(text);
  const hero = heroOf(text, numbers);
  const payload: ScenePayload = { hero, items: [] };

  switch (kind) {
    case "fullscreen":
      payload.title = text.replace(/[।.!?…]+$/, "");
      break;
    case "icon": {
      const hit = ICON_LEXICON.find(([re]) => re.test(text));
      payload.icon = hit?.[1] ?? "star";
      payload.title = hero ?? text;
      payload.label = text;
      break;
    }
    case "number": {
      const n = numbers[0];
      if (n) {
        payload.value = n.value;
        payload.display = n.display;
        payload.unit = n.unit;
        payload.label = text.replace(n.display, "").replace(/\s+/g, " ").trim() || undefined;
      } else {
        payload.title = text;
      }
      break;
    }
    case "chart": {
      const labels = numbers.map((n, i) => {
        const before = bnToAsciiDigits(text).slice(0, n.at).trim().split(/\s+/);
        const labelWords = before.slice(-2).join(" ").replace(/[,।:;]$/, "");
        return labelWords || `Item ${i + 1}`;
      });
      const times = revealTimes(numbers.map((n) => n.display), beat);
      payload.items = numbers.map((n, i) => ({
        text: labels[i],
        value: n.value,
        display: n.display,
        revealAt: times[i],
      }));
      if (payload.items.length === 0) payload.title = text;
      break;
    }
    case "steps":
    case "list": {
      const parts = splitItems(text, kind);
      const times = revealTimes(parts, beat);
      payload.items = parts.map((p, i) => ({
        text: p,
        value: i + 1,
        revealAt: times[i],
      }));
      break;
    }
    case "message": {
      const parts = splitItems(text, kind);
      const times = revealTimes(parts, beat);
      payload.items = parts.map((p, i) => ({
        text: p,
        side: i % 2 === 0 ? "left" : "right",
        revealAt: times[i],
      }));
      break;
    }
    case "right-wrong": {
      const parts = splitItems(text, kind);
      const times = revealTimes(parts, beat);
      // Narration usually names the wrong thing first ("এটা নয়, বরং…").
      const wrongFirst = /নয়|ভুল|wrong|incorrect/i.test(text.split(/বরং|সঠিক|but|correct/i)[0]);
      payload.items = parts.map((p, i) => ({
        text: p,
        side: (i === 0) === wrongFirst ? "wrong" : "correct",
        revealAt: times[i],
      }));
      break;
    }
    case "switch": {
      payload.switchOn = !/বন্ধ\s*(কর|রাখ)|অফ\s*কর|turn\s*off|switch\s*off|disable/i.test(text);
      payload.label = text;
      payload.title = hero;
      break;
    }
    case "write-send": {
      const quoted = text.match(/["“]([^"”]+)["”]/);
      payload.typedText = quoted?.[1].trim() ?? hero ?? "";
      payload.placeholder = /কমেন্ট|comment/i.test(text)
        ? "কমেন্ট লিখুন…"
        : "মেসেজ লিখুন…";
      payload.label = text;
      break;
    }
    case "ticket": {
      payload.title = hero ?? text;
      const seat = text.match(/(?:সিট|seat|আসন)\s*(?:নম্বর|নং|no\.?)?\s*[:ঃ]?\s*([A-Za-z]?[০-৯\d]+)/i);
      const price = numbers.find((n) => n.unit === "টাকা" || n.unit === "taka");
      const code = text.match(/\b[A-Z]{2,}[- ]?\d{2,}\b/);
      payload.ticket = {
        seat: seat?.[1],
        price: price?.display,
        code: code?.[0],
      };
      if (price) {
        payload.value = price.value;
        payload.display = price.display;
        payload.unit = price.unit;
      }
      payload.label = text;
      break;
    }
  }
  return payload;
}

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------

const DEFAULTS = {
  minSceneSec: 2.2,
  maxSceneSec: 4.5,
  targetSceneSec: 3.2,
  maxMultiItemSec: 8,
  pauseBreakSec: 0.55,
  secondsPerWord: 0.38,
  leadInSec: 0.08,
  tailHoldSec: 0.35,
  avoidRepeat: true,
  hookFullscreen: true,
} as const;

/**
 * Plan scenes from words (timed or not) or a plain script string.
 * Scenes are contiguous: each ends where the next begins, the last holds
 * briefly after the final word. Timing always follows the spoken words —
 * a scene never starts after its first word is already being said.
 */
export function planScenes(
  input: readonly WordInput[] | string,
  opts: PlanScenesOptions = {},
): ScenePlan[] {
  const o = { ...DEFAULTS, ...opts };
  const words = normalizeWords(input, o);
  if (words.length === 0) return [];
  const beats = segment(words, o);
  const allowed = opts.allowKinds ? new Set(opts.allowKinds) : null;

  const scenes: ScenePlan[] = [];
  beats.forEach((beat, index) => {
    const ranked = scoreKinds(beat.text).filter(
      (s) => !allowed || allowed.has(s.kind),
    );
    let best = ranked[0] ?? { kind: "fullscreen" as SceneKind, score: 0, reason: "fallback" };

    // Variety: a third identical beat in a row reads as a stuck template.
    // Switch only when a close alternative exists, never force a bad fit.
    const prevKind = scenes[scenes.length - 1]?.kind;
    const prevPrevKind = scenes[scenes.length - 2]?.kind;
    if (
      o.avoidRepeat &&
      prevKind === best.kind &&
      prevPrevKind === best.kind &&
      ranked[1] &&
      ranked[1].score >= best.score - 1.5 &&
      ranked[1].score > 0
    ) {
      best = { ...ranked[1], reason: `${ranked[1].reason} (variety: avoided 3× ${prevKind})` };
    }
    // Opening hook: short emphatic first line fills the screen, unless a
    // specific kind (ticket/number/…) clearly owns it.
    if (
      o.hookFullscreen &&
      index === 0 &&
      (!allowed || allowed.has("fullscreen")) &&
      HOOK_CUES.test(beat.text) &&
      best.score < 6 &&
      best.kind !== "ticket"
    ) {
      best = { kind: "fullscreen", score: Math.max(best.score, 4), reason: "opening hook" };
    }
    if (best.score <= 0) {
      best = {
        kind: beat.words.length <= 8 ? "fullscreen" : "icon",
        score: 0,
        reason: "no strong cue — default visual",
      };
      if (allowed && !allowed.has(best.kind)) best = { ...ranked[0], reason: "best allowed kind" };
    }

    const start = Math.max(
      index === 0 ? 0 : scenes[index - 1].start + 0.1,
      beat.start - o.leadInSec,
    );
    scenes.push({
      id: `scene-${index + 1}`,
      index,
      kind: best.kind,
      type: best.kind,
      start,
      end: beat.end, // fixed up below to meet the next scene
      duration: 0,
      text: beat.text,
      words: beat.words,
      wordStart: beat.words[0].index,
      wordEnd: beat.words[beat.words.length - 1].index,
      confidence: Math.min(1, best.score / 8),
      reason: best.reason,
      payload: buildPayload(best.kind, beat),
    });
  });

  // Contiguous timing: scene i ends exactly where scene i+1 starts.
  scenes.forEach((scene, i) => {
    const next = scenes[i + 1];
    scene.end = next
      ? next.start
      : Math.max(
          scene.end + o.tailHoldSec,
          o.totalDuration ?? 0,
          scene.start + o.minSceneSec * 0.6,
        );
    if (scene.end <= scene.start) scene.end = scene.start + 0.5;
    scene.duration = scene.end - scene.start;
  });
  return scenes;
}

/** Scene active at time `t` (clamped to first/last outside the range). */
export function sceneAtTime(scenes: readonly ScenePlan[], t: number): ScenePlan | null {
  if (scenes.length === 0) return null;
  if (t <= scenes[0].start) return scenes[0];
  for (const scene of scenes) {
    if (t >= scene.start && t < scene.end) return scene;
  }
  return scenes[scenes.length - 1];
}

/** Compact summary for progress UI / logs: counts per kind + total span. */
export function summarizeScenes(scenes: readonly ScenePlan[]): {
  count: number;
  totalDuration: number;
  byKind: Partial<Record<SceneKind, number>>;
} {
  const byKind: Partial<Record<SceneKind, number>> = {};
  for (const s of scenes) byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
  return {
    count: scenes.length,
    totalDuration: scenes.length ? scenes[scenes.length - 1].end - scenes[0].start : 0,
    byKind,
  };
}

export default planScenes;
