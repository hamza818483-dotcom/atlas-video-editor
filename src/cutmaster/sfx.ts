/** Scene-type SFX schedule: kon scene-e kon sound, kokhon.
 * CutMaster feel: screen change-e whoosh, element ashle pop/tick,
 * number hit-e ding, typing-e tick + send-e swoosh. */
import type { ResolvedScene } from './cutJson';
export type SfxKind = 'whoosh'|'pop'|'ding'|'tick'|'click'|'send'|'riser';
export interface SfxEvent { at: number; kind: SfxKind; gain: number }
export function sfxForScene(scene: ResolvedScene, isFirst: boolean): SfxEvent[] {
  const ev: SfxEvent[] = [];
  const span = Math.max(0.3, scene.end - scene.start);
  ev.push({ at: scene.start, kind: 'whoosh', gain: isFirst ? 0.35 : 0.85 }); // prottek screen change-e whoosh
  const p = scene.payload || {};
  switch (scene.type) {
    case 'counter': ev.push({ at: scene.start + span * 0.7, kind: 'ding', gain: 0.9 }); break;
    case 'chat': {
      const n = Math.min(4, Math.max(1, p.messages?.length || 1));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / n) * i + 0.05, kind: 'pop', gain: 0.7 });
      break; }
    case 'compose': {
      for (let i = 0; i < 6; i++) ev.push({ at: scene.start + span * 0.12 * i + 0.05, kind: 'tick', gain: 0.35 });
      ev.push({ at: scene.start + span * 0.78, kind: 'send', gain: 0.8 });
      break; }
    case 'steps': case 'checks': {
      const n = Math.min(5, Math.max(2, p.count || p.rows?.length || scene.lines.length || 3));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / (n * 1.25)) * i + 0.03, kind: scene.type === 'checks' ? 'ding' : 'tick', gain: 0.55 });
      break; }
    case 'network': {
      const n = Math.min(6, Math.max(1, p.nodes?.length || 4));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / (n * 1.3)) * i + 0.03, kind: 'pop', gain: 0.5 });
      break; }
    case 'toggle': ev.push({ at: scene.start + span * 0.45, kind: 'click', gain: 0.9 }); break;
    case 'chart': ev.push({ at: scene.start + 0.05, kind: 'riser', gain: 0.5 }); break;
    case 'crowd': ev.push({ at: scene.start + 0.05, kind: 'pop', gain: 0.6 }); break;
    default: ev.push({ at: scene.start + 0.03, kind: 'pop', gain: 0.55 });
  }
  return ev;
}
export function sfxSchedule(scenes: ResolvedScene[]): SfxEvent[] {
  return scenes.flatMap((s, i) => sfxForScene(s, i === 0)).sort((a, b) => a.at - b.at);
}
