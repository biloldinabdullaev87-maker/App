import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary.tsx';
import { ToastProvider } from './components/ui/ToastProvider.tsx';
import { initGlobalPerformanceMonitor } from './utils/telemetry.ts';
import './index.css';

initGlobalPerformanceMonitor();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <ToastProvider>
      <App />
    </ToastProvider>
  </AppErrorBoundary>,
);
