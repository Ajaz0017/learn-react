import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ImagePlus } from 'lucide-react';
import { useChat } from '../store/chat.js';
import { useAuth } from '../store/auth.js';
import { toast } from '../store/ui.js';
import { post, api } from '../lib/api.js';
import { sendMedia } from '../lib/send.js';
import ChatHeader from '../components/ChatHeader.jsx';
import MessageList from '../components/MessageList.jsx';
import Composer from '../components/Composer.jsx';
import MessageMenu from '../components/MessageMenu.jsx';
import AttachmentSheet from '../components/AttachmentSheet.jsx';

export default function Chat() {
  const { id } = useParams();
  const convId = Number(id);
  const navigate = useNavigate();
  const me = useAuth((s) => s.user);
  const conv = useChat((s) => s.conversations.find((c) => c.id === convId));
  const conversationsLoaded = useChat((s) => s.conversationsLoaded);
  const latestId = useChat((s) => {
    const msgs = s.threads[convId]?.messages;
    return msgs?.length ? msgs[msgs.length - 1].id : null;
  });
  const [reply, setReply] = useState(null);
  const [menu, setMenu] = useState(null);
  const [files, setFiles] = useState(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const chat = useChat.getState();
    chat.setActive(convId);
    setReply(null);
    chat.loadThread(convId).catch((err) => {
      if (err.status === 404) navigate('/', { replace: true });
    });
    return () => useChat.getState().setActive(null);
  }, [convId, navigate]);

  useEffect(() => {
    if (conversationsLoaded && !conv) navigate('/', { replace: true });
  }, [conversationsLoaded, conv, navigate]);

  // Mark as read whenever something new shows up while the chat is visible.
  useEffect(() => {
    if (!latestId || document.hidden) return;
    useChat.getState().markRead(convId);
  }, [latestId, convId]);
  useEffect(() => {
    const onVis = () => !document.hidden && useChat.getState().markRead(convId);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [convId]);

  const onReply = useCallback((m) => setReply(m), []);
  const onMenu = useCallback((m) => setMenu(m), []);

  const onReact = useCallback(
    async (m, emoji) => {
      if (typeof m.id !== 'number') return;
      const mine = m.reactions.find((r) => r.userId === me.id);
      const reactions = m.reactions.filter((r) => r.userId !== me.id);
      if (mine?.emoji !== emoji) reactions.push({ userId: me.id, emoji });
      useChat.getState().update({ ...m, reactions });
      navigator.vibrate?.(8);
      try {
        const { message } = await post(`/messages/${m.id}/react`, { emoji });
        useChat.getState().update(message);
      } catch (err) {
        useChat.getState().update(m);
        toast(err.message, 'error');
      }
    },
    [me?.id],
  );

  const onUnsend = useCallback(async (m) => {
    try {
      const { message } = await api(`/messages/${m.id}`, { method: 'DELETE' });
      useChat.getState().update(message);
    } catch (err) {
      toast(err.message, 'error');
    }
  }, []);

  const onSaveSnap = useCallback(async (m, save) => {
    try {
      const { message } = await post(`/snaps/${m.id}/${save ? 'save' : 'unsave'}`);
      useChat.getState().update(message);
      toast(save ? 'Saved in chat 📌' : 'Snap unsaved');
    } catch (err) {
      toast(err.message, 'error');
    }
  }, []);

  function sendFiles(list, caption) {
    list.slice(0, 10).forEach((f, i) => sendMedia(convId, f, { caption: i === 0 ? caption.trim() : undefined, reply: i === 0 ? reply : null }));
    setFiles(null);
    setReply(null);
  }

  return (
    <motion.div
      key={convId}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 36 }}
      className="relative flex h-full flex-col"
      onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const list = [...e.dataTransfer.files].filter((f) => /^(image|video)\//.test(f.type));
        if (list.length) setFiles(list);
      }}
    >
      <ChatHeader conv={conv} />
      <MessageList convId={convId} conv={conv} meId={me?.id} onReply={onReply} onMenu={onMenu} onReact={onReact} />
      <Composer key={convId} convId={convId} reply={reply} replyName={reply?.senderId === me?.id ? 'yourself' : conv?.members[0]?.displayName} onCancelReply={() => setReply(null)} onFiles={setFiles} />

      <MessageMenu message={menu} meId={me?.id} onClose={() => setMenu(null)} onReply={onReply} onReact={onReact} onUnsend={onUnsend} onSaveSnap={onSaveSnap} />
      <AttachmentSheet files={files} onClose={() => setFiles(null)} onSend={sendFiles} />

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-[2rem] border-2 border-dashed border-fuchsia-400 bg-fuchsia-500/10 backdrop-blur-sm"
          >
            <ImagePlus className="size-10 text-fuchsia-400" />
            <p className="mt-2 font-semibold">Drop to send</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
