import CutMasterFlow from './cutmaster/CutMasterFlow';

/**
 * ATLAS Video Editor = CutMaster flow hubuhu (user order 2026-12-30 13:20).
 * 1 Video (style+load+ring, Looks right) → 2 AI (provider, Download audio,
 * Copy prompt, "The AI's answer" paste, Open in editor) → 3 Edit
 * (Style/Animation/Text/Picture/Colour/Sound/Pauses) → 4 MP4.
 * Automatic paste-er alada flow nai, extra UI nai.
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
