import { useEffect, useRef, useState } from 'react';
import CutMasterFlow from './cutmaster/CutMasterFlow';
import { installedAppVersionCode, shouldShowAppUpdate } from './cutmaster/cutJson';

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
  // APK update popup: shudhu app-er vitore (bridge thakle), browser-e na.
  // Editor feature update live site thekei auto ashe; native update
  // lagle ekhan theke popup diye notun APK neya jabe.
  const [appUpdate, setAppUpdate] = useState<{ code: number; name: string; url: string; note: string } | null>(null);
  const dismissedRef = useRef(0); // shudhu ei session-e Pore, porer open-e abar
  const [updateHint, setUpdateHint] = useState('');
  useEffect(() => {
    let alive = true;
    const check = () => {
      const installed = installedAppVersionCode(window, navigator.userAgent);
      if (!installed) return;
      fetch(`/app-version.json?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((v) => {
          if (!alive) return;
          const latest = Number(v?.latestVersionCode) || 0;
          if (shouldShowAppUpdate(installed, latest, dismissedRef.current)) {
            setAppUpdate({
              code: latest,
              name: String(v?.latestVersionName || latest),
              url: String(v?.apkUrl || '/atlas-video-editor.apk'),
              note: String(v?.note || ''),
            });
          }
        })
        .catch(() => { /* offline hole porer open-e abar check */ });
    };
    check();
    // App background theke khulle page reload hoy na — tai prottek
    // foreground-e abar check, na hole popup miss hoy (2026-12-31 bug).
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('atlas-check-update', check);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('atlas-check-update', check);
    };
  }, []);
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
      {appUpdate && (
        <div role="dialog" aria-label="App update" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[440px] rounded-2xl p-4 shadow-xl"
          style={{ background: 'var(--panel-bg)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
          <p className="text-[15px] font-bold">New update ache — v{appUpdate.name}</p>
          {appUpdate.note && <p className="mt-1 text-[13px]" style={{ color: 'var(--text-secondary)' }}>{appUpdate.note}</p>}
          {updateHint && <p className="mt-2 text-[13px] font-semibold">{updateHint}</p>}
          <div className="mt-3 flex gap-2">
            <button className="btn2 font-semibold" onClick={() => {
              const bridge = (window as unknown as {
                AtlasNative?: { updateApp?: (u: string) => boolean };
              }).AtlasNative;
              if (bridge?.updateApp) {
                // Native flow: download sesh hole install popup auto.
                bridge.updateApp(appUpdate.url);
                setUpdateHint('Download hocche — sesh holei install popup ashbe.');
              } else {
                // Purono APK (v1.3 porjonto) native install flow nai:
                // download sesh hole Downloads theke install korte hobe.
                const a = document.createElement('a');
                a.href = appUpdate.url; a.download = '';
                document.body.appendChild(a); a.click(); a.remove();
                setUpdateHint('Download sesh hole Downloads theke atlas-video-editor.apk tap kore Install koro. Ei ekbar-i, erpor install popup auto ashbe.');
              }
            }}>Update</button>
            <button className="btn2" onClick={() => {
              dismissedRef.current = appUpdate.code;
              setAppUpdate(null);
            }}>Pore</button>
          </div>
        </div>
      )}
    </div>
  );
}
