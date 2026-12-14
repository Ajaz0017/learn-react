import Pusher from 'pusher';

let _pusher = null;
export function getPusher() {
  if (_pusher) return _pusher;
  const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } = process.env;
  if (!PUSHER_APP_ID || !PUSHER_KEY || !PUSHER_SECRET) return null;
  _pusher = new Pusher({
    appId: PUSHER_APP_ID,
    key: PUSHER_KEY,
    secret: PUSHER_SECRET,
    cluster: PUSHER_CLUSTER || 'ap2',
    useTLS: true,
  });
  return _pusher;
}

export const userChannel = (id) => `private-user-${id}`;
export const PRESENCE_CHANNEL = 'presence-online';

/** Send an event to each user's private channel. Never throws. */
export async function notify(userIds, event, data) {
  const pusher = getPusher();
  if (!pusher || !userIds.length) return;
  try {
    await pusher.trigger(userIds.map(userChannel), event, data);
  } catch (err) {
    console.error('Pusher trigger failed:', err?.message || err);
  }
}
