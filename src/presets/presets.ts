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
      "Speaker hero shot paired with speech-matched stock footage and a orange hero #F05623, speech-matched stock.",
    layout: "speaker-stock-split",
    transition: "slide",
    subtitle: {
      small: "প্রতিদিনের অনুশীলন",
      hero: "ধারাবাহিকতা",
      heroColor: "#F05623",
      gradient: false,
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
      "Fast full-bleed cuts with hard transitions and gradient #FFE873→#F5A623 hero text for punchy reels.",
    layout: "full-bleed-cuts",
    transition: "hard-cut",
    subtitle: {
      small: "মাত্র ২ মার্ক",
      hero: "নিশ্চিত",
      heroColor: "#F5A623",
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
 {id:'prangon',name:'Prangon Type-Card',description:'Deep plum #1B0418, pink #FF5FA2, yellow #FFC400 payoff, HUD ০১/০৭, type-card stack.',layout:'full',transition:'slide',subtitle:{small:'আগেরটা শেষ, এবার',hero:'কেমিস্ট্রি',heroColor:'#FFC400',gradient:false,scrimOpacity:0.5,size:72,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.55,font:'Anek Bangla ExtraBold / Hind Siliguri Bold',gradientCss:'plum #1B0418 + pink #FF5FA2 + yellow #FFC400 + green #2EE66B',screenChange:'type-card slide-left 0.35s, HUD fixed',animation:'spring pop 0.85→1.03→1, giant number punch, count-up',sfx:'pop/whoosh/ding entrance+correct, 16-18dB below voice'},
 {id:'prangon-hud',name:'Prangon HUD Motion',description:'Gemini Prangon HUD: navy #0D0A22, gold #F5B301, mint #2DD4BF, coral #F43F5E, HUD y86-144, bottom 380px safe, right reserve 115px, hollow numbers, dashed diagram, trap strip, progressive reveal 1-2s, 3-layer CTA.',layout:'full',transition:'zoom-blur',subtitle:{small:'দাগানো ০/১০০',hero:'100',heroColor:'#F5B301',gradient:true,scrimOpacity:0.5,size:64,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.6,font:'Hind Siliguri Bold',gradientCss:'navy #0D0A22 gold #F5B301 mint #2DD4BF coral #F43F5E',screenChange:'scene cut zoom-blur, card stagger',animation:'spring pop, Ken Burns tilt, counter increment',sfx:'whoosh/pop/impact/riser beat'},
 {id:'medtok',name:'MedTok Banner',description:'White top banner 20-24%, red payoff line, yellow-glow phrase caption.',layout:'full',transition:'hard-cut',subtitle:{small:'গাইডলাইন',hero:'সফলতা',heroColor:'#FFD400',gradient:false,scrimOpacity:0.3,size:64,entrance:'pop',sfx:false},musicVolume:0.25,sfxVolume:0,font:'Hind Siliguri Bold',gradientCss:'white banner, red payoff, yellow glow caption',screenChange:'continuous take, no cut',animation:'caption phrase pop 88-92% height',sfx:'none, emotional bed 8-10dB below'},
 {id:'beyond-comfort',name:'Beyond Your Comfort',description:'Square banner / 9:16 black inset, purple-yellow highlight, motivational bed.',layout:'full',transition:'hard-cut',subtitle:{small:'আজই শুরু',hero:'কমফোর্ট জোন',heroColor:'#FFD400',gradient:false,scrimOpacity:0.4,size:64,entrance:'pop',sfx:false},musicVolume:0.25,sfxVolume:0,font:'Hind Siliguri Bold',gradientCss:'white banner purple/yellow highlight',screenChange:'inset clip + big text top/bottom',animation:'phrase caption + B-roll',sfx:'none, music 10-12dB below'},
 {id:'breaking-reals',name:'Breaking Reals',description:'Top 2-line white banner bold black, question hook, soft pad.',layout:'full',transition:'hard-cut',subtitle:{small:'প্রশ্ন',hero:'উত্তর',heroColor:'#FFD400',gradient:false,scrimOpacity:0.3,size:56,entrance:'fade',sfx:false},musicVolume:0.25,sfxVolume:0,font:'Hind Siliguri Bold',gradientCss:'white/black banner yellow variant',screenChange:'continuous lecture',animation:'none',sfx:'none, soft pad 8dB below'},
 {id:'track-education',name:'Track Education Hook',description:'Frame-1 pill, tier count-up, donut recap, pop/tick per element.',layout:'full',transition:'slide',subtitle:{small:'মাস্ট প্রশ্ন',hero:'টায়ার ১',heroColor:'#F5A623',gradient:false,scrimOpacity:0.45,size:64,entrance:'pop',sfx:true},musicVolume:0.25,sfxVolume:0.6,font:'Hind Siliguri Bold',gradientCss:'navy orbit, red/yellow/green tiers',screenChange:'tier list, year bars, donut',animation:'count-up, chips orbit',sfx:'pop/whoosh/tick, no silence gap'},
 {id:'ratul',name:'Ratul Stat-Hook',description:'Dark navy, yellow keyword, red pill, tilted PDF card, comment funnel.',layout:'full',transition:'zoom-blur',subtitle:{small:'সাজেশন',hero:'রক্ত ও সঞ্চালন',heroColor:'#FFD400',gradient:false,scrimOpacity:0.45,size:64,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.55,font:'Hind Siliguri Bold',gradientCss:'dark navy, yellow + red pill',screenChange:'tilted PDF card pop',animation:'stat pop',sfx:'pop card ding stat'},
 {id:'battles',name:'Battles Info',description:'Yellow topic pill, white+yellow title, red hook number, info cards.',layout:'full',transition:'slide',subtitle:{small:'মাস্ট-নো লাইন',hero:'Idioms',heroColor:'#FFD400',gradient:false,scrimOpacity:0.45,size:64,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.55,font:'Hind Siliguri Bold',gradientCss:'rich gradient, yellow pill red hook',screenChange:'info card stack, timer MCQ',animation:'card stagger',sfx:'tick list ding answer'},
 {id:'udvash-vs',name:'Udvash VS Table',description:'Smartboard vs-table live fill, tick/cross, board never vanishes.',layout:'smartboard',transition:'hard-cut',subtitle:{small:'ডেঙ্গু',hero:'ম্যালেরিয়া',heroColor:'#FF8A50',gradient:false,scrimOpacity:0.35,size:56,entrance:'fade',sfx:true},musicVolume:0,sfxVolume:0.5,font:'Hind Siliguri Bold',gradientCss:'clean classroom',screenChange:'table row fill',animation:'tick/cross annotation',sfx:'tick row ding verdict'},
 {id:'product-demo',name:'Product Demo Explainer',description:'Studio talking head → hands closeup proof → screen recording → comparison table → warning → CTA. Digitonics 9eSIM ref 2026-12-30.',layout:'full',transition:'slide',subtitle:{small:'নিজে দেখে নাও',hero:'প্রমাণসহ',heroColor:'#00AAFF',gradient:true,scrimOpacity:0.42,size:56,entrance:'pop',sfx:true},musicVolume:0.2,sfxVolume:0.5,font:'Hind Siliguri Bold',gradientCss:'white→sky #BAE6FD, blue accent, logo corner',screenChange:'talking→closeup→screen→table→warning→CTA hard/slide cut',animation:'product hold-up, screen zoom, table row tick',sfx:'click tap, swipe scene, ding number/result'},
 {id:'karaoke',name:'Karaoke',description:'Hind Siliguri Bold white, spoken word glyphs colour-fill purple #793CD5 at exact onset, done words stay purple, no box/pill. Bottom safe zone, face clear.',layout:'full',transition:'hard-cut',subtitle:{small:'কথা অনুযায়ী',hero:'প্রতিটি শব্দ',heroColor:'#793CD5',gradient:false,scrimOpacity:0.5,size:56,entrance:'karaoke',sfx:false},musicVolume:0,sfxVolume:0.55,font:'Hind Siliguri Bold',gradientCss:'none, purple #793CD5 spoken-word colour-fill (glyphs only, no box)',screenChange:'speaker centred, no layout change',animation:'karaoke colour-fill exact onset',sfx:'whoosh/thud keyword only, no music bed'},
];
export const PRESETS: Preset[] = [...BASE_PRESETS.map(p=>({...p,...(META[p.id]||{font:'Hind Siliguri Bold',gradientCss:'',screenChange:'',animation:p.subtitle.entrance,sfx:p.subtitle.sfx?'pop':'none'})})),...MORE];

/** Preset applied to a brand-new project when none is chosen. */
export const DEFAULT_PRESET: Preset = PRESETS[0];

/**
 * Legacy preset ids that resolve to a canonical id instead of silently
 * falling back to motivational (pipeline/editor-link hand-off used
 * "karaoke-locked"; the old caption style was "karaoke-purple").
 */
const PRESET_ALIASES: Record<string, string> = {
  "karaoke-locked": "karaoke",
  "karaoke-purple": "karaoke",
};

/** Look up a preset by id, falling back to {@link DEFAULT_PRESET}. */
export function getPreset(id: string): Preset {
  const canonical = PRESET_ALIASES[id] ?? id;
  return PRESETS.find((preset) => preset.id === canonical) ?? DEFAULT_PRESET;
}
