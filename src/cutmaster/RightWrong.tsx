import { useEffect, useState, type ReactNode } from "react";

interface RightWrongProps {
  onAdd?: (t: string) => void;
}

/* ------------------------------------------------------------------ */
/* Small inline SVG icons (no emoji)                                   */
/* ------------------------------------------------------------------ */

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function XIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function SendIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3.4 20.4 21.8 12 3.4 3.6l-.01 6.53L14 12 3.39 13.87z" />
    </svg>
  );
}

function ReplayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function PlusIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Shared shell                                                        */
/* ------------------------------------------------------------------ */

function SceneCard({
  title,
  tag,
  description,
  preview,
  onReplay,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  tag: string;
  description: string;
  preview: ReactNode;
  onReplay?: () => void;
  addLabel: string;
  onAdd?: (t: string) => void;
  children: ReactNode;
}) {
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [added]);

  return (
    <section className="card overflow-hidden">
      <div className="flex items-start justify-between gap-2 px-3 pt-3">
        <div className="min-w-0">
          <h3 className="section-title truncate">{title}</h3>
          <p className="muted mt-0.5 text-[12px] leading-snug">{description}</p>
        </div>
        <span className="chip shrink-0">{tag}</span>
      </div>

      <div
        className="relative mx-3 mt-3 overflow-hidden rounded-[6px] border"
        style={{ borderColor: "var(--border)", background: "var(--surface2)" }}
      >
        {preview}
        {onReplay ? (
          <button
            type="button"
            onClick={onReplay}
            aria-label={`Replay ${title} preview`}
            className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-[6px] border backdrop-blur transition hover:brightness-110"
            style={{
              borderColor: "var(--border)",
              background: "var(--surface)",
              color: "var(--muted)",
            }}
          >
            <ReplayIcon />
          </button>
        ) : null}
      </div>

      <div className="space-y-2.5 px-3 py-3">{children}</div>

      <div className="px-3 pb-3">
        <button
          type="button"
          className="btn w-full"
          onClick={() => {
            onAdd?.(addLabel);
            setAdded(true);
          }}
        >
          {added ? <CheckIcon className="h-3.5 w-3.5" /> : <PlusIcon />}
          {added ? "Added to timeline" : "Add scene"}
        </button>
      </div>
    </section>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="label mb-1 block">{label}</span>
      <input
        className="field"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Right / Wrong                                                    */
/* ------------------------------------------------------------------ */

function RightWrongPreview({
  question,
  left,
  right,
  correctSide,
  replayKey,
}: {
  question: string;
  left: string;
  right: string;
  correctSide: "left" | "right";
  replayKey: number;
}) {
  const options = [
    { key: "left" as const, text: left, letter: "ক" },
    { key: "right" as const, text: right, letter: "খ" },
  ];

  return (
    <div key={replayKey} className="flex h-44 flex-col justify-center gap-2.5 px-3 py-3">
      <p
        className="rw-fade-up text-center text-[13px] font-bold leading-snug"
        style={{ color: "var(--text)", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
      >
        {question || "প্রশ্ন লিখুন"}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => {
          const isCorrect = opt.key === correctSide;
          return (
            <div
              key={opt.key}
              className={`relative rounded-[6px] border px-2.5 py-2.5 text-center ${
                isCorrect ? "rw-right-card" : "rw-wrong-card"
              }`}
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <span
                className="mx-auto flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                style={{
                  background: "var(--surface2)",
                  color: "var(--muted)",
                  fontFamily: '"Hind Siliguri", Inter, sans-serif',
                }}
              >
                {opt.letter}
              </span>
              <p
                className={`mt-1.5 truncate text-[12px] font-semibold ${isCorrect ? "" : "rw-wrong-text"}`}
                style={{ color: "var(--text)", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
              >
                {opt.text || "—"}
              </p>
              <span
                className={`absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white shadow ${
                  isCorrect ? "rw-badge-right" : "rw-badge-wrong"
                }`}
                style={{ background: isCorrect ? "#22a35a" : "#d64545" }}
              >
                {isCorrect ? <CheckIcon className="h-3 w-3" /> : <XIcon className="h-3 w-3" />}
              </span>
            </div>
          );
        })}
      </div>
      <p className="rw-verdict text-center text-[11px] font-bold uppercase tracking-widest" style={{ color: "#22a35a" }}>
        সঠিক উত্তর
      </p>
    </div>
  );
}

function RightWrongBuilder({ onAdd }: RightWrongProps) {
  const [question, setQuestion] = useState("কোষের পাওয়ার হাউস কোনটি?");
  const [left, setLeft] = useState("মাইটোকন্ড্রিয়া");
  const [right, setRight] = useState("রাইবোসোম");
  const [correctSide, setCorrectSide] = useState<"left" | "right">("left");
  const [replayKey, setReplayKey] = useState(0);

  const correctText = correctSide === "left" ? left : right;

  return (
    <SceneCard
      title="Right / Wrong"
      tag="Quiz"
      description="Two options: the wrong one shakes out, the right one pops with a tick."
      onReplay={() => setReplayKey((k) => k + 1)}
      preview={
        <RightWrongPreview
          question={question}
          left={left}
          right={right}
          correctSide={correctSide}
          replayKey={replayKey}
        />
      }
      addLabel={`Right/Wrong: ${question} — সঠিক: ${correctText}`}
      onAdd={onAdd}
    >
      <TextField label="Question" value={question} onChange={setQuestion} />
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Option ক" value={left} onChange={setLeft} />
        <TextField label="Option খ" value={right} onChange={setRight} />
      </div>
      <div>
        <span className="label mb-1 block">Correct option</span>
        <div
          className="grid grid-cols-2 gap-1 rounded-[6px] border p-1"
          style={{ borderColor: "var(--border)", background: "var(--surface2)" }}
          role="group"
          aria-label="Correct option"
        >
          {(["left", "right"] as const).map((side) => {
            const active = correctSide === side;
            return (
              <button
                key={side}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCorrectSide(side);
                  setReplayKey((k) => k + 1);
                }}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[4px] text-[12px] font-semibold transition"
                style={
                  active
                    ? { background: "#22a35a", color: "#fff" }
                    : { background: "transparent", color: "var(--muted)" }
                }
              >
                <CheckIcon className="h-3 w-3" />
                {side === "left" ? "ক সঠিক" : "খ সঠিক"}
              </button>
            );
          })}
        </div>
      </div>
    </SceneCard>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Switch                                                           */
/* ------------------------------------------------------------------ */

function SwitchPreview({
  offLabel,
  onLabel,
  offText,
  onText,
  on,
  onToggle,
}: {
  offLabel: string;
  onLabel: string;
  offText: string;
  onText: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex h-44 flex-col items-center justify-center gap-3 px-4 py-3">
      <div className="relative h-16 w-full max-w-[220px]">
        <div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-[6px] border px-3 text-center transition-all duration-300"
          style={{
            borderColor: "var(--border)",
            background: "var(--surface)",
            opacity: on ? 0 : 1,
            transform: on ? "translateY(8px) scale(.97)" : "translateY(0) scale(1)",
            pointerEvents: on ? "none" : "auto",
          }}
        >
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#d64545" }}>
            {offLabel || "আগে"}
          </span>
          <span
            className="mt-1 line-clamp-2 text-[13px] font-bold leading-snug"
            style={{ color: "var(--text)", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
          >
            {offText || "—"}
          </span>
        </div>
        <div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-[6px] border px-3 text-center transition-all duration-300"
          style={{
            borderColor: "#22a35a",
            background: "var(--surface)",
            boxShadow: "0 0 0 1px #22a35a inset",
            opacity: on ? 1 : 0,
            transform: on ? "translateY(0) scale(1)" : "translateY(-8px) scale(.97)",
            pointerEvents: on ? "auto" : "none",
          }}
        >
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#22a35a" }}>
            {onLabel || "পরে"}
          </span>
          <span
            className="mt-1 line-clamp-2 text-[13px] font-bold leading-snug"
            style={{ color: "var(--text)", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
          >
            {onText || "—"}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <span
          className="text-[11px] font-bold transition-colors"
          style={{ color: on ? "var(--muted)" : "#d64545", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
        >
          {offLabel || "আগে"}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Toggle switch preview"
          onClick={onToggle}
          className="relative h-8 w-14 shrink-0 rounded-full transition-colors duration-300"
          style={{ background: on ? "#22a35a" : "#c9cbd1" }}
        >
          <span
            className="absolute top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all duration-300"
            style={{
              left: on ? "26px" : "4px",
              color: on ? "#22a35a" : "#d64545",
            }}
          >
            {on ? <CheckIcon className="h-3.5 w-3.5" /> : <XIcon className="h-3.5 w-3.5" />}
          </span>
        </button>
        <span
          className="text-[11px] font-bold transition-colors"
          style={{ color: on ? "#22a35a" : "var(--muted)", fontFamily: '"Hind Siliguri", Inter, sans-serif' }}
        >
          {onLabel || "পরে"}
        </span>
      </div>
      <p className="muted text-[11px]">Tap the switch, or watch it flip on its own.</p>
    </div>
  );
}

function SwitchBuilder({ onAdd }: RightWrongProps) {
  const [offLabel, setOffLabel] = useState("ভুল ধারণা");
  const [onLabel, setOnLabel] = useState("সঠিক ধারণা");
  const [offText, setOffText] = useState("শুধু পড়লেই মনে থাকে");
  const [onText, setOnText] = useState("MCQ প্র্যাকটিসেই মনে থাকে");
  const [on, setOn] = useState(false);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => setOn((v) => !v), 1900);
    return () => window.clearInterval(timer);
  }, [auto]);

  return (
    <SceneCard
      title="Switch"
      tag="Toggle"
      description="A switch flips the scene from one state to the other — before/after, wrong/right."
      preview={
        <SwitchPreview
          offLabel={offLabel}
          onLabel={onLabel}
          offText={offText}
          onText={onText}
          on={on}
          onToggle={() => {
            setAuto(false);
            setOn((v) => !v);
          }}
        />
      }
      addLabel={`Switch: ${offLabel} "${offText}" → ${onLabel} "${onText}"`}
      onAdd={onAdd}
    >
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Off label" value={offLabel} onChange={setOffLabel} />
        <TextField label="On label" value={onLabel} onChange={setOnLabel} />
      </div>
      <TextField label="Off text" value={offText} onChange={setOffText} />
      <TextField label="On text" value={onText} onChange={setOnText} />
      <label className="flex cursor-pointer items-center justify-between gap-2">
        <span className="label">Auto-flip preview</span>
        <button
          type="button"
          role="switch"
          aria-checked={auto}
          aria-label="Auto-flip preview"
          onClick={() => setAuto((v) => !v)}
          className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
          style={{ background: auto ? "var(--accent)" : "#c9cbd1" }}
        >
          <span
            className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
            style={{ left: auto ? "22px" : "2px" }}
          />
        </button>
      </label>
    </SceneCard>
  );
}

/* ------------------------------------------------------------------ */
/* 3. WriteSend chat                                                   */
/* ------------------------------------------------------------------ */

function useChatTimeline(message: string, reply: string, replayKey: number) {
  const [tick, setTick] = useState(0);

  // Timeline (in ticks of 85ms):
  // type message -> pause -> send -> reply typing dots -> reply -> hold -> loop
  const typeTicks = Math.max(message.length, 1);
  const sendAt = typeTicks + 7;
  const dotsAt = sendAt + 5;
  const replyAt = dotsAt + 12;
  const total = replyAt + 26;

  useEffect(() => {
    setTick(0);
    const timer = window.setInterval(() => {
      setTick((t) => (t >= total ? 0 : t + 1));
    }, 85);
    return () => window.clearInterval(timer);
  }, [message, reply, replayKey, total]);

  return {
    typed: message.slice(0, Math.min(tick, message.length)),
    typing: tick < sendAt,
    sent: tick >= sendAt,
    showDots: tick >= dotsAt && tick < replyAt,
    showReply: tick >= replyAt,
  };
}

function WriteSendPreview({
  contact,
  message,
  reply,
  replayKey,
}: {
  contact: string;
  message: string;
  reply: string;
  replayKey: number;
}) {
  const { typed, typing, sent, showDots, showReply } = useChatTimeline(message, reply, replayKey);
  const initial = (contact.trim().charAt(0) || "A").toUpperCase();

  return (
    <div className="flex h-52 flex-col" style={{ fontFamily: '"Hind Siliguri", Inter, sans-serif' }}>
      {/* Chat header */}
      <div
        className="flex items-center gap-2 border-b px-3 py-2"
        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}
        >
          {initial}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-bold leading-tight" style={{ color: "var(--text)" }}>
            {contact || "ATLAS"}
          </span>
          <span className="block text-[10px] leading-tight" style={{ color: "#22a35a" }}>
            {showDots ? "typing..." : "online"}
          </span>
        </span>
      </div>

      {/* Messages */}
      <div className="flex flex-1 flex-col justify-end gap-1.5 px-3 py-2.5">
        {sent && message ? (
          <div className="rw-bubble-in max-w-[82%] self-end rounded-[10px] rounded-br-[3px] px-2.5 py-1.5 shadow-sm" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
            <p className="text-[12px] font-medium leading-snug">{message}</p>
            <p className="mt-0.5 flex items-center justify-end gap-1 text-[9px] font-semibold opacity-80">
              <span>now</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3" aria-hidden="true">
                <path d="m2 13 4 4L14 9" />
                <path d="m10 17 2 2 8-8" />
              </svg>
            </p>
          </div>
        ) : null}

        {showDots ? (
          <div
            className="rw-bubble-in flex items-center gap-1 self-start rounded-[10px] rounded-bl-[3px] border px-2.5 py-2 shadow-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            aria-label="Typing"
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="rw-dot h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--muted)", animationDelay: `${i * 0.18}s` }}
              />
            ))}
          </div>
        ) : null}

        {showReply && reply ? (
          <div
            className="rw-bubble-in max-w-[82%] self-start rounded-[10px] rounded-bl-[3px] border px-2.5 py-1.5 shadow-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            <p className="text-[12px] font-medium leading-snug">{reply}</p>
          </div>
        ) : null}
      </div>

      {/* Composer */}
      <div className="flex items-center gap-2 px-3 pb-3">
        <div
          className="flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-full border px-3"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          {typing ? (
            <span className="truncate text-[12px]" style={{ color: "var(--text)" }}>
              {typed}
              <span className="rw-caret ml-0.5 inline-block h-3.5 w-[2px] translate-y-[3px]" style={{ background: "var(--accent)" }} />
            </span>
          ) : (
            <span className="truncate text-[12px]" style={{ color: "var(--muted)" }}>
              Message
            </span>
          )}
        </div>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
            typing && typed ? "scale-105" : "scale-100"
          }`}
          style={{
            background: typing && typed ? "var(--accent)" : "var(--surface)",
            color: typing && typed ? "var(--on-accent)" : "var(--muted)",
            border: "1px solid var(--border)",
          }}
        >
          <SendIcon className="h-4 w-4 translate-x-[1px]" />
        </span>
      </div>
    </div>
  );
}

function WriteSendBuilder({ onAdd }: RightWrongProps) {
  const [contact, setContact] = useState("ATLAS স্যার");
  const [message, setMessage] = useState("স্যার, এই টপিকটা বুঝিনি");
  const [reply, setReply] = useState("ভিডিওটা দেখো, সহজ হয়ে যাবে");
  const [replayKey, setReplayKey] = useState(0);

  return (
    <SceneCard
      title="WriteSend Chat"
      tag="Chat"
      description="A message types itself, sends, then the reply lands after typing dots."
      onReplay={() => setReplayKey((k) => k + 1)}
      preview={<WriteSendPreview contact={contact} message={message} reply={reply} replayKey={replayKey} />}
      addLabel={`WriteSend Chat (${contact}): "${message}" → "${reply}"`}
      onAdd={onAdd}
    >
      <TextField label="Contact name" value={contact} onChange={setContact} />
      <TextField label="Message to write + send" value={message} onChange={setMessage} />
      <TextField label="Reply" value={reply} onChange={setReply} placeholder="Leave empty for no reply" />
    </SceneCard>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

const SCOPED_CSS = `
@keyframes rw-fade-up{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:translateY(0)}}
.rw-fade-up{animation:rw-fade-up .45s ease both}
@keyframes rw-wrong-card{0%,18%{border-color:var(--border);transform:translateX(0);opacity:1}
 24%{transform:translateX(-4px)}30%{transform:translateX(4px)}36%{transform:translateX(-3px)}
 42%,88%{border-color:#d64545;transform:translateX(0);opacity:.55}
 100%{border-color:var(--border);transform:translateX(0);opacity:1}}
.rw-wrong-card{animation:rw-wrong-card 3.8s ease infinite}
@keyframes rw-right-card{0%,44%{border-color:var(--border);transform:scale(1);box-shadow:none}
 54%{transform:scale(1.06)}62%,88%{border-color:#22a35a;transform:scale(1.03);box-shadow:0 0 0 1px #22a35a inset}
 100%{border-color:var(--border);transform:scale(1);box-shadow:none}}
.rw-right-card{animation:rw-right-card 3.8s ease infinite}
@keyframes rw-badge-wrong{0%,20%{opacity:0;transform:scale(.4)}28%,88%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.4)}}
.rw-badge-wrong{animation:rw-badge-wrong 3.8s ease infinite}
@keyframes rw-badge-right{0%,46%{opacity:0;transform:scale(.4)}56%{opacity:1;transform:scale(1.25)}64%,88%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.4)}}
.rw-badge-right{animation:rw-badge-right 3.8s ease infinite}
@keyframes rw-wrong-text{0%,24%{text-decoration:none}32%,88%{text-decoration:line-through}100%{text-decoration:none}}
.rw-wrong-text{animation:rw-wrong-text 3.8s ease infinite}
@keyframes rw-verdict{0%,50%{opacity:0;transform:translateY(4px)}62%,88%{opacity:1;transform:translateY(0)}100%{opacity:0}}
.rw-verdict{animation:rw-verdict 3.8s ease infinite}
@keyframes rw-bubble-in{0%{opacity:0;transform:translateY(8px) scale(.95)}100%{opacity:1;transform:translateY(0) scale(1)}}
.rw-bubble-in{animation:rw-bubble-in .32s cubic-bezier(.2,1.3,.3,1) both}
@keyframes rw-dot{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-3px);opacity:1}}
.rw-dot{animation:rw-dot 1s ease infinite}
@keyframes rw-caret{0%,45%{opacity:1}50%,95%{opacity:0}100%{opacity:1}}
.rw-caret{animation:rw-caret .9s steps(1) infinite}
@media (prefers-reduced-motion:reduce){
 .rw-fade-up,.rw-wrong-card,.rw-right-card,.rw-badge-wrong,.rw-badge-right,.rw-wrong-text,.rw-verdict,.rw-bubble-in,.rw-dot,.rw-caret{animation:none}
}
`;

export default function RightWrong({ onAdd }: RightWrongProps) {
  return (
    <div className="space-y-3">
      <style>{SCOPED_CSS}</style>
      <div>
        <h2 className="section-title">Scene Builders</h2>
        <p className="muted mt-0.5 text-[12px] leading-snug">
          Right/Wrong, Switch and WriteSend chat scenes. Edit the text, watch the preview, then add to the timeline.
        </p>
      </div>
      <RightWrongBuilder onAdd={onAdd} />
      <SwitchBuilder onAdd={onAdd} />
      <WriteSendBuilder onAdd={onAdd} />
    </div>
  );
}
