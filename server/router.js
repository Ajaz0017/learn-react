import { HttpError, send } from './http.js';
import auth from './routes/auth.js';
import users from './routes/users.js';
import conversations from './routes/conversations.js';
import messages from './routes/messages.js';
import media from './routes/media.js';
import realtime from './routes/realtime.js';

const routes = [...auth, ...users, ...conversations, ...messages, ...media, ...realtime].map(([method, path, handler]) => {
  const keys = [];
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$',
  );
  return { method, pattern, keys, handler };
});

export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  // On Vercel, vercel.json rewrites /api/<path> to /api?__path=<path>; locally the path is used as-is.
  const rewritten = url.searchParams.get('__path');
  url.searchParams.delete('__path');
  const path = rewritten != null ? `/${rewritten.replace(/^\/+/, '')}` : url.pathname.replace(/^\/api/, '') || '/';
  try {
    let pathMatched = false;
    for (const r of routes) {
      const m = r.pattern.exec(path);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== req.method) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      return await r.handler(req, res, params, url);
    }
    send(res, pathMatched ? 405 : 404, { error: pathMatched ? 'Method not allowed' : 'Not found' });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message });
    console.error(err);
    send(res, 500, { error: 'Something went wrong' });
  }
}
