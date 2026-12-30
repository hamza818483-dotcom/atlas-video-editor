import { useEffect, useRef } from 'react';
import type { SubtitleStyle } from '../types';

export interface PreviewProps {
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  time: number;
  setTime: (time: number) => void;
  duration: number;
  subtitle: SubtitleStyle;
  layout: string;
  videoSrc?: string | null;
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
}: PreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeTime = Math.min(Math.max(Number.isFinite(time) ? time : 0, 0), safeDuration || 0);
  const scrim = normalizeOpacity(subtitle.scrimOpacity);
  const heroSize = Number.isFinite(subtitle.size) && subtitle.size > 0 ? subtitle.size : 64;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [playing, videoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.currentTime)) return;
    if (Math.abs(video.currentTime - safeTime) > 0.6) {
      video.currentTime = safeTime;
    }
  }, [safeTime]);

  const togglePlaying = () => {
    if (!playing && safeDuration > 0 && safeTime >= safeDuration) setTime(0);
    setPlaying(!playing);
  };

  const renderMedia = (label: string) =>
    videoSrc ? (
      <video
        ref={videoRef}
        src={videoSrc}
        className="h-full w-full object-cover"
        playsInline
        preload="metadata"
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)}
      />
    ) : (
      <div
        aria-label={label}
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
    <section className="card p-4" aria-label="Video preview">
      <style>{`
        @keyframes atlas-subtitle-in {
          from { opacity: 0; filter: blur(6px); transform: translateY(10px); }
          to { opacity: 1; filter: blur(0); transform: translateY(0); }
        }
      `}</style>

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
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[46%]"
            style={{
              background: `linear-gradient(to top, rgba(0,0,0,${scrim}) 0%, rgba(0,0,0,${scrim * 0.55}) 46%, rgba(0,0,0,0) 100%)`,
            }}
          />

          {/* Always in the bottom 18-32% band: below the face, above platform UI. */}
          <div
            className={`pointer-events-none absolute bottom-[18%] left-1/2 z-30 -translate-x-1/2 text-center ${subtitleWidth}`}
            style={{ fontFamily: FONT }}
          >
            <div
              key={`${subtitle.small}-${subtitle.hero}-${subtitle.entrance}`}
              style={{ animation: 'atlas-subtitle-in 450ms ease-out both' }}
            >
              {subtitle.small ? (
                <p
                  className="font-semibold leading-snug text-white"
                  style={{
                    fontSize: `clamp(12px, ${(heroSize * 0.065).toFixed(2)}cqw, 22px)`,
                    textShadow: '0 2px 10px rgba(0,0,0,0.65), 0 1px 3px rgba(0,0,0,0.8)',
                  }}
                >
                  {subtitle.small}
                </p>
              ) : null}
              {subtitle.hero ? (
                <p
                  className="mt-1 font-bold leading-[1.08]"
                  style={{
                    fontSize: `clamp(20px, ${(heroSize * 0.15).toFixed(2)}cqw, 54px)`,
                    ...(subtitle.gradient
                      ? {
                          backgroundImage: `linear-gradient(92deg, ${subtitle.heroColor}, #ffb020 55%, #ff5c8a)`,
                          WebkitBackgroundClip: 'text',
                          backgroundClip: 'text',
                          color: 'transparent',
                          filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.55))',
                        }
                      : {
                          color: subtitle.heroColor,
                          textShadow:
                            '0 2px 12px rgba(0,0,0,0.6), 0 1px 3px rgba(0,0,0,0.85)',
                        }),
                  }}
                >
                  {subtitle.hero}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-4 flex w-full max-w-[400px] items-center gap-3">
        <button
          type="button"
          onClick={togglePlaying}
          aria-label={playing ? 'Pause' : 'Play'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white shadow-sm transition hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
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

        <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-gray-700">
          {formatTime(safeTime)}
        </span>
        <input
          type="range"
          aria-label="Scrub preview"
          className="min-w-0 flex-1 cursor-pointer"
          min={0}
          max={safeDuration}
          step={0.1}
          value={safeTime}
          disabled={safeDuration === 0}
          onChange={(event) => setTime(Number(event.target.value))}
        />
        <span className="w-12 shrink-0 text-xs font-semibold tabular-nums text-gray-500">
          {formatTime(safeDuration)}
        </span>
      </div>
    </section>
  );
}
