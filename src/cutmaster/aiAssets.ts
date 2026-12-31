/** AI-generated premium graphics (user 2026-12-31: "AI diye screen
 *  banaw, not code"). Code shudhu sajay — aka jinish AI asset.
 *  Asset load na hole null, caller code fallback use korbe. */
const cache = new Map<string, HTMLImageElement>();
export type AiAsset = 'pill-red' | 'pill-yellow' | 'pill-gold' | 'card-navy' | 'heart' | 'ball' | 'star' | 'dna' | 'flame';
export function aiAsset(name: AiAsset): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = cache.get(name);
  if (!img) { img = new Image(); img.src = `/ai/${name}.png`; cache.set(name, img); }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** Asset thakle draw kore true, na hole false (fallback code). */
export function drawAi(ctx: CanvasRenderingContext2D, name: AiAsset, x: number, y: number, w: number, h: number): boolean {
  const img = aiAsset(name);
  if (!img) return false;
  ctx.drawImage(img, x, y, w, h);
  return true;
}
