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
