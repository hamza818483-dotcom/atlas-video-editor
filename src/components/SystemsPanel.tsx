import { useState } from 'react';
import type { Project } from '../types';

export type AtlasSystemId =
  | 'subtitle-bottom-shadow'
  | 'face-clear'
  | 'cutmaster-gradient'
  | 'hero-stock'
  | 'mobile-tab-zoom-out'
  | 'left-square-right-icon-box'
  | 'cream-cards'
  | 'progress-element'
  | 'stock-relevant'
  | 'motion-graphics'
  | 'font-entrance-pop-sfx'
  | 'motivational-preset'
  | 'teaching-preset'
  | 'faceless'
  | 'sabbir'
  | 'no-template-lock';

export interface AtlasSystem {
  id: AtlasSystemId;
  name: string;
  desc: string;
  group: 'Style rules' | 'Layouts' | 'Elements' | 'Presets';
  /** Fallback targets used only when no onApplySystem handler is given. */
  applyPreset?: string;
  applyTab?: string;
  applyLayout?: string;
}

export const ATLAS_SYSTEMS: AtlasSystem[] = [
  {
    id: 'subtitle-bottom-shadow',
    name: 'Subtitle Niche + Halka Black Shadow',
    desc: 'Subtitle always at the bottom (niche), with a halka black shadow scrim fading upward behind it. Never floats mid-frame.',
    group: 'Style rules',
    applyTab: 'Subtitle',
  },
  {
    id: 'face-clear',
    name: 'Face Clear',
    desc: 'Font, cards, and graphics never cover the speaker face. Text stays in the lower safe zone.',
    group: 'Style rules',
    applyTab: 'Subtitle',
  },
  {
    id: 'cutmaster-gradient',
    name: 'CutMaster Gradient',
    desc: 'Two-tier subtitle: small white line above a large yellow-to-orange gradient keyword in Hind Siliguri Bold.',
    group: 'Style rules',
    applyPreset: 'cutmaster',
    applyTab: 'Subtitle',
  },
  {
    id: 'hero-stock',
    name: 'Hero + Stock',
    desc: 'Hero headline on top with a highlighted keyword, alternating centred speaker, relevant stock, and motion graphics.',
    group: 'Style rules',
    applyPreset: 'hero-stock',
    applyTab: 'Stock',
  },
  {
    id: 'mobile-tab-zoom-out',
    name: 'Mobile Tab Zoom-Out',
    desc: 'Content revealed inside a mobile / tab frame, zooming out from the screen to the full scene.',
    group: 'Layouts',
    applyLayout: 'mobile-tab-zoom-out',
    applyTab: 'Layouts',
  },
  {
    id: 'left-square-right-icon-box',
    name: 'Left Square + Right Icon Box',
    desc: 'Square speaker / visual block on the left, icon box with the key point on the right.',
    group: 'Layouts',
    applyLayout: 'left-square-right-content',
    applyTab: 'Layouts',
  },
  {
    id: 'cream-cards',
    name: 'Cream Cards',
    desc: 'Points land one by one on cream motion cards over a clean background.',
    group: 'Layouts',
    applyLayout: 'cream-motion-cards',
    applyTab: 'Layouts',
  },
  {
    id: 'progress-element',
    name: 'Progress Element',
    desc: 'Step counter, progress bar, or checklist element so viewers always know where they are.',
    group: 'Elements',
    applyTab: 'Progress',
  },
  {
    id: 'stock-relevant',
    name: 'Stock Relevant',
    desc: 'Stock cutaway matched to the exact spoken point — subject, action, and emotion, never random filler.',
    group: 'Elements',
    applyTab: 'Stock',
  },
  {
    id: 'motion-graphics',
    name: 'Motion Graphics',
    desc: 'Flat animated diagram or graphic that shows the spoken point instead of only saying it.',
    group: 'Elements',
    applyTab: 'Graphics',
  },
  {
    id: 'font-entrance-pop-sfx',
    name: 'Font Entrance Pop + SFX',
    desc: 'Keyword pops in on the exact spoken moment with a matching pop sound effect.',
    group: 'Elements',
    applyTab: 'Subtitle',
  },
  {
    id: 'motivational-preset',
    name: 'Motivational Preset',
    desc: 'High-energy motivational reel on the CutMaster gradient treatment. Kept separate from Teaching.',
    group: 'Presets',
    applyPreset: 'motivational',
    applyTab: 'Presets',
  },
  {
    id: 'teaching-preset',
    name: 'Teaching Preset',
    desc: 'Lesson-first layout pairing a hero line with supporting stock visuals. Kept separate from Motivational.',
    group: 'Presets',
    applyPreset: 'teaching',
    applyTab: 'Presets',
  },
  {
    id: 'faceless',
    name: 'Faceless',
    desc: 'No on-camera speaker: voiceover drives stock, motion graphics, and kinetic text.',
    group: 'Presets',
    applyPreset: 'faceless',
    applyTab: 'Presets',
  },
  {
    id: 'no-template-lock',
    name: 'No Template Lock',
    desc: 'Note: no template, layout, or style is ever locked without the user permission. Applying a system only sets a starting point — everything stays editable.',
    group: 'Presets',
    applyTab: 'Presets',
  },
];

const GROUPS: AtlasSystem['group'][] = ['Style rules', 'Layouts', 'Elements', 'Presets'];

export interface SystemsPanelProps {
  project?: Project;
  /** Generic project patcher, e.g. `update({ preset: 'teaching' })`. */
  update?: (patch: Partial<Project>) => void;
  /** Preferred apply handler. When given, it owns the whole apply. */
  onApplySystem?: (id: AtlasSystemId) => void;
  setPreset?: (preset: string) => void;
  setTab?: (tab: string) => void;
  setLayout?: (layout: string) => void;
}

export default function SystemsPanel(props: SystemsPanelProps) {
  const { project, update, onApplySystem, setPreset, setTab, setLayout } = props;
  const [appliedId, setAppliedId] = useState<AtlasSystemId | null>(null);

  const apply = (system: AtlasSystem) => {
    if (onApplySystem) {
      onApplySystem(system.id);
    } else {
      // Fallback: drive preset / layout / tab through whatever the parent gave us.
      if (system.applyPreset || system.applyLayout) {
        if (update) {
          update({
            ...(system.applyPreset ? { preset: system.applyPreset } : {}),
            ...(system.applyLayout ? { layout: system.applyLayout } : {}),
          });
        } else {
          if (system.applyPreset) setPreset?.(system.applyPreset);
          if (system.applyLayout) setLayout?.(system.applyLayout);
        }
      }
      if (system.applyTab) setTab?.(system.applyTab);
    }
    setAppliedId(system.id);
  };

  return (
    <section className="card p-4" aria-label="ATLAS systems">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">ATLAS Systems</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            One click applies a proven ATLAS system to this project.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#f05623] ring-1 ring-inset ring-emerald-200">
          {ATLAS_SYSTEMS.length} systems
        </span>
      </div>

      {GROUPS.map((group) => (
        <div key={group} className="mt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            {group}
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {ATLAS_SYSTEMS.filter((system) => system.group === group).map((system) => {
              const applied = appliedId === system.id;
              const isNote = system.id === 'no-template-lock';
              const isActivePreset =
                !!system.applyPreset && project?.preset === system.applyPreset;
              const isActiveLayout =
                !!system.applyLayout && project?.layout === system.applyLayout;
              return (
                <li
                  key={system.id}
                  data-system-id={system.id}
                  className={
                    'rounded-xl border p-3 transition ' +
                    (applied
                      ? 'border-emerald-500 bg-white dark:bg-[#15181d] ring-1 ring-emerald-500'
                      : isNote
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] hover:border-gray-300 hover:bg-gray-50 dark:bg-[#1c2027]')
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-[13px] font-bold leading-snug text-gray-900 dark:text-gray-100">
                      {system.name}
                    </h4>
                    {(isActivePreset || isActiveLayout) && (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#f05623]">
                        Active
                      </span>
                    )}
                  </div>
                  <p
                    className={
                      'mt-1 text-xs leading-relaxed ' +
                      (isNote ? 'text-amber-800' : 'text-gray-600 dark:text-gray-400')
                    }
                  >
                    {system.desc}
                  </p>
                  <button
                    type="button"
                    onClick={() => apply(system)}
                    aria-pressed={applied}
                    className={
                      'mt-2.5 w-full rounded-[10px] px-3.5 py-2 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ' +
                      (applied
                        ? 'bg-[#f05623] text-white hover:bg-emerald-700'
                        : isNote
                          ? 'border border-amber-300 bg-white dark:bg-[#15181d] text-amber-800 hover:bg-amber-100'
                          : 'bg-gray-900 text-white hover:bg-gray-700')
                    }
                  >
                    {applied ? 'Applied' : isNote ? 'Apply — keep unlocked' : 'Apply'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-800 ring-1 ring-inset ring-amber-200">
        No template lock without user permission. Every system above is a
        starting point only — layout, subtitles, and all settings stay fully
        editable after applying.
      </p>
    </section>
  );
}
