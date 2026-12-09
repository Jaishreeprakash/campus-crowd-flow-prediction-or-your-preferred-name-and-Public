import React from 'react';
import { ArrowRight, CheckCircle2, Flame, LogIn, MoveRight, Users, Wind } from 'lucide-react';

const STAGE_META = {
  Arrival: { icon: Users, desc: 'Approaching campus gates' },
  Entry: { icon: LogIn, desc: 'Queueing & gate check-in' },
  Movement: { icon: MoveRight, desc: 'Corridor & walkway transit' },
  'Peak Congestion': { icon: Flame, desc: 'Maximum density zone' },
  Dissipation: { icon: Wind, desc: 'Post-peak outflow' },
  Cleared: { icon: CheckCircle2, desc: 'Venue cleared & safe' },
};

export function FlowCycle({ stages = [] }) {
  const ordered =
    stages.length > 0
      ? stages
      : Object.keys(STAGE_META).map((s) => ({
          stage: s,
          active: false,
          interval_count: 0,
          avg_arrivals: 0,
          peak_occupancy: 0,
        }));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Campus Crowd Flow Cycle</h3>
          <p className="text-xs text-slate-500">
            Arrival → Entry → Movement → Peak Congestion → Dissipation → Cleared
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {ordered.map((item, idx) => {
          const meta = STAGE_META[item.stage] || { icon: Users, desc: '' };
          const Icon = meta.icon;
          const isPeak = item.stage === 'Peak Congestion';
          const isActive = item.active;

          return (
            <div key={item.stage} className="relative flex items-stretch">
              <div
                className={`flex-1 rounded-xl border p-3.5 transition-all duration-200 ${
                  isActive
                    ? isPeak
                      ? 'bg-red-50/90 border-red-300 ring-2 ring-red-500/20'
                      : 'bg-blue-50/90 border-blue-400 ring-2 ring-blue-500/20'
                    : item.interval_count > 0
                    ? 'bg-slate-50 border-slate-200 hover:border-blue-200'
                    : 'bg-white border-slate-100 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      isActive
                        ? isPeak
                          ? 'bg-red-600 text-white'
                          : 'bg-blue-600 text-white'
                        : 'bg-slate-200/70 text-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {isActive && (
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        isPeak ? 'bg-red-600 text-white' : 'bg-blue-600 text-white'
                      }`}
                    >
                      Current
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-sm font-bold text-slate-900">{item.stage}</p>
                <p className="text-[11px] text-slate-500">{meta.desc}</p>
                <div className="mt-2 pt-2 border-t border-slate-200/70 flex justify-between text-[11px] text-slate-600">
                  <span>{item.interval_count} int.</span>
                  <span className="font-semibold">Peak: {item.peak_occupancy}</span>
                </div>
              </div>

              {idx < ordered.length - 1 && (
                <div className="hidden lg:flex items-center justify-center px-0.5 text-slate-300">
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
