import { one, query } from '../db.js';
import { fail, readBody, send, toInt } from '../http.js';
import { requireUser } from '../auth.js';
import { assertMember, memberIds, MESSAGE_SELECT, serializeMessage } from '../shared.js';
import { notify } from '../pusher.js';

const CONVERSATION_SELECT = `
  SELECT c.id, me.last_read_message_id AS my_last_read,
         (SELECT json_agg(json_build_object(
                   'id', u.id, 'username', u.username, 'displayName', u.display_name,
                   'avatarUrl', u.avatar_url, 'lastSeen', u.last_seen, 'lastRead', cm.last_read_message_id))
            FROM conversation_members cm JOIN users u ON u.id = cm.user_id
           WHERE cm.conversation_id = c.id AND cm.user_id <> $1) AS members,
         (SELECT json_build_object('id', m.id, 'senderId', m.sender_id, 'type', m.type,
                                   'body', CASE WHEN m.deleted_at IS NULL THEN m.body END,
                                   'deleted', m.deleted_at IS NOT NULL, 'createdAt', m.created_at)
            FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
         (SELECT count(*)::int FROM messages m
           WHERE m.conversation_id = c.id AND m.sender_id <> $1
             AND m.id > me.last_read_message_id AND m.deleted_at IS NULL) AS unread
    FROM conversation_members me
    JOIN conversations c ON c.id = me.conversation_id
   WHERE me.user_id = $1`;

const serializeConversation = (r) => ({
  id: r.id,
  members: r.members || [],
  lastMessage: r.last_message,
  unread: r.unread,
  myLastRead: r.my_last_read,
});

async function list(req, res) {
  const me = requireUser(req);
  const rows = await query(CONVERSATION_SELECT, [me.id]);
  const conversations = rows.map(serializeConversation).sort(
    (a, b) => (b.lastMessage?.id || 0) - (a.lastMessage?.id || 0) || b.id - a.id,
  );
  send(res, 200, { conversations });
}

async function get(req, res, { id }) {
  const me = requireUser(req);
  const row = await one(`${CONVERSATION_SELECT} AND c.id = $2`, [me.id, toInt(id)]);
  if (!row) fail(404, 'Conversation not found');
  send(res, 200, { conversation: serializeConversation(row) });
}

/** Find or create a 1-to-1 conversation with another user. */
async function openDirect(req, res) {
  const me = requireUser(req);
  const { userId } = await readBody(req);
  const other = toInt(userId);
  if (!other || other === me.id) fail(400, 'Pick another user');
  if (!(await one('SELECT 1 FROM users WHERE id = $1', [other]))) fail(404, 'User not found');

  const key = [me.id, other].sort((a, b) => a - b).join(':');
  const conv = await one(
    `WITH ins AS (
       INSERT INTO conversations (is_direct, direct_key) VALUES (TRUE, $1)
       ON CONFLICT (direct_key) DO NOTHING RETURNING id
     ), conv AS (
       SELECT id FROM ins UNION ALL SELECT id FROM conversations WHERE direct_key = $1
     ), mem AS (
       INSERT INTO conversation_members (conversation_id, user_id)
       SELECT (SELECT id FROM conv LIMIT 1), x FROM unnest($2::int[]) AS x
       ON CONFLICT DO NOTHING
     )
     SELECT id FROM conv LIMIT 1`,
    [key, [me.id, other]],
  );
  const row = await one(`${CONVERSATION_SELECT} AND c.id = $2`, [me.id, conv.id]);
  send(res, 200, { conversation: serializeConversation(row) });
}

async function messages(req, res, { id }, url) {
  const me = requireUser(req);
  const convId = toInt(id);
  await assertMember(convId, me.id);
  const limit = Math.min(toInt(url.searchParams.get('limit')) || 40, 100);
  const before = toInt(url.searchParams.get('before'));
  const after = toInt(url.searchParams.get('after'));

  let rows;
  if (after) {
    rows = await query(`${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND m.id > $2 ORDER BY m.id ASC LIMIT $3`, [convId, after, limit]);
  } else {
    rows = await query(
      `${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND ($2::int IS NULL OR m.id < $2) ORDER BY m.id DESC LIMIT $3`,
      [convId, before, limit + 1],
    );
    rows.reverse();
  }
  const hasMore = !after && rows.length > limit;
  if (hasMore) rows.shift();
  send(res, 200, { messages: rows.map(serializeMessage), hasMore });
}

async function markRead(req, res, { id }) {
  const me = requireUser(req);
  const convId = toInt(id);
  const { messageId } = await readBody(req);
  const msgId = toInt(messageId);
  if (!msgId) fail(400, 'messageId required');
  const row = await one(
    `UPDATE conversation_members SET last_read_message_id = GREATEST(last_read_message_id, $3)
      WHERE conversation_id = $1 AND user_id = $2 RETURNING last_read_message_id`,
    [convId, me.id, msgId],
  );
  if (!row) fail(404, 'Conversation not found');
  const others = (await memberIds(convId)).filter((u) => u !== me.id);
  await notify(others, 'read', { conversationId: convId, userId: me.id, messageId: row.last_read_message_id });
  send(res, 200, { lastRead: row.last_read_message_id });
}

async function typing(req, res, { id }) {
  const me = requireUser(req);
  const convId = toInt(id);
  const members = await memberIds(convId);
  if (!members.includes(me.id)) fail(404, 'Conversation not found');
  const { stop } = await readBody(req);
  await notify(members.filter((u) => u !== me.id), 'typing', { conversationId: convId, userId: me.id, stop: Boolean(stop) });
  send(res, 200, { ok: true });
}

export default [
  ['GET', '/conversations', list],
  ['POST', '/conversations', openDirect],
  ['GET', '/conversations/:id', get],
  ['GET', '/conversations/:id/messages', messages],
  ['POST', '/conversations/:id/read', markRead],
  ['POST', '/conversations/:id/typing', typing],
];
