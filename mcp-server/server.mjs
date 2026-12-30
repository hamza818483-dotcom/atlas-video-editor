#!/usr/bin/env node
// ATLAS Video Editor MCP server (stdio, zero dependencies, no secrets).
// Projects are JSON files under ATLAS_EDITOR_PROJECTS or ./projects.
// Muse edits project JSON here, then opens the returned editor URL
// (#project=<base64url>) in the browser to preview/export.
// Skills come from ./skills.json (regenerate: node generate-skills.mjs,
// scans ~/workspace/custom-skills/*/SKILL.md). Systems mirror the editor
// presets in src/presets/presets.ts; stock mirrors src/components/StockPanel.tsx
// plus a Medical category. Fine tools store exact values on the project/clip
// JSON (transform, keyframes, colorGrade, ...) and mirror onto the editor's
// known fields (subtitle.scrimOpacity, subtitle.entrance, volumes) where one
// exists, so the current editor honours them on load.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(process.env.ATLAS_EDITOR_PROJECTS || path.join(here, 'projects'));
const BASE = process.env.ATLAS_EDITOR_URL || 'https://atlas-video-editor.pages.dev/';
fs.mkdirSync(DIR, { recursive: true });

// ---------- project helpers ----------
const slug = (s) => String(s || 'atlas-project').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'atlas-project';
const fileFor = (name) => {
  const f = path.join(DIR, slug(name) + '.json');
  if (!f.startsWith(DIR)) throw new Error('Invalid project name');
  return f;
};
const defaults = (name) => ({
  name, clips: [],
  subtitle: { small: '', hero: '', heroColor: '#F05623', gradient: false, scrimOpacity: 0.42, size: 1, entrance: 'fade-blur-drift', sfx: true },
  preset: 'teaching', layout: 'full', transition: 'light-leak', musicVolume: 20, sfxVolume: 60,
});
const read = (name) => {
  const f = fileFor(name);
  if (!fs.existsSync(f)) throw new Error('Project not found: ' + name);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
};
const write = (p) => { fs.writeFileSync(fileFor(p.name), JSON.stringify(p, null, 2)); return p; };
const urlFor = (p, extra = '') =>
  BASE.replace(/#.*$/, '') + '#project=' + Buffer.from(JSON.stringify(p)).toString('base64url') + extra;
const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clip = (o, track) => ({
  id: newId(), track, title: o.title || track,
  start: Number(o.start ?? 0), duration: Number(o.duration ?? 4),
  color: o.color || (track === 'audio' ? '#2563eb' : track === 'text' ? '#ea580c' : '#16a34a'),
  ...(o.src ? { src: o.src } : {}), ...(o.text ? { text: o.text } : {}),
  ...(o.hero ? { hero: o.hero } : {}),
});
const projectOf = (a) => read(a.name || a.project || (() => { throw new Error('name (project) required'); })());
const save = (p, extra, urlExtra) => { write(p); return { ...extra, url: urlFor(p, urlExtra) }; };

// ---------- validation helpers (fine tools are exact: bad values throw) ----------
function num(v, field, min = -Infinity, max = Infinity) {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`${field} must be a number, got ${JSON.stringify(v)}`);
  if (n < min || n > max) throw new Error(`${field} must be ${min}..${max}, got ${n}`);
  return n;
}
// Pick present numeric fields from args, validating each against [min,max].
function pickNums(a, spec) {
  const out = {};
  for (const [field, [min, max]] of Object.entries(spec)) {
    if (a[field] !== undefined) out[field] = num(a[field], field, min, max);
  }
  return out;
}
function findClip(p, a, { required = true } = {}) {
  const id = a.clipId || a.id;
  let c = null;
  if (id) c = p.clips.find((x) => x.id === id);
  else if (a.clipTitle || a.title) c = p.clips.find((x) => x.title === (a.clipTitle || a.title));
  else if (a.clipIndex !== undefined) c = p.clips[num(a.clipIndex, 'clipIndex', 0, 1e6)];
  if (!c && required) {
    throw new Error('Clip not found (pass clipId, clipTitle or clipIndex). Clips: ' +
      (p.clips.map((x) => `${x.id}:${x.title}`).join(', ') || 'none'));
  }
  return c;
}
const clipRef = {
  clipId: { type: 'string', description: 'Clip id (preferred)' },
  clipTitle: { type: 'string', description: 'Exact clip title, if id unknown' },
  clipIndex: { type: 'integer', minimum: 0, description: 'Zero-based clip index, if id unknown' },
};
const nameProp = { name: { type: 'string', description: 'Project name' } };
const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const N = (description, minimum, maximum) => ({ type: 'number', description, ...(minimum !== undefined ? { minimum } : {}), ...(maximum !== undefined ? { maximum } : {}) });
const STR = (description, extra = {}) => ({ type: 'string', description, ...extra });

// ---------- skills (generated JSON; src/lib/skillsData.ts does not exist) ----------
let skillsCache = null;
function loadSkills() {
  if (skillsCache) return skillsCache;
  const file = process.env.ATLAS_SKILLS_JSON || path.join(here, 'skills.json');
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    skillsCache = Array.isArray(data) ? data : (data.skills || []);
  } catch {
    skillsCache = [];
  }
  return skillsCache;
}
const norm = (s) => String(s || '').toLowerCase().replace(/[_-]+/g, ' ').trim();
function findSkill(query) {
  const skills = loadSkills();
  const q = norm(query);
  if (!q) throw new Error('skill required (id, name or title; see list_skills/search_skills)');
  const exact = skills.find((s) => norm(s.id) === q || norm(s.name) === q || norm(s.title) === q);
  if (exact) return exact;
  const partial = skills.filter((s) =>
    norm(s.id).includes(q) || norm(s.name).includes(q) || norm(s.title).includes(q));
  if (partial.length === 1) return partial[0];
  if (partial.length > 1) {
    throw new Error(`Ambiguous skill "${query}": ` +
      partial.slice(0, 8).map((s) => s.id).join(', ') + ' — pass an exact id');
  }
  throw new Error(`Skill not found: ${query} (${skills.length} skills; try search_skills)`);
}
function scoreText(query, fields) { // fields: [text, weight][]
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  let score = 0; const matched = [];
  for (const t of tokens) {
    let hit = false;
    for (const [text, w] of fields) {
      const hay = norm(text);
      if (hay === t) { score += w * 3; hit = true; }
      else if (hay.split(/\s+/).includes(t)) { score += w * 2; hit = true; }
      else if (hay.includes(t)) { score += w; hit = true; }
    }
    if (hit) matched.push(t);
  }
  return { score, matched };
}

// ---------- systems (mirror src/presets/presets.ts; volumes 0-100 here) ----------
// subtitle.size in presets.ts is a px size; the editor stores a multiplier
// (SubtitlePanel: sizePercent = size*100, preview clamps 0.5..1.8), so
// apply_system stores size/50 and keeps the px value as sizePx.
const SYSTEMS = [
  { id: 'motivational', name: 'Motivational', description: 'Centred speaker with a bold hero word and gold accent for daily motivation Shorts.', layout: 'speaker-centered', transition: 'zoom-punch', musicVolume: 35, sfxVolume: 60, subtitle: { small: 'আজই শুরু করো', hero: 'সফলতা', heroColor: '#D4A017', gradient: true, scrimOpacity: 0.45, sizePx: 56, entrance: 'pop', sfx: true } },
  { id: 'teaching', name: 'Teaching', description: 'Smartboard lesson layout with clean, readable subtitles that never cover the board.', layout: 'smartboard', transition: 'crossfade', musicVolume: 12, sfxVolume: 30, subtitle: { small: 'মনোযোগ দিয়ে দেখো', hero: 'মূল ধারণা', heroColor: '#793CD5', gradient: false, scrimOpacity: 0.35, sizePx: 42, entrance: 'slide-up', sfx: false } },
  { id: 'hero-stock', name: 'Hero + Stock', description: 'Speaker hero shot paired with speech-matched stock footage and a purple spoken-word highlight.', layout: 'hero-stock-split', transition: 'slide', musicVolume: 25, sfxVolume: 50, subtitle: { small: 'প্রতিদিনের অনুশীলন', hero: 'ধারাবাহিকতা', heroColor: '#793CD5', gradient: true, scrimOpacity: 0.5, sizePx: 50, entrance: 'word-pop', sfx: true } },
  { id: 'cutmaster', name: 'Cutmaster', description: 'Fast full-bleed cuts with hard transitions and oversized deep-red hero text for punchy reels. Approved ATLAS CutMaster style: cream-dark card, gold border, two-tier gradient keyword subtitles.', layout: 'full-bleed-cuts', transition: 'hard-cut', musicVolume: 40, sfxVolume: 80, subtitle: { small: 'মাত্র ২ মার্ক', hero: 'নিশ্চিত', heroColor: '#C81E1E', gradient: false, scrimOpacity: 0.55, sizePx: 64, entrance: 'pop', sfx: true } },
  { id: 'faceless', name: 'Faceless', description: 'Full-screen stock footage with voiceover and large centred subtitles, no speaker on camera.', layout: 'stock-fullscreen', transition: 'dissolve', musicVolume: 30, sfxVolume: 40, subtitle: { small: 'জানো কি?', hero: 'অবাক তথ্য', heroColor: '#0F766E', gradient: true, scrimOpacity: 0.6, sizePx: 52, entrance: 'fade', sfx: false } },
];
const SYSTEM_RULES = [
  'Subtitle always bottom, halka black scrim behind font area, never over face',
  'Motivational / Teaching are separate presets',
  'No template lock without user permission',
];

// ---------- stock (mirror StockPanel.tsx + Medical; keywords incl. Bangla) ----------
const STOCK = [
  { id: 'chem-flask', title: 'Lab Flask Bubbling', category: 'Chemistry', duration: '0:12', licence: 'Free licence', tags: ['lab', 'flask', 'reaction', 'liquid'], keywords: ['chemistry', 'rasayon', 'রসায়ন', 'বিক্রিয়া', 'experiment', 'acid', 'solution'] },
  { id: 'chem-molecule', title: 'Molecule Structure Rotate', category: 'Chemistry', duration: '0:10', licence: 'Free licence', tags: ['molecule', 'atom', 'bond', 'organic'], keywords: ['chemistry', 'অণু', 'পরমাণু', 'structure', 'compound'] },
  { id: 'chem-beaker', title: 'Beaker Colour Change', category: 'Chemistry', duration: '0:08', licence: 'Free licence', tags: ['beaker', 'titration', 'indicator', 'colour'], keywords: ['chemistry', 'টাইট্রেশন', 'ph', 'acid', 'base'] },
  { id: 'chem-periodic', title: 'Periodic Table Wall', category: 'Chemistry', duration: '0:09', licence: 'Free licence', tags: ['periodic', 'element', 'table', 'classroom'], keywords: ['chemistry', 'পর্যায়', 'সারণি', 'মৌল'] },
  { id: 'bio-dna', title: 'DNA Helix Animation', category: 'Biology', duration: '0:14', licence: 'Free licence', tags: ['dna', 'gene', 'helix', 'genetics'], keywords: ['biology', 'জীববিজ্ঞান', 'বংশগতি', 'chromosome', 'rna'] },
  { id: 'bio-cell', title: 'Cell Under Microscope', category: 'Biology', duration: '0:11', licence: 'Free licence', tags: ['cell', 'microscope', 'nucleus', 'lab'], keywords: ['biology', 'কোষ', 'অণুবীক্ষণ', 'mitochondria', 'organelle'] },
  { id: 'bio-heart', title: 'Heart Beat Close-Up', category: 'Biology', duration: '0:10', licence: 'Free licence', tags: ['heart', 'pulse', 'circulation', 'body'], keywords: ['biology', 'medical', 'হৃদপিণ্ড', 'রক্ত', 'blood', 'cardiac'] },
  { id: 'bio-leaf', title: 'Leaf Photosynthesis Light', category: 'Biology', duration: '0:13', licence: 'Free licence', tags: ['leaf', 'photosynthesis', 'plant', 'sunlight'], keywords: ['biology', 'সালোকসংশ্লেষণ', 'পাতা', 'উদ্ভিদ', 'chlorophyll'] },
  { id: 'phy-pendulum', title: 'Pendulum Motion Slow', category: 'Physics', duration: '0:09', licence: 'Free licence', tags: ['pendulum', 'motion', 'gravity', 'oscillation'], keywords: ['physics', 'পদার্থ', 'দোলক', 'গতি', 'মাধ্যাকর্ষণ'] },
  { id: 'phy-circuit', title: 'Electric Circuit Spark', category: 'Physics', duration: '0:08', licence: 'Free licence', tags: ['circuit', 'electric', 'current', 'voltage'], keywords: ['physics', 'বিদ্যুৎ', 'তড়িৎ', 'বর্তনী', 'resistance'] },
  { id: 'phy-prism', title: 'Prism Light Spectrum', category: 'Physics', duration: '0:11', licence: 'Free licence', tags: ['prism', 'light', 'optics', 'spectrum'], keywords: ['physics', 'আলো', 'প্রিজম', 'বর্ণালি', 'refraction'] },
  { id: 'phy-orbit', title: 'Planet Orbit Gravity', category: 'Physics', duration: '0:15', licence: 'Free licence', tags: ['orbit', 'planet', 'gravity', 'space'], keywords: ['physics', 'গ্রহ', 'মহাকাশ', 'কক্ষপথ'] },
  { id: 'study-desk', title: 'Study Desk Notes', category: 'Study', duration: '0:12', licence: 'Free licence', tags: ['desk', 'notes', 'book', 'writing'], keywords: ['study', 'পড়াশোনা', 'নোট', 'বই', 'hsc', 'admission'] },
  { id: 'study-library', title: 'Library Bookshelf Pan', category: 'Study', duration: '0:10', licence: 'Free licence', tags: ['library', 'books', 'shelf', 'reading'], keywords: ['study', 'লাইব্রেরি', 'বই', 'reading'] },
  { id: 'study-late', title: 'Late Night Revision', category: 'Study', duration: '0:13', licence: 'Free licence', tags: ['night', 'lamp', 'revision', 'exam'], keywords: ['study', 'রাত', 'পরীক্ষা', 'রিভিশন', 'mat', 'medical admission'] },
  { id: 'study-whiteboard', title: 'Whiteboard Formula Writing', category: 'Study', duration: '0:09', licence: 'Free licence', tags: ['whiteboard', 'formula', 'teacher', 'class'], keywords: ['study', 'teaching', 'সূত্র', 'ক্লাস', 'smartboard'] },
  { id: 'mot-sunrise', title: 'Sunrise Over Campus', category: 'Motivation', duration: '0:14', licence: 'Free licence', tags: ['sunrise', 'campus', 'morning', 'hope'], keywords: ['motivation', 'সূর্যোদয়', 'সকাল', 'আশা', 'inspiration'] },
  { id: 'mot-run', title: 'Morning Run Focus', category: 'Motivation', duration: '0:10', licence: 'Free licence', tags: ['run', 'discipline', 'morning', 'focus'], keywords: ['motivation', 'শৃঙ্খলা', 'মনোযোগ', 'habit'] },
  { id: 'mot-summit', title: 'Mountain Summit Reach', category: 'Motivation', duration: '0:12', licence: 'Free licence', tags: ['mountain', 'summit', 'goal', 'success'], keywords: ['motivation', 'লক্ষ্য', 'সফলতা', 'পাহাড়', 'achievement'] },
  { id: 'mot-graduate', title: 'Graduation Cap Throw', category: 'Motivation', duration: '0:11', licence: 'Free licence', tags: ['graduation', 'success', 'cap', 'celebration'], keywords: ['motivation', 'সফলতা', 'chance', 'medical chance', 'result'] },
  { id: 'med-stethoscope', title: 'Stethoscope On Medical Books', category: 'Medical', duration: '0:10', licence: 'Free licence', tags: ['stethoscope', 'doctor', 'medical', 'books'], keywords: ['medical', 'ডাক্তার', 'চিকিৎসা', 'mbbs', 'white coat', 'admission'] },
  { id: 'med-hospital', title: 'Hospital Corridor Tracking', category: 'Medical', duration: '0:12', licence: 'Free licence', tags: ['hospital', 'corridor', 'doctor', 'patient'], keywords: ['medical', 'হাসপাতাল', 'রোগী', 'ward', 'clinic'] },
  { id: 'med-anatomy', title: 'Anatomy Textbook Top View', category: 'Medical', duration: '0:11', licence: 'Free licence', tags: ['anatomy', 'textbook', 'medical', 'study'], keywords: ['medical', 'অ্যানাটমি', 'শারীরস্থান', 'skeleton', 'organ'] },
  { id: 'med-sunrise', title: 'Hospital Sunrise Silhouette', category: 'Medical', duration: '0:13', licence: 'Free licence', tags: ['hospital', 'sunrise', 'silhouette', 'hope'], keywords: ['medical', 'motivation', 'হাসপাতাল', 'সূর্যোদয়', 'dream', 'dmc'] },
];
const STOCK_CATEGORIES = ['Chemistry', 'Biology', 'Physics', 'Study', 'Motivation', 'Medical'];
const CATEGORY_ALIASES = {
  chem: 'Chemistry', chemistry: 'Chemistry', 'রসায়ন': 'Chemistry',
  bio: 'Biology', biology: 'Biology', 'জীববিজ্ঞান': 'Biology',
  phy: 'Physics', physics: 'Physics', 'পদার্থ': 'Physics',
  study: 'Study', exam: 'Study', 'পড়াশোনা': 'Study',
  motivation: 'Motivation', motivational: 'Motivation',
  medical: 'Medical', medicine: 'Medical', doctor: 'Medical', 'চিকিৎসা': 'Medical',
};

// Transition duration ranges mirror TransitionsPanel.tsx.
const TRANSITION_RANGES = {
  'hard-cut': [0, 0], 'light-leak': [0.2, 1.5], 'white-flash': [0.1, 0.8],
  'blur-whip': [0.15, 1], 'punch-zoom': [0.15, 1], fade: [0.2, 1.5],
};
const ENTRANCES = ['fade-blur-drift', 'pop', 'word-stagger', 'none',
  'slide-up', 'word-pop', 'fade']; // first 4: SubtitlePanel/subtitleAnim; rest: presets.ts

const tools = {
  // ----- original project tools -----
  create_project: {
    description: 'Create ATLAS editor project JSON',
    inputSchema: S({ ...nameProp, preset: STR('Preset id'), layout: STR('Layout id') }, ['name']),
    run: (a) => { const p = { ...defaults(a.name), preset: a.preset || 'teaching', layout: a.layout || 'full' }; return save(p, { project: p }); },
  },
  list_projects: {
    description: 'List saved editor projects',
    inputSchema: S({}),
    run: () => fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')),
  },
  get_project: {
    description: 'Read project JSON + editor URL',
    inputSchema: S({ ...nameProp }, ['name']),
    run: (a) => { const p = projectOf(a); return { project: p, url: urlFor(p) }; },
  },
  add_clip: {
    description: 'Add clip to timeline',
    inputSchema: S({ ...nameProp, title: STR('Clip title'), track: STR('Track', { enum: ['video', 'audio', 'text', 'stock', 'graphic'] }), start: N('Start sec', 0), duration: N('Duration sec', 0), src: STR('Source URL/path') }, ['name', 'title']),
    run: (a) => { const p = projectOf(a); const c = clip(a, a.track || 'stock'); p.clips.push(c); return save(p, { clip: c }); },
  },
  add_subtitle: {
    description: 'Set bottom subtitle (small white + orange hero) and add text clip',
    inputSchema: S({ ...nameProp, small: STR('Small line'), hero: STR('Hero keyword'), start: N('Start sec', 0), duration: N('Duration sec', 0) }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      p.subtitle = { ...p.subtitle, small: a.small ?? p.subtitle.small, hero: a.hero ?? p.subtitle.hero };
      const c = clip({ title: 'Subtitle bottom', start: a.start, duration: a.duration, text: a.small, hero: a.hero }, 'text');
      p.clips.push(c); return save(p, { subtitle: p.subtitle, clip: c });
    },
  },
  add_stock: {
    description: 'Add stock/B-roll clip',
    inputSchema: S({ ...nameProp, title: STR('Stock title'), src: STR('Source URL/path'), start: N('Start sec', 0), duration: N('Duration sec', 0) }, ['name', 'title']),
    run: (a) => { const p = projectOf(a); const c = clip(a, 'stock'); p.clips.push(c); return save(p, { clip: c }); },
  },
  set_layout: {
    description: 'Set layout: full, mobile-tab, left-square-right-panel, cream-cards',
    inputSchema: S({ ...nameProp, layout: STR('Layout id') }, ['name', 'layout']),
    run: (a) => { const p = projectOf(a); p.layout = a.layout; return save(p, { layout: p.layout }); },
  },
  set_preset: {
    description: 'Set preset (teaching/motivational/cutmaster/hero-stock/faceless)',
    inputSchema: S({ ...nameProp, preset: STR('Preset id') }, ['name', 'preset']),
    run: (a) => { const p = projectOf(a); p.preset = a.preset; return save(p, { preset: p.preset }); },
  },
  set_transition: {
    description: 'Set transition',
    inputSchema: S({ ...nameProp, transition: STR('Transition id') }, ['name', 'transition']),
    run: (a) => { const p = projectOf(a); p.transition = a.transition; return save(p, { transition: p.transition }); },
  },
  export_project: {
    description: 'Export project JSON + browser editor URL (open URL, Export panel for WebM/MP4 command)',
    inputSchema: S({ ...nameProp }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      return { project: p, url: urlFor(p, '&tab=Export'), note: 'Open url in browser; export panel gives WebM preview download + ffmpeg MP4 command. MCP does not render video server-side.' };
    },
  },

  // ----- skills & systems -----
  list_skills: {
    description: 'List ATLAS/custom skills from mcp-server/skills.json (id, name, title, description). Paginated.',
    inputSchema: S({ limit: N('Max skills to return (default 50)', 1, 1000), offset: N('Skip first N (default 0)', 0) }),
    run: (a) => {
      const skills = loadSkills();
      const offset = a.offset !== undefined ? num(a.offset, 'offset', 0) : 0;
      const limit = a.limit !== undefined ? num(a.limit, 'limit', 1, 1000) : 50;
      return { total: skills.length, offset, count: Math.min(limit, Math.max(0, skills.length - offset)), skills: skills.slice(offset, offset + limit) };
    },
  },
  search_skills: {
    description: 'Search skills by keyword across id/name/title/description, best match first',
    inputSchema: S({ query: STR('Search words'), limit: N('Max results (default 20)', 1, 200) }, ['query']),
    run: (a) => {
      const limit = a.limit !== undefined ? num(a.limit, 'limit', 1, 200) : 20;
      const results = loadSkills()
        .map((s) => ({ ...s, ...scoreText(a.query, [[s.id, 5], [s.name, 5], [s.title, 4], [s.description, 1]]) }))
        .filter((s) => s.score > 0)
        .sort((x, y) => y.score - x.score)
        .slice(0, limit);
      return { query: a.query, count: results.length, skills: results };
    },
  },
  apply_skill: {
    description: 'Apply a skill to a project: records it in project.skills and adds a graphic clip marker (idempotent)',
    inputSchema: S({ ...nameProp, skill: STR('Skill id, name or title (exact id preferred)'), start: N('Marker clip start sec', 0), duration: N('Marker clip duration sec', 0) }, ['name', 'skill']),
    run: (a) => {
      const p = projectOf(a);
      const skill = findSkill(a.skill || a.skillId || a.id);
      p.skills = Array.isArray(p.skills) ? p.skills : [];
      const alreadyApplied = p.skills.includes(skill.id);
      let marker = null;
      if (!alreadyApplied) {
        p.skills.push(skill.id);
        marker = clip({ title: `Skill: ${skill.title}`, start: a.start ?? 0, duration: a.duration ?? 4 }, 'graphic');
        marker.skillId = skill.id;
        p.clips.push(marker);
      }
      return save(p, { skill, alreadyApplied, skills: p.skills, clip: marker, project: p });
    },
  },
  list_systems: {
    description: 'List ATLAS editor systems/presets (motivational, teaching, hero-stock, cutmaster, faceless) with layout, transition, subtitle and volumes',
    inputSchema: S({}),
    run: () => ({ count: SYSTEMS.length, rules: SYSTEM_RULES, systems: SYSTEMS }),
  },
  apply_system: {
    description: 'Apply an ATLAS system to a project: sets preset, layout, transition, subtitle style (keeps existing small/hero text) and volumes',
    inputSchema: S({ ...nameProp, system: STR('System id', { enum: SYSTEMS.map((s) => s.id) }) }, ['name', 'system']),
    run: (a) => {
      const p = projectOf(a);
      const system = SYSTEMS.find((s) => s.id === norm(a.system || a.systemId || a.id).replace(/\s+/g, '-'));
      if (!system) throw new Error(`Unknown system "${a.system}". Systems: ${SYSTEMS.map((s) => s.id).join(', ')}`);
      const { sizePx, small, hero, ...style } = system.subtitle;
      p.preset = system.id; p.system = system.id;
      p.layout = system.layout; p.transition = system.transition;
      p.musicVolume = system.musicVolume; p.sfxVolume = system.sfxVolume;
      p.subtitle = {
        ...p.subtitle, ...style, size: sizePx / 50,
        small: p.subtitle?.small || small, hero: p.subtitle?.hero || hero,
      };
      return save(p, { system, rules: SYSTEM_RULES, project: p });
    },
  },

  // ----- stock search -----
  search_stock: {
    description: 'Search stock/B-roll catalog by topic across Chemistry/Biology/Physics/Study/Motivation/Medical categories, tags and keywords (Bangla topic words work). Returns ranked clips with add_stock-ready titles.',
    inputSchema: S({
      topic: STR('Topic or keywords, e.g. "DNA cell", "heart", "রসায়ন", "medical admission"'),
      category: STR('Optional category filter', { enum: STOCK_CATEGORIES }),
      limit: N('Max results (default 8)', 1, 24),
    }, ['topic']),
    run: (a) => {
      const limit = a.limit !== undefined ? num(a.limit, 'limit', 1, 24) : 8;
      const category = a.category
        ? (CATEGORY_ALIASES[norm(a.category)] || STOCK_CATEGORIES.find((c) => norm(c) === norm(a.category)))
        : null;
      if (a.category && !category) throw new Error(`Unknown category "${a.category}". Categories: ${STOCK_CATEGORIES.join(', ')}`);
      const topicCategory = CATEGORY_ALIASES[norm(a.topic)];
      const results = STOCK
        .filter((s) => !category || s.category === category)
        .map((s) => {
          const { score, matched } = scoreText(a.topic, [
            [s.title, 4], [s.category, 5], [s.tags.join(' '), 3], [s.keywords.join(' '), 2],
          ]);
          const bonus = topicCategory && s.category === topicCategory ? 10 : 0;
          return { ...s, score: score + bonus, matchedTerms: matched };
        })
        .filter((s) => s.score > 0)
        .sort((x, y) => y.score - x.score)
        .slice(0, limit)
        .map((s) => ({ ...s, addStock: { title: s.title } }));
      return {
        topic: a.topic, category: category || topicCategory || 'All',
        categories: STOCK_CATEGORIES, count: results.length, results,
        ...(results.length ? {} : { note: 'No stock matched; try a category name or a tag like dna, flask, exam, hospital.' }),
      };
    },
  },

  // ----- fine tools -----
  set_clip_transform: {
    description: 'Set exact clip transform: x/y px offset, scale multiplier (1=100%), scaleX/scaleY, rotation deg, opacity 0-1, anchorX/anchorY 0-1, width/height px. Percent aliases: scalePercent, opacityPercent.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      x: N('X offset px'), y: N('Y offset px'),
      scale: N('Scale multiplier, 1 = 100%', 0.01, 10), scalePercent: N('Scale % (alias)', 1, 1000),
      scaleX: N('Horizontal scale multiplier', 0.01, 10), scaleY: N('Vertical scale multiplier', 0.01, 10),
      rotation: N('Rotation degrees', -360, 360),
      opacity: N('Opacity 0-1', 0, 1), opacityPercent: N('Opacity % (alias)', 0, 100),
      anchorX: N('Anchor X 0-1', 0, 1), anchorY: N('Anchor Y 0-1', 0, 1),
      width: N('Width px', 1), height: N('Height px', 1),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a); const c = findClip(p, a);
      const t = pickNums(a, { x: [-1e5, 1e5], y: [-1e5, 1e5], scale: [0.01, 10], scaleX: [0.01, 10], scaleY: [0.01, 10], rotation: [-360, 360], opacity: [0, 1], anchorX: [0, 1], anchorY: [0, 1], width: [1, 1e5], height: [1, 1e5] });
      if (a.scalePercent !== undefined) t.scale = num(a.scalePercent, 'scalePercent', 1, 1000) / 100;
      if (a.opacityPercent !== undefined) t.opacity = num(a.opacityPercent, 'opacityPercent', 0, 100) / 100;
      if (!Object.keys(t).length) throw new Error('Nothing to set: pass x, y, scale, rotation, opacity, ...');
      c.transform = { ...(c.transform || {}), ...t };
      return save(p, { clip: c, transform: c.transform });
    },
  },
  set_text_exact: {
    description: 'Set text verbatim (no trimming/normalising): clip text/hero and/or subtitle small/hero, plus exact style (fontFamily, fontSize px, color, heroColor, gradient, position bottom|lower-third|center, align, fontWeight, lineHeight, letterSpacing, size multiplier).',
    inputSchema: S({
      ...nameProp, ...clipRef,
      text: STR('Exact clip text (verbatim)'), hero: STR('Exact hero text (verbatim)'),
      small: STR('Exact subtitle small line (verbatim)'), subtitleHero: STR('Exact subtitle hero (verbatim)'),
      title: STR('Exact clip title'),
      fontFamily: STR('Font family, e.g. Hind Siliguri'), fontSize: N('Font size px', 1, 500),
      size: N('Subtitle size multiplier (editor field)', 0.1, 3),
      color: STR('Text colour #RRGGBB'), heroColor: STR('Hero colour #RRGGBB'),
      gradient: { type: 'boolean', description: 'Gradient hero text on/off' },
      position: STR('Text position', { enum: ['bottom', 'lower-third', 'center'] }),
      align: STR('Alignment', { enum: ['left', 'center', 'right'] }),
      fontWeight: N('Font weight 100-900', 100, 900),
      lineHeight: N('Line height multiplier', 0.5, 3), letterSpacing: N('Letter spacing px', -20, 100),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const wantsClip = a.clipId || a.clipTitle || a.clipIndex !== undefined ||
        a.text !== undefined || a.hero !== undefined || a.title !== undefined;
      let c = null;
      if (wantsClip) {
        c = findClip(p, a);
        if (a.text !== undefined) c.text = String(a.text);
        if (a.hero !== undefined) c.hero = String(a.hero);
        if (a.title !== undefined) c.title = String(a.title);
        const style = pickNums(a, { fontSize: [1, 500], fontWeight: [100, 900], lineHeight: [0.5, 3], letterSpacing: [-20, 100] });
        for (const k of ['fontFamily', 'color', 'heroColor', 'position', 'align']) if (a[k] !== undefined) style[k] = String(a[k]);
        if (a.gradient !== undefined) style.gradient = !!a.gradient;
        if (Object.keys(style).length) c.textStyle = { ...(c.textStyle || {}), ...style };
        if (a.color !== undefined) c.color = String(a.color);
      }
      if (!wantsClip) { // style-only call: keep exact style on the project
        const style = pickNums(a, { fontSize: [1, 500], fontWeight: [100, 900], lineHeight: [0.5, 3], letterSpacing: [-20, 100] });
        for (const k of ['fontFamily', 'color', 'heroColor', 'position', 'align']) if (a[k] !== undefined) style[k] = String(a[k]);
        if (a.gradient !== undefined) style.gradient = !!a.gradient;
        if (Object.keys(style).length) p.textStyle = { ...(p.textStyle || {}), ...style };
      }
      if (a.small !== undefined) p.subtitle.small = String(a.small);
      if (a.subtitleHero !== undefined) p.subtitle.hero = String(a.subtitleHero);
      if (a.heroColor !== undefined) p.subtitle.heroColor = String(a.heroColor);
      if (a.gradient !== undefined) p.subtitle.gradient = !!a.gradient;
      if (a.size !== undefined) p.subtitle.size = num(a.size, 'size', 0.1, 3);
      return save(p, { clip: c, subtitle: p.subtitle });
    },
  },
  set_subtitle_timing: {
    description: 'Set exact subtitle timing in seconds: start, end and/or duration, offsetMs shift, per-word timings [{word,start,end}]. Also moves the subtitle text clip (or clipId clip) to match.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      start: N('Start sec', 0), end: N('End sec', 0), duration: N('Duration sec', 0.01),
      offsetMs: N('Shift start by ms (can be negative)', -60000, 60000),
      words: { type: 'array', description: 'Word timings', items: S({ word: STR('Word'), start: N('Start sec', 0), end: N('End sec', 0) }, ['word', 'start', 'end']) },
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const prev = p.subtitleTiming || {};
      let start = a.start !== undefined ? num(a.start, 'start', 0) : prev.start;
      let duration = a.duration !== undefined ? num(a.duration, 'duration', 0.01) : prev.duration;
      let end = a.end !== undefined ? num(a.end, 'end', 0) : prev.end;
      if (a.offsetMs !== undefined) {
        if (start === undefined) throw new Error('offsetMs needs a start (pass start or set timing first)');
        start = Math.max(0, start + num(a.offsetMs, 'offsetMs', -60000, 60000) / 1000);
        if (end !== undefined) end = start + (duration ?? Math.max(0.01, end - prev.start));
      }
      if (start !== undefined && end !== undefined) {
        if (end <= start) throw new Error(`end (${end}) must be after start (${start})`);
        duration = end - start;
      } else if (start !== undefined && duration !== undefined) end = start + duration;
      else if (end !== undefined && duration !== undefined) start = Math.max(0, end - duration);
      if (start === undefined && duration === undefined && !a.words) {
        throw new Error('Nothing to set: pass start, end, duration, offsetMs or words');
      }
      const words = a.words ? a.words.map((w) => {
        const ws = num(w.start, 'words[].start', 0), we = num(w.end, 'words[].end', 0);
        if (we <= ws) throw new Error(`word "${w.word}": end must be after start`);
        return { word: String(w.word), start: ws, end: we };
      }) : prev.words;
      p.subtitleTiming = { ...(start !== undefined ? { start } : {}), ...(end !== undefined ? { end } : {}), ...(duration !== undefined ? { duration } : {}), ...(words ? { words } : {}) };
      // Mirror onto the subtitle clip so the timeline shows the timing.
      let c = (a.clipId || a.clipTitle || a.clipIndex !== undefined)
        ? findClip(p, a)
        : p.clips.find((x) => x.track === 'text');
      if (c && start !== undefined) { c.start = start; if (duration !== undefined) c.duration = duration; }
      return save(p, { subtitleTiming: p.subtitleTiming, clip: c || null });
    },
  },
  set_scrim: {
    description: 'Set subtitle scrim exactly: opacity 0-0.85 (editor field subtitle.scrimOpacity; or opacityPercent), heightPercent of frame, blurPx, color. Subtitle stays bottom, never over face.',
    inputSchema: S({
      ...nameProp,
      opacity: N('Scrim opacity 0-0.85', 0, 0.85), opacityPercent: N('Scrim opacity % (alias, max 85)', 0, 85),
      heightPercent: N('Scrim height % of frame', 0, 100), blurPx: N('Scrim blur px', 0, 100),
      color: STR('Scrim colour #RRGGBB'),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const scrim = { ...(p.scrim || {}) };
      if (a.opacity !== undefined) scrim.opacity = num(a.opacity, 'opacity', 0, 0.85);
      if (a.opacityPercent !== undefined) scrim.opacity = num(a.opacityPercent, 'opacityPercent', 0, 85) / 100;
      Object.assign(scrim, pickNums(a, { heightPercent: [0, 100], blurPx: [0, 100] }));
      if (a.color !== undefined) scrim.color = String(a.color);
      if (!Object.keys(scrim).length) throw new Error('Nothing to set: pass opacity, heightPercent, blurPx or color');
      p.scrim = scrim;
      if (scrim.opacity !== undefined) p.subtitle.scrimOpacity = scrim.opacity;
      return save(p, { scrim: p.scrim, subtitle: p.subtitle });
    },
  },
  set_animation: {
    description: 'Set entrance animation exactly. target=subtitle sets subtitle.entrance (fade-blur-drift|pop|word-stagger|none|slide-up|word-pop|fade); target=clip sets clip.animation. Plus durationMs, delayMs, easing, staggerMs.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      target: STR('What to animate', { enum: ['subtitle', 'clip'] }),
      entrance: STR('Entrance kind', { enum: ENTRANCES }),
      durationMs: N('Animation duration ms', 0, 10000), delayMs: N('Delay ms', 0, 10000),
      easing: STR('Easing, e.g. ease-out, easeOutBack, cubic-bezier(...)'),
      staggerMs: N('Per-word stagger ms', 0, 2000),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const anim = pickNums(a, { durationMs: [0, 10000], delayMs: [0, 10000], staggerMs: [0, 2000] });
      if (a.entrance !== undefined) {
        if (!ENTRANCES.includes(a.entrance)) throw new Error(`entrance must be one of ${ENTRANCES.join(', ')}`);
        anim.entrance = a.entrance;
      }
      if (a.easing !== undefined) anim.easing = String(a.easing);
      if (!Object.keys(anim).length) throw new Error('Nothing to set: pass entrance, durationMs, delayMs, easing or staggerMs');
      const target = a.target || ((a.clipId || a.clipTitle || a.clipIndex !== undefined) ? 'clip' : 'subtitle');
      if (target === 'clip') {
        const c = findClip(p, a);
        c.animation = { ...(c.animation || {}), ...anim };
        return save(p, { target, clip: c, animation: c.animation });
      }
      p.subtitleAnimation = { ...(p.subtitleAnimation || {}), ...anim };
      if (anim.entrance) p.subtitle.entrance = anim.entrance;
      return save(p, { target, subtitle: p.subtitle, animation: p.subtitleAnimation });
    },
  },
  set_transition_duration: {
    description: 'Set transition duration in seconds exactly (validated against the editor range for that transition; hard-cut = 0). Optionally set transition and/or per-clip duration via clipId.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      duration: N('Transition duration sec', 0, 5),
      transition: STR('Transition id to set at the same time', { enum: Object.keys(TRANSITION_RANGES) }),
    }, ['name', 'duration']),
    run: (a) => {
      const p = projectOf(a);
      const transition = a.transition || p.transition;
      const duration = num(a.duration, 'duration', 0, 5);
      const range = TRANSITION_RANGES[transition];
      if (range && (duration < range[0] || duration > range[1])) {
        throw new Error(`${transition} duration must be ${range[0]}..${range[1]}s in the editor, got ${duration}s`);
      }
      if (a.clipId || a.clipTitle || a.clipIndex !== undefined) {
        const c = findClip(p, a);
        c.transition = transition; c.transitionDuration = duration;
        return save(p, { clip: c, transition, transitionDuration: duration });
      }
      p.transition = transition; p.transitionDuration = duration;
      return save(p, { transition: p.transition, transitionDuration: p.transitionDuration });
    },
  },
  set_audio_fine: {
    description: 'Set audio exactly: musicVolume/sfxVolume/voiceVolume 0-100, duckingDb, fadeInSec/fadeOutSec, loudnormTargetLufs, truePeakDb, musicBed id, sfx id, mute flags.',
    inputSchema: S({
      ...nameProp,
      musicVolume: N('Music volume 0-100', 0, 100), sfxVolume: N('SFX volume 0-100', 0, 100),
      voiceVolume: N('Voice volume 0-100', 0, 100),
      duckingDb: N('Music ducking under voice, dB (negative)', -60, 0),
      fadeInSec: N('Music fade-in sec', 0, 30), fadeOutSec: N('Music fade-out sec', 0, 30),
      loudnormTargetLufs: N('Loudness target LUFS (ATLAS final -12)', -70, -5),
      truePeakDb: N('True peak ceiling dBTP', -10, 0),
      musicBed: STR('Music bed id', { enum: ['music-epic', 'music-piano', 'music-upbeat', 'music-strings', 'music-lofi'] }),
      sfx: STR('SFX id', { enum: ['pop', 'whoosh', 'click'] }),
      musicMuted: { type: 'boolean' }, sfxMuted: { type: 'boolean' },
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const fine = pickNums(a, {
        voiceVolume: [0, 100], duckingDb: [-60, 0], fadeInSec: [0, 30], fadeOutSec: [0, 30],
        loudnormTargetLufs: [-70, -5], truePeakDb: [-10, 0],
      });
      if (a.musicVolume !== undefined) p.musicVolume = num(a.musicVolume, 'musicVolume', 0, 100);
      if (a.sfxVolume !== undefined) p.sfxVolume = num(a.sfxVolume, 'sfxVolume', 0, 100);
      for (const k of ['musicBed', 'sfx']) if (a[k] !== undefined) fine[k] = String(a[k]);
      for (const k of ['musicMuted', 'sfxMuted']) if (a[k] !== undefined) fine[k] = !!a[k];
      if (!Object.keys(fine).length && a.musicVolume === undefined && a.sfxVolume === undefined) {
        throw new Error('Nothing to set: pass musicVolume, sfxVolume, duckingDb, fades, loudnorm, ...');
      }
      p.audioFine = { ...(p.audioFine || {}), ...fine };
      return save(p, { musicVolume: p.musicVolume, sfxVolume: p.sfxVolume, audioFine: p.audioFine });
    },
  },
  set_color_grade: {
    description: 'Set colour grade exactly (project-wide, or per clip with clipId): brightness/contrast/saturation/temperature/tint/highlights/shadows/vibrance -100..100, warmGrade 0-100 (editor effect), exposure stops, lut name.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      brightness: N('-100..100', -100, 100), contrast: N('-100..100', -100, 100),
      saturation: N('-100..100', -100, 100), temperature: N('-100 cool .. 100 warm', -100, 100),
      tint: N('-100..100', -100, 100), highlights: N('-100..100', -100, 100),
      shadows: N('-100..100', -100, 100), vibrance: N('-100..100', -100, 100),
      warmGrade: N('Warm grade effect 0-100%', 0, 100), exposure: N('Exposure stops', -5, 5),
      lut: STR('LUT name/id'),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const grade = pickNums(a, {
        brightness: [-100, 100], contrast: [-100, 100], saturation: [-100, 100],
        temperature: [-100, 100], tint: [-100, 100], highlights: [-100, 100],
        shadows: [-100, 100], vibrance: [-100, 100], warmGrade: [0, 100], exposure: [-5, 5],
      });
      if (a.lut !== undefined) grade.lut = String(a.lut);
      if (!Object.keys(grade).length) throw new Error('Nothing to set: pass brightness, contrast, saturation, warmGrade, ...');
      if (a.clipId || a.clipTitle || a.clipIndex !== undefined) {
        const c = findClip(p, a);
        c.colorGrade = { ...(c.colorGrade || {}), ...grade };
        return save(p, { clip: c, colorGrade: c.colorGrade });
      }
      p.colorGrade = { ...(p.colorGrade || {}), ...grade };
      return save(p, { colorGrade: p.colorGrade });
    },
  },
  add_keyframe: {
    description: 'Add/replace a keyframe on a clip: property (x, y, scale, opacity, rotation, volume, blur, ...), time sec or frame+fps, value, easing. Same property+time replaces; list stays time-sorted.',
    inputSchema: S({
      ...nameProp, ...clipRef,
      property: STR('Animated property'),
      time: N('Keyframe time sec (timeline)', 0),
      frame: N('Keyframe frame (with fps)', 0), fps: N('Frames per second (default 30)', 1, 240),
      value: { description: 'Keyframe value (number, string or boolean)' },
      easing: STR('Easing to next keyframe', { enum: ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'easeOutBack', 'hold'] }),
    }, ['name', 'property', 'value']),
    run: (a) => {
      const p = projectOf(a); const c = findClip(p, a);
      const fps = a.fps !== undefined ? num(a.fps, 'fps', 1, 240) : 30;
      let time, frame;
      if (a.time !== undefined) { time = num(a.time, 'time', 0); frame = Math.round(time * fps); }
      else if (a.frame !== undefined) { frame = Math.round(num(a.frame, 'frame', 0)); time = frame / fps; }
      else throw new Error('Pass time (sec) or frame (+fps)');
      const kf = {
        id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        property: String(a.property), time, frame, fps, value: a.value,
        ...(a.easing ? { easing: a.easing } : {}),
      };
      c.keyframes = (Array.isArray(c.keyframes) ? c.keyframes : [])
        .filter((k) => !(k.property === kf.property && Math.abs(k.time - time) < 1e-9));
      c.keyframes.push(kf);
      c.keyframes.sort((x, y) => x.time - y.time || x.property.localeCompare(y.property));
      return save(p, { clip: c, keyframe: kf, keyframes: c.keyframes });
    },
  },
  frame_seek: {
    description: 'Seek playhead to an exact frame: frame + fps (default 30), or time sec. Stores project.playhead and returns editor URL with &t=<sec>&frame=<n> (JS API seek(t) applies it in browser).',
    inputSchema: S({
      ...nameProp,
      frame: N('Frame number (0-based)', 0), fps: N('Frames per second (default 30)', 1, 240),
      time: N('Time sec (alternative to frame)', 0),
    }, ['name']),
    run: (a) => {
      const p = projectOf(a);
      const fps = a.fps !== undefined ? num(a.fps, 'fps', 1, 240) : 30;
      let frame, time;
      if (a.frame !== undefined) { frame = Math.round(num(a.frame, 'frame', 0)); time = frame / fps; }
      else if (a.time !== undefined) { time = num(a.time, 'time', 0); frame = Math.round(time * fps); time = frame / fps; }
      else throw new Error('Pass frame (+fps) or time');
      p.playhead = { frame, fps, time };
      return save(p, { playhead: p.playhead, seekSeconds: time }, `&t=${time}&frame=${frame}&fps=${fps}`);
    },
  },
};

// ---------- JSON-RPC over stdio ----------
const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  const reply = (result) => { if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result }); };
  const fail = (code, message) => { if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, error: { code, message } }); };
  try {
    if (m.method === 'initialize') {
      reply({ protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'atlas-video-editor', version: '1.2.0' } });
    } else if (m.method === 'ping') reply({});
    else if (m.method === 'tools/list') {
      reply({ tools: Object.entries(tools).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) });
    } else if (m.method === 'tools/call') {
      const t = tools[m.params?.name];
      if (!t) throw new Error('Unknown tool: ' + m.params?.name);
      const r = t.run(m.params.arguments || {});
      reply({ content: [{ type: 'text', text: JSON.stringify(r, null, 2) }], structuredContent: r });
    } else if (m.id !== undefined) fail(-32601, 'Method not found: ' + m.method);
  } catch (e) {
    if (m.method === 'tools/call') reply({ content: [{ type: 'text', text: String(e.message || e) }], isError: true });
    else fail(-32000, String(e.message || e));
  }
});
