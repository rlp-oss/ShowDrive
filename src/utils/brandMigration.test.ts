import test from 'node:test';
import assert from 'node:assert/strict';
import { readMigratedStorageItem } from './brandMigration';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

test('migrates first non-empty legacy key into primary key without data loss', () => {
  const store = createMemoryStorage({ crowdpilot_deck_cues: '{"a":1}' });
  const val = readMigratedStorageItem(store, 'showdrive_deck_cues', ['crowdpilot_deck_cues']);
  assert.equal(val, '{"a":1}');
  assert.equal(store.getItem('showdrive_deck_cues'), '{"a":1}');
});

test('does not overwrite existing primary key with legacy key', () => {
  const store = createMemoryStorage({
    showdrive_deck_cues: '{"new":true}',
    crowdpilot_deck_cues: '{"old":true}',
  });
  const val = readMigratedStorageItem(store, 'showdrive_deck_cues', ['crowdpilot_deck_cues']);
  assert.equal(val, '{"new":true}');
});

test('returns null cleanly when storage is unavailable or empty', () => {
  assert.equal(readMigratedStorageItem(null, 'a', ['b']), null);
  assert.equal(readMigratedStorageItem(createMemoryStorage(), 'a', ['b']), null);
});
