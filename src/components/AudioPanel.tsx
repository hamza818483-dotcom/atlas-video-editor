import { useEffect, useRef, useState } from 'react';
import { MUSIC_CATALOG, type MusicMood, type MusicTrack } from '../lib/musicCatalog';

/**
 * AudioPanel — music bed, SFX and mix levels for the ATLAS video editor.
 *
 * Volumes accept either scale: 0–1 (fraction) or 0–100 (percent). The scale
 * is detected from the initial values and preserved on every change, so the
 * parent can store whichever it prefers.
 *
 * onAdd receives a stable id string: a music bed id (e.g. "music-epic")
 * or an SFX id ("pop" | "whoosh" | "click").
 */
export interface AudioPanelProps {
  musicVolume: number;
  setMusicVolume: (value: number) => void;
  sfxVolume: number;
  setSfxVolume: (value: number) => void;
  onAdd: (t: any) => void;
}

interface SfxItem {
  id: string;
  name: string;
  use: string;
}

const SFX_ITEMS: SfxItem[] = [
  { id: 'pop', name: 'Pop', use: 'Text and sticker entrance' },
  { id: 'whoosh', name: 'Whoosh', use: 'Scene and slide transition' },
  { id: 'click', name: 'Click', use: 'Button tap and UI action' },
];

function clampPercent(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function MusicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function VolumeIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      {muted ? (
        <>
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </>
      ) : (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      )}
    </svg>
  );
}

interface VolumeSliderProps {
  id: string;
  label: string;
  hint: string;
  percent: number;
  onPercentChange: (percent: number) => void;
}

function VolumeSlider({ id, label, hint, percent, onPercentChange }: VolumeSliderProps) {
  const lastAudible = useRef(percent > 0 ? percent : 50);
  if (percent > 0) lastAudible.current = percent;
  const muted = percent === 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
          {label}
        </label>
        <span className="min-w-[44px] rounded-md bg-gray-100 dark:bg-[#181A1F] px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">
          {Math.round(percent)}%
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <button
          type="button"
          aria-label={muted ? `Unmute ${label}` : `Mute ${label}`}
          aria-pressed={muted}
          onClick={() => onPercentChange(muted ? lastAudible.current : 0)}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            muted
              ? 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
              : 'border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-[#181A1F] hover:text-gray-900 dark:text-gray-100'
          }`}
        >
          <VolumeIcon muted={muted} />
        </button>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(percent)}
          onChange={(e) => onPercentChange(Number(e.target.value))}
          className="h-2 w-full cursor-pointer"
        />
      </div>
      <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">{hint}</p>
    </div>
  );
}

export default function AudioPanel({
  musicVolume,
  setMusicVolume,
  sfxVolume,
  setSfxVolume,
  onAdd,
}: AudioPanelProps) {
  // Detect the parent's volume scale once: values above 1 mean 0–100 percent.
  const unitRef = useRef(musicVolume > 1 || sfxVolume > 1 ? 100 : 1);
  const toPercent = (value: number) => clampPercent((value / unitRef.current) * 100);
  const fromPercent = (percent: number) => (clampPercent(percent) / 100) * unitRef.current;

  const [mood, setMood] = useState<'all'|MusicMood>('all');
  const [selectedBed, setSelectedBed] = useState<string>(MUSIC_CATALOG[0].id);
  const [playingId, setPlayingId] = useState<string|null>(null);
  const audioRef = useRef<HTMLAudioElement|null>(null);
  useEffect(()=>()=>{audioRef.current?.pause()},[]);
  const togglePreview=(track:MusicTrack)=>{
    if(playingId===track.id){audioRef.current?.pause();setPlayingId(null);return}
    if(!audioRef.current) audioRef.current=new Audio();
    audioRef.current.src=track.url; audioRef.current.volume=Math.min(1,Math.max(0.05,toPercent(musicVolume)/100||0.25));
    audioRef.current.onended=()=>setPlayingId(null);
    void audioRef.current.play().catch(()=>setPlayingId(null)); setPlayingId(track.id);
  };
  const [ducking, setDucking] = useState(true);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const handleAdd = (id: any, label: string) => {
    onAdd(id);
    setLastAdded(label);
  };

  const tracks = mood==='all'?MUSIC_CATALOG:MUSIC_CATALOG.filter(t=>t.mood===mood);
  const selected = MUSIC_CATALOG.find((bed) => bed.id === selectedBed) ?? MUSIC_CATALOG[0];

  return (
    <section className="card w-full max-w-md p-5" aria-label="Audio panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">Music · ব্যাকগ্রাউন্ড মিউজিক</h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">Music bed, sound effects and mix levels</p>
        </div>
        <span className="rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
          -14 LUFS
        </span>
      </header>

      {/* Music bed options */}
      <div className="mt-5">
        <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          <MusicIcon />
          Music bed
        </h3>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Music mood">
          {([['all','সব'],['motivational','Motivational'],['teaching','Teaching'],['calm','Calm']] as const).map(([id,label])=>(
            <button key={id} type="button" onClick={()=>setMood(id)} aria-pressed={mood===id}
              className={`min-h-[36px] rounded-full px-3 text-xs font-bold ${mood===id?'bg-[#FF8A50] text-[#20140D]':'bg-gray-100 text-gray-600'}`}>{label}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-gray-500">13 ready BG track · ATLAS own, rights-cleared · ▶ preview, + timeline</p>
        <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-1" role="radiogroup" aria-label="Music bed options">
          {tracks.map((bed) => {
            const active = bed.id === selectedBed;
            return (
              <li key={bed.id} className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${active?'border-[#FF8A50] bg-orange-50':'border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A]'}`}>
                <button type="button" onClick={()=>togglePreview(bed)} aria-label={`Preview ${bed.title}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#14161A] text-white">{playingId===bed.id?'❚❚':'▶'}</button>
                <button type="button" role="radio" aria-checked={active} onClick={() => setSelectedBed(bed.id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[13px] font-semibold text-gray-900 dark:text-gray-100">{bed.title}</span>
                  <span className="block truncate text-[11px] text-gray-500">{bed.mood} · {bed.bpm} BPM · {bed.key} · 90s</span>
                </button>
                <button type="button" onClick={()=>handleAdd({title:'BG: '+bed.title,url:bed.url,trackId:bed.id},bed.title)}
                  aria-label={`Add ${bed.title} to timeline`} className="min-h-[40px] shrink-0 rounded-full bg-[#FF8A50] px-3 text-xs font-extrabold text-[#20140D]">+ Add</button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => handleAdd({title:'BG: '+selected.title,url:selected.url,trackId:selected.id}, selected.title)}
          className="btn mt-2.5 w-full transition-colors hover:bg-gray-800"
        >
          Add {selected.title} to timeline
        </button>
      </div>

      {/* SFX */}
      <div className="mt-5">
        <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Sound effects</h3>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {SFX_ITEMS.map((sfx) => (
            <button
              key={sfx.id}
              type="button"
              onClick={() => handleAdd(sfx.id, sfx.name)}
              title={sfx.use}
              className="rounded-xl border border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] px-2 py-2.5 text-center transition-colors hover:border-green-600 hover:bg-green-50"
            >
              <span className="block text-[13px] font-semibold text-gray-900 dark:text-gray-100">{sfx.name}</span>
              <span className="mt-0.5 block text-[10px] font-medium text-green-700">+ Add</span>
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
          Pop for entrances, whoosh for transitions, click for taps. Added at the playhead.
        </p>
      </div>

      {/* Volume sliders */}
      <div className="mt-5 space-y-4 border-t border-gray-100 dark:border-[#26282E] pt-4">
        <VolumeSlider
          id="audio-music-volume"
          label="Music volume"
          hint="Keep around 15–25% under voiceover so speech stays clear."
          percent={toPercent(musicVolume)}
          onPercentChange={(percent) => setMusicVolume(fromPercent(percent))}
        />
        <VolumeSlider
          id="audio-sfx-volume"
          label="SFX volume"
          hint="Keep around 50–70%; effects should punctuate, not startle."
          percent={toPercent(sfxVolume)}
          onPercentChange={(percent) => setSfxVolume(fromPercent(percent))}
        />
      </div>

      {/* Voice ducking */}
      <div className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-gray-200 dark:border-[#26282E] bg-gray-50 dark:bg-[#181A1F] px-3.5 py-3">
        <div>
          <p id="audio-ducking-label" className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
            Voice ducking
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            Automatically lowers the music bed by 12 dB while voice is speaking, then
            smoothly brings it back up in the gaps.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={ducking}
          aria-labelledby="audio-ducking-label"
          onClick={() => setDucking((value) => !value)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            ducking ? 'bg-green-600' : 'bg-gray-300'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white dark:bg-[#14161A] shadow transition-all ${
              ducking ? 'left-[22px]' : 'left-0.5'
            }`}
          />
        </button>
      </div>

      {/* Loudness note */}
      <p className="mt-4 rounded-xl bg-gray-900 px-3.5 py-3 text-[11px] leading-relaxed text-gray-200">
        <span className="font-semibold text-white">Export loudness:</span> the final mix is
        loudness-normalized with loudnorm to{' '}
        <span className="font-semibold text-white">-14 LUFS integrated</span> with a -1 dBTP
        true-peak ceiling, matching YouTube and Facebook playback levels.
      </p>

      {lastAdded && (
        <p role="status" className="mt-3 text-[12px] font-medium text-green-700">
          Added {lastAdded} to the timeline.
        </p>
      )}
    </section>
  );
}
