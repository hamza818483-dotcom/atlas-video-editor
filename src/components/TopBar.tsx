interface TopBarProps {
  name: string;
  setName: (name: string) => void;
  onSave: () => void;
  onLoad: () => void;
  onExport: () => void;
  onClearStorage?: () => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onHome?: () => void;
}

const secondaryButtonClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] font-semibold text-gray-800 transition-colors hover:border-gray-300 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:bg-gray-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-100 dark:hover:border-white/20 dark:hover:bg-white/[0.08] dark:focus-visible:ring-offset-[#101114] dark:active:bg-white/10 sm:px-3.5";

const primaryButtonClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#FF8A50] px-2.5 text-[13px] font-semibold text-[#20140D] shadow-sm transition-colors hover:bg-[#FF9A68] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:bg-[#F07A3E] dark:focus-visible:ring-offset-[#101114] sm:px-3.5";

const iconProps = {
  "aria-hidden": true,
  className: "h-4 w-4 shrink-0",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: "2",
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
  onClearStorage,
  theme = "light",
  onToggleTheme,
  sidebarOpen = false,
  onToggleSidebar,
  onHome,
}: TopBarProps) {
  const isDark = theme === "dark";

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-[#14161A]/95">
      <div className="mx-auto flex h-[52px] w-full max-w-[1600px] items-center gap-2 px-2 sm:gap-3 sm:px-3">
        {onToggleSidebar && (
          <button
            aria-controls="atlas-sidebar-drawer"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 transition-colors [transform:none] hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] active:[transform:none] dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08] dark:hover:text-white"
            onClick={onToggleSidebar}
            title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            type="button"
          >
            <svg aria-hidden="true" className="block h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        )}
        {onHome && <button type="button" onClick={onHome} aria-label="Home হোম" title="হোম · Home" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-gray-800 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-100 dark:hover:bg-white/[0.08]">হোম <span className="hidden font-semibold text-gray-500 dark:text-gray-400 min-[560px]:inline">Home</span></button>}
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <img
            alt="ATLAS Video Editor"
            className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/5 dark:ring-white/10"
            src="/logo-icon.webp" width={256} height={256} decoding="async"
          />
          <h1 className="hidden truncate text-[15px] font-bold tracking-tight text-gray-900 dark:text-white min-[480px]:block">
            ATLAS <span className="font-semibold text-gray-500 dark:text-gray-400">Video Editor</span>
          </h1>
        </div>

        <div className="mx-1 hidden h-6 w-px shrink-0 bg-gray-200 dark:bg-white/10 sm:block" aria-hidden="true" />

        <div className="flex min-w-0 flex-1 items-center">
          <label className="sr-only" htmlFor="atlas-project-name">
            Project name
          </label>
          <input
            aria-label="Project name"
            className="h-8 w-full min-w-0 rounded-lg border border-transparent bg-gray-100 px-3 text-sm font-medium text-gray-900 outline-none transition placeholder:font-normal placeholder:text-gray-400 hover:bg-gray-200/70 focus:border-[#FF8A50] focus:bg-white focus:ring-2 focus:ring-[#FF8A50]/20 dark:bg-white/[0.06] dark:text-white dark:placeholder:text-gray-500 dark:hover:bg-white/[0.09] dark:focus:bg-white/[0.04] sm:max-w-xs"
            id="atlas-project-name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Untitled project"
            type="text"
            value={name}
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onToggleTheme && (
            <button
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              aria-pressed={isDark}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:bg-gray-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:border-white/20 dark:hover:bg-white/[0.08] dark:hover:text-white dark:focus-visible:ring-offset-[#101114] dark:active:bg-white/10"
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
          {onClearStorage&&(<button aria-label="Storage clear" className={secondaryButtonClass} onClick={onClearStorage} type="button"><span className="hidden sm:inline">Storage clear</span><span className="sm:hidden">Clear</span></button>)}
          <button aria-label="ডাউনলোড Export" className={primaryButtonClass} onClick={onExport} type="button">
            <ExportIcon />
            <span className="hidden min-[400px]:inline">ডাউনলোড</span>
          </button>
        </div>
      </div>
    </header>
  );
}
