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
  sfxVolume: number;
  font: string; gradientCss: string; screenChange: string; animation: string; sfx: string;
  /** MotoCOP beat rhythm (micro-pause, not freeze). */
  beat?: { enabled: boolean; interval: number; holdMs: number };
}
export const BEAT_DEFAULT = { enabled: true, interval: 3.2, holdMs: 140 };

const BASE_PRESETS: Omit<Preset,'font'|'gradientCss'|'screenChange'|'animation'|'sfx'>[] = [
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


const META: Record<string,Pick<Preset,'font'|'gradientCss'|'screenChange'|'animation'|'sfx'>> = {
  motivational:{font:'Hind Siliguri Bold',gradientCss:'violet→gold',screenChange:'hard cut + punch',animation:'word pop',sfx:'whoosh/thud voice gap-e'},
  teaching:{font:'Hind Siliguri Bold',gradientCss:'none',screenChange:'board replace',animation:'slide-up',sfx:'tick step-e'},
  'hero-stock':{font:'Hind Siliguri Bold',gradientCss:'purple spoken word',screenChange:'speaker→stock',animation:'karaoke pop',sfx:'pop keyword-e'},
  cutmaster:{font:'Baloo Da ExtraBold',gradientCss:'gold #FCD46C→#F2B93D',screenChange:'scene card replace',animation:'card pop/wipe',sfx:'pop/whoosh/ding per scene'},
  faceless:{font:'Hind Siliguri Bold',gradientCss:'teal',screenChange:'stock crossfade',animation:'fade-rise',sfx:'soft whoosh'},
  sabbir:{font:'Hind Siliguri Bold',gradientCss:'none, orange #F97316',screenChange:'punch 1.6-2x, graphic replace',animation:'fade-rise-blur karaoke',sfx:'whoosh/thud, music bed na'},
  'smartboard-class':{font:'Hind Siliguri',gradientCss:'none, green list',screenChange:'board hard cut',animation:'hand annotation',sfx:'none, voice only'},
};
const MORE: Preset[] = [
 {id:'cutmaster-gradient',name:'CutMaster Gradient Subtitle',description:'Gradient subtitle, scene animation, SFX per change.',layout:'full',transition:'zoom-blur',subtitle:{small:'কথা শুনে subtitle',hero:'অটো এডিট',heroColor:'#F2B93D',gradient:true,scrimOpacity:0.42,size:64,entrance:'pop',sfx:true},musicVolume:0.25,sfxVolume:0.7,font:'Baloo Da ExtraBold',gradientCss:'gold #FCD46C→#F2B93D',screenChange:'Message/Number/Steps scene',animation:'word-sync pop',sfx:'pop/whoosh/ding/tick'},
 {id:'mohai-card-wipe',name:'Mohai Card-Wipe',description:'Card wipe-up motion blur, punch, keyword 4-5x cream glow.',layout:'full',transition:'card-wipe',subtitle:{small:'আগে ছোট সাদা',hero:'বড় কীওয়ার্ড',heroColor:'#FFF7E8',gradient:false,scrimOpacity:0.4,size:72,entrance:'letter-stagger',sfx:true},musicVolume:0,sfxVolume:0.55,font:'Hind Siliguri Bold',gradientCss:'cream glow',screenChange:'card wipe-up rotate 2-4°',animation:'letter stagger scale 95→100',sfx:'riser + thud scene-e'},
 {id:'matro-2-mark-v4',name:'মাত্র ২ মার্ক V4',description:'Faint blur bg, black-glass gold pill, Hind Siliguri Bold.',layout:'full',transition:'hard-cut',subtitle:{small:'মাত্র ২ মার্ক',hero:'নিশ্চিত',heroColor:'#FCD46C',gradient:true,scrimOpacity:0.55,size:64,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.6,font:'Hind Siliguri Bold',gradientCss:'gold pill',screenChange:'hard cut',animation:'pop',sfx:'ding keyword-e'},
 {id:'small-left-text-right',name:'Small Video Left + Text Right',description:'Bam choto square video, dan icon/text/box.',layout:'left-square-right-content',transition:'slide',subtitle:{small:'মূল পয়েন্ট',hero:'কেমিস্ট্রি ২০+',heroColor:'#F97316',gradient:false,scrimOpacity:0.35,size:56,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.5,font:'Hind Siliguri Bold',gradientCss:'orange',screenChange:'square→card',animation:'icon pop',sfx:'pop icon-e'},
 {id:'motocop-beat',name:'MotoCOP Beat',description:'2.5-4s beat-e micro-pause: keyword-e 100-167ms hold, resume scale pop, music dip. Freeze na, speaker/board vanish na.',layout:'full',transition:'hard-cut',subtitle:{small:'কথার ছন্দে কাট',hero:'বিট',heroColor:'#FF8A50',gradient:false,scrimOpacity:0.42,size:64,entrance:'pop',sfx:true},musicVolume:0.25,sfxVolume:0.5,font:'Hind Siliguri Bold',gradientCss:'orange',screenChange:'jump-cut 2-4s + breath gap',animation:'overlay hold 140ms + pop 1.03',sfx:'halka pop beat resume-e, music -3dB dip',beat:{enabled:true,interval:3.2,holdMs:140}},
 {id:'mobile-layer-frame',name:'Mobile Layer Frame',description:'Phone layer frame, zoom-out reveal, corner guides.',layout:'mobile-tab-zoom-out',transition:'zoom-out',subtitle:{small:'মোবাইলে দেখো',hero:'অ্যাপে শেখো',heroColor:'#FF8A50',gradient:false,scrimOpacity:0.42,size:56,entrance:'fade-blur-drift',sfx:true},musicVolume:0.2,sfxVolume:0.5,font:'Hind Siliguri Bold',gradientCss:'orange',screenChange:'zoom-out frame reveal',animation:'blur-zoom',sfx:'whoosh reveal-e'},
];
export const PRESETS: Preset[] = [...BASE_PRESETS.map(p=>({...p,...(META[p.id]||{font:'Hind Siliguri Bold',gradientCss:'',screenChange:'',animation:p.subtitle.entrance,sfx:p.subtitle.sfx?'pop':'none'})})),...MORE];

/** Preset applied to a brand-new project when none is chosen. */
export const DEFAULT_PRESET: Preset = PRESETS[0];

/** Look up a preset by id, falling back to {@link DEFAULT_PRESET}. */
export function getPreset(id: string): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? DEFAULT_PRESET;
}
