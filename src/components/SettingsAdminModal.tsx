import React, { useCallback, useEffect, useState } from 'react';
import {
  ClientConsoleView,
  ComplianceModalTab,
  HostAnnouncement,
  HostRosterMember,
  HostScheduleShift,
  HostSubscriptionStatus,
  LiveStreamMasterMode,
  RoomState,
  User,
  Venue,
} from '../types';
import type { RackPresetId } from '../types/rack';
import {
  isMasterAdminEmail,
  hasCommercialGameShowsAccess,
  hasSundayRecordingAccess,
} from '../data/subscriptionPlans';
import { soundEngine } from '../utils/audio/audio';
import { getVaultSummary } from '../utils/storage/localMediaVaultDb';
import {
  OUTPUT_ROLE_GROUPS,
  STAGE_OUTPUT_ROLES,
  StageOutputRole,
  VideoOutputRoutingConfig,
  broadcastIdentifyScreens,
  createDefaultSlot,
  getOutputRoleMeta,
  launchAllEnabledOutputs,
  loadVideoOutputConfig,
  normalizeVideoOutputConfig,
  openOutputWindow,
  saveVideoOutputConfig,
  subscribeToVideoOutputConfig,
} from '../utils/integrations/videoOutputRouter';
import {
  X,
  User as UserIcon,
  Compass,
  Building2,
  Monitor,
  FolderOpen,
  Database,
  Shield,
  HardDriveDownload,
  Terminal,
  Check,
  Copy,
  RefreshCw,
  ExternalLink,
  Volume2,
  VolumeX,
  LogOut,
  CreditCard,
  Globe,
  Bot,
  Sliders,
  Trash2,
  RotateCcw,
  Megaphone,
  Gift,
  FileSpreadsheet,
  Lock,
  Users,
  UserPlus,
  QrCode,
  KeyRound,
  Phone,
  WifiOff,
  CalendarDays,
  Eye,
  ChevronDown,
  ChevronRight,
  Wrench,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { OfflineNetworkPanel } from './OfflineNetworkPanel';
import {
  HostScheduleManager,
  formatShiftDateShort,
  formatTime12h,
  getTodayIsoDate,
} from './HostScheduleManager';

export type SettingsAdminTab =
  | 'profile'
  | 'navigation'
  | 'venues'
  | 'roster'
  | 'schedule'
  | 'screens'
  | 'offline'
  | 'library'
  | 'database'
  | 'security'
  | 'data'
  | 'admin';

interface SystemOverviewResponse {
  isMasterAdmin: boolean;
  role: string;
  environment: string;
  uptimeSec: number;
  database: {
    mode: 'postgres' | 'local-memory';
    connected: boolean;
    postgresConfigured: boolean;
    usersCount: number;
    mediaDatabasesCount: number;
    mediaTracksCount: number;
    playlistsCount: number;
    venuesCount: number;
    activeSubscriptionsCount: number;
  };
  realtime: {
    connectedSockets: number;
    roomCode: string;
    activeMode: string;
    activeMasterMode: string;
    queueLength: number;
    hasCurrentSong: boolean;
    leaderboardCount: number;
  };
  security: {
    headersEnabled: boolean;
    authRateLimiterActive: boolean;
    aesEncryptionActive: boolean;
    envChecks: {
      jwtSecretSet: boolean;
      storageEncryptionSecretSet: boolean;
      databaseUrlSet: boolean;
      stripeSecretKeySet: boolean;
      stripeWebhookSecretSet: boolean;
      stripeAutomaticTaxEnabled: boolean;
    };
    stripeMode: 'live' | 'test' | 'unconfigured';
    policy: {
      requireHostAuthForMutations: boolean;
      authRateLimitPerMin: number;
      guestRoomLocked: boolean;
      blockSimulationEndpoints: boolean;
      enforceStrictOriginCheck: boolean;
      updatedAt: number;
    };
  };
}

interface SettingsAdminModalProps {
  isOpen: boolean;
  initialTab?: SettingsAdminTab;
  onClose: () => void;
  currentUser: User | null;
  currentSubscription: HostSubscriptionStatus;
  roomState: RoomState;
  activeVenue?: Venue;
  currentView: ClientConsoleView;
  masterStreamMode: LiveStreamMasterMode;
  workflowMode?: 'dj' | 'karaoke' | 'both' | 'recording';
  activeHostPreset: RackPresetId;
  isHostSidebarVisible: boolean;
  autoFadeOnDjSwitch: boolean;
  djFadeDurationMs: number;
  onChangeView: (view: ClientConsoleView) => void;
  onChangeMasterMode: (mode: LiveStreamMasterMode) => void;
  onChangeWorkflowMode?: (mode: 'dj' | 'karaoke' | 'both' | 'recording') => void;
  onSelectHostPreset: (preset: RackPresetId) => void;
  onToggleHostSidebar: () => void;
  onToggleAutoFade: () => void;
  onChangeDjFadeDurationMs: (ms: number) => void;
  onSetStageMode: (mode: RoomState['activeMode']) => void;
  onSetAnnouncement: (text: string, category: HostAnnouncement['category']) => void;
  onClearAnnouncement: () => void;
  onResetTrivia: () => void;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onOpenAuthModal: () => void;
  onOpenVenueManager: () => void;
  onOpenMonthlyPrizes?: () => void;
  onOpenPromotionsModal: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenLicensingGuide: () => void;
  onOpenComplianceModal: (tab: ComplianceModalTab) => void;
  onOpenAiExpert: () => void;
  onOpenAmbientModal: () => void;
  onOpenAuditionModal: () => void;
  onOpenMidiModal: () => void;
  onOpenVideoSettings: () => void;
  onNavigateHostTab: (tab: string) => void;
}

const NAV_ITEMS: {
  id: SettingsAdminTab;
  label: string;
  section: 'Live Show & Booth' | 'Setup & Admin';
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'navigation', label: 'Navigation & Modes', section: 'Live Show & Booth', icon: Compass },
  { id: 'screens', label: 'Screen & Stage', section: 'Live Show & Booth', icon: Monitor },
  { id: 'venues', label: 'Venue Management', section: 'Live Show & Booth', icon: Building2 },
  { id: 'library', label: 'Master Library', section: 'Live Show & Booth', icon: FolderOpen },
  { id: 'offline', label: 'Offline & Network', section: 'Live Show & Booth', icon: WifiOff },
  { id: 'profile', label: 'Profile & Account', section: 'Setup & Admin', icon: UserIcon },
  { id: 'roster', label: 'Host Roster', section: 'Setup & Admin', icon: Users },
  { id: 'schedule', label: 'Host Schedule', section: 'Setup & Admin', icon: CalendarDays },
  { id: 'database', label: 'Database & Storage', section: 'Setup & Admin', icon: Database },
  { id: 'security', label: 'Security Management', section: 'Setup & Admin', icon: Shield },
  { id: 'data', label: 'Data Management', section: 'Setup & Admin', icon: HardDriveDownload },
  { id: 'admin', label: 'Local Admin Console', section: 'Setup & Admin', icon: Terminal },
];

const SETUP_ADMIN_TAB_IDS = new Set<SettingsAdminTab>(
  NAV_ITEMS.filter((item) => item.section === 'Setup & Admin').map((item) => item.id)
);

const STAGE_MODES: { id: RoomState['activeMode']; label: string }[] = [
  { id: 'mixed', label: 'Mixed / Auto' },
  { id: 'karaoke', label: 'Karaoke Stage' },
  { id: 'trivia', label: 'Crowd Trivia' },
  { id: 'music_bingo', label: 'Singer Bingo' },
  { id: 'competition', label: 'Vocal Contest' },
];

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const SettingsAdminModal: React.FC<SettingsAdminModalProps> = ({
  isOpen,
  initialTab = 'profile',
  onClose,
  currentUser,
  currentSubscription,
  roomState,
  activeVenue,
  currentView,
  masterStreamMode,
  workflowMode = 'both',
  activeHostPreset,
  isHostSidebarVisible,
  autoFadeOnDjSwitch,
  djFadeDurationMs,
  onChangeView,
  onChangeMasterMode,
  onChangeWorkflowMode,
  onSelectHostPreset,
  onToggleHostSidebar,
  onToggleAutoFade,
  onChangeDjFadeDurationMs,
  onSetStageMode,
  onSetAnnouncement,
  onClearAnnouncement,
  onResetTrivia,
  onUserUpdated,
  onLogout,
  onOpenAuthModal,
  onOpenVenueManager,
  onOpenMonthlyPrizes,
  onOpenPromotionsModal,
  onOpenSubscriptionModal,
  onOpenLicensingGuide,
  onOpenComplianceModal,
  onOpenAiExpert,
  onOpenAmbientModal,
  onOpenAuditionModal,
  onOpenMidiModal,
  onOpenVideoSettings,
  onNavigateHostTab,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsAdminTab>(initialTab);
  const [isSetupAdminSectionOpen, setIsSetupAdminSectionOpen] = useState<boolean>(() =>
    SETUP_ADMIN_TAB_IDS.has(initialTab)
  );
  const [identifyingScreens, setIdentifyingScreens] = useState(false);
  const [videoOutputConfig, setVideoOutputConfig] = useState<VideoOutputRoutingConfig>(() =>
    loadVideoOutputConfig()
  );

  useEffect(() => {
    if (!isOpen) return;
    setVideoOutputConfig(loadVideoOutputConfig());
    return subscribeToVideoOutputConfig(setVideoOutputConfig);
  }, [isOpen]);
  const [overview, setOverview] = useState<SystemOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [vaultStats, setVaultStats] = useState<{ databases: number; tracks: number; playlists: number } | null>(null);

  // Profile editing
  const [displayNameDraft, setDisplayNameDraft] = useState(currentUser?.username || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Security policy editing
  const [policyDraft, setPolicyDraft] = useState({
    requireHostAuthForMutations: true,
    authRateLimitPerMin: 25,
    guestRoomLocked: false,
    blockSimulationEndpoints: false,
    enforceStrictOriginCheck: true,
  });
  const [policySaving, setPolicySaving] = useState(false);

  // Stage controls
  const [isMuted, setIsMuted] = useState(soundEngine.getMuted());
  const [announcementText, setAnnouncementText] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);

  // Host Roster management state
  const [rosterMembers, setRosterMembers] = useState<HostRosterMember[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterBusyId, setRosterBusyId] = useState<string | null>(null);
  const [confirmRemoveRosterId, setConfirmRemoveRosterId] = useState<string | null>(null);
  const [qrPassMemberId, setQrPassMemberId] = useState<string | null>(null);
  const [newHostName, setNewHostName] = useState('');
  const [newHostEmail, setNewHostEmail] = useState('');
  const [newHostPhone, setNewHostPhone] = useState('');
  const [newHostVenues, setNewHostVenues] = useState<string[]>([]);
  const [newHostCustomVenue, setNewHostCustomVenue] = useState('');
  const [newHostNotes, setNewHostNotes] = useState('');
  const [newHostCanModifyLibraries, setNewHostCanModifyLibraries] = useState(false);
  const [newHostCanModifyPlaylists, setNewHostCanModifyPlaylists] = useState(false);
  const [newHostCanManageVenues, setNewHostCanManageVenues] = useState(false);
  const [addingHost, setAddingHost] = useState(false);

  // Host Schedule summary state (for Profile quick preview & Admin Console counter)
  const [scheduleInitialMode, setScheduleInitialMode] = useState<'admin' | 'host'>('admin');
  const [myUpcomingShifts, setMyUpcomingShifts] = useState<HostScheduleShift[]>([]);
  const [teamUpcomingShiftsCount, setTeamUpcomingShiftsCount] = useState<number>(0);

  const isMasterAdmin = isMasterAdminEmail(currentUser?.email);
  const isAssignedShowHost = Boolean(currentUser?.hostPermissions?.isAssignedShowHost);
  const canManageAdminSettings = Boolean(
    currentUser && (isMasterAdmin || (currentUser.role === 'host' && !isAssignedShowHost))
  );
  const canModifyLibraries = Boolean(
    !currentUser?.hostPermissions || currentUser.hostPermissions.canModifyLibraries
  );
  const canAccessAdminData = canManageAdminSettings;

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setIsSetupAdminSectionOpen(SETUP_ADMIN_TAB_IDS.has(initialTab));
      setDisplayNameDraft(currentUser?.username || '');
      setFeedbackMessage(null);
      setConfirmResetPrefs(false);
      setConfirmRemoveRosterId(null);
    }
  }, [isOpen, initialTab, currentUser?.username]);

  const fetchOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const vault = await getVaultSummary().catch(() => null);
      if (vault) {
        setVaultStats({
          databases: vault.databaseCount,
          tracks: vault.trackCount,
          playlists: vault.playlistCount,
        });
      }

      const token = localStorage.getItem('pulsebeat_token') || '';
      if (!token || token === 'demo_guest_token') {
        setOverview(null);
        setOverviewLoading(false);
        return;
      }

      const res = await fetch('/api/admin/system-overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setOverviewError(body.error || 'Host or Master Admin sign-in required for server diagnostics.');
        setOverview(null);
        return;
      }
      const data = (await res.json()) as SystemOverviewResponse;
      setOverview(data);
      setPolicyDraft({
        requireHostAuthForMutations: data.security.policy.requireHostAuthForMutations,
        authRateLimitPerMin: data.security.policy.authRateLimitPerMin,
        guestRoomLocked: data.security.policy.guestRoomLocked,
        blockSimulationEndpoints: data.security.policy.blockSimulationEndpoints,
        enforceStrictOriginCheck: data.security.policy.enforceStrictOriginCheck,
      });
    } catch {
      setOverviewError('Unable to reach server diagnostics endpoint.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const fetchHostRoster = useCallback(async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') {
      setRosterMembers([]);
      return;
    }
    setRosterLoading(true);
    try {
      const res = await fetch('/api/admin/host-roster', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setRosterMembers([]);
        return;
      }
      const data = await res.json();
      setRosterMembers(Array.isArray(data.roster) ? data.roster : []);
    } catch {
      setRosterMembers([]);
    } finally {
      setRosterLoading(false);
    }
  }, []);

  const fetchScheduleSummary = useCallback(async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') {
      setMyUpcomingShifts([]);
      setTeamUpcomingShiftsCount(0);
      return;
    }
    const today = getTodayIsoDate();
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const myRes = await fetch('/api/host/my-schedule', { headers });
      if (myRes.ok) {
        const myData = await myRes.json();
        const mine: HostScheduleShift[] = Array.isArray(myData.shifts) ? myData.shifts : [];
        setMyUpcomingShifts(
          mine.filter((s) => s.date >= today && s.status !== 'cancelled' && s.status !== 'completed')
        );
      }
      if (canManageAdminSettings) {
        const adminRes = await fetch('/api/admin/host-schedules', { headers });
        if (adminRes.ok) {
          const adminData = await adminRes.json();
          const all: HostScheduleShift[] = Array.isArray(adminData.shifts) ? adminData.shifts : [];
          setTeamUpcomingShiftsCount(
            all.filter((s) => s.date >= today && s.status !== 'cancelled' && s.status !== 'completed').length
          );
        }
      }
    } catch {
      // Non-fatal summary fetch
    }
  }, [canManageAdminSettings]);

  const handleSchedulesSynced = useCallback(
    ({ myShifts, allShifts }: { myShifts: HostScheduleShift[]; allShifts: HostScheduleShift[] }) => {
      const today = getTodayIsoDate();
      setMyUpcomingShifts(
        myShifts.filter((s) => s.date >= today && s.status !== 'cancelled' && s.status !== 'completed')
      );
      setTeamUpcomingShiftsCount(
        allShifts.filter((s) => s.date >= today && s.status !== 'cancelled' && s.status !== 'completed').length
      );
    },
    []
  );

  useEffect(() => {
    if (isOpen) {
      fetchOverview();
      fetchScheduleSummary();
      if (canManageAdminSettings) {
        fetchHostRoster();
      }
    }
  }, [isOpen, fetchOverview, fetchScheduleSummary, fetchHostRoster, canManageAdminSettings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const showNotice = (tone: 'success' | 'error', text: string) => {
    setFeedbackMessage({ tone, text });
    window.setTimeout(() => {
      setFeedbackMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showNotice('error', 'Clipboard copy was blocked by the browser.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayNameDraft.trim();
    if (trimmed.length < 2) {
      showNotice('error', 'Display name must be at least 2 characters.');
      return;
    }
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') {
      showNotice('error', 'Sign in with a registered account to save profile changes.');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Could not update display name.');
        return;
      }
      if (data.user) {
        onUserUpdated(data.user);
      }
      showNotice('success', 'Profile display name saved.');
    } catch {
      showNotice('error', 'Network error saving profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveSecurityPolicy = async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) {
      showNotice('error', 'Sign in as a Host or Master Admin to update security settings.');
      return;
    }
    setPolicySaving(true);
    try {
      const res = await fetch('/api/admin/security-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(policyDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Failed to update security policy.');
        return;
      }
      showNotice('success', 'Security policy saved and enforced on server.');
      fetchOverview();
    } catch {
      showNotice('error', 'Could not connect to server to save security policy.');
    } finally {
      setPolicySaving(false);
    }
  };

  const handleDownloadWorkspaceBackup = async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) {
      showNotice('error', 'Sign in as a Host or Master Admin to export workspace backups.');
      return;
    }
    try {
      const res = await fetch('/api/admin/backup-snapshot', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showNotice('error', body.error || 'Workspace backup export failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `showdrive-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice('success', 'Workspace backup JSON downloaded.');
    } catch {
      showNotice('error', 'Could not download workspace backup.');
    }
  };

  const handleDownloadPersonalData = async () => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) {
      showNotice('error', 'Sign in first to export your personal data.');
      return;
    }
    try {
      const res = await fetch('/api/privacy/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showNotice('error', 'Could not export personal data.');
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `showdrive-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice('success', 'Personal data JSON exported.');
    } catch {
      showNotice('error', 'Failed to export personal data.');
    }
  };

  const handleDownloadSingersCsv = async () => {
    try {
      const res = await fetch('/api/singers/export');
      if (!res.ok) {
        showNotice('error', 'Singer CSV export is unavailable.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `showdrive-singers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice('success', 'Singer history CSV downloaded.');
    } catch {
      showNotice('error', 'Failed to download singer CSV.');
    }
  };

  const handleRunDbCleanup = async () => {
    if (!canModifyLibraries) {
      showNotice('error', 'Master library cleanup requires Admin permissions.');
      return;
    }
    const token = localStorage.getItem('pulsebeat_token') || '';
    setCleanupBusy(true);
    try {
      const res = await fetch('/api/media/databases/cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: 'duplicates', deleteTracks: true }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showNotice('error', body.error || 'Database cleanup failed.');
        return;
      }
      showNotice('success', 'Duplicate media database cleanup completed.');
      fetchOverview();
    } catch {
      showNotice('error', 'Could not reach database cleanup endpoint.');
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleAddRosterHost = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newHostName.trim();
    const trimmedEmail = newHostEmail.trim().toLowerCase();
    const trimmedPhone = newHostPhone.trim();
    const phoneDigits = trimmedPhone.replace(/\D+/g, '');
    if (trimmedName.length < 2) {
      showNotice('error', 'Enter the host full name (at least 2 characters).');
      return;
    }
    if (!trimmedEmail && phoneDigits.length < 7) {
      showNotice('error', 'Enter a Google/sign-in email, a verification phone number (for QR / Host Code login), or both.');
      return;
    }
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) {
      showNotice('error', 'Sign in as an Admin to assign show hosts.');
      return;
    }

    const combinedVenues = Array.from(
      new Set([
        ...newHostVenues,
        ...(newHostCustomVenue.trim() ? [newHostCustomVenue.trim()] : []),
      ])
    );

    setAddingHost(true);
    try {
      const res = await fetch('/api/admin/host-roster', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail || undefined,
          phone: trimmedPhone || undefined,
          assignedVenues: combinedVenues,
          assignedVenue: combinedVenues[0] || undefined,
          notes: newHostNotes.trim() || undefined,
          canRunShow: true,
          canModifyLibraries: newHostCanModifyLibraries,
          canModifyPlaylists: newHostCanModifyPlaylists,
          canManageVenues: newHostCanManageVenues,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Could not assign show host.');
        return;
      }
      if (Array.isArray(data.roster)) {
        setRosterMembers(data.roster);
      } else {
        await fetchHostRoster();
      }
      if (data.member?.id && !trimmedEmail) {
        setQrPassMemberId(data.member.id);
      }
      setNewHostName('');
      setNewHostEmail('');
      setNewHostPhone('');
      setNewHostVenues([]);
      setNewHostCustomVenue('');
      setNewHostNotes('');
      setNewHostCanModifyLibraries(false);
      setNewHostCanModifyPlaylists(false);
      setNewHostCanManageVenues(false);
      showNotice(
        'success',
        `${trimmedName} assigned with Venue Host Code ${data.member?.venueHostCode || ''}.`
      );
    } catch {
      showNotice('error', 'Network error adding host to roster.');
    } finally {
      setAddingHost(false);
    }
  };

  const handleUpdateRosterHost = async (
    id: string,
    patch: Partial<{
      active: boolean;
      canModifyLibraries: boolean;
      canModifyPlaylists: boolean;
      canManageVenues: boolean;
    }>
  ) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setRosterBusyId(id);
    try {
      const res = await fetch(`/api/admin/host-roster/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Failed to update host permissions.');
        return;
      }
      if (Array.isArray(data.roster)) {
        setRosterMembers(data.roster);
      } else {
        await fetchHostRoster();
      }
      showNotice('success', 'Host roster permissions updated immediately.');
    } catch {
      showNotice('error', 'Could not update host roster member.');
    } finally {
      setRosterBusyId(null);
    }
  };

  const handleRotateRosterHostCode = async (id: string) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setRosterBusyId(id);
    try {
      const res = await fetch(`/api/admin/host-roster/${encodeURIComponent(id)}/rotate-code`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Could not rotate Venue Host Code.');
        return;
      }
      if (Array.isArray(data.roster)) {
        setRosterMembers(data.roster);
      } else {
        await fetchHostRoster();
      }
      showNotice(
        'success',
        `New Venue Host Code issued: ${data.member?.venueHostCode || ''}. Previous QR pass revoked.`
      );
    } catch {
      showNotice('error', 'Network error rotating host code.');
    } finally {
      setRosterBusyId(null);
    }
  };

  const handleRemoveRosterHost = async (id: string) => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token) return;
    setRosterBusyId(id);
    try {
      const res = await fetch(`/api/admin/host-roster/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Could not remove host from roster.');
        return;
      }
      if (Array.isArray(data.roster)) {
        setRosterMembers(data.roster);
      } else {
        await fetchHostRoster();
      }
      if (qrPassMemberId === id) setQrPassMemberId(null);
      setConfirmRemoveRosterId(null);
      showNotice('success', 'Host removed from roster.');
    } catch {
      showNotice('error', 'Network error removing host.');
    } finally {
      setRosterBusyId(null);
    }
  };

  const handleResetLocalUiPreferences = () => {
    try {
      localStorage.removeItem('showdrive_master_mode');
      localStorage.removeItem('crowdpilot_master_mode');
      localStorage.removeItem('showdrive_dj_fade_ms');
      localStorage.removeItem('crowdpilot_dj_fade_ms');
      localStorage.removeItem('showdrive_auto_fade_dj');
      localStorage.removeItem('crowdpilot_auto_fade_dj');
      localStorage.removeItem('crowdpilot_host_sidebar_visible');
      localStorage.removeItem('showdrive_rack_preset');
      localStorage.removeItem('crowdpilot_rack_preset');
    } catch {}
    setConfirmResetPrefs(false);
    showNotice('success', 'Local UI preferences reset to defaults (account and library data untouched).');
  };

  const guestJoinUrl = `${window.location.origin}?view=guest&room=${encodeURIComponent(roomState.roomCode)}`;
  const activeTabMeta = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Local Admin Console"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl h-[88vh] max-h-[820px] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* TOP HEADER BAR */}
        <div className="h-14 px-5 border-b border-neutral-800 flex items-center justify-between gap-4 shrink-0 bg-neutral-950">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-neutral-400 whitespace-nowrap">Settings &amp; Admin</span>
            <span className="text-neutral-600">/</span>
            <span className="font-semibold text-white truncate">{activeTabMeta.label}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={fetchOverview}
              disabled={overviewLoading}
              className="px-3 py-1.5 rounded-lg border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition cursor-pointer"
              aria-label="Close Settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BODY: 240px SIDEBAR + FLAT WORKSPACE VIEWPORT */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* LEFT SIDEBAR NAVIGATION */}
          <aside className="w-60 border-r border-neutral-800 bg-neutral-950 p-3 overflow-y-auto shrink-0 hidden md:flex flex-col justify-between gap-6">
            <div className="space-y-4">
              {/* Live Show & Booth Controls (always visible) */}
              <div className="space-y-1">
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-400/90">
                  Live Show &amp; Booth
                </div>
                {NAV_ITEMS.filter((item) => item.section === 'Live Show & Booth').map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full px-3 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-neutral-800 text-white'
                          : 'text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-neutral-500'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Clear Visual Divider + Collapse-by-Default Setup & Admin Group */}
              <div className="pt-3 border-t-2 border-neutral-800 space-y-1.5">
                <button
                  type="button"
                  onClick={() => setIsSetupAdminSectionOpen((prev) => !prev)}
                  aria-expanded={isSetupAdminSectionOpen}
                  className="w-full px-2.5 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800/80 flex items-center justify-between gap-2 transition cursor-pointer"
                  title="Collapse or expand setup-heavy & admin controls"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300 truncate">
                      Setup &amp; Admin
                    </span>
                  </div>
                  {isSetupAdminSectionOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  )}
                </button>

                {isSetupAdminSectionOpen && (
                  <div className="space-y-1 pt-0.5">
                    {NAV_ITEMS.filter((item) => item.section === 'Setup & Admin').map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full px-3 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-neutral-800 text-white'
                              : 'text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900'
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-neutral-500'}`} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-800 px-2 space-y-1 text-xs text-neutral-500">
              <div className="text-neutral-300 font-medium truncate">
                {currentUser ? currentUser.username : 'Guest Session'}
              </div>
              <div className="truncate">
                {isMasterAdmin
                  ? 'Master Admin'
                  : isAssignedShowHost
                  ? 'Assigned Show Host'
                  : currentUser
                  ? `${currentUser.role} account`
                  : 'Not signed in'}
              </div>
            </div>
          </aside>

          {/* RIGHT CONTENT VIEWPORT */}
          <div className="flex-1 overflow-y-auto bg-neutral-950">
            {/* Mobile Section Selector */}
            <div className="md:hidden p-3 border-b border-neutral-800 bg-neutral-950">
              <select
                value={activeTab}
                onChange={(e) => setActiveTab(e.target.value as SettingsAdminTab)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-medium text-white focus:outline-none"
              >
                {NAV_ITEMS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.section} — {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-6 max-w-4xl space-y-8">
              {feedbackMessage && (
                <div
                  className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
                    feedbackMessage.tone === 'success'
                      ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                  }`}
                >
                  <span>{feedbackMessage.text}</span>
                  <button
                    type="button"
                    onClick={() => setFeedbackMessage(null)}
                    className="text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 1. PROFILE & ACCOUNT */}
              {activeTab === 'profile' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Profile &amp; Account</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Manage your host identity, subscription tier, billing, and session security.
                    </p>
                  </div>

                  {currentUser ? (
                    <>
                      <form onSubmit={handleSaveProfile} className="space-y-4 pt-2 border-t border-neutral-800">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-neutral-300 block">Display Name</label>
                            <input
                              type="text"
                              value={displayNameDraft}
                              onChange={(e) => setDisplayNameDraft(e.target.value)}
                              maxLength={60}
                              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-sm text-white focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-neutral-300 block">Account Role &amp; Access</label>
                            <div className="px-3 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800 text-sm text-neutral-300">
                              {isMasterAdmin
                                ? 'Master Admin (Unlimited Access)'
                                : isAssignedShowHost
                                ? 'Assigned Show Host (Full Show · Libraries Protected)'
                                : `${currentUser.role} Account`}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="text-xs text-neutral-500">
                            Account ID: <span className="font-mono text-neutral-400">{currentUser.id}</span>
                          </div>
                          <button
                            type="submit"
                            disabled={profileSaving}
                            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {profileSaving ? 'Saving...' : 'Save Display Name'}
                          </button>
                        </div>
                      </form>

                      {(currentUser.venueHostCode || currentUser.hostPermissions?.venueHostCode) && (
                        <div className="pt-5 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <div className="text-sm font-semibold text-white flex items-center gap-2">
                              <KeyRound className="w-4 h-4 text-cyan-400" />
                              <span>Your Unique Venue Host Code</span>
                            </div>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              Use this personal host code with your assigned venues for quick booth check-in.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-700 font-mono text-sm font-semibold text-cyan-300 tracking-wider tabular-nums">
                              {currentUser.venueHostCode || currentUser.hostPermissions?.venueHostCode}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  'myHostCode',
                                  currentUser.venueHostCode || currentUser.hostPermissions?.venueHostCode || ''
                                )
                              }
                              className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                            >
                              {copiedKey === 'myHostCode' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedKey === 'myHostCode' ? 'Copied' : 'Copy Code'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Host Schedule Summary inside Host Settings (Profile) */}
                      <div className="pt-5 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="text-sm font-semibold text-white flex items-center gap-2">
                            <CalendarDays className="w-4 h-4 text-cyan-400" />
                            <span>My Host Schedule</span>
                          </div>
                          {myUpcomingShifts.length > 0 ? (
                            <p className="text-xs text-neutral-300 font-mono tabular-nums">
                              Next: <span className="font-sans font-semibold text-white">{myUpcomingShifts[0].venueName}</span>
                              <span className="mx-1.5 text-neutral-600">·</span>
                              {formatShiftDateShort(myUpcomingShifts[0].date)} ({formatTime12h(myUpcomingShifts[0].startTime)}–{formatTime12h(myUpcomingShifts[0].endTime)})
                              {myUpcomingShifts.length > 1 && (
                                <span className="font-sans text-neutral-400"> · +{myUpcomingShifts.length - 1} more</span>
                              )}
                            </p>
                          ) : (
                            <p className="text-xs text-neutral-400">
                              View assigned venue shifts, confirm gigs, request host replacements, or export to your calendar.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleInitialMode('host');
                            setActiveTab('schedule');
                          }}
                          className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                        >
                          <CalendarDays className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Open Host Schedule{myUpcomingShifts.length > 0 ? ` (${myUpcomingShifts.length})` : ''}</span>
                        </button>
                      </div>

                      <div className="pt-6 border-t border-neutral-800 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <h3 className="text-sm font-semibold text-white">Plan &amp; Referrals</h3>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              Active plan: <span className="text-neutral-200 font-medium">{currentSubscription.tierName}</span>
                              <span className="mx-1.5 text-neutral-600">·</span>
                              <span className="tabular-nums">{currentSubscription.price}</span>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenSubscriptionModal();
                              }}
                              className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                            >
                              <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
                              <span>Manage Plan &amp; Billing</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenSubscriptionModal();
                              }}
                              className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-emerald-300 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                            >
                              <Gift className="w-3.5 h-3.5" />
                              <span>Refer &amp; Earn Free Month</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-6 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-semibold text-white">Session Control</h3>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Sign out of this browser session cleanly. Your cloud account and local folder backups stay preserved.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onLogout();
                          }}
                          className="px-4 py-2 rounded-lg border border-rose-800/70 bg-rose-950/30 hover:bg-rose-950/60 text-xs font-medium text-rose-300 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="pt-4 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                      <p className="text-xs text-neutral-400">
                        You are browsing as a guest. Sign in to edit your profile, sync cloud venues, and unlock the Local Admin Console.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuthModal();
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                      >
                        Sign In / Create Account
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 2. NAVIGATION & WORKSPACE MODES */}
              {activeTab === 'navigation' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Navigation &amp; Workspace Modes</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Control your active host mode, rack layout preset, DJ crossfade behavior, and quick console jumps.
                    </p>
                  </div>

                  {/* Active Booth Workflow & Suite Selector */}
                  <div className="pt-4 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Active Host Mode &amp; Suites</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {(() => {
                        const canUseGames = hasCommercialGameShowsAccess(currentSubscription, currentUser?.email);
                        const canUseRecording = hasSundayRecordingAccess(currentSubscription, currentUser?.email);
                        const modeCards = [
                          {
                            id: 'dj',
                            label: 'DJ Mode (Dual Deck)',
                            desc: 'Beat Grid, 5-stem AI & any deck plays any track',
                            isActive: workflowMode === 'dj',
                            lockedReason: null as string | null,
                            onSelect: () => {
                              onChangeView('host');
                              onChangeWorkflowMode?.('dj');
                              onChangeMasterMode('dj');
                              onNavigateHostTab('dj');
                              onClose();
                            },
                          },
                          {
                            id: 'karaoke',
                            label: 'Live Karaoke Stage',
                            desc: 'Singer rotation, lyrics & assign to Deck A or B',
                            isActive: workflowMode === 'karaoke',
                            lockedReason: null as string | null,
                            onSelect: () => {
                              onChangeView('host');
                              onChangeWorkflowMode?.('karaoke');
                              onChangeMasterMode('venue');
                              onNavigateHostTab('karaoke');
                              onClose();
                            },
                          },
                          {
                            id: 'both',
                            label: 'Both (Karaoke + DJ)',
                            desc: 'Run rotation & music freely on Deck A & Deck B',
                            isActive: workflowMode === 'both',
                            lockedReason: null as string | null,
                            onSelect: () => {
                              onChangeView('host');
                              onChangeWorkflowMode?.('both');
                              onChangeMasterMode('venue');
                              onNavigateHostTab('karaoke');
                              onClose();
                            },
                          },
                          {
                            id: 'games',
                            label: 'Game Shows & Points',
                            desc: 'Bingo, Trivia, Prize Wheel, Contest & Polls',
                            isActive: masterStreamMode === 'games' && canUseGames,
                            lockedReason: canUseGames ? null : 'Commercial Plan',
                            onSelect: () => {
                              if (!canUseGames) {
                                onClose();
                                onOpenSubscriptionModal();
                                return;
                              }
                              onChangeView('host');
                              onChangeMasterMode('games');
                              onNavigateHostTab('games');
                              onClose();
                            },
                          },
                          {
                            id: 'recording',
                            label: 'Sunday Recording Suite',
                            desc: 'Mini-DAW, multi-input capture & video sync',
                            isActive: workflowMode === 'recording' && canUseRecording,
                            lockedReason: canUseRecording ? null : 'KJ / DJ / Commercial',
                            onSelect: () => {
                              if (!canUseRecording) {
                                onClose();
                                onOpenSubscriptionModal();
                                return;
                              }
                              onChangeView('host');
                              onChangeWorkflowMode?.('recording');
                              onNavigateHostTab('sunday_studio');
                              onClose();
                            },
                          },
                        ];
                        return modeCards.map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={mode.onSelect}
                            className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                              mode.isActive
                                ? 'bg-neutral-900 border-cyan-500 text-white'
                                : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700 hover:bg-neutral-900'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white">{mode.label}</span>
                              {mode.lockedReason && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 whitespace-nowrap">
                                  {mode.lockedReason}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-neutral-400 mt-0.5">{mode.desc}</div>
                          </button>
                        ));
                      })()}
                    </div>
                  </div>

                  {/* Sidebar & Auto-Fade Preferences */}
                  <div className="pt-6 border-t border-neutral-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">Master Side Menu</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Show or hide the slide-out Master Side Menu containing views, venue, settings, and account controls.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onToggleHostSidebar}
                        className={`px-4 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                          isHostSidebarVisible
                            ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
                        }`}
                      >
                        {isHostSidebarVisible ? 'Menu Open' : 'Menu Hidden'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-neutral-900">
                      <div>
                        <div className="text-sm font-semibold text-white">Karaoke → DJ Auto-Fade</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Automatically crossfade out an active karaoke song when switching to DJ Mode.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={djFadeDurationMs}
                          onChange={(e) => onChangeDjFadeDurationMs(Number(e.target.value))}
                          className="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-mono text-white cursor-pointer"
                        >
                          <option value={2000}>2.0s fade</option>
                          <option value={3500}>3.5s fade</option>
                          <option value={5000}>5.0s fade</option>
                          <option value={6000}>6.0s fade</option>
                        </select>
                        <button
                          type="button"
                          onClick={onToggleAutoFade}
                          className={`px-4 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                            autoFadeOnDjSwitch
                              ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-300'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                          }`}
                        >
                          {autoFadeOnDjSwitch ? 'Auto-Fade On' : 'Auto-Fade Off'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* All Suites, Tabs & Booth Tools Direct Launcher */}
                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">All Suites, Tabs &amp; Booth Tools</div>
                    <p className="text-xs text-neutral-400">
                      Jump straight into any ShowDrive studio, game show, points tool, or hardware config.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {(() => {
                        const canUseGames = hasCommercialGameShowsAccess(currentSubscription, currentUser?.email);
                        const canUseRecording = hasSundayRecordingAccess(currentSubscription, currentUser?.email);
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onNavigateHostTab('games');
                                onClose();
                              }}
                              className="px-3.5 py-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 hover:bg-amber-950/60 text-left text-xs font-semibold text-amber-200 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <span>Game Shows &amp; Points Hub</span>
                              {!canUseGames && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 whitespace-nowrap">
                                  Commercial
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onNavigateHostTab('sunday_studio');
                                onClose();
                              }}
                              className="px-3.5 py-2.5 rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/60 text-left text-xs font-semibold text-rose-200 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <span>Sunday Recording Suite &amp; Mini-DAW</span>
                              {!canUseRecording && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 whitespace-nowrap">
                                  KJ / DJ / Comm
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onNavigateHostTab('library');
                                onClose();
                              }}
                              className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                            >
                              Media Library &amp; Local Drives
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onNavigateHostTab('streaming');
                                onClose();
                              }}
                              className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                            >
                              Streaming Hub (YouTube / Spotify / KaraFun)
                            </button>
                            {onOpenMonthlyPrizes && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenMonthlyPrizes();
                                }}
                                className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-amber-200 transition cursor-pointer flex items-center justify-between gap-2"
                              >
                                <span>Monthly Prizes &amp; Points Leaderboard</span>
                                {!canUseGames && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 whitespace-nowrap">
                                    Commercial
                                  </span>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenPromotionsModal();
                              }}
                              className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-emerald-200 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <span>Promotions &amp; Points Deals</span>
                              {!canUseGames && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 whitespace-nowrap">
                                  Commercial
                                </span>
                              )}
                            </button>
                          </>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateHostTab('stream_deck');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Macro Pad (Stream Deck SFX)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateHostTab('webcam');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Host Cam &amp; OBS Virtual Monitor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateHostTab('players');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Audience &amp; Singer Leaderboard
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateHostTab('wishlist');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Singer Song Wishlist Hub
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateHostTab('migration');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Singer CSV Migration &amp; Profiles
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAmbientModal();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Booth Audio &amp; Auto-Fade Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenVideoSettings();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 transition cursor-pointer"
                      >
                        Stage &amp; Multi-Monitor Outputs
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('stage');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-300 transition cursor-pointer"
                      >
                        Big Screen Stage View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('guest');
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-300 transition cursor-pointer"
                      >
                        Guest Mobile View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAiExpert();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5 text-cyan-400" />
                        <span>AI System Expert &amp; Copilot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLicensingGuide();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Public Performance Licensing Guide</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenMidiModal();
                        }}
                        className="px-3.5 py-2.5 rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-left text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                        <span>MIDI Hardware &amp; Macro Mapping</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. VENUE MANAGEMENT */}
              {activeTab === 'venues' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Venue Management</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Inspect the active room code, share guest join links, and manage venues or promotions.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                      <div className="text-xs text-neutral-500">Active Venue</div>
                      <div className="text-base font-semibold text-white mt-1">
                        {activeVenue?.name || 'Default Venue'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Room Broadcast Code</div>
                      <div className="text-base font-mono font-semibold text-cyan-400 mt-1 tabular-nums">
                        {roomState.roomCode}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Saved Venues</div>
                      <div className="text-base font-mono font-semibold text-white mt-1 tabular-nums">
                        {roomState.venuesList?.length ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Guest Join Link</div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={guestJoinUrl}
                        className="flex-1 px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-mono text-neutral-300"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyText('joinUrl', guestJoinUrl)}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === 'joinUrl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'joinUrl' ? 'Copied' : 'Copy Join URL'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText('roomCode', roomState.roomCode)}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === 'roomCode' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'roomCode' ? 'Copied' : 'Copy Code'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-neutral-800 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenVenueManager();
                      }}
                      className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                    >
                      Open Full Venue Manager
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPromotionsModal();
                      }}
                      className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white transition cursor-pointer whitespace-nowrap"
                    >
                      Promotions &amp; Prize Receipts
                    </button>
                  </div>
                </div>
              )}

              {/* 3B. HOST ROSTER (UNIQUE VENUE HOST CODES, QR ACTIVATION & ANTI-SABOTAGE LIBRARY PROTECTION) */}
              {activeTab === 'roster' && (
                <div className="space-y-8">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-white">Host Roster &amp; Venue Access Passes</h2>
                      <p className="text-xs text-neutral-400 mt-1">
                        Every assigned Show Host receives a unique Venue Host Code and scannable QR Activation Pass. Hosts can sign in via Google, QR Pass, or Host Code + Phone verification across assigned venues with Master Libraries locked.
                      </p>
                    </div>
                    {canManageAdminSettings && (
                      <div className="text-xs font-mono text-neutral-400 tabular-nums">
                        {rosterMembers.filter((m) => m.active).length} active / {rosterMembers.length} total
                      </div>
                    )}
                  </div>

                  {!canManageAdminSettings ? (
                    <div className="pt-4 border-t border-neutral-800 space-y-4">
                      {isAssignedShowHost ? (
                        <div className="p-4 rounded-xl border border-amber-700/50 bg-amber-950/25 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-semibold text-white">
                              <Lock className="w-4 h-4 text-amber-400" />
                              <span>Assigned Show Host Access</span>
                            </div>
                            {currentUser?.hostPermissions?.venueHostCode && (
                              <span className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 font-mono text-xs text-cyan-300 tracking-wider">
                                {currentUser.hostPermissions.venueHostCode}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-300">
                            Full live show capabilities are enabled for your assigned venue(s) while Master Libraries and Admin settings stay protected.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-900/80 border border-neutral-800">
                              <span className="text-neutral-300">Live Show (Karaoke, DJ, Games, Stage)</span>
                              <span className="text-emerald-400 font-medium">Enabled</span>
                            </div>
                            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-900/80 border border-neutral-800">
                              <span className="text-neutral-300">Search, Cue &amp; Play Master Library</span>
                              <span className="text-emerald-400 font-medium">Enabled</span>
                            </div>
                            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-900/80 border border-neutral-800">
                              <span className="text-neutral-300">Modify / Delete Master Libraries</span>
                              <span className={currentUser?.hostPermissions?.canModifyLibraries ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'}>
                                {currentUser?.hostPermissions?.canModifyLibraries ? 'Allowed' : 'Protected'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-900/80 border border-neutral-800">
                              <span className="text-neutral-300">Modify Master Playlists</span>
                              <span className={currentUser?.hostPermissions?.canModifyPlaylists ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'}>
                                {currentUser?.hostPermissions?.canModifyPlaylists ? 'Allowed' : 'Protected'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/40 text-xs text-neutral-400 flex items-center gap-2">
                          <Lock className="w-4 h-4 text-neutral-500 shrink-0" />
                          <span>Sign in as a Workspace Admin or Master Admin to assign Show Hosts and issue Venue Host Codes.</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Assign New Show Host Form */}
                      <form onSubmit={handleAddRosterHost} className="pt-4 border-t border-neutral-800 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-white">
                            <UserPlus className="w-4 h-4 text-cyan-400" />
                            <span>Assign New Show Host</span>
                          </div>
                          <span className="text-[11px] text-neutral-400">
                            Email optional — use Phone + QR Pass if host has no email
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-300 block">Full Name (Required)</label>
                            <input
                              type="text"
                              required
                              value={newHostName}
                              onChange={(e) => setNewHostName(e.target.value)}
                              placeholder="e.g. Alex Rivera"
                              maxLength={80}
                              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-300 block">
                              Verification Phone <span className="text-neutral-500">(QR / Code login)</span>
                            </label>
                            <input
                              type="tel"
                              value={newHostPhone}
                              onChange={(e) => setNewHostPhone(e.target.value)}
                              placeholder="e.g. (555) 234-5678"
                              maxLength={32}
                              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-300 block">
                              Google / Email <span className="text-neutral-500">(Optional)</span>
                            </label>
                            <input
                              type="email"
                              value={newHostEmail}
                              onChange={(e) => setNewHostEmail(e.target.value)}
                              placeholder="host@gmail.com"
                              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                        </div>

                        {/* Multi-Venue Assignment */}
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-neutral-300">
                            Assigned Venues <span className="text-neutral-500">(Leave unchecked for All Venues, or pick specific venues)</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {(roomState.venuesList || []).map((v) => {
                              const checked = newHostVenues.includes(v.name);
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() =>
                                    setNewHostVenues((prev) =>
                                      prev.includes(v.name) ? prev.filter((item) => item !== v.name) : [...prev, v.name]
                                    )
                                  }
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                                    checked
                                      ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200'
                                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                                  }`}
                                >
                                  {v.name}
                                </button>
                              );
                            })}
                            <input
                              type="text"
                              value={newHostCustomVenue}
                              onChange={(e) => setNewHostCustomVenue(e.target.value)}
                              placeholder="Or type venue name..."
                              maxLength={80}
                              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 min-w-[170px]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer">
                            <div>
                              <div className="text-neutral-200 font-medium">Library Edits</div>
                              <div className="text-[11px] text-neutral-500">Default OFF (Anti-Sabotage)</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={newHostCanModifyLibraries}
                              onChange={(e) => setNewHostCanModifyLibraries(e.target.checked)}
                              className="w-4 h-4 accent-cyan-500"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer">
                            <div>
                              <div className="text-neutral-200 font-medium">Playlist Edits</div>
                              <div className="text-[11px] text-neutral-500">Default OFF (Play Only)</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={newHostCanModifyPlaylists}
                              onChange={(e) => setNewHostCanModifyPlaylists(e.target.checked)}
                              className="w-4 h-4 accent-cyan-500"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer">
                            <div>
                              <div className="text-neutral-200 font-medium">Venue Settings</div>
                              <div className="text-[11px] text-neutral-500">Default OFF</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={newHostCanManageVenues}
                              onChange={(e) => setNewHostCanManageVenues(e.target.checked)}
                              className="w-4 h-4 accent-cyan-500"
                            />
                          </label>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                          <input
                            type="text"
                            value={newHostNotes}
                            onChange={(e) => setNewHostNotes(e.target.value)}
                            placeholder="Optional shift notes (e.g. Friday & Saturday Karaoke Host)"
                            maxLength={140}
                            className="flex-1 px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                          />
                          <button
                            type="submit"
                            disabled={addingHost}
                            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {addingHost ? 'Issuing Host Code...' : 'Assign Host & Generate Code'}
                          </button>
                        </div>
                      </form>

                      {/* Active QR Activation Pass Card (when Admin selects a Host's QR Pass) */}
                      {(() => {
                        const passMember = rosterMembers.find((m) => m.id === qrPassMemberId);
                        if (!passMember) return null;
                        const qrUrl = `${window.location.origin}/?hostActivate=${encodeURIComponent(passMember.qrActivationToken)}`;
                        return (
                          <div className="p-5 rounded-xl border border-cyan-600/50 bg-neutral-900/80 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-white flex items-center gap-2">
                                  <QrCode className="w-4 h-4 text-cyan-400" />
                                  <span>Host QR Activation Pass — {passMember.name}</span>
                                </div>
                                <p className="text-xs text-neutral-400 mt-0.5">
                                  Have the host scan this QR code on their phone, tablet, or booth laptop and verify their Full Name + Phone Number (no email required).
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setQrPassMemberId(null)}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                                aria-label="Close QR Pass"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center gap-5">
                              <div className="p-3 rounded-xl bg-white shrink-0">
                                <QRCodeSVG value={qrUrl} size={156} level="M" includeMargin={false} />
                              </div>

                              <div className="flex-1 w-full space-y-3 text-xs">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800">
                                    <div className="text-[11px] text-neutral-500">Unique Venue Host Code</div>
                                    <div className="font-mono text-sm font-bold text-cyan-300 tracking-wider mt-0.5">
                                      {passMember.venueHostCode}
                                    </div>
                                  </div>
                                  <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800">
                                    <div className="text-[11px] text-neutral-500">Assigned Venues</div>
                                    <div className="text-xs font-medium text-white mt-0.5 truncate">
                                      {passMember.assignedVenues.length > 0
                                        ? passMember.assignedVenues.join(', ')
                                        : 'All Workspace Venues'}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(`qr_${passMember.id}`, qrUrl)}
                                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                                  >
                                    {copiedKey === `qr_${passMember.id}` ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{copiedKey === `qr_${passMember.id}` ? 'Link Copied' : 'Copy Activation Link'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(`code_${passMember.id}`, passMember.venueHostCode)}
                                    className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                                  >
                                    {copiedKey === `code_${passMember.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                                    )}
                                    <span>{copiedKey === `code_${passMember.id}` ? 'Code Copied' : 'Copy Host Code'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={rosterBusyId === passMember.id}
                                    onClick={() => handleRotateRosterHostCode(passMember.id)}
                                    className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-amber-700/60 text-amber-300 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                                    title="Revoke old code/QR immediately and generate a new unique code"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span>Rotate Code &amp; QR</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Assigned Host Roster Table */}
                      <div className="pt-6 border-t border-neutral-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-white">Assigned Show Hosts</div>
                          <span className="text-xs text-neutral-500">
                            Changes take effect immediately on both UI and server API
                          </span>
                        </div>

                        {rosterLoading ? (
                          <div className="py-6 text-xs text-neutral-500">Loading host roster...</div>
                        ) : rosterMembers.length === 0 ? (
                          <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/30 text-xs text-neutral-400">
                            No Show Hosts assigned yet. Add a host above with Email, Phone, or Both to issue their unique Venue Host Code and scannable QR Activation Pass.
                          </div>
                        ) : (
                          <div className="border border-neutral-800 rounded-xl overflow-hidden divide-y divide-neutral-800">
                            {rosterMembers.map((member) => {
                              const busy = rosterBusyId === member.id;
                              const isActive = member.active;
                              return (
                                <div key={member.id} className="p-4 bg-neutral-950 hover:bg-neutral-900/40 transition space-y-3">
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-semibold text-white">{member.name}</span>
                                        <span
                                          className={`text-[11px] font-medium ${
                                            isActive ? 'text-emerald-400' : 'text-rose-400'
                                          }`}
                                        >
                                          · {isActive ? 'Active Show Host' : 'Suspended'}
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
                                        <button
                                          type="button"
                                          onClick={() => handleCopyText(`rowcode_${member.id}`, member.venueHostCode)}
                                          className="font-mono text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                                          title="Click to copy Venue Host Code"
                                        >
                                          <KeyRound className="w-3 h-3" />
                                          <span>{member.venueHostCode}</span>
                                          {copiedKey === `rowcode_${member.id}` && (
                                            <Check className="w-3 h-3 text-emerald-400" />
                                          )}
                                        </button>
                                        {member.email && <span className="font-mono">{member.email}</span>}
                                        {member.phoneLast4 && (
                                          <span className="flex items-center gap-1 font-mono text-neutral-300">
                                            <Phone className="w-3 h-3 text-neutral-500" />
                                            <span>•••-{member.phoneLast4}</span>
                                          </span>
                                        )}
                                      </div>

                                      <div className="text-[11px] text-neutral-500">
                                        Venues:{' '}
                                        <span className="text-neutral-300">
                                          {member.assignedVenues && member.assignedVenues.length > 0
                                            ? member.assignedVenues.join(', ')
                                            : 'All Venues'}
                                        </span>
                                        {' · '}
                                        Login:{' '}
                                        <span className="text-neutral-300">
                                          {member.authMethod === 'both'
                                            ? 'Google / Email + QR / Phone'
                                            : member.authMethod === 'google_or_email'
                                            ? 'Google / Email + QR'
                                            : 'QR Pass + Phone Code'}
                                        </span>
                                        {member.notes ? ` · ${member.notes}` : ''}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setQrPassMemberId((prev) => (prev === member.id ? null : member.id))
                                        }
                                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                          qrPassMemberId === member.id
                                            ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200'
                                            : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-cyan-300'
                                        }`}
                                      >
                                        <QrCode className="w-3.5 h-3.5" />
                                        <span>QR Pass</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          handleUpdateRosterHost(member.id, {
                                            active: !isActive,
                                          })
                                        }
                                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                                          isActive
                                            ? 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-amber-300'
                                            : 'bg-emerald-950/50 hover:bg-emerald-900/50 border-emerald-700/60 text-emerald-300'
                                        }`}
                                      >
                                        {isActive ? 'Suspend' : 'Reactivate'}
                                      </button>

                                      {confirmRemoveRosterId === member.id ? (
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleRemoveRosterHost(member.id)}
                                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                                          >
                                            Confirm Remove
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmRemoveRosterId(null)}
                                            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmRemoveRosterId(member.id)}
                                          className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/50 border border-neutral-800 text-neutral-400 hover:text-rose-300 transition cursor-pointer disabled:opacity-50"
                                          title="Remove from Host Roster"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {/* Granular Anti-Sabotage Permission Controls */}
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-neutral-900 text-[11px]">
                                    <div className="px-2.5 py-1.5 rounded-lg bg-neutral-900/70 border border-neutral-800 flex items-center justify-between gap-2">
                                      <span className="text-neutral-400">Live Show</span>
                                      <span className="text-emerald-400 font-semibold">Full Access</span>
                                    </div>

                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleUpdateRosterHost(member.id, {
                                          canModifyLibraries: !member.canModifyLibraries,
                                        })
                                      }
                                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50 ${
                                        member.canModifyLibraries
                                          ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                                          : 'bg-amber-950/25 border-amber-700/50 text-amber-300'
                                      }`}
                                      title="Toggle whether this host can upload, edit, archive, or delete master library folders"
                                    >
                                      <span className="text-neutral-300">Libraries</span>
                                      <span className="font-semibold">
                                        {member.canModifyLibraries ? 'Editable' : 'Locked'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleUpdateRosterHost(member.id, {
                                          canModifyPlaylists: !member.canModifyPlaylists,
                                        })
                                      }
                                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50 ${
                                        member.canModifyPlaylists
                                          ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                                          : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                                      }`}
                                      title="Toggle whether this host can modify or generate saved master playlists"
                                    >
                                      <span className="text-neutral-400">Playlists</span>
                                      <span className="font-semibold">
                                        {member.canModifyPlaylists ? 'Editable' : 'Locked'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleUpdateRosterHost(member.id, {
                                          canManageVenues: !member.canManageVenues,
                                        })
                                      }
                                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50 ${
                                        member.canManageVenues
                                          ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                                          : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                                      }`}
                                      title="Toggle whether this host can change venue branding and settings"
                                    >
                                      <span className="text-neutral-400">Venues</span>
                                      <span className="font-semibold">
                                        {member.canManageVenues ? 'Editable' : 'Locked'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 3b. HOST SCHEDULE (ADMIN SCHEDULE BUILDER & PERSONAL HOST SCHEDULE) */}
              {activeTab === 'schedule' && (
                <HostScheduleManager
                  currentUser={currentUser}
                  canManageSchedule={canManageAdminSettings}
                  initialMode={canManageAdminSettings ? scheduleInitialMode : 'host'}
                  rosterMembers={rosterMembers}
                  venues={roomState.venuesList || []}
                  onNotice={showNotice}
                  onOpenAuthModal={() => {
                    onClose();
                    onOpenAuthModal();
                  }}
                  onOpenRosterTab={canManageAdminSettings ? () => setActiveTab('roster') : undefined}
                  onSchedulesSynced={handleSchedulesSynced}
                />
              )}

              {/* 4. SCREEN & STAGE MANAGEMENT */}
              {activeTab === 'screens' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Screen &amp; Stage Management</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Control HDMI secondary monitor output, split-screen TV routing, stage display modes, and audio mute.
                    </p>
                  </div>

                  {/* MULTI-OUTPUT VIDEO SETTINGS & SPLIT MONITOR ROUTING */}
                  <div className="pt-4 border-t border-neutral-800 space-y-4">
                    <div className="rounded-2xl bg-gradient-to-r from-cyan-950/40 via-neutral-900 to-fuchsia-950/30 border border-cyan-500/35 p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              Multi-Output Video Settings &amp; Split-Screen Routing
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold uppercase tracking-wider">
                              {videoOutputConfig.activeOutputCount}{' '}
                              {videoOutputConfig.activeOutputCount === 1 ? 'Output' : 'Outputs'}
                            </span>
                            {videoOutputConfig.splitGamesAndKaraoke && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                                Games / Karaoke Split
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                            Assign 1–6 venue monitors or TVs independently — keep the Games screen locked on one monitor and Karaoke &amp; Video on another.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={onOpenVideoSettings}
                            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow-md"
                          >
                            <Monitor className="w-3.5 h-3.5" />
                            <span>Open Video Settings</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = launchAllEnabledOutputs(videoOutputConfig, roomState.roomCode);
                              if (res.blocked > 0) {
                                showNotice(
                                  'error',
                                  `Opened ${res.launched} output(s), ${res.blocked} blocked by pop-up blocker. Open Video Settings to launch each screen individually.`
                                );
                              } else {
                                showNotice(
                                  'success',
                                  `Launched ${res.launched} active video output window${res.launched === 1 ? '' : 's'}.`
                                );
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Launch All ({videoOutputConfig.outputs.filter((o) => o.enabled).length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              broadcastIdentifyScreens(videoOutputConfig, 5000);
                              setIdentifyingScreens(true);
                              showNotice(
                                'success',
                                `Flashing Screen 1–${videoOutputConfig.outputs.length} overlay badges across connected stage displays for 5 seconds.`
                              );
                              window.setTimeout(() => setIdentifyingScreens(false), 5000);
                            }}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                              identifyingScreens
                                ? 'bg-amber-500 border-amber-300 text-neutral-950 shadow-md'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/45 text-amber-200'
                            }`}
                            title="Flash a large Screen 1, Screen 2, etc. overlay badge on each connected external monitor/TV"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{identifyingScreens ? 'Identifying…' : 'Identify Screens'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Live Output Assignments with Inline Assignable Tab Dropdown per Output */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
                          <span>Assign a tab to each active video output (updates open screens live):</span>
                          <div className="flex items-center gap-1.5">
                            <span>Outputs:</span>
                            <select
                              value={videoOutputConfig.activeOutputCount}
                              onChange={(e) => {
                                const nextCount = Number(e.target.value);
                                const nextOutputs = Array.from({ length: nextCount }, (_, i) =>
                                  videoOutputConfig.outputs[i] || createDefaultSlot(i)
                                );
                                const saved = saveVideoOutputConfig(
                                  normalizeVideoOutputConfig({
                                    ...videoOutputConfig,
                                    activeOutputCount: nextCount,
                                    outputs: nextOutputs,
                                  })
                                );
                                setVideoOutputConfig(saved);
                                showNotice('success', `Active video outputs set to ${nextCount}.`);
                              }}
                              className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-cyan-300 outline-none cursor-pointer"
                              aria-label="Number of active video outputs"
                            >
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={n} value={n}>
                                  {n} {n === 1 ? 'Output' : 'Outputs'}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {videoOutputConfig.outputs.map((slot, idx) => {
                            const meta = getOutputRoleMeta(slot.role);
                            return (
                              <div
                                key={slot.id}
                                className={`p-3 rounded-xl border space-y-2 ${
                                  slot.enabled
                                    ? 'bg-neutral-950/90 border-neutral-800'
                                    : 'bg-neutral-950/40 border-neutral-900 opacity-55'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">
                                      Output #{idx + 1}: {slot.name}
                                    </div>
                                    <div className="text-[10px] text-neutral-500">
                                      {slot.assignedScreenIndex !== null
                                        ? `Hardware Display #${slot.assignedScreenIndex + 1}`
                                        : 'Pop-Out Display Window'}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = openOutputWindow(slot, roomState.roomCode);
                                      if (res.blocked) {
                                        showNotice('error', `Popup blocked for Output #${idx + 1}. Allow pop-ups or open Video Settings.`);
                                      } else {
                                        showNotice('success', `Launched Output #${idx + 1} (${meta.shortLabel}).`);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-semibold text-cyan-300 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Launch</span>
                                  </button>
                                </div>

                                <select
                                  value={slot.role}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as StageOutputRole;
                                    const nextOutputs = videoOutputConfig.outputs.map((o) =>
                                      o.id === slot.id ? { ...o, role: nextRole } : o
                                    );
                                    const saved = saveVideoOutputConfig(
                                      normalizeVideoOutputConfig({
                                        ...videoOutputConfig,
                                        outputs: nextOutputs,
                                      })
                                    );
                                    setVideoOutputConfig(saved);
                                    showNotice(
                                      'success',
                                      `Output #${idx + 1} assigned to ${getOutputRoleMeta(nextRole).shortLabel}.`
                                    );
                                  }}
                                  className="w-full bg-neutral-900 border border-neutral-700 hover:border-cyan-500/60 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white outline-none cursor-pointer"
                                  aria-label={`Assign tab for Output ${idx + 1}`}
                                >
                                  {OUTPUT_ROLE_GROUPS.map((groupName) => (
                                    <optgroup key={groupName} label={groupName}>
                                      {STAGE_OUTPUT_ROLES.filter((r) => r.group === groupName).map((r) => (
                                        <option key={r.id} value={r.id}>
                                          {r.label}
                                        </option>
                                      ))}
                                    </optgroup>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Active Stage Broadcast Mode</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STAGE_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onSetStageMode(m.id);
                            showNotice('success', `Stage display switched to ${m.label}.`);
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                            roomState.activeMode === m.id
                              ? 'bg-neutral-900 border-cyan-500 text-white'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Quick Display Links</div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('stage');
                          onClose();
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Switch This Window to Big Screen Stage</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}?view=stage&popout=true&outputRole=karaoke_video&outputId=out-1`;
                          handleCopyText('stageKaraokeUrl', url);
                          showNotice('success', 'Karaoke & Video Feed URL copied. Open on your main stage TV/projector.');
                        }}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-fuchsia-400" />
                        <span>Copy Karaoke &amp; Video URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}?view=stage&popout=true&outputRole=games_only&outputId=out-2`;
                          handleCopyText('stageGamesUrl', url);
                          showNotice('success', 'Games & Trivia Screen URL copied. Open on your venue games monitor.');
                        }}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                        <span>Copy Games Screen URL</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">Master Sound Effects Output</div>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Mute or unmute built-in sound effects on this console.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isMuted;
                        setIsMuted(next);
                        soundEngine.setMuted(next);
                      }}
                      className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                      <span>{isMuted ? 'Sound FX Muted' : 'Sound FX Active'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4B. OFFLINE & VENUE NETWORK RESILIENCE */}
              {activeTab === 'offline' && (
                <OfflineNetworkPanel
                  roomState={roomState}
                  onLaunchKioskHere={() => {
                    onChangeView('kiosk');
                    onClose();
                  }}
                />
              )}

              {/* 5. MASTER LIBRARY MANAGEMENT */}
              {activeTab === 'library' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Master Library Management</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Inspect indexed local/cloud libraries, browser IndexedDB vault backups, and jump directly to library tools.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-6">
                    <div>
                      <div className="text-xs text-neutral-500">Server Databases</div>
                      <div className="text-xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {overview ? overview.database.mediaDatabasesCount : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Indexed Tracks</div>
                      <div className="text-xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {overview ? overview.database.mediaTracksCount.toLocaleString() : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Saved Playlists</div>
                      <div className="text-xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {overview ? overview.database.playlistsCount : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Browser Offline Vault</div>
                      <div className="text-xl font-mono font-semibold text-cyan-400 mt-1 tabular-nums">
                        {vaultStats ? `${vaultStats.tracks.toLocaleString()} tracks` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Library Operations</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('host');
                          onChangeMasterMode('venue');
                          onNavigateHostTab('media');
                          onClose();
                        }}
                        className="p-3.5 rounded-lg border border-neutral-800 bg-neutral-900/50 hover:bg-neutral-900 text-left transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">Open Media Library Dock</div>
                        <div className="text-[11px] text-neutral-400 mt-0.5">
                          Upload local MP3/CDG/ZIP/MP4 folders, Google Drive® sync, and playlists
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAmbientModal();
                        }}
                        className="p-3.5 rounded-lg border border-neutral-800 bg-neutral-900/50 hover:bg-neutral-900 text-left transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">Ambient Filler &amp; Folder Separation</div>
                        <div className="text-[11px] text-neutral-400 mt-0.5">
                          Configure anti-dead-air background audio and master folder partitioning
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuditionModal();
                        }}
                        className="p-3.5 rounded-lg border border-neutral-800 bg-neutral-900/50 hover:bg-neutral-900 text-left transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">Track Audition &amp; Key Check Deck</div>
                        <div className="text-[11px] text-neutral-400 mt-0.5">
                          Preview karaoke tracks and key shifts privately before sending to stage
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('host');
                          onChangeMasterMode('venue');
                          onNavigateHostTab('migration');
                          onClose();
                        }}
                        className="p-3.5 rounded-lg border border-neutral-800 bg-neutral-900/50 hover:bg-neutral-900 text-left transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">Legacy Singer CSV Migration</div>
                        <div className="text-[11px] text-neutral-400 mt-0.5">
                          Import histories from CompuHost®, KaraFun®, Karma®, VirtualDJ® or CSV
                        </div>
                      </button>
                    </div>

                    {canModifyLibraries ? (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={handleRunDbCleanup}
                          disabled={cleanupBusy}
                          className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {cleanupBusy ? 'Cleaning Duplicate Entries...' : 'Run Duplicate Database Cleanup'}
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg border border-amber-700/50 bg-amber-950/25 text-xs text-amber-200 flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Master Library maintenance and folder edits are locked for Assigned Show Hosts.</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. DATABASE & STORAGE */}
              {activeTab === 'database' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Database &amp; Storage</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Live persistence engine status across PostgreSQL (Canner.ca), local encrypted disk fallback, and client IndexedDB vault.
                    </p>
                  </div>

                  {overviewError && (
                    <div className="p-4 rounded-lg border border-amber-700/60 bg-amber-950/30 text-xs text-amber-200">
                      {overviewError}
                    </div>
                  )}

                  <div className="pt-4 border-t border-neutral-800 divide-y divide-neutral-900 text-xs">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">Active Server Database Engine</span>
                      <span className="font-mono font-semibold text-white">
                        {overview
                          ? overview.database.mode === 'postgres'
                            ? 'PostgreSQL (Connected)'
                            : 'Local Encrypted Disk Fallback'
                          : 'Sign in as Host to inspect'}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">DATABASE_URL Environment Variable</span>
                      <span className={`font-medium ${overview?.database.postgresConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {overview ? (overview.database.postgresConfigured ? 'Configured' : 'Not set in this environment') : '—'}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">Registered Accounts</span>
                      <span className="font-mono text-white tabular-nums">{overview ? overview.database.usersCount : '—'}</span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">Media Databases / Indexed Tracks</span>
                      <span className="font-mono text-white tabular-nums">
                        {overview
                          ? `${overview.database.mediaDatabasesCount} databases · ${overview.database.mediaTracksCount.toLocaleString()} tracks`
                          : '—'}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">Saved Playlists / Venues</span>
                      <span className="font-mono text-white tabular-nums">
                        {overview ? `${overview.database.playlistsCount} playlists · ${overview.database.venuesCount} venues` : '—'}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-neutral-400">Browser IndexedDB Local Vault</span>
                      <span className="font-mono text-cyan-400 tabular-nums">
                        {vaultStats
                          ? `${vaultStats.databases} folders · ${vaultStats.tracks.toLocaleString()} tracks · ${vaultStats.playlists} playlists`
                          : 'Ready'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 7. SECURITY MANAGEMENT */}
              {activeTab === 'security' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Security Management</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Verify production environment secrets, active HTTP protections, and configure live server security policies.
                    </p>
                  </div>

                  {/* Environment & Header Checklist */}
                  <div className="pt-4 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Server Protection Checklist</div>
                    <div className="divide-y divide-neutral-900 text-xs">
                      {[
                        {
                          label: 'HTTP Security Headers (nosniff, Referrer-Policy, Permissions-Policy)',
                          ok: overview?.security.headersEnabled ?? true,
                          okText: 'Active',
                          failText: 'Inactive',
                        },
                        {
                          label: 'AES-256-GCM Encrypted Account Storage',
                          ok: overview?.security.aesEncryptionActive ?? true,
                          okText: 'Active',
                          failText: 'Inactive',
                        },
                        {
                          label: 'Sliding-Window Authentication Rate Limiter',
                          ok: overview?.security.authRateLimiterActive ?? true,
                          okText: `Active (${policyDraft.authRateLimitPerMin}/min)`,
                          failText: 'Inactive',
                        },
                        {
                          label: 'JWT_SECRET Environment Variable',
                          ok: Boolean(overview?.security.envChecks.jwtSecretSet),
                          okText: 'Configured',
                          failText: 'Set in Canner.ca Env Vars',
                        },
                        {
                          label: 'STORAGE_ENCRYPTION_SECRET Environment Variable',
                          ok: Boolean(overview?.security.envChecks.storageEncryptionSecretSet),
                          okText: 'Configured',
                          failText: 'Set in Canner.ca Env Vars',
                        },
                        {
                          label: 'Stripe Billing & Webhook Signature Verification',
                          ok: Boolean(
                            overview?.security.envChecks.stripeSecretKeySet &&
                              overview?.security.envChecks.stripeWebhookSecretSet
                          ),
                          okText: `Ready (${overview?.security.stripeMode || 'live'})`,
                          failText: `Mode: ${overview?.security.stripeMode || 'unconfigured'}`,
                        },
                      ].map((row) => (
                        <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                          <span className="text-neutral-300">{row.label}</span>
                          <span className={`font-medium shrink-0 ${row.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {row.ok ? row.okText : row.failText}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Runtime Security Policy Controls */}
                  {canAccessAdminData ? (
                    <div className="pt-6 border-t border-neutral-800 space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-white">Runtime Security Policies</div>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Changes are validated and persisted on the server immediately.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveSecurityPolicy}
                          disabled={policySaving}
                          className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {policySaving ? 'Saving...' : 'Save Security Policy'}
                        </button>
                      </div>

                      <div className="space-y-3 text-xs">
                        <label className="flex items-center justify-between gap-4 py-2 border-b border-neutral-900 cursor-pointer">
                          <div>
                            <div className="text-neutral-200 font-medium">Require Host Auth for Sensitive Mutations</div>
                            <div className="text-neutral-500">Enforce verified host/admin JWT tokens on administrative endpoints.</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={policyDraft.requireHostAuthForMutations}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({ ...p, requireHostAuthForMutations: e.target.checked }))
                            }
                            className="w-4 h-4 accent-cyan-500"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-4 py-2 border-b border-neutral-900 cursor-pointer">
                          <div>
                            <div className="text-neutral-200 font-medium">Block Simulation &amp; Test Endpoints</div>
                            <div className="text-neutral-500">Locks referral simulation endpoints for production safety.</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={policyDraft.blockSimulationEndpoints}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({ ...p, blockSimulationEndpoints: e.target.checked }))
                            }
                            className="w-4 h-4 accent-cyan-500"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-4 py-2 border-b border-neutral-900 cursor-pointer">
                          <div>
                            <div className="text-neutral-200 font-medium">Lock New Guest Joins (Private Show Mode)</div>
                            <div className="text-neutral-500">Flag room as host-curated only when running private events.</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={policyDraft.guestRoomLocked}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({ ...p, guestRoomLocked: e.target.checked }))
                            }
                            className="w-4 h-4 accent-cyan-500"
                          />
                        </label>

                        <div className="flex items-center justify-between gap-4 py-2">
                          <div>
                            <div className="text-neutral-200 font-medium">Login / Register Rate Limit (per minute / IP)</div>
                            <div className="text-neutral-500">Protects authentication endpoints from brute-force attempts (5–200).</div>
                          </div>
                          <input
                            type="number"
                            min={5}
                            max={200}
                            value={policyDraft.authRateLimitPerMin}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({
                                ...p,
                                authRateLimitPerMin: Math.min(200, Math.max(5, Number(e.target.value) || 25)),
                              }))
                            }
                            className="w-24 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-mono text-white text-right tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg border border-neutral-800 bg-neutral-900/40 text-xs text-neutral-400 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-neutral-500 shrink-0" />
                      <span>Sign in with a Host or Master Admin account to modify server security policies.</span>
                    </div>
                  )}

                  <div className="pt-4 border-t border-neutral-800 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenComplianceModal('privacy');
                      }}
                      className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 transition cursor-pointer whitespace-nowrap"
                    >
                      Open Privacy, PIPEDA &amp; Law 25 Center
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenComplianceModal('trademarks');
                      }}
                      className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 transition cursor-pointer whitespace-nowrap"
                    >
                      Open Trademarks &amp; IP Attributions
                    </button>
                  </div>
                </div>
              )}

              {/* 8. DATA MANAGEMENT */}
              {activeTab === 'data' && (
                <div className="space-y-8">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Data Management &amp; Backups</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Export sanitized workspace snapshots, PIPEDA personal data packages, singer CSV records, or reset local UI settings.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-neutral-800 divide-y divide-neutral-900">
                    <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">Workspace Configuration Backup (JSON)</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Downloads venues, playlists, media database indexes, and room settings (no passwords or private keys).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadWorkspaceBackup}
                        className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <HardDriveDownload className="w-3.5 h-3.5" />
                        <span>Download Backup JSON</span>
                      </button>
                    </div>

                    <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">Personal Account Data Export (PIPEDA / Law 25)</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Download a portable JSON copy of your account profile and consent preferences.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadPersonalData}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white transition cursor-pointer whitespace-nowrap"
                      >
                        Export My Data
                      </button>
                    </div>

                    <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">Singer History Roster (CSV)</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Spreadsheet-ready export of saved singer names, songs, and key shift preferences.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadSingersCsv}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Export CSV</span>
                      </button>
                    </div>

                    <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">Reset Local Browser UI Preferences</div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Restores default mode, rack preset, and sidebar layout in this browser without deleting accounts or media vaults.
                        </p>
                      </div>
                      {confirmResetPrefs ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleResetLocalUiPreferences}
                            className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                          >
                            Confirm Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetPrefs(false)}
                            className="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetPrefs(true)}
                          className="px-4 py-2 rounded-lg border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 text-xs font-medium text-neutral-300 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Reset UI Preferences</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 9. LOCAL ADMIN CONSOLE */}
              {activeTab === 'admin' && (
                <div className="space-y-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-white">Local Admin Console</h2>
                      <p className="text-xs text-neutral-400 mt-1">
                        Real-time host operations, server health metrics, and instant stage interventions.
                      </p>
                    </div>
                    <div className="text-xs text-neutral-400 font-mono tabular-nums">
                      {overview ? `${overview.environment} · Uptime ${formatUptime(overview.uptimeSec)}` : 'Local view'}
                    </div>
                  </div>

                  {/* Live Operational Counters */}
                  <div className="pt-4 border-t border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-6">
                    <div>
                      <div className="text-xs text-neutral-500">Live WebSockets</div>
                      <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {overview ? overview.realtime.connectedSockets : roomState.connectedClientsCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Songs in Queue</div>
                      <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {roomState.songQueue.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Ranked Guests</div>
                      <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
                        {roomState.leaderboard.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500">Stripe Billing Mode</div>
                      <div className="text-2xl font-mono font-semibold text-cyan-400 mt-1 capitalize">
                        {overview ? overview.security.stripeMode : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Broadcast Quick Notice */}
                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-cyan-400" />
                      <span>Instant Stage &amp; Guest Broadcast</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={announcementText}
                        onChange={(e) => setAnnouncementText(e.target.value)}
                        placeholder="Type an urgent venue or game-show banner message..."
                        className="flex-1 px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = announcementText.trim();
                          if (!trimmed) return;
                          onSetAnnouncement(trimmed, 'general');
                          setAnnouncementText('');
                          showNotice('success', 'Broadcast sent to Stage and Guest screens.');
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                      >
                        Push Banner
                      </button>
                      {roomState.activeAnnouncement && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearAnnouncement();
                            showNotice('success', 'Active stage banner cleared.');
                          }}
                          className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-300 transition cursor-pointer whitespace-nowrap"
                        >
                          Clear Banner
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Maintenance Actions */}
                  <div className="pt-6 border-t border-neutral-800 space-y-3">
                    <div className="text-sm font-semibold text-white">Administrative Actions</div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onResetTrivia();
                          showNotice('success', 'Active trivia state reset.');
                        }}
                        className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                        <span>Reset Trivia Round</span>
                      </button>
                      {canManageAdminSettings && (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveTab('roster')}
                            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Manage Host Roster ({rosterMembers.filter((m) => m.active).length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScheduleInitialMode('admin');
                              setActiveTab('schedule');
                            }}
                            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-white flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                          >
                            <CalendarDays className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Manage Host Schedule ({teamUpcomingShiftsCount})</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRunDbCleanup}
                            disabled={cleanupBusy}
                            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {cleanupBusy ? 'Cleaning...' : 'Clean Duplicate Media DBs'}
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadWorkspaceBackup}
                            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-cyan-300 transition cursor-pointer whitespace-nowrap"
                          >
                            Snapshot Workspace JSON
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
