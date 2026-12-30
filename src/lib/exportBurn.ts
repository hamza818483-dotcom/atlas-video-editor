/**
 * exportBurn.ts — burn editor overlays into canvas export frames, and an
 * honest browser-MP4 attempt via WebCodecs.
 *
 * Why this exists: the WebM export paths (ExportPanel placeholder recorder,
 * src/auto/exporter.ts CanvasWebmExporter) record a <canvas>. Anything that
 * only exists as DOM on top of the preview (Preview.tsx overlay card, text,
 * stock image) is NOT in that canvas, so it silently vanished from exports.
 * This module draws those overlays onto the export canvas itself, at the
 * same timing / position / size / opacity the preview shows, so
 * captureStream + MediaRecorder actually records them.
 *
 * Coordinate contract (matches Preview.tsx overlay rendering):
 *   x = horizontal CENTER of the overlay, percent of canvas width (0-100)
 *   y = TOP edge of the overlay, percent of canvas height (0-100)
 *   scale = multiplier on the overlay's natural size (Preview size 0.6-1.8)
 * Timing: an overlay is visible for start <= t < end (seconds, timeline
 * time), with optional fade-in/out ramps inside that window.
 *
 * MP4: WebCodecs VideoEncoder can encode H.264 (avc) in Chromium-class
 * browsers, but it produces raw samples, not a file. encodeBurnedMp4()
 * below pairs it with a small built-in MP4 muxer (ftyp/mdat/moov, avc1 +
 * avcC, stts/ctts/stss/stsc/stsz/stco) so the result is a real, playable
 * .mp4 with no new dependencies. Honest limits:
 *   - VIDEO ONLY. No audio track is muxed (that needs AudioEncoder AAC +
 *     a second trak). If the export needs sound, use the WebM path
 *     (MediaRecorder muxes Opus) or the ffmpeg route.
 *   - Feature-detected: Safari/Firefox may lack VideoEncoder or avc
 *     encode; probeAvcSupport() reports that and callers must fall back.
 *   - Frames are stepped offline (draw -> VideoFrame -> encode), so a
 *     <video> source must be seeked per frame (see makeMp4DrawFrame);
 *     it is not tied to realtime playback.
 */

export type BurnOverlayKind = 'text' | 'card' | 'icon' | 'image' | 'video';

interface BurnOverlayBase {
  id?: string;
  kind: BurnOverlayKind;
  /** Timeline seconds when the overlay appears. */
  start: number;
  /** Timeline seconds when it disappears (exclusive). May be Infinity. */
  end: number;
  /** Center-x, percent of canvas width. Default 50. */
  x?: number;
  /** Top edge, percent of canvas height. Default 12 (Preview overlay). */
  y?: number;
  /** Width, percent of canvas width. Kind-specific default. */
  widthPct?: number;
  /** Size multiplier (Preview overlay size). Default 1. */
  scale?: number;
  /** 0-1. Default 1. */
  opacity?: number;
  /** Paint order; higher draws later (on top). Default 0. */
  z?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  /** Entrance animation name from the graphics library (pop, fade-rise...). */
  anim?: string;
  rotationDeg?: number;
}

export interface BurnTextOverlay extends BurnOverlayBase {
  kind: 'text';
  text: string;
  subtext?: string;
  /** Font size as percent of canvas width. Default 6 (≈65px at 1080w). */
  fontSizePct?: number;
  color?: string;
  /** Optional pill background behind the text. */
  bg?: string;
  fontFamily?: string;
  fontWeight?: number;
  align?: 'left' | 'center' | 'right';
}

export interface BurnCardOverlay extends BurnOverlayBase {
  kind: 'card';
  title: string;
  body?: string;
  /** Single glyph shown in the accent circle (graphics library glyph). */
  glyph?: string;
  bg?: string;
  color?: string;
  accent?: string;
  fontFamily?: string;
}

export interface BurnIconOverlay extends BurnOverlayBase {
  kind: 'icon';
  glyph: string;
  label?: string;
  /** Circle diameter, percent of canvas width. Default 14. */
  sizePct?: number;
  bg?: string;
  color?: string;
  fontFamily?: string;
}

export interface BurnImageOverlay extends BurnOverlayBase {
  kind: 'image';
  /** Image/stock URL (blob:, https:, data:). Preload with preloadBurnAssets. */
  src?: string;
  /** Already-decoded source; wins over src. Video = current frame. */
  source?: CanvasImageSource & { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
  /** Width/height ratio of the drawn box. Default 16/9 (Preview stock). */
  aspect?: number;
  /** Corner radius, percent of canvas width. Default 2.5. */
  radiusPct?: number;
  label?: string;
}

export interface BurnVideoOverlay extends BurnOverlayBase {
  kind: 'video';
  /** Stock/overlay video URL. Drawn from a cached muted looping <video>;
   *  never fed to HTMLImageElement (an mp4 in an Image never decodes). */
  src?: string;
  source?: BurnImageOverlay['source'];
  aspect?: number;
  radiusPct?: number;
  label?: string;
}

export type BurnOverlay = BurnTextOverlay | BurnCardOverlay | BurnIconOverlay | BurnImageOverlay | BurnVideoOverlay;

export interface BurnDrawStats {
  /** Ids (or kind:index) actually painted this frame. */
  drawn: string[];
  /** Active overlays skipped, with why (e.g. image not loaded yet). */
  skipped: { id: string; reason: string }[];
}

const DEFAULT_FONT = "'Hind Siliguri', Inter, system-ui, sans-serif";
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Opacity envelope at timeline time t: 0 outside [start, end), fades inside. */
export function overlayOpacityAt(overlay: BurnOverlay, t: number): number {
  if (!Number.isFinite(t) || t < overlay.start || t >= overlay.end) return 0;
  let a = clamp01(overlay.opacity ?? 1);
  const fadeIn = overlay.fadeInSec ?? 0;
  if (fadeIn > 0) a *= clamp01((t - overlay.start) / fadeIn);
  const fadeOut = overlay.fadeOutSec ?? 0;
  if (fadeOut > 0 && Number.isFinite(overlay.end)) a *= clamp01((overlay.end - t) / fadeOut);
  return a;
}

export function isOverlayActive(overlay: BurnOverlay, t: number): boolean {
  return overlayOpacityAt(overlay, t) > 0;
}

/* ------------------------------------------------------------------ */
/* Image cache: src -> HTMLImageElement, loaded once, drawn when ready */
/* ------------------------------------------------------------------ */

const imageCache = new Map<string, HTMLImageElement>();

function cachedImage(src: string): HTMLImageElement {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    // Needed so cross-origin stock does not taint the canvas (a tainted
    // canvas makes captureStream/MediaRecorder throw). If the host sends
    // no CORS headers the load fails and the overlay is skipped, loudly
    // in stats, instead of poisoning the whole export.
    if (!src.startsWith('blob:') && !src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.src = src;
    imageCache.set(src, img);
  }
  return img;
}

const videoCache = new Map<string, HTMLVideoElement>();

function cachedVideo(src: string): HTMLVideoElement {
  let video = videoCache.get(src);
  if (!video) {
    video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    if (!src.startsWith('blob:') && !src.startsWith('data:')) video.crossOrigin = 'anonymous';
    video.src = src;
    videoCache.set(src, video);
  }
  return video;
}

/** Extra chrome assets preloadBurnAssets should also warm up. */
export interface BurnChromeAssets {
  background?: Partial<BurnBackgroundConfig> | null;
  logo?: Partial<BurnLogoSettings> | null;
}

/**
 * Preload every image/video overlay, background image and logo + wait for
 * webfonts, so the first recorded frame is not missing stock or falling
 * back to a system font. Call once before starting the recorder/encoder.
 * Never hangs: each asset races a timeout and lands in `failed`.
 */
export async function preloadBurnAssets(
  overlays: readonly BurnOverlay[],
  chrome?: BurnChromeAssets,
  timeoutMs = 6000,
): Promise<{ loaded: string[]; failed: string[] }> {
  const loaded: string[] = [];
  const failed: string[] = [];
  const jobs: Promise<void>[] = [];
  const waitImage = (src: string) => {
    const img = cachedImage(src);
    jobs.push(
      img.complete && img.naturalWidth > 0
        ? Promise.resolve().then(() => { loaded.push(src); })
        : new Promise<void>((resolve) => {
            const timer = setTimeout(() => { failed.push(src); resolve(); }, timeoutMs);
            img.addEventListener('load', () => { clearTimeout(timer); loaded.push(src); resolve(); }, { once: true });
            img.addEventListener('error', () => { clearTimeout(timer); failed.push(src); resolve(); }, { once: true });
          }),
    );
  };
  for (const o of overlays) {
    if ((o.kind === 'image' || o.kind === 'video') && o.src && !o.source) {
      if (o.kind === 'image') waitImage(o.src);
      else {
        const video = cachedVideo(o.src);
        const src = o.src;
        jobs.push(
          video.readyState >= 2
            ? Promise.resolve().then(() => { loaded.push(src); })
            : new Promise<void>((resolve) => {
                const timer = setTimeout(() => { failed.push(src); resolve(); }, timeoutMs);
                video.addEventListener('canplay', () => { clearTimeout(timer); loaded.push(src); resolve(); }, { once: true });
                video.addEventListener('error', () => { clearTimeout(timer); failed.push(src); resolve(); }, { once: true });
              }),
        );
      }
    }
  }
  const bg = chrome?.background ? normalizeBurnBackground(chrome.background) : null;
  if (bg && (bg.kind === 'image' || bg.kind === 'blur') && bg.imageUrl) waitImage(bg.imageUrl);
  const logo = chrome?.logo ? normalizeBurnLogo(chrome.logo) : null;
  if (logo?.enabled && logo.logoUrl) waitImage(logo.logoUrl);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    jobs.push((async () => { await document.fonts.ready; })());
  }
  await Promise.all(jobs);
  return { loaded, failed };
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const trial = `${line} ${words[i]}`;
      if (ctx.measureText(trial).width <= maxWidth || line === '') line = trial;
      else { lines.push(line); line = words[i]; }
    }
    lines.push(line);
  }
  return lines;
}

/** Entrance transform for graphics-library anim names. p = 0..1 progress. */
function entrance(anim: string | undefined, p: number, t: number): { scale: number; dxPct: number; dyPct: number; alpha: number } {
  const eased = 1 - Math.pow(1 - p, 3);
  switch ((anim || '').toLowerCase()) {
    case 'pop':
    case 'icon-pop':
    case 'bounce':
    case 'elastic':
    case 'rotate-in':
    case 'flip':
    case 'zoom-punch': {
      const back = 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2); // easeOutBack-ish, overshoots
      return { scale: 0.75 + 0.25 * Math.max(0, back), dxPct: 0, dyPct: 0, alpha: eased };
    }
    case 'fade':
    case 'blur-zoom':
      return { scale: 0.96 + 0.04 * eased, dxPct: 0, dyPct: 0, alpha: eased };
    case 'fade-rise':
    case 'stagger':
    case 'typewriter':
    case 'letter-stagger':
      return { scale: 1, dxPct: 0, dyPct: (1 - eased) * 3, alpha: eased };
    case 'slide':
    case 'wipe':
    case 'draw':
    case 'card-wipe':
      return { scale: 1, dxPct: (1 - eased) * -6, dyPct: 0, alpha: eased };
    case 'pulse':
      return { scale: 1 + 0.04 * Math.sin(t * Math.PI * 2), dxPct: 0, dyPct: 0, alpha: 1 };
    default:
      return { scale: 1, dxPct: 0, dyPct: 0, alpha: 1 };
  }
}

function drawText(ctx: CanvasRenderingContext2D, o: BurnTextOverlay, w: number, h: number): void {
  const fontPx = ((o.fontSizePct ?? 6) / 100) * w;
  const maxW = ((o.widthPct ?? 86) / 100) * w;
  const family = o.fontFamily || DEFAULT_FONT;
  ctx.font = `${o.fontWeight ?? 800} ${fontPx}px ${family}`;
  const lines = wrapText(ctx, o.text, maxW);
  const subPx = fontPx * 0.55;
  const lineH = fontPx * 1.15;
  const blockH = lines.length * lineH + (o.subtext ? subPx * 1.5 : 0);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  const cx = ((o.x ?? 50) / 100) * w;
  const top = ((o.y ?? 12) / 100) * h;
  if (o.bg) {
    ctx.fillStyle = o.bg;
    roundRectPath(ctx, cx - widest / 2 - fontPx * 0.6, top - fontPx * 0.35, widest + fontPx * 1.2, blockH + fontPx * 0.7, fontPx * 0.45);
    ctx.fill();
  }
  ctx.fillStyle = o.color || '#ffffff';
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = fontPx * 0.18;
  ctx.shadowOffsetY = fontPx * 0.05;
  const tx = o.align === 'left' ? cx - maxW / 2 : o.align === 'right' ? cx + maxW / 2 : cx;
  lines.forEach((line, i) => ctx.fillText(line, tx, top + i * lineH, maxW));
  if (o.subtext) {
    ctx.font = `600 ${subPx}px ${family}`;
    ctx.fillText(o.subtext, tx, top + lines.length * lineH + subPx * 0.35, maxW);
  }
}

function drawCard(ctx: CanvasRenderingContext2D, o: BurnCardOverlay, w: number, h: number): void {
  const cardW = ((o.widthPct ?? 72) / 100) * w;
  const u = w / 1080; // design unit, same convention as ExportPanel
  const pad = 34 * u;
  const glyphD = o.glyph ? 84 * u : 0;
  const family = o.fontFamily || DEFAULT_FONT;
  const titlePx = 46 * u;
  const bodyPx = 34 * u;
  ctx.font = `800 ${titlePx}px ${family}`;
  const textW = cardW - pad * 2 - (glyphD ? glyphD + 24 * u : 0);
  const titleLines = wrapText(ctx, o.title, textW).slice(0, 3);
  ctx.font = `500 ${bodyPx}px ${family}`;
  const bodyLines = o.body ? wrapText(ctx, o.body, textW).slice(0, 3) : [];
  const cardH = Math.max(
    pad * 2 + titleLines.length * titlePx * 1.18 + (bodyLines.length ? 10 * u + bodyLines.length * bodyPx * 1.25 : 0),
    glyphD + pad * 2,
  );
  const cx = ((o.x ?? 50) / 100) * w;
  const x0 = cx - cardW / 2;
  const y0 = ((o.y ?? 12) / 100) * h;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 28 * u;
  ctx.shadowOffsetY = 10 * u;
  ctx.fillStyle = o.bg || 'rgba(255,255,255,0.96)';
  roundRectPath(ctx, x0, y0, cardW, cardH, 30 * u);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  let tx = x0 + pad;
  if (o.glyph) {
    ctx.fillStyle = o.accent || '#FF8A50';
    ctx.beginPath();
    ctx.arc(x0 + pad + glyphD / 2, y0 + cardH / 2, glyphD / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${glyphD * 0.52}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.glyph, x0 + pad + glyphD / 2, y0 + cardH / 2 + 2 * u);
    tx += glyphD + 24 * u;
  }
  ctx.fillStyle = o.color || '#111827';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${titlePx}px ${family}`;
  titleLines.forEach((line, i) => ctx.fillText(line, tx, y0 + pad + i * titlePx * 1.18, textW));
  if (bodyLines.length) {
    ctx.font = `500 ${bodyPx}px ${family}`;
    ctx.globalAlpha *= 0.75;
    const by = y0 + pad + titleLines.length * titlePx * 1.18 + 10 * u;
    bodyLines.forEach((line, i) => ctx.fillText(line, tx, by + i * bodyPx * 1.25, textW));
  }
}

function drawIcon(ctx: CanvasRenderingContext2D, o: BurnIconOverlay, w: number, h: number): void {
  const d = ((o.sizePct ?? o.widthPct ?? 14) / 100) * w;
  const cx = ((o.x ?? 50) / 100) * w;
  const top = ((o.y ?? 12) / 100) * h;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = d * 0.16;
  ctx.shadowOffsetY = d * 0.06;
  ctx.fillStyle = o.bg || '#FF8A50';
  ctx.beginPath();
  ctx.arc(cx, top + d / 2, d / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = o.color || '#ffffff';
  ctx.font = `800 ${d * 0.52}px ${o.fontFamily || DEFAULT_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(o.glyph, cx, top + d / 2 + d * 0.02);
  if (o.label) {
    ctx.font = `700 ${d * 0.24}px ${o.fontFamily || DEFAULT_FONT}`;
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = d * 0.06;
    ctx.fillText(o.label, cx, top + d + d * 0.1, w * 0.8);
  }
}

function sourceSize(src: BurnSource | BurnImageOverlay['source']): { sw: number; sh: number } {
  if (!src) return { sw: 0, sh: 0 };
  return {
    sw: src.videoWidth || src.naturalWidth || src.width || 0,
    sh: src.videoHeight || src.naturalHeight || src.height || 0,
  };
}

/** Returns false when the image/video is not decoded yet (caller records a skip). */
function drawImage(ctx: CanvasRenderingContext2D, o: BurnImageOverlay | BurnVideoOverlay, w: number, h: number): boolean {
  const source = o.source || (o.src ? (o.kind === 'video' ? cachedVideo(o.src) : cachedImage(o.src)) : undefined);
  // Overlay stock plays muted+looping under the timeline clock (realtime
  // capture); a paused element would burn one frozen frame.
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement && source.paused && source.readyState >= 2) {
    void source.play().catch(() => {});
  }
  if (!source) return false;
  const { sw, sh } = sourceSize(source as BurnImageOverlay['source']);
  if (!sw || !sh) return false;
  const boxW = ((o.widthPct ?? 56) / 100) * w;
  const boxH = boxW / (o.aspect ?? 16 / 9);
  const cx = ((o.x ?? 50) / 100) * w;
  const x0 = cx - boxW / 2;
  const y0 = ((o.y ?? 12) / 100) * h;
  // Cover-crop the source into the box (Preview uses object-cover).
  const scale = Math.max(boxW / sw, boxH / sh);
  const cropW = boxW / scale;
  const cropH = boxH / scale;
  ctx.save();
  roundRectPath(ctx, x0, y0, boxW, boxH, ((o.radiusPct ?? 2.5) / 100) * w);
  ctx.clip();
  ctx.drawImage(source, (sw - cropW) / 2, (sh - cropH) / 2, cropW, cropH, x0, y0, boxW, boxH);
  ctx.restore();
  if (o.label) {
    const px = w * 0.032;
    ctx.font = `700 ${px}px ${DEFAULT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = px * 0.25;
    ctx.fillText(o.label, cx, y0 + boxH + px * 0.4, boxW);
  }
  return true;
}

/**
 * Paint every overlay active at timeline time `timeSec` onto ctx.
 * Canvas size is read from ctx.canvas, so position/size scale with the
 * export resolution automatically. Returns what was drawn/skipped so the
 * caller can warn instead of silently shipping a missing overlay.
 */
export function drawOverlays(
  ctx: CanvasRenderingContext2D,
  overlays: readonly BurnOverlay[],
  timeSec: number,
): BurnDrawStats {
  const { width: w, height: h } = ctx.canvas;
  const stats: BurnDrawStats = { drawn: [], skipped: [] };
  const ordered = overlays
    .map((o, i) => ({ o, i }))
    .sort((a, b) => (a.o.z ?? 0) - (b.o.z ?? 0) || a.i - b.i);
  for (const { o, i } of ordered) {
    const id = o.id || `${o.kind}:${i}`;
    const alpha = overlayOpacityAt(o, timeSec);
    if (alpha <= 0) continue;
    const p = clamp01((timeSec - o.start) / 0.35);
    const ent = entrance(o.anim, p, timeSec);
    const cx = ((o.x ?? 50) / 100) * w + (ent.dxPct / 100) * w;
    const top = ((o.y ?? 12) / 100) * h + (ent.dyPct / 100) * h;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha * ent.alpha);
    // Scale/rotate around the overlay's top-center anchor (Preview parity:
    // translateX(-50%) scale(size) with default transform-origin center is
    // close enough visually; top-center keeps y meaning stable).
    ctx.translate(cx, top);
    ctx.rotate(((o.rotationDeg ?? 0) * Math.PI) / 180);
    const s = (o.scale ?? 1) * ent.scale;
    ctx.scale(s, s);
    ctx.translate(-cx, -top);
    let ok = true;
    if (o.kind === 'text') drawText(ctx, o, w, h);
    else if (o.kind === 'card') drawCard(ctx, o, w, h);
    else if (o.kind === 'icon') drawIcon(ctx, o, w, h);
    else ok = drawImage(ctx, o, w, h);
    ctx.restore();
    if (ok) stats.drawn.push(id);
    else stats.skipped.push({ id, reason: 'image source not loaded/decoded yet — call preloadBurnAssets() before recording' });
  }
  return stats;
}

/** Draw a video frame cover/contain-fit into the canvas (object-cover parity). */
export function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  fit: 'cover' | 'contain' = 'cover',
): boolean {
  const { width: w, height: h } = ctx.canvas;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || video.readyState < 2) return false;
  const scale = fit === 'cover' ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return true;
}

export interface BurnFrameOptions {
  ctx: CanvasRenderingContext2D;
  video?: HTMLVideoElement | null;
  overlays: readonly BurnOverlay[];
  /** Timeline time for this frame, seconds. */
  timeSec: number;
  fit?: 'cover' | 'contain';
  /** Fill before drawing (letterbox / no-video). Default '#000000'.
   *  Ignored when backgroundCfg is set. */
  background?: string;
  /** User background (BackgroundPanel config). Painted first; kind:'blur'
   *  derives from the video element when present. */
  backgroundCfg?: Partial<BurnBackgroundConfig> | null;
  logo?: Partial<BurnLogoSettings> | null;
  progressBar?: Partial<BurnProgressSettings> | null;
  /** Timeline duration for progressBar fill. Default: timeSec (full). */
  durationSec?: number;
}

/** One full export frame: background + video + burned overlays. */
export function drawBurnFrame(opts: BurnFrameOptions): BurnDrawStats {
  const { ctx } = opts;
  if (opts.backgroundCfg) {
    drawBackground(ctx, opts.backgroundCfg, opts.video || null);
  } else {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = opts.background || '#000000';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
  if (opts.video) drawVideoFrame(ctx, opts.video, opts.fit || 'cover');
  const stats = drawOverlays(ctx, opts.overlays, opts.timeSec);
  if (opts.logo && !drawLogo(ctx, opts.logo)) {
    stats.skipped.push({ id: 'logo', reason: 'logo image not loaded/decoded yet — call preloadBurnAssets() before recording' });
  }
  if (opts.progressBar) {
    const duration = opts.durationSec && opts.durationSec > 0 ? opts.durationSec : opts.timeSec;
    drawProgressBar(ctx, opts.progressBar, duration > 0 ? opts.timeSec / duration : 0);
  }
  return stats;
}

export interface BurnDrawFrameFactoryOptions {
  canvas: HTMLCanvasElement;
  video?: HTMLVideoElement | null;
  overlays: readonly BurnOverlay[] | (() => readonly BurnOverlay[]);
  fit?: 'cover' | 'contain';
  background?: string;
  backgroundCfg?: Partial<BurnBackgroundConfig> | null;
  logo?: Partial<BurnLogoSettings> | null;
  progressBar?: Partial<BurnProgressSettings> | null;
  durationSec?: number;
  /** Timeline offset when there is no video clock. Default 0. */
  startOffsetSec?: number;
  onStats?: (stats: BurnDrawStats, timeSec: number) => void;
}

/**
 * Returns a drawFrame(elapsedMs) callback shaped exactly like the one
 * CanvasWebmExporter (src/auto/exporter.ts) and ExportPanel's rAF tick
 * call. Overlay timing follows the VIDEO clock when a video is given
 * (so pauses/seeks stay in sync), else recorded elapsed time.
 *
 *   const exporter = new CanvasWebmExporter({
 *     canvas, fps: 30, durationMs, audioStream,
 *     drawFrame: createBurnDrawFrame({ canvas, video, overlays }),
 *   });
 */
export function createBurnDrawFrame(opts: BurnDrawFrameFactoryOptions): (elapsedMs: number) => void {
  const ctx = opts.canvas.getContext('2d');
  if (!ctx) throw new Error('exportBurn: canvas has no 2d context');
  return (elapsedMs: number) => {
    const timeSec = opts.video
      ? opts.video.currentTime
      : (opts.startOffsetSec ?? 0) + elapsedMs / 1000;
    const overlays = typeof opts.overlays === 'function' ? opts.overlays() : opts.overlays;
    const stats = drawBurnFrame({ ctx, video: opts.video, overlays, timeSec, fit: opts.fit, background: opts.background, backgroundCfg: opts.backgroundCfg, logo: opts.logo, progressBar: opts.progressBar, durationSec: opts.durationSec });
    opts.onStats?.(stats, timeSec);
  };
}

/* ------------------------------------------------------------------ */
/* Chrome burn: background / logo watermark / progress bar             */
/*                                                                     */
/* Config shapes mirror BackgroundPanel / LogoWatermarkPanel /         */
/* ProgressBarPanel structurally (panel objects assign directly), but  */
/* live here so lib/ never imports a React component. Painters mirror  */
/* the panels' CSS geometry so preview == export. Panel px values     */
/* (thickness, textSize, blur) were designed against a ~720px-wide    */
/* preview; they scale by canvasWidth/720. Percent geometry is exact. */
/* ------------------------------------------------------------------ */

export interface BurnBackgroundConfig {
  kind: 'blur' | 'gradient' | 'solid' | 'image';
  blurAmount: number; blurBrightness: number; blurSaturation: number; blurScale: number;
  gradientType: 'linear' | 'radial'; gradientFrom: string; gradientVia: string;
  useGradientVia: boolean; gradientTo: string; gradientAngle: number;
  solidColor: string;
  imageUrl: string; imageFit: 'cover' | 'contain' | 'fill';
  imagePositionX: number; imagePositionY: number;
  overlayOpacity: number;
}

export const DEFAULT_BURN_BACKGROUND: BurnBackgroundConfig = {
  kind: 'blur', blurAmount: 32, blurBrightness: 82, blurSaturation: 120, blurScale: 118,
  gradientType: 'linear', gradientFrom: '#064e3b', gradientVia: '#059669',
  useGradientVia: false, gradientTo: '#0f172a', gradientAngle: 135,
  solidColor: '#0f172a', imageUrl: '', imageFit: 'cover',
  imagePositionX: 50, imagePositionY: 50, overlayOpacity: 0,
};

export interface BurnLogoSettings {
  enabled: boolean; logoUrl: string;
  corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  offsetX: number; offsetY: number; size: number; opacity: number;
  watermarkText: string; textSize: number;
}

export const DEFAULT_BURN_LOGO: BurnLogoSettings = {
  enabled: true, logoUrl: '/logo.png', corner: 'bottom-right',
  offsetX: 3, offsetY: 4, size: 14, opacity: 0.85, watermarkText: 'ATLAS', textSize: 14,
};

export interface BurnProgressChapter { label: string; start: number }

export interface BurnProgressSettings {
  enabled: boolean;
  style: 'thick' | 'thin' | 'segmented' | 'chapter';
  position: 'top' | 'bottom';
  color: string; trackColor: string; thickness: number; offset: number;
  inset: number; opacity: number; rounded: boolean;
  showPercentage: boolean; showChapterLabel: boolean;
  segments: number; chapters: BurnProgressChapter[];
}

export const DEFAULT_BURN_PROGRESS: BurnProgressSettings = {
  enabled: true, style: 'thick', position: 'bottom',
  color: '#f97316', trackColor: '#ffffff', thickness: 10, offset: 0,
  inset: 0, opacity: 1, rounded: false, showPercentage: false,
  showChapterLabel: true, segments: 12,
  chapters: [
    { label: 'Intro', start: 0 }, { label: 'Concept', start: 25 },
    { label: 'Example', start: 55 }, { label: 'Summary', start: 85 },
  ],
};

const clampNum = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
const hexOr = (v: unknown, fallback: string) => (isHex(v) ? v.trim().toLowerCase() : fallback);
const hexRgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

export function normalizeBurnBackground(input?: Partial<BurnBackgroundConfig> | null): BurnBackgroundConfig {
  const d = DEFAULT_BURN_BACKGROUND;
  const s = { ...d, ...(input ?? {}) };
  return {
    kind: (['blur', 'gradient', 'solid', 'image'] as const).includes(s.kind) ? s.kind : d.kind,
    blurAmount: clampNum(s.blurAmount, 0, 80, d.blurAmount),
    blurBrightness: clampNum(s.blurBrightness, 30, 130, d.blurBrightness),
    blurSaturation: clampNum(s.blurSaturation, 0, 200, d.blurSaturation),
    blurScale: clampNum(s.blurScale, 100, 160, d.blurScale),
    gradientType: s.gradientType === 'radial' ? 'radial' : 'linear',
    gradientFrom: hexOr(s.gradientFrom, d.gradientFrom),
    gradientVia: hexOr(s.gradientVia, d.gradientVia),
    useGradientVia: s.useGradientVia === true,
    gradientTo: hexOr(s.gradientTo, d.gradientTo),
    gradientAngle: clampNum(s.gradientAngle, 0, 360, d.gradientAngle),
    solidColor: hexOr(s.solidColor, d.solidColor),
    imageUrl: typeof s.imageUrl === 'string' ? s.imageUrl : '',
    imageFit: (['cover', 'contain', 'fill'] as const).includes(s.imageFit) ? s.imageFit : 'cover',
    imagePositionX: clampNum(s.imagePositionX, 0, 100, 50),
    imagePositionY: clampNum(s.imagePositionY, 0, 100, 50),
    overlayOpacity: clampNum(s.overlayOpacity, 0, 80, 0),
  };
}

export function normalizeBurnLogo(input?: Partial<BurnLogoSettings> | null): BurnLogoSettings {
  const d = DEFAULT_BURN_LOGO;
  const s = { ...d, ...(input ?? {}) };
  const corners: BurnLogoSettings['corner'][] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'];
  return {
    enabled: s.enabled !== false,
    logoUrl: typeof s.logoUrl === 'string' ? s.logoUrl : d.logoUrl,
    corner: corners.includes(s.corner) ? s.corner : d.corner,
    offsetX: clampNum(s.offsetX, 0, 25, d.offsetX),
    offsetY: clampNum(s.offsetY, 0, 25, d.offsetY),
    size: clampNum(s.size, 4, 40, d.size),
    opacity: clampNum(s.opacity, 0, 1, d.opacity),
    watermarkText: typeof s.watermarkText === 'string' ? s.watermarkText : '',
    textSize: clampNum(s.textSize, 10, 32, d.textSize),
  };
}

export function normalizeBurnProgress(input?: Partial<BurnProgressSettings> | null): BurnProgressSettings {
  const d = DEFAULT_BURN_PROGRESS;
  const s = { ...d, ...(input ?? {}) };
  const rawChapters = Array.isArray(s.chapters) && s.chapters.length ? s.chapters : d.chapters;
  const seen = new Set<number>();
  const chapters = rawChapters
    .filter((c) => Boolean(c) && typeof c === 'object')
    .map((c) => ({ label: typeof c.label === 'string' ? c.label.slice(0, 40) : '', start: Math.round(clampNum(c.start, 0, 99, 0)) }))
    .sort((a, b) => a.start - b.start)
    .filter((c) => (seen.has(c.start) ? false : (seen.add(c.start), true)))
    .slice(0, 12);
  if (!chapters.length) chapters.push({ label: 'Intro', start: 0 });
  chapters[0] = { ...chapters[0], start: 0 };
  return {
    enabled: s.enabled !== false,
    style: (['thick', 'thin', 'segmented', 'chapter'] as const).includes(s.style) ? s.style : d.style,
    position: s.position === 'top' ? 'top' : 'bottom',
    color: hexOr(s.color, d.color),
    trackColor: hexOr(s.trackColor, d.trackColor),
    thickness: Math.round(clampNum(s.thickness, 2, 24, d.thickness)),
    offset: Math.round(clampNum(s.offset, 0, 64, d.offset)),
    inset: clampNum(s.inset, 0, 10, d.inset),
    opacity: clampNum(s.opacity, 0, 1, d.opacity),
    rounded: s.rounded === true,
    showPercentage: s.showPercentage === true,
    showChapterLabel: s.showChapterLabel !== false,
    segments: Math.round(clampNum(s.segments, 3, 40, d.segments)),
    chapters,
  };
}

function paintGradient(ctx: CanvasRenderingContext2D, cfg: BurnBackgroundConfig, w: number, h: number) {
  let g: CanvasGradient;
  if (cfg.gradientType === 'radial') {
    // Panel: radial-gradient(circle at 50% 38%, ...)
    g = ctx.createRadialGradient(w / 2, h * 0.38, 0, w / 2, h * 0.38, Math.hypot(w, h) / 2);
  } else {
    // CSS linear-gradient angle: 0deg = to top, 90deg = to right.
    const rad = ((cfg.gradientAngle - 90) * Math.PI) / 180;
    const dx = Math.cos(rad) * (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
    const dy = Math.sin(rad) * (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
    g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  }
  g.addColorStop(0, cfg.gradientFrom);
  if (cfg.useGradientVia) g.addColorStop(0.52, cfg.gradientVia);
  g.addColorStop(1, cfg.gradientTo);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export type BurnSource = { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };

function paintSourceFit(
  ctx: CanvasRenderingContext2D, source: BurnSource, w: number, h: number,
  fit: 'cover' | 'contain' | 'fill', posX: number, posY: number, extraScale = 1,
): boolean {
  const { sw, sh } = sourceSize(source);
  if (!sw || !sh) return false;
  if (fit === 'fill') { ctx.drawImage(source as CanvasImageSource, 0, 0, w, h); return true; }
  const scale = (fit === 'cover' ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh)) * extraScale;
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(source as CanvasImageSource, ((w - dw) * posX) / 100, ((h - dh) * posY) / 100, dw, dh);
  return true;
}

/**
 * Paint the user background over the whole canvas (first layer).
 * `source` is the current visual clip element for kind:'blur' (falls back
 * to cfg.imageUrl, then to the gradient — canvas is never left blank).
 * Returns false only when an image/blur source was wanted but not decoded
 * yet (gradient fallback was painted instead).
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  input: Partial<BurnBackgroundConfig>,
  source?: BurnSource | null,
): boolean {
  const cfg = normalizeBurnBackground(input);
  const { width: w, height: h } = ctx.canvas;
  const unit = w / 720;
  ctx.save();
  let ok = true;
  if (cfg.kind === 'solid') {
    ctx.fillStyle = cfg.solidColor;
    ctx.fillRect(0, 0, w, h);
  } else if (cfg.kind === 'gradient') {
    paintGradient(ctx, cfg, w, h);
  } else if (cfg.kind === 'image') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    if (cfg.imageUrl) {
      ok = paintSourceFit(ctx, cachedImage(cfg.imageUrl), w, h, cfg.imageFit, cfg.imagePositionX, cfg.imagePositionY);
      if (!ok) paintGradient(ctx, cfg, w, h);
    } else {
      paintGradient(ctx, cfg, w, h);
      ok = false;
    }
  } else {
    // blur: blurred cover copy of the source frame, scaled up to hide edges.
    const src: BurnSource | undefined = source || (cfg.imageUrl ? cachedImage(cfg.imageUrl) : undefined);
    const { sw, sh } = src ? sourceSize(src) : { sw: 0, sh: 0 };
    if (src && sw && sh) {
      ctx.filter = `blur(${cfg.blurAmount * unit}px) brightness(${cfg.blurBrightness}%) saturate(${cfg.blurSaturation}%)`;
      paintSourceFit(ctx, src, w, h, 'cover', 50, 50, cfg.blurScale / 100);
      ctx.filter = 'none';
    } else {
      paintGradient(ctx, cfg, w, h);
      ok = false;
    }
  }
  if ((cfg.kind === 'image' || cfg.kind === 'blur') && cfg.overlayOpacity > 0) {
    ctx.fillStyle = `rgba(0,0,0,${cfg.overlayOpacity / 100})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  return ok;
}

/** Corner geometry for the logo box (exported for tests / hit-testing). */
export function logoBox(
  input: Partial<BurnLogoSettings>, w: number, h: number, imageAspect = 1,
): { x: number; y: number; width: number; height: number } {
  const s = normalizeBurnLogo(input);
  const width = (s.size / 100) * w;
  const height = width / (imageAspect > 0 ? imageAspect : 1);
  const offX = (s.offsetX / 100) * w;
  const offY = (s.offsetY / 100) * h;
  if (s.corner === 'center') {
    return { x: w / 2 + offX - width / 2, y: h / 2 + offY - height / 2, width, height };
  }
  return {
    x: s.corner.endsWith('right') ? w - offX - width : offX,
    y: s.corner.startsWith('bottom') ? h - offY - height : offY,
    width, height,
  };
}

/**
 * Paint logo image + watermark text under it (panel geometry).
 * Returns false when enabled but the logo image is not decoded yet
 * (text still painted); true when disabled or fully painted.
 */
export function drawLogo(
  ctx: CanvasRenderingContext2D,
  input: Partial<BurnLogoSettings>,
  image?: BurnSource | null,
): boolean {
  const s = normalizeBurnLogo(input);
  if (!s.enabled) return true;
  const { width: w, height: h } = ctx.canvas;
  const unit = w / 720;
  const img: BurnSource | undefined = image || (s.logoUrl ? cachedImage(s.logoUrl) : undefined);
  const { sw, sh } = img ? sourceSize(img) : { sw: 0, sh: 0 };
  const textPx = s.textSize * unit;
  const textH = s.watermarkText.trim() ? textPx * 1.2 + 4 * unit : 0;
  // Reserve text height inside the corner box so bottom corners stay inset.
  const box = logoBox(s, w, h, sw && sh ? sw / sh : 1);
  if (s.corner.startsWith('bottom')) box.y -= textH;
  if (s.corner === 'center') box.y -= textH / 2;
  ctx.save();
  ctx.globalAlpha = s.opacity;
  let ok = true;
  if (img && sw && sh) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 3 * unit;
    ctx.shadowOffsetY = 1 * unit;
    ctx.drawImage(img as CanvasImageSource, box.x, box.y, box.width, box.height);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  } else if (s.logoUrl) {
    ok = false;
  }
  if (s.watermarkText.trim()) {
    ctx.font = `600 ${textPx}px ${DEFAULT_FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 3 * unit;
    ctx.shadowOffsetY = 1 * unit;
    ctx.textBaseline = 'top';
    const isRight = s.corner.endsWith('right');
    ctx.textAlign = s.corner === 'center' ? 'center' : isRight ? 'right' : 'left';
    const tx = s.corner === 'center' ? box.x + box.width / 2 : isRight ? box.x + box.width : box.x;
    ctx.fillText(s.watermarkText, tx, box.y + box.height + 4 * unit, box.width);
  }
  ctx.restore();
  return ok;
}

/** Filled width in px for a progress value (exported for tests). */
export function progressFillWidth(progress01: number, trackWidth: number): number {
  return clamp01(progress01) * Math.max(0, trackWidth);
}

/**
 * Paint the progress bar at progress01 (0..1 of timeline duration).
 * Styles: thick / thin / segmented / chapter (+labels, % pill) —
 * same geometry/colours as ProgressBarPanel's DOM renderer.
 */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  input: Partial<BurnProgressSettings>,
  progress01: number,
): boolean {
  const s = normalizeBurnProgress(input);
  if (!s.enabled) return true;
  const { width: w, height: h } = ctx.canvas;
  const unit = w / 720;
  const p = clamp01(progress01) * 100;
  const thickness = s.thickness * unit;
  const offset = s.offset * unit;
  const x0 = (s.inset / 100) * w;
  const trackW = w - x0 * 2;
  const radius = s.rounded ? thickness / 2 : 2 * unit;
  const labelH = s.style === 'chapter' && s.showChapterLabel ? 13 * unit : 0;
  const blockH = thickness + labelH;
  const blockY = s.position === 'bottom' ? h - offset - blockH : offset;
  // Labels sit away from the pinned edge (panel parity).
  const barY = s.position === 'bottom' ? blockY + labelH : blockY;
  const labelY = s.position === 'bottom' ? blockY : blockY + thickness + 2 * unit;
  const trackBg = hexRgba(s.trackColor, 0.35);
  const paintTrack = (x: number, width: number, fill01: number) => {
    if (width <= 0) return;
    ctx.fillStyle = trackBg;
    roundRectPath(ctx, x, barY, width, thickness, radius);
    ctx.fill();
    const fillW = progressFillWidth(fill01, width);
    if (fillW > 0) {
      ctx.save();
      roundRectPath(ctx, x, barY, width, thickness, radius);
      ctx.clip();
      ctx.fillStyle = s.color;
      ctx.fillRect(x, barY, fillW, thickness);
      ctx.restore();
    }
  };
  ctx.save();
  ctx.globalAlpha = s.opacity;
  if (s.style === 'segmented') {
    const gap = (s.segments > 20 ? 2 : 4) * unit;
    const segW = (trackW - gap * (s.segments - 1)) / s.segments;
    for (let i = 0; i < s.segments; i += 1) {
      paintTrack(x0 + i * (segW + gap), segW, clamp01((p / 100) * s.segments - i));
    }
  } else if (s.style === 'chapter') {
    const gap = 3 * unit;
    const spans = s.chapters.map((c, i) => ({ ...c, end: i + 1 < s.chapters.length ? s.chapters[i + 1].start : 100 }));
    let current = 0;
    spans.forEach((c, i) => { if (p >= c.start) current = i; });
    spans.forEach((c, i) => {
      const x = x0 + (c.start / 100) * trackW + (i > 0 ? gap / 2 : 0);
      const width = ((c.end - c.start) / 100) * trackW - (i > 0 ? gap / 2 : 0) - (i < spans.length - 1 ? gap / 2 : 0);
      paintTrack(x, width, c.end > c.start ? (p - c.start) / (c.end - c.start) : 0);
      if (s.showChapterLabel) {
        ctx.font = `${i === current ? 700 : 500} ${10 * unit}px ${DEFAULT_FONT}`;
        ctx.fillStyle = i === current ? s.color : 'rgba(255,255,255,0.65)';
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 2 * unit;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(c.label || `Chapter ${i + 1}`, x, labelY, Math.max(0, width));
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
      }
    });
  } else {
    paintTrack(x0, trackW, p / 100);
  }
  if (s.showPercentage) {
    const label = `${Math.round(p)}%`;
    const fontPx = 11 * unit;
    ctx.font = `600 ${fontPx}px ${DEFAULT_FONT}`;
    const pillW = ctx.measureText(label).width + 16 * unit;
    const pillH = fontPx + 8 * unit;
    const pillX = x0 + trackW - pillW;
    const pillY = s.position === 'bottom' ? barY - pillH - 6 * unit : barY + thickness + 6 * unit;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2);
  }
  ctx.restore();
  return true;
}

/* ------------------------------------------------------------------ */
/* Adapters from existing editor state                                 */
/* ------------------------------------------------------------------ */

/**
 * The single graphic overlay Preview.tsx persists in localStorage
 * ('atlas-overlay': {title,glyph,anim,sfx,size,x,y,start,end,videoUrl}).
 * Returns it as a burnable card (+ stock video as image box when present),
 * or null when the user has no overlay placed.
 */
export function readStoredPreviewOverlays(): BurnOverlay[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem('atlas-overlay');
    if (!raw) return [];
    const o = JSON.parse(raw) as {
      title?: string; glyph?: string; anim?: string; size?: number;
      x?: number; y?: number; start?: number; end?: number; videoUrl?: string;
      kind?: string;
    };
    if (!o || (!o.title && !o.videoUrl && !o.glyph)) return [];
    const start = typeof o.start === 'number' ? o.start : 0;
    const end = typeof o.end === 'number' ? o.end : (typeof o.start === 'number' ? start + 4 : Infinity);
    const out: BurnOverlay[] = [];
    if (o.videoUrl) {
      // Stock overlay is a video: kind 'video' (cached <video>), never
      // 'image' — an mp4 fed to HTMLImageElement never decodes.
      out.push({
        id: 'preview-stock', kind: 'video', src: o.videoUrl,
        start, end, x: o.x ?? 50, y: o.y ?? 12, scale: o.size ?? 1, anim: o.anim, z: 1,
      });
    }
    if (o.kind === 'icon' || (!o.title && o.glyph)) {
      // Standalone icon (GraphicsPanel kind:'icon' dispatch, or glyph-only).
      out.push({
        id: 'preview-overlay', kind: 'icon', glyph: o.glyph || '✦',
        label: o.title, start, end, x: o.x ?? 50,
        y: (o.y ?? 12) + (o.videoUrl ? 22 : 0),
        scale: o.size ?? 1, anim: o.anim, z: 2,
      });
    } else if (o.title) {
      out.push({
        id: 'preview-overlay', kind: 'card', title: o.title, glyph: o.glyph,
        start, end, x: o.x ?? 50,
        // Preview stacks the card under the stock video; offset when both.
        y: (o.y ?? 12) + (o.videoUrl ? 22 : 0),
        scale: o.size ?? 1, anim: o.anim, z: 2,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export interface ClipLike {
  id: string;
  track: string;
  title: string;
  start: number;
  duration: number;
  src?: string;
  text?: string;
  hero?: string;
  mediaKind?: string;
  /** Graphic clip extras (present once App/GraphicsPanel writes them on
   *  the clip; absent today, so graphic clips default to a card). */
  glyph?: string;
  graphicKind?: 'card' | 'icon' | 'animation';
  anim?: string;
  body?: string;
  color?: string;
  fadeIn?: number;
  fadeOut?: number;
  transform?: { opacity: number; scale: number; x: number; y: number; rotation: number };
}

const IMAGE_SRC = /\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)/i;
export const isImageSrc = (src: string, mediaKind?: string) =>
  mediaKind === 'image' || src.startsWith('data:image/') || IMAGE_SRC.test(src);

export interface OverlaysFromClipsOptions {
  /** Default true. TimelineRenderer passes false: text clips already burn
   *  in its caption layer, a second copy would double-draw. */
  includeText?: boolean;
  /** Default true. TimelineRenderer passes false: stock clips with src
   *  already burn full-frame/split in its visual layer. */
  includeStock?: boolean;
}

/**
 * Timeline clips -> burn overlays. Text clips become text, stock clips
 * become image/video boxes, graphic clips become cards (or standalone
 * icons when graphicKind:'icon'). Video/audio clips are the base
 * picture/sound, not overlays, so they are skipped here.
 */
export function overlaysFromClips(
  clips: readonly ClipLike[],
  opts: OverlaysFromClipsOptions = {},
): BurnOverlay[] {
  const out: BurnOverlay[] = [];
  for (const c of clips) {
    const t = c.transform;
    const base = {
      id: c.id, start: c.start, end: c.start + c.duration,
      fadeInSec: c.fadeIn, fadeOutSec: c.fadeOut, anim: c.anim,
      ...(t ? {
        x: 50 + t.x, y: 12 + t.y, scale: t.scale / 100,
        opacity: t.opacity / 100, rotationDeg: t.rotation,
      } : {}),
    };
    if (c.track === 'text') {
      if (opts.includeText !== false) {
        out.push({ ...base, kind: 'text', text: c.text || c.title, subtext: c.hero, y: base.y ?? 68, z: 3 });
      }
    } else if (c.track === 'stock' && c.src) {
      if (opts.includeStock !== false) {
        out.push(isImageSrc(c.src, c.mediaKind)
          ? { ...base, kind: 'image', src: c.src, label: c.title, z: 1 }
          : { ...base, kind: 'video', src: c.src, label: c.title, z: 1 });
      }
    } else if (c.track === 'graphic') {
      if (c.src && isImageSrc(c.src, c.mediaKind)) {
        out.push({ ...base, kind: 'image', src: c.src, label: c.title, z: 2 });
      } else if (c.graphicKind === 'icon') {
        out.push({ ...base, kind: 'icon', glyph: c.glyph || '✦', label: c.title, z: 2 });
      } else {
        out.push({
          ...base, kind: 'card', title: c.text || c.title,
          body: c.body || c.hero, glyph: c.glyph, accent: c.color, z: 2,
        });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* WebCodecs AVC (H.264) probe + encode + minimal MP4 mux              */
/* ------------------------------------------------------------------ */

export const MP4_FALLBACK_NOTE =
  'Browser MP4 (WebCodecs avc) is video-only and Chromium-class only. ' +
  'When probeAvcSupport() says unsupported, or the export needs audio, ' +
  'record WebM via MediaRecorder (auto/exporter.ts) and convert with ' +
  'buildFfmpegMp4Command(), or run the ffmpeg command in ExportPanel.';

export class BurnExportError extends Error {
  readonly code: 'unsupported' | 'no-frames' | 'encoder-error' | 'aborted' | 'mux-error';
  constructor(code: BurnExportError['code'], message: string) {
    super(message);
    this.name = 'BurnExportError';
    this.code = code;
  }
}

export interface AvcProbeOptions {
  width: number;
  height: number;
  fps?: number;
  bitrate?: number;
}

export interface AvcProbe {
  supported: boolean;
  /** Ready-to-use config when supported (avc format, for MP4 muxing). */
  config?: VideoEncoderConfig;
  codec?: string;
  reason: string;
}

// High profile levels, highest first: 1080x1920@60 needs level >= 4.2;
// smaller canvases accept lower levels on pickier encoders.
const AVC_CODEC_CANDIDATES = [
  'avc1.640034', // High 5.2
  'avc1.640033', // High 5.1
  'avc1.64002a', // High 4.2
  'avc1.640028', // High 4.0
  'avc1.4d4028', // Main 4.0
  'avc1.42001f', // Baseline 3.1
];

export function isWebCodecsPresent(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

/** Feature-detect H.264 encode at this size/fps. Never throws. */
export async function probeAvcSupport(opts: AvcProbeOptions): Promise<AvcProbe> {
  if (!isWebCodecsPresent()) {
    return { supported: false, reason: 'WebCodecs VideoEncoder/VideoFrame not available in this browser.' };
  }
  // H.264 requires even dimensions.
  const width = opts.width - (opts.width % 2);
  const height = opts.height - (opts.height % 2);
  if (width < 16 || height < 16) {
    return { supported: false, reason: `Canvas ${opts.width}x${opts.height} is too small for avc encode.` };
  }
  let lastError = '';
  for (const codec of AVC_CODEC_CANDIDATES) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: opts.bitrate ?? Math.round(width * height * (opts.fps ?? 30) * 0.12),
      framerate: opts.fps ?? 30,
      // 'avc' = length-prefixed samples + avcC description, which is what
      // an MP4 muxer needs. Annex B would need SPS/PPS parsing instead.
      avc: { format: 'avc' },
      // Realtime latency avoids B-frame reordering surprises; the muxer
      // still writes ctts if the encoder reorders anyway.
      latencyMode: 'realtime',
      bitrateMode: 'variable',
    };
    try {
      const result = await VideoEncoder.isConfigSupported(config);
      if (result.supported && result.config) {
        return { supported: true, config: result.config, codec, reason: `avc encode supported (${codec}).` };
      }
      lastError = `${codec} rejected`;
    } catch (err) {
      lastError = `${codec}: ${String(err)}`;
    }
  }
  return { supported: false, reason: `No avc codec config accepted at ${width}x${height} (${lastError}).` };
}

export interface AvcSample {
  /** Length-prefixed NAL units (avc format), copied out of the chunk. */
  data: Uint8Array;
  /** Presentation timestamp, microseconds. */
  timestampUs: number;
  durationUs: number;
  keyFrame: boolean;
}

/* --- minimal MP4 (ISO-BMFF) writer, single video track --- */

function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}
function u16(n: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n & 0xffff);
  return b;
}
function ascii(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 0x7f;
  return b;
}
function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
function box(type: string, ...payload: Uint8Array[]): Uint8Array {
  const body = concat(payload);
  return concat([u32(body.length + 8), ascii(type), body]);
}
function fullBox(type: string, version: number, flags: number, ...payload: Uint8Array[]): Uint8Array {
  return box(type, new Uint8Array([version, (flags >> 16) & 0xff, (flags >> 8) & 0xff, flags & 0xff]), ...payload);
}
const IDENTITY_MATRIX = concat([u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000)]);

/**
 * Mux avc samples (decode order, as VideoEncoder emits them) + the avcC
 * decoder description into a playable MP4. Exported for testing/reuse.
 * Throws BurnExportError('mux-error') on empty input or missing avcC —
 * it never fabricates a file it cannot make valid.
 */
export function muxAvcMp4(
  samples: readonly AvcSample[],
  opts: { width: number; height: number; avcC: Uint8Array; timescale?: number },
): Uint8Array {
  if (!samples.length) throw new BurnExportError('mux-error', 'No samples to mux.');
  if (!opts.avcC.length) throw new BurnExportError('mux-error', 'Missing avcC decoder description; cannot build a valid MP4.');
  const timescale = opts.timescale ?? 90000;
  const toTicks = (us: number) => Math.round((us * timescale) / 1_000_000);

  // DTS: samples arrive in decode order; assign decode timestamps as the
  // sorted presentation timestamps, composition offset = PTS - DTS.
  const pts = samples.map((s) => toTicks(s.timestampUs));
  const sortedPts = [...pts].sort((a, b) => a - b);
  const dts = sortedPts;
  const cttsOffsets = pts.map((p, i) => p - dts[i]);
  const durations = samples.map((s, i) => {
    const next = i + 1 < samples.length ? dts[i + 1] : dts[i] + Math.max(1, toTicks(s.durationUs || 33333));
    return Math.max(1, next - dts[i]);
  });
  const mediaDuration = dts[dts.length - 1] + durations[durations.length - 1] - dts[0];
  const movieTimescale = 1000;
  const movieDuration = Math.round((mediaDuration / timescale) * movieTimescale);

  const ftyp = box('ftyp', ascii('isom'), u32(512), ascii('isom'), ascii('iso2'), ascii('avc1'), ascii('mp41'));
  const mdatPayloadBytes = samples.reduce((sum, s) => sum + s.data.length, 0);
  const mdatHeaderBytes = mdatPayloadBytes + 8 > 0xffffffff ? 16 : 8;
  const chunkOffset = ftyp.length + mdatHeaderBytes;
  const mdat = mdatHeaderBytes === 8
    ? concat([u32(mdatPayloadBytes + 8), ascii('mdat'), ...samples.map((s) => s.data)])
    : concat([
        u32(1), ascii('mdat'),
        u32(Math.floor((mdatPayloadBytes + 16) / 0x100000000)), u32((mdatPayloadBytes + 16) >>> 0),
        ...samples.map((s) => s.data),
      ]);

  const runLength = (values: number[]): { count: number; value: number }[] => {
    const runs: { count: number; value: number }[] = [];
    for (const v of values) {
      const last = runs[runs.length - 1];
      if (last && last.value === v) last.count += 1;
      else runs.push({ count: 1, value: v });
    }
    return runs;
  };
  const sttsRuns = runLength(durations);
  const stts = fullBox('stts', 0, 0, u32(sttsRuns.length),
    ...sttsRuns.flatMap((r) => [u32(r.count), u32(r.value)]));
  const cttsRuns = runLength(cttsOffsets);
  const ctts = cttsOffsets.some((v) => v !== 0)
    ? fullBox('ctts', 0, 0, u32(cttsRuns.length), ...cttsRuns.flatMap((r) => [u32(r.count), u32(r.value)]))
    : new Uint8Array(0);
  const keyIndexes = samples.map((s, i) => (s.keyFrame ? i + 1 : 0)).filter(Boolean);
  const stss = keyIndexes.length && keyIndexes.length < samples.length
    ? fullBox('stss', 0, 0, u32(keyIndexes.length), ...keyIndexes.map(u32))
    : new Uint8Array(0);
  const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1));
  const stsz = fullBox('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length)));
  const stco = chunkOffset > 0xffffffff
    ? fullBox('co64', 0, 0, u32(1), u32(Math.floor(chunkOffset / 0x100000000)), u32(chunkOffset >>> 0))
    : fullBox('stco', 0, 0, u32(1), u32(chunkOffset));

  const compressorName = new Uint8Array(32);
  const avc1 = box('avc1',
    new Uint8Array(6), u16(1), // reserved + data_reference_index
    u16(0), u16(0), u32(0), u32(0), u32(0), // pre_defined / reserved
    u16(opts.width), u16(opts.height),
    u32(0x00480000), u32(0x00480000), // 72 dpi
    u32(0), u16(1), compressorName, u16(0x0018), u16(0xffff),
    box('avcC', opts.avcC),
  );
  const stsd = fullBox('stsd', 0, 0, u32(1), avc1);
  const stbl = box('stbl', stsd, stts, ctts, stss, stsc, stsz, stco);
  const dinf = box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1)));
  const minf = box('minf', fullBox('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)), dinf, stbl);
  const mdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(timescale), u32(mediaDuration), u16(0x55c4), u16(0));
  const hdlr = fullBox('hdlr', 0, 0, u32(0), ascii('vide'), u32(0), u32(0), u32(0), ascii('VideoHandler\0'));
  const mdia = box('mdia', mdhd, hdlr, minf);
  const tkhd = fullBox('tkhd', 0, 7, u32(0), u32(0), u32(1), u32(0), u32(movieDuration),
    u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), IDENTITY_MATRIX,
    u32(opts.width << 16), u32(opts.height << 16));
  const trak = box('trak', tkhd, mdia);
  const mvhd = fullBox('mvhd', 0, 0, u32(0), u32(0), u32(movieTimescale), u32(movieDuration),
    u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0), IDENTITY_MATRIX,
    u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(2));
  const moov = box('moov', mvhd, trak);
  return concat([ftyp, mdat, moov]);
}

export interface EncodeBurnedMp4Options {
  canvas: HTMLCanvasElement;
  durationSec: number;
  fps?: number;
  bitrate?: number;
  keyFrameIntervalSec?: number;
  /**
   * Draw the frame for timeline time t (seconds) onto the canvas.
   * May be async — e.g. seek a <video> first (makeMp4DrawFrame does this).
   */
  drawFrameAt: (timeSec: number, frameIndex: number) => void | Promise<void>;
  onProgress?: (framesDone: number, framesTotal: number) => void;
  signal?: AbortSignal;
}

export interface EncodeBurnedMp4Result {
  blob: Blob;
  mimeType: 'video/mp4';
  extension: 'mp4';
  frames: number;
  keyFrames: number;
  sizeBytes: number;
  codec: string;
  /** Always false: this path muxes no audio. See MP4_FALLBACK_NOTE. */
  hasAudio: false;
  warnings: string[];
}

/**
 * Attempt a real browser MP4: probe avc, step frames offline through
 * VideoEncoder, mux with muxAvcMp4. Throws BurnExportError with code
 * 'unsupported' when the browser cannot do avc — caller falls back to
 * WebM/ffmpeg; it never returns a mislabeled file.
 */
export async function encodeBurnedMp4(opts: EncodeBurnedMp4Options): Promise<EncodeBurnedMp4Result> {
  const fps = opts.fps ?? 30;
  const framesTotal = Math.max(0, Math.round(opts.durationSec * fps));
  if (!framesTotal) throw new BurnExportError('no-frames', `durationSec=${opts.durationSec} at ${fps}fps is zero frames.`);
  const probe = await probeAvcSupport({
    width: opts.canvas.width, height: opts.canvas.height, fps, bitrate: opts.bitrate,
  });
  if (!probe.supported || !probe.config) {
    throw new BurnExportError('unsupported', `${probe.reason} ${MP4_FALLBACK_NOTE}`);
  }
  const config = probe.config;
  const samples: AvcSample[] = [];
  let avcC: Uint8Array | null = null;
  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({
        data,
        timestampUs: chunk.timestamp,
        durationUs: chunk.duration ?? Math.round(1_000_000 / fps),
        keyFrame: chunk.type === 'key',
      });
      const desc = metadata?.decoderConfig?.description;
      if (desc && !avcC) {
        avcC = ArrayBuffer.isView(desc)
          ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength)
          : new Uint8Array(desc);
      }
    },
    error: (err) => { encoderError = err instanceof Error ? err : new Error(String(err)); },
  });
  const warnings: string[] = ['MP4 has no audio track (video-only WebCodecs path).'];
  try {
    encoder.configure(config);
    const keyEvery = Math.max(1, Math.round(fps * (opts.keyFrameIntervalSec ?? 2)));
    for (let i = 0; i < framesTotal; i += 1) {
      if (opts.signal?.aborted) throw new BurnExportError('aborted', 'MP4 encode aborted by caller.');
      if (encoderError) throw new BurnExportError('encoder-error', `VideoEncoder failed: ${(encoderError as Error).message}`);
      await opts.drawFrameAt(i / fps, i);
      const frame = new VideoFrame(opts.canvas, {
        timestamp: Math.round((i * 1_000_000) / fps),
        duration: Math.round(1_000_000 / fps),
      });
      try {
        encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      } finally {
        frame.close();
      }
      // Backpressure: do not queue unbounded frames in memory.
      while (encoder.encodeQueueSize > 8) {
        await new Promise<void>((resolve) => {
          encoder.addEventListener('dequeue', () => resolve(), { once: true });
          setTimeout(resolve, 50);
        });
      }
      opts.onProgress?.(i + 1, framesTotal);
    }
    await encoder.flush();
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (encoderError) throw new BurnExportError('encoder-error', `VideoEncoder failed: ${(encoderError as Error).message}`);
  if (!samples.length) throw new BurnExportError('no-frames', 'VideoEncoder produced no samples.');
  if (!avcC) {
    throw new BurnExportError('mux-error',
      'Encoder gave no avcC decoder description, so a valid MP4 cannot be muxed here. ' + MP4_FALLBACK_NOTE);
  }
  const mp4 = muxAvcMp4(samples, { width: config.width, height: config.height, avcC });
  const blob = new Blob([mp4.buffer as ArrayBuffer], { type: 'video/mp4' });
  return {
    blob,
    mimeType: 'video/mp4',
    extension: 'mp4',
    frames: samples.length,
    keyFrames: samples.filter((s) => s.keyFrame).length,
    sizeBytes: blob.size,
    codec: probe.codec || config.codec,
    hasAudio: false,
    warnings,
  };
}

/** Seek a video and wait for the frame, with a timeout so export never hangs. */
export function seekVideo(video: HTMLVideoElement, timeSec: number, timeoutMs = 2000): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.001 && video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs);
    function done() {
      clearTimeout(timer);
      video.removeEventListener('seeked', done);
      resolve();
    }
    video.addEventListener('seeked', done);
    video.currentTime = timeSec;
  });
}

/**
 * drawFrameAt for encodeBurnedMp4 that seeks the source video to each
 * frame time, then burns overlays — frame-exact, not realtime.
 */
export function makeMp4DrawFrame(opts: {
  canvas: HTMLCanvasElement;
  video?: HTMLVideoElement | null;
  overlays: readonly BurnOverlay[] | (() => readonly BurnOverlay[]);
  fit?: 'cover' | 'contain';
  background?: string;
  backgroundCfg?: Partial<BurnBackgroundConfig> | null;
  logo?: Partial<BurnLogoSettings> | null;
  progressBar?: Partial<BurnProgressSettings> | null;
  durationSec?: number;
}): (timeSec: number) => Promise<void> {
  const ctx = opts.canvas.getContext('2d');
  if (!ctx) throw new Error('exportBurn: canvas has no 2d context');
  return async (timeSec: number) => {
    if (opts.video) await seekVideo(opts.video, timeSec);
    const overlays = typeof opts.overlays === 'function' ? opts.overlays() : opts.overlays;
    drawBurnFrame({ ctx, video: opts.video, overlays, timeSec, fit: opts.fit, background: opts.background, backgroundCfg: opts.backgroundCfg, logo: opts.logo, progressBar: opts.progressBar, durationSec: opts.durationSec });
  };
}
