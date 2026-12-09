import React from 'react';

export function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue', badge }) {
  const accentMap = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    navy: 'bg-slate-100 text-slate-800 border-slate-200',
    green: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    orange: 'bg-amber-50 text-amber-600 border-amber-100',
    red: 'bg-red-50 text-red-600 border-red-100',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">{value}</p>
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-xl border ${accentMap[accent] || accentMap.blue}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        {subtitle && <p className="text-xs text-slate-500 leading-snug">{subtitle}</p>}
        {badge}
      </div>
    </div>
  );
}
