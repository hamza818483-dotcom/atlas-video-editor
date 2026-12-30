import { useCallback, useEffect, useState } from "react";

/**
 * DesktopToggle — in-site Desktop / Mobile viewport switch.
 *
 * Single source of truth: `document.documentElement.dataset.viewport`
 * ("desktop" | "mobile"). All layout CSS in src/index.css keys off
 * `html[data-viewport="desktop"]` / `html[data-viewport="mobile"]`, so the
 * toggle works at ANY real window width (e.g. forced desktop in a 500px
 * pane, forced mobile on a wide monitor) and overrides the automatic
 * `.mode-desktop` / `.mode-mobile` class App.tsx still sets from width.
 *
 * Choice persists in localStorage under VIEWPORT_STORAGE_KEY.
 * A `?mode=desktop` / `#mode=desktop` (or mobile) link wins on first load.
 * Every change fires VIEWPORT_CHANGE_EVENT on window with
 * `detail: { mode }`, so App.tsx can optionally sync its effectiveMode.
 *
 * Motion: CSS transform transition on the thumb only (200ms ease-out,
 * transform/opacity per animation-systems skill; framer-motion is not a
 * dependency of this app, so no library is pulled in for one toggle).
 * Layout itself switches instantly — animating grid tracks would jank.
 */

export type ViewportMode = "desktop" | "mobile";

export const VIEWPORT_STORAGE_KEY = "atlas-editor-viewport-v1";
export const VIEWPORT_CHANGE_EVENT = "atlas:viewportchange";

function isViewportMode(value: unknown): value is ViewportMode {
  return value === "desktop" || value === "mobile";
}

/** Link override first (?mode= / #mode=), then saved choice, then width. */
export function readInitialViewportMode(): ViewportMode {
  if (typeof window === "undefined") return "desktop";
  try {
    const fromSearch = new URLSearchParams(window.location.search).get("mode");
    if (isViewportMode(fromSearch)) return fromSearch;
    const fromHash = new URLSearchParams(
      window.location.hash.replace(/^#/, ""),
    ).get("mode");
    if (isViewportMode(fromHash)) return fromHash;
    const saved = window.localStorage.getItem(VIEWPORT_STORAGE_KEY);
    if (isViewportMode(saved)) return saved;
  } catch {
    /* storage / URL unavailable — fall through to width */
  }
  return window.innerWidth >= 1024 ? "desktop" : "mobile";
}

/** Apply a mode to <html data-viewport>, persist it, notify listeners. */
export function applyViewportMode(mode: ViewportMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.viewport = mode;
  try {
    window.localStorage.setItem(VIEWPORT_STORAGE_KEY, mode);
  } catch {
    /* private mode etc. — layout still applies for this session */
  }
  window.dispatchEvent(
    new CustomEvent<{ mode: ViewportMode }>(VIEWPORT_CHANGE_EVENT, {
      detail: { mode },
    }),
  );
}

/**
 * Hook form for App.tsx if it wants the mode in state:
 *   const [viewport, setViewport] = useViewportMode();
 * Stays in sync with the toggle, other tabs (storage event), and any
 * direct applyViewportMode() call.
 */
export function useViewportMode(): [
  ViewportMode,
  (mode: ViewportMode) => void,
] {
  const [mode, setModeState] = useState<ViewportMode>(readInitialViewportMode);

  useEffect(() => {
    // Apply on mount so <html data-viewport> exists before first interaction
    // (and a ?mode= link choice is persisted).
    applyViewportMode(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onChange = (event: Event) => {
      const next = (event as CustomEvent<{ mode?: unknown }>).detail?.mode;
      if (isViewportMode(next)) setModeState(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === VIEWPORT_STORAGE_KEY && isViewportMode(event.newValue)) {
        document.documentElement.dataset.viewport = event.newValue;
        setModeState(event.newValue);
      }
    };
    window.addEventListener(VIEWPORT_CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(VIEWPORT_CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setMode = useCallback((next: ViewportMode) => {
    setModeState(next);
    applyViewportMode(next);
  }, []);

  return [mode, setMode];
}

const iconProps = {
  "aria-hidden": true,
  className: "viewport-toggle-icon",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: "1.75",
  viewBox: "0 0 24 24",
} as const;

function MonitorIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M9 21h6M12 17v4" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg {...iconProps}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </svg>
  );
}

export interface DesktopToggleProps {
  /** Controlled mode. Omit for self-contained (persisted) behaviour. */
  value?: ViewportMode;
  onChange?: (mode: ViewportMode) => void;
  className?: string;
  /** Show "ডেস্কটপ / মোবাইল" text next to icons. Default true. */
  showLabels?: boolean;
}

/**
 * Segmented Desktop | Mobile switch. Drop it in the top bar; it needs no
 * props — it reads/persists localStorage and sets html[data-viewport]
 * itself. CSS: .viewport-toggle* in src/index.css.
 */
export function DesktopToggle({
  value,
  onChange,
  className,
  showLabels = true,
}: DesktopToggleProps) {
  const [internalMode, setInternalMode] = useViewportMode();
  const mode = value ?? internalMode;

  // Controlled use: keep <html data-viewport> in step with the prop.
  useEffect(() => {
    if (value && document.documentElement.dataset.viewport !== value) {
      applyViewportMode(value);
    }
  }, [value]);

  const choose = (next: ViewportMode) => {
    if (next === mode) return;
    if (value === undefined) setInternalMode(next);
    else applyViewportMode(next);
    onChange?.(next);
  };

  return (
    <div
      className={`viewport-toggle${className ? ` ${className}` : ""}`}
      role="group"
      aria-label="Viewport mode ডেস্কটপ বা মোবাইল মোড"
      data-mode={mode}
    >
      <span className="viewport-toggle-thumb" aria-hidden="true" />
      <button
        type="button"
        className="viewport-toggle-btn"
        aria-pressed={mode === "desktop"}
        aria-label="Desktop mode ডেস্কটপ মোড"
        title="Desktop — full-width preview, tools below"
        onClick={() => choose("desktop")}
      >
        <MonitorIcon />
        {showLabels && <span>ডেস্কটপ</span>}
      </button>
      <button
        type="button"
        className="viewport-toggle-btn"
        aria-pressed={mode === "mobile"}
        aria-label="Mobile mode মোবাইল মোড"
        title="Mobile — stacked phone layout"
        onClick={() => choose("mobile")}
      >
        <PhoneIcon />
        {showLabels && <span>মোবাইল</span>}
      </button>
    </div>
  );
}

export default DesktopToggle;
