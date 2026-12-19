// Every /api/* request is rewritten here by vercel.json (with the original path in ?__path=),
// because a [...catch-all] file only matches one path segment outside Next.js.
import { handle } from '../server/router.js';

export default function handler(req, res) {
  return handle(req, res);
}
