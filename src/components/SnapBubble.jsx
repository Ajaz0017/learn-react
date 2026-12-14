import { memo } from 'react';
import { motion } from 'framer-motion';
import { BookmarkCheck, Ghost, Image as ImageIcon, Video } from 'lucide-react';
import { useUI } from '../store/ui.js';

export default memo(function SnapBubble({ m, mine }) {
  const snap = m.snap || {};
  const openSnap = useUI((s) => s.openSnap);
  const Icon = snap.kind === 'video' ? Video : ImageIcon;
  const label = snap.kind === 'video' ? 'Video snap' : 'Snap';

  if (snap.saved) {
    return (
      <button
        onClick={(e) => { e.stopPropagation(); openSnap(m); }}
        className="flex items-center gap-3 py-1 pr-2 text-left"
      >
        <div className={`flex size-10 items-center justify-center rounded-2xl ${mine ? 'bg-white/20' : 'grad text-white'}`}>
          <BookmarkCheck className="size-5" />
        </div>
        <div>
          <p className="font-semibold">Saved {label.toLowerCase()} 📌</p>
          <p className={`text-xs ${mine ? 'text-white/80' : 'text-fuchsia-400'}`}>Tap to view · stays in chat</p>
        </div>
      </button>
    );
  }

  if (mine) {
    const status = m.pending
      ? `Sending… ${Math.round((m.progress || 0) * 100)}%`
      : m.failed
        ? 'Not sent'
        : snap.openedAt
          ? snap.canOpen ? 'Opened · can replay' : 'Opened'
          : 'Delivered';
    return (
      <div className="flex items-center gap-3 py-1 pr-1">
        <div className="flex size-10 items-center justify-center rounded-2xl bg-white/20">
          <Icon className="size-5" />
        </div>
        <div>
          <p className="font-semibold">{label}</p>
          <p className="text-xs text-white/80">{status}</p>
        </div>
      </div>
    );
  }

  if (!snap.canOpen) {
    return (
      <div className="flex items-center gap-3 py-1 pr-1 text-muted">
        <div className="flex size-10 items-center justify-center rounded-2xl border border-line">
          <Ghost className="size-5" />
        </div>
        <div>
          <p className="font-semibold text-ink/70">{label}</p>
          <p className="text-xs">Opened</p>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={(e) => { e.stopPropagation(); openSnap(m); }}
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center gap-3 py-1 pr-2 text-left"
    >
      <motion.div
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 1.6, repeat: Infinity }}
        className="grad flex size-10 items-center justify-center rounded-2xl text-white shadow-lg shadow-fuchsia-500/40"
      >
        <Icon className="size-5" />
      </motion.div>
      <div>
        <p className="font-semibold">New {label.toLowerCase()} 👻</p>
        <p className="text-xs text-fuchsia-400">
          Tap to view{snap.viewSeconds ? ` · ${snap.viewSeconds}s` : ''}{snap.viewCount ? ' · replay' : ''}
        </p>
      </div>
    </button>
  );
});
