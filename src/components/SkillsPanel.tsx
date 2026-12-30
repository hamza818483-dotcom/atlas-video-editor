import { useEffect, useMemo, useState } from 'react';
import { SKILLS, SKILL_CATEGORIES } from '../lib/skillsData';
import type { Project } from '../types';

/**
 * Shape of one entry in `../lib/skillsData` (created in parallel).
 * Declared locally so this panel does not depend on that module
 * exporting a type — only on the documented fields.
 */
export interface SkillItem {
  id: string;
  name: string;
  desc: string;
  category: string;
  /** True when the skill is specifically for video work. */
  video?: boolean;
  /** Preset id to switch to when the skill is applied, if any. */
  applyPreset?: string;
  /** Editor tab to open when the skill is applied, if any. */
  applyTab?: string;
}

export interface SkillsPanelProps {
  project?: Project;
  /** Generic project patcher, e.g. `update({ preset: 'teaching' })`. */
  update?: (patch: Partial<Project>) => void;
  /** Preferred apply handler. When given, it owns the whole apply. */
  onApplySkill?: (skill: SkillItem) => void;
  setPreset?: (preset: string) => void;
  setTab?: (tab: string) => void;
}

const ALL_SKILLS = SKILLS as unknown as SkillItem[];

/**
 * In the generated skillsData, `applyPreset` is an action code:
 * a real preset id, a tab to open, or "generic" (guidance only).
 */
const TAB_FOR_APPLY: Record<string, string> = {
  subtitle: 'Subtitle',
  stock: 'Stock',
  audio: 'Audio',
  export: 'Export',
};
const PAGE_SIZE = 60;

/**
 * SKILL_CATEGORIES may be plain strings or `{ id, name }` objects;
 * normalise to display labels either way. Falls back to the
 * categories actually present in SKILLS.
 */
function categoryLabels(): string[] {
  const raw = SKILL_CATEGORIES as unknown as Array<
    string | { id?: string; name?: string; label?: string }
  >;
  const fromData = (Array.isArray(raw) ? raw : [])
    .map((item) =>
      typeof item === 'string' ? item : item.name ?? item.label ?? item.id ?? '',
    )
    .map((label) => label.trim())
    .filter((label) => label.length > 0 && label.toLowerCase() !== 'all');
  if (fromData.length > 0) return Array.from(new Set(fromData));
  return Array.from(new Set(ALL_SKILLS.map((skill) => skill.category).filter(Boolean)));
}

export default function SkillsPanel(props: SkillsPanelProps) {
  const { project, update, onApplySkill, setPreset, setTab } = props;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [videoOnly, setVideoOnly] = useState(false);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(() => ['All', ...categoryLabels()], []);
  const videoCount = useMemo(
    () => ALL_SKILLS.filter((skill) => skill.video).length,
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_SKILLS.filter((skill) => {
      if (category !== 'All' && skill.category !== category) return false;
      if (videoOnly && !skill.video) return false;
      if (!q) return true;
      const haystack = [
        skill.id,
        skill.name,
        skill.desc,
        skill.category,
        skill.applyPreset ?? '',
        skill.applyTab ?? '',
        skill.video ? 'video' : '',
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [query, category, videoOnly]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, category, videoOnly]);

  const apply = (skill: SkillItem) => {
    if (onApplySkill) {
      onApplySkill(skill);
    } else {
      // Fallback: drive preset / tab through whatever the parent gave us.
      // applyPreset may be a preset id, a tab code, or "generic" (no action).
      const tab = skill.applyTab ?? (skill.applyPreset ? TAB_FOR_APPLY[skill.applyPreset] : undefined);
      if (skill.applyPreset && !tab && skill.applyPreset !== 'generic') {
        if (update) update({ preset: skill.applyPreset });
        else setPreset?.(skill.applyPreset);
      }
      if (tab) setTab?.(tab);
    }
    setAppliedId(skill.id);
  };

  const clearFilters = () => {
    setQuery('');
    setCategory('All');
    setVideoOnly(false);
  };

  return (
    <section className="card p-4" aria-label="Skills">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Skills</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Pick a skill and apply it to this project in one click.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#f05623] ring-1 ring-inset ring-emerald-200">
          {filtered.length} of {ALL_SKILLS.length}
        </span>
      </div>

      <div className="relative mt-3">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search skills — try subtitle, stock, motion"
          aria-label="Search skills"
          className="w-full rounded-xl border border-gray-200 dark:border-[#262c36] bg-gray-50 dark:bg-[#1c2027] py-2.5 pl-9 pr-16 text-sm text-gray-900 dark:text-gray-100 outline-none transition placeholder:text-gray-400 focus:border-[#f05623] focus:bg-white dark:bg-[#15181d] focus:ring-2 focus:ring-emerald-100"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 transition hover:bg-gray-100 dark:bg-[#1c2027] hover:text-gray-900 dark:text-gray-100"
          >
            Clear
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter skills by category">
        {categories.map((item) => {
          const active = category === item;
          const count =
            item === 'All'
              ? ALL_SKILLS.length
              : ALL_SKILLS.filter((skill) => skill.category === item).length;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={active}
              className={
                active
                  ? 'rounded-full bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white transition'
                  : 'rounded-full border border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-400 transition hover:border-gray-300 hover:text-gray-900 dark:text-gray-100'
              }
            >
              {item} <span className={active ? 'text-gray-300' : 'text-gray-400'}>{count}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={videoOnly}
        onClick={() => setVideoOnly((value) => !value)}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] px-3 py-2.5 text-left transition hover:border-gray-300"
      >
        <span>
          <span className="block text-[13px] font-semibold text-gray-900 dark:text-gray-100">Video skills only</span>
          <span className="block text-[11px] text-gray-500 dark:text-gray-400">
            {videoCount} of {ALL_SKILLS.length} skills are video-specific
          </span>
        </span>
        <span
          aria-hidden="true"
          className={
            'relative h-6 w-11 shrink-0 rounded-full transition-colors ' +
            (videoOnly ? 'bg-[#f05623]' : 'bg-gray-200')
          }
        >
          <span
            className={
              'absolute top-0.5 h-5 w-5 rounded-full bg-white dark:bg-[#15181d] shadow transition-all ' +
              (videoOnly ? 'left-[22px]' : 'left-0.5')
            }
          />
        </span>
      </button>

      {filtered.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-gray-200 dark:border-[#262c36] bg-gray-50 dark:bg-[#1c2027] px-4 py-10 text-center">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">No skill matches that search</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Try a shorter word, or clear the search, category, and video-only filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-[10px] bg-gray-900 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-gray-700"
          >
            Show all {ALL_SKILLS.length} skills
          </button>
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {filtered.slice(0, visibleCount).map((skill) => {
            const applied = appliedId === skill.id;
            const tabForSkill =
              skill.applyTab ??
              (skill.applyPreset ? TAB_FOR_APPLY[skill.applyPreset] : undefined);
            const presetForSkill =
              skill.applyPreset && !tabForSkill && skill.applyPreset !== 'generic'
                ? skill.applyPreset
                : undefined;
            const isActivePreset =
              !!presetForSkill && project?.preset === presetForSkill;
            return (
              <li
                key={skill.id}
                data-skill-id={skill.id}
                className={
                  'rounded-xl border bg-white dark:bg-[#15181d] p-3 transition ' +
                  (applied
                    ? 'border-emerald-500 ring-1 ring-emerald-500'
                    : 'border-gray-200 dark:border-[#262c36] hover:border-gray-300 hover:bg-gray-50 dark:bg-[#1c2027]')
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[13px] font-bold leading-snug text-gray-900 dark:text-gray-100">
                    {skill.name}
                  </h3>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                    {skill.video && (
                      <span className="rounded-full bg-gray-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Video
                      </span>
                    )}
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#f05623]">
                      {skill.category}
                    </span>
                  </span>
                </div>
                <code className="mt-0.5 block break-all text-[11px] font-medium text-gray-400">
                  {skill.id}
                </code>
                <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-400">{skill.desc}</p>

                {(presetForSkill || tabForSkill || skill.applyPreset === 'generic') && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {presetForSkill && (
                      <span className="rounded-full bg-gray-100 dark:bg-[#1c2027] px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400">
                        Preset: {presetForSkill}
                        {isActivePreset ? ' (active)' : ''}
                      </span>
                    )}
                    {tabForSkill && (
                      <span className="rounded-full bg-gray-100 dark:bg-[#1c2027] px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400">
                        Opens: {tabForSkill}
                      </span>
                    )}
                    {skill.applyPreset === 'generic' && !tabForSkill && (
                      <span className="rounded-full bg-gray-100 dark:bg-[#1c2027] px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400">
                        Guidance skill
                      </span>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => apply(skill)}
                  aria-pressed={applied}
                  className={
                    'mt-2.5 w-full rounded-[10px] px-3.5 py-2 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ' +
                    (applied
                      ? 'bg-[#f05623] text-white hover:bg-emerald-700'
                      : 'bg-gray-900 text-white hover:bg-gray-700')
                  }
                >
                  {applied ? 'Applied' : 'Apply'}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {filtered.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          className="mt-3 w-full rounded-[10px] border border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] px-3.5 py-2 text-[13px] font-semibold text-gray-900 dark:text-gray-100 transition hover:border-gray-300 hover:bg-gray-50 dark:bg-[#1c2027]"
        >
          Show more ({filtered.length - visibleCount} remaining)
        </button>
      )}
    </section>
  );
}
