import { memo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun, UserPlus } from 'lucide-react';
import { useChat } from '../store/chat.js';
import { useAuth } from '../store/auth.js';
import { useUI } from '../store/ui.js';
import { listTime, previewText } from '../lib/format.js';
import Avatar from './Avatar.jsx';

const ConversationRow = memo(function ConversationRow({ conv, active, meId, online, typing }) {
  const other = conv.members[0];
  const unread = conv.unread > 0;
  return (
    <Link
      to={`/c/${conv.id}`}
      className={`group relative flex items-center gap-3 rounded-3xl p-3 transition active:scale-[0.98] ${active ? 'bg-glass' : 'hover:bg-glass'}`}
    >
      {active && <motion.span layoutId="active-conv" className="absolute inset-0 -z-10 rounded-3xl bg-glass ring-1 ring-fuchsia-400/30" />}
      <Avatar user={other} size={54} online={online} ring={conv.lastMessage?.type === 'snap' && unread} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate font-semibold">{other?.displayName || 'Chat'}</p>
          <span className={`shrink-0 text-xs ${unread ? 'font-semibold text-fuchsia-400' : 'text-muted'}`}>
            {listTime(conv.lastMessage?.createdAt)}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          {typing ? (
            <p className="truncate text-sm font-medium text-fuchsia-400">typing…</p>
          ) : (
            <p className={`truncate text-sm ${unread ? 'font-semibold text-ink' : 'text-muted'}`}>
              {conv.lastMessage ? previewText(conv.lastMessage, meId) : 'Say hi 👋'}
            </p>
          )}
          <AnimatePresence>
            {unread && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="grad flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white"
              >
                {conv.unread > 99 ? '99+' : conv.unread}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Link>
  );
});

export default function ChatList() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user);
  const { conversations, conversationsLoaded, users, online, typing, openDirect } = useChat();
  const theme = useUI((s) => s.theme);
  const toggleTheme = useUI((s) => s.toggleTheme);

  const withChat = new Set(conversations.flatMap((c) => c.members.map((m) => m.id)));
  const newPeople = users.filter((u) => !withChat.has(u.id));

  async function start(user) {
    const conv = await openDirect(user.id);
    navigate(`/c/${conv.id}`);
  }

  return (
    <div className="flex h-full flex-col md:glass md:rounded-[2rem]">
      <header className="flex items-center justify-between px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="text-3xl font-extrabold tracking-tight">
          <span className="grad-text">Us</span>
          <span className="ml-1">💞</span>
        </h1>
        <div className="flex items-center gap-1">
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}>
              {theme === 'light' ? <Moon className="size-5" /> : <Sun className="size-5" />}
            </motion.span>
          </button>
          <Link to="/profile" className="ml-1 rounded-full transition active:scale-90" aria-label="Profile">
            <Avatar user={me} size={38} />
          </Link>
        </div>
      </header>

      <div className="thin-scrollbar flex-1 overflow-y-auto px-2 pb-6">
        {!conversationsLoaded &&
          [0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <div className="skeleton size-[54px] rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-1/2 rounded-full" />
                <div className="skeleton h-3 w-3/4 rounded-full" />
              </div>
            </div>
          ))}

        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
          {conversations.map((c) => (
            <motion.div key={c.id} layout="position" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
              <ConversationRow
                conv={c}
                active={String(c.id) === id}
                meId={me?.id}
                online={Boolean(online[c.members[0]?.id])}
                typing={Boolean(typing[c.id])}
              />
            </motion.div>
          ))}
        </motion.div>

        {conversationsLoaded && newPeople.length > 0 && (
          <div className="mt-4 px-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Start a chat</p>
            <div className="space-y-1">
              {newPeople.map((u) => (
                <button key={u.id} onClick={() => start(u)} className="flex w-full items-center gap-3 rounded-3xl p-2 text-left transition hover:bg-glass active:scale-[0.98]">
                  <Avatar user={u} size={46} online={Boolean(online[u.id])} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{u.displayName}</p>
                    <p className="truncate text-sm text-muted">@{u.username}</p>
                  </div>
                  <UserPlus className="size-5 text-fuchsia-400" />
                </button>
              ))}
            </div>
          </div>
        )}

        {conversationsLoaded && conversations.length === 0 && newPeople.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-3 mt-10 rounded-3xl border border-dashed border-line p-6 text-center">
            <p className="text-4xl">💌</p>
            <p className="mt-3 font-semibold">Waiting for your person</p>
            <p className="mt-1 text-sm text-muted">Share the app link and the secret sign-up code with them. They’ll show up here.</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
