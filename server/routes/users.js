import { one, query } from '../db.js';
import { fail, readBody, send } from '../http.js';
import { requireUser } from '../auth.js';
import { publicUser } from '../shared.js';

async function list(req, res) {
  const me = requireUser(req);
  const rows = await query('SELECT * FROM users WHERE id <> $1 ORDER BY display_name', [me.id]);
  send(res, 200, { users: rows.map(publicUser) });
}

async function updateMe(req, res) {
  const me = requireUser(req);
  const { displayName, avatarUrl } = await readBody(req);
  const name = displayName === undefined ? null : String(displayName).trim().slice(0, 40);
  if (name === '') fail(400, 'Name cannot be empty');
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (avatarUrl && !String(avatarUrl).startsWith(`https://res.cloudinary.com/${cloud}/`)) {
    fail(400, 'Invalid avatar URL');
  }
  const user = await one(
    `UPDATE users SET display_name = COALESCE($2, display_name),
                      avatar_url = CASE WHEN $3::boolean THEN $4 ELSE avatar_url END
      WHERE id = $1 RETURNING *`,
    [me.id, name, avatarUrl !== undefined, avatarUrl || null],
  );
  send(res, 200, { user: publicUser(user) });
}

export default [
  ['GET', '/users', list],
  ['PATCH', '/users/me', updateMe],
];
