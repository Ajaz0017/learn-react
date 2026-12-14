import { useCallback, useEffect, useRef, useState } from 'react';

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
const MAX_SECONDS = 300;

function downsample(levels, n = 40) {
  if (!levels.length) return Array(n).fill(0.3);
  const size = levels.length / n;
  const out = Array.from({ length: n }, (_, i) => {
    const slice = levels.slice(Math.floor(i * size), Math.max(Math.floor((i + 1) * size), Math.floor(i * size) + 1));
    return Math.max(...slice);
  });
  const max = Math.max(...out, 0.01);
  return out.map((v) => Math.max(0.12, +(v / max).toFixed(2)));
}

/** Voice note recorder with live levels for a waveform. */
export function useRecorder() {
  const [state, setState] = useState('idle'); // idle | recording
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState([]);
  const ref = useRef({});

  const cleanup = useCallback(() => {
    const r = ref.current;
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t) => t.stop());
    r.audioCtx?.close().catch(() => {});
    ref.current = {};
    setState('idle');
    setElapsed(0);
    setLevels([]);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const mimeType = MIME_TYPES.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    audioCtx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    const all = [];
    const startedAt = Date.now();

    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      all.push(level);
      setLevels((l) => [...l.slice(-39), level]);
      const secs = (Date.now() - startedAt) / 1000;
      setElapsed(secs);
      if (secs >= MAX_SECONDS) ref.current.autoStop?.();
    }, 80);

    ref.current = { stream, recorder, chunks, audioCtx, timer, all, startedAt, mimeType: recorder.mimeType || mimeType };
    recorder.start(250);
    setState('recording');
    navigator.vibrate?.(20);
  }, []);

  /** Stop and return { file, duration, waveform } */
  const stop = useCallback(
    () =>
      new Promise((resolve) => {
        const r = ref.current;
        if (!r.recorder) return resolve(null);
        r.recorder.onstop = () => {
          const type = (r.mimeType || 'audio/webm').split(';')[0];
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          const duration = (Date.now() - r.startedAt) / 1000;
          const file = new File(r.chunks, `voice-${Date.now()}.${ext}`, { type });
          const waveform = downsample(r.all);
          cleanup();
          resolve(duration < 0.6 ? null : { file, duration, waveform });
        };
        r.recorder.stop();
      }),
    [cleanup],
  );

  const cancel = useCallback(() => {
    const r = ref.current;
    if (r.recorder && r.recorder.state !== 'inactive') {
      r.recorder.onstop = null;
      r.recorder.stop();
    }
    cleanup();
  }, [cleanup]);

  return { state, elapsed, levels, start, stop, cancel };
}
