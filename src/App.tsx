import CutMasterFlow from './cutmaster/CutMasterFlow';

/**
 * ATLAS Video Editor = shudhu CutMaster flow (user order 2026-12-30).
 * 1 Video → 2 AI → 3 Edit (Style/Animation/Text/Picture/Colour/Sound/Pauses)
 * → 4 MP4. Extra tab/tool/UI nai; subtitle/SFX quality flow-r vitorei.
 */
export default function App() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--app-bg)', color: 'var(--text-primary)' }}>
      <header className="flex items-center gap-3 px-4 py-3" style={{ background: 'var(--panel-bg)', borderBottom: '1px solid var(--border-subtle)' }}>
        <img src="/logo-icon.webp" width={36} height={36} alt="" />
        <div>
          <h1 className="text-[16px] font-bold leading-tight">ATLAS Video Editor</h1>
          <p className="muted text-[11px]">কথা বলা ভিডিও দিন, তৈরি reel নিন</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[760px] p-3">
        <CutMasterFlow
          onAdd={() => {}}
          onVideo={() => {}}
        />
      </main>
    </div>
  );
}
