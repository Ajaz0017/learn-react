import { one, query } from '../db.js';
import { fail, readBody, send, toInt } from '../http.js';
import { requireUser } from '../auth.js';
import { destroyMedia, getCloudinary, userFolder } from '../cloudinary.js';
import { loadMessage, memberIds } from '../shared.js';
import { notify } from '../pusher.js';

const KINDS = new Set(['media', 'snap', 'avatar']);

/** Signed params so the browser can upload straight to Cloudinary. */
async function sign(req, res) {
  const me = requireUser(req);
  const { kind } = await readBody(req);
  if (!KINDS.has(kind)) fail(400, 'Invalid upload kind');
  const cloudinary = getCloudinary();
  const params = {
    folder: `${userFolder(me.id)}/${kind}`,
    timestamp: Math.round(Date.now() / 1000),
  };
  // Chat photos/videos/voice notes and snaps are private: only signed URLs can load them.
  if (kind !== 'avatar') params.type = 'authenticated';
  const signature = cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET);
  send(res, 200, {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    signature,
    ...params,
  });
}

async function loadSnap(id, userId) {
  const snap = await one(
    `SELECT s.*, m.sender_id, m.conversation_id, m.deleted_at
       FROM snaps s JOIN messages m ON m.id = s.message_id WHERE s.message_id = $1`,
    [id],
  );
  if (!snap || snap.deleted_at) fail(404, 'Snap not found');
  const members = await memberIds(snap.conversation_id);
  if (!members.includes(userId)) fail(404, 'Snap not found');
  return { snap, members };
}

/** Receiver opens a snap: counts a view and returns a short-lived signed URL. */
async function open(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const { snap, members } = await loadSnap(msgId, me.id);
  const maxViews = snap.allow_replay ? 2 : 1;
  const saved = Boolean(snap.saved_at) && !snap.media_deleted;
  let viewsLeft = null;

  if (!saved) {
    if (snap.sender_id === me.id) fail(403, "You can't open your own snap");
    const updated = await one(
      `UPDATE snaps SET view_count = view_count + 1, opened_at = COALESCE(opened_at, now())
        WHERE message_id = $1 AND view_count < $2 AND media_deleted = FALSE RETURNING view_count`,
      [msgId, maxViews],
    );
    if (!updated) fail(410, 'This snap has already been opened');
    viewsLeft = maxViews - updated.view_count;
  }

  const cloudinary = getCloudinary();
  const isVideo = snap.resource_type === 'video';
  const url = cloudinary.url(snap.public_id, {
    resource_type: snap.resource_type,
    type: 'authenticated',
    sign_url: true,
    secure: true,
    format: isVideo ? 'mp4' : 'jpg',
    transformation: isVideo ? [{ quality: 'auto' }] : [{ quality: 'auto', width: 1440, crop: 'limit' }],
  });

  const message = await loadMessage(msgId);
  if (!saved) await notify(members, 'message:update', message);
  send(res, 200, {
    url,
    kind: snap.resource_type,
    viewSeconds: saved ? null : snap.view_seconds,
    caption: message.body,
    viewsLeft,
    saved,
    message,
  });
}

/** Viewer closed the snap: delete the file once no views are left. */
async function done(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const { snap } = await loadSnap(msgId, me.id);
  const maxViews = snap.allow_replay ? 2 : 1;
  if (!snap.saved_at && snap.sender_id !== me.id && snap.view_count >= maxViews && !snap.media_deleted) {
    await destroyMedia(snap.public_id, snap.resource_type, 'authenticated');
    await query('UPDATE snaps SET media_deleted = TRUE WHERE message_id = $1', [msgId]);
  }
  send(res, 200, { ok: true });
}

/** Keep a snap in the chat. Only possible while its file still exists (i.e. while/before viewing). */
async function save(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const { snap, members } = await loadSnap(msgId, me.id);
  if (snap.media_deleted) fail(410, 'This snap is already gone');
  if (!snap.saved_at) {
    await query('UPDATE snaps SET saved_at = now(), saved_by = $2 WHERE message_id = $1', [msgId, me.id]);
  }
  const message = await loadMessage(msgId);
  await notify(members, 'message:update', message);
  send(res, 200, { message });
}

/** Un-save: the snap disappears for good (file deleted). */
async function unsave(req, res, { id }) {
  const me = requireUser(req);
  const msgId = toInt(id);
  const { snap, members } = await loadSnap(msgId, me.id);
  if (!snap.saved_at) fail(400, 'This snap is not saved');
  if (snap.saved_by !== me.id && snap.sender_id !== me.id) fail(403, 'Only the person who saved it can unsave it');
  await query('UPDATE snaps SET saved_at = NULL, saved_by = NULL WHERE message_id = $1', [msgId]);
  const maxViews = snap.allow_replay ? 2 : 1;
  // Already viewed (or receiver never opened it but it's being un-saved by them) -> delete the file.
  if (snap.view_count >= maxViews && !snap.media_deleted) {
    await destroyMedia(snap.public_id, snap.resource_type, 'authenticated');
    await query('UPDATE snaps SET media_deleted = TRUE WHERE message_id = $1', [msgId]);
  }
  const message = await loadMessage(msgId);
  await notify(members, 'message:update', message);
  send(res, 200, { message });
}

export default [
  ['POST', '/upload/sign', sign],
  ['POST', '/snaps/:id/open', open],
  ['POST', '/snaps/:id/done', done],
  ['POST', '/snaps/:id/save', save],
  ['POST', '/snaps/:id/unsave', unsave],
];
