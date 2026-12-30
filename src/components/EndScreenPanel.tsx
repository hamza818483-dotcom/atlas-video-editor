import { useMemo, useState } from 'react';

/**
 * EndScreenPanel — শেষ স্ক্রিন / CTA টেমপ্লেট (end-screen call-to-action).
 *
 * Three template families, all in proper Bangla:
 *   'follow'         — ফলো করো (page/channel follow)
 *   'comment-answer' — কমেন্টে উত্তর দাও (MCQ answer in comments)
 *   'next-part'      — পরের পর্ব (tease the next part)
 *
 * Picking a card only selects it and loads its copy into the editor
 * fields; headline / subline / button text / detail / duration /
 * position / accent all stay editable, and nothing is locked after
 * applying (same rule as TemplatesPanel / PresetsPanel). Pressing
 * প্রয়োগ hands the whole bundle to `onApply`.
 *
 * Wiring (parent, e.g. App.tsx — not done here):
 *   <EndScreenPanel
 *     onApply={(end) => addClip({ ...end.clip, id: uid(), start: videoEnd - end.durationSec })}
 *     onAdd={addTitleClip} />
 *
 * `selection.clip` already matches src/types.ts `Clip` minus `id`/`start`,
 * so the parent only supplies those two.
 */

export type EndScreenKind = 'follow' | 'comment-answer' | 'next-part';
export type EndScreenPosition = 'bottom' | 'center' | 'lower-third';
export type EndScreenAnimation = 'pop' | 'slide-up' | 'fade-rise' | 'zoom-punch';

export interface EndScreenTemplate {
  id: string;
  kind: EndScreenKind;
  /** Card name, Bangla. */
  name: string;
  tagline: string;
  /** Big line shown on the end screen. */
  headline: string;
  /** Small line under the headline. */
  subline: string;
  /** Button / pill label. */
  ctaLabel: string;
  /**
   * Kind-specific extra line: page name (follow), question hint
   * (comment-answer) or next part title (next-part).
   */
  detail: string;
  /** Seconds the end screen stays on. */
  durationSec: number;
  position: EndScreenPosition;
  animation: EndScreenAnimation;
  /** SFX cue for the parent/exporter, e.g. 'ding', 'pop', 'none'. */
  sfx: string;
  /** Accent colour for the CTA pill + preview hero bar. */
  accent: string;
  /** Preview paint for the 9:16 thumb. */
  previewCss: string;
}

/** What `onApply` receives: the template plus the user's edits on top. */
export interface EndScreenSelection {
  templateId: string;
  kind: EndScreenKind;
  name: string;
  headline: string;
  subline: string;
  ctaLabel: string;
  detail: string;
  durationSec: number;
  position: EndScreenPosition;
  animation: EndScreenAnimation;
  sfx: string;
  accent: string;
  /** Ready to drop on the timeline; parent adds `id` + `start`. */
  clip: {
    track: 'graphic';
    title: string;
    text: string;
    hero: string;
    duration: number;
    color: string;
  };
}

export const END_SCREEN_KIND_LABELS: Record<EndScreenKind, string> = {
  follow: 'ফলো করো',
  'comment-answer': 'কমেন্টে উত্তর',
  'next-part': 'পরের পর্ব',
};

/** Label for the kind-specific `detail` field. */
export const END_SCREEN_DETAIL_LABELS: Record<EndScreenKind, string> = {
  follow: 'পেজ / চ্যানেলের নাম',
  'comment-answer': 'প্রশ্নের ইঙ্গিত',
  'next-part': 'পরের পর্বের শিরোনাম',
};

export const END_SCREEN_TEMPLATES: EndScreenTemplate[] = [
  /* ---- ফলো করো -------------------------------------------------- */
  {
    id: 'follow-atlas', kind: 'follow',
    name: 'ATLAS ফলো করো', tagline: 'প্রতিদিনের MCQ',
    headline: 'প্রতিদিন এমন প্রশ্ন পেতে ফলো করো',
    subline: 'মেডিকেল প্রস্তুতির প্রতিদিনের আপডেট এক জায়গায়',
    ctaLabel: 'ফলো করো',
    detail: 'ATLAS-Medical Preparation',
    durationSec: 3, position: 'bottom', animation: 'pop', sfx: 'ding',
    accent: '#FF8A50', previewCss: 'linear-gradient(160deg,#171717,#7c2d12)',
  },
  {
    id: 'follow-daily', kind: 'follow',
    name: 'কালকেরটা মিস করো না', tagline: 'Daily series',
    headline: 'কালকের প্রশ্নটা মিস করো না',
    subline: 'প্রতিদিন সকালে নতুন MCQ, নতুন ব্যাখ্যা',
    ctaLabel: 'ফলো দিয়ে পাশে থাকো',
    detail: 'ATLAS-Medical Preparation',
    durationSec: 3, position: 'lower-third', animation: 'slide-up', sfx: 'pop',
    accent: '#793CD5', previewCss: 'linear-gradient(160deg,#2e1065,#171717)',
  },
  {
    id: 'follow-bell', kind: 'follow',
    name: 'নোটিফিকেশন অন করো', tagline: 'Bell reminder',
    headline: 'নতুন ভিডিও এলেই জানতে চাও?',
    subline: 'ফলো করে নোটিফিকেশন অন করে রাখো',
    ctaLabel: 'ফলো + নোটিফিকেশন অন',
    detail: 'ATLAS-Medical Preparation',
    durationSec: 3.5, position: 'center', animation: 'zoom-punch', sfx: 'ding',
    accent: '#D4A017', previewCss: 'linear-gradient(160deg,#451a03,#171717)',
  },

  /* ---- কমেন্টে উত্তর দাও ------------------------------------------ */
  {
    id: 'comment-answer', kind: 'comment-answer',
    name: 'তোমার উত্তর কী?', tagline: 'MCQ answer',
    headline: 'তোমার উত্তর কী?',
    subline: 'কমেন্টে ক / খ / গ / ঘ — যেকোনো একটা লেখো',
    ctaLabel: 'কমেন্টে উত্তর দাও',
    detail: 'সঠিক উত্তরটা কমেন্টেই জানিয়ে দেব',
    durationSec: 4, position: 'bottom', animation: 'pop', sfx: 'pop',
    accent: '#793CD5', previewCss: 'linear-gradient(160deg,#1e1b4b,#4c1d95)',
  },
  {
    id: 'comment-challenge', kind: 'comment-answer',
    name: 'সাহস থাকলে উত্তর দাও', tagline: 'Challenge',
    headline: 'সাহস থাকলে উত্তরটা দিয়ে যাও',
    subline: 'ভুল হলে শিখবে, ঠিক হলে এগিয়ে যাবে',
    ctaLabel: 'উত্তর লিখে যাও',
    detail: 'বন্ধুকে ট্যাগ করে চ্যালেঞ্জ দাও',
    durationSec: 4, position: 'lower-third', animation: 'slide-up', sfx: 'whoosh',
    accent: '#C81E1E', previewCss: 'linear-gradient(160deg,#450a0a,#171717)',
  },
  {
    id: 'comment-before-scroll', kind: 'comment-answer',
    name: 'স্ক্রল করার আগে', tagline: 'Retention hook',
    headline: 'স্ক্রল করার আগে উত্তরটা বলো',
    subline: 'মাত্র এক লাইনে — ক, খ, গ নাকি ঘ?',
    ctaLabel: 'কমেন্ট করো এখনই',
    detail: 'উত্তর মিলিয়ে নাও পিন করা কমেন্টে',
    durationSec: 3.5, position: 'center', animation: 'fade-rise', sfx: 'tick',
    accent: '#0F766E', previewCss: 'linear-gradient(160deg,#042f2e,#171717)',
  },

  /* ---- পরের পর্ব --------------------------------------------------- */
  {
    id: 'next-part', kind: 'next-part',
    name: 'পরের পর্ব আসছে', tagline: 'Part 2 tease',
    headline: 'বাকিটা পরের পর্বে',
    subline: 'সবচেয়ে গুরুত্বপূর্ণ অংশটা এখনো বাকি',
    ctaLabel: 'পরের পর্ব দেখো',
    detail: 'পর্ব ২ — আসছে শীঘ্রই',
    durationSec: 3, position: 'bottom', animation: 'slide-up', sfx: 'whoosh',
    accent: '#2563EB', previewCss: 'linear-gradient(160deg,#172554,#171717)',
  },
  {
    id: 'next-part-tomorrow', kind: 'next-part',
    name: 'আগামীকাল পরের পর্ব', tagline: 'Daily serial',
    headline: 'আগামীকাল ঠিক এই সময়ে',
    subline: 'পরের পর্বে থাকছে আরও কঠিন প্রশ্ন',
    ctaLabel: 'পরের পর্বের জন্য ফলো করো',
    detail: 'পর্ব ২ — আগামীকাল',
    durationSec: 3.5, position: 'lower-third', animation: 'fade-rise', sfx: 'ding',
    accent: '#FF8A50', previewCss: 'linear-gradient(160deg,#431407,#171717)',
  },
  {
    id: 'next-part-continue', kind: 'next-part',
    name: 'এখানেই শেষ নয়', tagline: 'Cliffhanger',
    headline: 'গল্পটা এখানেই শেষ নয়',
    subline: 'শেষ টুইস্টটা পরের পর্বেই জানবে',
    ctaLabel: 'পরের পর্বে চলো',
    detail: 'শেষ পর্ব — মিস করো না',
    durationSec: 3, position: 'center', animation: 'zoom-punch', sfx: 'riser',
    accent: '#D4A017', previewCss: 'linear-gradient(160deg,#292524,#78350f)',
  },
];

/** Alias for callers that just want "the templates". */
export const END_SCREEN = END_SCREEN_TEMPLATES;

export function getEndScreenTemplate(id: string): EndScreenTemplate | undefined {
  return END_SCREEN_TEMPLATES.find((t) => t.id === id);
}

/** Editable copy layered over a template; defaults come from the template. */
export interface EndScreenDraft {
  headline: string;
  subline: string;
  ctaLabel: string;
  detail: string;
  durationSec: number;
  position: EndScreenPosition;
  accent: string;
}

export function draftFromTemplate(t: EndScreenTemplate): EndScreenDraft {
  return {
    headline: t.headline,
    subline: t.subline,
    ctaLabel: t.ctaLabel,
    detail: t.detail,
    durationSec: t.durationSec,
    position: t.position,
    accent: t.accent,
  };
}

/** Merge a template with the user's edits into the `onApply` payload. */
export function buildEndScreenSelection(
  t: EndScreenTemplate,
  draft: EndScreenDraft,
): EndScreenSelection {
  const headline = draft.headline.trim() || t.headline;
  const ctaLabel = draft.ctaLabel.trim() || t.ctaLabel;
  const durationSec = Math.min(8, Math.max(1.5, draft.durationSec || t.durationSec));
  return {
    templateId: t.id,
    kind: t.kind,
    name: t.name,
    headline,
    subline: draft.subline.trim(),
    ctaLabel,
    detail: draft.detail.trim(),
    durationSec,
    position: draft.position,
    animation: t.animation,
    sfx: t.sfx,
    accent: draft.accent,
    clip: {
      track: 'graphic',
      title: `শেষ স্ক্রিন · ${t.name} (${durationSec}s)`,
      text: headline,
      hero: ctaLabel,
      duration: durationSec,
      color: draft.accent,
    },
  };
}

export interface EndScreenPanelProps {
  /** Receives the full selection when প্রয়োগ is pressed. */
  onApply?: (selection: EndScreenSelection) => void;
  /** Compatibility with other panels: receives a readable clip title. */
  onAdd?: (title: string) => void;
  /** Controlled selection; omit to let the panel track its own. */
  activeId?: string | null;
  templates?: EndScreenTemplate[];
}

const FILTERS: Array<'all' | EndScreenKind> = ['all', 'follow', 'comment-answer', 'next-part'];
const FILTER_LABELS: Record<(typeof FILTERS)[number], string> = {
  all: 'সব',
  ...END_SCREEN_KIND_LABELS,
};

const POSITIONS: Array<{ id: EndScreenPosition; label: string }> = [
  { id: 'bottom', label: 'নিচে' },
  { id: 'lower-third', label: 'লোয়ার থার্ড' },
  { id: 'center', label: 'মাঝখানে' },
];

const ACCENTS = ['#FF8A50', '#793CD5', '#D4A017', '#C81E1E', '#0F766E', '#2563EB'];

/** Latin digits -> Bangla digits for UI numbers. */
const toBn = (value: number | string): string =>
  String(value).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

/** Small inline icons per kind (no emoji, per ATLAS UI rule). */
function KindIcon({ kind, size = 14 }: { kind: EndScreenKind; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (kind === 'follow') {
    return (
      <svg {...common}>
        <circle cx="10" cy="8" r="3.5" />
        <path d="M3.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" />
        <path d="M18.5 5v6M15.5 8h6" />
      </svg>
    );
  }
  if (kind === 'comment-answer') {
    return (
      <svg {...common}>
        <path d="M21 12a8 8 0 0 1-8 8H4l-1 1V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />
        <path d="M8.5 11h7M8.5 14.5h4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M5 5l7 7-7 7" />
      <path d="M13 5l7 7-7 7" />
    </svg>
  );
}

export function EndScreenPanel({
  onApply,
  onAdd,
  activeId,
  templates = END_SCREEN_TEMPLATES,
}: EndScreenPanelProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [pickedId, setPickedId] = useState<string>(templates[0]?.id ?? '');
  // Draft is bound to the template it was edited from, so a controlled
  // `activeId` change never shows the previous template's copy.
  const [draftState, setDraftState] = useState<{ templateId: string; draft: EndScreenDraft } | null>(null);
  const setDraft = (draft: EndScreenDraft | null, templateId?: string) =>
    setDraftState(draft ? { templateId: templateId ?? pickedId, draft } : null);
  const [applied, setApplied] = useState<string | null>(null);

  const selectedId = activeId ?? pickedId;
  const template = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0],
    [templates, selectedId],
  );
  const shown = useMemo(
    () => (filter === 'all' ? templates : templates.filter((t) => t.kind === filter)),
    [filter, templates],
  );

  if (!template) {
    return (
      <section className="card p-3" aria-label="শেষ স্ক্রিন">
        <h3 className="section-title">শেষ স্ক্রিন · CTA</h3>
        <p className="muted mt-1 text-[12px]">কোনো টেমপ্লেট নেই।</p>
      </section>
    );
  }

  const current: EndScreenDraft =
    draftState && draftState.templateId === template.id
      ? draftState.draft
      : draftFromTemplate(template);
  const selection = buildEndScreenSelection(template, current);

  const pick = (t: EndScreenTemplate) => {
    setPickedId(t.id);
    setDraft(draftFromTemplate(t), t.id);
    setApplied(null);
  };

  const update = (patch: Partial<EndScreenDraft>) => {
    setDraft({ ...current, ...patch }, template.id);
    setApplied(null);
  };

  const apply = () => {
    onApply?.(selection);
    onAdd?.(selection.clip.title);
    setApplied(
      `প্রয়োগ হয়েছে: “${selection.headline}” — শেষ ${toBn(selection.durationSec)} সেকেন্ডে দেখাবে। পরে সব বদলানো যাবে।`,
    );
  };

  const previewJustify =
    current.position === 'center'
      ? 'justify-center'
      : current.position === 'lower-third'
        ? 'justify-end pb-[26%]'
        : 'justify-end pb-[12%]';

  return (
    <section className="card p-3" aria-label="শেষ স্ক্রিন CTA টেমপ্লেট">
      <style>{`
        @keyframes atlas-end-cta-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }
        .atlas-end-cta { animation: atlas-end-cta-pulse 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .atlas-end-cta { animation: none; } }
      `}</style>

      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="section-title">শেষ স্ক্রিন · CTA</h3>
          <p className="muted mt-0.5 text-[12px] leading-snug">
            কার্ড বেছে লেখা বদলাও, তারপর প্রয়োগ করো — প্রয়োগের পরেও সব editable, lock না।
          </p>
        </div>
        <span className="chip shrink-0">{END_SCREEN_KIND_LABELS[template.kind]}</span>
      </div>

      {/* Category filter */}
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="CTA ধরন">
        {FILTERS.map((f) => {
          const active = filter === f;
          const count = f === 'all' ? templates.length : templates.filter((t) => t.kind === f).length;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f)}
              className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              style={
                active
                  ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'var(--accent)' }
                  : {
                      background: 'var(--surface-raised)',
                      color: 'var(--text-primary)',
                      borderColor: 'var(--border-default)',
                    }
              }
            >
              {FILTER_LABELS[f]} · {toBn(count)}
            </button>
          );
        })}
      </div>

      {/* Template cards */}
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="শেষ স্ক্রিন টেমপ্লেট">
        {shown.map((t) => {
          const isSelected = t.id === template.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${t.name} টেমপ্লেট বেছে নাও`}
              onClick={() => pick(t)}
              className="min-w-0 rounded-xl border p-1.5 text-left"
              style={{
                borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                background: isSelected ? 'var(--surface-hover)' : 'var(--surface-raised)',
                boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
              }}
            >
              <span
                aria-hidden="true"
                className="relative flex aspect-[9/16] max-h-32 w-full flex-col justify-end overflow-hidden rounded-lg p-1.5"
                style={{ background: t.previewCss }}
              >
                <span className="absolute left-1 top-1 rounded bg-black/55 px-1 py-0.5 text-white">
                  <KindIcon kind={t.kind} size={11} />
                </span>
                <span className="block text-[9px] font-bold leading-tight text-white">{t.headline}</span>
                <span
                  className="mt-1 inline-flex w-fit items-center gap-1 rounded-full px-1.5 py-0.5 text-[8px] font-bold text-white"
                  style={{ background: t.accent }}
                >
                  {t.ctaLabel}
                </span>
              </span>
              <span
                className="mt-1.5 block truncate px-0.5 text-[12px] font-bold leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {t.name}
              </span>
              <span className="muted block truncate px-0.5 text-[10px] font-medium">
                {END_SCREEN_KIND_LABELS[t.kind]} · {toBn(t.durationSec)} সেকেন্ড
              </span>
            </button>
          );
        })}
      </div>
      {shown.length === 0 && (
        <p className="muted mt-3 text-[12px]">এই ধরনে টেমপ্লেট নেই।</p>
      )}

      {/* Live 9:16 preview + editor */}
      <div className="mt-3 flex gap-3">
        <div
          aria-label="শেষ স্ক্রিনের প্রিভিউ"
          className={`relative flex aspect-[9/16] w-32 shrink-0 flex-col overflow-hidden rounded-xl px-2.5 ${previewJustify}`}
          style={{ background: template.previewCss }}
        >
          {/* safe-zone hint */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 bottom-[8%] top-[8%] rounded-lg border border-dashed border-white/25"
          />
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-bold text-white">
            <KindIcon kind={template.kind} size={10} />
            {END_SCREEN_KIND_LABELS[template.kind]}
          </span>
          <span className="relative block text-center text-[13px] font-extrabold leading-snug text-white">
            {selection.headline}
          </span>
          {selection.subline && (
            <span className="relative mt-1 block text-center text-[10px] font-medium leading-snug text-white/85">
              {selection.subline}
            </span>
          )}
          <span
            className="atlas-end-cta relative mx-auto mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white"
            style={{ background: current.accent }}
          >
            <KindIcon kind={template.kind} size={12} />
            {selection.ctaLabel}
          </span>
          {selection.detail && (
            <span className="relative mt-1.5 block truncate text-center text-[9px] font-semibold text-white/70">
              {selection.detail}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <label htmlFor="end-headline" className="label">বড় লেখা</label>
            <input
              id="end-headline"
              className="field mt-0.5"
              value={current.headline}
              maxLength={60}
              onChange={(e) => update({ headline: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="end-subline" className="label">ছোট লেখা</label>
            <input
              id="end-subline"
              className="field mt-0.5"
              value={current.subline}
              maxLength={80}
              onChange={(e) => update({ subline: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="end-cta" className="label">বাটনের লেখা</label>
            <input
              id="end-cta"
              className="field mt-0.5"
              value={current.ctaLabel}
              maxLength={32}
              onChange={(e) => update({ ctaLabel: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="end-detail" className="label">
              {END_SCREEN_DETAIL_LABELS[template.kind]}
            </label>
            <input
              id="end-detail"
              className="field mt-0.5"
              value={current.detail}
              maxLength={60}
              onChange={(e) => update({ detail: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* Duration / position / accent */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="end-duration" className="label">কতক্ষণ থাকবে</label>
            <span className="text-[12px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {toBn(current.durationSec)} সেকেন্ড
            </span>
          </div>
          <input
            id="end-duration"
            type="range"
            className="atlas-range mt-1 w-full"
            min={1.5}
            max={8}
            step={0.5}
            value={current.durationSec}
            aria-label="শেষ স্ক্রিনের সময়কাল (সেকেন্ড)"
            onChange={(e) => update({ durationSec: Number(e.target.value) })}
          />
          <p className="muted text-[11px] leading-snug">
            ভিডিওর শেষ {toBn(current.durationSec)} সেকেন্ডে বসবে · অ্যানিমেশন: {template.animation} · SFX: {template.sfx}
          </p>
        </div>
        <div>
          <span className="label">জায়গা</span>
          <div className="mt-1 grid grid-cols-3 gap-1" role="radiogroup" aria-label="শেষ স্ক্রিনের জায়গা">
            {POSITIONS.map((p) => {
              const active = current.position === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => update({ position: p.id })}
                  className="min-h-[32px] rounded-md border px-1 py-1 text-[11px] font-semibold"
                  style={
                    active
                      ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'var(--accent)' }
                      : {
                          background: 'var(--surface-raised)',
                          color: 'var(--text-primary)',
                          borderColor: 'var(--border-default)',
                        }
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <span className="label mt-2 block">বাটনের রঙ</span>
          <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="বাটনের রঙ">
            {ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`রঙ ${color}`}
                aria-pressed={current.accent === color}
                onClick={() => update({ accent: color })}
                className="h-6 w-6 rounded-full border"
                style={{
                  background: color,
                  borderColor: current.accent === color ? 'var(--text-primary)' : 'var(--border-default)',
                  boxShadow: current.accent === color ? '0 0 0 2px var(--surface), 0 0 0 3.5px var(--text-primary)' : 'none',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="btn2"
          onClick={() => {
            setDraft(draftFromTemplate(template), template.id);
            setApplied(null);
          }}
        >
          রিসেট
        </button>
        <button type="button" className="btn flex-1" onClick={apply}>
          প্রয়োগ করো · {template.name}
        </button>
      </div>
      {applied && (
        <p className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }} role="status">
          {applied}
        </p>
      )}
    </section>
  );
}

export default EndScreenPanel;
