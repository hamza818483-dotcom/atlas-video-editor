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

  return (
    <section className="w-full rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">ATLAS Video Tools &amp; Skills</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Every tool in the ATLAS video pipeline and what each one does.
          </p>
        </div>
        <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
          {filtered.length} of {TOOLS.length}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <div className="relative">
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
            placeholder="Search tools, skills, or tasks — try subtitle, stock, loudness"
            aria-label="Search ATLAS video tools"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-16 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:bg-white focus:ring-2 focus:ring-green-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {CATEGORIES.map((item) => {
            const active = category === item;
            const count = item === 'All' ? TOOLS.length : TOOLS.filter((tool) => tool.category === item).length;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                aria-pressed={active}
                className={
                  active
                    ? 'rounded-full bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white transition'
                    : 'rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900'
                }
              >
                {item} <span className={active ? 'text-gray-300' : 'text-gray-400'}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-gray-900">No tool matches that search</p>
          <p className="mt-1 text-xs text-gray-500">
            Try a shorter word, or clear the search and category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
            }}
            className="mt-4 rounded-[10px] bg-gray-900 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-gray-700"
          >
            Show all {TOOLS.length} tools
          </button>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((tool) => (
            <li
              key={tool.id}
              className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition hover:border-green-200 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold leading-snug text-gray-900">{tool.name}</h3>
                <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                  {tool.category}
                </span>
              </div>
              <code className="mt-1 break-all text-[11px] font-medium text-gray-400">{tool.id}</code>
              <p className="mt-2 text-[13px] leading-relaxed text-gray-600">{tool.description}</p>
              <p className="mt-2.5 border-t border-gray-100 pt-2.5 text-xs leading-relaxed text-gray-500">
                <span className="font-semibold text-gray-700">Use when: </span>
                {tool.useWhen}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 pt-0.5">
                {tool.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setQuery(tag)}
                    title={`Search for ${tag}`}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 transition hover:bg-green-50 hover:text-green-700"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
