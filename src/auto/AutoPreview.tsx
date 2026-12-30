import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

/**
 * AutoPreview — Module 17/22
 *
 * A self-contained 9:16 (1080×1920) preview stage for the auto editor:
 *  - scene sync: the active scene (background / headline / hero) follows the playhead
 *  - caption sync: the active cue and the exact spoken word follow the playhead
 *    (word timestamps when provided, proportional split inside the cue otherwise)
 *  - scene styles: atlas | glass | minimal | bold
 *  - face-safe: captions are placed below the face box and inside platform
 *    safe zones (clear of the right action rail and the bottom description area);
 *    if the face sits too low, captions move above the face instead of over it.
 *
 * Controlled or uncontrolled: pass `currentTime` / `playing` to drive it from
 * a parent timeline, or omit them and it runs its own clock + transport.
 */

export interface AutoPreviewWord {
  text: string;
  /** Seconds. Omit to split the cue duration evenly across its words. */
  start?: number;
  end?: number;
  /** Hero/keyword word — rendered larger in the accent treatment. */
  hero?: boolean;
}

export interface AutoPreviewCaption {
  id?: string;
  start: number;
  end: number;
  text: string;
  words?: AutoPreviewWord[];
}

export interface AutoPreviewScene {
  id?: string;
  start: number;
  end: number;
  /** Small line above the headline. */
  kicker?: string;
  headline?: string;
  /** Large keyword shown under the headline. */
  hero?: string;
  imageSrc?: string;
  videoSrc?: string;
  /** CSS background for the scene when no media is given. */
  background?: string;
  accent?: string;
}

/** Normalised 0–1 box of the speaker's face inside the 9:16 frame. */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AutoPreviewStyle = 'atlas' | 'glass' | 'minimal' | 'bold';

export interface AutoPreviewProps {
  scenes?: AutoPreviewScene[];
  captions?: AutoPreviewCaption[];
  /** Fallback media shown when the active scene has none of its own. */
  videoSrc?: string | null;
  imageSrc?: string | null;
  logoSrc?: string | null;
  title?: string;
  style?: AutoPreviewStyle;
  /** Total seconds. Defaults to the last scene/caption end. */
  duration?: number;
  currentTime?: number;
  playing?: boolean;
  faceBox?: FaceBox | null;
  showSafeGuides?: boolean;
  showTransport?: boolean;
  className?: string;
  onTimeUpdate?: (time: number) => void;
  onSeek?: (time: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onSceneChange?: (scene: AutoPreviewScene | null, index: number) => void;
}

const FONT = "'Hind Siliguri', 'Inter', system-ui, sans-serif";
/** Locked ATLAS caption treatment: white Hind Siliguri Bold, spoken word in a purple box. */
const SPOKEN_BG = '#793CD5';

const DEMO_SCENES: AutoPreviewScene[] = [
  {
    id: 'demo-1',
    start: 0,
    end: 4,
    kicker: 'ATLAS',
    headline: 'মাত্র ২ মার্ক',
    hero: 'ট্র্যাপ',
    background: 'linear-gradient(165deg,#241436 0%,#3b1d63 52%,#12081f 100%)',
    accent: '#FFB020',
  },
  {
    id: 'demo-2',
    start: 4,
    end: 8,
    kicker: 'মনে রাখো',
    headline: 'আগে ধারণা, পরে উত্তর',
    hero: 'ধারণা',
    background: 'linear-gradient(165deg,#0b2e2a 0%,#14532d 55%,#071a12 100%)',
    accent: '#34D399',
  },
];

const DEMO_CAPTIONS: AutoPreviewCaption[] = [
  { id: 'demo-c1', start: 0, end: 4, text: 'এই ট্র্যাপে প্রায় সবাই ভুল করে' },
  { id: 'demo-c2', start: 4, end: 8, text: 'আগে ধারণাটা পরিষ্কার করো, উত্তর নিজেই আসবে' },
];

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Words of a cue with resolved timings (explicit, else evenly split). */
function resolveWords(caption: AutoPreviewCaption): Required<AutoPreviewWord>[] {
  const raw: AutoPreviewWord[] =
    caption.words && caption.words.length > 0
      ? caption.words
      : caption.text.trim().split(/\s+/).filter(Boolean).map((text) => ({ text }));
  const span = Math.max(0.01, caption.end - caption.start);
  return raw.map((word, i) => ({
    text: word.text,
    hero: Boolean(word.hero),
    start: word.start ?? caption.start + (span * i) / raw.length,
    end: word.end ?? caption.start + (span * (i + 1)) / raw.length,
  }));
}

const STYLE_TOKENS: Record<
  AutoPreviewStyle,
  { panel: CSSProperties; headline: CSSProperties; hero: (accent: string) => CSSProperties }
> = {
  atlas: {
    panel: {
      background: 'rgba(10,6,18,0.55)',
      border: '1px solid rgba(255,176,32,0.45)',
      backdropFilter: 'blur(10px)',
    },
    headline: { color: '#FFFFFF' },
    hero: (accent) => ({
      backgroundImage: `linear-gradient(92deg, ${accent}, #FF7A18)`,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      color: 'transparent',
    }),
  },
  glass: {
    panel: {
      background: 'rgba(255,255,255,0.14)',
      border: '1px solid rgba(255,255,255,0.35)',
      backdropFilter: 'blur(16px) saturate(1.3)',
    },
    headline: { color: '#FFFFFF' },
    hero: () => ({ color: '#FFFFFF' }),
  },
  minimal: {
    panel: { background: 'transparent', border: '1px solid transparent' },
    headline: { color: '#FFFFFF', textShadow: '0 2px 14px rgba(0,0,0,0.65)' },
    hero: (accent) => ({ color: accent, textShadow: '0 2px 14px rgba(0,0,0,0.65)' }),
  },
  bold: {
    panel: { background: '#0B0B0F', border: '2px solid #FFFFFF' },
    headline: { color: '#FFFFFF', textTransform: 'uppercase', letterSpacing: '0.01em' },
    hero: (accent) => ({ color: accent }),
  },
};

export default function AutoPreview({
  scenes = DEMO_SCENES,
  captions = DEMO_CAPTIONS,
  videoSrc,
  imageSrc,
  logoSrc,
  title,
  style = 'atlas',
  duration,
  currentTime,
  playing,
  faceBox,
  showSafeGuides = false,
  showTransport = true,
  className = '',
  onTimeUpdate,
  onSeek,
  onPlayingChange,
  onSceneChange,
}: AutoPreviewProps) {
  const total = useMemo(() => {
    if (duration && duration > 0) return duration;
    const ends = [...scenes.map((s) => s.end), ...captions.map((c) => c.end)];
    return Math.max(1, ...ends.filter((n) => Number.isFinite(n)));
  }, [duration, scenes, captions]);

  const [innerTime, setInnerTime] = useState(0);
  const [innerPlaying, setInnerPlaying] = useState(false);
  const time = clamp(currentTime ?? innerTime, 0, total);
  const isPlaying = playing ?? innerPlaying;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  // Latest callbacks/time for the rAF loop without re-subscribing every frame.
  const liveRef = useRef({ time, total, onTimeUpdate, onPlayingChange });
  liveRef.current = { time, total, onTimeUpdate, onPlayingChange };

  const setTime = useCallback(
    (next: number) => {
      const clamped = clamp(next, 0, liveRef.current.total);
      if (currentTime === undefined) setInnerTime(clamped);
      liveRef.current.onTimeUpdate?.(clamped);
    },
    [currentTime],
  );

  const setPlaying = useCallback(
    (next: boolean) => {
      if (playing === undefined) setInnerPlaying(next);
      onPlayingChange?.(next);
    },
    [playing, onPlayingChange],
  );

  /* Clock: rAF while playing (drives captions even with no <video>). */
  useEffect(() => {
    if (!isPlaying) return undefined;
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      const next = liveRef.current.time + dt;
      if (next >= liveRef.current.total) {
        setTime(liveRef.current.total);
        if (playing === undefined) setInnerPlaying(false);
        liveRef.current.onPlayingChange?.(false);
        return;
      }
      setTime(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, playing, setTime]);

  /* Keep the <video> element locked to the playhead. */
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) void video.play().catch(() => undefined);
    else video.pause();
  }, [isPlaying, videoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (video && Number.isFinite(video.currentTime) && Math.abs(video.currentTime - time) > 0.6) {
      video.currentTime = time;
    }
  }, [time]);

  const sceneIndex = scenes.findIndex((s) => time >= s.start && time < s.end);
  const scene = sceneIndex >= 0 ? scenes[sceneIndex] : null;
  const caption = captions.find((c) => time >= c.start && time < c.end) ?? null;
  const words = useMemo(() => (caption ? resolveWords(caption) : []), [caption]);
  const activeWord = words.findIndex((w) => time >= w.start && time < w.end);

  const lastSceneRef = useRef(-2);
  useEffect(() => {
    if (lastSceneRef.current !== sceneIndex) {
      lastSceneRef.current = sceneIndex;
      onSceneChange?.(scene, sceneIndex);
    }
  }, [scene, sceneIndex, onSceneChange]);

  const toggle = () => {
    if (!isPlaying && time >= total) setTime(0);
    setPlaying(!isPlaying);
  };

  const seek = (next: number) => {
    setTime(next);
    onSeek?.(clamp(next, 0, total));
  };

  /*
   * Face-safe caption placement (percent of frame height):
   *  - default band starts at 64% — below a normally-framed face, above the
   *    platform description zone (~86% down);
   *  - if the face box ends lower, captions start 3% below the chin;
   *  - if that would push captions into the bottom zone, they go above the
   *    face instead — never over the face.
   */
  const captionTop = (() => {
    if (!faceBox) return 64;
    const faceTop = clamp(faceBox.y, 0, 1) * 100;
    const faceBottom = clamp(faceBox.y + faceBox.height, 0, 1) * 100;
    const below = Math.max(64, faceBottom + 3);
    if (below <= 76) return below;
    return clamp(faceTop - 16, 8, 60);
  })();

  const accent = scene?.accent ?? '#FFB020';
  const tokens = STYLE_TOKENS[style];
  const sceneVideo = scene?.videoSrc ?? videoSrc ?? null;
  const sceneImage = scene?.imageSrc ?? imageSrc ?? null;
  const progress = total > 0 ? (time / total) * 100 : 0;

  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      <div
        role="button"
        tabIndex={0}
        aria-label={`${title ?? 'Auto preview'} — ${isPlaying ? 'pause' : 'play'}`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            toggle();
          }
        }}
        className="relative aspect-[9/16] w-full max-w-[400px] cursor-pointer select-none overflow-hidden rounded-[1.4rem] bg-gray-950 shadow-xl ring-1 ring-black/10"
        style={{ containerType: 'inline-size', fontFamily: FONT }}
      >
        {/* Scene media / background */}
        {sceneVideo ? (
          <video
            ref={videoRef}
            key={sceneVideo}
            src={sceneVideo}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 32%' }}
            playsInline
            muted
            preload="metadata"
          />
        ) : sceneImage ? (
          <img
            src={sceneImage}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 32%' }}
            draggable={false}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background:
                scene?.background ??
                'linear-gradient(165deg,#1f2937 0%,#14532d 52%,#7c2d12 115%)',
            }}
          >
            <div className="absolute -right-[18%] -top-[10%] h-[55%] w-[75%] rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -left-[22%] top-[38%] h-[42%] w-[70%] rounded-full bg-black/20 blur-2xl" />
          </div>
        )}

        {/* Top scrim so headline/logo stay readable over any scene. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[34%] bg-gradient-to-b from-black/55 to-transparent" />
        {/* Bottom scrim behind captions only — face stays clear. */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/35 to-transparent"
          style={{ top: `${Math.max(0, captionTop - 10)}%` }}
        />

        {logoSrc ? (
          <img
            src={logoSrc}
            alt=""
            className="absolute left-[5%] top-[4%] w-[18%] object-contain"
            draggable={false}
          />
        ) : null}

        {/* Scene headline block — top safe zone, clear of the face. */}
        {scene && (scene.kicker || scene.headline || scene.hero) ? (
          <div
            key={scene.id ?? sceneIndex}
            className="animate-sabbir-pop absolute inset-x-[6%] top-[5%] rounded-2xl px-[5%] py-[4%] text-center"
            style={tokens.panel}
          >
            {scene.kicker ? (
              <div
                className="font-bold uppercase tracking-[0.22em]"
                style={{ color: accent, fontSize: '3.4cqw' }}
              >
                {scene.kicker}
              </div>
            ) : null}
            {scene.headline ? (
              <div
                className="font-bold leading-[1.15]"
                style={{ ...tokens.headline, fontSize: '7.2cqw' }}
              >
                {scene.headline}
              </div>
            ) : null}
            {scene.hero ? (
              <div
                className="font-bold leading-[1.1]"
                style={{ ...tokens.hero(accent), fontSize: '11cqw' }}
              >
                {scene.hero}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Face box + safe-zone guides (editor only). */}
        {showSafeGuides && faceBox ? (
          <div
            className="pointer-events-none absolute rounded-lg border-2 border-dashed border-emerald-300/90"
            style={{
              left: `${clamp(faceBox.x, 0, 1) * 100}%`,
              top: `${clamp(faceBox.y, 0, 1) * 100}%`,
              width: `${clamp(faceBox.width, 0, 1) * 100}%`,
              height: `${clamp(faceBox.height, 0, 1) * 100}%`,
            }}
          >
            <span className="absolute -top-5 left-0 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              FACE-SAFE
            </span>
          </div>
        ) : null}
        {showSafeGuides ? (
          <>
            <div className="pointer-events-none absolute bottom-0 right-0 top-[38%] w-[16%] border-l border-dashed border-red-400/70 bg-red-500/10" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[14%] border-t border-dashed border-red-400/70 bg-red-500/10" />
          </>
        ) : null}

        {/* Synced captions — face-safe band, clear of right rail + bottom UI. */}
        {caption ? (
          <div
            aria-label={caption.text}
            className="absolute left-[6%] right-[18%] text-center"
            style={{ top: `${captionTop}%` }}
          >
            <p
              className="font-bold leading-[1.35] text-white"
              style={{ fontSize: '6.4cqw', textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}
            >
              {words.map((word, i) => {
                const spoken = i === activeWord;
                const done = activeWord >= 0 && i < activeWord;
                return (
                  <span
                    key={`${caption.id ?? caption.start}-${i}`}
                    className="rounded-[0.18em] px-[0.14em] transition-all duration-100"
                    style={{
                      backgroundColor: spoken ? SPOKEN_BG : 'transparent',
                      color: word.hero && !spoken ? accent : '#FFFFFF',
                      opacity: spoken || done || activeWord < 0 ? 1 : 0.55,
                      transform: spoken ? 'scale(1.06)' : 'scale(1)',
                      display: 'inline-block',
                    }}
                  >
                    {word.text}
                    {i < words.length - 1 ? '\u00A0' : ''}
                  </span>
                );
              })}
            </p>
          </div>
        ) : null}

        {/* Centre play affordance when paused. */}
        {!isPlaying ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 ring-1 ring-white/40 backdrop-blur-sm">
              <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7 fill-white" aria-hidden="true">
                <path d="M7 4.5v15l13-7.5z" />
              </svg>
            </span>
          </div>
        ) : null}

        {/* Scene dots */}
        {scenes.length > 1 ? (
          <div className="absolute bottom-[3%] left-[6%] flex gap-1.5">
            {scenes.map((s, i) => (
              <span
                key={s.id ?? i}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: i === sceneIndex ? 18 : 6,
                  backgroundColor: i === sceneIndex ? accent : 'rgba(255,255,255,0.45)',
                }}
              />
            ))}
          </div>
        ) : null}
      </div>

      {showTransport ? (
        <div className="flex w-full max-w-[400px] items-center gap-2 px-1">
          <button
            type="button"
            onClick={toggle}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className="btn2 shrink-0 px-3"
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <input
            type="range"
            min={0}
            max={total}
            step={0.01}
            value={time}
            aria-label="Seek preview"
            onChange={(e) => seek(Number(e.target.value))}
            className="min-w-0 flex-1"
          />
          <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[var(--muted)]">
            {formatTime(time)} / {formatTime(total)}
          </span>
          <span className="chip shrink-0">9:16</span>
        </div>
      ) : null}
    </div>
  );
}

export { AutoPreview };
