import type { Venue } from '../../types';

export const COMPUTER_LIBRARY_CODE_STORAGE_KEY = 'showdrive_computer_library_code_v1';
export const LIBRARY_CODE_CHANGED_EVENT = 'showdrive:library-code-changed';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface ActiveLibraryScope {
  libraryCode: string;
  includeUnassigned: boolean;
  mode: 'venue' | 'computer' | 'legacy';
  computerLibraryCode: string;
  label: string;
}

export function normalizeLibraryCode(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 24);
}

export function generateRandomComputerLibraryCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `PC-${suffix}`;
}

export function getOrCreateComputerLibraryCode(): string {
  if (typeof window === 'undefined') return 'PC-LOCAL';
  try {
    const existing = normalizeLibraryCode(window.localStorage.getItem(COMPUTER_LIBRARY_CODE_STORAGE_KEY));
    if (existing) return existing;
    const created = generateRandomComputerLibraryCode();
    window.localStorage.setItem(COMPUTER_LIBRARY_CODE_STORAGE_KEY, created);
    return created;
  } catch {
    return 'PC-LOCAL';
  }
}

export function setComputerLibraryCode(raw: string): string {
  const normalized = normalizeLibraryCode(raw);
  if (!normalized) return getOrCreateComputerLibraryCode();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMPUTER_LIBRARY_CODE_STORAGE_KEY, normalized);
      window.dispatchEvent(new CustomEvent(LIBRARY_CODE_CHANGED_EVENT, { detail: { libraryCode: normalized } }));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function getDefaultVenueLibraryCode(venueCode?: string | null): string {
  const clean = normalizeLibraryCode(venueCode);
  return clean ? `LIB-${clean}`.slice(0, 24) : 'LIB-VENUE';
}

export function isLegacyDefaultVenue(
  venue?: Pick<Venue, 'id' | 'code' | 'libraryCode'> | null
): boolean {
  if (!venue) return true;
  if (normalizeLibraryCode(venue.libraryCode)) return false;
  const cleanCode = normalizeLibraryCode(venue.code);
  return venue.id === 'v_default' || cleanCode === 'DEFAULT' || !cleanCode;
}

export function resolveActiveLibraryScope(
  activeVenue?: Pick<Venue, 'id' | 'name' | 'code' | 'libraryCode'> | null,
  computerCodeOverride?: string
): ActiveLibraryScope {
  const computerLibraryCode = normalizeLibraryCode(computerCodeOverride) || getOrCreateComputerLibraryCode();
  const explicitVenueLibCode = normalizeLibraryCode(activeVenue?.libraryCode);

  if (explicitVenueLibCode) {
    const isComputerShared = explicitVenueLibCode === computerLibraryCode;
    return {
      libraryCode: explicitVenueLibCode,
      includeUnassigned: false,
      mode: isComputerShared ? 'computer' : 'venue',
      computerLibraryCode,
      label: isComputerShared ? 'This Computer' : activeVenue?.name || activeVenue?.code || 'Venue Library',
    };
  }

  // Non-default venues without an explicit libraryCode automatically get an isolated venue code
  // so newly created venues never inherit another venue's scanned libraries.
  if (activeVenue && !isLegacyDefaultVenue(activeVenue)) {
    const derivedCode = getDefaultVenueLibraryCode(activeVenue.code);
    return {
      libraryCode: derivedCode,
      includeUnassigned: false,
      mode: 'venue',
      computerLibraryCode,
      label: activeVenue.name || activeVenue.code || 'Venue Library',
    };
  }

  // Legacy/Default venue: stays bound to this computer's library code AND retains previously
  // scanned unassigned libraries so existing hosts never lose their library on upgrade.
  return {
    libraryCode: computerLibraryCode,
    includeUnassigned: true,
    mode: 'legacy',
    computerLibraryCode,
    label: activeVenue?.name || 'Default Library',
  };
}

export function matchesLibraryScope(
  dbLibraryCode: string | null | undefined,
  scope: { libraryCode?: string | null; includeUnassigned?: boolean }
): boolean {
  const target = normalizeLibraryCode(scope.libraryCode);
  if (!target) return true;
  const normalizedDbCode = normalizeLibraryCode(dbLibraryCode);
  if (!normalizedDbCode) return Boolean(scope.includeUnassigned);
  return normalizedDbCode === target;
}

export function buildLibraryScopeQueryParams(
  scope: { libraryCode?: string | null; includeUnassigned?: boolean } | null | undefined,
  params: URLSearchParams = new URLSearchParams()
): URLSearchParams {
  const code = normalizeLibraryCode(scope?.libraryCode);
  if (code) {
    params.set('libraryCode', code);
    if (scope?.includeUnassigned) {
      params.set('includeUnassigned', '1');
    }
  }
  return params;
}
