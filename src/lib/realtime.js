import Pusher from 'pusher-js';
import { post } from './api.js';
import { useChat } from '../store/chat.js';
import { useAuth } from '../store/auth.js';
import { notifyIncoming } from './notify.js';

let pusher = null;
let pollTimers = [];
const typingTimers = {};

function refreshAll() {
  const chat = useChat.getState();
  chat.loadConversations().catch(() => {});
  if (chat.activeId) chat.catchUp(chat.activeId).catch(() => {});
}

export function startRealtime(user) {
  stopRealtime();
  const key = import.meta.env.VITE_PUSHER_KEY;
  const chat = useChat.getState;

  window.addEventListener('focus', refreshAll);
  document.addEventListener('visibilitychange', onVisibility);

  if (!key || !useAuth.getState().realtime) {
    // Fallback: poll when realtime isn't configured.
    pollTimers = [
      setInterval(() => {
        if (document.hidden) return;
        const { activeId, catchUp } = chat();
        if (activeId) catchUp(activeId).catch(() => {});
      }, 3000),
      setInterval(() => !document.hidden && chat().loadConversations().catch(() => {}), 15000),
    ];
    return;
  }

  pusher = new Pusher(key, {
    cluster: import.meta.env.VITE_PUSHER_CLUSTER || 'ap2',
    forceTLS: true,
    channelAuthorization: {
      customHandler: ({ socketId, channelName }, callback) => {
        post('/realtime/auth', { socket_id: socketId, channel_name: channelName })
          .then((data) => callback(null, data))
          .catch((err) => callback(err, null));
      },
    },
  });

  const mine = pusher.subscribe(`private-user-${user.id}`);
  mine.bind('message:new', (msg) => {
    chat().receive(msg);
    if (msg.senderId !== user.id) notifyIncoming(msg);
  });
  mine.bind('message:update', (msg) => chat().update(msg));
  mine.bind('read', ({ conversationId, userId, messageId }) => chat().setRead(conversationId, userId, messageId));
  mine.bind('typing', ({ conversationId, userId, stop }) => {
    clearTimeout(typingTimers[conversationId]);
    chat().setTyping(conversationId, userId, !stop);
    if (!stop) typingTimers[conversationId] = setTimeout(() => chat().setTyping(conversationId, userId, false), 4500);
  });

  const presence = pusher.subscribe('presence-online');
  presence.bind('pusher:subscription_succeeded', (members) => {
    const ids = [];
    members.each((m) => ids.push(Number(m.id)));
    chat().setOnlineMany(ids);
  });
  presence.bind('pusher:member_added', (m) => chat().setOnline(Number(m.id), true));
  presence.bind('pusher:member_removed', (m) => chat().setOnline(Number(m.id), false));

  let wasDisconnected = false;
  pusher.connection.bind('state_change', ({ current }) => {
    if (current === 'connected' && wasDisconnected) refreshAll();
    if (current === 'unavailable' || current === 'disconnected') wasDisconnected = true;
  });
}

function onVisibility() {
  if (document.hidden) post('/realtime/heartbeat').catch(() => {});
  else refreshAll();
}

export function stopRealtime() {
  pollTimers.forEach(clearInterval);
  pollTimers = [];
  window.removeEventListener('focus', refreshAll);
  document.removeEventListener('visibilitychange', onVisibility);
  pusher?.disconnect();
  pusher = null;
}

/** Throttled "I'm typing" signal. */
let lastTyping = 0;
export function sendTyping(convId, stop = false) {
  const now = Date.now();
  if (!stop && now - lastTyping < 2500) return;
  lastTyping = stop ? 0 : now;
  post(`/conversations/${convId}/typing`, { stop }).catch(() => {});
}
