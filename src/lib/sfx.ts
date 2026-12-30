/**
 * sfx.ts — tiny synthesized UI sound effects.
 *
 * No external audio files: every sound is generated with the Web Audio API
 * (oscillators + a generated noise buffer). Safe to import anywhere —
 * the AudioContext is created lazily on first play (after a user gesture,
 * as browsers require) and all functions no-op where Web Audio is absent.
 */

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (!ctx) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }

  // Browsers start the context suspended until a user gesture.
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
  return ctx;
}

function getNoiseBuffer(audio: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== audio.sampleRate) {
    const length = Math.max(1, Math.floor(audio.sampleRate * 1)); // 1s
    noiseBuffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  return noiseBuffer;
}

function clampVolume(volume: number | undefined, fallback: number): number {
  if (volume === undefined || !Number.isFinite(volume)) return fallback;
  return Math.min(1, Math.max(0, volume));
}

/** Short, round "pop" — sine pitch drop with a fast decay. */
export function playPop(volume?: number): void {
  const audio = getContext();
  if (!audio) return;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);

  const peak = clampVolume(volume, 0.25);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

  osc.connect(gain);
  gain.connect(audio.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(now);
  osc.stop(now + 0.18);
}

/** Airy "whoosh" — filtered noise sweeping up then down. */
export function playWhoosh(volume?: number): void {
  const audio = getContext();
  if (!audio) return;

  const now = audio.currentTime;
  const duration = 0.45;
  const source = audio.createBufferSource();
  source.buffer = getNoiseBuffer(audio);
  source.loop = true;

  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(1.1, now);
  filter.frequency.setValueAtTime(400, now);
  filter.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.45);
  filter.frequency.exponentialRampToValueAtTime(500, now + duration);

  const gain = audio.createGain();
  const peak = clampVolume(volume, 0.18);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(peak, 0.0002),
    now + duration * 0.4,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  source.start(now);
  source.stop(now + duration + 0.02);
}

/** Crisp UI "click" — very short high tick. */
export function playClick(volume?: number): void {
  const audio = getContext();
  if (!audio) return;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(1800, now);
  osc.frequency.exponentialRampToValueAtTime(900, now + 0.035);

  const peak = clampVolume(volume, 0.15);
  gain.gain.setValueAtTime(Math.max(peak, 0.0002), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

  osc.connect(gain);
  gain.connect(audio.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(now);
  osc.stop(now + 0.06);
}

/** Stop handle returned by the typing/send synths (pause/unmount safe). */
export type SfxStop = () => void;
const NOOP_STOP: SfxStop = () => undefined;

/**
 * One soft keyboard key tap, for typing / write-on text reveals.
 * Low default volume; pitch wobbles slightly so a run of keys does not
 * sound like a metronome. Returns a stop() that silences it immediately.
 */
export function playTypingKey(volume?: number): SfxStop {
  const audio = getContext();
  if (!audio) return NOOP_STOP;
  const now = audio.currentTime;
  const pitch = 0.92 + Math.random() * 0.2;
  const out = audio.createGain();
  out.gain.value = 1;
  out.connect(audio.destination);

  const source = audio.createBufferSource();
  source.buffer = getNoiseBuffer(audio);
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(1600 * pitch, now);
  const noiseGain = audio.createGain();
  const peak = clampVolume(volume, 0.06);
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), now + 0.004);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
  source.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(out);

  const osc = audio.createOscillator();
  const oscGain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(950 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(620 * pitch, now + 0.04);
  oscGain.gain.setValueAtTime(Math.max(peak * 0.45, 0.0002), now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
  osc.connect(oscGain);
  oscGain.connect(out);

  let stopped = false;
  const cleanup = () => {
    try { source.disconnect(); } catch { /* gone */ }
    try { filter.disconnect(); } catch { /* gone */ }
    try { noiseGain.disconnect(); } catch { /* gone */ }
    try { osc.disconnect(); } catch { /* gone */ }
    try { oscGain.disconnect(); } catch { /* gone */ }
    try { out.disconnect(); } catch { /* gone */ }
  };
  source.onended = cleanup;
  source.start(now);
  source.stop(now + 0.06);
  osc.start(now);
  osc.stop(now + 0.06);
  return () => {
    if (stopped) return;
    stopped = true;
    try { out.gain.cancelScheduledValues(audio.currentTime); out.gain.setValueAtTime(0, audio.currentTime); } catch { /* gone */ }
    try { source.stop(); } catch { /* already stopped */ }
    try { osc.stop(); } catch { /* already stopped */ }
    cleanup();
  };
}

/**
 * Message-send pop: short rising swoop landing on a soft blip.
 * Plays when a typing/write-on reveal finishes. Low default volume.
 * Returns a stop() that silences it immediately.
 */
export function playSendPop(volume?: number): SfxStop {
  const audio = getContext();
  if (!audio) return NOOP_STOP;
  const now = audio.currentTime;
  const duration = 0.28;
  const out = audio.createGain();
  out.gain.value = 1;
  out.connect(audio.destination);
  const peak = clampVolume(volume, 0.12);

  const osc = audio.createOscillator();
  const oscGain = audio.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.exponentialRampToValueAtTime(1320, now + duration * 0.8);
  oscGain.gain.setValueAtTime(0.0001, now);
  oscGain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), now + 0.02);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(oscGain);
  oscGain.connect(out);

  const blip = audio.createOscillator();
  const blipGain = audio.createGain();
  blip.type = "sine";
  blip.frequency.setValueAtTime(1568, now + duration * 0.72);
  blipGain.gain.setValueAtTime(0.0001, now + duration * 0.72);
  blipGain.gain.exponentialRampToValueAtTime(Math.max(peak * 0.6, 0.0002), now + duration * 0.72 + 0.005);
  blipGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  blip.connect(blipGain);
  blipGain.connect(out);

  let stopped = false;
  const cleanup = () => {
    for (const node of [osc, oscGain, blip, blipGain, out]) {
      try { node.disconnect(); } catch { /* gone */ }
    }
  };
  osc.onended = cleanup;
  osc.start(now);
  osc.stop(now + duration + 0.02);
  blip.start(now + duration * 0.72);
  blip.stop(now + duration + 0.02);
  return () => {
    if (stopped) return;
    stopped = true;
    try { out.gain.cancelScheduledValues(audio.currentTime); out.gain.setValueAtTime(0, audio.currentTime); } catch { /* gone */ }
    try { osc.stop(); } catch { /* already stopped */ }
    try { blip.stop(); } catch { /* already stopped */ }
    cleanup();
  };
}
