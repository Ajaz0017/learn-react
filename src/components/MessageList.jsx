import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useChat } from '../store/chat.js';
import { dayLabel, sameDay } from '../lib/format.js';
import MessageBubble from './MessageBubble.jsx';
import TypingBubble from './TypingBubble.jsx';

const GROUP_GAP_MS = 3 * 60 * 1000;
const keyOf = (m) => m.clientId || `id-${m.id}`;

export default function MessageList({ convId, conv, meId, onReply, onMenu, onReact }) {
  const thread = useChat((s) => s.threads[convId]);
  const typing = useChat((s) => Boolean(s.typing[convId]));
  const loadOlder = useChat((s) => s.loadOlder);
  const messages = thread?.messages || [];
  const other = conv?.members[0];
  const otherLastRead = other?.lastRead || 0;

  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const atBottom = useRef(true);
  const mountedAt = useRef(Date.now());
  const prev = useRef({ firstKey: null, lastKey: null, height: 0 });
  const [jump, setJump] = useState({ show: false, count: 0 });

  const scrollToBottom = useCallback((smooth) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Reset per conversation.
  useLayoutEffect(() => {
    mountedAt.current = Date.now();
    atBottom.current = true;
    prev.current = { firstKey: null, lastKey: null, height: 0 };
    setJump({ show: false, count: 0 });
  }, [convId]);

  // Keep scroll position stable when older messages are prepended; follow new ones at the bottom.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !messages.length) return;
    const firstKey = keyOf(messages[0]);
    const last = messages[messages.length - 1];
    const lastKey = keyOf(last);
    const p = prev.current;

    if (!p.firstKey) {
      el.scrollTop = el.scrollHeight;
    } else if (firstKey !== p.firstKey && lastKey === p.lastKey) {
      el.scrollTop += el.scrollHeight - p.height;
    } else if (lastKey !== p.lastKey) {
      if (atBottom.current || last.senderId === meId) {
        requestAnimationFrame(() => scrollToBottom(true));
      } else {
        setJump((j) => ({ show: true, count: j.count + 1 }));
      }
    }
    prev.current = { firstKey, lastKey, height: el.scrollHeight };
  }, [messages, meId, scrollToBottom]);

  // Stick to the bottom while images load / composer grows / typing bubble appears.
  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    const ro = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
      prev.current.height = el.scrollHeight;
    });
    ro.observe(content);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (typing && atBottom.current) requestAnimationFrame(() => scrollToBottom(true));
  }, [typing, scrollToBottom]);

  function onScroll() {
    const el = scrollRef.current;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottom.current = distance < 80;
    const show = distance > 400;
    setJump((j) => (show === j.show && (show || !j.count) ? j : { show, count: show ? j.count : 0 }));
    if (el.scrollTop < 400 && thread?.hasMore && !thread.loadingOlder) loadOlder(convId);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={onScroll} className="thin-scrollbar h-full overflow-y-auto overflow-x-hidden" style={{ overflowAnchor: 'none' }}>
        <div ref={contentRef} className="mx-auto flex min-h-full max-w-3xl flex-col justify-end px-3 pb-3 pt-4 md:px-6">
          {thread?.loadingOlder && (
            <div className="flex justify-center py-3">
              <Loader2 className="size-5 animate-spin text-muted" />
            </div>
          )}
          {thread && thread.loaded && !thread.hasMore && (
            <div className="mb-6 mt-2 text-center">
              <p className="text-3xl">💞</p>
              <p className="mt-1 text-xs text-muted">This is the beginning of your story with {other?.displayName}</p>
            </div>
          )}
          {!thread?.loaded && (
            <div className="space-y-3 py-4">
              {[60, 40, 70, 30, 50].map((w, i) => (
                <div key={i} className={`flex ${i % 2 ? 'justify-end' : ''}`}>
                  <div className="skeleton h-10 rounded-3xl" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          )}

          {messages.map((m, i) => {
            const before = messages[i - 1];
            const after = messages[i + 1];
            const newDay = !before || !sameDay(before.createdAt, m.createdAt);
            const groupStart =
              newDay || before.senderId !== m.senderId || new Date(m.createdAt) - new Date(before.createdAt) > GROUP_GAP_MS;
            const groupEnd =
              !after || after.senderId !== m.senderId || !sameDay(after.createdAt, m.createdAt) ||
              new Date(after.createdAt) - new Date(m.createdAt) > GROUP_GAP_MS;
            const mine = m.senderId === meId;
            return (
              <Fragment key={keyOf(m)}>
                {newDay && (
                  <div className="sticky top-2 z-10 my-3 flex justify-center">
                    <span className="glass glass-strong rounded-full px-3 py-1 text-[11px] font-semibold text-muted shadow-sm">
                      {dayLabel(m.createdAt)}
                    </span>
                  </div>
                )}
                <MessageBubble
                  m={m}
                  mine={mine}
                  meId={meId}
                  otherName={other?.displayName}
                  seen={mine && typeof m.id === 'number' && m.id <= otherLastRead}
                  groupStart={groupStart}
                  groupEnd={groupEnd}
                  animateIn={m.pending || new Date(m.createdAt).getTime() > mountedAt.current}
                  onReply={onReply}
                  onMenu={onMenu}
                  onReact={onReact}
                />
              </Fragment>
            );
          })}
          <AnimatePresence>{typing && <TypingBubble key="typing" />}</AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {jump.show && (
          <motion.button
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6, y: 10 }}
            onClick={() => scrollToBottom(true)}
            className="glass glass-strong absolute bottom-3 right-4 flex size-11 items-center justify-center rounded-full shadow-xl"
            aria-label="Scroll to latest"
          >
            <ChevronDown className="size-5" />
            {jump.count > 0 && (
              <span className="grad absolute -top-1.5 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white">
                {jump.count}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
