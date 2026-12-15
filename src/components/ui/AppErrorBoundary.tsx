import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { recordAppError } from '../../utils/telemetry';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    recordAppError({
      source: 'react.error_boundary',
      message: error?.message || 'React ErrorBoundary triggered',
      detail: info?.componentStack?.slice(0, 500),
    });
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' });
  };

  handleHardReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-white/12 bg-white/[0.06] p-6 text-center shadow-2xl backdrop-blur-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-white">
            Произошёл сбой интерфейса
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Состояние данных сохранено. Попробуйте восстановить экран или перезагрузить приложение.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              <RotateCcw className="h-4 w-4" />
              Восстановить экран
            </button>
            <button
              type="button"
              onClick={this.handleHardReload}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              Перезагрузить страницу
            </button>
          </div>
        </div>
      </div>
    );
  }
}
