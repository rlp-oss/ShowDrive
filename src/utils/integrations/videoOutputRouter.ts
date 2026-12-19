/**
 * Multi-Output Video Routing & Split-Monitor Manager
 * Coordinates multiple simultaneous popout display windows across venue monitors/TVs
 * with assignable video outputs, assignable screen tabs, idle fallback tabs,
 * and live hot-swapping via BroadcastChannel + localStorage persistence.
 */
import { openAppWindow } from '../core/windowRouter';

export type StageOutputRole =
  | 'karaoke_video'
  | 'games_only'
  | 'mixed_auto'
  | 'tab_trivia'
  | 'tab_music_bingo'
  | 'tab_wheel'
  | 'tab_polls'
  | 'tab_competition'
  | 'queue_leaderboard'
  | 'tab_leaderboard'
  | 'stage_cam';

export type OutputFallbackTab =
  | 'standby'
  | 'queue_leaderboard'
  | 'tab_leaderboard'
  | 'stage_cam';

export interface DetectedHardwareScreen {
  id: string;
  index: number;
  label: string;
  width: number;
  height: number;
  left: number;
  top: number;
  isPrimary: boolean;
  isInternal: boolean;
}

export interface VideoOutputSlot {
  id: string;
  name: string;
  enabled: boolean;
  role: StageOutputRole;
  fallbackTab: OutputFallbackTab;
  assignedScreenIndex: number | null; // null = free-floating window (user drags to TV/projector)
  audioMuted: boolean;
  showWebcamOverlay: boolean;
  showAnnouncementTicker: boolean;
}

export interface VideoOutputRoutingConfig {
  activeOutputCount: number; // 1..6
  splitGamesAndKaraoke: boolean;
  outputs: VideoOutputSlot[];
  updatedAt: number;
}

export interface OutputRoleMeta {
  id: StageOutputRole;
  group: 'Split & Auto Feeds' | 'Game Tabs' | 'Stage & Venue Tabs';
  label: string;
  shortLabel: string;
  description: string;
  accentClass: string;
  badgeClass: string;
}

export const STAGE_OUTPUT_ROLES: OutputRoleMeta[] = [
  // 1. Split & Auto Feeds
  {
    id: 'karaoke_video',
    group: 'Split & Auto Feeds',
    label: 'Karaoke & Video Feed (All Lyrics, YouTube & VDJ)',
    shortLabel: 'Karaoke & Video',
    description: 'Locked to karaoke lyrics/video, VDJ music videos, active singer spotlight, and up-next queue. Never interrupted by trivia or games.',
    accentClass: 'border-fuchsia-500/60 bg-fuchsia-950/25 text-fuchsia-200',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
  },
  {
    id: 'games_only',
    group: 'Split & Auto Feeds',
    label: 'All Games & Trivia (Auto-Switch Active Game)',
    shortLabel: 'Games Screen',
    description: 'Locked to Crowd Trivia, Singer Bingo, Fortune Wheel, and Live Polls. Never interrupted by karaoke videos.',
    accentClass: 'border-amber-500/60 bg-amber-950/25 text-amber-200',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  {
    id: 'mixed_auto',
    group: 'Split & Auto Feeds',
    label: 'Unified Auto-Switch (All Karaoke + Video + Games)',
    shortLabel: 'Unified Auto',
    description: 'Single-screen mode that automatically switches between karaoke video, DJ music videos, and active venue games.',
    accentClass: 'border-cyan-500/60 bg-cyan-950/25 text-cyan-200',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  },

  // 2. Individual Game Tabs
  {
    id: 'tab_trivia',
    group: 'Game Tabs',
    label: 'Tab: Crowd Trivia Battle',
    shortLabel: 'Crowd Trivia',
    description: 'Dedicated monitor for Crowd Trivia questions, live countdown clock, answer reveals, and standings.',
    accentClass: 'border-purple-500/60 bg-purple-950/25 text-purple-200',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  {
    id: 'tab_music_bingo',
    group: 'Game Tabs',
    label: 'Tab: Singer Bingo Jackpot',
    shortLabel: 'Singer Bingo',
    description: 'Dedicated monitor for the 5-column B-I-N-G-O called tracks board, current track spotlight, and winner alerts.',
    accentClass: 'border-pink-500/60 bg-pink-950/25 text-pink-200',
    badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
  },
  {
    id: 'tab_wheel',
    group: 'Game Tabs',
    label: 'Tab: Singer Fortune Wheel',
    shortLabel: 'Fortune Wheel',
    description: 'Dedicated monitor for the live spinning Singer Fortune Wheel and prize announcements.',
    accentClass: 'border-yellow-500/60 bg-yellow-950/25 text-yellow-200',
    badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  },
  {
    id: 'tab_polls',
    group: 'Game Tabs',
    label: 'Tab: Live Audience Polls',
    shortLabel: 'Audience Polls',
    description: 'Dedicated monitor for live audience voting bars and final poll results.',
    accentClass: 'border-sky-500/60 bg-sky-950/25 text-sky-200',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },

  // 3. Stage & Venue Tabs
  {
    id: 'tab_competition',
    group: 'Stage & Venue Tabs',
    label: 'Tab: Vocal Contest & Judges Scoreboard',
    shortLabel: 'Vocal Contest',
    description: 'Dedicated monitor for live karaoke competition performers, 5-judge scoring panels, and crowd ratings.',
    accentClass: 'border-rose-500/60 bg-rose-950/25 text-rose-200',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  {
    id: 'queue_leaderboard',
    group: 'Stage & Venue Tabs',
    label: 'Tab: Singer Queue & Leaderboard Board',
    shortLabel: 'Queue & Scores',
    description: 'Split lobby/bar TV board showing Now Singing, full Up-Next karaoke rotation, and top scorers.',
    accentClass: 'border-emerald-500/60 bg-emerald-950/25 text-emerald-200',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  {
    id: 'tab_leaderboard',
    group: 'Stage & Venue Tabs',
    label: 'Tab: Venue Leaderboard & Standings',
    shortLabel: 'Leaderboard',
    description: 'Full-screen live rankings board showing tonight’s top players, streak multipliers, and Room QR code.',
    accentClass: 'border-amber-500/60 bg-amber-950/25 text-amber-200',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  {
    id: 'stage_cam',
    group: 'Stage & Venue Tabs',
    label: 'Tab: Live Stage Cam / Crowd Feed',
    shortLabel: 'Stage Cam',
    description: 'Dedicated full-screen USB webcam, OBS Virtual Camera, or venue IP camera feed with room code overlay.',
    accentClass: 'border-rose-500/60 bg-rose-950/25 text-rose-200',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
];

export const OUTPUT_ROLE_GROUPS: Array<OutputRoleMeta['group']> = [
  'Split & Auto Feeds',
  'Game Tabs',
  'Stage & Venue Tabs',
];

export const OUTPUT_FALLBACK_TABS: Array<{ id: OutputFallbackTab; label: string }> = [
  { id: 'standby', label: 'Dedicated Standby Screen' },
  { id: 'queue_leaderboard', label: 'Singer Queue & Leaderboard Board' },
  { id: 'tab_leaderboard', label: 'Top Venue Leaderboard' },
  { id: 'stage_cam', label: 'Live Stage Cam Feed' },
];

export function isValidStageOutputRole(val: string | null | undefined): val is StageOutputRole {
  return Boolean(val && STAGE_OUTPUT_ROLES.some((r) => r.id === val));
}

export function isValidFallbackTab(val: string | null | undefined): val is OutputFallbackTab {
  return Boolean(val && OUTPUT_FALLBACK_TABS.some((t) => t.id === val));
}

export function getOutputRoleMeta(role: StageOutputRole): OutputRoleMeta {
  return STAGE_OUTPUT_ROLES.find((r) => r.id === role) || STAGE_OUTPUT_ROLES[2];
}

export const VIDEO_OUTPUT_STORAGE_KEY = 'crowdpilot_video_outputs_v1';
export const VIDEO_OUTPUT_CHANNEL_NAME = 'crowdpilot_video_outputs_channel_v1';

const MAX_OUTPUTS = 6;

const DEFAULT_SLOT_TEMPLATES: Array<{
  name: string;
  role: StageOutputRole;
  fallbackTab: OutputFallbackTab;
}> = [
  { name: 'Output 1 — Main Stage (Karaoke & Video)', role: 'karaoke_video', fallbackTab: 'standby' },
  { name: 'Output 2 — Venue Games & Trivia TV', role: 'games_only', fallbackTab: 'standby' },
  { name: 'Output 3 — Bar Queue & Leaderboard TV', role: 'queue_leaderboard', fallbackTab: 'tab_leaderboard' },
  { name: 'Output 4 — Crowd / Stage Cam Monitor', role: 'stage_cam', fallbackTab: 'standby' },
  { name: 'Output 5 — Auxiliary Trivia / Bingo TV', role: 'tab_trivia', fallbackTab: 'tab_leaderboard' },
  { name: 'Output 6 — Vocal Contest & Judges TV', role: 'tab_competition', fallbackTab: 'tab_leaderboard' },
];

export function createDefaultSlot(index: number): VideoOutputSlot {
  const tpl = DEFAULT_SLOT_TEMPLATES[index] || {
    name: `Output ${index + 1} — Venue Display`,
    role: 'mixed_auto' as StageOutputRole,
    fallbackTab: 'standby' as OutputFallbackTab,
  };
  return {
    id: `out-${index + 1}`,
    name: tpl.name,
    enabled: true,
    role: tpl.role,
    fallbackTab: tpl.fallbackTab,
    assignedScreenIndex: null,
    audioMuted: true,
    showWebcamOverlay: tpl.role === 'karaoke_video' || tpl.role === 'mixed_auto' || tpl.role === 'stage_cam',
    showAnnouncementTicker: true,
  };
}

export function createDefaultVideoOutputConfig(): VideoOutputRoutingConfig {
  return {
    activeOutputCount: 2,
    splitGamesAndKaraoke: true,
    outputs: [createDefaultSlot(0), createDefaultSlot(1)],
    updatedAt: Date.now(),
  };
}

const GAME_ROLES: StageOutputRole[] = [
  'games_only',
  'tab_trivia',
  'tab_music_bingo',
  'tab_wheel',
  'tab_polls',
];

export function normalizeVideoOutputConfig(
  raw: Partial<VideoOutputRoutingConfig> | null | undefined
): VideoOutputRoutingConfig {
  const count = Math.max(1, Math.min(MAX_OUTPUTS, Number(raw?.activeOutputCount) || 2));
  const existing = Array.isArray(raw?.outputs) ? raw!.outputs : [];
  const outputs: VideoOutputSlot[] = [];

  for (let i = 0; i < count; i++) {
    const prev = existing[i];
    const fallback = createDefaultSlot(i);
    if (prev && typeof prev === 'object') {
      const validRole = isValidStageOutputRole(prev.role) ? prev.role : fallback.role;
      const validFallback = isValidFallbackTab(prev.fallbackTab) ? prev.fallbackTab : fallback.fallbackTab;
      outputs.push({
        id: prev.id || `out-${i + 1}`,
        name: typeof prev.name === 'string' && prev.name.trim() ? prev.name : fallback.name,
        enabled: prev.enabled !== false,
        role: validRole,
        fallbackTab: validFallback,
        assignedScreenIndex:
          typeof prev.assignedScreenIndex === 'number' && Number.isFinite(prev.assignedScreenIndex)
            ? prev.assignedScreenIndex
            : null,
        audioMuted: prev.audioMuted !== false,
        showWebcamOverlay: prev.showWebcamOverlay !== false,
        showAnnouncementTicker: prev.showAnnouncementTicker !== false,
      });
    } else {
      outputs.push(fallback);
    }
  }

  const hasKaraoke = outputs.some((o) => o.enabled && o.role === 'karaoke_video');
  const hasGames = outputs.some((o) => o.enabled && GAME_ROLES.includes(o.role));

  return {
    activeOutputCount: count,
    splitGamesAndKaraoke: hasKaraoke && hasGames,
    outputs,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function loadVideoOutputConfig(): VideoOutputRoutingConfig {
  if (typeof window === 'undefined') return createDefaultVideoOutputConfig();
  try {
    const saved = localStorage.getItem(VIDEO_OUTPUT_STORAGE_KEY);
    if (saved) {
      return normalizeVideoOutputConfig(JSON.parse(saved));
    }
  } catch {
    // ignore storage read error
  }
  return createDefaultVideoOutputConfig();
}

export function saveVideoOutputConfig(config: VideoOutputRoutingConfig): VideoOutputRoutingConfig {
  const normalized = normalizeVideoOutputConfig({
    ...config,
    updatedAt: Date.now(),
  });
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(VIDEO_OUTPUT_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage write error
    }
    try {
      if ('BroadcastChannel' in window) {
        const ch = new BroadcastChannel(VIDEO_OUTPUT_CHANNEL_NAME);
        ch.postMessage({ type: 'VIDEO_OUTPUT_CONFIG_UPDATED', config: normalized });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
  }
  return normalized;
}

export function subscribeToVideoOutputConfig(
  callback: (config: VideoOutputRoutingConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(VIDEO_OUTPUT_CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'VIDEO_OUTPUT_CONFIG_UPDATED' && event.data?.config) {
          callback(normalizeVideoOutputConfig(event.data.config));
        }
      };
    }
  } catch {
    channel = null;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === VIDEO_OUTPUT_STORAGE_KEY && event.newValue) {
      try {
        callback(normalizeVideoOutputConfig(JSON.parse(event.newValue)));
      } catch {
        // ignore parse errors
      }
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
  };
}

export async function detectHardwareScreens(): Promise<{
  screens: DetectedHardwareScreen[];
  multiScreenApiSupported: boolean;
  permissionDenied: boolean;
}> {
  if (typeof window === 'undefined') {
    return { screens: [], multiScreenApiSupported: false, permissionDenied: false };
  }

  const fallbackPrimary: DetectedHardwareScreen = {
    id: 'screen-primary-0',
    index: 0,
    label: 'Primary Display (Current Screen)',
    width: window.screen?.width || 1920,
    height: window.screen?.height || 1080,
    left: 0,
    top: 0,
    isPrimary: true,
    isInternal: true,
  };

  if (!('getScreenDetails' in window)) {
    return {
      screens: [fallbackPrimary],
      multiScreenApiSupported: false,
      permissionDenied: false,
    };
  }

  try {
    const details = await (
      window as unknown as {
        getScreenDetails: () => Promise<{ screens: Array<Record<string, unknown>> }>;
      }
    ).getScreenDetails();
    const list = Array.isArray(details?.screens) ? details.screens : [];
    if (list.length === 0) {
      return { screens: [fallbackPrimary], multiScreenApiSupported: true, permissionDenied: false };
    }
    const mapped: DetectedHardwareScreen[] = list.map((sc, idx) => ({
      id: String(sc.label || `screen-${idx}`),
      index: idx,
      label:
        typeof sc.label === 'string' && sc.label.trim()
          ? sc.label.trim()
          : sc.isPrimary
            ? `Display ${idx + 1} (Primary)`
            : `External Display #${idx + 1}`,
      width: Number(sc.width) || 1920,
      height: Number(sc.height) || 1080,
      left: Number(sc.left) || 0,
      top: Number(sc.top) || 0,
      isPrimary: Boolean(sc.isPrimary),
      isInternal: Boolean(sc.isInternal),
    }));
    return { screens: mapped, multiScreenApiSupported: true, permissionDenied: false };
  } catch {
    return {
      screens: [fallbackPrimary],
      multiScreenApiSupported: true,
      permissionDenied: true,
    };
  }
}

export function buildOutputWindowUrl(slot: VideoOutputSlot, roomCode?: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams();
  params.set('view', 'stage');
  params.set('popout', 'true');
  params.set('outputId', slot.id);
  params.set('outputRole', slot.role);
  params.set('fallbackTab', slot.fallbackTab || 'standby');
  params.set('outputName', slot.name);
  params.set('mute', slot.audioMuted ? '1' : '0');
  params.set('cam', slot.showWebcamOverlay ? '1' : '0');
  params.set('ticker', slot.showAnnouncementTicker ? '1' : '0');
  if (roomCode) params.set('room', roomCode);
  return `${origin}/?${params.toString()}`;
}

const openOutputWindows = new Map<string, Window>();

export function getOpenOutputWindowIds(): string[] {
  const activeIds: string[] = [];
  for (const [id, win] of openOutputWindows.entries()) {
    try {
      if (win && !win.closed) {
        activeIds.push(id);
      } else {
        openOutputWindows.delete(id);
      }
    } catch {
      openOutputWindows.delete(id);
    }
  }
  return activeIds;
}

export function openOutputWindow(
  slot: VideoOutputSlot,
  roomCode: string,
  hardwareScreens: DetectedHardwareScreen[] = []
): { ok: boolean; blocked: boolean } {
  if (typeof window === 'undefined') return { ok: false, blocked: false };

  const targetUrl = buildOutputWindowUrl(slot, roomCode);
  const targetScreen =
    slot.assignedScreenIndex !== null
      ? hardwareScreens[slot.assignedScreenIndex] ||
        hardwareScreens.find((s) => s.index === slot.assignedScreenIndex)
      : undefined;

  let features = 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,resizable=yes';
  if (targetScreen) {
    features = `left=${Math.round(targetScreen.left)},top=${Math.round(targetScreen.top)},width=${Math.round(targetScreen.width)},height=${Math.round(targetScreen.height)},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;
  }

  const windowName = `ShowDriveVideoOutput_${slot.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
  const win = openAppWindow(targetUrl, windowName, features);
  if (!win) {
    return { ok: false, blocked: true };
  }

  openOutputWindows.set(slot.id, win);
  try {
    win.focus();
  } catch {
    // ignore focus error
  }
  return { ok: true, blocked: false };
}

export function closeOutputWindow(slotId: string): void {
  const win = openOutputWindows.get(slotId);
  if (win) {
    try {
      if (!win.closed) win.close();
    } catch {
      // ignore
    }
    openOutputWindows.delete(slotId);
  }
}

export function closeAllOutputWindows(): void {
  for (const id of Array.from(openOutputWindows.keys())) {
    closeOutputWindow(id);
  }
}

export function launchAllEnabledOutputs(
  config: VideoOutputRoutingConfig,
  roomCode: string,
  hardwareScreens: DetectedHardwareScreen[] = []
): { launched: number; blocked: number } {
  let launched = 0;
  let blocked = 0;
  for (const slot of config.outputs) {
    if (!slot.enabled) continue;
    const res = openOutputWindow(slot, roomCode, hardwareScreens);
    if (res.ok) launched += 1;
    else if (res.blocked) blocked += 1;
  }
  return { launched, blocked };
}

export const IDENTIFY_SCREENS_STORAGE_KEY = 'showdrive_identify_screens_v1';

export interface IdentifyScreensPayload {
  nonce: string;
  triggeredAt: number;
  durationMs: number;
  outputOrder: Array<{
    id: string;
    screenNumber: number;
    name: string;
    role: StageOutputRole;
  }>;
}

export function broadcastIdentifyScreens(
  config?: VideoOutputRoutingConfig,
  durationMs = 5000
): IdentifyScreensPayload {
  const effectiveConfig = config || loadVideoOutputConfig();
  const payload: IdentifyScreensPayload = {
    nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    triggeredAt: Date.now(),
    durationMs: Math.max(1500, Math.min(12000, durationMs)),
    outputOrder: effectiveConfig.outputs.map((slot, idx) => ({
      id: slot.id,
      screenNumber: idx + 1,
      name: slot.name,
      role: slot.role,
    })),
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(IDENTIFY_SCREENS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage write errors
    }
    try {
      if ('BroadcastChannel' in window) {
        const ch = new BroadcastChannel(VIDEO_OUTPUT_CHANNEL_NAME);
        ch.postMessage({ type: 'IDENTIFY_SCREENS', payload });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
    try {
      window.dispatchEvent(new CustomEvent('showdrive:identify-screens', { detail: payload }));
    } catch {
      // ignore custom event errors
    }
  }

  return payload;
}

export function subscribeToIdentifyScreens(
  callback: (payload: IdentifyScreensPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastNonce = '';
  const deliver = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const p = raw as Partial<IdentifyScreensPayload>;
    if (!p.nonce || p.nonce === lastNonce) return;
    lastNonce = p.nonce;
    callback({
      nonce: p.nonce,
      triggeredAt: typeof p.triggeredAt === 'number' ? p.triggeredAt : Date.now(),
      durationMs: typeof p.durationMs === 'number' ? p.durationMs : 5000,
      outputOrder: Array.isArray(p.outputOrder) ? p.outputOrder : [],
    });
  };

  let channel: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(VIDEO_OUTPUT_CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'IDENTIFY_SCREENS' && event.data?.payload) {
          deliver(event.data.payload);
        }
      };
    }
  } catch {
    channel = null;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === IDENTIFY_SCREENS_STORAGE_KEY && event.newValue) {
      try {
        deliver(JSON.parse(event.newValue));
      } catch {
        // ignore parse errors
      }
    }
  };

  const handleCustomEvent = (event: Event) => {
    deliver((event as CustomEvent).detail);
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener('showdrive:identify-screens', handleCustomEvent);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('showdrive:identify-screens', handleCustomEvent);
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
  };
}

