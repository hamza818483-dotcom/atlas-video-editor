/**
 * sceneDraw — one canvas drawer for preview AND MP4 render.
 * Reads only StyleConfig (styleRegistry) + ResolvedScene (cutJson), so
 * a config-only new style renders everywhere with no code change.
 * Logical stage 720×1280; caller scales ctx for other sizes.
 */
import type { ResolvedScene, TimedCutWord } from './cutJson';
import type { StyleConfig, VideoMode } from './styleRegistry';

export interface Framing { mode: VideoMode; ringSize: number; zoom: number; offsetX: number; offsetY: number; ringX?: number; ringY?: number; frameShape?: 'circular' | 'rectangular' }

/** User-added text / picture / logo overlay (draggable in editor). */
export interface SceneOverlay {
  id: string;
  kind: 'text' | 'picture' | 'logo';
  text?: string;
  img?: HTMLImageElement | null;
  scope: 'scene' | 'whole';
  sceneId?: string;
  /** Centre position, 0..1 of stage. */
  x: number; y: number;
  size: number;
  color?: string;
  back?: string | null;
}
export interface DrawState {
  video: HTMLVideoElement | null;
  /** First-frame poster — Play charai preview black thakbe na. */
  poster?: HTMLImageElement | null;
  /** Source-timeline seconds. */
  time: number;
  duration: number;
  scene: ResolvedScene | null;
  style: StyleConfig;
  accent: string;
  framing: Framing;
  words: TimedCutWord[];
  showSubtitle: boolean;
  textScale: number;
  fontFamily?: string;
  bgOverride?: string;
  /** Output-timeline progress 0..1 for the thin progress bar. */
  progress: number;
  overlays?: SceneOverlay[];
  /** Voice-sync offset seconds applied to subtitle timing. */
  subtitleOffset?: number;
  /** Step-1 framing guide: still frame + tall yellow oval, image fixed. */
  framingGuide?: boolean;
}

export const STAGE_W = 720;
export const STAGE_H = 1280;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeBack = (v: number) => { const c = 1.70158; const x = clamp01(v) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Ring/box geometry: centre FIXED on screen, only diameter changes.
 *  Video image itself is drawn at fixed stage position (drawVideoFixed),
 *  so resizing the ring/box never moves or zooms the picture inside. */
export const RING_MIN = 10, RING_MAX = 60;
export const clampRingSize = (n: number) => Math.min(RING_MAX, Math.max(RING_MIN, n));
/** CutMaster ring: slider 10-60 proportional, tall oval (ry > rx).
 *  Centre movable (ringX/ringY 0..1); resizing keeps centre fixed. */
export function ringGeometry(ringSize: number, ringX = 0.5, ringY = 302 / STAGE_H) {
  const d = STAGE_W * 0.78 * (clampRingSize(ringSize) / RING_MAX);
  return { d, rx: d / 2, ry: (d / 2) * 1.25, cx: ringX * STAGE_W, cy: ringY * STAGE_H };
}
export function boxGeometry(mode: VideoMode, ringSize: number) {
  const { d } = ringGeometry(ringSize);
  if (mode === 'square-left') { const size = d * 0.75; return { x: 196 - size / 2, y: 310 - size / 2, w: size, h: size }; }
  const w = d * 0.9, h = w * (800 / 380);
  return { x: STAGE_W / 2 - w / 2, y: 456 - h / 2, w, h };
}

/** Face-safe default: ring boro (76), zoom kom (0.84), offset 0 —
 *  pura face (forehead/ears shoho) ring-er vitore thake, clip hoy na. */
export const FACE_SAFE_DEFAULT: Framing = { mode: 'ring', ringSize: 59, zoom: 0.84, offsetX: 0, offsetY: 0, ringX: 0.5, ringY: 302 / STAGE_H };

/** Face box (normalized cx/cy/w/h) theke framing: face ring-er
 *  centre-e, kintu zoom eto kom jate face box-er corner-o ring-er
 *  vitore thake (margin shoho). Offset clamp ±0.18 — ager
 *  0.22/-0.24 type extreme offset-e forehead/ears kete jeto. */
export function faceSafeFraming(
  face: { cx: number; cy: number; w: number; h: number },
  videoW: number, videoH: number, mode: VideoMode = 'ring',
): Framing {
  const ringSize = 59;
  const { d, cx, cy } = ringGeometry(ringSize);
  const vw = videoW || STAGE_W, vh = videoH || STAGE_H;
  const cover = Math.max(STAGE_W / vw, STAGE_H / vh);
  const dw0 = vw * cover, dh0 = vh * cover;
  const faceDiag = Math.hypot(Math.max(0.05, face.w) * dw0, Math.max(0.05, face.h) * dh0);
  const fitZoom = (d * 0.9) / Math.max(1, faceDiag);
  const zoom = Math.min(0.84, Math.max(0.55, fitZoom));
  const dw = dw0 * zoom, dh = dh0 * zoom;
  // Image fixed (offset 0): ring moves to the face, image never pans.
  const fx = ((STAGE_W - dw) / 2 + face.cx * dw) / STAGE_W;
  const fy = ((STAGE_H - dh) / 2 + face.cy * dh) / STAGE_H;
  return {
    mode, ringSize, zoom, offsetX: 0, offsetY: 0,
    ringX: Math.min(0.85, Math.max(0.15, fx)),
    ringY: Math.min(0.75, Math.max(0.12, fy)),
  };
}
/** Video at FIXED stage position: cover 720x1280, zoom/offset only.
 *  Ring/box is just a window over it — resize reveals more/less,
 *  picture does not jump, move or scale. */
type FrameSource = HTMLVideoElement | HTMLImageElement;
const srcW = (v: FrameSource) => (v as HTMLVideoElement).videoWidth || (v as HTMLImageElement).naturalWidth || 720;
const srcH = (v: FrameSource) => (v as HTMLVideoElement).videoHeight || (v as HTMLImageElement).naturalHeight || 1280;
function drawVideoFixed(ctx: CanvasRenderingContext2D, video: FrameSource, framing: Framing) {
  const vw = srcW(video), vh = srcH(video);
  const scale = Math.max(STAGE_W / vw, STAGE_H / vh) * framing.zoom;
  const dw = vw * scale, dh = vh * scale;
  const dx = (STAGE_W - dw) / 2 + framing.offsetX * STAGE_W;
  const dy = (STAGE_H - dh) / 2 + framing.offsetY * STAGE_H;
  ctx.drawImage(video, dx, dy, dw, dh);
}
function drawVideoCover(
  ctx: CanvasRenderingContext2D, video: FrameSource,
  x: number, y: number, w: number, h: number, framing: Framing,
) {
  const vw = srcW(video), vh = srcH(video);
  const scale = Math.max(w / vw, h / vh) * framing.zoom;
  const dw = vw * scale, dh = vh * scale;
  const dx = x + (w - dw) / 2 + framing.offsetX * w;
  const dy = y + (h - dh) / 2 + framing.offsetY * h;
  ctx.drawImage(video, dx, dy, dw, dh);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (ctx.measureText(next).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

/** Area where scene graphics live, per framing mode. */
function sceneArea(mode: VideoMode, ringSize: number) {
  if (mode === 'ring') return { x: 40, y: 512, w: STAGE_W - 80, h: 640 };
  if (mode === 'square-left') return { x: 392, y: 150, w: STAGE_W - 392 - 36, h: 820 };
  if (mode === 'mobile') return { x: 48, y: 880, w: STAGE_W - 96, h: 210 };
  return { x: 48, y: 640, w: STAGE_W - 96, h: 430 }; // full: lower stage over video
}

/** Exact marking crop: framing guide contain-fit-e video dekhay,
 *  tai ring/box-er stage coord eki contain transform diye source-e
 *  map hoy. Crop = ring bbox hubhu (fudge/shift nai), prottek
 *  scene-e eki crop. Exported for tests. */
export function guideTransform(vw:number,vh:number){const sc=Math.min(STAGE_W/vw,STAGE_H/vh);return{sc,dx:(STAGE_W-vw*sc)/2,dy:(STAGE_H-vh*sc)/2};}
export function markingCrop(framing:Framing,vw:number,vh:number){
  const {sc,dx,dy}=guideTransform(vw,vh);
  const g=ringGeometry(framing.ringSize,framing.ringX,framing.ringY);
  let cw=(g.rx*2)/sc, ch=(g.ry*2)/sc;
  if(cw>vw){ch*=vw/cw;cw=vw;} if(ch>vh){cw*=vh/ch;ch=vh;}
  const cx=(g.cx-dx)/sc, cy=(g.cy-dy)/sc;
  return{sx:Math.min(Math.max(0,cx-cw/2),Math.max(0,vw-cw)),sy:Math.min(Math.max(0,cy-ch/2),Math.max(0,vh-ch)),cw,ch,cx,cy};
}
function drawHeadCrop(ctx:CanvasRenderingContext2D,src:FrameSource,framing:Framing,x:number,y:number,w:number,h:number){
  const vw=srcW(src),vh=srcH(src);
  const c=markingCrop(framing,vw,vh);
  // destination aspect marking aspect-er sathe miliye centre-e boshao, stretch na
  const scale=Math.max(w/c.cw,h/c.ch), dw=c.cw*scale, dh=c.ch*scale;
  ctx.drawImage(src,c.sx,c.sy,c.cw,c.ch,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}

export function drawSceneFrame(ctx: CanvasRenderingContext2D, s: DrawState): void {
  const { style, accent } = s;
  const c = style.colors;
  const font = s.fontFamily || style.font.display;
  // Background gradient from config.
  const angle = ((style.gradient.angle - 90) * Math.PI) / 180;
  const gx = STAGE_W / 2 + Math.cos(angle) * STAGE_H / 2;
  const gy = STAGE_H / 2 + Math.sin(angle) * STAGE_H / 2;
  const grad = ctx.createLinearGradient(STAGE_W - gx, STAGE_H - gy, gx, gy);
  grad.addColorStop(0, s.bgOverride || style.gradient.from);
  if (style.gradient.via && !s.bgOverride) grad.addColorStop(0.55, style.gradient.via);
  grad.addColorStop(1, s.bgOverride || style.gradient.to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  const mode = (s.scene?.type === 'full' && !s.scene.payload?.position) ? 'full' : (s.scene?.layout || (s.scene?.type === 'full' ? 'full' : s.framing.mode));
  // Framing guide (step 1): still frame completely fixed, tall yellow
  // oval ring over it. Drag moves ring, slider resizes, image no zoom/pan.
  if (s.framingGuide) {
    const src: FrameSource | null = s.poster && s.poster.complete && s.poster.naturalWidth > 0 ? s.poster
      : (s.video && s.video.readyState >= 2 ? s.video : null);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    if (src) { const vw=srcW(src), vh=srcH(src); const sc=Math.min(STAGE_W/vw, STAGE_H/vh); const dw=vw*sc, dh=vh*sc; ctx.drawImage(src,(STAGE_W-dw)/2,(STAGE_H-dh)/2,dw,dh); }
    const g = ringGeometry(s.framing.ringSize, s.framing.ringX, s.framing.ringY);
    ctx.strokeStyle = '#FFD400'; ctx.lineWidth = 8;
    if (s.framing.frameShape === 'rectangular') { rr(ctx, g.cx - g.rx, g.cy - g.ry, g.rx * 2, g.ry * 2, 24); ctx.stroke(); }
    else { ctx.beginPath(); ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(g.cx, g.cy, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD400'; ctx.fill();
    return;
  }
  const sceneSpan = s.scene ? Math.max(0.3, s.scene.end - s.scene.start) : 1;
  // Screen change transition (CutMaster feel): first 300ms frame
  // scale 1.06->1 + fade, hard cut na. Full<->box morph feel ashe.
  const transP = s.scene ? easeOut(Math.min(1, Math.max(0, (s.time - s.scene.start) / 0.3))) : 1;
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * transP;
  const tScale = 1.06 - 0.06 * transP;
  ctx.translate(STAGE_W/2, STAGE_H/2); ctx.scale(tScale, tScale); ctx.translate(-STAGE_W/2, -STAGE_H/2);
  const sceneP = s.scene ? clamp01((s.time - s.scene.start) / sceneSpan) : 0;
  const effFraming = s.scene?.payload?.zoom
    ? { ...s.framing, zoom: s.framing.zoom * (1 + 0.16 * sceneP) }
    : s.framing;
  const ringSize = s.framing.ringSize;
  // Video layer per framing.
  const frameSrc: FrameSource | null = s.video && s.video.readyState >= 2 ? s.video : (s.poster && s.poster.complete && s.poster.naturalWidth > 0 ? s.poster : null);
  if (frameSrc) {
    if (mode === 'full') {
      // Full screen: full-bleed video, cream bg/circle/inset na
      drawVideoCover(ctx, frameSrc, 0, 0, STAGE_W, STAGE_H, { ...effFraming, zoom: 1, offsetX: 0, offsetY: 0 });
      const shade = ctx.createLinearGradient(0, STAGE_H * 0.42, 0, STAGE_H);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.66)');
      ctx.fillStyle = shade; ctx.fillRect(0, STAGE_H * 0.42, STAGE_W, STAGE_H * 0.58);
    } else if (mode === 'ring') {
      const isCircle = s.framing.frameShape !== 'rectangular' && (s.scene?.type === 'crowd' || s.scene?.type === 'network');
      if (isCircle) {
        const r = 132, ccx = STAGE_W / 2, ccy = 196;
        ctx.save();
        ctx.beginPath(); ctx.arc(ccx, ccy, r, 0, Math.PI * 2); ctx.clip();
        drawHeadCrop(ctx, frameSrc, s.framing, ccx - r, ccy - r, r * 2, r * 2);
        ctx.restore();
        ctx.beginPath(); ctx.arc(ccx, ccy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.stroke();
      } else {
        const bw = 380, bh = 475, bx = (STAGE_W - bw) / 2, by = 28;
        ctx.save(); rr(ctx, bx, by, bw, bh, 28); ctx.clip();
        drawHeadCrop(ctx, frameSrc, s.framing, bx, by, bw, bh);
        ctx.restore();
      }
    } else if (mode === 'square-left') {
      const b = boxGeometry('square-left', ringSize);
      ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, style.layout.radius); ctx.clip();
      drawVideoFixed(ctx, frameSrc, effFraming); ctx.restore();
      rr(ctx, b.x, b.y, b.w, b.h, style.layout.radius);
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.stroke();
    } else { // mobile frame
      const mb = boxGeometry('mobile', ringSize); const mw = mb.w, mh = mb.h, mx = mb.x, my = mb.y;
      ctx.fillStyle = '#0A0A0C'; rr(ctx, mx - 10, my - 10, mw + 20, mh + 20, 44); ctx.fill();
      ctx.save(); rr(ctx, mx, my, mw, mh, 36); ctx.clip();
      drawVideoFixed(ctx, frameSrc, effFraming); ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      rr(ctx, STAGE_W / 2 - 52, my + 14, 104, 8, 4); ctx.fill();
    }
  }

  const scene = s.scene;
  if (scene && !scene.hidden) {
    const area = scene.payload?.position === 'top'
      ? { x: 48, y: 70, w: STAGE_W - 96, h: 300 }
      : scene.payload?.position === 'middle'
        ? { x: 48, y: STAGE_H / 2 - 160, w: STAGE_W - 96, h: 360 }
        : sceneArea(mode, ringSize);
    const local = Math.max(0, s.time - scene.start);
    const span = Math.max(0.3, scene.end - scene.start);
    const p = clamp01(local / span);
    const enter = easeOut((local * 1000) / Math.max(1, style.animation.sceneMs));
    ctx.save();
    ctx.globalAlpha = style.animation.entrance === 'none' ? 1 : enter;
    if (style.animation.entrance === 'fade-rise') ctx.translate(0, (1 - enter) * 36);
    drawSceneContent(ctx, s, scene, area, p, local, font);
    ctx.restore();
  }

  ctx.restore();
  // Subtitle: full-width lower gradient scrim (never a tight box).
  if (s.showSubtitle && s.words.length) {
    const subT = s.time + (s.subtitleOffset || 0);
    let idx = s.words.findIndex((w) => subT >= w.start && subT < w.end + 0.06);
    if (idx < 0) { for (let i = s.words.length - 1; i >= 0; i--) { if (s.words[i].start <= subT + 0.3) { idx = i; break; } } if (idx < 0 && s.words.length) idx = 0; }
    // Double kotha na: scene lines-e thaka word subtitle-e abar na
    const lineWords = new Set((s.scene?.lines || []).flatMap((l) => l.words.map((w) => w.t)));
    if (idx >= 0 && lineWords.has(s.words[idx].word)) idx = -1;
    if (idx >= 0) {
      const from = Math.max(0, idx - 3);
      const slice = s.words.slice(from, Math.min(s.words.length, idx + 4)).filter((w) => !lineWords.has(w.word));
      const scrimH = 300;
      const scrim = ctx.createLinearGradient(0, STAGE_H - scrimH, 0, STAGE_H);
      scrim.addColorStop(0, 'rgba(0,0,0,0)');
      scrim.addColorStop(1, `rgba(0,0,0,${style.subtitle.scrimOpacity})`);
      ctx.fillStyle = scrim; ctx.fillRect(0, STAGE_H - scrimH, STAGE_W, scrimH);
      const size = 40 * style.subtitle.size * s.textScale;
      ctx.font = `${style.font.weight} ${size}px ${style.font.subtitle}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let widths = slice.map((w) => ctx.measureText(w.word).width + 16);
      let total = widths.reduce((a, b) => a + b, 0);
      const maxW = STAGE_W - 96;
      if (total > maxW) {
        const k = maxW / total;
        ctx.font = `${style.font.weight} ${size * k}px ${style.font.subtitle}`;
        widths = slice.map((w) => ctx.measureText(w.word).width + 16 * k);
        total = widths.reduce((a, b) => a + b, 0);
      }
      let x = STAGE_W / 2 - total / 2;
      slice.forEach((w, i) => {
        const current = from + i === idx;
        ctx.fillStyle = current ? style.subtitle.currentColor : (subT >= w.end ? '#FFFFFF' : 'rgba(255,255,255,0.55)');
        ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 10;
        ctx.fillText(w.word, x + widths[i] / 2, STAGE_H - 92);
        x += widths[i];
      });
      ctx.shadowBlur = 0;
    }
  }

  // User overlays: text / picture / logo (scene or whole video).
  for (const o of s.overlays || []) {
    if (o.scope === 'scene' && o.sceneId !== s.scene?.id) continue;
    const ox = o.x * STAGE_W, oy = o.y * STAGE_H;
    if (o.kind === 'text' && o.text) {
      const size = 44 * o.size * s.textScale;
      ctx.font = `${style.font.weight} ${size}px ${font}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(o.text).width;
      if (o.back) {
        ctx.fillStyle = o.back;
        rr(ctx, ox - w / 2 - 22, oy - size * 0.75, w + 44, size * 1.5, 16); ctx.fill();
      }
      ctx.fillStyle = o.color || '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = o.back ? 0 : 10;
      ctx.fillText(o.text, ox, oy);
      ctx.shadowBlur = 0;
    } else if (o.img && o.img.complete && o.img.naturalWidth > 0) {
      const w = (o.kind === 'logo' ? 120 : 300) * o.size;
      const h = w * (o.img.naturalHeight / o.img.naturalWidth);
      ctx.drawImage(o.img, ox - w / 2, oy - h / 2, w, h);
    }
  }

  // Thin progress bar.
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, STAGE_H - 6, STAGE_W, 6);
  ctx.fillStyle = accent; ctx.fillRect(0, STAGE_H - 6, STAGE_W * clamp01(s.progress), 6);
}

function drawLines(
  ctx: CanvasRenderingContext2D, s: DrawState, scene: ResolvedScene,
  area: { x: number; y: number; w: number; h: number }, local: number, font: string,
  yOffset = 0,
) {
  const { style, accent } = s;
  const lines: import('./cutJson').CutLine[] = scene.lines.length ? scene.lines
    : scene.transcript ? [{ words: scene.transcript.split(/\s+/).slice(0, 4).map((t) => ({ t })) }] : [];
  if (!lines.length) return;
  const base = (scene.type === 'full' ? 52 : 62) * style.font.heroScale * s.textScale * (scene.textScale || 1);
  let y = area.y + yOffset + base * 0.7;
  const align = scene.type === 'full' && !scene.payload?.position ? 'left' : style.layout.textAlign;
  lines.forEach((line, li) => {
    const stagger = style.animation.entrance === 'word-stagger' ? li * 0.12 : 0;
    const e = easeBack((local - stagger) / 0.32);
    if (e <= 0) { y += base * 1.28; return; }
    const sizes = line.words.map((w) => base * (w.x ? 1.45 : w.k ? 1.22 : 0.92));
    const widths = line.words.map((w, i) => {
      ctx.font = `${style.font.weight} ${sizes[i]}px ${font}`;
      return ctx.measureText(w.t).width + 18;
    });
    const total = widths.reduce((a, b) => a + b, 0);
    const fit = Math.min(1, area.w / Math.max(1, total));
    let x = align === 'left' ? area.x : area.x + (area.w - total * fit) / 2;
    ctx.textBaseline = 'middle';
    line.words.forEach((w, i) => {
      const size = sizes[i] * fit * (style.animation.wordPop ? 0.7 + 0.3 * e : 1);
      ctx.font = `${style.font.weight} ${size}px ${font}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = w.x ? accent : (scene.type === 'full' || scene.layout === 'full' ? '#FFFFFF' : style.colors.fg);
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = style.variant === 'minimal' ? 0 : 12;
      ctx.fillText(w.t, x + (widths[i] * fit) / 2, y);
      x += widths[i] * fit;
    });
    ctx.shadowBlur = 0;
    y += base * 1.28;
  });
}

function card(ctx: CanvasRenderingContext2D, s: DrawState, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = s.style.colors.surface;
  rr(ctx, x, y, w, h, s.style.layout.radius); ctx.fill();
  ctx.strokeStyle = s.style.colors.border; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawSceneContent(
  ctx: CanvasRenderingContext2D, s: DrawState, scene: ResolvedScene,
  area: { x: number; y: number; w: number; h: number }, p: number, local: number, font: string,
) {
  const { style, accent } = s;
  const c = style.colors;
  const pay = scene.payload;
  const cx = area.x + area.w / 2;
  ctx.textBaseline = 'middle';

  switch (scene.type) {
    case 'full': {
      if (scene.payload?.position === 'top' || scene.payload?.position === 'middle') {
        drawLines(ctx, s, scene, area, local, font, 0);
      } else {
        drawLines(ctx, s, scene, { x: 40, y: STAGE_H - 430, w: STAGE_W - 80, h: 260 }, local, font, 0);
      }
      break;
    }
    case 'chat': {
      if (pay.voice) {
        const bw = area.w * 0.82, bh = 118, bx = area.x, by = area.y + 30;
        ctx.fillStyle = c.surface; rr(ctx, bx, by, bw, bh, 28); ctx.fill();
        ctx.strokeStyle = c.border; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(bx + 58, by + bh / 2, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(bx + 48, by + bh / 2 - 16); ctx.lineTo(bx + 76, by + bh / 2); ctx.lineTo(bx + 48, by + bh / 2 + 16);
        ctx.closePath(); ctx.fill();
        for (let i = 0; i < 22; i++) {
          const played = i / 22 < p;
          const h = 14 + Math.abs(Math.sin(i * 1.7)) * 44;
          ctx.fillStyle = played ? accent : c.muted;
          rr(ctx, bx + 116 + i * ((bw - 150) / 22), by + bh / 2 - h / 2, 7, h, 3); ctx.fill();
        }
        drawLines(ctx, s, scene, area, local, font, 190);
        break;
      }
      const msgs = (pay.messages && pay.messages.length ? pay.messages
        : [{ text: scene.transcript || '...', side: 'left' as const }]).slice(0, 4);
      let y = area.y + 10;
      msgs.forEach((m, i) => {
        const appear = i === 0 ? 1 : easeOut((p * msgs.length - i) * 1.6 + 0.2);
        if (appear <= 0) return;
        ctx.font = `600 ${36 * s.textScale}px ${font}`;
        const lines = wrapLines(ctx, m.text, area.w * 0.68);
        const bw = Math.min(area.w * 0.78, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 44);
        const bh = lines.length * 48 + 36;
        const right = m.side ? m.side === 'right' : i % 2 === 1; // reply right align
        const bx = right ? area.x + area.w - bw : area.x;
        ctx.save(); ctx.globalAlpha *= appear; ctx.translate(0, (1 - appear) * 18);
        ctx.fillStyle = right ? accent : c.surface;
        rr(ctx, bx, y, bw, bh, 22); ctx.fill();
        ctx.fillStyle = right ? style.colors.onAccent : c.fg;
        ctx.textAlign = 'left';
        lines.forEach((l, li) => ctx.fillText(l, bx + 22, y + 42 + li * 48));
        ctx.restore();
        y += bh + 24;
      });
      if (p < 0.85) { // typing dots
        ctx.fillStyle = c.muted;
        for (let i = 0; i < 3; i++) {
          const bob = Math.sin(local * 7 + i * 1.1) * 4;
          ctx.beginPath(); ctx.arc(area.x + 26 + i * 26, y + 16 + bob, 7, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'counter': {
      const to = typeof pay.to === 'number' ? pay.to : 0;
      const from = typeof pay.from === 'number' ? pay.from : 0;
      const hitN = typeof pay.hit === 'string' ? Number((pay.hit.match(/w(\d+)/) || [])[1]) : NaN;
      const hitW = Number.isFinite(hitN) ? s.words.find((w) => w.n === hitN) : undefined;
      const countSpan = hitW ? Math.max(0.3, hitW.start - scene.start) : Math.max(0.3, (scene.end - scene.start) * 0.7);
      const value = from + (to - from) * easeOut(Math.min(1, local / countSpan));
      const shown = Number.isInteger(to) ? String(Math.round(value)) : value.toFixed(1);
      drawLines(ctx, s, scene, area, local, font, 0);
      ctx.font = `${style.font.weight} ${196 * s.textScale}px ${font}`;
      ctx.textAlign = 'center'; ctx.fillStyle = accent;
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16;
      ctx.fillText(shown + (pay.suffix || ''), cx, area.y + 410);
      ctx.shadowBlur = 0;
      break;
    }
    case 'chart': {
      const bars = (pay.bars && pay.bars.length ? pay.bars
        : [{ label: 'আগে', value: pay.direction === 'down' ? 85 : 30 }, { label: 'এখন', value: pay.direction === 'down' ? 30 : 90 }]).slice(0, 5);
      drawLines(ctx, s, scene, area, local, font, 0);
      const chartY = area.y + 230, chartH = Math.min(360, area.h - 300);
      const bw = Math.min(110, (area.w - 40) / bars.length - 26);
      const maxV = Math.max(...bars.map((b) => b.value), 1);
      bars.forEach((b, i) => {
        const grow = easeOut(p * 1.8 - i * 0.18);
        const bh = (b.value / maxV) * chartH * grow;
        const bx = area.x + 20 + i * ((area.w - 40) / bars.length) + ((area.w - 40) / bars.length - bw) / 2;
        ctx.fillStyle = i === bars.length - 1 ? accent : c.muted;
        rr(ctx, bx, chartY + chartH - bh, bw, Math.max(6, bh), 12); ctx.fill();
        ctx.font = `600 ${26 * s.textScale}px ${font}`; ctx.textAlign = 'center'; ctx.fillStyle = c.fg;
        ctx.fillText(b.label, bx + bw / 2, chartY + chartH + 30);
        ctx.fillText(String(b.value), bx + bw / 2, chartY + chartH - bh - 26);
      });
      break;
    }
    case 'toggle': {
      drawLines(ctx, s, scene, area, local, font, 0);
      const on = p > 0.45;
      const tw = 300, th = 148, tx = cx - tw / 2, ty = area.y + 300;
      ctx.fillStyle = on ? accent : c.surface;
      rr(ctx, tx, ty, tw, th, th / 2); ctx.fill();
      ctx.strokeStyle = c.border; ctx.lineWidth = 2; ctx.stroke();
      const knobX = tx + th / 2 + easeOut((p - 0.4) * 4) * (tw - th);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(Math.min(tx + tw - th / 2, knobX), ty + th / 2, th / 2 - 12, 0, Math.PI * 2); ctx.fill();
      ctx.font = `${style.font.weight} ${40 * s.textScale}px ${font}`; ctx.textAlign = 'center';
      ctx.fillStyle = on ? accent : c.muted;
      ctx.fillText(on ? (pay.on || 'চালু') : (pay.off || 'বন্ধ'), cx, ty + th + 56);
      break;
    }
    case 'steps': {
      const lineLabels = scene.lines.map((l) => l.words.map((w) => w.t).join(' ')).filter(Boolean);
      const count = Math.min(5, Math.max(2, pay.count || lineLabels.length || 3));
      const words = scene.transcript.split(/\s+/).filter(Boolean);
      const per = Math.max(1, Math.ceil(words.length / count));
      let y = area.y + 16;
      for (let i = 0; i < count; i++) {
        const appear = easeBack(p * count * 1.25 - i);
        if (appear <= 0) break;
        const label = lineLabels[i] || words.slice(i * per, (i + 1) * per).join(' ') || `ধাপ ${i + 1}`;
        ctx.save(); ctx.globalAlpha *= Math.min(1, appear);
        const cardH = Math.min(150, (area.h - 20) / count - 18); card(ctx, s, area.x, y, area.w, cardH);
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(area.x + 52, y + cardH / 2, 32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = style.colors.onAccent;
        ctx.font = `${style.font.weight} 34px ${font}`; ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), area.x + 52, y + cardH / 2 + 2);
        ctx.fillStyle = c.fg; ctx.textAlign = 'left';
        ctx.font = `600 ${30 * s.textScale}px ${font}`;
        const labelLines = wrapLines(ctx, label, area.w - 130);
        ctx.fillText(labelLines[0] || label, area.x + 104, y + cardH / 2 + 2);
        ctx.restore();
        y += cardH + 18;
      }
      break;
    }
    case 'network': {
      const nodes = (pay.nodes && pay.nodes.length ? pay.nodes
        : scene.transcript.split(/\s+/).filter((w) => w.length > 3).slice(0, 4).map((label) => ({ icon: 'star', label }))).slice(0, 6);
      drawLines(ctx, s, scene, area, local, font, 0);
      const cy = area.y + 430, radius = Math.min(225, area.w / 2 - 72);
      const pts = nodes.map((_, i) => {
        const a = (i / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
        return { x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius * 0.72 };
      });
      ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.globalAlpha *= 0.65;
      pts.forEach((pt) => { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(pt.x, pt.y); ctx.stroke(); });
      ctx.globalAlpha /= 0.65;
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
      nodes.forEach((node, i) => {
        const appear = easeBack(p * nodes.length * 1.3 - i);
        if (appear <= 0) return;
        ctx.save(); ctx.globalAlpha *= Math.min(1, appear);
        ctx.fillStyle = c.surface;
        ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 58, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = c.fg; ctx.textAlign = 'center';
        ctx.font = `600 ${24 * s.textScale}px ${font}`;
        wrapLines(ctx, node.label, 130).slice(0, 2).forEach((l, li) => ctx.fillText(l, pts[i].x, pts[i].y + 82 + li * 28));
        ctx.restore();
      });
      break;
    }
    case 'checks': {
      const rows = (pay.rows && pay.rows.length ? pay.rows
        : [{ text: scene.transcript || 'সঠিক উত্তর', ok: true }]).slice(0, 5);
      let y = area.y + 16;
      rows.forEach((row, i) => {
        const appear = easeOut(p * rows.length * 1.4 - i);
        if (appear <= 0) return;
        ctx.save(); ctx.globalAlpha *= appear; ctx.translate((1 - appear) * -30, 0);
        const cardH = Math.min(170, (area.h - 20) / rows.length - 18); card(ctx, s, area.x, y, area.w, cardH);
        ctx.fillStyle = row.ok ? c.correct : c.wrong;
        ctx.beginPath(); ctx.arc(area.x + 52, y + cardH / 2, 31, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath();
        if (row.ok) { ctx.moveTo(area.x + 38, y + 44); ctx.lineTo(area.x + 48, y + 56); ctx.lineTo(area.x + 68, y + 32); }
        else { ctx.moveTo(area.x + 40, y + 32); ctx.lineTo(area.x + 64, y + 56); ctx.moveTo(area.x + 64, y + 32); ctx.lineTo(area.x + 40, y + 56); }
        ctx.stroke();
        ctx.fillStyle = c.fg; ctx.textAlign = 'left';
        ctx.font = `600 ${30 * s.textScale}px ${font}`;
        wrapLines(ctx, row.text.replace(/\n/g, ' '), area.w - 130).slice(0, 2).forEach((l, li) => ctx.fillText(l, area.x + 104, y + cardH / 2 + (li - 0.5) * 38 + 2));
        ctx.restore();
        y += cardH + 18;
      });
      break;
    }
    case 'crowd': {
      drawLines(ctx, s, scene, area, local, font, 0);
      const vanish = pay.crowd === 'vanish';
      const cols = 7, rowsN = 5;
      for (let r = 0; r < rowsN; r++) {
        for (let col = 0; col < cols; col++) {
          const i = r * cols + col;
          const gone = vanish && p > 0.35 + (i % 7) * 0.07;
          if (gone) continue;
          const x = area.x + 40 + col * ((area.w - 80) / (cols - 1));
          const wave = Math.sin(local * 5 + col * 0.8 + r) * 12;
          const y = area.y + 300 + r * 72 + wave;
          ctx.fillStyle = i % 5 === 0 ? accent : c.muted;
          ctx.beginPath(); ctx.arc(x, y - 16, 15, 0, Math.PI * 2); ctx.fill();
          rr(ctx, x - 18, y + 2, 36, 30, 12); ctx.fill();
        }
      }
      break;
    }
    case 'compose': {
      drawLines(ctx, s, scene, area, local, font, 0);
      const full = pay.text || scene.transcript || '';
      const chars = Math.floor(full.length * clamp01(p * 1.6));
      const typed = full.slice(0, chars);
      const sent = p > 0.78;
      const by = area.y + 330;
      card(ctx, s, area.x, by, area.w, 150);
      ctx.fillStyle = c.fg; ctx.textAlign = 'left';
      ctx.font = `600 ${30 * s.textScale}px ${font}`;
      const lines = wrapLines(ctx, typed + (sent ? '' : '|'), area.w - 150);
      lines.slice(0, 2).forEach((l, li) => ctx.fillText(l, area.x + 26, by + 38 + li * 38));
      ctx.fillStyle = sent ? c.correct : accent;
      ctx.beginPath(); ctx.arc(area.x + area.w - 56, by + 55, 36, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(area.x + area.w - 70, by + 55);
      ctx.lineTo(area.x + area.w - 42, by + 40);
      ctx.lineTo(area.x + area.w - 50, by + 72);
      ctx.closePath(); ctx.fill();
      if (sent) {
        ctx.fillStyle = c.correct; ctx.textAlign = 'center';
        ctx.font = `700 ${30 * s.textScale}px ${font}`;
        ctx.fillText(pay.send || 'পাঠানো হয়েছে', cx, by + 160);
      }
      break;
    }
    default:
      drawLines(ctx, s, scene, area, local, font, 0);
  }
}
