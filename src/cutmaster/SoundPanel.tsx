import { useEffect, useRef, useState } from 'react';

type SfxKind = 'pop' | 'whoosh' | 'tick' | 'chime';

interface SfxDef {
  kind: SfxKind;
  name: string;
  desc: string;
  duration: string;
}

const SFX: SfxDef[] = [
  { kind: 'pop', name: 'Pop', desc: 'Subtitle / card entrance hit', duration: '0.15s' },
  { kind: 'whoosh', name: 'Whoosh', desc: 'Transition sweep between scenes', duration: '0.45s' },
  { kind: 'tick', name: 'Tick', desc: 'List item / checklist step', duration: '0.06s' },
  { kind: 'chime', name: 'Chime', desc: 'Key point / answer reveal', duration: '0.60s' },
];

interface MusicNodes {
  oscillators: OscillatorNode[];
  gain: GainNode;
  lfo: OscillatorNode;
}

function dbLabel(volume: number): string {
  if (volume <= 0) return 'Mute';
  const db = 20 * Math.log10(volume / 100);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export default function SoundPanel({ onAdd }: { onAdd?: (t: string) => void }) {
  const [voiceVolume, setVoiceVolume] = useState(90);
  const [musicVolume, setMusicVolume] = useState(25);
  const [sfxVolume, setSfxVolume] = useState(70);
  const [musicOn, setMusicOn] = useState(false);
  const [duckUnderVoice, setDuckUnderVoice] = useState(true);
  const [noiseReduction, setNoiseReduction] = useState(true);
  const [autoGain, setAutoGain] = useState(true);
  const [status, setStatus] = useState('Preview an effect, then add it to the timeline.');

  const ctxRef = useRef<AudioContext | null>(null);
  const musicRef = useRef<MusicNodes | null>(null);
  const musicVolumeRef = useRef(musicVolume);
  musicVolumeRef.current = musicVolume;

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        setStatus('WebAudio is not supported in this browser.');
        return null;
      }
      ctxRef.current = new Ctor();
    }
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume();
    return ctxRef.current;
  };

  const playSfx = (kind: SfxKind) => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(1, sfxVolume / 100));
    master.connect(ctx.destination);

    if (kind === 'pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(700, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.9, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === 'whoosh') {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.45);
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(500, now + 0.45);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.35, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.46);
    } else if (kind === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1250, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.25, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      [880, 1318.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + i * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.4, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
        osc.connect(gain).connect(master);
        osc.start(start);
        osc.stop(start + 0.56);
      });
    }
    const def = SFX.find((s) => s.kind === kind);
    setStatus(`Previewing ${def ? def.name : kind} at ${sfxVolume}% SFX volume.`);
  };

  const stopMusic = () => {
    const ctx = ctxRef.current;
    const nodes = musicRef.current;
    if (!ctx || !nodes) return;
    const now = ctx.currentTime;
    nodes.gain.gain.cancelScheduledValues(now);
    nodes.gain.gain.setTargetAtTime(0.0001, now, 0.12);
    nodes.oscillators.forEach((osc) => {
      try {
        osc.stop(now + 0.5);
      } catch {
        /* already stopped */
      }
    });
    try {
      nodes.lfo.stop(now + 0.5);
    } catch {
      /* already stopped */
    }
    musicRef.current = null;
  };

  const startMusic = () => {
    const ctx = ensureContext();
    if (!ctx) return false;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, (musicVolumeRef.current / 100) * 0.18),
      now + 0.6,
    );
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 750;
    filter.Q.value = 0.4;
    filter.connect(gain).connect(ctx.destination);

    // Soft A-minor pad: A2, E3, A3, C4 with slight detune for width.
    const chord: Array<{ freq: number; type: OscillatorType; level: number }> = [
      { freq: 110, type: 'sine', level: 0.5 },
      { freq: 164.81, type: 'sine', level: 0.32 },
      { freq: 220, type: 'triangle', level: 0.22 },
      { freq: 261.63, type: 'sine', level: 0.18 },
    ];
    const oscillators = chord.map(({ freq, type, level }, i) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = i % 2 === 0 ? -4 : 4;
      oscGain.gain.value = level;
      osc.connect(oscGain).connect(filter);
      osc.start(now);
      return osc;
    });

    // Slow filter movement so the bed breathes instead of sitting static.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start(now);

    musicRef.current = { oscillators, gain, lfo };
    return true;
  };

  const toggleMusic = () => {
    if (musicOn) {
      stopMusic();
      setMusicOn(false);
      setStatus('Music bed stopped.');
    } else if (startMusic()) {
      setMusicOn(true);
      setStatus(`Music bed playing at ${musicVolume}% music volume.`);
    }
  };

  // Live-update the playing bed when the music slider moves.
  useEffect(() => {
    const ctx = ctxRef.current;
    const nodes = musicRef.current;
    if (!ctx || !nodes || !musicOn) return;
    nodes.gain.gain.setTargetAtTime(
      Math.max(0.0001, (musicVolume / 100) * 0.18),
      ctx.currentTime,
      0.08,
    );
  }, [musicVolume, musicOn]);

  // Stop all generated audio when the panel unmounts.
  useEffect(
    () => () => {
      stopMusic();
      if (ctxRef.current) void ctxRef.current.close().catch(() => undefined);
      ctxRef.current = null;
    },
    [],
  );

  const addToTimeline = (title: string) => {
    onAdd?.(title);
    setStatus(onAdd ? `Added "${title}" to the timeline.` : `"${title}" ready. No timeline handler connected.`);
  };

  const chain = [
    'High-pass 80 Hz',
    noiseReduction ? 'Noise reduction' : null,
    autoGain ? 'Auto gain to -14 LUFS' : null,
    'Limiter -1 dBTP',
  ]
    .filter(Boolean)
    .join('  ->  ');

  return (
    <div className="space-y-3">
      <div>
        <div className="section-title">Sound</div>
        <p className="muted mt-0.5 text-xs leading-relaxed">
          Generated SFX, a soft music bed, mix levels and voice cleanup.
        </p>
      </div>

      <section aria-label="Sound effects" className="space-y-2">
        <div className="label">Sound effects</div>
        {SFX.map((sfx) => (
          <div
            key={sfx.kind}
            className="card flex items-center gap-2 p-2.5"
            style={{ background: 'var(--surface2)' }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">{sfx.name}</span>
                <span className="chip">{sfx.duration}</span>
              </div>
              <div className="muted truncate text-xs">{sfx.desc}</div>
            </div>
            <button type="button" className="btn2 shrink-0" onClick={() => playSfx(sfx.kind)}>
              Preview
            </button>
            <button
              type="button"
              className="btn shrink-0"
              onClick={() => addToTimeline(`SFX: ${sfx.name}`)}
            >
              Add
            </button>
          </div>
        ))}
      </section>

      <section aria-label="Music bed" className="card space-y-2.5 p-3" style={{ background: 'var(--surface2)' }}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold">Music bed</div>
            <div className="muted text-xs">Soft ambient pad under the voice</div>
          </div>
          <span className="chip" aria-live="polite">
            {musicOn ? 'Playing' : 'Stopped'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={musicOn ? 'btn2' : 'btn'}
            aria-pressed={musicOn}
            onClick={toggleMusic}
          >
            {musicOn ? 'Stop bed' : 'Play bed'}
          </button>
          <button type="button" className="btn2" onClick={() => addToTimeline('Music bed')}>
            Add to timeline
          </button>
        </div>
        <Toggle
          label="Duck under voice"
          desc="Lower the bed while speech is present"
          checked={duckUnderVoice}
          onChange={(v) => {
            setDuckUnderVoice(v);
            setStatus(v ? 'Music will duck under the voice.' : 'Music ducking off.');
          }}
        />
      </section>

      <section aria-label="Volumes" className="space-y-2.5">
        <div className="label">Volumes</div>
        <VolumeSlider
          id="sound-voice-volume"
          label="Voice"
          value={voiceVolume}
          onChange={setVoiceVolume}
        />
        <VolumeSlider
          id="sound-music-volume"
          label="Music"
          value={musicVolume}
          onChange={setMusicVolume}
        />
        <VolumeSlider id="sound-sfx-volume" label="SFX" value={sfxVolume} onChange={setSfxVolume} />
        <p className="muted text-xs leading-relaxed">
          Music and SFX preview levels update live. Voice level applies to the voice track on
          export.
        </p>
      </section>

      <section aria-label="Voice clean" className="card space-y-2.5 p-3" style={{ background: 'var(--surface2)' }}>
        <div>
          <div className="text-[13px] font-semibold">Voice clean</div>
          <div className="muted text-xs">Cleanup chain for the recorded voice</div>
        </div>
        <Toggle
          label="Noise reduction"
          desc="Reduce room tone, fan and hiss"
          checked={noiseReduction}
          onChange={(v) => {
            setNoiseReduction(v);
            setStatus(v ? 'Noise reduction on.' : 'Noise reduction off.');
          }}
        />
        <Toggle
          label="Auto gain"
          desc="Even out loud and quiet speech"
          checked={autoGain}
          onChange={(v) => {
            setAutoGain(v);
            setStatus(v ? 'Auto gain on.' : 'Auto gain off.');
          }}
        />
        <div
          className="rounded p-2 text-xs leading-relaxed"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <span className="label">Chain</span>
          <div className="mt-1">{chain}</div>
        </div>
      </section>

      <p className="muted text-xs leading-relaxed" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

function VolumeSlider({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium">
          {label}
        </label>
        <span className="muted text-xs tabular-nums">
          {value}% · {dbLabel(value)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-valuetext={`${value} percent`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

function Toggle({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{label}</div>
        <div className="muted text-xs">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full"
        style={{
          background: checked ? 'var(--accent)' : 'var(--border)',
          transition: 'background var(--motion)',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute top-0.5 h-5 w-5 rounded-full"
          style={{
            left: checked ? '22px' : '2px',
            background: checked ? 'var(--on-accent)' : 'var(--surface)',
            transition: 'left var(--motion)',
          }}
        />
      </button>
    </div>
  );
}
