import { useState } from 'react';

export interface StepFlowProps {
  /** 'bn' / 'bn-BD' for Bangla labels, 'en' / 'en-US' for English. Default: Bangla. */
  lang?: string;
  /** Called with the 1-based step number (1-4) whenever a step is chosen. */
  onStep?: (n: number) => void;
}

interface StepDef {
  en: string;
  bn: string;
  enHint: string;
  bnHint: string;
}

const STEPS: StepDef[] = [
  { en: 'Video', bn: 'ভিডিও', enHint: 'Add your clip', bnHint: 'ক্লিপ যোগ করো' },
  { en: 'AI', bn: 'AI', enHint: 'Auto cut and captions', bnHint: 'অটো কাট ও ক্যাপশন' },
  { en: 'Edit', bn: 'এডিট', enHint: 'Adjust and preview', bnHint: 'ঠিক করে প্রিভিউ দেখো' },
  { en: 'MP4', bn: 'MP4', enHint: 'Export the final file', bnHint: 'ফাইনাল ফাইল এক্সপোর্ট করো' },
];

const BN_DIGITS = ['০', '১', '২', '৩', '৪'];

export default function StepFlow({ lang = 'bn', onStep }: StepFlowProps) {
  const isEn = lang.toLowerCase().startsWith('en');
  const [active, setActive] = useState(1);

  const go = (n: number) => {
    const next = Math.min(STEPS.length, Math.max(1, n));
    setActive(next);
    onStep?.(next);
  };

  const num = (n: number) => (isEn ? String(n) : BN_DIGITS[n] ?? String(n));

  return (
    <section className="card" style={{ padding: 16 }} aria-label={isEn ? 'Video creation steps' : 'ভিডিও তৈরির ধাপ'}>
      <div className="flex items-center justify-between gap-3" style={{ marginBottom: 14 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          {isEn ? 'Create your video' : 'তোমার ভিডিও বানাও'}
        </h2>
        <span className="chip" aria-live="polite">
          {isEn ? `Step ${active} of ${STEPS.length}` : `ধাপ ${num(active)} / ${num(STEPS.length)}`}
        </span>
      </div>

      <ol
        className="grid"
        style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))`, gap: 8, listStyle: 'none', margin: 0, padding: 0 }}
      >
        {STEPS.map((step, i) => {
          const n = i + 1;
          const isActive = n === active;
          const isDone = n < active;
          return (
            <li key={step.en} style={{ position: 'relative', minWidth: 0 }}>
              {i > 0 && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 15,
                    left: 'calc(-50% + 20px)',
                    width: 'calc(100% - 40px)',
                    height: 2,
                    borderRadius: 2,
                    background: isDone || isActive ? 'var(--accent)' : 'var(--border)',
                    transition: 'background var(--motion)',
                  }}
                />
              )}
              <button
                type="button"
                onClick={() => go(n)}
                aria-current={isActive ? 'step' : undefined}
                aria-label={`${isEn ? 'Step' : 'ধাপ'} ${num(n)}: ${isEn ? step.en : step.bn}`}
                className="flex w-full flex-col items-center text-center"
                style={{
                  gap: 6,
                  padding: '2px 2px 4px',
                  background: 'transparent',
                  border: 0,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  font: 'inherit',
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center"
                  style={{
                    width: 30,
                    height: 30,
                    flex: '0 0 auto',
                    borderRadius: '50%',
                    fontSize: 13,
                    fontWeight: 700,
                    background: isActive || isDone ? 'var(--accent)' : 'var(--surface2)',
                    color: isActive || isDone ? 'var(--on-accent)' : 'var(--muted)',
                    border: `1px solid ${isActive || isDone ? 'var(--accent)' : 'var(--border)'}`,
                    boxShadow: isActive ? '0 0 0 3px rgba(255,138,80,.25)' : 'none',
                    transition: 'background var(--motion), color var(--motion), box-shadow var(--motion)',
                  }}
                >
                  {isDone ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : (
                    num(n)
                  )}
                </span>
                <span style={{ fontSize: 13, fontWeight: isActive ? 700 : 600, color: isActive ? 'var(--text)' : 'var(--muted)', lineHeight: 1.25 }}>
                  {isEn ? step.en : step.bn}
                </span>
                <span className="hidden sm:block" style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.35 }}>
                  {isEn ? step.enHint : step.bnHint}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex items-end gap-2" style={{ marginTop: 14 }}>
        <label className="flex-1" style={{ minWidth: 0 }}>
          <span className="label" style={{ display: 'block', marginBottom: 4 }}>
            {isEn ? 'Go to step' : 'ধাপে যাও'}
          </span>
          <select className="field" value={active} onChange={(e) => go(Number(e.target.value))}>
            {STEPS.map((step, i) => (
              <option key={step.en} value={i + 1}>
                {num(i + 1)}. {isEn ? step.en : step.bn}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="chip"
          onClick={() => go(active - 1)}
          disabled={active === 1}
          style={{ minHeight: 'var(--btn-h)', padding: '0 12px', cursor: active === 1 ? 'not-allowed' : 'pointer', opacity: active === 1 ? 0.5 : 1 }}
        >
          {isEn ? 'Back' : 'পেছনে'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => go(active + 1)}
          disabled={active === STEPS.length}
          style={{ cursor: active === STEPS.length ? 'not-allowed' : 'pointer', opacity: active === STEPS.length ? 0.5 : 1 }}
        >
          {active === STEPS.length ? (isEn ? 'Done' : 'শেষ') : isEn ? 'Next' : 'পরের ধাপ'}
        </button>
      </div>
    </section>
  );
}
