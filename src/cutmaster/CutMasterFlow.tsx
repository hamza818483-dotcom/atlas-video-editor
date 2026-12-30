/**
 * CutMasterFlow — full CutMaster moto flow, ATLAS version.
 * Upload → Style (pluggable registry) → Framing/Ring → Auto audio/prompt/AI
 * → Scene auto-edit list → Make MP4 (browser render + download, sound shoho).
 * Video browser-ei thake (object URL, storage copy nai, duplicate nai).
 * User prompt/JSON paste dekhe na; pipeline import shudhu fallback details-e.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeSamples, formatDurationReadout, type KeepSegment, type PauseMode, type SilenceAnalysis } from '../auto/silence';
import { alignTranscript, decodeMono16k, vadSegments, whisperWords, type SpeechSeg } from '../auto/speechSync';
import {
  CUT_SCENE_LABEL, CUT_SCENE_TYPES, autoScenesFromWords, buildBeepWav, buildCutPrompt,
  parseCutJson, resolveScenes, scenesFromSpeech, splitParts,
  type AudioPart, type CutLine, type CutSceneType, type ResolvedScene, type TimedCutWord,
} from './cutJson';
import {
  STYLE_TEMPLATE, getStyle, importStyleJson, listStyles, loadCustomStyles,
  type Entrance, type StyleConfig, type VideoMode,
} from './styleRegistry';
import { STAGE_H, STAGE_W, drawSceneFrame, type Framing } from './sceneDraw';

const STEPS = ['Video', 'Style', 'Framing', 'Auto Edit', 'Scenes + MP4'] as const;
const TABS = ['Style', 'Animation', 'Text', 'Picture', 'Colour', 'Sound', 'Pauses'] as const;
type Tab = (typeof TABS)[number];
const ACCENTS = ['#E11D48', '#F97316', '#C6F01C', '#F5C542', '#793CD5', '#06B6D4', '#22C55E'];
const FONTS: [string, string][] = [
  ['Hind Siliguri', '"Hind Siliguri",sans-serif'],
  ['Baloo Da 2', '"Baloo Da 2","Hind Siliguri",sans-serif'],
  ['Manrope', 'Manrope,"Hind Siliguri",sans-serif'],
];

export interface CutMasterFlowProps {
  onAdd: (t: string) => void;
  onVideo: (f: File) => void;
  onCues?: (c: any[]) => void;
  onDuration?: (d: number) => void;
  initialFile?: File | null;
  onApplyCuts?: (segments: KeepSegment[], file: File) => boolean;
  onExport?: () => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

export default function CutMasterFlow(props: CutMasterFlowProps) {
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<Tab>('Style');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [note, setNote] = useState('');
  const [styles, setStyles] = useState<StyleConfig[]>(() => { loadCustomStyles(); return listStyles(); });
  const [styleId, setStyleId] = useState('reel-edit');
  const style = getStyle(styleId);
  const [accent, setAccent] = useState(style.colors.accent);
  const [framing, setFraming] = useState<Framing>({ mode: 'ring', ringSize: 59, zoom: 1, offsetX: 0, offsetY: 0 });
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  // auto analysis
  const [busy, setBusy] = useState('');
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [speech, setSpeech] = useState<SpeechSeg[]>([]);
  const [parts, setParts] = useState<AudioPart[]>([]);
  const [pauseMode, setPauseMode] = useState<PauseMode>('short');
  const [silence, setSilence] = useState<SilenceAnalysis | null>(null);
  const [keepWhole, setKeepWhole] = useState(false);
  const [script, setScript] = useState('');
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const [phoneSub, setPhoneSub] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  // scenes
  const [scenes, setScenes] = useState<ResolvedScene[]>([]);
  const [words, setWords] = useState<TimedCutWord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  // tab controls
  const [entrance, setEntrance] = useState<Entrance>(style.animation.entrance);
  const [sceneMs, setSceneMs] = useState(style.animation.sceneMs);
  const [wordPop, setWordPop] = useState(style.animation.wordPop);
  const [fontFamily, setFontFamily] = useState(FONTS[0][1]);
  const [textScale, setTextScale] = useState(1);
  const [showSubtitle, setShowSubtitle] = useState(true);
  const [bgOverride, setBgOverride] = useState('');
  const [sfxVol, setSfxVol] = useState(style.sound.sfxVol);
  const [musicVol, setMusicVol] = useState(style.sound.musicVol);
  const [voiceVol, setVoiceVol] = useState(100);
  const [sfxOn, setSfxOn] = useState(true);
  const [styleJson, setStyleJson] = useState('');
  // render
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [download, setDownload] = useState<{ url: string; name: string; size: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileKeyRef = useRef('');
  const analyzedKeyRef = useRef('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const lastSceneRef = useRef<string | null>(null);
  const stateRef = useRef<any>({});
  stateRef.current = { scenes, style, accent, framing, words, showSubtitle, textScale, fontFamily, bgOverride, entrance, sceneMs, wordPop, duration, keepWhole, silence, sfxOn, sfxVol };

  const keepSegments: KeepSegment[] = useMemo(
    () => (keepWhole || !silence ? [] : silence.segments), [keepWhole, silence]);
  const outputDuration = keepSegments.length
    ? keepSegments.reduce((n, s) => n + (s.sourceEnd - s.sourceStart), 0)
    : duration;
  const outputTime = useMemo(() => {
    if (!keepSegments.length) return time;
    let out = 0;
    for (const seg of keepSegments) {
      if (time >= seg.sourceEnd) out += seg.sourceEnd - seg.sourceStart;
      else if (time > seg.sourceStart) { out += time - seg.sourceStart; break; }
      else break;
    }
    return out;
  }, [time, keepSegments]);
  const activeScene = scenes.find((s) => time >= s.start && time < s.end) || scenes[scenes.length - 1] || null;

  const applyStyle = useCallback((s: StyleConfig) => {
    setStyleId(s.id);
    setAccent(s.colors.accent);
    setFraming((f) => ({ ...f, mode: s.layout.videoMode, ringSize: s.layout.ringSize }));
    setEntrance(s.animation.entrance); setSceneMs(s.animation.sceneMs); setWordPop(s.animation.wordPop);
    setSfxVol(s.sound.sfxVol); setMusicVol(s.sound.musicVol);
    setFontFamily(s.font.display);
  }, []);

  /* ---------- upload (browser-ei, duplicate nai) ---------- */
  const acceptFile = useCallback((f: File | null | undefined, fromHome = false) => {
    if (!f) return;
    if (!f.type.startsWith('video/') && !f.type.startsWith('audio/')) { setNote('শুধু ভিডিও ফাইল দিন'); return; }
    const key = `${f.name}:${f.size}:${f.lastModified}`;
    if (key === fileKeyRef.current) { setNote('এই ভিডিওটাই আছে — duplicate copy বানানো হয়নি'); return; }
    fileKeyRef.current = key;
    setFile(f); setScenes([]); setWords([]); setDownload(null); setKeepWhole(false);
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
    setNote(`ভিডিও তৈরি: ${f.name} — ব্রাউজারেই থাকবে, upload/storage copy নেই`);
    if (!fromHome) props.onVideo(f);
    setStep(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (props.initialFile) acceptFile(props.initialFile, true); }, [props.initialFile, acceptFile]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  /* ---------- auto audio analysis ---------- */
  const analyze = useCallback(async (f: File) => {
    const key = `${f.name}:${f.size}:${f.lastModified}`;
    if (analyzedKeyRef.current === key) return;
    analyzedKeyRef.current = key;
    setBusy('অডিও বের করা হচ্ছে…');
    try {
      const decoded = await decodeMono16k(f);
      const segs = vadSegments(decoded.samples);
      setSamples(decoded.samples);
      setDuration(decoded.duration);
      props.onDuration?.(decoded.duration);
      setSpeech(segs);
      setParts(splitParts(decoded.duration, segs));
      setSilence(analyzeSamples(decoded.samples, 16000, { mode: pauseMode }));
      setNote(`অটো অডিও তৈরি: ${fmt(decoded.duration)} · কথা ${segs.length} অংশ · prompt অটো বানানো`);
    } catch (e: any) {
      setNote('অডিও analysis হয়নি: ' + (e?.message || e) + ' — ভিডিও preview থেকেও scene বানানো যাবে');
    } finally { setBusy(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauseMode]);

  useEffect(() => { if (file && step >= 3) void analyze(file); }, [file, step, analyze]);
  useEffect(() => {
    if (samples) setSilence(analyzeSamples(samples, 16000, { mode: pauseMode }));
  }, [samples, pauseMode]);

  const prompt = useMemo(
    () => buildCutPrompt({ parts: Math.max(1, parts.length), lang, styleId }),
    [parts.length, lang, styleId]);

  const finishScenes = useCallback((next: ResolvedScene[], timed: TimedCutWord[], warns: string[], msg: string) => {
    setScenes(next); setWords(timed); setWarnings(warns);
    setSelectedId(next[0]?.id || null); setStep(4); setTime(0);
    if (videoRef.current) videoRef.current.currentTime = 0;
    props.onCues?.(next.map((s, i) => ({
      id: i + 1, start: s.start, end: s.end, text: s.transcript,
      words: timed.filter((w) => w.start >= s.start && w.start < s.end)
        .map((w) => ({ word: w.word, start: w.start, end: w.end, index: w.n })),
    })));
    setNote(msg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const autoFromScript = useCallback(() => {
    if (!duration) { setNote('আগে অডিও analysis শেষ হোক'); return; }
    if (script.trim()) {
      const timed = alignTranscript(script.trim(), speech, duration)
        .map((w) => ({ n: w.index, word: w.word, start: w.start, end: w.end }));
      finishScenes(autoScenesFromWords(timed, duration), timed, [], 'অটো এডিট তৈরি — scene list দেখে Make MP4 চাপুন');
    } else {
      finishScenes(scenesFromSpeech(speech, duration), [], ['কথা জানা নেই — scene-এর লেখা নিজে লিখতে পারবেন, বা pipeline JSON import করলে অটো বসবে'],
        'কথার অংশ দিয়ে scene বানানো হলো');
    }
  }, [duration, script, speech, finishScenes]);

  const autoFromWhisper = useCallback(async () => {
    if (!samples || !duration) return;
    setBusy('ফোনে কথা শোনা হচ্ছে…');
    try {
      const heard = await whisperWords(samples, lang, undefined, true);
      const timed = heard.map((w) => ({ n: w.index, word: w.word, start: w.start, end: w.end }));
      setScript(timed.map((w) => w.word).join(' '));
      finishScenes(autoScenesFromWords(timed, duration), timed, [], 'কথা শুনে অটো এডিট তৈরি');
    } catch {
      setNote('ফোনে subtitle clear হয়নি — কথা লিখুন বা pipeline JSON import করুন, paste আপনাকে করতে হবে না');
    } finally { setBusy(''); }
  }, [samples, duration, lang, finishScenes]);

  const applyAiJson = useCallback((raw: string) => {
    const parsed = parseCutJson(raw);
    if (!parsed.ok) { setWarnings(parsed.errors); setNote('Pipeline JSON apply হয়নি: ' + parsed.errors[0]); return; }
    const useParts = parts.length ? parts : splitParts(duration || 1, speech);
    const resolved = resolveScenes(parsed.script, useParts, duration || 1, speech);
    finishScenes(resolved.scenes, resolved.timedWords,
      [...parsed.warnings, ...resolved.warnings],
      `AI JSON auto-apply হলো: ${resolved.scenes.length} scene${parsed.script.title ? ' · ' + parsed.script.title : ''}`);
  }, [parts, duration, speech, finishScenes]);

  const downloadAudio = useCallback(() => {
    if (!samples || !parts.length) return;
    const bytes = buildBeepWav(samples, parts);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'atlas-reel-audio.wav';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, [samples, parts]);

  /* ---------- preview draw loop + silence-cut playback ---------- */
  const ensureAudio = useCallback((): { ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null => {
    const v = videoRef.current;
    if (!v) return null;
    try {
      audioCtxRef.current ??= new AudioContext();
      const ctx = audioCtxRef.current;
      if (!mediaSrcRef.current) {
        mediaSrcRef.current = ctx.createMediaElementSource(v);
        voiceGainRef.current = ctx.createGain();
        mediaSrcRef.current.connect(voiceGainRef.current);
        voiceGainRef.current.connect(ctx.destination);
      }
      if (voiceGainRef.current) voiceGainRef.current.gain.value = voiceVol / 100;
      const dest = ctx.createMediaStreamDestination();
      voiceGainRef.current?.connect(dest);
      void ctx.resume().catch(() => {});
      return { ctx, dest };
    } catch { return null; }
  }, [voiceVol]);

  const playSfx = useCallback((kind: 'pop' | 'ding' | 'tick') => {
    const st = stateRef.current;
    if (!st.sfxOn || st.sfxVol <= 0) return;
    try {
      audioCtxRef.current ??= new AudioContext();
      const ctx = audioCtxRef.current;
      const o = ctx.createOscillator(), g = ctx.createGain();
      const freq = kind === 'ding' ? 1180 : kind === 'tick' ? 900 : 520;
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(freq * 0.55, ctx.currentTime + 0.14);
      g.gain.setValueAtTime((st.sfxVol / 100) * 0.16, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      o.connect(g);
      g.connect(ctx.destination);
      const dest = (window as any).__atlasRenderDest as MediaStreamAudioDestinationNode | undefined;
      if (dest) g.connect(dest);
      o.start(); o.stop(ctx.currentTime + 0.22);
    } catch { /* sfx optional */ }
  }, []);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current, v = videoRef.current;
      if (!canvas || !v) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const st = stateRef.current;
      const t = v.currentTime || 0;
      // silence cut: jump over removed ranges while playing
      if (!v.paused && !st.keepWhole && st.silence?.segments?.length) {
        const segs: KeepSegment[] = st.silence.segments;
        const inside = segs.some((sg) => t >= sg.sourceStart - 0.02 && t < sg.sourceEnd);
        if (!inside) {
          const next = segs.find((sg) => sg.sourceStart > t);
          if (next) v.currentTime = next.sourceStart + 0.01;
        }
      }
      const scene = st.scenes.find((s: ResolvedScene) => t >= s.start && t < s.end) || st.scenes[st.scenes.length - 1] || null;
      if (scene && scene.id !== lastSceneRef.current) {
        if (lastSceneRef.current && !v.paused) playSfx(scene.type === 'counter' ? 'ding' : 'pop');
        lastSceneRef.current = scene.id;
      }
      const segs: KeepSegment[] = st.keepWhole ? [] : (st.silence?.segments || []);
      const outDur = segs.length ? segs.reduce((n: number, sg: KeepSegment) => n + sg.sourceEnd - sg.sourceStart, 0) : (st.duration || v.duration || 1);
      let outT = t;
      if (segs.length) {
        outT = 0;
        for (const sg of segs) {
          if (t >= sg.sourceEnd) outT += sg.sourceEnd - sg.sourceStart;
          else if (t > sg.sourceStart) { outT += t - sg.sourceStart; break; } else break;
        }
      }
      drawSceneFrame(ctx, {
        video: v, time: t, duration: st.duration || v.duration || 0,
        scene, style: { ...st.style, animation: { ...st.style.animation, entrance: st.entrance, sceneMs: st.sceneMs, wordPop: st.wordPop } },
        accent: scene?.accent || st.accent, framing: st.framing, words: st.words,
        showSubtitle: st.showSubtitle, textScale: st.textScale, fontFamily: st.fontFamily,
        bgOverride: st.bgOverride || undefined,
        progress: outDur > 0 ? outT / outDur : 0,
      });
      setTime((prev) => (Math.abs(prev - t) > 0.08 ? t : prev));
      if (rendering) setRenderPct(outDur > 0 ? Math.min(100, Math.round((outT / outDur) * 100)) : 0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [playSfx, rendering]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    ensureAudio();
    if (v.paused) { if (v.ended) v.currentTime = 0; void v.play().catch(() => {}); }
    else v.pause();
  }, [ensureAudio]);

  const seek = useCallback((t: number) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, Math.min(duration || v.duration || 0, t));
    setTime(t);
  }, [duration]);

  /* ---------- Make MP4: browser render + download, sound shoho ---------- */
  const makeMp4 = useCallback(async () => {
    const v = videoRef.current, canvas = canvasRef.current;
    if (!v || !canvas || !file) { setNote('আগে ভিডিও দিন'); return; }
    setRendering(true); setRenderPct(0); setDownload(null);
    try {
      const audio = ensureAudio();
      const stream = (canvas as any).captureStream(30) as MediaStream;
      if (audio) {
        (window as any).__atlasRenderDest = audio.dest;
        audio.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } else {
        try {
          const vs = (v as any).captureStream?.() as MediaStream | undefined;
          vs?.getAudioTracks().forEach((t) => stream.addTrack(t));
        } catch { /* video-only fallback, note below */ }
      }
      const mimes = [
        'video/mp4;codecs=avc1.640028,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a.40.2',
        // bare 'video/mp4' bad: kichu Chromium vp9/opus mp4 container-e
        // bhore dey — mislabeled file hobe, tai shudhu avc1 MP4.
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mime = mimes.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
      if (!mime) throw new Error('এই ব্রাউজারে video render support নেই');
      const isMp4 = mime.startsWith('video/mp4');
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise<void>((res) => { rec.onstop = () => res(); });
      v.pause();
      v.currentTime = keepSegments[0]?.sourceStart ?? 0;
      await new Promise((r) => setTimeout(r, 180));
      lastSceneRef.current = null;
      rec.start(250);
      await v.play();
      setNote(isMp4 ? 'MP4 render হচ্ছে — sound সহ, শেষ হলে download হবে' : 'এই ব্রাউজার MP4 record করে না — WebM render হচ্ছে (sound সহ)');
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          const endAt = keepSegments.length ? keepSegments[keepSegments.length - 1].sourceEnd : (duration || v.duration);
          if (v.ended || v.currentTime >= endAt - 0.04) { clearInterval(check); resolve(); }
        }, 200);
      });
      v.pause();
      rec.stop();
      await stopped;
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      const name = (file.name.replace(/\.[^.]+$/, '') || 'atlas-reel') + '-atlas.' + (isMp4 ? 'mp4' : 'webm');
      const dlUrl = URL.createObjectURL(blob);
      setDownload({ url: dlUrl, name, size: blob.size });
      const a = document.createElement('a');
      a.href = dlUrl; a.download = name; a.click();
      setNote(`Download তৈরি: ${name} (${(blob.size / 1048576).toFixed(1)} MB)${isMp4 ? '' : ' — WebM, MP4 না (ব্রাউজার limit)'}`);
      props.onAdd('CutMaster Make MP4: ' + name);
    } catch (e: any) {
      setNote('Render হয়নি: ' + (e?.message || e));
    } finally {
      (window as any).__atlasRenderDest = undefined;
      setRendering(false); setRenderPct(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, keepSegments, duration, ensureAudio]);

  /* ---------- scene list ops ---------- */
  const patchScene = (id: string, patch: Partial<ResolvedScene>) =>
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const removeScene = (id: string) =>
    setScenes((prev) => prev.filter((s) => s.id !== id).map((s, i) => ({ ...s, index: i })));
  const reorderScene = (fromId: string, toId: string) => {
    setScenes((prev) => {
      const from = prev.findIndex((s) => s.id === fromId);
      const to = prev.findIndex((s) => s.id === toId);
      if (from < 0 || to < 0 || from === to) return prev;
      const slots = prev.map((s) => ({ start: s.start, end: s.end }));
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next.map((s, i) => ({ ...s, index: i, start: slots[i].start, end: slots[i].end }));
    });
  };
  const linesToText = (lines: CutLine[]) => lines.map((l) => l.words.map((w) => w.t).join(' ')).join('\n');
  const textToLines = (text: string, hero: string): CutLine[] =>
    text.split('\n').map((row) => row.trim()).filter(Boolean).slice(0, 3).map((row) => ({
      words: row.split(/\s+/).slice(0, 5).map((t) => ({ t, k: t.length > 6, x: !!hero && t === hero })),
    }));

  const importStyle = (raw: string) => {
    try {
      const added = importStyleJson(raw);
      setStyles(listStyles());
      applyStyle(added[0]);
      setNote(`নতুন style যোগ হলো: ${added.map((s) => s.name).join(', ')} — config দিয়েই, code লাগেনি`);
    } catch (e: any) { setNote('Style JSON হয়নি: ' + (e?.message || e)); }
  };

  const preview = (
    <div className="mx-auto w-full max-w-[330px]">
      <canvas ref={canvasRef} width={STAGE_W} height={STAGE_H}
        className="aspect-[9/16] w-full rounded-2xl bg-black shadow-lg" aria-label="Reel preview" />
      <div className="mt-2 flex items-center gap-2">
        <button className="btn min-h-[44px] px-4" onClick={togglePlay} disabled={!url}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input className="flex-1" type="range" min={0} max={Math.max(0.1, duration)} step={0.05}
          value={Math.min(time, duration || 0)} onChange={(e) => seek(Number(e.target.value))}
          aria-label="Seek" />
        <span className="text-[11px] muted whitespace-nowrap">{fmt(outputTime)} / {fmt(outputDuration)}</span>
      </div>
    </div>
  );

  const stylePicker = (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {styles.map((s) => (
          <button key={s.id} onClick={() => applyStyle(s)}
            className="overflow-hidden rounded-xl border text-left"
            style={{ borderColor: styleId === s.id ? accent : 'var(--border-default)', borderWidth: styleId === s.id ? 2 : 1 }}
            aria-pressed={styleId === s.id}>
            <span className="block p-3" style={{ background: `linear-gradient(${s.gradient.angle}deg, ${s.gradient.from}, ${s.gradient.to})`, fontFamily: s.font.display }}>
              <span className="block text-[11px]" style={{ color: s.colors.muted }}>{s.sample.small}</span>
              <span className="block text-xl font-extrabold" style={{ color: s.colors.hero }}>{s.sample.hero}</span>
              <span className="mt-1 inline-block h-2 w-10 rounded" style={{ background: s.colors.accent }} />
            </span>
            <span className="block p-2">
              <b className="text-[13px]">{s.name}</b>{' '}
              <span className="chip">{s.tier === 'free' ? 'FREE' : 'PREMIUM'}</span>
              <span className="muted block text-[11px]">{s.desc}</span>
            </span>
          </button>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer muted">নতুন style যোগ করুন (config JSON — code লাগে না)</summary>
        <textarea className="field mt-2 w-full font-mono text-[11px]" rows={6} value={styleJson}
          onChange={(e) => setStyleJson(e.target.value)} placeholder={STYLE_TEMPLATE} aria-label="Style config JSON" />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn2" onClick={() => styleJson.trim() && importStyle(styleJson)}>Style যোগ করুন</button>
          <button className="btn2" onClick={() => setStyleJson(STYLE_TEMPLATE)}>Template বসান</button>
          <label className="btn2 cursor-pointer">JSON file
            <input type="file" accept=".json,application/json" className="hidden"
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) importStyle(await f.text()); e.target.value = ''; }} />
          </label>
        </div>
        <p className="muted mt-1 text-[11px]">Config-এ colour/font/layout/animation/scene variant থাকে। যোগ করলেই picker-এ আসে, preview + MP4 render-এও কাজ করে।</p>
      </details>
    </div>
  );

  const framingControls = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Framing mode">
        {([['ring', 'Ring'], ['full', 'Full video'], ['square-left', 'Square + text'], ['mobile', 'Mobile frame']] as [VideoMode, string][]).map(([m, label]) => (
          <button key={m} className={framing.mode === m ? 'btn' : 'btn2'}
            onClick={() => setFraming((f) => ({ ...f, mode: m }))}>{label}</button>
        ))}
      </div>
      <label className="block text-xs">Ring size · {framing.ringSize}
        <input className="w-full" type="range" min={30} max={92} value={framing.ringSize}
          onChange={(e) => setFraming((f) => ({ ...f, ringSize: Number(e.target.value) }))} />
      </label>
      <label className="block text-xs">Zoom · {framing.zoom.toFixed(2)}x
        <input className="w-full" type="range" min={1} max={2.2} step={0.02} value={framing.zoom}
          onChange={(e) => setFraming((f) => ({ ...f, zoom: Number(e.target.value) }))} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs">Left-right
          <input className="w-full" type="range" min={-0.4} max={0.4} step={0.01} value={framing.offsetX}
            onChange={(e) => setFraming((f) => ({ ...f, offsetX: Number(e.target.value) }))} />
        </label>
        <label className="block text-xs">Up-down
          <input className="w-full" type="range" min={-0.4} max={0.4} step={0.01} value={framing.offsetY}
            onChange={(e) => setFraming((f) => ({ ...f, offsetY: Number(e.target.value) }))} />
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <video ref={videoRef} src={url || undefined} playsInline preload="auto" className="hidden"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => { if (!duration) setDuration(e.currentTarget.duration || 0); }} />
      <ol className="flex flex-wrap gap-1" aria-label="CutMaster steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button className={step === i ? 'btn' : 'btn2'} disabled={i > 0 && !file}
              onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined}>
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {note && <p role="status" className="text-[13px] font-medium">{note}</p>}
      {busy && <p className="text-[13px] muted">{busy}</p>}
      {warnings.length > 0 && (
        <div className="card p-2 text-[12px]">{warnings.slice(0, 5).map((w, i) => <p key={i}>{w}</p>)}</div>
      )}

      {step === 0 && (
        <section className="card space-y-3 p-4">
          <h3 className="text-lg font-bold">কথা বলা ভিডিও দিন, তৈরি reel নিন</h3>
          <p className="muted text-sm">ভিডিও ব্রাউজারেই থাকে — upload হয় না, storage copy হয় না, watermark নেই। বাংলা + English।</p>
          <label className="btn flex min-h-[56px] cursor-pointer items-center justify-center text-base">
            ভিডিও আপলোড করুন
            <input type="file" accept="video/*" className="hidden"
              onChange={(e) => { acceptFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {file && <p className="text-sm">{file.name} · {(file.size / 1048576).toFixed(1)} MB</p>}
          {file && <button className="btn2 w-full" onClick={() => setStep(1)}>Style বেছে নিন</button>}
        </section>
      )}

      {step === 1 && (
        <section className="card space-y-3 p-4">
          <h3 className="font-bold">Style বেছে নিন</h3>
          {stylePicker}
          <button className="btn min-h-[52px] w-full text-base" onClick={() => setStep(2)}>Framing-এ যান</button>
        </section>
      )}

      {step === 2 && (
        <section className="card space-y-3 p-4">
          <h3 className="font-bold">Framing ঠিক করুন</h3>
          {preview}
          {framingControls}
          <button className="btn min-h-[52px] w-full text-base" onClick={() => setStep(3)}>ঠিক আছে — Auto Edit</button>
        </section>
      )}

      {step === 3 && (
        <section className="card space-y-3 p-4">
          <h3 className="font-bold">Auto Edit — বাকিটা system করবে</h3>
          <p className="muted text-sm">
            অডিও অটো বের হয়, prompt অটো বানে, scene অটো বসে। আপনাকে prompt বা JSON paste করতে হবে না।
            {parts.length > 0 && <> অডিও {parts.length} অংশে ভাগ তৈরি।</>}
            {silence && <> Silence cut: {formatDurationReadout(silence)}.</>}
          </p>
          <div className="flex gap-2">
            <button className={lang === 'bn' ? 'btn' : 'btn2'} onClick={() => setLang('bn')}>বাংলা কথা</button>
            <button className={lang === 'en' ? 'btn' : 'btn2'} onClick={() => setLang('en')}>English</button>
          </div>
          <textarea className="field w-full" rows={3} value={script} onChange={(e) => setScript(e.target.value)}
            placeholder="কথা লিখলে আপনার লেখাই কথার সময়ে বসবে। না লিখলেও scene বানবে — লেখা পরে edit করা যাবে।" />
          <button className="btn min-h-[56px] w-full text-base" disabled={!!busy || !duration} onClick={autoFromScript}>
            Auto Edit করুন
          </button>
          <details className="text-sm">
            <summary className="cursor-pointer muted">Advanced / Pipeline</summary>
            <div className="mt-2 space-y-2">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={phoneSub} onChange={(e) => setPhoneSub(e.target.checked)} />
                ফোনে কথা শুনুন (model download হতে পারে)
              </label>
              {phoneSub && (
                <button className="btn2 w-full" disabled={!!busy || !samples} onClick={() => void autoFromWhisper()}>
                  কথা শুনে অটো scene বানান
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                <button className="btn2" disabled={!samples} onClick={downloadAudio}>Audio download</button>
                <button className="btn2" onClick={() => { void navigator.clipboard?.writeText(prompt); setNote('Prompt copy হলো (pipeline-এর জন্য)'); }}>Prompt copy</button>
                <label className="btn2 cursor-pointer">Pipeline JSON import — auto-apply
                  <input type="file" accept=".json,application/json" className="hidden"
                    onChange={async (e) => { const f = e.target.files?.[0]; if (f) applyAiJson(await f.text()); e.target.value = ''; }} />
                </label>
              </div>
              <textarea className="field w-full font-mono text-[11px]" rows={4} value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder="Pipeline JSON এখানে দিলে auto-apply হবে" aria-label="Pipeline JSON" />
              <button className="btn2 w-full" disabled={!jsonText.trim()} onClick={() => applyAiJson(jsonText)}>
                JSON auto-apply করুন
              </button>
            </div>
          </details>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-3">
          <div className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">{scenes.length}টি scene অটো এডিট তৈরি</h3>
              <button className="btn min-h-[48px] px-5 text-base" disabled={rendering || !file} onClick={() => void makeMp4()}>
                {rendering ? `Render হচ্ছে ${renderPct}%` : 'Make MP4'}
              </button>
            </div>
            {silence && (
              <p className="text-[13px]">
                Silence cut: {fmt(silence.duration)} → {fmt(keepWhole ? silence.duration : silence.outputDuration)}
                {' '}
                <button className="btn2" onClick={() => setKeepWhole((k) => !k)}>
                  {keepWhole ? 'Silence cut আবার লাগান' : 'Keep whole video'}
                </button>
              </p>
            )}
            {download && (
              <p className="text-sm">
                <a className="font-semibold underline" href={download.url} download={download.name}>
                  {download.name} download করুন
                </a> · {(download.size / 1048576).toFixed(1)} MB
              </p>
            )}
            {preview}
            {activeScene && (
              <p className="text-center text-[12px] muted">
                Scene {activeScene.index + 1}/{scenes.length} · {CUT_SCENE_LABEL[activeScene.type]} · {fmt(activeScene.start)}–{fmt(activeScene.end)}
              </p>
            )}
          </div>

          <div className="card space-y-3 p-3">
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Scene edit tabs">
              {TABS.map((t) => (
                <button key={t} role="tab" aria-selected={tab === t}
                  className={tab === t ? 'btn' : 'btn2'} onClick={() => setTab(t)}>{t}</button>
              ))}
            </div>
            {tab === 'Style' && stylePicker}
            {tab === 'Animation' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {([['pop', 'Pop'], ['fade-rise', 'Fade rise'], ['word-stagger', 'Word stagger'], ['none', 'None']] as [Entrance, string][]).map(([e, label]) => (
                    <button key={e} className={entrance === e ? 'btn' : 'btn2'} onClick={() => setEntrance(e)}>{label}</button>
                  ))}
                </div>
                <label className="block text-xs">Scene animation speed · {sceneMs}ms
                  <input className="w-full" type="range" min={0} max={900} step={20} value={sceneMs}
                    onChange={(e) => setSceneMs(Number(e.target.value))} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={wordPop} onChange={(e) => setWordPop(e.target.checked)} /> Word pop
                </label>
              </div>
            )}
            {tab === 'Text' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {FONTS.map(([name, family]) => (
                    <button key={name} className={fontFamily === family ? 'btn' : 'btn2'}
                      style={{ fontFamily: family }} onClick={() => setFontFamily(family)}>{name}</button>
                  ))}
                </div>
                <label className="block text-xs">Text size · {textScale.toFixed(2)}x
                  <input className="w-full" type="range" min={0.7} max={1.5} step={0.05} value={textScale}
                    onChange={(e) => setTextScale(Number(e.target.value))} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={showSubtitle} onChange={(e) => setShowSubtitle(e.target.checked)} />
                  Subtitle (চলতি শব্দে রং, নিচে scrim)
                </label>
              </div>
            )}
            {tab === 'Picture' && framingControls}
            {tab === 'Colour' && (
              <div className="space-y-3">
                <p className="label">Accent colour</p>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENTS.map((c) => (
                    <button key={c} title={c} aria-label={'Accent ' + c} onClick={() => setAccent(c)}
                      className="h-9 w-9 rounded-full border"
                      style={{ background: c, outline: accent === c ? '3px solid var(--text-primary)' : 'none' }} />
                  ))}
                  <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} aria-label="Custom accent" />
                  <span className="text-xs">{accent}</span>
                </div>
                <p className="label">Background override</p>
                <div className="flex items-center gap-2">
                  <input type="color" value={bgOverride || style.gradient.from}
                    onChange={(e) => setBgOverride(e.target.value)} aria-label="Background colour" />
                  <button className="btn2" onClick={() => setBgOverride('')}>Style-এর background</button>
                </div>
              </div>
            )}
            {tab === 'Sound' && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={sfxOn} onChange={(e) => setSfxOn(e.target.checked)} />
                  Scene SFX (pop/ding)
                </label>
                <label className="block text-xs">SFX volume · {sfxVol}%
                  <input className="w-full" type="range" min={0} max={100} value={sfxVol}
                    onChange={(e) => setSfxVol(Number(e.target.value))} />
                </label>
                <label className="block text-xs">Voice volume · {voiceVol}%
                  <input className="w-full" type="range" min={0} max={150} value={voiceVol}
                    onChange={(e) => { setVoiceVol(Number(e.target.value)); if (voiceGainRef.current) voiceGainRef.current.gain.value = Number(e.target.value) / 100; }} />
                </label>
                <label className="block text-xs">Music volume · {musicVol}% (render-এ voice + SFX থাকে)
                  <input className="w-full" type="range" min={0} max={60} value={musicVol}
                    onChange={(e) => setMusicVol(Number(e.target.value))} />
                </label>
                <button className="btn2" onClick={() => playSfx('pop')}>SFX test</button>
              </div>
            )}
            {tab === 'Pauses' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {([['short', 'ছোট pause cut'], ['all', 'সব silence cut'], ['none', 'Cut নেই']] as [PauseMode, string][]).map(([m, label]) => (
                    <button key={m} className={pauseMode === m ? 'btn' : 'btn2'}
                      onClick={() => { setPauseMode(m); setKeepWhole(false); }}>{label}</button>
                  ))}
                </div>
                {silence && <p className="text-sm">{formatDurationReadout(silence)}</p>}
                <button className="btn2" onClick={() => setKeepWhole((k) => !k)}>
                  {keepWhole ? 'Silence cut আবার লাগান' : 'Keep whole video (cut ফেরত নিন)'}
                </button>
                {props.onApplyCuts && file && silence && silence.cuts.length > 0 && (
                  <button className="btn2" onClick={() => {
                    const ok = props.onApplyCuts!(silence.segments, file);
                    setNote(ok ? 'Silence cut timeline-এ বসল — Undo আছে' : 'Timeline-এ বসানো যায়নি (একটা intact clip লাগবে)');
                  }}>Timeline-এ silence cut বসান</button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2" aria-label="Scene list">
            {scenes.map((s) => (
              <article key={s.id} draggable
                onDragStart={() => setDragId(s.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragId) reorderScene(dragId, s.id); setDragId(null); }}
                onClick={() => { setSelectedId(s.id); seek(s.start + 0.01); }}
                onDoubleClick={() => setEditingId(s.id)}
                className="card cursor-pointer space-y-2 p-3"
                style={selectedId === s.id ? { outline: `2px solid ${accent}` } : undefined}>
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <b>{s.index + 1}. {CUT_SCENE_LABEL[s.type]}</b>
                  <span className="muted">{fmt(s.start)}–{fmt(s.end)}</span>
                  <span className="muted">drag = order · double-click = edit</span>
                  <span className="flex-1" />
                  <button className="btn2" onClick={(e) => { e.stopPropagation(); setEditingId(editingId === s.id ? null : s.id); }}>Edit</button>
                  <button className="btn2" aria-label={'Remove scene ' + (s.index + 1)}
                    onClick={(e) => { e.stopPropagation(); removeScene(s.id); }}>Remove</button>
                </div>
                <p className="text-sm" style={{ fontFamily }}>{s.transcript || '(কথা নেই — Edit-এ লিখুন)'}</p>
                {s.lines.length > 0 && (
                  <p className="text-[15px] font-bold" style={{ fontFamily }}>
                    {s.lines.map((l, li) => (
                      <span key={li} className="block">
                        {l.words.map((w, wi) => (
                          <span key={wi} style={w.x ? { color: s.accent || accent } : undefined}>{w.t} </span>
                        ))}
                      </span>
                    ))}
                  </p>
                )}
                {editingId === s.id && (
                  <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-xs">Transcript
                      <textarea className="field w-full" rows={2} value={s.transcript}
                        onChange={(e) => patchScene(s.id, { transcript: e.target.value })} />
                    </label>
                    <label className="block text-xs">বড় লাইন (প্রতি লাইনে একটা row)
                      <textarea className="field w-full" rows={3} value={linesToText(s.lines)}
                        onChange={(e) => {
                          const hero = s.lines.flatMap((l) => l.words).find((w) => w.x)?.t || '';
                          patchScene(s.id, { lines: textToLines(e.target.value, hero) });
                        }} />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-xs">Scene type / layout
                        <select className="field w-full" value={s.type}
                          onChange={(e) => patchScene(s.id, { type: e.target.value as CutSceneType })}>
                          {CUT_SCENE_TYPES.map((t) => <option key={t} value={t}>{CUT_SCENE_LABEL[t]}</option>)}
                        </select>
                      </label>
                      <label className="block text-xs">Video layout
                        <select className="field w-full" value={s.layout || ''}
                          onChange={(e) => patchScene(s.id, { layout: (e.target.value || undefined) as ResolvedScene['layout'] })}>
                          <option value="">Style default</option>
                          <option value="ring">Ring</option>
                          <option value="full">Full video</option>
                          <option value="square-left">Square + text</option>
                          <option value="mobile">Mobile frame</option>
                        </select>
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-xs">Scene accent
                      <input type="color" value={s.accent || accent}
                        onChange={(e) => patchScene(s.id, { accent: e.target.value })} />
                      <button className="btn2" onClick={() => patchScene(s.id, { accent: undefined })}>Global accent</button>
                    </label>
                  </div>
                )}
              </article>
            ))}
            {scenes.length === 0 && (
              <p className="muted text-sm">Scene নেই — Auto Edit step থেকে বানান।</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
