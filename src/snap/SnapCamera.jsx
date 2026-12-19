import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Infinity as InfinityIcon, Loader2, Repeat, Send, SwitchCamera, X } from 'lucide-react';
import { FILTERS, applyTone, drawLens } from './filters.js';
import { getLandmarker } from './landmarker.js';
import { applyBeauty } from './beauty.js';
import { sendSnap } from '../lib/send.js';
import { useChat } from '../store/chat.js';
import { toast } from '../store/ui.js';

const MAX_VIDEO_SECONDS = 10;
const HOLD_MS = 280;
const TIMERS = [3, 5, 10, null];
const VIDEO_TYPES = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export default function SnapCamera() {
  const { convId: rawId } = useParams();
  const convId = Number(rawId);
  const navigate = useNavigate();
  const partner = useChat((s) => s.conversations.find((c) => c.id === convId)?.members[0]);

  const boxRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const filterRef = useRef(FILTERS[0]);
  const frozenRef = useRef(false);
  const recRef = useRef(null);
  const holdRef = useRef(null);
  const swipeRef = useRef(null);

  const [facing, setFacing] = useState('user');
  const [filterIdx, setFilterIdx] = useState(0);
  const [lensState, setLensState] = useState('loading');
  const [camError, setCamError] = useState('');
  const [camReady, setCamReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recProgress, setRecProgress] = useState(0);
  const [shot, setShot] = useState(null); // { kind, blob, url }
  const [flash, setFlash] = useState(false);

  const filter = FILTERS[filterIdx];
  filterRef.current = filter;
  frozenRef.current = Boolean(shot);

  const goBack = useCallback(() => navigate(`/c/${convId}`, { replace: true }), [navigate, convId]);

  // ---- camera ----
  useEffect(() => {
    let cancelled = false;
    setCamReady(false);
    (async () => {
      const video = { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        } catch (err) {
          if (!cancelled) setCamError(err?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in your browser settings.' : 'Could not open the camera.');
          return;
        }
      }
      if (cancelled) return stream.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      const v = videoRef.current;
      v.srcObject = stream;
      await v.play().catch(() => {});
      setCamReady(true);
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  // ---- face landmarker (loaded once, cached) ----
  useEffect(() => {
    getLandmarker()
      .then((lm) => {
        landmarkerRef.current = lm;
        setLensState('ready');
      })
      .catch((err) => {
        console.error(err);
        setLensState('error');
      });
  }, []);

  // ---- render loop ----
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    let raf;
    let lastTs = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const v = videoRef.current;
      const box = boxRef.current;
      if (frozenRef.current || !v || v.readyState < 2 || !box) return;
      const W = v.videoWidth, H = v.videoHeight;
      // Crop the camera frame to the on-screen box so the snap looks exactly like the preview.
      const ar = box.clientWidth / box.clientHeight;
      let sw = W, sh = W / ar;
      if (sh > H) { sh = H; sw = H * ar; }
      sw = Math.round(sw); sh = Math.round(sh);
      const sx = (W - sw) / 2, sy = (H - sh) / 2;
      if (canvas.width !== sw || canvas.height !== sh) {
        canvas.width = sw;
        canvas.height = sh;
      }
      const f = filterRef.current;
      ctx.save();
      if (facing === 'user') {
        ctx.translate(sw, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, sw, sh);
      if (f.beauty) applyBeauty(ctx, f.beauty);
      if (f.face && landmarkerRef.current) {
        const ts = Math.max(performance.now(), lastTs + 1);
        lastTs = ts;
        try {
          const res = landmarkerRef.current.detectForVideo(v, ts);
          ctx.translate(-sx, -sy);
          drawLens(ctx, f.id, res.faceLandmarks, W, H, t);
        } catch { /* skip frame */ }
      }
      ctx.restore();
      applyTone(ctx, f.tone, sw, sh);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [facing]);

  // ---- capture ----
  function takePhoto() {
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    navigator.vibrate?.(10);
    canvasRef.current.toBlob(
      (blob) => blob && setShot({ kind: 'image', blob, url: URL.createObjectURL(blob) }),
      'image/jpeg',
      0.9,
    );
    frozenRef.current = true;
  }

  function startRecording() {
    const canvas = canvasRef.current;
    if (!canvas.captureStream || !window.MediaRecorder) return toast('Video snaps are not supported in this browser', 'error');
    const stream = canvas.captureStream(30);
    streamRef.current?.getAudioTracks().forEach((t) => stream.addTrack(t));
    const mimeType = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), videoBitsPerSecond: 2_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
      const blob = new Blob(chunks, { type });
      frozenRef.current = true;
      setShot({ kind: 'video', blob, url: URL.createObjectURL(blob) });
    };
    const started = performance.now();
    const tick = () => {
      const p = (performance.now() - started) / (MAX_VIDEO_SECONDS * 1000);
      setRecProgress(Math.min(1, p));
      if (p >= 1) stopRecording();
      else if (recRef.current) recRef.current.raf = requestAnimationFrame(tick);
    };
    recRef.current = { recorder, raf: requestAnimationFrame(tick) };
    recorder.start(200);
    setRecording(true);
    navigator.vibrate?.(20);
  }

  function stopRecording() {
    const r = recRef.current;
    if (!r) return;
    cancelAnimationFrame(r.raf);
    recRef.current = null;
    if (r.recorder.state !== 'inactive') r.recorder.stop();
    setRecording(false);
    setRecProgress(0);
  }

  function onShutterDown(e) {
    e.preventDefault();
    if (!camReady || shot) return;
    holdRef.current = setTimeout(() => {
      holdRef.current = null;
      startRecording();
    }, HOLD_MS);
  }
  function onShutterUp() {
    if (holdRef.current) {
      clearTimeout(holdRef.current);
      holdRef.current = null;
      takePhoto();
    } else if (recRef.current) stopRecording();
  }

  useEffect(() => () => {
    clearTimeout(holdRef.current);
    if (recRef.current) {
      cancelAnimationFrame(recRef.current.raf);
      recRef.current.recorder.onstop = null;
      if (recRef.current.recorder.state !== 'inactive') recRef.current.recorder.stop();
    }
  }, []);

  function retake() {
    if (shot) URL.revokeObjectURL(shot.url);
    setShot(null);
    frozenRef.current = false;
  }

  const pickFilter = (i) => setFilterIdx(Math.max(0, Math.min(FILTERS.length - 1, i)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
      <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-black md:h-[min(94dvh,900px)] md:w-auto md:aspect-[9/16] md:rounded-[2rem] md:shadow-2xl md:shadow-fuchsia-900/30">
        <video ref={videoRef} playsInline muted autoPlay className="pointer-events-none absolute size-px opacity-0" />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 size-full object-cover"
          onPointerDown={(e) => (swipeRef.current = e.clientX)}
          onPointerUp={(e) => {
            if (swipeRef.current == null) return;
            const dx = e.clientX - swipeRef.current;
            swipeRef.current = null;
            if (Math.abs(dx) > 50) pickFilter(filterIdx + (dx < 0 ? 1 : -1));
          }}
        />

        {!camReady && !camError && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-8 animate-spin text-white/70" />
          </div>
        )}
        {camError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center text-white">
            <p className="text-5xl">📷</p>
            <p>{camError}</p>
            <button onClick={goBack} className="btn-primary">Back to chat</button>
          </div>
        )}

        <AnimatePresence>{flash && <motion.div className="absolute inset-0 bg-white" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} />}</AnimatePresence>

        {/* top bar */}
        {!shot && (
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button onClick={goBack} className="flex size-11 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md" aria-label="Close">
              <X className="size-6" />
            </button>
            {lensState === 'loading' && filter.face && (
              <span className="flex items-center gap-2 rounded-full bg-black/40 px-3 py-1.5 text-xs text-white backdrop-blur-md">
                <Loader2 className="size-3.5 animate-spin" /> Loading face filters…
              </span>
            )}
            {lensState === 'error' && filter.face && (
              <span className="rounded-full bg-black/40 px-3 py-1.5 text-xs text-rose-300 backdrop-blur-md">Face filters unavailable</span>
            )}
            <button onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')} className="flex size-11 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md" aria-label="Flip camera">
              <SwitchCamera className="size-5" />
            </button>
          </div>
        )}

        {/* filter name */}
        <AnimatePresence mode="wait">
          {!shot && (
            <motion.p
              key={filter.id}
              initial={{ opacity: 0, y: 10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              className="pointer-events-none absolute inset-x-0 bottom-52 text-center text-lg font-bold text-white drop-shadow-lg"
            >
              {filter.name}
            </motion.p>
          )}
        </AnimatePresence>

        {/* bottom controls */}
        {!shot && camReady && (
          <div className="absolute inset-x-0 bottom-0 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%-1.75rem)] pb-5">
              {FILTERS.map((f, i) => (
                <motion.button
                  key={f.id}
                  onClick={() => pickFilter(i)}
                  animate={{ scale: i === filterIdx ? 1.15 : 0.9, opacity: i === filterIdx ? 1 : 0.75 }}
                  className={`flex size-14 shrink-0 snap-center items-center justify-center rounded-full text-2xl backdrop-blur-md ${
                    i === filterIdx ? 'bg-white/30 ring-2 ring-white' : 'bg-black/30'
                  }`}
                  aria-label={f.name}
                >
                  {f.icon}
                </motion.button>
              ))}
            </div>
            <div className="flex items-center justify-center">
              <button
                onPointerDown={onShutterDown}
                onPointerUp={onShutterUp}
                onPointerLeave={() => recording && stopRecording()}
                onContextMenu={(e) => e.preventDefault()}
                className="relative flex size-20 touch-none select-none items-center justify-center"
                aria-label="Tap for photo, hold for video"
              >
                <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="36" fill="none" stroke="white" strokeWidth="5" opacity={recording ? 0.35 : 1} />
                  {recording && (
                    <circle cx="40" cy="40" r="36" fill="none" stroke="#f43f5e" strokeWidth="5" strokeLinecap="round" strokeDasharray={226.2} strokeDashoffset={226.2 * (1 - recProgress)} />
                  )}
                </svg>
                <motion.span animate={{ scale: recording ? 0.55 : 1, borderRadius: recording ? '30%' : '50%' }} className={`block size-16 ${recording ? 'bg-rose-500' : 'bg-white/90'}`} />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-white/70">Tap for photo · hold for video · swipe for filters</p>
          </div>
        )}

        <AnimatePresence>{shot && <SnapPreview shot={shot} partner={partner} onRetake={retake} onSend={(opts) => { sendSnap(convId, shot.blob, { kind: shot.kind, ...opts }); goBack(); }} />}</AnimatePresence>
      </div>
    </div>
  );
}

function SnapPreview({ shot, partner, onRetake, onSend }) {
  const [caption, setCaption] = useState('');
  const [timer, setTimer] = useState(5);
  const [replay, setReplay] = useState(false);
  const ext = shot.kind === 'video' ? (shot.blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg';

  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {shot.kind === 'video' ? (
        <video src={shot.url} autoPlay loop playsInline className="absolute inset-0 size-full object-cover" />
      ) : (
        <img src={shot.url} alt="" className="absolute inset-0 size-full object-cover" />
      )}

      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onRetake} className="flex size-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md" aria-label="Retake">
          <X className="size-6" />
        </button>
        <a href={shot.url} download={`snap-${Date.now()}.${ext}`} className="flex size-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md" aria-label="Save">
          <Download className="size-5" />
        </a>
      </div>

      <input
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        maxLength={120}
        placeholder="Add a caption…"
        className="absolute inset-x-0 top-1/2 w-full bg-black/40 px-4 py-2.5 text-center text-lg font-semibold text-white outline-none backdrop-blur-sm placeholder:text-white/60"
      />

      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="absolute inset-x-0 bottom-0 space-y-3 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-center gap-2">
          {shot.kind === 'image' &&
            TIMERS.map((t) => (
              <button
                key={String(t)}
                onClick={() => setTimer(t)}
                className={`flex h-9 min-w-12 items-center justify-center rounded-full px-3 text-sm font-semibold backdrop-blur-md transition ${
                  timer === t ? 'bg-white text-black' : 'bg-black/35 text-white'
                }`}
              >
                {t ? `${t}s` : <InfinityIcon className="size-4" />}
              </button>
            ))}
          <button
            onClick={() => setReplay(!replay)}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold backdrop-blur-md transition ${replay ? 'bg-white text-black' : 'bg-black/35 text-white'}`}
          >
            <Repeat className="size-4" /> Replay
          </button>
        </div>
        <button
          onClick={() => onSend({ caption: caption.trim(), viewSeconds: shot.kind === 'image' ? timer : null, allowReplay: replay })}
          className="btn-primary w-full rounded-full py-4 text-base"
        >
          Send to {partner?.displayName || 'chat'} <Send className="size-5" />
        </button>
      </motion.div>
    </motion.div>
  );
}
