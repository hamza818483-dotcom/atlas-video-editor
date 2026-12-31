# Template system (ready)

Notun template add korte code change lagbe na:

1. `src/cutmaster/templates/index.ts` — `TEMPLATE_CONFIGS`-e ekta
   config object boshao (`template: true` shoho).
2. Card Style picker-e auto asbe, preview + MP4 render auto hobe.
3. Reference video theke: colour/gradient/font/layout/animation/
   sound dekhe config-e boshao. Missing field fallback hobe.
4. Runtime-eo hobe: `importStyleJson(json)` / `registerStyle(config)`
   (`template: true` dile card-e dekhabe, na dile vitore thakbe).

## Skill system (ready)
`TEMPLATE_SKILLS` (`src/cutmaster/templates/index.ts`): motion,
typography, sfx, word-icon, framing, overlay, mobile-frame,
silence. Notun template-e `skills: [...]` likhe dile kon skill
kothay kaj korbe seta ready thakbe. Prottek din notun template
bananor somoy reference video theke skill list sajiye config boshao.

## Template 2 · Class Shorts
FB + YouTube daily class Shorts style: upore topic name box
(JSON `topic`/title theke, editor-e Topic input-e edit), niche
black-glass box-e kotha onujayi lekha (Hind Siliguri Bold, white,
current word purple #793CD5 box, low-opacity scrim), navy/gold
premium, speaker centred full, moderate screen change, word-icon/
SFX, music 50%, export Full HD 1080x1920 default. Class prompt
variant: teaching scene (steps/checks/counter/chart), lines key
point only. Colour style editor-er vitore Style tab-e change holeo
topic/kotha box locked thake. Normal template-e ei box nai.
