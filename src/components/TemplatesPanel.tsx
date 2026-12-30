import { useMemo, useState } from "react";

/**
 * Shorts templates — one-click starting styles for ATLAS Shorts/Reels.
 *
 * Applying a template only hands the whole bundle to `onApply`; it never
 * locks anything. Font, gradient, animation, SFX, layout and transition
 * all stay editable afterwards (same rule as PresetsPanel).
 *
 * `presetId` maps each template onto the existing id in
 * `src/presets/presets.ts`, so the parent can reuse the preset's subtitle
 * defaults / volumes when wiring this panel up.
 */

export type TemplateId =
  | "motivational"
  | "teaching"
  | "hero-stock"
  | "cutmaster"
  | "faceless"
  | "sabbir"
  | "smartboard"
  | "mohai"
  | "matro-2-mark"
  | "motocop-beat"
  | "small-left-text-right"
  | "mobile-layer"
  | "cutmaster-gradient";

export type TemplateCategory = "Talking" | "Teaching" | "Faceless" | "Motion";

export interface ShortTemplate {
  id: TemplateId;
  /** Matching id in src/presets/presets.ts (PRESETS). */
  presetId: string;
  name: string;
  tagline: string;
  description: string;
  category: TemplateCategory;
  /** Chip fields — shown on the card and applied as one bundle. */
  font: string;
  gradient: string;
  animation: string;
  sfx: string;
  layout: string;
  transition: string;
  /** Hero-word colour + preview paint for the 9:16 thumb. */
  heroColor: string;
  previewCss: string;
  musicVolume: number;
  sfxVolume: number;
  /** MotoCOP beat rhythm, only where the template is beat-driven. */
  beat?: { enabled: boolean; interval: number; holdMs: number };
}

export const SHORT_TEMPLATES: ShortTemplate[] = [
  {
    id: "motivational", presetId: "motivational", name: "Motivational",
    tagline: "Daily motivation", category: "Talking",
    description: "Centred speaker, bold hero word, gold accent.",
    font: "Hind Siliguri Bold", gradient: "violet→gold", animation: "word pop",
    sfx: "whoosh/thud voice gap-e", layout: "speaker-centered", transition: "zoom-punch",
    heroColor: "#D4A017", previewCss: "linear-gradient(150deg,#6d28d9,#c026d3 55%,#f59e0b)",
    musicVolume: 0.35, sfxVolume: 0.6,
  },
  {
    id: "teaching", presetId: "teaching", name: "Teaching",
    tagline: "Board lesson", category: "Teaching",
    description: "Smartboard lesson, clean subtitles that never cover the board.",
    font: "Hind Siliguri Bold", gradient: "none", animation: "slide-up",
    sfx: "tick step-e", layout: "smartboard", transition: "crossfade",
    heroColor: "#793CD5", previewCss: "linear-gradient(170deg,#1e293b,#0f172a)",
    musicVolume: 0.12, sfxVolume: 0.3,
  },
  {
    id: "hero-stock", presetId: "hero-stock", name: "Hero + Stock",
    tagline: "Speaker → stock", category: "Talking",
    description: "Hero shot paired with speech-matched stock, purple spoken word.",
    font: "Hind Siliguri Bold", gradient: "purple spoken word", animation: "karaoke pop",
    sfx: "pop keyword-e", layout: "hero-stock-split", transition: "slide",
    heroColor: "#793CD5", previewCss: "linear-gradient(180deg,#38bdf8,#059669)",
    musicVolume: 0.25, sfxVolume: 0.5,
  },
  {
    id: "cutmaster", presetId: "cutmaster", name: "CutMaster",
    tagline: "Fast full-bleed cuts", category: "Motion",
    description: "Hard cuts, oversized deep-red hero text, punchy reels.",
    font: "Baloo Da ExtraBold", gradient: "gold #FCD46C→#F2B93D", animation: "card pop/wipe",
    sfx: "pop/whoosh/ding per scene", layout: "full-bleed-cuts", transition: "hard-cut",
    heroColor: "#C81E1E", previewCss: "linear-gradient(150deg,#171717,#4c1d95)",
    musicVolume: 0.4, sfxVolume: 0.8,
  },
  {
    id: "faceless", presetId: "faceless", name: "Faceless",
    tagline: "Voiceover + stock", category: "Faceless",
    description: "Full-screen stock, voiceover, large centred subtitles.",
    font: "Hind Siliguri Bold", gradient: "teal", animation: "fade-rise",
    sfx: "soft whoosh", layout: "stock-fullscreen", transition: "dissolve",
    heroColor: "#0F766E", previewCss: "linear-gradient(150deg,#4f46e5,#1e293b)",
    musicVolume: 0.3, sfxVolume: 0.4,
  },
  {
    id: "sabbir", presetId: "sabbir", name: "Sabbir",
    tagline: "Punch-in chemistry", category: "Talking",
    description: "Punch-in, warm grade, orange hero, karaoke dim, icon pop.",
    font: "Hind Siliguri Bold", gradient: "none, orange #F97316", animation: "fade-rise-blur karaoke",
    sfx: "whoosh/thud, music bed na", layout: "full", transition: "zoom-blur",
    heroColor: "#F97316", previewCss: "linear-gradient(150deg,#14532d,#c2410c)",
    musicVolume: 0.2, sfxVolume: 0.55,
  },
  {
    id: "smartboard", presetId: "smartboard-class", name: "Smartboard",
    tagline: "Class / promo", category: "Teaching",
    description: "Teacher + full board, green chapter list, hand annotation, voice only.",
    font: "Hind Siliguri", gradient: "none, green list", animation: "hand annotation",
    sfx: "none, voice only", layout: "smartboard", transition: "hard-cut",
    heroColor: "#22C55E", previewCss: "linear-gradient(180deg,#047857,#0f172a)",
    musicVolume: 0, sfxVolume: 0,
  },
  {
    id: "mohai", presetId: "mohai-card-wipe", name: "Mohai Card-Wipe",
    tagline: "Keyword 4–5x glow", category: "Motion",
    description: "Card wipe-up with motion blur, punch, cream-glow keyword.",
    font: "Hind Siliguri Bold", gradient: "cream glow", animation: "letter stagger scale 95→100",
    sfx: "riser + thud scene-e", layout: "full", transition: "card-wipe",
    heroColor: "#FFF7E8", previewCss: "linear-gradient(150deg,#fef3c7,#fdba74)",
    musicVolume: 0, sfxVolume: 0.55,
  },
  {
    id: "matro-2-mark", presetId: "matro-2-mark-v4", name: "মাত্র ২ মার্ক",
    tagline: "V4 daily standard", category: "Talking",
    description: "Faint blur bg, black-glass gold pill, Hind Siliguri Bold.",
    font: "Hind Siliguri Bold", gradient: "gold pill", animation: "pop",
    sfx: "ding keyword-e", layout: "full", transition: "hard-cut",
    heroColor: "#FCD46C", previewCss: "linear-gradient(150deg,#171717,#b45309)",
    musicVolume: 0.2, sfxVolume: 0.6,
  },
  {
    id: "motocop-beat", presetId: "motocop-beat", name: "MotoCOP Beat",
    tagline: "2.5–4s beat ছন্দ", category: "Motion",
    description: "Micro-pause on keyword, scale pop on resume, music dip. No freeze.",
    font: "Hind Siliguri Bold", gradient: "orange", animation: "overlay hold 140ms + pop 1.03",
    sfx: "halka pop beat resume-e, music -3dB dip", layout: "full", transition: "hard-cut",
    heroColor: "#FF8A50", previewCss: "linear-gradient(150deg,#ea580c,#171717)",
    musicVolume: 0.25, sfxVolume: 0.5,
    beat: { enabled: true, interval: 3.2, holdMs: 140 },
  },
  {
    id: "small-left-text-right", presetId: "small-left-text-right",
    name: "Small Left + Text Right", tagline: "Square video, dan text", category: "Teaching",
    description: "Bam choto square video, dan icon/text/box.",
    font: "Hind Siliguri Bold", gradient: "orange", animation: "icon pop",
    sfx: "pop icon-e", layout: "left-square-right-content", transition: "slide",
    heroColor: "#F97316", previewCss: "linear-gradient(90deg,#334155 46%,#fef3c7 46%)",
    musicVolume: 0.2, sfxVolume: 0.5,
  },
  {
    id: "mobile-layer", presetId: "mobile-layer-frame", name: "Mobile Layer",
    tagline: "Phone frame reveal", category: "Motion",
    description: "Phone layer frame, zoom-out reveal, corner guides.",
    font: "Hind Siliguri Bold", gradient: "orange", animation: "blur-zoom",
    sfx: "whoosh reveal-e", layout: "mobile-tab-zoom-out", transition: "zoom-out",
    heroColor: "#FF8A50", previewCss: "linear-gradient(180deg,#e2e8f0,#64748b)",
    musicVolume: 0.2, sfxVolume: 0.5,
  },
  {
    id: "cutmaster-gradient", presetId: "cutmaster-gradient",
    name: "CutMaster Gradient", tagline: "Gradient subtitle", category: "Faceless",
    description: "Gradient subtitle, scene animation, SFX per change.",
    font: "Baloo Da ExtraBold", gradient: "gold #FCD46C→#F2B93D", animation: "word-sync pop",
    sfx: "pop/whoosh/ding/tick", layout: "full", transition: "zoom-blur",
    heroColor: "#F2B93D", previewCss: "linear-gradient(150deg,#4c1d95,#f59e0b)",
    musicVolume: 0.25, sfxVolume: 0.7,
  },
];

/** Alias for callers that just want "the templates". */
export const TEMPLATES = SHORT_TEMPLATES;

export function getTemplate(id: string): ShortTemplate | undefined {
  return SHORT_TEMPLATES.find((t) => t.id === id || t.presetId === id);
}

/** The six chips shown on every card, in display order. */
export function templateChips(t: ShortTemplate): string[] {
  return [
    `Font: ${t.font}`,
    `Gradient: ${t.gradient}`,
    `Anim: ${t.animation}`,
    `SFX: ${t.sfx}`,
    `Layout: ${t.layout}`,
    `Transition: ${t.transition}`,
  ];
}

export interface TemplatesPanelProps {
  onApply: (template: ShortTemplate) => void;
  /** Controlled selection; omit to let the panel track the last applied. */
  activeId?: string | null;
  templates?: ShortTemplate[];
}

const FILTERS: Array<"All" | TemplateCategory> = ["All", "Talking", "Teaching", "Faceless", "Motion"];

export function TemplatesPanel({ onApply, activeId, templates = SHORT_TEMPLATES }: TemplatesPanelProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const selected = activeId ?? picked;
  const shown = useMemo(
    () => (filter === "All" ? templates : templates.filter((t) => t.category === filter)),
    [filter, templates],
  );

  const apply = (t: ShortTemplate) => {
    setPicked(t.id);
    onApply(t);
  };

  return (
    <section className="card p-4" aria-label="Shorts templates">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Templates · Shorts</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {templates.length}ta ready style — one-click apply, pore sob editable, lock na.
          </p>
        </div>
        {selected ? (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-[#181A1F]">
            {templates.find((t) => t.id === selected)?.name ?? selected}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Template category">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={
              "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 " +
              (filter === f
                ? "bg-emerald-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#181A1F] dark:text-gray-400")
            }
          >
            {f}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Template options">
        {shown.map((t) => {
          const isSelected = t.id === selected;
          return (
            <article
              key={t.id}
              data-template-id={t.id}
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
                aria-label={`Apply ${t.name} template`}
                onClick={() => apply(t)}
                className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
              >
                <span
                  aria-hidden="true"
                  className="relative block aspect-[9/16] max-h-36 w-full overflow-hidden rounded-lg ring-1 ring-black/10"
                  style={{ background: t.previewCss }}
                >
                  <span className="absolute inset-x-2 bottom-6 h-1.5 rounded-full bg-white/85" />
                  <span
                    className="absolute inset-x-3 bottom-3 h-2 rounded-full"
                    style={{ background: t.heroColor }}
                  />
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                    {t.category}
                  </span>
                </span>
                <span className="mt-2 block px-0.5 text-[13px] font-bold leading-tight text-gray-900 dark:text-gray-100">
                  {t.name}
                </span>
                <span className="block px-0.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                  {t.tagline}
                </span>
                <span className="mt-0.5 block px-0.5 text-[11px] leading-snug text-gray-600 dark:text-gray-400">
                  {t.description}
                </span>
              </button>

              <span className="mt-1.5 flex flex-wrap gap-1 px-0.5">
                {templateChips(t).map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-[#181A1F] dark:text-gray-400"
                  >
                    {chip}
                  </span>
                ))}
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
                {isSelected ? "Applied" : "Apply"}
              </button>
            </article>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Ei category-te template nai.</p>
      ) : null}
    </section>
  );
}

export default TemplatesPanel;
