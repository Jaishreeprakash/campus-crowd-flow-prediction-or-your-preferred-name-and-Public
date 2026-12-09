import React from 'react';

export function RiskBadge({ level, color, size = 'sm' }) {
  const resolved =
    color ||
    (level?.toLowerCase().includes('high')
      ? 'red'
      : level?.toLowerCase().includes('moderate')
      ? 'orange'
      : 'green');

  const colorClasses =
    resolved === 'red'
      ? 'bg-red-50 text-red-700 border-red-200 ring-red-600/20'
      : resolved === 'orange'
      ? 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-600/20'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20';

  const dotClass =
    resolved === 'red'
      ? 'bg-red-500'
      : resolved === 'orange'
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const sizeClass = size === 'lg' ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${colorClasses} ${sizeClass}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
      {level || 'Low Risk'}
    </span>
  );
}
