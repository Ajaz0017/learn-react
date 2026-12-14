import { AnimatePresence, motion } from 'framer-motion';

/** Bottom sheet on mobile, centered card on desktop. Drag down to close. */
export default function Sheet({ open, onClose, children, className = '' }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" initial="hidden" animate="show" exit="hidden">
          <motion.div
            variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            variants={{ hidden: { y: '100%', opacity: 0.5 }, show: { y: 0, opacity: 1 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => (info.offset.y > 100 || info.velocity.y > 500) && onClose()}
            className={`glass glass-strong relative w-full max-w-md rounded-t-[2rem] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[2rem] ${className}`}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink/20 md:hidden" />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
