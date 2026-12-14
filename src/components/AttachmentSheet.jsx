import { useEffect, useMemo, useState } from 'react';
import { Send, X } from 'lucide-react';
import Sheet from './Sheet.jsx';

export default function AttachmentSheet({ files, onClose, onSend }) {
  const [caption, setCaption] = useState('');
  const [list, setList] = useState([]);

  useEffect(() => {
    setList(files || []);
    setCaption('');
  }, [files]);

  const previews = useMemo(() => list.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [list]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  return (
    <Sheet open={Boolean(files?.length) && list.length > 0} onClose={onClose}>
      <p className="mb-3 px-1 font-semibold">
        Send {list.length} {list.length === 1 ? 'item' : 'items'}
      </p>
      <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
        {previews.map(({ file, url }, i) => (
          <div key={url} className="relative h-52 shrink-0 snap-center overflow-hidden rounded-3xl bg-black/30" style={{ width: list.length === 1 ? '100%' : '11rem' }}>
            {file.type.startsWith('video/') ? (
              <video src={url} className="size-full object-cover" muted playsInline autoPlay loop />
            ) : (
              <img src={url} alt="" className="size-full object-cover" />
            )}
            <button
              onClick={() => setList(list.filter((_, j) => j !== i))}
              className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-black/55 text-white"
              aria-label="Remove"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          className="field rounded-full py-3"
          placeholder="Add a caption…"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSend(list, caption)}
        />
        <button
          onClick={() => onSend(list, caption)}
          className="grad flex size-12 shrink-0 items-center justify-center rounded-full text-white shadow-lg shadow-fuchsia-600/40 transition active:scale-90"
          aria-label="Send"
        >
          <Send className="size-5" />
        </button>
      </div>
    </Sheet>
  );
}
