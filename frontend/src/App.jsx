import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/Toast';
import { AboutProject } from './pages/AboutProject';
import { ComparativeAnalysis } from './pages/ComparativeAnalysis';
import { CongestionRisk } from './pages/CongestionRisk';
import { CrowdPrediction } from './pages/CrowdPrediction';
import { Dashboard } from './pages/Dashboard';
import { DataManagement } from './pages/DataManagement';
import { ReportsAnalytics } from './pages/ReportsAnalytics';
import { Settings } from './pages/Settings';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [toasts, setToasts] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [settings, setSettings] = useState({
    campus_name: 'University Campus Crowd Analytics',
    operator_name: 'Campus Operations',
  });

  useEffect(() => {
    api.getSettings()
      .then((s) => setSettings((prev) => ({ ...prev, ...s })))
      .catch(() => {});
  }, []);

  const notify = useCallback((type, message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return (
          <Dashboard
            onNavigate={setActivePage}
            onAlertsChange={setAlerts}
            notify={notify}
          />
        );
      case 'prediction':
        return <CrowdPrediction notify={notify} />;
      case 'risk':
        return <CongestionRisk notify={notify} />;
      case 'comparative':
        return <ComparativeAnalysis notify={notify} />;
      case 'data':
        return <DataManagement notify={notify} />;
      case 'reports':
        return <ReportsAnalytics notify={notify} />;
      case 'about':
        return <AboutProject />;
      case 'settings':
        return (
          <Settings
            notify={notify}
            onSettingsSaved={(s) => setSettings((prev) => ({ ...prev, ...s }))}
          />
        );
      default:
        return <Dashboard onNavigate={setActivePage} onAlertsChange={setAlerts} notify={notify} />;
    }
  };

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      alerts={alerts}
      campusName={settings.campus_name}
      operatorName={settings.operator_name}
    >
      {renderPage()}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </Layout>
  );
}
