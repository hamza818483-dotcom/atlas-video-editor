import { useState } from "react";

type Lang = "bn" | "en";

interface LangToggleProps {
  lang?: string;
  onLang?: (l: string) => void;
}

const LABELS: Record<Lang, Record<string, string>> = {
  bn: {
    title: "ভাষা",
    bangla: "বাংলা",
    english: "English",
    preview: "লেবেল প্রিভিউ",
    play: "চালান",
    pause: "বিরতি",
    export: "এক্সপোর্ট",
    save: "সংরক্ষণ",
    cancel: "বাতিল",
    timeline: "টাইমলাইন",
    subtitles: "সাবটাইটেল",
    settings: "সেটিংস",
  },
  en: {
    title: "Language",
    bangla: "বাংলা",
    english: "English",
    preview: "Labels preview",
    play: "Play",
    pause: "Pause",
    export: "Export",
    save: "Save",
    cancel: "Cancel",
    timeline: "Timeline",
    subtitles: "Subtitles",
    settings: "Settings",
  },
};

function normalizeLang(value?: string): Lang {
  return value === "en" ? "en" : "bn";
}

export default function LangToggle({ lang, onLang }: LangToggleProps) {
  const [internalLang, setInternalLang] = useState<Lang>(normalizeLang(lang));
  const activeLang: Lang = lang !== undefined ? normalizeLang(lang) : internalLang;
  const labels = LABELS[activeLang];

  const selectLang = (next: Lang) => {
    setInternalLang(next);
    onLang?.(next);
  };

  const options: Array<{ value: Lang; label: string }> = [
    { value: "bn", label: labels.bangla },
    { value: "en", label: labels.english },
  ];

  const previewKeys = [
    "play",
    "pause",
    "export",
    "save",
    "cancel",
    "timeline",
    "subtitles",
    "settings",
  ] as const;

  return (
    <div
      style={{
        fontFamily:
          "'Hind Siliguri', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
        color: "#111827",
        background: "#ffffff",
        border: "1px solid #e5e7eb",
        borderRadius: 16,
        padding: 16,
        maxWidth: 420,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 700 }}>{labels.title}</span>
        <div
          role="group"
          aria-label={labels.title}
          style={{
            display: "inline-flex",
            background: "#f3f4f6",
            border: "1px solid #e5e7eb",
            borderRadius: 999,
            padding: 3,
            gap: 3,
          }}
        >
          {options.map((option) => {
            const isActive = option.value === activeLang;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => selectLang(option.value)}
                style={{
                  border: "none",
                  borderRadius: 999,
                  padding: "7px 16px",
                  fontSize: 14,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  cursor: "pointer",
                  background: isActive ? "#111827" : "transparent",
                  color: isActive ? "#ffffff" : "#4b5563",
                  transition: "background 160ms ease, color 160ms ease",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: "#6b7280",
          marginBottom: 8,
        }}
      >
        {labels.preview}
      </div>

      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "8px 16px",
          margin: 0,
        }}
      >
        {previewKeys.map((key) => (
          <div
            key={key}
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 8,
              borderBottom: "1px solid #f3f4f6",
              paddingBottom: 6,
            }}
          >
            <dt style={{ fontSize: 12, color: "#9ca3af", fontFamily: "ui-monospace, monospace" }}>
              {key}
            </dt>
            <dd style={{ margin: 0, fontSize: 14, fontWeight: 600, textAlign: "right" }}>
              {labels[key]}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
