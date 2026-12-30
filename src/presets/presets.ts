import type { SubtitleStyle } from "../types";

/**
 * ATLAS video editor presets.
 *
 * Each preset bundles the subtitle defaults, layout and transition used
 * when a new project is created from it. `subtitle.small` / `subtitle.hero`
 * are the preview lines shown in the editor until real captions are added.
 */
export interface Preset {
  /** Stable id stored on Project.preset. */
  id: string;
  /** Display name shown in the preset picker. */
  name: string;
  /** One-line description shown under the name in the preset picker. */
  description: string;
  /** Layout id stored on Project.layout. */
  layout: string;
  /** Transition id stored on Project.transition. */
  transition: string;
  /** Subtitle defaults copied into Project.subtitle. */
  subtitle: SubtitleStyle;
  /** Default background-music volume (0-1) copied into Project.musicVolume. */
  musicVolume: number;
  /** Default sound-effect volume (0-1) copied into Project.sfxVolume. */
  sfxVolume: number;
}

export const PRESETS: Preset[] = [
  {
    id: "motivational",
    name: "Motivational",
    description:
      "Centred speaker with a bold hero word and gold accent for daily motivation Shorts.",
    layout: "speaker-centered",
    transition: "zoom-punch",
    subtitle: {
      small: "আজই শুরু করো",
      hero: "সফলতা",
      heroColor: "#D4A017",
      gradient: true,
      scrimOpacity: 0.45,
      size: 56,
      entrance: "pop",
      sfx: true,
    },
    musicVolume: 0.35,
    sfxVolume: 0.6,
  },
  {
    id: "teaching",
    name: "Teaching",
    description:
      "Smartboard lesson layout with clean, readable subtitles that never cover the board.",
    layout: "smartboard",
    transition: "crossfade",
    subtitle: {
      small: "মনোযোগ দিয়ে দেখো",
      hero: "মূল ধারণা",
      heroColor: "#793CD5",
      gradient: false,
      scrimOpacity: 0.35,
      size: 42,
      entrance: "slide-up",
      sfx: false,
    },
    musicVolume: 0.12,
    sfxVolume: 0.3,
  },
  {
    id: "hero-stock",
    name: "Hero + Stock",
    description:
      "Speaker hero shot paired with speech-matched stock footage and a purple spoken-word highlight.",
    layout: "hero-stock-split",
    transition: "slide",
    subtitle: {
      small: "প্রতিদিনের অনুশীলন",
      hero: "ধারাবাহিকতা",
      heroColor: "#793CD5",
      gradient: true,
      scrimOpacity: 0.5,
      size: 50,
      entrance: "word-pop",
      sfx: true,
    },
    musicVolume: 0.25,
    sfxVolume: 0.5,
  },
  {
    id: "cutmaster",
    name: "Cutmaster",
    description:
      "Fast full-bleed cuts with hard transitions and oversized deep-red hero text for punchy reels.",
    layout: "full-bleed-cuts",
    transition: "hard-cut",
    subtitle: {
      small: "মাত্র ২ মার্ক",
      hero: "নিশ্চিত",
      heroColor: "#C81E1E",
      gradient: false,
      scrimOpacity: 0.55,
      size: 64,
      entrance: "pop",
      sfx: true,
    },
    musicVolume: 0.4,
    sfxVolume: 0.8,
  },
  {
    id: "faceless",
    name: "Faceless",
    description:
      "Full-screen stock footage with voiceover and large centred subtitles, no speaker on camera.",
    layout: "stock-fullscreen",
    transition: "dissolve",
    subtitle: {
      small: "জানো কি?",
      hero: "অবাক তথ্য",
      heroColor: "#0F766E",
      gradient: true,
      scrimOpacity: 0.6,
      size: 52,
      entrance: "fade",
      sfx: false,
    },
    musicVolume: 0.3,
    sfxVolume: 0.4,
  },
  {
    id: "sabbir",
    name: "Sabbir",
    description: "Punch-in, warm grade, orange hero, karaoke dim, icon pop.",
    layout: "full",
    transition: "zoom-blur",
    subtitle: {small:"কেমিস্ট্রিতে দক্ষতা চাই",hero:"কেমিস্ট্রি ২০+",heroColor:"#F97316",gradient:false,scrimOpacity:0.48,size:64,entrance:"pop",sfx:true},
    musicVolume:0.2,sfxVolume:0.55,
  },
  {
    id: "smartboard-class",
    name: "Smartboard Class",
    description:
      "Long class/promo: teacher + full board, green chapter list, hand annotation, voice only, no music/SFX.",
    layout: "smartboard",
    transition: "hard-cut",
    subtitle: {
      small: "অধ্যায় তালিকা",
      hero: "জীববিজ্ঞান",
      heroColor: "#22C55E",
      gradient: false,
      scrimOpacity: 0.25,
      size: 38,
      entrance: "fade",
      sfx: false,
    },
    musicVolume: 0,
    sfxVolume: 0,
  },
];

/** Preset applied to a brand-new project when none is chosen. */
export const DEFAULT_PRESET: Preset = PRESETS[0];

/** Look up a preset by id, falling back to {@link DEFAULT_PRESET}. */
export function getPreset(id: string): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? DEFAULT_PRESET;
}
