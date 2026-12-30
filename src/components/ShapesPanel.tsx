import { createElement, useEffect, useMemo, useState } from 'react';

/**
 * ShapesPanel — SVG library of shapes / arrows / lines / boxes.
 *
 * Colour comes from props: pass `color` (or `colour`) to control it from the
 * parent, `defaultColor` for an uncontrolled starting colour, and
 * `onColorChange` to hear about swatch / picker / hex changes. When no colour
 * prop is given the panel keeps its own colour state.
 *
 * Clicking a tile calls `onAdd(shape)` with the full selection: the library
 * definition plus the resolved colour, style, stroke width, opacity and a
 * ready-to-use standalone `svg` string (inline it, or use it as an <img>
 * data URI) and `title` for timeline-clip naming.
 */

export type ShapeCategory = 'Shapes' | 'Arrows' | 'Lines' | 'Boxes';
export type ShapeStyle = 'fill' | 'outline' | 'soft';

/** How an element takes paint: main body, stroke-only, or contrast detail. */
export type ShapePaint = 'main' | 'stroke' | 'contrast-stroke' | 'contrast-fill';

export interface ShapeElement {
  tag: 'path' | 'circle' | 'rect' | 'polygon' | 'polyline' | 'line' | 'ellipse';
  /** SVG attributes in React camelCase (strokeDasharray, fillRule, ...). */
  attrs?: Record<string, string | number>;
  paint?: ShapePaint;
}

export interface ShapeDef {
  id: string;
  name: string;
  /** Bengali label shown under the name and included in search. */
  bn: string;
  category: ShapeCategory;
  keywords: string;
  viewBox: string;
  elements: ShapeElement[];
  /** Suggested on-canvas size when the parent drops the shape in. */
  defaultWidth: number;
  defaultHeight: number;
}

export interface ShapeSelection extends ShapeDef {
  /** Timeline-clip friendly title, same as `name`. */
  title: string;
  color: string;
  colour: string;
  style: ShapeStyle;
  strokeWidth: number;
  /** 0..1 */
  opacity: number;
  /** Standalone SVG markup with the chosen colour/style already applied. */
  svg: string;
}

export interface ShapesPanelProps {
  onAdd: (shape: ShapeSelection) => void;
  /** Controlled colour (any CSS colour, hex preferred). */
  color?: string;
  /** Alias for `color`. */
  colour?: string;
  /** Starting colour when uncontrolled. */
  defaultColor?: string;
  onColorChange?: (color: string) => void;
  /** Alias for `onColorChange`. */
  onColourChange?: (color: string) => void;
  className?: string;
}

const VB = '0 0 100 100';

export const SHAPES_LIBRARY: ShapeDef[] = [
  // ---- Shapes -------------------------------------------------------------
  { id: 'circle', name: 'Circle', bn: 'বৃত্ত', category: 'Shapes', keywords: 'round dot ball disc', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'circle', attrs: { cx: 50, cy: 50, r: 38 } }] },
  { id: 'ring', name: 'Ring', bn: 'রিং', category: 'Shapes', keywords: 'donut circle outline loop round', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'path', attrs: { fillRule: 'evenodd', d: 'M50 10a40 40 0 1 1-.01 0Z M50 27a23 23 0 1 0 .01 0Z' } }] },
  { id: 'square', name: 'Square', bn: 'বর্গ', category: 'Shapes', keywords: 'box block rect rectangle', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'rect', attrs: { x: 16, y: 16, width: 68, height: 68, rx: 4 } }] },
  { id: 'pill', name: 'Pill', bn: 'পিল', category: 'Shapes', keywords: 'capsule rounded badge oval', viewBox: VB, defaultWidth: 420, defaultHeight: 220,
    elements: [{ tag: 'rect', attrs: { x: 8, y: 28, width: 84, height: 44, rx: 22 } }] },
  { id: 'triangle', name: 'Triangle', bn: 'ত্রিভুজ', category: 'Shapes', keywords: 'play delta pyramid point', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'polygon', attrs: { points: '50,13 89,85 11,85' } }] },
  { id: 'diamond', name: 'Diamond', bn: 'ডায়মন্ড', category: 'Shapes', keywords: 'rhombus gem rotated square', viewBox: VB, defaultWidth: 300, defaultHeight: 340,
    elements: [{ tag: 'polygon', attrs: { points: '50,7 89,50 50,93 11,50' } }] },
  { id: 'pentagon', name: 'Pentagon', bn: 'পঞ্চভুজ', category: 'Shapes', keywords: 'five polygon home plate', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'polygon', attrs: { points: '50,9 90,38 75,86 25,86 10,38' } }] },
  { id: 'hexagon', name: 'Hexagon', bn: 'ষড়ভুজ', category: 'Shapes', keywords: 'six polygon badge nut', viewBox: VB, defaultWidth: 320, defaultHeight: 340,
    elements: [{ tag: 'polygon', attrs: { points: '50,7 87,28 87,72 50,93 13,72 13,28' } }] },
  { id: 'star', name: 'Star', bn: 'তারা', category: 'Shapes', keywords: 'favourite rating sparkle five point', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'polygon', attrs: { points: '50,7 61,38 94,38 67,57 77,90 50,70 23,90 33,57 6,38 39,38' } }] },
  { id: 'heart', name: 'Heart', bn: 'হৃদয়', category: 'Shapes', keywords: 'love like favourite', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [{ tag: 'path', attrs: { d: 'M50 87C20 63 11 45 11 30 11 17 21 9 33 9c9 0 15 5 17 12 2-7 8-12 17-12 12 0 22 8 22 21 0 15-9 33-39 57Z' } }] },

  // ---- Arrows -------------------------------------------------------------
  { id: 'arrow-right', name: 'Arrow Right', bn: 'ডান তীর', category: 'Arrows', keywords: 'pointer next forward direction block', viewBox: VB, defaultWidth: 380, defaultHeight: 260,
    elements: [{ tag: 'polygon', attrs: { points: '7,37 57,37 57,19 93,50 57,81 57,63 7,63' } }] },
  { id: 'arrow-left', name: 'Arrow Left', bn: 'বাম তীর', category: 'Arrows', keywords: 'pointer back previous direction block', viewBox: VB, defaultWidth: 380, defaultHeight: 260,
    elements: [{ tag: 'polygon', attrs: { points: '93,37 43,37 43,19 7,50 43,81 43,63 93,63' } }] },
  { id: 'arrow-up', name: 'Arrow Up', bn: 'উপর তীর', category: 'Arrows', keywords: 'pointer rise increase direction block', viewBox: VB, defaultWidth: 260, defaultHeight: 380,
    elements: [{ tag: 'polygon', attrs: { points: '37,93 37,43 19,43 50,7 81,43 63,43 63,93' } }] },
  { id: 'arrow-down', name: 'Arrow Down', bn: 'নিচ তীর', category: 'Arrows', keywords: 'pointer drop decrease direction block scroll', viewBox: VB, defaultWidth: 260, defaultHeight: 380,
    elements: [{ tag: 'polygon', attrs: { points: '37,7 37,57 19,57 50,93 81,57 63,57 63,7' } }] },
  { id: 'arrow-double', name: 'Double Arrow', bn: 'ডাবল তীর', category: 'Arrows', keywords: 'both ways horizontal swap direction', viewBox: VB, defaultWidth: 440, defaultHeight: 240,
    elements: [{ tag: 'polygon', attrs: { points: '7,50 29,27 29,39 71,39 71,27 93,50 71,73 71,61 29,61 29,73' } }] },
  { id: 'arrow-curved', name: 'Curved Arrow', bn: 'বাঁকা তীর', category: 'Arrows', keywords: 'bend swoop point here direction', viewBox: VB, defaultWidth: 340, defaultHeight: 340,
    elements: [
      { tag: 'path', paint: 'stroke', attrs: { d: 'M17 82C17 42 44 22 79 24' } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '61,11 80,24 65,39' } },
    ] },
  { id: 'arrow-diagonal', name: 'Diagonal Arrow', bn: 'কোণাকুণি তীর', category: 'Arrows', keywords: 'north east growth trend up right direction', viewBox: VB, defaultWidth: 340, defaultHeight: 340,
    elements: [
      { tag: 'line', paint: 'stroke', attrs: { x1: 20, y1: 80, x2: 73, y2: 27 } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '44,23 77,23 77,56' } },
    ] },
  { id: 'chevrons', name: 'Chevrons', bn: 'শেভরন', category: 'Arrows', keywords: 'double arrowhead next fast forward', viewBox: VB, defaultWidth: 320, defaultHeight: 320,
    elements: [
      { tag: 'polyline', paint: 'stroke', attrs: { points: '24,18 56,50 24,82' } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '50,18 82,50 50,82' } },
    ] },

  // ---- Lines --------------------------------------------------------------
  { id: 'line-straight', name: 'Straight Line', bn: 'সরল রেখা', category: 'Lines', keywords: 'divider rule horizontal bar', viewBox: VB, defaultWidth: 520, defaultHeight: 80,
    elements: [{ tag: 'line', paint: 'stroke', attrs: { x1: 8, y1: 50, x2: 92, y2: 50 } }] },
  { id: 'line-dashed', name: 'Dashed Line', bn: 'ড্যাশ রেখা', category: 'Lines', keywords: 'dash divider cut route', viewBox: VB, defaultWidth: 520, defaultHeight: 80,
    elements: [{ tag: 'line', paint: 'stroke', attrs: { x1: 8, y1: 50, x2: 92, y2: 50, strokeDasharray: '9 7' } }] },
  { id: 'line-dotted', name: 'Dotted Line', bn: 'ডট রেখা', category: 'Lines', keywords: 'dots divider route trail', viewBox: VB, defaultWidth: 520, defaultHeight: 80,
    elements: [{ tag: 'line', paint: 'stroke', attrs: { x1: 10, y1: 50, x2: 90, y2: 50, strokeDasharray: '0.1 11' } }] },
  { id: 'line-double', name: 'Double Line', bn: 'ডাবল রেখা', category: 'Lines', keywords: 'two divider parallel underline', viewBox: VB, defaultWidth: 520, defaultHeight: 110,
    elements: [
      { tag: 'line', paint: 'stroke', attrs: { x1: 8, y1: 41, x2: 92, y2: 41 } },
      { tag: 'line', paint: 'stroke', attrs: { x1: 8, y1: 59, x2: 92, y2: 59 } },
    ] },
  { id: 'line-wavy', name: 'Wavy Line', bn: 'ঢেউ রেখা', category: 'Lines', keywords: 'wave squiggle underline water', viewBox: VB, defaultWidth: 520, defaultHeight: 140,
    elements: [{ tag: 'path', paint: 'stroke', attrs: { d: 'M7 50Q21 29 35 50T63 50T91 50' } }] },
  { id: 'line-zigzag', name: 'Zigzag Line', bn: 'জিগজ্যাগ রেখা', category: 'Lines', keywords: 'zig zag chart pulse underline', viewBox: VB, defaultWidth: 520, defaultHeight: 150,
    elements: [{ tag: 'polyline', paint: 'stroke', attrs: { points: '7,64 27,37 47,64 67,37 93,64' } }] },
  { id: 'line-swoosh', name: 'Underline Swoosh', bn: 'আন্ডারলাইন', category: 'Lines', keywords: 'underline emphasis curve marker', viewBox: VB, defaultWidth: 520, defaultHeight: 140,
    elements: [{ tag: 'path', paint: 'stroke', attrs: { d: 'M9 58C34 76 66 76 91 52' } }] },
  { id: 'line-divider-dot', name: 'Divider with Dot', bn: 'ডট ডিভাইডার', category: 'Lines', keywords: 'divider separator centre dot rule', viewBox: VB, defaultWidth: 520, defaultHeight: 110,
    elements: [
      { tag: 'line', paint: 'stroke', attrs: { x1: 7, y1: 50, x2: 37, y2: 50 } },
      { tag: 'circle', attrs: { cx: 50, cy: 50, r: 6.5 } },
      { tag: 'line', paint: 'stroke', attrs: { x1: 63, y1: 50, x2: 93, y2: 50 } },
    ] },

  // ---- Boxes --------------------------------------------------------------
  { id: 'box-outline', name: 'Box', bn: 'বক্স', category: 'Boxes', keywords: 'rectangle frame border container', viewBox: VB, defaultWidth: 440, defaultHeight: 320,
    elements: [{ tag: 'rect', attrs: { x: 13, y: 21, width: 74, height: 58, rx: 7 } }] },
  { id: 'box-card', name: 'Info Card', bn: 'কার্ড', category: 'Boxes', keywords: 'card panel note info text box', viewBox: VB, defaultWidth: 440, defaultHeight: 360,
    elements: [
      { tag: 'rect', attrs: { x: 13, y: 16, width: 74, height: 68, rx: 9 } },
      { tag: 'line', paint: 'contrast-stroke', attrs: { x1: 14, y1: 36, x2: 86, y2: 36 } },
      { tag: 'line', paint: 'contrast-stroke', attrs: { x1: 24, y1: 51, x2: 58, y2: 51 } },
      { tag: 'line', paint: 'contrast-stroke', attrs: { x1: 24, y1: 64, x2: 71, y2: 64 } },
    ] },
  { id: 'box-speech', name: 'Speech Bubble', bn: 'স্পিচ বাবল', category: 'Boxes', keywords: 'chat talk bubble callout quote', viewBox: VB, defaultWidth: 440, defaultHeight: 360,
    elements: [{ tag: 'path', attrs: { d: 'M22 13h56a9 9 0 0 1 9 9v33a9 9 0 0 1-9 9H45L28 81V64h-6a9 9 0 0 1-9-9V22a9 9 0 0 1 9-9Z' } }] },
  { id: 'box-tag', name: 'Tag', bn: 'ট্যাগ', category: 'Boxes', keywords: 'label price tag badge marker', viewBox: VB, defaultWidth: 440, defaultHeight: 300,
    elements: [
      { tag: 'path', attrs: { d: 'M15 19h43l29 31-29 31H15a7 7 0 0 1-7-7V26a7 7 0 0 1 7-7Z' } },
      { tag: 'circle', paint: 'contrast-fill', attrs: { cx: 23, cy: 50, r: 5.5 } },
    ] },
  { id: 'box-corners', name: 'Corner Frame', bn: 'ফ্রেম কর্নার', category: 'Boxes', keywords: 'frame corners focus crop bracket scan', viewBox: VB, defaultWidth: 400, defaultHeight: 400,
    elements: [
      { tag: 'polyline', paint: 'stroke', attrs: { points: '13,37 13,13 37,13' } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '63,13 87,13 87,37' } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '87,63 87,87 63,87' } },
      { tag: 'polyline', paint: 'stroke', attrs: { points: '37,87 13,87 13,63' } },
    ] },
  { id: 'box-highlight', name: 'Highlight Box', bn: 'হাইলাইট বক্স', category: 'Boxes', keywords: 'highlight marker emphasis text background', viewBox: VB, defaultWidth: 500, defaultHeight: 200,
    elements: [{ tag: 'rect', attrs: { x: 8, y: 33, width: 84, height: 34, rx: 5, transform: 'rotate(-2 50 50)' } }] },
  { id: 'box-badge', name: 'Badge Pill', bn: 'ব্যাজ', category: 'Boxes', keywords: 'badge pill label chip status', viewBox: VB, defaultWidth: 460, defaultHeight: 220,
    elements: [
      { tag: 'rect', attrs: { x: 10, y: 31, width: 80, height: 38, rx: 19 } },
      { tag: 'circle', paint: 'contrast-fill', attrs: { cx: 28, cy: 50, r: 5.5 } },
      { tag: 'line', paint: 'contrast-stroke', attrs: { x1: 41, y1: 50, x2: 73, y2: 50 } },
    ] },
  { id: 'box-check', name: 'Check Box', bn: 'চেক বক্স', category: 'Boxes', keywords: 'tick check done correct checkbox', viewBox: VB, defaultWidth: 320, defaultHeight: 400,
    elements: [
      { tag: 'rect', attrs: { x: 24, y: 13, width: 52, height: 74, rx: 9 } },
      { tag: 'polyline', paint: 'contrast-stroke', attrs: { points: '37,51 47,62 65,39' } },
    ] },
  { id: 'box-banner', name: 'Banner', bn: 'ব্যানার', category: 'Boxes', keywords: 'ribbon banner heading title strip', viewBox: VB, defaultWidth: 520, defaultHeight: 240,
    elements: [{ tag: 'polygon', attrs: { points: '7,31 93,31 82,50 93,69 7,69 18,50' } }] },
];

const CATEGORIES: Array<'All' | ShapeCategory> = ['All', 'Shapes', 'Arrows', 'Lines', 'Boxes'];
const CATEGORY_BN: Record<'All' | ShapeCategory, string> = {
  All: 'সব', Shapes: 'আকৃতি', Arrows: 'তীর', Lines: 'রেখা', Boxes: 'বক্স',
};
const STYLES: Array<{ id: ShapeStyle; label: string }> = [
  { id: 'fill', label: 'Fill' },
  { id: 'outline', label: 'Outline' },
  { id: 'soft', label: 'Soft' },
];
const SWATCHES = [
  '#FF8A50', '#F97316', '#793CD5', '#2563EB', '#16A34A', '#0F766E',
  '#DC2626', '#EAB308', '#EC4899', '#111827', '#FFFFFF',
];
const FALLBACK_COLOR = '#FF8A50';

/** Keep only characters that are safe inside an SVG attribute / CSS colour. */
function safeColor(value: string | undefined): string {
  const v = (value ?? '').trim();
  return /^[#a-zA-Z0-9(),.%\s-]+$/.test(v) && v.length <= 32 ? v : FALLBACK_COLOR;
}

/** #rgb / #rrggbb for the native colour input, which accepts nothing else. */
function toHex6(value: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return FALLBACK_COLOR;
  const h = m[1];
  return `#${h.length === 3 ? h.split('').map((c) => c + c).join('') : h}`.toUpperCase();
}

interface PaintProps {
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillOpacity?: number;
  opacity?: number;
}

function paintFor(
  element: ShapeElement,
  color: string,
  style: ShapeStyle,
  strokeWidth: number,
): PaintProps {
  const role = element.paint ?? 'main';
  // Detail marks sit on a solid fill in Fill style, so they flip to white;
  // on Outline/Soft they read better in the shape colour itself.
  const contrast = style === 'fill' ? '#FFFFFF' : color;
  switch (role) {
    case 'stroke':
      return { fill: 'none', stroke: color, strokeWidth };
    case 'contrast-stroke':
      return { fill: 'none', stroke: contrast, strokeWidth: Math.max(3, strokeWidth), opacity: 0.9 };
    case 'contrast-fill':
      return { fill: contrast, stroke: 'none', opacity: 0.95 };
    default:
      if (style === 'fill') return { fill: color, stroke: 'none' };
      if (style === 'outline') return { fill: 'none', stroke: color, strokeWidth };
      return { fill: color, fillOpacity: 0.22, stroke: color, strokeWidth };
  }
}

function escapeAttr(value: string | number): string {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Build standalone SVG markup for a shape with colour/style applied. */
export function buildShapeSvg(
  shape: ShapeDef,
  color: string,
  style: ShapeStyle = 'fill',
  strokeWidth = 5,
  opacity = 1,
): string {
  const c = safeColor(color);
  const body = shape.elements
    .map((el) => {
      const paint = paintFor(el, c, style, strokeWidth);
      const attrs: Record<string, string | number> = {
        ...(el.attrs ?? {}),
        fill: paint.fill,
        stroke: paint.stroke,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      };
      if (paint.strokeWidth !== undefined) attrs.strokeWidth = paint.strokeWidth;
      if (paint.fillOpacity !== undefined) attrs.fillOpacity = paint.fillOpacity;
      if (paint.opacity !== undefined) attrs.opacity = paint.opacity;
      const attrText = Object.entries(attrs)
        .map(([k, v]) => `${kebab(k)}="${escapeAttr(v)}"`)
        .join(' ');
      return `<${el.tag} ${attrText}/>`;
    })
    .join('');
  const groupOpacity = opacity < 1 ? ` opacity="${opacity}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${shape.viewBox}"><g${groupOpacity}>${body}</g></svg>`;
}

function ShapePreview({
  shape, color, style, strokeWidth, opacity,
}: {
  shape: ShapeDef; color: string; style: ShapeStyle; strokeWidth: number; opacity: number;
}) {
  return (
    <svg
      viewBox={shape.viewBox}
      className="h-12 w-full max-w-[76px]"
      style={{ opacity }}
      role="img"
      aria-label={`${shape.name} preview`}
    >
      {shape.elements.map((el, i) => {
        const paint = paintFor(el, color, style, strokeWidth);
        return createElement(el.tag, {
          key: `${shape.id}-${i}`,
          ...(el.attrs ?? {}),
          fill: paint.fill,
          stroke: paint.stroke,
          strokeWidth: paint.strokeWidth,
          fillOpacity: paint.fillOpacity,
          opacity: paint.opacity,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        });
      })}
    </svg>
  );
}

export default function ShapesPanel({
  onAdd,
  color,
  colour,
  defaultColor,
  onColorChange,
  onColourChange,
  className,
}: ShapesPanelProps) {
  const propColor = color ?? colour;
  const [ownColor, setOwnColor] = useState<string>(() =>
    safeColor(propColor ?? defaultColor ?? FALLBACK_COLOR),
  );
  const [hexText, setHexText] = useState<string>(() => toHex6(ownColor));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ShapeCategory>('All');
  const [style, setStyle] = useState<ShapeStyle>('fill');
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [opacityPct, setOpacityPct] = useState(100);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Parent-driven colour wins whenever it changes.
  useEffect(() => {
    if (propColor !== undefined) {
      const next = safeColor(propColor);
      setOwnColor(next);
      setHexText(toHex6(next));
    }
  }, [propColor]);

  const currentColor = propColor !== undefined ? safeColor(propColor) : ownColor;

  const applyColor = (next: string) => {
    const safe = safeColor(next);
    setOwnColor(safe);
    setHexText(toHex6(safe));
    onColorChange?.(safe);
    onColourChange?.(safe);
  };

  const visible = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return SHAPES_LIBRARY.filter((shape) => {
      if (category !== 'All' && shape.category !== category) return false;
      if (tokens.length === 0) return true;
      const haystack = `${shape.name} ${shape.bn} ${shape.category} ${shape.keywords} ${shape.id}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [query, category]);

  const add = (shape: ShapeDef) => {
    const opacity = opacityPct / 100;
    const selection: ShapeSelection = {
      ...shape,
      title: shape.name,
      color: currentColor,
      colour: currentColor,
      style,
      strokeWidth,
      opacity,
      svg: buildShapeSvg(shape, currentColor, style, strokeWidth, opacity),
    };
    onAdd?.(selection);
    setSelectedId(shape.id);
    setLastAdded(shape.name);
  };

  const clearSearch = () => {
    setQuery('');
    setCategory('All');
  };

  return (
    <section
      className={`card flex w-full flex-col gap-3 p-4 ${className ?? ''}`}
      aria-label="Shapes"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
              Shapes
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
              {SHAPES_LIBRARY.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            আকৃতি · তীর · রেখা · বক্স — click to add at the playhead.
          </p>
        </div>
        <span
          className="mt-0.5 h-7 w-7 shrink-0 rounded-md border border-gray-200 dark:border-[#26282E]"
          style={{ backgroundColor: currentColor }}
          title={`Current colour ${currentColor}`}
          aria-hidden="true"
        />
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
          placeholder="Search খুঁজুন — arrow, তীর, highlight…"
          aria-label="Search shapes"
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

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter shapes by category">
        {CATEGORIES.map((c) => {
          const active = category === c;
          const count = c === 'All'
            ? SHAPES_LIBRARY.length
            : SHAPES_LIBRARY.filter((s) => s.category === c).length;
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

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Shape colour">
        {SWATCHES.map((swatch) => {
          const active = toHex6(currentColor) === swatch;
          return (
            <button
              key={swatch}
              type="button"
              onClick={() => applyColor(swatch)}
              aria-label={`Colour ${swatch}`}
              aria-pressed={active}
              title={swatch}
              className={`h-8 w-8 rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#14161A] ${
                active
                  ? 'border-transparent ring-2 ring-[#FF8A50] ring-offset-2 dark:ring-offset-[#14161A]'
                  : 'border-gray-300 hover:scale-105 dark:border-[#33363E]'
              }`}
              style={{ backgroundColor: swatch }}
            />
          );
        })}
        <label
          className="relative ml-1 flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-gray-400 text-sm font-bold text-gray-500 transition hover:border-[#FF8A50] hover:text-[#FF8A50] dark:border-[#4b4f58] dark:text-gray-300"
          title="Pick any colour"
        >
          +
          <input
            type="color"
            value={toHex6(currentColor)}
            onChange={(e) => applyColor(e.target.value.toUpperCase())}
            aria-label="Pick any colour"
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <input
          value={hexText}
          onChange={(e) => {
            const next = e.target.value;
            setHexText(next);
            if (/^#[0-9a-f]{6}$/i.test(next.trim())) applyColor(next.trim().toUpperCase());
          }}
          onBlur={() => setHexText(toHex6(currentColor))}
          aria-label="Colour hex code"
          spellCheck={false}
          className="field ml-1 min-h-[36px] w-24 font-mono text-xs uppercase"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex overflow-hidden rounded-md border border-gray-200 dark:border-[#26282E]" role="group" aria-label="Shape style">
          {STYLES.map((s) => {
            const active = style === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStyle(s.id)}
                aria-pressed={active}
                className={`min-h-[36px] px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF8A50] ${
                  active
                    ? 'bg-[#FF8A50] text-[#20140D]'
                    : 'bg-white text-gray-600 hover:bg-gray-50 dark:bg-[#181A1F] dark:text-gray-300 dark:hover:bg-[#26282E]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
          Stroke
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            aria-label="Stroke width"
            className="w-20"
          />
          <span className="w-5 tabular-nums text-gray-500 dark:text-gray-400">{strokeWidth}</span>
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
          Opacity
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={opacityPct}
            onChange={(e) => setOpacityPct(Number(e.target.value))}
            aria-label="Shape opacity"
            className="w-20"
          />
          <span className="w-9 tabular-nums text-gray-500 dark:text-gray-400">{opacityPct}%</span>
        </label>
      </div>

      {lastAdded ? (
        <p
          role="status"
          className="rounded-md border border-orange-200 bg-[#fff7e6] px-3 py-2 text-xs font-semibold text-orange-700 dark:border-[#4a3220] dark:bg-[#241a12] dark:text-orange-300"
        >
          Added: {lastAdded} · {currentColor}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-md border border-dashed border-gray-300 px-4 py-8 text-center dark:border-[#33363E]">
          <p className="text-sm font-bold text-gray-700 dark:text-gray-200">No shapes found</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            “{query}” diye kichu pelam na — try arrow, line, box or তারা.
          </p>
          <button
            type="button"
            onClick={clearSearch}
            className="mt-3 min-h-[36px] rounded-full bg-[#FF8A50] px-4 text-xs font-bold text-[#20140D] transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-2"
          >
            Clear search
          </button>
        </div>
      ) : (
        <>
          <p className="text-[11px] font-semibold tabular-nums text-gray-400 dark:text-gray-500" aria-live="polite">
            {visible.length} of {SHAPES_LIBRARY.length} shapes
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {visible.map((shape) => {
              const isSelected = selectedId === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => add(shape)}
                  title={`Add ${shape.name} · ${shape.bn}`}
                  aria-label={`Add ${shape.name}`}
                  className={`flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-md border bg-white p-2 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] active:scale-[0.98] dark:bg-[#181A1F] ${
                    isSelected
                      ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/30'
                      : 'border-gray-200 hover:border-[#FF8A50] dark:border-[#26282E] dark:hover:border-[#FF8A50]'
                  }`}
                >
                  <ShapePreview
                    shape={shape}
                    color={currentColor}
                    style={style}
                    strokeWidth={strokeWidth}
                    opacity={opacityPct / 100}
                  />
                  <span className="block w-full truncate text-[11px] font-bold leading-tight text-gray-800 dark:text-gray-100">
                    {shape.name}
                  </span>
                  <span className="block w-full truncate text-[10px] leading-tight text-gray-400 dark:text-gray-500">
                    {shape.bn} · {shape.category}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
