/**
 * motionpilot.ts — data + pure helpers for MotionPilotPanel.
 * No React, no side effects on import. Browser APIs are only touched
 * inside functions, and every one of them fails soft (returns null/false)
 * where the browser does not support it.
 */

import type { TrackKind } from '../types';

/* ------------------------------------------------------------------ */
/* Transitions (32)                                                    */
/* ------------------------------------------------------------------ */

export interface MpTransition {
  id: string;
  label: string;
  /** CSS background used for the preview tile. */
  preview: string;
}

const g = (css: string) => css;

export const TRANSITIONS: MpTransition[] = [
  { id: 'zoom-blur', label: 'Zoom Blur', preview: g('radial-gradient(circle,#f9fafb 0 12%,#6b7280 34%,#111827 72%)') },
  { id: 'whip-pan', label: 'Whip Pan', preview: g('repeating-linear-gradient(90deg,#111827 0 8px,#9ca3af 8px 13px,#16a34a 13px 24px)') },
  { id: 'light-leak', label: 'Light Leak', preview: g('linear-gradient(100deg,#111827,#b45309 38%,#fde68a 52%,#065f46)') },
  { id: 'film-burn', label: 'Film Burn', preview: g('radial-gradient(circle at 70% 30%,#fff7ed,#f97316 34%,#7c2d12 68%,#111827)') },
  { id: 'glitch', label: 'Glitch', preview: g('repeating-linear-gradient(0deg,#111827 0 6px,#ef4444 6px 8px,#22d3ee 8px 10px,#16a34a 10px 16px)') },
  { id: 'cube', label: 'Cube', preview: g('linear-gradient(90deg,#1f2937 0 50%,#16a34a 50%),linear-gradient(#0003,#0000)') },
  { id: 'doors', label: 'Doors', preview: g('linear-gradient(90deg,#374151 0 46%,#f9fafb 46% 54%,#065f46 54%)') },
  { id: 'fade', label: 'Fade', preview: g('linear-gradient(90deg,#111827,#9ca3af 50%,#16a34a)') },
  { id: 'dissolve', label: 'Dissolve', preview: g('radial-gradient(circle at 25% 40%,#16a34a 0 18%,transparent 19%),radial-gradient(circle at 70% 65%,#16a34a 0 22%,transparent 23%),#111827') },
  { id: 'slide', label: 'Slide', preview: g('linear-gradient(90deg,#111827 0 55%,#16a34a 55%)') },
  { id: 'push', label: 'Push', preview: g('linear-gradient(90deg,#16a34a 0 45%,#111827 45% 100%)') },
  { id: 'spin', label: 'Spin', preview: g('conic-gradient(from 20deg,#111827,#16a34a,#f9fafb,#111827)') },
  { id: 'flip', label: 'Flip', preview: g('linear-gradient(90deg,#111827 0 50%,#065f46 50%);background-size:100% 100%') },
  { id: 'ripple', label: 'Ripple', preview: g('repeating-radial-gradient(circle,#111827 0 7px,#16a34a 7px 10px,#374151 10px 17px)') },
  { id: 'pixelate', label: 'Pixelate', preview: g('repeating-conic-gradient(#111827 0 25%,#16a34a 0 50%) 0 0/18px 18px') },
  { id: 'mosaic', label: 'Mosaic', preview: g('repeating-conic-gradient(#374151 0 25%,#065f46 0 50%,#111827 0 75%,#9ca3af 0) 0 0/14px 14px') },
  { id: 'radial', label: 'Radial', preview: g('conic-gradient(#16a34a 0 40%,#111827 40%)') },
  { id: 'iris', label: 'Iris', preview: g('radial-gradient(circle,#16a34a 0 30%,#111827 31%)') },
  { id: 'clock-wipe', label: 'Clock Wipe', preview: g('conic-gradient(from -90deg,#16a34a 0 65%,#111827 65%)') },
  { id: 'barn-doors', label: 'Barn Doors', preview: g('linear-gradient(90deg,#111827 0 30%,#16a34a 30% 70%,#111827 70%)') },
  { id: 'venetian', label: 'Venetian', preview: g('repeating-linear-gradient(90deg,#111827 0 10px,#16a34a 10px 20px)') },
  { id: 'checker', label: 'Checker', preview: g('repeating-conic-gradient(#111827 0 25%,#16a34a 0 50%) 0 0/22px 22px') },
  { id: 'diamond', label: 'Diamond', preview: g('linear-gradient(45deg,#111827 25%,transparent 25%),linear-gradient(-45deg,#111827 25%,transparent 25%),#16a34a') },
  { id: 'circle', label: 'Circle', preview: g('radial-gradient(circle at 50% 50%,#f9fafb 0 26%,#16a34a 27% 44%,#111827 45%)') },
  { id: 'heart', label: 'Heart', preview: g('radial-gradient(circle at 38% 38%,#ef4444 0 20%,transparent 21%),radial-gradient(circle at 62% 38%,#ef4444 0 20%,transparent 21%),linear-gradient(180deg,transparent 42%,#ef4444 43% 72%,transparent 73%),#111827') },
  { id: 'star', label: 'Star', preview: g('conic-gradient(from 0deg at 50% 50%,#facc15 0 12%,#111827 12% 20%,#facc15 20% 32%,#111827 32% 40%,#facc15 40% 52%,#111827 52% 60%,#facc15 60% 72%,#111827 72% 80%,#facc15 80% 92%,#111827 92%)') },
  { id: 'cross-zoom', label: 'Cross Zoom', preview: g('linear-gradient(90deg,transparent 44%,#f9fafb 44% 56%,transparent 56%),linear-gradient(0deg,transparent 44%,#f9fafb 44% 56%,transparent 56%),radial-gradient(circle,#16a34a,#111827)') },
  { id: 'swirl', label: 'Swirl', preview: g('conic-gradient(from 0deg,#111827,#16a34a,#111827,#065f46,#111827)') },
  { id: 'page-curl', label: 'Page Curl', preview: g('linear-gradient(135deg,#111827 0 55%,#f9fafb 56% 72%,#16a34a 73%)') },
  { id: 'shatter', label: 'Shatter', preview: g('conic-gradient(from 10deg at 40% 40%,#9ca3af 0 8%,#111827 8% 18%,#16a34a 18% 27%,#374151 27% 40%,#111827 40% 55%,#065f46 55% 70%,#111827 70%)') },
  { id: 'morph', label: 'Morph', preview: g('radial-gradient(ellipse 60% 45% at 35% 45%,#16a34a 0 55%,transparent 56%),radial-gradient(ellipse 50% 60% at 68% 55%,#065f46 0 55%,transparent 56%),#111827') },
  { id: 'dip-black-white', label: 'Dip B/W', preview: g('linear-gradient(90deg,#111827 0 33%,#000 33% 50%,#fff 50% 67%,#16a34a 67%)') },
];

/* ------------------------------------------------------------------ */
/* Composition sizes                                                   */
/* ------------------------------------------------------------------ */

export interface MpSize {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const SIZES: MpSize[] = [
  { id: '16-9', label: '16:9', width: 1920, height: 1080 },
  { id: '9-16', label: '9:16', width: 1080, height: 1920 },
  { id: '1-1', label: '1:1', width: 1080, height: 1080 },
  { id: '4-5', label: '4:5', width: 1080, height: 1350 },
  { id: '21-9', label: '21:9', width: 2560, height: 1080 },
];

/* ------------------------------------------------------------------ */
/* Filters / shapes / icons                                            */
/* ------------------------------------------------------------------ */

export interface MpFilter { id: string; label: string; css: string }

export const FILTERS: MpFilter[] = [
  { id: 'none', label: 'None', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.5) contrast(1.1)' },
  { id: 'warm', label: 'Warm', css: 'sepia(.35) saturate(1.2) hue-rotate(-8deg)' },
  { id: 'cool', label: 'Cool', css: 'saturate(1.1) hue-rotate(12deg) brightness(1.03)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.08)' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.45) brightness(.9)' },
  { id: 'fade-film', label: 'Film', css: 'sepia(.5) contrast(.92) brightness(1.05)' },
  { id: 'teal-orange', label: 'Teal/Orange', css: 'saturate(1.35) contrast(1.15) hue-rotate(-14deg)' },
  { id: 'soft', label: 'Soft', css: 'brightness(1.08) contrast(.9) saturate(.9)' },
  { id: 'sharp', label: 'Sharp', css: 'contrast(1.25) saturate(1.15)' },
  { id: 'golden', label: 'Golden', css: 'sepia(.45) saturate(1.4) brightness(1.05)' },
  { id: 'night', label: 'Night', css: 'brightness(.82) contrast(1.2) hue-rotate(18deg)' },
];

export interface MpShape { id: string; label: string; clip: string }

export const SHAPES: MpShape[] = [
  { id: 'rect', label: 'Rect', clip: 'inset(0)' },
  { id: 'round', label: 'Round', clip: 'inset(0 round 22%)' },
  { id: 'circle', label: 'Circle', clip: 'circle(50% at 50% 50%)' },
  { id: 'pill', label: 'Pill', clip: 'inset(18% 0 round 999px)' },
  { id: 'diamond', label: 'Diamond', clip: 'polygon(50% 0,100% 50%,50% 100%,0 50%)' },
  { id: 'triangle', label: 'Triangle', clip: 'polygon(50% 0,100% 100%,0 100%)' },
  { id: 'hexagon', label: 'Hexagon', clip: 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)' },
  { id: 'star', label: 'Star', clip: 'polygon(50% 0,62% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,38% 35%)' },
  { id: 'arrow', label: 'Arrow', clip: 'polygon(0 25%,60% 25%,60% 0,100% 50%,60% 100%,60% 75%,0 75%)' },
  { id: 'chevron', label: 'Chevron', clip: 'polygon(0 0,70% 0,100% 50%,70% 100%,0 100%,30% 50%)' },
  { id: 'blob', label: 'Blob', clip: 'inset(0 round 58% 42% 55% 45% / 45% 55% 42% 58%)' },
  { id: 'frame', label: 'Frame', clip: 'polygon(0 0,100% 0,100% 100%,0 100%,0 0,12% 12%,12% 88%,88% 88%,88% 12%,12% 12%)' },
];

export interface MpIcon { name: string; glyph: string; tags: string }

const icon = (name: string, glyph: string, tags = ''): MpIcon => ({ name, glyph, tags });

export const ICONS: MpIcon[] = [
  icon('play', '▶', 'video start'), icon('pause', '❚❚', 'video'), icon('stop', '■', 'video'),
  icon('star', '★', 'fav rating'), icon('heart', '♥', 'love like'), icon('check', '✓', 'done tick'),
  icon('cross', '✕', 'close no'), icon('plus', '+', 'add'), icon('minus', '−', 'remove'),
  icon('arrow-right', '→', 'next'), icon('arrow-left', '←', 'back'), icon('arrow-up', '↑', 'up'),
  icon('arrow-down', '↓', 'down'), icon('bolt', '⚡', 'fast power'), icon('fire', '♨', 'hot trend'),
  icon('bell', '♪', 'sound music note'), icon('music', '♫', 'song audio'), icon('mic', '♩', 'voice record'),
  icon('camera', '◎', 'photo lens'), icon('clock', '◷', 'time'), icon('calendar', '▦', 'date'),
  icon('book', '▤', 'study read'), icon('pen', '✎', 'write edit'), icon('scissors', '✂', 'cut razor'),
  icon('search', '⌕', 'find zoom'), icon('settings', '⚙', 'gear'), icon('home', '⌂', 'house'),
  icon('user', '◉', 'person profile'), icon('users', '⚥', 'people group'), icon('phone', '☎', 'call'),
  icon('mail', '✉', 'email'), icon('chat', '☰', 'message menu'), icon('share', '➦', 'send'),
  icon('download', '⤓', 'save'), icon('upload', '⤒', 'send file'), icon('link', '⚭', 'url'),
  icon('lock', '⚿', 'secure key'), icon('eye', '◐', 'view watch'), icon('bulb', '☀', 'idea light'),
  icon('target', '◎', 'goal aim'), icon('trophy', '♛', 'win award'), icon('medal', '✪', 'rank'),
  icon('flag', '⚑', 'mark'), icon('pin', '⚲', 'location'), icon('globe', '◍', 'world web'),
  icon('chart', '▥', 'graph stats'), icon('money', '৳', 'taka price'), icon('cart', '⊕', 'shop buy'),
  icon('gift', '✦', 'offer free'), icon('sparkle', '✧', 'magic new'), icon('crown', '♔', 'pro king'),
  icon('shield', '⛨', 'safe protect'), icon('warning', '⚠', 'alert'), icon('info', 'ℹ', 'about'),
  icon('question', '？', 'help quiz'), icon('atom', '⚛', 'science chemistry'), icon('dna', '⌬', 'biology'),
  icon('flask', '⚗', 'lab chemistry'), icon('stethoscope', '✚', 'medical doctor'), icon('pulse', '⌁', 'heart ecg'),
  icon('grad-cap', '⚜', 'student exam'), icon('infinity', '∞', 'loop'), icon('percent', '%', 'discount'),
];

/* ------------------------------------------------------------------ */
/* Text animation / SFX / reels presets / quick tools / 3D             */
/* ------------------------------------------------------------------ */

export interface MpPreset { id: string; label: string; track: TrackKind }

export const TEXT_ANIMS: MpPreset[] = [
  'pop', 'fade-blur-drift', 'word-stagger', 'typewriter', 'slide-up', 'zoom-in',
  'bounce', 'shake', 'glow-pulse', 'letter-drop', 'wipe', 'spin-in',
].map((id) => ({ id, label: id.replace(/-/g, ' '), track: 'text' as TrackKind }));

export const SFX_PRESETS: MpPreset[] = [
  'whoosh', 'pop', 'ding', 'riser', 'impact', 'click', 'swoosh', 'sparkle', 'thud', 'sweep',
].map((id) => ({ id, label: id, track: 'audio' as TrackKind }));

export interface MpReelsPreset {
  id: string; label: string; small: string; hero: string; heroColor: string; gradient: boolean;
}

export const REELS_PRESETS: MpReelsPreset[] = [
  { id: 'hook', label: 'Hook', small: 'মাত্র ২ মার্ক', hero: 'এই টপিক থেকে!', heroColor: '#F05623', gradient: false },
  { id: 'mistake', label: 'Mistake', small: 'সবাই ভুল করে', hero: 'এই জায়গায়', heroColor: '#DC2626', gradient: false },
  { id: 'shortcut', label: 'Shortcut', small: 'সহজ শর্টকাট', hero: '৩০ সেকেন্ডে', heroColor: '#16A34A', gradient: true },
  { id: 'exam', label: 'Exam', small: 'পরীক্ষায় আসবেই', hero: '১০০% কমন', heroColor: '#7C3AED', gradient: true },
  { id: 'fact', label: 'Fact', small: 'জানো কি?', hero: 'অবাক তথ্য', heroColor: '#F5A623', gradient: false },
  { id: 'cta', label: 'CTA', small: 'ফলো করো', hero: 'ATLAS', heroColor: '#111827', gradient: false },
];

export const QUICK_TOOLS: MpPreset[] = [
  { id: 'razor', label: 'Razor', track: 'video' },
  { id: 'undo', label: 'Undo', track: 'video' },
  { id: 'voice-enhance', label: 'Voice Enhance', track: 'audio' },
  { id: 'smart-transitions', label: 'Smart Transitions', track: 'video' },
  { id: 'auto-reframe', label: 'Auto Reframe', track: 'video' },
  { id: 'silence-cut', label: 'Silence Cut', track: 'audio' },
];

export type CarouselMode = 'ring' | 'globe' | 'orbit' | 'helix';
export const CAROUSEL_MODES: CarouselMode[] = ['ring', 'globe', 'orbit', 'helix'];

export const GREEN_PRESETS = ['#00B140', '#00FF00', '#0047BB', '#0000FF', '#FF00FF'];

/* ------------------------------------------------------------------ */
/* Text helpers: script → clips, captions, SRT                         */
/* ------------------------------------------------------------------ */

export interface ScriptClip { title: string; seconds: number }

export const splitWords = (text: string): string[] =>
  text.trim().split(/\s+/).filter(Boolean);

/** Bangla block U+0980–U+09FF present → bn, else en. */
export const detectLang = (text: string): 'bn-BD' | 'en-US' =>
  /[\u0980-\u09FF]/.test(text) ? 'bn-BD' : 'en-US';

/** One clip per line / sentence. Seconds ≈ words ÷ 2.5 (≈150 wpm). */
export function scriptToClips(script: string): ScriptClip[] {
  return script
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[।.!?])\s+/))
    .map((s) => s.trim())
    .filter(Boolean)
    .map((title) => ({
      title,
      seconds: Math.max(1, Math.round((splitWords(title).length / 2.5) * 10) / 10),
    }));
}

export interface Cue { start: number; end: number; text: string }

/** Group words into cues of `wordsPerCue`, timed at `wpm`. */
export function cuesFromText(text: string, wpm = 150, wordsPerCue = 6): Cue[] {
  const words = splitWords(text);
  const perWord = 60 / Math.max(30, wpm);
  const cues: Cue[] = [];
  for (let i = 0; i < words.length; i += wordsPerCue) {
    const chunk = words.slice(i, i + wordsPerCue);
    cues.push({
      start: i * perWord,
      end: (i + chunk.length) * perWord,
      text: chunk.join(' '),
    });
  }
  return cues;
}

export function formatSrtTime(sec: number): string {
  const ms = Math.round((sec % 1) * 1000);
  const s = Math.floor(sec) % 60;
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`;
}

export const buildSrt = (cues: Cue[]): string =>
  cues
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}`)
    .join('\n\n') + (cues.length ? '\n' : '');

/* ------------------------------------------------------------------ */
/* Browser helpers (all fail soft)                                     */
/* ------------------------------------------------------------------ */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const downloadText = (text: string, filename: string, type = 'text/plain') =>
  downloadBlob(new Blob([text], { type }), filename);

/** Preferred MediaRecorder mime, or '' to let the browser choose. */
export function recorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechResultEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}
export interface SpeechResultEventLike {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

/** SpeechRecognition constructor, or null where unsupported (e.g. Firefox). */
export function speechRecognitionCtor():
  | (new () => SpeechRecognitionLike)
  | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function'
    ? (ctor as new () => SpeechRecognitionLike)
    : null;
}

export function speak(
  text: string,
  opts: { lang?: string; rate?: number; pitch?: number; voiceURI?: string } = {},
): boolean {
  if (typeof speechSynthesis === 'undefined' || !text.trim()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = opts.lang ?? detectLang(text);
  u.rate = opts.rate ?? 1;
  u.pitch = opts.pitch ?? 1;
  if (opts.voiceURI) {
    const v = speechSynthesis.getVoices().find((x) => x.voiceURI === opts.voiceURI);
    if (v) u.voice = v;
  }
  speechSynthesis.speak(u);
  return true;
}

export const stopSpeak = (): void => {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
};

/* Tiny synthesized SFX preview (oscillator only, no files). */
let sfxCtx: AudioContext | null = null;

export function playSfx(id: string): boolean {
  if (typeof window === 'undefined') return false;
  const Ctor = window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return false;
  sfxCtx ??= new Ctor();
  if (sfxCtx.state === 'suspended') void sfxCtx.resume().catch(() => undefined);
  const t = sfxCtx.currentTime;
  const osc = sfxCtx.createOscillator();
  const gain = sfxCtx.createGain();
  const sweep: Record<string, [number, number, number, OscillatorType]> = {
    whoosh: [300, 900, 0.35, 'sine'], swoosh: [900, 300, 0.3, 'sine'],
    pop: [500, 150, 0.12, 'sine'], ding: [1320, 1320, 0.5, 'sine'],
    riser: [200, 1400, 0.7, 'sawtooth'], impact: [160, 40, 0.45, 'triangle'],
    click: [1000, 800, 0.05, 'square'], sparkle: [1800, 2600, 0.3, 'sine'],
    thud: [110, 45, 0.3, 'sine'], sweep: [400, 1600, 0.4, 'triangle'],
  };
  const [from, to, dur, type] = sweep[id] ?? sweep.pop;
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(sfxCtx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
  return true;
}

/** EyeDropper colour pick where supported, else null. */
export async function pickColour(): Promise<string | null> {
  const w = window as unknown as {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  };
  if (!w.EyeDropper) return null;
  try {
    return (await new w.EyeDropper().open()).sRGBHex;
  } catch {
    return null;
  }
}

export const FEATURE_COUNT =
  TRANSITIONS.length + SIZES.length + FILTERS.length + SHAPES.length +
  ICONS.length + TEXT_ANIMS.length + SFX_PRESETS.length +
  REELS_PRESETS.length + QUICK_TOOLS.length + CAROUSEL_MODES.length;
