import { useMemo, useState } from "react";

type Segment = {
  id: number;
  start: number;
  end: number;
  speaker: string;
  text: string;
};

const INITIAL_SEGMENTS: Segment[] = [
  { id: 1, start: 0, end: 6, speaker: "Speaker 1", text: "Welcome back, so today we are going to break this topic down step by step." },
  { id: 2, start: 6, end: 14, speaker: "Speaker 1", text: "Um, the first thing you need to understand is the basic definition." },
  { id: 3, start: 14, end: 23, speaker: "Speaker 1", text: "Actually, most students lose marks here because they skip the mechanism." },
  { id: 4, start: 23, end: 32, speaker: "Speaker 1", text: "Like, if you memorize only the final answer, the next question will trap you." },
  { id: 5, start: 32, end: 42, speaker: "Speaker 1", text: "So look at this diagram and follow the arrows from left to right." },
  { id: 6, start: 42, end: 51, speaker: "Speaker 1", text: "You know, this is exactly the point examiners repeat every year." },
  { id: 7, start: 51, end: 61, speaker: "Speaker 1", text: "Well, now try this practice question before I reveal the answer." },
  { id: 8, start: 61, end: 72, speaker: "Speaker 1", text: "Basically, once the concept is clear, the MCQ becomes very easy." },
  { id: 9, start: 72, end: 82, speaker: "Speaker 1", text: "Uh, write the key line in your notebook so you can revise it later." },
  { id: 10, start: 82, end: 92, speaker: "Speaker 1", text: "In the next part, we will solve ten questions from this same topic." },
];

const FILLER_WORDS = ["you know", "basically", "actually", "um", "uh", "like", "well", "so"];

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function countFillers(text: string): number {
  let count = 0;
  for (const filler of FILLER_WORDS) {
    const pattern = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "gi");
    count += text.match(pattern)?.length ?? 0;
  }
  return count;
}

function removeFillers(text: string): { text: string; removed: number } {
  let next = text;
  let removed = 0;
  for (const filler of FILLER_WORDS) {
    const pattern = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b[,]?\\s*`, "gi");
    const matches = next.match(pattern)?.length ?? 0;
    removed += matches;
    next = next.replace(pattern, "");
  }
  next = next.replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
  if (next.length > 0) {
    next = next.charAt(0).toUpperCase() + next.slice(1);
  }
  return { text: next, removed };
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const parts: Array<{ value: string; match: boolean }> = [];
  let index = 0;

  while (index < text.length) {
    const found = lowerText.indexOf(lowerQuery, index);
    if (found === -1) {
      parts.push({ value: text.slice(index), match: false });
      break;
    }
    if (found > index) parts.push({ value: text.slice(index, found), match: false });
    parts.push({ value: text.slice(found, found + trimmed.length), match: true });
    index = found + trimmed.length;
  }

  return (
    <>
      {parts.map((part, partIndex) =>
        part.match ? (
          <mark key={partIndex} className="rounded-sm bg-[#FF8A50] px-0.5 text-[#14161A]">
            {part.value}
          </mark>
        ) : (
          <span key={partIndex}>{part.value}</span>
        ),
      )}
    </>
  );
}

export default function TextBasedEditing({ onAdd }: { onAdd?: (t: string) => void }) {
  const [segments, setSegments] = useState<Segment[]>(INITIAL_SEGMENTS);
  const [cuts, setCuts] = useState<Segment[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(INITIAL_SEGMENTS[0].id);
  const [search, setSearch] = useState("");
  const [fillersRemoved, setFillersRemoved] = useState(0);
  const [notice, setNotice] = useState("Click a sentence to select it. Delete removes it from the timeline.");

  const visibleSegments = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return segments;
    return segments.filter(
      (segment) =>
        segment.text.toLowerCase().includes(query) ||
        segment.speaker.toLowerCase().includes(query) ||
        formatTime(segment.start).includes(query),
    );
  }, [search, segments]);

  const selected = segments.find((segment) => segment.id === selectedId) ?? null;
  const remainingDuration = segments.reduce((sum, segment) => sum + (segment.end - segment.start), 0);
  const savedDuration = cuts.reduce((sum, segment) => sum + (segment.end - segment.start), 0);
  const fillerCount = segments.reduce((sum, segment) => sum + countFillers(segment.text), 0);
  const wordCount = segments.reduce(
    (sum, segment) => sum + segment.text.split(/\s+/).filter(Boolean).length,
    0,
  );

  const deleteSegment = (segment: Segment) => {
    setSegments((current) => current.filter((item) => item.id !== segment.id));
    setCuts((current) =>
      current.some((item) => item.id === segment.id)
        ? current
        : [...current, segment].sort((a, b) => a.start - b.start),
    );
    if (selectedId === segment.id) setSelectedId(null);
    setNotice(
      `Cut ${formatTime(segment.start)}-${formatTime(segment.end)} (${segment.end - segment.start}s saved).`,
    );
  };

  const restoreSegment = (segment: Segment) => {
    setCuts((current) => current.filter((item) => item.id !== segment.id));
    setSegments((current) =>
      current.some((item) => item.id === segment.id)
        ? current
        : [...current, segment].sort((a, b) => a.start - b.start),
    );
    setSelectedId(segment.id);
    setNotice(`Restored sentence at ${formatTime(segment.start)}.`);
  };

  const restoreAll = () => {
    if (cuts.length === 0) return;
    setSegments((current) => [...current, ...cuts].sort((a, b) => a.start - b.start));
    setCuts([]);
    setNotice("All cuts restored.");
  };

  const handleRemoveFillers = () => {
    let removed = 0;
    const next = segments.map((segment) => {
      const result = removeFillers(segment.text);
      removed += result.removed;
      return { ...segment, text: result.text };
    });
    setSegments(next);
    setFillersRemoved((current) => current + removed);
    setNotice(
      removed > 0
        ? `Removed ${removed} filler word${removed === 1 ? "" : "s"} from the transcript.`
        : "No filler words found in the remaining transcript.",
    );
  };

  const handleAdd = () => {
    const text = selected
      ? `[${formatTime(selected.start)}-${formatTime(selected.end)}] ${selected.text}`
      : segments
          .map((segment) => `[${formatTime(segment.start)}-${formatTime(segment.end)}] ${segment.text}`)
          .join("\n");
    if (!text) {
      setNotice("Nothing to add. Restore a cut first.");
      return;
    }
    onAdd?.(text);
    setNotice(selected ? "Selected sentence sent to the editor." : "Remaining transcript sent to the editor.");
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-[#14161A] text-zinc-100">
      <header className="border-b border-white/10 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-wide">Text-Based Editing</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Edit the video by editing the transcript. Deleting a sentence cuts that range.
            </p>
          </div>
          <div className="flex gap-2 text-center">
            <div className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5">
              <div className="text-sm font-semibold tabular-nums">{formatTime(remainingDuration)}</div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Remaining</div>
            </div>
            <div className="rounded-md border border-[#FF8A50]/40 bg-[#FF8A50]/10 px-3 py-1.5">
              <div className="text-sm font-semibold tabular-nums text-[#FF8A50]">
                -{formatTime(savedDuration)}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">Saved</div>
            </div>
            <div className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5">
              <div className="text-sm font-semibold tabular-nums">{wordCount}</div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Words</div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-52 flex-1">
            <span className="sr-only">Search transcript</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search transcript..."
              className="w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-[#FF8A50] focus:ring-1 focus:ring-[#FF8A50]"
            />
          </label>
          {search.trim() && (
            <span className="text-xs text-zinc-400">
              {visibleSegments.length} match{visibleSegments.length === 1 ? "" : "es"}
              <button
                type="button"
                onClick={() => setSearch("")}
                className="ml-2 font-medium text-[#FF8A50] hover:underline"
              >
                Clear
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={handleRemoveFillers}
            disabled={fillerCount === 0}
            className="rounded-md border border-[#FF8A50]/50 px-3 py-2 text-xs font-semibold text-[#FF8A50] transition hover:bg-[#FF8A50] hover:text-[#14161A] disabled:cursor-not-allowed disabled:border-white/10 disabled:text-zinc-600 disabled:hover:bg-transparent"
          >
            Remove filler words ({fillerCount})
          </button>
          <button
            type="button"
            onClick={() => selected && deleteSegment(selected)}
            disabled={!selected}
            className="rounded-md border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-red-400/60 hover:text-red-300 disabled:cursor-not-allowed disabled:text-zinc-600"
          >
            Delete selected
          </button>
          <button
            type="button"
            onClick={handleAdd}
            className="rounded-md bg-[#FF8A50] px-3 py-2 text-xs font-semibold text-[#14161A] transition hover:bg-[#ffa173]"
          >
            {selected ? "Add selected" : "Add transcript"}
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500" aria-live="polite">
          {notice}
          {fillersRemoved > 0 ? ` Total fillers removed: ${fillersRemoved}.` : ""}
        </p>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-h-0 overflow-y-auto px-3 py-3">
          {visibleSegments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/15 px-4 py-10 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {segments.length === 0 ? "Every sentence has been cut." : "No sentences match your search."}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {segments.length === 0
                  ? "Restore a cut from the cut list to bring it back."
                  : "Try a different word or clear the search."}
              </p>
            </div>
          ) : (
            <ol className="space-y-1.5">
              {visibleSegments.map((segment) => {
                const isSelected = segment.id === selectedId;
                const fillers = countFillers(segment.text);
                return (
                  <li key={segment.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(isSelected ? null : segment.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedId(isSelected ? null : segment.id);
                        }
                      }}
                      className={`group flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 outline-none transition focus-visible:ring-1 focus-visible:ring-[#FF8A50] ${
                        isSelected
                          ? "border-[#FF8A50] bg-[#FF8A50]/10"
                          : "border-transparent hover:border-white/10 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="w-24 shrink-0 pt-0.5">
                        <div
                          className={`text-xs font-semibold tabular-nums ${
                            isSelected ? "text-[#FF8A50]" : "text-zinc-400"
                          }`}
                        >
                          {formatTime(segment.start)} - {formatTime(segment.end)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500">{segment.speaker}</div>
                        <div className="text-[11px] tabular-nums text-zinc-600">
                          {segment.end - segment.start}s
                          {fillers > 0 ? ` · ${fillers} filler` : ""}
                        </div>
                      </div>
                      <p className="min-w-0 flex-1 text-sm leading-6 text-zinc-100">
                        <HighlightedText text={segment.text} query={search} />
                      </p>
                      <button
                        type="button"
                        aria-label={`Delete sentence at ${formatTime(segment.start)}`}
                        title="Delete sentence (cut this range)"
                        onClick={(event) => {
                          event.stopPropagation();
                          deleteSegment(segment);
                        }}
                        className="h-7 shrink-0 rounded-md border border-white/10 px-2 text-xs font-medium text-zinc-400 opacity-0 transition hover:border-red-400/60 hover:text-red-300 focus:opacity-100 group-hover:opacity-100"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <aside className="min-h-0 overflow-y-auto border-t border-white/10 bg-black/20 px-4 py-3 lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Cut list ({cuts.length})
            </h3>
            {cuts.length > 0 && (
              <button
                type="button"
                onClick={restoreAll}
                className="text-xs font-medium text-[#FF8A50] hover:underline"
              >
                Restore all
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Duration saved:{" "}
            <span className="font-semibold tabular-nums text-[#FF8A50]">
              {formatTime(savedDuration)} ({savedDuration}s)
            </span>
          </p>

          {cuts.length === 0 ? (
            <p className="mt-4 rounded-md border border-dashed border-white/10 px-3 py-4 text-xs leading-5 text-zinc-500">
              No cuts yet. Delete a sentence and its time range will appear here.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {cuts.map((segment) => (
                <li
                  key={segment.id}
                  className="rounded-lg border border-white/10 bg-[#14161A] px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums text-[#FF8A50]">
                      {formatTime(segment.start)} - {formatTime(segment.end)}
                    </span>
                    <span className="text-[11px] tabular-nums text-zinc-500">
                      -{segment.end - segment.start}s
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-3 text-xs leading-5 text-zinc-400 line-through decoration-zinc-600">
                    {segment.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => restoreSegment(segment)}
                    className="mt-2 text-xs font-medium text-[#FF8A50] hover:underline"
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selected && (
            <div className="mt-5 rounded-lg border border-[#FF8A50]/40 bg-[#FF8A50]/[0.07] px-3 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FF8A50]">
                Selected
              </h3>
              <p className="mt-1 text-xs tabular-nums text-zinc-400">
                {formatTime(selected.start)} - {formatTime(selected.end)} ·{" "}
                {selected.end - selected.start}s
              </p>
              <p className="mt-2 text-sm leading-6 text-zinc-100">{selected.text}</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
