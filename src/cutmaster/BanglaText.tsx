import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';

export interface BanglaTextProps {
  onAdd?: (t: string) => void;
}

type BanglaFont = 'Hind Siliguri' | 'Noto Sans Bengali' | 'Baloo Da 2';
type TextStyle = 'hero' | 'subtitle' | 'pill' | 'outline';

const HERO_ORANGE = '#F05623';
const ACCENT_ORANGE = '#FF8A50';

const FONTS: { value: BanglaFont; label: string; note: string; sample: string }[] = [
  { value: 'Hind Siliguri', label: 'Hind Siliguri', note: 'Subtitle standard', sample: 'বাংলা সাবটাইটেল' },
  { value: 'Noto Sans Bengali', label: 'Noto Sans Bengali', note: 'Clean body text', sample: 'বাংলা লেখা' },
  { value: 'Baloo Da 2', label: 'Baloo Da 2', note: 'Rounded hero display', sample: 'বাংলা হিরো' },
];

const STYLES: { value: TextStyle; label: string; note: string }[] = [
  { value: 'hero', label: 'Hero Orange', note: 'Big orange headline' },
  { value: 'subtitle', label: 'Subtitle', note: 'White bold, soft shadow' },
  { value: 'pill', label: 'Highlight Pill', note: 'Text on colour pill' },
  { value: 'outline', label: 'Outline', note: 'Stroke, transparent fill' },
];

const COLORS: { value: string; label: string }[] = [
  { value: HERO_ORANGE, label: 'Hero orange' },
  { value: ACCENT_ORANGE, label: 'Accent orange' },
  { value: '#FFFFFF', label: 'White' },
  { value: '#793CD5', label: 'Purple' },
  { value: '#F5B301', label: 'Gold' },
  { value: '#22C55E', label: 'Green' },
  { value: '#17181C', label: 'Charcoal' },
];

const SIZE_PRESETS: { label: string; value: number }[] = [
  { label: 'S', value: 32 },
  { label: 'M', value: 48 },
  { label: 'L', value: 64 },
  { label: 'XL', value: 84 },
];

const WEIGHTS: { label: string; value: number }[] = [
  { label: 'Semibold', value: 600 },
  { label: 'Bold', value: 700 },
  { label: 'Extra bold', value: 800 },
];

const PHRASES = ['মাত্র ২ মার্ক', 'কেমিস্ট্রি ২০+', 'গুরুত্বপূর্ণ টপিক', 'এখনই শুরু করো'];

const FONT_LINK_ID = 'atlas-bangla-fonts';
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@500;600;700;800' +
  '&family=Hind+Siliguri:wght@400;500;600;700' +
  '&family=Noto+Sans+Bengali:wght@400;500;600;700;800&display=swap';

/** Noto / Baloo are not in index.html, so load the Bangla families once here. */
function useBanglaFonts() {
  useEffect(() => {
    if (document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
}

function fontStack(font: BanglaFont): string {
  return `'${font}', 'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif`;
}

/** Hind Siliguri tops out at 700; the other two carry 800. */
function clampWeight(font: BanglaFont, weight: number): number {
  return font === 'Hind Siliguri' ? Math.min(weight, 700) : weight;
}

/** Readable text colour on top of a pill of the given colour. */
function onColor(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return '#FFFFFF';
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#20140D' : '#FFFFFF';
}

export default function BanglaText({ onAdd }: BanglaTextProps) {
  useBanglaFonts();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [text, setText] = useState('কেমিস্ট্রি ২০+');
  const [font, setFont] = useState<BanglaFont>('Hind Siliguri');
  const [style, setStyle] = useState<TextStyle>('hero');
  const [color, setColor] = useState(HERO_ORANGE);
  const [size, setSize] = useState(64);
  const [weight, setWeight] = useState(700);
  const [status, setStatus] = useState('');
  const statusTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  const trimmed = text.trim();
  const previewText = trimmed || 'বাংলা লেখা এখানে দেখাবে';
  const effectiveWeight = clampWeight(font, weight);
  // Preview stage is narrower than a 1080-wide export, so scale the size down.
  const previewSize = Math.max(15, Math.round(size * 0.42));

  const applyStyle = (next: TextStyle) => {
    setStyle(next);
    if (next === 'hero') {
      setColor(HERO_ORANGE);
      setSize((s) => Math.max(s, 64));
      setWeight(700);
    } else if (next === 'subtitle') {
      setColor('#FFFFFF');
      setFont('Hind Siliguri');
      setWeight(700);
    } else if (next === 'pill') {
      setColor(ACCENT_ORANGE);
    } else {
      setColor('#FFFFFF');
    }
  };

  const textStyle: CSSProperties = {
    fontFamily: fontStack(font),
    fontSize: `${previewSize}px`,
    fontWeight: effectiveWeight,
    lineHeight: 1.25,
    letterSpacing: '0.01em',
    ...(style === 'pill'
      ? {
          backgroundColor: color,
          color: onColor(color),
          borderRadius: '999px',
          padding: '0.18em 0.55em',
          boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
        }
      : style === 'outline'
        ? {
            color: 'transparent',
            WebkitTextStroke: `2px ${color}`,
            textShadow: '0 6px 22px rgba(0,0,0,0.35)',
          }
        : {
            color,
            textShadow:
              style === 'hero'
                ? '0 4px 0 rgba(0,0,0,0.28), 0 12px 32px rgba(0,0,0,0.55)'
                : '0 2px 10px rgba(0,0,0,0.75), 0 6px 24px rgba(0,0,0,0.5)',
          }),
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmed) return;
    onAdd?.(trimmed);
    setStatus(onAdd ? 'Added to timeline' : 'Preview only — no timeline connected');
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(''), 2400);
  };

  const chip = (active: boolean): CSSProperties => ({
    minHeight: 28,
    padding: '3px 10px',
    borderRadius: 'var(--radius-sm)',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
    background: active ? 'var(--accent)' : 'var(--surface2)',
    color: active ? 'var(--on-accent)' : 'var(--text)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  });

  const optionCard = (active: boolean): CSSProperties => ({
    textAlign: 'left',
    padding: '8px 10px',
    borderRadius: 'var(--radius)',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
    background: active ? 'var(--surface2)' : 'var(--surface)',
    boxShadow: active ? '0 0 0 1px var(--accent)' : 'none',
    color: 'var(--text)',
    cursor: 'pointer',
    minWidth: 0,
  });

  return (
    <section className="card" style={{ padding: 14, width: '100%' }} aria-label="Bangla text">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Bangla Text
        </h2>
        <span className="muted" style={{ fontSize: 11, fontWeight: 600 }}>
          Bottom · face-safe
        </span>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14, marginTop: 12 }}>
        <div>
          <label htmlFor={`${uid}-text`} className="label" style={{ display: 'block', marginBottom: 6 }}>
            Text
          </label>
          <textarea
            id={`${uid}-text`}
            className="field"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="বাংলায় লিখুন"
            rows={2}
            autoComplete="off"
            style={{ fontFamily: fontStack(font), fontWeight: effectiveWeight, fontSize: 16, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }} role="group" aria-label="Quick phrases">
            {PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => setText(phrase)}
                style={{ ...chip(text === phrase), fontFamily: fontStack(font) }}
                aria-pressed={text === phrase}
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        {/* 9:16 preview: face zone stays clear, text is anchored to the bottom. */}
        <div>
          <span className="label" style={{ display: 'block', marginBottom: 6 }}>
            Preview
          </span>
          <div
            aria-label="Bangla text preview, bottom face-safe position"
            style={{
              position: 'relative',
              width: 'min(100%, 260px)',
              margin: '0 auto',
              aspectRatio: '9 / 16',
              maxHeight: 420,
              overflow: 'hidden',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              background: 'linear-gradient(180deg, #2A2D34 0%, #17181C 58%, #101114 100%)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Speaker silhouette occupying the upper, face-safe area. */}
            <div aria-hidden="true" style={{ position: 'relative', flex: '1 1 auto', minHeight: 0 }}>
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '16%',
                  width: '34%',
                  aspectRatio: '1',
                  transform: 'translateX(-50%)',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.16)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '52%',
                  width: '72%',
                  height: '48%',
                  transform: 'translateX(-50%)',
                  borderRadius: '50% 50% 0 0',
                  background: 'rgba(255,255,255,0.10)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: '6% 8% 4%',
                  border: '1px dashed rgba(255,255,255,0.28)',
                  borderRadius: 'var(--radius)',
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  top: '7.5%',
                  left: 0,
                  right: 0,
                  textAlign: 'center',
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'rgba(255,255,255,0.55)',
                }}
              >
                Face safe zone
              </span>
            </div>

            {/* Bottom text zone, clear of the face and of platform UI at the very bottom. */}
            <div
              style={{
                position: 'relative',
                flex: '0 0 auto',
                padding: '26px 18px 34px',
                textAlign: 'center',
                background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.72) 100%)',
              }}
            >
              <span
                className="line-clamp-3"
                style={{
                  ...textStyle,
                  display: style === 'pill' ? 'inline-block' : 'block',
                  maxWidth: '100%',
                  overflowWrap: 'break-word',
                  opacity: trimmed ? 1 : 0.55,
                }}
              >
                {previewText}
              </span>
              <span
                aria-hidden="true"
                style={{
                  display: 'block',
                  marginTop: 10,
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'rgba(255,255,255,0.5)',
                }}
              >
                Bottom safe margin
              </span>
            </div>
          </div>
        </div>

        <div>
          <span className="label" style={{ display: 'block', marginBottom: 6 }}>
            Font
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }} role="group" aria-label="Bangla font">
            {FONTS.map((option) => {
              const active = font === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFont(option.value)}
                  style={optionCard(active)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'block',
                      fontFamily: fontStack(option.value),
                      fontSize: 22,
                      fontWeight: clampWeight(option.value, 700),
                      lineHeight: 1.2,
                      color: active ? HERO_ORANGE : 'var(--text)',
                    }}
                  >
                    অ
                  </span>
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 650, marginTop: 2 }}>{option.label}</span>
                  <span className="muted" style={{ display: 'block', fontSize: 11, marginTop: 1 }}>
                    {option.note}
                  </span>
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'block',
                      fontFamily: fontStack(option.value),
                      fontSize: 13,
                      fontWeight: clampWeight(option.value, 600),
                      marginTop: 4,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {option.sample}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="label" style={{ display: 'block', marginBottom: 6 }}>
            Style
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }} role="group" aria-label="Text style">
            {STYLES.map((option) => {
              const active = style === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyStyle(option.value)}
                  style={optionCard(active)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      fontFamily: fontStack(font),
                      fontSize: 16,
                      fontWeight: 700,
                      lineHeight: 1.3,
                      ...(option.value === 'hero'
                        ? { color: HERO_ORANGE }
                        : option.value === 'pill'
                          ? {
                              backgroundColor: ACCENT_ORANGE,
                              color: '#20140D',
                              borderRadius: '999px',
                              padding: '1px 10px',
                            }
                          : option.value === 'outline'
                            ? { color: 'transparent', WebkitTextStroke: '1.5px var(--text)' }
                            : { color: 'var(--text)' }),
                    }}
                  >
                    বাংলা
                  </span>
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 650, marginTop: 4 }}>{option.label}</span>
                  <span className="muted" style={{ display: 'block', fontSize: 11, marginTop: 1 }}>
                    {option.note}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="label" style={{ display: 'block', marginBottom: 6 }}>
            {style === 'pill' ? 'Pill colour' : 'Colour'}
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {COLORS.map((option) => {
              const active = color.toLowerCase() === option.value.toLowerCase();
              return (
                <button
                  key={option.value}
                  type="button"
                  title={`${option.label} ${option.value}`}
                  aria-label={`Use ${option.label} ${option.value}`}
                  aria-pressed={active}
                  onClick={() => setColor(option.value)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    backgroundColor: option.value,
                    border: '1px solid var(--border)',
                    boxShadow: active ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)' : 'none',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                />
              );
            })}
            <input
              id={`${uid}-color`}
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value.toUpperCase())}
              aria-label="Custom colour"
              style={{
                width: 38,
                height: 32,
                padding: 2,
                borderRadius: 'var(--radius)',
                border: '1px solid var(--border)',
                background: 'var(--surface2)',
                cursor: 'pointer',
              }}
            />
            <span className="muted" style={{ fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
              {color.toUpperCase()}
            </span>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
            <label htmlFor={`${uid}-size`} className="label">
              Size
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} role="group" aria-label="Size presets">
              {SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={size === preset.value}
                  onClick={() => setSize(preset.value)}
                  style={chip(size === preset.value)}
                >
                  {preset.label}
                </button>
              ))}
              <span style={{ minWidth: 44, textAlign: 'right', fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {size}px
              </span>
            </div>
          </div>
          <input
            id={`${uid}-size`}
            type="range"
            min={24}
            max={96}
            step={1}
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div>
          <span className="label" style={{ display: 'block', marginBottom: 6 }}>
            Weight
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label="Font weight">
            {WEIGHTS.map((option) => {
              const active = weight === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWeight(option.value)}
                  style={{ ...chip(active), fontFamily: fontStack(font), fontWeight: clampWeight(font, option.value) }}
                >
                  {option.label} {option.value}
                </button>
              );
            })}
          </div>
          {font === 'Hind Siliguri' && weight > 700 && (
            <p className="muted" style={{ fontSize: 11, margin: '6px 0 0' }}>
              Hind Siliguri renders at 700 maximum.
            </p>
          )}
        </div>

        <div>
          <button type="submit" className="btn" disabled={!trimmed} style={{ width: '100%', opacity: trimmed ? 1 : 0.45 }}>
            Add Bangla text
          </button>
          <p aria-live="polite" className="muted" style={{ fontSize: 12, minHeight: 16, margin: '6px 0 0', textAlign: 'center' }}>
            {status}
          </p>
        </div>
      </form>
    </section>
  );
}
