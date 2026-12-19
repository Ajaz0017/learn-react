import { memo, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { AlertCircle, Check, CheckCheck, Clock3, Play, Reply, RotateCw, Trash2 } from 'lucide-react';
import { blurUrl, imageUrl, posterUrl, videoUrl, fullImageUrl, downloadUrl } from '../lib/media.js';
import { formatDuration, formatTime } from '../lib/format.js';
import { useUI } from '../store/ui.js';
import { retrySend, discardSend } from '../lib/send.js';
import AudioBubble from './AudioBubble.jsx';
import SnapBubble from './SnapBubble.jsx';
import ProgressRing from './ProgressRing.jsx';

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*){1,3}$/u;
const URL_RE = /(https?:\/\/[^\s]+)/g;

function Linkified({ text }) {
  return text.split(URL_RE).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function Ticks({ m, seen }) {
  if (m.failed) return <AlertCircle className="size-3.5 text-rose-300" />;
  if (m.pending) return <Clock3 className="size-3" />;
  if (seen) return <CheckCheck className="size-3.5 text-sky-200" />;
  return <Check className="size-3.5" />;
}

function Meta({ m, mine, seen, overlay }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap text-[10.5px] leading-none ${
        overlay ? 'rounded-full bg-black/45 px-2 py-1 text-white' : mine ? 'text-white/75' : 'text-muted'
      }`}
    >
      {formatTime(m.createdAt)}
      {mine && <Ticks m={m} seen={seen} />}
    </span>
  );
}

function ImageContent({ m, mine, seen }) {
  const openViewer = useUI((s) => s.openViewer);
  const media = m.media;
  const local = m.local;
  const [loaded, setLoaded] = useState(false);
  const w = media?.width || local?.width || 4;
  const h = media?.height || local?.height || 3;
  const ratio = Math.min(1.8, Math.max(0.56, w / h));
  const src = local?.url || (media && imageUrl(media, 640));
  const srcSet = !local?.url && media ? `${imageUrl(media, 400)} 400w, ${imageUrl(media, 640)} 640w, ${imageUrl(media, 960)} 960w` : undefined;

  return (
    <button
      className="relative block w-[min(70vw,290px)] overflow-hidden rounded-[20px] bg-black/20"
      style={{ aspectRatio: ratio, backgroundImage: media ? `url(${blurUrl(media)})` : undefined, backgroundSize: 'cover' }}
      onClick={(e) => {
        e.stopPropagation();
        if (media) openViewer({ kind: 'image', src: fullImageUrl(media), download: downloadUrl(media) });
        else if (local) openViewer({ kind: 'image', src: local.url });
      }}
    >
      {src && (
        <img
          src={src}
          srcSet={srcSet}
          sizes="290px"
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`size-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {m.pending && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <ProgressRing value={m.progress} />
        </div>
      )}
      {!m.body && (
        <span className="absolute bottom-2 right-2">
          <Meta m={m} mine={mine} seen={seen} overlay />
        </span>
      )}
    </button>
  );
}

function VideoContent({ m, mine, seen }) {
  const openViewer = useUI((s) => s.openViewer);
  const media = m.media;
  const local = m.local;
  const w = media?.width || local?.width || 16;
  const h = media?.height || local?.height || 9;
  const ratio = Math.min(1.8, Math.max(0.56, w / h));
  const duration = media?.duration || local?.duration;

  return (
    <button
      className="relative block w-[min(70vw,290px)] overflow-hidden rounded-[20px] bg-black/40"
      style={{ aspectRatio: ratio }}
      onClick={(e) => {
        e.stopPropagation();
        if (media) openViewer({ kind: 'video', src: videoUrl(media), fallback: media.url, poster: posterUrl(media, 1280), download: downloadUrl(media) });
        else if (local) openViewer({ kind: 'video', src: local.url });
      }}
    >
      {media ? (
        <img src={posterUrl(media)} alt="" loading="lazy" className="size-full object-cover" />
      ) : local?.url ? (
        <video src={`${local.url}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : null}
      <div className="absolute inset-0 flex items-center justify-center">
        {m.pending ? (
          <ProgressRing value={m.progress} />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition group-hover:scale-110">
            <Play className="ml-1 size-6 fill-white text-white" />
          </span>
        )}
      </div>
      {duration ? (
        <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold text-white">
          {formatDuration(duration)}
        </span>
      ) : null}
      {!m.body && (
        <span className="absolute bottom-2 right-2">
          <Meta m={m} mine={mine} seen={seen} overlay />
        </span>
      )}
    </button>
  );
}

function ReplyQuote({ replyTo, mine, meId, otherName }) {
  if (!replyTo) return null;
  const who = replyTo.senderId === meId ? 'You' : otherName;
  const text = replyTo.deleted
    ? 'Message unsent'
    : replyTo.body || { image: '📷 Photo', video: '🎥 Video', audio: '🎤 Voice message', snap: '👻 Snap' }[replyTo.type] || '';
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        const el = document.getElementById(`msg-${replyTo.id}`);
        if (!el) return useUI.getState().toast('Scroll up to find that message');
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
      }}
      className={`mb-1.5 block w-full rounded-xl border-l-[3px] px-2.5 py-1.5 text-left text-xs ${
        mine ? 'border-white/80 bg-black/15' : 'border-fuchsia-400 bg-fuchsia-500/10'
      }`}
    >
      <span className={`block font-semibold ${mine ? 'text-white' : 'text-fuchsia-400'}`}>{who}</span>
      <span className={`line-clamp-2 ${mine ? 'text-white/85' : 'text-muted'}`}>{text}</span>
    </button>
  );
}

function Reactions({ reactions, mine, onReact, meId }) {
  if (!reactions?.length) return null;
  const counts = reactions.reduce((acc, r) => ({ ...acc, [r.emoji]: (acc[r.emoji] || 0) + 1 }), {});
  const myEmoji = reactions.find((r) => r.userId === meId)?.emoji;
  return (
    <motion.div
      initial={{ scale: 0, y: -4 }}
      animate={{ scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 600, damping: 18 }}
      className={`relative z-10 -mt-2.5 flex gap-1 ${mine ? 'justify-end pr-3' : 'pl-3'}`}
    >
      <button
        onClick={(e) => { e.stopPropagation(); myEmoji && onReact(myEmoji); }}
        className="glass glass-strong flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-sm shadow-md"
      >
        {Object.entries(counts).map(([emoji, n]) => (
          <span key={emoji} className="flex items-center">
            {emoji}
            {n > 1 && <span className="ml-0.5 text-[10px] font-bold text-muted">{n}</span>}
          </span>
        ))}
      </button>
    </motion.div>
  );
}

function MessageBubble({ m, mine, meId, otherName, seen, groupStart, groupEnd, animateIn, onReply, onMenu, onReact }) {
  const x = useMotionValue(0);
  const replyIconOpacity = useTransform(x, [0, 60], [0, 1]);
  const replyIconScale = useTransform(x, [0, 60], [0.4, 1]);
  const press = useRef({});
  const react = (emoji) => onReact(m, emoji);

  const isMedia = (m.type === 'image' || m.type === 'video') && !m.deleted;
  const isSnap = m.type === 'snap' && !m.deleted;
  const emojiOnly = m.type === 'text' && !m.deleted && !m.replyTo && EMOJI_ONLY.test(m.body || '');
  // Bubbles in a run "stick" together: inner corners get smaller, the last one gets a tail corner.
  const radius = mine
    ? `rounded-[22px] ${groupStart ? '' : 'rounded-tr-[8px]'} ${groupEnd ? 'rounded-br-[6px]' : 'rounded-br-[8px]'}`
    : `rounded-[22px] ${groupStart ? '' : 'rounded-tl-[8px]'} ${groupEnd ? 'rounded-bl-[6px]' : 'rounded-bl-[8px]'}`;

  const onPointerDown = (e) => {
    if (m.pending || m.deleted) return;
    press.current = { x: e.clientX, y: e.clientY, fired: false };
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      navigator.vibrate?.(15);
      onMenu(m);
    }, 420);
  };
  const cancelPress = (e) => {
    const p = press.current;
    if (!p.timer) return;
    if (e?.type === 'pointermove' && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) return;
    clearTimeout(p.timer);
    p.timer = null;
  };
  const onPointerUp = () => {
    const p = press.current;
    cancelPress();
    if (p.fired || m.pending || m.deleted || isMedia || m.type === 'snap') return;
    const now = Date.now();
    if (now - (press.current.lastTap || 0) < 300) {
      react('❤️');
      press.current.lastTap = 0;
    } else press.current.lastTap = now;
  };

  let content;
  if (m.deleted) {
    content = <span className="italic opacity-70">🚫 This message was unsent</span>;
  } else if (m.type === 'image') {
    content = <ImageContent m={m} mine={mine} seen={seen} />;
  } else if (m.type === 'video') {
    content = <VideoContent m={m} mine={mine} seen={seen} />;
  } else if (m.type === 'audio') {
    content = <AudioBubble m={m} mine={mine} />;
  } else if (m.type === 'snap') {
    content = <SnapBubble m={m} mine={mine} />;
  } else {
    content = (
      <span className={`whitespace-pre-wrap break-words ${emojiOnly ? 'text-5xl leading-tight' : 'text-[15px] leading-relaxed'}`}>
        <Linkified text={m.body || ''} />
      </span>
    );
  }

  const bubbleClass = emojiOnly
    ? 'px-1'
    : isSnap
      ? `${radius} border border-line bg-bubble-in px-3.5 py-2 shadow-sm`
    : isMedia && !m.body && !m.replyTo
      ? `${radius} p-1 ${mine ? 'grad' : 'bg-bubble-in'}`
      : `${radius} ${isMedia ? 'p-1' : 'px-3.5 py-2'} ${
          mine ? 'grad text-white shadow-md shadow-fuchsia-700/20' : 'bg-bubble-in border border-line shadow-sm'
        }`;

  const showMetaInline = !(isMedia && !m.body) && !emojiOnly;

  return (
    <motion.div
      id={typeof m.id === 'number' ? `msg-${m.id}` : undefined}
      initial={animateIn ? { opacity: 0, y: 14, scale: 0.94 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.7 }}
      style={{ transformOrigin: mine ? 'bottom right' : 'bottom left' }}
      className={`relative flex flex-col ${mine ? 'items-end' : 'items-start'} ${groupStart ? 'mt-2.5' : 'mt-[3px]'}`}
    >
      <motion.span
        style={{ opacity: replyIconOpacity, scale: replyIconScale }}
        className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-glass p-2"
      >
        <Reply className="size-4 text-fuchsia-400" />
      </motion.span>

      <motion.div
        style={{ x }}
        drag={isTouch && !m.pending && !m.deleted ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 0.45 }}
        dragSnapToOrigin
        onDragEnd={(_, info) => info.offset.x > 55 && (navigator.vibrate?.(10), onReply(m))}
        onPointerDown={onPointerDown}
        onPointerMove={cancelPress}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => {
          if (m.pending || m.deleted) return;
          e.preventDefault();
          onMenu(m);
        }}
        className={`group max-w-[82%] select-none md:max-w-[68%] md:select-text ${bubbleClass}`}
      >
        {!m.deleted && <ReplyQuote replyTo={m.replyTo} mine={mine} meId={meId} otherName={otherName} />}
        {content}
        {isMedia && m.body && (
          <p className="whitespace-pre-wrap break-words px-2.5 pb-1 pt-1.5 text-[15px] leading-relaxed">
            <Linkified text={m.body} />
          </p>
        )}
        {showMetaInline && (
          <span className={`float-right ml-2 mt-1.5 ${isMedia ? 'mr-2 mb-1' : '-mb-0.5'} translate-y-0.5`}>
            <Meta m={m} mine={mine && !isSnap} seen={seen} />
          </span>
        )}
        {emojiOnly && (
          <span className="block text-right">
            <Meta m={m} mine={false} seen={seen} />
          </span>
        )}
      </motion.div>

      {!m.deleted && <Reactions reactions={m.reactions} mine={mine} onReact={react} meId={meId} />}

      {m.failed && (
        <div className="mt-1 flex items-center gap-2 text-xs text-rose-400">
          {!isSnap && 'Not sent'}
          {!isSnap && <button onClick={() => retrySend(m.clientId)} className="flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 font-semibold">
            <RotateCw className="size-3" /> Retry
          </button>}
          <button onClick={() => discardSend(m.conversationId, m.clientId)} className="rounded-full p-1 hover:bg-rose-500/10" aria-label="Discard">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}
    </motion.div>
  );
}

export default memo(MessageBubble);
