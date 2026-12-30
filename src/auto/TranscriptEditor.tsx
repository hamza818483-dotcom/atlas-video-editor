import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * TranscriptEditor — Module 11/22 (src/auto)
 * React transcript word editor: click a word to seek, double-click (or
 * Enter / F2) to correct it. Self-contained: works uncontrolled with demo
 * Bangla data, or controlled via props.
 *
 *   <TranscriptEditor
 *     words={[{ text: 'কোষ', start: 0, end: 0.4, confidence: 0.92 }]}
 *     currentTime={t} isPlaying={playing}
 *     onSeek={(sec) => video.currentTime = sec}
 *     onChange={(words) => save(words)}
 *     onAdd={(plainText) => addToProject(plainText)} />
 */

export interface TranscriptWordInput {
  id?: string;
  /** Word text. `word` is accepted as an alias (Whisper-style output). */
  text?: string;
  word?: string;
  start: number;
  end: number;
  /** 0..1 speech-recognition confidence, when available. */
  confidence?: number;
  speaker?: string;
}

export interface TranscriptWord {
  id: string;
  text: string;
  start: number;
  end: number;
  confidence?: number;
  speaker?: string;
  /** True once the user has corrected this word. */
  corrected?: boolean;
  /** Text before the first correction, for one-click restore. */
  original?: string;
}

export interface TranscriptEditorProps {
  words?: TranscriptWordInput[];
  /** Controlled playhead (seconds). Omit for the built-in simulated player. */
  currentTime?: number;
  isPlaying?: boolean;
  duration?: number;
  onSeek?: (seconds: number, word?: TranscriptWord) => void;
  onPlayPause?: (playing: boolean) => void;
  /** Fired after every correction / insert / delete / replace / undo / redo. */
  onChange?: (words: TranscriptWord[]) => void;
  onWordCorrect?: (word: TranscriptWord, previousText: string) => void;
  /** Project convention: send the plain transcript text to the timeline. */
  onAdd?: (t: string) => void;
}

/* ------------------------------------------------------------------ demo */

const DEMO_SENTENCES: Array<{ start: number; speaker: string; text: string }> = [
  { start: 0, speaker: 'বক্তা ১', text: 'আজকে আমরা কোষের গঠন নিয়ে আলোচনা করব।' },
  { start: 4.2, speaker: 'বক্তা ১', text: 'মাইটোকনড্রিয়াকে কোষের পাওয়ার হাউস বলা হয় কারণ এখানে শক্তি উৎপন্ন হয়।' },
  { start: 10.5, speaker: 'বক্তা ১', text: 'রাইবোজোমে প্রোটিন তৈরি হয় আর গলজি বস্তু তা প্যাকেজ করে।' },
  { start: 16.8, speaker: 'বক্তা ১', text: 'নিউক্লিয়াসের ভেতরে ডিএনএ থাকে যা বংশগতির তথ্য বহন করে।' },
  { start: 22.4, speaker: 'বক্তা ১', text: 'পরীক্ষায় এই টপিক থেকে প্রতি বছরই প্রশ্ন আসে তাই ভালো করে পড়ো।' },
];

/** Deterministic pseudo-confidence so the demo is stable across renders. */
function demoConfidence(index: number, text: string): number {
  const seed = (index * 37 + text.length * 13) % 100;
  if (text.includes('মাইটোকনড্রিয়া')) return 0.52;
  if (seed < 14) return 0.58 + seed / 200;
  if (seed < 34) return 0.74 + seed / 400;
  return 0.9 + (seed % 10) / 100;
}

function buildDemoWords(): TranscriptWord[] {
  const out: TranscriptWord[] = [];
  DEMO_SENTENCES.forEach((sentence) => {
    let cursor = sentence.start;
    sentence.text.split(/\s+/).filter(Boolean).forEach((text) => {
      const span = Math.max(0.28, Math.min(0.72, text.length * 0.07));
      out.push({
        id: `w${out.length}`,
        text,
        start: Number(cursor.toFixed(2)),
        end: Number((cursor + span).toFixed(2)),
        confidence: demoConfidence(out.length, text),
        speaker: sentence.speaker,
      });
      cursor += span + 0.06;
    });
  });
  return out;
}

function normalize(input: TranscriptWordInput[]): TranscriptWord[] {
  return input
    .map((w, i) => ({
      id: w.id ?? `w${i}`,
      text: (w.text ?? w.word ?? '').trim(),
      start: Math.max(0, w.start || 0),
      end: Math.max(w.start || 0, w.end || w.start || 0),
      confidence: w.confidence,
      speaker: w.speaker,
    }))
    .filter((w) => w.text.length > 0)
    .sort((a, b) => a.start - b.start);
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds || 0);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

const LOW_CONFIDENCE = 0.7;

/* ----------------------------------------------------------------- icons */

function Icon({ d, size = 14 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* -------------------------------------------------------------- component */

export default function TranscriptEditor(props: TranscriptEditorProps) {
  const { onSeek, onPlayPause, onChange, onWordCorrect, onAdd } = props;
  const controlledTime = props.currentTime !== undefined;

  const [words, setWords] = useState<TranscriptWord[]>(() =>
    props.words ? normalize(props.words) : buildDemoWords(),
  );
  const [internalTime, setInternalTime] = useState(0);
  const [internalPlaying, setInternalPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [follow, setFollow] = useState(true);
  const [showLow, setShowLow] = useState(true);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [notice, setNotice] = useState('শব্দে ক্লিক করলে সেই সময়ে যাবে, ডাবল-ক্লিক করলে শব্দ ঠিক করা যাবে।');
  const [past, setPast] = useState<TranscriptWord[][]>([]);
  const [future, setFuture] = useState<TranscriptWord[][]>([]);

  const wordRefs = useRef(new Map<string, HTMLButtonElement>());
  const editRef = useRef<HTMLInputElement | null>(null);

  const time = controlledTime ? (props.currentTime as number) : internalTime;
  const playing = props.isPlaying !== undefined ? props.isPlaying : internalPlaying;
  const duration = props.duration ?? (words.length ? words[words.length - 1].end : 0);

  /* Sync controlled words when the parent hands us a genuinely new list. */
  const propsWords = props.words;
  useEffect(() => {
    if (!propsWords) return;
    setWords((prev) => {
      const next = normalize(propsWords);
      const same =
        next.length === prev.length &&
        next.every((w, i) => w.text === prev[i].text && w.start === prev[i].start);
      return same ? prev : next;
    });
  }, [propsWords]);

  /* Simulated playhead for uncontrolled use. */
  useEffect(() => {
    if (!playing || controlledTime) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setInternalTime((t) => {
        const next = t + dt;
        if (next >= duration) {
          setInternalPlaying(false);
          return duration;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, controlledTime, duration]);

  const activeWord = useMemo(
    () => words.find((w) => time >= w.start && time < w.end) ?? null,
    [words, time],
  );
  const selected = words.find((w) => w.id === selectedId) ?? null;
  const correctedCount = words.filter((w) => w.corrected).length;
  const lowWords = useMemo(
    () => words.filter((w) => w.confidence !== undefined && w.confidence < LOW_CONFIDENCE),
    [words],
  );
  const matchCount = useMemo(() => {
    const q = query.trim();
    return q ? words.filter((w) => w.text.includes(q)).length : 0;
  }, [words, query]);

  /* Keep the spoken word in view while playing. */
  useEffect(() => {
    if (!follow || !playing || !activeWord || editingId) return;
    wordRefs.current
      .get(activeWord.id)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeWord, follow, playing, editingId]);

  useEffect(() => {
    if (editingId) {
      editRef.current?.focus();
      editRef.current?.select();
    }
  }, [editingId]);

  /* ------------------------------------------------------------ actions */

  function commit(next: TranscriptWord[], message: string) {
    setPast((p) => [...p.slice(-49), words]);
    setFuture([]);
    setWords(next);
    onChange?.(next);
    setNotice(message);
  }

  function seek(seconds: number, word?: TranscriptWord) {
    const clamped = Math.max(0, Math.min(duration || seconds, seconds));
    if (!controlledTime) setInternalTime(clamped);
    onSeek?.(clamped, word);
  }

  function togglePlay() {
    const next = !playing;
    if (!controlledTime) {
      if (next && internalTime >= duration) setInternalTime(0);
      setInternalPlaying(next);
    }
    onPlayPause?.(next);
  }

  function onWordClick(word: TranscriptWord) {
    setSelectedId(word.id);
    seek(word.start, word);
    setNotice(`“${word.text}” — ${formatTime(word.start)} থেকে চালু হলো। ঠিক করতে ডাবল-ক্লিক করো।`);
  }

  function startEdit(word: TranscriptWord) {
    setSelectedId(word.id);
    setEditingId(word.id);
    setDraft(word.text);
  }

  function saveEdit() {
    if (!editingId) return;
    const word = words.find((w) => w.id === editingId);
    const text = draft.trim();
    setEditingId(null);
    if (!word || !text || text === word.text) return;
    const fixed: TranscriptWord = {
      ...word,
      text,
      corrected: true,
      original: word.original ?? word.text,
      confidence: 1,
    };
    commit(
      words.map((w) => (w.id === word.id ? fixed : w)),
      `সংশোধন হলো: “${word.text}” → “${text}”`,
    );
    onWordCorrect?.(fixed, word.text);
  }

  function restoreWord(word: TranscriptWord) {
    if (!word.original) return;
    commit(
      words.map((w) =>
        w.id === word.id ? { ...w, text: word.original as string, corrected: false, original: undefined } : w,
      ),
      `আগের শব্দ ফিরে এলো: “${word.original}”`,
    );
  }

  function deleteWord(word: TranscriptWord) {
    commit(words.filter((w) => w.id !== word.id), `“${word.text}” মুছে গেল।`);
    setSelectedId(null);
    setEditingId(null);
  }

  function insertAfter(word: TranscriptWord) {
    const index = words.findIndex((w) => w.id === word.id);
    const nextWord = words[index + 1];
    const start = word.end;
    const end = nextWord ? Math.max(start + 0.05, Math.min(nextWord.start, start + 0.4)) : start + 0.4;
    const inserted: TranscriptWord = {
      id: `w${Date.now().toString(36)}${index}`,
      text: 'নতুন',
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      speaker: word.speaker,
      corrected: true,
    };
    const next = [...words.slice(0, index + 1), inserted, ...words.slice(index + 1)];
    commit(next, 'নতুন শব্দ যোগ হলো — এখনই লিখে ঠিক করে নাও।');
    setSelectedId(inserted.id);
    setEditingId(inserted.id);
    setDraft(inserted.text);
  }

  function nudge(word: TranscriptWord, field: 'start' | 'end', delta: number) {
    const value = Math.max(0, Number((word[field] + delta).toFixed(2)));
    const updated =
      field === 'start'
        ? { ...word, start: Math.min(value, word.end) }
        : { ...word, end: Math.max(value, word.start) };
    commit(
      words.map((w) => (w.id === word.id ? updated : w)),
      `${field === 'start' ? 'শুরু' : 'শেষ'} সময়: ${formatTime(updated[field])}`,
    );
    if (field === 'start') seek(updated.start, updated);
  }

  function replaceAll() {
    const q = query.trim();
    const r = replacement.trim();
    if (!q || !matchCount) return;
    let changed = 0;
    const next = words.map((w) => {
      if (!w.text.includes(q)) return w;
      changed += 1;
      return {
        ...w,
        text: w.text.split(q).join(r),
        corrected: true,
        original: w.original ?? w.text,
        confidence: 1,
      };
    });
    commit(next, `${changed}টি শব্দে “${q}” বদলে “${r || '(খালি)'}” হলো।`);
  }

  function jumpToNextLow() {
    if (!lowWords.length) {
      setNotice('কম নিশ্চয়তার কোনো শব্দ নেই — সব ঠিক আছে।');
      return;
    }
    const from = selected ? words.findIndex((w) => w.id === selected.id) : -1;
    const target =
      lowWords.find((w) => words.findIndex((x) => x.id === w.id) > from) ?? lowWords[0];
    setSelectedId(target.id);
    seek(target.start, target);
    wordRefs.current.get(target.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setNotice(
      `কম নিশ্চয়তা: “${target.text}” (${Math.round((target.confidence ?? 0) * 100)}%) — শুনে যাচাই করো।`,
    );
  }

  function undo() {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture((f) => [words, ...f]);
    setWords(previous);
    onChange?.(previous);
    setNotice('আগের অবস্থায় ফিরে গেল (আনডু)।');
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast((p) => [...p, words]);
    setWords(next);
    onChange?.(next);
    setNotice('আবার প্রয়োগ হলো (রিডু)।');
  }

  function plainText(): string {
    return words.map((w) => w.text).join(' ');
  }

  async function copyText(kind: 'plain' | 'srt') {
    const srtTime = (sec: number) => {
      const ms = Math.round((sec % 1) * 1000);
      const total = Math.floor(sec);
      const pad = (n: number, l = 2) => String(n).padStart(l, '0');
      return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)},${pad(ms, 3)}`;
    };
    const text =
      kind === 'plain'
        ? plainText()
        : segments
            .map((seg, i) => `${i + 1}\n${srtTime(seg.start)} --> ${srtTime(seg.end)}\n${seg.words.map((w) => w.text).join(' ')}`)
            .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setNotice(kind === 'plain' ? 'পুরো ট্রান্সক্রিপ্ট কপি হলো।' : 'SRT সাবটাইটেল কপি হলো।');
    } catch {
      setNotice('কপি করা যায়নি — ব্রাউজার অনুমতি দেয়নি।');
    }
  }

  /* ----------------------------------------------------------- segments */

  const segments = useMemo(() => {
    const out: Array<{ start: number; end: number; speaker?: string; words: TranscriptWord[] }> = [];
    words.forEach((word, i) => {
      const prev = words[i - 1];
      const breaks =
        !prev ||
        prev.speaker !== word.speaker ||
        word.start - prev.end > 1 ||
        /[।.?!]$/.test(prev.text);
      if (breaks) out.push({ start: word.start, end: word.end, speaker: word.speaker, words: [word] });
      else {
        const seg = out[out.length - 1];
        seg.words.push(word);
        seg.end = word.end;
      }
    });
    return out;
  }, [words]);

  function onWordKeyDown(event: React.KeyboardEvent, word: TranscriptWord, index: number) {
    if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      startEdit(word);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const target = words[index + (event.key === 'ArrowRight' ? 1 : -1)];
      if (target) {
        setSelectedId(target.id);
        wordRefs.current.get(target.id)?.focus();
      }
    } else if (event.key === 'Delete' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      deleteWord(word);
    }
  }

  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40';
  const chip = 'rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-400';

  /* ----------------------------------------------------------------- UI */

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-xl">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-2 border-b border-zinc-800 px-4 py-3">
        <div className="mr-auto">
          <h2 className="text-sm font-bold leading-tight">ট্রান্সক্রিপ্ট সম্পাদক</h2>
          <p className="text-[11px] text-zinc-500">শব্দে ক্লিক = সেই সময়ে যাও · ডাবল-ক্লিক = শব্দ ঠিক করো</p>
        </div>
        <span className={chip}>মোট শব্দ {words.length}</span>
        <span className={chip}>সংশোধিত {correctedCount}</span>
        <button type="button" onClick={jumpToNextLow} className={`${btn} ${lowWords.length ? 'border-amber-500/40 text-amber-300' : ''}`}>
          কম নিশ্চয়তা {lowWords.length}টি — পরেরটা দেখাও
        </button>
        <button type="button" onClick={undo} disabled={!past.length} className={btn} title="আনডু">
          <Icon d="M9 14 4 9l5-5" /><Icon d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </button>
        <button type="button" onClick={redo} disabled={!future.length} className={btn} title="রিডু">
          <Icon d="m15 14 5-5-5-5" /><Icon d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </button>
      </header>

      {/* Player bar */}
      <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-2.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'থামাও' : 'চালাও'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white transition hover:bg-violet-500"
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.04 1.04 0 0 0 8 5.14Z" />
            </svg>
          )}
        </button>
        <button type="button" onClick={() => seek(0)} className={btn} title="শুরু থেকে">
          <Icon d="M3 12a9 9 0 1 0 2.64-6.36" /><Icon d="M3 4v5h5" />
        </button>
        <span className="shrink-0 font-mono text-xs text-zinc-400">
          {formatTime(time)} <span className="text-zinc-600">/ {formatTime(duration)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.01}
          value={Math.min(time, duration || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="সময় বেছে নাও"
          className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-violet-500"
        />
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-zinc-400">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="accent-violet-500" />
          চলমান শব্দ অনুসরণ
        </label>
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-zinc-400">
          <input type="checkbox" checked={showLow} onChange={(e) => setShowLow(e.target.checked)} className="accent-amber-500" />
          সন্দেহজনক শব্দ চিহ্নিত
        </label>
      </div>

      {/* Find & replace */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 px-4 py-2.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="শব্দ খোঁজো…"
          className="w-36 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-violet-500"
        />
        <span className="text-[11px] text-zinc-500">{query.trim() ? `${matchCount}টি মিলেছে` : ''}</span>
        <Icon d="M5 12h14" />
        <input
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          placeholder="সঠিক শব্দ…"
          className="w-36 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-violet-500"
        />
        <button type="button" onClick={replaceAll} disabled={!matchCount} className={btn}>
          সব বদলে দাও
        </button>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => copyText('plain')} className={btn}>লেখা কপি</button>
          <button type="button" onClick={() => copyText('srt')} className={btn}>SRT কপি</button>
          {onAdd && (
            <button
              type="button"
              onClick={() => { onAdd(plainText()); setNotice('ট্রান্সক্রিপ্ট প্রজেক্টে যোগ হলো।'); }}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
            >
              প্রজেক্টে যোগ করো
            </button>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* Transcript */}
        <div className="max-h-[520px] min-h-[240px] overflow-y-auto px-4 py-3">
          {words.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">
              কোনো ট্রান্সক্রিপ্ট নেই — আগে অডিও থেকে লেখা তৈরি করো।
            </p>
          ) : (
            segments.map((segment, segIndex) => (
              <div key={`${segment.start}-${segIndex}`} className="mb-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => seek(segment.start, segment.words[0])}
                  title="এই অংশ থেকে চালাও"
                  className="h-fit shrink-0 rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-violet-300 transition hover:bg-zinc-800"
                >
                  {formatTime(segment.start)}
                </button>
                <div className="min-w-0">
                  {segment.speaker && (
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      {segment.speaker}
                    </p>
                  )}
                  <p className="text-[15px] leading-8">
                    {segment.words.map((word) => {
                      const index = words.indexOf(word);
                      const isActive = activeWord?.id === word.id;
                      const isSelected = selectedId === word.id;
                      const isLow =
                        showLow && word.confidence !== undefined && word.confidence < LOW_CONFIDENCE;
                      const isMatch = query.trim().length > 0 && word.text.includes(query.trim());

                      if (editingId === word.id) {
                        return (
                          <span key={word.id} className="mx-0.5 inline-flex items-center gap-1 align-middle">
                            <input
                              ref={editRef}
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEdit();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              onBlur={saveEdit}
                              aria-label="সঠিক শব্দ লেখো"
                              style={{ width: `${Math.max(4, draft.length + 2)}ch` }}
                              className="rounded-md border border-violet-500 bg-zinc-900 px-1.5 py-0.5 text-[15px] text-white outline-none ring-2 ring-violet-500/30"
                            />
                          </span>
                        );
                      }

                      return (
                        <button
                          key={word.id}
                          ref={(el) => {
                            if (el) wordRefs.current.set(word.id, el);
                            else wordRefs.current.delete(word.id);
                          }}
                          type="button"
                          onClick={() => onWordClick(word)}
                          onDoubleClick={() => startEdit(word)}
                          onKeyDown={(e) => onWordKeyDown(e, word, index)}
                          title={`${formatTime(word.start)} – ${formatTime(word.end)}${
                            word.confidence !== undefined
                              ? ` · নিশ্চয়তা ${Math.round(word.confidence * 100)}%`
                              : ''
                          }${word.original ? ` · আগে ছিল: ${word.original}` : ''}`}
                          className={[
                            'mx-px rounded-md px-1 py-0.5 align-baseline transition',
                            isActive
                              ? 'bg-violet-600 font-semibold text-white'
                              : isSelected
                                ? 'bg-zinc-800 text-white ring-1 ring-violet-500/60'
                                : isMatch
                                  ? 'bg-amber-500/25 text-amber-100'
                                  : 'text-zinc-200 hover:bg-zinc-800',
                            isLow && !isActive
                              ? 'text-amber-300 underline decoration-amber-500 decoration-dotted decoration-2 underline-offset-4'
                              : '',
                            word.corrected && !isActive ? 'text-emerald-300' : '',
                          ].join(' ')}
                        >
                          {word.text}
                        </button>
                      );
                    })}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Selected-word panel */}
        <aside className="border-t border-zinc-800 px-4 py-3 lg:border-l lg:border-t-0">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">নির্বাচিত শব্দ</h3>
          {selected ? (
            <div className="space-y-3">
              <div>
                <p className="break-words text-lg font-bold leading-snug">{selected.text}</p>
                {selected.original && (
                  <p className="text-xs text-zinc-500">আগে ছিল: <span className="line-through">{selected.original}</span></p>
                )}
                <p className="mt-1 font-mono text-xs text-zinc-400">
                  {formatTime(selected.start)} – {formatTime(selected.end)}
                  {selected.confidence !== undefined && (
                    <span className={selected.confidence < LOW_CONFIDENCE ? ' text-amber-300' : ' text-zinc-500'}>
                      {' '}· নিশ্চয়তা {Math.round(selected.confidence * 100)}%
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => startEdit(selected)} className={`${btn} border-violet-500/50 text-violet-200`}>
                  <Icon d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /> শব্দ ঠিক করো
                </button>
                <button type="button" onClick={() => seek(selected.start, selected)} className={btn}>
                  এখান থেকে শোনো
                </button>
                <button type="button" onClick={() => insertAfter(selected)} className={btn}>
                  <Icon d="M12 5v14M5 12h14" /> পরে শব্দ যোগ
                </button>
                {selected.original && (
                  <button type="button" onClick={() => restoreWord(selected)} className={btn}>
                    আগেরটা ফেরত
                  </button>
                )}
                <button type="button" onClick={() => deleteWord(selected)} className={`${btn} border-red-500/40 text-red-300 hover:bg-red-500/10`}>
                  <Icon d="M3 6h18M8 6V4h8v2m1 0-1 14H8L7 6" /> মুছে ফেলো
                </button>
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                <p className="text-[11px] font-semibold text-zinc-400">সময় ঠিক করো (±০.১ সেকেন্ড)</p>
                {(['start', 'end'] as const).map((field) => (
                  <div key={field} className="flex items-center gap-2">
                    <span className="w-10 text-xs text-zinc-500">{field === 'start' ? 'শুরু' : 'শেষ'}</span>
                    <button type="button" onClick={() => nudge(selected, field, -0.1)} className={btn}>−০.১</button>
                    <span className="flex-1 text-center font-mono text-xs">{formatTime(selected[field])}</span>
                    <button type="button" onClick={() => nudge(selected, field, 0.1)} className={btn}>+০.১</button>
                  </div>
                ))}
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-600">
                কীবোর্ড: ← → পাশের শব্দ · Enter/F2 ঠিক করো · Ctrl+Delete মুছে ফেলো ·
                সম্পাদনার সময় Enter = সংরক্ষণ, Esc = বাতিল।
              </p>
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-zinc-500">
              যেকোনো শব্দে ক্লিক করলে সেখান থেকে ভিডিও চলবে আর শব্দটা এখানে আসবে —
              তারপর বানান ঠিক করা, সময় সরানো বা শব্দ যোগ-বিয়োগ করা যাবে।
            </p>
          )}

          <div className="mt-4 space-y-1.5 border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
            <p><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-violet-600 align-middle" /> এখন যে শব্দটা বলা হচ্ছে</p>
            <p><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-amber-500/70 align-middle" /> সন্দেহজনক — শুনে যাচাই করো</p>
            <p><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/70 align-middle" /> তুমি সংশোধন করেছ</p>
          </div>
        </aside>
      </div>

      <footer className="border-t border-zinc-800 px-4 py-2 text-xs text-zinc-400" role="status">
        {notice}
      </footer>
    </section>
  );
}
