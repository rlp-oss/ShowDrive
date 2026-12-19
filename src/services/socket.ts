import { WsMessage, RoomState } from '../types';
import { soundEngine, playVirtualHostAnnouncement } from '../utils/audio/audio';
import {
  OFFLINE_ROOM_SYNC_CHANNEL,
  OfflineNetworkConfig,
  VenueNetworkMode,
  applyOfflineRoomMutation,
  broadcastOfflineRoomState,
  describeMutationForUi,
  enqueueOutboxMutation,
  generateMutationId,
  getAllOutboxEntries,
  loadOfflineNetworkConfig,
  loadRoomStateSnapshot,
  removeOutboxEntries,
  saveRoomStateSnapshot,
  subscribeToOfflineNetworkConfig,
  subscribeToOutbox,
  updateOutboxEntryStatus,
} from '../utils/storage/offlineResilienceDb';

type StateListener = (state: RoomState) => void;
type ReactionListener = (emoji: string, sender: string) => void;
type SoundListener = (sound: string) => void;
type VirtualHostListener = (payload: { text: string; audioUrl?: string; cueType?: string }) => void;

export type ActiveTransportMode =
  | 'websocket'
  | 'http_fallback'
  | 'local_lan'
  | 'reconnecting'
  | 'offline_standalone';

export interface TransportStatusSnapshot {
  mode: ActiveTransportMode;
  configuredMode: VenueNetworkMode;
  isConnected: boolean;
  isBrowserOnline: boolean;
  simulateOffline: boolean;
  pendingOutboxCount: number;
  reconnectAttempts: number;
  lastSyncedAt: number | null;
  targetServerUrl: string;
}

type TransportStatusListener = (status: TransportStatusSnapshot) => void;

// Ephemeral messages that should NOT be persisted in the offline outbox
const NON_PERSISTENT_MESSAGE_TYPES = new Set<WsMessage['type']>([
  'PING',
  'PONG',
  'ROOM_STATE',
  'JOIN_ROOM',
  'TRIGGER_SOUND',
  'TRIGGER_SOUND_PAD',
  'SEND_REACTION',
]);

class SocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private heartbeatTimeout: ReturnType<typeof setTimeout> | null = null;
  private httpPollInterval: ReturnType<typeof setInterval> | null = null;
  private wsProbeInterval: ReturnType<typeof setInterval> | null = null;
  private localSyncChannel: BroadcastChannel | null = null;

  private stateListeners: Set<StateListener> = new Set();
  private reactionListeners: Set<ReactionListener> = new Set();
  private soundListeners: Set<SoundListener> = new Set();
  private virtualHostListeners: Set<VirtualHostListener> = new Set();
  private transportListeners: Set<TransportStatusListener> = new Set();

  public isConnected: boolean = false;
  private currentRoomCode: string = 'PULSE';
  private activeTransport: ActiveTransportMode = 'reconnecting';
  private reconnectAttempts: number = 0;
  private consecutiveWsFailures: number = 0;
  private lastSyncedAt: number | null = null;
  private pendingOutboxCount: number = 0;
  private isFlushingOutbox: boolean = false;
  private lastKnownRoomState: RoomState | null = null;
  private offlineConfig: OfflineNetworkConfig = loadOfflineNetworkConfig();
  private initializedListeners: boolean = false;

  private ensureGlobalHooks() {
    if (this.initializedListeners || typeof window === 'undefined') return;
    this.initializedListeners = true;

    // 1. Hydrate last known RoomState snapshot from IndexedDB immediately so offline reloads work cleanly
    void loadRoomStateSnapshot().then((snap) => {
      if (snap && !this.lastKnownRoomState) {
        this.lastKnownRoomState = snap;
        if (!this.isConnected) {
          this.stateListeners.forEach((fn) => fn(snap));
        }
      }
    });

    // 2. Track persistent outbox count
    subscribeToOutbox((entries) => {
      this.pendingOutboxCount = entries.length;
      this.emitTransportStatus();
    });

    // 3. React to live Offline & Venue Network config changes
    subscribeToOfflineNetworkConfig((nextConfig) => {
      const prev = this.offlineConfig;
      this.offlineConfig = nextConfig;
      const transportChanged =
        prev.networkMode !== nextConfig.networkMode ||
        prev.simulateOffline !== nextConfig.simulateOffline ||
        prev.lanServerUrl !== nextConfig.lanServerUrl;

      if (transportChanged) {
        this.applyTransportPolicy();
      } else {
        this.emitTransportStatus();
      }
    });

    // 4. Listen to browser online/offline events for instant recovery when venue Wi-Fi returns
    window.addEventListener('online', () => {
      if (!this.shouldStayOffline()) {
        this.reconnectAttempts = 0;
        this.consecutiveWsFailures = 0;
        this.connect(this.currentRoomCode);
        void this.flushOutboxNow();
      } else {
        this.emitTransportStatus();
      }
    });

    window.addEventListener('offline', () => {
      this.teardownActiveConnections();
      this.isConnected = false;
      this.activeTransport = 'offline_standalone';
      this.emitTransportStatus();
    });

    // 5. Cross-tab BroadcastChannel for zero-internet Host <-> Multi-Monitor Stage <-> Booth Kiosk sync
    try {
      if ('BroadcastChannel' in window) {
        this.localSyncChannel = new BroadcastChannel(OFFLINE_ROOM_SYNC_CHANNEL);
        this.localSyncChannel.onmessage = (event) => {
          const data = event.data;
          if (!data) return;
          if (data.type === 'OFFLINE_ROOM_STATE' && data.payload) {
            this.lastKnownRoomState = data.payload as RoomState;
            this.stateListeners.forEach((fn) => fn(data.payload as RoomState));
          } else if (data.type === 'OFFLINE_LOCAL_MUTATION' && data.message) {
            // Host tab receives local mutations from Booth Kiosk / secondary windows even offline
            if (this.lastKnownRoomState) {
              const updated = applyOfflineRoomMutation(
                this.lastKnownRoomState,
                data.message as WsMessage
              );
              this.lastKnownRoomState = updated;
              this.stateListeners.forEach((fn) => fn(updated));
              broadcastOfflineRoomState(updated);
            }
          } else if (data.type === 'OFFLINE_LOCAL_REACTION' && data.payload) {
            this.reactionListeners.forEach((fn) =>
              fn(data.payload.emoji, data.payload.sender)
            );
          } else if (data.type === 'OFFLINE_LOCAL_SOUND' && data.payload) {
            soundEngine.playSfx(data.payload.sound);
            this.soundListeners.forEach((fn) => fn(data.payload.sound));
          } else if (data.type === 'STAGE_REQUEST_SYNC') {
            if (this.lastKnownRoomState) {
              broadcastOfflineRoomState(this.lastKnownRoomState);
            }
          }
        };
      }
    } catch {}
  }

  private shouldStayOffline(): boolean {
    if (this.offlineConfig.simulateOffline) return true;
    if (this.offlineConfig.networkMode === 'offline_standalone') return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      // Even if browser reports offline, local LAN router (no WAN) can still be reachable in local_lan mode
      if (this.offlineConfig.networkMode === 'local_lan' && this.offlineConfig.lanServerUrl.trim()) {
        return false;
      }
      return true;
    }
    return false;
  }

  private resolveTargetHttpOrigin(): string {
    if (
      this.offlineConfig.networkMode === 'local_lan' &&
      this.offlineConfig.lanServerUrl.trim()
    ) {
      return this.offlineConfig.lanServerUrl.trim().replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined') {
      return window.location.origin;
    }
    return 'http://localhost:3000';
  }

  private resolveTargetWsUrl(): string {
    const httpOrigin = this.resolveTargetHttpOrigin();
    try {
      const parsed = new URL(httpOrigin);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}`;
    } catch {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${window.location.host}`;
    }
  }

  private applyTransportPolicy() {
    this.teardownActiveConnections();
    if (this.shouldStayOffline()) {
      this.isConnected = false;
      this.activeTransport = 'offline_standalone';
      this.emitTransportStatus();
      return;
    }
    this.reconnectAttempts = 0;
    this.consecutiveWsFailures = 0;
    this.connect(this.currentRoomCode);
  }

  private teardownActiveConnections() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.heartbeatTimeout) {
      clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
    if (this.httpPollInterval) {
      clearInterval(this.httpPollInterval);
      this.httpPollInterval = null;
    }
    if (this.wsProbeInterval) {
      clearInterval(this.wsProbeInterval);
      this.wsProbeInterval = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {}
      this.ws = null;
    }
  }

  public connect(roomCode: string = 'PULSE') {
    this.ensureGlobalHooks();
    this.currentRoomCode = roomCode;

    if (this.shouldStayOffline()) {
      this.teardownActiveConnections();
      this.isConnected = false;
      this.activeTransport = 'offline_standalone';
      this.emitTransportStatus();
      return;
    }

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const wsUrl = this.resolveTargetWsUrl();
    this.activeTransport = 'reconnecting';
    this.emitTransportStatus();

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.stopHttpFallback();
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.consecutiveWsFailures = 0;
        this.lastSyncedAt = Date.now();
        this.activeTransport =
          this.offlineConfig.networkMode === 'local_lan' && this.offlineConfig.lanServerUrl.trim()
            ? 'local_lan'
            : 'websocket';
        this.startHeartbeat();
        this.emitTransportStatus();
        void this.flushOutboxNow();
      };

      socket.onmessage = (event) => {
        try {
          const msg: WsMessage = JSON.parse(event.data);
          this.handleIncoming(msg);
        } catch (e) {
          console.warn('Failed to parse incoming WS packet', e);
        }
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.stopHeartbeat();
        this.ws = null;
        this.isConnected = false;

        if (this.shouldStayOffline()) {
          this.activeTransport = 'offline_standalone';
          this.emitTransportStatus();
          return;
        }

        this.consecutiveWsFailures += 1;
        // If WebSocket repeatedly drops (e.g. restrictive bar Wi-Fi firewall), engage HTTP Polling + Batch Sync fallback
        if (this.consecutiveWsFailures >= 2) {
          this.startHttpFallback();
        } else {
          this.activeTransport = 'reconnecting';
          this.emitTransportStatus();
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        if (this.ws === socket) {
          try {
            socket.close();
          } catch {}
        }
      };
    } catch {
      this.consecutiveWsFailures += 1;
      if (this.consecutiveWsFailures >= 2) {
        this.startHttpFallback();
      } else {
        this.scheduleReconnect();
      }
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      try {
        this.ws.send(JSON.stringify({ type: 'PING', payload: {} }));
        if (this.heartbeatTimeout) clearTimeout(this.heartbeatTimeout);
        this.heartbeatTimeout = setTimeout(() => {
          // Stale half-open connection detected on flaky venue Wi-Fi
          if (this.ws) {
            try {
              this.ws.close();
            } catch {}
          }
        }, 6500);
      } catch {}
    }, 12000);
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.heartbeatTimeout) {
      clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    if (this.shouldStayOffline()) return;

    // Exponential backoff (1s, 2s, 4s, 8s max) + up to 500ms random jitter to avoid venue thundering herd
    const baseDelay = Math.min(8000, 1000 * Math.pow(2, Math.min(this.reconnectAttempts, 3)));
    const jitter = Math.floor(Math.random() * 500);
    this.reconnectAttempts += 1;
    this.emitTransportStatus();

    this.reconnectTimeout = setTimeout(() => {
      this.connect(this.currentRoomCode);
    }, baseDelay + jitter);
  }

  private startHttpFallback() {
    if (this.httpPollInterval || this.shouldStayOffline()) return;

    const pollOnce = async () => {
      if (this.shouldStayOffline()) {
        this.stopHttpFallback();
        return;
      }
      const base = this.resolveTargetHttpOrigin();
      try {
        const res = await fetch(`${base}/api/sync/state`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.state) {
            this.isConnected = true;
            this.lastSyncedAt = Date.now();
            this.activeTransport =
              this.offlineConfig.networkMode === 'local_lan' && this.offlineConfig.lanServerUrl.trim()
                ? 'local_lan'
                : 'http_fallback';
            this.acceptRemoteRoomState(data.state as RoomState);
            this.emitTransportStatus();
            void this.flushOutboxNow();
          }
        } else {
          this.isConnected = false;
          this.activeTransport = 'offline_standalone';
          this.emitTransportStatus();
        }
      } catch {
        this.isConnected = false;
        this.activeTransport = 'offline_standalone';
        this.emitTransportStatus();
      }
    };

    void pollOnce();
    this.httpPollInterval = setInterval(() => {
      void pollOnce();
    }, 3500);

    // Periodically attempt to upgrade back to real-time WebSockets every 18s
    if (!this.wsProbeInterval) {
      this.wsProbeInterval = setInterval(() => {
        if (!this.ws && !this.shouldStayOffline()) {
          this.connect(this.currentRoomCode);
        }
      }, 18000);
    }
  }

  private stopHttpFallback() {
    if (this.httpPollInterval) {
      clearInterval(this.httpPollInterval);
      this.httpPollInterval = null;
    }
    if (this.wsProbeInterval) {
      clearInterval(this.wsProbeInterval);
      this.wsProbeInterval = null;
    }
  }

  private acceptRemoteRoomState(state: RoomState) {
    this.lastKnownRoomState = state;
    this.lastSyncedAt = Date.now();
    void saveRoomStateSnapshot(state);
    this.stateListeners.forEach((fn) => fn(state));
  }

  private handleIncoming(msg: WsMessage) {
    if (msg.type === 'PONG') {
      if (this.heartbeatTimeout) {
        clearTimeout(this.heartbeatTimeout);
        this.heartbeatTimeout = null;
      }
      this.lastSyncedAt = Date.now();
      return;
    }

    switch (msg.type) {
      case 'ROOM_STATE':
        this.acceptRemoteRoomState(msg.payload);
        break;
      case 'TRIGGER_SOUND':
        soundEngine.playSfx(msg.payload.sound);
        this.soundListeners.forEach((fn) => fn(msg.payload.sound));
        break;
      case 'TRIGGER_SOUND_PAD':
        if (msg.payload.audioUrl) {
          soundEngine.playCustomAudio(msg.payload.audioUrl);
        } else if (msg.payload.synthSoundId) {
          soundEngine.playSfx(msg.payload.synthSoundId);
        } else if (msg.payload.sound) {
          soundEngine.playSfx(msg.payload.sound);
        }
        break;
      case 'VIRTUAL_HOST_SPEAK':
        if (/^(trivia|wheel|balloon|bingo|jackpot|contest|poll|game|monthly_bonus)_/i.test(msg.payload.cueType || '')) {
          break;
        }
        this.virtualHostListeners.forEach((fn) => fn(msg.payload));
        playVirtualHostAnnouncement(msg.payload.text, msg.payload.audioUrl);
        break;
      case 'SEND_REACTION':
        this.reactionListeners.forEach((fn) => fn(msg.payload.emoji, msg.payload.sender));
        break;
    }
  }

  private safeStringify(obj: unknown): string {
    const seen = new WeakSet();
    return JSON.stringify(obj, (key, value) => {
      if (typeof value === 'object' && value !== null) {
        if (
          (typeof window !== 'undefined' && value instanceof Node) ||
          'nativeEvent' in value ||
          ('target' in value && 'currentTarget' in value) ||
          key.startsWith('__reactFiber') ||
          key.startsWith('__reactProps')
        ) {
          return undefined;
        }
        if (seen.has(value)) {
          return undefined;
        }
        seen.add(value);
      }
      return value;
    });
  }

  public syncLocalRoomState(state: RoomState) {
    this.lastKnownRoomState = state;
  }

  public send(
    msg: WsMessage,
    options?: { sourceRole?: 'host' | 'guest' | 'kiosk'; skipOutbox?: boolean }
  ): { queuedOffline: boolean; clientMutationId?: string } {
    this.ensureGlobalHooks();

    try {
      const cleanedMsg = JSON.parse(this.safeStringify(msg)) as WsMessage;
      const clientMutationId = NON_PERSISTENT_MESSAGE_TYPES.has(cleanedMsg.type)
        ? undefined
        : generateMutationId();

      const envelope = clientMutationId
        ? { ...cleanedMsg, clientMutationId }
        : cleanedMsg;

      // 1. Live WebSocket fast path (when online & not simulating offline)
      if (
        !this.shouldStayOffline() &&
        this.ws &&
        this.ws.readyState === WebSocket.OPEN
      ) {
        this.ws.send(JSON.stringify(envelope));
        // For Stage TV video state updates, also push immediately over BroadcastChannel so same-browser pop-outs sync with 0ms latency
        if (cleanedMsg.type === 'UPDATE_VDJ_STAGE' && this.lastKnownRoomState) {
          const nextLocalState = applyOfflineRoomMutation(this.lastKnownRoomState, cleanedMsg);
          this.lastKnownRoomState = nextLocalState;
          this.stateListeners.forEach((fn) => fn(nextLocalState));
          broadcastOfflineRoomState(nextLocalState);
        }
        return { queuedOffline: false, clientMutationId };
      }

      // 2. Local instant feedback for sounds & reactions even when offline
      if (cleanedMsg.type === 'TRIGGER_SOUND') {
        soundEngine.playSfx(cleanedMsg.payload.sound);
        this.soundListeners.forEach((fn) => fn(cleanedMsg.payload.sound));
        try {
          this.localSyncChannel?.postMessage({
            type: 'OFFLINE_LOCAL_SOUND',
            payload: cleanedMsg.payload,
          });
        } catch {}
        return { queuedOffline: false };
      }

      if (cleanedMsg.type === 'SEND_REACTION') {
        this.reactionListeners.forEach((fn) =>
          fn(cleanedMsg.payload.emoji, cleanedMsg.payload.sender)
        );
        try {
          this.localSyncChannel?.postMessage({
            type: 'OFFLINE_LOCAL_REACTION',
            payload: cleanedMsg.payload,
          });
        } catch {}
        return { queuedOffline: false };
      }

      // 3. Apply locally to authoritative offline state + broadcast across multi-monitor Stage Displays & Kiosk
      if (this.lastKnownRoomState && !NON_PERSISTENT_MESSAGE_TYPES.has(cleanedMsg.type)) {
        const nextLocalState = applyOfflineRoomMutation(this.lastKnownRoomState, cleanedMsg);
        this.lastKnownRoomState = nextLocalState;
        this.stateListeners.forEach((fn) => fn(nextLocalState));
        broadcastOfflineRoomState(nextLocalState);
      } else if (options?.sourceRole === 'kiosk') {
        try {
          this.localSyncChannel?.postMessage({
            type: 'OFFLINE_LOCAL_MUTATION',
            message: cleanedMsg,
          });
        } catch {}
      }

      // 4. Persist to IndexedDB Outbox with idempotency ID so nothing is lost on refresh or dead signal
      if (clientMutationId && !options?.skipOutbox) {
        void enqueueOutboxMutation({
          clientMutationId,
          actionType: cleanedMsg.type,
          message: cleanedMsg,
          label: describeMutationForUi(cleanedMsg),
          sourceRole: options?.sourceRole || 'host',
        }).then(() => {
          // If HTTP fallback is active and we're not forced offline, immediately flush via HTTP batch
          if (
            !this.shouldStayOffline() &&
            (this.activeTransport === 'http_fallback' || this.activeTransport === 'local_lan')
          ) {
            void this.flushOutboxNow();
          }
        });
        return { queuedOffline: true, clientMutationId };
      }

      return { queuedOffline: true };
    } catch (err) {
      console.warn('Failed to process websocket/offline message:', err);
      return { queuedOffline: false };
    }
  }

  public async flushOutboxNow(): Promise<{ synced: number; remaining: number }> {
    if (this.isFlushingOutbox || this.shouldStayOffline()) {
      const current = await getAllOutboxEntries();
      return { synced: 0, remaining: current.length };
    }

    const entries = await getAllOutboxEntries();
    if (entries.length === 0) return { synced: 0, remaining: 0 };

    this.isFlushingOutbox = true;
    let syncedCount = 0;

    try {
      // Prefer atomic HTTP batch sync with explicit server acknowledgement + deduplication
      const base = this.resolveTargetHttpOrigin();
      const batchRes = await fetch(`${base}/api/sync/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mutations: entries.map((e) => ({
            ...e.message,
            clientMutationId: e.clientMutationId,
          })),
        }),
      });

      if (batchRes.ok) {
        const data = await batchRes.json();
        const confirmedIds: string[] = [
          ...(Array.isArray(data.appliedIds) ? data.appliedIds : []),
          ...(Array.isArray(data.deduplicatedIds) ? data.deduplicatedIds : []),
        ];
        if (confirmedIds.length > 0) {
          await removeOutboxEntries(confirmedIds);
          syncedCount = confirmedIds.length;
        }
        if (data.state) {
          this.acceptRemoteRoomState(data.state as RoomState);
        }
        this.lastSyncedAt = Date.now();
        this.emitTransportStatus();
        const remaining = (await getAllOutboxEntries()).length;
        return { synced: syncedCount, remaining };
      }

      // Fallback: if WS is open and batch endpoint returned non-OK, drain over WS directly
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const sentIds: string[] = [];
        for (const entry of entries) {
          try {
            this.ws.send(
              JSON.stringify({
                ...entry.message,
                clientMutationId: entry.clientMutationId,
              })
            );
            sentIds.push(entry.clientMutationId);
          } catch {
            await updateOutboxEntryStatus(entry.clientMutationId, 'failed', 'Socket send interrupted');
          }
        }
        if (sentIds.length > 0) {
          await removeOutboxEntries(sentIds);
          syncedCount = sentIds.length;
        }
      }
    } catch (err: any) {
      for (const entry of entries) {
        await updateOutboxEntryStatus(
          entry.clientMutationId,
          'failed',
          err?.message || 'Waiting for venue signal'
        );
      }
    } finally {
      this.isFlushingOutbox = false;
      this.emitTransportStatus();
    }

    const remaining = (await getAllOutboxEntries()).length;
    return { synced: syncedCount, remaining };
  }

  public getTransportStatus(): TransportStatusSnapshot {
    return {
      mode: this.shouldStayOffline() ? 'offline_standalone' : this.activeTransport,
      configuredMode: this.offlineConfig.networkMode,
      isConnected: this.isConnected && !this.shouldStayOffline(),
      isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      simulateOffline: this.offlineConfig.simulateOffline,
      pendingOutboxCount: this.pendingOutboxCount,
      reconnectAttempts: this.reconnectAttempts,
      lastSyncedAt: this.lastSyncedAt,
      targetServerUrl: this.resolveTargetHttpOrigin(),
    };
  }

  private emitTransportStatus() {
    const snap = this.getTransportStatus();
    this.transportListeners.forEach((fn) => fn(snap));
  }

  public onTransportStatus(listener: TransportStatusListener) {
    this.ensureGlobalHooks();
    this.transportListeners.add(listener);
    listener(this.getTransportStatus());
    return () => {
      this.transportListeners.delete(listener);
    };
  }

  public requestStageSync() {
    this.ensureGlobalHooks();
    try {
      this.localSyncChannel?.postMessage({ type: 'STAGE_REQUEST_SYNC', sentAt: Date.now() });
    } catch {}
  }

  public onState(listener: StateListener) {
    this.ensureGlobalHooks();
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onReaction(listener: ReactionListener) {
    this.reactionListeners.add(listener);
    return () => {
      this.reactionListeners.delete(listener);
    };
  }

  public onSound(listener: SoundListener) {
    this.soundListeners.add(listener);
    return () => {
      this.soundListeners.delete(listener);
    };
  }

  public onVirtualHostSpeak(listener: VirtualHostListener) {
    this.virtualHostListeners.add(listener);
    return () => {
      this.virtualHostListeners.delete(listener);
    };
  }

  public disconnect() {
    this.teardownActiveConnections();
    this.isConnected = false;
    this.emitTransportStatus();
  }
}

export const socketClient = new SocketClient();
