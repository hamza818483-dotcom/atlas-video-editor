import { useEffect, useRef, useState } from 'react';

/**
 * SfxLibrary — synthesized WebAudio SFX library (no audio files).
 *
 * 12 effects: whoosh, pop, ding, tick, thud, riser, click, buzz, typing,
 * send, swipe, boom. Every effect is generated live (oscillators + a seeded
 * noise buffer), so preview here sounds like the pipeline synth in
 * atlas_edit.py, which implements the same set / durations / mapping.
 *
 * WIRING (coordinator — App.tsx is intentionally untouched):
 *   import SfxLibrary, { AUTO_SFX_MAP } from './components/SfxLibrary';
 *   <SfxLibrary
 *     playheadTime={currentTime}          // seconds; Add stamps this time
 *     preset={presetId}                   // optional: highlights mapping row
 *     volume={sfxVolume}                  // optional controlled 0-100 (default 70)
 *     onVolumeChange={setSfxVolume}       // optional
 *     onAdd={(name, atTime) => addSfxClip({ kind: name, at: atTime })}
 *   />
 * Auto-SFX: when a scene / keyword / number lands, look up
 *   AUTO_SFX_MAP[preset][trigger]  ->  SfxName | null
 * and schedule that effect at the event time (null = stay silent).
 */

export type SfxName =
  | 'whoosh' | 'pop' | 'ding' | 'tick' | 'thud' | 'riser'
  | 'click' | 'buzz' | 'typing' | 'send' | 'swipe' | 'boom';

export const DEFAULT_SFX_VOLUME = 70;

export interface SfxLibraryItem {
  name: SfxName;
  label: string;
  use: string;
  /** Nominal length in seconds (matches atlas_edit.py SFX_DURATIONS). */
  duration: number;
}

export const SFX_LIBRARY: readonly SfxLibraryItem[] = [
  { name: 'whoosh', label: 'Whoosh', use: 'Scene / fullscreen transition', duration: 0.45 },
  { name: 'pop', label: 'Pop', use: 'Keyword / card entrance', duration: 0.16 },
  { name: 'ding', label: 'Ding', use: 'Number / correct answer reveal', duration: 0.7 },
  { name: 'tick', label: 'Tick', use: 'List step / board write-on', duration: 0.06 },
  { name: 'thud', label: 'Thud', use: 'Heavy keyword landing', duration: 0.35 },
  { name: 'riser', label: 'Riser', use: 'Build-up before a reveal', duration: 0.85 },
  { name: 'click', label: 'Click', use: 'Button / cursor tap', duration: 0.05 },
  { name: 'buzz', label: 'Buzz', use: 'Wrong answer / error', duration: 0.38 },
  { name: 'typing', label: 'Typing', use: 'Keyboard typing burst', duration: 0.65 },
  { name: 'send', label: 'Send', use: 'Message sent swoop', duration: 0.28 },
  { name: 'swipe', label: 'Swipe', use: 'Card swipe / quick slide', duration: 0.22 },
  { name: 'boom', label: 'Boom', use: 'Big reveal sub hit', duration: 0.9 },
] as const;

export type AutoSfxPreset = 'cutmaster' | 'sabbir' | 'mohai' | 'motocop-beat' | 'smartboard';
export type SfxTrigger = 'scene' | 'keyword' | 'number';

/**
 * Auto-SFX mapping per preset: which effect fires on a scene change, a
 * keyword reveal and a number reveal. null = no effect (voice stays clean).
 * Keep in sync with AUTO_SFX in atlas_edit.py.
 *  - cutmaster:    pop/whoosh/ding per scene (presets.json)
 *  - sabbir:       whoosh/thud scene + keyword, no music bed
 *  - mohai:        sub thud on scene, whoosh in the voice gap on keyword
 *                  (plus an opening riser in the pipeline)
 *  - motocop-beat: halka pop on beat resume (keyword), ding on number
 *  - smartboard:   tick/write on reveal only, scene stays voice-only
 */
export const AUTO_SFX_MAP: Readonly<Record<AutoSfxPreset, Readonly<Record<SfxTrigger, SfxName | null>>>> = {
  cutmaster: { scene: 'whoosh', keyword: 'pop', number: 'ding' },
  sabbir: { scene: 'whoosh', keyword: 'thud', number: 'thud' },
  mohai: { scene: 'thud', keyword: 'whoosh', number: 'thud' },
  'motocop-beat': { scene: 'swipe', keyword: 'pop', number: 'ding' },
  smartboard: { scene: null, keyword: 'tick', number: 'ding' },
} as const;

/* ---------------------------------------------------------- WebAudio synth */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = 1;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.18;
      master.connect(comp);
      comp.connect(ctx.destination);
    } else {
      master.connect(ctx.destination);
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

function getNoise(audio: BaseAudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== audio.sampleRate) {
    const len = Math.max(1, Math.floor(audio.sampleRate));
    noiseBuffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let seed = 0x2f6e2b1; // seeded LCG: same noise every preview
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }
  return noiseBuffer;
}

interface Voice { audio: BaseAudioContext; out: GainNode }

function tone(
  v: Voice,
  spec: { type?: OscillatorType; from: number; to?: number; start: number; duration: number; peak: number; attack?: number; holdRatio?: number },
): void {
  const osc = v.audio.createOscillator();
  const gain = v.audio.createGain();
  const end = spec.start + spec.duration;
  const attackEnd = spec.start + Math.min(spec.attack ?? 0.008, spec.duration / 2);
  const holdEnd = spec.start + spec.duration * Math.min(0.9, Math.max(0, spec.holdRatio ?? 0));
  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(20, spec.from), spec.start);
  if (spec.to !== undefined && spec.to !== spec.from) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.to), end);
  }
  gain.gain.setValueAtTime(0.0001, spec.start);
  gain.gain.exponentialRampToValueAtTime(Math.max(spec.peak, 0.0002), attackEnd);
  if (holdEnd > attackEnd) gain.gain.setValueAtTime(Math.max(spec.peak, 0.0002), holdEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain);
  gain.connect(v.out);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  osc.start(spec.start);
  osc.stop(end + 0.02);
}

function noise(
  v: Voice,
  spec: { start: number; duration: number; peak: number; filterType?: BiquadFilterType; from: number; mid?: number; to?: number; q?: number; attackRatio?: number },
): void {
  const source = v.audio.createBufferSource();
  source.buffer = getNoise(v.audio);
  source.loop = true;
  const filter = v.audio.createBiquadFilter();
  filter.type = spec.filterType ?? 'bandpass';
  filter.Q.setValueAtTime(spec.q ?? 1, spec.start);
  const clampHz = (hz: number) => Math.min(16000, Math.max(30, hz));
  filter.frequency.setValueAtTime(clampHz(spec.from), spec.start);
  if (spec.mid !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(clampHz(spec.mid), spec.start + spec.duration * 0.45);
  }
  if (spec.to !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(clampHz(spec.to), spec.start + spec.duration);
  }
  const gain = v.audio.createGain();
  const attackEnd = spec.start + spec.duration * Math.min(0.9, Math.max(0.02, spec.attackRatio ?? 0.15));
  gain.gain.setValueAtTime(0.0001, spec.start);
  gain.gain.exponentialRampToValueAtTime(Math.max(spec.peak, 0.0002), attackEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(v.out);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  source.start(spec.start);
  source.stop(spec.start + spec.duration + 0.02);
}

function synth(name: SfxName, v: Voice, start: number, duration: number): void {
  switch (name) {
    case 'whoosh':
      noise(v, { start, duration, peak: 0.45, q: 1.1, from: 400, mid: 2400, to: 500, attackRatio: 0.4 });
      break;
    case 'pop':
      tone(v, { from: 620, to: 180, start, duration, peak: 0.7, attack: 0.01 });
      break;
    case 'ding':
      tone(v, { from: 1318.5, start, duration, peak: 0.38, attack: 0.006 });
      tone(v, { from: 1975.5, start, duration: duration * 0.7, peak: 0.15, attack: 0.006 });
      tone(v, { from: 2637, start, duration: duration * 0.45, peak: 0.06, attack: 0.004 });
      break;
    case 'tick':
      tone(v, { type: 'square', from: 1250, start, duration, peak: 0.22, attack: 0.004 });
      break;
    case 'thud':
      tone(v, { from: 125, to: 42, start, duration, peak: 0.85, attack: 0.006 });
      noise(v, { start, duration: duration * 0.55, peak: 0.32, filterType: 'lowpass', from: 240, to: 90, q: 0.6, attackRatio: 0.08 });
      break;
    case 'riser':
      noise(v, { start, duration, peak: 0.34, q: 1.6, from: 350, to: 3800, attackRatio: 0.92 });
      tone(v, { type: 'sawtooth', from: 180, to: 880, start, duration, peak: 0.1, attack: duration * 0.85 });
      tone(v, { from: 90, to: 440, start, duration, peak: 0.12, attack: duration * 0.85 });
      break;
    case 'click':
      noise(v, { start, duration: Math.min(duration, 0.04), peak: 0.3, filterType: 'highpass', from: 1800, q: 0.7, attackRatio: 0.1 });
      tone(v, { type: 'triangle', from: 1700, to: 850, start, duration, peak: 0.2, attack: 0.003 });
      break;
    case 'buzz': {
      const filter = v.audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, start);
      const envelope = v.audio.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.3, start + 0.015);
      envelope.gain.setValueAtTime(0.3, start + duration * 0.75);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      const tremolo = v.audio.createGain();
      tremolo.gain.value = 0.75;
      const lfo = v.audio.createOscillator();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(28, start);
      const depth = v.audio.createGain();
      depth.gain.value = 0.25;
      lfo.connect(depth);
      depth.connect(tremolo.gain);
      filter.connect(tremolo);
      tremolo.connect(envelope);
      envelope.connect(v.out);
      for (const [type, hz, level] of [['sawtooth', 150, 0.8], ['sawtooth', 153, 0.5], ['square', 75, 0.45]] as Array<[OscillatorType, number, number]>) {
        const osc = v.audio.createOscillator();
        const g = v.audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(hz, start);
        g.gain.value = level;
        osc.connect(g);
        g.connect(filter);
        osc.onended = () => { osc.disconnect(); g.disconnect(); };
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
      lfo.onended = () => { lfo.disconnect(); depth.disconnect(); filter.disconnect(); tremolo.disconnect(); envelope.disconnect(); };
      lfo.start(start);
      lfo.stop(start + duration + 0.02);
      break;
    }
    case 'typing': {
      const keys = 7;
      const gaps = [1, 0.72, 1.28, 0.85, 1.1, 0.66, 1.35];
      const pitches = [1, 1.12, 0.94, 1.06, 0.88, 1.18, 1];
      const step = duration / keys;
      let cursor = start;
      for (let i = 0; i < keys; i++) {
        const p = pitches[i % pitches.length];
        noise(v, { start: cursor, duration: 0.032, peak: 0.24, filterType: 'highpass', from: 1600 * p, q: 0.7, attackRatio: 0.12 });
        tone(v, { type: 'triangle', from: 950 * p, to: 620 * p, start: cursor, duration: 0.045, peak: 0.1, attack: 0.003 });
        cursor += step * gaps[i % gaps.length];
        if (cursor > start + duration) break;
      }
      break;
    }
    case 'send':
      // Message-send swoop: rising sine whoosh landing on a soft two-tone blip.
      noise(v, { start, duration: duration * 0.75, peak: 0.2, q: 1.4, from: 900, to: 3400, attackRatio: 0.35 });
      tone(v, { from: 660, to: 1320, start, duration: duration * 0.8, peak: 0.32, attack: 0.02 });
      tone(v, { from: 1568, start: start + duration * 0.72, duration: duration * 0.28, peak: 0.18, attack: 0.005 });
      break;
    case 'swipe':
      // Shorter, brighter, downward whoosh — card slide, not scene change.
      noise(v, { start, duration, peak: 0.4, q: 1.3, from: 3200, mid: 1800, to: 650, attackRatio: 0.18 });
      break;
    case 'boom':
      tone(v, { from: 92, to: 32, start, duration, peak: 0.95, attack: 0.008 });
      tone(v, { from: 184, to: 64, start, duration: duration * 0.6, peak: 0.25, attack: 0.006 });
      noise(v, { start, duration: duration * 0.7, peak: 0.4, filterType: 'lowpass', from: 420, to: 80, q: 0.6, attackRatio: 0.05 });
      break;
  }
}

/** Preview one effect now. volume is percent 0-100 (default 70). */
export function playSfxPreview(name: SfxName, volume: number = DEFAULT_SFX_VOLUME): boolean {
  const audio = getContext();
  if (!audio || !master) return false;
  const item = SFX_LIBRARY.find((s) => s.name === name);
  if (!item) return false;
  const out = audio.createGain();
  out.gain.value = Math.min(100, Math.max(0, volume)) / 100;
  out.connect(master);
  synth(name, { audio, out }, audio.currentTime + 0.01, item.duration);
  window.setTimeout(() => { try { out.disconnect(); } catch { /* already gone */ } }, (item.duration + 0.3) * 1000);
  return true;
}

/** Render the same original synthesized sound as a real persistent WAV asset. */
export async function renderSfxFile(name:SfxName):Promise<File>{
  const item=SFX_LIBRARY.find(s=>s.name===name);
  if(!item)throw new Error('Unknown sound effect');
  if(typeof OfflineAudioContext==='undefined')throw new Error('Offline Web Audio is unavailable');
  const rate=44100,frames=Math.ceil((item.duration+.04)*rate);
  const audio=new OfflineAudioContext(1,frames,rate),out=audio.createGain();
  out.gain.value=.8;out.connect(audio.destination);
  synth(name,{audio,out},.01,item.duration);
  const rendered=await audio.startRendering(),samples=rendered.getChannelData(0);
  const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer);
  const tag=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i))};
  tag(0,'RIFF');view.setUint32(4,36+samples.length*2,true);tag(8,'WAVE');tag(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  tag(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const v=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,v<0?v*32768:v*32767,true)}
  return new File([buffer],name+'.wav',{type:'audio/wav'});
}

/* ---------------------------------------------------------------- component */

export interface SfxLibraryProps {
  /** Add the effect at the playhead. atTime is seconds on the timeline. */
  onAdd?: (name: SfxName, atTime: number) => void | Promise<void>;
  /** Current playhead position in seconds (default 0). */
  playheadTime?: number;
  /** Controlled volume percent 0-100. Uncontrolled default is 70. */
  volume?: number;
  defaultVolume?: number;
  onVolumeChange?: (volume: number) => void;
  /** Active preset id; highlights its row in the auto-SFX table. */
  preset?: string;
}

function formatTime(t: number): string {
  const safe = Math.max(0, Number.isFinite(t) ? t : 0);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function PlayIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4.5v15l13-7.5z" />
    </svg>
  );
}

export function SfxLibrary({
  onAdd,
  playheadTime = 0,
  volume: controlledVolume,
  defaultVolume = DEFAULT_SFX_VOLUME,
  onVolumeChange,
  preset,
}: SfxLibraryProps) {
  const [volume, setVolume] = useState(() =>
    Math.min(100, Math.max(0, controlledVolume ?? defaultVolume)),
  );
  const [playing, setPlaying] = useState<SfxName | null>(null);
  const [adding,setAdding]=useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (controlledVolume !== undefined && Number.isFinite(controlledVolume)) {
      setVolume(Math.min(100, Math.max(0, controlledVolume)));
    }
  }, [controlledVolume]);
  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const changeVolume = (next: number) => {
    const v = Math.min(100, Math.max(0, Math.round(next)));
    setVolume(v);
    onVolumeChange?.(v);
  };

  const preview = (item: SfxLibraryItem) => {
    if (!playSfxPreview(item.name, volume)) {
      setStatus('Web Audio unavailable in this browser.');
      return;
    }
    setPlaying(item.name);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPlaying(null), item.duration * 1000 + 60);
  };

  const add = async (item: SfxLibraryItem) => {
    const atTime = Math.max(0, Number.isFinite(playheadTime) ? playheadTime : 0);
    if(!onAdd||adding)return;
    setAdding(true);
    try{await onAdd(item.name,atTime);setStatus(`Added ${item.label} at playhead ${formatTime(atTime)}.`)}
    catch(error){setStatus(error instanceof Error?error.message:String(error))}
    finally{setAdding(false)}

  };

  return (
    <section className="card w-full max-w-md p-5" aria-label="SFX library">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">SFX Library</h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
            Synthesized, no files. Preview, then add at the playhead ({formatTime(playheadTime)}).
          </p>
        </div>
        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700">
          12 SFX
        </span>
      </header>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="sfx-library-volume" className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
            SFX volume
          </label>
          <span className="min-w-[44px] rounded-md bg-gray-100 dark:bg-[#181A1F] px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">
            {volume}%
          </span>
        </div>
        <input
          id="sfx-library-volume"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume}
          onChange={(e) => changeVolume(Number(e.target.value))}
          className="mt-1.5 h-2 w-full cursor-pointer"
        />
        <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
          Default 70. Effects punctuate under the voice, never over it.
        </p>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2" aria-label="Sound effects">
        {SFX_LIBRARY.map((item) => (
          <li
            key={item.name}
            className={`rounded-xl border px-2.5 py-2 ${
              playing === item.name
                ? 'border-[#FF8A50] bg-orange-50 dark:bg-[#181A1F]'
                : 'border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A]'
            }`}
          >
            <span className="block text-[13px] font-semibold text-gray-900 dark:text-gray-100">{item.label}</span>
            <span className="mt-0.5 block min-h-[26px] text-[10px] leading-snug text-gray-500 dark:text-gray-400">
              {item.use} · {item.duration.toFixed(2)}s
            </span>
            <span className="mt-1.5 flex gap-1.5">
              <button
                type="button"
                onClick={() => preview(item)}
                aria-label={`Preview ${item.label}`}
                className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-full bg-[#14161A] px-2 text-[11px] font-bold text-white"
              >
                <PlayIcon /> Play
              </button>
              <button
                type="button"
                disabled={!onAdd||adding}
                onClick={() => void add(item)}
                aria-label={`Add ${item.label} at playhead ${formatTime(playheadTime)}`}
                className="min-h-[36px] flex-1 rounded-full bg-[#FF8A50] px-2 text-[11px] font-extrabold text-[#20140D]"
              >
                + Add
              </button>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 border-t border-gray-100 dark:border-[#26282E] pt-4">
        <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Auto-SFX per preset
        </h3>
        <table className="mt-2 w-full text-left text-[11px]">
          <thead>
            <tr className="text-gray-500 dark:text-gray-400">
              <th className="py-1 pr-2 font-semibold">Preset</th>
              <th className="py-1 pr-2 font-semibold">Scene</th>
              <th className="py-1 pr-2 font-semibold">Keyword</th>
              <th className="py-1 font-semibold">Number</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(AUTO_SFX_MAP) as AutoSfxPreset[]).map((id) => (
              <tr
                key={id}
                className={preset === id ? 'font-bold text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'}
              >
                <td className="py-1 pr-2">{id}</td>
                <td className="py-1 pr-2">{AUTO_SFX_MAP[id].scene ?? '—'}</td>
                <td className="py-1 pr-2">{AUTO_SFX_MAP[id].keyword ?? '—'}</td>
                <td className="py-1">{AUTO_SFX_MAP[id].number ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {status && (
        <p role="status" className="mt-3 text-[12px] font-medium text-green-700">
          {status}
        </p>
      )}
    </section>
  );
}

export default SfxLibrary;
