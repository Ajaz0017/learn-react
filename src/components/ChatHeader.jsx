import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ChevronLeft } from 'lucide-react';
import { useChat } from '../store/chat.js';
import { lastSeenLabel } from '../lib/format.js';
import Avatar from './Avatar.jsx';

export default function ChatHeader({ conv }) {
  const other = conv?.members[0];
  const online = useChat((s) => Boolean(other && s.online[other.id]));
  const typing = useChat((s) => Boolean(conv && s.typing[conv.id]));
  const status = typing ? 'typing…' : online ? 'online' : lastSeenLabel(other?.lastSeen);

  return (
    <header className="glass glass-strong z-20 flex items-center gap-2 border-x-0 border-t-0 px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-4">
      <Link to="/" className="icon-btn md:hidden" aria-label="Back">
        <ChevronLeft className="size-6" />
      </Link>
      <Avatar user={other} size={42} online={online} />
      <div className="min-w-0 flex-1 pl-1">
        <p className="truncate font-bold leading-tight">{other?.displayName || '…'}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={status}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className={`truncate text-xs ${typing || online ? 'font-medium text-fuchsia-400' : 'text-muted'}`}
          >
            {status}
          </motion.p>
        </AnimatePresence>
      </div>
      {conv && (
        <Link
          to={`/snap/${conv.id}`}
          className="grad flex size-10 items-center justify-center rounded-full text-white shadow-lg shadow-fuchsia-600/30 transition active:scale-90"
          aria-label="Send a snap"
        >
          <Camera className="size-5" />
        </Link>
      )}
    </header>
  );
}
