/**
 * Auto icon / graphic inserts, mapped per scene keyword.
 *
 * Pure and dependency-free (only the shared `Clip` type): given a scene's
 * spoken/on-screen text — Bangla, English or Banglish — pick the icon +
 * graphic template that should pop in on that keyword, where it sits
 * (face-safe by default), how it animates, and the timeline clip for it.
 *
 *   pickIconInsert('মাত্র ২ মার্ক এই টপিক থেকে')   // -> marks / orange-pill
 *   matchIconInserts('biology cell division', { limit: 3 })
 *   planSceneInserts(scenes)                        // -> timed, de-duplicated
 *   KEYWORD_ICON_MAP['পরীক্ষা']                     // -> 'exam'
 */
import type { Clip } from '../types';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type IconCategory =
  | 'exam' | 'study' | 'subject' | 'medical' | 'alert'
  | 'success' | 'money' | 'social' | 'media' | 'data';

/** Graphic templates; the first seven mirror GraphicsPanel template ids. */
export type GraphicKind =
  | 'cream-card' | 'orange-pill' | 'subject-cards' | 'counter'
  | 'progress-dots' | 'timeline-progress' | 'ring'
  | 'icon-pop' | 'chart-bars' | 'checklist' | 'right-wrong' | 'lower-third';

/** Face-safe placements: nothing defaults over the speaker's face. */
export type InsertPlacement =
  | 'top-right' | 'top-left' | 'right-edge'
  | 'bottom-right' | 'lower-third' | 'center-card';

export type InsertAnimation =
  | 'pop' | 'slide-in' | 'draw' | 'count-up' | 'pulse' | 'tick-in' | 'flip';

export interface IconGraphicInsert {
  id: string;
  label: string;
  labelBn: string;
  category: IconCategory;
  /** Scene keywords (Bangla / English / Banglish) that trigger this insert. */
  keywords: readonly string[];
  /** Higher wins when two keywords score alike. */
  priority: number;
  graphic: GraphicKind;
  placement: InsertPlacement;
  animation: InsertAnimation;
  color: string;
  soft: string;
  /** How long the insert stays on screen, seconds. */
  durationSec: number;
  /** Suggested pop SFX id (see lib/sfx), if any. */
  sfx?: string;
  /** Stroke icon on a 24x24 viewBox, same convention as cutmaster/PictureIcon. */
  svgPaths: readonly string[];
  svgCircles?: ReadonlyArray<readonly [number, number, number]>;
}

export interface IconMatch {
  insert: IconGraphicInsert;
  /** The keyword that matched, as written in the catalog. */
  keyword: string;
  score: number;
  /** Character offset of the match in the normalized scene text. */
  index: number;
}

export interface SceneLike {
  id?: string;
  text?: string;
  title?: string;
  hero?: string;
  start?: number;
  duration?: number;
}

export interface PlannedInsert {
  sceneIndex: number;
  sceneId?: string;
  insert: IconGraphicInsert;
  keyword: string;
  score: number;
  /** Absolute timeline time the insert pops in, seconds. */
  atSec: number;
  durationSec: number;
  placement: InsertPlacement;
  animation: InsertAnimation;
  clip: Clip;
}

export interface MatchOptions {
  limit?: number;
  minScore?: number;
  excludeIds?: readonly string[];
}

export interface PlanOptions extends MatchOptions {
  /** Inserts per scene (default 1; extras stagger by 0.35s). */
  maxPerScene?: number;
  /** Skip/replace an insert identical to the previous scene's (default true). */
  avoidConsecutiveRepeat?: boolean;
  /** Seconds after scene start before the insert pops (default 0.25). */
  offsetSec?: number;
}

/* ------------------------------------------------------------------ */
/* Catalog                                                             */
/* ------------------------------------------------------------------ */

type InsertInput = Omit<
  IconGraphicInsert,
  'placement' | 'animation' | 'durationSec' | 'priority'
> &
  Partial<Pick<IconGraphicInsert, 'placement' | 'animation' | 'durationSec' | 'priority'>>;

const ins = (i: InsertInput): IconGraphicInsert => ({
  placement: 'top-right',
  animation: 'pop',
  durationSec: 1.6,
  priority: 50,
  ...i,
});

export const ICON_INSERTS: readonly IconGraphicInsert[] = [
  /* ---- exam / study ---- */
  ins({
    id: 'marks', label: 'Marks', labelBn: 'মার্ক', category: 'exam', priority: 90,
    keywords: ['মার্ক', 'নম্বর', 'marks', 'mark', '২ মার্ক', 'দুই মার্ক', '2 marks'],
    graphic: 'orange-pill', animation: 'count-up', color: '#F05623', soft: '#ffedd5', sfx: 'pop',
    svgPaths: ['M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8L12 3z'],
  }),
  ins({
    id: 'exam', label: 'Exam', labelBn: 'পরীক্ষা', category: 'exam', priority: 85,
    keywords: ['পরীক্ষা', 'পরিক্ষা', 'exam', 'exams', 'admission test', 'ভর্তি পরীক্ষা', 'মেডিকেল ভর্তি', 'hsc'],
    graphic: 'icon-pop', color: '#7c3aed', soft: '#ede9fe', sfx: 'ding',
    svgPaths: ['M2 9l10-5 10 5-10 5L2 9z', 'M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5', 'M22 9v5'],
  }),
  ins({
    id: 'question-mcq', label: 'MCQ Question', labelBn: 'প্রশ্ন', category: 'exam', priority: 80,
    keywords: ['প্রশ্ন', 'mcq', 'quiz', 'কুইজ', 'question', 'উত্তর', 'answer', 'অপশন', 'option'],
    graphic: 'cream-card', placement: 'lower-third', animation: 'tick-in', color: '#2563eb', soft: '#dbeafe', sfx: 'click',
    svgPaths: ['M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4', 'M12 17.5h.01'],
    svgCircles: [[12, 12, 9]],
  }),
  ins({
    id: 'mistake', label: 'Mistake / Warning', labelBn: 'ভুল', category: 'alert', priority: 88,
    keywords: ['ভুল', 'সবাই ভুল', 'mistake', 'wrong', 'সাবধান', 'warning', 'danger', 'খেয়াল', 'trap', 'ফাঁদ'],
    graphic: 'right-wrong', animation: 'pulse', color: '#dc2626', soft: '#fee2e2', sfx: 'impact',
    svgPaths: ['M12 3L2 20h20L12 3z', 'M12 10v4', 'M12 17.5h.01'],
  }),
  ins({
    id: 'correct', label: 'Correct', labelBn: 'সঠিক', category: 'success', priority: 82,
    keywords: ['সঠিক', 'ঠিক উত্তর', 'correct', 'right answer', 'হ্যাঁ', 'yes'],
    graphic: 'right-wrong', animation: 'tick-in', color: '#16a34a', soft: '#dcfce7', sfx: 'ding',
    svgPaths: ['M8.5 12.5l2.5 2.5 4.5-5'],
    svgCircles: [[12, 12, 9]],
  }),
  ins({
    id: 'important', label: 'Important', labelBn: 'গুরুত্বপূর্ণ', category: 'alert', priority: 84,
    keywords: ['গুরুত্বপূর্ণ', 'important', 'মোস্ট ইম্পর্ট্যান্ট', 'must', 'অবশ্যই', 'কমন', 'common', 'আসবেই'],
    graphic: 'orange-pill', animation: 'pulse', color: '#F05623', soft: '#ffedd5', sfx: 'pop',
    svgPaths: ['M4 22V4c4-2 8 2 12 0v10c-4 2-8-2-12 0'],
  }),
  ins({
    id: 'shortcut', label: 'Shortcut / Fast', labelBn: 'শর্টকাট', category: 'study', priority: 86,
    keywords: ['শর্টকাট', 'shortcut', 'সহজ উপায়', 'ট্রিক', 'trick', 'দ্রুত', 'fast', 'quick', '৩০ সেকেন্ড', '30 seconds'],
    graphic: 'icon-pop', animation: 'slide-in', color: '#d97706', soft: '#fef3c7', sfx: 'swoosh',
    svgPaths: ['M13 2L4 14h6l-1 8 9-12h-6l1-8z'],
  }),
  ins({
    id: 'idea-tip', label: 'Idea / Tip', labelBn: 'টিপস', category: 'study', priority: 70,
    keywords: ['টিপস', 'tip', 'tips', 'idea', 'আইডিয়া', 'মনে রাখো', 'remember', 'কৌশল', 'secret', 'সিক্রেট'],
    graphic: 'cream-card', placement: 'right-edge', color: '#ca8a04', soft: '#fef9c3', sfx: 'sparkle',
    svgPaths: ['M9 18h6', 'M10 22h4', 'M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z'],
  }),
  ins({
    id: 'book-chapter', label: 'Book / Chapter', labelBn: 'বই', category: 'study', priority: 65,
    keywords: ['বই', 'book', 'অধ্যায়', 'chapter', 'টপিক', 'topic', 'পেজ', 'page', 'মূলবই'],
    graphic: 'cream-card', placement: 'right-edge', animation: 'slide-in', color: '#7c3aed', soft: '#ede9fe',
    svgPaths: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'],
  }),
  ins({
    id: 'note-write', label: 'Note / Write', labelBn: 'নোট', category: 'study', priority: 60,
    keywords: ['নোট', 'note', 'notes', 'লিখো', 'লেখো', 'write', 'খাতা', 'দাগাও', 'highlight'],
    graphic: 'checklist', placement: 'right-edge', animation: 'draw', color: '#475569', soft: '#e2e8f0', sfx: 'click',
    svgPaths: ['M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z'],
  }),
  ins({
    id: 'steps-list', label: 'Steps / List', labelBn: 'ধাপ', category: 'study', priority: 68,
    keywords: ['ধাপ', 'step', 'steps', 'প্রথমে', 'তারপর', 'first', 'then', 'তালিকা', 'list', 'কারণ', 'কারণগুলো'],
    graphic: 'checklist', placement: 'right-edge', animation: 'tick-in', color: '#0f766e', soft: '#ccfbf1',
    svgPaths: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 5l1 1 2-2', 'M4 11l1 1 2-2', 'M4 17l1 1 2-2'],
  }),
  ins({
    id: 'target-goal', label: 'Target / Goal', labelBn: 'টার্গেট', category: 'success', priority: 72,
    keywords: ['টার্গেট', 'target', 'goal', 'লক্ষ্য', 'dream', 'স্বপ্ন', 'chance', 'চান্স'],
    graphic: 'ring', animation: 'draw', color: '#dc2626', soft: '#fee2e2', sfx: 'ding',
    svgPaths: [],
    svgCircles: [[12, 12, 9], [12, 12, 5], [12, 12, 1.2]],
  }),
  ins({
    id: 'result-rank', label: 'Result / Rank', labelBn: 'রেজাল্ট', category: 'success', priority: 83,
    keywords: ['রেজাল্ট', 'result', 'rank', 'মেরিট', 'merit', 'সাফল্য', 'success', 'জয়', 'win', 'winner', 'টপার', 'topper'],
    graphic: 'counter', animation: 'count-up', color: '#ca8a04', soft: '#fef9c3', sfx: 'sparkle',
    svgPaths: ['M8 21h8', 'M12 17v4', 'M7 4h10v6a5 5 0 0 1-10 0V4z', 'M7 6H4a2 2 0 0 0 2 4h1', 'M17 6h3a2 2 0 0 1-2 4h-1'],
  }),
  ins({
    id: 'time', label: 'Time', labelBn: 'সময়', category: 'study', priority: 66,
    keywords: ['সময়', 'time', 'ঘণ্টা', 'hour', 'hours', 'মিনিট', 'minute', 'routine', 'রুটিন', 'deadline', 'শেষ তারিখ'],
    graphic: 'timeline-progress', placement: 'lower-third', animation: 'draw', color: '#2563eb', soft: '#dbeafe',
    svgPaths: ['M12 7v5l3 2'],
    svgCircles: [[12, 12, 9]],
  }),
  ins({
    id: 'calendar-date', label: 'Date', labelBn: 'তারিখ', category: 'study', priority: 64,
    keywords: ['তারিখ', 'date', 'calendar', 'ক্যালেন্ডার', 'আজ', 'আগামীকাল', 'tomorrow', 'today'],
    graphic: 'cream-card', placement: 'top-left', animation: 'flip', color: '#475569', soft: '#e2e8f0',
    svgPaths: ['M4 5h16v16H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  }),

  /* ---- subjects / medical ---- */
  ins({
    id: 'biology-dna', label: 'Biology / DNA', labelBn: 'জীববিজ্ঞান', category: 'subject', priority: 78,
    keywords: ['জীববিজ্ঞান', 'biology', 'bio', 'dna', 'কোষ', 'cell', 'জিন', 'gene', 'প্রাণী', 'উদ্ভিদ'],
    graphic: 'subject-cards', color: '#16a34a', soft: '#dcfce7',
    svgPaths: ['M7 3c0 6 10 6 10 12', 'M17 3c0 6-10 6-10 12', 'M7 21c0-2.5 1.7-4 4-5', 'M17 21c0-2.5-1.7-4-4-5', 'M8 6h8', 'M8 18h8'],
  }),
  ins({
    id: 'chemistry-flask', label: 'Chemistry', labelBn: 'রসায়ন', category: 'subject', priority: 78,
    keywords: ['রসায়ন', 'chemistry', 'chem', 'বিক্রিয়া', 'reaction', 'অণু', 'molecule', 'যৌগ', 'acid', 'অ্যাসিড'],
    graphic: 'subject-cards', color: '#ea580c', soft: '#ffedd5',
    svgPaths: ['M10 2v6L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8V2', 'M8.5 2h7', 'M7 15h10'],
  }),
  ins({
    id: 'physics-atom', label: 'Physics', labelBn: 'পদার্থবিজ্ঞান', category: 'subject', priority: 78,
    keywords: ['পদার্থবিজ্ঞান', 'physics', 'phy', 'বল', 'force', 'শক্তি', 'energy', 'তড়িৎ', 'গতি', 'velocity'],
    graphic: 'subject-cards', color: '#2563eb', soft: '#dbeafe',
    svgPaths: ['M12 12h.01', 'M20.2 6.8a9 9 0 1 0 0 10.4', 'M3.8 6.8a9 9 0 1 1 0 10.4'],
    svgCircles: [[12, 12, 1.4]],
  }),
  ins({
    id: 'medical-doctor', label: 'Doctor / Medical', labelBn: 'ডাক্তার', category: 'medical', priority: 76,
    keywords: ['ডাক্তার', 'doctor', 'medical', 'মেডিকেল', 'mbbs', 'হাসপাতাল', 'hospital', 'রোগী', 'patient'],
    graphic: 'icon-pop', color: '#0f766e', soft: '#ccfbf1',
    svgPaths: ['M6 3v5a4 4 0 0 0 8 0V3', 'M10 12v3a5 5 0 0 0 10 0v-1', 'M4 3h4', 'M12 3h4'],
    svgCircles: [[20, 11, 2]],
  }),
  ins({
    id: 'heart-health', label: 'Heart / Health', labelBn: 'হৃৎপিণ্ড', category: 'medical', priority: 74,
    keywords: ['হৃৎপিণ্ড', 'heart', 'রক্ত', 'blood', 'স্বাস্থ্য', 'health', 'শরীর', 'body', 'রোগ', 'disease'],
    graphic: 'icon-pop', animation: 'pulse', color: '#dc2626', soft: '#fee2e2',
    svgPaths: ['M12 20.5S4 15.5 2.6 10.6A5 5 0 0 1 12 6a5 5 0 0 1 9.4 4.6C20 15.5 12 20.5 12 20.5z', 'M4 12h3.5l1.8-3 3 6 1.8-3H20'],
  }),
  ins({
    id: 'brain-memory', label: 'Brain / Memory', labelBn: 'মস্তিষ্ক', category: 'medical', priority: 74,
    keywords: ['মস্তিষ্ক', 'brain', 'স্মৃতি', 'memory', 'মুখস্থ', 'মনোযোগ', 'focus', 'concentration'],
    graphic: 'icon-pop', animation: 'pulse', color: '#db2777', soft: '#fce7f3',
    svgPaths: ['M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V6a3 3 0 0 0-3-2z', 'M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1V6a3 3 0 0 1 3-2z'],
  }),
  ins({
    id: 'medicine', label: 'Medicine', labelBn: 'ওষুধ', category: 'medical', priority: 70,
    keywords: ['ওষুধ', 'medicine', 'tablet', 'ট্যাবলেট', 'vaccine', 'ভ্যাকসিন', 'injection'],
    graphic: 'icon-pop', color: '#0891b2', soft: '#cffafe',
    svgPaths: ['M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 1 1 7 7l-7 7z', 'M8.5 8.5l7 7'],
  }),
  ins({
    id: 'lab-research', label: 'Lab / Research', labelBn: 'গবেষণা', category: 'medical', priority: 62,
    keywords: ['গবেষণা', 'research', 'lab', 'ল্যাব', 'পরীক্ষাগার', 'microscope', 'test', 'টেস্ট'],
    graphic: 'cream-card', placement: 'right-edge', color: '#0f766e', soft: '#ccfbf1',
    svgPaths: ['M10 2v7', 'M7 2h6', 'M10 9l-4.5 8', 'M14.5 6.5L19 11', 'M12 11l3 3', 'M4 22h16', 'M9 22v-3h7v3'],
  }),

  /* ---- money / offer ---- */
  ins({
    id: 'money-fee', label: 'Fee / Price', labelBn: 'টাকা', category: 'money', priority: 72,
    keywords: ['টাকা', 'taka', 'fee', 'ফি', 'price', 'দাম', 'কোর্স ফি', 'payment', 'পেমেন্ট', 'bkash', 'বিকাশ', 'nagad', 'নগদ'],
    graphic: 'orange-pill', animation: 'count-up', color: '#15803d', soft: '#dcfce7', sfx: 'ding',
    svgPaths: ['M2 6h20v12H2z', 'M6 12h.01', 'M18 12h.01'],
    svgCircles: [[12, 12, 3]],
  }),
  ins({
    id: 'free-offer', label: 'Free / Offer', labelBn: 'ফ্রি', category: 'money', priority: 87,
    keywords: ['ফ্রি', 'free', 'অফার', 'offer', 'discount', 'ছাড়', 'gift', 'গিফট', 'বিনামূল্যে'],
    graphic: 'orange-pill', animation: 'pulse', color: '#db2777', soft: '#fce7f3', sfx: 'sparkle',
    svgPaths: ['M4 11h16v10H4z', 'M3 7h18v4H3z', 'M12 7v14', 'M12 7a3 3 0 1 1 3-3c0 2-3 3-3 3z', 'M12 7a3 3 0 1 0-3-3c0 2 3 3 3 3z'],
  }),
  ins({
    id: 'percent', label: 'Percent', labelBn: 'শতাংশ', category: 'data', priority: 75,
    keywords: ['%', 'percent', 'শতাংশ', '১০০%', '100%', 'পারসেন্ট'],
    graphic: 'ring', animation: 'count-up', color: '#7c3aed', soft: '#ede9fe',
    svgPaths: ['M19 5L5 19'],
    svgCircles: [[7, 7, 2.6], [17, 17, 2.6]],
  }),
  ins({
    id: 'chart-growth', label: 'Growth / Chart', labelBn: 'গ্রাফ', category: 'data', priority: 68,
    keywords: ['গ্রাফ', 'graph', 'chart', 'বৃদ্ধি', 'growth', 'বেড়েছে', 'increase', 'statistics', 'পরিসংখ্যান', 'data'],
    graphic: 'chart-bars', placement: 'right-edge', animation: 'draw', color: '#16a34a', soft: '#dcfce7',
    svgPaths: ['M3 3v18h18', 'M7 15l4-5 3 3 5-7', 'M15 6h4v4'],
  }),
  ins({
    id: 'compare-vs', label: 'Compare / VS', labelBn: 'তুলনা', category: 'data', priority: 71,
    keywords: ['তুলনা', 'compare', 'vs', 'versus', 'পার্থক্য', 'difference', 'কোনটা ভালো', 'নাকি'],
    graphic: 'right-wrong', placement: 'lower-third', animation: 'slide-in', color: '#475569', soft: '#e2e8f0',
    svgPaths: ['M8 3v18', 'M16 3v18', 'M3 8h5', 'M16 16h5'],
  }),

  /* ---- media / social / CTA ---- */
  ins({
    id: 'video-course', label: 'Video / Course', labelBn: 'কোর্স', category: 'media', priority: 67,
    keywords: ['কোর্স', 'course', 'ভিডিও', 'video', 'class', 'ক্লাস', 'lecture', 'লেকচার', 'live class', 'লাইভ ক্লাস'],
    graphic: 'lower-third', placement: 'lower-third', color: '#F05623', soft: '#ffedd5', sfx: 'pop',
    svgPaths: ['M6 4l14 8-14 8V4z'],
  }),
  ins({
    id: 'live', label: 'Live', labelBn: 'লাইভ', category: 'media', priority: 73,
    keywords: ['live', 'লাইভ', 'সরাসরি'],
    graphic: 'orange-pill', placement: 'top-left', animation: 'pulse', color: '#dc2626', soft: '#fee2e2',
    svgPaths: ['M12 12h.01', 'M8.5 15.5a5 5 0 0 1 0-7', 'M15.5 8.5a5 5 0 0 1 0 7', 'M5.6 18.4a9 9 0 0 1 0-12.8', 'M18.4 5.6a9 9 0 0 1 0 12.8'],
  }),
  ins({
    id: 'follow-subscribe', label: 'Follow / Subscribe', labelBn: 'ফলো', category: 'social', priority: 79,
    keywords: ['ফলো', 'follow', 'subscribe', 'সাবস্ক্রাইব', 'join', 'জয়েন', 'page', 'পেজ'],
    graphic: 'lower-third', placement: 'bottom-right', animation: 'slide-in', color: '#2563eb', soft: '#dbeafe', sfx: 'pop',
    svgPaths: ['M12 21s-7-4.6-9.5-9A5.5 5.5 0 0 1 12 6.5 5.5 5.5 0 0 1 21.5 12C19 16.4 12 21 12 21z'],
  }),
  ins({
    id: 'bell-reminder', label: 'Reminder Bell', labelBn: 'রিমাইন্ডার', category: 'social', priority: 69,
    keywords: ['বেল', 'bell', 'reminder', 'রিমাইন্ডার', 'notification', 'নোটিফিকেশন', 'notice', 'নোটিশ'],
    graphic: 'icon-pop', animation: 'pulse', color: '#d97706', soft: '#fef3c7', sfx: 'ding',
    svgPaths: ['M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8', 'M10.3 21a2 2 0 0 0 3.4 0'],
  }),
  ins({
    id: 'comment-chat', label: 'Comment / Chat', labelBn: 'কমেন্ট', category: 'social', priority: 69,
    keywords: ['কমেন্ট', 'comment', 'comments', 'message', 'মেসেজ', 'chat', 'জানাও', 'বলো তো'],
    graphic: 'cream-card', placement: 'bottom-right', animation: 'slide-in', color: '#0891b2', soft: '#cffafe', sfx: 'click',
    svgPaths: ['M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z', 'M8.5 12h.01', 'M12 12h.01', 'M15.5 12h.01'],
  }),
  ins({
    id: 'share-link', label: 'Share / Link', labelBn: 'শেয়ার', category: 'social', priority: 69,
    keywords: ['শেয়ার', 'share', 'link', 'লিংক', 'send', 'পাঠাও', 'বন্ধুকে'],
    graphic: 'lower-third', placement: 'bottom-right', animation: 'slide-in', color: '#0f766e', soft: '#ccfbf1', sfx: 'swoosh',
    svgPaths: ['M12 3v13', 'M7 8l5-5 5 5', 'M5 15v6h14v-6'],
  }),
  ins({
    id: 'download', label: 'Download', labelBn: 'ডাউনলোড', category: 'media', priority: 69,
    keywords: ['ডাউনলোড', 'download', 'pdf', 'পিডিএফ', 'save', 'সেভ'],
    graphic: 'lower-third', placement: 'bottom-right', animation: 'slide-in', color: '#475569', soft: '#e2e8f0', sfx: 'click',
    svgPaths: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  }),
  ins({
    id: 'phone-app', label: 'Phone / App', labelBn: 'অ্যাপ', category: 'media', priority: 63,
    keywords: ['অ্যাপ', 'app', 'phone', 'ফোন', 'mobile', 'মোবাইল', 'website', 'ওয়েবসাইট', 'online', 'অনলাইন'],
    graphic: 'cream-card', placement: 'right-edge', animation: 'slide-in', color: '#334155', soft: '#e2e8f0',
    svgPaths: ['M7 2h10v20H7z', 'M11 18.5h2'],
  }),
  ins({
    id: 'students-people', label: 'Students', labelBn: 'শিক্ষার্থী', category: 'social', priority: 58,
    keywords: ['শিক্ষার্থী', 'student', 'students', 'ছাত্র', 'সবাই', 'everyone', 'batch', 'ব্যাচ'],
    graphic: 'icon-pop', placement: 'right-edge', color: '#7c3aed', soft: '#ede9fe',
    svgPaths: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 7a4 4 0 1 0 0 .01', 'M22 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
    svgCircles: [[9, 7, 4]],
  }),
  ins({
    id: 'location', label: 'Location', labelBn: 'ঠিকানা', category: 'social', priority: 57,
    keywords: ['ঠিকানা', 'location', 'address', 'ঢাকা', 'dhaka', 'কোথায়', 'where'],
    graphic: 'lower-third', placement: 'lower-third', animation: 'slide-in', color: '#dc2626', soft: '#fee2e2',
    svgPaths: ['M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z'],
    svgCircles: [[12, 10, 2.6]],
  }),
  ins({
    id: 'new-sparkle', label: 'New', labelBn: 'নতুন', category: 'media', priority: 61,
    keywords: ['নতুন', 'new', 'launch', 'আসছে', 'coming', 'update', 'আপডেট'],
    graphic: 'orange-pill', animation: 'pulse', color: '#db2777', soft: '#fce7f3', sfx: 'sparkle',
    svgPaths: ['M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3z', 'M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z'],
  }),
  ins({
    id: 'progress', label: 'Progress', labelBn: 'অগ্রগতি', category: 'data', priority: 59,
    keywords: ['অগ্রগতি', 'progress', 'complete', 'সম্পূর্ণ', 'শেষ', 'finish', 'done', 'হয়ে গেছে'],
    graphic: 'progress-dots', placement: 'lower-third', animation: 'tick-in', color: '#16a34a', soft: '#dcfce7',
    svgPaths: ['M4 12.5l5 5L20 6.5'],
  }),
];

const BY_ID = new Map(ICON_INSERTS.map((i) => [i.id, i]));

export function getIconInsert(id: string): IconGraphicInsert | undefined {
  return BY_ID.get(id);
}

/* ------------------------------------------------------------------ */
/* Keyword matching                                                    */
/* ------------------------------------------------------------------ */

/** Lowercase, unify digits/%/punctuation so Bangla + Latin compare alike. */
export function normalizeSceneText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/%/g, ' % ')
    // Keep \p{M}: Bangla vowel signs are combining marks, not letters —
    // dropping them collapses জায়গায়/যৌগ into the same skeleton.
    .replace(/[^\p{L}\p{M}\p{N}%‌‍]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Flat keyword -> insert-id map for simple lookups. On a shared keyword the
 * higher-priority insert wins. Keys are normalized (see normalizeSceneText).
 */
export const KEYWORD_ICON_MAP: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {};
  for (const insert of [...ICON_INSERTS].sort((a, b) => b.priority - a.priority)) {
    for (const keyword of insert.keywords) {
      const key = normalizeSceneText(keyword);
      if (key && !(key in map)) map[key] = insert.id;
    }
  }
  return map;
})();

/** Every keyword rule, highest priority first. */
export const ICON_KEYWORD_RULES: ReadonlyArray<{
  keyword: string;
  insertId: string;
  priority: number;
}> = ICON_INSERTS.flatMap((i) =>
  i.keywords.map((keyword) => ({ keyword, insertId: i.id, priority: i.priority })),
).sort((a, b) => b.priority - a.priority || b.keyword.length - a.keyword.length);

const LATIN = /[a-z0-9]/;

/**
 * First offset of `needle` in `haystack`, or -1. Latin keywords must sit on
 * word boundaries (so "app" never fires inside "happy"); Bangla keywords may
 * match inside an inflected word (পরীক্ষায় still hits পরীক্ষা).
 */
function findKeyword(haystack: string, needle: string): number {
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return -1;
    if (!LATIN.test(needle)) return at;
    const before = at === 0 ? ' ' : haystack[at - 1];
    const after = haystack[at + needle.length] ?? ' ';
    if (!LATIN.test(before) && !LATIN.test(after)) return at;
    from = at + 1;
  }
}

/**
 * Ranked icon/graphic inserts for one scene's text. One match per insert
 * (its best keyword); longer/phrase keywords and earlier hits score higher.
 */
export function matchIconInserts(text: string, options: MatchOptions = {}): IconMatch[] {
  const haystack = normalizeSceneText(text ?? '');
  if (!haystack) return [];
  const excluded = new Set(options.excludeIds ?? []);
  const matches: IconMatch[] = [];

  for (const insert of ICON_INSERTS) {
    if (excluded.has(insert.id)) continue;
    let best: IconMatch | null = null;
    for (const keyword of insert.keywords) {
      const needle = normalizeSceneText(keyword);
      if (!needle) continue;
      const index = findKeyword(haystack, needle);
      if (index === -1) continue;
      const phraseBonus = needle.includes(' ') ? 18 : 0;
      const score =
        insert.priority + needle.length * 2 + phraseBonus - Math.min(index, 40) * 0.1;
      if (!best || score > best.score) best = { insert, keyword, score, index };
    }
    if (best && best.score >= (options.minScore ?? 0)) matches.push(best);
  }

  return matches
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(0, options.limit ?? 5));
}

/** The single best insert for a scene, or null when no keyword hits. */
export function pickIconInsert(text: string, options: MatchOptions = {}): IconMatch | null {
  return matchIconInserts(text, { ...options, limit: 1 })[0] ?? null;
}

/** Catalog search for a picker UI (id, label, Bangla label, keywords). */
export function searchIconInserts(query: string): IconGraphicInsert[] {
  const q = normalizeSceneText(query ?? '');
  if (!q) return [...ICON_INSERTS];
  return ICON_INSERTS.filter((i) =>
    normalizeSceneText(`${i.id} ${i.label} ${i.labelBn} ${i.category} ${i.keywords.join(' ')}`)
      .includes(q),
  );
}

/* ------------------------------------------------------------------ */
/* Timeline planning                                                   */
/* ------------------------------------------------------------------ */

/** Graphic-track clip for an insert, in the editor's shared Clip shape. */
export function insertToClip(
  insert: IconGraphicInsert,
  start: number,
  durationSec: number = insert.durationSec,
  keyword?: string,
): Clip {
  return {
    id: `icon-${insert.id}-${Math.round(start * 1000)}`,
    track: 'graphic',
    title: `Icon · ${insert.label}`,
    start,
    duration: durationSec,
    color: insert.color,
    text: keyword ?? insert.labelBn,
    hero: insert.graphic,
  };
}

/**
 * Plan inserts across scenes: best keyword per scene, popped shortly after
 * the scene starts, clamped inside the scene, and (by default) never the
 * same insert twice in a row — the next-best match takes its place.
 */
export function planSceneInserts(
  scenes: readonly SceneLike[],
  options: PlanOptions = {},
): PlannedInsert[] {
  const maxPerScene = Math.max(1, options.maxPerScene ?? 1);
  const offsetSec = options.offsetSec ?? 0.25;
  const planned: PlannedInsert[] = [];
  let previousId: string | null = null;

  scenes.forEach((scene, sceneIndex) => {
    const text = [scene.hero, scene.title, scene.text].filter(Boolean).join(' ');
    if (!text.trim()) return;
    const start = scene.start ?? 0;
    const sceneDuration = scene.duration ?? Number.POSITIVE_INFINITY;
    const usedHere = new Set<string>(options.excludeIds ?? []);
    let placedHere = 0;

    // Re-match excluding what this scene (or the previous one) already used,
    // so repeats fall through to the next-best keyword instead of doubling.
    while (placedHere < maxPerScene) {
      const excludeIds = [...usedHere];
      if (options.avoidConsecutiveRepeat !== false && previousId && placedHere === 0) {
        excludeIds.push(previousId);
      }
      const match = pickIconInsert(text, { ...options, excludeIds });
      if (!match) break;

      const atSec = start + offsetSec + placedHere * 0.35;
      const remaining = start + sceneDuration - atSec;
      if (remaining <= 0.2) break;
      const durationSec = Math.min(match.insert.durationSec, remaining);

      planned.push({
        sceneIndex,
        sceneId: scene.id,
        insert: match.insert,
        keyword: match.keyword,
        score: match.score,
        atSec,
        durationSec,
        placement: match.insert.placement,
        animation: match.insert.animation,
        clip: insertToClip(match.insert, atSec, durationSec, match.keyword),
      });
      usedHere.add(match.insert.id);
      previousId = match.insert.id;
      placedHere += 1;
    }
  });

  return planned;
}
