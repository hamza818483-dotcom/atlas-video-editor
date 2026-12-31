/**
 * sceneDraw — one canvas drawer for preview AND MP4 render.
 * Reads only StyleConfig (styleRegistry) + ResolvedScene (cutJson), so
 * a config-only new style renders everywhere with no code change.
 * Logical stage 720×1280; caller scales ctx for other sizes.
 */
import type { ResolvedScene, TimedCutWord } from './cutJson';
import type { StyleConfig, VideoMode } from './styleRegistry';
import { drawAi } from './aiAssets.ts';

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
  hidden?: boolean;
}
export interface DrawState {
  video: HTMLVideoElement | null;
  /** First-frame poster — Play charai preview black thakbe na. */
  poster?: HTMLImageElement | null;
  /** Source-timeline seconds. */
  time: number;
  duration: number;
  scene: ResolvedScene | null;
  /** Previous scene — video box morphs from its rect, hard cut na. */
  prevScene?: ResolvedScene | null;
  style: StyleConfig;
  accent: string;
  framing: Framing;
  words: TimedCutWord[];
  showSubtitle: boolean;
  /** Class Shorts: uporer box-e topic name. */
  topic?: string;
  /** Class Shorts changeable: upore/nicher box colour + font colour.
   *  Khali thakle example default (banner palette vary, sada/yellow). */
  classTheme?: {
    topColor?: string; bottomColor?: string;
    topicColor?: string; keywordColor?: string;
    subColor?: string; subHighlightColor?: string;
  };
  textScale: number;
  fontFamily?: string;
  /** Headline alada display font hote pare; baki sob ek family. */
  headlineFont?: string;
  /** Real ATLAS logo asset (transparent) — andaji drawn logo na. */
  logoImg?: HTMLImageElement | null;
  logoIconImg?: HTMLImageElement | null;
  bgOverride?: string;
  /** Output-timeline progress 0..1 for the thin progress bar. */
  progress: number;
  overlays?: SceneOverlay[];
  /** Voice-sync offset seconds applied to subtitle timing. */
  subtitleOffset?: number;
  /** Step-1 framing guide: still frame + tall yellow oval, image fixed. */
  framingGuide?: boolean;
  /** Playback cholche kina — pause/end/seek-e flash effect atke thakbe na. */
  playing?: boolean;
  /** Rapid-fire counter pill-er jonno mot scene. */
  sceneTotal?: number;
}

export const STAGE_W = 720;
export const STAGE_H = 1280;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Smooth easing set (CutMaster feel): quint out = soft landing,
 *  inOut = box morph, soft back = gentle pop, jhatka na. */
export const easeOutQuint = (v: number) => 1 - Math.pow(1 - clamp01(v), 5);
export const easeInOutCubic = (v: number) => { const x = clamp01(v); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** Smootherstep: du-prantei velocity 0 — box morph jhatka chara shuru/shesh. */
export const easeInOutSmoother = (v: number) => { const x = clamp01(v); return x * x * x * (x * (x * 6 - 15) + 10); };
export const MORPH_SEC = 0.55;
export const easeOutBackSoft = (v: number) => { const c = 1.2; const x = clamp01(v) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const easeOut = easeOutQuint;
const easeBack = easeOutBackSoft;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function lerpColor(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  if (pa.some(Number.isNaN) || pb.some(Number.isNaN)) return t < 0.5 ? a : b;
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], clamp01(t)))).join(',')})`;
}
/** Word reveal start: spoken word timing thakle shei muhurte,
 *  na thakle 90ms stagger. Scene shesh-er agei shob reveal. */
export function wordRevealStart(index: number, spokenAt: number | null, sceneSpan: number): number {
  const stagger = index * 0.09;
  const at = spokenAt != null && Number.isFinite(spokenAt) ? Math.max(0, spokenAt) : stagger;
  return Math.min(at, Math.max(0, sceneSpan - 0.4));
}
/** Word order age-pore ultabe na: reveal start sobsomoy barte thakbe. */
export function monotonicReveal(starts: number[]): number[] {
  let last = 0;
  return starts.map((v) => { last = Math.max(last, v); return last; });
}

/** Font color bg-er sathe match: halka bg-te dark font, dark bg-te
 *  light font — lekha bg-te hariye jabe na (Studio mismatch fix). */
export function colorLuminance(color: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec((color || '').trim());
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export const isLightColor = (color: string) => colorLuminance(color) > 0.42;
export function contrastTextColor(bg: string, preferred?: string): string {
  if (preferred && Math.abs(colorLuminance(preferred) - colorLuminance(bg)) > 0.32) return preferred;
  return isLightColor(bg) ? '#17181C' : '#FFFFFF';
}
/** Accent halka bg-te halka hole dark kore pora jay emon koro. */
export function readableAccent(accent: string, bg: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(accent)) return accent;
  if (Math.abs(colorLuminance(accent) - colorLuminance(bg)) > 0.28) return accent;
  const k = isLightColor(bg) ? 0.52 : 1.55;
  const ch = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(accent.slice(i, i + 2), 16) * k)));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}
/** Balance: lekha upore + screen niche hole majhe bishal faka na —
 *  content area ar video mile frame-er majhe balanced group. */
export function balancedContentArea(scene: ResolvedScene) {
  if (scene.payload?.position === 'top') return { x: 48, y: 64, w: STAGE_W - 96, h: 252 };
  // Middle band video box-er niche, chin/mukh dhake na
  return { x: 48, y: 566, w: STAGE_W - 96, h: 330 };
}

/** Hex colour halka/garo (banner gradient-er ditiyo pranto). */
export function shadeHex(color: string, k: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const ch = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * k)));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}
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
  // Age ringSize=10 (min slider) e d prothek proportional-e 0-er
  // kache namto — video eto choto je dekhai jeto na. Ekhon minimum
  // ek-ta usable floor (STAGE_W-er 32%) e clamp kora, "beshi choto"
  // r hobe na.
  const minD = STAGE_W * 0.32;
  const scaledD = STAGE_W * 0.78 * (clampRingSize(ringSize) / RING_MAX);
  const d = Math.max(minD, scaledD);
  return { d, rx: d / 2, ry: (d / 2) * 1.25, cx: ringX * STAGE_W, cy: ringY * STAGE_H };
}
export function boxGeometry(mode: VideoMode, ringSize: number) {
  const { d } = ringGeometry(ringSize);
  const rs = clampRingSize(ringSize);
  // Main screen beshi choto hobe na (user screenshot 2026-12-31:
  // Reels phone frame ~179px wide, majhe bishal faka). Prottek
  // layout-e usable floor, ringSize barle aro boro.
  if (mode === 'square-left') { const w = Math.min(372, Math.max(340, 340 + (rs - 33) * 1.2)); const h = w * 1.62; return { x: 28, y: 600 - h / 2, w, h }; } // screen pashe (bame) boro, lekha dane
  if (mode === 'mobile') { const w = Math.min(440, Math.max(392, 392 + (rs - 33) * 1.5)), h = w * 1.78; return { x: STAGE_W / 2 - w / 2, y: 64, w, h }; } // Reels phone frame screen-er bhalo ongsho (default 392x698)
  const w = Math.max(372, d * 0.9), h = w * (800 / 380);
  return { x: STAGE_W / 2 - w / 2, y: 456 - h / 2, w, h };
}

/** Face-safe default: ring 33 (CutMaster default), zoom kom (0.84), offset 0 —
 *  pura face (forehead/ears shoho) ring-er vitore thake, clip hoy na. */
export const FACE_SAFE_DEFAULT: Framing = { mode: 'ring', ringSize: 33, zoom: 0.84, offsetX: 0, offsetY: 0, ringX: 0.5, ringY: 302 / STAGE_H };

/** Face box (normalized cx/cy/w/h) theke framing: face ring-er
 *  centre-e, kintu zoom eto kom jate face box-er corner-o ring-er
 *  vitore thake (margin shoho). Offset clamp ±0.18 — ager
 *  0.22/-0.24 type extreme offset-e forehead/ears kete jeto. */
export function faceSafeFraming(
  face: { cx: number; cy: number; w: number; h: number },
  videoW: number, videoH: number, mode: VideoMode = 'ring',
): Framing {
  const ringSize = 33; // CutMaster default ring size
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
/** Full-screen cover offset: frame marking-er centre screen-er
 *  upper-centre-e thake, tai full scene-eo marking kaj kore.
 *  Offset clamp — video-r baire khali jayga ashe na. */
export function fullCoverOffset(framing: Framing, vw: number, vh: number, w = STAGE_W, h = STAGE_H, zoom = 1) {
  const scale = Math.max(w / vw, h / vh) * zoom;
  const dw = vw * scale, dh = vh * scale;
  const c = markingCrop(framing, vw, vh);
  const clampAxis = (want: number, size: number, box: number) =>
    size <= box ? (box - size) / 2 : Math.min(0, Math.max(box - size, want));
  return {
    dw, dh,
    dx: clampAxis(w * 0.5 - (c.cx / vw) * dw, dw, w),
    dy: clampAxis(h * 0.34 - (c.cy / vh) * dh, dh, h),
  };
}
function drawVideoCover(
  ctx: CanvasRenderingContext2D, video: FrameSource,
  x: number, y: number, w: number, h: number, framing: Framing,
) {
  const vw = srcW(video), vh = srcH(video);
  const o = fullCoverOffset(framing, vw, vh, w, h, framing.zoom);
  ctx.drawImage(video, x + o.dx + framing.offsetX * w, y + o.dy + framing.offsetY * h, o.dw, o.dh);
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
export function sceneArea(mode: VideoMode, ringSize: number, scene?: ResolvedScene | null) {
  // Screen choto hole khali jaygay lekha/font: video rect-er thik
  // niche theke area shuru, niche porjonto — majhe faka gap na.
  if (mode === 'ring') {
    const { d } = ringGeometry(ringSize);
    const circular = scene && (scene.type === 'crowd' || scene.type === 'network');
    const videoBottom = circular
      ? 44 + Math.round(Math.min(360, Math.max(308, d * 0.62)))
      : 36 + Math.round(Math.min(472, Math.max(372, d * 0.7246)) * 1.18);
    const y = videoBottom + 28;
    // Content zone subtitle line-er upore sesh — overlap na
    return { x: 40, y, w: STAGE_W - 80, h: NORMAL_SUBTITLE_Y - 56 - y };
  }
  if (mode === 'square-left') { const b = boxGeometry('square-left', ringSize); const x = b.x + b.w + 24; return { x, y: 300, w: STAGE_W - x - 28, h: 600 }; }
  if (mode === 'mobile') {
    const b = boxGeometry('mobile', ringSize);
    const y = b.y + b.h + 28;
    return { x: 56, y, w: STAGE_W - 112, h: NORMAL_SUBTITLE_Y - 56 - y };
  }
  // Kalo box choto: lomba kom, pasheo kom, mukher upore na.
  return { x: 56, y: Math.round(STAGE_H * 0.66), w: STAGE_W - 112, h: Math.round(STAGE_H * 0.28) };
}

/** Overlay box content onujayi: joto tuku lage toto tuku lomba,
 *  boro kalo box-e khali jayga na. Niche anchor, mukh khola. */
export function overlayArea(scene: ResolvedScene) {
  const linesH = Math.max(1, scene.lines.length) * 86;
  const pay = scene.payload || {};
  let h = linesH + 40, w = STAGE_W - 112;
  switch (scene.type) {
    case 'chat': h = pay.voice ? linesH + 190 : Math.min(4, Math.max(1, pay.messages?.length || 1)) * 118 + 28; break;
    case 'counter': h = linesH + 196; w = STAGE_W - 200; break;
    case 'chart': h = linesH + 258; w = STAGE_W - 160; break;
    case 'toggle': h = linesH + 228; w = STAGE_W - 200; break;
    case 'steps': { const n = Math.min(5, Math.max(2, pay.count || scene.lines.length || 3)); h = n * 104 + (n - 1) * 14 + 16; break; }
    case 'checks': { const n = Math.min(5, Math.max(1, pay.rows?.length || 1)); h = n * 104 + (n - 1) * 14 + 16; break; }
    // Card content-fit: boro faka glass card na (user 2026-12-31).
    case 'network': h = linesH + 350; w = STAGE_W - 140; break;
    case 'crowd': h = linesH + 330; w = STAGE_W - 140; break;
    case 'compose': h = linesH + 196; w = STAGE_W - 160; break;
  }
  h = Math.min(520, Math.max(205, h));
  const bottom = NORMAL_SUBTITLE_Y - 64; // subtitle line-er upore, overlap na
  return { x: (STAGE_W - w) / 2, y: bottom - h, w, h };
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
function drawHeadCrop(ctx:CanvasRenderingContext2D,src:FrameSource,framing:Framing,x:number,y:number,w:number,h:number,zoom=1){
  const vw=srcW(src),vh=srcH(src);
  const c0=markingCrop(framing,vw,vh);
  let cw=c0.cw/zoom, ch=c0.ch/zoom;
  // Dest aspect-e crop expand (marking pura vitore, face kata na,
  // stretch na): circle/square dest-e pashe context ashe.
  const target=w/h;
  if(cw/ch<target) cw=ch*target; else ch=cw/target;
  if(cw>vw){cw=vw;ch=cw/target;} if(ch>vh){ch=vh;cw=ch*target;}
  const sx=Math.min(Math.max(0,c0.cx-cw/2),Math.max(0,vw-cw));
  const sy=Math.min(Math.max(0,c0.cy-ch/2),Math.max(0,vh-ch));
  ctx.drawImage(src,sx,sy,cw,ch,x,y,w,h);
}

/** Video box rect per mode/scene — morph transition ei rect dhore hoy. */
export function videoRect(mode: VideoMode, scene: ResolvedScene | null, framing: Framing) {
  if (mode === 'full') return { x: 0, y: 0, w: STAGE_W, h: STAGE_H, r: 0 };
  if (mode === 'ring') {
    // Frame (circular/rectangular) onujayi video choto-boro:
    // ringSize 59 = 400x500 (ager moto), komale choto, barale boro.
    const { d } = ringGeometry(framing.ringSize, framing.ringX, framing.ringY);
    if (framing.frameShape !== 'rectangular' && (scene?.type === 'crowd' || scene?.type === 'network')) {
      const dia = Math.round(Math.min(360, Math.max(308, d * 0.62)));
      return { x: STAGE_W / 2 - dia / 2, y: 44, w: dia, h: dia, r: dia / 2 };
    }
    // Main screen floor 372 wide — default ring 33-teo beshi choto na
    const w = Math.round(Math.min(472, Math.max(372, d * 0.7246))), h = Math.round(w * 1.18);
    // Kotha upore (position top): screen tar thik niche, balanced group
    if (scene?.payload?.position === 'top') {
      const sw = Math.round(w * 0.9), sh = Math.round(h * 0.9);
      return { x: (STAGE_W - sw) / 2, y: 348, w: sw, h: sh, r: 28 };
    }
    return { x: (STAGE_W - w) / 2, y: 36, w, h, r: framing.frameShape === 'rectangular' ? 28 : Math.min(64, w * 0.16) };
  }
  const b = boxGeometry(mode, framing.ringSize);
  return { x: b.x, y: b.y, w: b.w, h: b.h, r: mode === 'mobile' ? 36 : 18 };
}
/** User rule 2026-12-31: main screen ALWAYS choto hobe na — default
 *  boro/full. Shudhu kothar sathe relevant animation dekhate jayga
 *  lagle tokhon specially choto, animation sesh hole abar boro.
 *  Frequency moderate: porpor choto na, beshir bhag scene full. */
export function sceneNeedsSmallScreen(scene: ResolvedScene | null): boolean {
  if (!scene) return false;
  // Relevant animation portion (chat/counter/chart/steps/checks/
  // network/crowd/compose/toggle) ba text band — jayga lage.
  return scene.type !== 'full' || !!scene.payload?.position;
}
export function assignModerateLayouts<T extends ResolvedScene>(scenes: T[], offset = 0): T[] {
  let lastSmall = -10;
  let relevantSeen = 0;
  return scenes.map((sc, i) => {
    // User Animation tab / JSON-e explicit layout nile hubuhu thakbe
    if (sc.layoutName && sc.layoutName !== 'full-screen') return sc;
    const relevant = sceneNeedsSmallScreen(sc);
    if (relevant) relevantSeen++;
    const bigAnim = sc.type === 'network' || sc.type === 'crowd';
    const small = relevant && i > 0 && i - lastSmall >= 3
      && (bigAnim || (relevantSeen + offset) % 2 === 0);
    if (small) { lastSmall = i; return { ...sc, layout: 'ring' as const, layoutName: undefined }; }
    return { ...sc, layout: 'full' as const, layoutName: undefined };
  });
}
export function sceneVideoMode(scene: ResolvedScene | null, framing: Framing): VideoMode {
  if (!scene) return framing.mode;
  // Explicit Animation layout (reels mobile / side square-left) full
  // type holeo jitbe — age full override kore phone frame asto na.
  if (scene.layoutName && scene.layoutName !== 'full-screen'
    && scene.layout && scene.layout !== 'full') return scene.layout;
  // Auto choto shudhu relevant animation-e; full scene-e screen boro
  if (scene.layout === 'ring' && sceneNeedsSmallScreen(scene)) return 'ring';
  return 'full';
}
const modeOf = sceneVideoMode;

/* ---------- Class Shorts asol format (user confirm 2026-12-31) ----------
 * Example: dec30_reel1.mp4 frame miliye — UPORE solid colour banner
 * (bame ATLAS logo, majhe boro Topic headline 2 line, keyword yellow,
 * red underline), MAJHIKHANE class video pura width, NICHE solid dark
 * strip-e kotha onujayi subtitle (sada, current word yellow), majhe
 * majhe "মনে রাখো"/"গুরুত্বপূর্ণ!" badge pill. Blur bg + box na. */
/** Section ratio example mepe (1080x1080: banner 0-215 ~20%,
 *  video 215-825 ~56.5%, strip 825-1080 ~23.5%) — 9:16-teo eki. */
export const CLASS_BANNER_H = Math.round(STAGE_H * 0.20); // 256
export const CLASS_VIDEO_H = Math.round(STAGE_H * 0.565); // 723
export const CLASS_STRIP_Y = CLASS_BANNER_H + CLASS_VIDEO_H; // 979
export const CLASS_TOPIC_Y = 64;
export const CLASS_SUBTITLE_Y = STAGE_H - 76; // subtitle nijer line-e, strip-er niche
/** Animation portion-er reserved zone (strip-er uporer ongsho) —
 *  subtitle zone theke alada, overlap hobe na. */
export const CLASS_ANIM_Y = CLASS_STRIP_Y + 14;
export const CLASS_ANIM_H = 150;
export const NORMAL_SUBTITLE_Y = STAGE_H - 92;
export interface ZoneRect { x: number; y: number; w: number; h: number }
export function rectsOverlap(a: ZoneRect, b: ZoneRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
/** Prottek template-e animation zone vs subtitle zone (test-er jonno). */
export function templateZones(template: 'class' | 'normal' | 'guidelines'): { animation: ZoneRect; subtitle: ZoneRect } {
  if (template === 'class') return {
    animation: { x: 40, y: CLASS_ANIM_Y, w: STAGE_W - 80, h: CLASS_ANIM_H },
    subtitle: { x: 24, y: CLASS_SUBTITLE_Y - 36, w: STAGE_W - 48, h: 72 },
  };
  return {
    animation: { x: 48, y: 742, w: STAGE_W - 96, h: 380 },
    subtitle: { x: 24, y: NORMAL_SUBTITLE_Y - 36, w: STAGE_W - 48, h: 72 },
  };
}
/** Banner/strip colour prottek video-te vary (topic hash): green,
 *  teal, purple, navy, maroon — example reel1 green, reel2 teal,
 *  reel3 purple. Bottom strip sobsomoy dark. */
export const CLASS_PALETTES = [
  { bannerFrom: '#0E6B34', bannerTo: '#084D24', strip: '#063F3A' },
  { bannerFrom: '#0B6E6E', bannerTo: '#074F52', strip: '#063F3A' },
  { bannerFrom: '#5B21B6', bannerTo: '#3B1478', strip: '#063F3A' },
  { bannerFrom: '#123A7A', bannerTo: '#0A2550', strip: '#06283F' },
  { bannerFrom: '#7A1E2B', bannerTo: '#52121D', strip: '#2E0E14' },
] as const;
export function classBannerPalette(topic?: string) {
  const t = (topic || '').trim();
  let hash = 0;
  for (let i = 0; i < t.length; i++) hash = (hash * 31 + t.charCodeAt(i)) >>> 0;
  return CLASS_PALETTES[t ? hash % CLASS_PALETTES.length : 0];
}
/** Topic headline 2 line-e vag: lomba hole majhkhan theke, ditiyo
 *  line quote shoho (example: "উর্বর না কেন?"). Choto topic 1 line. */
export function classHeadlineLines(topic?: string): string[] {
  const words = (topic || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return words.length ? [words.join(' ')] : [];
  const cut = Math.ceil(words.length / 2);
  return [words.slice(0, cut).join(' '), `“${words.slice(cut).join(' ')}”`];
}
/** Relevant word-e badge pill (example: মনে রাখো / গুরুত্বপূর্ণ!). */
export function classBadgeText(word?: string): string | null {
  const w = (word || '').replace(/[।,?!ঃ]/g, '');
  if (/মনে|রাখো|রাখবা/.test(w)) return 'মনে রাখো';
  if (/গুরুত্বপূর্ণ|ইম্পর্ট্যান্ট|important/i.test(w)) return 'গুরুত্বপূর্ণ!';
  if (/সাবধান|ভুল/.test(w)) return 'সাবধান!';
  if (/পরীক্ষা|exam/i.test(w)) return 'পরীক্ষায় আসে!';
  return null;
}
/** Class video rect: banner-er niche pura width, kata na (contain).
 *  Animated scene-eo eki jayga, element strip area-te asbe. */
export function classClipRect(vw: number, vh: number, scene?: ResolvedScene | null) {
  void scene;
  const aspect = (vw || 16) / (vh || 9);
  const maxW = STAGE_W;
  const maxH = CLASS_VIDEO_H;
  let w = maxW, h = w / aspect;
  if (h > maxH) { h = maxH; w = h * aspect; }
  // Video section-er (56.5%) majhe, kata na contain
  return { x: (STAGE_W - w) / 2, y: CLASS_BANNER_H + (CLASS_VIDEO_H - h) / 2, w, h, r: 0 };
}
/** Animated element area: video-r niche dark strip area-te,
 *  subtitle-er upore. */
export function classContentArea(rect: { y: number; h: number }) {
  void rect;
  // Fixed reserved zone: video joto lombai hok, animation portion
  // strip-er uporer zone-ei thakbe, subtitle-er line-e dhukbe na.
  return { x: 40, y: CLASS_ANIM_Y, w: STAGE_W - 80, h: CLASS_ANIM_H };
}
/** Top/bottom box design prottek video-te ektu vary: topic theke
 *  deterministic variant (0 gold pill, 1 navy glass accent-bar,
 *  2 plum glass). Ek video-r sob scene-e ek-i variant. */
export function classBoxVariant(topic?: string): 0 | 1 | 2 {
  const t = (topic || '').trim();
  if (!t) return 0;
  let hash = 0;
  for (let i = 0; i < t.length; i++) hash = (hash * 31 + t.charCodeAt(i)) >>> 0;
  return (hash % 3) as 0 | 1 | 2;
}
/** Kotha onujayi relevant ongsho zoom: animated/zoom scene-e screen-er
 *  relevant ongsho (marking centre) zoom kore, voice cholte thake. */
export function classZoomFactor(scene?: ResolvedScene | null, sceneP = 0): number {
  if (!scene) return 1;
  if (scene.payload?.zoom) return 1 + 0.45 * Math.sin(Math.PI * clamp01(sceneP));
  if (scene.type === 'counter' || scene.type === 'chart') return 1 + 0.22 * Math.sin(Math.PI * clamp01(sceneP));
  return 1;
}

/* ---------- Template 1 (Normal) reference styles (user 2026-12-31) ----------
 * 3 = Sabbir punch zoom: emphasis/hero word-er moment-e hothat smooth
 *     punch zoom in, face centre, tarpor aste aste back.
 * 4 = Mohai card wipe: notun point/scene change-e card side theke
 *     wipe hoye eshe content area dhake, point card-er sathei ashe.
 * Shudhu Normal template-e (classClip/guidelines-e na). */
export const isNormalTemplate = (style: StyleConfig) => !style.classClip && !style.guidelines;
/** Emphasis moment (scene local sec): hero (x) word bola-r somoy,
 *  na thakle counter/chart/toggle-er hit moment, na hole null. */
export function punchMoment(scene: ResolvedScene | null, words: TimedCutWord[] = []): number | null {
  if (!scene) return null;
  const hero = scene.lines.flatMap((l) => l.words).find((w) => w.x);
  if (hero) {
    const hit = words.find((w) => w.n >= scene.wordStart && w.n <= scene.wordEnd
      && w.word.replace(/[।,?!ঃ]/g, '') === hero.t.replace(/[।,?!ঃ]/g, ''));
    if (hit) return Math.max(0, hit.start - scene.start);
    return Math.max(0.25, (scene.end - scene.start) * 0.35);
  }
  if (scene.type === 'counter' || scene.type === 'chart') return (scene.end - scene.start) * 0.7;
  if (scene.type === 'toggle') return (scene.end - scene.start) * 0.42;
  return null;
}
/** Punch zoom factor: 0.16s-e 1.16 porjonto uthe, ektu dhore,
 *  0.9s-e smooth back — jhatka na, speech moment sync. */
export const PUNCH_PEAK = 1.6; // Sabbir frame spec: punch 1.6-2x
export function punchZoomFactor(scene: ResolvedScene | null, local: number, words: TimedCutWord[] = []): number {
  const at = punchMoment(scene, words);
  if (at == null) return 1;
  const d = local - at;
  if (d < 0 || d > 0.92) return 1;
  const hero = scene?.lines.some((l) => l.words.some((w) => w.x));
  const peak = hero ? PUNCH_PEAK : 1.45; // Mohai counter/chart punch 1.6-1.8 range-er niche safe
  const up = easeOutQuint(d / 0.12); // attack 120ms
  const down = d < 0.57 ? 1 : 1 - easeInOutSmoother((d - 0.57) / 0.35); // hold 450ms, release 350ms
  return 1 + (peak - 1) * up * down;
}
/** Mohai invert flash: payoff/end scene-er sesh muhurte 2-3 frame,
 *  shudhu playback cholakalin. Pause/end/seek hole normal colour —
 *  sesh frame-e atke thakbe na (user screenshot 2026-12-31: puro
 *  video neel inverted). Sesh 15ms baad, tai export-er last
 *  frame-o normal. */
export function invertFlash(scene: ResolvedScene | null, local: number, duration: number, playing = false): boolean {
  if (!scene || duration <= 0 || !playing) return false;
  const nearEnd = scene.end >= duration - 0.2;
  const len = scene.end - scene.start;
  return nearEnd && local >= len - 0.09 && local < len - 0.015;
}
/** Card wipe progress 0..1 (scene change-er prothom 0.55s). */
export const CARD_WIPE_SEC = 0.55;
export function cardWipeProgress(hasPrev: boolean, local: number): number {
  if (!hasPrev) return 1;
  return easeInOutSmoother(local / CARD_WIPE_SEC);
}

/* ---------- Rapid-fire reference (YouTube BtAjsTfmEFI, 2026-12-31) ----------
 * Frame-by-frame: speaker niche boro full screen, upore faka jaygay
 * lal skewed question pill + choto yellow counter (1/15), answer huge
 * yellow, "na" choto yellow box-e, split cool/warm colour grade proti
 * question-e bodlay, negation-e lal strikethrough, formula/heart chip
 * hero word-er upore. Screen choto hoy na — text uporer negative
 * space-e, face dhake na. */
export const SPLIT_TONES: [string, string][] = [
  ['rgba(37,64,175,0.30)', 'rgba(217,119,6,0.30)'],   // blue / orange
  ['rgba(194,65,12,0.32)', 'rgba(245,158,11,0.26)'],  // burnt orange / amber
  ['rgba(4,120,87,0.30)', 'rgba(217,119,6,0.28)'],    // green / orange
  ['rgba(30,58,138,0.32)', 'rgba(190,24,93,0.24)'],   // navy / rose
];
export function splitTone(sceneIndex: number): [string, string] {
  return SPLIT_TONES[Math.abs(sceneIndex) % SPLIT_TONES.length];
}
/** Rapid-fire question scene kina: toggle type ba line-e "na" pattern
 *  (A na B) ba transcript-e proshno. */
export function isRapidQuestion(scene: ResolvedScene | null): boolean {
  if (!scene) return false;
  if (scene.type === 'toggle') return true;
  const words = scene.lines.flatMap((l) => l.words.map((w) => w.t.replace(/[।,?!ঃ]/g, '')));
  if (words.includes('না') && words.length >= 3) return true;
  return /\?\s*$/.test(scene.transcript || '') && words.length >= 2;
}
export function rapidQuestionText(scene: ResolvedScene): string {
  const q = scene.lines.flatMap((l) => l.words).filter((w) => !w.x).map((w) => w.t).join(' ').trim();
  return q ? (q.endsWith('?') ? q : q + '?') : '';
}
/** Hero word-er upore choto chip: formula / heart / ball. */
export function heroChip(word: string): string | null {
  const w = word.replace(/[।,?!ঃ]/g, '');
  if (/ফিজিক্স|পদার্থ/.test(w)) return 'F = ma';
  if (/তাপগতিবিদ্যা/.test(w)) return 'dQ = dU + dW';
  if (/রসায়ন|রসায়ন|কেমিস্ট্রি/.test(w)) return 'H₂O';
  if (/বায়োলজি|বায়োলজি|জীববিজ্ঞান/.test(w)) return 'DNA';
  if (w === 'মা') return 'heart';
  if (/ক্রিকেট/.test(w)) return 'ball';
  return null;
}
const RAPID_BN = '০১২৩৪৫৬৭৮৯';
export const toBnDigits = (n: number) => String(n).split('').map((d) => RAPID_BN[Number(d)] ?? d).join('');

// Background gradient + ambient accent glow + vignette proti frame-e notun kore banale
// phone-e canvas lag kore, box morph jhakuni dey. Ekbar offscreen-e
// baniye cache: proti frame shudhu drawImage.
let bgCache: { key: string; cv: HTMLCanvasElement } | null = null;
function backgroundCanvas(s: DrawState): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const { style, accent } = s;
  const key = [style.gradient.angle, style.gradient.from, style.gradient.via, style.gradient.to, s.bgOverride || '', accent].join('|');
  if (bgCache?.key === key) return bgCache.cv;
  const cv = document.createElement('canvas'); cv.width = STAGE_W; cv.height = STAGE_H;
  const b = cv.getContext('2d'); if (!b) return null;
  const angle = ((style.gradient.angle - 90) * Math.PI) / 180;
  const gx = STAGE_W / 2 + Math.cos(angle) * STAGE_H / 2;
  const gy = STAGE_H / 2 + Math.sin(angle) * STAGE_H / 2;
  const grad = b.createLinearGradient(STAGE_W - gx, STAGE_H - gy, gx, gy);
  grad.addColorStop(0, s.bgOverride || style.gradient.from);
  if (style.gradient.via && !s.bgOverride) grad.addColorStop(0.55, style.gradient.via);
  grad.addColorStop(1, s.bgOverride || style.gradient.to);
  b.fillStyle = grad; b.fillRect(0, 0, STAGE_W, STAGE_H);
  const glow = b.createRadialGradient(STAGE_W * 0.74, STAGE_H * 0.16, 40, STAGE_W * 0.78, STAGE_H * 0.16, STAGE_W * 0.95);
  glow.addColorStop(0, accent + '2E'); glow.addColorStop(1, accent + '00');
  b.fillStyle = glow; b.fillRect(0, 0, STAGE_W, STAGE_H);
  const vig = b.createRadialGradient(STAGE_W / 2, STAGE_H / 2, STAGE_H * 0.34, STAGE_W / 2, STAGE_H / 2, STAGE_H * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.20)');
  b.fillStyle = vig; b.fillRect(0, 0, STAGE_W, STAGE_H);
  bgCache = { key, cv };
  return cv;
}

/** Real ATLAS logo asset — canvas-drawn/andaji logo kokhono na,
 *  original colour, aspect ratio hubuhu. Load na hole kichu ake na
 *  (load holei porer frame-e boshbe). */
export function drawAtlasLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null | undefined, x: number, y: number, h: number) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const w = h * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  // Dark bg-te logo-r dark text porar jonno halka white plate,
  // logo nije recolour/redraw na — real file hubuhu.
  ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  rr(ctx, x - 7, y - 5, w + 14, h + 10, 12); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}
function drawClassBanner(ctx: CanvasRenderingContext2D, s: DrawState, fontIn: string) {
  const { style } = s;
  const font = s.headlineFont || fontIn;
  drawAtlasLogo(ctx, s.logoImg, 16, 22, 64); // example moto: banner bame upore real logo, tagline pora jay
  const lines = classHeadlineLines(s.topic);
  if (!lines.length) return;
  const topicColor = s.classTheme?.topicColor || '#FFFFFF';
  const keywordColor = s.classTheme?.keywordColor || '#FFD400';
  const cx = 462; // logo bame, headline baki jaygar majhe (balance)
  const maxW = 472;
  let size = (lines.length > 1 ? 56 : 64) * s.textScale;
  const fit = () => {
    ctx.font = `${style.font.weight} ${size}px ${font}`;
    return Math.max(...lines.map((l) => ctx.measureText(l).width));
  };
  while (fit() > maxW && size > 26) size -= 2;
  ctx.textBaseline = 'middle';
  const lineH = size * 1.32;
  const totalH = lineH * lines.length + 16;
  let y = (CLASS_BANNER_H - totalH) / 2 + lineH / 2;
  lines.forEach((line, li) => {
    const words = line.split(' ');
    ctx.font = `${style.font.weight} ${size}px ${font}`;
    const widths = words.map((w) => ctx.measureText(w).width + size * 0.28);
    let x = cx - widths.reduce((a, b) => a + b, 0) / 2;
    words.forEach((w, wi) => {
      // Keyword: prothom line-er prothom word, ditiyo line-er sesh word
      const kw = li === 0 ? wi === 0 : wi === words.length - 1;
      if (kw) {
        const kg = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
        kg.addColorStop(0, '#FFE873'); kg.addColorStop(0.55, keywordColor); kg.addColorStop(1, shadeHex(keywordColor.startsWith('#') ? keywordColor : '#FFD400', 0.78));
        ctx.fillStyle = kg;
      } else ctx.fillStyle = topicColor;
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
      ctx.textAlign = 'left';
      ctx.lineWidth = Math.max(2, size * 0.055); ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.strokeText(w, x, y);
      ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      ctx.fillText(w, x, y);
      x += widths[wi];
    });
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (li === 0 && lines.length > 1) {
      const lw = Math.min(maxW, ctx.measureText(line).width + 30);
      const uw = lw * easeOutQuint(Math.min(1, s.time / 0.8)); // underline animated
      const ug = ctx.createLinearGradient(cx - lw / 2, 0, cx + lw / 2, 0);
      ug.addColorStop(0, '#FF3B30'); ug.addColorStop(1, '#F5B301');
      ctx.fillStyle = ug;
      rr(ctx, cx - uw / 2, y + lineH / 2 - 2, uw, 7, 4); ctx.fill();
    }
    y += lineH + (li === 0 && lines.length > 1 ? 16 : 0);
  });
}

export function drawSceneFrame(ctx: CanvasRenderingContext2D, s: DrawState): void {
  const { style, accent } = s;
  const c = style.colors;
  const font = s.fontFamily || style.font.display;
  const bg = backgroundCanvas(s);
  if (bg) ctx.drawImage(bg, 0, 0);
  else { ctx.fillStyle = s.bgOverride || style.gradient.from; ctx.fillRect(0, 0, STAGE_W, STAGE_H); }
  // Class Shorts example format: upore solid banner, niche solid
  // dark strip, majhe video. Blur background na.
  if (style.classClip && !s.framingGuide) {
    const pal = classBannerPalette(s.topic);
    const stripCol = s.classTheme?.bottomColor || pal.strip;
    // Bottom strip: gradient depth + top hairline, flat na
    const stripGrad = ctx.createLinearGradient(0, CLASS_STRIP_Y, 0, STAGE_H);
    stripGrad.addColorStop(0, shadeHex(stripCol, 1.25));
    stripGrad.addColorStop(0.35, stripCol);
    stripGrad.addColorStop(1, shadeHex(stripCol, 0.62));
    ctx.fillStyle = stripGrad; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = shadeHex(stripCol, 0.5);
    ctx.fillRect(0, CLASS_BANNER_H, STAGE_W, CLASS_VIDEO_H);
    // Banner: 3-stop gradient + glow + diagonal pattern + gold hairline
    const topCol = s.classTheme?.topColor || pal.bannerFrom;
    const ban = ctx.createLinearGradient(0, 0, STAGE_W, CLASS_BANNER_H);
    ban.addColorStop(0, shadeHex(topCol, 1.3));
    ban.addColorStop(0.55, topCol);
    ban.addColorStop(1, s.classTheme?.topColor ? shadeHex(s.classTheme.topColor, 0.66) : pal.bannerTo);
    ctx.fillStyle = ban; ctx.fillRect(0, 0, STAGE_W, CLASS_BANNER_H);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, STAGE_W, CLASS_BANNER_H); ctx.clip();
    const glow = ctx.createRadialGradient(STAGE_W * 0.78, -40, 30, STAGE_W * 0.78, -40, 460);
    glow.addColorStop(0, 'rgba(255,255,255,0.20)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, STAGE_W, CLASS_BANNER_H);
    ctx.globalAlpha = 0.07; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 14;
    for (let i = -4; i < 14; i++) {
      ctx.beginPath(); ctx.moveTo(i * 84, CLASS_BANNER_H + 20); ctx.lineTo(i * 84 + 130, -20); ctx.stroke();
    }
    ctx.globalAlpha = 0.12; ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(STAGE_W - 40, 16, 120, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(90, CLASS_BANNER_H + 30, 100, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#F5B301'; ctx.fillRect(0, CLASS_BANNER_H - 4, STAGE_W, 4);
    ctx.fillStyle = 'rgba(245,179,1,0.85)'; ctx.fillRect(0, CLASS_STRIP_Y, STAGE_W, 3);
  }

  const mode = sceneVideoMode(s.scene, s.framing);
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
  const local0 = s.scene ? Math.max(0, s.time - s.scene.start) : 0;
  const sceneP = s.scene ? clamp01(local0 / sceneSpan) : 0;
  const ringSize = s.framing.ringSize;
  const frameSrc: FrameSource | null = s.video && s.video.readyState >= 2 ? s.video : (s.poster && s.poster.complete && s.poster.naturalWidth > 0 ? s.poster : null);
  if (frameSrc) {
    // Screen change: video box ager scene-er rect theke notun rect-e
    // 450ms easeInOut morph — full<->box<->circle smooth, hard cut na,
    // pura frame fade/scale jump na. Bg stable thake.
    const cur = style.classClip
      ? classClipRect(srcW(frameSrc), srcH(frameSrc), s.scene)
      : videoRect(mode, s.scene, s.framing);
    const prevMode = s.prevScene ? modeOf(s.prevScene, s.framing) : mode;
    const prev = s.prevScene
      ? (style.classClip ? classClipRect(srcW(frameSrc), srcH(frameSrc), s.prevScene) : videoRect(prevMode, s.prevScene, s.framing))
      : cur;
    const morphT = s.prevScene && s.prevScene.id !== s.scene?.id ? easeInOutSmoother(local0 / MORPH_SEC) : 1;
    const rect = {
      x: lerp(prev.x, cur.x, morphT), y: lerp(prev.y, cur.y, morphT),
      w: lerp(prev.w, cur.w, morphT), h: lerp(prev.h, cur.h, morphT),
      r: lerp(prev.r, cur.r, morphT),
    };
    // Slow continuous zoom: global time dhore, scene change-e reset
    // pop na. Payload zoom scene-er majhe uthe neme ashe (sin).
    const slowZoom = (1.02 + 0.018 * Math.sin(s.time * 0.4)
      + (s.scene?.payload?.zoom ? 0.1 * Math.sin(Math.PI * sceneP) : 0))
      // Sabbir punch zoom (Template 1 Normal): hero word moment-e
      // face centre dhore punch in-out, subtitle nichei thake.
      * (isNormalTemplate(style) ? punchZoomFactor(s.scene, local0, s.words) : 1);
    if (mode === 'mobile' && morphT >= 1) {
      ctx.fillStyle = '#0A0A0C'; rr(ctx, rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20, 44); ctx.fill();
    }
    if (mode !== 'full') { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
      ctx.fillStyle = '#000'; rr(ctx, rect.x, rect.y, rect.w, rect.h, rect.r); ctx.fill(); ctx.restore(); }
    ctx.save(); rr(ctx, rect.x, rect.y, rect.w, rect.h, rect.r); ctx.clip();
    if (style.classClip) {
      // Pillarbox faka dark na: video-r blurred fill section jure,
      // majhe asol video contain (kata na).
      ctx.save();
      ctx.beginPath(); ctx.rect(0, CLASS_BANNER_H, STAGE_W, CLASS_VIDEO_H); ctx.clip();
      try { (ctx as any).filter = 'blur(30px) brightness(0.55) saturate(1.25)'; } catch { /* filter nai */ }
      const bw2 = STAGE_W * 1.25, bh2 = bw2 * (srcH(frameSrc) / Math.max(1, srcW(frameSrc)));
      const bh3 = Math.max(CLASS_VIDEO_H * 1.25, bh2);
      ctx.drawImage(frameSrc, (STAGE_W - bw2) / 2, CLASS_BANNER_H + (CLASS_VIDEO_H - bh3) / 2, bw2, bh3);
      try { (ctx as any).filter = 'none'; } catch { /* ignore */ }
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, CLASS_BANNER_H, STAGE_W, CLASS_VIDEO_H);
      ctx.restore();
    }
    const drawCrop = (m: VideoMode) => {
      // Sabbir warm grade (Template 1): warm + saturation/contrast halka
      if (isNormalTemplate(style)) { try { (ctx as any).filter = 'saturate(1.08) contrast(1.04) sepia(0.14)'; } catch { /* ignore */ } }
      if (style.classClip) {
        // Pura class screen majhkhane; relevant scene-e screen-er
        // ongsho zoom (marking centre dhore), voice background-e chole.
        const zf = classZoomFactor(s.scene, sceneP);
        if (zf > 1.01) drawHeadCrop(ctx, frameSrc, s.framing, rect.x, rect.y, rect.w, rect.h, zf);
        else ctx.drawImage(frameSrc, rect.x, rect.y, rect.w, rect.h);
      } else if (m === 'full' || m === 'square-left' || m === 'mobile') {
        drawVideoCover(ctx, frameSrc, rect.x, rect.y, rect.w, rect.h,
          { ...s.framing, zoom: slowZoom, offsetX: 0, offsetY: 0 });
      } else {
        drawHeadCrop(ctx, frameSrc, s.framing, rect.x, rect.y, rect.w, rect.h, slowZoom);
      }
    };
    if (morphT < 1 && prevMode !== mode) {
      // Screen change-e crop hothat switch na: ager crop fade out, notun fade in
      ctx.save(); ctx.globalAlpha = 1 - morphT; drawCrop(prevMode); ctx.restore();
      ctx.save(); ctx.globalAlpha = morphT; drawCrop(mode); ctx.restore();
    } else drawCrop(mode);
    try { (ctx as any).filter = 'none'; } catch { /* ignore */ }
    if (!style.classClip && (mode === 'full' || prevMode === 'full')) {
      const shadeA = 0.66 * clamp01((rect.w * rect.h) / (STAGE_W * STAGE_H));
      const shade = ctx.createLinearGradient(0, STAGE_H * 0.42, 0, STAGE_H);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, isNormalTemplate(style) ? `rgba(26,12,4,${shadeA})` : `rgba(0,0,0,${shadeA})`); // Sabbir warm scrim
      ctx.fillStyle = shade; ctx.fillRect(0, STAGE_H * 0.42, STAGE_W, STAGE_H * 0.58);
    }
    // Rapid-fire split-tone grade (Template 1 full): bame cool, dane
    // warm, proti scene-e pair bodlay — video boro-i thake.
    if (isNormalTemplate(style) && mode === 'full' && s.scene) {
      const [cool, warm] = splitTone(s.scene.index);
      const split = ctx.createLinearGradient(0, 0, STAGE_W, 0);
      split.addColorStop(0, cool); split.addColorStop(0.46, 'rgba(0,0,0,0)');
      split.addColorStop(0.54, 'rgba(0,0,0,0)'); split.addColorStop(1, warm);
      ctx.fillStyle = split; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    ctx.restore();
    // Class Shorts: video pura width, border/rounded na (example).
    if (mode === 'ring' && rect.r >= 100) {
      ctx.beginPath(); ctx.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w / 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.stroke();
    }
    if (mode === 'square-left' && morphT >= 1) {
      rr(ctx, rect.x, rect.y, rect.w, rect.h, style.layout.radius);
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.stroke();
    }
    if (mode === 'mobile' && morphT >= 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      rr(ctx, STAGE_W / 2 - 52, rect.y + 14, 104, 8, 4); ctx.fill();
      // Reels screen: phone frame-er vitore Reels UI — right side-e
      // like/comment/share, niche caption bar + progress, Full
      // screen theke clear alada bujha jabe.
      const rx = rect.x + rect.w - 44;
      const actions: [string, string][] = [['heart', 'Like'], ['chat', 'Comment'], ['send', 'Share']];
      actions.forEach(([icon], i) => {
        const ay = rect.y + rect.h - 300 + i * 92;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
        ctx.fillStyle = 'rgba(10,10,18,0.55)';
        ctx.beginPath(); ctx.arc(rx, ay, 30, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        if (icon === 'send') {
          ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
          ctx.moveTo(rx - 13, ay); ctx.lineTo(rx + 15, ay - 13); ctx.lineTo(rx + 4, ay + 15); ctx.closePath(); ctx.fill();
        } else drawNodeIcon(ctx, icon, rx, ay, 17, '#FFFFFF', font);
        ctx.restore();
      });
      // Niche caption bar (scene-er kotha) + lal progress line.
      // Caption frame-er vitore fit: action icon column-er baire
      // jabe na, text bar chariye overlap hobe na.
      let cap = (s.scene?.lines.flatMap((l) => l.words.map((w) => w.t)).join(' ') || s.scene?.transcript || 'ATLAS');
      ctx.save();
      ctx.fillStyle = 'rgba(10,10,18,0.55)';
      rr(ctx, rect.x + 16, rect.y + rect.h - 96, rect.w - 110, 56, 16); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = `700 25px ${font}`;
      while (cap.length > 4 && ctx.measureText(cap).width > rect.w - 146) cap = cap.slice(0, -1).trimEnd();
      ctx.fillText(cap, rect.x + 34, rect.y + rect.h - 67);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      rr(ctx, rect.x + 16, rect.y + rect.h - 26, rect.w - 32, 6, 3); ctx.fill();
      ctx.fillStyle = '#FF2E4D';
      rr(ctx, rect.x + 16, rect.y + rect.h - 26, (rect.w - 32) * clamp01(sceneP), 6, 3); ctx.fill();
      ctx.restore();
    }
  }

  const scene = s.scene;
  if (scene && !scene.hidden) {
    const area = style.classClip
      ? classContentArea(classClipRect(frameSrc ? srcW(frameSrc) : 1280, frameSrc ? srcH(frameSrc) : 720, scene))
      : scene.payload?.position === 'top' || scene.payload?.position === 'middle'
      ? balancedContentArea(scene)
        : mode === 'full' && scene.type !== 'full' ? overlayArea(scene)
        : sceneArea(mode, ringSize, scene);
    const local = Math.max(0, s.time - scene.start);
    const span = Math.max(0.3, scene.end - scene.start);
    const p = clamp01(local / span);
    // Content entrance: soft fade + rise, quint easing.
    const enter = easeOutQuint((local * 1000) / Math.max(1, style.animation.sceneMs));
    const morphT2 = s.prevScene && s.prevScene.id !== scene.id ? easeInOutSmoother(local / MORPH_SEC) : 1;
    if (morphT2 < 1 && s.prevScene && !s.prevScene.hidden) {
      const prevMode2 = modeOf(s.prevScene, s.framing);
      const prevArea = style.classClip
        ? classContentArea(classClipRect(frameSrc ? srcW(frameSrc) : 1280, frameSrc ? srcH(frameSrc) : 720, s.prevScene))
        : s.prevScene.payload?.position === 'top' || s.prevScene.payload?.position === 'middle'
        ? balancedContentArea(s.prevScene)
          : prevMode2 === 'full' && s.prevScene.type !== 'full' ? overlayArea(s.prevScene)
          : sceneArea(prevMode2, ringSize, s.prevScene);
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - morphT2 / 0.7);
      drawSceneContent(ctx, s, s.prevScene, prevArea, 1, Math.max(0, s.prevScene.end - s.prevScene.start - 0.01), font);
      ctx.restore();
    }
    ctx.save();
    // Entrance variety: each type reads differently on screen —
    // pop = scale punch (no rise), fade-rise = soft rise (no scale
    // punch), word-stagger = per-word handled in drawLines so scene
    // shell stays neutral (tiny rise only), none = static.
    const ent = style.animation.entrance;
    const entAlpha = ent === 'none' ? 1 : 0.45 + 0.55 * enter; // start-eo faint na
    const riseAmt = ent === 'pop' ? 10 : ent === 'word-stagger' ? 14 : 36;
    const scaleAmt = ent === 'fade-rise' ? 0 : ent === 'word-stagger' ? 0.015 : 0.04;
    const popOvershoot = ent === 'pop' ? easeOutBackSoft((local * 1000) / Math.max(1, style.animation.sceneMs)) : enter;
    const scaleT = ent === 'pop' ? popOvershoot : enter;
    ctx.globalAlpha = entAlpha * (morphT2 < 1 ? Math.max(0.5, morphT2) : 1);
    ctx.translate(STAGE_W / 2, area.y + area.h / 2); ctx.scale(1 - scaleAmt + scaleAmt * scaleT, 1 - scaleAmt + scaleAmt * scaleT); ctx.translate(-STAGE_W / 2, -(area.y + area.h / 2) + (1 - enter) * riseAmt);
    // Premium realistic overlay: full video-r upore glass sheet,
    // content niche alada box-e na. Soft shadow + inner highlight +
    // accent hairline — flat card na.
    const overlay = !style.classClip && mode === 'full' && scene.type !== 'full' && !scene.payload?.position;
    // Mohai card wipe (Template 1 Normal): notun point-e card dan
    // side theke wipe hoye content area dhake, lekha card-er
    // sathei reveal hoy. Face/subtitle dhake na (content area-i).
    const wipeP = isNormalTemplate(style)
      ? cardWipeProgress(!!s.prevScene && s.prevScene.id !== scene.id, local) : 1;
    const wipeOff = (1 - wipeP) * (area.h + 160); // Mohai wipe-UP (side na)
    if (wipeP < 1 && scene.type !== 'full') {
      const wx = area.x - 10, wy = area.y - 12 + wipeOff, ww = area.w + 20, wh = area.h + 22;
      // Motion blur trail: pichone 2ta halka copy
      for (const tr of [46, 24]) { ctx.save(); ctx.globalAlpha *= 0.16; ctx.fillStyle = 'rgba(24,28,54,0.9)'; rr(ctx, wx, wy + tr, ww, wh, 28); ctx.fill(); ctx.restore(); }
      ctx.save();
      ctx.translate(wx + ww / 2, wy + wh / 2); ctx.rotate((1 - wipeP) * 3 * Math.PI / 180); ctx.translate(-(wx + ww / 2), -(wy + wh / 2)); // rotate 3deg settle 0
      ctx.shadowColor = 'rgba(0,0,0,0.52)'; ctx.shadowBlur = 26; ctx.shadowOffsetX = -14; ctx.shadowOffsetY = 12;
      const card = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      card.addColorStop(0, 'rgba(24,28,54,0.92)');
      card.addColorStop(0.55, 'rgba(12,14,34,0.88)');
      card.addColorStop(1, 'rgba(6,7,20,0.94)');
      ctx.fillStyle = card; rr(ctx, wx, wy, ww, wh, 28); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = accent; rr(ctx, wx, wy + 26, 6, wh - 52, 3); ctx.fill();
      const sheen2 = ctx.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh);
      sheen2.addColorStop(0, 'rgba(255,255,255,0.16)'); sheen2.addColorStop(0.5, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen2; rr(ctx, wx, wy, ww, wh, 28); ctx.fill();
      ctx.restore();
    }
    if (overlay) {
      const gx = area.x - 10, gy = area.y - 12, gw = area.w + 20, gh = area.h + 22;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.48)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 12;
      const glass = ctx.createLinearGradient(0, gy, 0, gy + gh);
      glass.addColorStop(0, 'rgba(18,20,38,0.50)');
      glass.addColorStop(0.45, 'rgba(10,12,28,0.42)');
      glass.addColorStop(1, 'rgba(5,6,18,0.56)');
      ctx.fillStyle = glass; rr(ctx, gx, gy, gw, gh, 28); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.5; ctx.stroke();
      const sheen = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh * 0.5);
      sheen.addColorStop(0, 'rgba(255,255,255,0.14)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen; rr(ctx, gx, gy, gw, gh, 28); ctx.fill();
      ctx.fillStyle = accent; rr(ctx, gx + 34, gy + 14, 72, 5, 3); ctx.fill();
      ctx.restore();
    }
    // Content area-o video box-er sathe morph: lekhar box hothat
    // ek jayga theke onno jaygay laf dibe na, slide kore jabe.
    let drawArea = area;
    if (morphT2 < 1 && s.prevScene && !s.prevScene.hidden) {
      const pm = modeOf(s.prevScene, s.framing);
      const pa = style.classClip
        ? classContentArea(classClipRect(frameSrc ? srcW(frameSrc) : 1280, frameSrc ? srcH(frameSrc) : 720, s.prevScene))
        : s.prevScene.payload?.position === 'top' || s.prevScene.payload?.position === 'middle'
        ? balancedContentArea(s.prevScene)
          : pm === 'full' && s.prevScene.type !== 'full' ? overlayArea(s.prevScene)
          : sceneArea(pm, ringSize, s.prevScene);
      drawArea = { x: lerp(pa.x, area.x, morphT2), y: lerp(pa.y, area.y, morphT2),
        w: lerp(pa.w, area.w, morphT2), h: lerp(pa.h, area.h, morphT2) };
    }
    const contentState: DrawState = overlay ? {
      ...s,
      style: { ...style, colors: { ...style.colors, fg: '#FFFFFF', muted: 'rgba(255,255,255,0.68)', surface: 'rgba(255,255,255,0.10)', border: 'rgba(255,255,255,0.20)' } },
    } : s;
    if (wipeP < 1 && scene.type !== 'full') {
      // Lekha card-er baire dekhabe na — card joto dhukbe, point toto reveal.
      ctx.save();
      rr(ctx, drawArea.x - 10, drawArea.y - 12 + wipeOff, drawArea.w + 20, drawArea.h + 22, 28);
      ctx.clip();
      ctx.translate(0, wipeOff * 0.35);
      drawSceneContent(ctx, contentState, scene, drawArea, p, local, font);
      ctx.restore();
    } else drawSceneContent(ctx, contentState, scene, drawArea, p, local, font);
    ctx.restore();
  }

  // Sabbir circular wipe + Mohai invert flash (Template 1)
  if (isNormalTemplate(style) && scene && !scene.hidden) {
    const l0 = Math.max(0, s.time - scene.start);
    if (s.prevScene && s.prevScene.id !== scene.id && scene.type !== 'full' && l0 < 0.28) {
      const rp = easeOutQuint(l0 / 0.28);
      ctx.save(); ctx.strokeStyle = 'rgba(249,115,22,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(STAGE_W / 2, STAGE_H * 0.42, 60 + rp * 520, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (invertFlash(scene, l0, s.duration, s.playing)) {
      ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H); ctx.restore();
    }
  }
  // Rapid-fire question pill + counter (Template 1): upore lal skewed
  // pill-e proshno, upore choto yellow counter — face-er upore na,
  // screen-er uporer faka jaygay. Slide-down + motion blur entrance.
  if (isNormalTemplate(style) && scene && !scene.hidden && isRapidQuestion(scene)) {
    const l0 = Math.max(0, s.time - scene.start);
    const q = rapidQuestionText(scene);
    const enterP = easeOutQuint(l0 / 0.32);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.65 * enterP;
    if (enterP < 1) { try { (ctx as any).filter = `blur(${((1 - enterP) * 6).toFixed(1)}px)`; } catch { /* blur nai */ } }
    ctx.translate(0, (1 - enterP) * -46);
    const total = s.sceneTotal && s.sceneTotal > 0 ? s.sceneTotal : 0;
    if (total > 1) {
      const label = `${toBnDigits(scene.index + 1)}/${toBnDigits(total)}`;
      ctx.font = `800 24px ${font}`;
      const cw = ctx.measureText(label).width + 30;
      if (!drawAi(ctx, 'pill-yellow', STAGE_W / 2 - cw / 2 - 6, 24, cw + 12, 50)) {
        ctx.fillStyle = '#F5B301';
        rr(ctx, STAGE_W / 2 - cw / 2, 30, cw, 38, 10); ctx.fill();
      }
      ctx.fillStyle = '#1A1200'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, STAGE_W / 2, 50);
    }
    if (q) {
      let qSize = 40 * s.textScale;
      ctx.font = `800 ${qSize}px ${font}`;
      const maxQW = STAGE_W - 240; // AI pill tapered ends, text vitore thakbe (real QA 2026-12-31)
      const qw0 = ctx.measureText(q).width;
      if (qw0 > maxQW) { qSize = Math.max(22, qSize * (maxQW / qw0)); ctx.font = `800 ${qSize}px ${font}`; }
      const qw = Math.min(STAGE_W - 70, ctx.measureText(q).width + 150);
      const qh = qSize + 30;
      const qx = STAGE_W / 2 - qw / 2, qy = total > 1 ? 82 : 44;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
      if (!drawAi(ctx, 'pill-red', qx - 14, qy - qh * 0.22, qw + 28, qh * 1.44)) {
        ctx.translate(STAGE_W / 2, qy + qh / 2); ctx.transform(1, 0, -0.12, 1, 0, 0); ctx.translate(-STAGE_W / 2, -(qy + qh / 2));
        const pill = ctx.createLinearGradient(qx, qy, qx + qw, qy + qh);
        pill.addColorStop(0, '#EF4444'); pill.addColorStop(1, '#B91C1C');
        ctx.fillStyle = pill; rr(ctx, qx, qy, qw, qh, 14); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 6;
      ctx.fillText(q, STAGE_W / 2, qy + qh / 2 + 2);
    }
    try { (ctx as any).filter = 'none'; } catch { /* ignore */ }
    ctx.restore();
  }
  // Class Shorts uporer banner: bame ATLAS logo icon shoho, majhe
  // boro Topic headline 2 line, keyword yellow, red underline
  // (example dec30_reel1 frame). Font colour changeable.
  if (style.classClip && !s.framingGuide) {
    drawClassBanner(ctx, s, font);
  } else if (style.topicBox && s.topic && s.topic.trim()) {
    const topic = s.topic.trim();
    let tSize = 40 * s.textScale;
    ctx.font = `${style.font.weight} ${tSize}px ${style.font.display}`;
    const maxTopicW = STAGE_W - 160;
    const tw = ctx.measureText(topic).width;
    if (tw > maxTopicW) { tSize = Math.max(22, tSize * (maxTopicW / tw)); ctx.font = `${style.font.weight} ${tSize}px ${style.font.display}`; }
    const boxW = Math.min(STAGE_W - 72, ctx.measureText(topic).width + 64);
    const boxH = tSize + 34;
    ctx.save();
    ctx.fillStyle = 'rgba(7,7,18,0.82)';
    rr(ctx, (STAGE_W - boxW) / 2, 44, boxW, boxH, boxH / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(245,179,1,0.59)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = contrastTextColor('#0A0A1E', style.colors.hero);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(topic, STAGE_W / 2, 44 + boxH / 2 + 1);
    ctx.restore();
  }

  // Subtitle: Normal-e lower scrim. Class Shorts-e nicher solid
  // strip-e sada lekha, current word yellow (example), box na.
  if (s.showSubtitle && s.words.length) {
    const subT = s.time + (s.subtitleOffset || 0);
    let idx = s.words.findIndex((w) => subT >= w.start && subT < w.end + 0.06);
    if (idx < 0) { for (let i = s.words.length - 1; i >= 0; i--) { if (s.words[i].start <= subT + 0.3) { idx = i; break; } } if (idx < 0 && s.words.length) idx = 0; }
    // Double kotha na: scene lines-e thaka word subtitle-e abar na
    const lineWords = new Set((s.scene?.lines || []).flatMap((l) => l.words.map((w) => w.t)));
    if (!style.subtitleOn && idx >= 0 && lineWords.has(s.words[idx].word)) idx = -1;
    if (idx >= 0) {
      const from = Math.max(0, idx - 3);
      const slice = style.subtitleOn
        ? s.words.slice(from, Math.min(s.words.length, idx + 4))
        : s.words.slice(from, Math.min(s.words.length, idx + 4)).filter((w) => !lineWords.has(w.word));
      if (!style.classClip) {
        const scrimH = 300;
        const scrim = ctx.createLinearGradient(0, STAGE_H - scrimH, 0, STAGE_H);
        scrim.addColorStop(0, 'rgba(0,0,0,0)');
        scrim.addColorStop(1, isNormalTemplate(style) ? `rgba(26,12,4,${Math.max(0.65, style.subtitle.scrimOpacity)})` : `rgba(0,0,0,${style.subtitle.scrimOpacity})`);
        ctx.fillStyle = scrim; ctx.fillRect(0, STAGE_H - scrimH, STAGE_W, scrimH);
      }
      const size = (style.classClip ? 48 : 40 * style.subtitle.size) * s.textScale;
      const subFont = font; // ek scene ek font family, mix na
      ctx.font = `${style.font.weight} ${size}px ${subFont}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let widths = slice.map((w) => ctx.measureText(w.word).width + 16);
      let total = widths.reduce((a, b) => a + b, 0);
      const maxW = STAGE_W - 96;
      if (total > maxW) {
        const k = maxW / total;
        ctx.font = `${style.font.weight} ${size * k}px ${subFont}`;
        widths = slice.map((w) => ctx.measureText(w.word).width + 16 * k);
        total = widths.reduce((a, b) => a + b, 0);
      }
      // Class Shorts-e kotha box beshi niche nambe na: V4 safe zone
      // (y1045/1280), bottom UI zone khali. Normal-e ager jayga.
      const subY = style.classClip ? CLASS_SUBTITLE_Y : NORMAL_SUBTITLE_Y;
      if (style.classClip) {
        const bw = Math.min(STAGE_W - 48, total + 64);
        const bh = size + 44;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 7;
        const glass = ctx.createLinearGradient(0, subY - bh / 2, 0, subY + bh / 2);
        glass.addColorStop(0, 'rgba(255,255,255,0.10)');
        glass.addColorStop(0.5, 'rgba(0,0,0,0.28)');
        glass.addColorStop(1, 'rgba(0,0,0,0.42)');
        ctx.fillStyle = glass;
        rr(ctx, (STAGE_W - bw) / 2, subY - bh / 2, bw, bh, 28); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      }
      if (style.subtitleOn && !style.classClip && !style.guidelines) {
        // Nicher box: black-glass pill, gold hairline, content
        // onujayi choto, 1 line. Design variant topic onujayi vary.
        const bw = Math.min(STAGE_W - 48, total + 56);
        const bh = size + 38;
        const variant = classBoxVariant(s.topic);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
        ctx.fillStyle = variant === 1 ? 'rgba(10,20,44,0.84)' : variant === 2 ? 'rgba(34,16,48,0.84)' : 'rgba(7,7,18,0.82)';
        rr(ctx, (STAGE_W - bw) / 2, subY - bh / 2, bw, bh, variant === 1 ? 18 : 32 * STAGE_W / 1080); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = variant === 2 ? 'rgba(121,60,213,0.65)' : 'rgba(245,179,1,0.59)';
        ctx.lineWidth = 1.5; ctx.stroke();
        if (variant !== 2) { ctx.fillStyle = '#F5B301'; rr(ctx, (STAGE_W - bw) / 2 + 12, subY - bh / 2 + 13, 5, bh - 26, 3); ctx.fill(); }
        ctx.restore();
      }
      let x = STAGE_W / 2 - total / 2;
      slice.forEach((w, i) => {
        const current = from + i === idx;
        if (current && style.subtitleOn && !style.classClip && !style.guidelines) {
          // Normal subtitleOn: current word box-e.
          ctx.save();
          ctx.fillStyle = style.subtitle.currentColor;
          rr(ctx, x + 2, subY - size * 0.72, widths[i] - 4, size * 1.44, 12); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = style.guidelines
          ? (current ? '#FFD400' : subT >= w.end ? '#FFFFFF' : 'rgba(255,255,255,0.72)')
          : style.classClip
          ? (current ? (s.classTheme?.subHighlightColor || '#FFD400')
             : subT >= w.end ? (s.classTheme?.subColor || '#FFFFFF')
             : 'rgba(255,255,255,0.72)')
          : current
          ? (style.subtitleOn ? '#FFFFFF' : style.subtitle.currentColor)
          : (subT >= w.end ? '#FFFFFF' : 'rgba(255,255,255,0.55)');
        ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = current && style.subtitleOn && !style.classClip ? 0 : 8;
        ctx.fillText(w.word, x + widths[i] / 2, subY);
        x += widths[i];
      });
      ctx.shadowBlur = 0;
      // Badge pill relevant word-e (মনে রাখো / গুরুত্বপূর্ণ!) strip-er upore
      if (style.classClip) {
        const badge = slice.map((w) => classBadgeText(w.word)).find(Boolean);
        if (badge) {
          const bSize = 34 * s.textScale;
          ctx.font = `${style.font.weight} ${bSize}px ${font}`;
          const bw = ctx.measureText(badge).width + 56;
          const bx = STAGE_W - bw - 28, by = CLASS_BANNER_H + 20;
          const pop = easeOutBackSoft(Math.min(1, Math.max(0, (subT - s.words[idx].start) / 0.4)));
          ctx.save();
          ctx.translate(bx + bw / 2, by + 30); ctx.scale(0.85 + 0.15 * pop, 0.85 + 0.15 * pop);
          ctx.translate(-(bx + bw / 2), -(by + 30));
          ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
          const aiBadge = drawAi(ctx, 'pill-gold', bx - 6, by - 8, bw + 12, 76);
          if (!aiBadge) { ctx.fillStyle = '#0E7A6B'; rr(ctx, bx, by, bw, 60, 30); ctx.fill(); }
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          if (!aiBadge) { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.stroke(); }
          ctx.fillStyle = aiBadge ? '#3A2400' : '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(badge, bx + bw / 2, by + 31);
          ctx.restore();
        }
      }
    }
  }

  // User overlays: text / picture / logo (scene or whole video).
  for (const o of s.overlays || []) {
    if (o.hidden) continue;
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

  // Guidelines: logo corner-e (upore bame, choto)
  if (!s.framingGuide && !style.classClip) {
    // Normal + Guidelines corner-e real logo icon
    drawAtlasLogo(ctx, s.logoImg, 20, 20, style.guidelines ? 44 : 38);
  }

  // Thin progress bar.
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, STAGE_H - 6, STAGE_W, 6);
  ctx.fillStyle = accent; ctx.fillRect(0, STAGE_H - 6, STAGE_W * clamp01(s.progress), 6);
}

function drawLines(
  ctx: CanvasRenderingContext2D, s: DrawState, scene: ResolvedScene,
  area: { x: number; y: number; w: number; h: number }, local: number, font: string,
  yOffset = 0, scale = 1,
) {
  const { style, accent } = s;
  const lines: import('./cutJson').CutLine[] = scene.lines.length ? scene.lines
    : scene.transcript ? [{ words: scene.transcript.split(/\s+/).slice(0, 4).map((t) => ({ t })) }] : [];
  if (!lines.length) return 0;
  const base = (scene.type === 'full' ? 56 : 64) * scale * style.font.heroScale * s.textScale * (scene.textScale || 1);
  const span = Math.max(0.3, scene.end - scene.start);
  // Spoken timing match: line word jekhane bola hoy shekhanei reveal.
  const sceneWords = s.words.filter((w) => w.start >= scene.start - 0.05 && w.start < scene.end);
  let searchFrom = 0;
  const norm = (t: string) => t.replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const spokenAt = (t: string): number | null => {
    for (let i = searchFrom; i < sceneWords.length; i++) {
      if (norm(sceneWords[i].word) === norm(t)) { searchFrom = i + 1; return sceneWords[i].start - scene.start; }
    }
    return null;
  };
  const revealStarts = monotonicReveal(
    lines.flatMap((l) => l.words).map((w, i) => {
      const st = wordRevealStart(i, spokenAt(w.t), span);
      // Caption band (top/middle) khali solid box dekhabe na: lekha
      // scene shurutei stagger-e ashe.
      return scene.payload?.position ? Math.min(st, 0.1 + i * 0.1) : st;
    }),
  );
  const normalT = isNormalTemplate(style);
  const lineHeights = lines.map((line) => Math.max(...line.words.map((w) => base * (w.x ? (normalT ? 2.1 : 1.5) : w.k ? 1.24 : normalT ? 0.82 : 0.94)), base) * 1.18);
  const totalH = lineHeights.reduce((a, b) => a + b, 0);
  const hFit = Math.min(1, Math.max(0.55, (area.h - yOffset) / Math.max(1, totalH)));
  let y = area.y + yOffset + lineHeights[0] * hFit * 0.58;
  const align = scene.type === 'full' && !scene.payload?.position && (!scene.layout || scene.layout === 'full') ? 'left' : style.layout.textAlign;
  // Full-screen text floating raw on video looks flat/unstyled (stroke-only
  // outline reads cheap, esp. light styles like Studio). Soft dark scrim
  // band behind the text block gives it a premium, human-edited feel —
  // same CutMaster language as the subtitle scrim, no boxy card.
  const onBgForScrim = !!scene.payload?.position || scene.layout === 'ring' || scene.layout === 'mobile' || scene.layout === 'square-left';
  if (!onBgForScrim && scene.type === 'full') {
    const scrimPad = 28;
    const scrimY = area.y + yOffset - scrimPad * 0.5;
    const scrimH = totalH * hFit + scrimPad;
    ctx.save();
    const scrim = ctx.createLinearGradient(0, scrimY, 0, scrimY + scrimH);
    scrim.addColorStop(0, 'rgba(0,0,0,0)'); scrim.addColorStop(0.18, 'rgba(0,0,0,0.38)');
    scrim.addColorStop(0.82, 'rgba(0,0,0,0.38)'); scrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = scrim; ctx.fillRect(0, scrimY, STAGE_W, scrimH);
    ctx.restore();
  }
  let wordIdx = 0;
  lines.forEach((line, lineIdx) => {
    const sizes = line.words.map((w) => base * hFit * (w.x ? (normalT ? 2.1 : 1.5) : w.k ? 1.24 : normalT ? 0.82 : 0.94)); // Sabbir huge keyword 1.5-2.5x, small white
    const widths = line.words.map((w, i) => {
      ctx.font = `${style.font.weight} ${sizes[i]}px ${font}`;
      return ctx.measureText(w.t).width + 18; // word-er majhe inline icon na
    });
    const total = widths.reduce((a, b) => a + b, 0);
    const fit = Math.min(1, area.w / Math.max(1, total));
    let x = align === 'left' ? area.x : area.x + (area.w - total * fit) / 2;
    ctx.textBaseline = 'middle';
    line.words.forEach((w, i) => {
      const start = revealStarts[wordIdx++];
      const t = (local - start) / 0.34;
      if (t <= 0 && normalT) {
        // Karaoke dim: bola hoy nai word halka dim dekhabe
        ctx.save(); ctx.globalAlpha *= 0.58; ctx.font = `${style.font.weight} ${sizes[i] * fit}px ${font}`; // real QA: 0.32-e pora jeto na
        ctx.textAlign = 'center'; ctx.fillStyle = w.x ? '#F97316' : '#FFFFFF';
        ctx.fillText(w.t, x + (widths[i] * fit) / 2, y); ctx.restore();
      }
      if (t > 0) {
        const e = easeOutBackSoft(t);
        const fade = easeOutQuint(t);
        const size = sizes[i] * fit * (0.88 + 0.12 * e);
        ctx.save();
        ctx.globalAlpha *= fade;
        if (normalT) { try { (ctx as any).filter = `blur(${((1 - fade) * 7).toFixed(1)}px)`; } catch { /* fade-rise-blur */ } }
        ctx.font = `${style.font.weight} ${size}px ${font}`;
        ctx.textAlign = 'center';
        // Premium font (GPT glossy idea, skill-e saved): hero word-e
        // halka gradient + soft shadow, glow na, flat-o na.
        // Lekha bg-r upor (position top/middle ba choto screen layout)
        // hole bg onujayi contrast color; video-r upor hole sada.
        const onBg = !!scene.payload?.position || scene.layout === 'ring' || scene.layout === 'mobile' || scene.layout === 'square-left';
        const bgCol = s.bgOverride || style.gradient.from;
        const lineColor = onBg ? contrastTextColor(bgCol, style.colors.fg) : '#FFFFFF';
        const heroColor = onBg ? readableAccent(accent, bgCol) : accent;
        if (w.x && normalT) {
          const fg2 = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
          fg2.addColorStop(0, '#FFB25E'); fg2.addColorStop(1, '#F97316'); // Sabbir orange
          ctx.fillStyle = fg2;
          ctx.shadowColor = 'rgba(255,232,199,0.75)'; ctx.shadowBlur = 22; // Mohai cream glow
        } else if (w.x && heroColor.startsWith('#') && !onBg) {
          const fg2 = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
          fg2.addColorStop(0, '#FFFFFF'); fg2.addColorStop(0.28, heroColor); fg2.addColorStop(1, heroColor);
          ctx.fillStyle = fg2;
        } else ctx.fillStyle = w.x ? heroColor : lineColor;
        ctx.shadowColor = onBg && isLightColor(bgCol) ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = style.variant === 'minimal' ? 0 : 12;
        const textCx = x + (widths[i] * fit) / 2;
        const bare = w.t.replace(/[।,?!ঃ]/g, '');
        // Rapid-fire: "na" choto yellow box-e kalo lekha
        if (normalT && bare === 'না') {
          // Real QA: hero size-e text box overflow korto — choto font, box padding shoho
          const naSize = Math.min(size, base * 1.15);
          ctx.font = `${style.font.weight} ${naSize}px ${font}`;
          const bw = ctx.measureText(w.t).width + 52, bh = naSize * 1.55;
          ctx.shadowBlur = 0;
          if (!drawAi(ctx, 'pill-yellow', textCx - bw / 2 - 4, y + (1 - fade) * 24 - bh / 2 - 3, bw + 8, bh + 6)) {
            ctx.fillStyle = '#F5B301';
            rr(ctx, textCx - bw / 2, y + (1 - fade) * 24 - bh / 2, bw, bh, 8); ctx.fill();
          }
          ctx.fillStyle = '#1A1200';
          ctx.fillText(w.t, textCx, y + (1 - fade) * 24);
        } else {
          if (!onBg) { ctx.lineWidth = Math.max(2, size * 0.07); ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.strokeText(w.t, textCx, y + (1 - fade) * 16); }
          ctx.fillText(w.t, textCx, y + (1 - fade) * 24); // fade-rise 24px
        }
        // Rapid-fire hero chip: formula/heart/ball hero word-er upore
        if (normalT && w.x) {
          const chip = heroChip(w.t);
          if (chip === 'heart' || chip === 'ball') {
            const is = size * 0.52;
            if (!drawAi(ctx, chip, textCx - is / 2, y - size * 1.08, is, is)) {
              ctx.save(); ctx.shadowBlur = 0; ctx.fillStyle = chip === 'heart' ? '#FFFFFF' : '#DC2626';
              ctx.beginPath(); ctx.arc(textCx, y - size * 0.82, size * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
          } else if (chip) {
            ctx.save(); ctx.shadowBlur = 0;
            const chipSize = Math.max(22, size * 0.30);
            ctx.font = `700 ${chipSize}px ${font}`;
            const chipW = ctx.measureText(chip).width + 44;
            const chipAsset = chip === 'DNA' ? 'dna' : null;
            if (chipAsset) drawAi(ctx, chipAsset, textCx - size * 0.22, y - size * 1.22, size * 0.44, size * 0.62);
            else drawAi(ctx, 'pill-gold', textCx - chipW / 2, y - size * 0.72 - chipSize * 0.85, chipW, chipSize * 1.7);
            ctx.fillStyle = chipAsset ? 'rgba(255,255,255,0.92)' : '#3A2400'; ctx.textAlign = 'center';
            if (!chipAsset) ctx.fillText(chip, textCx, y - size * 0.72 + chipSize * 0.34);
            ctx.restore();
          }
          // Negation strikethrough: hero-r pore "na" thakle lal dag
          const allWords = lines.flatMap((l) => l.words.map((ww) => ww.t.replace(/[।,?!ঃ]/g, '')));
          const heroAt = allWords.indexOf(bare);
          if (heroAt >= 0 && allWords.slice(heroAt + 1).includes('না')) {
            ctx.save(); ctx.shadowBlur = 0;
            ctx.strokeStyle = '#EF4444'; ctx.lineWidth = Math.max(5, size * 0.09); ctx.lineCap = 'round';
            const sw = widths[i] * fit * 0.46;
            ctx.beginPath();
            ctx.moveTo(textCx - sw, y + size * 0.18);
            ctx.lineTo(textCx + sw, y - size * 0.22);
            ctx.stroke(); ctx.restore();
          }
        }
        try { (ctx as any).filter = 'none'; } catch { /* ignore */ }
        ctx.restore();
      }
      x += widths[i] * fit;
    });
    y += lineHeights[lineIdx] * hFit;
  });
  return totalH * hFit;
}

function card(ctx: CanvasRenderingContext2D, s: DrawState, x: number, y: number, w: number, h: number) {
  // Realistic premium card: soft shadow, vertical sheen, inner top highlight
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.34)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
  ctx.fillStyle = s.style.colors.surface;
  rr(ctx, x, y, w, h, s.style.layout.radius); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, x, y, w, h, s.style.layout.radius); ctx.clip();
  const sheen = ctx.createLinearGradient(0, y, 0, y + h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)'); sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = sheen; ctx.fillRect(x, y, w, h); ctx.restore();
  ctx.strokeStyle = s.style.colors.border; ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, s.style.layout.radius); ctx.stroke();
}


/** Node icon resolve: AI emoji/unknown glyph dile phone-e tofu box
 *  ashe — shudhu canvas-e aka known icon-i cholbe. Subject label
 *  theke manansoi aka icon: Physics=atom, Biology=leaf, Chemistry=flask. */
export const KNOWN_NODE_ICONS = new Set(['facebook','instagram','linkedin','whatsapp','tiktok','youtube','google','telegram','pen','code','camera','ai','chart','book','bulb','chat','money','globe','phone','star','gear','heart','search','box','check','cross','clock','gift','medical','up','swap','atom','leaf','flask','dna']);
export function resolveNodeIcon(icon?: string, label?: string): string {
  const name = (icon || '').trim().toLowerCase();
  const lab = (label || '').toLowerCase();
  if (/physics|পদার্থ/.test(lab) || name === 'atom') return 'atom';
  if (/biology|জীববিজ্ঞান|উদ্ভিদ|প্রাণী/.test(lab) || name === 'leaf' || name === 'dna') return 'leaf';
  if (/chemistry|রসায়ন|রসায়ন/.test(lab) || name === 'flask') return 'flask';
  if (/math|গণিত/.test(lab)) return 'chart';
  if (/english|ইংরেজি/.test(lab)) return 'book';
  return KNOWN_NODE_ICONS.has(name) ? name : 'star';
}

/** Network layout: label node-er baire radial dike — uporer node-er
 *  label upore, nicher gula niche. Label centre star/line/circle
 *  diye kate na (Physics mismatch fix). */
export function networkLayout(
  area: { x: number; y: number; w: number; h: number },
  count: number, headH: number, labelW = 176, labelH = 46,
) {
  const nodeR = 42, centreR = 28;
  const cx = area.x + area.w / 2;
  const top = area.y + Math.max(0, headH) + 6;
  const bottom = area.y + area.h - 6;
  const cy = (top + bottom) / 2;
  const ry = Math.max(56, Math.min(96, (bottom - top) / 2 - nodeR - labelH - 12));
  const rx = Math.max(80, Math.min(178, area.w / 2 - labelW / 2 - 14));
  const pts = Array.from({ length: Math.max(1, count) }, (_, i) => {
    if (count === 1) return { x: cx, y: cy };
    if (count === 2) return { x: cx + (i === 0 ? -rx : rx), y: cy };
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
  const labels = pts.map((pt) => {
    const dx = pt.x - cx, dy = pt.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    let lx = pt.x + ux * (nodeR + 10 + labelW / 2) - labelW / 2;
    let ly = pt.y + uy * (nodeR + 10 + labelH / 2) - labelH / 2;
    if (Math.abs(uy) < 0.35 && count > 2) { lx = pt.x - labelW / 2; ly = pt.y + nodeR + 10; }
    lx = Math.min(Math.max(10, lx), STAGE_W - labelW - 10);
    ly = Math.min(Math.max(area.y, ly), STAGE_H - labelH - 24);
    return { x: lx, y: ly, w: labelW, h: labelH };
  });
  return { cx, cy, nodeR, centreR, pts, labels };
}

/** Network node icon: canvas-e aka shape, font glyph na — tofu na. */
export function drawNodeIcon(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, r: number, color: string, font: string) {
  ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = Math.max(3, r * 0.14);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const letter = (t: string, k = 1.15) => { ctx.font = `800 ${r * k}px ${font}`; ctx.fillText(t, x, y + 2); };
  switch ((name || 'star').toLowerCase()) {
    case 'facebook': letter('f', 1.3); break;
    case 'linkedin': letter('in', 0.95); break;
    case 'google': letter('G', 1.15); break;
    case 'money': letter('$', 1.2); break;
    case 'ai': letter('AI', 0.9); break;
    case 'youtube': rr(ctx, x - r * 0.85, y - r * 0.6, r * 1.7, r * 1.2, r * 0.32); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(x - r * 0.22, y - r * 0.34); ctx.lineTo(x + r * 0.42, y); ctx.lineTo(x - r * 0.22, y + r * 0.34); ctx.closePath(); ctx.fill(); break;
    case 'instagram': case 'camera':
      rr(ctx, x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5, r * 0.42); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * 0.36, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + r * 0.48, y - r * 0.48, r * 0.09, 0, Math.PI * 2); ctx.fill(); break;
    case 'whatsapp': case 'chat':
      rr(ctx, x - r * 0.8, y - r * 0.62, r * 1.6, r * 1.1, r * 0.4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * 0.35, y + r * 0.45); ctx.lineTo(x - r * 0.55, y + r * 0.85); ctx.lineTo(x + r * 0.05, y + r * 0.48); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; [-0.38, 0, 0.38].forEach((o) => { ctx.beginPath(); ctx.arc(x + o * r, y - r * 0.06, r * 0.11, 0, Math.PI * 2); ctx.fill(); }); break;
    case 'up': // unnati graph: bar + rising arrow
      [-0.55, 0, 0.55].forEach((o, i) => { const h = r * (0.5 + i * 0.4); rr(ctx, x + o * r - r * 0.16, y + r * 0.8 - h, r * 0.32, h, 4); ctx.fill(); });
      ctx.beginPath(); ctx.moveTo(x - r * 0.75, y + r * 0.25); ctx.lineTo(x + r * 0.55, y - r * 0.65); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.18, y - r * 0.68); ctx.lineTo(x + r * 0.62, y - r * 0.7); ctx.lineTo(x + r * 0.58, y - r * 0.26); ctx.stroke(); break;
    case 'swap': // poriborton: dui dik arrow
      ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 0.35); ctx.lineTo(x + r * 0.55, y - r * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.25, y - r * 0.65); ctx.lineTo(x + r * 0.68, y - r * 0.35); ctx.lineTo(x + r * 0.25, y - r * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.7, y + r * 0.4); ctx.lineTo(x - r * 0.55, y + r * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.25, y + r * 0.1); ctx.lineTo(x - r * 0.68, y + r * 0.4); ctx.lineTo(x - r * 0.25, y + r * 0.7); ctx.stroke(); break;
    case 'check': ctx.beginPath(); ctx.moveTo(x - r * 0.65, y + r * 0.05); ctx.lineTo(x - r * 0.2, y + r * 0.55); ctx.lineTo(x + r * 0.7, y - r * 0.55); ctx.stroke(); break;
    case 'cross': ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r * 0.5); ctx.lineTo(x + r * 0.5, y + r * 0.5); ctx.moveTo(x + r * 0.5, y - r * 0.5); ctx.lineTo(x - r * 0.5, y + r * 0.5); ctx.stroke(); break;
    case 'clock': ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 0.5); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.38, y + r * 0.2); ctx.stroke(); break;
    case 'gift': // bow shoho gift box — pause icon-er moto lagbe na
      ctx.beginPath(); ctx.ellipse(x - r * 0.34, y - r * 0.72, r * 0.34, r * 0.2, -0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + r * 0.34, y - r * 0.72, r * 0.34, r * 0.2, 0.6, 0, Math.PI * 2); ctx.stroke();
      rr(ctx, x - r * 0.78, y - r * 0.48, r * 1.56, r * 0.36, 6); ctx.fill();
      rr(ctx, x - r * 0.66, y - r * 0.08, r * 1.32, r * 0.92, 6); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; rr(ctx, x - r * 0.11, y - r * 0.48, r * 0.22, r * 1.32, 3); ctx.fill(); break;
    case 'medical': ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.stroke();
      rr(ctx, x - r * 0.14, y - r * 0.5, r * 0.28, r, 4); ctx.fill();
      rr(ctx, x - r * 0.5, y - r * 0.14, r, r * 0.28, 4); ctx.fill(); break;
    case 'telegram': ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(x - r * 0.42, y + r * 0.02); ctx.lineTo(x + r * 0.48, y - r * 0.38); ctx.lineTo(x + r * 0.18, y + r * 0.48); ctx.lineTo(x - r * 0.05, y + r * 0.16); ctx.closePath(); ctx.fill(); break;
    case 'tiktok': ctx.beginPath(); ctx.arc(x - r * 0.25, y + r * 0.42, r * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + r * 0.09, y + r * 0.42); ctx.lineTo(x + r * 0.09, y - r * 0.75); ctx.quadraticCurveTo(x + r * 0.75, y - r * 0.55, x + r * 0.72, y + r * 0.05); ctx.stroke(); break;
    case 'pen': ctx.save(); ctx.translate(x, y); ctx.rotate(-0.7); rr(ctx, -r * 0.18, -r * 0.85, r * 0.36, r * 1.25, r * 0.12); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.18, r * 0.4); ctx.lineTo(0, r * 0.9); ctx.lineTo(r * 0.18, r * 0.4); ctx.closePath(); ctx.fill(); ctx.restore(); break;
    case 'code': ctx.font = `800 ${r * 0.95}px ${font}`; ctx.fillText('</>', x, y + 2); break;
    case 'chart': [-0.55, 0, 0.55].forEach((o, i) => { const h = r * (0.55 + i * 0.42); rr(ctx, x + o * r - r * 0.17, y + r * 0.75 - h, r * 0.34, h, 4); ctx.fill(); }); break;
    case 'book': // khola boi (age bondho box tofu-r moto lagto)
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.55);
      ctx.quadraticCurveTo(x - r * 0.45, y - r * 0.85, x - r * 0.85, y - r * 0.62);
      ctx.lineTo(x - r * 0.85, y + r * 0.62);
      ctx.quadraticCurveTo(x - r * 0.45, y + r * 0.38, x, y + r * 0.68);
      ctx.quadraticCurveTo(x + r * 0.45, y + r * 0.38, x + r * 0.85, y + r * 0.62);
      ctx.lineTo(x + r * 0.85, y - r * 0.62);
      ctx.quadraticCurveTo(x + r * 0.45, y - r * 0.85, x, y - r * 0.55);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.55); ctx.lineTo(x, y + r * 0.68); ctx.stroke(); break;
    case 'bulb': ctx.beginPath(); ctx.arc(x, y - r * 0.18, r * 0.58, 0, Math.PI * 2); ctx.fill();
      rr(ctx, x - r * 0.24, y + r * 0.42, r * 0.48, r * 0.36, 4); ctx.fill(); break;
    case 'globe': ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.36, r * 0.78, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.78, y); ctx.lineTo(x + r * 0.78, y); ctx.stroke(); break;
    case 'phone': rr(ctx, x - r * 0.42, y - r * 0.85, r * 0.84, r * 1.7, r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + r * 0.62, r * 0.08, 0, Math.PI * 2); ctx.fill(); break;
    case 'gear': for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52); ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, Math.PI * 2); ctx.fill(); break;
    case 'heart': ctx.beginPath(); ctx.moveTo(x, y + r * 0.78);
      ctx.bezierCurveTo(x - r * 1.05, y + r * 0.05, x - r * 0.62, y - r * 0.85, x, y - r * 0.32);
      ctx.bezierCurveTo(x + r * 0.62, y - r * 0.85, x + r * 1.05, y + r * 0.05, x, y + r * 0.78); ctx.fill(); break;
    case 'search': ctx.beginPath(); ctx.arc(x - r * 0.18, y - r * 0.18, r * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.22, y + r * 0.22); ctx.lineTo(x + r * 0.78, y + r * 0.78); ctx.stroke(); break;
    case 'box': rr(ctx, x - r * 0.72, y - r * 0.55, r * 1.44, r * 1.25, r * 0.14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.72, y - r * 0.12); ctx.lineTo(x + r * 0.72, y - r * 0.12); ctx.moveTo(x, y - r * 0.55); ctx.lineTo(x, y - r * 0.12); ctx.stroke(); break;
    case 'atom':
      ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, Math.PI * 2); ctx.fill();
      [0, Math.PI / 3, -Math.PI / 3].forEach((rot) => {
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.88, r * 0.36, rot, 0, Math.PI * 2); ctx.stroke();
      }); break;
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(x - r * 0.62, y + r * 0.72);
      ctx.bezierCurveTo(x - r * 0.72, y - r * 0.45, x + r * 0.1, y - r * 0.85, x + r * 0.78, y - r * 0.78);
      ctx.bezierCurveTo(x + r * 0.72, y + r * 0.3, x + r * 0.05, y + r * 0.78, x - r * 0.62, y + r * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2.5, r * 0.1);
      ctx.beginPath(); ctx.moveTo(x - r * 0.5, y + r * 0.6); ctx.quadraticCurveTo(x, y, x + r * 0.58, y - r * 0.58); ctx.stroke(); break;
    case 'flask':
      ctx.beginPath();
      ctx.moveTo(x - r * 0.28, y - r * 0.85); ctx.lineTo(x + r * 0.28, y - r * 0.85);
      ctx.lineTo(x + r * 0.28, y - r * 0.2); ctx.lineTo(x + r * 0.78, y + r * 0.72);
      ctx.quadraticCurveTo(x + r * 0.82, y + r * 0.88, x + r * 0.6, y + r * 0.88);
      ctx.lineTo(x - r * 0.6, y + r * 0.88);
      ctx.quadraticCurveTo(x - r * 0.82, y + r * 0.88, x - r * 0.78, y + r * 0.72);
      ctx.lineTo(x - r * 0.28, y - r * 0.2); ctx.closePath(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r * 0.52, y + r * 0.3); ctx.lineTo(x + r * 0.52, y + r * 0.3);
      ctx.lineTo(x + r * 0.7, y + r * 0.72);
      ctx.quadraticCurveTo(x + r * 0.72, y + r * 0.82, x + r * 0.58, y + r * 0.82);
      ctx.lineTo(x - r * 0.58, y + r * 0.82);
      ctx.quadraticCurveTo(x - r * 0.72, y + r * 0.82, x - r * 0.7, y + r * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(x - r * 0.18, y + r * 0.58, r * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.22, y + r * 0.46, r * 0.07, 0, Math.PI * 2); ctx.fill(); break;
    case 'dna':
      ctx.beginPath(); ctx.moveTo(x - r * 0.45, y - r * 0.85);
      ctx.bezierCurveTo(x + r * 0.7, y - r * 0.4, x - r * 0.7, y + r * 0.4, x + r * 0.45, y + r * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.45, y - r * 0.85);
      ctx.bezierCurveTo(x - r * 0.7, y - r * 0.4, x + r * 0.7, y + r * 0.4, x - r * 0.45, y + r * 0.85); ctx.stroke();
      [-0.55, 0, 0.55].forEach((o) => { ctx.beginPath(); ctx.moveTo(x - r * 0.34, y + o * r); ctx.lineTo(x + r * 0.34, y + o * r); ctx.stroke(); }); break;
    default: ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.42 : r * 0.85;
        const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** Platform name ashle logo icon shoho lekha. */
export const PLATFORM_ICONS: Record<string, string> = {
  facebook: 'facebook', youtube: 'youtube', whatsapp: 'whatsapp', instagram: 'instagram',
  tiktok: 'tiktok', google: 'google', linkedin: 'linkedin', telegram: 'telegram',
  'ফেসবুক': 'facebook', 'ইউটিউব': 'youtube', 'হোয়াটসঅ্যাপ': 'whatsapp', 'ইনস্টাগ্রাম': 'instagram', 'টেলিগ্রাম': 'telegram',
};
export function platformIcon(word: string): string | null {
  return PLATFORM_ICONS[word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')] || null;
}
/** Word relevant trigger: unnati/upokar = graph portion, poriborton = change portion.
 *  Inline icon na — alada real animation portion (drawWordAnimation). */
export const WORD_ICONS: Record<string, string> = {
  'উন্নতি': 'up', 'উন্নত': 'up', 'বৃদ্ধি': 'up', 'বাড়বে': 'up', 'বেশি': 'up', 'উপকার': 'up', 'উপকারী': 'up', 'অগ্রগতি': 'up', growth: 'up', improve: 'up', progress: 'up',
  'পরিবর্তন': 'swap', 'বদল': 'swap', change: 'swap',
  'টাকা': 'money', 'টাকায়': 'money', money: 'money', 'সময়': 'clock', time: 'clock',
  'বই': 'book', 'পড়া': 'book', book: 'book', 'ফ্রি': 'gift', free: 'gift',
  'সঠিক': 'check', 'ঠিক': 'check', 'ভুল': 'cross', 'মেডিকেল': 'medical', medical: 'medical',
  'মোবাইল': 'phone', phone: 'phone', 'ভিডিও': 'camera', video: 'camera',
  'পরীক্ষা': 'pen', exam: 'pen', 'আইডিয়া': 'bulb', 'ওয়েবসাইট': 'globe', website: 'globe',
};
export function wordIcon(word: string): string | null {
  return platformIcon(word) || WORD_ICONS[word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')] || null;
}

/** Word animation portion: relevant word ashle lekhar majhe choto
 *  icon na, alada jaygay real animation-er ekta segment ashe
 *  (graph/change/badge/tick/counter), word-er exact somoy shuru. */
export interface WordAnimation { kind: string; word: string; start: number; value?: number; platform?: boolean }
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export function spokenNumber(word: string): number | null {
  const ascii = word.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).replace(/[%।,.]/g, '');
  return /^\d+(\.\d+)?$/.test(ascii) ? Number(ascii) : null;
}
export function wordAnimations(scene: ResolvedScene, words: TimedCutWord[] = []): WordAnimation[] {
  const span = Math.max(0.3, scene.end - scene.start);
  const lineWords = (scene.lines || []).flatMap((l) => l.words.map((w) => w.t));
  const sceneWords = words.filter((w) => w.start >= scene.start - 0.05 && w.start < scene.end);
  const norm = (t: string) => t.replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  let searchFrom = 0;
  const starts = monotonicReveal(lineWords.map((t, i) => {
    let spoken: number | null = null;
    for (let j = searchFrom; j < sceneWords.length; j++) {
      if (norm(sceneWords[j].word) === norm(t)) { searchFrom = j + 1; spoken = sceneWords[j].start - scene.start; break; }
    }
    return wordRevealStart(i, spoken, span);
  }));
  const out: WordAnimation[] = [];
  lineWords.forEach((t, i) => {
    const num = spokenNumber(t);
    const icon = wordIcon(t);
    const kind = num != null ? 'counter' : icon;
    if (!kind || out.some((a) => a.kind === kind)) return; // eki kind ekbar-i
    out.push({ kind, word: t, start: starts[i], value: num ?? undefined, platform: !!platformIcon(t) });
  });
  return out.slice(0, 3);
}
/** Ekhon kon portion cholbe: latest trigger, scene shesh porjonto thake. */
export function activeWordAnimation(anims: WordAnimation[], local: number): WordAnimation | null {
  let active: WordAnimation | null = null;
  for (const a of anims) if (local >= a.start) active = a;
  return active;
}
/** Portion card: content-fit choto, lekhar niche/khali jaygay,
 *  face dhake na, boro faka card na. */
export function wordAnimationRect(area: { x: number; y: number; w: number; h: number }) {
  const w = Math.min(460, Math.max(260, area.w - 24));
  const h = Math.min(158, Math.max(104, area.h * 0.42));
  return { x: area.x + (area.w - w) / 2, y: area.y + area.h - h, w, h };
}

function drawWordAnimation(
  ctx: CanvasRenderingContext2D, s: DrawState, anim: WordAnimation,
  rect: { x: number; y: number; w: number; h: number }, local: number, font: string, onVideo: boolean,
) {
  const { style, accent } = s;
  const t = Math.max(0, local - anim.start);
  const enter = easeOutBackSoft(t / 0.45);
  const fade = easeOutQuint(t / 0.3);
  if (fade <= 0) return;
  const bgCol = s.bgOverride || style.gradient.from;
  const cardFill = onVideo ? 'rgba(10,12,28,0.58)' : style.colors.surface;
  const fg = onVideo ? '#FFFFFF' : contrastTextColor(bgCol, style.colors.fg);
  const acc = onVideo ? accent : readableAccent(accent, bgCol);
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.globalAlpha *= fade;
  ctx.translate(cx, cy); ctx.scale(0.92 + 0.08 * enter, 0.92 + 0.08 * enter); ctx.translate(-cx, -cy);
  ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 10;
  ctx.fillStyle = cardFill; rr(ctx, rect.x, rect.y, rect.w, rect.h, 26); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = onVideo ? 'rgba(255,255,255,0.22)' : style.colors.border; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = acc; rr(ctx, rect.x + 28, rect.y + 13, 64, 5, 3); ctx.fill();
  const inner = { x: rect.x + 30, y: rect.y + 26, w: rect.w - 60, h: rect.h - 44 };
  const icy = inner.y + inner.h / 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  if (anim.kind === 'up') {
    // Graph portion: bar bare + arrow line tene othe
    const baseY = inner.y + inner.h - 8;
    const bw = Math.min(52, inner.w / 7);
    for (let i = 0; i < 4; i++) {
      const grow = easeOutQuint((t - i * 0.12) / 0.55);
      const bh = inner.h * (0.28 + i * 0.22) * grow;
      const bx = inner.x + inner.w * 0.14 + i * (inner.w * 0.22);
      ctx.fillStyle = i === 3 ? acc : (onVideo ? 'rgba(255,255,255,0.55)' : style.colors.muted);
      rr(ctx, bx, baseY - bh, bw, Math.max(5, bh), 9); ctx.fill();
    }
    const ap = easeOutQuint((t - 0.15) / 0.7);
    const ax0 = inner.x + inner.w * 0.1, ay0 = baseY - inner.h * 0.34;
    const ax1 = inner.x + inner.w * 0.9, ay1 = inner.y + inner.h * 0.08;
    ctx.strokeStyle = acc; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(ax0, ay0);
    ctx.lineTo(ax0 + (ax1 - ax0) * ap, ay0 + (ay1 - ay0) * ap); ctx.stroke();
    if (ap > 0.82) {
      ctx.beginPath();
      ctx.moveTo(ax1 - 30, ay1 + 2); ctx.lineTo(ax1, ay1); ctx.lineTo(ax1 - 4, ay1 + 30);
      ctx.stroke();
    }
  } else if (anim.kind === 'swap') {
    // Before-after change portion: purano choto/mlan, notun boro/ujjol
    const flip = easeInOutCubic((t - 0.25) / 0.7);
    const pw = inner.w * 0.36, ph = inner.h * 0.78;
    const leftX = inner.x + inner.w * 0.04, rightX = inner.x + inner.w * 0.6;
    const drawPanel = (x: number, scale: number, alpha: number, ok: boolean) => {
      ctx.save(); ctx.globalAlpha *= alpha;
      const w = pw * scale, h = ph * scale;
      ctx.fillStyle = onVideo ? 'rgba(255,255,255,0.10)' : style.colors.surface;
      rr(ctx, x + (pw - w) / 2, icy - h / 2, w, h, 18); ctx.fill();
      ctx.strokeStyle = ok ? acc : (onVideo ? 'rgba(255,255,255,0.4)' : style.colors.muted); ctx.lineWidth = 3; ctx.stroke();
      drawNodeIcon(ctx, ok ? 'check' : 'cross', x + pw / 2, icy, 30 * scale, ok ? acc : (onVideo ? 'rgba(255,255,255,0.65)' : style.colors.muted), font);
      ctx.restore();
    };
    drawPanel(leftX, 1 - flip * 0.22, 1 - flip * 0.55, false);
    drawPanel(rightX, 0.78 + flip * 0.22, 0.45 + flip * 0.55, true);
    ctx.save(); ctx.translate(cx, icy); ctx.rotate(flip * Math.PI);
    drawNodeIcon(ctx, 'swap', 0, 0, 26, acc, font); ctx.restore();
  } else if (anim.kind === 'counter') {
    const to = anim.value || 0;
    const cp = easeOutQuint(t / 0.9);
    const shown = Number.isInteger(to) ? String(Math.round(to * cp)) : (to * cp).toFixed(1);
    const rad = Math.min(52, inner.h / 2 - 4);
    ctx.strokeStyle = onVideo ? 'rgba(255,255,255,0.3)' : style.colors.border; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx, icy, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = acc;
    ctx.beginPath(); ctx.arc(cx, icy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cp); ctx.stroke();
    let size = rad * 0.95;
    ctx.font = `${style.font.weight} ${size}px ${font}`;
    const tw = ctx.measureText(shown).width;
    if (tw > rad * 1.55) { size = Math.max(24, size * rad * 1.55 / tw); ctx.font = `${style.font.weight} ${size}px ${font}`; }
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(shown, cx, icy);
  } else if (anim.kind === 'check' || anim.kind === 'cross') {
    const rad = Math.min(50, inner.h / 2 - 4);
    const pop = 0.6 + 0.4 * easeOutBackSoft(t / 0.45);
    ctx.fillStyle = anim.kind === 'check' ? style.colors.correct : style.colors.wrong;
    ctx.beginPath(); ctx.arc(cx, icy, rad * pop, 0, Math.PI * 2); ctx.fill();
    const tp = easeOutQuint((t - 0.14) / 0.4);
    if (tp > 0 && tp < 1) {
      ctx.save(); ctx.globalAlpha *= (1 - tp) * 0.55;
      ctx.strokeStyle = anim.kind === 'check' ? style.colors.correct : style.colors.wrong; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, icy, rad + tp * 18, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 8;
    ctx.beginPath();
    if (anim.kind === 'check') {
      const p1 = Math.min(1, tp * 2), p2 = Math.max(0, tp * 2 - 1);
      ctx.moveTo(cx - 22, icy + 2); ctx.lineTo(cx - 22 + 15 * p1, icy + 2 + 15 * p1);
      if (p2 > 0) ctx.lineTo(cx - 7 + 32 * p2, icy + 17 - 36 * p2);
    } else {
      const p1 = Math.min(1, tp * 2), p2 = Math.max(0, tp * 2 - 1);
      ctx.moveTo(cx - 17, icy - 17); ctx.lineTo(cx - 17 + 34 * p1, icy - 17 + 34 * p1);
      if (p2 > 0) { ctx.moveTo(cx + 17, icy - 17); ctx.lineTo(cx + 17 - 34 * p2, icy - 17 + 34 * p2); }
    }
    ctx.stroke();
  } else {
    // Platform badge / onno trigger: boro logo icon + pulse ring,
    // platform hole nam shoho alada badge card.
    const rad = Math.min(46, inner.h / 2 - 6);
    const badgeCx = inner.x + rad + 18; // icon bame, word dane — card faka na
    const pulse = (t % 1.4) / 1.4;
    ctx.save(); ctx.globalAlpha *= (1 - pulse) * 0.5;
    ctx.strokeStyle = acc; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(badgeCx, icy, rad + pulse * 20, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    ctx.fillStyle = acc;
    ctx.beginPath(); ctx.arc(badgeCx, icy, rad * (0.7 + 0.3 * enter), 0, Math.PI * 2); ctx.fill();
    const bounce = anim.kind === 'gift' ? Math.abs(Math.sin(t * 5)) * -8 : 0;
    const spin = anim.kind === 'money' ? Math.abs(Math.cos(t * 4)) : 1;
    ctx.save(); ctx.translate(badgeCx, icy + bounce); ctx.scale(Math.max(0.25, spin), 1);
    drawNodeIcon(ctx, anim.kind, 0, 0, rad * 0.58, style.colors.onAccent, font);
    ctx.restore();
    if (true) {
      let size = 44 * s.textScale;
      ctx.font = `${style.font.weight} ${size}px ${font}`;
      const maxW = inner.x + inner.w - (badgeCx + rad + 26);
      const tw = ctx.measureText(anim.word).width;
      if (tw > maxW) { size = Math.max(24, size * maxW / tw); ctx.font = `${style.font.weight} ${size}px ${font}`; }
      ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(anim.word, badgeCx + rad + 26, icy);
    }
  }
  ctx.restore();
}

function drawSceneContent(
  ctx: CanvasRenderingContext2D, s: DrawState, scene: ResolvedScene,
  area: { x: number; y: number; w: number; h: number }, p: number, local: number, font: string,
  compact = false,
) {
  // Class Shorts strip zone matro 150px: animated content virtual
  // 360px area-te eke scale kore boshao — lines/graphic overlap na,
  // subtitle zone-e dhukbe na.
  if (s.style.classClip && scene.type !== 'full' && !compact) {
    const k = CLASS_ANIM_H / 240;
    ctx.save();
    ctx.translate(area.x + area.w / 2, area.y + area.h / 2);
    ctx.scale(k, k);
    ctx.translate(-(area.x + area.w / 2), -(area.y + 120));
    drawSceneContent(ctx, s, scene, { x: area.x, y: area.y, w: area.w, h: 240 }, p, local, font, true);
    ctx.restore();
    return;
  }
  const { style, accent } = s;
  const c = style.colors;
  const pay = scene.payload;
  const cx = area.x + area.w / 2;
  ctx.textBaseline = 'middle';

  switch (scene.type) {
    case 'full': {
      // Word animation portion: relevant word ashle alada segment.
      // Jayga age thekei reserve — lekha laf dibe na, portion word-er
      // exact somoy asbe. Animated scene-e scene nijei portion.
      const anims = wordAnimations(scene, s.words);
      const active = activeWordAnimation(anims, local);
      const hasAnim = anims.length > 0;
      if (scene.payload?.position === 'top' || scene.payload?.position === 'middle') {
        // Caption band: lekha clear pora jabe, faint na
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
        ctx.fillStyle = style.colors.surface;
        rr(ctx, area.x - 14, area.y - 10, area.w + 28, area.h + 20, 28); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = style.colors.border; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = accent; rr(ctx, area.x + 22, area.y + 12, 64, 5, 3); ctx.fill();
        ctx.restore();
        const estH = Math.max(1, scene.lines.length) * 150;
        drawLines(ctx, s, scene, hasAnim ? { ...area, h: area.h - wordAnimationRect(area).h - 12 } : area, local, font,
          hasAnim ? 6 : Math.max(8, (area.h - estH) / 2), hasAnim ? 1.05 : 1.3);
        if (active) drawWordAnimation(ctx, s, active, wordAnimationRect(area), local, font, false);
      } else if (style.classClip) {
        // Class Shorts full scene: banner topic + strip subtitle-i
        // lekha, lines abar na (double na). Shudhu word animation
        // portion strip area-te asbe relevant word-e.
        if (active) drawWordAnimation(ctx, s, active, wordAnimationRect(area), local, font, true);
      } else if (scene.layout === 'mobile' || scene.layout === 'ring' || scene.layout === 'square-left') {
        const estH = Math.max(1, scene.lines.length) * 185;
        drawLines(ctx, s, scene, hasAnim ? { ...area, h: area.h - wordAnimationRect(area).h - 12 } : area, local, font,
          hasAnim ? 8 : Math.max(10, (area.h - estH) / 2), hasAnim ? 1.25 : 1.65);
        if (active) drawWordAnimation(ctx, s, active, wordAnimationRect(area), local, font, false);
      } else if (hasAnim) {
        // Full video: lekha buk level-e, portion tar niche, face khola.
        drawLines(ctx, s, scene, { x: 48, y: 730, w: STAGE_W - 96, h: 240 }, local, font, 0);
        if (active) drawWordAnimation(ctx, s, active,
          wordAnimationRect({ x: 48, y: 742, w: STAGE_W - 96, h: 380 }), local, font, true);
      } else {
        drawLines(ctx, s, scene, { x: 48, y: STAGE_H - 430, w: STAGE_W - 96, h: 260 }, local, font, 0);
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
      let y = area.y + Math.max(10, (area.h - msgs.length * 150) / 2);
      msgs.forEach((m, i) => {
        const appear = easeOutQuint((local - i * 0.18) / 0.4);
        ctx.font = `600 ${36 * s.textScale}px ${font}`;
        const lines = wrapLines(ctx, m.text, area.w * 0.68);
        const bw = Math.min(area.w * 0.78, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 44);
        const bh = lines.length * 48 + 36;
        if (appear <= 0) { y += bh + 24; return; }
        const right = m.side ? m.side === 'right' : i % 2 === 1; // reply right align
        const bx = right ? area.x + area.w - bw : area.x;
        ctx.save(); ctx.globalAlpha *= appear; ctx.translate((right ? 1 : -1) * (1 - appear) * 26, (1 - appear) * 14);
        ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        // Floating/two-way: solid bubble, video-r upor faint na
        ctx.fillStyle = right ? accent : (pay.floating || pay.twoWay ? 'rgba(12,14,30,0.92)' : c.surface);
        rr(ctx, bx, y, bw, bh, 22); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = right ? style.colors.onAccent : (pay.floating || pay.twoWay ? '#FFFFFF' : c.fg);
        ctx.textAlign = 'left';
        lines.forEach((l, li) => ctx.fillText(l, bx + 22, y + 42 + li * 48));
        ctx.restore();
        y += bh + 24;
      });
      if (p < 0.85) { // typing dots
        ctx.fillStyle = c.muted;
        for (let i = 0; i < 3; i++) {
          const bob = Math.sin(local * 7 + i * 1.1) * 4;
          ctx.beginPath(); ctx.arc(area.x + 26 + i * 26, Math.min(area.y + area.h - 14, y + 16 + bob), 7, 0, Math.PI * 2); ctx.fill();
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
      const value = from + (to - from) * easeOutQuint(Math.min(1, local / countSpan));
      const shown = Number.isInteger(to) ? String(Math.round(value)) : value.toFixed(1);
      const counterHeadH = drawLines(ctx, s, scene, area, local, font, 0);
      const pop = 0.92 + 0.08 * easeOutBackSoft(local / 0.5);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.38)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
      const crad = Math.max(64, Math.min(130, (area.h - counterHeadH - 14) / 2, area.w / 2 - 20)); const ccy2 = area.y + counterHeadH + (area.h - counterHeadH) / 2; ctx.fillStyle = c.surface; ctx.beginPath(); ctx.arc(cx, ccy2, crad, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.globalAlpha *= 0.75; ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, ccy2, crad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * easeOutQuint(Math.min(1, local / countSpan))); ctx.stroke();
      ctx.restore();
      // Number (% shoho) britter vitorei: font shrink, baire na.
      const counterText = shown + (pay.suffix || '');
      let counterSize = Math.min(150, crad * 1.05) * pop * s.textScale;
      ctx.font = `${style.font.weight} ${counterSize}px ${font}`;
      const counterW = ctx.measureText(counterText).width;
      const counterMaxW = crad * 1.58;
      if (counterW > counterMaxW) {
        counterSize = Math.max(30, counterSize * counterMaxW / counterW);
        ctx.font = `${style.font.weight} ${counterSize}px ${font}`;
      }
      ctx.textAlign = 'center'; ctx.fillStyle = accent;
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16;
      ctx.fillText(counterText, cx, ccy2);
      ctx.shadowBlur = 0;
      break;
    }
    case 'chart': {
      if (pay.lineChart) {
        const down = pay.direction === 'down';
        const headH3 = drawLines(ctx, s, scene, area, local, font, 0);
        const gy = area.y + Math.max(96, headH3) + 40;
        const gh = Math.max(120, area.y + area.h - gy - 64);
        const gx0 = area.x + 36, gx1 = area.x + area.w - 36;
        ctx.save(); ctx.strokeStyle = c.border; ctx.lineWidth = 1;
        for (let gi = 0; gi <= 4; gi++) { const yy = gy + (gh * gi) / 4; ctx.beginPath(); ctx.moveTo(gx0, yy); ctx.lineTo(gx1, yy); ctx.stroke(); }
        ctx.restore();
        const pts2 = [0.18, 0.34, 0.3, 0.55, 0.72, 0.95].map((v, i) => ({
          x: gx0 + (gx1 - gx0) * (i / 5),
          y: gy + gh * (1 - (down ? 1 - v : v)),
        }));
        const prog = easeOutQuint(local / 0.9);
        const upto = Math.max(1, Math.floor(prog * (pts2.length - 1)));
        ctx.save();
        ctx.strokeStyle = down ? c.wrong : accent; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(pts2[0].x, pts2[0].y);
        for (let i = 1; i <= upto; i++) ctx.lineTo(pts2[i].x, pts2[i].y);
        ctx.stroke();
        pts2.forEach((pt, i) => {
          if (i > upto) return;
          ctx.fillStyle = c.surface; ctx.beginPath(); ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = down ? c.wrong : accent; ctx.lineWidth = 4; ctx.stroke();
        });
        const last = pts2[upto];
        ctx.fillStyle = down ? c.wrong : accent;
        ctx.beginPath();
        if (down) { ctx.moveTo(last.x - 16, last.y - 6); ctx.lineTo(last.x + 18, last.y + 16); ctx.lineTo(last.x - 2, last.y + 22); }
        else { ctx.moveTo(last.x - 16, last.y + 6); ctx.lineTo(last.x + 18, last.y - 16); ctx.lineTo(last.x - 2, last.y - 22); }
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.font = `700 ${30 * s.textScale}px ${font}`; ctx.textAlign = 'center'; ctx.fillStyle = c.fg;
        ctx.fillText('আগে', gx0 + 30, gy + gh + 36);
        ctx.fillText('এখন', gx1 - 30, gy + gh + 36);
        break;
      }
      const bars = (pay.bars && pay.bars.length ? pay.bars
        : [{ label: 'আগে', value: pay.direction === 'down' ? 85 : 30 }, { label: 'এখন', value: pay.direction === 'down' ? 30 : 90 }]).slice(0, 5);
      const chartHeadH = drawLines(ctx, s, scene, area, local, font, 0);
      const chartY = area.y + Math.max(96, chartHeadH) + 44, chartH = Math.max(96, area.y + area.h - chartY - 52);
      const bw = Math.min(110, (area.w - 40) / bars.length - 26);
      const maxV = Math.max(...bars.map((b) => b.value), 1);
      ctx.save(); ctx.strokeStyle = c.border; ctx.lineWidth = 1;
      for (let gi = 0; gi <= 4; gi++) { const gy2 = chartY + (chartH * gi) / 4; ctx.beginPath(); ctx.moveTo(area.x + 8, gy2); ctx.lineTo(area.x + area.w - 8, gy2); ctx.stroke(); }
      ctx.restore();
      bars.forEach((b, i) => {
        const grow = easeOutQuint((local - 0.15 - i * 0.13) / 0.6);
        const bh = (b.value / maxV) * chartH * grow;
        const bx = area.x + 20 + i * ((area.w - 40) / bars.length) + ((area.w - 40) / bars.length - bw) / 2;
        ctx.fillStyle = i === bars.length - 1 ? accent : c.muted;
        rr(ctx, bx, chartY + chartH - bh, bw, Math.max(6, bh), 12); ctx.fill();
        let chartLabelSize = 26 * s.textScale;
        ctx.font = `600 ${chartLabelSize}px ${font}`;
        const chartSlotW = (area.w - 40) / bars.length - 8;
        const chartLabelW = ctx.measureText(b.label).width;
        if (chartLabelW > chartSlotW) { chartLabelSize = Math.max(16, chartLabelSize * chartSlotW / chartLabelW); ctx.font = `600 ${chartLabelSize}px ${font}`; }
        ctx.textAlign = 'center'; ctx.fillStyle = c.fg;
        ctx.fillText(b.label, bx + bw / 2, chartY + chartH + 30);
        ctx.fillText(String(b.value), bx + bw / 2, chartY + chartH - bh - 26);
      });
      break;
    }
    case 'toggle': {
      if (pay.beforeAfter) {
        const headH4 = drawLines(ctx, s, scene, area, local, font, 0);
        const flip2 = easeInOutCubic((p - 0.3) / 0.35);
        const py = area.y + Math.max(96, headH4) + 26;
        const ph = Math.max(150, Math.min(300, area.y + area.h - py - 20));
        const pw = (area.w - 36) / 2;
        const panel = (x: number, label: string, ok: boolean, scale: number, alpha: number) => {
          ctx.save(); ctx.globalAlpha *= alpha;
          const w = pw * scale, h = ph * scale;
          const px = x + (pw - w) / 2, pyy = py + (ph - h) / 2;
          ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
          ctx.fillStyle = c.surface; rr(ctx, px, pyy, w, h, 24); ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.strokeStyle = ok ? c.correct : c.wrong; ctx.lineWidth = 4; ctx.stroke();
          ctx.fillStyle = ok ? c.correct : c.wrong;
          ctx.beginPath(); ctx.arc(px + w / 2, pyy + h * 0.38, 40, 0, Math.PI * 2); ctx.fill();
          drawNodeIcon(ctx, ok ? 'check' : 'cross', px + w / 2, pyy + h * 0.38, 24, '#FFFFFF', font);
          ctx.fillStyle = c.fg; ctx.textAlign = 'center';
          ctx.font = `${style.font.weight} ${38 * s.textScale}px ${font}`;
          ctx.fillText(label, px + w / 2, pyy + h * 0.74);
          ctx.restore();
        };
        panel(area.x, pay.off || 'আগে', false, 1 - flip2 * 0.14, 1 - flip2 * 0.35);
        panel(area.x + pw + 36, pay.on || 'এখন', true, 0.86 + flip2 * 0.14, 0.65 + flip2 * 0.35);
        ctx.save(); ctx.translate(cx, py + ph / 2); ctx.rotate(flip2 * Math.PI);
        ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
        drawNodeIcon(ctx, 'swap', 0, 0, 19, style.colors.onAccent, font);
        ctx.restore();
        break;
      }
      const tLinesH = drawLines(ctx, s, scene, area, local, font, 0);
      const flip = easeInOutCubic((p - 0.38) / 0.24);
      const on = flip > 0.5;
      const tw = 280, th = 128, tx = cx - tw / 2, ty = Math.min(area.y + area.h - th - 62, area.y + Math.max(96, tLinesH) + 22);
      ctx.fillStyle = lerpColor(c.surface.startsWith('#') ? c.surface : '#333333', accent.startsWith('#') ? accent : '#C6F01C', flip);
      rr(ctx, tx, ty, tw, th, th / 2); ctx.fill();
      ctx.strokeStyle = c.border; ctx.lineWidth = 2; ctx.stroke();
      const knobX = tx + th / 2 + flip * (tw - th);
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
      ctx.beginPath(); ctx.arc(Math.min(tx + tw - th / 2, knobX), ty + th / 2, th / 2 - 12, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(Math.min(tx + tw - th / 2, knobX) - 18, ty + th / 2 - 24, 24, 13, -0.5, 0, Math.PI * 2); ctx.fill();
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
      const gapS = 16;
      const cardHS = Math.min(104, (area.h - gapS * (count - 1)) / count);
      let y = area.y + Math.max(0, (area.h - (cardHS * count + gapS * (count - 1))) / 2);
      for (let i = 0; i < count; i++) {
        const appear = easeOutQuint((local - i * 0.2) / 0.42);
        if (appear <= 0) break;
        const label = lineLabels[i] || words.slice(i * per, (i + 1) * per).join(' ') || `ধাপ ${i + 1}`;
        ctx.save(); ctx.globalAlpha *= appear; ctx.translate((1 - appear) * -34, 0);
        const cardH = cardHS; card(ctx, s, area.x, y, area.w, cardH);
        if (pay.list) {
          ctx.strokeStyle = accent; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(area.x + 56, y + cardH / 2, 17, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = accent;
          ctx.beginPath(); ctx.arc(area.x + 56, y + cardH / 2, 9 * (0.6 + 0.4 * easeOutBackSoft((local - i * 0.2) / 0.42)), 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = accent;
          ctx.beginPath(); ctx.arc(area.x + 56, y + cardH / 2, Math.min(30, cardH / 2 - 3) * (0.6 + 0.4 * easeOutBackSoft((local - i * 0.2) / 0.42)), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = style.colors.onAccent;
          ctx.font = `${style.font.weight} ${Math.min(34, cardH * 0.58)}px ${font}`; ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), area.x + 56, y + cardH / 2 + 2);
        }
        ctx.fillStyle = c.fg; ctx.textAlign = 'left';
        let stepSize = Math.min(34, cardH * 0.62) * s.textScale;
        ctx.font = `600 ${stepSize}px ${font}`;
        const stepMaxW = area.w - 140;
        const stepW = ctx.measureText(label).width;
        if (stepW > stepMaxW) { stepSize = Math.max(19, stepSize * stepMaxW / stepW); ctx.font = `600 ${stepSize}px ${font}`; }
        ctx.fillText(label, area.x + 110, y + cardH / 2 + 2);
        ctx.restore();
        y += cardH + gapS;
      }
      break;
    }
    case 'network': {
      if (pay.iconMode) {
        const node0 = (pay.nodes && pay.nodes[0]) || { icon: 'star', label: scene.transcript.split(/\s+/)[0] || 'ATLAS' };
        const iconName = resolveNodeIcon(node0.icon, node0.label);
        const headH2 = drawLines(ctx, s, scene, area, local, font, 0);
        const icy = area.y + Math.max(120, headH2) + 118;
        const pop2 = 0.7 + 0.3 * easeOutBackSoft(local / 0.45);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(cx, icy, 92 * pop2, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4; ctx.stroke();
        drawNodeIcon(ctx, iconName, cx, icy, 52, style.colors.onAccent, font);
        ctx.restore();
        let labSize = 44 * s.textScale;
        ctx.font = `${style.font.weight} ${labSize}px ${font}`;
        const labW = ctx.measureText(node0.label).width;
        if (labW > area.w - 40) { labSize = Math.max(24, labSize * (area.w - 40) / labW); ctx.font = `${style.font.weight} ${labSize}px ${font}`; }
        ctx.fillStyle = c.fg; ctx.textAlign = 'center';
        ctx.fillText(node0.label, cx, Math.min(area.y + area.h - 30, icy + 142));
        break;
      }
      const nodes = (pay.nodes && pay.nodes.length ? pay.nodes
        : scene.transcript.split(/\s+/).filter((w) => w.length > 3).slice(0, 4).map((label) => ({ icon: 'star', label }))).slice(0, 5);
      const headH = drawLines(ctx, s, scene, area, local, font, 0);
      const labelFont = (label: string) => {
        let size = 25 * s.textScale;
        ctx.font = `700 ${size}px ${font}`;
        const w = ctx.measureText(label).width;
        if (w > 118) { size = Math.max(17, size * 118 / w); ctx.font = `700 ${size}px ${font}`; }
        return size;
      };
      const labelWs = nodes.map((n) => { labelFont(n.label); return Math.min(184, ctx.measureText(n.label).width + 58); });
      const lay = networkLayout(area, nodes.length, headH, Math.max(...labelWs, 120), 46);
      const { cx: ncx, cy, nodeR, centreR, pts } = lay;
      pts.forEach((pt, i) => {
        const lp = easeOutQuint((local - i * 0.12) / 0.5);
        const dx = pt.x - ncx, dy = pt.y - cy, dist = Math.hypot(dx, dy) || 1;
        const sx = ncx + dx / dist * (centreR + 4), sy = cy + dy / dist * (centreR + 4);
        const ex = sx + (pt.x - dx / dist * (nodeR + 6) - sx) * lp;
        const ey = sy + (pt.y - dy / dist * (nodeR + 6) - sy) * lp;
        ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.globalAlpha *= 0.7;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.restore();
      });
      nodes.forEach((node, i) => {
        const appear = easeOutBackSoft((local - 0.1 - i * 0.14) / 0.42);
        if (appear <= 0) return;
        const icon = resolveNodeIcon(node.icon, node.label);
        const r = nodeR * Math.min(1.06, Math.max(0.01, appear));
        ctx.save(); ctx.globalAlpha *= Math.min(1, appear);
        ctx.shadowColor = 'rgba(0,0,0,0.32)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        ctx.fillStyle = c.surface;
        ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
        drawNodeIcon(ctx, icon, pts[i].x, pts[i].y, 27, accent, font);
        // Label pill radial baire: uporer node-er label upore
        const lw = labelWs[i], lh = 46;
        const base = lay.labels[i];
        const lx = Math.min(Math.max(10, base.x + (base.w - lw) / 2), STAGE_W - lw - 10);
        const ly = base.y;
        ctx.fillStyle = c.surface; rr(ctx, lx, ly, lw, lh, 16); ctx.fill();
        ctx.strokeStyle = c.border; ctx.lineWidth = 1.5; ctx.stroke();
        drawNodeIcon(ctx, icon, lx + 25, ly + lh / 2, 13, accent, font);
        labelFont(node.label);
        ctx.fillStyle = c.fg; ctx.textAlign = 'center';
        ctx.fillText(node.label, lx + lw / 2 + 16, ly + lh / 2);
        ctx.restore();
      });
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 16;
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(ncx, cy, centreR, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      drawNodeIcon(ctx, 'star', ncx, cy, 16, style.colors.onAccent, font);
      break;
    }
    case 'checks': {
      if (pay.rightWrong) {
        const rows0 = (pay.rows && pay.rows.length ? pay.rows
          : [{ text: scene.transcript || 'সঠিক উত্তর', ok: true }, { text: 'ভুল উত্তর', ok: false }]).slice(0, 2);
        const headH5 = drawLines(ctx, s, scene, area, local, font, 0);
        const py2 = area.y + Math.max(96, headH5) + 26;
        const ph2 = Math.max(170, Math.min(320, area.y + area.h - py2 - 20));
        const pw2 = (area.w - 36) / 2;
        rows0.forEach((row, i) => {
          const appear2 = easeOutBackSoft((local - i * 0.18) / 0.45);
          if (appear2 <= 0) return;
          const x = area.x + i * (pw2 + 36);
          ctx.save(); ctx.globalAlpha *= Math.min(1, appear2);
          ctx.translate(x + pw2 / 2, py2 + ph2 / 2);
          ctx.scale(0.9 + 0.1 * appear2, 0.9 + 0.1 * appear2);
          ctx.translate(-(x + pw2 / 2), -(py2 + ph2 / 2));
          ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
          ctx.fillStyle = c.surface; rr(ctx, x, py2, pw2, ph2, 24); ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.strokeStyle = row.ok ? c.correct : c.wrong; ctx.lineWidth = 4; ctx.stroke();
          const ccx2 = x + pw2 / 2, ccy3 = py2 + ph2 * 0.34;
          ctx.fillStyle = row.ok ? c.correct : c.wrong;
          ctx.beginPath(); ctx.arc(ccx2, ccy3, 46, 0, Math.PI * 2); ctx.fill();
          drawNodeIcon(ctx, row.ok ? 'check' : 'cross', ccx2, ccy3, 28, '#FFFFFF', font);
          ctx.fillStyle = row.ok ? c.correct : c.wrong; ctx.textAlign = 'center';
          ctx.font = `${style.font.weight} ${36 * s.textScale}px ${font}`;
          ctx.fillText(row.ok ? 'সঠিক' : 'ভুল', ccx2, py2 + ph2 * 0.66);
          ctx.fillStyle = c.fg;
          ctx.font = `600 ${27 * s.textScale}px ${font}`;
          wrapLines(ctx, row.text, pw2 - 36).slice(0, 2).forEach((l, li) =>
            ctx.fillText(l, ccx2, py2 + ph2 * 0.66 + 44 + li * 36));
          ctx.restore();
        });
        break;
      }
      const rows = (pay.rows && pay.rows.length ? pay.rows
        : [{ text: scene.transcript || 'সঠিক উত্তর', ok: true }]).slice(0, 5);
      const gap = 16;
      const cardH = Math.min(104, (area.h - gap * (rows.length - 1)) / rows.length);
      let y = area.y + Math.max(0, (area.h - (cardH * rows.length + gap * (rows.length - 1))) / 2);
      rows.forEach((row, i) => {
        const appear = easeOutQuint((local - i * 0.16) / 0.45);
        if (appear <= 0) { y += cardH + gap; return; }
        ctx.save(); ctx.globalAlpha *= appear; ctx.translate((1 - appear) * -36, 0);
        card(ctx, s, area.x, y, area.w, cardH);
        const ccx = area.x + 58, ccy = y + cardH / 2, cr = 27;
        const pop = 0.6 + 0.4 * easeOutBackSoft((local - i * 0.16) / 0.45);
        ctx.fillStyle = row.ok ? c.correct : c.wrong;
        ctx.beginPath(); ctx.arc(ccx, ccy, cr * pop, 0, Math.PI * 2); ctx.fill();
        // Tick draw animation: stroke aste aste ashe + pulse ring
        const tp = easeOutQuint((local - i * 0.16 - 0.14) / 0.38);
        if (tp > 0 && tp < 1) {
          ctx.save(); ctx.globalAlpha *= (1 - tp) * 0.55;
          ctx.strokeStyle = row.ok ? c.correct : c.wrong; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(ccx, ccy, cr + tp * 16, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        if (row.ok) {
          const p1 = Math.min(1, tp * 2), p2 = Math.max(0, tp * 2 - 1);
          ctx.moveTo(ccx - 12, ccy + 1);
          ctx.lineTo(ccx - 12 + 8 * p1, ccy + 1 + 8 * p1);
          if (p2 > 0) ctx.lineTo(ccx - 4 + 17 * p2, ccy + 9 - 19 * p2);
        } else {
          const p1 = Math.min(1, tp * 2), p2 = Math.max(0, tp * 2 - 1);
          ctx.moveTo(ccx - 9, ccy - 9); ctx.lineTo(ccx - 9 + 18 * p1, ccy - 9 + 18 * p1);
          if (p2 > 0) { ctx.moveTo(ccx + 9, ccy - 9); ctx.lineTo(ccx + 9 - 18 * p2, ccy - 9 + 18 * p2); }
        }
        ctx.stroke();
        ctx.fillStyle = c.fg; ctx.textAlign = 'left';
        const checkText = row.text.replace(/\n/g, ' ');
        const checkMaxW = area.w - 140;
        let checkSize = Math.min(36, cardH * 0.62) * s.textScale;
        ctx.font = `600 ${checkSize}px ${font}`;
        let checkLines = wrapLines(ctx, checkText, checkMaxW).slice(0, 2);
        while (checkLines.length > 1 && checkSize > 27) { checkSize -= 2; ctx.font = `600 ${checkSize}px ${font}`; checkLines = wrapLines(ctx, checkText, checkMaxW).slice(0, 2); }
        checkLines.forEach((l, li) => ctx.fillText(l, area.x + 112, ccy + (li - (checkLines.length - 1) / 2) * checkSize * 1.25));
        ctx.restore();
        y += cardH + gap;
      });
      break;
    }
    case 'crowd': {
      const crowdLinesH = drawLines(ctx, s, scene, area, local, font, 0);
      const vanish = pay.crowd === 'vanish';
      const cols = 7, rowsN = 4;
      for (let r = 0; r < rowsN; r++) {
        for (let col = 0; col < cols; col++) {
          const i = r * cols + col;
          const fade = vanish ? clamp01(1 - (p - (0.35 + (i % 7) * 0.07)) / 0.12) : 1;
          if (fade <= 0) continue;
          const x = area.x + 40 + col * ((area.w - 80) / (cols - 1));
          const wave = Math.sin(local * 5 + col * 0.8 + r) * 12;
          const crowdTop = area.y + Math.max(100, crowdLinesH) + 54; const crowdRowH = Math.min(66, Math.max(44, (area.y + area.h - crowdTop - 36) / Math.max(1, rowsN - 1))); const y = crowdTop + r * crowdRowH + wave * 0.5;
          ctx.save(); ctx.globalAlpha *= fade;
          ctx.fillStyle = i % 5 === 0 ? accent : c.muted;
          ctx.beginPath(); ctx.arc(x, y - 16, 16, 0, Math.PI * 2); ctx.fill();
          rr(ctx, x - 19, y + 2, 38, 32, 12); ctx.fill();
          ctx.restore();
        }
      }
      break;
    }
    case 'compose': {
      const compLinesH = drawLines(ctx, s, scene, area, local, font, 0);
      const full = pay.text || scene.transcript || '';
      const graphemes = Array.from(full); // Bangla conjunct bhangbe na
      const typed = graphemes.slice(0, Math.floor(graphemes.length * clamp01(p * 1.6))).join('');
      const sent = p > 0.78;
      const by = Math.min(area.y + area.h - 176, area.y + Math.max(96, compLinesH) + 20);
      card(ctx, s, area.x, by, area.w, 132);
      ctx.fillStyle = c.fg; ctx.textAlign = 'left';
      ctx.font = `600 ${30 * s.textScale}px ${font}`;
      const lines = wrapLines(ctx, typed + (sent ? '' : '|'), area.w - 150);
      lines.slice(0, 2).forEach((l, li) => ctx.fillText(l, area.x + 26, by + 38 + li * 38));
      ctx.fillStyle = sent ? c.correct : accent;
      ctx.beginPath(); ctx.arc(area.x + area.w - 56, by + 50, 36 * (sent ? 0.85 + 0.15 * easeOutBackSoft((p - 0.78) / 0.18) : 1), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(area.x + area.w - 70, by + 50);
      ctx.lineTo(area.x + area.w - 42, by + 35);
      ctx.lineTo(area.x + area.w - 50, by + 67);
      ctx.closePath(); ctx.fill();
      if (sent) {
        ctx.fillStyle = c.correct; ctx.textAlign = 'center';
        ctx.font = `700 ${30 * s.textScale}px ${font}`;
        ctx.fillText(pay.send || 'পাঠানো হয়েছে', cx, Math.min(area.y + area.h - 18, by + 158));
      }
      break;
    }
    default:
      drawLines(ctx, s, scene, area, local, font, 0);
  }
}
