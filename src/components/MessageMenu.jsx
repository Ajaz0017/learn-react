import { motion } from 'framer-motion';
import { Bookmark, BookmarkX, Copy, Download, Reply, Trash2 } from 'lucide-react';
import Sheet from './Sheet.jsx';
import { downloadUrl } from '../lib/media.js';
import { toast } from '../store/ui.js';

const QUICK = ['❤️', '😂', '😍', '😮', '😢', '🔥', '👍', '🥺'];

export default function MessageMenu({ message, meId, onClose, onReply, onReact, onUnsend, onSaveSnap }) {
  const m = message;
  const mine = m?.senderId === meId;
  const myEmoji = m?.reactions?.find((r) => r.userId === meId)?.emoji;

  const actions = m
    ? [
        { icon: Reply, label: 'Reply', run: () => onReply(m) },
        m.type === 'text' && {
          icon: Copy,
          label: 'Copy text',
          run: () => navigator.clipboard?.writeText(m.body || '').then(() => toast('Copied')),
        },
        m.media?.url && { icon: Download, label: 'Save to device', run: () => window.open(downloadUrl(m.media), '_blank') },
        m.type === 'snap' && !m.snap?.saved && (m.snap?.canOpen || (mine && !m.snap?.openedAt)) && {
          icon: Bookmark,
          label: 'Save in chat',
          run: () => onSaveSnap(m, true),
        },
        m.type === 'snap' && m.snap?.saved && (m.snap.savedBy === meId || mine) && {
          icon: BookmarkX,
          label: 'Unsave (snap will disappear)',
          danger: true,
          run: () => onSaveSnap(m, false),
        },
        mine && { icon: Trash2, label: 'Unsend for everyone', danger: true, run: () => onUnsend(m) },
      ].filter(Boolean)
    : [];

  return (
    <Sheet open={Boolean(m)} onClose={onClose}>
      <div className="mb-3 flex justify-between gap-1 rounded-full bg-glass p-1.5">
        {QUICK.map((e, i) => (
          <motion.button
            key={e}
            initial={{ scale: 0, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 20, delay: i * 0.025 }}
            whileTap={{ scale: 1.5 }}
            onClick={() => { onReact(m, e); onClose(); }}
            className={`flex size-10 items-center justify-center rounded-full text-2xl transition hover:scale-125 ${myEmoji === e ? 'bg-fuchsia-500/25' : ''}`}
          >
            {e}
          </motion.button>
        ))}
      </div>
      <div className="overflow-hidden rounded-3xl bg-glass">
        {actions.map(({ icon: Icon, label, run, danger }) => (
          <button
            key={label}
            onClick={() => { run(); onClose(); }}
            className={`flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left font-medium transition last:border-0 hover:bg-glass active:bg-glass ${danger ? 'text-rose-400' : ''}`}
          >
            <Icon className="size-5" />
            {label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
