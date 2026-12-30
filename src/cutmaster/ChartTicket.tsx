import { useId, useMemo, useState } from "react";
import type { CSSProperties } from "react";

export interface ChartTicketProps {
  onAdd?: (t: string) => void;
}

type Tab = "chart" | "ticket";
type Orientation = "vertical" | "horizontal";
type TicketStyle = "ticket" | "price";

interface Bar {
  id: number;
  label: string;
  value: number;
  color: string;
}

const PALETTE = ["#FF8A50", "#793CD5", "#16A34A", "#2563EB", "#DC2626", "#F59E0B", "#0D9488", "#DB2777"];
const CURRENCIES = ["\u09F3", "Tk", "$", "\u20B9"];
const MAX_BARS = 8;
const MIN_BARS = 2;

let nextId = 100;

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

function money(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : "0";
}

const sectionLabel: CSSProperties = { display: "block", marginBottom: 6 };

export default function ChartTicket({ onAdd }: ChartTicketProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [tab, setTab] = useState<Tab>("chart");
  const [added, setAdded] = useState<string | null>(null);

  // ---- Chart state ----
  const [chartTitle, setChartTitle] = useState("Marks by subject");
  const [unit, setUnit] = useState("");
  const [orientation, setOrientation] = useState<Orientation>("vertical");
  const [showValues, setShowValues] = useState(true);
  const [animKey, setAnimKey] = useState(0);
  const [bars, setBars] = useState<Bar[]>([
    { id: 1, label: "Biology", value: 92, color: PALETTE[2] },
    { id: 2, label: "Chemistry", value: 78, color: PALETTE[0] },
    { id: 3, label: "Physics", value: 64, color: PALETTE[3] },
    { id: 4, label: "English", value: 85, color: PALETTE[1] },
  ]);

  const maxValue = useMemo(() => Math.max(1, ...bars.map((b) => Math.abs(b.value))), [bars]);
  const total = useMemo(() => bars.reduce((s, b) => s + (Number.isFinite(b.value) ? b.value : 0), 0), [bars]);

  const updateBar = (id: number, patch: Partial<Bar>) =>
    setBars((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const addBar = () => {
    if (bars.length >= MAX_BARS) return;
    nextId += 1;
    setBars((prev) => [
      ...prev,
      { id: nextId, label: `Item ${prev.length + 1}`, value: 50, color: PALETTE[prev.length % PALETTE.length] },
    ]);
  };

  const removeBar = (id: number) => {
    if (bars.length <= MIN_BARS) return;
    setBars((prev) => prev.filter((b) => b.id !== id));
  };

  const sortBars = (dir: 1 | -1) =>
    setBars((prev) => [...prev].sort((a, b) => (a.value - b.value) * dir));

  // ---- Ticket / price state ----
  const [ticketStyle, setTicketStyle] = useState<TicketStyle>("ticket");
  const [eventName, setEventName] = useState("ATLAS Medical Batch");
  const [venue, setVenue] = useState("Full course access");
  const [date, setDate] = useState("01 Jan 2027");
  const [time, setTime] = useState("7:00 PM");
  const [seat, setSeat] = useState("Batch A");
  const [code, setCode] = useState("ATLAS-2027");
  const [badge, setBadge] = useState("Limited seat");
  const [currency, setCurrency] = useState(CURRENCIES[0]);
  const [price, setPrice] = useState(4999);
  const [oldPrice, setOldPrice] = useState(7999);
  const [accent, setAccent] = useState(PALETTE[0]);
  const [perks, setPerks] = useState("Live classes\nPagewise MCQ bank\nModel tests");

  const discount = oldPrice > price && oldPrice > 0 ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
  const perkList = perks.split("\n").map((p) => p.trim()).filter(Boolean).slice(0, 5);
  const barcode = useMemo(() => {
    const src = (code.trim() || "ATLAS").split("");
    return Array.from({ length: 36 }, (_, i) => {
      const c = src[i % src.length].charCodeAt(0);
      return 1 + ((c * (i + 3)) % 3);
    });
  }, [code]);

  const fireAdd = (key: string, text: string) => {
    onAdd?.(text);
    setAdded(key);
    window.setTimeout(() => setAdded((cur) => (cur === key ? null : cur)), 1600);
  };

  const addChart = () => {
    const parts = bars.map((b) => `${b.label.trim() || "Item"} ${fmt(b.value)}${unit}`).join(", ");
    fireAdd("chart", `Chart (${orientation}): ${chartTitle.trim() || "Chart"} — ${parts}`);
  };

  const addTicket = () => {
    const kind = ticketStyle === "ticket" ? "Ticket" : "Price card";
    const off = discount > 0 ? ` (${discount}% off, was ${currency}${money(oldPrice)})` : "";
    fireAdd(
      "ticket",
      `${kind}: ${eventName.trim() || "Event"} — ${currency}${money(price)}${off} · ${date} ${time} · ${seat}`,
    );
  };

  const tabBtn = (active: boolean): CSSProperties => ({
    flex: 1,
    height: 32,
    borderRadius: 6,
    border: "1px solid var(--border)",
    background: active ? "var(--text)" : "var(--surface2)",
    color: active ? "var(--surface)" : "var(--muted)",
    fontWeight: 650,
    fontSize: 13,
    cursor: "pointer",
  });

  const chipBtn = (active: boolean): CSSProperties => ({
    padding: "4px 10px",
    borderRadius: 999,
    border: "1px solid var(--border)",
    background: active ? "var(--accent)" : "var(--surface2)",
    color: active ? "var(--on-accent)" : "var(--muted)",
    fontWeight: 600,
    fontSize: 12,
    cursor: "pointer",
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
      <style>{`
        @keyframes ct-grow-y { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        @keyframes ct-grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes ct-pop { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
        .ct-bar-y { transform-origin: bottom; animation: ct-grow-y .65s cubic-bezier(.22,1,.36,1) both; }
        .ct-bar-x { transform-origin: left; animation: ct-grow-x .65s cubic-bezier(.22,1,.36,1) both; }
        .ct-pop { animation: ct-pop .45s cubic-bezier(.22,1,.36,1) both; }
        .ct-color { width: 26px; height: 26px; padding: 0; border: 1px solid var(--border); border-radius: 6px; background: none; cursor: pointer; flex: none; }
        .ct-color::-webkit-color-swatch-wrapper { padding: 2px; }
        .ct-color::-webkit-color-swatch { border: none; border-radius: 4px; }
      `}</style>

      <div>
        <div className="section-title">Chart &amp; Ticket</div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          Editable bar chart, or a ticket / price card for offers and batches.
        </div>
      </div>

      <div style={{ display: "flex", gap: 6 }} role="tablist" aria-label="Builder type">
        <button type="button" role="tab" aria-selected={tab === "chart"} style={tabBtn(tab === "chart")} onClick={() => setTab("chart")}>
          Bar chart
        </button>
        <button type="button" role="tab" aria-selected={tab === "ticket"} style={tabBtn(tab === "ticket")} onClick={() => setTab("ticket")}>
          Ticket / Price
        </button>
      </div>

      {tab === "chart" ? (
        <>
          {/* Chart preview */}
          <div className="card" style={{ padding: 14, background: "var(--surface2)", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 14, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {chartTitle.trim() || "Chart title"}
              </div>
              <div className="muted" style={{ fontSize: 11, flex: "none" }}>
                Total {fmt(total)}{unit}
              </div>
            </div>

            {orientation === "vertical" ? (
              <div key={animKey} style={{ position: "relative", marginTop: 12 }}>
                {[0.25, 0.5, 0.75, 1].map((f) => (
                  <div
                    key={f}
                    style={{
                      position: "absolute", left: 0, right: 0, bottom: `${f * 120 + 22}px`,
                      borderTop: "1px dashed var(--border)", pointerEvents: "none",
                    }}
                  />
                ))}
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 142, position: "relative" }}>
                  {bars.map((b, i) => (
                    <div key={b.id} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                      {showValues && (
                        <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4, whiteSpace: "nowrap" }}>
                          {fmt(b.value)}{unit}
                        </div>
                      )}
                      <div
                        className="ct-bar-y"
                        style={{
                          width: "100%", maxWidth: 44,
                          height: `${Math.max(3, (Math.abs(b.value) / maxValue) * 104)}px`,
                          background: `linear-gradient(180deg, ${b.color}, ${b.color}CC)`,
                          borderRadius: "6px 6px 2px 2px",
                          animationDelay: `${i * 70}ms`,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8, borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                  {bars.map((b) => (
                    <div key={b.id} className="muted" style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {b.label.trim() || "Item"}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div key={animKey} style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                {bars.map((b, i) => (
                  <div key={b.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="muted" style={{ width: 64, flex: "none", fontSize: 11, textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {b.label.trim() || "Item"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, height: 16, borderRadius: 4, background: "var(--surface)", overflow: "hidden" }}>
                      <div
                        className="ct-bar-x"
                        style={{
                          height: "100%",
                          width: `${Math.max(2, (Math.abs(b.value) / maxValue) * 100)}%`,
                          background: `linear-gradient(90deg, ${b.color}CC, ${b.color})`,
                          borderRadius: 4,
                          animationDelay: `${i * 70}ms`,
                        }}
                      />
                    </div>
                    {showValues && (
                      <div style={{ width: 44, flex: "none", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>
                        {fmt(b.value)}{unit}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Chart controls */}
          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-ctitle`}>Title</label>
              <input id={`${uid}-ctitle`} className="field" value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} placeholder="Chart title" />
            </div>
            <div style={{ width: 64, flex: "none" }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-unit`}>Unit</label>
              <input id={`${uid}-unit`} className="field" value={unit} maxLength={4} onChange={(e) => setUnit(e.target.value)} placeholder="%, marks" />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <button type="button" style={chipBtn(orientation === "vertical")} onClick={() => setOrientation("vertical")}>Vertical</button>
            <button type="button" style={chipBtn(orientation === "horizontal")} onClick={() => setOrientation("horizontal")}>Horizontal</button>
            <button type="button" style={chipBtn(showValues)} aria-pressed={showValues} onClick={() => setShowValues((v) => !v)}>Values</button>
            <button type="button" className="btn2" style={{ height: 26, padding: "0 10px", fontSize: 12 }} onClick={() => sortBars(-1)}>Sort high-low</button>
            <button type="button" className="btn2" style={{ height: 26, padding: "0 10px", fontSize: 12 }} onClick={() => setAnimKey((k) => k + 1)}>Replay</button>
          </div>

          <div>
            <span className="label" style={sectionLabel}>Bars ({bars.length}/{MAX_BARS})</span>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {bars.map((b) => (
                <div key={b.id} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    type="color"
                    className="ct-color"
                    value={b.color}
                    aria-label={`Colour for ${b.label || "bar"}`}
                    onChange={(e) => updateBar(b.id, { color: e.target.value })}
                  />
                  <input
                    className="field"
                    style={{ flex: 1, minWidth: 0 }}
                    value={b.label}
                    aria-label="Bar label"
                    placeholder="Label"
                    onChange={(e) => updateBar(b.id, { label: e.target.value })}
                  />
                  <input
                    className="field"
                    style={{ width: 72, flex: "none" }}
                    type="number"
                    value={Number.isFinite(b.value) ? b.value : ""}
                    aria-label={`Value for ${b.label || "bar"}`}
                    onChange={(e) => updateBar(b.id, { value: e.target.value === "" ? 0 : Number(e.target.value) })}
                  />
                  <button
                    type="button"
                    className="btn2"
                    style={{ height: 32, width: 32, padding: 0, flex: "none", opacity: bars.length <= MIN_BARS ? 0.4 : 1 }}
                    disabled={bars.length <= MIN_BARS}
                    aria-label={`Remove ${b.label || "bar"}`}
                    title={bars.length <= MIN_BARS ? `Keep at least ${MIN_BARS} bars` : "Remove bar"}
                    onClick={() => removeBar(b.id)}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn2"
              style={{ marginTop: 8, width: "100%", opacity: bars.length >= MAX_BARS ? 0.4 : 1 }}
              disabled={bars.length >= MAX_BARS}
              onClick={addBar}
            >
              + Add bar
            </button>
          </div>

          <button type="button" className="btn" style={{ width: "100%" }} onClick={addChart}>
            {added === "chart" ? "Added to timeline" : "Add chart to timeline"}
          </button>
        </>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" style={chipBtn(ticketStyle === "ticket")} onClick={() => setTicketStyle("ticket")}>Ticket stub</button>
            <button type="button" style={chipBtn(ticketStyle === "price")} onClick={() => setTicketStyle("price")}>Price card</button>
            <span style={{ flex: 1 }} />
            {PALETTE.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Accent ${c}`}
                aria-pressed={accent === c}
                onClick={() => setAccent(c)}
                style={{
                  width: 22, height: 22, borderRadius: "50%", background: c, cursor: "pointer", flex: "none",
                  border: accent === c ? "2px solid var(--text)" : "2px solid transparent",
                }}
              />
            ))}
          </div>

          {/* Ticket / price preview */}
          <div style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 8, padding: 14 }}>
            {ticketStyle === "ticket" ? (
              <div key={`t-${accent}`} className="ct-pop" style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,.10)" }}>
                <div style={{ background: accent, color: "#fff", padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontWeight: 800, fontSize: 15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {eventName.trim() || "Event name"}
                  </div>
                  {badge.trim() && (
                    <span style={{ flex: "none", background: "rgba(255,255,255,.22)", borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>
                      {badge.trim()}
                    </span>
                  )}
                </div>
                <div style={{ padding: "12px 14px 4px" }}>
                  <div className="muted" style={{ fontSize: 12 }}>{venue.trim() || "Venue / detail"}</div>
                  <div style={{ display: "flex", gap: 14, marginTop: 10, flexWrap: "wrap" }}>
                    {[
                      ["Date", date],
                      ["Time", time],
                      ["Seat / Batch", seat],
                    ].map(([k, v]) => (
                      <div key={k} style={{ minWidth: 0 }}>
                        <div className="label" style={{ fontSize: 10 }}>{k}</div>
                        <div style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>{v.trim() || "—"}</div>
                      </div>
                    ))}
                    <div style={{ marginLeft: "auto", textAlign: "right" }}>
                      <div className="label" style={{ fontSize: 10 }}>Price</div>
                      <div style={{ fontWeight: 800, fontSize: 17, marginTop: 1, color: accent }}>
                        {currency}{money(price)}
                        {discount > 0 && (
                          <span className="muted" style={{ fontSize: 12, fontWeight: 600, textDecoration: "line-through", marginLeft: 6 }}>
                            {currency}{money(oldPrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div style={{ position: "relative", margin: "12px 0 0", borderTop: "2px dashed var(--border)" }}>
                  <span style={{ position: "absolute", left: -11, top: -11, width: 20, height: 20, borderRadius: "50%", background: "var(--surface2)", border: "1px solid var(--border)" }} />
                  <span style={{ position: "absolute", right: -11, top: -11, width: 20, height: 20, borderRadius: "50%", background: "var(--surface2)", border: "1px solid var(--border)" }} />
                </div>
                <div style={{ padding: "12px 14px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "stretch", gap: 1.5, height: 34, flex: 1, minWidth: 0 }} aria-hidden="true">
                    {barcode.map((w, i) => (
                      <span key={i} style={{ width: w, background: i % 4 === 3 ? "transparent" : "var(--text)", borderRadius: 1 }} />
                    ))}
                  </div>
                  <div style={{ textAlign: "right", flex: "none" }}>
                    <div className="label" style={{ fontSize: 10 }}>Code</div>
                    <div style={{ fontWeight: 700, fontSize: 13, letterSpacing: ".06em" }}>{code.trim() || "CODE"}</div>
                    {discount > 0 && <div style={{ fontSize: 11, fontWeight: 700, color: accent }}>{discount}% OFF</div>}
                  </div>
                </div>
              </div>
            ) : (
              <div key={`p-${accent}`} className="ct-pop" style={{ background: "var(--surface)", border: `2px solid ${accent}`, borderRadius: 14, padding: "16px 16px 14px", textAlign: "center", boxShadow: "0 8px 24px rgba(0,0,0,.10)", position: "relative", overflow: "hidden" }}>
                {badge.trim() && (
                  <span style={{ position: "absolute", top: 12, right: -34, transform: "rotate(35deg)", background: accent, color: "#fff", fontSize: 10, fontWeight: 800, letterSpacing: ".05em", padding: "3px 36px", textTransform: "uppercase" }}>
                    {badge.trim()}
                  </span>
                )}
                <div style={{ fontWeight: 800, fontSize: 16, padding: "0 18px" }}>{eventName.trim() || "Course name"}</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>{venue.trim() || "What is included"}</div>
                <div style={{ marginTop: 12, display: "flex", justifyContent: "center", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 850, fontSize: 34, lineHeight: 1, color: accent }}>{currency}{money(price)}</span>
                  {discount > 0 && (
                    <>
                      <span className="muted" style={{ fontSize: 15, textDecoration: "line-through" }}>{currency}{money(oldPrice)}</span>
                      <span style={{ background: accent, color: "#fff", borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 800 }}>
                        {discount}% OFF
                      </span>
                    </>
                  )}
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>
                  {date.trim()}{time.trim() ? ` · ${time.trim()}` : ""}{seat.trim() ? ` · ${seat.trim()}` : ""}
                </div>
                {perkList.length > 0 && (
                  <ul style={{ listStyle: "none", margin: "12px 0 0", padding: "12px 0 0", borderTop: "1px solid var(--border)", textAlign: "left", display: "flex", flexDirection: "column", gap: 6 }}>
                    {perkList.map((p) => (
                      <li key={p} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }} aria-hidden="true">
                          <path d="M4 12.5l5 5L20 6.5" />
                        </svg>
                        <span style={{ minWidth: 0 }}>{p}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Ticket controls */}
          <div>
            <label className="label" style={sectionLabel} htmlFor={`${uid}-event`}>
              {ticketStyle === "ticket" ? "Event name" : "Course / product name"}
            </label>
            <input id={`${uid}-event`} className="field" value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="Name" />
          </div>
          <div>
            <label className="label" style={sectionLabel} htmlFor={`${uid}-venue`}>Detail line</label>
            <input id={`${uid}-venue`} className="field" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Venue or short detail" />
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-date`}>Date</label>
              <input id={`${uid}-date`} className="field" value={date} onChange={(e) => setDate(e.target.value)} placeholder="01 Jan 2027" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-time`}>Time</label>
              <input id={`${uid}-time`} className="field" value={time} onChange={(e) => setTime(e.target.value)} placeholder="7:00 PM" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-seat`}>Seat / Batch</label>
              <input id={`${uid}-seat`} className="field" value={seat} onChange={(e) => setSeat(e.target.value)} placeholder="Batch A" />
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
            <div style={{ width: 76, flex: "none" }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-cur`}>Currency</label>
              <select id={`${uid}-cur`} className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-price`}>Price</label>
              <input
                id={`${uid}-price`} className="field" type="number" min={0} value={price}
                onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-old`}>Old price</label>
              <input
                id={`${uid}-old`} className="field" type="number" min={0} value={oldPrice}
                onChange={(e) => setOldPrice(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>
          {discount > 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              Discount <strong style={{ color: "var(--text)" }}>{discount}%</strong> — student saves {currency}{money(oldPrice - price)}.
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 12 }}>Set an old price above the price to show a discount badge.</div>
          )}

          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-badge`}>Badge</label>
              <input id={`${uid}-badge`} className="field" value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="Limited seat" />
            </div>
            {ticketStyle === "ticket" && (
              <div style={{ flex: 1, minWidth: 0 }}>
                <label className="label" style={sectionLabel} htmlFor={`${uid}-code`}>Ticket code</label>
                <input id={`${uid}-code`} className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ATLAS-2027" />
              </div>
            )}
          </div>

          {ticketStyle === "price" && (
            <div>
              <label className="label" style={sectionLabel} htmlFor={`${uid}-perks`}>Included (one per line, max 5)</label>
              <textarea id={`${uid}-perks`} className="field" rows={3} value={perks} onChange={(e) => setPerks(e.target.value)} />
            </div>
          )}

          <button type="button" className="btn" style={{ width: "100%" }} onClick={addTicket}>
            {added === "ticket"
              ? "Added to timeline"
              : ticketStyle === "ticket"
                ? "Add ticket to timeline"
                : "Add price card to timeline"}
          </button>
        </>
      )}
    </div>
  );
}
