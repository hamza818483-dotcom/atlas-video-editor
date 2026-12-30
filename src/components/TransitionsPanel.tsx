import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';

/**
 * TransitionsPanel — 25 clip transitions with live CSS-animation previews.
 *
 * Wiring (App.tsx needs no change for the basic flow):
 *   <TransitionsPanel transition={transition} setTransition={setTransition} />
 * Optional richer callback, fired on card click, on duration-slider change
 * and on the Apply button:
 *   <TransitionsPanel onApply={(name, duration) => { ... }} />
 *
 * Rendering a transition outside this panel:
 *   - Scrubbed / timeline render:  getTransitionStyle(name, progress, role)
 *     progress 0..1, role 'in' (incoming clip) | 'out' (outgoing) |
 *     'overlay' (flash / leak / dip layer, render above both clips).
 *   - CSS playback: inject TRANSITION_KEYFRAMES_CSS once, then spread
 *     getTransitionAnimationStyle(name, durationSeconds, role) on the layer.
 * The preview keyframes below mirror getTransitionStyle() so what the card
 * shows is what the generator produces.
 */

export type TransitionName =
  | 'hard-cut'
  | 'fade'
  | 'dip-to-black'
  | 'white-flash'
  | 'blur-dissolve'
  | 'wipe'
  | 'wipe-up'
  | 'card-wipe'
  | 'iris'
  | 'slide'
  | 'slide-up'
  | 'push'
  | 'zoom-blur'
  | 'punch-zoom'
  | 'zoom-out'
  | 'whip'
  | 'blur-whip'
  | 'spin'
  | 'spin-zoom'
  | 'flip-3d'
  | 'shake-cut'
  | 'light-leak'
  | 'film-burn'
  | 'glitch-lite'
  | 'rgb-split';

/** Back-compat alias (previous panel exported this name). */
export type TransitionType = TransitionName;

export type TransitionRole = 'in' | 'out' | 'overlay';
export type TransitionCategory = 'Cut & Fade' | 'Wipe & Slide' | 'Zoom & Motion' | 'Light & Glitch';

export interface TransitionDef {
  id: TransitionName;
  name: string;
  description: string;
  category: TransitionCategory;
  /** Seconds. 0 = instant. */
  defaultDuration: number;
  minDuration: number;
  maxDuration: number;
  /** CSS timing function used by the preview animation. */
  easing: string;
  /** True when the effect needs the overlay layer (flash / leak / dip). */
  hasOverlay?: boolean;
  /** True when the outgoing clip also moves (push, whip, spin, ...). */
  movesOut?: boolean;
}

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_INOUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

export const TRANSITIONS: TransitionDef[] = [
  // Cut & Fade
  { id: 'hard-cut', name: 'Hard Cut', description: 'Instant switch. Clean and direct for fast-paced edits.', category: 'Cut & Fade', defaultDuration: 0, minDuration: 0, maxDuration: 0, easing: 'linear' },
  { id: 'fade', name: 'Fade', description: 'Smooth dissolve from one clip to the next.', category: 'Cut & Fade', defaultDuration: 0.5, minDuration: 0.15, maxDuration: 1.5, easing: EASE_INOUT },
  { id: 'dip-to-black', name: 'Dip to Black', description: 'Fades down to black, then up into the next clip.', category: 'Cut & Fade', defaultDuration: 0.7, minDuration: 0.3, maxDuration: 2, easing: EASE_INOUT, hasOverlay: true },
  { id: 'white-flash', name: 'White Flash', description: 'Short burst of white on the cut for emphasis.', category: 'Cut & Fade', defaultDuration: 0.25, minDuration: 0.1, maxDuration: 0.8, easing: 'ease-out', hasOverlay: true },
  { id: 'blur-dissolve', name: 'Blur Dissolve', description: 'Clips melt through each other with a soft blur.', category: 'Cut & Fade', defaultDuration: 0.6, minDuration: 0.25, maxDuration: 1.5, easing: EASE_INOUT, movesOut: true },
  // Wipe & Slide
  { id: 'wipe', name: 'Wipe', description: 'Next clip wipes in from the left edge.', category: 'Wipe & Slide', defaultDuration: 0.5, minDuration: 0.2, maxDuration: 1.5, easing: EASE_INOUT },
  { id: 'wipe-up', name: 'Wipe Up', description: 'Next clip wipes in from the bottom edge.', category: 'Wipe & Slide', defaultDuration: 0.5, minDuration: 0.2, maxDuration: 1.5, easing: EASE_INOUT },
  { id: 'card-wipe', name: 'Card Wipe', description: 'Next clip reveals as a rounded card over the last.', category: 'Wipe & Slide', defaultDuration: 0.55, minDuration: 0.25, maxDuration: 1.5, easing: EASE },
  { id: 'iris', name: 'Iris', description: 'Circle expands from the centre to reveal the clip.', category: 'Wipe & Slide', defaultDuration: 0.6, minDuration: 0.25, maxDuration: 1.5, easing: EASE_INOUT },
  { id: 'slide', name: 'Slide', description: 'Next clip slides in from the right.', category: 'Wipe & Slide', defaultDuration: 0.45, minDuration: 0.2, maxDuration: 1.2, easing: EASE },
  { id: 'slide-up', name: 'Slide Up', description: 'Next clip slides up from the bottom, reel-style.', category: 'Wipe & Slide', defaultDuration: 0.45, minDuration: 0.2, maxDuration: 1.2, easing: EASE },
  { id: 'push', name: 'Push', description: 'Incoming clip pushes the outgoing one off-screen.', category: 'Wipe & Slide', defaultDuration: 0.5, minDuration: 0.2, maxDuration: 1.2, easing: EASE_INOUT, movesOut: true },
  // Zoom & Motion
  { id: 'zoom-blur', name: 'Zoom Blur', description: 'Zoom through a blur into the next clip.', category: 'Zoom & Motion', defaultDuration: 0.45, minDuration: 0.2, maxDuration: 1.2, easing: EASE, movesOut: true },
  { id: 'punch-zoom', name: 'Punch Zoom', description: 'Quick zoom punch on the cut to land a key word.', category: 'Zoom & Motion', defaultDuration: 0.35, minDuration: 0.15, maxDuration: 1, easing: EASE },
  { id: 'zoom-out', name: 'Zoom Out', description: 'Pulls back from close-up into the next clip.', category: 'Zoom & Motion', defaultDuration: 0.5, minDuration: 0.2, maxDuration: 1.2, easing: EASE, movesOut: true },
  { id: 'whip', name: 'Whip', description: 'Fast skewed whip-pan into the next scene.', category: 'Zoom & Motion', defaultDuration: 0.35, minDuration: 0.15, maxDuration: 0.9, easing: EASE, movesOut: true },
  { id: 'blur-whip', name: 'Blur Whip', description: 'Heavy motion-blur streak carries the eye across.', category: 'Zoom & Motion', defaultDuration: 0.4, minDuration: 0.15, maxDuration: 1, easing: EASE, movesOut: true },
  { id: 'spin', name: 'Spin', description: 'Clips rotate through each other with a settle.', category: 'Zoom & Motion', defaultDuration: 0.55, minDuration: 0.25, maxDuration: 1.2, easing: EASE, movesOut: true },
  { id: 'spin-zoom', name: 'Spin Zoom', description: 'Full spin while zooming in. High energy.', category: 'Zoom & Motion', defaultDuration: 0.6, minDuration: 0.3, maxDuration: 1.2, easing: EASE },
  { id: 'flip-3d', name: 'Flip 3D', description: 'Card flip in 3D between clips.', category: 'Zoom & Motion', defaultDuration: 0.55, minDuration: 0.25, maxDuration: 1.2, easing: EASE_INOUT },
  { id: 'shake-cut', name: 'Shake Cut', description: 'Hard cut with an impact shake that settles.', category: 'Zoom & Motion', defaultDuration: 0.4, minDuration: 0.2, maxDuration: 0.9, easing: 'ease-out' },
  // Light & Glitch
  { id: 'light-leak', name: 'Light Leak', description: 'Warm light washes across as the next clip comes in.', category: 'Light & Glitch', defaultDuration: 0.6, minDuration: 0.25, maxDuration: 1.5, easing: EASE_INOUT, hasOverlay: true },
  { id: 'film-burn', name: 'Film Burn', description: 'Orange burn edge eats across the frame.', category: 'Light & Glitch', defaultDuration: 0.65, minDuration: 0.3, maxDuration: 1.5, easing: EASE_INOUT, hasOverlay: true },
  { id: 'glitch-lite', name: 'Glitch Lite', description: 'Small digital slice glitch, then clean. Subtle.', category: 'Light & Glitch', defaultDuration: 0.35, minDuration: 0.15, maxDuration: 0.9, easing: 'steps(1, end)' },
  { id: 'rgb-split', name: 'RGB Split', description: 'Colour channels split apart and snap back.', category: 'Light & Glitch', defaultDuration: 0.4, minDuration: 0.15, maxDuration: 0.9, easing: EASE },
];

const BY_ID = new Map<TransitionName, TransitionDef>(TRANSITIONS.map((t) => [t.id, t]));

export function isTransitionName(value: string): value is TransitionName {
  return BY_ID.has(value as TransitionName);
}

/** Look up a transition; unknown ids (old saved projects) fall back to Fade. */
export function getTransition(name: string): TransitionDef {
  return BY_ID.get(name as TransitionName) ?? BY_ID.get('fade')!;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * Transition style generator (scrubbed render).
 * progress: 0 = fully outgoing clip, 1 = fully incoming clip.
 * role: which layer the style is for. Render order: out, in, overlay.
 */
export function getTransitionStyle(
  name: string,
  progress: number,
  role: TransitionRole = 'in',
): CSSProperties {
  const id = getTransition(name).id;
  const p = clamp01(progress);
  const q = 1 - p;

  if (role === 'overlay') {
    switch (id) {
      case 'dip-to-black':
        return { background: '#000', opacity: p < 0.5 ? p * 2 : q * 2 };
      case 'white-flash':
        return { background: '#fff', opacity: Math.pow(1 - Math.abs(2 * p - 1), 1.5) };
      case 'light-leak':
        return {
          background:
            'linear-gradient(100deg, transparent 0%, rgba(255,170,60,.85) 45%, rgba(255,240,200,.95) 55%, transparent 100%)',
          transform: `translateX(${lerp(-70, 70, p)}%)`,
          opacity: Math.sin(Math.PI * p),
          mixBlendMode: 'screen',
        };
      case 'film-burn':
        return {
          background:
            'linear-gradient(90deg, rgba(255,90,0,.95) 0%, rgba(255,180,40,.9) 35%, rgba(255,245,210,.95) 50%, transparent 75%)',
          transform: `translateX(${lerp(-80, 45, p)}%)`,
          opacity: Math.sin(Math.PI * Math.min(1, p * 1.15)),
          mixBlendMode: 'screen',
        };
      default:
        return { opacity: 0 };
    }
  }

  if (role === 'out') {
    switch (id) {
      case 'hard-cut':
      case 'shake-cut':
        return { opacity: p > 0 ? 0 : 1 };
      case 'push':
        return { transform: `translateX(${-p * 100}%)` };
      case 'whip':
        return { transform: `translateX(${-p * 60}%) skewX(${p * 12}deg)`, filter: `blur(${p * 8}px)`, opacity: q };
      case 'blur-whip':
        return { transform: `translateX(${-p * 100}%)`, filter: `blur(${p * 24}px)` };
      case 'zoom-blur':
        return { transform: `scale(${1 + p * 0.3})`, filter: `blur(${p * 10}px)`, opacity: q };
      case 'zoom-out':
        return { transform: `scale(${1 - p * 0.2})`, opacity: q };
      case 'blur-dissolve':
        return { filter: `blur(${p * 12}px)`, opacity: 1 - p * 0.3 };
      case 'spin':
        return { transform: `rotate(${p * 25}deg) scale(${1 - p * 0.3})`, opacity: q };
      default:
        return {};
    }
  }

  // role === 'in'
  switch (id) {
    case 'hard-cut':
      return { opacity: p > 0 ? 1 : 0 };
    case 'fade':
    case 'light-leak':
      return { opacity: p };
    case 'dip-to-black':
      return { opacity: p < 0.5 ? 0 : (p - 0.5) * 2 };
    case 'white-flash':
      return { opacity: clamp01((p - 0.35) / 0.3) };
    case 'film-burn':
      return { opacity: clamp01((p - 0.25) / 0.45), transform: `scale(${1.04 - p * 0.04})` };
    case 'blur-dissolve':
      return { opacity: p, filter: `blur(${q * 12}px)` };
    case 'wipe':
      return { clipPath: `inset(0 ${q * 100}% 0 0)` };
    case 'wipe-up':
      return { clipPath: `inset(${q * 100}% 0 0 0)` };
    case 'card-wipe':
      return {
        clipPath: `inset(0 ${q * 100}% 0 0 round 14px)`,
        transform: `scale(${0.94 + p * 0.06})`,
      };
    case 'iris':
      return { clipPath: `circle(${p * 75}% at 50% 50%)` };
    case 'slide':
    case 'push':
      return { transform: `translateX(${q * 100}%)` };
    case 'slide-up':
      return { transform: `translateY(${q * 100}%)` };
    case 'zoom-blur':
      return { opacity: p, transform: `scale(${1.6 - p * 0.6})`, filter: `blur(${q * 18}px)` };
    case 'punch-zoom':
      return { opacity: clamp01(p * 3), transform: `scale(${1.35 - p * 0.35})` };
    case 'zoom-out':
      return { opacity: p, transform: `scale(${0.6 + p * 0.4})` };
    case 'whip':
      return { transform: `translateX(${q * 60}%) skewX(${-q * 12}deg)`, filter: `blur(${q * 8}px)`, opacity: clamp01(p * 2) };
    case 'blur-whip':
      return { transform: `translateX(${q * 100}%)`, filter: `blur(${q * 24}px)` };
    case 'spin':
      return { opacity: p, transform: `rotate(${-q * 25}deg) scale(${0.7 + p * 0.3})` };
    case 'spin-zoom':
      return { opacity: p, transform: `rotate(${-q * 180}deg) scale(${2.2 - p * 1.2})`, filter: `blur(${q * 6}px)` };
    case 'flip-3d':
      return { opacity: p > 0.02 ? 1 : 0, transform: `perspective(700px) rotateY(${q * 90}deg)` };
    case 'shake-cut': {
      const decay = q * q;
      return {
        opacity: p > 0 ? 1 : 0,
        transform: `translate(${Math.sin(p * 42) * 9 * decay}px, ${Math.cos(p * 35) * 6 * decay}px) scale(${1 + decay * 0.04})`,
      };
    }
    case 'glitch-lite': {
      if (p >= 1) return { opacity: 1 };
      const step = Math.floor(p * 12);
      const dx = Math.sin(step * 12.9898) * 14 * q;
      const top = (Math.abs(Math.sin(step * 78.233)) * 60).toFixed(0);
      return {
        opacity: 1,
        transform: `translateX(${dx}px) skewX(${Math.sin(step * 3.7) * 6 * q}deg)`,
        clipPath: `inset(${top}% 0 ${Math.max(0, 85 - Number(top))}% 0)`,
        filter: `hue-rotate(${Math.sin(step * 5.3) * 40 * q}deg)`,
      };
    }
    case 'rgb-split': {
      const off = (q * 10).toFixed(1);
      return {
        opacity: clamp01(p * 2.5),
        transform: `scale(${1.05 - p * 0.05})`,
        filter: `drop-shadow(${off}px 0 rgba(255,0,60,.75)) drop-shadow(-${off}px 0 rgba(0,220,255,.75))`,
      };
    }
    default:
      return { opacity: p };
  }
}

/**
 * Preview keyframes. Each runs 0% -> 55% (the transition) then holds the
 * incoming clip to 100%, so a looping preview reads A -> B, pause, repeat.
 * Inject TRANSITION_KEYFRAMES_CSS once wherever previews/playback render.
 */
export const TRANSITION_KEYFRAMES_CSS = `
@keyframes atlas-tr-hard-cut-in { 0%,49%{opacity:0} 50%,100%{opacity:1} }
@keyframes atlas-tr-fade-in { 0%{opacity:0} 55%,100%{opacity:1} }
@keyframes atlas-tr-dip-to-black-in { 0%,27%{opacity:0} 55%,100%{opacity:1} }
@keyframes atlas-tr-dip-to-black-overlay { 0%{opacity:0;background:#000} 27%{opacity:1} 55%,100%{opacity:0} }
@keyframes atlas-tr-white-flash-in { 0%,19%{opacity:0} 36%,100%{opacity:1} }
@keyframes atlas-tr-white-flash-overlay { 0%{opacity:0;background:#fff} 27%{opacity:1} 55%,100%{opacity:0} }
@keyframes atlas-tr-blur-dissolve-in { 0%{opacity:0;filter:blur(12px)} 55%,100%{opacity:1;filter:blur(0)} }
@keyframes atlas-tr-blur-dissolve-out { 0%{filter:blur(0);opacity:1} 55%,100%{filter:blur(12px);opacity:.7} }
@keyframes atlas-tr-wipe-in { 0%{clip-path:inset(0 100% 0 0)} 55%,100%{clip-path:inset(0 0% 0 0)} }
@keyframes atlas-tr-wipe-up-in { 0%{clip-path:inset(100% 0 0 0)} 55%,100%{clip-path:inset(0% 0 0 0)} }
@keyframes atlas-tr-card-wipe-in { 0%{clip-path:inset(0 100% 0 0 round 14px);transform:scale(.94)} 55%,100%{clip-path:inset(0 0% 0 0 round 14px);transform:scale(1)} }
@keyframes atlas-tr-iris-in { 0%{clip-path:circle(0% at 50% 50%)} 55%,100%{clip-path:circle(75% at 50% 50%)} }
@keyframes atlas-tr-slide-in { 0%{transform:translateX(100%)} 55%,100%{transform:translateX(0)} }
@keyframes atlas-tr-slide-up-in { 0%{transform:translateY(100%)} 55%,100%{transform:translateY(0)} }
@keyframes atlas-tr-push-in { 0%{transform:translateX(100%)} 55%,100%{transform:translateX(0)} }
@keyframes atlas-tr-push-out { 0%{transform:translateX(0)} 55%,100%{transform:translateX(-100%)} }
@keyframes atlas-tr-zoom-blur-in { 0%{opacity:0;transform:scale(1.6);filter:blur(18px)} 55%,100%{opacity:1;transform:scale(1);filter:blur(0)} }
@keyframes atlas-tr-zoom-blur-out { 0%{opacity:1;transform:scale(1);filter:blur(0)} 55%,100%{opacity:0;transform:scale(1.3);filter:blur(10px)} }
@keyframes atlas-tr-punch-zoom-in { 0%{opacity:0;transform:scale(1.35)} 18%{opacity:1} 55%,100%{opacity:1;transform:scale(1)} }
@keyframes atlas-tr-zoom-out-in { 0%{opacity:0;transform:scale(.6)} 55%,100%{opacity:1;transform:scale(1)} }
@keyframes atlas-tr-zoom-out-out { 0%{opacity:1;transform:scale(1)} 55%,100%{opacity:0;transform:scale(.8)} }
@keyframes atlas-tr-whip-in { 0%{opacity:0;transform:translateX(60%) skewX(-12deg);filter:blur(8px)} 27%{opacity:1} 55%,100%{opacity:1;transform:translateX(0) skewX(0);filter:blur(0)} }
@keyframes atlas-tr-whip-out { 0%{opacity:1;transform:translateX(0) skewX(0);filter:blur(0)} 55%,100%{opacity:0;transform:translateX(-60%) skewX(12deg);filter:blur(8px)} }
@keyframes atlas-tr-blur-whip-in { 0%{transform:translateX(100%);filter:blur(24px)} 55%,100%{transform:translateX(0);filter:blur(0)} }
@keyframes atlas-tr-blur-whip-out { 0%{transform:translateX(0);filter:blur(0)} 55%,100%{transform:translateX(-100%);filter:blur(24px)} }
@keyframes atlas-tr-spin-in { 0%{opacity:0;transform:rotate(-25deg) scale(.7)} 55%,100%{opacity:1;transform:rotate(0) scale(1)} }
@keyframes atlas-tr-spin-out { 0%{opacity:1;transform:rotate(0) scale(1)} 55%,100%{opacity:0;transform:rotate(25deg) scale(.7)} }
@keyframes atlas-tr-spin-zoom-in { 0%{opacity:0;transform:rotate(-180deg) scale(2.2);filter:blur(6px)} 55%,100%{opacity:1;transform:rotate(0) scale(1);filter:blur(0)} }
@keyframes atlas-tr-flip-3d-in { 0%{opacity:0;transform:perspective(700px) rotateY(90deg)} 6%{opacity:1} 55%,100%{opacity:1;transform:perspective(700px) rotateY(0)} }
@keyframes atlas-tr-shake-cut-in { 0%{opacity:0;transform:translate(0,0) scale(1.04)} 4%{opacity:1;transform:translate(8px,-5px) scale(1.04)} 14%{transform:translate(-6px,4px) scale(1.02)} 26%{transform:translate(4px,-2px) scale(1.01)} 40%{transform:translate(-2px,1px)} 55%,100%{opacity:1;transform:translate(0,0) scale(1)} }
@keyframes atlas-tr-light-leak-in { 0%{opacity:0} 55%,100%{opacity:1} }
@keyframes atlas-tr-light-leak-overlay { 0%{opacity:0;transform:translateX(-70%);background:linear-gradient(100deg,transparent,rgba(255,170,60,.85) 45%,rgba(255,240,200,.95) 55%,transparent);mix-blend-mode:screen} 27%{opacity:1} 55%,100%{opacity:0;transform:translateX(70%)} }
@keyframes atlas-tr-film-burn-in { 0%,14%{opacity:0;transform:scale(1.04)} 40%,100%{opacity:1;transform:scale(1)} }
@keyframes atlas-tr-film-burn-overlay { 0%{opacity:0;transform:translateX(-80%);background:linear-gradient(90deg,rgba(255,90,0,.95),rgba(255,180,40,.9) 35%,rgba(255,245,210,.95) 50%,transparent 75%);mix-blend-mode:screen} 24%{opacity:1} 55%,100%{opacity:0;transform:translateX(45%)} }
@keyframes atlas-tr-glitch-lite-in { 0%{opacity:1;transform:translateX(12px) skewX(5deg);clip-path:inset(10% 0 55% 0)} 9%{transform:translateX(-10px) skewX(-4deg);clip-path:inset(45% 0 20% 0)} 18%{transform:translateX(7px);clip-path:inset(65% 0 5% 0)} 27%{transform:translateX(-5px) skewX(3deg);clip-path:inset(25% 0 45% 0)} 36%{transform:translateX(3px);clip-path:inset(5% 0 75% 0)} 46%{transform:translateX(-2px);clip-path:inset(0 0 0 0)} 55%,100%{opacity:1;transform:translateX(0) skewX(0);clip-path:inset(0 0 0 0)} }
@keyframes atlas-tr-rgb-split-in { 0%{opacity:0;transform:scale(1.05);filter:drop-shadow(10px 0 rgba(255,0,60,.75)) drop-shadow(-10px 0 rgba(0,220,255,.75))} 22%{opacity:1} 55%,100%{opacity:1;transform:scale(1);filter:drop-shadow(0 0 rgba(255,0,60,0)) drop-shadow(0 0 rgba(0,220,255,0))} }
@media (prefers-reduced-motion: reduce) {
  .atlas-tr-layer { animation-play-state: paused !important; }
}
`;

/**
 * CSS-animation style for one layer. Pair with TRANSITION_KEYFRAMES_CSS.
 * The loop cycle is duration / 0.55 so the visible transition itself lasts
 * `duration` seconds and the rest of the cycle holds the incoming clip.
 */
export function getTransitionAnimationStyle(
  name: string,
  duration: number,
  role: TransitionRole = 'in',
): CSSProperties {
  const def = getTransition(name);
  if (role === 'overlay' && !def.hasOverlay) return { opacity: 0 };
  if (role === 'out' && !def.movesOut) return {};
  const cycle = duration <= 0 ? 1.6 : Math.max(duration, 0.3) / 0.55;
  return {
    animation: `atlas-tr-${def.id}-${role} ${cycle.toFixed(2)}s ${def.easing} infinite`,
    willChange: 'transform, opacity, filter, clip-path',
  };
}

export interface TransitionsPanelProps {
  clipSelected?: boolean;
  /** Currently applied transition id (controlled, as App passes it). */
  transition?: string;
  setTransition?: (transition: string, duration?: number) => void;
  /** Fired with the chosen transition name + duration in seconds. */
  onApply?: (name: TransitionName, duration: number) => void;
  initialDuration?: number;
}

const RENDERED = new Set<TransitionName>(['hard-cut','fade','white-flash','blur-whip','punch-zoom','light-leak','wipe','wipe-up','slide','slide-up','iris','zoom-out']);
const CATEGORIES: Array<'All' | TransitionCategory> = ['All','Cut & Fade','Wipe & Slide','Zoom & Motion','Light & Glitch'];

const initialDurations = (): Record<TransitionName, number> =>
  Object.fromEntries(TRANSITIONS.map((t) => [t.id, t.defaultDuration])) as Record<
    TransitionName,
    number
  >;

export default function TransitionsPanel({
  clipSelected=false,
  transition,
  setTransition,
  onApply,
  initialDuration,
}: TransitionsPanelProps) {
  const [internal, setInternal] = useState<TransitionName>(() =>
    transition && isTransitionName(transition) && RENDERED.has(transition) ? transition : 'fade',
  );
  const [durations, setDurations] = useState<Record<TransitionName, number>>(() => {
    const base = initialDurations();
    if (initialDuration != null && transition && isTransitionName(transition)) {
      base[transition] = initialDuration;
    }
    return base;
  });
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [hovered, setHovered] = useState<TransitionName | null>(null);

  const selected: TransitionName =
    transition && isTransitionName(transition) && RENDERED.has(transition) ? transition : internal;
  const selectedDef = getTransition(selected);
  const selectedDuration = initialDuration ?? durations[selected];
  const instant = selectedDef.maxDuration === 0;

  const visible = useMemo(
    () => TRANSITIONS.filter(t=>RENDERED.has(t.id)&&(filter==='All'||t.category===filter)),
    [filter],
  );

  const apply = (name: TransitionName, duration: number) => {
    setInternal(name);
    if(!clipSelected)return;
    setTransition?.(name,duration);
    onApply?.(name, duration);
  };

  const updateDuration = (value: number) => {
    setDurations((cur) => ({ ...cur, [selected]: value }));
    if(!clipSelected)return;
    setTransition?.(selected,value);
    onApply?.(selected, value);
  };

  return (
    <section className="card p-4" aria-label="Transitions">
      <style>{TRANSITION_KEYFRAMES_CSS}</style>

      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Transitions</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {clipSelected ? 'Entrance effects rendered in preview and export.' : 'Select an unlocked media clip to apply an entrance effect.'}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
          {selectedDef.name}
          {instant ? '' : ` · ${selectedDuration.toFixed(2)}s`}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Transition category">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={filter === cat}
            onClick={() => setFilter(cat)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              filter === cat
                ? 'bg-[#FF8A50] text-[#20140D]'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((option) => {
          const isSelected = selected === option.id;
          const playing = isSelected || hovered === option.id;
          const duration = durations[option.id];
          const playState: CSSProperties = {
            animationPlayState: playing ? 'running' : 'paused',
          };
          return (
            <article
              key={option.id}
              className={`overflow-hidden rounded-xl border bg-white transition dark:bg-[#14161A] ${
                isSelected
                  ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/30'
                  : 'border-gray-200 hover:border-gray-300 dark:border-[#26282E] dark:hover:border-[#3a3d45]'
              }`}
            >
              <button
                type="button"
                onClick={() => apply(option.id, duration)}
                onMouseEnter={() => setHovered(option.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(option.id)}
                onBlur={() => setHovered(null)}
                disabled={!clipSelected}
                aria-pressed={isSelected}
                aria-label={`Apply ${option.name} transition`}
                className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
              >
                {/* Sample box: clip A under clip B, B animated by the transition. */}
                <span className="relative block h-16 w-full overflow-hidden bg-[#111827]">
                  <span
                    className="atlas-tr-layer absolute inset-0 flex items-center justify-center bg-[linear-gradient(120deg,#1f2937,#374151)] text-[11px] font-bold tracking-widest text-gray-300"
                    style={{ ...getTransitionAnimationStyle(option.id, duration, 'out'), ...playState }}
                  >
                    CLIP A
                  </span>
                  <span
                    className="atlas-tr-layer absolute inset-0 flex items-center justify-center bg-[linear-gradient(120deg,#0f766e,#16a34a)] text-[11px] font-bold tracking-widest text-white"
                    style={{ ...getTransitionAnimationStyle(option.id, duration, 'in'), ...playState }}
                  >
                    CLIP B
                  </span>
                  {option.hasOverlay && (
                    <span
                      className="atlas-tr-layer pointer-events-none absolute inset-0"
                      style={{ ...getTransitionAnimationStyle(option.id, duration, 'overlay'), ...playState }}
                    />
                  )}
                  {isSelected && (
                    <span className="absolute right-2 top-2 z-10 rounded-full bg-[#FF8A50] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#20140D]">
                      Active
                    </span>
                  )}
                </span>
                <span className="block px-3 pb-3 pt-2.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-bold text-gray-900 dark:text-gray-100">
                      {option.name}
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-gray-400">
                      {option.maxDuration === 0 ? 'Instant' : `${duration.toFixed(2)}s`}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs leading-4 text-gray-500 dark:text-gray-400">
                    {option.description}
                  </span>
                </span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Duration for the selected transition; fires onApply live. */}
      <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-[#26282E] dark:bg-white/[0.03]">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label
            htmlFor="transition-duration"
            className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
          >
            {selectedDef.name} duration
          </label>
          <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-200">
            {instant ? 'Instant' : `${selectedDuration.toFixed(2)}s`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <input
            id="transition-duration"
            type="range"
            min={selectedDef.minDuration}
            max={selectedDef.maxDuration}
            step={0.05}
            value={selectedDuration}
            disabled={instant||!clipSelected}
            onChange={(e) => updateDuration(Number(e.target.value))}
            aria-label={`${selectedDef.name} duration in seconds`}
            className="min-w-0 flex-1 cursor-pointer accent-[#FF8A50] disabled:cursor-not-allowed disabled:opacity-40"
          />
          <button
            type="button"
            disabled={!clipSelected}
            onClick={() => apply(selected, selectedDuration)}
            className="shrink-0 rounded-lg bg-[#FF8A50] px-3.5 py-1.5 text-xs font-bold text-[#20140D] transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
          >
            Apply
          </button>
        </div>
        <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-gray-400">
          <span>{instant ? '0s' : `${selectedDef.minDuration.toFixed(2)}s`}</span>
          <span>{instant ? '0s' : `${selectedDef.maxDuration.toFixed(2)}s`}</span>
        </div>
      </div>
    </section>
  );
}
