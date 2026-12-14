import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';

export default function Splash({ label }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <motion.div
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
        className="grad flex size-16 items-center justify-center rounded-3xl shadow-xl shadow-fuchsia-600/40"
      >
        <Heart className="size-8 fill-white text-white" />
      </motion.div>
      {label && <p className="text-sm text-muted">{label}</p>}
    </div>
  );
}
