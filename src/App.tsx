import { useEffect, useState } from 'react';
import CutMasterFlow from './cutmaster/CutMasterFlow';

/**
 * ATLAS Video Editor = CutMaster flow + design pray same (user order
 * 2026-12-30): dark stage, top bar, 1 Video → 2 AI → 3 Edit → 4 MP4.
 * Style card shudhu CutMaster-er 5ta: Reel Edit FREE +
 * Gold/Lime/Neon/Studio Premium. Extra style/card/UI nai.
 */
export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try { return localStorage.getItem('atlas-editor-theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('atlas-editor-theme', theme); } catch { /* ignore */ }
  }, [theme]);
  return (
    <div className="min-h-screen" style={{ background: 'var(--app-bg)', color: 'var(--text-primary)' }}>
      <header
        className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3"
        style={{ background: 'var(--panel-bg)', borderBottom: '1px solid var(--border-subtle)' }}
      >
        <button className="cm-hamburger" aria-label="Open edit menu"
          onClick={() => window.dispatchEvent(new CustomEvent('atlas-editor-menu'))}>
          <span /><span /><span />
        </button>
        <button type="button" className="flex min-w-0 items-center gap-2 text-left" aria-label="ATLAS Video Editor home"
          onClick={() => window.dispatchEvent(new CustomEvent('atlas-editor-home'))}>
          <img src="/logo-real-icon.png" height={28} alt="" style={{ height: 28, width: "auto" }} />
          <h1 className="whitespace-nowrap text-[14px] font-bold leading-none">ATLAS Video Editor</h1>
        </button>
        <span style={{ marginLeft: 'auto' }} />
        <button className="btn2" aria-label="Day night toggle" aria-pressed={theme === 'light'}
          onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
          {theme === 'dark' ? 'Day' : 'Night'}
        </button>
      </header>
      <main className="mx-auto w-full max-w-[1600px] p-3 sm:p-4 lg:px-8">
        <CutMasterFlow
          onAdd={() => {}}
          onVideo={() => {}}
        />
      </main>
      <footer className="mx-auto flex w-full max-w-[1600px] flex-wrap gap-4 px-4 pb-6 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
        {!(window as unknown as { AtlasNative?: unknown }).AtlasNative && (
          <a className="font-semibold" href="/atlas-video-editor.apk" download>Download app</a>
        )}
        <details><summary className="cursor-pointer font-semibold">Help</summary>
          <p className="mt-1 max-w-[420px]">Edit a video → Template choose → video upload → frame thik → model choose kore Send → AI answer paste → Open in editor → Make MP4.</p></details>
        <details><summary className="cursor-pointer font-semibold">Privacy</summary>
          <p className="mt-1 max-w-[420px]">Video upload hoy na, browser-ei thake. Saved kaj ei device-ei thake.</p></details>
        <details><summary className="cursor-pointer font-semibold">Terms</summary>
          <p className="mt-1 max-w-[420px]">Sob style FREE. Nijer video edit kore jekhane khushi use korun.</p></details>
      </footer>
    </div>
  );
}
