import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Database,
  FileText,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldAlert,
  TrendingUp,
  User,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'prediction', label: 'Crowd-Flow Prediction', icon: TrendingUp },
  { id: 'risk', label: 'Congestion-Risk Assessment', icon: ShieldAlert },
  { id: 'comparative', label: 'Comparative Analysis', icon: BarChart3 },
  { id: 'data', label: 'Event & Data Management', icon: Database },
  { id: 'reports', label: 'Reports & Analytics', icon: FileText },
  { id: 'about', label: 'About Project', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  activePage,
  onNavigate,
  alerts = [],
  campusName = 'CampusCrowd Analytics',
  operatorName = 'Campus Operations',
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#090e1a] text-slate-100 flex flex-col border-r border-slate-800/80 transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-white">
                CampusCrowd AI
              </span>
              <span className="block text-[11px] text-blue-300/80 font-medium">
                Probabilistic Flow Monitor
              </span>
            </div>
          </div>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Analytics Modules
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  active
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 bg-slate-900/50">
          <div className="rounded-xl bg-slate-800/70 border border-slate-700/60 p-3">
            <p className="text-[11px] font-semibold text-blue-300">Capstone Models Active</p>
            <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
              Poisson · Skellam · Exponential · χ² &amp; KS Validation
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Addressing Campus Event Crowd Congestion Through Probabilistic Crowd-Flow Prediction
                </h1>
                <p className="text-xs text-slate-500 truncate">{campusName}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {alerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {alerts.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900">
                        Congestion Alerts ({alerts.length})
                      </span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                      {alerts.length === 0 ? (
                        <p className="text-xs text-slate-500 py-3 text-center">
                          No high-risk intervals flagged for the active dataset.
                        </p>
                      ) : (
                        alerts.map((a, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-xl bg-red-50/70 border border-red-100 text-xs"
                          >
                            <div className="flex justify-between font-semibold text-red-800">
                              <span>{a.time_label}</span>
                              <span>{a.risk_percentage}% Risk</span>
                            </div>
                            <p className="text-red-700 mt-0.5">{a.reason}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Section */}
              <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
                <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-slate-900 leading-tight">{operatorName}</p>
                  <p className="text-[11px] text-slate-500 leading-tight">Capstone Analytics</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
