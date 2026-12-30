import { useEffect, useMemo, useRef, useState } from "react";

type Scene = {
  id: string;
  text: string;
  duration: number; // seconds
};

type SceneEditorProps = {
  onAdd?: (t: string) => void;
};

const STORAGE_KEY = "atlas-cutmaster-scenes-v1";
const MIN_DURATION = 0.5;
const MAX_DURATION = 120;
const DEFAULT_DURATION = 3;

// Muted clip palette from the UI tokens, cycled per scene.
const THUMB_COLORS = ["#3E4A5A", "#3F5A4C", "#5A4A3A", "#7A4E38", "#3A4A66"];

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `scene-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DURATION;
  return Math.min(MAX_DURATION, Math.max(MIN_DURATION, Math.round(value * 10) / 10));
}

function defaultScenes(): Scene[] {
  return [
    { id: makeId(), text: "Opening hook", duration: 3 },
    { id: makeId(), text: "Main point", duration: 5 },
    { id: makeId(), text: "Call to action", duration: 3 },
  ];
}

function isScene(value: unknown): value is Scene {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.text === "string" &&
    typeof v.duration === "number"
  );
}

function loadSaved(): { scenes: Scene[]; selectedId: string | null } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const scenes = defaultScenes();
      return { scenes, selectedId: scenes[0]?.id ?? null };
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) throw new Error("bad save");
    const data = parsed as Record<string, unknown>;
    const scenes = Array.isArray(data.scenes)
      ? data.scenes.filter(isScene).map((s) => ({ ...s, duration: clampDuration(s.duration) }))
      : [];
    const selectedId =
      typeof data.selectedId === "string" &&
      scenes.some((s) => s.id === data.selectedId)
        ? data.selectedId
        : (scenes[0]?.id ?? null);
    return { scenes, selectedId };
  } catch {
    const scenes = defaultScenes();
    return { scenes, selectedId: scenes[0]?.id ?? null };
  }
}

function formatDuration(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds * 10) / 10;
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded - minutes * 60;
  const secText = seconds % 1 === 0 ? String(seconds) : seconds.toFixed(1);
  return minutes > 0 ? `${minutes}m ${secText}s` : `${secText}s`;
}

/* ---------- small inline SVG icons (no emoji) ---------- */

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  plus: "M12 5v14M5 12h14",
  copy: "M8 8h12v12H8zM4 4h12v12",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  timeline: "M4 6h16M4 12h10M4 18h13",
};

function IconButton({
  label,
  path,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  path: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--border)] bg-[var(--surface2)] text-[var(--muted)] transition-colors hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-35"
      style={danger ? { color: "#E5484D" } : undefined}
    >
      <Icon path={path} />
    </button>
  );
}

/* ---------- duration number field (keeps its own text while typing) ---------- */

function DurationField({
  duration,
  onCommit,
}: {
  duration: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(duration));
  return (
    <input
      type="number"
      className="field"
      min={MIN_DURATION}
      max={MAX_DURATION}
      step={0.5}
      value={draft}
      aria-label="Scene duration in seconds"
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onCommit(clampDuration(parsed));
      }}
      onBlur={() => setDraft(String(duration))}
    />
  );
}

/* ---------- main component ---------- */

export default function SceneEditor({ onAdd }: SceneEditorProps) {
  const [initial] = useState(loadSaved);
  const [scenes, setScenes] = useState<Scene[]>(initial.scenes);
  const [selectedId, setSelectedId] = useState<string | null>(initial.selectedId);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const firstRender = useRef(true);

  const selectedIndex = scenes.findIndex((s) => s.id === selectedId);
  const selected = selectedIndex >= 0 ? scenes[selectedIndex] : null;
  const totalDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + s.duration, 0),
    [scenes],
  );

  // Autosave to localStorage, debounced.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ scenes, selectedId }),
        );
      } catch {
        // Storage full or unavailable: keep editing in memory.
      }
      setSaveState("saved");
    }, 400);
    return () => window.clearTimeout(timer);
  }, [scenes, selectedId]);

  function addScene() {
    const scene: Scene = { id: makeId(), text: "New scene", duration: DEFAULT_DURATION };
    setScenes((prev) => {
      const at = prev.findIndex((s) => s.id === selectedId);
      if (at < 0) return [...prev, scene];
      const next = [...prev];
      next.splice(at + 1, 0, scene);
      return next;
    });
    setSelectedId(scene.id);
  }

  function deleteScene(id: string) {
    setScenes((prev) => {
      const at = prev.findIndex((s) => s.id === id);
      if (at < 0) return prev;
      const next = prev.filter((s) => s.id !== id);
      if (id === selectedId) {
        const neighbour = next[Math.min(at, next.length - 1)];
        setSelectedId(neighbour ? neighbour.id : null);
      }
      return next;
    });
  }

  function duplicateScene(id: string) {
    const source = scenes.find((s) => s.id === id);
    if (!source) return;
    const copy: Scene = { ...source, id: makeId() };
    setScenes((prev) => {
      const at = prev.findIndex((s) => s.id === id);
      const next = [...prev];
      next.splice(at + 1, 0, copy);
      return next;
    });
    setSelectedId(copy.id);
  }

  function moveScene(id: string, direction: -1 | 1) {
    setScenes((prev) => {
      const at = prev.findIndex((s) => s.id === id);
      const target = at + direction;
      if (at < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(at, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function updateSelected(patch: Partial<Scene>) {
    if (!selected) return;
    setScenes((prev) =>
      prev.map((s) => (s.id === selected.id ? { ...s, ...patch } : s)),
    );
  }

  return (
    <section className="card flex min-w-0 flex-col gap-3 p-3" aria-label="Scene editor">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="section-title">Scenes</h2>
        <span className="chip">
          {scenes.length} {scenes.length === 1 ? "scene" : "scenes"}
        </span>
        <span className="chip">Total {formatDuration(totalDuration)}</span>
        <span className="muted ml-auto text-[11px]" role="status">
          {saveState === "saving" ? "Saving..." : "Autosaved"}
        </span>
        <button type="button" className="btn" onClick={addScene}>
          <Icon path={ICONS.plus} />
          Add scene
        </button>
      </div>

      {/* Filmstrip */}
      {scenes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[6px] border border-dashed border-[var(--border)] bg-[var(--surface2)] px-4 py-8 text-center">
          <p className="muted text-[13px]">No scenes yet. Add your first scene to start the sequence.</p>
          <button type="button" className="btn2" onClick={addScene}>
            <Icon path={ICONS.plus} />
            Add scene
          </button>
        </div>
      ) : (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="listbox"
          aria-label="Scene filmstrip"
        >
          {scenes.map((scene, index) => {
            const isSelected = scene.id === selectedId;
            return (
              <div
                key={scene.id}
                className="flex w-[136px] shrink-0 flex-col gap-1.5 rounded-[6px] border bg-[var(--surface2)] p-1.5 transition-colors"
                style={{
                  borderColor: isSelected ? "var(--accent)" : "var(--border)",
                  boxShadow: isSelected ? "0 0 0 1px var(--accent)" : undefined,
                }}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`Select scene ${index + 1}`}
                  onClick={() => setSelectedId(scene.id)}
                  className="block w-full text-left"
                >
                  <span
                    className="relative flex aspect-video w-full items-end justify-between overflow-hidden rounded-[4px] p-1.5"
                    style={{ background: THUMB_COLORS[index % THUMB_COLORS.length] }}
                  >
                    <span className="text-[18px] font-bold leading-none text-white/85">
                      {index + 1}
                    </span>
                    <span className="rounded-[4px] bg-black/45 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {formatDuration(scene.duration)}
                    </span>
                  </span>
                  <span className="mt-1.5 line-clamp-2 block min-h-[32px] text-[12px] leading-snug text-[var(--text)]">
                    {scene.text.trim() || <span className="muted">No text</span>}
                  </span>
                </button>
                <div className="flex items-center gap-1">
                  <IconButton
                    label={`Move scene ${index + 1} up`}
                    path={ICONS.up}
                    disabled={index === 0}
                    onClick={() => moveScene(scene.id, -1)}
                  />
                  <IconButton
                    label={`Move scene ${index + 1} down`}
                    path={ICONS.down}
                    disabled={index === scenes.length - 1}
                    onClick={() => moveScene(scene.id, 1)}
                  />
                  <span className="flex-1" />
                  <IconButton
                    label={`Duplicate scene ${index + 1}`}
                    path={ICONS.copy}
                    onClick={() => duplicateScene(scene.id)}
                  />
                  <IconButton
                    label={`Delete scene ${index + 1}`}
                    path={ICONS.trash}
                    danger
                    onClick={() => deleteScene(scene.id)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspector */}
      {selected && (
        <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-[1fr_190px]">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label className="label" htmlFor="scene-text">
              Scene {selectedIndex + 1} text
            </label>
            <textarea
              id="scene-text"
              className="field resize-y"
              rows={3}
              value={selected.text}
              placeholder="Scene text or subtitle line..."
              onChange={(e) => updateSelected({ text: e.target.value })}
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="btn2"
                disabled={!onAdd || !selected.text.trim()}
                title={onAdd ? "Send this scene text to the timeline" : "No timeline handler connected"}
                onClick={() => onAdd?.(selected.text.trim())}
              >
                <Icon path={ICONS.timeline} />
                Add to timeline
              </button>
              <button
                type="button"
                className="btn2"
                onClick={() => duplicateScene(selected.id)}
              >
                <Icon path={ICONS.copy} />
                Duplicate
              </button>
              <button
                type="button"
                className="btn2"
                style={{ color: "#E5484D" }}
                onClick={() => deleteScene(selected.id)}
              >
                <Icon path={ICONS.trash} />
                Delete
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="label" htmlFor="scene-duration">
              Duration (seconds)
            </label>
            <DurationField
              key={selected.id}
              duration={selected.duration}
              onCommit={(value) => updateSelected({ duration: value })}
            />
            <input
              id="scene-duration"
              type="range"
              min={MIN_DURATION}
              max={Math.max(15, Math.ceil(selected.duration))}
              step={0.5}
              value={selected.duration}
              aria-label="Scene duration slider"
              onChange={(e) =>
                updateSelected({ duration: clampDuration(parseFloat(e.target.value)) })
              }
            />
            <div className="flex flex-wrap gap-1.5">
              {[2, 3, 5, 8].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip transition-colors hover:border-[var(--accent)]"
                  style={
                    selected.duration === preset
                      ? { borderColor: "var(--accent)", color: "var(--accent)" }
                      : undefined
                  }
                  onClick={() => updateSelected({ duration: preset })}
                >
                  {preset}s
                </button>
              ))}
            </div>
            <p className="muted text-[11px]">
              Scene {selectedIndex + 1} of {scenes.length} ·{" "}
              {formatDuration(selected.duration)} · starts at{" "}
              {formatDuration(
                scenes.slice(0, selectedIndex).reduce((sum, s) => sum + s.duration, 0),
              )}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
