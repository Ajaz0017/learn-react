import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, BookmarkCheck, Download, Loader2 } from 'lucide-react';
import { useUI, toast } from '../store/ui.js';
import { useChat } from '../store/chat.js';
import { post } from '../lib/api.js';

export default function SnapViewer() {
  const message = useUI((s) => s.snapViewer);
  const closeSnap = useUI((s) => s.closeSnap);
  const [snap, setSnap] = useState(null); // { url, kind, viewSeconds, caption }
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef(null);
  const closedRef = useRef(false);
  const requests = useRef(new Map()); // dedupe (React StrictMode runs effects twice in dev)

  // Open: count the view on the server and get a one-time URL.
  useEffect(() => {
    if (!message) return;
    closedRef.current = false;
    setSnap(null);
    setReady(false);
    setProgress(0);
    let cancelled = false;
    let req = requests.current.get(message.id);
    if (!req) {
      req = post(`/snaps/${message.id}/open`);
      requests.current.set(message.id, req);
    }
    req
      .then((data) => {
        if (cancelled) return;
        useChat.getState().update(data.message);
        setSnap(data);
      })
      .catch((err) => {
        if (cancelled) return;
        toast(err.message, 'error');
        closeSnap();
      });
    return () => { cancelled = true; };
  }, [message, closeSnap]);

  function close() {
    if (closedRef.current) return;
    closedRef.current = true;
    if (message) requests.current.delete(message.id);
    if (message) post(`/snaps/${message.id}/done`).catch(() => {});
    closeSnap();
  }

  async function saveInChat(e) {
    e.stopPropagation();
    if (!message || saving || snap?.saved) return;
    setSaving(true);
    try {
      const { message: updated } = await post(`/snaps/${message.id}/save`);
      useChat.getState().update(updated);
      setSnap((s) => ({ ...s, saved: true, viewSeconds: null }));
      setProgress(0);
      toast('Saved in chat 📌');
      navigator.vibrate?.(15);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  // Image timer (stops once the snap is saved).
  useEffect(() => {
    if (!ready || !snap || snap.kind === 'video' || !snap.viewSeconds || snap.saved) return;
    const start = performance.now();
    const total = snap.viewSeconds * 1000;
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / total);
      setProgress(p);
      if (p >= 1) close();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, snap]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          className="fixed inset-0 z-[70] flex select-none items-center justify-center bg-black"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          onClick={close}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 h-1 overflow-hidden rounded-full bg-white/25">
            <div className="h-full bg-white" style={{ width: `${progress * 100}%` }} />
          </div>
          {(!snap || !ready) && <Loader2 className="absolute size-8 animate-spin text-white/70" />}
          {snap?.kind === 'video' ? (
            <video
              ref={videoRef}
              src={snap.url}
              autoPlay
              playsInline
              onCanPlay={() => setReady(true)}
              onTimeUpdate={(e) => e.currentTarget.duration && setProgress(e.currentTarget.currentTime / e.currentTarget.duration)}
              onEnded={close}
              className={`h-full w-full object-contain transition-opacity ${ready ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : snap ? (
            <img
              src={snap.url}
              alt=""
              draggable={false}
              onLoad={() => setReady(true)}
              className={`h-full w-full object-contain transition-opacity ${ready ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : null}
          {snap?.caption && ready && (
            <p className="absolute inset-x-0 top-1/2 mx-auto w-full bg-black/45 px-4 py-2 text-center text-lg font-semibold text-white backdrop-blur-sm">
              {snap.caption}
            </p>
          )}
          {snap && ready && (
            <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
              <div className="flex gap-2">
                <motion.button
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={saveInChat}
                  disabled={saving}
                  className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold backdrop-blur-md ${snap.saved ? 'bg-white text-black' : 'bg-white/15 text-white'}`}
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : snap.saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                  {snap.saved ? 'Saved in chat' : 'Save in chat'}
                </motion.button>
                {snap.saved && (
                  <a
                    href={snap.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex size-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md"
                    aria-label="Download"
                  >
                    <Download className="size-4" />
                  </a>
                )}
              </div>
              <p className="text-xs text-white/60">
                {snap.saved ? 'Saved snaps stay in the chat · tap to close' : snap.viewSeconds || snap.kind === 'video' ? 'Tap to close' : 'Tap to close · it disappears after this'}
              </p>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
