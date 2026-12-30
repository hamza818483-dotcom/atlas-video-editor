/**
 * timelineRemap.ts — remap a timeline after cuts (silence / pause removal).
 *
 * Model
 * -----
 * The source timeline is described by the ranges that SURVIVE the cut:
 * `keep` segments, in source seconds, half-open [start, end). The output
 * timeline is those segments concatenated back-to-back, in order, with the
 * removed ranges closed up. Everything that was positioned in source time
 * (clips, captions, SFX cues) must be re-positioned in output time:
 *
 *   source:  |----keep A----|xx cut xx|----keep B----|
 *   output:  |----keep A----|----keep B----|
 *
 * Rules
 * -----
 * - An item fully inside a removed range is dropped.
 * - An item spanning a cut is SPLIT into one fragment per surviving piece
 *   (clips and captions), so no fragment ever covers removed time and the
 *   pieces butt up against each other in the output exactly like the video.
 * - Point events (SFX cues with no duration) inside a cut are dropped, or
 *   optionally clamped forward to the next surviving instant.
 * - All functions are pure: inputs are never mutated, outputs are new
 *   objects. Invalid / empty / non-finite ranges are ignored, overlapping
 *   or adjacent keep segments are merged, order of input does not matter.
 *
 * Times are seconds (floats) throughout, matching Clip.start/duration and
 * the caption cue start/end used elsewhere in the editor.
 */

import type { Clip } from '../types';

/** Tolerance for boundary comparisons, in seconds (1 microsecond). */
export const EPS = 1e-6;

/** A half-open [start, end) range in seconds. */
export interface TimeRange {
  start: number;
  end: number;
}

/** A surviving source range plus where it lands in the output timeline. */
export interface KeepSegment extends TimeRange {
  /** Index of this segment in the normalized (sorted, merged) keep list. */
  index: number;
  /** end - start. */
  duration: number;
  /** Same values as start/end, named for renderer code (matches silence.ts). */
  sourceStart: number;
  sourceEnd: number;
  /** Output time at which this segment begins. */
  outputStart: number;
  /** Output time at which this segment ends (= outputStart + end - start). */
  outputEnd: number;
}

/** One surviving piece of a source range, in both timelines. */
export interface MappedFragment {
  sourceStart: number;
  sourceEnd: number;
  outputStart: number;
  outputEnd: number;
  /** Index of the keep segment this fragment came from. */
  segmentIndex: number;
}

export interface RemapOptions {
  /**
   * Total source duration. When given, keep/cut ranges are clamped to
   * [0, sourceDuration] and it is reported back in stats. When omitted,
   * ranges are only clamped below at 0.
   */
  sourceDuration?: number;
  /**
   * What to do with a point event (or an item's start) that falls inside a
   * removed range: 'drop' (default) removes it; 'clamp-next' moves it to
   * the start of the next surviving segment (dropped if there is none).
   * Only affects remapSfx / mapSourceTime — range items always split.
   */
  onCutPoint?: 'drop' | 'clamp-next';
  /**
   * Fragments shorter than this many seconds are discarded (guards against
   * slivers left by a cut landing a frame inside a clip/caption).
   * Default 0 — keep everything.
   */
  minFragmentDuration?: number;
}

/* ------------------------------------------------------------------ */
/* Segment normalization                                               */
/* ------------------------------------------------------------------ */

function isFiniteRange(r: TimeRange): boolean {
  return Number.isFinite(r.start) && Number.isFinite(r.end);
}

/**
 * Sort, clamp and merge keep segments. Overlapping and directly adjacent
 * segments become one; empty/invalid ranges are dropped. The result carries
 * each segment's output position, so it is the single source of truth for
 * every mapping below.
 */
export function normalizeKeepSegments(
  keep: readonly TimeRange[],
  sourceDuration?: number,
): KeepSegment[] {
  const limit =
    sourceDuration !== undefined && Number.isFinite(sourceDuration)
      ? Math.max(0, sourceDuration)
      : Number.POSITIVE_INFINITY;

  const cleaned: TimeRange[] = [];
  for (const r of keep) {
    if (!r || !isFiniteRange(r)) continue;
    const start = Math.min(Math.max(0, r.start), limit);
    const end = Math.min(Math.max(0, r.end), limit);
    if (end - start > EPS) cleaned.push({ start, end });
  }
  cleaned.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: TimeRange[] = [];
  for (const r of cleaned) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + EPS) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }

  let cursor = 0;
  return merged.map((r, index) => {
    const outputStart = cursor;
    cursor += r.end - r.start;
    return { ...r, index, duration: r.end - r.start, sourceStart: r.start, sourceEnd: r.end, outputStart, outputEnd: cursor };
  });
}

/**
 * Invert a list of REMOVED ranges into the keep segments between them.
 * This is the natural input when a silence/pause detector reports the gaps
 * to cut rather than the speech to keep. Requires the source duration.
 */
export function cutsToKeepSegments(
  cuts: readonly TimeRange[],
  sourceDuration: number,
): KeepSegment[] {
  if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) return [];
  // Normalize the cuts themselves (clamped + merged), then take the gaps.
  const removed = normalizeKeepSegments(cuts, sourceDuration);
  const keep: TimeRange[] = [];
  let cursor = 0;
  for (const cut of removed) {
    if (cut.start - cursor > EPS) keep.push({ start: cursor, end: cut.start });
    cursor = Math.max(cursor, cut.end);
  }
  if (sourceDuration - cursor > EPS) {
    keep.push({ start: cursor, end: sourceDuration });
  }
  return normalizeKeepSegments(keep, sourceDuration);
}

/** Total output duration for a keep list (sum of surviving ranges). */
export function outputDuration(keep: readonly TimeRange[]): number {
  const segments = normalizeKeepSegments(keep);
  return segments.length ? segments[segments.length - 1].outputEnd : 0;
}

/* ------------------------------------------------------------------ */
/* Point + range mapping                                               */
/* ------------------------------------------------------------------ */

/** The keep segment containing source time `t`, or null if `t` was cut. */
export function segmentAt(
  segments: readonly KeepSegment[],
  t: number,
): KeepSegment | null {
  if (!Number.isFinite(t)) return null;
  // Binary search: last segment whose start <= t.
  let lo = 0;
  let hi = segments.length - 1;
  let found: KeepSegment | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].start <= t + EPS) {
      found = segments[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (!found) return null;
  // Half-open: the exact end belongs to the next segment / the cut,
  // except the final segment's end, which maps to the output end.
  const isLast = found.index === segments.length - 1;
  if (t < found.end - EPS || (isLast && t <= found.end + EPS)) return found;
  return null;
}

/** True when source time `t` survives the cut. */
export function isKept(segments: readonly KeepSegment[], t: number): boolean {
  return segmentAt(segments, t) !== null;
}

/**
 * Map one source instant to output time. Returns null when the instant was
 * cut away (or, with onCutPoint:'clamp-next', the output start of the next
 * surviving segment; still null when nothing survives after it).
 */
export function mapSourceTime(
  segments: readonly KeepSegment[],
  t: number,
  options?: Pick<RemapOptions, 'onCutPoint'>,
): number | null {
  const seg = segmentAt(segments, t);
  if (seg) {
    const clamped = Math.min(Math.max(t, seg.start), seg.end);
    return seg.outputStart + (clamped - seg.start);
  }
  if (options?.onCutPoint === 'clamp-next' && Number.isFinite(t)) {
    const next = segments.find((s) => s.start > t);
    return next ? next.outputStart : null;
  }
  return null;
}

/** Inverse of mapSourceTime: output instant -> source instant, or null. */
export function mapOutputTime(
  segments: readonly KeepSegment[],
  t: number,
): number | null {
  if (!Number.isFinite(t) || segments.length === 0) return null;
  const total = segments[segments.length - 1].outputEnd;
  if (t < -EPS || t > total + EPS) return null;
  const seg =
    segments.find((s) => t >= s.outputStart - EPS && t < s.outputEnd - EPS) ??
    segments[segments.length - 1];
  const clamped = Math.min(Math.max(t, seg.outputStart), seg.outputEnd);
  return seg.start + (clamped - seg.outputStart);
}

/**
 * Map a source range to its surviving fragments (0, 1 or many). A range
 * spanning a cut yields one fragment per keep segment it overlaps; the
 * fragments are contiguous in output time. This is the workhorse behind
 * clip/caption remapping.
 */
export function mapSourceRange(
  segments: readonly KeepSegment[],
  range: TimeRange,
  options?: Pick<RemapOptions, 'minFragmentDuration'>,
): MappedFragment[] {
  if (!range || !isFiniteRange(range) || range.end - range.start <= EPS) {
    return [];
  }
  const minDur = Math.max(0, options?.minFragmentDuration ?? 0);
  const fragments: MappedFragment[] = [];
  for (const seg of segments) {
    if (seg.end <= range.start + EPS) continue;
    if (seg.start >= range.end - EPS) break;
    const sourceStart = Math.max(range.start, seg.start);
    const sourceEnd = Math.min(range.end, seg.end);
    if (sourceEnd - sourceStart <= EPS) continue;
    if (sourceEnd - sourceStart < minDur) continue;
    fragments.push({
      sourceStart,
      sourceEnd,
      outputStart: seg.outputStart + (sourceStart - seg.start),
      outputEnd: seg.outputStart + (sourceEnd - seg.start),
      segmentIndex: seg.index,
    });
  }
  return fragments;
}

/* ------------------------------------------------------------------ */
/* Clips                                                               */
/* ------------------------------------------------------------------ */

/**
 * A clip after remapping. `start`/`duration` are output-timeline values;
 * `sourceStart`/`sourceEnd` say which part of the original clip this
 * fragment shows (so a renderer can seek into the source media), and
 * `originalId` links fragments split from one clip back together.
 */
export type RemappedClip = Clip & {
  originalId: string;
  sourceStart: number;
  sourceEnd: number;
  /** 0-based position among the fragments this clip was split into. */
  fragmentIndex: number;
  fragmentCount: number;
};

/**
 * Remap editor clips ({start, duration}) onto the cut timeline. Clips in
 * removed ranges vanish; clips spanning a cut split into fragments whose
 * ids are suffixed `#2`, `#3`, … (the first fragment keeps the plain id,
 * so existing references to it keep working).
 */
export function remapClips(
  clips: readonly Clip[],
  segments: readonly KeepSegment[],
  options?: Pick<RemapOptions, 'minFragmentDuration'>,
): RemappedClip[] {
  const out: RemappedClip[] = [];
  for (const clip of clips) {
    if (!clip || !Number.isFinite(clip.start) || !Number.isFinite(clip.duration)) {
      continue;
    }
    const fragments = mapSourceRange(
      segments,
      { start: clip.start, end: clip.start + clip.duration },
      options,
    );
    fragments.forEach((f, i) => {
      out.push({
        ...clip,
        id: i === 0 ? clip.id : `${clip.id}#${i + 1}`,
        start: f.outputStart,
        duration: f.outputEnd - f.outputStart,
        originalId: clip.id,
        sourceStart: f.sourceStart,
        sourceEnd: f.sourceEnd,
        fragmentIndex: i,
        fragmentCount: fragments.length,
      });
    });
  }
  return out.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

/* ------------------------------------------------------------------ */
/* Captions                                                            */
/* ------------------------------------------------------------------ */

/** Minimal caption shape: a cue with start/end, optionally timed words. */
export interface TimedWordLike {
  start: number;
  end: number;
}

export interface TimedCaption<W extends TimedWordLike = TimedWordLike> {
  start: number;
  end: number;
  words?: readonly W[];
}

export type RemappedCaption<T extends TimedCaption> = T & {
  sourceStart: number;
  sourceEnd: number;
  fragmentIndex: number;
  fragmentCount: number;
};

/**
 * Remap caption cues. A cue spanning a cut splits into fragments; when the
 * cue carries timed `words`, each fragment keeps only the words that
 * survive inside it, re-timed to output time (words are never split — a
 * word straddling a cut edge is clamped to the surviving part, and dropped
 * if nothing of it survives). Fragments left with no words are dropped when
 * the original cue had words, so karaoke highlighting never shows an
 * empty cue. Cue text/other fields are carried over unchanged.
 */
export function remapCaptions<T extends TimedCaption>(
  captions: readonly T[],
  segments: readonly KeepSegment[],
  options?: Pick<RemapOptions, 'minFragmentDuration'>,
): RemappedCaption<T>[] {
  const out: RemappedCaption<T>[] = [];
  for (const cue of captions) {
    if (!cue || !isFiniteRange(cue)) continue;
    const fragments = mapSourceRange(segments, cue, options);
    const pieces: RemappedCaption<T>[] = [];

    for (const f of fragments) {
      let words: TimedWordLike[] | undefined;
      if (cue.words) {
        words = [];
        for (const w of cue.words) {
          if (!w || !isFiniteRange(w)) continue;
          const s = Math.max(w.start, f.sourceStart);
          const e = Math.min(w.end, f.sourceEnd);
          if (e - s <= EPS) continue;
          const offset = f.outputStart - f.sourceStart;
          words.push({ ...w, start: s + offset, end: e + offset });
        }
        if (cue.words.length > 0 && words.length === 0) continue;
      }
      pieces.push({
        ...cue,
        ...(words ? { words } : {}),
        start: f.outputStart,
        end: f.outputEnd,
        sourceStart: f.sourceStart,
        sourceEnd: f.sourceEnd,
        fragmentIndex: 0, // renumbered below, after empty-word drops
        fragmentCount: 0,
      } as RemappedCaption<T>);
    }
    pieces.forEach((p, i) => {
      p.fragmentIndex = i;
      p.fragmentCount = pieces.length;
      out.push(p);
    });
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/* ------------------------------------------------------------------ */
/* SFX cues                                                            */
/* ------------------------------------------------------------------ */

/**
 * Minimal SFX cue shape. `start` is the trigger instant; `duration`/`end`
 * are optional — a cue with neither is a point event (pop, tick, whoosh
 * trigger), a cue with one is a short ranged sound.
 */
export interface TimedSfx {
  /** Trigger instant; `at`/`time` are accepted aliases (see sfx.ts SfxEvent). */
  start?: number;
  at?: number;
  time?: number;
  end?: number;
  duration?: number;
}

export type RemappedSfx<T extends TimedSfx> = T & {
  sourceStart: number;
  sourceEnd: number;
};

/**
 * Remap SFX cues.
 * - Point cue in a cut: dropped, or moved to the next surviving instant
 *   with onCutPoint:'clamp-next' (useful for a pop meant to land on the
 *   next word). A clamped cue is flagged via sourceStart !== start mapping
 *   — its sourceStart stays the original trigger time.
 * - Ranged cue: trimmed/split like a clip, but only the FIRST surviving
 *   fragment is kept — an SFX is one sound, re-triggering its tail after a
 *   cut would sound like a second effect. Its duration shrinks to the
 *   surviving part.
 */
export function remapSfx<T extends TimedSfx>(
  cues: readonly T[],
  segments: readonly KeepSegment[],
  options?: RemapOptions,
): RemappedSfx<T>[] {
  const out: RemappedSfx<T>[] = [];
  for (const cue of cues) {
    const cueStart = cue?.start ?? cue?.at ?? cue?.time;
    if (!cue || cueStart === undefined || !Number.isFinite(cueStart)) continue;
    const end =
      cue.end !== undefined && Number.isFinite(cue.end)
        ? cue.end
        : cue.duration !== undefined && Number.isFinite(cue.duration)
          ? cueStart + cue.duration
          : null;

    if (end === null || end - cueStart <= EPS) {
      const mapped = mapSourceTime(segments, cueStart, options);
      if (mapped === null) continue;
      out.push({
        ...cue,
        start: mapped,
        ...(cue.at !== undefined ? { at: mapped } : {}),
        ...(cue.time !== undefined ? { time: mapped } : {}),
        sourceStart: cueStart,
        sourceEnd: cueStart,
      } as RemappedSfx<T>);
      continue;
    }

    const [first] = mapSourceRange(
      segments,
      { start: cueStart, end },
      options,
    );
    if (!first) continue;
    const duration = first.outputEnd - first.outputStart;
    out.push({
      ...cue,
      start: first.outputStart,
      ...(cue.at !== undefined ? { at: first.outputStart } : {}),
      ...(cue.time !== undefined ? { time: first.outputStart } : {}),
      ...(cue.end !== undefined ? { end: first.outputEnd } : {}),
      ...(cue.duration !== undefined ? { duration } : {}),
      sourceStart: first.sourceStart,
      sourceEnd: first.sourceEnd,
    } as RemappedSfx<T>);
  }
  return out.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

/* ------------------------------------------------------------------ */
/* One-shot timeline remap                                             */
/* ------------------------------------------------------------------ */

export interface TimelineInput<C extends TimedCaption, S extends TimedSfx> {
  clips?: readonly Clip[];
  captions?: readonly C[];
  sfx?: readonly S[];
}

export interface RemapStats {
  sourceDuration: number;
  outputDuration: number;
  removedDuration: number;
  keepSegmentCount: number;
  clipsIn: number;
  clipsOut: number;
  captionsIn: number;
  captionsOut: number;
  sfxIn: number;
  sfxOut: number;
}

export interface RemappedTimeline<C extends TimedCaption, S extends TimedSfx> {
  segments: KeepSegment[];
  clips: RemappedClip[];
  captions: RemappedCaption<C>[];
  sfx: RemappedSfx<S>[];
  stats: RemapStats;
  /** Bound helpers, so callers don't have to thread `segments` around. */
  mapTime: (t: number) => number | null;
  mapRange: (range: TimeRange) => MappedFragment[];
  outputToSource: (t: number) => number | null;
}

function buildTimeline<C extends TimedCaption, S extends TimedSfx>(
  input: TimelineInput<C, S>,
  segments: KeepSegment[],
  sourceDuration: number,
  options?: RemapOptions,
): RemappedTimeline<C, S> {
  const clips = remapClips(input.clips ?? [], segments, options);
  const captions = remapCaptions(input.captions ?? [], segments, options);
  const sfx = remapSfx(input.sfx ?? [], segments, options);
  const outDur = segments.length ? segments[segments.length - 1].outputEnd : 0;
  return {
    segments,
    clips,
    captions,
    sfx,
    stats: {
      sourceDuration,
      outputDuration: outDur,
      removedDuration: Math.max(0, sourceDuration - outDur),
      keepSegmentCount: segments.length,
      clipsIn: input.clips?.length ?? 0,
      clipsOut: clips.length,
      captionsIn: input.captions?.length ?? 0,
      captionsOut: captions.length,
      sfxIn: input.sfx?.length ?? 0,
      sfxOut: sfx.length,
    },
    mapTime: (t) => mapSourceTime(segments, t, options),
    mapRange: (range) => mapSourceRange(segments, range, options),
    outputToSource: (t) => mapOutputTime(segments, t),
  };
}

/**
 * Remap clips + captions + SFX in one call, given the ranges to KEEP.
 * `options.sourceDuration` is used for clamping/stats; without it the
 * source duration is inferred as the end of the last keep segment (so
 * trailing removed time is not counted in stats.removedDuration).
 */
export function remapTimeline<C extends TimedCaption, S extends TimedSfx>(
  input: TimelineInput<C, S>,
  keep: readonly TimeRange[],
  options?: RemapOptions,
): RemappedTimeline<C, S> {
  const segments = normalizeKeepSegments(keep, options?.sourceDuration);
  const sourceDuration =
    options?.sourceDuration !== undefined &&
    Number.isFinite(options.sourceDuration)
      ? Math.max(0, options.sourceDuration)
      : segments.length
        ? segments[segments.length - 1].end
        : 0;
  return buildTimeline(input, segments, sourceDuration, options);
}

/**
 * Same as remapTimeline, but given the ranges to REMOVE (the usual output
 * of a silence/pause detector) plus the total source duration.
 */
export function remapTimelineByCuts<C extends TimedCaption, S extends TimedSfx>(
  input: TimelineInput<C, S>,
  cuts: readonly TimeRange[],
  sourceDuration: number,
  options?: Omit<RemapOptions, 'sourceDuration'>,
): RemappedTimeline<C, S> {
  const segments = cutsToKeepSegments(cuts, sourceDuration);
  return buildTimeline(
    input,
    segments,
    Number.isFinite(sourceDuration) ? Math.max(0, sourceDuration) : 0,
    options,
  );
}
