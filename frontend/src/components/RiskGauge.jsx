import React from 'react';
import { RiskBadge } from './RiskBadge';

export function RiskGauge({ percentage = 0, level = 'Low Risk', color = 'green' }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const strokeColor =
    color === 'red' ? '#dc2626' : color === 'orange' ? '#f59e0b' : '#10b981';

  // Semi-circle arc (180 degrees)
  const radius = 84;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="relative w-56 h-32">
        <svg viewBox="0 0 200 115" className="w-full h-full overflow-visible">
          {/* Track */}
          <path
            d="M 16 100 A 84 84 0 0 1 184 100"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Progress */}
          <path
            d="M 16 100 A 84 84 0 0 1 184 100"
            fill="none"
            stroke={strokeColor}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700 ease-out"
          />
          <text
            x="100"
            y="84"
            textAnchor="middle"
            className="fill-slate-900 font-bold"
            fontSize="28"
          >
            {clamped.toFixed(1)}%
          </text>
          <text x="100" y="103" textAnchor="middle" className="fill-slate-500" fontSize="10.5">
            CONGESTION RISK SCORE
          </text>
        </svg>
      </div>
      <div className="mt-2">
        <RiskBadge level={level} color={color} size="lg" />
      </div>
      <div className="mt-4 w-full grid grid-cols-3 text-center text-[11px] font-medium text-slate-500 border-t border-slate-100 pt-3">
        <div>
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" />
          0–30% Low
        </div>
        <div>
          <span className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1" />
          31–60% Mod.
        </div>
        <div>
          <span className="inline-block w-2 h-2 rounded-full bg-red-500 mr-1" />
          61–100% High
        </div>
      </div>
    </div>
  );
}
