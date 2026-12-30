/**
 * captions.ts — auto-caption engine for the ATLAS video editor.
 *
 * Four independent pieces, no React, no imports, no side effects on load:
 *
 *  1. Word timing   — spread a known transcript over a known duration,
 *                     weighted by word length with extra pauses after
 *                     punctuation, then group words into caption cues.
 *  2. SRT           — tolerant parse (BOM / CRLF / missing index / "." ms /
 *                     WEBVTT header) and standards-shaped generate.
 *                     parse(generate(cues)) round-trips.
 *  3. Speech input  — wrapper over the Web Speech API
 *                     (window.SpeechRecognition / webkitSpeechRecognition)
 *                     with an honest fallback: where the API is missing it
 *                     reports `unsupported` and points at the transcript /
 *                     SRT path. It NEVER invents a transcript.
 *  4. Keywords      — frequency + emphasis scoring (EN + BN stopwords,
 *                     numbers / % / quoted / capitalised words, caller
 *                     supplied boost list) for hero-keyword highlighting.
 *
 * Honesty notes (read before wiring UI copy):
 *  - Word timings from transcript+duration are ESTIMATES. They assume a
 *    roughly even speaking pace; they are not forced alignment and will
 *    drift around long silences or speed changes. Real word timestamps
 *    need an ASR engine with alignment (e.g. Whisper), which this module
 *    does not bundle.
 *  - The Web Speech API listens to the MICROPHONE only. It cannot
 *    transcribe an existing video/audio file or a media element's track.
 *    In Chrome it also sends mic audio to Google's servers, so it needs
 *    network and does not work offline; Firefox does not ship it at all.
 *    For files, the supported route is: paste/import the transcript or
 *    an SRT and use pieces 1–2.
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface TimedWord {
  /** Word as written, punctuation kept (e.g. "marks," / "মার্ক।"). */
  word: string;
  /** Seconds from timeline start. */
  start: number;
  /** Seconds from timeline start; always > start. */
  end: number;
  /** Position in the word list it came from (0-based). */
  index: number;
  /** Set by markKeywords(); undefined until then. */
  isKeyword?: boolean;
}

export interface CaptionCue {
  /** 1-based cue number, matching SRT order. */
  id: number;
  start: number;
  end: number;
  /** Display text (words joined with single spaces). */
  text: string;
  /** Per-word timings inside [start, end] for word-highlight rendering. */
  words: TimedWord[];
}

export interface KeywordHit {
  /** Most frequent surface form seen (original casing/punctuation-free). */
  word: string;
  /** Normalised form used for matching (lowercase, punctuation stripped). */
  normalized: string;
  count: number;
  /** Transparent score — see detectKeywords() for the formula. */
  score: number;
  /** Word indices (into the analysed word list) where it occurs. */
  indices: number[];
  /** Start times of occurrences, when timed words were analysed. */
  times: number[];
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const clamp = (v: number, lo: number, hi: number): number =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Split text into word tokens, collapsing all whitespace runs. */
export function splitCaptionWords(text: string): string[] {
  if (!text) return [];
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/** Bangla block U+0980–U+09FF present → bn-BD, else en-US. */
export const detectCaptionLang = (text: string): "bn-BD" | "en-US" =>
  /[\u0980-\u09FF]/.test(text) ? "bn-BD" : "en-US";

/**
 * Normalise a word for matching: strip surrounding punctuation (Latin and
 * Bangla danda), lowercase Latin. Internal characters are kept, so
 * "100%", "২.৫" and "don't" survive; "Marks," → "marks", "মার্ক।" → "মার্ক".
 */
export function normalizeWord(word: string): string {
  return word
    .replace(/^[\s"'“”‘’([{<«»।.!?,;:…—–-]+/u, "")
    .replace(/[\s"'“”‘’)\]}>«»।.!?,;:…—–-]+$/u, "")
    .toLowerCase();
}

/* ------------------------------------------------------------------ */
/* 1. Word timing from transcript + duration                           */
/* ------------------------------------------------------------------ */

export interface TimeWordsOptions {
  /** Timeline offset (seconds) added to every word. Default 0. */
  startOffset?: number;
  /**
   * Speaking rate used ONLY when durationSec is missing/invalid, to
   * estimate a duration. Default 150 wpm.
   */
  wpm?: number;
  /**
   * Pause weights, in "extra characters" of speaking time added after a
   * word ending in that punctuation. Defaults: sentence 6, clause 3,
   * line break 8. Set all to 0 for a purely length-weighted spread.
   */
  sentencePause?: number;
  clausePause?: number;
  linePause?: number;
}

/** Rough spoken duration of a transcript at `wpm` words per minute. */
export function estimateDuration(transcript: string, wpm = 150): number {
  const words = splitCaptionWords(transcript).length;
  return words === 0 ? 0 : round3((words / clamp(wpm, 30, 400)) * 60);
}

interface Token {
  word: string;
  weight: number;
}

/**
 * Tokenise keeping line breaks as pause markers. Weight ≈ spoken length:
 * grapheme-ish character count (code points, so Bangla conjuncts are not
 * wildly over-counted) with a floor of 2 so short words ("a", "২") still
 * get visible time, plus the punctuation pause that follows the word.
 */
function tokenize(transcript: string, opts: Required<TimeWordsOptions>): Token[] {
  const tokens: Token[] = [];
  const lines = transcript.split(/\n+/);
  lines.forEach((line, lineIdx) => {
    const words = splitCaptionWords(line);
    words.forEach((word, wordIdx) => {
      let weight = Math.max(2, Array.from(normalizeWord(word) || word).length);
      if (/[।.!?…]["'”’)]?$/.test(word)) weight += opts.sentencePause;
      else if (/[,;:—–]["'”’)]?$/.test(word)) weight += opts.clausePause;
      const isLastOfLine = wordIdx === words.length - 1;
      if (isLastOfLine && lineIdx < lines.length - 1) weight += opts.linePause;
      tokens.push({ word, weight });
    });
  });
  return tokens;
}

/**
 * Spread `transcript` over `durationSec` seconds, word by word.
 *
 * Each word's share is proportional to its length plus a pause after
 * sentence/clause punctuation, so long words and sentence ends hold
 * longer — a much closer fit to real speech than an even split.
 * Guarantees: words are contiguous (word[i].end === word[i+1].start),
 * the first starts at startOffset and the last ends exactly at
 * startOffset + durationSec. If durationSec is missing/≤0 it is
 * estimated from wpm (see estimateDuration).
 */
export function timeWords(
  transcript: string,
  durationSec: number,
  options: TimeWordsOptions = {},
): TimedWord[] {
  const opts: Required<TimeWordsOptions> = {
    startOffset: Math.max(0, options.startOffset ?? 0),
    wpm: options.wpm ?? 150,
    sentencePause: Math.max(0, options.sentencePause ?? 6),
    clausePause: Math.max(0, options.clausePause ?? 3),
    linePause: Math.max(0, options.linePause ?? 8),
  };
  const tokens = tokenize(transcript ?? "", opts);
  if (tokens.length === 0) return [];

  const duration =
    Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : estimateDuration(transcript, opts.wpm);
  const totalWeight = tokens.reduce((sum, t) => sum + t.weight, 0);

  const words: TimedWord[] = [];
  let cursor = opts.startOffset;
  tokens.forEach((token, i) => {
    const isLast = i === tokens.length - 1;
    const end = isLast
      ? opts.startOffset + duration
      : cursor + (token.weight / totalWeight) * duration;
    words.push({
      word: token.word,
      start: round3(cursor),
      // Keep end > start even for a pathological tiny duration.
      end: round3(Math.max(end, cursor + 0.001)),
      index: i,
    });
    cursor = end;
  });
  return words;
}

export interface GroupCuesOptions {
  /** Max words per cue. Default 6 (short-form caption style). */
  maxWords?: number;
  /** Max characters per cue line. Default 42. */
  maxChars?: number;
  /** Max cue duration in seconds. Default 4. */
  maxDuration?: number;
  /**
   * Break a cue after sentence-ending punctuation even if it is short.
   * Default true — a cue never straddles a sentence boundary.
   */
  breakOnSentence?: boolean;
}

/** Group timed words into display cues. Word indices are preserved. */
export function groupIntoCues(
  words: TimedWord[],
  options: GroupCuesOptions = {},
): CaptionCue[] {
  const maxWords = Math.max(1, Math.floor(options.maxWords ?? 6));
  const maxChars = Math.max(8, Math.floor(options.maxChars ?? 42));
  const maxDuration = Math.max(0.2, options.maxDuration ?? 4);
  const breakOnSentence = options.breakOnSentence ?? true;

  const cues: CaptionCue[] = [];
  let current: TimedWord[] = [];

  const flush = () => {
    if (current.length === 0) return;
    cues.push({
      id: cues.length + 1,
      start: current[0].start,
      end: current[current.length - 1].end,
      text: current.map((w) => w.word).join(" "),
      words: current,
    });
    current = [];
  };

  for (const word of words) {
    if (current.length > 0) {
      const chars =
        current.reduce((n, w) => n + w.word.length + 1, 0) + word.word.length;
      const span = word.end - current[0].start;
      if (
        current.length >= maxWords ||
        chars > maxChars ||
        span > maxDuration
      ) {
        flush();
      }
    }
    current.push(word);
    if (breakOnSentence && /[।.!?…]["'”’)]?$/.test(word.word)) flush();
  }
  flush();
  return cues;
}

/** Convenience: transcript + duration → ready-to-render cues. */
export function captionsFromTranscript(
  transcript: string,
  durationSec: number,
  options: TimeWordsOptions & GroupCuesOptions = {},
): CaptionCue[] {
  return groupIntoCues(timeWords(transcript, durationSec, options), options);
}

/** Word being spoken at time `t` (seconds), or null in a gap / outside. */
export function wordAtTime(words: TimedWord[], t: number): TimedWord | null {
  // Binary search: last word with start <= t, then check t < its end.
  let lo = 0;
  let hi = words.length - 1;
  let found: TimedWord | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].start <= t) {
      found = words[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found && t < found.end ? found : null;
}

/** Cue on screen at time `t` (seconds), or null. */
export function cueAtTime(cues: CaptionCue[], t: number): CaptionCue | null {
  return cues.find((c) => t >= c.start && t < c.end) ?? null;
}

/* ------------------------------------------------------------------ */
/* 2. SRT parse / generate                                             */
/* ------------------------------------------------------------------ */

/** Seconds → "HH:MM:SS,mmm" (SRT timestamp). Negative clamps to 0. */
export function formatSrtTime(sec: number): string {
  const totalMs = Math.round(Math.max(0, Number.isFinite(sec) ? sec : 0) * 1000);
  const ms = totalMs % 1000;
  const s = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60;
  const h = Math.floor(totalMs / 3600000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`;
}

/**
 * "HH:MM:SS,mmm" (also "MM:SS.mmm", "." or "," separator) → seconds.
 * Returns NaN for anything that is not a timestamp.
 */
export function parseSrtTime(stamp: string): number {
  const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?[.,](\d{1,3})$/.exec(stamp.trim());
  if (!m) return NaN;
  const [, a, b, c, frac] = m;
  const ms = Number(frac.padEnd(3, "0"));
  // Three groups = HH:MM:SS; two groups = MM:SS.
  return c !== undefined
    ? Number(a) * 3600 + Number(b) * 60 + Number(c) + ms / 1000
    : Number(a) * 60 + Number(b) + ms / 1000;
}

const TIMING_LINE =
  /(\d+:\d{1,2}(?::\d{1,2})?[.,]\d{1,3})\s*-->\s*(\d+:\d{1,2}(?::\d{1,2})?[.,]\d{1,3})/;

/**
 * Parse SRT text into cues with per-word timings (words spread inside
 * each cue by the same length weighting as timeWords).
 *
 * Tolerant by design, because real-world SRTs are messy: BOM, CRLF,
 * missing/duplicate index numbers, "." instead of "," in timestamps,
 * a WEBVTT header, cue settings after the end time, and simple HTML
 * tags (<i>, <b>, <font …>) are all accepted; tags are stripped from
 * the text. Blocks without a parseable timing line are skipped.
 * Cues come back sorted by start, renumbered from 1, with end > start.
 */
export function parseSrt(srt: string): CaptionCue[] {
  if (!srt) return [];
  const clean = srt.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = clean.split(/\n{2,}/);
  const raw: { start: number; end: number; text: string }[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (/^WEBVTT/i.test(lines[0])) lines.shift();
    if (lines.length === 0) continue;
    // Optional numeric index line.
    if (/^\d+$/.test(lines[0])) lines.shift();
    if (lines.length === 0) continue;

    const timing = TIMING_LINE.exec(lines[0]);
    if (!timing) continue;
    const start = parseSrtTime(timing[1]);
    let end = parseSrtTime(timing[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end <= start) end = start + 0.04; // one frame minimum

    const text = lines
      .slice(1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    raw.push({ start: round3(start), end: round3(end), text });
  }

  raw.sort((a, b) => a.start - b.start);
  let wordIndex = 0;
  return raw.map((cue, i) => {
    const words = timeWords(cue.text, cue.end - cue.start, {
      startOffset: cue.start,
    }).map((w) => ({ ...w, index: wordIndex++ }));
    return { id: i + 1, start: cue.start, end: cue.end, text: cue.text, words };
  });
}

/**
 * Generate SRT text from cues. Cues are sorted by start and renumbered;
 * a cue with end ≤ start is given a one-frame (40 ms) duration so the
 * output is always valid. Empty input → "".
 */
export function generateSrt(cues: CaptionCue[]): string {
  const sorted = [...cues]
    .filter((c) => c.text.trim().length > 0)
    .sort((a, b) => a.start - b.start);
  if (sorted.length === 0) return "";
  return (
    sorted
      .map((cue, i) => {
        const end = cue.end > cue.start ? cue.end : cue.start + 0.04;
        return `${i + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(end)}\n${cue.text.trim()}`;
      })
      .join("\n\n") + "\n"
  );
}

/** Convenience: timed words → grouped cues → SRT text. */
export function wordsToSrt(
  words: TimedWord[],
  options: GroupCuesOptions = {},
): string {
  return generateSrt(groupIntoCues(words, options));
}

/** Convenience: transcript + duration → SRT text in one call. */
export function transcriptToSrt(
  transcript: string,
  durationSec: number,
  options: TimeWordsOptions & GroupCuesOptions = {},
): string {
  return generateSrt(captionsFromTranscript(transcript, durationSec, options));
}

/* ------------------------------------------------------------------ */
/* 3. Speech recognition wrapper (honest fallback)                     */
/* ------------------------------------------------------------------ */

export interface SpeechSegment {
  text: string;
  /** Seconds since start() when this final segment began (approx). */
  start: number;
  /** Seconds since start() when it was finalised (approx). */
  end: number;
}

export type SpeechErrorCode =
  | "unsupported"
  | "not-allowed"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "aborted"
  | "unknown";

export interface SpeechError {
  code: SpeechErrorCode;
  /** Human-readable, safe to show in the UI. */
  message: string;
  /** True when retrying as-is cannot help (no API / mic blocked). */
  fatal: boolean;
}

export interface SpeechRecognizerOptions {
  /** BCP-47 tag. Default "bn-BD" (ATLAS default); pass detectCaptionLang() output when known. */
  lang?: string;
  /** Keep listening across pauses (auto-restart). Default true. */
  continuous?: boolean;
  /** Report in-progress words via onInterim. Default true. */
  interimResults?: boolean;
  onFinal?: (segment: SpeechSegment, all: SpeechSegment[]) => void;
  onInterim?: (text: string) => void;
  onError?: (error: SpeechError) => void;
  onEnd?: (segments: SpeechSegment[]) => void;
}

export interface SpeechRecognizer {
  /** Whether the Web Speech API exists in this browser at all. */
  supported: boolean;
  /** Why not, when supported is false — show this, don't fake results. */
  unsupportedReason: string | null;
  readonly listening: boolean;
  /**
   * Begin listening. Returns false (and fires onError) when unsupported
   * or already listening. Never fabricates a transcript.
   */
  start: () => boolean;
  /** Stop and deliver final segments via onEnd. */
  stop: () => void;
  /** Stop immediately, discarding any interim text. */
  abort: () => void;
  /** Final segments collected so far. */
  segments: () => SpeechSegment[];
  /** Full final transcript so far (segments joined with spaces). */
  transcript: () => string;
}

/* Minimal structural types — the DOM lib has no SpeechRecognition. */
interface SpeechResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function speechRecognitionCtor():
  | (new () => SpeechRecognitionLike)
  | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function"
    ? (ctor as new () => SpeechRecognitionLike)
    : null;
}

/** True when this browser exposes the Web Speech API. */
export const isSpeechRecognitionSupported = (): boolean =>
  speechRecognitionCtor() !== null;

const UNSUPPORTED_REASON =
  "Speech recognition is not available in this browser (the Web Speech " +
  "API ships in Chrome/Edge, not Firefox). Paste the transcript or " +
  "import an SRT file instead — captions will be timed from that.";

const ERROR_MESSAGES: Record<string, SpeechError> = {
  "not-allowed": {
    code: "not-allowed",
    message:
      "Microphone permission was denied. Allow mic access for this site, " +
      "or paste the transcript / import an SRT instead.",
    fatal: true,
  },
  "service-not-allowed": {
    code: "not-allowed",
    message:
      "The browser blocked the speech service. Paste the transcript or " +
      "import an SRT instead.",
    fatal: true,
  },
  "no-speech": {
    code: "no-speech",
    message: "No speech was heard. Check the microphone and try again.",
    fatal: false,
  },
  "audio-capture": {
    code: "audio-capture",
    message: "No working microphone was found.",
    fatal: true,
  },
  network: {
    code: "network",
    message:
      "Speech recognition needs a network connection in this browser " +
      "and the request failed. Paste the transcript or import an SRT.",
    fatal: false,
  },
  aborted: { code: "aborted", message: "Listening was cancelled.", fatal: false },
};

/**
 * Create a mic dictation recognizer.
 *
 * Honest-fallback contract: if the API is missing, `supported` is false,
 * `unsupportedReason` explains the alternative, start() returns false
 * and fires onError({code:"unsupported", fatal:true}). No transcript is
 * ever invented. Note this listens to the microphone only — it cannot
 * transcribe an uploaded video/audio file.
 *
 * Segment times are wall-clock approximations (when the browser
 * finalised each phrase), good enough to seed timeWords()/cues, not
 * frame-accurate alignment.
 */
export function createSpeechRecognizer(
  options: SpeechRecognizerOptions = {},
): SpeechRecognizer {
  const Ctor = speechRecognitionCtor();
  const collected: SpeechSegment[] = [];
  let recognition: SpeechRecognitionLike | null = null;
  let listening = false;
  let wantListening = false;
  let startedAt = 0;
  let segmentBeganAt = 0;
  let fatalError = false;

  const elapsed = () =>
    startedAt === 0 ? 0 : round3((performance.now() - startedAt) / 1000);

  const finish = () => {
    listening = false;
    wantListening = false;
    options.onEnd?.([...collected]);
  };

  const api: SpeechRecognizer = {
    supported: Ctor !== null,
    unsupportedReason: Ctor === null ? UNSUPPORTED_REASON : null,
    get listening() {
      return listening;
    },
    segments: () => [...collected],
    transcript: () => collected.map((s) => s.text).join(" "),

    start: () => {
      if (Ctor === null) {
        options.onError?.({
          code: "unsupported",
          message: UNSUPPORTED_REASON,
          fatal: true,
        });
        return false;
      }
      if (listening) return false;

      recognition = new Ctor();
      recognition.lang = options.lang ?? "bn-BD";
      recognition.continuous = options.continuous ?? true;
      recognition.interimResults = options.interimResults ?? true;
      recognition.maxAlternatives = 1;
      fatalError = false;
      wantListening = true;
      startedAt = performance.now();
      segmentBeganAt = 0;

      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0].transcript.trim();
          if (!text) continue;
          if (result.isFinal) {
            const segment: SpeechSegment = {
              text,
              start: segmentBeganAt,
              end: Math.max(elapsed(), segmentBeganAt + 0.04),
            };
            collected.push(segment);
            segmentBeganAt = segment.end;
            options.onFinal?.(segment, [...collected]);
          } else {
            interim += (interim ? " " : "") + text;
          }
        }
        if (interim) options.onInterim?.(interim);
      };

      recognition.onerror = (event) => {
        const mapped =
          ERROR_MESSAGES[event.error ?? ""] ??
          ({
            code: "unknown",
            message: `Speech recognition failed (${event.error ?? "unknown error"}).`,
            fatal: false,
          } as SpeechError);
        if (mapped.fatal) fatalError = true;
        // "no-speech" fires routinely during pauses in continuous mode;
        // the onend restart below handles it, so don't alarm the UI.
        if (!(mapped.code === "no-speech" && wantListening)) {
          options.onError?.(mapped);
        }
      };

      recognition.onend = () => {
        // Chrome ends the session after silence even in continuous mode;
        // restart transparently while the caller still wants listening.
        if (wantListening && !fatalError && recognition) {
          try {
            recognition.start();
            return;
          } catch {
            /* fall through to finish */
          }
        }
        finish();
      };

      try {
        recognition.start();
      } catch {
        wantListening = false;
        options.onError?.({
          code: "unknown",
          message: "Could not start speech recognition.",
          fatal: false,
        });
        return false;
      }
      listening = true;
      return true;
    },

    stop: () => {
      wantListening = false;
      recognition?.stop();
      if (!listening) return;
      // onend normally fires and calls finish(); guard if it never does.
      setTimeout(() => {
        if (listening && !wantListening) finish();
      }, 600);
    },

    abort: () => {
      wantListening = false;
      recognition?.abort();
      if (listening) finish();
    },
  };
  return api;
}

/* ------------------------------------------------------------------ */
/* 4. Keyword detection                                                */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set<string>([
  // English function words
  "the", "a", "an", "and", "or", "but", "if", "then", "else", "of", "at",
  "by", "for", "with", "about", "into", "through", "after", "over",
  "between", "out", "against", "during", "without", "before", "under",
  "around", "among", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "shall",
  "should", "can", "could", "may", "might", "must", "i", "you", "he",
  "she", "it", "we", "they", "me", "him", "her", "us", "them", "my",
  "your", "his", "its", "our", "their", "this", "that", "these", "those",
  "am", "as", "in", "on", "to", "from", "so", "than", "too", "very",
  "just", "not", "no", "yes", "what", "which", "who", "whom", "when",
  "where", "why", "how", "all", "any", "each", "more", "most", "other",
  "some", "such", "only", "own", "same", "also", "now", "here", "there",
  // Bangla function words
  "এবং", "ও", "আর", "কিন্তু", "যদি", "তবে", "তাহলে", "যে", "যা", "যার",
  "যাকে", "এই", "সেই", "এটা", "সেটা", "এটি", "সেটি", "আমি", "তুমি",
  "আপনি", "সে", "তারা", "আমরা", "আমার", "তোমার", "আপনার", "তার",
  "তাদের", "আমাদের", "হয়", "হবে", "হলো", "হয়েছে", "হচ্ছে", "ছিল",
  "আছে", "নেই", "না", "কি", "কী", "কেন", "কখন", "কোথায়", "কীভাবে",
  "কোন", "কোনো", "সব", "প্রতিটি", "থেকে", "জন্য", "সাথে", "দিয়ে",
  "করে", "করা", "করতে", "করো", "করবে", "হতে", "হয়ে", "এর", "কে",
  "তে", "য়", "একটি", "একটা", "দুটি", "বা", "অথবা", "তাই", "কারণ",
  "যখন", "তখন", "এখন", "আজ", "খুব", "অনেক", "আরো", "আরও", "শুধু",
  "মাত্র", "প্রায়", "মতো", "মত", "পর", "আগে", "পরে", "উপরে", "নিচে",
]);

export interface DetectKeywordsOptions {
  /** Max keywords returned. Default 12. */
  limit?: number;
  /** Words the caller cares about (topic terms); big score boost. */
  boost?: string[];
  /** Extra stopwords to exclude (normalised before use). */
  extraStopwords?: string[];
  /** Minimum normalised length for a candidate. Default 3. */
  minLength?: number;
}

const hasDigit = (w: string): boolean => /[0-9০-৯]/.test(w);
const isCapitalised = (w: string): boolean =>
  /^[A-Z][a-z]/.test(w) || /^[A-Z]{2,}$/.test(w);

/**
 * Rank the keywords of a transcript (string) or timed word list.
 *
 * Score is deliberately transparent, no black box:
 *   base      = count × (1 + min(len,12)/12)     longer + frequent wins
 *   + 2.0     if the word contains a digit or %  ("100%", "২ মার্ক"→"২")
 *   + 1.5     if capitalised / ALL-CAPS in the source (names, terms)
 *   + 1.0     if it appears in quotes in the source
 *   + 5.0     if it is in the caller's boost list
 * Stopwords (EN + BN) and words shorter than minLength are excluded,
 * except boosted words and digit words, which are always kept.
 * Sorted by score desc, then first occurrence.
 */
export function detectKeywords(
  input: string | TimedWord[],
  options: DetectKeywordsOptions = {},
): KeywordHit[] {
  const limit = Math.max(1, Math.floor(options.limit ?? 12));
  const minLength = Math.max(1, Math.floor(options.minLength ?? 3));
  const boost = new Set((options.boost ?? []).map(normalizeWord).filter(Boolean));
  const stop = new Set(STOPWORDS);
  for (const w of options.extraStopwords ?? []) stop.add(normalizeWord(w));

  const words: { surface: string; index: number; start?: number }[] =
    typeof input === "string"
      ? splitCaptionWords(input).map((surface, index) => ({ surface, index }))
      : input.map((w) => ({ surface: w.word, index: w.index, start: w.start }));

  interface Acc {
    forms: Map<string, number>;
    count: number;
    indices: number[];
    times: number[];
    digit: boolean;
    capitalised: boolean;
    quoted: boolean;
    firstIndex: number;
  }
  const acc = new Map<string, Acc>();

  for (const { surface, index, start } of words) {
    const normalized = normalizeWord(surface);
    if (!normalized) continue;
    const digit = hasDigit(normalized);
    if (!boost.has(normalized) && !digit) {
      if (stop.has(normalized)) continue;
      if (Array.from(normalized).length < minLength) continue;
    }
    let entry = acc.get(normalized);
    if (!entry) {
      entry = {
        forms: new Map(),
        count: 0,
        indices: [],
        times: [],
        digit: false,
        capitalised: false,
        quoted: false,
        firstIndex: index,
      };
      acc.set(normalized, entry);
    }
    const form = surface.replace(/^["'“”‘’([{<]+|["'“”‘’)\]}>।.!?,;:]+$/gu, "");
    entry.forms.set(form, (entry.forms.get(form) ?? 0) + 1);
    entry.count += 1;
    entry.indices.push(index);
    if (start !== undefined) entry.times.push(start);
    entry.digit = entry.digit || digit || normalized.includes("%");
    entry.capitalised = entry.capitalised || isCapitalised(surface);
    entry.quoted = entry.quoted || /^["'“‘]/.test(surface);
  }

  const hits: (KeywordHit & { firstIndex: number })[] = [];
  for (const [normalized, e] of acc) {
    const len = Array.from(normalized).length;
    let score = e.count * (1 + Math.min(len, 12) / 12);
    if (e.digit) score += 2;
    if (e.capitalised) score += 1.5;
    if (e.quoted) score += 1;
    if (boost.has(normalized)) score += 5;
    const word =
      [...e.forms.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? normalized;
    hits.push({
      word,
      normalized,
      count: e.count,
      score: round3(score),
      indices: e.indices,
      times: e.times,
      firstIndex: e.firstIndex,
    });
  }

  return hits
    .sort((a, b) => b.score - a.score || a.firstIndex - b.firstIndex)
    .slice(0, limit)
    .map(({ firstIndex: _firstIndex, ...hit }) => hit);
}

/**
 * Return a copy of `words` with isKeyword set on every occurrence of the
 * given keywords (KeywordHit[] or plain strings). Input is not mutated.
 */
export function markKeywords(
  words: TimedWord[],
  keywords: KeywordHit[] | string[],
): TimedWord[] {
  const set = new Set(
    keywords.map((k) => (typeof k === "string" ? normalizeWord(k) : k.normalized)),
  );
  return words.map((w) => ({ ...w, isKeyword: set.has(normalizeWord(w.word)) }));
}

/**
 * The single best hero keyword inside one cue (for the small-line +
 * hero-keyword caption style), or null when the cue has no candidate.
 */
export function heroKeyword(
  cue: CaptionCue,
  options: DetectKeywordsOptions = {},
): KeywordHit | null {
  return detectKeywords(cue.words, { ...options, limit: 1 })[0] ?? null;
}
