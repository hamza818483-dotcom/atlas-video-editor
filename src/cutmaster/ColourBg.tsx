import { useMemo, useState } from "react";

interface ColourBgProps {
  onAdd?: (t: string) => void;
}

interface ColourPreset {
  name: string;
  bg: string;
  accent: string;
}

const PRESETS: ColourPreset[] = [
  { name: "ATLAS Charcoal", bg: "#101114", accent: "#FF8A50" },
  { name: "Deep Red", bg: "#3D0A0A", accent: "#FFD166" },
  { name: "Midnight Blue", bg: "#0B1D3A", accent: "#4CC9F0" },
  { name: "Emerald", bg: "#06281E", accent: "#2EE6A8" },
  { name: "Royal Purple", bg: "#241040", accent: "#B388FF" },
  { name: "Clean White", bg: "#FFFFFF", accent: "#793CD5" },
  { name: "Soft Grey", bg: "#EBEBEB", accent: "#17181C" },
  { name: "Sunset", bg: "#2B1055", accent: "#FF6B6B" },
  { name: "Ocean Teal", bg: "#042F3E", accent: "#22D3EE" },
  { name: "Warm Cream", bg: "#FFF6E9", accent: "#C2410C" },
  { name: "Pure Black", bg: "#000000", accent: "#FFFFFF" },
  { name: "Rose", bg: "#3B0A24", accent: "#FB7185" },
];

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normaliseHex(value: string): string | null {
  const v = value.trim();
  const withHash = v.startsWith("#") ? v : `#${v}`;
  if (!HEX_RE.test(withHash)) return null;
  if (withHash.length === 4) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return withHash.toUpperCase();
}

function isLight(hex: string): boolean {
  const n = normaliseHex(hex);
  if (!n) return false;
  const r = parseInt(n.slice(1, 3), 16);
  const g = parseInt(n.slice(3, 5), 16);
  const b = parseInt(n.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

function ColourField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const invalid = draft !== null && normaliseHex(draft) === null;

  const commit = () => {
    if (draft === null) return;
    const hex = normaliseHex(draft);
    if (hex) onChange(hex);
    setDraft(null);
  };

  return (
    <div>
      <div className="label" style={{ marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <label
          title={`Pick ${label.toLowerCase()} colour`}
          style={{
            position: "relative",
            width: 40,
            height: 32,
            flex: "0 0 auto",
            borderRadius: "var(--radius)",
            border: "1px solid var(--border)",
            background: value,
            cursor: "pointer",
            overflow: "hidden",
          }}
        >
          <input
            type="color"
            aria-label={`${label} colour picker`}
            value={value}
            onChange={(e) => {
              onChange(e.target.value.toUpperCase());
              setDraft(null);
            }}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              opacity: 0,
              cursor: "pointer",
              border: 0,
              padding: 0,
            }}
          />
        </label>
        <input
          className="field"
          aria-label={`${label} hex value`}
          aria-invalid={invalid}
          value={shown}
          spellCheck={false}
          maxLength={7}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setDraft(null);
          }}
          style={
            invalid
              ? { borderColor: "#DC2626", fontFamily: "monospace" }
              : { fontFamily: "monospace" }
          }
        />
      </div>
      {invalid && (
        <div style={{ fontSize: 11, color: "#DC2626", marginTop: 4 }}>
          Enter a hex colour like #FF8A50
        </div>
      )}
    </div>
  );
}

export default function ColourBg({ onAdd }: ColourBgProps) {
  const [bg, setBg] = useState<string>(PRESETS[0].bg);
  const [accent, setAccent] = useState<string>(PRESETS[0].accent);
  const [gradient, setGradient] = useState<boolean>(false);
  const [angle, setAngle] = useState<number>(135);
  const [activePreset, setActivePreset] = useState<string | null>(PRESETS[0].name);
  const [added, setAdded] = useState<boolean>(false);

  const background = useMemo(
    () =>
      gradient
        ? `linear-gradient(${angle}deg, ${bg} 0%, ${accent} 100%)`
        : bg,
    [gradient, angle, bg, accent],
  );

  const textOnBg = isLight(bg) && !gradient ? "#17181C" : "#FFFFFF";

  const applyPreset = (preset: ColourPreset) => {
    setBg(preset.bg);
    setAccent(preset.accent);
    setActivePreset(preset.name);
    setAdded(false);
  };

  const handleAdd = () => {
    const title = gradient
      ? `Colour Background: gradient ${bg} to ${accent} at ${angle}deg`
      : `Colour Background: ${bg} with accent ${accent}`;
    onAdd?.(title);
    setAdded(true);
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div className="section-title">Colour Background</div>
        <span className="chip">{gradient ? "Gradient" : "Solid"}</span>
      </div>

      {/* Preview */}
      <div
        aria-label="Background preview"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 220,
          margin: "0 auto 12px",
          aspectRatio: "9 / 16",
          maxHeight: 300,
          borderRadius: "var(--radius)",
          border: "1px solid var(--border)",
          background,
          overflow: "hidden",
          transition: "background var(--motion)",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            top: "38%",
            textAlign: "center",
            color: textOnBg,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.25 }}>
            Preview
          </div>
          <div
            style={{
              width: 44,
              height: 4,
              borderRadius: 2,
              background: accent,
              margin: "8px auto",
            }}
          />
          <div style={{ fontSize: 11, opacity: 0.85 }}>
            {gradient ? `${bg} to ${accent}` : bg}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 6,
            background: accent,
          }}
        />
      </div>

      {/* Presets */}
      <div className="label" style={{ marginBottom: 6 }}>
        Presets
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))",
          gap: 8,
          marginBottom: 12,
        }}
      >
        {PRESETS.map((preset) => {
          const active = activePreset === preset.name;
          return (
            <button
              key={preset.name}
              type="button"
              title={`${preset.name}: ${preset.bg} / ${preset.accent}`}
              aria-pressed={active}
              onClick={() => applyPreset(preset)}
              style={{
                padding: 0,
                borderRadius: "var(--radius)",
                border: active
                  ? "2px solid var(--accent)"
                  : "1px solid var(--border)",
                background: "var(--surface2)",
                cursor: "pointer",
                overflow: "hidden",
                textAlign: "center",
              }}
            >
              <span
                style={{
                  display: "block",
                  height: 34,
                  background: gradient
                    ? `linear-gradient(${angle}deg, ${preset.bg}, ${preset.accent})`
                    : preset.bg,
                  position: "relative",
                }}
              >
                {!gradient && (
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 5,
                      background: preset.accent,
                    }}
                  />
                )}
              </span>
              <span
                style={{
                  display: "block",
                  padding: "4px 2px",
                  fontSize: 10,
                  fontWeight: 600,
                  color: "var(--text)",
                  lineHeight: 1.2,
                }}
              >
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom colours */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
          marginBottom: 12,
        }}
      >
        <ColourField
          label="Background"
          value={bg}
          onChange={(hex) => {
            setBg(hex);
            setActivePreset(null);
            setAdded(false);
          }}
        />
        <ColourField
          label="Accent"
          value={accent}
          onChange={(hex) => {
            setAccent(hex);
            setActivePreset(null);
            setAdded(false);
          }}
        />
      </div>

      {/* Gradient toggle */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: gradient ? 10 : 12,
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Gradient</div>
          <div className="muted" style={{ fontSize: 11 }}>
            Blend background into accent
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={gradient}
          aria-label="Gradient"
          onClick={() => {
            setGradient((g) => !g);
            setAdded(false);
          }}
          style={{
            width: 44,
            height: 24,
            flex: "0 0 auto",
            borderRadius: 999,
            border: "1px solid var(--border)",
            background: gradient ? "var(--accent)" : "var(--surface2)",
            position: "relative",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <span
            style={{
              position: "absolute",
              top: 2,
              left: gradient ? 22 : 2,
              width: 18,
              height: 18,
              borderRadius: "50%",
              background: gradient ? "var(--on-accent)" : "var(--muted)",
              transition: "left var(--motion)",
            }}
          />
        </button>
      </div>

      {gradient && (
        <div style={{ marginBottom: 12 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 4,
            }}
          >
            <span className="label">Angle</span>
            <span className="chip">{angle} deg</span>
          </div>
          <input
            type="range"
            aria-label="Gradient angle"
            min={0}
            max={360}
            step={5}
            value={angle}
            onChange={(e) => {
              setAngle(Number(e.target.value));
              setAdded(false);
            }}
            style={{ width: "100%" }}
          />
        </div>
      )}

      <button
        type="button"
        className="btn"
        onClick={handleAdd}
        style={{ width: "100%" }}
      >
        {added ? "Added to Timeline" : "Add Background"}
      </button>
    </div>
  );
}
