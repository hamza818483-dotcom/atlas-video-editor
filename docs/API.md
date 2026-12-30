# ATLAS Video Editor — Muse API / MCP

Live: https://atlas-video-editor.pages.dev/ · Manifest: /api.json
Static Cloudflare Pages site — no server write endpoints, no secrets in code.
Muse access routes, sobcheye practical age:

## 1. MCP server (recommended for Muse)
Repo `mcp-server/server.mjs`, zero dependency, stdio JSON-RPC.
Config example: `mcp-server/mcp.config.example.json`
Tools (26): create_project, list_projects, get_project, add_clip,
add_subtitle, add_stock, set_layout, set_preset, set_transition,
export_project, list_skills, search_skills, apply_skill, list_systems,
apply_system, search_stock, set_clip_transform, set_text_exact,
set_subtitle_timing, set_scrim, set_animation, set_transition_duration,
set_audio_fine, set_color_grade, add_keyframe, frame_seek.
Projects save as JSON in `mcp-server/projects/` (or ATLAS_EDITOR_PROJECTS).

### Skills, systems, stock
- `list_skills {limit?, offset?}` / `search_skills {query, limit?}` /
  `apply_skill {name, skill, start?, duration?}` — skills load from
  `mcp-server/skills.json` (336 skills; `src/lib/skillsData.ts` nai, tai
  generated JSON). Regenerate: `node mcp-server/generate-skills.mjs`
  (`~/workspace/custom-skills/*/SKILL.md` scan kore id/name/title/description).
  apply_skill project-e `skills[]` record kore + graphic marker clip add kore
  (idempotent, duplicate apply-te marker duplicate hoy na).
- `list_systems {}` / `apply_system {name, system}` — systems editor preset
  mirror: motivational, teaching, hero-stock, cutmaster, faceless
  (`src/presets/presets.ts`). apply preset+layout+transition+subtitle style+
  volumes set kore, existing small/hero text rekhe dey. Rules: subtitle
  always bottom halka black scrim, font never over face, motivational/teaching
  separate, no template lock without permission.
- `search_stock {topic, category?, limit?}` — stock catalog
  Chemistry/Biology/Physics/Study/Motivation/Medical (editor StockPanel +
  Medical), tags/keywords diye ranked search, Bangla topic word-o chole
  (e.g. `রসায়ন`, `হৃদপিণ্ড`). Result-e `addStock:{title}` thake, oita diye
  `add_stock` call korlei timeline-e boshe.

### Fine tools (exact values, invalid range = error, silent clamp na)
Clip select: `clipId` (best) / `clipTitle` / `clipIndex`.
- `set_clip_transform {name, clipId, x?, y?, scale?, scalePercent?,
  scaleX?, scaleY?, rotation?, opacity?, opacityPercent?, anchorX?,
  anchorY?, width?, height?}` — x/y px, scale multiplier (1=100%),
  rotation degree, opacity 0-1. Store: `clip.transform`.
- `set_text_exact {name, clipId?, text?, hero?, small?, subtitleHero?,
  title?, fontFamily?, fontSize?, size?, color?, heroColor?, gradient?,
  position?, align?, fontWeight?, lineHeight?, letterSpacing?}` — text
  verbatim, trim/normalise hoy na. Store: `clip.text/hero/textStyle`,
  subtitle fields editor-e live.
- `set_subtitle_timing {name, start?, end?, duration?, offsetMs?,
  words?:[{word,start,end}], clipId?}` — second-e exact; subtitle clip-o
  move hoy. Store: `project.subtitleTiming`.
- `set_scrim {name, opacity? (0-0.85), opacityPercent?, heightPercent?,
  blurPx?, color?}` — `subtitle.scrimOpacity`-e mirror, editor-e live.
- `set_animation {name, target?: subtitle|clip, clipId?, entrance?,
  durationMs?, delayMs?, easing?, staggerMs?}` — entrance:
  fade-blur-drift|pop|word-stagger|none|slide-up|word-pop|fade.
  Subtitle hole `subtitle.entrance`-e mirror.
- `set_transition_duration {name, duration, transition?, clipId?}` —
  editor range validate kore (hard-cut 0, light-leak 0.2-1.5,
  white-flash 0.1-0.8, blur-whip/punch-zoom 0.15-1, fade 0.2-1.5 sec).
- `set_audio_fine {name, musicVolume?, sfxVolume?, voiceVolume?,
  duckingDb?, fadeInSec?, fadeOutSec?, loudnormTargetLufs?, truePeakDb?,
  musicBed?, sfx?, musicMuted?, sfxMuted?}` — volume 0-100 editor field-e,
  baki `project.audioFine`. ATLAS final loudnorm -12 LUFS.
- `set_color_grade {name, clipId?, brightness?, contrast?, saturation?,
  temperature?, tint?, highlights?, shadows?, vibrance?, warmGrade?,
  exposure?, lut?}` — clipId na dile project-wide `project.colorGrade`.
- `add_keyframe {name, clipId, property, time? | frame?+fps?, value,
  easing?}` — same property+time replace, list time-sorted `clip.keyframes`.
- `frame_seek {name, frame?+fps? | time?}` — `project.playhead{frame,fps,
  time}` + URL-e `&t=<sec>&frame=<n>&fps=<n>`; browser-e JS API
  `ATLAS_EDITOR.seek(t)` diye apply hoy.

Note: fine values project JSON-e exact save thake; editor-er known field
(scrimOpacity, entrance, volumes, clip text/timing) mirror hoy bole ekhonkar
editor-e segula live. Baki nested field (transform/keyframes/colorGrade/
audioFine/playhead) editor support elei preview-te dekhabe — JSON theke
hariye jay na, MCP project file-e thake.
Every tool returns editor URL `#project=<base64url JSON>` — Muse browser-e
URL khulle project load hoye jay, preview/timeline ready, Export panel theke
WebM preview download + ffmpeg MP4 command. MCP server-side video render kore na.

## 2. JS API (browser-e dhuke)
```js
window.ATLAS_EDITOR.getProject()
window.ATLAS_EDITOR.createProject({name:'Reel',preset:'teaching'})
window.ATLAS_EDITOR.addSubtitle({small:'ছোট লাইন',hero:'বড় হিরো',start:0,duration:4})
window.ATLAS_EDITOR.addStock({title:'Chemistry stock',start:4,duration:4})
window.ATLAS_EDITOR.addClip({track:'graphic',title:'Cream cards',start:8,duration:4})
window.ATLAS_EDITOR.setLayout('mobile-tab') // full|mobile-tab|left-square-right-panel|cream-cards
window.ATLAS_EDITOR.setPreset('motivational')
window.ATLAS_EDITOR.setTransition('light-leak')
window.ATLAS_EDITOR.seek(2); window.ATLAS_EDITOR.play()
window.ATLAS_EDITOR.export() // Export panel + project JSON/URL return
```
Optional local token: `ATLAS_EDITOR.setToken('...')` — token localStorage-e
thake, postMessage-e token na mille command reject. Token code-e nai.

## 3. postMessage (parent frame / Muse browser)
```js
frame.contentWindow.postMessage({type:'atlas-editor',requestId:'1',method:'addSubtitle',args:{small:'x',hero:'y'}},'https://atlas-video-editor.pages.dev')
// reply: {type:'atlas-editor-result',requestId:'1',ok:true,result:...}
```
CustomEvent-o chole: `atlas-editor-command` / `atlas-editor-result`,
ready event `atlas-editor-ready`.

## 4. URL params
- `#project=<base64url project JSON>` (MCP ei URL banay)
- `?name=Reel&preset=teaching&layout=mobile-tab&small=...&hero=...&tab=Subtitle`

## 5. Project JSON import/export
Sidebar footer: Copy JSON / Download / Import project JSON.
Format: {name,clips[],subtitle{},preset,layout,transition,musicVolume,sfxVolume}

## Layout modes
Auto (screen width), Mobile, Desktop manual toggle top-right; choice saved.
Mobile: bottom nav, preview first full-width, panel sheet, timeline touch scroll.
Desktop: FB auto-reply style left sidebar + panel + preview/timeline + inspector,
shortcuts Space, arrows, 1-9/0, E, Delete, Ctrl+S.
