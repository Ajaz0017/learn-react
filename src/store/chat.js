import { create } from 'zustand';
import { api, post } from '../lib/api.js';
import { meId } from './auth.js';

const emptyThread = () => ({ messages: [], hasMore: true, loaded: false, loadingOlder: false });
const isTemp = (m) => typeof m.id === 'string';

/** Merge a server message into a list: replace by id or clientId, otherwise insert in order. */
function mergeMessage(list, msg) {
  const idx = list.findIndex((m) => m.id === msg.id || (msg.clientId && m.clientId === msg.clientId));
  if (idx >= 0) {
    const prev = list[idx];
    const next = [...list];
    // Keep the local preview so the image doesn't flash while the CDN copy loads.
    next[idx] = { ...msg, local: prev.local };
    return next;
  }
  const next = [...list];
  let i = next.length;
  while (i > 0 && (isTemp(next[i - 1]) || next[i - 1].id > msg.id)) i--;
  next.splice(i, 0, msg);
  return next;
}

const summary = (m) => ({ id: m.id, senderId: m.senderId, type: m.type, body: m.body, deleted: m.deleted, createdAt: m.createdAt });

export const useChat = create((set, get) => ({
  conversations: [],
  conversationsLoaded: false,
  users: [],
  threads: {},
  typing: {}, // convId -> { userId, at }
  online: {}, // userId -> true
  activeId: null,

  setActive: (activeId) => set({ activeId }),

  async loadConversations() {
    const [{ conversations }, { users }] = await Promise.all([api('/conversations'), api('/users')]);
    set({ conversations, users, conversationsLoaded: true });
  },

  async openDirect(userId) {
    const { conversation } = await post('/conversations', { userId });
    set({ conversations: [conversation, ...get().conversations.filter((c) => c.id !== conversation.id)] });
    return conversation;
  },

  thread: (id) => get().threads[id] || emptyThread(),
  patchThread(id, patch) {
    const threads = get().threads;
    set({ threads: { ...threads, [id]: { ...(threads[id] || emptyThread()), ...patch } } });
  },

  async loadThread(id) {
    const t = get().thread(id);
    if (t.loaded) return get().catchUp(id);
    const { messages, hasMore } = await api(`/conversations/${id}/messages?limit=40`);
    const pending = get().thread(id).messages.filter(isTemp);
    get().patchThread(id, { messages: [...messages, ...pending], hasMore, loaded: true });
  },

  async loadOlder(id) {
    const t = get().thread(id);
    const first = t.messages.find((m) => !isTemp(m));
    if (!t.hasMore || t.loadingOlder || !first) return;
    get().patchThread(id, { loadingOlder: true });
    try {
      const { messages, hasMore } = await api(`/conversations/${id}/messages?limit=40&before=${first.id}`);
      get().patchThread(id, { messages: [...messages, ...get().thread(id).messages], hasMore, loadingOlder: false });
    } catch {
      get().patchThread(id, { loadingOlder: false });
    }
  },

  /** Fetch anything newer than what we have (after reconnects, or as a polling fallback). */
  async catchUp(id) {
    const t = get().thread(id);
    const last = [...t.messages].reverse().find((m) => !isTemp(m));
    if (!t.loaded) return;
    // Empty chat so far: just fetch the latest page.
    const { messages } = last
      ? await api(`/conversations/${id}/messages?after=${last.id}&limit=100`)
      : await api(`/conversations/${id}/messages?limit=40`);
    for (const m of messages) get().receive(m, { silent: true });
  },

  receive(msg, { silent = false } = {}) {
    const { threads, conversations, activeId } = get();
    const t = threads[msg.conversationId];
    if (t) get().patchThread(msg.conversationId, { messages: mergeMessage(t.messages, msg) });

    const conv = conversations.find((c) => c.id === msg.conversationId);
    if (!conv) {
      if (!silent) get().loadConversations().catch(() => {});
      return;
    }
    const isNew = !conv.lastMessage || msg.id > conv.lastMessage.id;
    const fromOther = msg.senderId !== meId();
    const updated = {
      ...conv,
      lastMessage: isNew ? summary(msg) : conv.lastMessage,
      unread: fromOther && isNew && activeId !== conv.id ? conv.unread + 1 : conv.unread,
    };
    const rest = conversations.filter((c) => c.id !== conv.id);
    set({ conversations: isNew ? [updated, ...rest] : conversations.map((c) => (c.id === conv.id ? updated : c)) });

    if (fromOther) {
      const typing = { ...get().typing };
      delete typing[msg.conversationId];
      set({ typing });
    }
  },

  /** Update an existing message (reaction, unsend, snap opened). */
  update(msg) {
    const t = get().threads[msg.conversationId];
    if (t) {
      get().patchThread(msg.conversationId, {
        messages: t.messages.map((m) => (m.id === msg.id ? { ...msg, local: m.local } : m)),
      });
    }
    set({
      conversations: get().conversations.map((c) =>
        c.id === msg.conversationId && c.lastMessage?.id === msg.id ? { ...c, lastMessage: summary(msg) } : c,
      ),
    });
  },

  addPending(convId, msg) {
    const t = get().thread(convId);
    get().patchThread(convId, { messages: [...t.messages, msg] });
  },
  patchPending(convId, clientId, patch) {
    const t = get().thread(convId);
    get().patchThread(convId, {
      messages: t.messages.map((m) => (m.clientId === clientId && isTemp(m) ? { ...m, ...patch } : m)),
    });
  },
  removePending(convId, clientId) {
    const t = get().thread(convId);
    get().patchThread(convId, { messages: t.messages.filter((m) => !(m.clientId === clientId && isTemp(m))) });
  },

  /** Someone read up to messageId. */
  setRead(convId, userId, messageId) {
    set({
      conversations: get().conversations.map((c) => {
        if (c.id !== convId) return c;
        if (userId === meId()) return { ...c, unread: 0, myLastRead: Math.max(c.myLastRead, messageId) };
        return { ...c, members: c.members.map((m) => (m.id === userId ? { ...m, lastRead: Math.max(m.lastRead, messageId) } : m)) };
      }),
    });
  },

  async markRead(convId) {
    const conv = get().conversations.find((c) => c.id === convId);
    const t = get().thread(convId);
    const last = [...t.messages].reverse().find((m) => !isTemp(m));
    if (!conv || !last || last.id <= conv.myLastRead) {
      if (conv?.unread) get().setRead(convId, meId(), conv.myLastRead);
      return;
    }
    get().setRead(convId, meId(), last.id);
    await post(`/conversations/${convId}/read`, { messageId: last.id }).catch(() => {});
  },

  setTyping(convId, userId, on) {
    const typing = { ...get().typing };
    if (on) typing[convId] = { userId, at: Date.now() };
    else delete typing[convId];
    set({ typing });
  },

  setOnline(userId, on) {
    const online = { ...get().online };
    if (on) online[userId] = true;
    else delete online[userId];
    set({ online });
    if (!on) {
      // They just left: refresh their "last seen" locally.
      const now = new Date().toISOString();
      set({
        conversations: get().conversations.map((c) => ({
          ...c,
          members: c.members.map((m) => (m.id === userId ? { ...m, lastSeen: now } : m)),
        })),
      });
    }
  },
  setOnlineMany: (ids) => set({ online: Object.fromEntries(ids.map((id) => [id, true])) }),
}));
