import { motion } from 'framer-motion';

const EMOJIS = '😀 😂 🥹 😊 😍 🥰 😘 😚 😋 😜 🤪 😎 🤩 🥳 😏 😌 😴 🤤 🤗 🤭 🫣 🤔 🙄 😬 😢 😭 😤 😡 🥺 😳 😱 🤯 ❤️ 🩷 💜 💖 💕 💞 💗 💓 💘 💋 🫶 👍 👎 👏 🙌 🙏 🤞 ✌️ 👌 🤌 💪 🔥 ✨ ⭐ 🌙 ☀️ 🌹 🌸 🍫 🍕 ☕ 🎉 🎁 💍 🏠 🚗 ✈️ 🐶 🐱 🧸 💯'.split(' ');

export default function EmojiPicker({ onPick }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
      className="glass glass-strong absolute bottom-full left-2 right-2 mb-2 grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto rounded-3xl p-2 shadow-2xl md:left-auto md:w-96"
      onPointerDown={(e) => e.preventDefault()}
    >
      {EMOJIS.map((e) => (
        <button key={e} type="button" onClick={() => onPick(e)} className="rounded-xl p-1.5 text-2xl transition hover:bg-glass active:scale-75">
          {e}
        </button>
      ))}
    </motion.div>
  );
}
