import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import ColorWheel from './ColorWheel';
import type { SubtitleStyle } from '../types';

/**
 * CaptionStylePanel — ATLAS caption style picker.
 *
 * Six house styles, font-size / position sliders, live 9:16 preview and an
 * Apply button. Self-contained: it owns its draft state and only reports the
 * chosen config through `onApply` (and optionally live through `onChange`).
 *
 * Wiring (parent side, not done here):
 *   <CaptionStylePanel
 *     onApply={(cfg) => setSubtitle((s) => ({ ...s, ...captionStyleToSubtitle(cfg) }))}
 *   />
 * `cfg.positionY` is "% from bottom" (same convention as Preview's textPos.y).
 */

export type CaptionStyleId =
  | 'bottom-shadow'
  | 'karaoke-purple'
  | 'cutmaster-gradient'
  | 'sabbir-keyword'
  | 'mohai-cream'
  | 'matro-2-mark-pill';

export interface CaptionStyleConfig {
  styleId: CaptionStyleId;
  /** Hero font size, editor units (Preview treats subtitle.size the same way). */
  fontSize: number;
  /** Caption distance from the bottom edge, percent of frame height. */
  positionY: number;
  textColor: string;
  /** Keyword / spoken-word / gradient colour, depending on the style. */
  highlightColor: string;
  // Derived fields, kept in sync so the parent can apply without a lookup:
  heroColor: string;
  gradient: boolean;
  scrimOpacity: number;
  entrance: string;
  sfx: boolean;
}

interface CaptionStylePreset {
  id: CaptionStyleId;
  name: string;
  banglaName: string;
  hint: string;
  textColor: string;
  highlightColor: string;
  gradient: boolean;
  scrimOpacity: number;
  entrance: string;
  sfx: boolean;
  defaultFontSize: number;
  defaultPositionY: number;
  sampleSmall: string;
  sampleHero: string;
}

export const CAPTION_STYLES: CaptionStylePreset[] = [
  {
    id: 'bottom-shadow',
    name: 'Bottom Shadow',
    banglaName: 'নিচে ছায়া',
    hint: 'White Hind Siliguri Bold, soft shadow + scrim',
    textColor: '#FFFFFF',
    highlightColor: '#FFFFFF',
    gradient: false,
    scrimOpacity: 0.55,
    entrance: 'fade-blur-drift',
    sfx: false,
    defaultFontSize: 56,
    defaultPositionY: 12,
    sampleSmall: 'হৃৎপিণ্ডের গঠন',
    sampleHero: 'মনে রাখো সহজে',
  },
  {
    id: 'karaoke-purple',
    name: 'Karaoke Purple',
    banglaName: 'কারাওকে বেগুনি',
    hint: 'Spoken word in a purple #793CD5 box',
    textColor: '#FFFFFF',
    highlightColor: '#793CD5',
    gradient: false,
    scrimOpacity: 0.5,
    entrance: 'word-stagger',
    sfx: false,
    defaultFontSize: 56,
    defaultPositionY: 14,
    sampleSmall: 'কথা অনুযায়ী',
    sampleHero: 'প্রতিটি শব্দ জ্বলবে',
  },
  {
    id: 'cutmaster-gradient',
    name: 'CutMaster Gradient',
    banglaName: 'কাটমাস্টার গ্রেডিয়েন্ট',
    hint: 'Small white line, gold gradient keyword',
    textColor: '#FFFFFF',
    highlightColor: '#F5A623',
    gradient: true,
    scrimOpacity: 0.42,
    entrance: 'pop',
    sfx: true,
    defaultFontSize: 64,
    defaultPositionY: 14,
    sampleSmall: 'মাত্র ২ মার্ক',
    sampleHero: 'অটো এডিট',
  },
  {
    id: 'sabbir-keyword',
    name: 'Sabbir Keyword',
    banglaName: 'সাব্বির কীওয়ার্ড',
    hint: 'Big orange keyword, karaoke dim, pop',
    textColor: '#FFFFFF',
    highlightColor: '#F97316',
    gradient: false,
    scrimOpacity: 0.48,
    entrance: 'pop',
    sfx: true,
    defaultFontSize: 64,
    defaultPositionY: 14,
    sampleSmall: 'কেমিস্ট্রিতে দক্ষতা চাই',
    sampleHero: 'কেমিস্ট্রি ২০+',
  },
  {
    id: 'mohai-cream',
    name: 'Mohai Cream',
    banglaName: 'মোহাই ক্রিম',
    hint: 'Cream keyword with a soft glow, 4–5x',
    textColor: '#FFF7E8',
    highlightColor: '#FCD46C',
    gradient: false,
    scrimOpacity: 0.4,
    entrance: 'letter-stagger',
    sfx: true,
    defaultFontSize: 72,
    defaultPositionY: 16,
    sampleSmall: 'আগে ছোট সাদা',
    sampleHero: 'বড় কীওয়ার্ড',
  },
  {
    id: 'matro-2-mark-pill',
    name: 'মাত্র ২ মার্ক Pill',
    banglaName: 'মাত্র ২ মার্ক পিল',
    hint: 'Black-glass gold pill, Hind Siliguri Bold',
    textColor: '#FFFFFF',
    highlightColor: '#FCD46C',
    gradient: true,
    scrimOpacity: 0.55,
    entrance: 'pop',
    sfx: true,
    defaultFontSize: 64,
    defaultPositionY: 12,
    sampleSmall: 'মাত্র ২ মার্ক',
    sampleHero: 'নিশ্চিত',
  },
];

const presetById = (id: CaptionStyleId): CaptionStylePreset =>
  CAPTION_STYLES.find((s) => s.id === id) ?? CAPTION_STYLES[0];

function buildConfig(
  styleId: CaptionStyleId,
  fontSize: number,
  positionY: number,
  textColor: string,
  highlightColor: string,
): CaptionStyleConfig {
  const preset = presetById(styleId);
  return {
    styleId,
    fontSize,
    positionY,
    textColor,
    highlightColor,
    // Mohai's hero is the cream text colour; every other style's hero is the
    // highlight/keyword colour.
    heroColor: styleId === 'mohai-cream' ? textColor : highlightColor,
    gradient: preset.gradient,
    scrimOpacity: preset.scrimOpacity,
    entrance: preset.entrance,
    sfx: preset.sfx,
  };
}

export const DEFAULT_CAPTION_STYLE: CaptionStyleConfig = (() => {
  const p = presetById('karaoke-purple');
  return buildConfig(p.id, p.defaultFontSize, p.defaultPositionY, p.textColor, p.highlightColor);
})();

/** Map an applied config onto the existing SubtitleStyle shape. */
export function captionStyleToSubtitle(
  cfg: CaptionStyleConfig,
): Pick<SubtitleStyle, 'heroColor' | 'gradient' | 'scrimOpacity' | 'size' | 'entrance' | 'sfx'> {
  return {
    heroColor: cfg.heroColor,
    gradient: cfg.gradient,
    scrimOpacity: cfg.scrimOpacity,
    size: cfg.fontSize,
    entrance: cfg.entrance,
    sfx: cfg.sfx,
  };
}

export interface CaptionStylePanelProps {
  /** Seed / externally controlled config. Partial is fine. */
  value?: Partial<CaptionStyleConfig>;
  /** Sample lines for the preview. Defaults to each style's own sample. */
  smallText?: string;
  heroText?: string;
  onApply?: (config: CaptionStyleConfig) => void;
  /** Fired on every draft change, for live preview in the parent. */
  onChange?: (config: CaptionStyleConfig) => void;
  className?: string;
}

const FONT_MIN = 28;
const FONT_MAX = 90;
const POS_MIN = 4;
const POS_MAX = 45;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const SHADOW = '0 2px 12px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.9)';

function gradientText(from: string, mid: string, to: string): CSSProperties {
  return {
    backgroundImage: `linear-gradient(180deg, ${from} 0%, ${mid} 55%, ${to} 100%)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.65))',
  };
}

/** Renders one caption in a given style. `scale` shrinks editor units to px. */
function CaptionText({
  cfg,
  small,
  hero,
  scale,
  activeWord,
}: {
  cfg: CaptionStyleConfig;
  small: string;
  hero: string;
  scale: number;
  activeWord: number;
}) {
  const heroPx = Math.max(11, cfg.fontSize * scale);
  const smallPx = Math.max(8, cfg.fontSize * scale * 0.42);
  const words = hero.trim().split(/\s+/).filter(Boolean);
  const base: CSSProperties = {
    fontFamily: "'Hind Siliguri', Inter, system-ui, sans-serif",
    textAlign: 'center',
    lineHeight: 1.15,
  };
  const smallLine = small ? (
    <div
      style={{ ...base, fontSize: smallPx, fontWeight: 600, color: cfg.textColor, textShadow: SHADOW }}
    >
      {small}
    </div>
  ) : null;

  switch (cfg.styleId) {
    case 'karaoke-purple':
      return (
        <div>
          {smallLine}
          <div style={{ ...base, fontSize: heroPx, fontWeight: 800, marginTop: smallPx * 0.25 }}>
            {words.map((word, i) => (
              <Fragment key={i}>
              <span
                style={
                  i === activeWord % Math.max(words.length, 1)
                    ? {
                        background: cfg.highlightColor,
                        color: '#FFFFFF',
                        borderRadius: heroPx * 0.18,
                        padding: `0 ${heroPx * 0.16}px`,
                        boxDecorationBreak: 'clone',
                        WebkitBoxDecorationBreak: 'clone',
                      }
                    : { color: cfg.textColor, textShadow: SHADOW }
                }
              >
                {word}
              </span>
              {i < words.length - 1 ? '\u00A0' : ''}
              </Fragment>
            ))}
          </div>
        </div>
      );
    case 'cutmaster-gradient':
      return (
        <div>
          {smallLine}
          <div
            style={{
              ...base,
              ...gradientText('#FFE873', cfg.highlightColor, '#E8890C'),
              fontSize: heroPx,
              fontWeight: 800,
              marginTop: smallPx * 0.2,
            }}
          >
            {hero}
          </div>
        </div>
      );
    case 'sabbir-keyword':
      return (
        <div>
          {smallLine}
          <div
            style={{
              ...base,
              fontSize: heroPx,
              fontWeight: 800,
              color: cfg.highlightColor,
              textShadow: SHADOW,
              marginTop: smallPx * 0.2,
            }}
          >
            {hero}
          </div>
        </div>
      );
    case 'mohai-cream':
      return (
        <div>
          {small ? (
            <div style={{ ...base, fontSize: smallPx, fontWeight: 600, color: '#FFFFFF', textShadow: SHADOW }}>
              {small}
            </div>
          ) : null}
          <div
            style={{
              ...base,
              fontSize: heroPx,
              fontWeight: 800,
              color: cfg.textColor,
              letterSpacing: '0.01em',
              textShadow: `0 0 ${heroPx * 0.45}px ${cfg.highlightColor}66, 0 2px 14px rgba(0,0,0,0.75)`,
              marginTop: smallPx * 0.2,
            }}
          >
            {hero}
          </div>
        </div>
      );
    case 'matro-2-mark-pill':
      return (
        <div
          style={{
            display: 'inline-block',
            background: 'rgba(8,8,10,0.72)',
            border: `1px solid ${cfg.highlightColor}59`,
            borderRadius: 999,
            padding: `${heroPx * 0.22}px ${heroPx * 0.55}px`,
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
          }}
        >
          {small ? (
            <div
              style={{
                ...base,
                ...gradientText('#FFE873', cfg.highlightColor, '#E8890C'),
                fontSize: smallPx * 1.15,
                fontWeight: 800,
              }}
            >
              {small}
            </div>
          ) : null}
          <div style={{ ...base, fontSize: heroPx * 0.72, fontWeight: 800, color: cfg.textColor }}>
            {hero}
          </div>
        </div>
      );
    case 'bottom-shadow':
    default:
      return (
        <div>
          {smallLine}
          <div
            style={{
              ...base,
              fontSize: heroPx,
              fontWeight: 800,
              color: cfg.textColor,
              textShadow: SHADOW,
              marginTop: smallPx * 0.25,
            }}
          >
            {words.map((word, i) => (
              <Fragment key={i}>
              <span
                style={
                  i === words.length - 1 && cfg.highlightColor.toUpperCase() !== '#FFFFFF'
                    ? { color: cfg.highlightColor }
                    : undefined
                }
              >
                {word}
              </span>
              {i < words.length - 1 ? '\u00A0' : ''}
              </Fragment>
            ))}
          </div>
        </div>
      );
  }
}

export default function CaptionStylePanel({
  value,
  smallText,
  heroText,
  onApply,
  onChange,
  className = '',
}: CaptionStylePanelProps) {
  const uid = useId().replace(/:/g, '');
  const seed = useMemo<CaptionStyleConfig>(() => {
    const styleId = value?.styleId ?? DEFAULT_CAPTION_STYLE.styleId;
    const preset = presetById(styleId);
    return buildConfig(
      styleId,
      clamp(value?.fontSize ?? preset.defaultFontSize, FONT_MIN, FONT_MAX),
      clamp(value?.positionY ?? preset.defaultPositionY, POS_MIN, POS_MAX),
      value?.textColor ?? preset.textColor,
      value?.highlightColor ?? preset.highlightColor,
    );
    // Seed only; later external changes are synced by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [cfg, setCfg] = useState<CaptionStyleConfig>(seed);
  const [applied, setApplied] = useState(false);
  const [activeWord, setActiveWord] = useState(0);
  const lastExternal = useRef<string>('');

  // Sync when the parent hands us a genuinely different config.
  useEffect(() => {
    if (!value) return;
    const key = JSON.stringify(value);
    if (key === lastExternal.current) return;
    lastExternal.current = key;
    setCfg((prev) => {
      const styleId = value.styleId ?? prev.styleId;
      const preset = presetById(styleId);
      return buildConfig(
        styleId,
        clamp(value.fontSize ?? prev.fontSize, FONT_MIN, FONT_MAX),
        clamp(value.positionY ?? prev.positionY, POS_MIN, POS_MAX),
        value.textColor ?? (value.styleId ? preset.textColor : prev.textColor),
        value.highlightColor ?? (value.styleId ? preset.highlightColor : prev.highlightColor),
      );
    });
  }, [value]);

  // Karaoke preview: cycle the spoken-word box.
  useEffect(() => {
    if (cfg.styleId !== 'karaoke-purple') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setActiveWord((w) => w + 1), 650);
    return () => window.clearInterval(t);
  }, [cfg.styleId]);

  const update = (next: CaptionStyleConfig) => {
    setCfg(next);
    setApplied(false);
    onChange?.(next);
  };
  const patch = (p: Partial<CaptionStyleConfig>) =>
    update(
      buildConfig(
        p.styleId ?? cfg.styleId,
        clamp(p.fontSize ?? cfg.fontSize, FONT_MIN, FONT_MAX),
        clamp(p.positionY ?? cfg.positionY, POS_MIN, POS_MAX),
        p.textColor ?? cfg.textColor,
        p.highlightColor ?? cfg.highlightColor,
      ),
    );
  const pickStyle = (id: CaptionStyleId) => {
    const preset = presetById(id);
    // Style switch resets colours/size/position to that style's house values.
    update(buildConfig(id, preset.defaultFontSize, preset.defaultPositionY, preset.textColor, preset.highlightColor));
  };

  const preset = presetById(cfg.styleId);
  const small = smallText ?? preset.sampleSmall;
  const hero = heroText ?? preset.sampleHero;

  return (
    <section className={`card p-4 ${className}`} aria-label="Caption style">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Caption style</h2>
          <p className="muted mt-0.5 text-xs">স্টাইল বেছে নিন, তারপর Apply করুন।</p>
        </div>
        <span className="chip shrink-0">{preset.name}</span>
      </div>

      {/* Live 9:16 preview */}
      <div
        className="relative mx-auto mb-4 aspect-[9/16] max-h-[340px] w-full max-w-[210px] overflow-hidden rounded-xl ring-1 ring-black/15"
        style={{
          background:
            'linear-gradient(165deg, #2b2f38 0%, #14532d 55%, #7c2d12 100%)',
        }}
        aria-label={`Preview: ${preset.name}`}
      >
        {/* Speaker silhouette hint, so the caption safe zone reads clearly. */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[13%] aspect-square w-[42%] -translate-x-1/2 rounded-full bg-white/85"
          style={{ boxShadow: '0 74px 0 26px rgba(255,255,255,0.5)' }}
        />
        {/* Bottom scrim, strength follows the style. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent"
          style={{ opacity: cfg.scrimOpacity }}
        />
        {/* Safe-zone guide */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-[6%] top-[8%] rounded-lg border border-dashed border-white/25"
        />
        <div
          className="absolute inset-x-2 px-1 text-center"
          style={{ bottom: `${cfg.positionY}%` }}
        >
          <div key={cfg.styleId} className={cfg.styleId === 'sabbir-keyword' ? 'animate-sabbir-pop' : undefined}>
            <CaptionText cfg={cfg} small={small} hero={hero} scale={0.42} activeWord={activeWord} />
          </div>
        </div>
      </div>

      {/* Style picker */}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Caption styles">
        {CAPTION_STYLES.map((s) => {
          const active = s.id === cfg.styleId;
          const miniCfg = buildConfig(s.id, 44, s.defaultPositionY, s.textColor, s.highlightColor);
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => pickStyle(s.id)}
              className="overflow-hidden rounded-lg border text-left transition"
              style={{
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                background: 'var(--surface-raised)',
                boxShadow: active ? '0 0 0 1px var(--accent)' : undefined,
              }}
            >
              <span
                aria-hidden="true"
                className="flex h-16 items-end justify-center overflow-hidden px-2 pb-2"
                style={{ background: 'linear-gradient(180deg, #3a3f4a, #101114)' }}
              >
                <CaptionText
                  cfg={miniCfg}
                  small={s.sampleSmall}
                  hero={s.sampleHero}
                  scale={0.34}
                  activeWord={1}
                />
              </span>
              <span className="block px-2.5 py-2">
                <span className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {s.name}
                </span>
                <span className="block text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {s.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Sliders */}
      <div className="mt-4 space-y-4">
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-size`} className="label">
              Font size · ফন্ট সাইজ
            </label>
            <span className="chip tabular-nums">{Math.round(cfg.fontSize)}</span>
          </div>
          <input
            id={`${uid}-size`}
            type="range"
            min={FONT_MIN}
            max={FONT_MAX}
            step={1}
            value={cfg.fontSize}
            aria-valuetext={`${Math.round(cfg.fontSize)}`}
            onChange={(e) => patch({ fontSize: Number(e.target.value) })}
            className="atlas-range mt-1 w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-pos`} className="label">
              Position · নিচ থেকে দূরত্ব
            </label>
            <span className="chip tabular-nums">{Math.round(cfg.positionY)}%</span>
          </div>
          <input
            id={`${uid}-pos`}
            type="range"
            min={POS_MIN}
            max={POS_MAX}
            step={1}
            value={cfg.positionY}
            aria-valuetext={`${Math.round(cfg.positionY)} percent from bottom`}
            onChange={(e) => patch({ positionY: Number(e.target.value) })}
            className="atlas-range mt-1 w-full"
          />
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            মুখের নিচে রাখুন — safe zone-এর ভেতরে থাকলে ভালো।
          </p>
        </div>

        {/* Colours via the existing colour wheel */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label" id={`${uid}-text-color-label`}>
              Text colour
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <ColorWheel
                id={`${uid}-text-color`}
                label="Caption text"
                value={cfg.textColor}
                onChange={(c) => patch({ textColor: c })}
              />
              <span className="font-mono text-xs uppercase" style={{ color: 'var(--text-secondary)' }}>
                {cfg.textColor}
              </span>
            </div>
          </div>
          <div>
            <span className="label" id={`${uid}-highlight-color-label`}>
              Keyword colour
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <ColorWheel
                id={`${uid}-highlight-color`}
                label="Caption keyword"
                value={cfg.highlightColor}
                onChange={(c) => patch({ highlightColor: c })}
              />
              <span className="font-mono text-xs uppercase" style={{ color: 'var(--text-secondary)' }}>
                {cfg.highlightColor}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          className="btn flex-1"
          onClick={() => {
            onApply?.(cfg);
            setApplied(true);
          }}
        >
          {applied ? 'Applied' : 'Apply caption style'}
        </button>
        <button
          type="button"
          className="btn2"
          onClick={() => pickStyle(cfg.styleId)}
          aria-label="Reset this style to its defaults"
        >
          Reset
        </button>
      </div>
      {applied ? (
        <p className="mt-2 text-xs" role="status" style={{ color: 'var(--text-secondary)' }}>
          {preset.name} · size {Math.round(cfg.fontSize)} · bottom {Math.round(cfg.positionY)}%
        </p>
      ) : null}
    </section>
  );
}
