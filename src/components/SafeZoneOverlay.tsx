import { useState, type CSSProperties } from 'react';

/**
 * SafeZoneOverlay — platform UI safe-zone guides for a 9:16 (1080×1920) stage.
 *
 * Drop it inside any `relative` preview frame:
 *
 *   <div className="relative aspect-[9/16] overflow-hidden">
 *     <video … />
 *     <SafeZoneOverlay showToggle />
 *   </div>
 *
 * The guide layer itself is always `pointer-events-none`, so it never blocks
 * dragging text, scrubbing, or click-to-edit underneath it. Only the optional
 * toggle bar (rendered when `showToggle` is set) re-enables pointer events,
 * and only on its own buttons.
 *
 * Insets are percentages of the frame, approximating where each platform
 * draws its own UI over a vertical video (top bar, right action rail, and
 * the caption / CTA block at the bottom). They are guides, not guarantees —
 * platform chrome shifts between app versions, so keep critical text and
 * faces comfortably inside the dashed rectangle, not on its edge.
 */

export type SafeZonePlatform = 'facebook' | 'youtube' | 'tiktok';

export interface SafeZoneInsets {
  /** % of frame height covered by top UI (search / tabs / progress). */
  top: number;
  /** % of frame height covered by caption, username and CTA at the bottom. */
  bottom: number;
  /** % of frame width to keep clear on the left. */
  left: number;
  /** % of frame width covered by the right action rail (like/comment/share). */
  right: number;
}

export interface SafeZonePreset {
  id: SafeZonePlatform;
  label: string;
  shortLabel: string;
  insets: SafeZoneInsets;
  /** One-line hint shown next to the toggle / under the safe rectangle. */
  hint: string;
}

export const SAFE_ZONE_PRESETS: Record<SafeZonePlatform, SafeZonePreset> = {
  facebook: {
    id: 'facebook',
    label: 'Facebook Reels',
    shortLabel: 'FB',
    // FB draws the tallest bottom block (page name, caption, CTA button).
    insets: { top: 13, bottom: 21, left: 6, right: 16 },
    hint: 'Tallest bottom block — keep subtitles well above the CTA.',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube Shorts',
    shortLabel: 'YT',
    insets: { top: 10, bottom: 18, left: 5, right: 14 },
    hint: 'Title + channel row sit low; right rail is narrower than FB.',
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    insets: { top: 8, bottom: 19, left: 5, right: 15 },
    hint: 'Slim top bar, but the caption + music ticker eat the bottom.',
  },
};

export const SAFE_ZONE_PLATFORMS = Object.values(SAFE_ZONE_PRESETS);

/** Strictest combination of all three — safe on every platform at once. */
export const COMBINED_SAFE_INSETS: SafeZoneInsets = {
  top: Math.max(...SAFE_ZONE_PLATFORMS.map((p) => p.insets.top)),
  bottom: Math.max(...SAFE_ZONE_PLATFORMS.map((p) => p.insets.bottom)),
  left: Math.max(...SAFE_ZONE_PLATFORMS.map((p) => p.insets.left)),
  right: Math.max(...SAFE_ZONE_PLATFORMS.map((p) => p.insets.right)),
};

export interface SafeZoneOverlayProps {
  /** Controlled visibility. Omit to let the built-in toggle own the state. */
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  /** Controlled platform. Omit to let the built-in toggle own the state. */
  platform?: SafeZonePlatform;
  onPlatformChange?: (platform: SafeZonePlatform) => void;
  /** Start visible when uncontrolled. Default true. */
  defaultVisible?: boolean;
  /** Start platform when uncontrolled. Default 'facebook'. */
  defaultPlatform?: SafeZonePlatform;
  /** Render the FB / YT / TikTok + on/off toggle bar (top-left of frame). */
  showToggle?: boolean;
  /** Face hint: dashed oval in the upper-centre where a speaker's face sits. */
  showFaceZone?: boolean;
  /** Subtitle hint: band just above the bottom UI where captions belong. */
  showSubtitleZone?: boolean;
  /** Rule-of-thirds lines inside the safe rectangle. Default false. */
  showGrid?: boolean;
  /** Text labels on the danger zones and hints. Default true. */
  showLabels?: boolean;
  /** Overall guide opacity, 0–1. Default 1. */
  opacity?: number;
  className?: string;
  style?: CSSProperties;
}

const pct = (n: number) => `${n}%`;

function DangerZone({
  style,
  label,
  showLabel,
  labelClassName = '',
}: {
  style: CSSProperties;
  label: string;
  showLabel: boolean;
  labelClassName?: string;
}) {
  return (
    <div
      className="absolute"
      style={{
        ...style,
        background:
          'repeating-linear-gradient(45deg, rgba(240,106,112,0.16) 0 6px, rgba(240,106,112,0.07) 6px 12px)',
        boxShadow: 'inset 0 0 0 1px rgba(240,106,112,0.35)',
      }}
    >
      {showLabel && (
        <span
          className={`absolute whitespace-nowrap rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-white ${labelClassName}`}
          style={{ background: 'rgba(185,28,28,0.75)' }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

export function SafeZoneOverlay({
  visible,
  onVisibleChange,
  platform,
  onPlatformChange,
  defaultVisible = true,
  defaultPlatform = 'facebook',
  showToggle = false,
  showFaceZone = true,
  showSubtitleZone = true,
  showGrid = false,
  showLabels = true,
  opacity = 1,
  className = '',
  style,
}: SafeZoneOverlayProps) {
  const [innerVisible, setInnerVisible] = useState(defaultVisible);
  const [innerPlatform, setInnerPlatform] = useState<SafeZonePlatform>(defaultPlatform);

  const isVisible = visible ?? innerVisible;
  const activePlatform = platform ?? innerPlatform;
  const preset = SAFE_ZONE_PRESETS[activePlatform];
  const { top, bottom, left, right } = preset.insets;

  const setVisible = (next: boolean) => {
    if (visible === undefined) setInnerVisible(next);
    onVisibleChange?.(next);
  };
  const setPlatform = (next: SafeZonePlatform) => {
    if (platform === undefined) setInnerPlatform(next);
    onPlatformChange?.(next);
    if (!isVisible) setVisible(true);
  };

  // Subtitle band: sits directly above the bottom UI block, clear of the
  // right rail. ~11% of frame height fits two Hind Siliguri lines.
  const subtitleBottom = bottom + 1.5;
  const subtitleHeight = 11;

  return (
    <div
      aria-hidden={!showToggle}
      className={`pointer-events-none absolute inset-0 z-30 select-none overflow-hidden ${className}`}
      style={{ opacity, ...style }}
    >
      {isVisible && (
        <>
          {/* Platform UI danger zones */}
          <DangerZone
            label="Top UI"
            showLabel={showLabels}
            labelClassName="bottom-1 left-1/2 -translate-x-1/2"
            style={{ top: 0, left: 0, right: 0, height: pct(top) }}
          />
          <DangerZone
            label="Caption / CTA"
            showLabel={showLabels}
            labelClassName="left-1/2 top-1 -translate-x-1/2"
            style={{ bottom: 0, left: 0, right: 0, height: pct(bottom) }}
          />
          <DangerZone
            label="Actions"
            showLabel={showLabels}
            labelClassName="left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90"
            style={{ top: pct(top), bottom: pct(bottom), right: 0, width: pct(right) }}
          />
          {left > 0 && (
            <DangerZone
              label=""
              showLabel={false}
              style={{ top: pct(top), bottom: pct(bottom), left: 0, width: pct(left) }}
            />
          )}

          {/* Safe rectangle */}
          <div
            className="absolute rounded-[4px]"
            style={{
              top: pct(top),
              bottom: pct(bottom),
              left: pct(left),
              right: pct(right),
              border: '1.5px dashed rgba(76,201,160,0.95)',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.25), inset 0 0 0 1px rgba(0,0,0,0.15)',
            }}
          >
            {showLabels && (
              <span
                className="absolute left-1 top-1 whitespace-nowrap rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white"
                style={{ background: 'rgba(6,95,70,0.85)' }}
              >
                {preset.label} safe
              </span>
            )}

            {showGrid && (
              <>
                {[33.333, 66.666].map((n) => (
                  <div
                    key={`v${n}`}
                    className="absolute top-0 bottom-0 w-px"
                    style={{ left: pct(n), background: 'rgba(255,255,255,0.35)' }}
                  />
                ))}
                {[33.333, 66.666].map((n) => (
                  <div
                    key={`h${n}`}
                    className="absolute left-0 right-0 h-px"
                    style={{ top: pct(n), background: 'rgba(255,255,255,0.35)' }}
                  />
                ))}
              </>
            )}
          </div>

          {/* Face zone hint — upper-centre oval, clear of the right rail.
              Keep the speaker's face inside; overlays/cards stay out. */}
          {showFaceZone && (
            <div
              className="absolute rounded-[50%]"
              style={{
                top: pct(top + 2),
                left: pct(left + 13),
                right: pct(right + 13),
                height: '34%',
                border: '1.5px dashed rgba(108,168,245,0.9)',
                background: 'rgba(108,168,245,0.07)',
              }}
            >
              {showLabels && (
                <span
                  className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white"
                  style={{ background: 'rgba(30,64,175,0.8)' }}
                >
                  Face zone
                </span>
              )}
            </div>
          )}

          {/* Subtitle zone hint — band above the caption/CTA block. */}
          {showSubtitleZone && (
            <div
              className="absolute rounded-[4px]"
              style={{
                bottom: pct(subtitleBottom),
                left: pct(left + 2),
                right: pct(right + 2),
                height: pct(subtitleHeight),
                border: '1.5px dashed rgba(245,185,92,0.95)',
                background: 'rgba(245,185,92,0.08)',
              }}
            >
              {showLabels && (
                <span
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white"
                  style={{ background: 'rgba(146,64,14,0.85)' }}
                >
                  Subtitle zone
                </span>
              )}
            </div>
          )}
        </>
      )}

      {/* Toggle bar — the only interactive part; everything else above is
          pointer-events-none via the root. */}
      {showToggle && (
        <div
          className="pointer-events-auto absolute left-2 top-2 flex items-center gap-1 rounded-full p-1 shadow-lg"
          style={{ background: 'rgba(17,24,39,0.82)', backdropFilter: 'blur(6px)' }}
          role="group"
          aria-label="Safe zone guides"
        >
          <button
            type="button"
            aria-pressed={isVisible}
            title={isVisible ? 'Hide safe zone guides' : 'Show safe zone guides'}
            onClick={() => setVisible(!isVisible)}
            className="rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors"
            style={{
              background: isVisible ? 'var(--accent, #ff8a50)' : 'transparent',
              color: isVisible ? 'var(--text-on-accent, #1b100b)' : 'rgba(255,255,255,0.75)',
            }}
          >
            Safe
          </button>
          {SAFE_ZONE_PLATFORMS.map((p) => {
            const active = isVisible && p.id === activePlatform;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                title={`${p.label} safe zone — ${p.hint}`}
                onClick={() => setPlatform(p.id)}
                className="rounded-full px-2 py-1 text-[10px] font-semibold transition-colors"
                style={{
                  background: active ? 'rgba(255,255,255,0.92)' : 'transparent',
                  color: active ? '#111827' : 'rgba(255,255,255,0.75)',
                }}
              >
                {p.shortLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default SafeZoneOverlay;
