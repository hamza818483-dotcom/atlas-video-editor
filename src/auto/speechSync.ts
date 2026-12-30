/**
 * speechSync.ts — real speech-timed subtitles for an uploaded video file.
 *
 * Three honest routes, in order of accuracy:
 *  1. Whisper (transformers.js, lazy-loaded from CDN, runs in-browser):
 *     transcribes the actual audio with word timestamps. First run
 *     downloads the model (~140 MB for whisper-base, cached after).
 *  2. Typed transcript + voice-activity alignment: the words the user
 *     typed are distributed over the *detected speech segments* of the
 *     real audio (not evenly over the whole duration), so subtitles
 *     land when the speaker actually talks and skip silences.
 *  3. AI JSON / SRT paste (Gemini/Claude output) with real timestamps.
 *
 * Nothing here invents words: route 2 needs the user's transcript,
 * route 1 reads the audio, route 3 reads pasted timings.
 */
import { parseSrt, type CaptionCue, type TimedWord } from './captions';

export interface SpeechSeg { start: number; end: number }
export type { CaptionCue, TimedWord };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/* ---------------- audio decode ---------------- */

/** Decode any video/audio file to mono 16 kHz Float32 (Whisper + VAD input). */
export async function decodeMono16k(file: Blob): Promise<{ samples: Float32Array; duration: number }> {
  const buf = await file.arrayBuffer();
  const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  const ctx = new AC();
  let audio: AudioBuffer;
  try { audio = await ctx.decodeAudioData(buf); } finally { void ctx.close().catch(() => {}); }
  const duration = audio.duration;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(duration * 16000)), 16000);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  const rendered = await off.startRendering();
  return { samples: rendered.getChannelData(0).slice(), duration };
}

/* ---------------- voice activity detection ---------------- */

/**
 * Energy VAD: 20 ms frames, adaptive threshold from the noise floor
 * (20th percentile RMS) and peak. Merges gaps < 0.35 s, drops blips
 * < 0.12 s, pads each segment by 60 ms so word onsets are not clipped.
 */
export function vadSegments(samples: Float32Array, sampleRate = 16000): SpeechSeg[] {
  const frame = Math.floor(sampleRate * 0.02);
  const n = Math.floor(samples.length / frame);
  if (n === 0) return [];
  const rms = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0; const o = i * frame;
    for (let j = 0; j < frame; j++) { const v = samples[o + j]; s += v * v; }
    rms[i] = Math.sqrt(s / frame);
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const floor = sorted[Math.floor(n * 0.2)] || 0;
  const peak = sorted[Math.floor(n * 0.98)] || 0;
  const thr = Math.max(floor * 2.2, floor + (peak - floor) * 0.12, 0.004);
  const raw: SpeechSeg[] = [];
  let start = -1;
  for (let i = 0; i < n; i++) {
    if (rms[i] > thr && start < 0) start = i;
    if ((rms[i] <= thr || i === n - 1) && start >= 0) {
      raw.push({ start: start * 0.02, end: (i + 1) * 0.02 }); start = -1;
    }
  }
  const merged: SpeechSeg[] = [];
  for (const seg of raw) {
    const last = merged[merged.length - 1];
    if (last && seg.start - last.end < 0.35) last.end = seg.end;
    else merged.push({ ...seg });
  }
  const dur = samples.length / sampleRate;
  return merged
    .filter((s) => s.end - s.start >= 0.12)
    .map((s) => ({ start: r3(Math.max(0, s.start - 0.06)), end: r3(Math.min(dur, s.end + 0.06)) }));
}

/* ---------------- transcript -> speech-aligned words ---------------- */

function wordWeight(w: string): number {
  let weight = Math.max(2, Array.from(w.replace(/[।.!?,;:…—–"']/g, '')).length);
  if (/[।.!?…]$/.test(w)) weight += 5;
  else if (/[,;:]$/.test(w)) weight += 2.5;
  return weight;
}

/**
 * Distribute transcript words over detected speech time only.
 * Speech-time cursor maps through the segments, so a word after a
 * 2 s pause starts after the pause — frame sync follows the voice.
 */
export function alignTranscript(text: string, segments: SpeechSeg[], duration: number): TimedWord[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const segs = segments.length ? segments : [{ start: 0, end: Math.max(duration, 1) }];
  const speechTotal = segs.reduce((a, s) => a + (s.end - s.start), 0);
  const weights = tokens.map(wordWeight);
  const totalW = weights.reduce((a, b) => a + b, 0);
  const toReal = (speechT: number): number => {
    let acc = 0;
    for (const s of segs) {
      const len = s.end - s.start;
      if (speechT < acc + len) return s.start + (speechT - acc);
      acc += len;
    }
    return segs[segs.length - 1].end;
  };
  const words: TimedWord[] = [];
  let cursor = 0;
  tokens.forEach((word, i) => {
    const span = (weights[i] / totalW) * speechTotal;
    // If only a sliver of this speech segment remains, start the word
    // in the next segment instead of squeezing it at the boundary.
    let start = toReal(cursor);
    const seg0 = segs.find((sg) => start >= sg.start - 0.01 && start < sg.end);
    if (seg0 && seg0.end - start < span * 0.4 && segs.indexOf(seg0) < segs.length - 1) {
      cursor += seg0.end - start;
      start = toReal(cursor);
    }
    let end = Math.max(toReal(cursor + span), start + 0.08);
    // A word must not hang over a silence gap: cap at its segment end.
    const seg = segs.find((sg) => start >= sg.start - 0.01 && start < sg.end);
    if (seg && end > seg.end) end = Math.max(seg.end, start + 0.08);
    words.push({ word, start: r3(start), end: r3(Math.min(end, duration || end)), index: i });
    cursor += span;
  });
  return words;
}

/** Group timed words into short cues (max 5 words / 2.4 s / sentence end). */
export function cuesFromWords(words: TimedWord[]): CaptionCue[] {
  const cues: CaptionCue[] = [];
  let cur: TimedWord[] = [];
  const flush = () => {
    if (!cur.length) return;
    cues.push({ id: cues.length + 1, start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.word).join(' '), words: cur });
    cur = [];
  };
  for (const w of words) {
    if (cur.length && w.start - cur[cur.length - 1].end > 0.6) flush();
    cur.push(w);
    const span = w.end - cur[0].start;
    if (cur.length >= 5 || span >= 2.4 || /[।.!?…]$/.test(w.word)) flush();
  }
  flush();
  return cues;
}

/* ---------------- Whisper in-browser ---------------- */

export interface WhisperProgress { status: string; file?: string; progress?: number }

/**
 * Transcribe the file's real audio with Whisper word timestamps.
 * Lazy CDN import keeps the editor bundle small; model downloads once
 * and is cached by the browser. Throws on failure — caller falls back
 * to transcript alignment and says so (no fake captions).
 */
export async function whisperWords(
  samples: Float32Array,
  lang: 'bn' | 'en',
  onProgress?: (p: WhisperProgress) => void,
): Promise<TimedWord[]> {
  const cdns = [
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/transformers.min.js',
    'https://unpkg.com/@huggingface/transformers@3.5.2/dist/transformers.min.js',
    'https://esm.sh/@huggingface/transformers@3.5.2',
  ];
  let mod: any = null; let lastErr: any = null;
  for (const url of cdns) {
    try { mod = await import(/* @vite-ignore */ url); break; } catch (e) { lastErr = e; }
  }
  if (!mod) throw new Error('Whisper engine load hoy ni (network) — ' + (lastErr?.message || lastErr));
  mod.env.allowLocalModels = false;
  const transcriber = await mod.pipeline('automatic-speech-recognition', lang==='bn'?'Xenova/whisper-small':'Xenova/whisper-base', {
    progress_callback: (p: any) => onProgress?.({ status: p.status, file: p.file, progress: p.progress }),
  });
  const out = await transcriber(samples, {
    language: lang === 'bn' ? 'bengali' : 'english',
    task: 'transcribe',
    return_timestamps: 'word',
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  const chunks: any[] = out?.chunks || [];
  const words: TimedWord[] = [];
  for (const c of chunks) {
    const text = String(c.text || '').trim();
    if (!text) continue;
    const [s, e] = c.timestamp || [0, 0];
    const parts = text.split(/\s+/).filter(Boolean);
    const span = Math.max((e ?? s) - s, 0.1);
    parts.forEach((word: string, i: number) => {
      words.push({
        word,
        start: r3(s + (span * i) / parts.length),
        end: r3(s + (span * (i + 1)) / parts.length),
        index: words.length,
      });
    });
  }
  if (!words.length) throw new Error('Whisper kono kotha payni — audio clear kina dekho');
  // Anti-hallucination gate: Whisper loop ('aag aag aag...') ba garbage
  // subtitle kokhono bosbe na — honest error, transcript/SRT route.
  const norm=words.map(w=>w.word.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean);
  const counts=new Map<string,number>();norm.forEach(w=>counts.set(w,(counts.get(w)||0)+1));
  const top=Math.max(0,...counts.values());
  let run=1,maxRun=1;for(let i=1;i<norm.length;i++){run=norm[i]===norm[i-1]?run+1:1;maxRun=Math.max(maxRun,run)}
  const joined=words.map(w=>w.word).join(' ');
  const letters=(joined.match(/\p{L}/gu)||[]).length;
  const bnLetters=(joined.match(/[\u0980-\u09FF]/g)||[]).length;
  if(norm.length>=6&&(top/norm.length>0.35||maxRun>=5||counts.size<=2))
    throw new Error('Subtitle bujhte parini (AI ek-i shobdo repeat korche) — niche ashol kotha likhe din ba SRT paste korun, timing bosiye debo');
  if(lang==='bn'&&letters>=10&&bnLetters/letters<0.3)
    throw new Error('Bangla subtitle clear bujha jayni — niche ashol kotha likhe din ba SRT paste korun, timing bosiye debo');
  return words;
}

/* ---------------- AI JSON / SRT import ---------------- */

/** Parse pasted SRT or AI JSON (words/cues/segments/scenes arrays). */
export function parseTimedText(raw: string): CaptionCue[] {
  const text = raw.trim();
  if (!text) return [];
  if (/-->/.test(text)) return parseSrt(text);
  const jsonStart = text.indexOf('{') >= 0 && (text.indexOf('[') < 0 || text.indexOf('{') < text.indexOf('['))
    ? text.indexOf('{') : text.indexOf('[');
  if (jsonStart < 0) return [];
  const data = JSON.parse(text.slice(jsonStart));
  const arr: any[] = Array.isArray(data) ? data : data.words || data.cues || data.segments || data.scenes || data.captions || [];
  const words: TimedWord[] = [];
  for (const item of arr) {
    const start = Number(item.start ?? item.startTime ?? item.from ?? item.timestamp?.[0] ?? 0);
    const end = Number(item.end ?? item.endTime ?? item.to ?? item.timestamp?.[1] ?? start + 1);
    const t = String(item.word ?? item.text ?? item.caption ?? item.headline ?? '').trim();
    if (!t) continue;
    const parts = t.split(/\s+/).filter(Boolean);
    const span = Math.max(end - start, 0.1);
    parts.forEach((word, i) => words.push({
      word, start: r3(start + (span * i) / parts.length),
      end: r3(start + (span * (i + 1)) / parts.length), index: words.length,
    }));
  }
  return cuesFromWords(words.sort((a, b) => a.start - b.start));
}

export const cueAt = (cues: CaptionCue[], t: number): CaptionCue | null =>
  cues.find((c) => t >= c.start && t < c.end + 0.08) || null;

export { clamp };
