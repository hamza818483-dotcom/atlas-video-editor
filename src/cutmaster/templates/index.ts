/**
 * Template system — READY (user order 2026-12-31).
 *
 * Notun template add = ekhane ekta config object boshao, bas.
 * Card UI-te auto asbe (4ta kore row), preview + MP4 render auto
 * hobe, flow/drawer code change lagbe na.
 *
 * Reference video theke template banate: video dekhe colour,
 * gradient, font, layout (videoMode), animation, sound ber kore
 * niche-r shape-e boshao. Missing field Reel Edit theke fallback.
 *
 * Example (comment khullei live):
 * {
 *   id: 'my-template', name: 'My Template', template: true,
 *   variant: 'premium',
 *   colors: { bg: '#0A1428', surface: '#12233F', fg: '#FFFFFF',
 *     muted: '#A9BCD4', accent: '#06B6D4', onAccent: '#04222B',
 *     hero: '#67E8F9', border: 'rgba(103,232,249,0.35)',
 *     correct: '#4ADE80', wrong: '#F87171' },
 *   gradient: { from: '#12325E', to: '#050B18', angle: 170 },
 *   layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 20 },
 *   animation: { entrance: 'word-stagger', sceneMs: 360, wordPop: true, beatHoldMs: 80 },
 *   sound: { sfxVol: 100, musicVol: 50, duck: true },
 * }
 */
export const TEMPLATE_CONFIGS: Record<string, unknown>[] = [
  {
    // Template 2 · Class Shorts — FB+YT daily class Shorts style
    // (user 2026-12-31): upore topic box, niche kotha onujayi
    // subtitle box, class video majhkhane faint/blur bg-te, navy/gold.
    id: 'class-shorts', name: 'Class Shorts', template: true,
    desc: 'FB + YouTube class Shorts — topic box upore, kotha niche',
    tier: 'free', variant: 'premium',
    subtitleOn: true, topicBox: true, classClip: true, promptVariant: 'class',
    skills: ['motion', 'typography', 'sfx', 'word-icon', 'framing', 'overlay', 'mobile-frame', 'silence'],
    colors: { bg: '#0A1428', surface: '#12233F', fg: '#FFFFFF',
      muted: '#A9BCD4', accent: '#F9C846', onAccent: '#201806',
      hero: '#FFDC7A', border: 'rgba(249,200,70,0.40)',
      correct: '#4ADE80', wrong: '#F87171' },
    gradient: { from: '#12325E', via: '#0A1B38', to: '#050B18', angle: 170 },
    font: { display: '"Hind Siliguri",sans-serif', subtitle: '"Hind Siliguri",sans-serif', weight: 700, heroScale: 1.1 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 20 },
    animation: { entrance: 'word-stagger', sceneMs: 360, wordPop: true, beatHoldMs: 80 },
    // Locked daily subtitle: white, current word purple #793CD5 box,
    // niche low-opacity black gradient scrim + black-glass box.
    subtitle: { scrimOpacity: 0.42, currentColor: '#793CD5', size: 1.05 },
    sound: { sfxVol: 100, musicVol: 50, duck: true },
    sample: { small: 'মাত্র ২ মার্ক', hero: 'নিশ্চিত' },
  },
];

/** Home Edit-e template serial + nam (user 2026-12-31).
 *  Bortoman system = Template 1 · Normal. Colour style
 *  (Reel Edit/Gold/Lime/Neon/Studio) home-e na, editor-er
 *  vitore Style tab-e change kora jay. Notun template config
 *  add hole ekhane serial 2, 3... auto asbe. */
export interface EditTemplate { serial: number; id: string; name: string }
export const EDIT_TEMPLATES: EditTemplate[] = [
  { serial: 1, id: 'normal', name: 'Normal' },
  ...TEMPLATE_CONFIGS.map((c, i) => ({
    serial: i + 2,
    id: String(c.id || `template-${i + 2}`),
    name: String(c.name || `Template ${i + 2}`),
  })),
];

/** Skill system — template-er jonno READY.
 *  Notun template config-e `skills: ['motion', 'sfx', ...]` dile
 *  bujha jabe kon skill kon jaygay kaj korbe. Skill mane editor-er
 *  vitore bosano system (code-e ache), alada install na. */
export interface TemplateSkill { id: string; name: string; use: string; appliesTo: string }
export const TEMPLATE_SKILLS: TemplateSkill[] = [
  { id: 'motion', name: 'Motion design', use: 'scene morph, easing, word stagger, tick draw', appliesTo: 'sob scene change' },
  { id: 'typography', name: 'Video typography', use: 'hero word gradient, font weight, line fit', appliesTo: 'lines/subtitle' },
  { id: 'sfx', name: 'Sound design', use: 'type onujayi alada SFX + word relevant SFX', appliesTo: 'scene + keyword' },
  { id: 'word-icon', name: 'Word animation', use: 'relevant word-e alada animation portion: graph/change/badge/tick/counter, inline icon na', appliesTo: 'lines' },
  { id: 'framing', name: 'Face framing', use: 'circular/rectangular marking onujayi crop', appliesTo: 'video box' },
  { id: 'overlay', name: 'Premium overlay', use: 'content onujayi choto glass box, mukh khola', appliesTo: 'full scene' },
  { id: 'mobile-frame', name: 'Mobile frame', use: 'majhe majhe phone frame-e choto video', appliesTo: 'full scene majhe' },
  { id: 'silence', name: 'Silence cut', use: 'pause kata, speech thake', appliesTo: 'pura video' },
];
export const skillById = (id: string) => TEMPLATE_SKILLS.find((s) => s.id === id) || null;
