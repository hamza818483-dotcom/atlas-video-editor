import { useEffect, useId, useMemo, useRef, useState } from 'react';

interface WordCaptionsProps {
  onAdd?: (t: string) => void;
}

interface TimedWord {
  text: string;
  index: number;
  start: number;
  end: number;
}

interface Cue {
  index: number;
  words: TimedWord[];
  text: string;
  start: number;
  end: number;
}

const HERO_ORANGE = '#F05623';
const DEFAULT_TEXT = 'মাত্র দুই মার্কের জন্য এই টপিকটা খুবই গুরুত্বপূর্ণ, তাই মন দিয়ে শোনো';

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.04 1.04 0 0 0 8 5.14Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

function RestartIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 2.64-6.36" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

export default function WordCaptions({ onAdd }: WordCaptionsProps) {
  const uid = useId().replace(/:/g, '');
  const [text, setText] = useState(DEFAULT_TEXT);
  const [wordsPerCue, setWordsPerCue] = useState(4);
  const [secondsPerWord, setSecondsPerWord] = useState(0.42);
  const [cueGap, setCueGap] = useState(0.12);
  const [heroWords, setHeroWords] = useState<ReadonlySet<number>>(() => new Set([7]));
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [loop, setLoop] = useState(true);
  const frameRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);

  const cues = useMemo<Cue[]>(() => {
    const result: Cue[] = [];
    let cursor = 0;
    for (let i = 0; i < words.length; i += wordsPerCue) {
      const chunk = words.slice(i, i + wordsPerCue);
      const timed: TimedWord[] = chunk.map((word, offset) => {
        const start = cursor + offset * secondsPerWord;
        return { text: word, index: i + offset, start, end: start + secondsPerWord };
      });
      const end = cursor + chunk.length * secondsPerWord;
      result.push({
        index: result.length,
        words: timed,
        text: chunk.join(' '),
        start: cursor,
        end,
      });
      cursor = end + cueGap;
    }
    return result;
  }, [words, wordsPerCue, secondsPerWord, cueGap]);

  const totalDuration = cues.length > 0 ? cues[cues.length - 1].end : 0;

  const activeCue = useMemo<Cue | null>(() => {
    if (cues.length === 0) return null;
    const found = cues.find((cue) => elapsed >= cue.start && elapsed < cue.end + cueGap);
    return found ?? cues[cues.length - 1];
  }, [cues, elapsed, cueGap]);

  const activeWordIndex = useMemo(() => {
    if (!activeCue) return -1;
    const found = activeCue.words.find((word) => elapsed >= word.start && elapsed < word.end);
    if (found) return found.index;
    return elapsed < activeCue.start
      ? activeCue.words[0].index
      : activeCue.words[activeCue.words.length - 1].index;
  }, [activeCue, elapsed]);

  // Keep the playhead inside the caption whenever the split or timing shrinks.
  useEffect(() => {
    setElapsed((prev) => Math.min(prev, totalDuration));
    if (totalDuration === 0) setPlaying(false);
  }, [totalDuration]);

  // Drop hero marks that no longer point at a word after an edit.
  useEffect(() => {
    setHeroWords((prev) => {
      const next = new Set([...prev].filter((index) => index < words.length));
      return next.size === prev.size ? prev : next;
    });
  }, [words.length]);

  useEffect(() => {
    if (!playing) {
      lastTickRef.current = null;
      return;
    }
    const tick = (now: number) => {
      if (lastTickRef.current !== null) {
        const delta = (now - lastTickRef.current) / 1000;
        setElapsed((prev) => {
          const next = prev + delta;
          if (next >= totalDuration) {
            if (loop && totalDuration > 0) return next % totalDuration;
            setPlaying(false);
            return totalDuration;
          }
          return next;
        });
      }
      lastTickRef.current = now;
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastTickRef.current = null;
    };
  }, [playing, totalDuration, loop]);

  const toggleHero = (index: number) => {
    setHeroWords((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const autoHero = () => {
    const next = new Set<number>();
    for (const cue of cues) {
      let best = cue.words[0];
      for (const word of cue.words) {
        if (word.text.length > best.text.length) best = word;
      }
      if (best) next.add(best.index);
    }
    setHeroWords(next);
  };

  const togglePlay = () => {
    if (totalDuration === 0) return;
    if (!playing && elapsed >= totalDuration) setElapsed(0);
    setPlaying((prev) => !prev);
  };

  const restart = () => {
    setElapsed(0);
    if (totalDuration > 0) setPlaying(true);
  };

  const seek = (value: number) => {
    setElapsed(Math.min(Math.max(value, 0), totalDuration));
  };

  const progress = totalDuration > 0 ? (elapsed / totalDuration) * 100 : 0;

  return (
    <section className="card p-4" aria-label="Word captions">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Word Captions</h2>
          <p className="muted mt-0.5 text-xs">
            Split text into timed cues, karaoke preview, hero word in orange.
          </p>
        </div>
        <span className="chip shrink-0 tabular-nums">
          {words.length} words · {cues.length} cues
        </span>
      </div>

      <div>
        <label htmlFor={`${uid}-text`} className="label">
          Caption text
        </label>
        <textarea
          id={`${uid}-text`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Type or paste the spoken line here"
          rows={3}
          className="field font-bangla mt-1.5 resize-y"
        />
        <p className="mt-1 text-[11px] text-[var(--muted)]">
          Words split automatically. Click any word in the preview or list to mark it as the hero
          word.
        </p>
      </div>

      {/* Karaoke preview */}
      <div
        className="relative mt-4 flex aspect-[4/3] items-end justify-center overflow-hidden rounded-xl bg-gradient-to-b from-stone-700 via-stone-900 to-black px-4 pb-5 ring-1 ring-black/10 dark:ring-white/10"
        aria-label="Karaoke caption preview"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 to-transparent" />
        {activeCue ? (
          <p className="font-bangla relative flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-center text-[26px] font-extrabold leading-snug">
            {activeCue.words.map((word) => {
              const isHero = heroWords.has(word.index);
              const isActive = word.index === activeWordIndex && (playing || elapsed > 0);
              const isPast = word.index < activeWordIndex;
              return (
                <button
                  key={word.index}
                  type="button"
                  onClick={() => toggleHero(word.index)}
                  title={isHero ? 'Remove hero mark' : 'Mark as hero word'}
                  aria-pressed={isHero}
                  className="rounded-md px-1 transition-all duration-150"
                  style={{
                    color: isHero ? HERO_ORANGE : '#FFFFFF',
                    opacity: isActive || isPast || isHero ? 1 : 0.45,
                    transform: isActive ? 'scale(1.14)' : 'scale(1)',
                    backgroundColor: isActive
                      ? isHero
                        ? 'rgba(240, 86, 35, 0.22)'
                        : 'rgba(255, 255, 255, 0.18)'
                      : 'transparent',
                    textShadow: isHero
                      ? '0 2px 14px rgba(240, 86, 35, 0.55)'
                      : '0 2px 10px rgba(0, 0, 0, 0.65)',
                  }}
                >
                  {word.text}
                </button>
              );
            })}
          </p>
        ) : (
          <p className="relative pb-2 text-center text-sm font-semibold text-white/60">
            Add caption text to preview
          </p>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2 py-0.5 font-mono text-[11px] tabular-nums text-white/85">
          {formatTime(elapsed)} / {formatTime(totalDuration)}
        </span>
      </div>

      {/* Transport */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          disabled={totalDuration === 0}
          className="btn shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={playing ? 'Pause karaoke preview' : 'Play karaoke preview'}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={restart}
          disabled={totalDuration === 0}
          className="btn2 shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Restart karaoke preview"
        >
          <RestartIcon />
          Restart
        </button>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
          <input
            type="checkbox"
            checked={loop}
            onChange={(event) => setLoop(event.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer"
            style={{ accentColor: HERO_ORANGE }}
          />
          Loop
        </label>
      </div>

      <div className="relative mt-2">
        <input
          type="range"
          min={0}
          max={Math.max(totalDuration, 0.01)}
          step={0.01}
          value={elapsed}
          onChange={(event) => seek(Number(event.target.value))}
          disabled={totalDuration === 0}
          aria-label="Seek karaoke preview"
          className="w-full cursor-pointer disabled:cursor-not-allowed"
        />
        <div
          className="pointer-events-none absolute -top-1 h-1 rounded-full"
          style={{ width: `${progress}%`, backgroundColor: HERO_ORANGE }}
          aria-hidden="true"
        />
      </div>

      {/* Split and timing controls */}
      <div className="mt-4 space-y-4">
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-per-cue`} className="label">
              Words per cue
            </label>
            <span className="chip tabular-nums">{wordsPerCue}</span>
          </div>
          <input
            id={`${uid}-per-cue`}
            type="range"
            min={1}
            max={8}
            step={1}
            value={wordsPerCue}
            onChange={(event) => setWordsPerCue(Number(event.target.value))}
            className="mt-2 w-full cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-per-word`} className="label">
              Seconds per word
            </label>
            <span className="chip tabular-nums">{secondsPerWord.toFixed(2)}s</span>
          </div>
          <input
            id={`${uid}-per-word`}
            type="range"
            min={0.2}
            max={0.9}
            step={0.01}
            value={secondsPerWord}
            onChange={(event) => setSecondsPerWord(Number(event.target.value))}
            className="mt-2 w-full cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-gap`} className="label">
              Gap between cues
            </label>
            <span className="chip tabular-nums">{cueGap.toFixed(2)}s</span>
          </div>
          <input
            id={`${uid}-gap`}
            type="range"
            min={0}
            max={0.6}
            step={0.01}
            value={cueGap}
            onChange={(event) => setCueGap(Number(event.target.value))}
            className="mt-2 w-full cursor-pointer"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={autoHero} disabled={cues.length === 0} className="btn2 disabled:cursor-not-allowed disabled:opacity-40">
            Auto hero per cue
          </button>
          <button
            type="button"
            onClick={() => setHeroWords(new Set())}
            disabled={heroWords.size === 0}
            className="btn2 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear hero
          </button>
          <span className="chip tabular-nums" style={{ color: HERO_ORANGE }}>
            {heroWords.size} hero {heroWords.size === 1 ? 'word' : 'words'}
          </span>
        </div>
      </div>

      {/* Timed cue list */}
      {cues.length > 0 ? (
        <ol className="mt-4 space-y-1.5" aria-label="Timed caption cues">
          {cues.map((cue) => {
            const isActive = activeCue?.index === cue.index && (playing || elapsed > 0);
            return (
              <li
                key={cue.index}
                className="flex items-center gap-2 rounded-md border px-2.5 py-2 transition-colors"
                style={{
                  borderColor: isActive ? HERO_ORANGE : 'var(--border)',
                  backgroundColor: isActive ? 'rgba(240, 86, 35, 0.08)' : 'var(--surface2)',
                }}
              >
                <button
                  type="button"
                  onClick={() => seek(cue.start)}
                  className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--muted)] hover:text-[var(--text)]"
                  aria-label={`Seek to cue ${cue.index + 1} at ${formatTime(cue.start)}`}
                >
                  {formatTime(cue.start)}–{formatTime(cue.end)}
                </button>
                <span className="font-bangla min-w-0 flex-1 text-[13px] font-semibold leading-snug">
                  {cue.words.map((word) => (
                    <button
                      key={word.index}
                      type="button"
                      onClick={() => toggleHero(word.index)}
                      aria-pressed={heroWords.has(word.index)}
                      title={heroWords.has(word.index) ? 'Remove hero mark' : 'Mark as hero word'}
                      className="rounded px-0.5 transition-colors"
                      style={{
                        color: heroWords.has(word.index) ? HERO_ORANGE : 'var(--text)',
                        backgroundColor:
                          word.index === activeWordIndex && isActive
                            ? 'rgba(240, 86, 35, 0.16)'
                            : 'transparent',
                      }}
                    >
                      {word.text}
                    </button>
                  ))}
                </span>
                {onAdd ? (
                  <button
                    type="button"
                    onClick={() => onAdd(cue.text)}
                    className="btn2 shrink-0 px-2 text-xs"
                    aria-label={`Add cue ${cue.index + 1} to timeline`}
                  >
                    Add
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {onAdd ? (
        <button
          type="button"
          onClick={() => onAdd(text.trim())}
          disabled={words.length === 0}
          className="btn mt-4 w-full disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add captions to timeline
        </button>
      ) : null}
    </section>
  );
}
