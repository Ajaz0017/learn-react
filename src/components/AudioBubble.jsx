import { memo, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { audioUrl, fakeWave } from '../lib/media.js';
import { formatDuration } from '../lib/format.js';

let current = null; // only one voice note plays at a time

export default memo(function AudioBubble({ m, mine }) {
  const media = m.media;
  const local = m.local;
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rate, setRate] = useState(1);
  const [time, setTime] = useState(0);
  const duration = media?.duration || local?.duration || 0;
  const wave = media?.waveform || local?.waveform || fakeWave(m.id);

  useEffect(() => () => ref.current?.pause(), []);

  function toggle(e) {
    e.stopPropagation();
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      if (current && current !== a) current.pause();
      current = a;
      a.playbackRate = rate;
      a.play().catch(() => {});
    } else a.pause();
  }

  function seek(e) {
    e.stopPropagation();
    const a = ref.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const d = Number.isFinite(a.duration) ? a.duration : duration;
    if (d) a.currentTime = p * d;
    setProgress(p);
  }

  function cycleRate(e) {
    e.stopPropagation();
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (ref.current) ref.current.playbackRate = next;
  }

  return (
    <div className="flex w-[min(68vw,260px)] items-center gap-2.5 py-0.5">
      <audio
        ref={ref}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); setTime(0); }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          const d = Number.isFinite(a.duration) ? a.duration : duration;
          setTime(a.currentTime);
          if (d) setProgress(a.currentTime / d);
        }}
      >
        {local?.url && <source src={local.url} />}
        {media?.url && <source src={audioUrl(media)} type="audio/mpeg" />}
        {media?.url && <source src={media.url} />}
      </audio>
      <button
        onClick={toggle}
        onPointerDown={(e) => e.stopPropagation()}
        className={`flex size-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${mine ? 'bg-white text-fuchsia-600' : 'grad text-white'}`}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-8 cursor-pointer items-center gap-[2px]" onClick={seek} onPointerDown={(e) => e.stopPropagation()}>
          {wave.map((v, i) => (
            <span
              key={i}
              className={`w-[3px] flex-1 rounded-full transition-colors ${
                i / wave.length <= progress ? (mine ? 'bg-white' : 'bg-fuchsia-400') : mine ? 'bg-white/40' : 'bg-ink/25'
              }`}
              style={{ height: `${Math.max(14, v * 100)}%` }}
            />
          ))}
        </div>
        <div className={`mt-0.5 flex items-center justify-between text-[11px] ${mine ? 'text-white/80' : 'text-muted'}`}>
          <span>{formatDuration(playing || time ? time : duration)}</span>
          <button onClick={cycleRate} className="rounded-full bg-black/15 px-1.5 font-semibold">{rate}×</button>
        </div>
      </div>
    </div>
  );
});
