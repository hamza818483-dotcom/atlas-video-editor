import { useMemo, useState } from 'react';

type ToolCategory =
  | 'Reel Styles'
  | 'Production'
  | 'Direction'
  | 'Audio & Text'
  | 'Assets & Export';

interface VideoTool {
  id: string;
  name: string;
  category: ToolCategory;
  description: string;
  useWhen: string;
  tags: string[];
}

const TOOLS: VideoTool[] = [
  {
    id: 'reels-special-skills',
    name: 'Reels Special Skills',
    category: 'Reel Styles',
    description:
      'Turns a talking-head video plus SRT or exact dialogue into a premium vertical reel with frosted-glass effects, moving light, 3D perspective, a curved picture wall behind the speaker, and Bangla or English words timed exactly to the voice.',
    useWhen: 'You have a speaker clip and its words and want a finished reel without a manual edit.',
    tags: ['talking head', 'SRT', 'glass', 'picture wall', '9:16'],
  },
  {
    id: 'atlas-reel-cutmaster-style',
    name: 'ATLAS Reel CutMaster Style',
    category: 'Reel Styles',
    description:
      'Approved ATLAS reel look: cream-to-dark-brown card layout, speaker in a rounded inset with a thin gold border, and two-tier subtitles — small white text above a large yellow-to-orange gradient keyword in Hind Siliguri Bold.',
    useWhen: 'Making an ATLAS reel in the approved CutMaster style, cycling card, full-bleed, and infographic layouts.',
    tags: ['approved style', 'gold border', 'gradient keyword', 'two-tier subtitles'],
  },
  {
    id: 'atlas-reel-hero-stock-style',
    name: 'ATLAS Reel Hero + Stock Style',
    category: 'Reel Styles',
    description:
      'Hero headline at the top with an orange-red keyword, alternating every few seconds between the centred speaker, relevant full-bleed stock B-roll, and flat motion graphics that illustrate the spoken point.',
    useWhen: 'The spoken example is stronger shown than said and needs stock or a diagram cutaway.',
    tags: ['hero headline', 'stock B-roll', 'motion graphics', 'orange-red keyword'],
  },
  {
    id: 'faceless-video-system',
    name: 'Faceless Video System',
    category: 'Production',
    description:
      'End-to-end system for videos with no presenter: angle and hook scoring, timed script structure, scene plan, stock search formulas, kinetic text, voiceover, sound, thumbnail, caption, and export QA.',
    useWhen: 'Building a Short or reel from topic to publish-ready export with voiceover and stock.',
    tags: ['hook', 'script', 'voiceover', 'retention', 'thumbnail'],
  },
  {
    id: 'editing-existing-footage',
    name: 'Editing Existing Footage',
    category: 'Production',
    description:
      'Transcript-first editing of footage that already exists: confirm source and consent, find the useful moments from what was said, write an edit plan, then cut, repurpose to short form, and check local renders.',
    useWhen: 'Cutting interviews, talks, demos, screen recordings, or long videos into shorter pieces.',
    tags: ['transcript-first', 'edit plan', 'repurposing', 'interviews'],
  },
  {
    id: 'assembly-and-delivery',
    name: 'Assembly and Delivery',
    category: 'Assets & Export',
    description:
      'Stitches finished clips into one video with ffmpeg: verifies codec, resolution, and frame rate match, concatenates, adds transitions, title cards, watermarks, and subtitles, and exports for each platform.',
    useWhen: 'Individual clips exist and need to become one deliverable in 16:9, 9:16, or 1:1.',
    tags: ['concat', 'transitions', 'title cards', 'platform exports'],
  },
  {
    id: 'universal-video-qa',
    name: 'Universal Video QA',
    category: 'Production',
    description:
      'Reviews a video like a QC department before it ships: per-shot checklists against the brief, frame evidence at clip boundaries and key beats, continuity across joins, and an honest ship, fix, or cut verdict.',
    useWhen: 'Deciding whether a render is ready to publish or what exactly must be fixed first.',
    tags: ['QC checklist', 'frame evidence', 'continuity', 'verdict'],
  },
  {
    id: 'cinematic-direction',
    name: 'Cinematic Direction',
    category: 'Direction',
    description:
      'Directs the look like a cinematographer: shot framing, camera angle and movement, lighting, colour, and style lenses, so a prompt or a shoot describes a real shot instead of just a subject.',
    useWhen: 'Footage or generated clips look flat and amateur and need camera and light language.',
    tags: ['camera movement', 'lighting', 'colour', 'shot framing'],
  },
  {
    id: 'story-and-shots',
    name: 'Story and Shots',
    category: 'Direction',
    description:
      'Plans a video like a production before anything is generated or shot: story beats, shot lists, storyboards, asset locks, and review gates, with a fast track for simple single-shot jobs.',
    useWhen: 'A video needs more than one shot, or generations keep drifting off-story.',
    tags: ['beats', 'shot list', 'storyboard', 'review gates'],
  },
  {
    id: 'dialogue-and-audio',
    name: 'Dialogue and Audio',
    category: 'Audio & Text',
    description:
      'Finishes sound in post instead of trusting generated audio: dialogue written for the ear, one locked voice per speaker, per-line timing, SRT subtitles, and a proper mix with controlled loudness.',
    useWhen: 'A video has spoken lines or narration, or its audio needs finishing after the picture edit.',
    tags: ['voiceover', 'TTS casting', 'per-line timing', 'mixing'],
  },
  {
    id: 'captions-subtitles',
    name: 'Captions and Subtitles',
    category: 'Audio & Text',
    description:
      'Creates, edits, translates, and burns in captions: Whisper transcription with word timestamps, SRT, VTT, and ASS files, styled word-highlight captions for Shorts, Reels, and TikTok.',
    useWhen: 'Any captioning, subtitle, transcript, or accessibility work, especially muted-first social video.',
    tags: ['Whisper', 'SRT', 'VTT', 'ASS', 'word highlight'],
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    category: 'Assets & Export',
    description:
      'The render engine underneath the pipeline: trimming, scaling and cropping to vertical, concat, overlays, subtitle burn-in, audio mixing and filters, and H.264 yuv420p faststart exports at delivery bitrates.',
    useWhen: 'Any repeatable, scriptable render, conversion, or export step in the ATLAS pipeline.',
    tags: ['render', 'H.264', 'yuv420p', 'faststart', 'filters'],
  },
  {
    id: 'stock-library',
    name: 'Stock Library',
    category: 'Assets & Export',
    description:
      'Curated, licence-checked stock clips for B-roll and faceless videos, searched by subject plus action, emotion, location, and camera move, kept vertical-first and centre-framed for safe cropping.',
    useWhen: 'A spoken point needs a relevant visual cutaway or a faceless scene needs footage.',
    tags: ['B-roll', 'licence-checked', 'vertical-first', 'cutaway'],
  },
  {
    id: 'hind-siliguri',
    name: 'Hind Siliguri',
    category: 'Audio & Text',
    description:
      'The ATLAS Bangla typeface for subtitles, hero headlines, and small on-screen text: Bold for keywords and headlines, SemiBold for supporting lines, rendered in code so Bengali spelling and shaping stay exact.',
    useWhen: 'Any Bangla text on screen — subtitles, hero words, labels, and thumbnail support text.',
    tags: ['Bangla font', 'subtitles', 'hero headline', 'typography'],
  },
  {
    id: 'loudnorm',
    name: 'Loudnorm',
    category: 'Audio & Text',
    description:
      'FFmpeg loudness normalisation to a measured target so voice stays dominant and consistent across videos, with true-peak control to stop clipping on phones and platform re-encodes.',
    useWhen: 'Final audio pass before export, after voice, music, and effects are mixed.',
    tags: ['LUFS', 'true peak', 'final mix', 'consistency'],
  },
];

const CATEGORIES: Array<'All' | ToolCategory> = [
  'All',
  'Reel Styles',
  'Production',
  'Direction',
  'Audio & Text',
  'Assets & Export',
];

export default function ToolsPanel() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ToolCategory>('All');
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (category !== 'All' && tool.category !== category) return false;
      if (!q) return true;
      const haystack = [tool.id, tool.name, tool.category, tool.description, tool.useWhen, ...tool.tags]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [query, category]);

  const groups = useMemo(
    () =>
      CATEGORIES.slice(1)
        .map((name) => ({ name, tools: filtered.filter((tool) => tool.category === name) }))
        .filter((group) => group.tools.length > 0),
    [filtered],
  );

  const reset = () => {
    setQuery('');
    setCategory('All');
    setOpenId(null);
  };

  return (
    <section className="w-full overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-[#26282E] dark:bg-[#14161A] dark:shadow-none">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-200 px-3 py-2.5 dark:border-[#26282E] sm:px-4">
        <h2 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-[#f3f4f6]">
          Tools
        </h2>
        <span className="text-xs tabular-nums text-zinc-400 dark:text-[#9aa3b2]">
          {filtered.length}/{TOOLS.length}
        </span>
        <div className="relative ml-auto w-full sm:w-64">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400 dark:text-[#9aa3b2]"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tools"
            aria-label="Search tools"
            className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-12 text-[13px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-2 focus:ring-zinc-900/5 dark:border-[#26282E] dark:bg-[#101114] dark:text-[#f3f4f6] dark:placeholder:text-[#9aa3b2] dark:focus:border-zinc-600 dark:focus:bg-[#101114] dark:focus:ring-white/10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-[#9aa3b2] dark:hover:bg-[#26282E] dark:hover:text-[#f3f4f6]"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div
        className="flex gap-1 overflow-x-auto border-b border-zinc-200 px-3 py-2 dark:border-[#26282E] sm:px-4"
        role="group"
        aria-label="Filter by category"
      >
        {CATEGORIES.map((item) => {
          const active = category === item;
          const count =
            item === 'All' ? TOOLS.length : TOOLS.filter((tool) => tool.category === item).length;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={active}
              className={
                active
                  ? 'shrink-0 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition dark:bg-[#f3f4f6] dark:text-zinc-900'
                  : 'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-[#9aa3b2] dark:hover:bg-[#181A1F] dark:hover:text-[#f3f4f6]'
              }
            >
              {item}
              <span className={active ? 'ml-1.5 tabular-nums opacity-60' : 'ml-1.5 tabular-nums text-zinc-400 dark:text-[#9aa3b2]/70'}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm font-medium text-zinc-900 dark:text-[#f3f4f6]">No matching tool</p>
          <button
            type="button"
            onClick={reset}
            className="mt-3 h-8 rounded-md bg-zinc-900 px-3 text-[13px] font-medium text-white transition hover:bg-zinc-700 dark:bg-[#f3f4f6] dark:text-zinc-900 dark:hover:bg-white"
          >
            Show all {TOOLS.length}
          </button>
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.name}>
            <h3 className="flex items-baseline gap-2 bg-zinc-50 px-3 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:bg-[#101114]/60 dark:text-[#9aa3b2] sm:px-4">
              {group.name}
              <span className="tabular-nums font-medium normal-case tracking-normal">
                {group.tools.length}
              </span>
            </h3>
            <ul className="divide-y divide-zinc-100 dark:divide-[#26282E]/70">
              {group.tools.map((tool) => {
                const open = openId === tool.id;
                return (
                  <li key={tool.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(open ? null : tool.id)}
                      aria-expanded={open}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-zinc-50 dark:hover:bg-[#181A1F] sm:px-4"
                    >
                      <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                        <span className="block truncate text-[13px] font-medium text-zinc-900 dark:text-[#f3f4f6] sm:w-56 sm:shrink-0">
                          {tool.name}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-[#9aa3b2] sm:mt-0 sm:min-w-0 sm:flex-1">
                          {tool.description}
                        </span>
                      </span>
                      <code className="hidden shrink-0 font-mono text-[11px] text-zinc-400 dark:text-[#9aa3b2]/80 lg:block">
                        {tool.id}
                      </code>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform dark:text-[#9aa3b2] ${open ? 'rotate-180' : ''}`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    {open && (
                      <div className="border-t border-zinc-100 bg-zinc-50/70 px-3 py-3 dark:border-[#26282E]/70 dark:bg-[#101114]/60 sm:px-4 sm:pl-[15.75rem]">
                        <p className="max-w-3xl text-[13px] leading-relaxed text-zinc-600 dark:text-[#c6ccd6]">
                          {tool.description}
                        </p>
                        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-zinc-500 dark:text-[#9aa3b2]">
                          <span className="font-medium text-zinc-700 dark:text-[#f3f4f6]">Use when: </span>
                          {tool.useWhen}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <code className="mr-1 font-mono text-[11px] text-zinc-400 dark:text-[#9aa3b2]/80 lg:hidden">
                            {tool.id}
                          </code>
                          {tool.tags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setQuery(tag)}
                              title={`Search for ${tag}`}
                              className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 transition hover:border-zinc-300 hover:text-zinc-900 dark:border-[#26282E] dark:bg-[#14161A] dark:text-[#9aa3b2] dark:hover:border-zinc-600 dark:hover:text-[#f3f4f6]"
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
