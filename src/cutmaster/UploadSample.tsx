import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent } from 'react';

export interface UploadSampleProps {
  onVideo?: (u: string) => void;
  onAdd?: (t: string) => void;
}

interface FileInfo {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
  duration?: number;
  width?: number;
  height?: number;
  source: 'upload' | 'sample';
}

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB guard; browser memory is the real limit.

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i];
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
}

function formatDuration(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return 'Reading...';
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

export default function UploadSample({ onVideo, onAdd }: UploadSampleProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urlRef = useRef<string>('');
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState<FileInfo | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [generating, setGenerating] = useState(false);

  const publish = useCallback(
    (nextUrl: string, nextInfo: FileInfo, addTitle?: string) => {
      if (urlRef.current && urlRef.current !== nextUrl) URL.revokeObjectURL(urlRef.current);
      urlRef.current = nextUrl;
      setUrl(nextUrl);
      setInfo(nextInfo);
      setError('');
      onVideo?.(nextUrl);
      if (addTitle) onAdd?.(addTitle);
    },
    [onAdd, onVideo],
  );

  const acceptFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      const looksVideo =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name);
      if (!looksVideo) {
        setError(`"${file.name}" is not a video file. Drop an MP4, WebM or MOV file.`);
        return;
      }
      if (file.size === 0) {
        setError(`"${file.name}" is empty (0 B). Choose another file.`);
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" is ${formatBytes(file.size)} - over the 2 GB in-browser limit.`);
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      setNote('');
      publish(
        objectUrl,
        {
          name: file.name,
          size: file.size,
          type: file.type || 'video (unknown codec)',
          lastModified: file.lastModified,
          source: 'upload',
        },
        file.name.replace(/\.[^.]+$/, '') || 'Uploaded video',
      );
    },
    [publish],
  );

  // Probe duration / resolution from the object URL itself.
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onloadedmetadata = () => {
      if (cancelled) return;
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              duration: Number.isFinite(probe.duration) ? probe.duration : prev.duration,
              width: probe.videoWidth || prev.width,
              height: probe.videoHeight || prev.height,
            }
          : prev,
      );
    };
    probe.src = url;
    return () => {
      cancelled = true;
      probe.removeAttribute('src');
      probe.load();
    };
  }, [url]);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0]);
    e.target.value = ''; // allow re-picking the same file
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  const clear = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = '';
    setUrl('');
    setInfo(null);
    setError('');
    setNote('');
    onVideo?.('');
  };

  /**
   * Sample: render a 3s animated canvas (540x960, 9:16) and record it with
   * MediaRecorder into a real WebM blob, so the editor gets a genuine
   * playable object URL. If recording is unavailable, fall back to a
   * sample note sent through onAdd.
   */
  const makeSample = async () => {
    if (generating) return;
    const sampleNote = 'Sample note: drop your speaker video here, then add subtitles and stock.';
    const canvas = document.createElement('canvas');
    canvas.width = 540;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    const canRecord =
      typeof MediaRecorder !== 'undefined' &&
      typeof canvas.captureStream === 'function' &&
      !!ctx;

    if (!canRecord || !ctx) {
      setNote(`${sampleNote} (Sample video recording is not supported in this browser.)`);
      onAdd?.(sampleNote);
      return;
    }

    setGenerating(true);
    setError('');
    try {
      const stream = canvas.captureStream(30);
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      const draw = (t: number) => {
        const p = Math.min(1, t / 3000);
        const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, '#171a21');
        grad.addColorStop(1, '#232936');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Moving accent bar + ring, so cuts/zooms are visible on the sample.
        ctx.fillStyle = '#f05623';
        ctx.fillRect(0, canvas.height * (0.15 + 0.7 * p), canvas.width, 6);
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height * 0.42, 70 + 26 * Math.sin(p * Math.PI * 2), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '700 44px system-ui, sans-serif';
        ctx.fillText('ATLAS Sample', canvas.width / 2, canvas.height * 0.62);
        ctx.font = '400 25px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('Generated canvas video', canvas.width / 2, canvas.height * 0.62 + 42);
        ctx.font = '600 30px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${(t / 1000).toFixed(1)}s`, canvas.width / 2, canvas.height * 0.62 + 96);
      };

      draw(0);
      recorder.start(200);
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const elapsed = now - start;
          draw(elapsed);
          if (elapsed < 3000) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      recorder.stop();
      await stopped;
      stream.getTracks().forEach((track) => track.stop());

      const blob = new Blob(chunks, { type: mime ?? 'video/webm' });
      if (blob.size === 0) throw new Error('empty recording');
      const objectUrl = URL.createObjectURL(blob);
      setNote(sampleNote);
      publish(
        objectUrl,
        {
          name: 'atlas-sample.webm',
          size: blob.size,
          type: blob.type,
          duration: 3,
          width: canvas.width,
          height: canvas.height,
          source: 'sample',
        },
        'ATLAS Sample',
      );
    } catch {
      setNote(`${sampleNote} (Sample generation failed in this browser - upload a video instead.)`);
      onAdd?.(sampleNote);
    } finally {
      setGenerating(false);
    }
  };

  const rows: Array<[string, string]> = info
    ? [
        ['Name', info.name],
        ['Size', formatBytes(info.size)],
        ['Type', info.type],
        ['Duration', formatDuration(info.duration)],
        [
          'Resolution',
          info.width && info.height ? `${info.width} x ${info.height}` : 'Reading...',
        ],
        ['Source', info.source === 'sample' ? 'Generated sample' : 'Uploaded file'],
        ...(info.lastModified
          ? ([['Modified', new Date(info.lastModified).toLocaleString()]] as Array<
              [string, string]
            >)
          : []),
      ]
    : [];

  return (
    <section
      aria-label="Upload or sample video"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        background: '#171a21',
        color: '#f2f4f8',
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Drop a video file here, or press Enter to browse"
        onClick={() => inputRef.current?.click()}
        onKeyDown={onKeyDown}
        onDrop={onDrop}
        onDragEnter={onDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={onDragLeave}
        style={{
          border: `2px dashed ${dragging ? '#f05623' : 'rgba(255,255,255,0.28)'}`,
          background: dragging ? 'rgba(240,86,35,0.12)' : 'rgba(255,255,255,0.03)',
          borderRadius: 14,
          padding: '28px 18px',
          textAlign: 'center',
          cursor: 'pointer',
          outline: 'none',
          transition: 'border-color 120ms ease, background 120ms ease',
        }}
      >
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke={dragging ? '#f05623' : 'rgba(255,255,255,0.8)'}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ display: 'block', margin: '0 auto 10px' }}
        >
          <path d="M12 16V4" />
          <path d="m6 10 6-6 6 6" />
          <path d="M4 20h16" />
        </svg>
        <div style={{ fontSize: 16, fontWeight: 700 }}>
          {dragging ? 'Release to load the video' : 'Drag and drop your video'}
        </div>
        <div style={{ marginTop: 6, fontSize: 13, color: 'rgba(255,255,255,0.65)' }}>
          or click to browse - MP4, WebM, MOV. The file stays in your browser (object URL,
          nothing is uploaded).
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mkv,.avi"
          onChange={onPick}
          style={{ display: 'none' }}
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          onClick={() => void makeSample()}
          disabled={generating}
          style={{
            flex: '1 1 180px',
            padding: '10px 14px',
            borderRadius: 10,
            border: '1px solid rgba(255,255,255,0.18)',
            background: generating ? 'rgba(255,255,255,0.08)' : '#f05623',
            color: '#ffffff',
            fontSize: 14,
            fontWeight: 700,
            cursor: generating ? 'wait' : 'pointer',
          }}
        >
          {generating ? 'Generating sample...' : 'Use generated sample video'}
        </button>
        {info && (
          <>
            <button
              type="button"
              onClick={() => onAdd?.(info.name.replace(/\.[^.]+$/, '') || 'Video clip')}
              style={{
                flex: '1 1 140px',
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(255,255,255,0.08)',
                color: '#f2f4f8',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Add to timeline
            </button>
            <button
              type="button"
              onClick={clear}
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'transparent',
                color: 'rgba(255,255,255,0.8)',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Clear
            </button>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(220,53,69,0.16)',
            border: '1px solid rgba(220,53,69,0.45)',
            fontSize: 13,
            lineHeight: 1.45,
          }}
        >
          {error}
        </div>
      )}

      {note && !error && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: 13,
            lineHeight: 1.45,
            color: 'rgba(255,255,255,0.85)',
          }}
        >
          {note}
        </div>
      )}

      {url && info && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            alignItems: 'flex-start',
            padding: 12,
            borderRadius: 12,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          <video
            key={url}
            src={url}
            controls
            playsInline
            preload="metadata"
            style={{
              width: 150,
              maxWidth: '100%',
              aspectRatio: info.width && info.height ? `${info.width} / ${info.height}` : '9 / 16',
              objectFit: 'contain',
              borderRadius: 10,
              background: '#000000',
              flex: '0 0 auto',
            }}
          />
          <dl
            style={{
              margin: 0,
              flex: '1 1 220px',
              minWidth: 0,
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              columnGap: 14,
              rowGap: 6,
              fontSize: 13,
            }}
          >
            {rows.map(([label, value]) => (
              <div key={label} style={{ display: 'contents' }}>
                <dt style={{ color: 'rgba(255,255,255,0.55)', fontWeight: 600 }}>{label}</dt>
                <dd
                  style={{
                    margin: 0,
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                    color: '#f2f4f8',
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
