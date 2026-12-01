'use client';

export function BorderBeam({
  variant = 'emerald',
  active = true,
}: {
  variant?: 'emerald' | 'danger' | 'amber' | 'blue';
  active?: boolean;
}) {
  if (!active) return null;

  const colors =
    variant === 'danger'
      ? '#ef4444, #f59e0b, transparent 45%'
      : variant === 'amber'
        ? '#f59e0b, #fbbf24, transparent 45%'
        : variant === 'blue'
          ? '#3b82f6, #10b981, transparent 45%'
          : '#10b981, #3b82f6, transparent 45%';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] p-[1.5px]"
      style={{
        mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        maskComposite: 'exclude',
        WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        WebkitMaskComposite: 'xor',
      }}
    >
      <div
        className="fx-beam-rotate absolute left-1/2 top-1/2 h-[220%] w-[220%]"
        style={{
          background: `conic-gradient(from 0deg, ${colors})`,
        }}
      />
    </div>
  );
}
