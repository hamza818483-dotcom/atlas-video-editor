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
