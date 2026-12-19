export const GUEST_ALLOWED_WS_TYPES: ReadonlySet<string> = new Set<string>([
  'JOIN_ROOM',
  'SUBMIT_SONG',
  'UPVOTE_SONG',
  'SUBMIT_ANSWER',
  'RECORD_PROFILE_VISIT',
  'TOGGLE_FOLLOW_SINGER',
  'SEND_REACTION',
  'SEND_STREAM_CHAT',
  'VOTE_POLL',
  'SUBMIT_WISHLIST_REQUEST',
  'UPVOTE_WISHLIST',
  'LIKE_SOCIAL_POST',
  'SINGER_CONFIRM_READY',
  'SUBMIT_CROWD_RATING',
  'GENERATE_BINGO_CARD',
  'DAUB_BINGO_CELL',
  'CLAIM_BINGO',
  'CLAIM_MONTHLY_BONUS_POINTS',
  'REDEEM_VENUE_POINTS_DEAL',
  'CLAIM_SINGER_PROFILE',
  'PING',
]);

export interface RolePermissionInput {
  role?: string;
  email?: string;
  isMasterAdmin: boolean;
  isAssignedRosterHost?: boolean;
  rosterActive?: boolean;
  rosterCanRunShow?: boolean;
  rosterCanModifyLibraries?: boolean;
  rosterCanModifyPlaylists?: boolean;
  rosterCanManageVenues?: boolean;
}

export interface ResolvedPermissions {
  isAssignedShowHost: boolean;
  canRunShow: boolean;
  canModifyLibraries: boolean;
  canModifyPlaylists: boolean;
  canManageVenues: boolean;
  canAccessAdminConsole: boolean;
}

export function resolveRolePermissions(input: RolePermissionInput): ResolvedPermissions {
  if (input.isMasterAdmin) {
    return {
      isAssignedShowHost: false,
      canRunShow: true,
      canModifyLibraries: true,
      canModifyPlaylists: true,
      canManageVenues: true,
      canAccessAdminConsole: true,
    };
  }

  if (input.isAssignedRosterHost) {
    const active = Boolean(input.rosterActive);
    return {
      isAssignedShowHost: true,
      canRunShow: active && Boolean(input.rosterCanRunShow),
      canModifyLibraries: active && Boolean(input.rosterCanModifyLibraries),
      canModifyPlaylists: active && Boolean(input.rosterCanModifyPlaylists),
      canManageVenues: active && Boolean(input.rosterCanManageVenues),
      canAccessAdminConsole: false,
    };
  }

  const isHost = input.role === 'host';
  return {
    isAssignedShowHost: false,
    canRunShow: isHost,
    canModifyLibraries: isHost,
    canModifyPlaylists: isHost,
    canManageVenues: isHost,
    // Admin console is strictly reserved for Master Admin accounts
    canAccessAdminConsole: false,
  };
}

export function isWsActionAllowed(
  actionType: unknown,
  isAuthenticatedHost: boolean,
  requireHostAuthForMutations = true
): boolean {
  if (typeof actionType !== 'string' || actionType.trim().length === 0) return false;
  if (GUEST_ALLOWED_WS_TYPES.has(actionType)) return true;
  if (!requireHostAuthForMutations) return true;
  return isAuthenticatedHost;
}
