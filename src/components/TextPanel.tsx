import { useId, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';

export interface TextPanelProps {
  onAdd: (text: string) => void;
}

type FontFamily = 'Hind Siliguri' | 'Inter';
type TextPosition = 'bottom' | 'lower-third' | 'center';

const FONT_OPTIONS: FontFamily[] = ['Hind Siliguri', 'Inter'];

const POSITION_OPTIONS: { value: TextPosition; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'lower-third', label: 'Lower third' },
  { value: 'center', label: 'Center' },
];

const COLOR_SWATCHES = ['#ffffff', '#111827', '#793cd5', '#16a34a', '#dc2626', '#f59e0b'];

const inputClass =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-900/10';
const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500';

export default function TextPanel({ onAdd }: TextPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [text, setText] = useState('');
  const [font, setFont] = useState<FontFamily>('Hind Siliguri');
  const [size, setSize] = useState(48);
  const [color, setColor] = useState('#ffffff');
  const [gradient, setGradient] = useState(false);
  const [gradientEnd, setGradientEnd] = useState('#793cd5');
  const [shadow, setShadow] = useState(8);
  const [position, setPosition] = useState<TextPosition>('bottom');

  const trimmed = text.trim();
  const previewText = trimmed || 'Your text preview';

  const previewTextStyle: CSSProperties = {
    fontFamily: `'${font}', ${font === 'Inter' ? 'system-ui, sans-serif' : "'Inter', system-ui, sans-serif"}`,
    fontSize: `${Math.max(14, Math.round(size * 0.55))}px`,
    lineHeight: 1.2,
    fontWeight: 700,
    filter:
      shadow > 0
        ? `drop-shadow(0 ${Math.round(shadow / 2)}px ${shadow}px rgba(0, 0, 0, 0.65))`
        : undefined,
    ...(gradient
      ? {
          backgroundImage: `linear-gradient(90deg, ${color}, ${gradientEnd})`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }
      : { color }),
  };

  const previewPositionClass =
    position === 'center'
      ? 'items-center pb-0'
      : position === 'lower-third'
        ? 'items-end pb-[18%]'
        : 'items-end pb-5';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmed) return;
    onAdd(trimmed);
    setText('');
  };

  return (
    <section className="w-full rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-gray-900">Text</h2>
      <p className="mt-0.5 text-xs text-gray-500">Style a text clip, then add it to the timeline.</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor={`${uid}-text`} className={labelClass}>
            Text
          </label>
          <input
            id={`${uid}-text`}
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type your text"
            autoComplete="off"
            className={inputClass}
            style={{ fontFamily: `'${font}', 'Inter', system-ui, sans-serif` }}
          />
        </div>

        <div
          aria-label="Text preview"
          className={`relative flex aspect-video w-full justify-center overflow-hidden rounded-xl bg-gray-900 px-5 ${previewPositionClass}`}
        >
          <span
            className={`max-w-full break-words text-center ${trimmed ? '' : 'opacity-50'}`}
            style={previewTextStyle}
          >
            {previewText}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${uid}-font`} className={labelClass}>
              Font
            </label>
            <select
              id={`${uid}-font`}
              value={font}
              onChange={(event) => setFont(event.target.value as FontFamily)}
              className={inputClass}
            >
              {FONT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-position`} className={labelClass}>
              Position
            </label>
            <select
              id={`${uid}-position`}
              value={position}
              onChange={(event) => setPosition(event.target.value as TextPosition)}
              className={inputClass}
            >
              {POSITION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={`${uid}-size`} className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Size
            </label>
            <span className="text-xs font-medium tabular-nums text-gray-700">{size}px</span>
          </div>
          <input
            id={`${uid}-size`}
            type="range"
            min={16}
            max={96}
            step={1}
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            className="w-full accent-green-600"
          />
        </div>

        <div>
          <label htmlFor={`${uid}-color`} className={labelClass}>
            {gradient ? 'Gradient start color' : 'Color'}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${uid}-color`}
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white p-1"
            />
            <span className="text-sm font-medium uppercase tabular-nums text-gray-700">{color}</span>
            <div className="ml-auto flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Use color ${swatch}`}
                  aria-pressed={color === swatch}
                  onClick={() => setColor(swatch)}
                  className={`h-6 w-6 rounded-full border transition ${
                    color === swatch
                      ? 'border-gray-900 ring-2 ring-gray-900/20'
                      : 'border-gray-300 hover:border-gray-500'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span id={`${uid}-gradient-label`} className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Gradient
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={gradient}
            aria-labelledby={`${uid}-gradient-label`}
            onClick={() => setGradient((value) => !value)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${
              gradient ? 'bg-gray-900' : 'bg-gray-300'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                gradient ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        {gradient && (
          <div>
            <label htmlFor={`${uid}-gradient-end`} className={labelClass}>
              Gradient end color
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`${uid}-gradient-end`}
                type="color"
                value={gradientEnd}
                onChange={(event) => setGradientEnd(event.target.value)}
                className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white p-1"
              />
              <span className="text-sm font-medium uppercase tabular-nums text-gray-700">{gradientEnd}</span>
              <span
                aria-hidden="true"
                className="ml-auto h-6 flex-1 rounded-md border border-gray-200"
                style={{ backgroundImage: `linear-gradient(90deg, ${color}, ${gradientEnd})` }}
              />
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={`${uid}-shadow`} className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Shadow
            </label>
            <span className="text-xs font-medium tabular-nums text-gray-700">{shadow}px</span>
          </div>
          <input
            id={`${uid}-shadow`}
            type="range"
            min={0}
            max={24}
            step={1}
            value={shadow}
            onChange={(event) => setShadow(Number(event.target.value))}
            className="w-full accent-green-600"
          />
        </div>

        <button
          type="submit"
          disabled={!trimmed}
          className="w-full rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add text clip
        </button>
      </form>
    </section>
  );
}
