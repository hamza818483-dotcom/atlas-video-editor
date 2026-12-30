import type { ReactNode } from 'react';
interface TopBarProps {
  name: string;
  setName: (name: string) => void;
  onSave: () => void;
  onLoad: () => void;
  onExport: () => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
  layoutControls?: ReactNode;
}

const secondaryButtonClass = "btn2 h-8 shrink-0 whitespace-nowrap";
const primaryButtonClass = "btn h-8 shrink-0 whitespace-nowrap";
const iconProps = {
  "aria-hidden": true,
  className: "h-4 w-4 shrink-0",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: "1.75",
  viewBox: "0 0 24 24",
} as const;

function SaveIcon() {
  return (
    <svg {...iconProps}>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}

function LoadIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

export default function TopBar({
  name,
  setName,
  onSave,
  onLoad,
  onExport,
  theme = "light",
  onToggleTheme,
  layoutControls,
}: TopBarProps) {
  const isDark = theme === "dark";

  return (
    <header className="atlas-topbar relative z-40">
      <div className="atlas-topbar-inner flex h-[52px] w-full items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <img
            alt="ATLAS Video Editor"
            className="h-7 w-7 shrink-0 rounded-control object-cover"
            src="/logo-icon.png"
          />
          <h1 className="hidden truncate text-[14px] font-semibold text-ink-primary min-[480px]:block">
            ATLAS <span className="font-medium text-ink-secondary">Video Editor</span>
          </h1>
        </div>

        <div className="mx-1 hidden h-6 w-px shrink-0 bg-border-subtle sm:block" aria-hidden="true" />

        <div className="flex min-w-0 flex-1 items-center">
          <label className="sr-only" htmlFor="atlas-project-name">
            Project name
          </label>
          <input
            aria-label="Project name"
            className="h-8 w-full min-w-0 rounded-input border border-transparent bg-transparent px-2 text-[13px] font-medium text-ink-primary placeholder:text-ink-muted hover:bg-surface-hover focus:border-accent focus:bg-surface-raised sm:max-w-xs"
            id="atlas-project-name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Untitled project"
            type="text"
            value={name}
          />
        </div>

        {layoutControls}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onToggleTheme && (
            <button
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              aria-pressed={isDark}
              className="atlas-ghost atlas-icon shrink-0"
              onClick={onToggleTheme}
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
              type="button"
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
          )}
          <button aria-label="Save" className={secondaryButtonClass} onClick={onSave} type="button">
            <SaveIcon />
            <span className="hidden sm:inline">Save</span>
          </button>
          <button aria-label="Load" className={secondaryButtonClass} onClick={onLoad} type="button">
            <LoadIcon />
            <span className="hidden sm:inline">Load</span>
          </button>
          <button aria-label="Export" className={primaryButtonClass} onClick={onExport} type="button">
            <ExportIcon />
            <span className="hidden min-[400px]:inline">Export</span>
          </button>
        </div>
      </div>
    </header>
  );
}
