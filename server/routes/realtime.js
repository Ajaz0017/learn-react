import { one } from '../db.js';
import { fail, readBody, send } from '../http.js';
import { requireUser } from '../auth.js';
import { getPusher, PRESENCE_CHANNEL, userChannel } from '../pusher.js';

async function pusherAuth(req, res) {
  const me = requireUser(req);
  const pusher = getPusher() || fail(503, 'Realtime is not configured');
  const body = await readBody(req);
  const socketId = String(body.socket_id || '');
  const channel = String(body.channel_name || '');
  if (!/^\d+\.\d+$/.test(socketId)) fail(400, 'Invalid socket id');

  if (channel === userChannel(me.id)) {
    return send(res, 200, pusher.authorizeChannel(socketId, channel));
  }
  if (channel === PRESENCE_CHANNEL) {
    const user = await one('UPDATE users SET last_seen = now() WHERE id = $1 RETURNING display_name', [me.id]);
    return send(
      res,
      200,
      pusher.authorizeChannel(socketId, channel, { user_id: String(me.id), user_info: { name: user?.display_name } }),
    );
  }
  fail(403, 'Forbidden channel');
}

/** Called when the tab is hidden/closed so "last seen" is accurate. */
async function heartbeat(req, res) {
  const me = requireUser(req);
  await one('UPDATE users SET last_seen = now() WHERE id = $1 RETURNING id', [me.id]);
  send(res, 200, { ok: true });
}

export default [
  ['POST', '/realtime/auth', pusherAuth],
  ['POST', '/realtime/heartbeat', heartbeat],
];
