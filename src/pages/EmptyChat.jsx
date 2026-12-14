import { motion } from 'framer-motion';
import { MessageCircleHeart } from 'lucide-react';

export default function EmptyChat() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <motion.div
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        className="grad mb-5 flex size-20 items-center justify-center rounded-[1.75rem] shadow-2xl shadow-fuchsia-600/30"
      >
        <MessageCircleHeart className="size-10 text-white" />
      </motion.div>
      <h2 className="text-2xl font-bold">Pick a chat</h2>
      <p className="mt-2 max-w-xs text-sm text-muted">Messages, photos, voice notes and snaps. Only the two of you can see them.</p>
    </div>
  );
}
