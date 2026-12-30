/**
 * music.ts — background music for auto edits: duck under voice, fade in/out,
 * volume 25 (percent) by default, an uploaded track, or a soft synthesized
 * tune loop when no track is uploaded. No external audio files, no imports.
 *
 * Two ways to use it:
 *  1. Live preview — `music.play()`, `music.setVoiceActive(true)` while the
 *     voice speaks (or `attachVoiceAnalyser` / `attachVoiceElement` for
 *     automatic sidechain ducking), `music.stop()` fades out.
 *  2. Export — `await music.renderToBuffer(durationSec, voiceSegments)`
 *     renders the same music offline with fades + ducking baked in, ready
 *     for a mixer to lay under the voice track.
 *
 * Signal chain (each stage is its own node, so they never fight):
 *   source -> fadeGain -> duckGain -> masterGain (volume) -> destination
 *
 * Volume is in percent, 0-100, default 25 — matching the editor's sliders.
 * Use setVolumeFraction(0.25) if your value is a 0-1 fraction.
 */

export type MusicSourceKind = 'synth' | 'upload' | 'none';

export interface VoiceSegment {
  /** Seconds from the start of the timeline. */
  start: number;
  end: number;
}

export interface MusicOptions {
  /** Percent 0-100. Default 25. */
  volume?: number;
  /** Duck under voice. Default true. */
  duckEnabled?: boolean;
  /** How far to duck, in dB (negative). Default -12 dB. */
  duckDb?: number;
  /** Seconds to reach full duck once voice starts. Default 0.15. */
  duckAttackSec?: number;
  /** Seconds to come back up after voice ends. Default 0.6. */
  duckReleaseSec?: number;
  /** Fade-in on play. Default 1.2s. */
  fadeInSec?: number;
  /** Fade-out on stop. Default 1.5s. */
  fadeOutSec?: number;
  /** Loop the uploaded track / synth tune. Default true. */
  loop?: boolean;
  /** Existing context to share with the rest of the editor (optional). */
  audioContext?: AudioContext;
  /** Where music goes; default is the context destination. */
  destination?: AudioNode;
}

export interface MusicState {
  source: MusicSourceKind;
  playing: boolean;
  paused: boolean;
  /** Percent 0-100. */
  volume: number;
  duckEnabled: boolean;
  voiceActive: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  uploadName: string | null;
  uploadDurationSec: number | null;
}

export const DEFAULT_MUSIC_VOLUME = 25;
export const DEFAULT_DUCK_DB = -12;
export const DEFAULT_FADE_IN_SEC = 1.2;
export const DEFAULT_FADE_OUT_SEC = 1.5;
/** One synth loop: 4 chords x 4s bars. */
export const SYNTH_LOOP_SEC = 16;

export const MUSIC_DEFAULTS = {
  volume: DEFAULT_MUSIC_VOLUME,
  duckEnabled: true,
  duckDb: DEFAULT_DUCK_DB,
  duckAttackSec: 0.15,
  duckReleaseSec: 0.6,
  fadeInSec: DEFAULT_FADE_IN_SEC,
  fadeOutSec: DEFAULT_FADE_OUT_SEC,
  loop: true,
} as const;

/* ------------------------------------------------------------------ */
/* Pure helpers (also used to bake the envelope into an export)        */
/* ------------------------------------------------------------------ */

export function clampVolumePercent(volume: number | undefined): number {
  if (volume === undefined || !Number.isFinite(volume)) return DEFAULT_MUSIC_VOLUME;
  return Math.min(100, Math.max(0, volume));
}

export function volumePercentToGain(volumePercent: number): number {
  return clampVolumePercent(volumePercent) / 100;
}

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function smoothstep(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

export interface GainAtTimeOptions {
  /** Percent 0-100. Default 25. */
  volume?: number;
  /** Total music length; omit to skip the fade-out. */
  durationSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  duckEnabled?: boolean;
  duckDb?: number;
  duckAttackSec?: number;
  duckReleaseSec?: number;
  voiceSegments?: VoiceSegment[];
}

/**
 * Exact music gain at timeline time `tSec`: volume x fade x duck.
 * Ducking eases in over duckAttackSec before/at each voice segment and
 * releases over duckReleaseSec after it, so it never pumps between words
 * that are closer together than the release.
 */
export function musicGainAtTime(tSec: number, options: GainAtTimeOptions = {}): number {
  const fadeIn = options.fadeInSec ?? DEFAULT_FADE_IN_SEC;
  const fadeOut = options.fadeOutSec ?? DEFAULT_FADE_OUT_SEC;
  let gain = volumePercentToGain(options.volume ?? DEFAULT_MUSIC_VOLUME);

  if (fadeIn > 0) gain *= smoothstep(tSec / fadeIn);
  if (options.durationSec !== undefined && fadeOut > 0) {
    gain *= smoothstep((options.durationSec - tSec) / fadeOut);
  }

  if ((options.duckEnabled ?? true) && options.voiceSegments?.length) {
    const attack = Math.max(0.01, options.duckAttackSec ?? MUSIC_DEFAULTS.duckAttackSec);
    const release = Math.max(0.01, options.duckReleaseSec ?? MUSIC_DEFAULTS.duckReleaseSec);
    let influence = 0;
    for (const seg of options.voiceSegments) {
      if (tSec < seg.start - attack || tSec > seg.end + release) continue;
      const inPart = smoothstep((tSec - (seg.start - attack)) / attack);
      const outPart = 1 - smoothstep((tSec - seg.end) / release);
      influence = Math.max(influence, Math.min(inPart, outPart));
    }
    const duckGain = dbToGain(options.duckDb ?? DEFAULT_DUCK_DB);
    gain *= 1 - influence * (1 - duckGain);
  }
  return gain;
}

/* ------------------------------------------------------------------ */
/* Soft synth tune: Am7 - Fmaj7 - Cmaj7 - G6, pad + bass + gentle arp  */
/* ------------------------------------------------------------------ */

interface Chord {
  bassMidi: number;
  padMidi: number[];
}

const PROGRESSION: Chord[] = [
  { bassMidi: 45, padMidi: [57, 60, 64, 67] }, // Am7
  { bassMidi: 41, padMidi: [53, 57, 60, 64] }, // Fmaj7
  { bassMidi: 48, padMidi: [55, 59, 60, 64] }, // Cmaj7
  { bassMidi: 43, padMidi: [55, 59, 62, 64] }, // G6
];
const BAR_SEC = SYNTH_LOOP_SEC / PROGRESSION.length; // 4s
const ARP_PATTERN = [0, 1, 2, 3, 2, 1, 2, 3];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function tone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  peak: number,
  type: OscillatorType,
  attack = 0.4,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const a = Math.min(attack, duration / 2);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + a);
  gain.gain.setValueAtTime(Math.max(peak, 0.0002), Math.max(start + a, start + duration - a));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(dest);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

/** Schedule one 4s bar of the soft tune. Shared by live + offline render. */
function scheduleSynthBar(
  ctx: BaseAudioContext,
  dest: AudioNode,
  start: number,
  barIndex: number,
): void {
  const chord = PROGRESSION[((barIndex % PROGRESSION.length) + PROGRESSION.length) % PROGRESSION.length];
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.4;
  filter.connect(dest);

  // Warm pad, slightly detuned pairs are skipped — one soft voice per note.
  chord.padMidi.forEach((midi, i) => {
    tone(ctx, filter, midiToFreq(midi), start, BAR_SEC + 0.3, 0.045, i % 2 ? 'sine' : 'triangle', 0.9);
  });
  // Round bass root under the bar.
  tone(ctx, filter, midiToFreq(chord.bassMidi), start, BAR_SEC, 0.11, 'sine', 0.25);
  tone(ctx, filter, midiToFreq(chord.bassMidi + 7), start + BAR_SEC / 2, BAR_SEC / 2, 0.05, 'sine', 0.3);
  // Gentle arpeggio an octave up — the "tune" on top of the pad.
  const step = BAR_SEC / ARP_PATTERN.length;
  ARP_PATTERN.forEach((noteIdx, i) => {
    const midi = chord.padMidi[noteIdx % chord.padMidi.length] + 12;
    tone(ctx, filter, midiToFreq(midi), start + i * step, step * 1.8, 0.035, 'sine', 0.03);
  });
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

type Listener = (state: MusicState) => void;

export class AutoMusic {
  private volume: number;
  private duckEnabled: boolean;
  private duckDb: number;
  private duckAttackSec: number;
  private duckReleaseSec: number;
  private fadeInSec: number;
  private fadeOutSec: number;
  private loop: boolean;

  private ctx: AudioContext | null;
  private ownsContext: boolean;
  private destination: AudioNode | null;
  private fadeGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private masterGain: GainNode | null = null;

  private sourceKind: MusicSourceKind = 'synth';
  private uploadBuffer: AudioBuffer | null = null;
  private uploadName: string | null = null;

  private playing = false;
  private paused = false;
  private voiceActive = false;
  private bufferSource: AudioBufferSourceNode | null = null;
  private uploadStartedAt = 0;
  private uploadOffset = 0;
  private synthBus: GainNode | null = null;
  private synthTimer: ReturnType<typeof setInterval> | null = null;
  private nextBarTime = 0;
  private nextBarIndex = 0;
  /** Bumped on every play/stop so a pending fade-out teardown can't kill a new play. */
  private generation = 0;

  private analyserTimer: ReturnType<typeof setInterval> | null = null;
  private voiceHoldUntil = 0;
  private listeners = new Set<Listener>();

  constructor(options: MusicOptions = {}) {
    this.volume = clampVolumePercent(options.volume);
    this.duckEnabled = options.duckEnabled ?? MUSIC_DEFAULTS.duckEnabled;
    this.duckDb = options.duckDb ?? MUSIC_DEFAULTS.duckDb;
    this.duckAttackSec = options.duckAttackSec ?? MUSIC_DEFAULTS.duckAttackSec;
    this.duckReleaseSec = options.duckReleaseSec ?? MUSIC_DEFAULTS.duckReleaseSec;
    this.fadeInSec = Math.max(0, options.fadeInSec ?? MUSIC_DEFAULTS.fadeInSec);
    this.fadeOutSec = Math.max(0, options.fadeOutSec ?? MUSIC_DEFAULTS.fadeOutSec);
    this.loop = options.loop ?? MUSIC_DEFAULTS.loop;
    this.ctx = options.audioContext ?? null;
    this.ownsContext = !options.audioContext;
    this.destination = options.destination ?? null;
  }

  /* ---------------- state / subscription ---------------- */

  getState(): MusicState {
    return {
      source: this.sourceKind,
      playing: this.playing,
      paused: this.paused,
      volume: this.volume,
      duckEnabled: this.duckEnabled,
      voiceActive: this.voiceActive,
      fadeInSec: this.fadeInSec,
      fadeOutSec: this.fadeOutSec,
      uploadName: this.uploadName,
      uploadDurationSec: this.uploadBuffer ? this.uploadBuffer.duration : null,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  /* ---------------- context / chain ---------------- */

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (!this.fadeGain) {
      this.fadeGain = this.ctx.createGain();
      this.duckGain = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();
      this.fadeGain.gain.value = 0;
      this.duckGain.gain.value = this.duckTarget();
      this.masterGain.gain.value = volumePercentToGain(this.volume);
      this.fadeGain.connect(this.duckGain).connect(this.masterGain);
      this.masterGain.connect(this.destination ?? this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private duckTarget(): number {
    return this.duckEnabled && this.voiceActive ? dbToGain(this.duckDb) : 1;
  }

  private holdParam(param: AudioParam, now: number): void {
    const p = param as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
    if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(now);
    else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
  }

  /* ---------------- settings ---------------- */

  /** Percent 0-100. Default 25. Applies live while playing. */
  setVolume(volumePercent: number): void {
    this.volume = clampVolumePercent(volumePercent);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        volumePercentToGain(this.volume),
        this.ctx.currentTime,
        0.05,
      );
    }
    this.emit();
  }

  setVolumeFraction(fraction: number): void {
    this.setVolume((Number.isFinite(fraction) ? fraction : 0) * 100);
  }

  getVolume(): number {
    return this.volume;
  }

  setFades(fadeInSec?: number, fadeOutSec?: number): void {
    if (fadeInSec !== undefined && Number.isFinite(fadeInSec)) this.fadeInSec = Math.max(0, fadeInSec);
    if (fadeOutSec !== undefined && Number.isFinite(fadeOutSec)) this.fadeOutSec = Math.max(0, fadeOutSec);
    this.emit();
  }

  setDuckEnabled(enabled: boolean): void {
    this.duckEnabled = enabled;
    this.applyDuck();
    this.emit();
  }

  setDuckDb(db: number): void {
    if (Number.isFinite(db)) this.duckDb = Math.min(0, db);
    this.applyDuck();
    this.emit();
  }

  setLoop(loop: boolean): void {
    this.loop = loop;
    if (this.bufferSource) this.bufferSource.loop = loop;
  }

  /* ---------------- ducking ---------------- */

  private applyDuck(): void {
    if (!this.ctx || !this.duckGain) return;
    const now = this.ctx.currentTime;
    // setTargetAtTime time-constant: ~1/3 of the perceived ramp, so attack
    // feels quick and release glides back without pumping.
    const tc = this.duckTarget() < 1 ? this.duckAttackSec / 3 : this.duckReleaseSec / 3;
    this.duckGain.gain.setTargetAtTime(this.duckTarget(), now, Math.max(0.01, tc));
  }

  /** Call true when voice starts speaking, false when it stops. */
  setVoiceActive(active: boolean): void {
    if (this.voiceActive === active) return;
    this.voiceActive = active;
    this.applyDuck();
    this.emit();
  }

  /**
   * Duck automatically from a voice analyser (sidechain). RMS threshold
   * with hysteresis + a 350ms hold so gaps between words don't pump.
   * Returns a detach function.
   */
  attachVoiceAnalyser(analyser: AnalyserNode, threshold = 0.02): () => void {
    this.detachVoiceAnalyser();
    const data = new Float32Array(analyser.fftSize);
    this.analyserTimer = setInterval(() => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      if (rms >= threshold) {
        this.voiceHoldUntil = now + 350;
        this.setVoiceActive(true);
      } else if (rms < threshold * 0.6 && now > this.voiceHoldUntil) {
        this.setVoiceActive(false);
      }
    }, 50);
    return () => this.detachVoiceAnalyser();
  }

  detachVoiceAnalyser(): void {
    if (this.analyserTimer) clearInterval(this.analyserTimer);
    this.analyserTimer = null;
    this.setVoiceActive(false);
  }

  /**
   * Duck automatically from a voice <audio>/<video> element. The element
   * keeps playing through the shared context (a media-element source can
   * only be created once per element, so pass each element once).
   */
  attachVoiceElement(element: HTMLMediaElement, threshold?: number): () => void {
    const ctx = this.ensureContext();
    if (!ctx) return () => undefined;
    const source = ctx.createMediaElementSource(element);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser).connect(ctx.destination);
    const detach = this.attachVoiceAnalyser(analyser, threshold);
    return () => {
      detach();
      source.disconnect();
      analyser.disconnect();
    };
  }

  /**
   * Pre-schedule ducking for known voice segments (preview playback that
   * starts now, or `offsetSec` into the timeline). Replaces manual
   * setVoiceActive automation on the duck node.
   */
  scheduleDucking(segments: VoiceSegment[], offsetSec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.duckGain || !this.duckEnabled) return;
    const now = ctx.currentTime;
    const param = this.duckGain.gain;
    this.holdParam(param, now);
    const duck = dbToGain(this.duckDb);
    for (const seg of [...segments].sort((a, b) => a.start - b.start)) {
      const start = now + Math.max(0, seg.start - offsetSec);
      const end = now + Math.max(0, seg.end - offsetSec);
      if (end <= now) continue;
      param.setTargetAtTime(duck, Math.max(now, start - this.duckAttackSec), this.duckAttackSec / 3);
      param.setTargetAtTime(1, end, this.duckReleaseSec / 3);
    }
  }

  /* ---------------- source: upload / synth ---------------- */

  /**
   * Load an uploaded music track (File from an <input type=file>, or any
   * Blob). Decoded once, looped on play. Switches the source to 'upload';
   * if music is already playing it crossfades by restarting with a fade-in.
   */
  async loadUpload(file: File | Blob, name?: string): Promise<MusicState> {
    const type = (file as File).type ?? '';
    if (type && !type.startsWith('audio/') && !type.startsWith('video/')) {
      throw new Error(`Not an audio file (${type}). Choose an mp3, wav, m4a or ogg track.`);
    }
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Web Audio is not available in this browser.');
    let buffer: AudioBuffer;
    try {
      buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error('Could not decode that audio file. Try an mp3, wav, m4a or ogg track.');
    }
    this.uploadBuffer = buffer;
    this.uploadName = name ?? (file as File).name ?? 'Uploaded track';
    this.uploadOffset = 0;
    this.sourceKind = 'upload';
    if (this.playing && !this.paused) this.restartSource();
    this.emit();
    return this.getState();
  }

  async loadFromUrl(url: string, name?: string): Promise<MusicState> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load music (${res.status}).`);
    return this.loadUpload(await res.blob(), name ?? url.split('/').pop() ?? 'Track');
  }

  /** Back to the built-in soft synth tune loop. */
  useSynth(): void {
    this.sourceKind = 'synth';
    if (this.playing && !this.paused) this.restartSource();
    this.emit();
  }

  useUpload(): boolean {
    if (!this.uploadBuffer) return false;
    this.sourceKind = 'upload';
    if (this.playing && !this.paused) this.restartSource();
    this.emit();
    return true;
  }

  clearUpload(): void {
    this.uploadBuffer = null;
    this.uploadName = null;
    this.uploadOffset = 0;
    if (this.sourceKind === 'upload') this.useSynth();
    else this.emit();
  }

  /* ---------------- playback ---------------- */

  private teardownSource(): void {
    if (this.synthTimer) clearInterval(this.synthTimer);
    this.synthTimer = null;
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
      } catch {
        /* already stopped */
      }
      this.bufferSource.disconnect();
      this.bufferSource = null;
    }
    if (this.synthBus) {
      this.synthBus.disconnect();
      this.synthBus = null;
    }
  }

  private startSource(ctx: AudioContext): void {
    this.teardownSource();
    if (!this.fadeGain) return;
    if (this.sourceKind === 'upload' && this.uploadBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.uploadBuffer;
      src.loop = this.loop;
      src.connect(this.fadeGain);
      const offset = this.uploadBuffer.duration
        ? this.uploadOffset % this.uploadBuffer.duration
        : 0;
      src.start(0, offset);
      this.uploadStartedAt = ctx.currentTime - offset;
      this.bufferSource = src;
    } else {
      this.sourceKind = 'synth';
      const bus = ctx.createGain();
      bus.gain.value = 0.9;
      bus.connect(this.fadeGain);
      this.synthBus = bus;
      this.nextBarIndex = 0;
      this.nextBarTime = ctx.currentTime + 0.05;
      const scheduleAhead = () => {
        if (!this.synthBus) return;
        while (this.nextBarTime < ctx.currentTime + 0.8) {
          scheduleSynthBar(ctx, bus, this.nextBarTime, this.nextBarIndex);
          this.nextBarTime += BAR_SEC;
          this.nextBarIndex += 1;
          if (!this.loop && this.nextBarIndex >= PROGRESSION.length) {
            if (this.synthTimer) clearInterval(this.synthTimer);
            this.synthTimer = null;
            break;
          }
        }
      };
      scheduleAhead();
      this.synthTimer = setInterval(scheduleAhead, 250);
    }
  }

  private restartSource(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fadeGain) return;
    this.startSource(ctx);
    this.fadeIn(this.fadeInSec);
  }

  /** Fade the music in over `sec` (default: the configured fadeInSec). */
  fadeIn(sec: number = this.fadeInSec): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fadeGain) return;
    const now = ctx.currentTime;
    const param = this.fadeGain.gain;
    this.holdParam(param, now);
    if (sec <= 0) param.setValueAtTime(1, now);
    else param.linearRampToValueAtTime(1, now + sec);
  }

  /** Fade the music out over `sec` (default: the configured fadeOutSec). */
  fadeOut(sec: number = this.fadeOutSec): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !this.fadeGain) return Promise.resolve();
    const now = ctx.currentTime;
    const param = this.fadeGain.gain;
    this.holdParam(param, now);
    if (sec <= 0) param.setValueAtTime(0, now);
    else param.linearRampToValueAtTime(0, now + sec);
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, sec) * 1000));
  }

  /** Start (or resume) music with a fade-in. Safe to call repeatedly. */
  play(options: { fadeInSec?: number } = {}): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.generation += 1;
    if (!this.playing || this.paused) {
      this.startSource(ctx);
      this.playing = true;
      this.paused = false;
    }
    this.fadeIn(options.fadeInSec ?? this.fadeInSec);
    this.emit();
    return true;
  }

  /** Pause, remembering the uploaded track position. Short fade to avoid clicks. */
  pause(): void {
    if (!this.playing || this.paused || !this.ctx) return;
    if (this.sourceKind === 'upload' && this.uploadBuffer) {
      this.uploadOffset =
        (this.ctx.currentTime - this.uploadStartedAt) % this.uploadBuffer.duration;
    }
    this.generation += 1;
    const gen = this.generation;
    void this.fadeOut(0.25).then(() => {
      if (gen !== this.generation) return;
      this.teardownSource();
    });
    this.paused = true;
    this.emit();
  }

  /** Stop with a fade-out (default fadeOutSec). Resolves when silent. */
  async stop(options: { fadeOutSec?: number } = {}): Promise<void> {
    this.generation += 1;
    const gen = this.generation;
    this.playing = false;
    this.paused = false;
    this.uploadOffset = 0;
    this.emit();
    await this.fadeOut(options.fadeOutSec ?? this.fadeOutSec);
    if (gen === this.generation) this.teardownSource();
  }

  /* ---------------- export render ---------------- */

  /**
   * Render the music offline for export: uploaded track looped (or the
   * synth tune), with volume, fade in/out and ducking under the given
   * voice segments baked in. Returns a stereo AudioBuffer the mixer can
   * sum under the voice. Does not disturb live playback.
   */
  async renderToBuffer(
    durationSec: number,
    voiceSegments: VoiceSegment[] = [],
    options: GainAtTimeOptions = {},
  ): Promise<AudioBuffer> {
    const duration = Math.max(0.1, durationSec);
    const sampleRate = this.ctx?.sampleRate ?? 44100;
    const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const gain = offline.createGain();
    gain.connect(offline.destination);

    if (this.sourceKind === 'upload' && this.uploadBuffer) {
      const src = offline.createBufferSource();
      src.buffer = this.uploadBuffer;
      src.loop = true;
      src.connect(gain);
      src.start(0);
      src.stop(duration);
    } else {
      const bus = offline.createGain();
      bus.gain.value = 0.9;
      bus.connect(gain);
      for (let bar = 0, t = 0; t < duration; bar += 1, t += BAR_SEC) {
        scheduleSynthBar(offline, bus, t, bar);
      }
    }

    // Bake volume x fade x duck, sampled every 50ms (smooth, cheap).
    const env: GainAtTimeOptions = {
      volume: this.volume,
      fadeInSec: this.fadeInSec,
      fadeOutSec: this.fadeOutSec,
      duckEnabled: this.duckEnabled,
      duckDb: this.duckDb,
      duckAttackSec: this.duckAttackSec,
      duckReleaseSec: this.duckReleaseSec,
      ...options,
      durationSec: duration,
      voiceSegments,
    };
    const step = 0.05;
    gain.gain.setValueAtTime(musicGainAtTime(0, env), 0);
    for (let t = step; t < duration; t += step) {
      gain.gain.linearRampToValueAtTime(musicGainAtTime(t, env), t);
    }
    gain.gain.linearRampToValueAtTime(musicGainAtTime(duration, env), duration);
    return offline.startRendering();
  }

  /** Stop everything and release the context (only if this engine made it). */
  dispose(): void {
    this.generation += 1;
    this.detachVoiceAnalyser();
    this.teardownSource();
    this.playing = false;
    this.paused = false;
    this.listeners.clear();
    if (this.ctx && this.ownsContext) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.fadeGain = null;
    this.duckGain = null;
    this.masterGain = null;
  }
}

/** Shared instance for the auto editor; volume 25, duck on, synth tune. */
export const music = new AutoMusic();

export default AutoMusic;
