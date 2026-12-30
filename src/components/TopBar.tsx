interface TopBarProps {
  name: string;
  setName: (name: string) => void;
  onSave: () => void;
  onLoad: () => void;
  onExport: () => void;
}

const secondaryButtonClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-gray-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-1 active:bg-gray-100";

const primaryButtonClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-gray-900 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-1 active:bg-black";

function SaveIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}

function LoadIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </svg>
  );
}

export default function TopBar({
  name,
  setName,
  onSave,
  onLoad,
  onExport,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <div className="mx-auto flex min-h-16 w-full max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <img
            alt="ATLAS Video Editor"
            className="h-10 w-10 shrink-0 rounded-xl border border-gray-100 object-cover"
            src="/logo-icon.png"
          />
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-[15px] font-bold tracking-tight text-gray-900">
              ATLAS Video Editor
            </h1>
            <p className="truncate text-xs text-gray-500">
              Create and export your video project
            </p>
          </div>
        </div>

        <div className="order-3 flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-1 sm:px-2">
          <label
            className="shrink-0 text-[13px] font-semibold text-gray-700"
            htmlFor="atlas-project-name"
          >
            Project
          </label>
          <input
            aria-label="Project name"
            className="h-9 min-w-0 flex-1 rounded-[10px] border border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-900 outline-none transition placeholder:font-normal placeholder:text-gray-400 hover:border-gray-300 focus:border-green-600 focus:bg-white focus:ring-2 focus:ring-green-600/20 sm:max-w-sm"
            id="atlas-project-name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Untitled project"
            type="text"
            value={name}
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button className={secondaryButtonClass} onClick={onSave} type="button">
            <SaveIcon />
            Save
          </button>
          <button className={secondaryButtonClass} onClick={onLoad} type="button">
            <LoadIcon />
            Load
          </button>
          <button className={primaryButtonClass} onClick={onExport} type="button">
            <ExportIcon />
            Export
          </button>
        </div>
      </div>
    </header>
  );
}
