// The walk-around video at an inspection — one continuous lap of the car.
//
// Recorded in the page from the phone's camera, at a modest bitrate, so a
// full minute is a few MB and uploads over mobile data. A phone's own camera
// app would save a 1080p clip that is ten times the size. Where a browser
// cannot record, an existing video can be chosen instead.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Video, Square, RotateCcw, Upload, Loader2, CheckCircle2, Circle } from 'lucide-react';
import { WALKAROUND } from '../lib/inspection';
import { cx } from '../lib/format';
import { Button } from './ui';

const MIME_CHOICES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
];
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const canRecord = () =>
  typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder === 'function';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Length of a chosen video file, in seconds, or null if the browser cannot tell. */
function videoSeconds(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(v.duration) ? v.duration : null);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    v.src = url;
  });
}

/**
 * @param value      the saved video ({ url, seconds }) or null
 * @param onRecorded called with { file, seconds } for the parent to upload
 * @param uploading  true while the parent uploads
 */
export default function WalkaroundVideo({ value, onRecorded, uploading = false, onClear }) {
  const previewRef = useRef(null);
  const boxRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const startedRef = useRef(0);
  const timerRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | starting | recording
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState('');
  const [noMic, setNoMic] = useState(false);

  const release = useCallback(() => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Never leave the camera on when the form closes.
  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.onstop = null;
      try {
        recorderRef.current?.stop();
      } catch {
        /* already stopped */
      }
      release();
    },
    [release]
  );

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const start = async () => {
    setProblem('');
    setNoMic(false);
    setState('starting');
    const video = { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
    } catch (err) {
      // No microphone, or it was refused: a silent video is still evidence.
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        setNoMic(true);
      } catch (err2) {
        setState('idle');
        setProblem(
          (err2 || err)?.name === 'NotAllowedError'
            ? 'Camera permission was blocked. Allow the camera for this site in the browser settings, or choose a video instead.'
            : 'The camera could not be opened on this device. Choose a video instead.'
        );
        return;
      }
    }
    streamRef.current = stream;

    const mimeType = MIME_CHOICES.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
    let recorder;
    try {
      recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 1_200_000,
        audioBitsPerSecond: 64_000,
      });
    } catch {
      release();
      setState('idle');
      setProblem('This browser cannot record video. Choose a video instead.');
      return;
    }
    const chunks = [];
    recorder.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    recorder.onstop = () => {
      const seconds = Math.round((Date.now() - startedRef.current) / 1000);
      release();
      setState('idle');
      if (seconds < WALKAROUND.minSeconds) {
        setProblem(
          `That was ${seconds} second${seconds === 1 ? '' : 's'}. Record at least ${WALKAROUND.minSeconds} seconds — one full lap of the car.`
        );
        return;
      }
      const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([new Blob(chunks, { type })], `walkaround.${ext}`, { type });
      onRecorded({ file, seconds: Math.min(seconds, WALKAROUND.maxSeconds) });
    };
    recorderRef.current = recorder;

    setState('recording');
    setElapsed(0);
    startedRef.current = Date.now();
    recorder.start(1000);
    // The <video> appears with the recording state, so attach on the next tick.
    setTimeout(() => {
      if (previewRef.current) {
        previewRef.current.srcObject = stream;
        previewRef.current.play().catch(() => {});
      }
      // Keep the picture and the Stop button on screen while walking round the car.
      boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
    timerRef.current = setInterval(() => {
      const s = (Date.now() - startedRef.current) / 1000;
      setElapsed(s);
      if (s >= WALKAROUND.maxSeconds) stop();
    }, 250);
  };

  const choose = async (file) => {
    setProblem('');
    if (!String(file.type || '').startsWith('video/')) {
      setProblem('That is not a video.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setProblem('That video is too large to upload. Record it here instead — it is saved at a smaller size.');
      return;
    }
    const seconds = await videoSeconds(file);
    if (seconds != null && seconds < WALKAROUND.minSeconds) {
      setProblem(`That video is only ${Math.round(seconds)} seconds. It needs to be one full lap of the car.`);
      return;
    }
    if (seconds != null && seconds > WALKAROUND.maxSeconds + 5) {
      setProblem(`Keep the video to ${WALKAROUND.maxSeconds} seconds.`);
      return;
    }
    onRecorded({ file, seconds: seconds == null ? null : Math.round(seconds) });
  };

  const pickInput = (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-medium text-slate-400 transition hover:text-brand-200">
      <input
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        data-testid="walkaround-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) choose(f);
        }}
      />
      <Upload size={13} /> Choose a video instead
    </label>
  );

  if (state === 'recording') {
    const left = Math.max(0, WALKAROUND.maxSeconds - elapsed);
    return (
      <div ref={boxRef} className="max-w-xl overflow-hidden rounded-xl border border-rose-400/40 bg-ink-950">
        <div className="relative aspect-video bg-black">
          <video ref={previewRef} muted playsInline className="h-full w-full object-cover" />
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-semibold text-white">
            <Circle size={9} className="animate-pulse fill-rose-500 text-rose-500" />
            {clock(elapsed)} / {clock(WALKAROUND.maxSeconds)}
          </span>
          {noMic && (
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] text-amber-200">
              No sound
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <p className="text-[12px] text-slate-400">
            {elapsed < WALKAROUND.minSeconds
              ? `Keep going — at least ${WALKAROUND.minSeconds} seconds.`
              : `Stops by itself in ${Math.ceil(left)}s.`}
          </p>
          <Button size="sm" variant="danger" icon={Square} onClick={stop} data-testid="walkaround-stop">
            Stop
          </Button>
        </div>
      </div>
    );
  }

  if (value?.url) {
    return (
      <div className="max-w-xl overflow-hidden rounded-xl border border-emerald-400/30 bg-ink-950">
        <video src={value.url} controls playsInline preload="metadata" className="aspect-video w-full bg-black" />
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-200">
            <CheckCircle2 size={14} /> Recorded{value.seconds ? ` · ${value.seconds}s` : ''}
          </p>
          <div className="flex items-center gap-3">
            {canRecord() && (
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={start} disabled={uploading}>
                Record again
              </Button>
            )}
            {onClear && !canRecord() && (
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={onClear} disabled={uploading}>
                Remove
              </Button>
            )}
          </div>
        </div>
        {problem && <p className="px-3 pb-3 text-[11.5px] text-rose-300">{problem}</p>}
      </div>
    );
  }

  return (
    <div className={cx('rounded-xl border border-dashed p-4', problem ? 'border-rose-400/40' : 'border-white/15')}>
      {uploading ? (
        <p className="flex items-center gap-2 text-[12.5px] text-slate-300">
          <Loader2 size={14} className="animate-spin" /> Uploading the video…
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {canRecord() && (
            <Button icon={Video} onClick={start} loading={state === 'starting'} disabled={state === 'starting'} data-testid="walkaround-record">
              Record walk-around
            </Button>
          )}
          {pickInput}
        </div>
      )}
      {problem && <p className="mt-2 text-[11.5px] text-rose-300">{problem}</p>}
    </div>
  );
}
