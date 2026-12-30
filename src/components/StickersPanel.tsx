import { createElement, useMemo, useState } from 'react';

/**
 * StickersPanel — 48 hand-drawn SVG stickers (no emoji, no image assets):
 * Medical / Study / Exam / Social, 12 each, built for ATLAS lesson,
 * MCQ and Shorts overlays.
 *
 * Clicking a tile calls `onAdd(sticker)` with the library definition plus
 * `title` (timeline-clip naming), the chosen on-canvas `width`/`height`,
 * a standalone `svg` string (inline it, or rasterise it) and a ready
 * `dataUri` for use as an <img> src.
 *
 * Usage:
 *   <StickersPanel onAdd={(s) => add(s.title, 'graphic')} />
 */

export type StickerCategory = 'Medical' | 'Study' | 'Exam' | 'Social';

export interface StickerElement {
  tag:
    | 'path'
    | 'circle'
    | 'rect'
    | 'polygon'
    | 'polyline'
    | 'line'
    | 'ellipse'
    | 'text';
  /** SVG attributes in React camelCase (strokeWidth, fontSize, ...). */
  attrs?: Record<string, string | number>;
  /** Text content, only for tag === 'text'. */
  text?: string;
}

export interface StickerDef {
  id: string;
  name: string;
  /** Bengali label shown under the name and included in search. */
  bn: string;
  category: StickerCategory;
  keywords: string;
  viewBox: string;
  elements: StickerElement[];
  /** Suggested on-canvas size at the Medium setting. */
  defaultWidth: number;
  defaultHeight: number;
}

export interface StickerSelection extends StickerDef {
  /** Timeline-clip friendly title, same as `name`. */
  title: string;
  /** Chosen on-canvas size (Small / Medium / Large applied). */
  width: number;
  height: number;
  /** Standalone SVG markup for this sticker. */
  svg: string;
  /** `data:image/svg+xml,...` URI, ready for an <img> src. */
  dataUri: string;
}

export interface StickersPanelProps {
  onAdd: (sticker: StickerSelection) => void;
  className?: string;
}

const VB = '0 0 100 100';
const INK = '#1F2937';
const RED = '#E5484D';
const TEAL = '#0E9F8A';
const BLUE = '#2F7DE1';
const PURPLE = '#7C5CD6';
const ORANGE = '#FF8A50';
const AMBER = '#F5B301';
const GREEN = '#35B26F';
const PINK = '#EC5FA8';
const SKIN = '#F2C49B';

const rot = (deg: number) => `rotate(${deg} 50 50)`;

export const STICKERS_LIBRARY: StickerDef[] = [
  // ---- Medical ------------------------------------------------------------
  { id: 'stethoscope', name: 'Stethoscope', bn: 'স্টেথোস্কোপ', category: 'Medical',
    keywords: 'doctor checkup heart listen chikitsa daktar', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M32 18v24a18 18 0 0 0 36 0V18', fill: 'none', stroke: TEAL, strokeWidth: 7, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 32, cy: 14, r: 6, fill: INK } },
      { tag: 'circle', attrs: { cx: 68, cy: 14, r: 6, fill: INK } },
      { tag: 'path', attrs: { d: 'M50 60c0 13 7 18 17 18', fill: 'none', stroke: TEAL, strokeWidth: 7, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 75, cy: 78, r: 12, fill: BLUE, stroke: '#FFFFFF', strokeWidth: 3 } },
      { tag: 'circle', attrs: { cx: 75, cy: 78, r: 5, fill: '#FFFFFF' } },
    ] },
  { id: 'heart-pulse', name: 'Heart Pulse', bn: 'হৃদস্পন্দন', category: 'Medical',
    keywords: 'heart ecg cardiology pulse hridoy', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M50 88C19 64 10 46 10 31 10 17 20 9 32 9c9 0 16 5 18 13 2-8 9-13 18-13 12 0 22 8 22 22 0 15-9 33-40 57Z', fill: RED } },
      { tag: 'polyline', attrs: { points: '22,52 39,52 45,38 54,65 60,52 78,52', fill: 'none', stroke: '#FFFFFF', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' } },
    ] },
  { id: 'syringe', name: 'Syringe', bn: 'সিরিঞ্জ', category: 'Medical',
    keywords: 'injection vaccine dose tika', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'line', attrs: { x1: 50, y1: 60, x2: 50, y2: 86, stroke: INK, strokeWidth: 4, strokeLinecap: 'round', transform: rot(45) } },
      { tag: 'rect', attrs: { x: 42, y: 20, width: 16, height: 42, rx: 3, fill: '#EAF4FF', stroke: BLUE, strokeWidth: 3, transform: rot(45) } },
      { tag: 'rect', attrs: { x: 42, y: 42, width: 16, height: 20, fill: TEAL, transform: rot(45) } },
      { tag: 'rect', attrs: { x: 46, y: 9, width: 8, height: 11, fill: BLUE, transform: rot(45) } },
      { tag: 'line', attrs: { x1: 37, y1: 9, x2: 63, y2: 9, stroke: INK, strokeWidth: 6, strokeLinecap: 'round', transform: rot(45) } },
      { tag: 'line', attrs: { x1: 50, y1: 27, x2: 57, y2: 27, stroke: BLUE, strokeWidth: 2.5, transform: rot(45) } },
      { tag: 'line', attrs: { x1: 50, y1: 34, x2: 57, y2: 34, stroke: BLUE, strokeWidth: 2.5, transform: rot(45) } },
    ] },
  { id: 'capsule', name: 'Capsule', bn: 'ক্যাপসুল', category: 'Medical',
    keywords: 'pill medicine drug osudh tablet', viewBox: VB, defaultWidth: 340, defaultHeight: 260,
    elements: [
      { tag: 'rect', attrs: { x: 16, y: 36, width: 68, height: 28, rx: 14, fill: PINK, transform: rot(-32) } },
      { tag: 'path', attrs: { d: 'M50 36h20a14 14 0 0 1 0 28H50Z', fill: BLUE, transform: rot(-32) } },
      { tag: 'rect', attrs: { x: 16, y: 36, width: 68, height: 28, rx: 14, fill: 'none', stroke: '#FFFFFF', strokeWidth: 3, transform: rot(-32) } },
      { tag: 'line', attrs: { x1: 26, y1: 43, x2: 42, y2: 43, stroke: '#FFFFFF', strokeWidth: 4, strokeLinecap: 'round', opacity: 0.75, transform: rot(-32) } },
    ] },
  { id: 'medical-cross', name: 'Medical Cross', bn: 'চিকিৎসা চিহ্ন', category: 'Medical',
    keywords: 'cross hospital emergency plus help', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, fill: RED } },
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, fill: 'none', stroke: '#FFFFFF', strokeWidth: 3 } },
      { tag: 'rect', attrs: { x: 42, y: 27, width: 16, height: 46, rx: 3, fill: '#FFFFFF' } },
      { tag: 'rect', attrs: { x: 27, y: 42, width: 46, height: 16, rx: 3, fill: '#FFFFFF' } },
    ] },
  { id: 'microscope', name: 'Microscope', bn: 'অণুবীক্ষণ যন্ত্র', category: 'Medical',
    keywords: 'lab biology cell research onubikkhon', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M64 28c11 9 11 22 2 31', fill: 'none', stroke: INK, strokeWidth: 7, strokeLinecap: 'round' } },
      { tag: 'rect', attrs: { x: 43, y: 10, width: 14, height: 36, rx: 4, fill: PURPLE, transform: 'rotate(24 50 28)' } },
      { tag: 'rect', attrs: { x: 42, y: 6, width: 16, height: 9, rx: 3, fill: INK, transform: 'rotate(24 50 28)' } },
      { tag: 'circle', attrs: { cx: 41, cy: 50, r: 6, fill: AMBER } },
      { tag: 'rect', attrs: { x: 24, y: 58, width: 52, height: 7, rx: 3, fill: INK } },
      { tag: 'rect', attrs: { x: 33, y: 53, width: 30, height: 5, rx: 2, fill: '#BFE3FF' } },
      { tag: 'rect', attrs: { x: 20, y: 80, width: 60, height: 9, rx: 4, fill: TEAL } },
      { tag: 'line', attrs: { x1: 62, y1: 65, x2: 62, y2: 80, stroke: INK, strokeWidth: 7, strokeLinecap: 'round' } },
    ] },
  { id: 'dna', name: 'DNA Helix', bn: 'ডিএনএ', category: 'Medical',
    keywords: 'gene genetics chromosome biology', viewBox: VB, defaultWidth: 260, defaultHeight: 340,
    elements: [
      { tag: 'line', attrs: { x1: 43, y1: 23, x2: 57, y2: 23, stroke: AMBER, strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'line', attrs: { x1: 38, y1: 50, x2: 62, y2: 50, stroke: AMBER, strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'line', attrs: { x1: 43, y1: 77, x2: 57, y2: 77, stroke: AMBER, strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'path', attrs: { d: 'M36 10c28 13-28 27 0 40 28 13-28 27 0 40', fill: 'none', stroke: BLUE, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'path', attrs: { d: 'M64 10c-28 13 28 27 0 40-28 13 28 27 0 40', fill: 'none', stroke: PINK, strokeWidth: 6, strokeLinecap: 'round' } },
    ] },
  { id: 'brain', name: 'Brain', bn: 'মস্তিষ্ক', category: 'Medical',
    keywords: 'mind neurology memory mostishko buddhi', viewBox: VB, defaultWidth: 340, defaultHeight: 300,
    elements: [
      { tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 36, ry: 29, fill: '#F7A8C4' } },
      { tag: 'circle', attrs: { cx: 28, cy: 40, r: 15, fill: '#F7A8C4' } },
      { tag: 'circle', attrs: { cx: 72, cy: 40, r: 15, fill: '#F7A8C4' } },
      { tag: 'circle', attrs: { cx: 50, cy: 30, r: 16, fill: '#F7A8C4' } },
      { tag: 'path', attrs: { d: 'M50 22v56', fill: 'none', stroke: '#D14D82', strokeWidth: 4, strokeLinecap: 'round', strokeDasharray: '1 8' } },
      { tag: 'path', attrs: { d: 'M28 48c6-6 12 2 18-3M54 45c6 5 12-3 18 3M30 64c6 5 11-2 16 2M54 66c5-4 10 3 16-2', fill: 'none', stroke: '#D14D82', strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'thermometer', name: 'Thermometer', bn: 'থার্মোমিটার', category: 'Medical',
    keywords: 'fever temperature jor gorom', viewBox: VB, defaultWidth: 220, defaultHeight: 360,
    elements: [
      { tag: 'rect', attrs: { x: 43, y: 10, width: 14, height: 58, rx: 7, fill: '#FFFFFF', stroke: INK, strokeWidth: 3 } },
      { tag: 'rect', attrs: { x: 47, y: 34, width: 6, height: 36, rx: 3, fill: RED } },
      { tag: 'circle', attrs: { cx: 50, cy: 78, r: 14, fill: '#FFFFFF', stroke: INK, strokeWidth: 3 } },
      { tag: 'circle', attrs: { cx: 50, cy: 78, r: 8.5, fill: RED } },
      { tag: 'line', attrs: { x1: 61, y1: 20, x2: 68, y2: 20, stroke: INK, strokeWidth: 3, strokeLinecap: 'round' } },
      { tag: 'line', attrs: { x1: 61, y1: 30, x2: 68, y2: 30, stroke: INK, strokeWidth: 3, strokeLinecap: 'round' } },
      { tag: 'line', attrs: { x1: 61, y1: 40, x2: 68, y2: 40, stroke: INK, strokeWidth: 3, strokeLinecap: 'round' } },
    ] },
  { id: 'bandage', name: 'Bandage', bn: 'ব্যান্ডেজ', category: 'Medical',
    keywords: 'wound plaster injury hurt kata', viewBox: VB, defaultWidth: 360, defaultHeight: 240,
    elements: [
      { tag: 'rect', attrs: { x: 12, y: 37, width: 76, height: 26, rx: 13, fill: SKIN, transform: rot(-28) } },
      { tag: 'rect', attrs: { x: 39, y: 39, width: 22, height: 22, rx: 5, fill: '#FFF1E0', transform: rot(-28) } },
      { tag: 'circle', attrs: { cx: 24, cy: 46, r: 2.6, fill: '#D89B63', transform: rot(-28) } },
      { tag: 'circle', attrs: { cx: 24, cy: 56, r: 2.6, fill: '#D89B63', transform: rot(-28) } },
      { tag: 'circle', attrs: { cx: 76, cy: 46, r: 2.6, fill: '#D89B63', transform: rot(-28) } },
      { tag: 'circle', attrs: { cx: 76, cy: 56, r: 2.6, fill: '#D89B63', transform: rot(-28) } },
    ] },
  { id: 'mask', name: 'Face Mask', bn: 'মাস্ক', category: 'Medical',
    keywords: 'mask protection virus safety mukhosh', viewBox: VB, defaultWidth: 340, defaultHeight: 280,
    elements: [
      { tag: 'path', attrs: { d: 'M24 40C12 34 8 44 12 56c3 9 8 10 14 8M76 40c12-6 16 4 12 16-3 9-8 10-14 8', fill: 'none', stroke: TEAL, strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'path', attrs: { d: 'M22 34c18-8 38-8 56 0v26c-18 10-38 10-56 0Z', fill: '#7ED3CF', stroke: TEAL, strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'path', attrs: { d: 'M28 46c14 5 30 5 44 0M28 57c14 5 30 5 44 0', fill: 'none', stroke: '#FFFFFF', strokeWidth: 4, strokeLinecap: 'round', opacity: 0.8 } },
    ] },
  { id: 'first-aid-kit', name: 'First Aid Kit', bn: 'ফার্স্ট এইড কিট', category: 'Medical',
    keywords: 'emergency kit bag treatment prathomik', viewBox: VB, defaultWidth: 340, defaultHeight: 300,
    elements: [
      { tag: 'rect', attrs: { x: 37, y: 16, width: 26, height: 18, rx: 7, fill: 'none', stroke: INK, strokeWidth: 6 } },
      { tag: 'rect', attrs: { x: 14, y: 32, width: 72, height: 50, rx: 9, fill: RED } },
      { tag: 'rect', attrs: { x: 14, y: 32, width: 72, height: 13, rx: 6, fill: '#C22F36' } },
      { tag: 'rect', attrs: { x: 44, y: 50, width: 12, height: 26, rx: 2, fill: '#FFFFFF' } },
      { tag: 'rect', attrs: { x: 37, y: 57, width: 26, height: 12, rx: 2, fill: '#FFFFFF' } },
    ] },

  // ---- Study --------------------------------------------------------------
  { id: 'open-book', name: 'Open Book', bn: 'খোলা বই', category: 'Study',
    keywords: 'book reading study boi pora', viewBox: VB, defaultWidth: 360, defaultHeight: 300,
    elements: [
      { tag: 'path', attrs: { d: 'M50 27C38 15 20 13 9 18v58c11-5 29-3 41 9 12-12 30-14 41-9V18c-11-5-29-3-41 9Z', fill: BLUE } },
      { tag: 'path', attrs: { d: 'M50 33c-10-10-25-12-34-8v45c9-4 24-2 34 8 10-10 25-12 34-8V25c-9-4-24-2-34 8Z', fill: '#FFFFFF' } },
      { tag: 'line', attrs: { x1: 50, y1: 33, x2: 50, y2: 78, stroke: '#CBD5E1', strokeWidth: 3 } },
      { tag: 'path', attrs: { d: 'M24 38c6-2 13-1 18 2M24 49c6-2 13-1 18 2M24 60c6-2 13-1 18 2M58 40c5-3 12-4 18-2M58 51c5-3 12-4 18-2M58 62c5-3 12-4 18-2', fill: 'none', stroke: '#94A3B8', strokeWidth: 3.5, strokeLinecap: 'round' } },
    ] },
  { id: 'graduation-cap', name: 'Graduation Cap', bn: 'গ্র্যাজুয়েশন ক্যাপ', category: 'Study',
    keywords: 'graduate degree university pass shikkha', viewBox: VB, defaultWidth: 360, defaultHeight: 300,
    elements: [
      { tag: 'path', attrs: { d: 'M29 53v17c0 9 42 9 42 0V53L50 62Z', fill: '#374151' } },
      { tag: 'polygon', attrs: { points: '50,24 94,43 50,62 6,43', fill: INK } },
      { tag: 'line', attrs: { x1: 84, y1: 47, x2: 84, y2: 70, stroke: AMBER, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 84, cy: 75, r: 5.5, fill: AMBER } },
      { tag: 'circle', attrs: { cx: 50, cy: 43, r: 4, fill: AMBER } },
    ] },
  { id: 'pencil', name: 'Pencil', bn: 'পেন্সিল', category: 'Study',
    keywords: 'write note draw lekha kolom', viewBox: VB, defaultWidth: 260, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 41, y: 8, width: 18, height: 12, rx: 4, fill: PINK, transform: rot(38) } },
      { tag: 'rect', attrs: { x: 41, y: 20, width: 18, height: 6, fill: '#94A3B8', transform: rot(38) } },
      { tag: 'rect', attrs: { x: 41, y: 26, width: 18, height: 40, fill: AMBER, transform: rot(38) } },
      { tag: 'polygon', attrs: { points: '41,66 59,66 50,88', fill: SKIN, transform: rot(38) } },
      { tag: 'polygon', attrs: { points: '45.5,77 54.5,77 50,88', fill: INK, transform: rot(38) } },
    ] },
  { id: 'lightbulb', name: 'Idea Bulb', bn: 'আইডিয়া', category: 'Study',
    keywords: 'idea light tip trick bujha concept', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'path', attrs: { d: 'M50 6v8M18 18l6 6M82 18l-6 6M10 44h9M81 44h9', fill: 'none', stroke: ORANGE, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 44, r: 25, fill: '#FFD34D', stroke: ORANGE, strokeWidth: 3 } },
      { tag: 'path', attrs: { d: 'M41 52c3-8 6-8 9 0 3-8 6-8 9 0', fill: 'none', stroke: ORANGE, strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'rect', attrs: { x: 40, y: 70, width: 20, height: 7, rx: 3, fill: '#64748B' } },
      { tag: 'rect', attrs: { x: 42, y: 79, width: 16, height: 7, rx: 3, fill: '#94A3B8' } },
    ] },
  { id: 'flask', name: 'Chemistry Flask', bn: 'ফ্লাস্ক', category: 'Study',
    keywords: 'chemistry lab experiment roshayon', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'path', attrs: { d: 'M42 16h16v19l18 37a9 9 0 0 1-8 13H32a9 9 0 0 1-8-13l18-37Z', fill: '#DFF6FF', stroke: BLUE, strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'path', attrs: { d: 'M33 58h34l9 15a6 6 0 0 1-5 9H29a6 6 0 0 1-5-9Z', fill: TEAL, opacity: 0.9 } },
      { tag: 'rect', attrs: { x: 37, y: 10, width: 26, height: 8, rx: 4, fill: BLUE } },
      { tag: 'circle', attrs: { cx: 42, cy: 70, r: 4, fill: '#FFFFFF', opacity: 0.85 } },
      { tag: 'circle', attrs: { cx: 56, cy: 76, r: 3, fill: '#FFFFFF', opacity: 0.85 } },
      { tag: 'circle', attrs: { cx: 52, cy: 64, r: 2.4, fill: '#FFFFFF', opacity: 0.85 } },
    ] },
  { id: 'atom', name: 'Atom', bn: 'পরমাণু', category: 'Study',
    keywords: 'physics electron science poromanu biggan', viewBox: VB, defaultWidth: 340, defaultHeight: 340,
    elements: [
      { tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 16, fill: 'none', stroke: BLUE, strokeWidth: 4 } },
      { tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 16, fill: 'none', stroke: PINK, strokeWidth: 4, transform: rot(60) } },
      { tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 16, fill: 'none', stroke: TEAL, strokeWidth: 4, transform: rot(120) } },
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 8, fill: PURPLE } },
      { tag: 'circle', attrs: { cx: 90, cy: 50, r: 5, fill: BLUE } },
      { tag: 'circle', attrs: { cx: 30, cy: 15, r: 5, fill: PINK } },
      { tag: 'circle', attrs: { cx: 30, cy: 85, r: 5, fill: TEAL } },
    ] },
  { id: 'calculator', name: 'Calculator', bn: 'ক্যালকুলেটর', category: 'Study',
    keywords: 'math count gonit hisab', viewBox: VB, defaultWidth: 260, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 27, y: 10, width: 46, height: 80, rx: 9, fill: INK } },
      { tag: 'rect', attrs: { x: 35, y: 19, width: 30, height: 17, rx: 3, fill: '#BFEFDB' } },
      { tag: 'text', text: '100', attrs: { x: 61, y: 32, fontSize: 12, fontWeight: 800, fill: INK, textAnchor: 'end' } },
      { tag: 'circle', attrs: { cx: 39, cy: 48, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 50, cy: 48, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 61, cy: 48, r: 4.5, fill: ORANGE } },
      { tag: 'circle', attrs: { cx: 39, cy: 62, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 50, cy: 62, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 61, cy: 62, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 39, cy: 76, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 50, cy: 76, r: 4.5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 61, cy: 76, r: 4.5, fill: GREEN } },
    ] },
  { id: 'magnifier', name: 'Magnifier', bn: 'আতশ কাচ', category: 'Study',
    keywords: 'search zoom look closely khujo', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'line', attrs: { x1: 61, y1: 61, x2: 85, y2: 85, stroke: INK, strokeWidth: 11, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 42, cy: 42, r: 27, fill: '#EAF4FF', stroke: BLUE, strokeWidth: 7 } },
      { tag: 'path', attrs: { d: 'M28 32a17 17 0 0 1 10-9', fill: 'none', stroke: '#FFFFFF', strokeWidth: 5, strokeLinecap: 'round' } },
    ] },
  { id: 'checklist', name: 'Checklist', bn: 'চেকলিস্ট', category: 'Study',
    keywords: 'todo list plan revision routine', viewBox: VB, defaultWidth: 280, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 28, y: 12, width: 46, height: 76, rx: 7, fill: '#FFFFFF', stroke: PURPLE, strokeWidth: 4 } },
      { tag: 'polyline', attrs: { points: '36,32 40,36 47,27', fill: 'none', stroke: GREEN, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } },
      { tag: 'line', attrs: { x1: 52, y1: 32, x2: 67, y2: 32, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'polyline', attrs: { points: '36,52 40,56 47,47', fill: 'none', stroke: GREEN, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } },
      { tag: 'line', attrs: { x1: 52, y1: 52, x2: 67, y2: 52, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'rect', attrs: { x: 36, y: 66, width: 10, height: 10, rx: 3, fill: 'none', stroke: '#94A3B8', strokeWidth: 3 } },
      { tag: 'line', attrs: { x1: 52, y1: 71, x2: 67, y2: 71, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'globe', name: 'Globe', bn: 'গ্লোব', category: 'Study',
    keywords: 'world earth geography prithibi map', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 38, fill: '#4AA3E8' } },
      { tag: 'path', attrs: { d: 'M24 36c8-9 22-7 24 1 2 7-8 9-13 14-6 6-17-3-11-15ZM58 62c7-5 18-1 18 6 0 8-13 11-19 5-5-5-4-8 1-11Z', fill: GREEN } },
      { tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 17, ry: 38, fill: 'none', stroke: '#FFFFFF', strokeWidth: 3, opacity: 0.7 } },
      { tag: 'path', attrs: { d: 'M13 50h74M20 29c18 7 42 7 60 0M20 71c18-7 42-7 60 0', fill: 'none', stroke: '#FFFFFF', strokeWidth: 3, opacity: 0.7 } },
    ] },
  { id: 'ruler', name: 'Ruler', bn: 'স্কেল', category: 'Study',
    keywords: 'measure geometry scale map', viewBox: VB, defaultWidth: 360, defaultHeight: 240,
    elements: [
      { tag: 'rect', attrs: { x: 10, y: 39, width: 80, height: 22, rx: 4, fill: AMBER, transform: rot(-28) } },
      { tag: 'path', attrs: { d: 'M22 39v9M34 39v12M46 39v9M58 39v12M70 39v9M82 39v12', fill: 'none', stroke: INK, strokeWidth: 3, strokeLinecap: 'round', transform: rot(-28) } },
    ] },
  { id: 'alarm-clock', name: 'Alarm Clock', bn: 'অ্যালার্ম ঘড়ি', category: 'Study',
    keywords: 'time wake routine ghori somoy', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 26, cy: 24, r: 10, fill: AMBER } },
      { tag: 'circle', attrs: { cx: 74, cy: 24, r: 10, fill: AMBER } },
      { tag: 'line', attrs: { x1: 30, y1: 82, x2: 22, y2: 92, stroke: INK, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'line', attrs: { x1: 70, y1: 82, x2: 78, y2: 92, stroke: INK, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 55, r: 33, fill: '#FFFFFF', stroke: RED, strokeWidth: 7 } },
      { tag: 'path', attrs: { d: 'M50 55V38M50 55l12 8', fill: 'none', stroke: INK, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 55, r: 4, fill: RED } },
    ] },

  // ---- Exam ---------------------------------------------------------------
  { id: 'target', name: 'Target', bn: 'লক্ষ্য', category: 'Exam',
    keywords: 'goal aim focus lokkho chance', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 46, cy: 54, r: 38, fill: RED } },
      { tag: 'circle', attrs: { cx: 46, cy: 54, r: 28, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 46, cy: 54, r: 18, fill: RED } },
      { tag: 'circle', attrs: { cx: 46, cy: 54, r: 8, fill: AMBER } },
      { tag: 'line', attrs: { x1: 86, y1: 14, x2: 50, y2: 50, stroke: INK, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'polygon', attrs: { points: '86,14 70,16 84,30', fill: TEAL } },
    ] },
  { id: 'trophy', name: 'Trophy', bn: 'ট্রফি', category: 'Exam',
    keywords: 'win champion prize first sera', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'path', attrs: { d: 'M30 22c-13-2-17 15-4 22M70 22c13-2 17 15 4 22', fill: 'none', stroke: ORANGE, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'path', attrs: { d: 'M29 14h42v19a21 21 0 0 1-42 0Z', fill: AMBER, stroke: ORANGE, strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'polygon', attrs: { points: '50,22 53,30 61,30 55,35 57,43 50,38 43,43 45,35 39,30 47,30', fill: '#FFFFFF' } },
      { tag: 'rect', attrs: { x: 45, y: 54, width: 10, height: 15, fill: ORANGE } },
      { tag: 'rect', attrs: { x: 31, y: 70, width: 38, height: 10, rx: 3, fill: INK } },
    ] },
  { id: 'medal', name: 'Medal', bn: 'মেডেল', category: 'Exam',
    keywords: 'award rank prize merit podok', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'polygon', attrs: { points: '34,8 48,8 52,44 38,44', fill: BLUE } },
      { tag: 'polygon', attrs: { points: '52,8 66,8 62,44 48,44', fill: RED } },
      { tag: 'circle', attrs: { cx: 50, cy: 66, r: 25, fill: AMBER, stroke: ORANGE, strokeWidth: 4 } },
      { tag: 'polygon', attrs: { points: '50,52 54,62 65,62 56,69 59,80 50,73 41,80 44,69 35,62 46,62', fill: '#FFFFFF' } },
    ] },
  { id: 'a-plus', name: 'A Plus Paper', bn: 'এ প্লাস', category: 'Exam',
    keywords: 'a+ grade result marks number top', viewBox: VB, defaultWidth: 280, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 27, y: 10, width: 46, height: 80, rx: 6, fill: '#FFFFFF', stroke: BLUE, strokeWidth: 4 } },
      { tag: 'polygon', attrs: { points: '73,10 73,26 57,10', fill: '#BFE3FF' } },
      { tag: 'text', text: 'A+', attrs: { x: 50, y: 55, fontSize: 30, fontWeight: 800, fill: RED, textAnchor: 'middle' } },
      { tag: 'path', attrs: { d: 'M37 68h26M37 78h18', fill: 'none', stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'correct', name: 'Correct', bn: 'সঠিক', category: 'Exam',
    keywords: 'right tick yes answer sothik', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, fill: GREEN } },
      { tag: 'polyline', attrs: { points: '31,52 45,66 71,35', fill: 'none', stroke: '#FFFFFF', strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round' } },
    ] },
  { id: 'wrong', name: 'Wrong', bn: 'ভুল', category: 'Exam',
    keywords: 'wrong cross no mistake bhul', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, fill: RED } },
      { tag: 'path', attrs: { d: 'M35 35l30 30M65 35L35 65', fill: 'none', stroke: '#FFFFFF', strokeWidth: 10, strokeLinecap: 'round' } },
    ] },
  { id: 'question', name: 'Question', bn: 'প্রশ্ন', category: 'Exam',
    keywords: 'question quiz doubt prosno mcq', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, fill: PURPLE } },
      { tag: 'text', text: '?', attrs: { x: 50, y: 70, fontSize: 56, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle' } },
    ] },
  { id: 'stopwatch', name: 'Stopwatch', bn: 'স্টপওয়াচ', category: 'Exam',
    keywords: 'timer time speed minute somoy', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 41, y: 8, width: 18, height: 11, rx: 4, fill: INK } },
      { tag: 'line', attrs: { x1: 50, y1: 19, x2: 50, y2: 27, stroke: INK, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 59, r: 32, fill: '#FFFFFF', stroke: INK, strokeWidth: 6 } },
      { tag: 'path', attrs: { d: 'M50 59V40M50 59l13 9', fill: 'none', stroke: ORANGE, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 59, r: 4, fill: INK } },
      { tag: 'path', attrs: { d: 'M50 32v5M27 59h5M73 59h-5', fill: 'none', stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'mcq-sheet', name: 'MCQ Sheet', bn: 'এমসিকিউ শিট', category: 'Exam',
    keywords: 'mcq option answer sheet omr', viewBox: VB, defaultWidth: 280, defaultHeight: 340,
    elements: [
      { tag: 'rect', attrs: { x: 27, y: 10, width: 46, height: 80, rx: 6, fill: '#FFFFFF', stroke: INK, strokeWidth: 4 } },
      { tag: 'circle', attrs: { cx: 39, cy: 30, r: 6, fill: GREEN } },
      { tag: 'polyline', attrs: { points: '36,30 38.5,32.5 42.5,27.5', fill: 'none', stroke: '#FFFFFF', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' } },
      { tag: 'line', attrs: { x1: 50, y1: 30, x2: 65, y2: 30, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 39, cy: 50, r: 6, fill: 'none', stroke: '#94A3B8', strokeWidth: 3 } },
      { tag: 'line', attrs: { x1: 50, y1: 50, x2: 65, y2: 50, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 39, cy: 70, r: 6, fill: 'none', stroke: '#94A3B8', strokeWidth: 3 } },
      { tag: 'line', attrs: { x1: 50, y1: 70, x2: 65, y2: 70, stroke: '#94A3B8', strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'star-badge', name: 'Star Badge', bn: 'স্টার', category: 'Exam',
    keywords: 'star favourite best important tara', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'polygon', attrs: { points: '50,6 62,37 95,38 69,58 78,91 50,71 22,91 31,58 5,38 38,37', fill: AMBER, stroke: ORANGE, strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'circle', attrs: { cx: 42, cy: 50, r: 3.4, fill: INK } },
      { tag: 'circle', attrs: { cx: 58, cy: 50, r: 3.4, fill: INK } },
      { tag: 'path', attrs: { d: 'M41 59c5 5 13 5 18 0', fill: 'none', stroke: INK, strokeWidth: 4, strokeLinecap: 'round' } },
    ] },
  { id: 'hundred', name: '100 Badge', bn: '১০০', category: 'Exam',
    keywords: '100 full marks perfect hundred sho', viewBox: VB, defaultWidth: 340, defaultHeight: 320,
    elements: [
      { tag: 'polygon', attrs: { points: '50,4 59,16 74,9 78,24 93,24 90,39 100,47 91,56 96,70 82,73 82,88 68,84 59,96 50,85 41,96 32,84 18,88 18,73 4,70 9,56 0,47 10,39 7,24 22,24 26,9 41,16', fill: RED } },
      { tag: 'text', text: '100', attrs: { x: 50, y: 60, fontSize: 27, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle' } },
    ] },
  { id: 'podium', name: 'Podium', bn: 'পোডিয়াম', category: 'Exam',
    keywords: 'rank 1st 2nd 3rd position merit', viewBox: VB, defaultWidth: 360, defaultHeight: 300,
    elements: [
      { tag: 'rect', attrs: { x: 13, y: 50, width: 24, height: 34, rx: 3, fill: BLUE } },
      { tag: 'rect', attrs: { x: 38, y: 30, width: 24, height: 54, rx: 3, fill: AMBER } },
      { tag: 'rect', attrs: { x: 63, y: 60, width: 24, height: 24, rx: 3, fill: TEAL } },
      { tag: 'text', text: '2', attrs: { x: 25, y: 73, fontSize: 17, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle' } },
      { tag: 'text', text: '1', attrs: { x: 50, y: 58, fontSize: 19, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle' } },
      { tag: 'text', text: '3', attrs: { x: 75, y: 78, fontSize: 15, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle' } },
      { tag: 'line', attrs: { x1: 8, y1: 88, x2: 92, y2: 88, stroke: INK, strokeWidth: 5, strokeLinecap: 'round' } },
    ] },

  // ---- Social -------------------------------------------------------------
  { id: 'like', name: 'Like', bn: 'লাইক', category: 'Social',
    keywords: 'like thumb up good bhalo', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M33 84V52c8 0 12-4 14-14l3-15c1-7 11-7 12 1l-2 13h19a8 8 0 0 1 8 9l-4 30a9 9 0 0 1-9 8Z', fill: SKIN, stroke: '#D89B63', strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'rect', attrs: { x: 15, y: 50, width: 16, height: 34, rx: 4, fill: BLUE } },
      { tag: 'circle', attrs: { cx: 23, cy: 74, r: 3, fill: '#FFFFFF' } },
    ] },
  { id: 'heart', name: 'Heart', bn: 'ভালোবাসা', category: 'Social',
    keywords: 'love heart favourite bhalobasha', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M50 88C19 64 10 46 10 31 10 17 20 9 32 9c9 0 16 5 18 13 2-8 9-13 18-13 12 0 22 8 22 22 0 15-9 33-40 57Z', fill: PINK } },
      { tag: 'ellipse', attrs: { cx: 31, cy: 28, rx: 8, ry: 5, fill: '#FFFFFF', opacity: 0.55, transform: 'rotate(-24 31 28)' } },
    ] },
  { id: 'comment', name: 'Comment', bn: 'কমেন্ট', category: 'Social',
    keywords: 'comment chat reply message kotha', viewBox: VB, defaultWidth: 340, defaultHeight: 300,
    elements: [
      { tag: 'path', attrs: { d: 'M18 16h64a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8H42L24 84V66h-6a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Z', fill: BLUE } },
      { tag: 'circle', attrs: { cx: 32, cy: 41, r: 5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 50, cy: 41, r: 5, fill: '#FFFFFF' } },
      { tag: 'circle', attrs: { cx: 68, cy: 41, r: 5, fill: '#FFFFFF' } },
    ] },
  { id: 'share', name: 'Share', bn: 'শেয়ার', category: 'Social',
    keywords: 'share send forward pathao', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M37 44 64 30M37 56l27 14', fill: 'none', stroke: INK, strokeWidth: 6, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 27, cy: 50, r: 13, fill: TEAL } },
      { tag: 'circle', attrs: { cx: 74, cy: 25, r: 13, fill: BLUE } },
      { tag: 'circle', attrs: { cx: 74, cy: 75, r: 13, fill: PURPLE } },
    ] },
  { id: 'subscribe', name: 'Subscribe Play', bn: 'সাবস্ক্রাইব', category: 'Social',
    keywords: 'youtube subscribe play video channel', viewBox: VB, defaultWidth: 380, defaultHeight: 260,
    elements: [
      { tag: 'rect', attrs: { x: 8, y: 24, width: 84, height: 52, rx: 15, fill: RED } },
      { tag: 'polygon', attrs: { points: '42,36 42,64 66,50', fill: '#FFFFFF' } },
    ] },
  { id: 'bell', name: 'Notification Bell', bn: 'বেল', category: 'Social',
    keywords: 'bell notify alert reminder ghonta', viewBox: VB, defaultWidth: 300, defaultHeight: 320,
    elements: [
      { tag: 'path', attrs: { d: 'M16 30c-4 6-4 14 0 20M84 30c4 6 4 14 0 20', fill: 'none', stroke: ORANGE, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 16, r: 6, fill: ORANGE } },
      { tag: 'path', attrs: { d: 'M50 20c15 0 24 10 24 26 0 12 4 17 8 21H18c4-4 8-9 8-21 0-16 9-26 24-26Z', fill: AMBER, stroke: ORANGE, strokeWidth: 3, strokeLinejoin: 'round' } },
      { tag: 'circle', attrs: { cx: 50, cy: 79, r: 8, fill: ORANGE } },
    ] },
  { id: 'follow', name: 'Follow', bn: 'ফলো', category: 'Social',
    keywords: 'follow add person friend jog', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'circle', attrs: { cx: 46, cy: 50, r: 38, fill: '#E9E4FF' } },
      { tag: 'circle', attrs: { cx: 46, cy: 38, r: 13, fill: PURPLE } },
      { tag: 'path', attrs: { d: 'M22 78c4-14 13-20 24-20s20 6 24 20Z', fill: PURPLE } },
      { tag: 'circle', attrs: { cx: 76, cy: 76, r: 16, fill: GREEN, stroke: '#FFFFFF', strokeWidth: 4 } },
      { tag: 'path', attrs: { d: 'M76 68v16M68 76h16', fill: 'none', stroke: '#FFFFFF', strokeWidth: 5, strokeLinecap: 'round' } },
    ] },
  { id: 'live', name: 'Live Badge', bn: 'লাইভ', category: 'Social',
    keywords: 'live stream class now sorasori', viewBox: VB, defaultWidth: 440, defaultHeight: 220,
    elements: [
      { tag: 'rect', attrs: { x: 6, y: 28, width: 88, height: 44, rx: 12, fill: RED } },
      { tag: 'circle', attrs: { cx: 24, cy: 50, r: 6, fill: '#FFFFFF' } },
      { tag: 'text', text: 'LIVE', attrs: { x: 60, y: 59, fontSize: 24, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle', letterSpacing: 2 } },
    ] },
  { id: 'new', name: 'New Badge', bn: 'নতুন', category: 'Social',
    keywords: 'new fresh update notun', viewBox: VB, defaultWidth: 340, defaultHeight: 280,
    elements: [
      { tag: 'polygon', attrs: { points: '50,6 60,20 76,13 79,29 94,31 89,46 100,56 88,65 91,81 76,80 70,94 57,85 44,93 37,79 22,82 21,66 7,58 15,45 8,31 23,27 27,12 41,18', fill: TEAL, transform: rot(-10) } },
      { tag: 'text', text: 'NEW', attrs: { x: 50, y: 59, fontSize: 22, fontWeight: 800, fill: '#FFFFFF', textAnchor: 'middle', transform: rot(-10) } },
    ] },
  { id: 'flame', name: 'Trending Flame', bn: 'ট্রেন্ডিং', category: 'Social',
    keywords: 'fire hot trending viral agun', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [
      { tag: 'path', attrs: { d: 'M50 5c3 18 26 27 26 50a26 26 0 0 1-52 0c0-12 7-19 12-28 2 6 5 9 9 11C42 26 44 14 50 5Z', fill: ORANGE } },
      { tag: 'path', attrs: { d: 'M50 38c2 10 14 14 14 26a14 14 0 0 1-28 0c0-8 5-12 8-18 1 4 3 6 6 7-1-6-1-10 0-15Z', fill: AMBER } },
      { tag: 'path', attrs: { d: 'M50 62c1 5 7 7 7 12a7 7 0 0 1-14 0c0-5 4-7 7-12Z', fill: '#FFE08A' } },
    ] },
  { id: 'megaphone', name: 'Megaphone', bn: 'ঘোষণা', category: 'Social',
    keywords: 'announce notice alert ghoshona khobor', viewBox: VB, defaultWidth: 360, defaultHeight: 300,
    elements: [
      { tag: 'path', attrs: { d: 'M76 32c6 6 6 14 0 20M84 24c9 10 9 26 0 36', fill: 'none', stroke: ORANGE, strokeWidth: 5, strokeLinecap: 'round' } },
      { tag: 'polygon', attrs: { points: '18,42 66,20 66,72 18,58', fill: BLUE, stroke: BLUE, strokeWidth: 4, strokeLinejoin: 'round' } },
      { tag: 'rect', attrs: { x: 10, y: 40, width: 12, height: 20, rx: 4, fill: INK } },
      { tag: 'path', attrs: { d: 'M30 60l6 22a6 6 0 0 0 12-2l-4-16Z', fill: INK } },
      { tag: 'ellipse', attrs: { cx: 66, cy: 46, rx: 6, ry: 26, fill: '#BFE3FF' } },
    ] },
  { id: 'gift', name: 'Gift', bn: 'উপহার', category: 'Social',
    keywords: 'gift prize free offer upohar', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'ellipse', attrs: { cx: 36, cy: 22, rx: 13, ry: 8, fill: 'none', stroke: AMBER, strokeWidth: 6, transform: 'rotate(-24 36 22)' } },
      { tag: 'ellipse', attrs: { cx: 64, cy: 22, rx: 13, ry: 8, fill: 'none', stroke: AMBER, strokeWidth: 6, transform: 'rotate(24 64 22)' } },
      { tag: 'rect', attrs: { x: 14, y: 34, width: 72, height: 16, rx: 4, fill: '#D14D82' } },
      { tag: 'rect', attrs: { x: 20, y: 50, width: 60, height: 40, rx: 4, fill: PINK } },
      { tag: 'rect', attrs: { x: 44, y: 34, width: 12, height: 56, fill: AMBER } },
    ] },
];

const CATEGORIES: Array<'All' | StickerCategory> = [
  'All',
  'Medical',
  'Study',
  'Exam',
  'Social',
];

const CATEGORY_BN: Record<'All' | StickerCategory, string> = {
  All: 'সব',
  Medical: 'চিকিৎসা',
  Study: 'পড়াশোনা',
  Exam: 'পরীক্ষা',
  Social: 'সোশ্যাল',
};

const SIZES = [
  { id: 'S', label: 'Small', scale: 0.75 },
  { id: 'M', label: 'Medium', scale: 1 },
  { id: 'L', label: 'Large', scale: 1.35 },
] as const;

type SizeId = (typeof SIZES)[number]['id'];

function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function escapeAttr(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Standalone SVG markup for a sticker (inline it, or rasterise it). */
export function buildStickerSvg(sticker: StickerDef): string {
  const body = sticker.elements
    .map((el) => {
      const attrs = Object.entries(el.attrs ?? {})
        .map(([k, v]) => `${kebab(k)}="${escapeAttr(v)}"`)
        .join(' ');
      if (el.tag === 'text') {
        return `<text ${attrs} font-family="Inter, 'Hind Siliguri', sans-serif">${escapeText(el.text ?? '')}</text>`;
      }
      return `<${el.tag} ${attrs}/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sticker.viewBox}">${body}</svg>`;
}

/** `data:image/svg+xml,...` URI for a sticker, ready for an <img> src. */
export function stickerDataUri(sticker: StickerDef): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildStickerSvg(sticker))}`;
}

function StickerPreview({ sticker }: { sticker: StickerDef }) {
  return (
    <svg
      viewBox={sticker.viewBox}
      className="h-14 w-full max-w-[72px]"
      style={{ filter: 'drop-shadow(0 2px 3px rgba(15,23,42,0.25))' }}
      role="img"
      aria-label={`${sticker.name} preview`}
    >
      {sticker.elements.map((el, i) =>
        createElement(
          el.tag,
          {
            key: `${sticker.id}-${i}`,
            ...(el.attrs ?? {}),
            ...(el.tag === 'text'
              ? { fontFamily: "Inter, 'Hind Siliguri', sans-serif" }
              : {}),
          },
          el.tag === 'text' ? el.text : undefined,
        ),
      )}
    </svg>
  );
}

export default function StickersPanel({ onAdd, className }: StickersPanelProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | StickerCategory>('All');
  const [sizeId, setSizeId] = useState<SizeId>('M');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const visible = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return STICKERS_LIBRARY.filter((sticker) => {
      if (category !== 'All' && sticker.category !== category) return false;
      if (tokens.length === 0) return true;
      const haystack =
        `${sticker.name} ${sticker.bn} ${sticker.category} ${sticker.keywords} ${sticker.id}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [query, category]);

  const add = (sticker: StickerDef) => {
    const scale = SIZES.find((s) => s.id === sizeId)?.scale ?? 1;
    const svg = buildStickerSvg(sticker);
    onAdd({
      ...sticker,
      title: sticker.name,
      width: Math.round(sticker.defaultWidth * scale),
      height: Math.round(sticker.defaultHeight * scale),
      svg,
      dataUri: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    });
    setSelectedId(sticker.id);
    setLastAdded(sticker.name);
  };

  const clearSearch = () => {
    setQuery('');
    setCategory('All');
  };

  return (
    <section
      className={`card flex w-full flex-col gap-3 p-4 ${className ?? ''}`}
      aria-label="Stickers"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
              Stickers
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
              {STICKERS_LIBRARY.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            স্টিকার — click to add at the playhead.
          </p>
        </div>
        <div
          className="flex shrink-0 overflow-hidden rounded-full bg-gray-100 dark:bg-[#26282E]"
          role="group"
          aria-label="Sticker size"
        >
          {SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSizeId(s.id)}
              aria-pressed={sizeId === s.id}
              title={`${s.label} size`}
              className={`min-h-[32px] px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                sizeId === s.id
                  ? 'bg-[#FF8A50] text-[#20140D]'
                  : 'text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-[#33363E]'
              }`}
            >
              {s.id}
            </button>
          ))}
        </div>
      </header>

      <div className="relative">
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.8-3.8" />
        </svg>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search খুঁজুন — heart, বই, mcq, live…"
          aria-label="Search stickers"
          className="field min-h-[40px] pl-9 pr-9"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:hover:bg-[#26282E] dark:hover:text-gray-200"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter stickers by category">
        {CATEGORIES.map((c) => {
          const active = category === c;
          const count =
            c === 'All'
              ? STICKERS_LIBRARY.length
              : STICKERS_LIBRARY.filter((s) => s.category === c).length;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={active}
              className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                active
                  ? 'bg-[#FF8A50] text-[#20140D]'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#26282E] dark:text-gray-300 dark:hover:bg-[#33363E]'
              }`}
            >
              {c} · {CATEGORY_BN[c]}{' '}
              <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-gray-50 px-4 py-8 text-center dark:bg-[#1B1D22]">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            No stickers found
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            কোনো স্টিকার মেলেনি — try another word.
          </p>
          <button
            type="button"
            onClick={clearSearch}
            className="mt-1 min-h-[36px] rounded-full bg-[#FF8A50] px-4 text-xs font-bold text-[#20140D] transition hover:bg-[#FF9D6B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {visible.map((sticker) => {
            const selected = selectedId === sticker.id;
            return (
              <button
                key={sticker.id}
                type="button"
                onClick={() => add(sticker)}
                aria-label={`Add ${sticker.name} sticker`}
                title={`${sticker.name} · ${sticker.bn}`}
                className={`flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                  selected
                    ? 'border-[#FF8A50] bg-[#FFF1E8] ring-1 ring-[#FF8A50] dark:bg-[#2A2019]'
                    : 'border-gray-200 bg-gray-50 hover:border-[#FF8A50]/60 hover:bg-[#FFF7F1] dark:border-[#26282E] dark:bg-[#1B1D22] dark:hover:bg-[#23252B]'
                }`}
              >
                <StickerPreview sticker={sticker} />
                <span className="w-full truncate text-center text-[11px] font-semibold leading-tight text-gray-700 dark:text-gray-200">
                  {sticker.name}
                </span>
                <span className="w-full truncate text-center text-[10px] leading-tight text-gray-400 dark:text-gray-500">
                  {sticker.bn}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-gray-400 dark:text-gray-500" aria-live="polite">
        {lastAdded
          ? `Added ${lastAdded} — drag it into place on the canvas.`
          : `${visible.length} of ${STICKERS_LIBRARY.length} stickers shown.`}
      </p>
    </section>
  );
}

export { StickersPanel };
