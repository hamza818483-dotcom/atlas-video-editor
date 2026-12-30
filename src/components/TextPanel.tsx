import type {Clip} from '../types';
import { useId, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';

export interface TextPanelProps {
  onAdd: (text: string, style?:Partial<Clip>) => void;
}

type FontFamily = 'Hind Siliguri' | 'Inter';
type TextPosition = 'bottom' | 'lower-third' | 'center';

const FONT_PRESETS: { value: FontFamily; glyph: string; label: string }[] = [
  { value: 'Hind Siliguri', glyph: 'অ', label: 'Hind Siliguri' },
  { value: 'Inter', glyph: 'Aa', label: 'Inter' },
];

const SIZE_PRESETS: { label: string; value: number }[] = [
  { label: 'S', value: 32 },
  { label: 'M', value: 48 },
  { label: 'L', value: 64 },
  { label: 'XL', value: 80 },
];

const POSITION_OPTIONS: { value: TextPosition; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'lower-third', label: 'Lower third' },
  { value: 'center', label: 'Center' },
];

const COLOR_SWATCHES = [
  '#ffffff',
  '#18181b',
  '#793cd5',
  '#FF8A50',
  '#f59e0b',
  '#16a34a',
  '#2563eb',
  '#dc2626',
];

const GRADIENT_PRESETS: { name: string; from: string; to: string }[] = [
  { name: 'Violet', from: '#793cd5', to: '#c084fc' },
  { name: 'Sunset', from: '#FF8A50', to: '#f59e0b' },
  { name: 'Gold', from: '#f59e0b', to: '#fde68a' },
  { name: 'Ocean', from: '#2563eb', to: '#22d3ee' },
  { name: 'Emerald', from: '#16a34a', to: '#a3e635' },
  { name: 'Mono', from: '#ffffff', to: '#9ca3af' },
];

const labelClass =
  'mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400';

const inputClass =
  'w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-2 focus:ring-zinc-900/10 dark:border-[#26282E]/80 dark:bg-[#20222A]/70 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-white/10';

const chipClass = (active: boolean) =>
  `rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
    active
      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 dark:bg-[#20222A] dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100'
  }`;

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

  const applyGradientPreset = (from: string, to: string) => {
    setColor(from);
    setGradientEnd(to);
    setGradient(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmed) return;
    onAdd(trimmed,{textFont:font,textSize:size,textColor:color,textGradient:gradient?gradientEnd:undefined,textShadow:shadow,textPosition:position});
    setText('');
  };

  return (
    <section className="w-full rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-[#26282E] dark:bg-[#181A1F] dark:shadow-none">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Text</h2>

      <form onSubmit={handleSubmit} className="mt-3.5 space-y-4">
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
          className={`relative flex aspect-video w-full justify-center overflow-hidden rounded-lg bg-zinc-950 px-5 ring-1 ring-black/10 dark:ring-white/10 ${previewPositionClass}`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded border border-dashed border-white/10"
          />
          <span
            className={`relative max-w-full break-words text-center ${trimmed ? '' : 'opacity-50'}`}
            style={previewTextStyle}
          >
            {previewText}
          </span>
        </div>

        <div>
          <span className={labelClass}>Font</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Font">
            {FONT_PRESETS.map((preset) => {
              const active = font === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFont(preset.value)}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition ${
                    active
                      ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900 dark:border-zinc-100 dark:bg-[#20222A] dark:ring-zinc-100'
                      : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 dark:border-[#26282E]/80 dark:hover:border-zinc-600 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold leading-none text-zinc-900 dark:text-zinc-100"
                    style={{ fontFamily: `'${preset.value}', 'Inter', system-ui, sans-serif` }}
                  >
                    {preset.glyph}
                  </span>
                  <span className="truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor={`${uid}-size`}
              className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Size
            </label>
            <div className="flex items-center gap-1" role="group" aria-label="Size presets">
              {SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={size === preset.value}
                  onClick={() => setSize(preset.value)}
                  className={chipClass(size === preset.value)}
                >
                  {preset.label}
                </button>
              ))}
              <span className="ml-1.5 w-10 text-right text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                {size}px
              </span>
            </div>
          </div>
          <input
            id={`${uid}-size`}
            type="range"
            min={16}
            max={96}
            step={1}
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            className="w-full accent-primary"
          />
        </div>

        <div>
          <span className={labelClass}>Position</span>
          <div
            className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#20222A]"
            role="group"
            aria-label="Position"
          >
            {POSITION_OPTIONS.map((option) => {
              const active = position === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPosition(option.value)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-[#181A1F] dark:text-zinc-100 dark:shadow-none dark:ring-1 dark:ring-zinc-700'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-color`} className={labelClass}>
            {gradient ? 'Gradient start' : 'Color'}
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Use color ${swatch}`}
                aria-pressed={color === swatch}
                onClick={() => setColor(swatch)}
                className={`h-7 w-7 rounded-full border transition ${
                  color === swatch
                    ? 'border-zinc-900 ring-2 ring-zinc-900/25 ring-offset-1 ring-offset-white dark:border-zinc-100 dark:ring-zinc-100/40 dark:ring-offset-zinc-900'
                    : 'border-zinc-300 hover:scale-105 hover:border-zinc-500 dark:border-zinc-600 dark:hover:border-zinc-400'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
            <span className="mx-1 h-6 w-px bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
            <input
              id={`${uid}-color`}
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              aria-label="Custom color"
              className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1 dark:border-[#26282E] dark:bg-[#20222A]"
            />
            <span className="text-xs font-medium uppercase tabular-nums text-zinc-600 dark:text-zinc-400">
              {color}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span
              id={`${uid}-gradient-label`}
              className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Gradient
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={gradient}
              aria-labelledby={`${uid}-gradient-label`}
              onClick={() => setGradient((value) => !value)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                gradient ? 'bg-primary' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  gradient ? 'left-[22px]' : 'left-0.5'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Gradient presets">
            {GRADIENT_PRESETS.map((preset) => {
              const active = gradient && color === preset.from && gradientEnd === preset.to;
              return (
                <button
                  key={preset.name}
                  type="button"
                  aria-label={`Use ${preset.name} gradient`}
                  aria-pressed={active}
                  title={preset.name}
                  onClick={() => applyGradientPreset(preset.from, preset.to)}
                  className={`h-7 w-10 rounded-md border transition ${
                    active
                      ? 'border-zinc-900 ring-2 ring-zinc-900/25 ring-offset-1 ring-offset-white dark:border-zinc-100 dark:ring-zinc-100/40 dark:ring-offset-zinc-900'
                      : 'border-zinc-300 hover:scale-105 hover:border-zinc-500 dark:border-zinc-600 dark:hover:border-zinc-400'
                  }`}
                  style={{ backgroundImage: `linear-gradient(90deg, ${preset.from}, ${preset.to})` }}
                />
              );
            })}
          </div>

          {gradient && (
            <div className="mt-3 flex items-center gap-2">
              <label
                htmlFor={`${uid}-gradient-end`}
                className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                End
              </label>
              <input
                id={`${uid}-gradient-end`}
                type="color"
                value={gradientEnd}
                onChange={(event) => setGradientEnd(event.target.value)}
                className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1 dark:border-[#26282E] dark:bg-[#20222A]"
              />
              <span className="text-xs font-medium uppercase tabular-nums text-zinc-600 dark:text-zinc-400">
                {gradientEnd}
              </span>
              <span
                aria-hidden="true"
                className="ml-auto h-6 flex-1 rounded-md border border-zinc-200 dark:border-[#26282E]"
                style={{ backgroundImage: `linear-gradient(90deg, ${color}, ${gradientEnd})` }}
              />
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor={`${uid}-shadow`}
              className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Shadow
            </label>
            <span className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {shadow}px
            </span>
          </div>
          <input
            id={`${uid}-shadow`}
            type="range"
            min={0}
            max={24}
            step={1}
            value={shadow}
            onChange={(event) => setShadow(Number(event.target.value))}
            className="w-full accent-primary"
          />
        </div>

        <button
          type="submit"
          disabled={!trimmed}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
        >
          Add text clip
        </button>
      </form>
    </section>
  );
}
