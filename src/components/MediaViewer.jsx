import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { useUI } from '../store/ui.js';

export default function MediaViewer() {
  const viewer = useUI((s) => s.viewer);
  const close = useUI((s) => s.closeViewer);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    setZoom(false);
    if (!viewer) return;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewer, close]);

  return (
    <AnimatePresence>
      {viewer && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !zoom && close()}
        >
          <div className="absolute inset-x-0 top-0 z-10 flex justify-end gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            {viewer.download && (
              <a href={viewer.download} onClick={(e) => e.stopPropagation()} className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md" aria-label="Download">
                <Download className="size-5" />
              </a>
            )}
            <button onClick={close} className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>

          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            drag={zoom ? true : 'y'}
            dragConstraints={zoom ? { left: -400, right: 400, top: -400, bottom: 400 } : { top: 0, bottom: 0 }}
            dragElastic={zoom ? 0.2 : 0.7}
            onDragEnd={(_, info) => !zoom && Math.abs(info.offset.y) > 120 && close()}
            className="flex max-h-full max-w-full items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {viewer.kind === 'image' ? (
              <motion.img
                src={viewer.src}
                alt=""
                draggable={false}
                animate={{ scale: zoom ? 2.2 : 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                onDoubleClick={() => setZoom(!zoom)}
                className="max-h-[100dvh] max-w-[100vw] select-none object-contain"
              />
            ) : (
              <video controls autoPlay playsInline poster={viewer.poster} className="max-h-[100dvh] max-w-[100vw] bg-black">
                <source src={viewer.src} type={viewer.fallback ? 'video/mp4' : undefined} />
                {viewer.fallback && <source src={viewer.fallback} />}
              </video>
            )}
          </motion.div>
          {viewer.kind === 'image' && (
            <p className="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] text-xs text-white/50">
              Double-tap to zoom · swipe down to close
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
