import CutMasterFlow from './cutmaster/CutMasterFlow';

/**
 * ATLAS Video Editor = CutMaster flow + design pray same (user order
 * 2026-12-30): dark stage, top bar, 1 Video → 2 AI → 3 Edit → 4 MP4.
 * Style card shudhu CutMaster-er 5ta: Reel Edit FREE +
 * Gold/Lime/Neon/Studio Premium. Extra style/card/UI nai.
 */
export default function App() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--app-bg)', color: 'var(--text-primary)' }}>
      <header
        className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3"
        style={{ background: 'var(--panel-bg)', borderBottom: '1px solid var(--border-subtle)' }}
      >
        <img src="/logo-icon.webp" width={36} height={36} alt="" className="rounded-lg" />
        <h1 className="text-[16px] font-bold leading-tight">ATLAS Video Editor</h1>
        <span className="chip" style={{ marginLeft: 'auto' }}>Reel Edit · FREE</span>
      </header>
      <main className="mx-auto w-full max-w-[860px] p-3 sm:p-4">
        <CutMasterFlow
          onAdd={() => {}}
          onVideo={() => {}}
        />
      </main>
    </div>
  );
}
