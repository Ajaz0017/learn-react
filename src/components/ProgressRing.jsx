export default function ProgressRing({ value = 0, size = 48, stroke = 4, className = '' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className={`-rotate-90 ${className}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="rgb(0 0 0 / 0.35)" stroke="rgb(255 255 255 / 0.25)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="white"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0.03, value))}
        style={{ transition: 'stroke-dashoffset 0.2s ease' }}
      />
    </svg>
  );
}
