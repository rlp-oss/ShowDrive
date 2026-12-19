import test from 'node:test';
import assert from 'node:assert/strict';
import { isWsActionAllowed, resolveRolePermissions } from './authPermissions';

test('master admin receives full permissions including admin console', () => {
  const perms = resolveRolePermissions({ role: 'host', isMasterAdmin: true });
  assert.equal(perms.canAccessAdminConsole, true);
  assert.equal(perms.canRunShow, true);
  assert.equal(perms.canModifyLibraries, true);
});

test('regular host cannot access platform admin console', () => {
  const perms = resolveRolePermissions({ role: 'host', isMasterAdmin: false });
  assert.equal(perms.canRunShow, true);
  assert.equal(perms.canModifyLibraries, true);
  assert.equal(perms.canManageVenues, true);
  assert.equal(perms.canAccessAdminConsole, false);
});

test('assigned roster host honors explicit library restrictions', () => {
  const perms = resolveRolePermissions({
    role: 'host',
    isMasterAdmin: false,
    isAssignedRosterHost: true,
    rosterActive: true,
    rosterCanRunShow: true,
    rosterCanModifyLibraries: false,
    rosterCanModifyPlaylists: false,
    rosterCanManageVenues: false,
  });
  assert.equal(perms.isAssignedShowHost, true);
  assert.equal(perms.canRunShow, true);
  assert.equal(perms.canModifyLibraries, false);
  assert.equal(perms.canAccessAdminConsole, false);
});

test('player role has zero host or admin permissions', () => {
  const perms = resolveRolePermissions({ role: 'player', isMasterAdmin: false });
  assert.equal(perms.canRunShow, false);
  assert.equal(perms.canModifyLibraries, false);
  assert.equal(perms.canAccessAdminConsole, false);
});

test('guest WebSocket actions are allowed without host auth', () => {
  assert.equal(isWsActionAllowed('JOIN_ROOM', false), true);
  assert.equal(isWsActionAllowed('SUBMIT_SONG', false), true);
  assert.equal(isWsActionAllowed('UPVOTE_SONG', false), true);
  assert.equal(isWsActionAllowed('PING', false), true);
});

test('host-only WebSocket mutations require host auth', () => {
  assert.equal(isWsActionAllowed('UPDATE_SONG_STATUS', false), false);
  assert.equal(isWsActionAllowed('REMOVE_SONG', false), false);
  assert.equal(isWsActionAllowed('RESET_TRIVIA', false), false);
  assert.equal(isWsActionAllowed('UPDATE_SONG_STATUS', true), true);
  assert.equal(isWsActionAllowed('', true), false);
});
