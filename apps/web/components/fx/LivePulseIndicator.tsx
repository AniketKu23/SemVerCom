'use client';

export function LivePulseIndicator({
  active = true,
  color = 'emerald',
}: {
  active?: boolean;
  color?: 'emerald' | 'blue' | 'amber';
}) {
  const dotColor =
    color === 'blue' ? 'bg-blue-400' : color === 'amber' ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden="true">
      {active && (
        <span
          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${dotColor}`}
        />
      )}
      <span className={`relative inline-flex h-2 w-2 rounded-full ${dotColor}`} />
    </span>
  );
}
