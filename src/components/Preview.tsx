import { useEffect, useRef, type CSSProperties } from 'react';
import type { SubtitleStyle } from '../types';
import type { CaptionCue } from '../auto/captions';

export interface PreviewProps {
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  time: number;
  setTime: (time: number) => void;
  duration: number;
  subtitle: SubtitleStyle;
  layout: string;
  videoSrc?: string | null;
  cues?: CaptionCue[];
  onDuration?: (d: number) => void;
}

const FONT = "'Hind Siliguri', 'Inter', system-ui, sans-serif";

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function normalizeOpacity(value: number): number {
  if (!Number.isFinite(value)) return 0.42;
  const normalized = value > 1 ? value / 100 : value;
  return Math.min(0.85, Math.max(0, normalized));
}

export default function Preview({
  playing,
  setPlaying,
  time,
  setTime,
  duration,
  subtitle,
  layout,
  videoSrc,
  cues,
  onDuration,
}: PreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeTime = Math.min(Math.max(Number.isFinite(time) ? time : 0, 0), safeDuration || 0);
  const scrim = normalizeOpacity(subtitle.scrimOpacity);
  // size arrives as a multiplier (1 = 100%) or px (42-64); normalize to px.
  const rawSize = Number.isFinite(subtitle.size) && subtitle.size > 0 ? subtitle.size : 64;
  const heroSize = rawSize <= 3 ? rawSize * 64 : rawSize;
  // Sabbir punch-in: jump-cut scale alternates every ~2.4s of playhead time.
  const activeCue = cues?.find((c) => safeTime >= c.start && safeTime < c.end + 0.08) || null;
  const punchSegment = activeCue ? activeCue.id : Math.floor(safeTime / 2.4);
  const punchScale = punchSegment % 2 === 0 ? 1.03 : 1.16;
  const mediaStyle: CSSProperties = {
    transform: `scale(${punchScale})`,
    transformOrigin: '50% 32%',
    transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)',
    // Warm grade: gentle sepia + saturation/contrast lift, skin stays natural.
    filter: 'sepia(0.22) saturate(1.22) contrast(1.06) brightness(1.03) hue-rotate(-8deg)',
  };
  // Karaoke: hero words light up one by one; upcoming words stay dim.
  const heroWords = (subtitle.hero || '').trim().split(/\s+/).filter(Boolean);
  const activeWord = heroWords.length ? Math.floor(safeTime / 0.45) % heroWords.length : 0;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [playing, videoSrc]);

  const timeRef = useRef(safeTime); timeRef.current = safeTime;
  useEffect(() => {
    const video: any = videoRef.current;
    if (!video) return;
    if (Math.abs(video.currentTime - timeRef.current) > 0.6) video.currentTime = timeRef.current;
    // Frame-exact subtitle clock: mediaTime of each presented frame.
    let handle = 0; let alive = true;
    if (typeof video.requestVideoFrameCallback === 'function') {
      const tick = (_now: number, meta: any) => {
        if (!alive) return;
        if (Number.isFinite(meta?.mediaTime)) setTime(meta.mediaTime);
        handle = video.requestVideoFrameCallback(tick);
      };
      handle = video.requestVideoFrameCallback(tick);
    }
    return () => { alive = false; if (handle && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle); };
  }, [videoSrc]);

  const togglePlaying = () => {
    if (!playing && safeDuration > 0 && safeTime >= safeDuration) setTime(0);
    setPlaying(!playing);
  };

  const renderMedia = (label: string) => (
    <div className="relative h-full w-full overflow-hidden bg-gray-950">
      {videoSrc ? (
      <video
        ref={videoRef}
        src={videoSrc}
        style={mediaStyle}
        className="h-full w-full object-cover"
        playsInline
        preload="metadata"
        onTimeUpdate={(event) => { if (!(event.currentTarget as any).requestVideoFrameCallback) setTime(event.currentTarget.currentTime); }}
        onLoadedMetadata={(event) => { const d = event.currentTarget.duration; if (Number.isFinite(d) && d > 0) onDuration?.(d); }}
        onEnded={() => setPlaying(false)}
      />
    ) : (
      <div
        aria-label={label}
        style={mediaStyle}
        className="relative h-full w-full overflow-hidden bg-[linear-gradient(165deg,#1f2937_0%,#14532d_52%,#7c2d12_115%)]"
      >
        <div className="absolute -right-[18%] -top-[10%] h-[55%] w-[75%] rounded-full bg-emerald-300/20 blur-2xl" />
        <div className="absolute -left-[22%] top-[38%] h-[42%] w-[70%] rounded-full bg-orange-300/20 blur-2xl" />
        {/* Speaker placeholder: face stays in the upper half, clear of subtitles. */}
        <svg
          viewBox="0 0 200 220"
          className="absolute left-1/2 top-[7%] h-[52%] -translate-x-1/2 text-white/90"
          role="img"
          aria-label="Speaker area"
        >
          <circle cx="100" cy="62" r="38" fill="currentColor" opacity="0.92" />
          <path
            d="M28 220c4-52 34-78 72-78s68 26 72 78Z"
            fill="currentColor"
            opacity="0.72"
          />
          <rect x="143" y="96" width="10" height="58" rx="5" fill="#111827" opacity="0.85" />
          <circle cx="148" cy="88" r="15" fill="#111827" opacity="0.9" />
        </svg>
        <span className="absolute left-1/2 top-[4%] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/35 px-3 py-1 text-[11px] font-semibold tracking-wide text-white">
          SPEAKER
        </span>
      </div>
      )}
      {/* Warm grade wash over the media only (never over subtitles). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(249,115,22,0.14),rgba(120,53,15,0.10)_55%,rgba(0,0,0,0.12))] mix-blend-overlay"
      />
    </div>
  );

  const renderStageContent = () => {
    switch (layout) {
      case 'mobile-tab':
        return (
          <div className="absolute inset-0 bg-[linear-gradient(160deg,#e5e7eb,#cbd5e1_55%,#94a3b8)]">
            <div className="absolute left-1/2 top-[4%] h-[92%] w-[64%] -translate-x-1/2 overflow-hidden rounded-[2rem] border-[7px] border-gray-950 bg-gray-950 shadow-2xl">
              <div className="absolute inset-0">{renderMedia('Mobile video')}</div>
              <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
              <div className="absolute inset-x-0 bottom-0 z-10 flex h-[7%] items-center justify-around bg-black/55 px-[10%] backdrop-blur-sm">
                {[0, 1, 2, 3].map((item) => (
                  <span
                    key={item}
                    className={`h-2 w-2 rounded-full ${item === 0 ? 'bg-white' : 'bg-white/45'}`}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      case 'left-square-right-panel':
        return (
          <div className="absolute inset-0 bg-gray-950">
            <div className="absolute left-0 top-[7%] aspect-square w-[63%] overflow-hidden">
              {renderMedia('Square video')}
            </div>
            <aside className="absolute right-0 top-0 h-full w-[37%] bg-white px-[6%] py-[9%]">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700">
                ATLAS
              </p>
              <div className="mt-[18%] space-y-3">
                <div className="h-2.5 w-full rounded-full bg-gray-900/80" />
                <div className="h-2.5 w-4/5 rounded-full bg-gray-900/55" />
                <div className="h-2.5 w-3/5 rounded-full bg-orange-500/80" />
              </div>
              <div className="mt-[22%] space-y-2.5">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="rounded-xl border border-gray-200 bg-gray-50 p-2.5">
                    <div className="h-2 w-3/4 rounded-full bg-gray-300" />
                    <div className="mt-2 h-2 w-1/2 rounded-full bg-gray-200" />
                  </div>
                ))}
              </div>
            </aside>
          </div>
        );
      case 'cream-cards':
        return (
          <div className="absolute inset-0 bg-[#fff7e8]">
            <div className="absolute inset-x-[6%] top-[5%] h-[47%] overflow-hidden rounded-[1.6rem] shadow-lg ring-1 ring-black/5">
              {renderMedia('Cream card video')}
            </div>
            <div className="absolute inset-x-[6%] top-[56%] space-y-3">
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-amber-100 bg-white/95 p-3 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-8 w-8 shrink-0 rounded-xl ${item === 0 ? 'bg-emerald-100' : 'bg-orange-100'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block h-2.5 w-3/4 rounded-full bg-gray-800/75" />
                      <span className="mt-2 block h-2 w-1/2 rounded-full bg-gray-300" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      case 'full':
      default:
        return <div className="absolute inset-0">{renderMedia('Full-screen video')}</div>;
    }
  };

  const subtitleWidth = layout === 'mobile-tab' ? 'w-[60%]' : 'w-[90%]';

  return (
    <section className="preview-panel card flex min-h-0 flex-1 flex-col p-3" aria-label="Video preview">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-gray-900">Preview</h2>
        <div className="flex items-center gap-2 text-[11px] font-semibold text-gray-500">
          <span className="rounded-full bg-gray-100 px-2.5 py-1">9:16 · 1080×1920</span>
          <span className="max-w-36 truncate rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
            {layout || 'full'}
          </span>
        </div>
      </div>

      <div className="flex justify-center">
        <div
          className="preview-stage relative aspect-[9/16] shrink-0 cursor-pointer select-none overflow-hidden rounded-[1.4rem] bg-gray-950 shadow-xl ring-1 ring-black/10"
          style={{
            
            containerType: 'inline-size',
          }}
          onClick={togglePlaying}
          role="button"
          tabIndex={0}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              togglePlaying();
            }
          }}
        >
          {renderStageContent()}

          {/* Halka black shadow scrim behind the subtitle, fading upward. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[54%]"
            style={{
              background: `linear-gradient(to top, rgba(0,0,0,${Math.min(0.9, scrim + 0.22)}) 0%, rgba(0,0,0,${scrim * 0.72}) 38%, rgba(0,0,0,${scrim * 0.28}) 68%, rgba(0,0,0,0) 100%)`,
            }}
          />

          {/* Icon pop chips: right edge, re-pop on every punch-in segment. */}
          <div
            key={punchSegment}
            aria-hidden="true"
            className="pointer-events-none absolute right-[5%] top-[34%] z-30 flex flex-col gap-2.5"
          >
            {[
              'M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z',
              'm5 12.5 4.5 4.5L19 7.5',
              'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z M5 17a3 3 0 0 1 3-3h11',
            ].map((path, index) => (
              <span
                key={path}
                className="animate-sabbir-pop flex h-10 w-10 items-center justify-center rounded-full bg-white/95 shadow-lg ring-1 ring-black/10"
                style={{ animationDelay: `${index * 130}ms` }}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 text-[#F97316]"
                  fill={index === 0 ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth={index === 0 ? 0 : 2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={path} />
                </svg>
              </span>
            ))}
          </div>

          {/* Always in the bottom band: below the face, above platform UI. */}
          <div
            className={`pointer-events-none absolute bottom-[16%] left-1/2 z-30 -translate-x-1/2 text-center ${subtitleWidth}`}
            style={{ fontFamily: FONT }}
          >
            {cues && cues.length ? (
              activeCue ? (
                <p key={activeCue.id} className="animate-sabbir-pop font-extrabold leading-[1.15]"
                  style={{ fontSize: `clamp(20px, ${(heroSize * 0.13).toFixed(2)}cqw, 46px)`, textShadow: '0 2px 12px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.9)' }}>
                  {activeCue.words.map((w, i) => {
                    const state = safeTime >= w.end ? 'done' : safeTime >= w.start ? 'now' : 'next';
                    return (
                      <span key={i} className="inline-block transition-all duration-100"
                        style={{
                          color: state === 'now' ? '#FF8A50' : '#fff',
                          opacity: state === 'next' ? 0.45 : 1,
                          transform: state === 'now' ? 'scale(1.14)' : 'scale(1)',
                        }}>
                        {w.word}{i < activeCue.words.length - 1 ? '\u00A0' : ''}
                      </span>
                    );
                  })}
                </p>
              ) : null
            ) : (
            <div
              key={`${subtitle.small}-${subtitle.hero}-${subtitle.entrance}`}
              className="animate-sabbir-pop"
            >
              {subtitle.small ? (
                <p
                  className="font-semibold leading-snug text-white"
                  style={{
                    fontSize: `clamp(13px, ${(heroSize * 0.07).toFixed(2)}cqw, 24px)`,
                    textShadow: '0 2px 10px rgba(0,0,0,0.7), 0 1px 3px rgba(0,0,0,0.85)',
                  }}
                >
                  {subtitle.small}
                </p>
              ) : null}
              {heroWords.length ? (
                <p
                  className="mt-1 font-extrabold leading-[1.05] tracking-tight"
                  style={{
                    fontSize: `clamp(26px, ${(heroSize * 0.19).toFixed(2)}cqw, 68px)`,
                    color: '#F97316',
                    textShadow: '0 3px 16px rgba(0,0,0,0.65), 0 1px 4px rgba(0,0,0,0.9)',
                  }}
                >
                  {heroWords.map((word, index) => (
                    <span key={`${word}-${index}`} className="inline-block transition-all duration-150"
                      style={{ opacity: index === activeWord ? 1 : index < activeWord ? 0.88 : 0.34, transform: index === activeWord ? 'scale(1.07)' : 'scale(1)' }}>
                      {word}{index < heroWords.length - 1 ? '\u00A0' : ''}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
            )}
          </div>
          {/* Auto-edit progress: fills with the real video time. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[5px] bg-white/20">
            <div className="h-full bg-[#FF8A50]" style={{ width: `${safeDuration ? Math.min(100, (safeTime / safeDuration) * 100) : 0}%` }} />
          </div>
        </div>
      </div>

      <div className="mx-auto mt-3 flex h-[52px] w-full max-w-[440px] shrink-0 items-center gap-2.5 rounded-md bg-[#14161A] px-3 shadow-lg ring-1 ring-white/10">
        <button
          type="button"
          onClick={togglePlaying}
          aria-label={playing ? 'Pause' : 'Play'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#FF8A50] text-[#20140D] text-white shadow-md shadow-orange-500/30 transition hover:bg-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 focus:ring-offset-gray-950"
        >
          {playing ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5Z" />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTime(Math.max(0, safeTime - 5))}
          aria-label="Back 5 seconds"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 5 4 12l7 7M20 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-white">
          {formatTime(safeTime)}
        </span>
        <input
          type="range"
          aria-label="Scrub preview"
          className="min-w-0 flex-1 cursor-pointer accent-[#F97316]"
          min={0}
          max={safeDuration}
          step={0.1}
          value={safeTime}
          disabled={safeDuration === 0}
          onChange={(event) => setTime(Number(event.target.value))}
        />
        <span className="w-12 shrink-0 text-xs font-semibold tabular-nums text-gray-400">
          {formatTime(safeDuration)}
        </span>
        <button
          type="button"
          onClick={() => setTime(Math.min(safeDuration, safeTime + 5))}
          aria-label="Forward 5 seconds"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m13 5 7 7-7 7M4 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </section>
  );
}
