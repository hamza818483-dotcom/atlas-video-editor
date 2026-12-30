/**
 * MotionPilotPanel — transitions, screen recorder, sizes, script→clips,
 * captions, voice/SRT, green screen, filters, icons, shapes, text/SFX,
 * reels presets, ending card, quick tools, 3D carousel.
 *
 * Props (all optional, panel works standalone):
 *   onAdd(title, track?)  — add a clip to the timeline
 *   setTransition(id)     — set the project transition
 *   setSubtitle(updater)  — patch subtitle style (same shape as App)
 *   transition            — currently selected transition id
 *   onSize(w, h, label)   — composition size changed
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SubtitleStyle, TrackKind } from '../types';
import {
  CAROUSEL_MODES, FILTERS, GREEN_PRESETS, ICONS, QUICK_TOOLS, REELS_PRESETS,
  SHAPES, SFX_PRESETS, SIZES, TEXT_ANIMS, TRANSITIONS,
  buildSrt, cuesFromText, detectLang, downloadBlob, downloadText, pickColour,
  playSfx, recorderMime, scriptToClips, speak, speechRecognitionCtor,
  splitWords, stopSpeak,
  type CarouselMode, type ScriptClip, type SpeechRecognitionLike,
} from '../lib/motionpilot';

export interface MotionPilotPanelProps {
  onAdd?: (title: string, track?: TrackKind) => void;
  setTransition?: (transition: string) => void;
  setSubtitle?: (
    next: SubtitleStyle | ((prev: SubtitleStyle) => SubtitleStyle),
  ) => void;
  transition?: string;
  onSize?: (width: number, height: number, label: string) => void;
}

const TABS = [
  'Transitions', 'Record', 'Size', 'Script', 'Captions', 'Voice',
  'Colour', 'Icons', 'Text', '3D', 'Tools',
] as const;
type Tab = (typeof TABS)[number];

const chip = (on: boolean) =>
  `rounded-full px-3 py-1.5 text-xs font-semibold transition ${
    on ? 'bg-gray-900 text-white' : 'bg-gray-100 dark:bg-[#181A1F] text-gray-700 dark:text-gray-300 hover:bg-gray-200'
  }`;
const tile =
  'rounded-xl border border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] p-2 text-left transition hover:border-green-500 hover:shadow-sm';
const input =
  'w-full rounded-lg border border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] px-3 py-2 text-sm text-gray-900 dark:text-gray-100 outline-none focus:border-green-500';
const label = 'text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <h3 className={label}>{title}</h3>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Toggle({
  text, on, onChange,
}: { text: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className={chip(on)}>
      {text}
    </button>
  );
}

export default function MotionPilotPanel({
  onAdd, setTransition, setSubtitle, transition, onSize,
}: MotionPilotPanelProps) {
  const [tab, setTab] = useState<Tab>('Transitions');
  const [status, setStatus] = useState('');
  const add = (title: string, track: TrackKind = 'graphic') => {
    onAdd?.(title, track);
    setStatus(`Added: ${title}`);
  };

  /* ---------------- Transitions ---------------- */
  const [picked, setPicked] = useState(transition ?? 'fade');
  const [transDur, setTransDur] = useState(0.5);
  const applyTransition = (id: string, name: string) => {
    setPicked(id);
    setTransition?.(id);
    setStatus(`Transition: ${name} · ${transDur.toFixed(2)}s`);
  };

  /* ---------------- Screen recorder ---------------- */
  const [recOn, setRecOn] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [recUrl, setRecUrl] = useState('');
  const [recSize, setRecSize] = useState(0);
  const [fx, setFx] = useState({
    highlight: true, ripple: true, pulse: false, spotlight: false, autoZoom: false,
  });
  const [cursor, setCursor] = useState({ x: 50, y: 50 });
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopRec = () => {
    recRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (timerRef.current) window.clearInterval(timerRef.current);
    setRecOn(false);
  };

  const startRec = async () => {
    try {
      const md = navigator.mediaDevices as MediaDevices & {
        getDisplayMedia: (c: unknown) => Promise<MediaStream>;
      };
      let stream: MediaStream;
      try {
        stream = await md.getDisplayMedia({ video: { cursor: 'always' }, audio: true });
      } catch {
        stream = await md.getDisplayMedia({ video: { cursor: 'always' }, audio: false });
      }
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = recorderMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setRecSize(blob.size);
        setRecUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
        setStatus('Recording ready');
      };
      stream.getVideoTracks()[0]?.addEventListener('ended', stopRec);
      recRef.current = rec;
      rec.start(500);
      setRecSec(0);
      setRecOn(true);
      setStatus('Recording…');
      timerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      setStatus('Screen share cancelled / not allowed');
    }
  };

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const onPreviewMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setCursor({
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
    });
  };
  const onPreviewClick = () => {
    if (!fx.ripple) return;
    const id = Date.now();
    setRipples((r) => [...r.slice(-5), { id, x: cursor.x, y: cursor.y }]);
    setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 700);
  };

  /* ---------------- Size ---------------- */
  const [sizeId, setSizeId] = useState('9-16');
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);
  const size = sizeId === 'custom'
    ? { label: 'Custom', width: customW, height: customH }
    : SIZES.find((s) => s.id === sizeId) ?? SIZES[0];
  const applySize = () => {
    onSize?.(size.width, size.height, size.label);
    add(`Size ${size.label} ${size.width}×${size.height}`);
  };

  /* ---------------- Script → clips ---------------- */
  const [script, setScript] = useState('');
  const [clips, setClips] = useState<ScriptClip[]>([]);

  /* ---------------- Captions + Voice/SRT (shared text) ---------------- */
  const [text, setText] = useState('');
  const [lang, setLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const [listening, setListening] = useState(false);
  const [wordIdx, setWordIdx] = useState(-1);
  const [wpm, setWpm] = useState(150);
  const [srt, setSrt] = useState('');
  const srRef = useRef<SpeechRecognitionLike | null>(null);
  const playRef = useRef<number | null>(null);
  const srSupported = useMemo(() => speechRecognitionCtor() !== null, []);
  const words = useMemo(() => splitWords(text), [text]);

  const toggleListen = () => {
    if (listening) { srRef.current?.stop(); return; }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    const sr = new Ctor();
    sr.lang = lang;
    sr.interimResults = true;
    sr.continuous = true;
    sr.onresult = (e) => {
      let final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
      }
      if (final) setText((t) => `${t} ${final}`.trim());
    };
    sr.onerror = () => setStatus('Mic error — check permission');
    sr.onend = () => setListening(false);
    srRef.current = sr;
    sr.start();
    setListening(true);
    setStatus(`Listening (${lang})…`);
  };

  const playWords = () => {
    if (playRef.current) window.clearInterval(playRef.current);
    if (!words.length) return;
    let i = 0;
    setWordIdx(0);
    playRef.current = window.setInterval(() => {
      i += 1;
      if (i >= words.length) {
        if (playRef.current) window.clearInterval(playRef.current);
        setWordIdx(-1);
      } else setWordIdx(i);
    }, 60000 / wpm);
  };
  useEffect(() => () => {
    if (playRef.current) window.clearInterval(playRef.current);
    srRef.current?.stop();
  }, []);

  const sendCaption = () => {
    const chunk = words.slice(0, 8).join(' ');
    if (!chunk) return;
    setSubtitle?.((p) => ({ ...p, small: chunk, hero: words[words.length - 1] ?? p.hero }));
    add(`Caption: ${chunk.slice(0, 40)}`, 'text');
  };

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState('');
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);
  const langVoices = voices.filter((v) => v.lang.startsWith(lang.slice(0, 2)));

  const makeSrt = () => {
    const out = buildSrt(cuesFromText(text, wpm));
    setSrt(out);
    setStatus(out ? `SRT ready · ${cuesFromText(text, wpm).length} cues` : 'Text empty');
  };

  /* ---------------- Colour: green screen + filters ---------------- */
  const [keyColour, setKeyColour] = useState('#00B140');
  const [tolerance, setTolerance] = useState(40);
  const [filterId, setFilterId] = useState('none');

  /* ---------------- Icons ---------------- */
  const [iconQ, setIconQ] = useState('');
  const icons = ICONS.filter((i) =>
    `${i.name} ${i.tags}`.toLowerCase().includes(iconQ.trim().toLowerCase()));

  /* ---------------- Ending card ---------------- */
  const [brand, setBrand] = useState('ATLAS');
  const [brandLine, setBrandLine] = useState('Medical Preparation');
  const [cardBg, setCardBg] = useState('#111827');

  /* ---------------- 3D carousel ---------------- */
  const [mode, setMode] = useState<CarouselMode>('ring');
  const [spin, setSpin] = useState(true);
  const [spinSec, setSpinSec] = useState(14);
  const cards = ['Bio', 'Chem', 'Physics', 'GK', 'English', 'Math', 'Exam', 'Result'];
  const cardTransform = (i: number) => {
    const a = (360 / cards.length) * i;
    switch (mode) {
      case 'globe': return `rotateY(${a}deg) rotateX(${i % 2 ? 24 : -24}deg) translateZ(150px)`;
      case 'orbit': return `rotate(${a}deg) translateX(150px) rotate(${-a}deg)`;
      case 'helix': return `rotateY(${a}deg) translateZ(130px) translateY(${(i - 3.5) * 26}px)`;
      default: return `rotateY(${a}deg) translateZ(160px)`;
    }
  };

  return (
    <section className="card p-4" aria-label="MotionPilot">
      <style>{`
        @keyframes mp-spin { from { transform: rotateY(0); } to { transform: rotateY(360deg); } }
        @keyframes mp-ripple { from { transform: translate(-50%,-50%) scale(.3); opacity:.9; }
          to { transform: translate(-50%,-50%) scale(2.4); opacity:0; } }
        @keyframes mp-pulse { 0%,100% { transform: translate(-50%,-50%) scale(1); }
          50% { transform: translate(-50%,-50%) scale(1.35); } }
      `}</style>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">MotionPilot</h2>
        {status && <span className="truncate text-[11px] font-medium text-green-700">{status}</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="MotionPilot tools">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t}
            onClick={() => setTab(t)} className={chip(tab === t)}>{t}</button>
        ))}
      </div>

      {tab === 'Transitions' && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <span className={label}>Duration {transDur.toFixed(2)}s</span>
            <input type="range" min={0.1} max={2} step={0.05} value={transDur}
              onChange={(e) => setTransDur(Number(e.target.value))} className="flex-1" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {TRANSITIONS.map((t) => (
              <button key={t.id} type="button" onClick={() => applyTransition(t.id, t.label)}
                aria-pressed={picked === t.id}
                className={`${tile} ${picked === t.id ? 'border-green-600 ring-1 ring-green-600' : ''}`}>
                <span className="block h-10 rounded-md" style={{ background: t.preview }} />
                <span className="mt-1.5 block truncate text-[11px] font-semibold text-gray-800">{t.label}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'Record' && (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <Toggle text="Cursor highlight" on={fx.highlight}
              onChange={(v) => setFx({ ...fx, highlight: v })} />
            <Toggle text="Click ripple" on={fx.ripple}
              onChange={(v) => setFx({ ...fx, ripple: v })} />
            <Toggle text="Pulse" on={fx.pulse}
              onChange={(v) => setFx({ ...fx, pulse: v })} />
            <Toggle text="Spotlight" on={fx.spotlight}
              onChange={(v) => setFx({ ...fx, spotlight: v })} />
            <Toggle text="Auto zoom" on={fx.autoZoom}
              onChange={(v) => setFx({ ...fx, autoZoom: v })} />
          </div>

          <div onMouseMove={onPreviewMove} onClick={onPreviewClick}
            className="relative mt-3 h-44 cursor-crosshair overflow-hidden rounded-xl bg-gray-900"
            aria-label="Cursor overlay preview">
            <div className="absolute inset-0 grid place-items-center text-xs font-medium text-gray-400"
              style={{ transform: fx.autoZoom ? 'scale(1.6)' : 'scale(1)', transition: 'transform .4s',
                transformOrigin: `${cursor.x}% ${cursor.y}%` }}>
              Overlay preview — move / click
            </div>
            {fx.spotlight && (
              <div className="pointer-events-none absolute inset-0" style={{
                background: `radial-gradient(circle 90px at ${cursor.x}% ${cursor.y}%, transparent 55%, rgba(0,0,0,.72) 100%)`,
              }} />
            )}
            {fx.highlight && (
              <div className="pointer-events-none absolute h-10 w-10 rounded-full border-2 border-yellow-300 bg-yellow-300/25"
                style={{ left: `${cursor.x}%`, top: `${cursor.y}%`,
                  transform: 'translate(-50%,-50%)',
                  animation: fx.pulse ? 'mp-pulse 1s ease-in-out infinite' : undefined }} />
            )}
            {ripples.map((r) => (
              <div key={r.id} className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-white"
                style={{ left: `${r.x}%`, top: `${r.y}%`, animation: 'mp-ripple .7s ease-out forwards' }} />
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
            Overlay shows in preview only — browser capture records the screen as-is.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!recOn
              ? <button type="button" className="btn" onClick={startRec}>● Record screen</button>
              : <button type="button" className="btn" onClick={stopRec}>■ Stop · {recSec}s</button>}
            {recUrl && (
              <>
                <button type="button" className="btn2"
                  onClick={() => fetch(recUrl).then((r) => r.blob())
                    .then((b) => downloadBlob(b, 'screen-recording.webm'))}>
                  Download .webm ({(recSize / 1024 / 1024).toFixed(1)} MB)
                </button>
                <button type="button" className="btn2" onClick={() => add('Screen recording', 'video')}>
                  Add to timeline
                </button>
              </>
            )}
          </div>
          {recUrl && <video src={recUrl} controls className="mt-3 w-full rounded-xl bg-black" />}
        </>
      )}

      {tab === 'Size' && (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {SIZES.map((s) => (
              <button key={s.id} type="button" onClick={() => setSizeId(s.id)}
                className={chip(sizeId === s.id)}>{s.label} · {s.width}×{s.height}</button>
            ))}
            <button type="button" onClick={() => setSizeId('custom')}
              className={chip(sizeId === 'custom')}>Custom</button>
          </div>
          {sizeId === 'custom' && (
            <div className="mt-3 flex items-center gap-2">
              <input type="number" min={16} max={7680} value={customW} aria-label="Width"
                onChange={(e) => setCustomW(Number(e.target.value) || 16)} className={input} />
              <span className="text-gray-400">×</span>
              <input type="number" min={16} max={7680} value={customH} aria-label="Height"
                onChange={(e) => setCustomH(Number(e.target.value) || 16)} className={input} />
            </div>
          )}
          <div className="mt-4 grid place-items-center rounded-xl bg-gray-100 dark:bg-[#181A1F] p-4">
            <div className="grid place-items-center rounded-md bg-gray-900 text-[11px] font-semibold text-white"
              style={{
                width: size.width >= size.height ? 220 : Math.max(60, 220 * size.width / size.height),
                height: size.height > size.width ? 220 : Math.max(60, 220 * size.height / size.width),
              }}>
              {size.label}<br />{size.width}×{size.height}
            </div>
          </div>
          <button type="button" className="btn mt-3" onClick={applySize}>Apply size</button>
        </>
      )}

      {tab === 'Script' && (
        <>
          <textarea value={script} onChange={(e) => setScript(e.target.value)} rows={6}
            placeholder={'এক লাইনে এক সিন লিখো…\nNext scene here.'}
            className={`${input} mt-4`} aria-label="Script" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn"
              onClick={() => { const c = scriptToClips(script); setClips(c); setStatus(`${c.length} clips`); }}>
              Make clips
            </button>
            {clips.length > 0 && (
              <button type="button" className="btn2"
                onClick={() => { clips.forEach((c) => onAdd?.(c.title, 'text')); setStatus(`Added ${clips.length} clips`); }}>
                Add all ({clips.length})
              </button>
            )}
          </div>
          {clips.length > 0 && (
            <ol className="mt-3 space-y-1.5">
              {clips.map((c, i) => (
                <li key={i} className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-[#181A1F] px-3 py-2 text-sm">
                  <span className="font-bold text-gray-400">{i + 1}</span>
                  <span className="flex-1 truncate">{c.title}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">~{c.seconds}s</span>
                  <button type="button" className="text-xs font-semibold text-green-700"
                    onClick={() => add(c.title, 'text')}>Add</button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      {(tab === 'Captions' || tab === 'Voice') && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setLang('bn-BD')} className={chip(lang === 'bn-BD')}>বাংলা</button>
            <button type="button" onClick={() => setLang('en-US')} className={chip(lang === 'en-US')}>English</button>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">
              {srSupported ? 'Live mic available in this browser' : 'Live mic not in this browser — paste transcript'}
            </span>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4}
            placeholder={lang === 'bn-BD' ? 'ট্রান্সক্রিপ্ট পেস্ট করো…' : 'Paste transcript…'}
            className={`${input} mt-2`} aria-label="Transcript" />

          {tab === 'Captions' && (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                {srSupported && (
                  <button type="button" className="btn" onClick={toggleListen}>
                    {listening ? '■ Stop mic' : '● Live captions'}
                  </button>
                )}
                <button type="button" className="btn2" onClick={playWords}>▶ Word by word</button>
                <button type="button" className="btn2" onClick={sendCaption}>Send to subtitle</button>
                <button type="button" className="btn2"
                  onClick={() => { setLang(detectLang(text)); setStatus(`Detected: ${detectLang(text)}`); }}>
                  Detect language
                </button>
              </div>
              {words.length > 0 && (
                <p className="mt-3 rounded-xl bg-gray-900 p-4 text-center text-lg font-bold leading-relaxed text-white">
                  {words.map((w, i) => (
                    <span key={i} className={i === wordIdx ? 'rounded bg-purple-600 px-1' : 'px-1'}>{w} </span>
                  ))}
                </p>
              )}
            </>
          )}

          {tab === 'Voice' && (
            <>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className={label}>Voice
                  <select value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)}
                    className={`${input} mt-1 normal-case`} aria-label="Voice">
                    <option value="">Default ({lang})</option>
                    {(langVoices.length ? langVoices : voices).map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>
                    ))}
                  </select>
                </label>
                <label className={label}>Speed {rate.toFixed(1)}×
                  <input type="range" min={0.5} max={2} step={0.1} value={rate}
                    onChange={(e) => setRate(Number(e.target.value))} className="mt-2 w-full" />
                </label>
                <label className={label}>Pitch {pitch.toFixed(1)}
                  <input type="range" min={0.5} max={2} step={0.1} value={pitch}
                    onChange={(e) => setPitch(Number(e.target.value))} className="mt-2 w-full" />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn"
                  onClick={() => setStatus(speak(text, { lang, rate, pitch, voiceURI }) ? 'Speaking…' : 'No voice / text empty')}>
                  ▶ Voice-over
                </button>
                <button type="button" className="btn2" onClick={stopSpeak}>■ Stop</button>
                <button type="button" className="btn2" onClick={() => add('Voice-over', 'audio')}>Add to timeline</button>
              </div>

              <Section title={`SRT · ${wpm} wpm`}>
                <div className="flex items-center gap-3">
                  <input type="range" min={80} max={220} step={5} value={wpm}
                    onChange={(e) => setWpm(Number(e.target.value))} className="flex-1" aria-label="Words per minute" />
                  <button type="button" className="btn2" onClick={makeSrt}>Generate SRT</button>
                  {srt && (
                    <button type="button" className="btn2"
                      onClick={() => downloadText(srt, 'captions.srt')}>Download .srt</button>
                  )}
                </div>
                {srt && (
                  <pre className="mt-2 max-h-44 overflow-auto rounded-xl bg-gray-50 dark:bg-[#181A1F] p-3 text-xs text-gray-700 dark:text-gray-300">{srt}</pre>
                )}
              </Section>
            </>
          )}
        </>
      )}

      {tab === 'Colour' && (
        <>
          <Section title="Green screen">
            <div className="flex flex-wrap items-center gap-2">
              <input type="color" value={keyColour} onChange={(e) => setKeyColour(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded-lg border border-gray-200 dark:border-[#26282E]" aria-label="Key colour" />
              {GREEN_PRESETS.map((c) => (
                <button key={c} type="button" aria-label={c} onClick={() => setKeyColour(c)}
                  className="h-8 w-8 rounded-lg border border-gray-300" style={{ background: c }} />
              ))}
              <button type="button" className="btn2"
                onClick={async () => {
                  const c = await pickColour();
                  if (c) setKeyColour(c);
                  else setStatus('Eyedropper not in this browser');
                }}>Eyedropper</button>
              <span className="text-xs font-mono text-gray-600 dark:text-gray-400">{keyColour.toUpperCase()}</span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className={label}>Tolerance {tolerance}</span>
              <input type="range" min={0} max={100} value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))} className="flex-1" />
            </div>
            <div className="relative mt-3 h-28 overflow-hidden rounded-xl"
              style={{ background: `repeating-conic-gradient(#e5e7eb 0 25%,#fff 0 50%) 0 0/18px 18px` }}>
              <div className="absolute inset-0" style={{ background: keyColour, opacity: 1 - tolerance / 140 }} />
              <div className="absolute left-1/2 top-1/2 h-20 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gray-900" />
            </div>
            <button type="button" className="btn mt-3"
              onClick={() => add(`Green screen ${keyColour.toUpperCase()} · tol ${tolerance}`)}>
              Apply key
            </button>
          </Section>

          <Section title="Colour filters">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filterId === f.id}
                  onClick={() => { setFilterId(f.id); add(`Filter: ${f.label}`); }}
                  className={`${tile} ${filterId === f.id ? 'border-green-600 ring-1 ring-green-600' : ''}`}>
                  <span className="block h-10 rounded-md"
                    style={{ filter: f.css, background: 'linear-gradient(120deg,#f59e0b,#16a34a 55%,#2563eb)' }} />
                  <span className="mt-1.5 block truncate text-[11px] font-semibold text-gray-800">{f.label}</span>
                </button>
              ))}
            </div>
          </Section>
        </>
      )}

      {tab === 'Icons' && (
        <>
          <input value={iconQ} onChange={(e) => setIconQ(e.target.value)}
            placeholder="Search icons — star, mic, exam…" className={`${input} mt-4`} aria-label="Search icons" />
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {icons.map((i) => (
              <button key={i.name} type="button" title={i.name}
                onClick={() => add(`Icon ${i.glyph} ${i.name}`)} className={`${tile} text-center`}>
                <span className="block text-xl leading-none">{i.glyph}</span>
                <span className="mt-1 block truncate text-[10px] text-gray-500 dark:text-gray-400">{i.name}</span>
              </button>
            ))}
          </div>
          {icons.length === 0 && <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">No icon found.</p>}

          <Section title="Shapes">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {SHAPES.map((s) => (
                <button key={s.id} type="button" onClick={() => add(`Shape: ${s.label}`)}
                  className={`${tile} text-center`}>
                  <span className="mx-auto block h-10 w-10 bg-green-600" style={{ clipPath: s.clip }} />
                  <span className="mt-1 block truncate text-[10px] text-gray-500 dark:text-gray-400">{s.label}</span>
                </button>
              ))}
            </div>
          </Section>
        </>
      )}

      {tab === 'Text' && (
        <>
          <Section title="Text animation">
            <div className="flex flex-wrap gap-1.5">
              {TEXT_ANIMS.map((a) => (
                <button key={a.id} type="button" className={chip(false)}
                  onClick={() => {
                    setSubtitle?.((p) => ({ ...p, entrance: a.id }));
                    add(`Text anim: ${a.label}`, 'text');
                  }}>{a.label}</button>
              ))}
            </div>
          </Section>

          <Section title="SFX presets">
            <div className="flex flex-wrap gap-1.5">
              {SFX_PRESETS.map((s) => (
                <button key={s.id} type="button" className={chip(false)}
                  onClick={() => { playSfx(s.id); add(`SFX: ${s.label}`, 'audio'); }}>
                  ▶ {s.label}
                </button>
              ))}
            </div>
          </Section>

          <Section title="Reels text presets">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {REELS_PRESETS.map((r) => (
                <button key={r.id} type="button" className={`${tile} bg-gray-900`}
                  onClick={() => {
                    setSubtitle?.((p) => ({
                      ...p, small: r.small, hero: r.hero,
                      heroColor: r.heroColor, gradient: r.gradient,
                    }));
                    add(`Reels: ${r.label}`, 'text');
                  }}>
                  <span className="block text-[11px] font-medium text-white">{r.small}</span>
                  <span className="block text-base font-extrabold" style={{ color: r.heroColor }}>{r.hero}</span>
                  <span className="mt-1 block text-[10px] uppercase tracking-wide text-gray-400">{r.label}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="Ending card">
            <div className="flex flex-wrap items-center gap-2">
              <input value={brand} onChange={(e) => setBrand(e.target.value)}
                className={`${input} max-w-36`} aria-label="Brand" />
              <input value={brandLine} onChange={(e) => setBrandLine(e.target.value)}
                className={`${input} max-w-52`} aria-label="Tagline" />
              <input type="color" value={cardBg} onChange={(e) => setCardBg(e.target.value)}
                className="h-10 w-14 cursor-pointer rounded-lg border border-gray-200 dark:border-[#26282E]" aria-label="Card colour" />
            </div>
            <div className="mt-3 grid place-items-center rounded-xl px-4 py-8 text-center"
              style={{ background: cardBg }}>
              <img src="/logo.webp" width={320} height={295} loading="lazy" decoding="async" alt="" className="h-14 w-14 rounded-xl object-contain"
                onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <div className="mt-2 text-2xl font-extrabold tracking-wide text-white">{brand}</div>
              <div className="text-xs font-medium text-gray-300">{brandLine}</div>
            </div>
            <button type="button" className="btn mt-3"
              onClick={() => add(`Ending card: ${brand}`)}>Add ending card</button>
          </Section>
        </>
      )}

      {tab === '3D' && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {CAROUSEL_MODES.map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={chip(mode === m)}>{m}</button>
            ))}
            <Toggle text="Spin" on={spin} onChange={setSpin} />
            <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              {spinSec}s
              <input type="range" min={4} max={30} value={spinSec}
                onChange={(e) => setSpinSec(Number(e.target.value))} aria-label="Spin seconds" />
            </label>
          </div>
          <div className="mt-2 grid h-64 place-items-center overflow-hidden rounded-xl bg-gray-900"
            style={{ perspective: '900px' }}>
            <div className="relative h-24 w-20" style={{
              transformStyle: 'preserve-3d',
              animation: spin ? `mp-spin ${spinSec}s linear infinite` : undefined,
            }}>
              {cards.map((c, i) => (
                <button key={c} type="button" onClick={() => add(`3D ${mode}: ${c}`)}
                  className="absolute inset-0 grid place-items-center rounded-xl border border-white/25 bg-green-600/85 text-sm font-bold text-white"
                  style={{ transform: cardTransform(i), backfaceVisibility: 'hidden' }}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="btn mt-3"
            onClick={() => add(`3D carousel: ${mode}`)}>Add {mode} carousel</button>
        </>
      )}

      {tab === 'Tools' && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {QUICK_TOOLS.map((t) => (
              <button key={t.id} type="button" className={`${tile} text-center`}
                onClick={() => {
                  if (t.id === 'smart-transitions') {
                    const pick = TRANSITIONS[Math.floor(Math.random() * TRANSITIONS.length)];
                    applyTransition(pick.id, pick.label);
                  } else add(t.label, t.track);
                }}>
                <span className="block text-sm font-bold text-gray-900 dark:text-gray-100">{t.label}</span>
                <span className="text-[11px] uppercase tracking-wide text-gray-400">{t.track}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-gray-500 dark:text-gray-400">
            Smart Transitions picks from the 32 transitions and applies it at once.
          </p>
        </>
      )}
    </section>
  );
}
