import { memo } from 'react';

/** Soft animated gradient blobs. Uses radial gradients + transforms (GPU cheap, no blur filter). */
export default memo(function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ opacity: 'var(--blob-opacity)' }}>
      <div
        className="absolute -left-1/4 -top-1/4 h-[80vmax] w-[80vmax] animate-blob rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle at center, rgb(236 72 153 / 0.45), transparent 60%)' }}
      />
      <div
        className="absolute -right-1/4 top-1/4 h-[70vmax] w-[70vmax] animate-blob rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle at center, rgb(124 58 237 / 0.45), transparent 60%)', animationDelay: '-6s' }}
      />
      <div
        className="absolute -bottom-1/3 left-1/4 h-[60vmax] w-[60vmax] animate-blob rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle at center, rgb(59 130 246 / 0.28), transparent 60%)', animationDelay: '-12s' }}
      />
    </div>
  );
});
