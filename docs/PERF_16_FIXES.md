# 16 fixes audit — ATLAS site (atlascourses.com / lms-1) + Video Editor
Date: 2026-12-30. Rule: existing system break na kore safe missing only.

| # | Fix | Site (lms-1) | Editor | Action |
|---|---|---|---|---|
|1|Caching|Already: _headers immutable hashed assets, SW shell precache+runtime cache, React Query staleTime/persist|localStorage session/project only, no HTTP cache headers|ADDED editor public/_headers (HTML revalidate, /assets immutable 1y, images 7d+SWR)|
|2|Debounce|Already: 22 files (admin search etc)|Already: session save 250ms debounce, scene/store|None|
|3|Lazy loading|Already: React.lazy routes, 59 loading= images|Whisper dynamic import only; panel imgs eager|ADDED loading=lazy+decoding=async on Media/SceneDetection/ColorMatch/Lumetri thumbnails. Panel code-splitting NOT done: all panels static in App.tsx (~1.1MB JS) — lazy refactor is a bigger change, needs own QA pass|
|4|WebP|Already: avatar compress to webp, _headers webp cache|PNG logos only (62KB+35KB)|ADDED logo.webp 6.4KB + logo-icon.webp 3.9KB (~90% smaller), refs updated, PNG kept for favicon/OG|
|5|N+1|Batch .in()/Promise.all widely used; no new query added|No DB/API per-item fetch (local data)|None — no evidence of a specific N+1 to fix safely|
|6|Brotli|Already live: Content-Encoding br (Cloudflare)|Already live: br verified by curl|None (edge does it)|
|7|Skeleton|Already: ui/skeleton + animate-pulse widely|Blank until JS loads|ADDED inline boot skeleton in index.html (reduced-motion respected)|
|8|Optimistic UI|Already: onMutate/setQueryData in comments/notifications etc|Local state = instant by design, no server mutation|None|
|9|Layout shift (CLS)|Aspect/min-h widely, font handling in index|Logo imgs had no dimensions|ADDED width/height on logo imgs + boot skeleton min-height 100dvh|
|10|Responsive|Already: Tailwind breakpoints + bottom nav|Already: auto mobile/desktop, bottom nav sheets|None|
|11|Empty states|Already widely|Already: stock/skills/media empty states|ADDED noscript empty state in editor index.html|
|12|Scaling|CF Pages/Workers + pagination/range/virtual lists|Static CF Pages, no server|None|
|13|Bot protection|Already: Turnstile on Register/Profile, CSP, rate limits in workers|No auth/form/write API to protect; Turnstile would add friction+keys|None for editor (nothing to bot); security headers added instead|
|14|Secure cookie|Sidebar cookie lacked Secure/SameSite|App sets no cookies at all|ADDED SameSite=Lax + Secure on https in lms-1 sidebar.tsx (localhost http unaffected). Auth cookies are Supabase-managed|
|15|Security headers|Already: CSP/HSTS/XFO/nosniff/Permissions/COOP in _headers|Only CF defaults (nosniff, referrer)|ADDED HSTS/XFO/nosniff/Referrer/Permissions/COOP in editor _headers. CSP deliberately skipped: Whisper/WASM/blob CDN workers would break|
|16|Font/preconnect|Already preconnect in live headers|Google Fonts CSS without preconnect|ADDED preconnect fonts.googleapis+gstatic, display=swap already, meta description/theme-color, lang=bn|

## Not applied (needs user decision / bigger QA)
- Editor panel-level React.lazy code-splitting (bundle 1.1MB): real win, but touches App.tsx panel wiring; do as separate step with phone QA.
- Editor CSP: needs exact host list for Whisper/ffmpeg CDNs + test.
- Turnstile on editor: no write endpoint, skip.
