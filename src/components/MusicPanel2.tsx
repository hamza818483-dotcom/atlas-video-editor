import { useEffect, useMemo, useRef, useState } from "react";

/**
 * MusicPanel2 — background-music browser over public/music-catalog.json.
 *
 * Fetches the catalog on mount (module-level cache, so remounts don't
 * refetch), filters by mood, previews one track at a time, and hands the
 * chosen track to the parent via onAdd(track). The track passed to onAdd
 * carries the panel's current `volume` (0-100, default 25) and `ducking`
 * flag so the parent can store them on the timeline clip.
 *
 * Pause-all aware: Preview dispatches `atlas-pause-all` on window when the
 * main preview pauses (and pauses DOM media elements itself). This panel's
 * preview uses a detached Audio element, which that DOM sweep cannot reach,
 * so it listens for the event and stops its own preview. Starting a preview
 * also pauses any other <audio> element on the page.
 *
 * Volume and ducking are uncontrolled by default (25 / on); pass
 * volume + onVolumeChange and/or ducking + onDuckingChange to control them.
 *
 * Wiring (App.tsx not edited by this change):
 *   import MusicPanel2 from "./components/MusicPanel2";
 *   <MusicPanel2 onAdd={(track) => addClip({
 *     title: "BG: " + track.title, track: "audio", src: track.url,
 *     start: time, duration: Math.max(4, duration - time),
 *   })} />
 *   // track.volume (0-100) / track.ducking are on the object if the clip
 *   // model wants them; setMusicVolume(track.volume) also works as-is.
 */

export interface MusicCatalogTrack {
  id: string;
  file: string;
  mood: string;
  bpm: number;
  duration: number; // seconds
  url: string;
}

/** What onAdd receives: the catalog track plus display title and mix settings. */
export interface MusicPanel2Track extends MusicCatalogTrack {
  title: string;
  volume: number; // 0-100
  ducking: boolean;
}

export interface MusicPanel2Props {
  onAdd: (track: MusicPanel2Track) => void;
  volume?: number;
  onVolumeChange?: (volume: number) => void;
  ducking?: boolean;
  onDuckingChange?: (ducking: boolean) => void;
}

interface MusicCatalog {
  version: number;
  licence?: string;
  tracks: MusicCatalogTrack[];
}

const ALL = "all";
export const MUSIC_PANEL2_DEFAULT_VOLUME = 25;

// Module-level cache: one fetch per page load, shared across remounts.
let catalogPromise: Promise<MusicCatalog> | null = null;

function loadCatalog(): Promise<MusicCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetch("/music-catalog.json")
      .then((res) => {
        if (!res.ok) throw new Error(`music-catalog.json: HTTP ${res.status}`);
        return res.json() as Promise<MusicCatalog>;
      })
      .catch((err) => {
        catalogPromise = null; // allow retry after a failed load
        throw err;
      });
  }
  return catalogPromise;
}

/** "bed_inspire_84_C" -> "Inspire 84 · C"; catalog rows carry no title. */
function trackTitle(track: MusicCatalogTrack): string {
  const parts = track.id.replace(/^bed_/, "").split("_").filter(Boolean);
  const words = parts.map((p) =>
    /^\d+$/.test(p) || p.length <= 2
      ? p
      : p.charAt(0).toUpperCase() + p.slice(1),
  );
  return words.join(" ").replace(/ (\S{1,2})$/, " · $1") || track.id;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

export default function MusicPanel2({
  onAdd,
  volume: volumeProp,
  onVolumeChange,
  ducking: duckingProp,
  onDuckingChange,
}: MusicPanel2Props) {
  const [tracks, setTracks] = useState<MusicCatalogTrack[] | null>(null);
  const [licence, setLicence] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [mood, setMood] = useState<string>(ALL);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const [volumeState, setVolumeState] = useState(MUSIC_PANEL2_DEFAULT_VOLUME);
  const volume = Math.min(100, Math.max(0, volumeProp ?? volumeState));
  const setVolume = (value: number) => {
    const next = Math.min(100, Math.max(0, Math.round(value)));
    if (volumeProp === undefined) setVolumeState(next);
    onVolumeChange?.(next);
  };

  const [duckingState, setDuckingState] = useState(true);
  const ducking = duckingProp ?? duckingState;
  const setDucking = (value: boolean) => {
    if (duckingProp === undefined) setDuckingState(value);
    onDuckingChange?.(value);
  };

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const stopPreview = () => {
    audioRef.current?.pause();
    setPlayingId(null);
  };

  // Fetch catalog on mount (cached at module level).
  useEffect(() => {
    let cancelled = false;
    setError(null);
    loadCatalog()
      .then((catalog) => {
        if (cancelled) return;
        setTracks(Array.isArray(catalog.tracks) ? catalog.tracks : []);
        setLicence(catalog.licence ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Pause-all aware + stop preview on unmount.
  useEffect(() => {
    const onPauseAll = () => {
      audioRef.current?.pause();
      setPlayingId(null);
    };
    window.addEventListener("atlas-pause-all", onPauseAll);
    return () => {
      window.removeEventListener("atlas-pause-all", onPauseAll);
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  // Live-update preview loudness when the slider moves.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
  }, [volume]);

  const moods = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of tracks ?? []) {
      counts.set(track.mood, (counts.get(track.mood) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [tracks]);

  const visible = useMemo(
    () => (tracks ?? []).filter((t) => mood === ALL || t.mood === mood),
    [tracks, mood],
  );

  const togglePreview = (track: MusicCatalogTrack) => {
    if (playingId === track.id) {
      stopPreview();
      return;
    }
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    // One preview at a time, and don't talk over other page audio.
    document.querySelectorAll("audio").forEach((el) => el.pause());
    audio.src = track.url;
    audio.volume = volumeRef.current / 100;
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    setPlayingId(track.id);
    void audio.play().catch(() => setPlayingId(null));
  };

  const handleAdd = (track: MusicCatalogTrack) => {
    stopPreview(); // timeline copy takes over; avoid doubled audio
    const title = trackTitle(track);
    onAdd({ ...track, title, volume, ducking });
    setLastAdded(title);
  };

  return (
    <section className="card w-full max-w-md p-5" aria-label="Music panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">
            Music · ব্যাকগ্রাউন্ড মিউজিক
          </h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
            {tracks
              ? `${tracks.length} ready BG track${licence ? ` · ${licence}` : ""}`
              : "Background music beds"}
          </p>
        </div>
        <span className="rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
          Rights-cleared
        </span>
      </header>

      {/* Mood filter */}
      <div
        className="mt-4 flex flex-wrap gap-1.5"
        role="group"
        aria-label="Music mood"
      >
        {[[ALL, "সব", tracks?.length ?? 0], ...moods.map(([m, n]) => [m, m, n] as const)].map(
          ([id, label, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMood(id as string)}
              aria-pressed={mood === id}
              className={`min-h-[36px] rounded-full px-3 text-xs font-bold capitalize ${
                mood === id
                  ? "bg-[#FF8A50] text-[#20140D]"
                  : "bg-gray-100 text-gray-600 dark:bg-[#181A1F] dark:text-gray-400"
              }`}
            >
              {label} · {count}
            </button>
          ),
        )}
      </div>

      {/* Track list */}
      {error ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3">
          <p className="text-[12px] font-medium text-red-700">
            Music catalog load হয়নি: {error}
          </p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-2 min-h-[36px] rounded-full bg-red-600 px-3 text-xs font-bold text-white"
          >
            Retry
          </button>
        </div>
      ) : tracks === null ? (
        <p className="mt-4 text-[12px] text-gray-500 dark:text-gray-400" role="status">
          Music catalog loading…
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-[12px] text-gray-500 dark:text-gray-400">
          এই mood-এ কোনো track নেই।
        </p>
      ) : (
        <ul
          className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1"
          aria-label="Music tracks"
        >
          {visible.map((track) => {
            const title = trackTitle(track);
            const playing = playingId === track.id;
            return (
              <li
                key={track.id}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
                  playing
                    ? "border-[#FF8A50] bg-orange-50 dark:bg-[#241A12]"
                    : "border-gray-200 bg-white dark:border-[#26282E] dark:bg-[#14161A]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => togglePreview(track)}
                  aria-label={playing ? `Pause ${title}` : `Preview ${title}`}
                  aria-pressed={playing}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#14161A] text-white dark:bg-[#26282E]"
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-gray-900 dark:text-gray-100">
                    {title}
                  </span>
                  <span className="block truncate text-[11px] capitalize text-gray-500 dark:text-gray-400">
                    {track.mood} · {track.bpm} BPM
                    {track.duration ? ` · ${formatDuration(track.duration)}` : ""}
                    {playing ? " · playing" : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(track)}
                  aria-label={`Add ${title} to timeline`}
                  className="min-h-[40px] shrink-0 rounded-full bg-[#FF8A50] px-3 text-xs font-extrabold text-[#20140D]"
                >
                  + Add
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Volume (default 25) */}
      <div className="mt-5 border-t border-gray-100 pt-4 dark:border-[#26282E]">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="music-panel2-volume"
            className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
          >
            Music volume
          </label>
          <span className="min-w-[44px] rounded-md bg-gray-100 px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:bg-[#181A1F] dark:text-gray-300">
            {Math.round(volume)}%
          </span>
        </div>
        <input
          id="music-panel2-volume"
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(volume)}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="mt-1.5 h-2 w-full cursor-pointer"
        />
        <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
          Default 25% — voice-এর নিচে রাখলে কথা পরিষ্কার থাকে। Preview-তেও এই
          volume-ই বাজে।
        </p>
      </div>

      {/* Voice ducking */}
      <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 dark:border-[#26282E] dark:bg-[#181A1F]">
        <div>
          <p
            id="music-panel2-ducking-label"
            className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
          >
            Voice ducking
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            Voice চলার সময় music নিজে থেকে কমে যায়, ফাঁকে আবার উঠে আসে।
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={ducking}
          aria-labelledby="music-panel2-ducking-label"
          onClick={() => setDucking(!ducking)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            ducking ? "bg-green-600" : "bg-gray-300 dark:bg-[#26282E]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
              ducking ? "left-[22px]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      {lastAdded && (
        <p role="status" className="mt-3 text-[12px] font-medium text-green-700">
          Added {lastAdded} to the timeline · volume {Math.round(volume)}% ·
          ducking {ducking ? "on" : "off"}.
        </p>
      )}
    </section>
  );
}
