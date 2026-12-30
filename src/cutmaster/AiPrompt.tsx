import { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface AiPromptProps {
  onAdd?: (t: string) => void;
}

interface Scene {
  text: string;
  hero?: string;
  duration?: number;
  visual?: string;
}

type ParseResult =
  | { ok: true; scenes: Scene[] }
  | { ok: false; error: string };

const labelClass =
  'mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400';

const inputClass =
  'w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-2 focus:ring-zinc-900/10 dark:border-[#26282E]/80 dark:bg-[#20222A]/70 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-white/10';

function buildPrompt(topic: string): string {
  const subject = topic.trim() || '[write your video topic here]';
  return [
    'You are writing a short vertical video script for ATLAS Medical Preparation (Bangladesh, medical admission students).',
    '',
    `Topic: ${subject}`,
    '',
    'Write 6 to 10 scenes. Each scene is one short spoken line in proper Bengali script (not Banglish),',
    'simple enough to read as a subtitle in 2.5 to 4 seconds. Start with a strong hook in scene 1,',
    'teach one clear point per scene, and end with a short call to action.',
    '',
    'Reply with ONLY valid JSON, no markdown fences and no explanation, in exactly this shape:',
    '',
    '{',
    '  "scenes": [',
    '    {',
    '      "text": "the full Bengali subtitle line for this scene",',
    '      "hero": "the single most important word or number from text, copied exactly",',
    '      "duration": 3,',
    '      "visual": "2-4 English keywords for finding matching stock footage"',
    '    }',
    '  ]',
    '}',
    '',
    'Rules:',
    '- "text" is required and must be non-empty Bengali script.',
    '- "hero" must appear word-for-word inside "text".',
    '- "duration" is seconds, a number between 2 and 6.',
    '- "visual" is English keywords only, no sentences.',
    '- No emoji anywhere. No trailing commas. Double quotes only.',
  ].join('\n');
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function parseScenes(raw: string): ParseResult {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) return { ok: false, error: 'Paste the JSON reply first.' };

  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unknown error';
    return { ok: false, error: `Invalid JSON: ${detail}` };
  }

  const root = asRecord(data);
  const list: unknown = Array.isArray(data) ? data : root?.scenes;
  if (!Array.isArray(list)) {
    return {
      ok: false,
      error: 'Expected a JSON array, or an object with a "scenes" array.',
    };
  }
  if (list.length === 0) return { ok: false, error: '"scenes" is empty.' };
  if (list.length > 100) {
    return { ok: false, error: `Too many scenes (${list.length}). Maximum is 100.` };
  }

  const scenes: Scene[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const n = i + 1;
    if (typeof item === 'string') {
      if (!item.trim()) return { ok: false, error: `Scene ${n} is empty.` };
      scenes.push({ text: item.trim() });
      continue;
    }
    const record = asRecord(item);
    if (!record) return { ok: false, error: `Scene ${n} must be an object or a string.` };

    const text = pickString(record, ['text', 'script', 'narration', 'subtitle', 'line', 'title']);
    if (!text) {
      return { ok: false, error: `Scene ${n} has no "text" (non-empty string required).` };
    }

    const scene: Scene = { text };
    const hero = pickString(record, ['hero', 'highlight', 'keyword']);
    if (hero) scene.hero = hero;
    const visual = pickString(record, ['visual', 'stock', 'footage', 'image']);
    if (visual) scene.visual = visual;
    if (record.duration !== undefined) {
      const duration = Number(record.duration);
      if (!Number.isFinite(duration) || duration <= 0 || duration > 60) {
        return { ok: false, error: `Scene ${n}: "duration" must be a number between 0 and 60.` };
      }
      scene.duration = duration;
    }
    scenes.push(scene);
  }
  return { ok: true, scenes };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

export default function AiPrompt({ onAdd }: AiPromptProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [topic, setTopic] = useState('');
  const [pasted, setPasted] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [imported, setImported] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  const prompt = useMemo(() => buildPrompt(topic), [topic]);
  const result = useMemo<ParseResult | null>(
    () => (pasted.trim() ? parseScenes(pasted) : null),
    [pasted],
  );
  const scenes = result?.ok ? result.scenes : [];

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleCopy = async () => {
    const ok = await copyText(prompt);
    setCopied(ok);
    setCopyFailed(!ok);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
    }, 2500);
  };

  const handleImport = () => {
    if (!result?.ok || !onAdd) return;
    result.scenes.forEach((scene) => onAdd(scene.text));
    setImported(result.scenes.length);
    setPasted('');
  };

  return (
    <section className="w-full rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-[#26282E] dark:bg-[#181A1F] dark:shadow-none">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">AI prompt</h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        Copy this prompt into Gemini or Claude, then paste its JSON reply below to import the
        scenes as text clips.
      </p>

      <div className="mt-3.5 space-y-4">
        <div>
          <label htmlFor={`${uid}-topic`} className={labelClass}>
            Topic
          </label>
          <input
            id={`${uid}-topic`}
            type="text"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="e.g. মাত্র ২ মার্কের জন্য হৃৎপিণ্ডের গঠন"
            autoComplete="off"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${uid}-prompt`} className={labelClass}>
            Prompt for Gemini / Claude
          </label>
          <textarea
            id={`${uid}-prompt`}
            readOnly
            value={prompt}
            rows={9}
            onFocus={(event) => event.target.select()}
            className={`${inputClass} resize-y font-mono text-xs leading-relaxed`}
          />
          <button
            type="button"
            onClick={handleCopy}
            className="mt-2 w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            {copied ? 'Copied' : 'Copy prompt'}
          </button>
          {copyFailed && (
            <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
              Copy failed. Select the prompt text and copy it manually.
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-json`} className={labelClass}>
            Paste JSON reply
          </label>
          <textarea
            id={`${uid}-json`}
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value);
              setImported(0);
            }}
            rows={7}
            spellCheck={false}
            placeholder={'{"scenes": [{"text": "...", "hero": "...", "duration": 3, "visual": "..."}]}'}
            aria-invalid={result !== null && !result.ok}
            aria-describedby={`${uid}-status`}
            className={`${inputClass} resize-y font-mono text-xs leading-relaxed`}
          />
          <div id={`${uid}-status`} aria-live="polite">
            {result && !result.ok && (
              <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                {result.error}
              </p>
            )}
            {result?.ok && (
              <p className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {scenes.length} scene{scenes.length === 1 ? '' : 's'} ready to import.
              </p>
            )}
            {!result && imported > 0 && (
              <p className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Imported {imported} scene{imported === 1 ? '' : 's'}.
              </p>
            )}
          </div>
        </div>

        {scenes.length > 0 && (
          <ol className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
            {scenes.map((scene, index) => (
              <li
                key={index}
                className="rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-700 dark:bg-[#20222A]/70 dark:text-zinc-300"
              >
                <span className="mr-1.5 font-semibold tabular-nums text-zinc-400">
                  {index + 1}.
                </span>
                {scene.text}
                {(scene.hero || scene.duration || scene.visual) && (
                  <span className="mt-0.5 block text-[11px] text-zinc-400 dark:text-zinc-500">
                    {[
                      scene.hero ? `hero: ${scene.hero}` : '',
                      scene.duration ? `${scene.duration}s` : '',
                      scene.visual ? `visual: ${scene.visual}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}

        <button
          type="button"
          onClick={handleImport}
          disabled={!result?.ok || !onAdd}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
        >
          {scenes.length > 0
            ? `Import ${scenes.length} scene${scenes.length === 1 ? '' : 's'}`
            : 'Import scenes'}
        </button>
      </div>
    </section>
  );
}
