import type { CSSProperties } from "react";
import {
  KARAOKE_SPOKEN_COLOR,
  KARAOKE_UNSPOKEN_COLOR,
  karaokeWordStyle,
  type KaraokeTimedWord,
} from "../lib/subtitleAnim";

/**
 * Karaoke caption — canonical id "karaoke".
 *
 * Locked ATLAS treatment: Hind Siliguri Bold, upcoming words white
 * (dimmed), spoken word glyphs colour-fill purple #793CD5 starting
 * exactly at word onset, done words stay purple. Colour-fill ONLY:
 * no background box / pill / padding / border-radius behind any word
 * (the mid-fill gradient is clipped to the glyphs themselves).
 *
 * Pure/presentational: the caller owns the clock and passes `time`
 * (seconds, same timeline as word start/end). Drop-in replacement for
 * the active-cue word map in Preview.tsx:
 *
 *   <KaraokeCaption words={activeCue.words} time={cueClock}
 *     fontSize={`clamp(20px, ${(heroSize * 0.13).toFixed(2)}cqw, 46px)`} />
 *
 * Positioning (bottom safe zone, face clear) stays with the caller,
 * same as the current Preview subtitle band.
 */
export interface KaraokeCaptionProps {
  /** Per-word timings, e.g. CaptionCue.words from auto/captions. */
  words: readonly KaraokeTimedWord[];
  /** Playhead time in seconds; fill starts exactly at each word.start. */
  time: number;
  /** CSS font-size for the line; caller scales it to the stage. */
  fontSize?: string | number;
  /** Spoken/done glyph colour. Default locked purple #793CD5. */
  spokenColor?: string;
  /** Upcoming glyph colour. Default white. */
  unspokenColor?: string;
  /** Upcoming word opacity. Default 0.55. */
  dimOpacity?: number;
  /** Fill sweep seconds from onset. Default 0.12, capped per word. */
  fillSeconds?: number;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  title?: string;
}

const FONT = "'Hind Siliguri', 'Inter', system-ui, sans-serif";

export function KaraokeCaption({
  words,
  time,
  fontSize,
  spokenColor = KARAOKE_SPOKEN_COLOR,
  unspokenColor = KARAOKE_UNSPOKEN_COLOR,
  dimOpacity,
  fillSeconds,
  className,
  style,
  onClick,
  title,
}: KaraokeCaptionProps) {
  if (!words.length) return null;
  return (
    <p
      title={title}
      onClick={onClick}
      aria-label={words.map((w) => w.word).join(" ")}
      className={className}
      style={{
        fontFamily: FONT,
        fontWeight: 700,
        lineHeight: 1.15,
        textAlign: "center",
        fontSize,
        // Soft black shadow via drop-shadow: text-shadow would paint
        // over the clipped purple fill gradient mid-sweep.
        filter:
          "drop-shadow(0 2px 6px rgba(0,0,0,0.8)) drop-shadow(0 1px 2px rgba(0,0,0,0.9))",
        ...style,
      }}
    >
      {words.map((word, i) => (
        <span
          key={`${word.start}-${i}`}
          aria-hidden="true"
          style={karaokeWordStyle(word, time, {
            spokenColor,
            unspokenColor,
            dimOpacity,
            fillSeconds,
          })}
        >
          {word.word}
          {i < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </p>
  );
}

export default KaraokeCaption;
