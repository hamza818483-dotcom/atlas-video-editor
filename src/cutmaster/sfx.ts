/** Scene-type SFX: prottek type-er alada sound (CutMaster moto),
 *  sob scene-e eki whoosh na. Pitch sequence-e bare, tai porpor
 *  tick/pop-o eki lagbe na. */
import type { ResolvedScene, TimedCutWord } from './cutJson';
import { wordAnimations, punchMoment } from './sceneDraw.ts';
export type SfxKind = 'whoosh'|'pop'|'ding'|'tick'|'click'|'send'|'riser'|'chime'|'cheer'|'thump'|'sweep'|'bubble'|'type';
export interface SfxEvent { at: number; kind: SfxKind; gain: number; pitch?: number }
export function sfxForScene(scene: ResolvedScene, isFirst: boolean, words: TimedCutWord[] = []): SfxEvent[] {
  const ev: SfxEvent[] = [];
  const span = Math.max(0.3, scene.end - scene.start);
  const p = scene.payload || {};
  const at = (f: number) => scene.start + span * f;
  // Mohai card wipe SFX (Template 1): notun point-e card dhokar sweep.
  if (isFirst) ev.push({ at: scene.start, kind: 'riser', gain: 0.4 }); // Mohai opening riser
  if (!isFirst && scene.type !== 'full') ev.push({ at: scene.start, kind: 'sweep', gain: 0.5 }); // whoosh card wipe-up age
  // Sabbir punch zoom SFX: emphasis moment-e halka thump.
  const punch = punchMoment(scene, words);
  if (punch != null) ev.push({ at: scene.start + punch, kind: 'thump', gain: 0.6 });
  // Rapid-fire: question pill pop + answer hit pop
  if (scene.type === 'toggle') { ev.push({ at: scene.start + 0.03, kind: 'pop', gain: 0.7 }); ev.push({ at: at(0.45), kind: 'pop', gain: 0.85, pitch: 1.25 }); }
  switch (scene.type) {
    case 'full':
      ev.push({ at: scene.start, kind: 'whoosh', gain: isFirst ? 0.3 : 0.6 });
      ev.push({ at: at(0.12), kind: 'thump', gain: 0.35 });
      break;
    case 'counter':
      ev.push({ at: scene.start, kind: 'riser', gain: 0.45 });
      ev.push({ at: at(0.7), kind: 'ding', gain: 0.95 });
      break;
    case 'chat': {
      const n = Math.min(4, Math.max(1, p.messages?.length || 1));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / n) * i + 0.05, kind: 'bubble', gain: 0.75, pitch: 1 + i * 0.14 });
      break; }
    case 'compose':
      for (let i = 0; i < 7; i++) ev.push({ at: scene.start + span * 0.1 * i + 0.05, kind: 'type', gain: 0.4, pitch: 0.9 + (i % 3) * 0.12 });
      ev.push({ at: at(0.78), kind: 'send', gain: 0.85 });
      break;
    case 'steps': {
      const n = Math.min(5, Math.max(2, p.count || scene.lines.length || 3));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / (n * 1.25)) * i + 0.03, kind: 'tick', gain: 0.6, pitch: 0.85 + i * 0.16 });
      break; }
    case 'checks': {
      const rows = (p.rows && p.rows.length ? p.rows : [{ ok: true }]).slice(0, 5);
      rows.forEach((r: any, i: number) => ev.push({
        at: scene.start + (span / (rows.length * 1.25)) * i + 0.03,
        kind: r.ok === false ? 'sweep' : 'ding', gain: 0.65, pitch: 0.95 + i * 0.1,
      }));
      break; }
    case 'network': {
      const n = Math.min(5, Math.max(1, p.nodes?.length || 4));
      for (let i = 0; i < n; i++) ev.push({ at: scene.start + (span / (n * 1.3)) * i + 0.03, kind: 'chime', gain: 0.6, pitch: 1 + i * 0.18 });
      break; }
    case 'toggle':
      ev.push({ at: at(0.42), kind: 'click', gain: 0.95 });
      ev.push({ at: at(0.55), kind: 'ding', gain: 0.45, pitch: 1.25 });
      break;
    case 'chart':
      ev.push({ at: scene.start + 0.05, kind: 'riser', gain: 0.55, pitch: p.direction === 'down' ? 0.7 : 1 });
      ev.push({ at: at(0.75), kind: 'pop', gain: 0.6, pitch: 1.3 });
      break;
    case 'crowd':
      ev.push({ at: scene.start + 0.05, kind: 'cheer', gain: 0.65, pitch: p.crowd === 'vanish' ? 0.75 : 1 });
      break;
    default:
      ev.push({ at: scene.start + 0.03, kind: 'pop', gain: 0.55 });
  }
  // Word animation SFX: portion jekhane shuru, sound-o thik shei
  // moment-e (spoken word timing thakle exact, na thakle reveal time).
  // Animated scene-e scene-er nijer SFX-i ache, double na.
  if (scene.type === 'full') {
    for (const a of wordAnimations(scene, words)) {
      const when = scene.start + a.start;
      if (a.kind === 'up') ev.push({ at: when, kind: 'riser', gain: 0.5, pitch: 1.2 });
      else if (a.kind === 'swap') { ev.push({ at: when, kind: 'whoosh', gain: 0.5 }); ev.push({ at: when + 0.18, kind: 'click', gain: 0.7 }); }
      else if (a.kind === 'check' || a.kind === 'gift') ev.push({ at: when, kind: 'ding', gain: 0.6, pitch: 1.15 });
      else if (a.kind === 'cross') ev.push({ at: when, kind: 'sweep', gain: 0.5 });
      else if (a.kind === 'counter') ev.push({ at: when, kind: 'tick', gain: 0.55, pitch: 1.1 });
      else ev.push({ at: when, kind: 'pop', gain: 0.55, pitch: 1.2 });
    }
  }
  return ev.sort((a, b) => a.at - b.at);
}
export function sfxSchedule(scenes: ResolvedScene[], words: TimedCutWord[] = []): SfxEvent[] {
  return scenes.flatMap((s, i) => sfxForScene(s, i === 0, words)).sort((a, b) => a.at - b.at);
}
