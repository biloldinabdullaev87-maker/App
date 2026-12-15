export interface TelemetryErrorEvent {
  timestamp: string;
  source: string;
  message: string;
  detail?: string;
}

export interface TelemetryTimingEvent {
  timestamp: string;
  label: string;
  durationMs: number;
  slow: boolean;
}

const MAX_BUFFER = 60;
const errorBuffer: TelemetryErrorEvent[] = [];
const timingBuffer: TelemetryTimingEvent[] = [];
let initialized = false;

export function recordAppError(event: Omit<TelemetryErrorEvent, 'timestamp'>): void {
  errorBuffer.unshift({
    ...event,
    timestamp: new Date().toISOString(),
  });
  if (errorBuffer.length > MAX_BUFFER) {
    errorBuffer.length = MAX_BUFFER;
  }
}

export function recordAppTiming(label: string, durationMs: number, slowThresholdMs = 750): void {
  const safeDuration = Math.max(0, Math.round(durationMs));
  const slow = safeDuration >= slowThresholdMs;
  timingBuffer.unshift({
    timestamp: new Date().toISOString(),
    label,
    durationMs: safeDuration,
    slow,
  });
  if (timingBuffer.length > MAX_BUFFER) {
    timingBuffer.length = MAX_BUFFER;
  }
  if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
    try {
      performance.mark(`app:${label}:${safeDuration}ms`);
    } catch {
      // ignore invalid mark environments
    }
  }
}

export function getTelemetrySnapshot() {
  return {
    errors: [...errorBuffer],
    timings: [...timingBuffer],
    slowTimingsCount: timingBuffer.filter((t) => t.slow).length,
  };
}

export function initGlobalPerformanceMonitor(): () => void {
  if (initialized || typeof window === 'undefined') {
    return () => {};
  }
  initialized = true;

  const onError = (ev: ErrorEvent) => {
    recordAppError({
      source: 'window.error',
      message: ev.message || 'Unhandled script error',
      detail: ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : undefined,
    });
  };

  const onRejection = (ev: PromiseRejectionEvent) => {
    const reason = ev.reason;
    recordAppError({
      source: 'window.unhandledrejection',
      message:
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'Unhandled promise rejection',
    });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  // Measure first load navigation timing silently
  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries && navEntries[0]) {
      const domReadyMs = navEntries[0].domContentLoadedEventEnd;
      if (domReadyMs > 0) {
        recordAppTiming('initial_dom_ready', domReadyMs, 2500);
      }
    }
  } catch {
    // ignore unsupported PerformanceNavigationTiming
  }

  let observer: PerformanceObserver | null = null;
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration >= 120) {
            recordAppTiming('long_task', entry.duration, 120);
          }
        }
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch {
      observer = null;
    }
  }

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    observer?.disconnect();
    initialized = false;
  };
}
