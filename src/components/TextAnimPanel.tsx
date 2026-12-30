import { useEffect, useMemo, useState } from 'react';
import { playSendPop, playTypingKey, type SfxStop } from '../lib/sfx';
import type { CSSProperties } from 'react';

/**
 * TextAnimPanel — 16 text animations with live Bangla preview.
 *
 * Self-contained: no deps beyond React. Styles come from the app tokens
 * (src/tokens.css) plus a generated <style> block, so it can drop into
 * any panel/inspector slot without touching global CSS.
 *
 * Usage:
 *   <TextAnimPanel onApply={(sel) => applyToSelectedText(sel)} />
 *
 * sel = { id, speed, durationMs, className, css }
 * Inject `css` once (e.g. into the preview/export document), put
 * `className` on the text element, and split words/letters into
 * <span class="ta-word"> / <span class="ta-letter"> with style={{'--ta-i': i}}
 * for the stagger family — or just render <TextAnimPreview> which does it.
 */

export type TextAnimId =
  | 'pop'
  | 'fade-rise-blur'
  | 'word-stagger'
  | 'letter-stagger'
  | 'typewriter'
  | 'karaoke-highlight'
  | 'gradient-sweep'
  | 'bounce'
  | 'shake-lite'
  | 'slide-in-left'
  | 'zoom-blur'
  | 'flip-up'
  | 'wave'
  | 'glow-pulse'
  | 'underline-draw'
  | 'rotate-in';

export type TextAnimCategory = 'entrance' | 'emphasis' | 'subtitle';
export type TextAnimSplit = 'none' | 'word' | 'letter';

export interface TextAnimPreset {
  id: TextAnimId;
  name: string;
  nameBn: string;
  description: string;
  category: TextAnimCategory;
  /** How the text must be split into spans for this animation. */
  split: TextAnimSplit;
  /** Base duration at speed 1x, ms. Motion completes ~65% in, then holds. */
  baseDurationMs: number;
  /** True for animations meant to keep running (karaoke, wave, glow...). */
  loop: boolean;
}

export const TEXT_ANIMATIONS: TextAnimPreset[] = [
  { id: 'pop', name: 'Pop', nameBn: 'পপ', description: 'Scales up with a small overshoot. Hooks and key words.', category: 'entrance', split: 'none', baseDurationMs: 650, loop: false },
  { id: 'fade-rise-blur', name: 'Fade Rise Blur', nameBn: 'ফেড রাইজ', description: 'Fades in rising from below while blur clears. Premium default.', category: 'entrance', split: 'none', baseDurationMs: 900, loop: false },
  { id: 'word-stagger', name: 'Word Stagger', nameBn: 'শব্দ ধাপে ধাপে', description: 'Words rise in one after another. Subtitle lines.', category: 'subtitle', split: 'word', baseDurationMs: 1100, loop: false },
  { id: 'letter-stagger', name: 'Letter Stagger', nameBn: 'অক্ষর ধাপে ধাপে', description: 'Letters pop in sequence. Short headlines only.', category: 'entrance', split: 'letter', baseDurationMs: 1100, loop: false },
  { id: 'typewriter', name: 'Typewriter', nameBn: 'টাইপরাইটার', description: 'Characters appear one by one with a blinking caret.', category: 'subtitle', split: 'letter', baseDurationMs: 1600, loop: false },
  { id: 'karaoke-highlight', name: 'Karaoke Highlight', nameBn: 'কারাওকে হাইলাইট', description: 'Purple box sweeps word by word, ATLAS subtitle style.', category: 'subtitle', split: 'word', baseDurationMs: 2400, loop: true },
  { id: 'gradient-sweep', name: 'Gradient Sweep', nameBn: 'গ্রেডিয়েন্ট সুইপ', description: 'Violet-to-orange gradient flows through the text.', category: 'emphasis', split: 'none', baseDurationMs: 2200, loop: true },
  { id: 'bounce', name: 'Bounce', nameBn: 'বাউন্স', description: 'Drops in and bounces to rest. Playful, use sparingly.', category: 'entrance', split: 'none', baseDurationMs: 1000, loop: false },
  { id: 'shake-lite', name: 'Shake Lite', nameBn: 'হালকা ঝাঁকুনি', description: 'Small shake for warning or "ভুল" moments, then settles.', category: 'emphasis', split: 'none', baseDurationMs: 700, loop: false },
  { id: 'slide-in-left', name: 'Slide In Left', nameBn: 'বাম থেকে স্লাইড', description: 'Slides in from the left with a fade. Lower thirds.', category: 'entrance', split: 'none', baseDurationMs: 750, loop: false },
  { id: 'zoom-blur', name: 'Zoom Blur', nameBn: 'জুম ব্লার', description: 'Zooms from small and blurred into sharp focus.', category: 'entrance', split: 'none', baseDurationMs: 900, loop: false },
  { id: 'flip-up', name: 'Flip Up', nameBn: 'ফ্লিপ আপ', description: 'Flips up in 3D from the baseline.', category: 'entrance', split: 'none', baseDurationMs: 850, loop: false },
  { id: 'wave', name: 'Wave', nameBn: 'ঢেউ', description: 'Letters ripple in a continuous wave.', category: 'emphasis', split: 'letter', baseDurationMs: 1400, loop: true },
  { id: 'glow-pulse', name: 'Glow Pulse', nameBn: 'গ্লো পালস', description: 'Soft purple glow breathes behind the text.', category: 'emphasis', split: 'none', baseDurationMs: 1800, loop: true },
  { id: 'underline-draw', name: 'Underline Draw', nameBn: 'আন্ডারলাইন', description: 'Accent underline draws itself under the text.', category: 'emphasis', split: 'none', baseDurationMs: 900, loop: false },
  { id: 'rotate-in', name: 'Rotate In', nameBn: 'ঘুরে আসা', description: 'Rotates and scales into place. Sticker-style labels.', category: 'entrance', split: 'none', baseDurationMs: 750, loop: false },
];

export const getTextAnim = (id: TextAnimId): TextAnimPreset =>
  TEXT_ANIMATIONS.find((a) => a.id === id) ?? TEXT_ANIMATIONS[0];

export interface TextAnimSelection {
  id: TextAnimId;
  /** 0.25 – 2.5 */
  speed: number;
  /** Effective duration after speed, ms. */
  durationMs: number;
  /** Class to put on the text element. */
  className: string;
  /** Ready-to-inject CSS (keyframes + class rules) for this selection. */
  css: string;
}

export interface GenerateTextAnimCssOptions {
  speed?: number;
  /** Overrides baseDurationMs / speed when given. */
  durationMs?: number;
  /** Class name the rules bind to. Default 'atlas-text-anim'. */
  className?: string;
  /** Loop forever (preview / karaoke / wave). Default: preset.loop. */
  loop?: boolean;
  /** Word/letter count, so stagger delays fit inside durationMs. Default 12. */
  itemCount?: number;
}

const clampSpeed = (s: number) => Math.min(2.5, Math.max(0.25, s || 1));
const sanitizeClass = (c: string) => c.replace(/[^a-zA-Z0-9_-]/g, '') || 'atlas-text-anim';

/** Keyframe bodies. Motion finishes by ~65%, then holds so looping previews read cleanly. */
const KEYFRAMES: Record<TextAnimId, string> = {
  pop: `0%{opacity:0;transform:scale(.3)}40%{opacity:1;transform:scale(1.14)}55%{transform:scale(.96)}65%,100%{opacity:1;transform:scale(1)}`,
  'fade-rise-blur': `0%{opacity:0;transform:translateY(26px);filter:blur(10px)}65%,100%{opacity:1;transform:translateY(0);filter:blur(0)}`,
  'word-stagger': `0%{opacity:0;transform:translateY(18px);filter:blur(6px)}65%,100%{opacity:1;transform:translateY(0);filter:blur(0)}`,
  'letter-stagger': `0%{opacity:0;transform:translateY(14px) scale(.6)}45%{opacity:1;transform:translateY(-3px) scale(1.12)}65%,100%{opacity:1;transform:translateY(0) scale(1)}`,
  typewriter: `0%,4%{opacity:0}5%,100%{opacity:1}`,
  'karaoke-highlight': `0%,8%{background-size:0% 100%;color:inherit}38%,82%{background-size:100% 100%;color:#fff}96%,100%{background-size:100% 100%;color:inherit}`,
  'gradient-sweep': `0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}`,
  bounce: `0%{opacity:0;transform:translateY(-46px)}30%{opacity:1;transform:translateY(0)}42%{transform:translateY(-16px)}52%{transform:translateY(0)}60%{transform:translateY(-6px)}65%,100%{opacity:1;transform:translateY(0)}`,
  'shake-lite': `0%,100%{transform:translateX(0) rotate(0)}10%{transform:translateX(-5px) rotate(-1deg)}22%{transform:translateX(5px) rotate(1deg)}34%{transform:translateX(-4px)}46%{transform:translateX(4px)}56%{transform:translateX(-2px)}65%{transform:translateX(0) rotate(0)}`,
  'slide-in-left': `0%{opacity:0;transform:translateX(-64px)}65%,100%{opacity:1;transform:translateX(0)}`,
  'zoom-blur': `0%{opacity:0;transform:scale(.55);filter:blur(14px)}65%,100%{opacity:1;transform:scale(1);filter:blur(0)}`,
  'flip-up': `0%{opacity:0;transform:perspective(600px) rotateX(88deg)}65%,100%{opacity:1;transform:perspective(600px) rotateX(0deg)}`,
  wave: `0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}`,
  'glow-pulse': `0%,100%{text-shadow:0 0 6px rgba(121,60,213,.35)}50%{text-shadow:0 0 22px rgba(121,60,213,.95),0 0 44px rgba(121,60,213,.45)}`,
  'underline-draw': `0%{transform:scaleX(0)}65%,100%{transform:scaleX(1)}`,
  'rotate-in': `0%{opacity:0;transform:rotate(-9deg) scale(.7)}50%{opacity:1;transform:rotate(2deg) scale(1.04)}65%,100%{opacity:1;transform:rotate(0) scale(1)}`,
};

const EASING: Partial<Record<TextAnimId, string>> = {
  pop: 'cubic-bezier(.2,1.4,.4,1)',
  bounce: 'cubic-bezier(.28,.84,.42,1)',
  typewriter: 'steps(1,end)',
  wave: 'ease-in-out',
  'glow-pulse': 'ease-in-out',
  'gradient-sweep': 'ease-in-out',
  'karaoke-highlight': 'ease-in-out',
};

/**
 * Generate standalone CSS for one animation.
 * Split animations expect child spans: .ta-word / .ta-letter, each with
 * inline style="--ta-i:<index>" for the stagger delay.
 */
export function generateTextAnimCSS(id: TextAnimId, opts: GenerateTextAnimCssOptions = {}): string {
  const preset = getTextAnim(id);
  const speed = clampSpeed(opts.speed ?? 1);
  const durationMs = Math.round(opts.durationMs ?? preset.baseDurationMs / speed);
  const cls = sanitizeClass(opts.className ?? 'atlas-text-anim');
  const loop = opts.loop ?? preset.loop;
  const kf = `atlas-ta-${id}`;
  const iter = loop ? 'infinite' : '1';
  const ease = EASING[id] ?? 'cubic-bezier(.2,.8,.2,1)';
  const anim = (dur: number, delay = '0ms') =>
    `animation:${kf} ${dur}ms ${ease} ${delay} ${iter} both;`;

  const lines: string[] = [`@keyframes ${kf}{${KEYFRAMES[id]}}`];

  if (preset.split === 'word' || preset.split === 'letter') {
    const child = preset.split === 'word' ? 'ta-word' : 'ta-letter';
    // Each item animates in a slice of the total; delay spreads items across ~55%.
    const itemMs = Math.max(220, Math.round(durationMs * 0.45));
    const count = Math.max(1, opts.itemCount ?? 12);
    const stepMs = Math.max(16, Math.round((durationMs * 0.55) / count));
    lines.push(`.${cls} .${child}{display:inline-block;will-change:transform,opacity;${anim(itemMs, `calc(var(--ta-i,0)*${stepMs}ms)`)}}`);
    if (id === 'karaoke-highlight') {
      lines.push(
        `.${cls} .ta-word{padding:0 .18em;margin:0 -.05em;border-radius:.22em;background-image:linear-gradient(90deg,#793cd5,#793cd5);background-repeat:no-repeat;background-size:0% 100%;}`,
      );
    }
    if (id === 'typewriter') {
      lines.push(
        `@keyframes atlas-ta-caret{0%,49%{opacity:1}50%,100%{opacity:0}}`,
        `.${cls} .ta-caret{display:inline-block;width:.09em;height:1em;margin-left:.06em;vertical-align:-.12em;background:currentColor;animation:atlas-ta-caret 800ms steps(1,end) infinite;}`,
      );
    }
  } else if (id === 'gradient-sweep') {
    lines.push(
      `.${cls}{background-image:linear-gradient(90deg,#793cd5,#c084fc,#ff8a50,#793cd5);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;${anim(durationMs)}}`,
    );
  } else if (id === 'underline-draw') {
    lines.push(
      `.${cls}{position:relative;display:inline-block;}`,
      `.${cls}::after{content:"";position:absolute;left:0;right:0;bottom:-.08em;height:.09em;border-radius:999px;background:linear-gradient(90deg,#793cd5,#ff8a50);transform-origin:left center;${anim(durationMs)}}`,
    );
  } else if (id === 'flip-up') {
    lines.push(`.${cls}{display:inline-block;transform-origin:50% 100%;will-change:transform,opacity;${anim(durationMs)}}`);
  } else {
    lines.push(`.${cls}{display:inline-block;will-change:transform,opacity,filter;${anim(durationMs)}}`);
  }

  lines.push(
    `@media (prefers-reduced-motion:reduce){.${cls},.${cls} .ta-word,.${cls} .ta-letter,.${cls}::after{animation:none!important;opacity:1!important;filter:none!important;transform:none!important}}`,
  );
  return lines.join('\n');
}

/** CSS for all 16 animations at once (class per animation: .atlas-text-anim-<id>). */
export function generateAllTextAnimCSS(opts: GenerateTextAnimCssOptions = {}): string {
  return TEXT_ANIMATIONS.map((a) =>
    generateTextAnimCSS(a.id, { ...opts, className: `atlas-text-anim-${a.id}` }),
  ).join('\n');
}

/** Split into grapheme clusters so Bangla conjuncts (ক্ষ, স্ত্র) never break apart. */
export function splitGraphemes(text: string): string[] {
  const Seg = (Intl as unknown as {
    Segmenter?: new (locale: string, o: { granularity: string }) => {
      segment: (s: string) => Iterable<{ segment: string }>;
    };
  }).Segmenter;
  if (Seg) return Array.from(new Seg('bn', { granularity: 'grapheme' }).segment(text), (s) => s.segment);
  return Array.from(text);
}

export interface TextAnimPreviewProps {
  text: string;
  animId: TextAnimId;
  speed?: number;
  /** Bump to replay from the start. */
  replayKey?: number;
  loop?: boolean;
  className?: string;
  style?: CSSProperties;
  /**
   * Typing/write-on SFX (typewriter, word/letter stagger): a soft key tap
   * synced to each word/character reveal, then a send pop at the end.
   * Low volume; stops on pause (playing=false / atlas-pause-all) and on
   * unmount. Default off so grid hover previews stay silent.
   */
  sfx?: boolean;
  /** False pauses the SFX schedule immediately. Default true. */
  playing?: boolean;
}

/** Animations whose reveal is a typing/write-on moment. */
const WRITE_ON_ANIMS: ReadonlySet<TextAnimId> = new Set(['typewriter', 'word-stagger', 'letter-stagger']);

/** Renders animated text (handles word/letter splitting + injected keyframes). */
export function TextAnimPreview({
  text,
  animId,
  speed = 1,
  replayKey = 0,
  loop,
  className,
  style,
  sfx = false,
  playing = true,
}: TextAnimPreviewProps) {
  const preset = getTextAnim(animId);
  const cls = `atlas-text-anim-${animId}`;
  const itemCount =
    preset.split === 'word'
      ? text.trim().split(/\s+/).filter(Boolean).length
      : preset.split === 'letter'
        ? splitGraphemes(text).length
        : 1;
  const css = useMemo(
    () => generateTextAnimCSS(animId, { speed, className: cls, loop, itemCount }),
    [animId, speed, cls, loop, itemCount],
  );

  // Typing SFX synced to the reveal: same step formula as the CSS stagger
  // (items spread across ~55% of the duration), key tap per word/character,
  // send pop when the last item lands. All timers + sounding synths are
  // stopped on pause, replay, animation change and unmount.
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const onPauseAll = () => setPaused(true);
    window.addEventListener('atlas-pause-all', onPauseAll);
    return () => window.removeEventListener('atlas-pause-all', onPauseAll);
  }, []);
  // A fresh replay / animation / text (or re-enabling sound) resumes SFX.
  useEffect(() => { setPaused(false); }, [replayKey, animId, text, sfx, playing]);
  useEffect(() => {
    if (!sfx || !playing || paused || !WRITE_ON_ANIMS.has(animId)) return;
    const durationMs = Math.round(preset.baseDurationMs / clampSpeed(speed));
    const items = preset.split === 'word'
      ? text.trim().split(/\s+/).filter(Boolean)
      : splitGraphemes(text);
    if (!items.length) return;
    const stepMs = Math.max(16, Math.round((durationMs * 0.55) / Math.max(1, items.length)));
    const timers: number[] = [];
    const stops: SfxStop[] = [];
    let cancelled = false;
    const scheduleCycle = () => {
      if (cancelled) return;
      let lastKeyAt = -Infinity;
      items.forEach((item, i) => {
        if (!item.trim()) return; // spaces are silent
        const at = i * stepMs;
        if (at - lastKeyAt < 45) return; // very fast reveals: thin out, stay synced
        lastKeyAt = at;
        timers.push(window.setTimeout(() => { if (!cancelled) stops.push(playTypingKey(0.06)); }, at));
      });
      const sendAt = (items.length - 1) * stepMs + 160;
      timers.push(window.setTimeout(() => { if (!cancelled) stops.push(playSendPop(0.12)); }, sendAt));
      if (loop ?? preset.loop) timers.push(window.setTimeout(scheduleCycle, durationMs + 250));
    };
    scheduleCycle();
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      stops.forEach((stop) => stop());
    };
  }, [sfx, playing, paused, animId, text, speed, replayKey, loop, preset]);

  let body: React.ReactNode = text;
  if (preset.split === 'word') {
    let wordIndex = 0;
    body = text.split(/(\s+)/).filter(Boolean).map((part, i) =>
      /^\s+$/.test(part) ? (
        <span key={i}>{part}</span>
      ) : (
        <span key={i} className="ta-word" style={{ '--ta-i': wordIndex++ } as CSSProperties}>{part}</span>
      ),
    );
  } else if (preset.split === 'letter') {
    body = splitGraphemes(text).map((ch, i) => (
      <span key={i} className="ta-letter" style={{ '--ta-i': i } as CSSProperties}>
        {ch === ' ' ? ' ' : ch}
      </span>
    ));
  }

  return (
    <span key={`${animId}-${replayKey}`} className={`${cls} ${className ?? ''}`} style={style}>
      <style>{css}</style>
      {body}
      {animId === 'typewriter' && <span className="ta-caret" aria-hidden="true" />}
    </span>
  );
}

export interface TextAnimPanelProps {
  /** Fired when the user presses Apply (or double-clicks a card). */
  onApply?: (selection: TextAnimSelection) => void;
  /** Fired on every selection / speed change, for live-syncing a canvas. */
  onChange?: (selection: TextAnimSelection) => void;
  initialId?: TextAnimId;
  initialSpeed?: number;
  sampleText?: string;
  className?: string;
}

const CATEGORIES: { id: TextAnimCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All 16' },
  { id: 'entrance', label: 'Entrance' },
  { id: 'subtitle', label: 'Subtitle' },
  { id: 'emphasis', label: 'Emphasis' },
];

const DEFAULT_SAMPLE = 'এই টপিক থেকে ২ মার্ক আসবেই';

export default function TextAnimPanel({
  onApply,
  onChange,
  initialId = 'fade-rise-blur',
  initialSpeed = 1,
  sampleText = DEFAULT_SAMPLE,
  className,
}: TextAnimPanelProps) {
  const [selectedId, setSelectedId] = useState<TextAnimId>(initialId);
  const [speed, setSpeed] = useState(clampSpeed(initialSpeed));
  const [sample, setSample] = useState(sampleText);
  const [category, setCategory] = useState<TextAnimCategory | 'all'>('all');
  const [hoverId, setHoverId] = useState<TextAnimId | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);

  const selected = getTextAnim(selectedId);
  const durationMs = Math.round(selected.baseDurationMs / speed);
  const visible = TEXT_ANIMATIONS.filter((a) => category === 'all' || a.category === category);

  const buildSelection = (id: TextAnimId, spd: number): TextAnimSelection => ({
    id,
    speed: spd,
    durationMs: Math.round(getTextAnim(id).baseDurationMs / spd),
    className: 'atlas-text-anim',
    css: generateTextAnimCSS(id, { speed: spd }),
  });

  const select = (id: TextAnimId) => {
    setSelectedId(id);
    setReplayKey((k) => k + 1);
    onChange?.(buildSelection(id, speed));
  };

  const changeSpeed = (spd: number) => {
    setSpeed(spd);
    onChange?.(buildSelection(selectedId, spd));
  };

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(buildSelection(selectedId, speed).css);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      className={className}
      style={{
        background: 'var(--panel-bg, #fff)',
        color: 'var(--text-primary, #111827)',
        fontFamily: 'var(--font-ui, system-ui, sans-serif)',
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        minWidth: 0,
      }}
      aria-label="Text animations"
    >
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Text Animation</h2>
        <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
          {selected.name} · {durationMs}ms
        </span>
      </header>

      {/* Live preview stage */}
      <div
        style={{
          background: 'var(--canvas-bg, #08090b)',
          borderRadius: 'var(--radius-lg, 8px)',
          minHeight: 104,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '18px 14px',
          textAlign: 'center',
          overflow: 'hidden',
        }}
      >
        <TextAnimPreview
          text={sample.trim() || DEFAULT_SAMPLE}
          animId={selectedId}
          speed={speed}
          replayKey={replayKey}
          loop
          sfx={sfxOn}
          style={{
            color: '#fff',
            fontFamily: 'var(--font-bengali, "Hind Siliguri", sans-serif)',
            fontWeight: 700,
            fontSize: 24,
            lineHeight: 1.35,
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          placeholder="Preview text (বাংলা)"
          aria-label="Preview text"
          style={{
            flex: 1,
            minWidth: 0,
            height: 32,
            padding: '0 10px',
            borderRadius: 'var(--radius-input, 5px)',
            border: '1px solid var(--border-default, #cbd2dc)',
            background: 'var(--surface-raised, #f6f7f9)',
            color: 'inherit',
            fontFamily: 'var(--font-bengali, "Hind Siliguri", sans-serif)',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <button
          type="button"
          onClick={() => setReplayKey((k) => k + 1)}
          style={{
            height: 32,
            padding: '0 12px',
            borderRadius: 'var(--radius-md, 6px)',
            border: '1px solid var(--border-default, #cbd2dc)',
            background: 'var(--surface-raised, #f6f7f9)',
            color: 'inherit',
            fontSize: 12,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Replay
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button
          type="button"
          aria-pressed={sfxOn}
          onClick={() => { setSfxOn((v) => !v); setReplayKey((k) => k + 1); }}
          style={{
            height: 28,
            padding: '0 10px',
            borderRadius: 999,
            border: '1px solid var(--border-default, #cbd2dc)',
            background: sfxOn ? 'var(--accent-soft, rgba(255,138,80,.12))' : 'var(--surface-raised, #f6f7f9)',
            color: 'inherit',
            fontSize: 11,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Typing sound {sfxOn ? 'on' : 'off'}
        </button>
        <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
          Typewriter / stagger-e key tap + seshe send pop (halka volume)
        </span>
      </div>

      {/* Speed */}
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
        <span style={{ color: 'var(--text-secondary, #475569)', fontWeight: 500, whiteSpace: 'nowrap' }}>
          Speed
        </span>
        <input
          type="range"
          min={0.25}
          max={2.5}
          step={0.05}
          value={speed}
          onChange={(e) => changeSpeed(clampSpeed(Number(e.target.value)))}
          aria-label="Animation speed"
          style={{ flex: 1, accentColor: 'var(--accent, #ff8a50)' }}
        />
        <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 74, textAlign: 'right' }}>
          {speed.toFixed(2)}x · {durationMs}ms
        </span>
      </label>

      {/* Category filter */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="tablist" aria-label="Animation category">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            onClick={() => setCategory(c.id)}
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid var(--border-subtle, #e2e5ea)',
              background: category === c.id ? 'var(--accent-soft, rgba(255,138,80,.12))' : 'var(--surface-raised, #f6f7f9)',
              color: category === c.id ? 'var(--accent-ink, #a53e13)' : 'var(--text-secondary, #475569)',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Animation grid */}
      <div
        role="radiogroup"
        aria-label="Choose a text animation"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}
      >
        {visible.map((anim) => {
          const active = anim.id === selectedId;
          const live = active || hoverId === anim.id;
          return (
            <button
              key={anim.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={`${anim.description} Double-click to apply.`}
              onClick={() => select(anim.id)}
              onDoubleClick={() => onApply?.(buildSelection(anim.id, speed))}
              onMouseEnter={() => setHoverId(anim.id)}
              onMouseLeave={() => setHoverId(null)}
              onFocus={() => setHoverId(anim.id)}
              onBlur={() => setHoverId(null)}
              style={{
                textAlign: 'left',
                padding: 0,
                borderRadius: 'var(--radius-lg, 8px)',
                border: `1px solid ${active ? 'var(--accent, #ff8a50)' : 'var(--border-subtle, #e2e5ea)'}`,
                background: 'var(--panel-bg, #fff)',
                boxShadow: active ? '0 0 0 1px var(--accent-ring, rgba(255,138,80,.35))' : 'none',
                cursor: 'pointer',
                overflow: 'hidden',
                color: 'inherit',
              }}
            >
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: 46,
                  padding: '0 6px',
                  background: 'var(--canvas-bg, #08090b)',
                  color: '#fff',
                  fontFamily: 'var(--font-bengali, "Hind Siliguri", sans-serif)',
                  fontWeight: 700,
                  fontSize: 15,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                }}
              >
                {live ? (
                  <TextAnimPreview text="টেক্সট" animId={anim.id} speed={speed} loop />
                ) : (
                  <span>টেক্সট</span>
                )}
              </span>
              <span style={{ display: 'block', padding: '6px 8px 7px' }}>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 600, lineHeight: 1.25 }}>
                  {anim.name}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: 11,
                    color: 'var(--text-muted, #64748b)',
                    fontFamily: 'var(--font-bengali, "Hind Siliguri", sans-serif)',
                    lineHeight: 1.3,
                  }}
                >
                  {anim.nameBn} · {Math.round(anim.baseDurationMs / speed)}ms
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.45, color: 'var(--text-secondary, #475569)' }}>
        {selected.description}
      </p>

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          onClick={() => onApply?.(buildSelection(selectedId, speed))}
          style={{
            flex: 1,
            height: 34,
            borderRadius: 'var(--radius-md, 6px)',
            border: '1px solid transparent',
            background: 'var(--accent, #ff8a50)',
            color: 'var(--text-on-accent, #1b100b)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Apply {selected.name}
        </button>
        <button
          type="button"
          onClick={copyCss}
          title="Copy generated CSS keyframes for this animation"
          style={{
            height: 34,
            padding: '0 12px',
            borderRadius: 'var(--radius-md, 6px)',
            border: '1px solid var(--border-default, #cbd2dc)',
            background: 'var(--surface-raised, #f6f7f9)',
            color: 'inherit',
            fontSize: 12,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          {copied ? 'Copied' : 'Copy CSS'}
        </button>
      </div>
    </section>
  );
}
