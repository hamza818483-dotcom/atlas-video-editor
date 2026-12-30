import { useMemo, useRef, useState } from "react";

type Cue = { id: number; start: number; end: number; text: string };

const SAMPLE = `1
00:00:00,000 --> 00:00:02,400
Welcome to ATLAS. Today we will learn this topic step by step.

2
00:00:02,600 --> 00:00:05,800
This is a longer caption line that should be split into shorter, easier to read parts for viewers.

3
00:00:06,000 --> 00:00:08,200
Let us begin.`;

function parseTime(value: string): number | null {
  const match = value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!match) return null;
  const [, h = "0", m, s, ms] = match;
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms.padEnd(3, "0"));
}

function formatTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(safe % 1000, 3)}`;
}

function parseSrt(source: string): { cues: Cue[]; errors: number } {
  const normalized = source.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return { cues: [], errors: 0 };

  const cues: Cue[] = [];
  let errors = 0;
  const blocks = normalized.split(/\n\s*\n/);

  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length) continue;
    const timingIndex = lines.findIndex((line) => line.includes("-->"));

    if (timingIndex === -1) {
      // Plain text fallback: one block becomes one sequential two-second cue.
      const start = cues.length ? cues[cues.length - 1].end + 200 : 0;
      cues.push({ id: cues.length + 1, start, end: start + 2000, text: lines.join(" ") });
      continue;
    }

    const [rawStart, rawEnd] = lines[timingIndex].split("-->").map((part) => part.trim().split(/\s+/)[0]);
    const start = parseTime(rawStart ?? "");
    const end = parseTime(rawEnd ?? "");
    const text = lines.slice(timingIndex + 1).join("\n").trim();
    if (start === null || end === null || !text) {
      errors += 1;
      continue;
    }
    cues.push({ id: cues.length + 1, start, end: Math.max(end, start + 100), text });
  }

  return { cues, errors };
}

function serializeSrt(cues: Cue[]): string {
  return cues
    .map((cue, index) => `${index + 1}\n${formatTime(cue.start)} --> ${formatTime(cue.end)}\n${cue.text.trim()}`)
    .join("\n\n");
}

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function wrapWords(text: string, maxChars: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) current = word;
    else if (`${current} ${word}`.length <= maxChars) current = `${current} ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export default function CaptionTools({ onAdd }: { onAdd?: (t: string) => void }) {
  const [source, setSource] = useState(SAMPLE);
  const [shiftSeconds, setShiftSeconds] = useState("0.5");
  const [maxChars, setMaxChars] = useState(42);
  const [maxLines, setMaxLines] = useState(2);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseSrt(source), [source]);
  const cues = parsed.cues;

  const stats = useMemo(() => {
    const plain = cues.map((cue) => cue.text).join(" ");
    const words = countWords(plain);
    const chars = plain.replace(/\s/g, "").length;
    const lines = cues.flatMap((cue) => cue.text.split("\n"));
    const spokenMs = cues.reduce((sum, cue) => sum + Math.max(0, cue.end - cue.start), 0);
    const spanMs = cues.length ? Math.max(...cues.map((c) => c.end)) - Math.min(...cues.map((c) => c.start)) : 0;
    const overlaps = cues.filter((cue, i) => i > 0 && cue.start < cues[i - 1].end).length;
    return {
      words,
      chars,
      lines: lines.length,
      longestLine: lines.reduce((max, line) => Math.max(max, line.length), 0),
      longLines: lines.filter((line) => line.length > maxChars).length,
      avgWords: cues.length ? words / cues.length : 0,
      avgDuration: cues.length ? spokenMs / cues.length / 1000 : 0,
      wpm: spokenMs ? words / (spokenMs / 60_000) : 0,
      cps: spokenMs ? chars / (spokenMs / 1000) : 0,
      span: spanMs / 1000,
      overlaps,
    };
  }, [cues, maxChars]);

  const replaceSource = (next: string, note: string) => {
    setHistory((prev) => [...prev.slice(-19), source]);
    setSource(next);
    setMessage(note);
  };

  const applyShift = (seconds: number) => {
    if (!cues.length || !Number.isFinite(seconds) || seconds === 0) {
      setMessage(seconds === 0 ? "Enter a non-zero shift first." : "No valid cues to shift.");
      return;
    }
    const delta = Math.round(seconds * 1000);
    const shifted = cues.map((cue) => {
      const start = Math.max(0, cue.start + delta);
      const applied = start - cue.start;
      return { ...cue, start, end: Math.max(start + 100, cue.end + applied) };
    });
    replaceSource(serializeSrt(shifted), `Shifted ${cues.length} cue${cues.length === 1 ? "" : "s"} by ${seconds > 0 ? "+" : ""}${seconds}s.`);
  };

  const splitLongLines = () => {
    if (!cues.length) {
      setMessage("No valid cues to split.");
      return;
    }
    const safeChars = Math.max(10, Math.min(120, maxChars || 42));
    const safeLines = Math.max(1, Math.min(4, maxLines || 2));
    const output: Cue[] = [];

    for (const cue of cues) {
      const wrapped = wrapWords(cue.text, safeChars);
      const groups: string[][] = [];
      for (let i = 0; i < wrapped.length; i += safeLines) groups.push(wrapped.slice(i, i + safeLines));
      const totalChars = groups.reduce((sum, group) => sum + group.join(" ").length, 0) || 1;
      let cursor = cue.start;
      groups.forEach((group, index) => {
        const share = group.join(" ").length / totalChars;
        const end = index === groups.length - 1 ? cue.end : Math.round(cursor + (cue.end - cue.start) * share);
        output.push({ id: output.length + 1, start: cursor, end: Math.max(cursor + 100, end), text: group.join("\n") });
        cursor = Math.max(cursor + 100, end);
      });
    }

    replaceSource(
      serializeSrt(output),
      output.length === cues.length
        ? `Wrapped lines to ${safeChars} characters. Cue count unchanged.`
        : `Split ${cues.length} cues into ${output.length} cues at ${safeChars} characters / ${safeLines} lines.`,
    );
  };

  const downloadSrt = () => {
    if (!cues.length) {
      setMessage("No valid cues to export.");
      return;
    }
    const blob = new Blob([`${serializeSrt(cues)}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "captions.srt";
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${cues.length} cues to captions.srt.`);
  };

  const copySrt = async () => {
    if (!cues.length) return;
    try {
      await navigator.clipboard.writeText(serializeSrt(cues));
      setMessage("SRT copied to clipboard.");
    } catch {
      setMessage("Clipboard unavailable. Use Export SRT instead.");
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    replaceSource(await file.text(), `Imported ${file.name}.`);
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (previous === undefined) return;
    setHistory((prev) => prev.slice(0, -1));
    setSource(previous);
    setMessage("Undid the last caption change.");
  };

  const statItems: Array<[string, string]> = [
    ["Cues", String(cues.length)],
    ["Words", String(stats.words)],
    ["Characters", String(stats.chars)],
    ["Lines", String(stats.lines)],
    ["Words / cue", stats.avgWords.toFixed(1)],
    ["Avg duration", `${stats.avgDuration.toFixed(2)}s`],
    ["Reading speed", `${Math.round(stats.wpm)} wpm`],
    ["Chars / sec", stats.cps.toFixed(1)],
    ["Total span", `${stats.span.toFixed(2)}s`],
    ["Longest line", `${stats.longestLine} chars`],
    ["Long lines", String(stats.longLines)],
    ["Overlaps", String(stats.overlaps)],
  ];

  const inputClass =
    "w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-100 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-400/25";
  const buttonClass =
    "rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40";
  const primaryClass =
    "rounded-md bg-orange-400 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Caption Tools</h2>
          <p className="mt-0.5 text-xs text-zinc-400">Parse SRT, shift timing, split long lines, and export.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={() => fileRef.current?.click()}>
            Import .srt
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".srt,text/plain"
            className="hidden"
            onChange={(event) => void importFile(event.target.files?.[0])}
          />
          <button type="button" className={buttonClass} onClick={() => replaceSource(SAMPLE, "Sample captions loaded.")}>
            Sample
          </button>
          <button type="button" className={buttonClass} onClick={undo} disabled={!history.length}>
            Undo
          </button>
          <button type="button" className={buttonClass} onClick={() => replaceSource("", "Captions cleared.")} disabled={!source}>
            Clear
          </button>
        </div>
      </div>

      <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-zinc-400" htmlFor="caption-srt">
        SRT input
      </label>
      <textarea
        id="caption-srt"
        value={source}
        onChange={(event) => {
          setSource(event.target.value);
          setMessage("");
        }}
        spellCheck={false}
        placeholder={"1\n00:00:00,000 --> 00:00:02,000\nCaption text"}
        className={`${inputClass} mt-1.5 min-h-52 resize-y font-mono text-xs leading-5`}
      />
      <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs">
        <span className={parsed.errors ? "text-amber-300" : "text-zinc-500"}>
          {cues.length} valid cue{cues.length === 1 ? "" : "s"}
          {parsed.errors ? `, ${parsed.errors} invalid block${parsed.errors === 1 ? "" : "s"} skipped` : ""}
        </span>
        <span className="text-zinc-500">Plain text blocks are auto-timed at 2 seconds each.</span>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
          <h3 className="text-sm font-semibold">Shift timing</h3>
          <p className="mt-0.5 text-xs text-zinc-400">Positive moves later, negative moves earlier. Times never go below zero.</p>
          <div className="mt-3 flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Shift in seconds</span>
              <input
                type="number"
                step="0.1"
                value={shiftSeconds}
                onChange={(event) => setShiftSeconds(event.target.value)}
                className={inputClass}
              />
            </label>
            <button type="button" className={primaryClass} onClick={() => applyShift(Number(shiftSeconds))} disabled={!cues.length}>
              Apply shift
            </button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {[-1, -0.5, 0.5, 1].map((value) => (
              <button key={value} type="button" className={buttonClass} onClick={() => applyShift(value)} disabled={!cues.length}>
                {value > 0 ? `+${value}s` : `${value}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
          <h3 className="text-sm font-semibold">Split long lines</h3>
          <p className="mt-0.5 text-xs text-zinc-400">Wraps by words and splits extra lines into timed cues.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-zinc-400">
              Max characters / line
              <input
                type="number"
                min={10}
                max={120}
                value={maxChars}
                onChange={(event) => setMaxChars(Number(event.target.value))}
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-xs text-zinc-400">
              Max lines / cue
              <input
                type="number"
                min={1}
                max={4}
                value={maxLines}
                onChange={(event) => setMaxLines(Number(event.target.value))}
                className={`${inputClass} mt-1`}
              />
            </label>
          </div>
          <button type="button" className={`${primaryClass} mt-2 w-full`} onClick={splitLongLines} disabled={!cues.length}>
            Split long lines
          </button>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-sm font-semibold">Word count and reading stats</h3>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {statItems.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
              <dd className="mt-0.5 text-sm font-bold text-zinc-100">{value}</dd>
            </div>
          ))}
        </dl>
        {(stats.cps > 20 || stats.longLines > 0 || stats.overlaps > 0) && (
          <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Check readability:
            {stats.cps > 20 ? ` ${stats.cps.toFixed(1)} chars/sec is fast.` : ""}
            {stats.longLines > 0 ? ` ${stats.longLines} line${stats.longLines === 1 ? "" : "s"} exceed ${maxChars} characters.` : ""}
            {stats.overlaps > 0 ? ` ${stats.overlaps} cue overlap${stats.overlaps === 1 ? "" : "s"} found.` : ""}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={primaryClass} onClick={downloadSrt} disabled={!cues.length}>
          Export SRT
        </button>
        <button type="button" className={buttonClass} onClick={() => void copySrt()} disabled={!cues.length}>
          Copy SRT
        </button>
        {onAdd && (
          <>
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                onAdd(cues.map((cue) => cue.text.replace(/\n/g, " ")).join("\n"));
                setMessage("Caption text added.");
              }}
              disabled={!cues.length}
            >
              Add caption text
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                onAdd(serializeSrt(cues));
                setMessage("SRT added.");
              }}
              disabled={!cues.length}
            >
              Add SRT
            </button>
          </>
        )}
      </div>

      {message && (
        <p role="status" className="mt-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
          {message}
        </p>
      )}

      <div className="mt-4">
        <h3 className="text-sm font-semibold">Parsed cues</h3>
        {cues.length ? (
          <ol className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
            {cues.map((cue, index) => {
              const words = countWords(cue.text);
              const duration = Math.max(0.1, (cue.end - cue.start) / 1000);
              const cps = cue.text.replace(/\s/g, "").length / duration;
              return (
                <li key={`${cue.start}-${index}`} className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-zinc-400">
                      {index + 1}. {formatTime(cue.start)} --&gt; {formatTime(cue.end)}
                    </span>
                    <span className={`text-[11px] font-semibold ${cps > 20 ? "text-amber-300" : "text-zinc-500"}`}>
                      {words} words / {duration.toFixed(2)}s / {cps.toFixed(1)} cps
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-5 text-zinc-100">{cue.text}</p>
                  {onAdd && (
                    <button
                      type="button"
                      className="mt-2 text-xs font-semibold text-orange-300 transition hover:text-orange-200"
                      onClick={() => onAdd(cue.text.replace(/\n/g, " "))}
                    >
                      Add this cue
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-zinc-500">
            Paste SRT above to see parsed cues.
          </p>
        )}
      </div>
    </section>
  );
}
