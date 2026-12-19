import { query, one } from './db.js';
import { fail } from './http.js';
import { withSignedUrls } from './cloudinary.js';

export const publicUser = (u) =>
  u && {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    lastSeen: u.last_seen,
  };

export async function assertMember(conversationId, userId) {
  const row = await one(
    'SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
    [conversationId, userId],
  );
  if (!row) fail(404, 'Conversation not found');
}

export async function memberIds(conversationId) {
  const rows = await query('SELECT user_id FROM conversation_members WHERE conversation_id = $1', [conversationId]);
  return rows.map((r) => r.user_id);
}

/** Columns needed to render a message (alias "m" = messages, "s" = snaps). */
export const MESSAGE_SELECT = `
  SELECT m.id, m.conversation_id, m.sender_id, m.type, m.body, m.media_meta, m.reply_to_id,
         m.client_id, m.created_at, m.deleted_at,
         COALESCE((SELECT json_agg(json_build_object('userId', r.user_id, 'emoji', r.emoji) ORDER BY r.created_at)
                   FROM message_reactions r WHERE r.message_id = m.id), '[]'::json) AS reactions,
         (SELECT json_build_object('id', p.id, 'senderId', p.sender_id, 'type', p.type,
                                   'body', CASE WHEN p.deleted_at IS NULL THEN p.body END,
                                   'deleted', p.deleted_at IS NOT NULL)
            FROM messages p WHERE p.id = m.reply_to_id) AS reply_to,
         s.resource_type AS snap_resource_type, s.view_seconds AS snap_view_seconds,
         s.allow_replay AS snap_allow_replay, s.view_count AS snap_view_count, s.opened_at AS snap_opened_at,
         s.saved_at AS snap_saved_at, s.saved_by AS snap_saved_by, s.media_deleted AS snap_media_deleted
    FROM messages m
    LEFT JOIN snaps s ON s.message_id = m.id`;

export function serializeMessage(r) {
  const deleted = Boolean(r.deleted_at);
  const msg = {
    id: r.id,
    conversationId: r.conversation_id,
    senderId: r.sender_id,
    type: r.type,
    body: deleted ? null : r.body,
    media: deleted || r.type === 'snap' ? null : withSignedUrls(r.media_meta, r.type),
    replyTo: r.reply_to,
    clientId: r.client_id,
    createdAt: r.created_at,
    deleted,
    reactions: deleted ? [] : r.reactions || [],
  };
  if (r.type === 'snap' && !deleted) {
    const maxViews = r.snap_allow_replay ? 2 : 1;
    const saved = Boolean(r.snap_saved_at) && !r.snap_media_deleted;
    msg.snap = {
      kind: r.snap_resource_type,
      viewSeconds: r.snap_view_seconds,
      allowReplay: r.snap_allow_replay,
      viewCount: r.snap_view_count,
      openedAt: r.snap_opened_at,
      // Saved snaps stay in the chat and anyone in it can open them again.
      saved,
      savedBy: saved ? r.snap_saved_by : null,
      canOpen: saved || (r.snap_view_count < maxViews && !r.snap_media_deleted),
    };
  }
  return msg;
}

export async function loadMessage(id) {
  const row = await one(`${MESSAGE_SELECT} WHERE m.id = $1`, [id]);
  return row ? serializeMessage(row) : null;
}
