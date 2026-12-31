/**
 * CutMasterFlow — CutMaster-er flow hubuhu (user order 2026-12-30 13:20).
 * 1 Video (style select + load + ring/framing, Looks right)
 * 2 AI (provider choice, Download audio, Copy prompt, JSON paste
 *    "The AI's answer", Open in editor)
 * 3 Edit (Style/Animation/Text/Picture/Colour/Sound/Pauses, 17 layout,
 *    scene list/edit)  4 MP4 (Make MP4, Full HD default, download).
 * Automatic paste-er alada flow nai. Muse chaile nije JSON baniye
 * paste kore dite pare, kintu UI CutMaster-er motoi.
 * Style card shudhu CutMaster-er 5ta: Reel Edit FREE +
 * Gold/Lime/Neon/Studio Premium. Extra style card delete
 * (user order 2026-12-30); pluggable config vitore thake, UI-te na.
 * Design pray same: dark stage, pill step/tab, rounded card.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeSamples, formatDurationReadout, type KeepSegment, type PauseMode, type SilenceAnalysis } from '../auto/silence';
import { decodeMono16k, vadSegments, type SpeechSeg } from '../auto/speechSync';
import {
  CUT_SCENE_LABEL, PROVIDER_PACKAGES, androidSendIntent, applySceneLayout, autoScenesFromWords,
  autoScriptJson, buildBeepWav,
  bytesToBase64, nativeBridge, FRESH_EDIT_STEPS, freshEditStepIndex,
  buildCutPrompt, currentLayoutId, layoutsForScene, SCENE_LAYOUTS, parseCutJson, removeRanges, resolveScenes,
  splitParts,
  type AudioPart, type CutLine, type CutSceneType, type ResolvedScene, type TimedCutWord,
} from './cutJson';
import {
  getStyle, listUiStyles, loadCustomStyles, registerTemplates,
  type Entrance, type StyleConfig, type VideoMode,
} from './styleRegistry';
import { EDIT_TEMPLATES, SAVED_MUSIC, TEMPLATE_CONFIGS } from './templates';
import { SAMPLE_DURATION, SAMPLE_PARTS, SAMPLE_TITLE, SAMPLE_TOPIC, sampleJsonText } from './sample';
import { sfxSchedule, type SfxKind } from './sfx';
import { transcribeBangla, type AutoProgress } from './autoAsr';
import { MAX_SAVED_BYTES, clearLegacyProjectFile, deleteSavedProject, listSavedProjects, loadProjectFile, loadProjectState, loadSavedProject, saveProjectState, saveSavedProject, type SavedProjectMeta } from './persist';
import { FACE_SAFE_DEFAULT, STAGE_H, STAGE_W, assignModerateLayouts, drawSceneFrame, faceSafeFraming, ringGeometry, type Framing, type SceneOverlay } from './sceneDraw';

const STEPS = ['Video', 'AI', 'Edit', 'MP4'] as const;
const PROVIDERS = [
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app', hint: 'Listens to audio. Good on a computer.' },
  { id: 'ai-studio', name: 'AI Studio', url: 'https://aistudio.google.com/', hint: 'Listens to audio. Works on phones too. Start with this one.' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/', hint: 'You type in what you said.' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', hint: 'You type in what you said.' },
] as const;
const TABS = ['Style', 'Animation', 'Text', 'Picture', 'Colour', 'Sound', 'Pauses'] as const;
type Tab = (typeof TABS)[number];
/** Browser MP4 (avc1) record korte pare kina — na parle label-e WebM.
 *  MP4 bole WebM deya misleading, tai label dynamic. */
const MP4_MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2'];
export function browserExportKind(): 'MP4' | 'WebM' {
  try {
    return typeof MediaRecorder !== 'undefined' && MP4_MIMES.some((m) => MediaRecorder.isTypeSupported(m)) ? 'MP4' : 'WebM';
  } catch { return 'WebM'; }
}
// Colour tab 10 swatch: blue/purple/rose/orange/yellow/green/sky/near-black/lime/pink
const ACCENTS = ['#1F5BFF', '#7C3AED', '#E11D48', '#F97316', '#FACC15', '#16A34A', '#0EA5E9', '#111827', '#C6F01C', '#EC4899'];
const FONTS: [string, string][] = [
  ['Hind Siliguri', '"Hind Siliguri",sans-serif'],
  ['Baloo Da 2', '"Baloo Da 2","Hind Siliguri",sans-serif'],
  ['Noto Serif Bengali', '"Noto Serif Bengali","Hind Siliguri",serif'],
  ['Tiro Bangla', '"Tiro Bangla","Hind Siliguri",serif'],
  ['Galada', 'Galada,"Hind Siliguri",cursive'],
  ['Mina', 'Mina,"Hind Siliguri",sans-serif'],
];

export interface CutMasterFlowProps {
  onAdd: (t: string) => void;
  onVideo: (f: File) => void;
  onCues?: (c: any[]) => void;
  onDuration?: (d: number) => void;
  initialFile?: File | null;
  onApplyCuts?: (segments: KeepSegment[], file: File) => boolean;
  onExport?: () => void;
  onStyleChange?: (name: string, accent: string) => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
/** CutMaster time readout: plain seconds, 1 decimal — "16.6 / 55.9". */
const sec1 = (s: number) => (Math.max(0, s)).toFixed(1);
/** Scene strip label: layout name (Full screen / Icon / ...), number age. */
const sceneStripLabel = (sc: ResolvedScene) =>
  SCENE_LAYOUTS.find((l) => l.id === currentLayoutId(sc))?.label
  || CUT_SCENE_LABEL[sc.type];

export default function CutMasterFlow(props: CutMasterFlowProps) {
  const [step, setStep] = useState(0);
  const [restoring, setRestoring] = useState(true); // refresh-e home flash na
  const [tab, setTab] = useState<Tab>('Style');
  const [menuOpen, setMenuOpen] = useState(false);
  // Header corner hamburger -> sidebar side theke khule, update ekhanei.
  useEffect(() => {
    const open = () => setMenuOpen(true);
    const home = (e: Event) => {
      // Home fresh (user 2026-12-31): ager video/edit screen-e roye
      // jabe na — current kaj clear, Saved list niche thakbe,
      // Saved Edit chaplei purono kaj khulbe.
      videoRef.current?.pause();
      pendingSavedRef.current = null;
      setMenuOpen(false); setStep(0); setFreshFlow(false);
      setTemplateChosen(false); setSentToAi(false); setSampleMode(false);
      setTab('Style'); setPlaying(false); setTime(0); setBusy('');
      setFile(null); setPoster(null); setDuration(0);
      setUrl((old) => { if (old) URL.revokeObjectURL(old); return ''; });
      setSamples(null); setParts([]); setSilence(null); setSpeech([]);
      setScenes([]); setWords([]); setJsonText(''); setProjectTitle('');
      setTopic(''); setRemoveCut([]); setClassTheme({}); setWarnings([]);
      setHistory([]); setOverlays([]); setSelectedId(null);
      setElementId(null); setTextEditId(null); setEditingId(null);
      setProjectId(null); setNote(''); setPromptFallback(false);
      setDownload(null); setThumbs(null); setThumbHeadline('');
      setRenderDone(null); setExportOpen(false);
      setFraming(FACE_SAFE_DEFAULT);
      framingLockedRef.current = false; restoreTimeRef.current = 0;
      saveProjectState({ atHome: true, step: 0 });
      void listSavedProjects().then(setSavedProjects);
      if ((e as CustomEvent).detail?.saved) {
        setTimeout(() => document.getElementById('cm-saved')
          ?.scrollIntoView({ behavior: 'smooth' }), 80);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('atlas-editor-menu', open);
    window.addEventListener('atlas-editor-home', home);
    // Canvas font ready: Baloo Da 2 800 load na hole fallback font-e
    // prothom frame ulta-palta dekhay.
    try { void document.fonts?.load('800 64px "Baloo Da 2"'); void document.fonts?.load('600 36px "Baloo Da 2"'); } catch { /* ignore */ }
    return () => { window.removeEventListener('atlas-editor-menu', open); window.removeEventListener('atlas-editor-home', home); };
  }, []);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [note, setNote] = useState('');
  const [styles] = useState<StyleConfig[]>(() => { loadCustomStyles(); registerTemplates(TEMPLATE_CONFIGS); return listUiStyles(); }); // 5 card + future template auto
  const [styleId, setStyleId] = useState('reel-edit');
  const [templateId, setTemplateId] = useState('normal'); // Template 1 · Normal
  const [sampleMode, setSampleMode] = useState(false); // Try sample: prompt+JSON readymade
  // Fresh edit steps (user 2026-12-31): Edit a video chaple full
  // 7 step upore dekhabe, ager kaj/sample carry hobe na.
  const [freshFlow, setFreshFlow] = useState(false);
  const [templateChosen, setTemplateChosen] = useState(false);
  const [sentToAi, setSentToAi] = useState(false);
  const style = getStyle(styleId);
  // Class Shorts: colour style vitore change holeo topic box +
  // niche kotha box + purple current word locked thakbe.
  const drawStyle: StyleConfig = templateId === 'class-shorts'
    ? { ...style, subtitleOn: true, topicBox: true, classClip: true,
        font: { ...style.font, subtitle: '"Hind Siliguri",sans-serif' },
        subtitle: { ...style.subtitle, currentColor: '#FFD400' } }
    : templateId === 'guidelines'
    ? { ...style, subtitleOn: true, guidelines: true,
        font: { ...style.font, subtitle: '"Hind Siliguri",sans-serif', heroScale: Math.max(style.font.heroScale, 1.12) },
        subtitle: { ...style.subtitle, currentColor: '#FFD400' } }
    : style;
  const [accent, setAccent] = useState(style.colors.accent);
  const [framing, setFraming] = useState<Framing>(FACE_SAFE_DEFAULT);
  const [playing, setPlaying] = useState(false);
  const [poster, setPoster] = useState<HTMLImageElement | null>(null);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoIconImg, setLogoIconImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const a = new Image(); a.onload = () => setLogoImg(a); a.src = '/logo-real.png';
    const b = new Image(); b.onload = () => setLogoIconImg(b); b.src = '/logo-real-icon.png';
  }, []);
  const [time, setTime] = useState(0);
  // auto analysis
  const [busy, setBusy] = useState('');
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [speech, setSpeech] = useState<SpeechSeg[]>([]);
  const [parts, setParts] = useState<AudioPart[]>([]);
  const [pauseMode, setPauseMode] = useState<PauseMode>('short');
  const [silence, setSilence] = useState<SilenceAnalysis | null>(null);
  const [keepWhole, setKeepWhole] = useState(false);
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]>(PROVIDERS[0]);
  const [jsonText, setJsonText] = useState('');
  const [promptFallback, setPromptFallback] = useState(false);
  const [sendPreparing, setSendPreparing] = useState(false);
  const [autoProgress, setAutoProgress] = useState<AutoProgress | null>(null);
  const [autoError, setAutoError] = useState('');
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
  const [fontFamily, setFontFamily] = useState(FONTS[0][1]); // subtitle/steps/badge ek family
  const [headlineFont, setHeadlineFont] = useState(FONTS[1][1]); // headline alada display
  const [fontsTick, setFontsTick] = useState(0);
  // Font load confirm kore draw: load howar age canvas-e ultapalta
  // conjunct/spacing dekhabe na. Select korle load kore puro text-e
  // ekshathe apply (ordhek purono ordhek notun na).
  const pickFont = useCallback((fam: string, headline = false) => {
    const name = fam.split(',')[0].replace(/"/g, '');
    const apply = () => { if (headline) setHeadlineFont(fam); else setFontFamily(fam); setFontsTick((n) => n + 1); };
    try {
      void Promise.all([
        document.fonts.load(`700 48px "${name}"`),
        document.fonts.load(`800 64px "${name}"`),
        document.fonts.load(`600 36px "${name}"`),
      ]).then(apply).catch(apply);
    } catch { apply(); }
  }, []);
  useEffect(() => {
    try {
      void Promise.all(FONTS.flatMap(([name]) => [
        document.fonts.load(`700 48px "${name}"`),
        document.fonts.load(`800 64px "${name}"`),
      ])).then(() => setFontsTick((n) => n + 1)).catch(() => {});
    } catch { /* ignore */ }
  }, []);
  const [textScale, setTextScale] = useState(1);
  // Normal-e subtitle off (lines ekbar); Class Shorts template-e
  // niche box-e kotha onujayi lekha on.
  const [topic, setTopic] = useState(''); // Class Shorts uporer box
  // Class Shorts changeable: upore/nicher box colour + font colour
  const [classTheme, setClassTheme] = useState<{ topColor?: string; bottomColor?: string; topicColor?: string; keywordColor?: string; subColor?: string; subHighlightColor?: string }>({});
  const isClassShorts = templateId === 'class-shorts';
  const showSubtitle = isClassShorts || templateId === 'guidelines';
  const [bgOverride, setBgOverride] = useState('');
  const [sfxVol, setSfxVol] = useState(style.sound.sfxVol);
  const [musicVol, setMusicVol] = useState(style.sound.musicVol);
  const [voiceVol, setVoiceVol] = useState(100);
  const [sfxOn, setSfxOn] = useState(true);
  // render
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [download, setDownload] = useState<{ url: string; name: string; size: number; kind: 'MP4' | 'WebM' } | null>(null);
  const [thumbHeadline, setThumbHeadline] = useState('');
  const [thumbs, setThumbs] = useState<{ fb: string; yt: string } | null>(null);
  const [overlays, setOverlays] = useState<SceneOverlay[]>([]);
  const [overlayText, setOverlayText] = useState('');
  const [overlayScope, setOverlayScope] = useState<'scene' | 'whole'>('scene');
  const [elementId, setElementId] = useState<string | null>(null); // double-click element panel
  const [textEditId, setTextEditId] = useState<string | null>(null); // video text click edit
  const [voiceSync, setVoiceSync] = useState(0); // -50..50
  const [musicMode, setMusicMode] = useState<'none' | 'soft' | 'own' | 'saved'>('none');
  const [musicTrack, setMusicTrack] = useState(SAVED_MUSIC[0].id); // saved bg music
  const [cleanedVoice, setCleanedVoice] = useState(false);
  const [exportRes, setExportRes] = useState<'1080' | '720'>('720'); // default HD 720, Full HD option ache
  const exportKind = browserExportKind();
  const [renderPaused, setRenderPaused] = useState(false);
  const [renderEta, setRenderEta] = useState(0);
  const [renderDone, setRenderDone] = useState<{ sec: number; size: number; res: string } | null>(null);
  const [history, setHistory] = useState<ResolvedScene[][]>([]);
  const [removeCut, setRemoveCut] = useState<{ start: number; end: number }[]>([]);
  const [reshuffle, setReshuffle] = useState(0);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedProjectMeta[]>([]);
  const newVideoInputRef = useRef<HTMLInputElement>(null);
  const pendingSavedRef = useRef<SavedProjectMeta | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const musicSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const softTimerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const renderStartRef = useRef(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileKeyRef = useRef('');
  const restoredRef = useRef(false);
  const restoreTimeRef = useRef(0);
  const framingLockedRef = useRef(false); // user marking / saved marking poster auto-detect diye paltabe na
  const pinchRef = useRef<{ dist: number; ringSize: number; cx: number; cy: number } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const framingLiveRef = useRef<Framing>(FACE_SAFE_DEFAULT);
  const framingDragRef = useRef(false);
  const overlaysLiveRef = useRef<SceneOverlay[]>([]);
  const sfxCacheRef = useRef<{ scenes: unknown; words: unknown; sched: ReturnType<typeof sfxSchedule> } | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const ctxCanvasRef = useRef<HTMLCanvasElement | null>(null); // canvas remount hole notun ctx, nahole kalo preview
  const downPosRef = useRef<{x:number;y:number}|null>(null);
  const analyzedKeyRef = useRef('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const lastSceneRef = useRef<string | null>(null);
  const firedSfxRef = useRef<Set<string>>(new Set()); const prevTimeRef = useRef(0);
  const keepSegmentsRef = useRef<KeepSegment[]>([]);
  const stateRef = useRef<any>({});
  if (!framingDragRef.current) framingLiveRef.current = framing;
  stateRef.current = { step, poster, logoImg, logoIconImg, scenes, style: drawStyle, accent, framing, words, showSubtitle, topic, classTheme, textScale, fontFamily, headlineFont, bgOverride, entrance, sceneMs, wordPop, duration, keepWhole, silence, sfxOn, sfxVol, overlays, voiceSync, removeCut, autoBusy: !!autoProgress };

  const keepSegments: KeepSegment[] = useMemo(() => {
    const base: { start: number; end: number }[] = keepWhole || !silence
      ? (duration ? [{ start: 0, end: duration }] : [])
      : silence.segments.map((s) => ({ start: s.sourceStart, end: s.sourceEnd }));
    if (!removeCut.length) return keepWhole || !silence ? [] : silence.segments;
    const out: KeepSegment[] = [];
    for (const seg of base) {
      let pieces = [seg];
      for (const r of removeCut) {
        pieces = pieces.flatMap((pc) => {
          if (r.end <= pc.start || r.start >= pc.end) return [pc];
          const next: { start: number; end: number }[] = [];
          if (r.start > pc.start) next.push({ start: pc.start, end: r.start });
          if (r.end < pc.end) next.push({ start: r.end, end: pc.end });
          return next;
        });
      }
      for (const pc of pieces) if (pc.end - pc.start > 0.05) {
        out.push({ index: out.length, start: pc.start, end: pc.end, duration: pc.end - pc.start, sourceStart: pc.start, sourceEnd: pc.end, outputStart: 0, outputEnd: 0 });
      }
    }
    let acc = 0;
    for (const s of out) { s.outputStart = acc; acc += s.duration; s.outputEnd = acc; }
    return out;
  }, [keepWhole, silence, removeCut, duration]);
  keepSegmentsRef.current = keepSegments;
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
  useEffect(() => {
    // Playback-e panel scene strip-er sathei egobe (pichiye thakbe na)
    if (playing && activeScene && selectedId !== activeScene.id) setSelectedId(activeScene.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, activeScene?.id]);

  const applyStyle = useCallback((s: StyleConfig) => {
    setStyleId(s.id);
    setAccent(s.colors.accent);
    setFraming((f) => ({ ...f, mode: s.layout.videoMode }));
    setEntrance(s.animation.entrance); setSceneMs(s.animation.sceneMs); setWordPop(s.animation.wordPop);
    setSfxVol(s.sound.sfxVol); setMusicVol(s.sound.musicVol);
  }, []);

  const applySavedState = useCallback((saved: any, id: string) => {
    setProjectId(id);
    if (saved?.styleId) setStyleId(saved.styleId);
    if (saved?.accent) setAccent(saved.accent);
    if (saved?.framing) { setFraming(saved.framing); framingLockedRef.current = true; }
    setScenes(Array.isArray(saved?.scenes) ? saved.scenes : []);
    setWords(Array.isArray(saved?.words) ? saved.words : []);
    setJsonText(saved?.jsonText || '');
    setProjectTitle(saved?.projectTitle || '');
    if (saved?.templateId) setTemplateId(saved.templateId);
    setSampleMode(!!saved?.sampleMode);
    setTopic(saved?.topic || '');
    setClassTheme(saved?.classTheme && typeof saved.classTheme === 'object' ? saved.classTheme : {});
    setRemoveCut(Array.isArray(saved?.removeCut) ? saved.removeCut : []);
    if (saved?.tab) setTab(saved.tab);
    setKeepWhole(!!saved?.keepWhole);
    if (saved?.pauseMode) setPauseMode(saved.pauseMode);
    const prov = PROVIDERS.find((pr) => pr.id === saved?.providerId);
    if (prov) setProvider(prov);
    if (Array.isArray(saved?.overlays)) setOverlays(saved.overlays.filter((o: any) => o && o.kind === 'text'));
    if (typeof saved?.textScale === 'number') setTextScale(saved.textScale);
    if (saved?.fontFamily) setFontFamily(saved.fontFamily);
    if (saved?.headlineFont) setHeadlineFont(saved.headlineFont);
    if (saved?.bgOverride != null) setBgOverride(saved.bgOverride);
    if (typeof saved?.sfxVol === 'number') setSfxVol(saved.sfxVol);
    if (typeof saved?.musicVol === 'number') setMusicVol(saved.musicVol);
    if (saved?.musicMode) setMusicMode(saved.musicMode);
    if (saved?.musicTrack) setMusicTrack(saved.musicTrack);
    if (typeof saved?.voiceSync === 'number') setVoiceSync(saved.voiceSync);
    if (saved?.selectedId) setSelectedId(saved.selectedId);
    if (typeof saved?.time === 'number' && saved.time > 0) { restoreTimeRef.current = saved.time; setTime(saved.time); }
    const hasScenes = Array.isArray(saved?.scenes) && saved.scenes.length > 0;
    // Refresh-e eki step: saved step thakle shetai, home-e ferot na
    setStep(saved?.atHome ? 0
      : typeof saved?.step === 'number' ? Math.min(3, Math.max(0, saved.step))
      : hasScenes ? 2 : saved?.jsonText ? 1 : 0);
  }, []);
  const openSavedProject = useCallback(async (meta: SavedProjectMeta) => {
    const loaded = await loadSavedProject(meta.id);
    if (!loaded) { setNote('Saved kaj pawa jayni'); return; }
    if (!loaded.file) {
      pendingSavedRef.current = loaded.meta;
      setNote('Boro video cache cap-er karone rakha hoyni — ek video select korun, JSON shoho edit fire ashbe');
      newVideoInputRef.current?.click();
      return;
    }
    const f = loaded.file;
    fileKeyRef.current = `${f.name}:${f.size}:${f.lastModified}`;
    analyzedKeyRef.current = '';
    setFile(f); setDuration(0); setSamples(null); setParts([]); setSilence(null); setDownload(null);
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
    setFreshFlow(false);
    applySavedState(loaded.meta.state, loaded.meta.id);
    saveProjectState({ ...loaded.meta.state, projectId: loaded.meta.id, fileName: f.name });
    void clearLegacyProjectFile();
    setNote('Saved edit khullo — JSON shoho ager kaj');
  }, [applySavedState]);
  const removeSavedProject = useCallback(async (id: string) => {
    await deleteSavedProject(id);
    setSavedProjects(await listSavedProjects());
    setNote('Saved kaj delete holo — site data komlo');
  }, []);

  /** Edit a video: full fresh shuru — ager kaj/sample state
   *  carry na, 7 step bar upore, prothom step Template choose. */
  const startFreshEdit = useCallback(() => {
    videoRef.current?.pause();
    pendingSavedRef.current = null;
    setFreshFlow(true); setTemplateChosen(false); setSentToAi(false);
    setSampleMode(false); setStep(0); setTab('Style');
    setFile(null); setDuration(0); setSamples(null); setParts([]);
    setSilence(null); setSpeech([]); setDownload(null); setTime(0);
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return ''; });
    setScenes([]); setWords([]); setJsonText(''); setProjectTitle('');
    setTopic(''); setRemoveCut([]); setClassTheme({}); setWarnings([]);
    setHistory([]); setOverlays([]); setSelectedId(null);
    setElementId(null); setTextEditId(null); setEditingId(null);
    setProjectId(null); setNote(''); setPromptFallback(false);
    setThumbs(null); setThumbHeadline(''); setRenderDone(null);
    setExportOpen(false); setFraming(FACE_SAFE_DEFAULT);
    framingLockedRef.current = false; restoreTimeRef.current = 0;
    saveProjectState({ atHome: true, step: 0 });
    setTimeout(() => document.getElementById('cm-template')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, []);

  /* ---------- upload (browser-ei, duplicate nai) ---------- */
  const acceptFile = useCallback((f: File | null | undefined, fromHome = false, forceNew = false, isSample = false) => {
    if (!f) return;
    if (!f.type.startsWith('video/') && !f.type.startsWith('audio/')) { setNote('শুধু ভিডিও ফাইল দিন'); return; }
    const key = `${f.name}:${f.size}:${f.lastModified}`;
    const pending = pendingSavedRef.current;
    // Notun video dile fresh steps (user 2026-12-31): eki video
    // abar dileo ager JSON/scene/edit carry hobe na. Shudhu Saved
    // theke Edit (pending) hole purono kaj khulbe.
    void forceNew;
    fileKeyRef.current = key;
    setSampleMode(isSample); setSentToAi(false); if (!isSample) setFreshFlow(true);
    analyzedKeyRef.current = '';
    void clearLegacyProjectFile(); // duplicate copy na — cache cap
    setFile(f); setOverlays([]); setSelectedId(null); setDuration(0); setSamples(null); setParts([]); setSilence(null);
    setDownload(null);
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
    if (pending) {
      pendingSavedRef.current = null;
      applySavedState(pending.state, pending.id);
      saveProjectState({ ...pending.state, projectId: pending.id, fileName: f.name });
      setNote('Saved edit fire elo — JSON shoho');
    } else {
      framingLockedRef.current = false;
      restoreTimeRef.current = 0;
      setProjectId('project-' + Date.now().toString(36));
      // Fresh project: ager video-r JSON/scene/edit kichui carry na.
      // Template/style/model choice thakbe (upload-er age choose kora).
      setScenes([]); setWords([]); setJsonText(''); setProjectTitle(''); setTopic(''); setRemoveCut([]);
      setClassTheme({}); setWarnings([]); setHistory([]); setSpeech([]);
      setElementId(null); setTextEditId(null); setEditingId(null); setTab('Style');
      setTextScale(1); setBgOverride(''); setVoiceSync(0); setReshuffle(0);
      setThumbs(null); setThumbHeadline(''); setRenderDone(null); setPromptFallback(false);
      setPauseMode('short');
      setTime(0); setKeepWhole(false); setFraming(FACE_SAFE_DEFAULT);
      setNote(`ভিডিও load হলো: ${f.name} — ring/framing ঠিক করে Looks right চাপুন`);
      setStep(0);
    }
    if (!fromHome) props.onVideo(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applySavedState]);

  useEffect(() => { if (props.initialFile) acceptFile(props.initialFile, true); }, [props.initialFile, acceptFile]);
  // Refresh persist: video + scene + style + step fire ashe, homepage na.
  // Restore shesh na howa porjonto home render hoy na (restoring),
  // localStorage state na thakle Saved list-er sobcheye notun kaj
  // theke restore hoy — refresh-e home page-e chole jabe na.
  const latestStateRef = useRef<any>(null);
  useEffect(() => {
    let dead = false;
    const guard = setTimeout(() => { if (!dead) { restoredRef.current = true; setRestoring(false); } }, 4000);
    (async () => {
      try {
        let saved = loadProjectState();
        const list = await listSavedProjects();
        if (!dead) setSavedProjects(list);
        if (!saved && list.length && !props.initialFile) {
          // localStorage hariye geleo Saved thekei eki kaj fire ashbe
          saved = { ...list[0].state, projectId: list[0].id };
        }
        // Home-e thaka obosthay refresh holeo home fresh — ager
        // video fire ashbe na, Saved list thekei khulte hobe.
        if (saved?.atHome) return;
        const savedRec = saved?.projectId ? await loadSavedProject(saved.projectId) : null;
        const f = savedRec?.file || (saved ? await loadProjectFile() : null);
        if (dead || props.initialFile) return;
        if (saved && !f && savedRec?.meta) {
          // Boro video cap-e rakha hoyni: step eki thakbe, home na —
          // video select korlei JSON shoho eki jaygay fire ashbe.
          pendingSavedRef.current = savedRec.meta;
          applySavedState(saved, savedRec.meta.id);
          setNote('Video ta abar select korun — JSON shoho eki edit-e fire ashbe');
        } else if (saved && f) {
          fileKeyRef.current = `${f.name}:${f.size}:${f.lastModified}`;
          setFile(f); setUrl(URL.createObjectURL(f));
          applySavedState(saved, saved.projectId || savedRec?.meta.id || 'project-' + Date.now().toString(36));
          const restoredId = saved.projectId || savedRec?.meta.id;
          if (restoredId) setSavedProjects(await saveSavedProject(restoredId, f, { ...saved, projectId: restoredId }));
          void clearLegacyProjectFile(); // ek copy-i thakbe, duplicate na
          setNote('আগের edit ফিরে এলো — যেখানে ছিলে সেখান থেকেই');
        }
      } catch { /* restore fail hole fresh start, atke thakbe na */ }
      finally {
        clearTimeout(guard);
        if (!dead) { restoredRef.current = true; setRestoring(false); }
      }
    })();
    return () => { dead = true; clearTimeout(guard); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!restoredRef.current || !file) return;
    const state = {
      step, tab, styleId, accent, framing, scenes, words, jsonText,
      projectTitle, keepWhole, pauseMode, removeCut, projectId, templateId, topic, classTheme,
      providerId: provider.id, sampleMode,
      overlays: overlays.filter((o) => o.kind === 'text').map(({ img, ...rest }) => rest),
      textScale, fontFamily, headlineFont, bgOverride, sfxVol, musicVol, musicMode, musicTrack, voiceSync, selectedId,
      atHome: false,
      fileName: file.name, time: videoRef.current?.currentTime || time,
    };
    latestStateRef.current = state;
    // localStorage sathe sathe (refresh jekono muhurte holeo step thakbe),
    // IndexedDB Saved debounce-e (boro video bar bar lekha na).
    saveProjectState(state);
    const t = setTimeout(() => {
      if (projectId) void saveSavedProject(projectId, file, latestStateRef.current || state).then(setSavedProjects);
    }, 800);
    return () => clearTimeout(t);
  }, [file, step, tab, styleId, accent, framing, scenes, words, jsonText, projectTitle, keepWhole, pauseMode, removeCut, projectId, templateId, topic, classTheme, provider, overlays, textScale, fontFamily, headlineFont, bgOverride, sfxVol, musicVol, musicMode, musicTrack, voiceSync, selectedId, sampleMode]);
  // Refresh-e jekhane chilo sekhane: proti 1s + pagehide-e pura state save
  useEffect(() => {
    const saveNow = () => {
      if (!restoredRef.current || !file) return;
      const cur = latestStateRef.current || loadProjectState() || {};
      saveProjectState({ ...cur, time: videoRef.current?.currentTime || cur.time || 0 });
    };
    const iv = setInterval(saveNow, 1000);
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', saveNow);
    return () => { clearInterval(iv); window.removeEventListener('pagehide', saveNow); document.removeEventListener('visibilitychange', saveNow); };
  }, [file]);
  useEffect(() => {
    // Theme accent = selected style/accent (CutMaster moto UI accent mile)
    const root = document.documentElement;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', accent);
    root.style.setProperty('--accent-pressed', accent);
    root.style.setProperty('--accent-ink', accent);
    root.style.setProperty('--playhead', accent);
    props.onStyleChange?.(style.name, accent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accent, style.name]);
  useEffect(() => {
    try { localStorage.setItem('atlas-cutmaster-autosave', JSON.stringify({ styleId, framing, accent, scenes: scenes.length })); } catch { /* ignore */ }
  }, [styleId, framing, accent, scenes.length]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);


  /* First-frame poster + face auto-centre: Play charai preview dekhabe,
     framing default-e face ring-er centre-e (clip na). */
  useEffect(() => {
    if (!url) { setPoster(null); return; }
    let dead = false;
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const grab = async () => {
      try {
        const c = document.createElement('canvas');
        c.width = v.videoWidth || 720; c.height = v.videoHeight || 1280;
        const cx = c.getContext('2d'); if (!cx) return;
        cx.drawImage(v, 0, 0, c.width, c.height);
        const img = new Image();
        img.onload = () => { if (!dead) setPoster(img); };
        img.src = c.toDataURL('image/jpeg', 0.82);
        // Face centre: FaceDetector thakle tai, na hole skin-tone centroid (upper 2/3).
        let fx = 0.5, fy = 0.38, fw = 0.46, fh = 0.36, found = false;
        const FD = (window as any).FaceDetector;
        if (FD) {
          try {
            const faces = await new FD({ fastMode: true }).detect(c);
            if (faces?.[0]?.boundingBox) {
              const b = faces[0].boundingBox;
              fx = (b.x + b.width / 2) / c.width; fy = (b.y + b.height / 2) / c.height; fw = b.width / c.width; fh = b.height / c.height; found = true;
            }
          } catch { /* heuristic below */ }
        }
        if (!found) {
          const sw = 160, sh = Math.max(1, Math.round(160 * c.height / c.width));
          const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
          const sctx = sc.getContext('2d');
          if (sctx) {
            sctx.drawImage(v, 0, 0, sw, sh);
            const data = sctx.getImageData(0, 0, sw, sh).data;
            let sx = 0, sy = 0, n = 0, minX = sw, maxX = 0, minY = sh, maxY = 0;
            for (let y = 0; y < sh * 0.72; y++) for (let x = 0; x < sw; x++) {
              const i = (y * sw + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
              if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 15) {
                sx += x; sy += y; n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
              }
            }
            if (n > sw * sh * 0.004) { fx = sx / n / sw; fy = sy / n / sh; fw = Math.min(0.8, Math.max(0.3, (maxX - minX) / sw)); fh = Math.min(0.6, Math.max(0.28, (maxY - minY) / sh)); found = true; }
          }
        }
        if (found && !dead && !framingLockedRef.current) {
          // Face-safe: ring boro, zoom kom, offset clamp — forehead/ears clip na.
          setFraming((f) => faceSafeFraming({ cx: fx, cy: fy, w: fw, h: fh }, c.width, c.height, f.mode));
        }
      } catch { /* poster optional */ }
    };
    v.onloadeddata = () => { v.currentTime = Math.min(0.12, (v.duration || 1) / 4); };
    v.onseeked = () => void grab();
    return () => { dead = true; v.removeAttribute('src'); };
  }, [url]);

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
      setNote(`অডিও তৈরি: ${fmt(decoded.duration)} · AI step-e model choose kore Send chapben`);
    } catch (e: any) {
      setNote('অডিও analysis হয়নি: ' + (e?.message || e));
    } finally { setBusy(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauseMode]);

  useEffect(() => { if (file) void analyze(file); }, [file, analyze]);
  useEffect(() => {
    if (samples) setSilence(analyzeSamples(samples, 16000, { mode: pauseMode }));
  }, [samples, pauseMode]);

  const prompt = useMemo(
    () => buildCutPrompt({ parts: Math.max(1, parts.length), styleId, templateId,
      promptVariant: templateId === 'class-shorts' ? 'class' : undefined }),
    [parts.length, styleId, templateId]);

  const finishScenes = useCallback((rawNext: ResolvedScene[], timed: TimedCutWord[], warns: string[], msg: string, keepTime = 0) => {
    // User rule: screen default boro/full, shudhu relevant
    // animation-er jayga lagle specially choto, frequency moderate.
    const next = assignModerateLayouts(rawNext);
    setScenes(next); setWords(timed); setWarnings(warns);
    setSelectedId(next[0]?.id || null); setStep(2); setTime(keepTime);
    if (videoRef.current) videoRef.current.currentTime = keepTime;
    props.onCues?.(next.map((s, i) => ({
      id: i + 1, start: s.start, end: s.end, text: s.transcript,
      words: timed.filter((w) => w.start >= s.start && w.start < s.end)
        .map((w) => ({ word: w.word, start: w.start, end: w.end, index: w.n })),
    })));
    setNote(msg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sample readymade: video + proper prompt + JSON sob ready.
  // Try sample chaple template choose korte hobe, choose korlei
  // sathe sathe editor khulbe (upload/frame/Send step nai).
  const samplePrompt = useMemo(
    () => buildCutPrompt({ parts: SAMPLE_PARTS, styleId, templateId,
      promptVariant: templateId === 'class-shorts' ? 'class' : undefined }),
    [styleId, templateId]);

  const openSampleEditor = useCallback((tid: string, keepTime = 0) => {
    const json = sampleJsonText(tid);
    setJsonText(json);
    const parsed = parseCutJson(json);
    if (!parsed.ok) { setNote('Sample JSON apply hoyni'); return; }
    const resolved = resolveScenes(parsed.script, splitParts(SAMPLE_DURATION, []), SAMPLE_DURATION, []);
    setProjectTitle(SAMPLE_TITLE); setTopic(SAMPLE_TOPIC);
    finishScenes(resolved.scenes, resolved.timedWords, [],
      `Sample editor khullo: ${resolved.scenes.length} scene`, keepTime);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [finishScenes]);

  const loadSample = useCallback(async () => {
    setFreshFlow(false);
    try {
      setBusy('Sample load hocche...');
      const res = await fetch('/sample-1min.mp4');
      if (!res.ok) throw new Error('sample fetch fail');
      const blob = await res.blob();
      const f = new File([blob], 'sample-1min.mp4', { type: 'video/mp4' });
      acceptFile(f, false, true, true);
      setJsonText(sampleJsonText(templateId));
      setProjectTitle(SAMPLE_TITLE); setTopic(SAMPLE_TOPIC);
      setStep(0);
      setNote('Sample ready: video + prompt + JSON readymade — ekhon template choose korun, editor sathe sathe khulbe');
      setTimeout(() => document.getElementById('cm-template')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch { setNote('Sample load hoyni — nijer video din'); }
    finally { setBusy(''); }
  }, [acceptFile, templateId]);

  const applyAiJson = useCallback((raw: string) => {
    const parsed = parseCutJson(raw);
    if (!parsed.ok) { setWarnings(parsed.errors); setNote("The AI's answer apply হয়নি: " + parsed.errors[0]); return; }
    const useParts = parts.length ? parts : splitParts(duration || 1, speech);
    const resolved = resolveScenes(parsed.script, useParts, duration || 1, speech);
    setRemoveCut(removeRanges(parsed.script, resolved.timedWords, duration || 1));
    setProjectTitle(parsed.script.title || file?.name.replace(/\.[^.]+$/, '') || 'Untitled reel');
    if (parsed.script.topic) setTopic(parsed.script.topic);
    else if (parsed.script.title) setTopic(parsed.script.title);
    finishScenes(resolved.scenes, resolved.timedWords, [],
      `Editor khullo: ${resolved.scenes.length} scene${parsed.script.title ? ' · ' + parsed.script.title : ''}`);
  }, [parts, duration, speech, finishScenes, file]);

  /** Auto (user 2026-12-31): TinyASR Bangla phone-ei word+timing
   *  ber kore, rule diye scene/animation, JSON auto, editor khulbe.
   *  Gemini chat-e jawa lage na; Gemini route option hishebe thaklo. */
  const runAuto = useCallback(async () => {
    if (!samples || autoProgress) return;
    setWarnings([]); setAutoError('');
    videoRef.current?.pause();
    setAutoProgress({ phase: 'download', pct: 0, label: 'Auto shuru hocche...' });
    try {
      const timed = await transcribeBangla(samples, duration || 1, setAutoProgress);
      const autoScenes = autoScenesFromWords(timed, duration || 1);
      if (!autoScenes.length) throw new Error('Scene banano jayni');
      const title = timed.slice(0, 6).map((w) => w.word).join(' ')
        || file?.name.replace(/\.[^.]+$/, '') || 'Auto reel';
      const useParts = parts.length ? parts : splitParts(duration || 1, speech);
      setJsonText(autoScriptJson(timed, autoScenes, useParts, title));
      setProjectTitle(title);
      setTopic(title);
      setRemoveCut([]);
      setSentToAi(true);
      finishScenes(autoScenes, timed, [],
        `Auto editor khullo: ${timed.length} word, ${autoScenes.length} scene — vul word text-e click kore thik korun`);
    } catch (e: any) {
      setAutoError('Auto hoyni: ' + (e?.message || e) + ' — niche Gemini route diye korun');
    } finally { setAutoProgress(null); }
  }, [samples, autoProgress, duration, parts, speech, file, finishScenes]);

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

  /** Send: audio+prompt share diye app-e (user 2026-12-31 restore —
   * share-ei audio+prompt ekshathe jeto). Share na thakle direct
   * app intent + clipboard prompt + audio download fallback. */
  const sendToProvider = useCallback(async (pr: typeof PROVIDERS[number]) => {
    setProvider(pr);
    if (!samples || !parts.length) { setBusy('Audio ready hocche — ektu wait kore abar Send chapben'); return; }
    setSendPreparing(true);
    setNote('Audio ready hocche...');
    await new Promise((r) => window.setTimeout(r, 1200));
    const bytes = buildBeepWav(samples, parts);
    const audioFile = new File([bytes.buffer as ArrayBuffer], 'atlas-reel-audio.wav', { type: 'audio/wav' });
    setSendPreparing(false); setSentToAi(true);
    try { await navigator.clipboard.writeText(prompt); } catch { /* prompt file-eo jabe */ }
    // Prompt text share-e hariye jay (Gemini app) — tai prompt.txt
    // file hishebeo audio-r sathe jabe, text-o thakbe.
    const promptFile = new File([prompt], 'prompt.txt', { type: 'text/plain' });
    const httpsUrlDirect = pr.id === 'chatgpt' ? `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`
      : pr.id === 'claude' ? `https://claude.ai/new?q=${encodeURIComponent(prompt)}`
      : pr.id === 'gemini' ? `https://gemini.google.com/app?q=${encodeURIComponent(prompt)}`
      : `https://aistudio.google.com/prompts/new_chat?prompt=${encodeURIComponent(prompt)}`;
    const native = nativeBridge(window);
    const nativePkg = PROVIDER_PACKAGES[pr.id];
    if (native && nativePkg) {
      // APK-te achi: direct oi app-e audio attached + prompt lekha
      // obosthay jabe, user shudhu Send chapbe.
      try {
        // Chunked bridge: boro base64 ekbare dile call atke jay,
        // app khule na — tukro kore pathai.
        const nb = native as typeof native & {
          sendStart?: (p: string, t: string, f: string, m: string) => boolean;
          sendChunk?: (b: string) => boolean;
          sendEnd?: () => boolean;
        };
        let ok = false;
        if (nb.sendStart && nb.sendChunk && nb.sendEnd) {
          ok = nb.sendStart(nativePkg, prompt, 'atlas-reel-audio.wav', 'audio/wav');
          for (let i = 0; ok && i < bytes.length; i += 262143) {
            ok = nb.sendChunk(bytesToBase64(bytes.subarray(i, i + 262143)));
          }
          if (ok) ok = nb.sendEnd();
        } else {
          ok = native.sendToApp(nativePkg, prompt, bytesToBase64(bytes),
            'atlas-reel-audio.wav', 'audio/wav');
        }
        if (ok) { setNote(`${pr.name} khulche — audio + prompt.txt attached howar kotha, prompt copy-o ache (chat box-e na ashle long press paste), tarpor Send chapben`); return; }
        setNote('App-e pathano jay ni — abar Send chapben, na hole app update korun');
      } catch {
        setNote('App-e pathano jay ni — abar Send chapben, na hole app update korun');
      }
    }
    if (/Android/i.test(navigator.userAgent)) {
      // Direct oi app-ei dhukbe — share chooser ashbe na. Audio
      // download-e ready thakbe attach-er jonno, prompt EXTRA_TEXT
      // + clipboard-e. App na thakle web fallback prompt shoho.
      downloadAudio();
      const pkg = PROVIDER_PACKAGES[pr.id];
      window.location.href = pkg ? androidSendIntent(pkg, prompt, httpsUrlDirect) : httpsUrlDirect;
      return;
    }
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [audioFile] })) {
      try {
        const files = nav.canShare?.({ files: [audioFile, promptFile] }) ? [audioFile, promptFile] : [audioFile];
        await nav.share({ files, text: prompt, title: 'ATLAS reel audio + prompt' });
        setNote(`${pr.name} select korun — audio + prompt ekshathe gelo, tarpor send chapben`);
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    downloadAudio();
    const q = encodeURIComponent(prompt);
    const httpsUrl = pr.id === 'chatgpt' ? `https://chatgpt.com/?q=${q}`
      : pr.id === 'claude' ? `https://claude.ai/new?q=${q}`
      : pr.id === 'gemini' ? `https://gemini.google.com/app?q=${q}`
      : `https://aistudio.google.com/prompts/new_chat?prompt=${q}`;
    const pkg = pr.id === 'gemini' ? 'com.google.android.apps.bard'
      : pr.id === 'claude' ? 'com.anthropic.claude'
      : pr.id === 'chatgpt' ? 'com.openai.chatgpt' : '';
    const isAndroid = /Android/i.test(navigator.userAgent);
    const target = isAndroid && pkg
      ? `intent://${httpsUrl.replace('https://', '')}#Intent;scheme=https;package=${pkg};S.browser_fallback_url=${encodeURIComponent(httpsUrl)};end`
      : httpsUrl;
    setNote(`${pr.name} app khulche — prompt copy hoyeche (paste korun), audio download hoyeche (attach korun), tarpor send`);
    window.setTimeout(() => { window.location.href = target; }, 700);
  }, [samples, parts, prompt, downloadAudio]);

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
        if (cleanedVoice) {
          const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.24;
          mediaSrcRef.current.connect(hp); hp.connect(comp); comp.connect(voiceGainRef.current);
        } else {
          mediaSrcRef.current.connect(voiceGainRef.current);
        }
        voiceGainRef.current.connect(ctx.destination);
      }
      if (voiceGainRef.current) voiceGainRef.current.gain.value = voiceVol / 100;
      const dest = ctx.createMediaStreamDestination();
      voiceGainRef.current?.connect(dest);
      void ctx.resume().catch(() => {});
      return { ctx, dest };
    } catch { return null; }
  }, [voiceVol, cleanedVoice]);

  const playSfx = useCallback((kind: SfxKind, gainMul = 1, pitch = 1) => {
    const st = stateRef.current;
    if (!st.sfxOn || st.sfxVol <= 0) return;
    try {
      audioCtxRef.current ??= new AudioContext();
      const ctx = audioCtxRef.current; const t0 = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.value = (st.sfxVol / 100) * 0.5 * gainMul; void ctx.resume().catch(()=>{});
      master.connect(ctx.destination);
      const dest = (window as any).__atlasRenderDest as MediaStreamAudioDestinationNode | undefined;
      if (dest) master.connect(dest);
      const tone = (f0:number,f1:number,dur:number,type:OscillatorType='sine',vol=1,delay=0)=>{
        const o=ctx.createOscillator(),g=ctx.createGain();
        o.type=type; o.frequency.setValueAtTime(f0,t0+delay);
        o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t0+delay+dur);
        g.gain.setValueAtTime(vol,t0+delay);
        g.gain.exponentialRampToValueAtTime(0.0001,t0+delay+dur);
        o.connect(g); g.connect(master); o.start(t0+delay); o.stop(t0+delay+dur+0.02);
      };
      const noise=(dur:number,f0:number,f1:number,vol=1)=>{
        const len=Math.floor(ctx.sampleRate*dur), buf=ctx.createBuffer(1,len,ctx.sampleRate);
        const d=buf.getChannelData(0); for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
        const src=ctx.createBufferSource(); src.buffer=buf;
        const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.Q.value=1.2;
        bp.frequency.setValueAtTime(f0,t0); bp.frequency.exponentialRampToValueAtTime(f1,t0+dur);
        const g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t0);
        g.gain.exponentialRampToValueAtTime(vol,t0+dur*0.35);
        g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
        src.connect(bp); bp.connect(g); g.connect(master); src.start(t0);
      };
      // Prottek type alada recipe: waveform/envelope/pitch alada
      if(kind==='whoosh') noise(0.3,350,2600,0.85);
      else if(kind==='send'){ noise(0.2,900,3400,0.65); tone(650,1500,0.2,'sine',0.4); }
      else if(kind==='riser'){ tone(280*pitch,980*pitch,0.55,'triangle',0.5); noise(0.5,500,2200,0.18); }
      else if(kind==='ding'){ tone(1318*pitch,1318*pitch,0.38,'sine',0.8); tone(1975*pitch,1975*pitch,0.3,'sine',0.32,0.015); }
      else if(kind==='chime'){ tone(880*pitch,880*pitch,0.42,'sine',0.55); tone(1320*pitch,1320*pitch,0.34,'sine',0.28,0.03); }
      else if(kind==='click'){ tone(1900,850,0.055,'square',0.32); tone(520,280,0.09,'sine',0.65,0.025); }
      else if(kind==='tick') tone(1250*pitch,900*pitch,0.045,'triangle',0.55);
      else if(kind==='type'){ noise(0.035,1800*pitch,2600*pitch,0.5); tone(700*pitch,500*pitch,0.03,'square',0.14); }
      else if(kind==='bubble') tone(420*pitch,880*pitch,0.16,'sine',0.8);
      else if(kind==='cheer'){ noise(0.7,700*pitch,1500*pitch,0.55); tone(520*pitch,780*pitch,0.5,'triangle',0.2); }
      else if(kind==='thump') tone(150,62,0.24,'sine',0.95);
      else if(kind==='sweep'){ tone(720*pitch,300*pitch,0.28,'sawtooth',0.22); noise(0.24,1600,500,0.3); }
      else tone(560*pitch,230*pitch,0.14,'sine',0.9); // pop
    } catch { /* sfx optional */ }
  }, []);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      // Auto transcription chola-kalin preview draw bondho — CPU
      // worker-ke dao, na hole phone-e Auto onek slow hoye jay.
      if (stateRef.current.autoBusy) {
        raf = window.setTimeout(draw, 500) as unknown as number;
        return;
      }
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current, v = videoRef.current;
      if (!canvas || !v) return;
      // Canvas remount (step change / refresh restore) hole ager
      // detached canvas-er ctx-e akle notun preview puro kalo thake
      // (thumbnail thik, preview kalo bug). Canvas bodlale notun ctx.
      // desynchronized bad: kichu Android-e kalo/stale frame dito.
      if (ctxCanvasRef.current !== canvas || !ctxRef.current) {
        ctxCanvasRef.current = canvas;
        ctxRef.current = canvas.getContext('2d', { alpha: false } as CanvasRenderingContext2DSettings);
        canvas.addEventListener('contextlost', (ev) => {
          ev.preventDefault(); ctxRef.current = null; ctxCanvasRef.current = null;
        }, { once: true });
      }
      const ctx = ctxRef.current;
      if (!ctx) return;
      const st = stateRef.current;
      const t = v.currentTime || 0;
      // silence cut: jump over removed ranges while playing
      if (!v.paused && (st.removeCut?.length || (!st.keepWhole && st.silence?.segments?.length))) {
        const segs: KeepSegment[] = keepSegmentsRef.current;
        const inside = segs.some((sg) => t >= sg.sourceStart - 0.02 && t < sg.sourceEnd);
        if (!inside) {
          const next = segs.find((sg) => sg.sourceStart > t);
          if (next) v.currentTime = next.sourceStart + 0.01;
        }
      }
      const scene = st.scenes.find((s: ResolvedScene) => t >= s.start && t < s.end) || st.scenes[st.scenes.length - 1] || null;
      if (scene && scene.id !== lastSceneRef.current) lastSceneRef.current = scene.id;
      if (!v.paused && st.scenes?.length) {
        if (sfxCacheRef.current?.scenes !== st.scenes || sfxCacheRef.current?.words !== st.words)
          sfxCacheRef.current = { scenes: st.scenes, words: st.words, sched: sfxSchedule(st.scenes, st.words) };
        const sched = sfxCacheRef.current!.sched;
        const prev = prevTimeRef.current;
        for (const e of sched) {
          const key = e.at.toFixed(2) + e.kind;
          // crossing: silence jump/frame drop-eo scene change SFX miss hobe na
          if (e.at > prev - 0.02 && e.at <= t && t - e.at < 1.5 && !firedSfxRef.current.has(key)) { firedSfxRef.current.add(key); playSfx(e.kind, e.gain, e.pitch || 1); }
        }
        if (firedSfxRef.current.size > 400) firedSfxRef.current.clear();
      }
      const segs: KeepSegment[] = keepSegmentsRef.current;
      const outDur = segs.length ? segs.reduce((n: number, sg: KeepSegment) => n + sg.sourceEnd - sg.sourceStart, 0) : (st.duration || v.duration || 1);
      let outT = t;
      if (segs.length) {
        outT = 0;
        for (const sg of segs) {
          if (t >= sg.sourceEnd) outT += sg.sourceEnd - sg.sourceStart;
          else if (t > sg.sourceStart) { outT += t - sg.sourceStart; break; } else break;
        }
      }
      const sceneIdx = scene ? st.scenes.indexOf(scene) : -1;
      try {
      drawSceneFrame(ctx, {
        video: v, time: t, duration: st.duration || v.duration || 0,
        scene, prevScene: sceneIdx > 0 ? st.scenes[sceneIdx - 1] : null, style: { ...st.style, animation: { ...st.style.animation, entrance: st.entrance, sceneMs: st.sceneMs, wordPop: st.wordPop } },
        accent: st.accent, framing: framingLiveRef.current, words: st.words, // ek screen ek style
        showSubtitle: st.showSubtitle, topic: st.topic, classTheme: st.classTheme, textScale: st.textScale, fontFamily: st.fontFamily, headlineFont: st.headlineFont,
        bgOverride: st.bgOverride || undefined,
        progress: outDur > 0 ? outT / outDur : 0,
        overlays: overlaysLiveRef.current.length ? overlaysLiveRef.current : st.overlays, poster: st.poster, logoImg: st.logoImg, logoIconImg: st.logoIconImg,
        subtitleOffset: (st.voiceSync || 0) / 100,
        framingGuide: st.step === 0 && !!st.poster,
        playing: !v.paused && !v.ended, sceneTotal: st.scenes.length,
      });
      } catch {
        // Draw fail holeo kalo na: poster/video frame cover kore dao
        try {
          ctx.fillStyle = '#10162E'; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
          const src = st.poster || (v.readyState >= 2 ? v : null);
          if (src) ctx.drawImage(src, 0, 0, STAGE_W, STAGE_H);
        } catch { /* ignore */ }
      }
      prevTimeRef.current = t;
      setTime((prev) => (Math.abs(prev - t) > 0.08 ? t : prev));
      if (rendering && outDur > 0) {
        const pct = Math.min(100, Math.round((outT / outDur) * 100));
        setRenderPct(pct);
        const elapsed = (Date.now() - renderStartRef.current) / 1000;
        if (pct > 2 && pct < 100) setRenderEta(Math.max(0, Math.round((elapsed / pct) * (100 - pct))));
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); clearTimeout(raf); };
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
    if (v) v.currentTime = Math.max(0, Math.min(duration || v.duration || 0, t)); firedSfxRef.current.clear(); prevTimeRef.current = t;
    setTime(t);
  }, [duration]);

  const startMusic = useCallback((dest?: MediaStreamAudioDestinationNode) => {
    stopMusic();
    if (musicMode === 'saved') {
      // Saved bg music: voice-er niche ducking (musicVol-er 25%),
      // preview + MP4 export duitatei (dest-e route).
      try {
        const track = SAVED_MUSIC.find((m) => m.id === musicTrack) || SAVED_MUSIC[0];
        musicAudioRef.current ??= new Audio();
        const el = musicAudioRef.current;
        if (!el.src.endsWith(track.src)) el.src = track.src;
        el.loop = true; el.crossOrigin = 'anonymous';
        audioCtxRef.current ??= new AudioContext();
        const ctx = audioCtxRef.current;
        void ctx.resume().catch(() => {});
        if (!musicSrcRef.current) {
          musicSrcRef.current = ctx.createMediaElementSource(el);
          musicGainRef.current = ctx.createGain();
          musicSrcRef.current.connect(musicGainRef.current);
          musicGainRef.current.connect(ctx.destination);
        }
        if (musicGainRef.current) {
          musicGainRef.current.gain.setValueAtTime((musicVol / 100) * 0.25, ctx.currentTime);
          if (dest) { try { musicGainRef.current.connect(dest); } catch { /* already */ } }
        }
        el.currentTime = 0;
        void el.play().catch(() => {});
      } catch { /* music optional */ }
      return;
    }
    if (musicMode === 'own' && musicAudioRef.current) {
      musicAudioRef.current.volume = Math.min(1, musicVol / 100);
      musicAudioRef.current.currentTime = 0;
      void musicAudioRef.current.play().catch(() => {});
      return;
    }
    if (musicMode !== 'soft') return;
    try {
      audioCtxRef.current ??= new AudioContext();
      const ctx = audioCtxRef.current;
      const notes = [261.63, 329.63, 392, 523.25, 392, 329.63];
      let i = 0;
      const tick = () => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = notes[i++ % notes.length];
        g.gain.setValueAtTime((musicVol / 100) * 0.05, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
        o.connect(g); g.connect(ctx.destination);
        if (dest) g.connect(dest);
        o.start(); o.stop(ctx.currentTime + 0.95);
      };
      tick();
      softTimerRef.current = window.setInterval(tick, 480);
    } catch { /* music optional */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicMode, musicVol, musicTrack]);
  const stopMusic = useCallback(() => {
    if (softTimerRef.current) { clearInterval(softTimerRef.current); softTimerRef.current = null; }
    musicAudioRef.current?.pause();
  }, []);
  // Preview play-e bg music, pause-e bondho (render-e alada start)
  useEffect(() => {
    if (rendering) return;
    if (playing && musicMode !== 'none') startMusic();
    else if (!playing) stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, musicMode, musicTrack]);

  /* ---------- Make MP4: browser render + download, sound shoho ---------- */
  const makeMp4 = useCallback(async () => {
    const v = videoRef.current, canvas = canvasRef.current;
    if (!v || !canvas || !file) { setNote('আগে ভিডিও দিন'); return; }
    setRendering(true); setRenderPct(0); setDownload(null); setRenderDone(null); setRenderPaused(false);
    renderStartRef.current = Date.now();
    try {
      const audio = ensureAudio();
      // Default HD 720x1280 (file choto), Full HD 1080x1920 option.
      const scale = exportRes === '1080' ? 1.5 : 1;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = STAGE_W * scale; outCanvas.height = STAGE_H * scale;
      const outCtx = outCanvas.getContext('2d')!;
      let rafId = 0;
      const pump = () => {
        rafId = requestAnimationFrame(pump);
        outCtx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
      };
      pump();
      const stream = (outCanvas as any).captureStream(30) as MediaStream;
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
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: exportRes === '1080' ? 6_000_000 : 2_800_000, audioBitsPerSecond: 128_000 });
      recorderRef.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise<void>((res) => { rec.onstop = () => res(); });
      v.pause();
      v.currentTime = keepSegments[0]?.sourceStart ?? 0;
      await new Promise((r) => setTimeout(r, 180));
      lastSceneRef.current = null; firedSfxRef.current.clear();
      rec.start(250);
      startMusic(audio?.dest);
      await v.play();
      setNote(isMp4 ? 'MP4 render হচ্ছে — sound সহ, শেষ হলে download হবে' : 'এই ব্রাউজার MP4 record করে না — WebM render হচ্ছে (sound সহ)');
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          const endAt = keepSegments.length ? keepSegments[keepSegments.length - 1].sourceEnd : (duration || v.duration);
          if (v.ended || v.currentTime >= endAt - 0.04) { clearInterval(check); resolve(); }
        }, 200);
      });
      v.pause();
      stopMusic();
      rec.stop();
      cancelAnimationFrame(rafId);
      await stopped;
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      const name = (file.name.replace(/\.[^.]+$/, '') || 'atlas-reel') + '-atlas.' + (isMp4 ? 'mp4' : 'webm');
      const dlUrl = URL.createObjectURL(blob);
      setDownload({ url: dlUrl, name, size: blob.size, kind: isMp4 ? 'MP4' : 'WebM' });
      const a = document.createElement('a');
      a.href = dlUrl; a.download = name; a.click();
      const renderSec = Math.round((Date.now() - renderStartRef.current) / 1000);
      setRenderDone({ sec: renderSec, size: blob.size, res: exportRes === '1080' ? '1080×1920 Full HD' : '720×1280 HD' });
      setNote(`Download তৈরি: ${name} (${(blob.size / 1048576).toFixed(1)} MB)${isMp4 ? '' : ' — WebM, MP4 না (ব্রাউজার limit)'}`);
      props.onAdd('Make MP4: ' + name);
    } catch (e: any) {
      setNote('Render হয়নি: ' + (e?.message || e));
    } finally {
      (window as any).__atlasRenderDest = undefined;
      setRendering(false); setRenderPct(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, keepSegments, duration, ensureAudio, exportRes, startMusic, stopMusic]);

  /* Thumbnail: FB square (1080x1080) + YT portrait (1080x1920), poster
   * frame + style gradient + headline in safe zone (top third stays
   * clear of overlap, text never touches edges). */
  const makeThumbs = useCallback(() => {
    const frame = poster || videoRef.current;
    if (!frame) { setNote('আগে ভিডিও দিন'); return; }
    const headline = thumbHeadline.trim();
    const render = (w: number, h: number) => {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d')!;
      const fw = (frame as any).videoWidth || (frame as any).naturalWidth || w;
      const fh = (frame as any).videoHeight || (frame as any).naturalHeight || h;
      const cover = Math.max(w / fw, h / fh);
      const dw = fw * cover, dh = fh * cover;
      ctx.drawImage(frame as CanvasImageSource, (w - dw) / 2, (h - dh) / 2, dw, dh);
      // Depth: top/bottom gradient so headline always readable on any photo.
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(0,0,0,0.55)'); grad.addColorStop(0.22, 'rgba(0,0,0,0)');
      grad.addColorStop(0.68, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      if (logoImg && logoImg.complete && logoImg.naturalWidth) {
        const lh = h * 0.075, lw = lh * (logoImg.naturalWidth / logoImg.naturalHeight);
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.beginPath(); ctx.roundRect(w * 0.05 - 10, h * 0.04 - 8, lw + 20, lh + 16, 18); ctx.fill();
        ctx.drawImage(logoImg, w * 0.05, h * 0.04, lw, lh);
        ctx.restore();
      }
      if (headline) {
        // Safe zone: 8% margin each side, headline in lower-middle band.
        const marginX = w * 0.08;
        let size = h * 0.062;
        ctx.font = `800 ${size}px ${style.font.display}`;
        const maxW = w - marginX * 2;
        const words = headline.split(/\s+/);
        let lines: string[] = []; let cur = '';
        for (const wd of words) { const next = cur ? cur + ' ' + wd : wd;
          if (ctx.measureText(next).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = next; }
        if (cur) lines.push(cur);
        lines = lines.slice(0, 3);
        const lineH = size * 1.22;
        const totalH = lineH * lines.length;
        let y = h * 0.78 - totalH / 2;
        if (y + totalH > h * 0.93) y = h * 0.93 - totalH;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        lines.forEach((l, i) => {
          ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 20;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(l, w / 2, y + lineH * i + lineH / 2);
        });
        ctx.shadowBlur = 0;
      }
      return cv.toDataURL('image/png');
    };
    setThumbs({ fb: render(1080, 1080), yt: render(1080, 1920) });
  }, [poster, logoImg, thumbHeadline, style.font.display]);

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-19), scenes]);
  }, [scenes]);
  const undoScenes = useCallback(() => {
    setHistory((h) => {
      const prev = h[h.length - 1];
      if (prev) setScenes(prev);
      return h.slice(0, -1);
    });
  }, []);
  const addPicture = useCallback((f: File | null | undefined, kind: 'picture' | 'logo') => {
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const id = 'ov-' + Date.now();
      setElementId(id);
      setOverlays((o) => [...o, {
        id, kind, img,
        scope: kind === 'logo' ? 'whole' : 'scene',
        sceneId: (scenes.find((s) => s.id === selectedId) || activeScene)?.id,
        x: kind === 'logo' ? 0.86 : 0.5, y: kind === 'logo' ? 0.08 : 0.4, size: 1,
      }]);
      setNote(kind === 'logo' ? 'Logo যোগ হলো (whole video)' : 'ছবি যোগ হলো (scene)');
    };
    img.src = URL.createObjectURL(f);
  }, [scenes, selectedId, activeScene]);

  /* ---------- scene list ops ---------- */
  const patchScene = (id: string, patch: Partial<ResolvedScene>) =>
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const removeScene = (id: string) => {
    pushHistory();
    setScenes((prev) => prev.filter((s) => s.id !== id).map((s, i) => ({ ...s, index: i })));
  };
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
  // Text paltale font/animation/style paltabe na: ager line/word-er
  // k (big) / x (hero colour) position onujayi hubhu thake.
  const textToLines = (text: string, hero: string, oldLines: CutLine[] = []): CutLine[] =>
    text.split('\n').map((row) => row.trim()).filter(Boolean).slice(0, 3).map((row, li) => ({
      words: row.split(/\s+/).slice(0, 5).map((t, wi) => {
        const old = oldLines[li]?.words[wi];
        return old ? { t, k: old.k, x: old.x } : { t, k: t.length > 6, x: !!hero && t === hero };
      }),
    }));

  // Frame box dhore tanle box norbe (handle overlay, touch-action
  // none), baki video screen-e tanle page scroll hobe (canvas pan-y).
  const onFramePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    downPosRef.current = { x: e.clientX, y: e.clientY };
          framingLockedRef.current = true;
          const canvasEl = (canvasRef.current || e.currentTarget) as HTMLElement;
          const rect = canvasEl.getBoundingClientRect();
          try { canvasEl.setPointerCapture(e.pointerId); } catch { /* purano browser */ }
          const first = pointersRef.current.size === 0;
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (!first) {
            // ditiyo angul: pinch shuru, notun listener na
            const [a, b] = [...pointersRef.current.values()];
            pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
              ringSize: framingLiveRef.current.ringSize,
              cx: framingLiveRef.current.ringX ?? 0.5, cy: framingLiveRef.current.ringY ?? 0.24 };
            return;
          }
          framingDragRef.current = true;
          const startX = e.clientX, startY = e.clientY;
          let grabDX = (framingLiveRef.current.ringX ?? 0.5) - (e.clientX - rect.left) / rect.width;
          let grabDY = (framingLiveRef.current.ringY ?? 0.24) - (e.clientY - rect.top) / rect.height;
          let moved = false;
          const clampX = (v: number) => Math.min(0.9, Math.max(0.1, v));
          const clampY = (v: number) => Math.min(0.85, Math.max(0.08, v));
          const move = (ev: PointerEvent) => {
            if (!pointersRef.current.has(ev.pointerId)) return;
            // coalesced event-er shesh point = shobcheye fresh, lag kom
            const pts = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
            const last = pts.length ? pts[pts.length - 1] : ev;
            pointersRef.current.set(ev.pointerId, { x: last.clientX, y: last.clientY });
            if (Math.hypot(last.clientX - startX, last.clientY - startY) > 4) moved = true;
            const all = [...pointersRef.current.values()];
            if (all.length >= 2 && pinchRef.current) {
              const dist = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) || 1;
              const midX = (all[0].x + all[1].x) / 2, midY = (all[0].y + all[1].y) / 2;
              framingLiveRef.current = { ...framingLiveRef.current,
                ringSize: Math.min(60, Math.max(10, pinchRef.current.ringSize * dist / pinchRef.current.dist)),
                ringX: clampX(pinchRef.current.cx + (midX - (pinchRef.current as any).midX0 || 0) / rect.width),
                ringY: clampY(pinchRef.current.cy + (midY - (pinchRef.current as any).midY0 || 0) / rect.height) };
              if ((pinchRef.current as any).midX0 == null) {
                (pinchRef.current as any).midX0 = midX; (pinchRef.current as any).midY0 = midY;
              }
            } else if (all.length === 1) {
              framingLiveRef.current = { ...framingLiveRef.current,
                ringX: clampX((last.clientX - rect.left) / rect.width + grabDX),
                ringY: clampY((last.clientY - rect.top) / rect.height + grabDY) };
            }
          };
          const up = (ev: PointerEvent) => {
            pointersRef.current.delete(ev.pointerId);
            if (pointersRef.current.size >= 1) {
              // ek angul uthlo, arekta ache: pinch shesh, baki angul
              // diye drag cholbe — grab offset notun kore, jump na.
              pinchRef.current = null;
              const rest = [...pointersRef.current.values()][0];
              grabDX = (framingLiveRef.current.ringX ?? 0.5) - (rest.x - rect.left) / rect.width;
              grabDY = (framingLiveRef.current.ringY ?? 0.24) - (rest.y - rect.top) / rect.height;
              return;
            }
            pinchRef.current = null;
            framingDragRef.current = false;
            // tap (move hoyni) = oi jaygay box boshe, CutMaster moto
            if (!moved) framingLiveRef.current = { ...framingLiveRef.current,
              ringX: clampX((ev.clientX - rect.left) / rect.width),
              ringY: clampY((ev.clientY - rect.top) / rect.height) };
            setFraming({ ...framingLiveRef.current, ringSize: Math.round(framingLiveRef.current.ringSize * 10) / 10 });
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
          };
          window.addEventListener('pointermove', move, { passive: true });
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
          return;
  };

  const preview = (
    <div className="cm-preview-wrap">
      <canvas ref={canvasRef} width={STAGE_W} height={STAGE_H}
        className="cm-preview-canvas rounded-2xl bg-black shadow-lg" aria-label="Reel preview"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); addPicture(e.dataTransfer.files?.[0], 'picture'); }}
        onDoubleClick={(e) => {
          if (step === 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - rect.left) / rect.width, py = (e.clientY - rect.top) / rect.height;
          const hit = [...overlays].reverse().find((o) => !o.hidden &&
            (o.scope === 'whole' || o.sceneId === activeScene?.id) &&
            Math.abs(o.x - px) < 0.3 && Math.abs(o.y - py) < 0.15);
          setElementId(hit ? hit.id : null);
        }}
        onClick={(e) => {
          // Video screen-e text click kore edit (user 2026-12-31)
          if (step !== 2) return;
          const down = downPosRef.current;
          if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return; // scroll/drag chilo
          const rect = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - rect.left) / rect.width, py = (e.clientY - rect.top) / rect.height;
          const hit = [...overlays].reverse().find((o) => !o.hidden &&
            (o.scope === 'whole' || o.sceneId === activeScene?.id) &&
            Math.abs(o.x - px) < 0.32 * Math.max(1, o.size) && Math.abs(o.y - py) < 0.14 * Math.max(1, o.size));
          if (hit) { setElementId(hit.id); setTextEditId(null); return; }
          if (activeScene && py > 0.34) { setSelectedId(activeScene.id); setTextEditId(activeScene.id); setElementId(null); }
        }}
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          downPosRef.current = { x: e.clientX, y: e.clientY };
          // Frame hat diye smooth: ek angul drag = place (grab offset
          // thake, box angul-e laf dey na), dui angul pinch = choto/boro
          // (float size, integer step na). Move-e React state na — live
          // ref, canvas rAF sheta pore; chere dile ekbar commit.
          if (step === 0) {
            // Box-er baire touch = page scroll (canvas pan-y).
            // Mouse click-e box oi jaygay boshe (CutMaster moto).
            if (e.pointerType === 'mouse') {
              const rect = e.currentTarget.getBoundingClientRect();
              framingLockedRef.current = true;
              setFraming((f) => ({ ...f,
                ringX: Math.min(0.9, Math.max(0.1, (e.clientX - rect.left) / rect.width)),
                ringY: Math.min(0.85, Math.max(0.08, (e.clientY - rect.top) / rect.height)) }));
            }
            return;
          }
          // Video screen-e angul rekhe upor-niche scroll hobe:
          // touch-action pan-y browser-ke scroll dey, drag handler
          // vertical intent dekhlei nijeke cancel kore.
          const rect = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - rect.left) / rect.width;
          const py = (e.clientY - rect.top) / rect.height;
          const startX = e.clientX, startY = e.clientY;
          let dragging = false;
          const apply = (ev: PointerEvent) => {
            const nx = Math.min(0.97, Math.max(0.03, (ev.clientX - rect.left) / rect.width));
            const ny = Math.min(0.97, Math.max(0.03, (ev.clientY - rect.top) / rect.height));
            if (step === 0) {
              setFraming((fr) => ({ ...fr, ringX: Math.min(0.9, Math.max(0.1, nx)), ringY: Math.min(0.85, Math.max(0.08, ny)) }));
            } else if (hit) {
              setOverlays((list) => list.map((x) => x.id === hit.id ? { ...x, x: nx, y: ny } : x));
            }
          };
          const hit = step === 0 ? null : [...overlays].reverse().find((o) =>
            (o.scope === 'whole' || o.sceneId === activeScene?.id) &&
            Math.abs(o.x - px) < 0.22 && Math.abs(o.y - py) < 0.09);
          if (step !== 0 && !hit) return;
          const cleanup = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', cleanup);
          };
          const move = (ev: PointerEvent) => {
            const dx = ev.clientX - startX, dy = ev.clientY - startY;
            if (!dragging) {
              if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { cleanup(); return; } // scroll wins
              if (Math.abs(dx) > 6) dragging = true; else return;
            }
            apply(ev);
          };
          const up = (ev: PointerEvent) => {
            if (!dragging && step === 0) apply(ev); // click-e ring boshe
            cleanup();
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', cleanup);
        }} />
      {step === 0 && file && (() => { const g = ringGeometry(framing.ringSize, framing.ringX, framing.ringY); return (
        <div className="cm-frame-handle" aria-label="Frame box — dhore tano, pinch-e choto boro"
          style={{ left: `${((g.cx - g.rx) / STAGE_W) * 100}%`, top: `${((g.cy - g.ry) / STAGE_H) * 100}%`,
            width: `${((g.rx * 2) / STAGE_W) * 100}%`, height: `${((g.ry * 2) / STAGE_H) * 100}%`,
            borderRadius: framing.frameShape === 'rectangular' ? 24 : '50%' }}
          onPointerDown={onFramePointerDown} /> ); })()}
      {step === 2 && textEditId && (() => { const sc = scenes.find((x) => x.id === textEditId); if (!sc) return null; return (
        <div className="cm-inline-edit" style={{ top: sc.type === 'full' ? '58%' : '46%' }}>
          <textarea autoFocus rows={3} value={linesToText(sc.lines)} aria-label="Edit text on screen"
            onChange={(e) => { const hero = sc.lines.flatMap((l) => l.words).find((w) => w.x)?.t || '';
              patchScene(sc.id, { lines: textToLines(e.target.value, hero, sc.lines) }); }} />
          <button type="button" className="btn" onClick={() => setTextEditId(null)}>Done</button>
        </div> ); })()}
      {step === 2 && overlays.filter((o) => !o.hidden && o.id !== elementId &&
        (o.scope === 'whole' || o.sceneId === activeScene?.id)).map((el) => {
        const wPct = (el.kind === 'logo' ? 17 : el.kind === 'picture' ? 42 : 46) * el.size;
        return (
        <div key={el.id} className="cm-el-hit" aria-label="Element dhore tano"
          style={{ left: `${el.x * 100}%`, top: `${el.y * 100}%`, width: `${Math.min(96, wPct)}%` }}
          onPointerDown={(e) => {
            // Element dhore vertical tanleo element-i norbe (scroll na);
            // click (move na) hole select + text hole inline edit.
            e.preventDefault(); e.stopPropagation();
            const boxEl = e.currentTarget;
            const wrap = (boxEl.parentElement as HTMLElement).getBoundingClientRect();
            const grabDX = el.x - (e.clientX - wrap.left) / wrap.width;
            const grabDY = el.y - (e.clientY - wrap.top) / wrap.height;
            const startX = e.clientX, startY = e.clientY;
            let nx = el.x, ny = el.y, moved = false;
            const move = (ev: PointerEvent) => {
              if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) moved = true;
              nx = Math.min(0.97, Math.max(0.03, (ev.clientX - wrap.left) / wrap.width + grabDX));
              ny = Math.min(0.97, Math.max(0.03, (ev.clientY - wrap.top) / wrap.height + grabDY));
              boxEl.style.left = `${nx * 100}%`; boxEl.style.top = `${ny * 100}%`;
              overlaysLiveRef.current = overlays.map((x) => x.id === el.id ? { ...x, x: nx, y: ny } : x);
            };
            const up = () => {
              window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
              window.removeEventListener('pointercancel', up);
              overlaysLiveRef.current = [];
              setElementId(el.id);
              if (moved) setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, x: nx, y: ny } : x));
            };
            window.addEventListener('pointermove', move, { passive: true });
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
          }} /> ); })}
      {step === 2 && elementId && (() => { const el = overlays.find((o) => o.id === elementId); if (!el || el.hidden) return null;
        const wPct = (el.kind === 'logo' ? 17 : el.kind === 'picture' ? 42 : 46) * el.size;
        return (
        <div className="cm-el-box" aria-label="Move and resize"
          style={{ left: `${el.x * 100}%`, top: `${el.y * 100}%`, width: `${Math.min(96, wPct)}%` }}
          onPointerDown={(e) => {
            e.preventDefault(); e.stopPropagation();
            const boxEl = e.currentTarget;
            const wrap = (boxEl.parentElement as HTMLElement).getBoundingClientRect();
            let grabDX = el.x - (e.clientX - wrap.left) / wrap.width;
            let grabDY = el.y - (e.clientY - wrap.top) / wrap.height;
            let nx = el.x, ny = el.y;
            const move = (ev: PointerEvent) => {
              nx = Math.min(0.97, Math.max(0.03, (ev.clientX - wrap.left) / wrap.width + grabDX));
              ny = Math.min(0.97, Math.max(0.03, (ev.clientY - wrap.top) / wrap.height + grabDY));
              // DOM box direct, canvas live ref — re-render chara smooth
              boxEl.style.left = `${nx * 100}%`; boxEl.style.top = `${ny * 100}%`;
              overlaysLiveRef.current = overlays.map((x) => x.id === el.id ? { ...x, x: nx, y: ny } : x);
            };
            const up = () => {
              window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
              window.removeEventListener('pointercancel', up);
              setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, x: nx, y: ny } : x));
              overlaysLiveRef.current = [];
            };
            window.addEventListener('pointermove', move, { passive: true }); window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
          }}>
          {el.kind === 'text' && (
            <input value={el.text || ''} aria-label="Edit text on screen" autoFocus
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, text: e.target.value } : x))} />
          )}
          <span className="cm-el-handle" aria-label="Resize"
            onPointerDown={(e) => {
              e.preventDefault(); e.stopPropagation();
              const startX = e.clientX, startSize = el.size;
              const wrapW = (e.currentTarget.parentElement?.parentElement as HTMLElement)?.getBoundingClientRect().width || 360;
              const move = (ev: PointerEvent) => setOverlays((list) => list.map((x) => x.id === el.id
                ? { ...x, size: Math.min(3, Math.max(0.2, startSize + (ev.clientX - startX) / wrapW * 2.4)) } : x));
              const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
              window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
              window.addEventListener('pointercancel', up);
            }} />
        </div> ); })()}
    </div>
  );


  /* CutMaster scene strip: thumbnail sarite, playhead line, active
     scene-e holud border, niche number + layout name. Click = seek. */
  const stripRef = useRef<HTMLDivElement>(null);
  const activeIdx = activeScene ? activeScene.index : 0;
  useEffect(() => {
    // Strip shudhu nijer bhitore scroll hobe, page auto-scroll hobe na
    // (user order 2026-12-31: video cholar somoy page strip-e niye ashto).
    const box = stripRef.current;
    const el = box?.querySelector<HTMLElement>('[data-active="1"]');
    if (!box || !el) return;
    const left = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
    box.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [activeIdx, step]);
  const THUMB_W = 56, THUMB_GAP = 6; // frame list compact
  const playheadX = (() => {
    if (!scenes.length) return 0;
    const sc = scenes[Math.min(activeIdx, scenes.length - 1)];
    const frac = sc.end > sc.start ? Math.min(1, Math.max(0, (time - sc.start) / (sc.end - sc.start))) : 0;
    return activeIdx * (THUMB_W + THUMB_GAP) + frac * THUMB_W;
  })();
  // Thumb shudhu scene/style/framing bodlale redraw. Age inline ref
  // callback proti render-e (proti 80ms time update-e) sob thumb
  // abar ankto — preview frame drop-er boro karon chilo.
  useEffect(() => {
    const box = stripRef.current; if (!box) return;
    box.querySelectorAll<HTMLCanvasElement>('canvas[data-thumb]').forEach((cv) => {
      const sc = scenes[Number(cv.dataset.thumb)]; if (!sc) return;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      ctx.save(); ctx.scale(cv.width / STAGE_W, cv.height / STAGE_H);
      drawSceneFrame(ctx, {
        video: null, poster, time: sc.start + Math.min(0.4, (sc.end - sc.start) / 2),
        duration, scene: sc, style, accent: sc.accent || accent, framing,
        words, showSubtitle: false, topic, classTheme, textScale, fontFamily, headlineFont, logoImg, logoIconImg,
        bgOverride: bgOverride || undefined, progress: 0, overlays: [], sceneTotal: scenes.length,
      });
      ctx.restore();
    });
  }, [scenes, poster, logoImg, logoIconImg, style, accent, framing, words, topic, classTheme, textScale, fontFamily, headlineFont, fontsTick, bgOverride, duration, step]);
  const sceneStrip = scenes.length > 0 && (
    <div className="cm-strip-wrap cm-segment">
      <div className="cm-strip" ref={stripRef} aria-label="Scenes">
        <div className="cm-strip-inner" style={{ width: scenes.length * (THUMB_W + THUMB_GAP) }}>
          <div className="cm-strip-ticks" aria-hidden>
            {scenes.map((sc) => <span key={sc.id} style={{ width: THUMB_W }} />)}
          </div>
          <div className="cm-playhead" style={{ left: playheadX }} aria-hidden><span /></div>
          <div className="cm-strip-row">
            {scenes.map((sc) => (
              <button key={sc.id} type="button" data-active={sc.index === activeIdx ? '1' : undefined}
                className={sc.index === activeIdx ? 'cm-thumb cm-thumb-active' : 'cm-thumb'}
                style={{ width: THUMB_W }}
                aria-label={`Scene ${sc.index + 1} ${sceneStripLabel(sc)}`}
                aria-current={sc.index === activeIdx || undefined}
                onClick={() => { setSelectedId(sc.id); seek(sc.start + 0.01); }}>
                <canvas width={144} height={256} data-thumb={sc.index} />
                <span className="cm-thumb-label"><b>{sc.index + 1}</b> {sceneStripLabel(sc)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const stylePicker = (showReshuffle = false) => (
    <div className="space-y-2">
      <div className="cm-style-grid">
        {styles.map((s) => (
          <button key={s.id} onClick={() => applyStyle(s)}
            className="cm-style-card"
            aria-pressed={styleId === s.id}>
            <span className="cm-style-preview" style={{ background: `linear-gradient(${s.gradient.angle}deg, ${s.gradient.from}, ${s.gradient.to})`, fontFamily: s.font.display }}>
              <span className="block text-[11px] font-semibold" style={{ color: s.colors.muted }}>{s.sample.small}</span>
              <span className="block text-[22px] font-extrabold leading-tight" style={{ color: s.colors.hero }}>{s.sample.hero}</span>
              <span className="mt-1 inline-block h-2 w-10 rounded-full" style={{ background: s.colors.accent }} />
            </span>
            {styleId === s.id && <span className="cm-style-check" aria-hidden>✓</span>}
            <span className="cm-style-name">
              {s.name}
              <span className="cm-badge cm-badge-free">FREE</span>
            </span>
          </button>
        ))}
      </div>
{showReshuffle && (
      <button className="btn2" onClick={() => {
        // CutMaster: scene layout reshuffle (style same thake)
        pushHistory();
        setReshuffle((n) => n + 1);
        setScenes((prev) => assignModerateLayouts(
          prev.map((sc) => ({ ...sc, layoutName: undefined })), reshuffle + 1));
        setNote('Laying out the scenes… Same style, arranged differently');
      }}>Same style, arranged differently</button>)}
    </div>
  );

  const framingControls = (
    <div className="space-y-3">
      <div className="flex gap-2">{(['circular','rectangular'] as const).map((sh) => (
        <button key={sh} type="button" aria-pressed={framing.frameShape === sh || (!framing.frameShape && sh === 'circular')} className="cm-shape-btn"
          onClick={() => { framingLockedRef.current = true; setFraming((f) => ({ ...f, frameShape: sh })); }}>{sh === 'circular' ? 'Circular' : 'Rectangular'}</button>))}
      </div>
      <label className="block text-sm font-bold">Ring size · {Math.round(framing.ringSize)}
        <input className="w-full" type="range" min={10} max={60} step={1} value={framing.ringSize}
          aria-label="Ring size"
          onChange={(e) => { framingLockedRef.current = true; setFraming((f) => ({ ...f, ringSize: Number(e.target.value) })); }} />
      </label>
      <div className="flex items-center gap-2">
        <button type="button" className="btn2 min-h-[48px] flex-1 text-lg" aria-label="Frame choto"
          onClick={() => { framingLockedRef.current = true; setFraming((f) => ({ ...f, ringSize: Math.max(10, f.ringSize - 4) })); }}>− Choto</button>
        <span className="min-w-[44px] text-center font-bold">{Math.round(framing.ringSize)}</span>
        <button type="button" className="btn2 min-h-[48px] flex-1 text-lg" aria-label="Frame boro"
          onClick={() => { framingLockedRef.current = true; setFraming((f) => ({ ...f, ringSize: Math.min(60, f.ringSize + 4) })); }}>+ Boro</button>
      </div>
    </div>
  );

  // Edit option button + panel: video-r niche agger moto, sidebar
  // drawer-eo extra (user order 2026-12-31). Ek state, du jaygay.
  const editControls = (where: 'below' | 'drawer') => (
    <>
            <nav className="cm-tabs" role="tablist" aria-label={where === 'drawer' ? 'Scene edit menu sidebar' : 'Scene edit menu'}>
              {TABS.map((t) => (
                <button key={t} role="tab" aria-selected={tab === t}
                  className="cm-tab" onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </nav>
            <div className="cm-side-panel" key={tab} role="tabpanel" aria-label={tab}>
            {tab === 'Style' && (<div className="space-y-2"><p className="label">One press changes the look of the whole video.</p>{stylePicker(true)}</div>)}
            {tab === 'Animation' && (
              <div className="space-y-3">
                <p className="label">{(() => { const t = scenes.find((x) => x.id === selectedId) || activeScene; return t ? `${layoutsForScene(t).length} fit this scene. Press one to change it.` : 'No scene'; })()}</p>
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Scene layout">
                  {(() => {
                    const target = scenes.find((s) => s.id === selectedId) || activeScene;
                    if (!target) return <span className="muted text-sm">No scene</span>;
                    const currentId = currentLayoutId(target);
                    return layoutsForScene(target).map((def) => (
                      <button key={def.id} type="button" role="radio"
                        aria-checked={currentId === def.id}
                        className={currentId === def.id ? 'btn' : 'btn2'}
                        onClick={() => {
                          pushHistory();
                          patchScene(target.id, applySceneLayout(target, def));
                          setSelectedId(target.id);
                          // Scene-er majhe seek: layout content clear
                          // visible obosthay preview-te dekhabe
                          seek(target.start + Math.min(0.65, (target.end - target.start) * 0.45));
                        }}>
                        {currentId === def.id ? '✓ ' : ''}{def.label}
                      </button>
                    ));
                  })()}
                </div>

              </div>
            )}
            {tab === 'Text' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="label">Text font (subtitle + steps)</p>
                  <div className="flex flex-wrap gap-1">
                    {FONTS.map(([name, fam]) => (
                      <button key={name} className={fontFamily === fam ? 'btn' : 'btn2'}
                        style={{ fontFamily: fam }} onClick={() => pickFont(fam)}>{name}</button>
                    ))}
                  </div>
                  <p className="label">Headline font</p>
                  <div className="flex flex-wrap gap-1">
                    {FONTS.map(([name, fam]) => (
                      <button key={name} className={headlineFont === fam ? 'btn' : 'btn2'}
                        style={{ fontFamily: fam }} onClick={() => pickFont(fam, true)}>{name}</button>
                    ))}
                  </div>
                  <label className="block text-xs">Text size · {Math.round(textScale * 100)}%
                    <input className="w-full" type="range" min={0.7} max={1.4} step={0.05} value={textScale}
                      onChange={(e) => setTextScale(Number(e.target.value))} />
                  </label>
                </div>
                <label className="block text-xs">Voice sync · {voiceSync}
                  <span className="muted block">If the captions run early or late against the voice, drag this.</span>
                  <input className="w-full" type="range" min={-50} max={50} step={1} value={voiceSync}
                    onChange={(e) => setVoiceSync(Number(e.target.value))} />
                </label>
                <div className="space-y-2 border-t pt-2">
                  <p className="label">Add new text</p>
                  <input className="field w-full" value={overlayText} onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="Your text" aria-label="New text" />
                  <p className="label">How long it stays</p>
                  <div className="flex flex-wrap gap-1">
                    <button className={overlayScope === 'scene' ? 'btn' : 'btn2'} onClick={() => setOverlayScope('scene')}>This scene</button>
                    <button className={overlayScope === 'whole' ? 'btn' : 'btn2'} onClick={() => setOverlayScope('whole')}>Whole video</button>
                    <button className="btn" disabled={!overlayText.trim()} onClick={() => {
                      setOverlays((o) => [...o, { id: 'ov-' + Date.now(), kind: 'text', text: overlayText.trim(), scope: overlayScope, sceneId: (scenes.find((s) => s.id === selectedId) || activeScene)?.id, x: 0.5, y: 0.42, size: 1, color: '#FFFFFF', back: '#1F5BFF' }]);
                      setOverlayText('');
                    }}>Add new text</button>
                  </div>
                  {overlays.filter((o) => o.kind === 'text').map((o) => (
                    <div key={o.id} className="flex flex-wrap items-center gap-2 text-xs">
                      <b>{o.text}</b>
                      <button className={o.scope === 'scene' ? 'btn cm-btn-sm' : 'btn2 cm-btn-sm'}
                        onClick={() => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, scope: 'scene', sceneId: (scenes.find((s) => s.id === selectedId) || activeScene)?.id } : x))}>This scene</button>
                      <button className={o.scope === 'whole' ? 'btn cm-btn-sm' : 'btn2 cm-btn-sm'}
                        onClick={() => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, scope: 'whole' } : x))}>Whole video</button>
                      <label>Size {Math.round(o.size * 100)} <input type="range" min={20} max={300} step={5} value={Math.round(o.size * 100)} aria-label="Text size"
                        onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, size: Number(e.target.value) / 100 } : x))} /></label>
                      <input type="color" value={o.color || '#FFFFFF'} aria-label="Text colour"
                        onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, color: e.target.value } : x))} />
                      <input type="color" value={o.back && o.back.startsWith('#') ? o.back : '#1F5BFF'} aria-label="Back colour"
                        onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, back: e.target.value } : x))} />
                      <button className="btn2" onClick={() => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, back: null } : x))}>Remove back</button>
                      <button className="btn2" onClick={() => setOverlays((list) => list.filter((x) => x.id !== o.id))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {tab === 'Picture' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <label className="btn2 cursor-pointer">Add a picture
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { addPicture(e.target.files?.[0], 'picture'); e.target.value = ''; }} />
                  </label>
                  <label className="btn2 cursor-pointer">Add a logo
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { addPicture(e.target.files?.[0], 'logo'); e.target.value = ''; }} />
                  </label>
                </div>
                {overlays.filter((o) => o.kind !== 'text').map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center gap-2 text-xs">
                    <b>{o.kind === 'logo' ? 'Logo' : 'Picture'}</b>
                    <label>Size <input type="range" min={0.2} max={3} step={0.05} value={o.size} aria-label="Picture size"
                      onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, size: Number(e.target.value) } : x))} /></label>
                    <label>Left–right <input type="range" min={0.03} max={0.97} step={0.01} value={o.x} aria-label="Picture left right position"
                      onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, x: Number(e.target.value) } : x))} /></label>
                    <label>Up–down <input type="range" min={0.03} max={0.97} step={0.01} value={o.y} aria-label="Picture up down position"
                      onChange={(e) => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, y: Number(e.target.value) } : x))} /></label>
                    {([['Top left',0.14,0.08],['Top right',0.86,0.08],['Centre',0.5,0.5],['Bottom left',0.14,0.9],['Bottom right',0.86,0.9]] as const).map(([label,px,py]) => (
                      <button key={label} className="btn2" onClick={() => setOverlays((list) => list.map((x) => x.id === o.id ? { ...x, x: px, y: py } : x))}>{label}</button>
                    ))}
                    <button className="btn2" onClick={() => setElementId(o.id)}>Move</button>
                    <button className="btn2" onClick={() => setOverlays((list) => list.filter((x) => x.id !== o.id))}>Delete</button>
                  </div>
                ))}
              </div>
            )}
            {tab === 'Colour' && (
              <div className="space-y-3">
                <p className="label">One colour for the whole video</p>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENTS.map((c) => (
                    <button key={c} title={c} aria-label={'Accent ' + c} onClick={() => setAccent(c)}
                      className="h-9 w-9 rounded-full border"
                      style={{ background: c, outline: accent === c ? '3px solid var(--text-primary)' : 'none' }} />
                  ))}
                  <label className="text-xs">Or pick your own <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} aria-label="Custom accent" /></label>
                  <span className="text-xs">{accent}</span>
                  <button className="btn2" onClick={() => setAccent(style.colors.accent)}>Keep the style's own colour</button>
                </div>
                {isClassShorts && (
                  <div className="space-y-2 border-t pt-2">
                    <p className="label">Class Shorts box + font colour</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label>Top box <input type="color" value={classTheme.topColor || '#0E6B34'} aria-label="Top box colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, topColor: e.target.value }))} /></label>
                      <label>Bottom box <input type="color" value={classTheme.bottomColor || '#063F3A'} aria-label="Bottom box colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, bottomColor: e.target.value }))} /></label>
                      <label>Topic font <input type="color" value={classTheme.topicColor || '#FFFFFF'} aria-label="Topic font colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, topicColor: e.target.value }))} /></label>
                      <label>Keyword <input type="color" value={classTheme.keywordColor || '#FFD400'} aria-label="Keyword colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, keywordColor: e.target.value }))} /></label>
                      <label>Subtitle font <input type="color" value={classTheme.subColor || '#FFFFFF'} aria-label="Subtitle font colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, subColor: e.target.value }))} /></label>
                      <label>Highlight <input type="color" value={classTheme.subHighlightColor || '#FFD400'} aria-label="Subtitle highlight colour"
                        onChange={(e) => setClassTheme((c) => ({ ...c, subHighlightColor: e.target.value }))} /></label>
                      <button className="btn2" onClick={() => setClassTheme({})}>Example colour</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {tab === 'Sound' && (
              <div className="space-y-3">
                <label className="block text-xs">How loud the effects are · {sfxVol}%
                  <input className="w-full" type="range" min={0} max={100} value={sfxVol}
                    onChange={(e) => { setSfxVol(Number(e.target.value)); setSfxOn(Number(e.target.value) > 0); }} />
                </label>
                <p className="label">Music</p>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Music">
                  {([['none', 'None'], ['saved', 'Saved music'], ['soft', 'Soft tune'], ['own', 'Your own song']] as const).map(([m, label]) => (
                    <button key={m} className={musicMode === m ? 'btn' : 'btn2'} onClick={() => setMusicMode(m)}>{label}</button>
                  ))}
                </div>
                {musicMode !== 'none' && (
                  <label className="block text-xs">How loud the music is · {musicVol}%
                    <input className="w-full" type="range" min={0} max={100} value={musicVol}
                      onChange={(e) => setMusicVol(Number(e.target.value))} />
                  </label>
                )}
                {musicMode === 'saved' && (
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Saved music">
                    {SAVED_MUSIC.map((m) => (
                      <button key={m.id} className={musicTrack === m.id ? 'btn' : 'btn2'}
                        title={m.mood} onClick={() => setMusicTrack(m.id)}>{m.name}</button>
                    ))}
                  </div>
                )}
                {musicMode === 'own' && (
                  <label className="btn2 cursor-pointer">Choose your song
                    <input type="file" accept="audio/*" className="hidden" onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        musicAudioRef.current ??= new Audio();
                        musicAudioRef.current.src = URL.createObjectURL(f);
                        musicAudioRef.current.loop = true;
                        setNote('Song added: ' + f.name);
                      }
                      e.target.value = '';
                    }} />
                  </label>
                )}
                <p className="label">Voice</p>
                <button className={cleanedVoice ? 'btn' : 'btn2'} aria-pressed={cleanedVoice}
                  onClick={() => { setCleanedVoice((v) => !v); setNote(cleanedVoice ? 'Original voice' : 'Cleaned voice on'); }}>
                  Use a cleaned voice
                </button>
              </div>
            )}
            {tab === 'Pauses' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {([['short', 'Cut short pauses'], ['all', 'Cut all pauses'], ['none', 'Cut nothing']] as [PauseMode, string][]).map(([m, label]) => {
                    const out = samples ? analyzeSamples(samples, 16000, { mode: m }).outputDuration : duration;
                    return (
                      <button key={m} className={pauseMode === m ? 'btn' : 'btn2'}
                        onClick={() => { setPauseMode(m); setKeepWhole(false); }}>{label} · {fmt(out)}</button>
                    );
                  })}
                </div>
                {silence && <p className="text-sm">{keepWhole || pauseMode === 'none'
                  ? `${fmt(silence.duration)} · no pauses cut — whole video kept`
                  : formatDurationReadout(silence)}</p>}
                {silence && silence.cuts.length === 0 && pauseMode !== 'none' && (
                  <p className="muted text-[12px]">Add cut hobe na: ei video-te cut korar moto pause pawa jayni.</p>
                )}
                <button className="btn2" onClick={() => setKeepWhole((k) => !k)}>
                  {keepWhole ? 'Cut the pauses again' : 'Keep the whole video'}
                </button>
              </div>
            )}
            </div>
    </>
  );

  if (restoring) {
    // Refresh: restore shesh na howa porjonto home page dekhabe na
    return (
      <div className="card cm-segment space-y-3 p-6 text-center" aria-label="Loading">
        <p className="font-bold">Loading...</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <input ref={newVideoInputRef} type="file" accept="video/*" className="hidden" aria-label="Select video again"
        onChange={(e) => { acceptFile(e.target.files?.[0]); e.target.value = ''; }} />
      {!file && step > 0 && (
        <section className="card cm-segment space-y-3 p-4" aria-label="Select video again">
          <p className="font-bold">Video ta abar select korun — JSON shoho eki edit-e fire ashbe</p>
          <button type="button" className="btn min-h-[52px] w-full text-base"
            onClick={() => newVideoInputRef.current?.click()}>Select video</button>
        </section>
      )}
      <video ref={videoRef} src={url || undefined} playsInline preload="auto" className="cm-source-video" aria-hidden
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration || 0;
          if (!duration) setDuration(d);
          if (restoreTimeRef.current > 0 && d > 0) {
            e.currentTarget.currentTime = Math.min(restoreTimeRef.current, Math.max(0, d - 0.15));
            setTime(e.currentTarget.currentTime); restoreTimeRef.current = 0;
          }
        }} />
      <ol className="cm-steps" aria-label="Edit steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button className="cm-step"
              disabled={(i === 1 && !file) || (i >= 2 && scenes.length === 0)}
              onClick={() => { if (i === 3) { setExportOpen(true); void makeMp4(); } else setStep(i); }}
              aria-current={step === i ? 'step' : undefined}>
              <span className="cm-step-no" aria-hidden>{i + 1}</span>{label}
            </button>
          </li>
        ))}
      </ol>
      {freshFlow && !sampleMode && (
        <ol className="cm-fresh-steps" aria-label="Fresh edit steps">
          {FRESH_EDIT_STEPS.map((label, i) => {
            const cur = freshEditStepIndex({
              templateChosen, fileLoaded: !!file, step, sentToAi,
              hasScenes: scenes.length > 0,
              exporting: exportOpen || rendering || !!download,
            });
            return (
              <li key={label} className={i === cur ? 'cm-fresh-cur' : i < cur ? 'cm-fresh-done' : ''}
                aria-current={i === cur ? 'step' : undefined}>
                <span aria-hidden>{i < cur ? '✓' : i + 1}</span>{label}
              </li>
            );
          })}
        </ol>
      )}
      {/* habijabi toast lekha bad (user) */}
      {busy && <p className="text-[13px] muted">{busy}</p>}
      {menuOpen && <div className="cm-drawer-backdrop" onClick={() => setMenuOpen(false)} aria-hidden />}
      <aside className={menuOpen ? 'cm-drawer cm-drawer-open' : 'cm-drawer'} aria-hidden={!menuOpen} aria-label="Menu">
        <div className="cm-drawer-head">
          <b>ATLAS Video Editor</b>
          <button type="button" className="btn2 cm-drawer-close" aria-label="Close menu" onClick={() => setMenuOpen(false)}>✕</button>
        </div>
        <nav className="space-y-1" aria-label="Main menu">
          <button type="button" className="btn2 w-full text-left" onClick={() => { setMenuOpen(false); window.dispatchEvent(new CustomEvent('atlas-editor-home')); }}>Home</button>
          <button type="button" className="btn2 w-full text-left" onClick={() => { setMenuOpen(false); window.dispatchEvent(new CustomEvent('atlas-editor-home', { detail: { saved: true } })); }}>My videos</button>
          <details className="px-1 py-1"><summary className="cursor-pointer font-semibold">How to use</summary>
            <p className="mt-1 text-sm">Template choose → video upload → frame thik → model choose kore Send → AI answer paste → Open in editor → Make MP4.</p></details>
          <details className="px-1 py-1"><summary className="cursor-pointer font-semibold">Support</summary>
            <p className="mt-1 text-sm">Problem hole ATLAS page-e message korun. Sob style FREE, video browser-ei thake, upload hoy na.</p></details>
        </nav>
        {step === 2 && scenes.length > 0 && (
          <div className="mt-3 border-t pt-3">{editControls('drawer')}</div>
        )}
      </aside>

      {step === 0 && (
        <div className="space-y-3">
          <section className="card cm-segment space-y-3 p-4 sm:p-6" aria-label="New video">
            <h3 className="section-title">Edit a video</h3>
            <button type="button" className="btn min-h-[56px] w-full text-base"
              onClick={startFreshEdit}>
              Edit a video
            </button>
          </section>

          {/* Home-e shudhu template serial + nam. Colour style
              (Reel Edit/Gold/Lime/Neon) editor-er vitore Style tab-e. */}
          <section id="cm-template" className="card cm-segment space-y-2 p-4 sm:p-6" aria-label="Template">
            <h3 className="section-title">Template</h3>
            {sampleMode && (
              <div className="card cm-segment space-y-2 p-3" aria-label="Sample ready">
                <p className="text-sm font-bold">Sample ready — video, prompt ar JSON readymade. Template choose korlei editor khulbe.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn2" onClick={async () => {
                    try { await navigator.clipboard.writeText(samplePrompt); setNote('Sample prompt copy holo'); }
                    catch { setPromptFallback(true); }
                  }}>Copy sample prompt</button>
                  <button type="button" className="btn2" onClick={async () => {
                    try { await navigator.clipboard.writeText(sampleJsonText(templateId)); setNote('Sample JSON copy holo'); } catch { /* details-e ache */ }
                  }}>Copy sample JSON</button>
                </div>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold">Sample prompt</summary>
                  <textarea className="field mt-1 w-full font-mono text-[11px]" rows={8} readOnly value={samplePrompt}
                    aria-label="Sample prompt" onFocus={(e) => e.target.select()} />
                </details>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold">Sample JSON (readymade)</summary>
                  <textarea className="field mt-1 w-full font-mono text-[11px]" rows={8} readOnly value={jsonText || sampleJsonText(templateId)}
                    aria-label="Sample JSON" onFocus={(e) => e.target.select()} />
                </details>
              </div>
            )}
            <div className="cm-style-grid">
              {EDIT_TEMPLATES.map((t) => {
                const ts = styles.find((x) => x.id === (t.id === 'normal' ? 'reel-edit' : t.id)) || style;
                return (
                <button key={t.id} type="button" className="cm-style-card"
                  aria-pressed={templateId === t.id}
                  onClick={() => {
                    setTemplateId(t.id); setTemplateChosen(true); if (!sampleMode) setFreshFlow(true);
                    const s = styles.find((x) => x.id === (t.id === 'normal' ? 'reel-edit' : t.id));
                    if (s) applyStyle(s);
                    if (t.id === 'guidelines') { setMusicMode('saved'); setMusicTrack(SAVED_MUSIC[0].id); setMusicVol(50); }
                    if (sampleMode) { openSampleEditor(t.id); return; }
                    document.getElementById('cm-upload')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}>
                  <span className="cm-style-preview" style={{ background: `linear-gradient(${ts.gradient.angle}deg, ${ts.gradient.from}, ${ts.gradient.to})`, fontFamily: ts.font.display }}>
                    <span className="block text-[11px] font-semibold" style={{ color: ts.colors.muted }}>Template {t.serial}</span>
                    <span className="block truncate text-[22px] font-extrabold leading-tight" style={{ color: ts.colors.hero }}>{t.name}</span>
                    <span className="mt-1 inline-block h-2 w-10 rounded-full" style={{ background: ts.colors.accent }} />
                  </span>
                  {templateId === t.id && <span className="cm-style-check" aria-hidden>✓</span>}
                  <span className="cm-style-name">
                    {t.serial}. {t.name}
                    <span className="cm-badge cm-badge-free">FREE</span>
                  </span>
                </button>
                );
              })}
            </div>
          </section>

          <section id="cm-upload" className="card cm-segment space-y-4 p-4 sm:p-6" aria-label="Video and frame">
            <label className="cm-drop">
              <span className="text-base font-bold">{file ? 'Choose another video' : 'Drop your video here'}</span>
              <span className="muted text-sm">or click to choose — one person talking, upright 9:16 works best</span>
              <input type="file" accept="video/*" className="hidden"
                onChange={(e) => { acceptFile(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <button type="button" className="btn2 min-h-[52px] w-full text-base" onClick={() => void loadSample()}>
              Try a sample video (1 min)
            </button>
            {file && <p className="text-sm">{file.name} · {(file.size / 1048576).toFixed(1)} MB{duration ? ` · ${fmt(duration)}` : ''}</p>}
            {file && (
              <>
                <h4 className="font-bold">Put the ring around the head</h4>
                <div className="cm-frame-grid">
                  <div>{preview}</div>
                  <div className="space-y-3">{framingControls}</div>
                </div>
                <div className="flex gap-2">
                  <label className="btn2 flex min-h-[56px] flex-1 cursor-pointer items-center justify-center text-base">
                    Another video
                    <input type="file" accept="video/*" className="hidden"
                      onChange={(e) => { acceptFile(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  <button className="btn min-h-[56px] flex-1 text-base" onClick={() => { setStep(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                    Looks right
                  </button>
                </div>
              </>
            )}
          </section>

          <section id="cm-saved" className="card cm-segment space-y-3 p-4 sm:p-6" aria-label="Saved work">
            <h3 className="section-title">Saved</h3>
            {savedProjects.length === 0 ? (
              <p className="muted text-sm">Saved kaj nai.</p>
            ) : [...savedProjects].sort((a, b) => b.updatedAt - a.updatedAt).map((item, si) => (
              <div key={item.id} className="cm-saved-row">
                <button type="button" className="cm-saved-main" onClick={() => void openSavedProject(item)}
                  aria-label={`Open saved edit ${item.title}`}>
                  <b>{si + 1}. {item.title}</b>
                  <span className="muted">{new Date(item.updatedAt).toLocaleString()} · {item.sceneCount} scene · {item.hasJson ? 'JSON saved' : 'JSON nai'}{item.needsVideo ? ' · video abar select korte hobe' : ''}</span>
                </button>
                <div className="flex flex-col gap-2">
                  <button type="button" className="btn flex-1" aria-label={`Edit saved ${item.title}`}
                    onClick={() => void openSavedProject(item)}>Edit</button>
                  <button type="button" className="btn2 flex-1" aria-label={`Delete saved edit ${item.title}`}
                    onClick={() => { if (window.confirm(`Delete "${item.title}"?`)) void removeSavedProject(item.id); }}>Delete</button>
                </div>
              </div>
            ))}
          </section>

        </div>
      )}

      {step === 1 && (
        <section className="card cm-segment space-y-4 p-4 sm:p-6">
          <h3 className="text-xl font-extrabold">2. Give it to the AI</h3>
          <div className="card cm-segment space-y-3 p-4" aria-label="Auto edit">
            <p className="label">Auto — Gemini lagbe na</p>
            <button className="btn min-h-[60px] w-full text-lg"
              disabled={!samples || !!autoProgress}
              onClick={() => void runAuto()}>
              {autoProgress ? 'Auto hocche...' : 'Auto edit korun'}
            </button>
            {autoProgress ? (
              <div>
                <div className="h-3 overflow-hidden rounded bg-black/20" role="progressbar"
                  aria-valuenow={Math.round(autoProgress.pct * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full" style={{ width: `${Math.round(autoProgress.pct * 100)}%`, background: accent }} />
                </div>
                <p className="muted mt-1 text-sm">{autoProgress.label}</p>
              </div>
            ) : (
              <p className="muted text-sm">Phone-ei Bangla word + timing ber kore scene sajiye editor khulbe. Prothombar 36 MB model download hobe, pore cache theke cholbe.</p>
            )}
            {autoError && <p className="text-sm font-semibold" role="alert">{autoError}</p>}
          </div>
          <div className="card cm-segment space-y-3 p-4" aria-label="Choose AI model">
            <p className="label">1. Choose model</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Choose AI model">
              {PROVIDERS.map((pr) => (
                <button key={pr.id} role="radio" aria-checked={provider.id === pr.id}
                  className={provider.id === pr.id ? 'btn min-h-[56px] text-base' : 'btn2 min-h-[56px] text-base'}
                  onClick={() => setProvider(pr)}>
                  {pr.name}
                </button>
              ))}
            </div>
          </div>
          <div className="card cm-segment space-y-3 p-4" aria-label="Send audio and prompt">
            <p className="label">2. Send</p>
            <button className="btn min-h-[60px] w-full text-lg" disabled={sendPreparing}
              onClick={() => void sendToProvider(provider)}>
              {sendPreparing ? 'Audio ready hocche...' : `Send ${provider.name}`}
            </button>
          </div>
          {busy && <p className="muted text-sm">{busy}</p>}
          {promptFallback && (
            <textarea className="field w-full font-mono text-[11px]" rows={8} readOnly value={prompt}
              aria-label="Prompt" onFocus={(e) => e.target.select()} />
          )}
          <label className="block">
            <span className="label">The AI's answer</span>
            <textarea autoFocus className="field cm-answer mt-1 w-full font-mono text-[11px]" rows={8} value={jsonText}
              onChange={(e) => { setJsonText(e.target.value); setWarnings([]); }}
              placeholder='{"style":"reel","lang":"bn","title":"২৫টা ফ্রি মডেল টেস্ট","words":[[0,"এটলাসে",1],[1,"২৫টা",1],[2,"ফ্রি",1],[3,"মডেল",1],[4,"টেস্ট",1],[5,"আছে",1]],"remove":[],"scenes":[{"type":"full","at":0,"lines":[{"t":"২৫টা ফ্রি","k":"x"},{"t":"মডেল টেস্ট","k":"b"}]}]}'
              aria-label="The AI's answer" />
          </label>
          <button className="btn2 min-h-[52px] w-full text-base" onClick={async () => {
            try {
              const text = await navigator.clipboard.readText();
              if (!text.trim()) { setNote('Clipboard khali — AI answer copy kore abar try korun'); return; }
              setJsonText(text); setWarnings([]);
              applyAiJson(text);
            } catch { setNote('Clipboard pora jayni — answer ta paste korun'); }
          }}>
            Read answer from clipboard
          </button>
          <button className="btn min-h-[56px] w-full text-base" disabled={!jsonText.trim()}
            onClick={() => applyAiJson(jsonText)}>
            Open in editor
          </button>
          <button className="btn2 w-full" onClick={() => setStep(0)}>Back</button>
        </section>
      )}

      {(exportOpen && (rendering || renderDone)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Making your video">
          <div className="card w-full max-w-[420px] space-y-4 p-5 text-center">
            <h3 className="text-xl font-extrabold">{rendering ? 'Making your video' : 'Your reel is ready'}</h3>
            {rendering ? (
              <>
                <div className="h-3 overflow-hidden rounded bg-black/20" role="progressbar" aria-valuenow={renderPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full" style={{ width: renderPct + '%', background: accent }} />
                </div>
                <p className="text-sm">Making the video. Keep this tab open. {renderPct}%{renderEta > 0 ? ` · About ${renderEta} seconds left` : ''}</p>
                <button className="btn2 w-full" onClick={() => {
                  const v = videoRef.current, rec = recorderRef.current;
                  if (!v || !rec) return;
                  if (renderPaused) { rec.resume(); void v.play().catch(() => {}); setRenderPaused(false); }
                  else { rec.pause(); v.pause(); setRenderPaused(true); }
                }}>{renderPaused ? 'Resume' : 'Pause'}</button>
              </>
            ) : (
              <>
                {renderDone && <p className="text-sm">Done in {renderDone.sec} seconds. {(renderDone.size / 1048576).toFixed(1)} MB, {renderDone.res}. No watermark.</p>}
                {download && (
                  <a className="btn flex min-h-[48px] items-center justify-center" href={download.url} download={download.name}>
                    Download {download.kind}
                  </a>
                )}
                <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="Export quality">
                  <button className={exportRes === '1080' ? 'btn' : 'btn2'} onClick={() => setExportRes('1080')}>Full HD 1080×1920</button>
                  <button className={exportRes === '720' ? 'btn' : 'btn2'} onClick={() => setExportRes('720')}>HD 720×1280</button>
                </div>
                <div className="space-y-2 border-t pt-3 text-left">
                  <label className="block text-xs">Thumbnail headline
                    <input className="field w-full" value={thumbHeadline} placeholder="e.g. মাত্র ২ মার্ক"
                      onChange={(e) => setThumbHeadline(e.target.value)} />
                  </label>
                  <button className="btn2 w-full" onClick={makeThumbs}>Make thumbnails (FB + YT)</button>
                  {thumbs && (
                    <div className="flex items-center justify-center gap-3">
                      <a href={thumbs.fb} download="thumbnail-fb-square.png" className="flex flex-col items-center gap-1">
                        <img src={thumbs.fb} alt="FB square thumbnail" style={{ width: 86, height: 86, borderRadius: 8, objectFit: 'cover' }} />
                        <span className="text-xs underline">FB square</span>
                      </a>
                      <a href={thumbs.yt} download="thumbnail-yt-portrait.png" className="flex flex-col items-center gap-1">
                        <img src={thumbs.yt} alt="YT portrait thumbnail" style={{ width: 54, height: 96, borderRadius: 8, objectFit: 'cover' }} />
                        <span className="text-xs underline">YT portrait</span>
                      </a>
                    </div>
                  )}
                </div>
                <button className="btn2 w-full" onClick={() => { setExportOpen(false); setRenderDone(null); setThumbs(null); }}>Change it again</button>
              </>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <section className="space-y-3">
         <div className="cm-edit-grid">
          <div className="card cm-segment space-y-3 p-4 cm-preview-col">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button className="btn2" onClick={() => setStep(sampleMode ? 0 : 1)}>Back</button>
              <h3 className="min-w-0 flex-1 truncate text-xl font-extrabold">{projectTitle || 'Make it yours'}</h3>
              <button className="btn2" disabled={!history.length} onClick={undoScenes}>Undo</button>
              {(scenes.some((s) => s.hidden) || overlays.some((o) => o.hidden)) && (
                <button className="btn2" onClick={() => { setScenes((prev) => prev.map((s) => ({ ...s, hidden: false }))); setOverlays((prev) => prev.map((o) => ({ ...o, hidden: false }))); }}>
                  Bring back hidden
                </button>
              )}
              <button className="btn min-h-[48px] px-5 text-base" disabled={!file || rendering}
                onClick={() => { setExportOpen(true); void makeMp4(); }}>
                Make {exportKind}
              </button>
            </div>
            <p className="muted truncate text-[13px]">{file?.name || projectTitle} · Scene {(activeScene?.index ?? 0) + 1}/{scenes.length} · {style.name}</p>
            {sampleMode && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample template">
                <span className="text-sm font-bold">Template</span>
                {EDIT_TEMPLATES.map((t) => (
                  <button key={t.id} type="button" aria-pressed={templateId === t.id}
                    className={templateId === t.id ? 'btn' : 'btn2'}
                    onClick={() => {
                      setTemplateId(t.id);
                      const st = styles.find((x) => x.id === (t.id === 'normal' ? 'reel-edit' : t.id));
                      if (st) applyStyle(st);
                      if (t.id === 'guidelines') { setMusicMode('saved'); setMusicTrack(SAVED_MUSIC[0].id); setMusicVol(50); }
                      openSampleEditor(t.id, videoRef.current?.currentTime || time);
                    }}>
                    {t.serial}. {t.name}
                  </button>
                ))}
              </div>
            )}
            {isClassShorts && (
              <label className="flex items-center gap-2 text-sm font-bold">
                <span className="shrink-0">Topic</span>
                <input className="field min-w-0 flex-1" value={topic} maxLength={60}
                  placeholder="Uporer box-e topic name"
                  aria-label="Topic name for the top box"
                  onChange={(e) => setTopic(e.target.value)} />
              </label>
            )}
            {preview}
            <div className="flex items-center gap-3">
              <button type="button" className="cm-play" onClick={togglePlay} disabled={!url}
                aria-label={playing ? 'Pause' : 'Play'}>
                {playing
                  ? <svg viewBox="0 0 24 24" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
                  : <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l11-6.5z"/></svg>}
              </button>
              <span className="cm-time">{sec1(outputTime)} / {sec1(outputDuration)}</span>
            </div>
            {silence && (
              <p className="cm-silence">
                {keepWhole || pauseMode === 'none'
                  ? <>Your {sec1(silence.duration)}-second video is whole — no silent parts cut. </>
                  : <>Your {sec1(silence.duration)}-second video is now {sec1(silence.outputDuration)} seconds: silent parts were cut. </>}
                <button type="button" className="cm-keep-link" onClick={() => setKeepWhole((k) => !k)}>
                  {keepWhole ? 'Cut the pauses again' : 'Keep the whole video'}
                </button>
              </p>
            )}
            {download && (
              <p className="text-sm">
                <a className="font-semibold underline" href={download.url} download={download.name}>
                  Download {download.name}
                </a> · {(download.size / 1048576).toFixed(1)} MB
              </p>
            )}
            {sceneStrip}
            {(() => { const el = overlays.find((o) => o.id === elementId); if (!el) return null; return (
              <div className="flex flex-wrap items-center gap-2 border-t pt-3" aria-label="Element panel">
                <b className="text-sm">{el.kind === 'text' ? (el.text || 'Text') : el.kind === 'logo' ? 'Logo' : 'Picture'}</b>
                {el.kind === 'text' && (<input className="field" style={{ width: 180 }} value={el.text || ''} aria-label="Edit text"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, text: e.target.value } : x))} />)}
                <button className="btn2" onClick={() => setElementId(null)}>Let go</button>
                <button className="btn2" onClick={() => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, x: 0.5, y: 0.5, size: x.kind === 'text' ? 2 : 2.4 } : x))}>Take whole box</button>
                <button className="btn2" onClick={() => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, hidden: !x.hidden } : x))}>{el.hidden ? 'Bring back' : 'Hide'}</button>
                <button className={el.scope === 'scene' ? 'btn cm-btn-sm' : 'btn2 cm-btn-sm'}
                  onClick={() => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, scope: 'scene', sceneId: (scenes.find((s) => s.id === selectedId) || activeScene)?.id } : x))}>This scene</button>
                <button className={el.scope === 'whole' ? 'btn cm-btn-sm' : 'btn2 cm-btn-sm'}
                  onClick={() => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, scope: 'whole' } : x))}>Whole video</button>
                <label className="text-xs">Size {Math.round(el.size * 100)} <input type="range" min={20} max={300} step={5} value={Math.round(el.size * 100)} aria-label="Element size"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, size: Number(e.target.value) / 100 } : x))} /></label>
                <label className="text-xs">Left–right <input type="range" min={0.03} max={0.97} step={0.01} value={el.x} aria-label="Element left right position"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, x: Number(e.target.value) } : x))} /></label>
                <label className="text-xs">Up–down <input type="range" min={0.03} max={0.97} step={0.01} value={el.y} aria-label="Element up down position"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, y: Number(e.target.value) } : x))} /></label>
                {el.kind === 'text' && (<label className="text-xs">Colour <input type="color" value={el.color || '#FFFFFF'} aria-label="Element colour"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, color: e.target.value } : x))} /></label>)}
                {el.kind === 'text' && (<label className="text-xs">Back <input type="color" value={el.back && el.back.startsWith('#') ? el.back : '#1F5BFF'} aria-label="Element back colour"
                  onChange={(e) => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, back: e.target.value } : x))} /></label>)}
                {el.kind === 'text' && (<button className="btn2" onClick={() => setOverlays((list) => list.map((x) => x.id === el.id ? { ...x, back: null } : x))}>Remove back</button>)}
                <button className="btn2" onClick={() => { setOverlays((list) => list.filter((x) => x.id !== el.id)); setElementId(null); }}>Delete</button>
              </div> ); })()}
          </div>

          {/* Video/framing-er niche option button agger moto (user 2026-12-31);
              sidebar drawer extra hishebe thakbe. */}
          <div className="card cm-segment space-y-3 p-4 cm-below-controls" aria-label="Edit options">
            {editControls('below')}
          </div>

         </div>
          <div className="space-y-1" aria-label="Scene list">
            {scenes.map((s) => (
              <article key={s.id} draggable
                onDragStart={() => setDragId(s.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragId) reorderScene(dragId, s.id); setDragId(null); }}
                onClick={() => { setSelectedId(s.id); seek(s.start + 0.01); }}
                onDoubleClick={() => setEditingId(s.id)}
                className="card cm-segment cm-scene-row cursor-pointer"
                style={selectedId === s.id ? { outline: `2px solid ${accent}` } : undefined}>
                <div className="cm-scene-line">
                  <span aria-hidden className="cm-scene-no"
                    style={{ background: `linear-gradient(${style.gradient.angle}deg, ${style.gradient.from}, ${style.gradient.to})`, color: style.colors.fg, outline: `1.5px solid ${s.accent || accent}` }}>
                    {s.index + 1}
                  </span>
                  <b className="cm-scene-type">{sceneStripLabel(s)}</b>
                  <span className="muted cm-scene-time">{fmt(s.start)}–{fmt(s.end)}</span>
                  <span className="cm-scene-preview" style={{ fontFamily }}
                    title={s.lines.map((l) => l.words.map((w) => w.t).join(' ')).join(' ') || s.transcript}>
                    {s.lines.map((l) => l.words.map((w) => w.t).join(' ')).join(' ') || s.transcript}
                  </span>
                  <button className="btn2 cm-btn-sm" onClick={(e) => { e.stopPropagation(); setEditingId(editingId === s.id ? null : s.id); }}>Edit</button>
                  <button className="btn2 cm-btn-sm" onClick={(e) => { e.stopPropagation(); patchScene(s.id, { hidden: !s.hidden }); }}>
                    {s.hidden ? 'Show' : 'Hide'}
                  </button>
                  <button className="btn2 cm-btn-sm" aria-label={'Remove scene ' + (s.index + 1)}
                    onClick={(e) => { e.stopPropagation(); removeScene(s.id); }}>Remove</button>
                </div>
                {editingId === s.id && (
                  <div className="space-y-2 pt-2" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-xs">What is being said
                      <textarea className="field w-full" rows={2} value={s.transcript}
                        onChange={(e) => patchScene(s.id, { transcript: e.target.value })} />
                    </label>
                    <label className="block text-xs">Text on screen
                      <textarea className="field w-full" rows={3} value={linesToText(s.lines)}
                        onChange={(e) => {
                          const hero = s.lines.flatMap((l) => l.words).find((w) => w.x)?.t || '';
                          patchScene(s.id, { lines: textToLines(e.target.value, hero, s.lines) });
                        }} />
                    </label>
                  </div>
                )}
              </article>
            ))}
            {scenes.length === 0 && (
              <p className="muted text-sm">No scenes yet — paste The AI's answer in the AI step, then Open in editor.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
