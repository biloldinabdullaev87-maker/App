import { useEffect } from 'react';

export interface TelegramUserUnsafe {
  id?: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  button_color?: string;
  button_text_color?: string;
  accent_text_color?: string;
}

export interface TelegramSafeAreaInsets {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface TelegramMainButton {
  text?: string;
  isVisible?: boolean;
  isActive?: boolean;
  isProgressVisible?: boolean;
  setText?: (text: string) => void;
  setParams?: (params: {
    text?: string;
    color?: string;
    text_color?: string;
    is_active?: boolean;
    is_visible?: boolean;
  }) => void;
  show?: () => void;
  hide?: () => void;
  enable?: () => void;
  disable?: () => void;
  showProgress?: (leaveActive?: boolean) => void;
  hideProgress?: () => void;
  onClick?: (cb: () => void) => void;
  offClick?: (cb: () => void) => void;
}

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUserUnsafe;
  };
  themeParams?: TelegramThemeParams;
  colorScheme?: 'light' | 'dark';
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: TelegramSafeAreaInsets;
  contentSafeAreaInset?: TelegramSafeAreaInsets;
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  setHeaderColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
  BackButton?: {
    isVisible?: boolean;
    show?: () => void;
    hide?: () => void;
    onClick?: (cb: () => void) => void;
    offClick?: (cb: () => void) => void;
  };
  MainButton?: TelegramMainButton;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'success' | 'warning' | 'error') => void;
    selectionChanged?: () => void;
  };
  openInvoice?: (
    url: string,
    cb?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void,
  ) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getTelegramWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Telegram?.WebApp;
}

export function applyTelegramSafeAreaCssVars(webApp?: TelegramWebApp): void {
  if (typeof document === 'undefined') return;
  const app = webApp || getTelegramWebApp();
  const root = document.documentElement;
  const topInset =
    (app?.safeAreaInset?.top || 0) + (app?.contentSafeAreaInset?.top || 0);
  const bottomInset =
    (app?.safeAreaInset?.bottom || 0) + (app?.contentSafeAreaInset?.bottom || 0);
  root.style.setProperty('--tg-safe-top', `${Math.max(0, topInset)}px`);
  root.style.setProperty('--tg-safe-bottom', `${Math.max(0, bottomInset)}px`);
}

export function initTelegramWebApp(): void {
  const webApp = getTelegramWebApp();
  if (!webApp) return;
  try {
    webApp.ready?.();
    webApp.expand?.();
    applyTelegramSafeAreaCssVars(webApp);
  } catch {
    // ignore outside Telegram WebView
  }
}

export function syncTelegramChromeColors(isDark: boolean): void {
  const webApp = getTelegramWebApp();
  if (!webApp) return;
  const bg = isDark ? '#050507' : '#F5F5F7';
  try {
    webApp.setHeaderColor?.(bg);
    webApp.setBottomBarColor?.(bg);
    webApp.setBackgroundColor?.(bg);
  } catch {
    // ignore unsupported methods on older Telegram clients
  }
}

export function triggerTelegramHaptic(
  kind: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'selection' = 'light',
): void {
  try {
    const haptic = getTelegramWebApp()?.HapticFeedback;
    if (!haptic) return;
    if (kind === 'selection') {
      haptic.selectionChanged?.();
    } else if (kind === 'success' || kind === 'warning') {
      haptic.notificationOccurred?.(kind);
    } else {
      haptic.impactOccurred?.(kind);
    }
  } catch {
    // ignore outside Telegram
  }
}

export function useTelegramBackButton(visible: boolean, onBack: () => void): void {
  useEffect(() => {
    const webApp = getTelegramWebApp();
    const backBtn = webApp?.BackButton;
    if (!backBtn || !webApp?.initData) return;

    if (visible) {
      try {
        backBtn.show?.();
        backBtn.onClick?.(onBack);
      } catch {
        // ignore
      }
      return () => {
        try {
          backBtn.offClick?.(onBack);
          backBtn.hide?.();
        } catch {
          // ignore
        }
      };
    }

    try {
      backBtn.hide?.();
    } catch {
      // ignore
    }
    return undefined;
  }, [visible, onBack]);
}

export function useTelegramViewportAndTheme(
  onTelegramThemeChanged?: (scheme: 'light' | 'dark') => void,
): void {
  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp) return;

    const handleViewport = () => {
      applyTelegramSafeAreaCssVars(webApp);
    };
    const handleTheme = () => {
      if (webApp.colorScheme === 'light' || webApp.colorScheme === 'dark') {
        onTelegramThemeChanged?.(webApp.colorScheme);
      }
    };

    try {
      applyTelegramSafeAreaCssVars(webApp);
      webApp.onEvent?.('viewportChanged', handleViewport);
      webApp.onEvent?.('safeAreaChanged', handleViewport);
      webApp.onEvent?.('contentSafeAreaChanged', handleViewport);
      webApp.onEvent?.('themeChanged', handleTheme);
    } catch {
      // ignore outside Telegram WebView
    }

    return () => {
      try {
        webApp.offEvent?.('viewportChanged', handleViewport);
        webApp.offEvent?.('safeAreaChanged', handleViewport);
        webApp.offEvent?.('contentSafeAreaChanged', handleViewport);
        webApp.offEvent?.('themeChanged', handleTheme);
      } catch {
        // ignore
      }
    };
  }, [onTelegramThemeChanged]);
}

export function useTelegramMainButton({
  visible,
  text,
  busy = false,
  disabled = false,
  onClick,
}: {
  visible: boolean;
  text: string;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}): void {
  useEffect(() => {
    const webApp = getTelegramWebApp();
    const mainBtn = webApp?.MainButton;
    if (!mainBtn || !webApp?.initData) return;

    if (!visible || !text) {
      try {
        mainBtn.hideProgress?.();
        mainBtn.hide?.();
      } catch {
        // ignore
      }
      return;
    }

    try {
      mainBtn.setParams?.({
        text,
        is_active: !disabled && !busy,
        is_visible: true,
      });
      if (busy) {
        mainBtn.showProgress?.(false);
      } else {
        mainBtn.hideProgress?.();
      }
      mainBtn.show?.();
      mainBtn.onClick?.(onClick);
    } catch {
      // ignore
    }

    return () => {
      try {
        mainBtn.offClick?.(onClick);
        mainBtn.hideProgress?.();
        mainBtn.hide?.();
      } catch {
        // ignore
      }
    };
  }, [visible, text, busy, disabled, onClick]);
}
