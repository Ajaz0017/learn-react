import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Mic, Paperclip, Send, Smile, Square, Trash2, X } from 'lucide-react';
import { sendMedia, sendText } from '../lib/send.js';
import { sendTyping } from '../lib/realtime.js';
import { useRecorder } from '../lib/useRecorder.js';
import { formatDuration } from '../lib/format.js';
import { toast } from '../store/ui.js';
import EmojiPicker from './EmojiPicker.jsx';

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const pop = { initial: { scale: 0, rotate: -45 }, animate: { scale: 1, rotate: 0 }, exit: { scale: 0, rotate: 45 }, transition: { type: 'spring', stiffness: 600, damping: 26 } };

function replyLabel(m) {
  if (!m) return '';
  return m.body || { image: '📷 Photo', video: '🎥 Video', audio: '🎤 Voice message', snap: '👻 Snap' }[m.type] || '';
}

export default function Composer({ convId, reply, replyName, onCancelReply, onFiles }) {
  const navigate = useNavigate();
  const [text, setText] = useState(() => localStorage.getItem(`draft-${convId}`) || '');
  const [emoji, setEmoji] = useState(false);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const rec = useRecorder();

  useEffect(() => {
    setText(localStorage.getItem(`draft-${convId}`) || '');
  }, [convId]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (text) localStorage.setItem(`draft-${convId}`, text);
      else localStorage.removeItem(`draft-${convId}`);
    }, 300);
    return () => clearTimeout(t);
  }, [text, convId]);

  // Auto-grow textarea.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  useEffect(() => {
    if (reply) inputRef.current?.focus();
  }, [reply]);

  function submit() {
    if (!text.trim()) return;
    sendText(convId, text, reply);
    setText('');
    setEmoji(false);
    onCancelReply();
    inputRef.current?.focus();
  }

  function insertEmoji(e) {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + e + text.slice(end));
    requestAnimationFrame(() => {
      el?.setSelectionRange(start + e.length, start + e.length);
    });
  }

  async function startRecording() {
    try {
      await rec.start();
    } catch {
      toast('Microphone permission is needed for voice notes', 'error');
    }
  }

  async function finishRecording() {
    const result = await rec.stop();
    if (!result) return toast('Hold on a little longer to record');
    sendMedia(convId, result.file, { reply, duration: result.duration, waveform: result.waveform });
    onCancelReply();
  }

  const recording = rec.state === 'recording';

  return (
    <div className="relative z-20 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 md:px-4 md:pb-4">
      <div className="relative mx-auto max-w-3xl">
        <AnimatePresence>{emoji && !recording && <EmojiPicker onPick={insertEmoji} />}</AnimatePresence>

        <motion.div layout transition={{ type: 'spring', stiffness: 500, damping: 40 }} className="glass glass-strong overflow-hidden rounded-[28px] shadow-xl shadow-black/10">
          <AnimatePresence initial={false}>
            {reply && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                <div className="flex items-center gap-2 px-3 pt-2.5">
                  <div className="min-w-0 flex-1 rounded-2xl border-l-[3px] border-fuchsia-400 bg-fuchsia-500/10 px-3 py-1.5">
                    <p className="text-xs font-semibold text-fuchsia-400">Replying to {replyName}</p>
                    <p className="truncate text-sm text-muted">{replyLabel(reply)}</p>
                  </div>
                  <button className="icon-btn size-8" onClick={onCancelReply} aria-label="Cancel reply">
                    <X className="size-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-end gap-1 p-1.5">
            {recording ? (
              <div className="flex h-11 flex-1 items-center gap-2 pl-1">
                <button className="icon-btn text-rose-400" onClick={rec.cancel} aria-label="Discard recording">
                  <Trash2 className="size-5" />
                </button>
                <span className="relative flex size-2.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-rose-500" />
                  <span className="relative size-2.5 rounded-full bg-rose-500" />
                </span>
                <span className="w-12 font-mono text-sm tabular-nums">{formatDuration(rec.elapsed)}</span>
                <div className="flex h-8 flex-1 items-center justify-end gap-[3px] overflow-hidden">
                  {rec.levels.map((l, i) => (
                    <motion.span key={i} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} className="w-[3px] shrink-0 rounded-full bg-fuchsia-400" style={{ height: `${Math.max(12, l * 100)}%` }} />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <button className="icon-btn shrink-0" onClick={() => setEmoji(!emoji)} aria-label="Emoji">
                  <Smile className={`size-[22px] ${emoji ? 'text-fuchsia-400' : ''}`} />
                </button>
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={text}
                  placeholder="Message…"
                  onChange={(e) => {
                    setText(e.target.value);
                    if (e.target.value) sendTyping(convId);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !isTouch && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  onPaste={(e) => {
                    const files = [...e.clipboardData.files].filter((f) => /^(image|video)\//.test(f.type));
                    if (files.length) {
                      e.preventDefault();
                      onFiles(files);
                    }
                  }}
                  className="no-scrollbar max-h-[140px] min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 leading-6 text-ink outline-none placeholder:text-muted"
                />
                <AnimatePresence initial={false}>
                  {!text && (
                    <motion.div key="extras" initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="flex shrink-0 overflow-hidden">
                      <button className="icon-btn" onClick={() => fileRef.current?.click()} aria-label="Attach photo or video">
                        <Paperclip className="size-5" />
                      </button>
                      <button className="icon-btn" onClick={() => navigate(`/snap/${convId}`)} aria-label="Snap camera">
                        <Camera className="size-5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}

            <div className="relative size-11 shrink-0">
              <AnimatePresence initial={false} mode="popLayout">
                {recording ? (
                  <motion.button key="stop" {...pop} onClick={finishRecording} className="grad absolute inset-0 flex items-center justify-center rounded-full text-white shadow-lg shadow-fuchsia-600/40" aria-label="Send voice note">
                    <Send className="size-5 -translate-x-px translate-y-px" />
                  </motion.button>
                ) : text.trim() ? (
                  <motion.button
                    key="send"
                    {...pop}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={submit}
                    className="grad absolute inset-0 flex items-center justify-center rounded-full text-white shadow-lg shadow-fuchsia-600/40"
                    aria-label="Send"
                  >
                    <Send className="size-5 -translate-x-px translate-y-px" />
                  </motion.button>
                ) : (
                  <motion.button key="mic" {...pop} onClick={startRecording} className="grad absolute inset-0 flex items-center justify-center rounded-full text-white shadow-lg shadow-fuchsia-600/40" aria-label="Record voice note">
                    <Mic className="size-5" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
        {recording && (
          <p className="mt-1.5 flex items-center justify-center gap-1 text-center text-xs text-muted">
            <Square className="size-3 fill-current" /> Recording… tap send when done
          </p>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...e.target.files];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}
