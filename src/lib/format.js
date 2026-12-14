const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (d) => Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);

export const formatTime = (iso) => timeFmt.format(new Date(iso));

export function dayLabel(iso) {
  const d = new Date(iso);
  const n = daysAgo(d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n < 7) return weekdayFmt.format(d);
  return dateFmt.format(d);
}

export const sameDay = (a, b) => startOfDay(new Date(a)) === startOfDay(new Date(b));

export function listTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const n = daysAgo(d);
  if (n === 0) return timeFmt.format(d);
  if (n === 1) return 'Yesterday';
  if (n < 7) return weekdayFmt.format(d).slice(0, 3);
  return shortDateFmt.format(d);
}

export function lastSeenLabel(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'last seen just now';
  if (diff < 3600) return `last seen ${Math.floor(diff / 60)}m ago`;
  const d = new Date(iso);
  if (daysAgo(d) === 0) return `last seen today at ${timeFmt.format(d)}`;
  if (daysAgo(d) === 1) return `last seen yesterday at ${timeFmt.format(d)}`;
  return `last seen ${shortDateFmt.format(d)}`;
}

export function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function previewText(m, meId) {
  if (!m) return '';
  if (m.deleted) return 'Message unsent';
  const prefix = m.senderId === meId ? 'You: ' : '';
  switch (m.type) {
    case 'image': return `${prefix}📷 ${m.body || 'Photo'}`;
    case 'video': return `${prefix}🎥 ${m.body || 'Video'}`;
    case 'audio': return `${prefix}🎤 Voice message`;
    case 'snap': return m.senderId === meId ? 'You sent a snap 👻' : '👻 New snap';
    default: return prefix + (m.body || '');
  }
}
