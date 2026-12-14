import { useChat } from '../store/chat.js';
import { previewText } from './format.js';

let audioCtx;
export function playPop() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  } catch { /* audio not allowed yet */ }
}

export function notifyIncoming(msg) {
  const { activeId, conversations } = useChat.getState();
  const visible = !document.hidden;
  if (visible) {
    playPop();
    if (activeId !== msg.conversationId) navigator.vibrate?.(30);
    return;
  }
  if (localStorage.getItem('notify') === 'off') return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const conv = conversations.find((c) => c.id === msg.conversationId);
  const from = conv?.members?.find((m) => m.id === msg.senderId);
  try {
    const n = new Notification(from?.displayName || 'New message', {
      body: previewText(msg, -1),
      icon: '/icon-192.png',
      tag: `conv-${msg.conversationId}`,
      renotify: true,
    });
    n.onclick = () => {
      window.focus();
      location.assign(`/c/${msg.conversationId}`);
    };
  } catch { /* some mobile browsers only allow SW notifications */ }
}
