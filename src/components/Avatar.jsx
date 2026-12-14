import { memo } from 'react';

const GRADS = [
  'from-pink-500 to-rose-500',
  'from-fuchsia-500 to-purple-600',
  'from-violet-500 to-indigo-500',
  'from-sky-500 to-cyan-400',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500',
];

export default memo(function Avatar({ user, size = 44, online = false, ring = false }) {
  const initials = (user?.displayName || user?.username || '?')
    .split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const grad = GRADS[(user?.id || 0) % GRADS.length];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className={`size-full rounded-full ${ring ? 'grad p-[2px]' : ''}`}>
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl.replace('/upload/', `/upload/f_auto,q_auto,c_fill,g_face,w_${size * 2},h_${size * 2}/`)}
            alt=""
            className="size-full rounded-full object-cover"
            loading="lazy"
          />
        ) : (
          <div
            className={`flex size-full items-center justify-center rounded-full bg-linear-to-br ${grad} font-bold text-white`}
            style={{ fontSize: size * 0.38 }}
          >
            {initials}
          </div>
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 right-0 block rounded-full border-2 border-app bg-emerald-400"
          style={{ width: size * 0.3, height: size * 0.3 }}
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60" />
        </span>
      )}
    </div>
  );
});
