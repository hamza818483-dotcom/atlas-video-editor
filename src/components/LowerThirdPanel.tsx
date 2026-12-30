import { useId, useState } from "react";
import type { CSSProperties } from "react";

/**
 * Lower-third (নাম/পদবি) templates — 12 ready name/title bars for
 * talking-head, class and interview clips.
 *
 * The panel owns only the name/title text fields; picking a template hands
 * the whole bundle to `onApply` ({ template, name, title }) and locks
 * nothing — colours, position, animation and timing all stay editable in
 * the parent afterwards (same rule as TemplatesPanel / PresetsPanel).
 *
 * Previews render the typed name/title live in each template's own paint,
 * so what the card shows is what gets applied.
 */

export type LowerThirdId =
  | "classic-bar"
  | "accent-edge"
  | "glass"
  | "pill"
  | "underline"
  | "split-chip"
  | "minimal-text"
  | "badge"
  | "gradient"
  | "outline"
  | "center-stack"
  | "news-strip";

export type LowerThirdAlign = "left" | "center";
export type LowerThirdAnimation =
  | "slide-in"
  | "fade-rise"
  | "wipe"
  | "pop"
  | "blur-in"
  | "typewriter";

export interface LowerThirdTemplate {
  id: LowerThirdId;
  /** Bangla label shown on the card. */
  label: string;
  description: string;
  align: LowerThirdAlign;
  animation: LowerThirdAnimation;
  /** Bar paint. `bg` may be a CSS colour or gradient. */
  bg: string;
  accent: string;
  nameColor: string;
  titleColor: string;
  /** Corner radius of the bar, px at preview scale. */
  radius: number;
  /** Left accent bar / chip shown before the text. */
  accentBar: boolean;
  /** Thin rule under the name instead of a filled bar. */
  underlineOnly: boolean;
  border?: string;
  backdropBlur?: boolean;
  /** Suggested timing for the parent to seed its keyframes with. */
  enterMs: number;
  exitMs: number;
  font: string;
}

export interface LowerThirdApplyPayload {
  template: LowerThirdTemplate;
  name: string;
  title: string;
}

export const LOWER_THIRD_TEMPLATES: LowerThirdTemplate[] = [
  {
    id: "classic-bar", label: "ক্লাসিক বার",
    description: "গাঢ় বার, সাদা নাম — সব ভিডিওতে মানানসই।",
    align: "left", animation: "slide-in",
    bg: "rgba(17,24,39,0.92)", accent: "#793CD5",
    nameColor: "#ffffff", titleColor: "#d1d5db",
    radius: 8, accentBar: false, underlineOnly: false,
    enterMs: 450, exitMs: 350, font: "Hind Siliguri Bold",
  },
  {
    id: "accent-edge", label: "রঙিন ধার",
    description: "বামে বেগুনি ধার, টকিং-হেডের জন্য পরিষ্কার।",
    align: "left", animation: "wipe",
    bg: "rgba(255,255,255,0.96)", accent: "#793CD5",
    nameColor: "#111827", titleColor: "#6b7280",
    radius: 6, accentBar: true, underlineOnly: false,
    enterMs: 500, exitMs: 300, font: "Hind Siliguri Bold",
  },
  {
    id: "glass", label: "গ্লাস",
    description: "ঝাপসা কাচের বার, প্রিমিয়াম লুক।",
    align: "left", animation: "fade-rise",
    bg: "rgba(15,23,42,0.45)", accent: "#f59e0b",
    nameColor: "#ffffff", titleColor: "#e5e7eb",
    radius: 14, accentBar: true, underlineOnly: false,
    border: "1px solid rgba(255,255,255,0.35)", backdropBlur: true,
    enterMs: 600, exitMs: 400, font: "Hind Siliguri Bold",
  },
  {
    id: "pill", label: "পিল",
    description: "গোল পিল আকার, ছোট নামের জন্য সুন্দর।",
    align: "left", animation: "pop",
    bg: "#793CD5", accent: "#FCD46C",
    nameColor: "#ffffff", titleColor: "#ede9fe",
    radius: 999, accentBar: false, underlineOnly: false,
    enterMs: 400, exitMs: 300, font: "Hind Siliguri Bold",
  },
  {
    id: "underline", label: "আন্ডারলাইন",
    description: "বার নেই, নামের নিচে সোনালি রেখা।",
    align: "left", animation: "wipe",
    bg: "transparent", accent: "#D4A017",
    nameColor: "#ffffff", titleColor: "#fde68a",
    radius: 0, accentBar: false, underlineOnly: true,
    enterMs: 550, exitMs: 350, font: "Hind Siliguri Bold",
  },
  {
    id: "split-chip", label: "দুই ভাগ",
    description: "নাম আর পদবি আলাদা রঙের চিপে।",
    align: "left", animation: "slide-in",
    bg: "#111827", accent: "#dc2626",
    nameColor: "#ffffff", titleColor: "#ffffff",
    radius: 4, accentBar: true, underlineOnly: false,
    enterMs: 450, exitMs: 300, font: "Hind Siliguri Bold",
  },
  {
    id: "minimal-text", label: "মিনিমাল",
    description: "শুধু লেখা, হালকা ছায়া — সিনেমাটিক।",
    align: "left", animation: "blur-in",
    bg: "transparent", accent: "#ffffff",
    nameColor: "#ffffff", titleColor: "rgba(255,255,255,0.85)",
    radius: 0, accentBar: false, underlineOnly: false,
    enterMs: 700, exitMs: 500, font: "Hind Siliguri",
  },
  {
    id: "badge", label: "ব্যাজ",
    description: "গোল ব্যাজসহ বার, অতিথি পরিচিতিতে ভালো।",
    align: "left", animation: "pop",
    bg: "rgba(255,255,255,0.97)", accent: "#059669",
    nameColor: "#064e3b", titleColor: "#047857",
    radius: 12, accentBar: true, underlineOnly: false,
    enterMs: 450, exitMs: 300, font: "Hind Siliguri Bold",
  },
  {
    id: "gradient", label: "গ্রেডিয়েন্ট",
    description: "বেগুনি থেকে গোলাপি গ্রেডিয়েন্ট বার।",
    align: "left", animation: "fade-rise",
    bg: "linear-gradient(90deg,#6d28d9,#c026d3 60%,#f59e0b)", accent: "#ffffff",
    nameColor: "#ffffff", titleColor: "#fae8ff",
    radius: 10, accentBar: false, underlineOnly: false,
    enterMs: 550, exitMs: 350, font: "Hind Siliguri Bold",
  },
  {
    id: "outline", label: "আউটলাইন",
    description: "স্বচ্ছ বার, সাদা বর্ডার — হালকা ও মার্জিত।",
    align: "left", animation: "fade-rise",
    bg: "rgba(0,0,0,0.25)", accent: "#ffffff",
    nameColor: "#ffffff", titleColor: "#e5e7eb",
    radius: 8, accentBar: false, underlineOnly: false,
    border: "1.5px solid rgba(255,255,255,0.9)",
    enterMs: 500, exitMs: 350, font: "Hind Siliguri Bold",
  },
  {
    id: "center-stack", label: "মাঝখানে",
    description: "নিচে মাঝবরাবর, ইন্ট্রো/শিরোনামে মানায়।",
    align: "center", animation: "fade-rise",
    bg: "rgba(17,24,39,0.88)", accent: "#FCD46C",
    nameColor: "#ffffff", titleColor: "#FCD46C",
    radius: 12, accentBar: false, underlineOnly: false,
    enterMs: 600, exitMs: 400, font: "Hind Siliguri Bold",
  },
  {
    id: "news-strip", label: "নিউজ স্ট্রিপ",
    description: "পুরো প্রস্থের স্ট্রিপ, লাইভ/সংবাদ ধাঁচের।",
    align: "left", animation: "slide-in",
    bg: "#b91c1c", accent: "#ffffff",
    nameColor: "#ffffff", titleColor: "#fecaca",
    radius: 0, accentBar: true, underlineOnly: false,
    enterMs: 400, exitMs: 300, font: "Hind Siliguri Bold",
  },
];

export function getLowerThirdTemplate(id: string): LowerThirdTemplate | undefined {
  return LOWER_THIRD_TEMPLATES.find((t) => t.id === id);
}

export interface LowerThirdPanelProps {
  onApply: (payload: LowerThirdApplyPayload) => void;
  /** Controlled selection; omit to let the panel track the last applied. */
  activeId?: string | null;
  initialName?: string;
  initialTitle?: string;
  templates?: LowerThirdTemplate[];
}

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100 dark:placeholder:text-gray-500";

function LowerThirdPreview({
  template,
  name,
  title,
}: {
  template: LowerThirdTemplate;
  name: string;
  title: string;
}) {
  const centered = template.align === "center";
  const fullWidth = template.id === "news-strip";

  const barStyle: CSSProperties = {
    background: template.bg,
    borderRadius: template.radius,
    border: template.border,
    backdropFilter: template.backdropBlur ? "blur(6px)" : undefined,
    fontFamily: "'Hind Siliguri', system-ui, sans-serif",
    textAlign: centered ? "center" : "left",
    boxShadow: template.underlineOnly || template.bg === "transparent"
      ? undefined
      : "0 4px 14px rgba(0,0,0,0.35)",
  };

  return (
    <span
      aria-hidden="true"
      className="relative block aspect-video w-full overflow-hidden rounded-lg ring-1 ring-black/10"
      style={{ background: "linear-gradient(160deg,#334155,#0f172a 70%)" }}
    >
      {/* speaker silhouette hint so the bar reads at lower-third height */}
      <span className="absolute left-1/2 top-3 h-10 w-10 -translate-x-1/2 rounded-full bg-white/15" />
      <span
        className={
          "absolute bottom-2.5 flex max-w-[92%] items-stretch gap-1.5 px-2 py-1 " +
          (fullWidth
            ? "inset-x-0 bottom-0 max-w-none rounded-none px-2.5 py-1.5"
            : centered
              ? "left-1/2 -translate-x-1/2"
              : "left-2")
        }
        style={barStyle}
      >
        {template.accentBar ? (
          <span
            className={
              template.id === "badge"
                ? "my-auto h-5 w-5 shrink-0 rounded-full"
                : "w-1 shrink-0 rounded-full"
            }
            style={{ background: template.accent }}
          />
        ) : null}
        <span className="min-w-0">
          <span
            className="block truncate text-[11px] font-bold leading-tight"
            style={{
              color: template.nameColor,
              textShadow: template.bg === "transparent" ? "0 1px 6px rgba(0,0,0,0.8)" : undefined,
            }}
          >
            {name}
          </span>
          {template.underlineOnly ? (
            <span
              className="mt-0.5 block h-[2px] w-full rounded-full"
              style={{ background: template.accent }}
            />
          ) : null}
          <span
            className="block truncate text-[9px] font-medium leading-tight"
            style={{
              color: template.titleColor,
              textShadow: template.bg === "transparent" ? "0 1px 6px rgba(0,0,0,0.8)" : undefined,
            }}
          >
            {title}
          </span>
        </span>
      </span>
    </span>
  );
}

export function LowerThirdPanel({
  onApply,
  activeId,
  initialName = "",
  initialTitle = "",
  templates = LOWER_THIRD_TEMPLATES,
}: LowerThirdPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [name, setName] = useState(initialName);
  const [title, setTitle] = useState(initialTitle);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = activeId ?? picked;

  const previewName = name.trim() || "আপনার নাম";
  const previewTitle = title.trim() || "আপনার পদবি";

  const apply = (template: LowerThirdTemplate) => {
    setPicked(template.id);
    onApply({ template, name: name.trim(), title: title.trim() });
  };

  return (
    <section className="card p-4" aria-label="লোয়ার থার্ড টেমপ্লেট">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">
            লোয়ার থার্ড · নাম / পদবি
          </h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {templates.length}টি তৈরি স্টাইল — নাম লিখে এক ক্লিকে বসান, পরে সব বদলানো যাবে।
          </p>
        </div>
        {selected ? (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-[#181A1F]">
            {templates.find((t) => t.id === selected)?.label ?? selected}
          </span>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${uid}-name`}
            className="mb-1 block text-[11px] font-semibold text-gray-500 dark:text-gray-400"
          >
            নাম
          </label>
          <input
            id={`${uid}-name`}
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: আমির হামজা রাফি"
            autoComplete="off"
          />
        </div>
        <div>
          <label
            htmlFor={`${uid}-title`}
            className="mb-1 block text-[11px] font-semibold text-gray-500 dark:text-gray-400"
          >
            পদবি / পরিচয়
          </label>
          <input
            id={`${uid}-title`}
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="যেমন: শিক্ষক, ATLAS মেডিকেল প্রস্তুতি"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="লোয়ার থার্ড স্টাইল">
        {templates.map((t) => {
          const isSelected = t.id === selected;
          return (
            <article
              key={t.id}
              data-lower-third-id={t.id}
              className={
                "flex min-w-0 flex-col rounded-xl border p-2 transition-colors " +
                (isSelected
                  ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500 dark:bg-[#181A1F]"
                  : "border-gray-200 bg-white hover:border-gray-300 dark:border-[#26282E] dark:bg-[#14161A]")
              }
            >
              <button
                type="button"
                aria-pressed={isSelected}
                aria-label={`${t.label} স্টাইল বসান`}
                onClick={() => apply(t)}
                className="rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <LowerThirdPreview template={t} name={previewName} title={previewTitle} />
                <span className="mt-2 block px-0.5 text-[13px] font-bold leading-tight text-gray-900 dark:text-gray-100">
                  {t.label}
                </span>
                <span className="mt-0.5 block px-0.5 text-[11px] leading-snug text-gray-600 dark:text-gray-400">
                  {t.description}
                </span>
              </button>

              <span className="mt-1.5 flex flex-wrap gap-1 px-0.5">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-[#181A1F] dark:text-gray-400">
                  {t.align === "center" ? "মাঝখানে" : "বামে"}
                </span>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-[#181A1F] dark:text-gray-400">
                  {t.animation}
                </span>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-[#181A1F] dark:text-gray-400">
                  {t.enterMs}ms
                </span>
              </span>

              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => apply(t)}
                className={
                  "mt-2 w-full rounded-lg px-2 py-1.5 text-[12px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 " +
                  (isSelected
                    ? "bg-emerald-600 text-white"
                    : "bg-gray-900 text-white hover:bg-gray-700 dark:bg-[#26282E]")
                }
              >
                {isSelected ? "বসানো হয়েছে" : "বসান"}
              </button>
            </article>
          );
        })}
      </div>

      {templates.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">কোনো স্টাইল নেই।</p>
      ) : null}
    </section>
  );
}

export default LowerThirdPanel;
