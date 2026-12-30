import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type LangFilter = "all" | "bn" | "en";
type SpeakState = "idle" | "speaking" | "paused";

interface Preset {
  id: string;
  name: string;
  desc: string;
  pitch: number;
  rate: number;
}

const PRESETS: Preset[] = [
  { id: "normal", name: "Normal", desc: "Natural voice", pitch: 1, rate: 1 },
  { id: "narrator", name: "Narrator", desc: "Calm storytelling", pitch: 0.85, rate: 0.92 },
  { id: "deep", name: "Deep Voice", desc: "Low and heavy", pitch: 0.5, rate: 0.9 },
  { id: "villain", name: "Villain", desc: "Dark and slow", pitch: 0.3, rate: 0.82 },
  { id: "robot", name: "Robot", desc: "Flat machine tone", pitch: 0.6, rate: 0.85 },
  { id: "elder", name: "Elder", desc: "Soft and slow", pitch: 0.75, rate: 0.78 },
  { id: "bright", name: "Bright", desc: "Light and clear", pitch: 1.35, rate: 1.05 },
  { id: "child", name: "Child", desc: "Young and playful", pitch: 1.65, rate: 1.1 },
  { id: "chipmunk", name: "Chipmunk", desc: "Very high and fast", pitch: 2, rate: 1.35 },
  { id: "news", name: "Fast News", desc: "Quick presenter", pitch: 1.1, rate: 1.4 },
  { id: "clear", name: "Slow Clear", desc: "Easy to follow", pitch: 1, rate: 0.68 },
  { id: "dramatic", name: "Dramatic", desc: "Trailer style", pitch: 0.65, rate: 0.8 },
];

const SAMPLES: Record<"bn" | "en", string> = {
  bn: "আসসালামু আলাইকুম। এটলাস মেডিকেল প্রিপারেশনে আপনাকে স্বাগতম। আজকের ক্লাসে আমরা গুরুত্বপূর্ণ একটি টপিক সহজভাবে শিখব।",
  en: "Welcome to ATLAS Medical Preparation. In today's class, we will learn an important topic in a simple and clear way.",
};

const BANGLA_RE = /[\u0980-\u09FF]/;

function detectLang(text: string): "bn" | "en" {
  return BANGLA_RE.test(text) ? "bn" : "en";
}

/** Split long text into sentence chunks so Chrome does not cut speech off. */
function chunkText(text: string): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[।.!?])\s+/)
    .filter(Boolean);
  const chunks: string[] = [];
  for (const part of parts.length ? parts : [text.trim()]) {
    if (part.length <= 180) {
      chunks.push(part);
    } else {
      const words = part.split(" ");
      let cur = "";
      for (const w of words) {
        if ((cur + " " + w).trim().length > 180 && cur) {
          chunks.push(cur.trim());
          cur = w;
        } else {
          cur = cur ? `${cur} ${w}` : w;
        }
      }
      if (cur.trim()) chunks.push(cur.trim());
    }
  }
  return chunks.filter(Boolean);
}

export default function VoiceTTS({ onAdd }: { onAdd?: (t: string) => void }) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  const [text, setText] = useState(SAMPLES.bn);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [filter, setFilter] = useState<LangFilter>("all");
  const [pitch, setPitch] = useState(1);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [state, setState] = useState<SpeakState>("idle");
  const [activePreset, setActivePreset] = useState("normal");
  const [notice, setNotice] = useState("");

  const queueRef = useRef<string[]>([]);
  const speakingRef = useRef(false);

  const lang = detectLang(text);

  /* ---- voices list ---- */
  useEffect(() => {
    if (!supported) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length) setVoices(list);
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    const t = window.setTimeout(load, 300);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.clearTimeout(t);
    };
  }, [supported]);

  // Stop speech when the panel unmounts.
  useEffect(
    () => () => {
      if (supported) window.speechSynthesis.cancel();
    },
    [supported],
  );

  const filteredVoices = useMemo(() => {
    const list =
      filter === "all"
        ? voices
        : voices.filter((v) => v.lang.toLowerCase().startsWith(filter));
    // Bangla and English voices first, then alphabetical.
    return [...list].sort((a, b) => {
      const rank = (v: SpeechSynthesisVoice) =>
        v.lang.toLowerCase().startsWith("bn")
          ? 0
          : v.lang.toLowerCase().startsWith("en")
            ? 1
            : 2;
      return rank(a) - rank(b) || a.name.localeCompare(b.name);
    });
  }, [voices, filter]);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.voiceURI === voiceURI) ?? null,
    [voices, voiceURI],
  );

  const bnCount = voices.filter((v) => v.lang.toLowerCase().startsWith("bn")).length;
  const enCount = voices.filter((v) => v.lang.toLowerCase().startsWith("en")).length;

  /** Best voice for the current text language: exact selection, else match, else default. */
  const pickVoice = useCallback((): SpeechSynthesisVoice | null => {
    if (selectedVoice) return selectedVoice;
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ??
      voices.find((v) => v.default) ??
      voices[0] ??
      null
    );
  }, [selectedVoice, voices, lang]);

  /* ---- speaking ---- */
  const speakNext = useCallback(() => {
    const next = queueRef.current.shift();
    if (!next) {
      speakingRef.current = false;
      setState("idle");
      return;
    }
    const u = new SpeechSynthesisUtterance(next);
    const voice = pickVoice();
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else {
      u.lang = lang === "bn" ? "bn-BD" : "en-US";
    }
    u.pitch = pitch;
    u.rate = rate;
    u.volume = volume;
    u.onstart = () => setState("speaking");
    u.onend = () => speakNext();
    u.onerror = (e) => {
      if (e.error === "canceled" || e.error === "interrupted") return;
      speakNext();
    };
    window.speechSynthesis.speak(u);
  }, [pickVoice, lang, pitch, rate, volume]);

  const speak = useCallback(
    (value?: string) => {
      if (!supported) return;
      const valueText = (value ?? text).trim();
      if (!valueText) {
        setNotice("Write some text first, then press Speak.");
        return;
      }
      setNotice("");
      window.speechSynthesis.cancel();
      queueRef.current = chunkText(valueText);
      speakingRef.current = true;
      setState("speaking");
      // Small delay after cancel() so Chrome does not swallow the first chunk.
      window.setTimeout(() => speakNext(), 60);
    },
    [supported, text, speakNext],
  );

  const togglePause = () => {
    if (!supported) return;
    if (state === "speaking") {
      window.speechSynthesis.pause();
      setState("paused");
    } else if (state === "paused") {
      window.speechSynthesis.resume();
      setState("speaking");
    }
  };

  const stop = () => {
    if (!supported) return;
    queueRef.current = [];
    speakingRef.current = false;
    window.speechSynthesis.cancel();
    setState("idle");
  };

  const applyPreset = (p: Preset) => {
    setPitch(p.pitch);
    setRate(p.rate);
    setActivePreset(p.id);
    // Preview the preset right away with a short line.
    if (supported && text.trim()) {
      window.speechSynthesis.cancel();
      queueRef.current = [];
      const preview = lang === "bn" ? "এটি একটি ভয়েস প্রিভিউ।" : "This is a voice preview.";
      const u = new SpeechSynthesisUtterance(preview);
      const voice = pickVoice();
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      } else {
        u.lang = lang === "bn" ? "bn-BD" : "en-US";
      }
      u.pitch = p.pitch;
      u.rate = p.rate;
      u.volume = volume;
      u.onstart = () => setState("speaking");
      u.onend = () => setState("idle");
      u.onerror = () => setState("idle");
      window.setTimeout(() => window.speechSynthesis.speak(u), 60);
    }
  };

  const loadSample = (l: "bn" | "en") => {
    stop();
    setText(SAMPLES[l]);
    setFilter(l);
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(l));
    if (match) setVoiceURI(match.voiceURI);
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const estSeconds = words ? Math.max(1, Math.round((words / (150 * rate)) * 60)) : 0;

  const sliderRow = (
    label: string,
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
    step: number,
    format: (n: number) => string,
  ) => (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          {label}
        </span>
        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-200">
          {format(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          set(Number(e.target.value));
          setActivePreset("");
        }}
        className="w-full accent-orange-400"
        aria-label={label}
      />
      <div className="flex justify-between text-[10px] text-zinc-500">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );

  if (!supported) {
    return (
      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
        <h3 className="text-sm font-semibold">Voice / Text to Speech</h3>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Text to speech is not supported in this browser. Please open the editor in
          Chrome or Edge to use voice playback.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Voice / Text to Speech</h3>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Bangla and English voiceover with pitch voice changer
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${
            state === "speaking"
              ? "border-orange-400/40 bg-orange-400/10 text-orange-300"
              : state === "paused"
                ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                : "border-zinc-700 bg-zinc-800 text-zinc-400"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              state === "speaking"
                ? "animate-pulse bg-orange-400"
                : state === "paused"
                  ? "bg-amber-400"
                  : "bg-zinc-500"
            }`}
          />
          {state === "speaking" ? "Speaking" : state === "paused" ? "Paused" : "Ready"}
        </span>
      </div>

      {/* Text */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Script Text
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => loadSample("bn")}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                lang === "bn"
                  ? "bg-orange-400 text-zinc-950"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              Bangla Sample
            </button>
            <button
              type="button"
              onClick={() => loadSample("en")}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                lang === "en"
                  ? "bg-orange-400 text-zinc-950"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              English Sample
            </button>
          </div>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="এখানে বাংলা লিখুন, অথবা write English text here..."
          className="w-full resize-y rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm leading-relaxed text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-400/25"
        />
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
          <span>
            Detected:{" "}
            <span className="font-semibold text-zinc-300">
              {lang === "bn" ? "Bangla (bn-BD)" : "English (en-US)"}
            </span>
          </span>
          <span>{text.length} characters</span>
          <span>{words} words</span>
          <span>About {estSeconds}s at current speed</span>
          {text && (
            <button
              type="button"
              onClick={() => {
                stop();
                setText("");
              }}
              className="ml-auto font-semibold text-zinc-400 transition hover:text-zinc-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Voice list */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Voice
          </span>
          <div className="flex gap-1">
            {(
              [
                ["all", `All (${voices.length})`],
                ["bn", `Bangla (${bnCount})`],
                ["en", `English (${enCount})`],
              ] as [LangFilter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                  filter === f
                    ? "bg-zinc-100 text-zinc-950"
                    : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <select
          value={voiceURI}
          onChange={(e) => setVoiceURI(e.target.value)}
          className="w-full rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-sm text-zinc-100 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-400/25"
          aria-label="Select voice"
        >
          <option value="">
            Auto — best {lang === "bn" ? "Bangla" : "English"} voice for this text
          </option>
          {filteredVoices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} — {v.lang}
              {v.default ? " (default)" : ""}
              {v.localService ? "" : " (online)"}
            </option>
          ))}
        </select>
        {voices.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-zinc-500">
            Loading voices from your browser...
          </p>
        ) : filter === "bn" && bnCount === 0 ? (
          <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300/90">
            No Bangla voice is installed in this browser, so Bangla text will use the
            closest available voice. Chrome on Android and Windows usually includes a
            Bangla voice.
          </p>
        ) : (
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {selectedVoice
              ? `Selected: ${selectedVoice.name} (${selectedVoice.lang})`
              : "Auto mode follows the text language automatically."}
          </p>
        )}
      </div>

      {/* Voice changer presets */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Voice Changer Presets
          </span>
          <span className="text-[11px] text-zinc-500">Tap to preview</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              title={`${p.desc} — pitch ${p.pitch.toFixed(2)}, speed ${p.rate.toFixed(2)}x`}
              className={`rounded-md border px-2 py-2 text-left transition ${
                activePreset === p.id
                  ? "border-orange-400 bg-orange-400/10"
                  : "border-zinc-700 bg-zinc-800 hover:border-zinc-500 hover:bg-zinc-700/60"
              }`}
            >
              <span
                className={`block truncate text-xs font-semibold ${
                  activePreset === p.id ? "text-orange-300" : "text-zinc-100"
                }`}
              >
                {p.name}
              </span>
              <span className="mt-0.5 block truncate text-[10px] text-zinc-500">
                Pitch {p.pitch.toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Pitch / rate / volume */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {sliderRow("Pitch", pitch, setPitch, 0, 2, 0.05, (n) => n.toFixed(2))}
        {sliderRow("Speed", rate, setRate, 0.5, 2, 0.05, (n) => `${n.toFixed(2)}x`)}
        {sliderRow("Volume", volume, setVolume, 0, 1, 0.05, (n) =>
          `${Math.round(n * 100)}%`,
        )}
      </div>

      {notice && (
        <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          {notice}
        </p>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => speak()}
          disabled={!text.trim()}
          className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-orange-400 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.03 1.03 0 0 0 8 5.14Z" />
          </svg>
          Speak
        </button>
        <button
          type="button"
          onClick={togglePause}
          disabled={state === "idle"}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-zinc-700 bg-zinc-800 px-3.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {state === "paused" ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.03 1.03 0 0 0 8 5.14Z" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          )}
          {state === "paused" ? "Resume" : "Pause"}
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={state === "idle"}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-zinc-700 bg-zinc-800 px-3.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="5" y="5" width="14" height="14" rx="1.5" />
          </svg>
          Stop
        </button>
        {onAdd && (
          <button
            type="button"
            onClick={() => {
              const value = text.trim();
              if (!value) {
                setNotice("Write some text first, then add it to the timeline.");
                return;
              }
              setNotice("");
              onAdd(value);
            }}
            disabled={!text.trim()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-orange-400/50 bg-orange-400/10 px-3.5 text-sm font-semibold text-orange-300 transition hover:bg-orange-400/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add to Timeline
          </button>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Playback uses the voices built into your browser and device, so available
        Bangla and English voices can differ between phone and computer. Long scripts
        are spoken sentence by sentence to avoid cut-off.
      </p>
    </div>
  );
}
