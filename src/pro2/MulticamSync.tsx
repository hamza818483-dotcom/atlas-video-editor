import { useEffect, useMemo, useRef, useState } from "react";

type Angle = {
  id: number;
  label: string;
  name: string;
  offsetMs: number;
  enabled: boolean;
  hue: string;
  bar: string;
  ring: string;
};

type Cut = {
  id: number;
  atMs: number;
  from: number;
  to: number;
};

const INITIAL_ANGLES: Angle[] = [
  { id: 0, label: "A", name: "Camera A — Wide", offsetMs: 0, enabled: true, hue: "bg-orange-500", bar: "bg-orange-400", ring: "ring-orange-400 border-orange-400" },
  { id: 1, label: "B", name: "Camera B — Close-up", offsetMs: 120, enabled: true, hue: "bg-sky-500", bar: "bg-sky-400", ring: "ring-sky-400 border-sky-400" },
  { id: 2, label: "C", name: "Camera C — Side", offsetMs: -240, enabled: true, hue: "bg-emerald-500", bar: "bg-emerald-400", ring: "ring-emerald-400 border-emerald-400" },
  { id: 3, label: "D", name: "Camera D — Detail", offsetMs: 480, enabled: true, hue: "bg-violet-500", bar: "bg-violet-400", ring: "ring-violet-400 border-violet-400" },
];

const OFFSET_LIMIT = 2000;
const WAVE_BARS = 72;

function clampOffset(value: number) {
  return Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, Math.round(value)));
}

function formatTime(ms: number) {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

function formatOffset(ms: number) {
  return `${ms > 0 ? "+" : ""}${ms} ms`;
}

/** Deterministic pseudo-waveform so every angle has a stable, distinct shape. */
function makeWaveform(seed: number) {
  let state = seed * 9301 + 49297;
  const next = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  return Array.from({ length: WAVE_BARS }, (_, i) => {
    const envelope = 0.45 + 0.4 * Math.abs(Math.sin(i / 7 + seed));
    const transient = i % 18 === seed % 18 ? 0.45 : 0;
    return Math.min(1, 0.18 + next() * envelope + transient);
  });
}

export default function MulticamSync({ onAdd }: { onAdd?: (t: string) => void }) {
  const [angles, setAngles] = useState<Angle[]>(INITIAL_ANGLES);
  const [active, setActive] = useState(0);
  const [master, setMaster] = useState(0);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [added, setAdded] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const baseMsRef = useRef(0);
  const cutIdRef = useRef(1);

  const waveforms = useMemo(() => INITIAL_ANGLES.map((a) => makeWaveform(a.id + 3)), []);
  const enabledCount = angles.filter((a) => a.enabled).length;
  const maxDrift = Math.max(...angles.filter((a) => a.enabled).map((a) => Math.abs(a.offsetMs - angles[master].offsetMs)), 0);
  const synced = maxDrift <= 40;

  useEffect(() => {
    if (!playing) return;
    startedAtRef.current = performance.now();
    let frame = 0;
    const tick = () => {
      if (startedAtRef.current !== null) {
        setElapsedMs(baseMsRef.current + performance.now() - startedAtRef.current);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      baseMsRef.current += startedAtRef.current ? performance.now() - startedAtRef.current : 0;
      startedAtRef.current = null;
    };
  }, [playing]);

  const switchAngle = (to: number) => {
    if (to === active || !angles[to].enabled) return;
    if (recording) {
      setCuts((prev) => [...prev, { id: cutIdRef.current++, atMs: Math.round(elapsedMs), from: active, to }]);
    }
    setActive(to);
    setAdded(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const index = ["1", "2", "3", "4"].indexOf(e.key);
      if (index >= 0) switchAngle(index);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, angles, recording, elapsedMs]);

  const updateAngle = (id: number, patch: Partial<Angle>) => {
    setAngles((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    setAdded(false);
  };

  const autoSync = () => {
    // Align every enabled angle to the master reference track.
    const reference = angles[master].offsetMs;
    setAngles((prev) => prev.map((a) => (a.enabled ? { ...a, offsetMs: reference } : a)));
    setAdded(false);
  };

  const resetTimer = () => {
    setPlaying(false);
    baseMsRef.current = 0;
    setElapsedMs(0);
  };

  const addToTimeline = () => {
    const angleSummary = angles
      .filter((a) => a.enabled)
      .map((a) => `${a.label} "${a.name}" offset ${formatOffset(a.offsetMs)}${a.id === master ? " (master)" : ""}`)
      .join(", ");
    const cutSummary = cuts.length
      ? cuts.map((c) => `${formatTime(c.atMs)} ${angles[c.from].label}->${angles[c.to].label}`).join("; ")
      : "no cuts recorded";
    onAdd?.(`Multicam sync (${enabledCount} angles): ${angleSummary}. Cuts: ${cutSummary}.`);
    setAdded(true);
  };

  return (
    <section className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-xl">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold tracking-wide">Multicam Sync</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Align up to 4 angles by audio offset, then switch angles to record cuts. Keys 1–4 switch live.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            synced ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-amber-500/40 bg-amber-500/10 text-amber-300"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${synced ? "bg-emerald-400" : "bg-amber-400"}`} />
          {synced ? "In sync" : `Drift ${maxDrift} ms`}
        </span>
        <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-xs tabular-nums text-zinc-200">
          {formatTime(elapsedMs)}
        </span>
      </header>

      {/* Transport */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="h-8 rounded-md bg-orange-500 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-orange-400 active:scale-[0.98]"
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={resetTimer}
          className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98]"
        >
          Reset time
        </button>
        <button
          type="button"
          aria-pressed={recording}
          onClick={() => setRecording((r) => !r)}
          className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-semibold transition active:scale-[0.98] ${
            recording
              ? "border-red-500/50 bg-red-500/10 text-red-300 hover:border-red-400"
              : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${recording ? "animate-pulse bg-red-500" : "bg-zinc-500"}`} />
          {recording ? "Recording cuts" : "Record cuts"}
        </button>
        <div className="mx-1 hidden h-6 w-px bg-zinc-800 sm:block" />
        <button
          type="button"
          onClick={autoSync}
          className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98]"
        >
          Auto-sync to master {angles[master].label}
        </button>
        <button
          type="button"
          onClick={() => {
            setAngles((prev) => prev.map((a) => ({ ...a, offsetMs: 0 })));
            setAdded(false);
          }}
          className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98]"
        >
          Zero offsets
        </button>
      </div>

      {/* Angle switcher */}
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Switch camera angle">
        {angles.map((angle) => {
          const isActive = angle.id === active;
          return (
            <button
              key={angle.id}
              type="button"
              disabled={!angle.enabled}
              aria-pressed={isActive}
              onClick={() => switchAngle(angle.id)}
              className={`relative overflow-hidden rounded-lg border bg-zinc-900 p-3 text-left transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
                isActive ? `ring-2 ${angle.ring}` : "border-zinc-800 hover:border-zinc-600"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-zinc-950 ${angle.hue}`}>
                  {angle.label}
                </span>
                {isActive ? (
                  <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Program
                  </span>
                ) : (
                  <span className="rounded border border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    Key {angle.id + 1}
                  </span>
                )}
              </div>
              {/* Mini preview: offset-shifted waveform strip */}
              <div className="relative mt-3 flex h-10 items-center gap-[2px] overflow-hidden rounded bg-zinc-950 px-1" aria-hidden="true">
                <div
                  className="flex h-full items-center gap-[2px] transition-transform duration-150"
                  style={{ transform: `translateX(${Math.max(-24, Math.min(24, angle.offsetMs / 40))}px)` }}
                >
                  {waveforms[angle.id].slice(0, 36).map((v, i) => (
                    <span
                      key={i}
                      className={`w-[3px] shrink-0 rounded-full ${isActive ? angle.bar : "bg-zinc-600"}`}
                      style={{ height: `${Math.max(12, v * 100)}%` }}
                    />
                  ))}
                </div>
                <span className="absolute inset-y-0 left-1/2 w-px bg-zinc-100/50" />
              </div>
              <p className="mt-2 truncate text-xs font-semibold text-zinc-100">{angle.name}</p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                Offset {formatOffset(angle.offsetMs)}
                {angle.id === master ? " · master" : ""}
              </p>
            </button>
          );
        })}
      </div>

      {/* Angle slots: name, enable, master, offset slider */}
      <div className="mt-4 space-y-2">
        {angles.map((angle) => (
          <div
            key={angle.id}
            className={`rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 transition ${angle.enabled ? "" : "opacity-50"}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px] font-bold text-zinc-950 ${angle.hue}`}>
                {angle.label}
              </span>
              <input
                value={angle.name}
                onChange={(e) => updateAngle(angle.id, { name: e.target.value })}
                aria-label={`Angle ${angle.label} source name`}
                className="h-8 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-100 outline-none transition focus:border-orange-400"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-300">
                <input
                  type="checkbox"
                  checked={angle.enabled}
                  onChange={(e) => updateAngle(angle.id, { enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-orange-500"
                />
                Enabled
              </label>
              <button
                type="button"
                onClick={() => setMaster(angle.id)}
                aria-pressed={master === angle.id}
                className={`h-8 rounded-md border px-2.5 text-[11px] font-semibold transition active:scale-[0.98] ${
                  master === angle.id
                    ? "border-orange-400 bg-orange-500/15 text-orange-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                }`}
              >
                {master === angle.id ? "Master" : "Set master"}
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] font-medium uppercase tracking-wide text-zinc-500">Sync offset</span>
              <button
                type="button"
                aria-label={`Nudge angle ${angle.label} 10 ms earlier`}
                onClick={() => updateAngle(angle.id, { offsetMs: clampOffset(angle.offsetMs - 10) })}
                className="h-7 w-9 shrink-0 rounded-md border border-zinc-700 bg-zinc-900 font-mono text-[11px] text-zinc-200 transition hover:border-zinc-500 active:scale-[0.97]"
              >
                -10
              </button>
              <input
                type="range"
                min={-OFFSET_LIMIT}
                max={OFFSET_LIMIT}
                step={10}
                value={angle.offsetMs}
                disabled={!angle.enabled}
                onChange={(e) => updateAngle(angle.id, { offsetMs: clampOffset(Number(e.target.value)) })}
                aria-label={`Angle ${angle.label} sync offset in milliseconds`}
                className="min-w-0 flex-1 accent-orange-500"
              />
              <button
                type="button"
                aria-label={`Nudge angle ${angle.label} 10 ms later`}
                onClick={() => updateAngle(angle.id, { offsetMs: clampOffset(angle.offsetMs + 10) })}
                className="h-7 w-9 shrink-0 rounded-md border border-zinc-700 bg-zinc-900 font-mono text-[11px] text-zinc-200 transition hover:border-zinc-500 active:scale-[0.97]"
              >
                +10
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <input
                  type="number"
                  min={-OFFSET_LIMIT}
                  max={OFFSET_LIMIT}
                  step={10}
                  value={angle.offsetMs}
                  disabled={!angle.enabled}
                  onChange={(e) => updateAngle(angle.id, { offsetMs: clampOffset(Number(e.target.value) || 0) })}
                  aria-label={`Angle ${angle.label} offset value in milliseconds`}
                  className="h-8 w-[76px] rounded-md border border-zinc-800 bg-zinc-950 px-2 text-right font-mono text-xs tabular-nums text-zinc-100 outline-none transition focus:border-orange-400"
                />
                <span className="text-[11px] text-zinc-500">ms</span>
              </div>
            </div>
            <div className="mt-1 flex justify-between pl-[72px] pr-[120px] font-mono text-[10px] text-zinc-600" aria-hidden="true">
              <span>-2000</span>
              <span>0</span>
              <span>+2000</span>
            </div>
          </div>
        ))}
      </div>

      {/* Waveform alignment view */}
      <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-300">Waveform alignment</h3>
          <p className="text-[11px] text-zinc-500">Bars shift with each offset. Line up the peaks against the centre marker.</p>
        </div>
        <div className="relative mt-3 space-y-1.5">
          <span className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-px bg-orange-400/70" aria-hidden="true" />
          {angles.map((angle) => (
            <div key={angle.id} className={`flex items-center gap-2 ${angle.enabled ? "" : "opacity-35"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold text-zinc-950 ${angle.hue}`}>
                {angle.label}
              </span>
              <div className="relative h-9 min-w-0 flex-1 overflow-hidden rounded bg-zinc-950" aria-hidden="true">
                <div
                  className="absolute inset-y-0 left-0 flex w-full items-center gap-[2px] px-1 transition-transform duration-150"
                  style={{ transform: `translateX(${Math.max(-60, Math.min(60, angle.offsetMs / 16))}px)` }}
                >
                  {waveforms[angle.id].map((v, i) => (
                    <span
                      key={i}
                      className={`min-w-[2px] flex-1 rounded-full ${angle.id === active ? angle.bar : "bg-zinc-600"}`}
                      style={{ height: `${Math.max(10, v * 100)}%` }}
                    />
                  ))}
                </div>
                {playing && (
                  <span
                    className="absolute inset-y-0 w-px bg-zinc-100/80"
                    style={{ left: `${(elapsedMs % 30000) / 300}%` }}
                  />
                )}
              </div>
              <span className="w-[72px] shrink-0 text-right font-mono text-[11px] tabular-nums text-zinc-400">
                {formatOffset(angle.offsetMs)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Cut list */}
      <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex-1 text-xs font-semibold uppercase tracking-wide text-zinc-300">
            Cut list <span className="ml-1 font-mono normal-case text-zinc-500">({cuts.length})</span>
          </h3>
          <button
            type="button"
            disabled={cuts.length === 0}
            onClick={() => setCuts((prev) => prev.slice(0, -1))}
            className="h-7 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-semibold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Undo last
          </button>
          <button
            type="button"
            disabled={cuts.length === 0}
            onClick={() => setCuts([])}
            className="h-7 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-semibold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear
          </button>
        </div>

        {cuts.length === 0 ? (
          <p className="mt-3 rounded-md border border-dashed border-zinc-800 bg-zinc-950 px-3 py-4 text-center text-xs text-zinc-500">
            No cuts yet. Press Play, keep recording on, and switch angles above — each switch is logged with its time.
          </p>
        ) : (
          <ol className="mt-3 max-h-44 space-y-1 overflow-y-auto pr-1">
            {cuts.map((cut, index) => {
              const prevAt = index === 0 ? 0 : cuts[index - 1].atMs;
              return (
                <li
                  key={cut.id}
                  className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                >
                  <span className="w-6 shrink-0 font-mono text-[11px] text-zinc-500">#{index + 1}</span>
                  <span className="shrink-0 font-mono tabular-nums text-zinc-100">{formatTime(cut.atMs)}</span>
                  <span className="flex shrink-0 items-center gap-1.5 font-semibold">
                    <span className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-zinc-950 ${angles[cut.from].hue}`}>
                      {angles[cut.from].label}
                    </span>
                    <span className="text-zinc-500" aria-hidden="true">-&gt;</span>
                    <span className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-zinc-950 ${angles[cut.to].hue}`}>
                      {angles[cut.to].label}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-zinc-400">
                    {angles[cut.to].name}
                    <span className="ml-2 font-mono text-[11px] text-zinc-500">+{((cut.atMs - prevAt) / 1000).toFixed(1)}s</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete cut ${index + 1} at ${formatTime(cut.atMs)}`}
                    onClick={() => setCuts((prev) => prev.filter((c) => c.id !== cut.id))}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold text-zinc-500 transition hover:bg-zinc-800 hover:text-red-300"
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Footer action */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={addToTimeline}
          disabled={enabledCount === 0}
          className="h-9 rounded-md bg-orange-500 px-4 text-xs font-semibold text-zinc-950 transition hover:bg-orange-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add multicam edit to timeline
        </button>
        <p className="text-[11px] text-zinc-500" role="status">
          {added
            ? "Added: angles, offsets and cut list sent to the timeline."
            : `${enabledCount} of 4 angles enabled · ${cuts.length} cut${cuts.length === 1 ? "" : "s"} recorded · master ${angles[master].label}`}
        </p>
      </div>
    </section>
  );
}
