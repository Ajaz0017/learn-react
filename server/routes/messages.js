import { one, query } from '../db.js';
import { fail, readBody, send, toInt } from '../http.js';
import { requireUser } from '../auth.js';
import { loadMessage, memberIds } from '../shared.js';
import { notify } from '../pusher.js';
import { destroyMedia, userFolder } from '../cloudinary.js';

const TYPES = new Set(['text', 'image', 'video', 'audio', 'snap']);
const MAX_TEXT = 3000;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/** Media must be an upload that this user just made into their own Cloudinary folder. */
function validateMedia(media, userId, type) {
  if (!media || typeof media !== 'object') fail(400, 'media required');
  const publicId = String(media.publicId || '');
  if (!publicId.startsWith(`${userFolder(userId)}/`)) fail(400, 'Invalid media');
  const resourceType = media.resourceType === 'image' ? 'image' : 'video';
  if (type === 'image' && resourceType !== 'image') fail(400, 'Expected an image');
  if ((type === 'video' || type === 'audio') && resourceType !== 'video') fail(400, 'Expected a video/audio file');
  const url = String(media.url || '');
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (type !== 'snap' && !url.startsWith(`https://res.cloudinary.com/${cloud}/`)) fail(400, 'Invalid media URL');
  // Private uploads keep no URL in the database; signed URLs are made fresh for each response.
  const isPrivate = url.includes('/authenticated/');
  return {
    publicId,
    resourceType,
    private: isPrivate || undefined,
    url: type === 'snap' || isPrivate ? null : url,
    width: num(media.width),
    height: num(media.height),
    duration: num(media.duration),
    bytes: num(media.bytes),
    format: media.format ? String(media.format).slice(0, 10) : null,
    waveform: Array.isArray(media.waveform) ? media.waveform.slice(0, 64).map((n) => Math.max(0, Math.min(1, Number(n) || 0))) : undefined,
  };
}

async function create(req, res) {
  const me = requireUser(req);
  const b = await readBody(req);
  const convId = toInt(b.conversationId);
  const type = TYPES.has(b.type) ? b.type : fail(400, 'Invalid type');
  const members = await memberIds(convId);
  if (!members.includes(me.id)) fail(404, 'Conversation not found');

  const body = b.body ? String(b.body).slice(0, MAX_TEXT) : null;
  if (type === 'text' && !body?.trim()) fail(400, 'Message is empty');
  const media = type === 'text' ? null : validateMedia(b.media, me.id, type);
  const replyTo = toInt(b.replyToId);
  const clientId = b.clientId ? String(b.clientId).slice(0, 64) : null;

  const params = [convId, me.id, type, body, type === 'snap' || !media ? null : JSON.stringify(media), replyTo, clientId];
  let row;
  if (type === 'snap') {
    const viewSeconds = [3, 5, 10, 15].includes(Number(b.snap?.viewSeconds)) ? Number(b.snap.viewSeconds) : null;
    row = await one(
      `WITH m AS (
         INSERT INTO messages (conversation_id, sender_id, type, body, media_meta, reply_to_id, client_id)
         VALUES ($1, $2, $3, $4, $5, (SELECT id FROM messages WHERE id = $6 AND conversation_id = $1), $7)
         RETURNING id
       ), s AS (
         INSERT INTO snaps (message_id, public_id, resource_type, view_seconds, allow_replay)
         SELECT id, $8, $9, $10, $11 FROM m
       )
       SELECT id FROM m`,
      [...params, media.publicId, media.resourceType, viewSeconds, Boolean(b.snap?.allowReplay)],
    );
  } else {
    row = await one(
      `INSERT INTO messages (conversation_id, sender_id, type, body, media_meta, reply_to_id, client_id)
       VALUES ($1, $2, $3, $4, $5, (SELECT id FROM messages WHERE id = $6 AND conversation_id = $1), $7)
       RETURNING id`,
      params,
    );
  }
  // Sender has obviously read everything up to their own message.
  const [message] = await Promise.all([
    loadMessage(row.id),
    query('UPDATE conversation_members SET last_read_message_id = $3 WHERE conversation_id = $1 AND user_id = $2', [convId, me.id, row.id]),
  ]);
  await notify(members, 'message:new', message);
  send(res, 201, { message });
}

async function react(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const { emoji } = await readBody(req);
  const e = String(emoji || '').slice(0, 16);
  const msg = await one('SELECT conversation_id, deleted_at FROM messages WHERE id = $1', [msgId]);
  if (!msg || msg.deleted_at) fail(404, 'Message not found');
  const members = await memberIds(msg.conversation_id);
  if (!members.includes(me.id)) fail(404, 'Message not found');

  const existing = await one('SELECT emoji FROM message_reactions WHERE message_id = $1 AND user_id = $2', [msgId, me.id]);
  if (!e || existing?.emoji === e) {
    await query('DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2', [msgId, me.id]);
  } else {
    await query(
      `INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3)
       ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = now()`,
      [msgId, me.id, e],
    );
  }
  const message = await loadMessage(msgId);
  await notify(members, 'message:update', message);
  send(res, 200, { message });
}

async function remove(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const msg = await one(
    `SELECT m.*, s.public_id AS snap_public_id, s.resource_type AS snap_resource_type, s.media_deleted
       FROM messages m LEFT JOIN snaps s ON s.message_id = m.id WHERE m.id = $1`,
    [msgId],
  );
  if (!msg || msg.sender_id !== me.id) fail(404, 'Message not found');
  if (!msg.deleted_at) {
    await query('UPDATE messages SET deleted_at = now() WHERE id = $1', [msgId]);
    if (msg.media_meta?.publicId) {
      await destroyMedia(msg.media_meta.publicId, msg.media_meta.resourceType, msg.media_meta.private ? 'authenticated' : 'upload');
    }
    if (msg.snap_public_id && !msg.media_deleted) {
      await destroyMedia(msg.snap_public_id, msg.snap_resource_type, 'authenticated');
      await query('UPDATE snaps SET media_deleted = TRUE WHERE message_id = $1', [msgId]);
    }
  }
  const message = await loadMessage(msgId);
  await notify(await memberIds(msg.conversation_id), 'message:update', message);
  send(res, 200, { message });
}

export default [
  ['POST', '/messages', create],
  ['POST', '/messages/:id/react', react],
  ['DELETE', '/messages/:id', remove],
];
