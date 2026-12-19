import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLibraryScopeQueryParams,
  getDefaultVenueLibraryCode,
  matchesLibraryScope,
  normalizeLibraryCode,
  resolveActiveLibraryScope,
} from './libraryCode';

test('normalizes user-entered library codes safely', () => {
  assert.equal(normalizeLibraryCode('  bar 2 / main pc!! '), 'BAR-2-MAIN-PC');
  assert.equal(normalizeLibraryCode('lib_pub01'), 'LIB_PUB01');
  assert.equal(normalizeLibraryCode('   '), '');
  assert.equal(normalizeLibraryCode('a'.repeat(40)).length, 24);
});

test('derives an isolated default library code for new venues', () => {
  assert.equal(getDefaultVenueLibraryCode('PUB2'), 'LIB-PUB2');
  const scope = resolveActiveLibraryScope(
    { id: 'venue_abc123', name: 'Eastside Tavern', code: 'EAST' },
    'PC-MAIN1'
  );
  assert.equal(scope.libraryCode, 'LIB-EAST');
  assert.equal(scope.includeUnassigned, false);
  assert.equal(scope.mode, 'venue');
});

test('keeps legacy unassigned libraries visible on the Default Venue', () => {
  const scope = resolveActiveLibraryScope(
    { id: 'v_default', name: 'Default Venue', code: 'DEFAULT' },
    'PC-MAIN1'
  );
  assert.equal(scope.libraryCode, 'PC-MAIN1');
  assert.equal(scope.includeUnassigned, true);
  assert.equal(scope.mode, 'legacy');
  assert.equal(matchesLibraryScope(undefined, scope), true);
  assert.equal(matchesLibraryScope('PC-MAIN1', scope), true);
  assert.equal(matchesLibraryScope('LIB-EAST', scope), false);
});

test('strictly prevents Venue 1 or unassigned libraries from bleeding into Venue 2', () => {
  const venue2Scope = resolveActiveLibraryScope(
    { id: 'venue_2', name: 'Club Two', code: 'CLUB2', libraryCode: 'LIB-CLUB2' },
    'PC-MAIN1'
  );
  assert.equal(matchesLibraryScope(undefined, venue2Scope), false);
  assert.equal(matchesLibraryScope('PC-MAIN1', venue2Scope), false);
  assert.equal(matchesLibraryScope('LIB-CLUB1', venue2Scope), false);
  assert.equal(matchesLibraryScope('LIB-CLUB2', venue2Scope), true);
});

test('allows sharing one computer library across venues when assigned the computer code', () => {
  const sharedScope = resolveActiveLibraryScope(
    { id: 'venue_3', name: 'Road Show', code: 'ROAD', libraryCode: 'PC-LAPTOP' },
    'PC-LAPTOP'
  );
  assert.equal(sharedScope.mode, 'computer');
  assert.equal(sharedScope.includeUnassigned, false);
  assert.equal(matchesLibraryScope('PC-LAPTOP', sharedScope), true);
  assert.equal(matchesLibraryScope('LIB-CLUB2', sharedScope), false);
});

test('encodes library scope query parameters accurately', () => {
  const strictParams = buildLibraryScopeQueryParams({ libraryCode: 'LIB-CLUB2', includeUnassigned: false });
  assert.equal(strictParams.get('libraryCode'), 'LIB-CLUB2');
  assert.equal(strictParams.get('includeUnassigned'), null);

  const legacyParams = buildLibraryScopeQueryParams({ libraryCode: 'PC-MAIN1', includeUnassigned: true });
  assert.equal(legacyParams.get('libraryCode'), 'PC-MAIN1');
  assert.equal(legacyParams.get('includeUnassigned'), '1');
});
