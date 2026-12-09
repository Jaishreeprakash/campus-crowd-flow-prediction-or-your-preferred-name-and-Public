import React from 'react';
import { BookOpen, CheckCircle2, Cpu, Layers, Target } from 'lucide-react';

export function AboutProject() {
  const objectives = [
    'Collect and organise campus event crowd data.',
    'Model crowd arrivals using probability distributions.',
    'Estimate arrival rate λ.',
    'Predict crowd levels.',
    'Calculate congestion probability.',
    'Compare probabilistic and conventional estimation methods.',
  ];

  const methodology = [
    {
      step: '1. Data Collection',
      desc: 'Gather interval-based campus event arrival, departure, and occupancy counts at entrance gates and venues.',
    },
    {
      step: '2. Data Preparation',
      desc: 'Validate non-negative counts, normalize time intervals (people per minute), and map event lifecycle stages.',
    },
    {
      step: '3. Probabilistic Modelling',
      desc: 'Fit Poisson arrival distributions, Exponential inter-arrival models, and Skellam net-occupancy trajectories.',
    },
    {
      step: '4. Model Validation',
      desc: 'Evaluate MAE, RMSE, Dispersion Index, Chi-square goodness-of-fit, and Kolmogorov-Smirnov tests.',
    },
    {
      step: '5. Congestion-Risk Assessment',
      desc: 'Compute exceedance probabilities P(X > Ct) and P(O > Ct), classify Low/Moderate/High risk, and prescribe actions.',
    },
  ];

  const technologies = ['Python', 'Pandas', 'NumPy', 'SciPy', 'React.js', 'SQLite'];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-gradient-to-br from-slate-900 via-[#0f172a] to-blue-950 text-white rounded-2xl p-6 sm:p-8 shadow-md">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold mb-3">
          <BookOpen className="w-3.5 h-3.5" />
          College Capstone Project Documentation
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Addressing Campus Event Crowd Congestion Through Probabilistic Crowd-Flow Prediction
        </h2>
        <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-3xl">
          Campus events experience crowd congestion because large numbers of people arrive and move
          through limited spaces such as entrances, corridors, and exits. Conventional crowd
          estimation methods often rely on average counts and fixed assumptions. This project uses
          probabilistic models to predict crowd flow and quantify congestion risk.
        </p>
      </div>

      {/* Objectives & Methodology */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Target className="w-5 h-5 text-blue-600" />
            Project Objectives
          </h3>
          <ul className="space-y-3">
            {objectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Layers className="w-5 h-5 text-blue-600" />
            Methodology Pipeline
          </h3>
          <div className="space-y-3">
            {methodology.map((m) => (
              <div
                key={m.step}
                className="rounded-xl bg-slate-50 border border-slate-200/70 p-3"
              >
                <p className="text-xs font-bold text-slate-900">{m.step}</p>
                <p className="text-xs text-slate-600 mt-0.5">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mathematical Formulations */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900">Mathematical Foundations</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70">
            <p className="font-bold text-blue-700">Poisson Arrival Model</p>
            <p className="font-mono mt-1.5 text-slate-900">P(X = x) = (e^-λ · λ^x) / x!</p>
            <p className="mt-1.5 text-slate-600">
              Models random discrete arrivals per interval with rate λ = Total Arrivals / Number of
              Intervals.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70">
            <p className="font-bold text-blue-700">Exponential Inter-Arrival Model</p>
            <p className="font-mono mt-1.5 text-slate-900">f(t) = λe^(-λt), P(T &gt; t) = e^(-λt)</p>
            <p className="mt-1.5 text-slate-600">
              Models time gaps between consecutive arrivals with expected gap E[T] = 1/λ minutes.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70">
            <p className="font-bold text-blue-700">Threshold &amp; Error Metrics</p>
            <p className="font-mono mt-1.5 text-slate-900">P(X &gt; Ct) = 1 - P(X ≤ Ct)</p>
            <p className="mt-1.5 text-slate-600">
              Evaluated alongside Skellam net-occupancy exceedance, MAE, RMSE, Chi-square, and KS
              goodness-of-fit.
            </p>
          </div>
        </div>
      </div>

      {/* Technologies */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
          <Cpu className="w-5 h-5 text-blue-600" />
          Core Technologies
        </h3>
        <div className="flex flex-wrap gap-2.5">
          {technologies.map((tech) => (
            <span
              key={tech}
              className="px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              {tech}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
