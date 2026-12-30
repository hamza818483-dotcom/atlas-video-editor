import { useMemo, useState } from "react";

type Category = "medical" | "study" | "money" | "alert";
type CategoryFilter = Category | "all";

interface IconDef {
  id: string;
  title: string;
  category: Category;
  keywords: string;
  paths: string[];
  circles?: ReadonlyArray<readonly [number, number, number]>;
}

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "medical", label: "Medical" },
  { id: "study", label: "Study" },
  { id: "money", label: "Money" },
  { id: "alert", label: "Alert" },
];

const CATEGORY_STYLE: Record<Category, { color: string; soft: string; label: string }> = {
  medical: { color: "#0f766e", soft: "#ccfbf1", label: "Medical" },
  study: { color: "#7c3aed", soft: "#ede9fe", label: "Study" },
  money: { color: "#15803d", soft: "#dcfce7", label: "Money" },
  alert: { color: "#dc2626", soft: "#fee2e2", label: "Alert" },
};

const ICONS: IconDef[] = [
  // Medical
  {
    id: "stethoscope",
    title: "Stethoscope",
    category: "medical",
    keywords: "doctor checkup clinic diagnosis",
    paths: [
      "M6 3v5a4 4 0 0 0 8 0V3",
      "M10 12v3a5 5 0 0 0 10 0v-1",
      "M4 3h4",
      "M12 3h4",
    ],
    circles: [[20, 11, 2]],
  },
  {
    id: "heart-pulse",
    title: "Heart Pulse",
    category: "medical",
    keywords: "heart ecg cardiology health beat",
    paths: [
      "M12 20.5S4 15.5 2.6 10.6A5 5 0 0 1 12 6a5 5 0 0 1 9.4 4.6C20 15.5 12 20.5 12 20.5z",
      "M4 12h3.5l1.8-3 3 6 1.8-3H20",
    ],
  },
  {
    id: "syringe",
    title: "Syringe",
    category: "medical",
    keywords: "vaccine injection dose needle",
    paths: [
      "M18 2l4 4",
      "M17 7l3-3",
      "M19 9l-8.5 8.5a2.1 2.1 0 0 1-3 0L5 15a2.1 2.1 0 0 1 0-3L13.5 3.5",
      "M8.5 11.5l4 4",
      "M5 19l-3 3",
    ],
  },
  {
    id: "pill",
    title: "Pill",
    category: "medical",
    keywords: "medicine tablet capsule drug dose",
    paths: [
      "M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 1 1 7 7l-7 7z",
      "M8.5 8.5l7 7",
    ],
  },
  {
    id: "medical-cross",
    title: "Medical Cross",
    category: "medical",
    keywords: "hospital emergency first aid plus",
    paths: ["M12 8v8", "M8 12h8"],
    circles: [[12, 12, 9]],
  },
  {
    id: "microscope",
    title: "Microscope",
    category: "medical",
    keywords: "lab research biology cell test",
    paths: [
      "M10 2v7",
      "M7 2h6",
      "M10 9l-4.5 8",
      "M14.5 6.5L19 11",
      "M12 11l3 3",
      "M4 22h16",
      "M9 22v-3h7v3",
    ],
  },
  // Study
  {
    id: "book",
    title: "Book",
    category: "study",
    keywords: "read textbook chapter note study",
    paths: [
      "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z",
      "M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
    ],
  },
  {
    id: "graduation-cap",
    title: "Graduation Cap",
    category: "study",
    keywords: "exam admission result degree student",
    paths: [
      "M2 9l10-5 10 5-10 5L2 9z",
      "M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5",
      "M22 9v5",
    ],
  },
  {
    id: "pencil",
    title: "Pencil",
    category: "study",
    keywords: "write note answer edit pen",
    paths: ["M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"],
  },
  {
    id: "target",
    title: "Target",
    category: "study",
    keywords: "goal aim focus marks rank",
    paths: [],
    circles: [
      [12, 12, 9],
      [12, 12, 5],
      [12, 12, 1.2],
    ],
  },
  {
    id: "clock",
    title: "Clock",
    category: "study",
    keywords: "time timer deadline routine hour",
    paths: ["M12 7v5l3 2"],
    circles: [[12, 12, 9]],
  },
  {
    id: "lightbulb",
    title: "Idea",
    category: "study",
    keywords: "idea tip trick concept lightbulb",
    paths: [
      "M9 18h6",
      "M10 22h4",
      "M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z",
    ],
  },
  // Money
  {
    id: "wallet",
    title: "Wallet",
    category: "money",
    keywords: "wallet payment cash purse taka",
    paths: [
      "M21 7H5a2 2 0 0 1 0-4h14v4",
      "M3 5v14a2 2 0 0 0 2 2h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H5",
    ],
    circles: [[16.5, 14, 1.2]],
  },
  {
    id: "banknote",
    title: "Banknote",
    category: "money",
    keywords: "cash note taka fee price payment",
    paths: ["M2 6h20v12H2z", "M6 12h.01", "M18 12h.01"],
    circles: [[12, 12, 3]],
  },
  {
    id: "taka-coin",
    title: "Taka Coin",
    category: "money",
    keywords: "coin taka money price cost",
    paths: [
      "M12 7v10",
      "M9.2 9.3c.6-.9 1.6-1.3 2.8-1.3 1.7 0 3 .9 3 2.1 0 2.9-6 1.6-6 4.2 0 1.3 1.3 2.2 3 2.2 1.2 0 2.2-.5 2.8-1.4",
    ],
    circles: [[12, 12, 9]],
  },
  {
    id: "card",
    title: "Card",
    category: "money",
    keywords: "card payment bkash nagad checkout",
    paths: ["M2 5h20v14H2z", "M2 10h20", "M6 15h4"],
  },
  {
    id: "chart-up",
    title: "Chart Up",
    category: "money",
    keywords: "growth profit income increase chart",
    paths: ["M3 3v18h18", "M7 15l4-5 3 3 5-7", "M15 6h4v4"],
  },
  {
    id: "price-tag",
    title: "Price Tag",
    category: "money",
    keywords: "offer discount price sale tag percent",
    paths: [
      "M12.6 2.6a2 2 0 0 0-1.4-.6H4a2 2 0 0 0-2 2v7.2c0 .5.2 1 .6 1.4l8.4 8.4a2 2 0 0 0 2.8 0l7.6-7.6a2 2 0 0 0 0-2.8l-8.8-8z",
    ],
    circles: [[7.5, 7.5, 1.4]],
  },
  // Alert
  {
    id: "warning",
    title: "Warning",
    category: "alert",
    keywords: "warning danger caution mistake important",
    paths: ["M12 3L2 20h20L12 3z", "M12 10v4", "M12 17.5h.01"],
  },
  {
    id: "bell",
    title: "Bell",
    category: "alert",
    keywords: "bell reminder notice notification alarm",
    paths: [
      "M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8",
      "M10.3 21a2 2 0 0 0 3.4 0",
    ],
  },
  {
    id: "shield-check",
    title: "Shield Check",
    category: "alert",
    keywords: "safe secure verified protect shield",
    paths: [
      "M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z",
      "M9 11.5l2 2 4-4",
    ],
  },
  {
    id: "flag",
    title: "Flag",
    category: "alert",
    keywords: "flag mark important report note",
    paths: ["M4 22V4c4-2 8 2 12 0v10c-4 2-8-2-12 0"],
  },
  {
    id: "zap",
    title: "Zap",
    category: "alert",
    keywords: "fast urgent energy flash power",
    paths: ["M13 2L4 14h6l-1 8 9-12h-6l1-8z"],
  },
  {
    id: "check-circle",
    title: "Check Circle",
    category: "alert",
    keywords: "correct done right success tick",
    paths: ["M8.5 12.5l2.5 2.5 4.5-5"],
    circles: [[12, 12, 9]],
  },
];

function IconGlyph({ icon, size = 30 }: { icon: IconDef; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {icon.circles?.map(([cx, cy, r], index) => (
        <circle key={`c-${index}`} cx={cx} cy={cy} r={r} />
      ))}
      {icon.paths.map((d, index) => (
        <path key={`p-${index}`} d={d} />
      ))}
    </svg>
  );
}

export default function PictureIcon({
  onAdd,
}: {
  onAdd?: (t: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [addedTitle, setAddedTitle] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<CategoryFilter, number> = {
      all: ICONS.length,
      medical: 0,
      study: 0,
      money: 0,
      alert: 0,
    };
    for (const icon of ICONS) result[icon.category] += 1;
    return result;
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ICONS.filter((icon) => {
      if (category !== "all" && icon.category !== category) return false;
      if (!q) return true;
      const haystack =
        `${icon.title} ${icon.category} ${icon.keywords}`.toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [category, query]);

  const handleAdd = (icon: IconDef) => {
    onAdd?.(icon.title);
    setAddedTitle(icon.title);
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
  };

  return (
    <section
      aria-label="Picture and icon library"
      className="w-full p-3"
      style={{ color: "var(--text)" }}
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Picture / Icons</h2>
          <p className="muted mt-0.5 text-xs leading-relaxed">
            Click an icon to add it to the timeline.
          </p>
        </div>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}
        >
          {visible.length} icons
        </span>
      </header>

      <div className="relative mb-3">
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search icons: doctor, book, taka, warning"
          aria-label="Search icons"
          className="field"
          style={{ paddingLeft: 32, paddingRight: query ? 32 : undefined }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-sm leading-none opacity-70 hover:opacity-100"
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : null}
      </div>

      <div
        className="mb-3 flex flex-wrap gap-1.5"
        role="group"
        aria-label="Icon categories"
      >
        {CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(item.id)}
              className="chip"
              style={
                active
                  ? {
                      background: "var(--accent)",
                      borderColor: "var(--accent)",
                      color: "var(--on-accent)",
                    }
                  : undefined
              }
            >
              {item.label}
              <span className="tabular-nums opacity-70">{counts[item.id]}</span>
            </button>
          );
        })}
      </div>

      {addedTitle ? (
        <p
          role="status"
          className="mb-3 rounded-md border px-3 py-2 text-xs font-semibold"
          style={{
            borderColor: "var(--border)",
            background: "var(--surface2)",
          }}
        >
          Added: {addedTitle}
        </p>
      ) : null}

      {visible.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {visible.map((icon) => {
            const style = CATEGORY_STYLE[icon.category];
            const isAdded = addedTitle === icon.title;
            return (
              <button
                key={icon.id}
                type="button"
                onClick={() => handleAdd(icon)}
                aria-label={`Add ${icon.title} icon`}
                title={`Add ${icon.title}`}
                className="group relative flex min-w-0 flex-col items-center gap-1.5 rounded-md border px-1.5 py-3 text-center transition hover:-translate-y-0.5 active:scale-[0.98]"
                style={{
                  borderColor: isAdded ? "var(--accent)" : "var(--border)",
                  background: "var(--surface)",
                  boxShadow: isAdded
                    ? "0 0 0 1px var(--accent)"
                    : undefined,
                }}
              >
                <span
                  className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
                  style={{
                    background: "var(--accent)",
                    color: "var(--on-accent)",
                    opacity: isAdded ? 1 : undefined,
                  }}
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="11"
                    height="11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {isAdded ? (
                      <path d="M5 13l4 4L19 7" />
                    ) : (
                      <path d="M12 5v14M5 12h14" />
                    )}
                  </svg>
                </span>
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-md"
                  style={{ background: style.soft, color: style.color }}
                >
                  <IconGlyph icon={icon} />
                </span>
                <span className="w-full truncate text-[11px] font-semibold leading-tight">
                  {icon.title}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-widest opacity-60">
                  {style.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className="rounded-md border border-dashed px-4 py-8 text-center"
          style={{ borderColor: "var(--border)" }}
        >
          <p className="text-sm font-semibold">No icons found</p>
          <p className="muted mt-1 text-xs leading-relaxed">
            Nothing matches
            {query.trim() ? ` "${query.trim()}"` : ""}
            {category !== "all"
              ? ` in ${CATEGORY_STYLE[category].label}`
              : ""}
            . Try another word.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="btn2 mt-3"
          >
            Clear search
          </button>
        </div>
      )}
    </section>
  );
}
