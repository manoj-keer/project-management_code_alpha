import type { ResolvedTheme, ThemeMode } from '../types';

export const THEME_STORAGE_KEY = 'taskora.theme';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'taskora.sidebarCollapsed';

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return mode;
}

export function readStoredTheme(storage?: Pick<Storage, 'getItem'> | null): ThemeMode {
  try {
    const raw = storage?.getItem(THEME_STORAGE_KEY);
    return isThemeMode(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function writeStoredTheme(
  mode: ThemeMode,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  try {
    storage?.setItem(THEME_STORAGE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

export function readStoredBoolean(
  key: string,
  fallback = false,
  storage?: Pick<Storage, 'getItem'> | null,
): boolean {
  try {
    const raw = storage?.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredBoolean(
  key: string,
  value: boolean,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  try {
    storage?.setItem(key, value ? 'true' : 'false');
    return true;
  } catch {
    return false;
  }
}
