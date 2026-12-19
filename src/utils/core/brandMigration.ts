export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Reads a key from storage, seamlessly migrating the first non-empty legacy key
 * into the new primary key without overwriting existing user data.
 */
export function readMigratedStorageItem(
  storage: StorageLike | null | undefined,
  primaryKey: string,
  legacyKeys: readonly string[]
): string | null {
  if (!storage) return null;
  try {
    const current = storage.getItem(primaryKey);
    if (current !== null && current !== '') {
      return current;
    }
    for (const oldKey of legacyKeys) {
      const legacyVal = storage.getItem(oldKey);
      if (legacyVal !== null && legacyVal !== '') {
        storage.setItem(primaryKey, legacyVal);
        return legacyVal;
      }
    }
    return current;
  } catch {
    return null;
  }
}
