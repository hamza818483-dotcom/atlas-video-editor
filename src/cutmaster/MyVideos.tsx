import { useEffect, useMemo, useRef, useState } from 'react';

export interface MyVideosProps {
  /** Called with a saved video's title/link when the user adds it to the editor. */
  onAdd?: (t: string) => void;
}

interface SavedVideo {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

const LIST_KEY = 'atlas-cutmaster:my-videos:v1';
const DRAFT_KEY = 'atlas-cutmaster:my-videos:draft:v1';

function isSavedVideo(v: unknown): v is SavedVideo {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.title === 'string' &&
    typeof o.createdAt === 'number' &&
    typeof o.updatedAt === 'number'
  );
}

function loadList(): SavedVideo[] {
  try {
    const raw = localStorage.getItem(LIST_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedVideo);
  } catch {
    return [];
  }
}

function loadDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const dateFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});

function formatStamp(ts: number): string {
  const d = new Date(ts);
  return `${dateFmt.format(d)}, ${timeFmt.format(d)}`;
}

function relativeStamp(ts: number, now: number): string {
  const diff = Math.max(0, now - ts);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatStamp(ts);
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  plus: 'M12 5v14M5 12h14',
  pencil: 'M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z',
  trash: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
};

export default function MyVideos({ onAdd }: MyVideosProps) {
  const [items, setItems] = useState<SavedVideo[]>(loadList);
  const [draft, setDraft] = useState<string>(loadDraft);
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [deleted, setDeleted] = useState<{ item: SavedVideo; index: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const undoTimer = useRef<number | undefined>(undefined);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  // Autosave: persist the list and the in-progress draft on every change.
  useEffect(() => {
    try {
      localStorage.setItem(LIST_KEY, JSON.stringify(items));
      localStorage.setItem(DRAFT_KEY, draft);
      setLastSavedAt(Date.now());
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [items, draft]);

  // Keep relative timestamps fresh.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  // Stay in sync if the list changes in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIST_KEY) setItems(loadList());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (editingId) editInputRef.current?.select();
  }, [editingId]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((item) => !q || item.title.toLowerCase().includes(q));
  }, [items, query]);

  const saveDraft = () => {
    const title = draft.trim();
    if (!title) return;
    const ts = Date.now();
    setItems((prev) => [{ id: newId(), title, createdAt: ts, updatedAt: ts }, ...prev]);
    setDraft('');
  };

  const startRename = (item: SavedVideo) => {
    setEditingId(item.id);
    setEditText(item.title);
  };

  const commitRename = () => {
    if (!editingId) return;
    const title = editText.trim();
    if (title) {
      const ts = Date.now();
      setItems((prev) =>
        prev.map((item) => (item.id === editingId ? { ...item, title, updatedAt: ts } : item)),
      );
    }
    setEditingId(null);
    setEditText('');
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditText('');
  };

  const remove = (item: SavedVideo) => {
    setItems((prev) => {
      const index = prev.findIndex((p) => p.id === item.id);
      if (index >= 0) setDeleted({ item, index });
      return prev.filter((p) => p.id !== item.id);
    });
    if (editingId === item.id) cancelRename();
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setDeleted(null), 6000);
  };

  const undoDelete = () => {
    if (!deleted) return;
    setItems((prev) => {
      if (prev.some((p) => p.id === deleted.item.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(deleted.index, next.length), 0, deleted.item);
      return next;
    });
    setDeleted(null);
    window.clearTimeout(undoTimer.current);
  };

  return (
    <section className="card p-3" aria-label="My videos">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="section-title">My videos</h3>
        <span className="chip" aria-label={`${items.length} saved videos`}>
          {items.length}
        </span>
      </div>

      <label className="label mb-1 block" htmlFor="my-videos-draft">
        Video title or link
      </label>
      <div className="flex gap-2">
        <input
          id="my-videos-draft"
          className="field min-w-0 flex-1"
          type="text"
          value={draft}
          placeholder="e.g. Cell division intro"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') saveDraft();
          }}
        />
        <button
          type="button"
          className="btn shrink-0"
          onClick={saveDraft}
          disabled={!draft.trim()}
          style={!draft.trim() ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
        >
          <Icon d={ICONS.plus} />
          Save
        </button>
      </div>
      <p className="muted mt-1 text-[11px]" role="status">
        {saveError
          ? 'Autosave failed: browser storage is unavailable or full.'
          : lastSavedAt
            ? `Autosaved locally at ${timeFmt.format(new Date(lastSavedAt))}`
            : 'Autosaves to this browser.'}
      </p>

      {items.length > 3 && (
        <input
          className="field mt-2"
          type="search"
          value={query}
          placeholder="Search saved videos"
          aria-label="Search saved videos"
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {deleted && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--surface2)] px-2 py-1.5 text-xs">
          <span className="min-w-0 truncate">Deleted “{deleted.item.title}”</span>
          <button type="button" className="btn2 shrink-0" onClick={undoDelete}>
            <Icon d={ICONS.undo} />
            Undo
          </button>
        </div>
      )}

      {visible.length === 0 ? (
        <p className="muted mt-3 text-xs leading-relaxed">
          {items.length === 0
            ? 'No saved videos yet. Add a title or link above and it will be kept here automatically.'
            : 'No saved videos match your search.'}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {visible.map((item) => {
            const editing = editingId === item.id;
            const renamed = item.updatedAt > item.createdAt;
            return (
              <li
                key={item.id}
                className="rounded-[6px] border border-[var(--border)] bg-[var(--surface2)] p-2"
              >
                {editing ? (
                  <div className="flex gap-1.5">
                    <input
                      ref={editInputRef}
                      className="field min-w-0 flex-1"
                      type="text"
                      value={editText}
                      aria-label={`Rename ${item.title}`}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') cancelRename();
                      }}
                    />
                    <button
                      type="button"
                      className="btn shrink-0 px-2"
                      onClick={commitRename}
                      disabled={!editText.trim()}
                      aria-label="Save new name"
                      title="Save new name"
                    >
                      <Icon d={ICONS.check} />
                    </button>
                    <button
                      type="button"
                      className="btn2 shrink-0 px-2"
                      onClick={cancelRename}
                      aria-label="Cancel rename"
                      title="Cancel rename"
                    >
                      <Icon d={ICONS.x} />
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="break-words text-[13px] font-semibold leading-snug">
                      {item.title}
                    </p>
                    <p
                      className="muted mt-0.5 text-[11px]"
                      title={`Saved ${formatStamp(item.createdAt)}${
                        renamed ? ` · Renamed ${formatStamp(item.updatedAt)}` : ''
                      }`}
                    >
                      Saved {relativeStamp(item.createdAt, now)} · {formatStamp(item.createdAt)}
                      {renamed && <> · edited {relativeStamp(item.updatedAt, now)}</>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="btn px-2.5 text-xs"
                        onClick={() => onAdd?.(item.title)}
                        disabled={!onAdd}
                        style={!onAdd ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
                        aria-label={`Add ${item.title} to editor`}
                      >
                        <Icon d={ICONS.plus} />
                        Add
                      </button>
                      <button
                        type="button"
                        className="btn2 px-2.5 text-xs"
                        onClick={() => startRename(item)}
                        aria-label={`Rename ${item.title}`}
                      >
                        <Icon d={ICONS.pencil} />
                        Rename
                      </button>
                      <button
                        type="button"
                        className="btn2 px-2.5 text-xs"
                        onClick={() => remove(item)}
                        aria-label={`Delete ${item.title}`}
                      >
                        <Icon d={ICONS.trash} />
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
