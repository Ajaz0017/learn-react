import { post } from './api.js';
import { uploadFile } from './upload.js';
import { probeFile } from './media.js';
import { useChat } from '../store/chat.js';
import { meId } from '../store/auth.js';
import { toast } from '../store/ui.js';
import { sendTyping } from './realtime.js';

const MAX_VIDEO_BYTES = 95 * 1024 * 1024; // Cloudinary free plan limit is 100 MB
const jobs = new Map(); // clientId -> retry function

const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function pendingMessage(convId, fields) {
  const clientId = newClientId();
  const msg = {
    id: `tmp-${clientId}`,
    clientId,
    conversationId: convId,
    senderId: meId(),
    createdAt: new Date().toISOString(),
    reactions: [],
    pending: true,
    progress: 0,
    ...fields,
  };
  useChat.getState().addPending(convId, msg);
  return msg;
}

async function run(convId, clientId, task) {
  const chat = useChat.getState();
  jobs.set(clientId, () => run(convId, clientId, task));
  chat.patchPending(convId, clientId, { failed: false, pending: true });
  try {
    const { message } = await task((progress) => chat.patchPending(convId, clientId, { progress }));
    jobs.delete(clientId);
    chat.receive(message);
  } catch (err) {
    console.error(err);
    chat.patchPending(convId, clientId, { failed: true, pending: false });
    toast(err.message || 'Failed to send', 'error');
  }
}

export const retrySend = (clientId) => jobs.get(clientId)?.();
export const discardSend = (convId, clientId) => {
  jobs.delete(clientId);
  useChat.getState().removePending(convId, clientId);
};

const replyFields = (reply) =>
  reply ? { replyToId: reply.id, replyTo: { id: reply.id, senderId: reply.senderId, type: reply.type, body: reply.body } } : {};

export function sendText(convId, text, reply) {
  const body = text.trim();
  if (!body) return;
  sendTyping(convId, true);
  const msg = pendingMessage(convId, { type: 'text', body, ...replyFields(reply) });
  run(convId, msg.clientId, () =>
    post('/messages', { conversationId: convId, type: 'text', body, replyToId: reply?.id, clientId: msg.clientId }),
  );
}

/** Send a photo, video or voice note. extra: { caption, reply, waveform, duration } */
export async function sendMedia(convId, file, { caption, reply, waveform, duration } = {}) {
  const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : 'video';
  if (type === 'video' && file.size > MAX_VIDEO_BYTES) {
    toast('Video is too large (max 95 MB)', 'error');
    return;
  }
  const probe = await probeFile(file);
  const local = { url: probe.url, width: probe.width, height: probe.height, duration: duration ?? probe.duration, waveform };
  const msg = pendingMessage(convId, { type, body: caption || null, local, media: null, ...replyFields(reply) });

  run(convId, msg.clientId, async (onProgress) => {
    let upload = file;
    if (type === 'image' && file.type !== 'image/gif' && file.size > 400 * 1024) {
      const { default: imageCompression } = await import('browser-image-compression');
      upload = await imageCompression(file, { maxSizeMB: 1.2, maxWidthOrHeight: 2048, useWebWorker: true, initialQuality: 0.85 });
    }
    const media = await uploadFile(upload, { kind: 'media', resourceType: type === 'image' ? 'image' : 'video', onProgress });
    return post('/messages', {
      conversationId: convId,
      type,
      body: caption || null,
      replyToId: reply?.id,
      clientId: msg.clientId,
      media: { ...media, duration: media.duration ?? local.duration, waveform },
    });
  });
}

/** Send a snap (photo/video blob from the snap camera). */
export function sendSnap(convId, blob, { kind, caption, viewSeconds, allowReplay }) {
  const msg = pendingMessage(convId, {
    type: 'snap',
    body: caption || null,
    snap: { kind, viewSeconds, allowReplay, viewCount: 0, canOpen: false },
  });
  run(convId, msg.clientId, async (onProgress) => {
    const media = await uploadFile(blob, { kind: 'snap', resourceType: kind === 'video' ? 'video' : 'image', onProgress });
    return post('/messages', {
      conversationId: convId,
      type: 'snap',
      body: caption || null,
      clientId: msg.clientId,
      media,
      snap: { viewSeconds, allowReplay },
    });
  });
}
