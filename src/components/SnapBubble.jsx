import { memo } from 'react';
import { motion } from 'framer-motion';
import { useUI } from '../store/ui.js';
import { retrySend } from '../lib/send.js';

// Snapchat-style status rows: a small coloured glyph + bold label + muted status.
// Photo snaps are red, video snaps are purple. Filled glyph = new / delivered, outline = opened.
const COLORS = { image: '#f23c57', video: '#a05dcd' };

function Glyph({ shape, filled, color, pulse }) {
  const common = { fill: filled ? color : 'none', stroke: color, strokeWidth: 2.2, strokeLinejoin: 'round' };
  const svg = (
    <svg viewBox="0 0 20 20" className="size-[18px] shrink-0">
      {shape === 'arrow' ? <path d="M4 3.5 17 10 4 16.5l2.6-6.5z" {...common} /> : <rect x="3.5" y="3.5" width="13" height="13" rx="2.5" {...common} />}
    </svg>
  );
  if (!pulse) return svg;
  return (
    <motion.span animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 1.4, repeat: Infinity }} className="flex">
      {svg}
    </motion.span>
  );
}

function Row({ glyph, title, status, titleColor, statusClass = 'text-muted', onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      onPointerDown={onClick ? (e) => e.stopPropagation() : undefined}
      className="flex min-w-[170px] items-center gap-3 py-0.5 pr-1 text-left"
    >
      {glyph}
      <div className="leading-tight">
        <p className="text-[15px] font-bold" style={{ color: titleColor }}>{title}</p>
        <p className={`mt-0.5 text-[12px] font-medium ${statusClass}`}>{status}</p>
      </div>
    </Tag>
  );
}

export default memo(function SnapBubble({ m, mine }) {
  const snap = m.snap || {};
  const openSnap = useUI((s) => s.openSnap);
  const isVideo = snap.kind === 'video';
  const color = COLORS[isVideo ? 'video' : 'image'];
  const label = isVideo ? 'Video Snap' : 'Snap';
  const open = (e) => { e.stopPropagation(); openSnap(m); };

  if (snap.saved) {
    return (
      <Row
        onClick={open}
        glyph={<Glyph shape={mine ? 'arrow' : 'square'} filled color={color} />}
        title={`Saved ${label}`}
        titleColor={color}
        status="Saved in chat · tap to view"
      />
    );
  }

  if (mine) {
    if (m.failed) {
      return (
        <Row
          onClick={(e) => { e.stopPropagation(); retrySend(m.clientId); }}
          glyph={<Glyph shape="arrow" color="#9ca3af" />}
          title="Failed to send"
          titleColor="#f43f5e"
          status="Tap to retry"
          statusClass="text-rose-400"
        />
      );
    }
    if (m.pending) {
      return (
        <Row
          glyph={<Glyph shape="arrow" color="#9ca3af" pulse />}
          title="Sending…"
          titleColor="#9ca3af"
          status={`${Math.round((m.progress || 0) * 100)}%`}
        />
      );
    }
    const opened = !!snap.openedAt;
    return (
      <Row
        glyph={<Glyph shape="arrow" filled={!opened} color={color} />}
        title={opened ? 'Opened' : 'Delivered'}
        titleColor={color}
        status={opened ? (snap.canOpen ? `${label} · can replay` : label) : label}
      />
    );
  }

  if (!snap.canOpen) {
    return (
      <Row
        glyph={<Glyph shape="square" color={color} />}
        title="Opened"
        titleColor={color}
        status={label}
      />
    );
  }

  return (
    <Row
      onClick={open}
      glyph={<Glyph shape="square" filled color={color} pulse />}
      title={`New ${label}`}
      titleColor={color}
      status={`Tap to view${snap.viewSeconds ? ` · ${snap.viewSeconds}s` : ''}${snap.viewCount ? ' · replay' : ''}`}
    />
  );
});
