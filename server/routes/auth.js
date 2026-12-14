import bcrypt from 'bcryptjs';
import { timingSafeEqual } from 'node:crypto';
import { one, query } from '../db.js';
import { fail, readBody, send } from '../http.js';
import { clearAuthCookie, requireUser, setAuthCookie } from '../auth.js';
import { publicUser } from '../shared.js';

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

function codeMatches(given) {
  const expected = process.env.SIGNUP_CODE;
  if (!expected) fail(503, 'Sign up is disabled (SIGNUP_CODE not set)');
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function signup(req, res) {
  const { username: rawUsername, displayName, password, code } = await readBody(req);
  if (!codeMatches(code)) fail(403, 'Invalid secret code');
  const username = String(rawUsername || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) fail(400, 'Username: 3-20 chars, letters, numbers, _ or .');
  if (!password || String(password).length < 6) fail(400, 'Password must be at least 6 characters');
  const name = String(displayName || '').trim().slice(0, 40) || username;

  const hash = await bcrypt.hash(String(password), 10);
  const user = await one(
    `INSERT INTO users (username, display_name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (username) DO NOTHING RETURNING *`,
    [username, name, hash],
  );
  if (!user) fail(409, 'Username already taken');
  setAuthCookie(req, res, user);
  send(res, 201, { user: publicUser(user) });
}

async function login(req, res) {
  const { username, password } = await readBody(req);
  const user = await one('SELECT * FROM users WHERE username = $1', [String(username || '').trim().toLowerCase()]);
  const ok = user && (await bcrypt.compare(String(password || ''), user.password_hash));
  if (!ok) fail(401, 'Wrong username or password');
  setAuthCookie(req, res, user);
  send(res, 200, { user: publicUser(user) });
}

async function logout(req, res) {
  clearAuthCookie(req, res);
  send(res, 200, { ok: true });
}

async function me(req, res) {
  const { id } = requireUser(req);
  const user = await one('UPDATE users SET last_seen = now() WHERE id = $1 RETURNING *', [id]);
  if (!user) fail(401, 'Account not found');
  send(res, 200, {
    user: publicUser(user),
    realtime: Boolean(process.env.PUSHER_KEY),
  });
}

async function changePassword(req, res) {
  const { id } = requireUser(req);
  const { currentPassword, newPassword } = await readBody(req);
  const user = await one('SELECT password_hash FROM users WHERE id = $1', [id]);
  if (!user || !(await bcrypt.compare(String(currentPassword || ''), user.password_hash))) {
    fail(400, 'Current password is wrong');
  }
  if (!newPassword || String(newPassword).length < 6) fail(400, 'New password must be at least 6 characters');
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(String(newPassword), 10), id]);
  send(res, 200, { ok: true });
}

export default [
  ['POST', '/auth/signup', signup],
  ['POST', '/auth/login', login],
  ['POST', '/auth/logout', logout],
  ['GET', '/auth/me', me],
  ['POST', '/auth/password', changePassword],
];
