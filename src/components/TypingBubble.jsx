import { motion } from 'framer-motion';

export default function TypingBubble() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}
      style={{ transformOrigin: 'bottom left' }}
      className="mt-2.5 flex"
    >
      <div className="flex items-center gap-1 rounded-[22px] rounded-bl-[6px] border border-line bg-bubble-in px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="block size-2 rounded-full bg-fuchsia-400"
            animate={{ y: [0, -5, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </motion.div>
  );
}
