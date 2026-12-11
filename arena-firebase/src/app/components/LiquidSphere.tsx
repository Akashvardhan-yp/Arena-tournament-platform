import { useId } from 'react';

export default function LiquidSphere({
  percent,
  value,
  caption,
}: {
  percent: number;
  value: string | number;
  caption: string;
}) {
  const id = useId().replace(/:/g, '');
  const pct = Math.max(0, Math.min(100, percent));
  const size = 128;
  const top = size - (size * pct) / 100;
  const full = pct >= 100;

  return (
    <div className="relative h-32 w-32 shrink-0">
      <style>{`
        @keyframes liq-wave-${id} { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes liq-bob-${id} { 0%,100% { transform: translateY(0); } 50% { transform: translateY(3px); } }
        @keyframes liq-glow-${id} { 0%,100% { opacity: .5; } 50% { opacity: 1; } }
      `}</style>

      <div
        className="absolute inset-0 rounded-full shadow-brand"
        style={{
          animation: full ? `liq-glow-${id} 2s ease-in-out infinite` : undefined,
        }}
      />

      <div className="absolute inset-0 overflow-hidden rounded-full border-4 border-primary/30 bg-card">
        <div
          className="absolute left-0 w-full transition-all duration-1000 ease-out"
          style={{ top, height: size + 20 }}
        >
          <div style={{ animation: `liq-bob-${id} 3s ease-in-out infinite` }}>
            <svg
              viewBox="0 0 256 20"
              preserveAspectRatio="none"
              className="block h-4 w-[200%]"
              style={{ animation: `liq-wave-${id} 3.5s linear infinite` }}
            >
              <path
                d="M0 10 Q 32 0 64 10 T 128 10 T 192 10 T 256 10 V 20 H 0 Z"
                style={{ fill: 'var(--brand-from)' }}
                opacity="0.55"
              />
            </svg>
            <svg
              viewBox="0 0 256 20"
              preserveAspectRatio="none"
              className="-mt-[15px] block h-4 w-[200%]"
              style={{ animation: `liq-wave-${id} 5s linear infinite reverse` }}
            >
              <path
                d="M0 10 Q 32 20 64 10 T 128 10 T 192 10 T 256 10 V 20 H 0 Z"
                style={{ fill: 'var(--brand-via)' }}
              />
            </svg>
            <div className="-mt-px h-32 w-full bg-brand-gradient" />
          </div>
        </div>

        <div className="pointer-events-none absolute left-3 top-2 h-7 w-11 -rotate-45 rounded-full bg-white/40 blur-[3px]" />
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_-10px_18px_rgba(76,5,110,0.3),inset_0_6px_12px_rgba(255,255,255,0.18)]" />
      </div>

      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center text-white">
        <p className="text-2xl font-bold drop-shadow-[0_1px_3px_rgba(76,5,110,0.7)]">{value}</p>
        <p className="text-[11px] font-semibold drop-shadow-[0_1px_2px_rgba(76,5,110,0.7)]">{caption}</p>
        <p className="mt-0.5 text-[11px] font-semibold text-white/95 drop-shadow-[0_1px_2px_rgba(76,5,110,0.7)]">
          {Math.round(pct)}%
        </p>
      </div>
    </div>
  );
}
