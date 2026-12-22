import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  isThemeMode,
  readStoredBoolean,
  readStoredTheme,
  resolveTheme,
  writeStoredBoolean,
  writeStoredTheme,
} from './theme';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

test('isThemeMode validates supported theme modes', () => {
  assert.equal(isThemeMode('light'), true);
  assert.equal(isThemeMode('dark'), true);
  assert.equal(isThemeMode('system'), true);
  assert.equal(isThemeMode('midnight'), false);
  assert.equal(isThemeMode(null), false);
});

test('resolveTheme maps explicit and system theme modes', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('storage helpers read and write theme preference safely', () => {
  const storage = createMemoryStorage();
  assert.equal(readStoredTheme(storage), 'system');

  assert.equal(writeStoredTheme('dark', storage), true);
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'dark');
  assert.equal(readStoredTheme(storage), 'dark');

  storage.setItem(THEME_STORAGE_KEY, 'invalid-value');
  assert.equal(readStoredTheme(storage), 'system');
});

test('storage helpers read and write boolean preferences safely', () => {
  const storage = createMemoryStorage();
  assert.equal(readStoredBoolean('sidebar', false, storage), false);
  assert.equal(writeStoredBoolean('sidebar', true, storage), true);
  assert.equal(readStoredBoolean('sidebar', false, storage), true);
  assert.equal(writeStoredBoolean('sidebar', false, storage), true);
  assert.equal(readStoredBoolean('sidebar', true, storage), false);
});

test('storage helpers degrade gracefully when storage throws', () => {
  const throwingStorage = {
    getItem: () => {
      throw new Error('Blocked');
    },
    setItem: () => {
      throw new Error('Quota exceeded');
    },
  };
  assert.equal(readStoredTheme(throwingStorage), 'system');
  assert.equal(writeStoredTheme('dark', throwingStorage), false);
  assert.equal(readStoredBoolean('key', true, throwingStorage), true);
  assert.equal(writeStoredBoolean('key', false, throwingStorage), false);
});
