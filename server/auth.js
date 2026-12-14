import jwt from 'jsonwebtoken';
import { parseCookie, stringifySetCookie } from 'cookie';
import { fail } from './http.js';

const COOKIE = 'cc_token';
const MAX_AGE = 60 * 60 * 24 * 60; // 60 days

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error('JWT_SECRET must be set (16+ chars)');
  return s;
}

const isSecure = (req) =>
  Boolean(process.env.VERCEL) || req.headers['x-forwarded-proto'] === 'https';

export function setAuthCookie(req, res, user) {
  const token = jwt.sign({ sub: user.id, u: user.username }, secret(), { expiresIn: MAX_AGE });
  res.setHeader(
    'Set-Cookie',
    stringifySetCookie({
      name: COOKIE,
      value: token,
      httpOnly: true,
      secure: isSecure(req),
      sameSite: 'lax',
      path: '/',
      maxAge: MAX_AGE,
    }),
  );
}

export function clearAuthCookie(req, res) {
  res.setHeader(
    'Set-Cookie',
    stringifySetCookie({ name: COOKIE, value: '', httpOnly: true, secure: isSecure(req), sameSite: 'lax', path: '/', maxAge: 0 }),
  );
}

/** Returns { id, username } or throws 401. */
export function requireUser(req) {
  const token = parseCookie(req.headers.cookie || '')[COOKIE];
  if (!token) fail(401, 'Not logged in');
  try {
    const payload = jwt.verify(token, secret());
    return { id: Number(payload.sub), username: payload.u };
  } catch {
    fail(401, 'Session expired');
  }
}
