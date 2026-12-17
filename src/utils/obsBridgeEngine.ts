/**
 * ShowDrive OBS Studio WebSocket v5 Bridge Engine
 *
 * Connects directly from the host booth console to OBS Studio 28+ built-in
 * WebSocket Server (ws://127.0.0.1:4455 or LAN studio IP) using the official
 * OBS WebSocket v5 protocol with SHA-256 salted challenge-response auth.
 *
 * Zero external runtime dependencies — uses native WebSocket + Web Crypto API.
 */

export type ObsConnectionStatus = 'disconnected' | 'connecting' | 'authenticating' | 'connected' | 'error';

export type ShowDriveObsContext = 'karaoke' | 'dj' | 'gameshow' | 'recording';

export interface ObsAutoSceneRules {
  enabled: boolean;
  syncRecordWithDaw: boolean;
  karaokeScene: string;
  djScene: string;
  gameShowScene: string;
  recordingScene: string;
}

export interface ObsAudioInputInfo {
  inputName: string;
  inputKind: string;
}

export interface ObsBridgeState {
  status: ObsConnectionStatus;
  wsUrl: string;
  errorMessage: string | null;
  obsVersion: string | null;
  obsWebSocketVersion: string | null;
  scenes: string[];
  currentProgramScene: string | null;
  isStreaming: boolean;
  streamTimecode: string | null;
  isRecording: boolean;
  isRecordingPaused: boolean;
  recordTimecode: string | null;
  isVirtualCamActive: boolean;
  isReplayBufferActive: boolean;
  audioInputs: ObsAudioInputInfo[];
  lastEventMessage: string | null;
  rules: ObsAutoSceneRules;
}

const STORAGE_KEY = 'showdrive_obs_bridge_config_v1';

const DEFAULT_RULES: ObsAutoSceneRules = {
  enabled: false,
  syncRecordWithDaw: false,
  karaokeScene: '',
  djScene: '',
  gameShowScene: '',
  recordingScene: '',
};

function loadSavedPrefs(): { wsUrl: string; rules: ObsAutoSceneRules } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        wsUrl: typeof parsed.wsUrl === 'string' && parsed.wsUrl.trim() ? parsed.wsUrl.trim() : 'ws://127.0.0.1:4455',
        rules: {
          ...DEFAULT_RULES,
          ...(parsed.rules || {}),
        },
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { wsUrl: 'ws://127.0.0.1:4455', rules: { ...DEFAULT_RULES } };
}

function savePrefs(wsUrl: string, rules: ObsAutoSceneRules) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wsUrl, rules }));
  } catch {
    // Ignore storage write errors
  }
}

async function sha256Base64(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

async function computeObsAuthString(password: string, salt: string, challenge: string): Promise<string> {
  const secret = await sha256Base64(password + salt);
  return sha256Base64(secret + challenge);
}

type StateListener = (state: ObsBridgeState) => void;

interface PendingRequest {
  resolve: (data: any) => void;
  reject: (err: Error) => void;
  timer: number;
}

class ObsBridgeEngine {
  private ws: WebSocket | null = null;
  private password = '';
  private listeners = new Set<StateListener>();
  private pending = new Map<string, PendingRequest>();
  private reqCounter = 0;
  private lastAppliedContext: ShowDriveObsContext | null = null;
  private state: ObsBridgeState;

  constructor() {
    const prefs = loadSavedPrefs();
    this.state = {
      status: 'disconnected',
      wsUrl: prefs.wsUrl,
      errorMessage: null,
      obsVersion: null,
      obsWebSocketVersion: null,
      scenes: [],
      currentProgramScene: null,
      isStreaming: false,
      streamTimecode: null,
      isRecording: false,
      isRecordingPaused: false,
      recordTimecode: null,
      isVirtualCamActive: false,
      isReplayBufferActive: false,
      audioInputs: [],
      lastEventMessage: null,
      rules: prefs.rules,
    };
  }

  public getState(): ObsBridgeState {
    return this.state;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateState(partial: Partial<ObsBridgeState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((fn) => {
      try {
        fn(this.state);
      } catch {
        // Ignore subscriber error
      }
    });
  }

  public updateRules(partial: Partial<ObsAutoSceneRules>) {
    const nextRules: ObsAutoSceneRules = { ...this.state.rules, ...partial };
    savePrefs(this.state.wsUrl, nextRules);
    this.updateState({ rules: nextRules });
  }

  public setWsUrl(url: string) {
    const trimmed = url.trim() || 'ws://127.0.0.1:4455';
    savePrefs(trimmed, this.state.rules);
    this.updateState({ wsUrl: trimmed });
  }

  public connect(wsUrl?: string, password = ''): void {
    const targetUrl = (wsUrl || this.state.wsUrl || 'ws://127.0.0.1:4455').trim();
    this.password = password;
    savePrefs(targetUrl, this.state.rules);

    this.cleanupSocket();
    this.updateState({
      status: 'connecting',
      wsUrl: targetUrl,
      errorMessage: null,
      lastEventMessage: `Connecting to ${targetUrl}...`,
    });

    try {
      const ws = new WebSocket(targetUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.updateState({
          status: 'authenticating',
          lastEventMessage: 'Socket opened — awaiting OBS WebSocket v5 handshake...',
        });
      };

      ws.onmessage = (event) => {
        void this.handleMessage(String(event.data || ''));
      };

      ws.onerror = () => {
        this.updateState({
          status: 'error',
          errorMessage:
            'Unable to reach OBS Studio WebSocket. Open OBS Studio 28+ → Tools → WebSocket Server Settings and enable the server on port 4455.',
        });
      };

      ws.onclose = (ev) => {
        const wasConnected = this.state.status === 'connected';
        const authFailed = ev.code === 4009;
        this.rejectAllPending('OBS WebSocket closed');
        this.ws = null;
        this.updateState({
          status: authFailed ? 'error' : this.state.status === 'error' ? 'error' : 'disconnected',
          errorMessage: authFailed
            ? 'OBS WebSocket authentication failed — check your OBS server password.'
            : this.state.errorMessage,
          lastEventMessage: authFailed
            ? 'Authentication rejected by OBS Studio.'
            : wasConnected
            ? 'Disconnected from OBS Studio.'
            : this.state.lastEventMessage,
        });
      };
    } catch (err: any) {
      this.updateState({
        status: 'error',
        errorMessage:
          err?.message ||
          'Browser blocked WebSocket URL. For HTTPS pages connecting to local OBS, use ws://127.0.0.1:4455 or run ShowDrive locally.',
      });
    }
  }

  public disconnect(): void {
    this.cleanupSocket();
    this.updateState({
      status: 'disconnected',
      errorMessage: null,
      lastEventMessage: 'Disconnected from OBS Studio.',
    });
  }

  private cleanupSocket() {
    this.rejectAllPending('Connection reset');
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  private rejectAllPending(reason: string) {
    this.pending.forEach((entry) => {
      window.clearTimeout(entry.timer);
      entry.reject(new Error(reason));
    });
    this.pending.clear();
  }

  private async handleMessage(raw: string) {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    const op = msg?.op;
    const d = msg?.d || {};

    // Op 0: Hello
    if (op === 0) {
      const obsWebSocketVersion = d.obsWebSocketVersion || '5.x';
      let authentication: string | undefined;
      if (d.authentication && d.authentication.challenge && d.authentication.salt) {
        if (!this.password) {
          this.updateState({
            status: 'error',
            obsWebSocketVersion,
            errorMessage: 'OBS Studio requires a WebSocket password. Enter the password from OBS → Tools → WebSocket Server Settings.',
          });
          this.cleanupSocket();
          return;
        }
        try {
          authentication = await computeObsAuthString(
            this.password,
            d.authentication.salt,
            d.authentication.challenge
          );
        } catch {
          this.updateState({
            status: 'error',
            errorMessage: 'Could not compute OBS SHA-256 authentication hash in this browser context.',
          });
          this.cleanupSocket();
          return;
        }
      }

      // Op 1: Identify (subscribe to General, Scenes, Inputs, Outputs)
      this.sendRaw({
        op: 1,
        d: {
          rpcVersion: d.rpcVersion || 1,
          ...(authentication ? { authentication } : {}),
          eventSubscriptions: 1 | 4 | 8 | 64,
        },
      });
      this.updateState({ obsWebSocketVersion });
      return;
    }

    // Op 2: Identified
    if (op === 2) {
      this.updateState({
        status: 'connected',
        errorMessage: null,
        lastEventMessage: 'Connected to OBS Studio WebSocket v5',
      });
      await this.refreshStatus();
      return;
    }

    // Op 5: Event
    if (op === 5) {
      const eventType = d.eventType as string;
      const eventData = d.eventData || {};
      if (eventType === 'CurrentProgramSceneChanged' && eventData.sceneName) {
        this.updateState({
          currentProgramScene: eventData.sceneName,
          lastEventMessage: `Program scene → ${eventData.sceneName}`,
        });
      } else if (eventType === 'SceneListChanged' && Array.isArray(eventData.scenes)) {
        const scenes = eventData.scenes
          .map((s: any) => String(s.sceneName || ''))
          .filter(Boolean)
          .reverse();
        this.updateState({ scenes });
      } else if (eventType === 'StreamStateChanged') {
        this.updateState({
          isStreaming: Boolean(eventData.outputActive),
          lastEventMessage: eventData.outputActive ? 'OBS Live Stream STARTED' : 'OBS Live Stream STOPPED',
        });
      } else if (eventType === 'RecordStateChanged') {
        this.updateState({
          isRecording: Boolean(eventData.outputActive),
          isRecordingPaused: eventData.outputState === 'OBS_WEBSOCKET_OUTPUT_PAUSED',
          lastEventMessage: eventData.outputActive ? 'OBS Recording ACTIVE' : 'OBS Recording STOPPED',
        });
      } else if (eventType === 'VirtualcamStateChanged') {
        this.updateState({
          isVirtualCamActive: Boolean(eventData.outputActive),
          lastEventMessage: eventData.outputActive ? 'OBS Virtual Camera ON' : 'OBS Virtual Camera OFF',
        });
      } else if (eventType === 'ReplayBufferStateChanged') {
        this.updateState({
          isReplayBufferActive: Boolean(eventData.outputActive),
        });
      }
      return;
    }

    // Op 7: RequestResponse
    if (op === 7 && d.requestId) {
      const entry = this.pending.get(d.requestId);
      if (!entry) return;
      this.pending.delete(d.requestId);
      window.clearTimeout(entry.timer);
      if (d.requestStatus?.result) {
        entry.resolve(d.responseData || {});
      } else {
        entry.reject(
          new Error(d.requestStatus?.comment || `OBS request failed (code ${d.requestStatus?.code ?? 'unknown'})`)
        );
      }
    }
  }

  private sendRaw(payload: unknown) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to OBS Studio');
    }
    this.ws.send(JSON.stringify(payload));
  }

  public request<T = any>(requestType: string, requestData?: Record<string, any>): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('OBS Studio is not connected'));
    }
    const requestId = `sd_obs_${Date.now()}_${++this.reqCounter}`;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`OBS request timed out: ${requestType}`));
      }, 6000);

      this.pending.set(requestId, { resolve, reject, timer });
      try {
        this.sendRaw({
          op: 6,
          d: {
            requestType,
            requestId,
            ...(requestData ? { requestData } : {}),
          },
        });
      } catch (err: any) {
        this.pending.delete(requestId);
        window.clearTimeout(timer);
        reject(err);
      }
    });
  }

  public async refreshStatus(): Promise<void> {
    if (this.state.status !== 'connected') return;

    const [versionRes, sceneRes, streamRes, recordRes, vcamRes, replayRes, inputsRes] = await Promise.allSettled([
      this.request('GetVersion'),
      this.request('GetSceneList'),
      this.request('GetStreamStatus'),
      this.request('GetRecordStatus'),
      this.request('GetVirtualCamStatus'),
      this.request('GetReplayBufferStatus'),
      this.request('GetInputList'),
    ]);

    const next: Partial<ObsBridgeState> = {};

    if (versionRes.status === 'fulfilled') {
      next.obsVersion = versionRes.value.obsVersion || null;
      next.obsWebSocketVersion = versionRes.value.obsWebSocketVersion || this.state.obsWebSocketVersion;
    }
    if (sceneRes.status === 'fulfilled') {
      const rawScenes = Array.isArray(sceneRes.value.scenes) ? sceneRes.value.scenes : [];
      next.scenes = rawScenes
        .map((s: any) => String(s.sceneName || ''))
        .filter(Boolean)
        .reverse();
      next.currentProgramScene = sceneRes.value.currentProgramSceneName || null;
    }
    if (streamRes.status === 'fulfilled') {
      next.isStreaming = Boolean(streamRes.value.outputActive);
      next.streamTimecode = streamRes.value.outputTimecode || null;
    }
    if (recordRes.status === 'fulfilled') {
      next.isRecording = Boolean(recordRes.value.outputActive);
      next.isRecordingPaused = Boolean(recordRes.value.outputPaused);
      next.recordTimecode = recordRes.value.outputTimecode || null;
    }
    if (vcamRes.status === 'fulfilled') {
      next.isVirtualCamActive = Boolean(vcamRes.value.outputActive);
    }
    if (replayRes.status === 'fulfilled') {
      next.isReplayBufferActive = Boolean(replayRes.value.outputActive);
    }
    if (inputsRes.status === 'fulfilled' && Array.isArray(inputsRes.value.inputs)) {
      next.audioInputs = inputsRes.value.inputs
        .filter((inp: any) => /audio|wasapi|coreaudio|pulse|mic|capture/i.test(String(inp.inputKind || '')))
        .slice(0, 12)
        .map((inp: any) => ({
          inputName: String(inp.inputName || 'Input'),
          inputKind: String(inp.inputKind || ''),
        }));
    }

    this.updateState(next);
  }

  public async setCurrentScene(sceneName: string): Promise<void> {
    if (!sceneName) return;
    await this.request('SetCurrentProgramScene', { sceneName });
    this.updateState({
      currentProgramScene: sceneName,
      lastEventMessage: `Switched OBS scene → ${sceneName}`,
    });
  }

  public async toggleRecord(): Promise<void> {
    if (this.state.isRecording) {
      await this.request('StopRecord');
    } else {
      await this.request('StartRecord');
    }
    await this.refreshStatus();
  }

  public async toggleRecordPause(): Promise<void> {
    await this.request('ToggleRecordPause');
    await this.refreshStatus();
  }

  public async toggleStream(): Promise<void> {
    if (this.state.isStreaming) {
      await this.request('StopStream');
    } else {
      await this.request('StartStream');
    }
    await this.refreshStatus();
  }

  public async toggleVirtualCam(): Promise<void> {
    await this.request('ToggleVirtualCam');
    await this.refreshStatus();
  }

  public async saveReplayBuffer(): Promise<void> {
    await this.request('SaveReplayBuffer');
    this.updateState({ lastEventMessage: 'Saved OBS Instant Replay highlight clip!' });
  }

  /**
   * Automatically switches OBS scenes in response to ShowDrive show state changes
   * when Auto-Scene Switching is enabled.
   */
  public async applyShowDriveContext(context: ShowDriveObsContext): Promise<void> {
    if (this.state.status !== 'connected' || !this.state.rules.enabled) return;
    if (this.lastAppliedContext === context) return;
    this.lastAppliedContext = context;

    const map: Record<ShowDriveObsContext, string> = {
      karaoke: this.state.rules.karaokeScene,
      dj: this.state.rules.djScene,
      gameshow: this.state.rules.gameShowScene,
      recording: this.state.rules.recordingScene,
    };
    const target = map[context];
    if (target && target !== this.state.currentProgramScene) {
      try {
        await this.setCurrentScene(target);
      } catch {
        // Non-fatal auto-switch error
      }
    }
  }

  /**
   * Keeps OBS multi-cam video recording in sync with ShowDrive's DAW Recording Studio
   * whenever the host enables "Sync OBS Recording with DAW Capture".
   */
  public async notifyDawRecordingState(recording: boolean): Promise<void> {
    if (this.state.status !== 'connected' || !this.state.rules.syncRecordWithDaw) return;
    try {
      if (recording) {
        if (this.state.rules.recordingScene && this.state.rules.recordingScene !== this.state.currentProgramScene) {
          await this.setCurrentScene(this.state.rules.recordingScene);
        }
        if (!this.state.isRecording) {
          await this.request('StartRecord');
          this.updateState({
            isRecording: true,
            lastEventMessage: 'Auto-started OBS recording in sync with ShowDrive DAW capture',
          });
        }
      } else if (this.state.isRecording) {
        await this.request('StopRecord');
        this.updateState({
          isRecording: false,
          lastEventMessage: 'Auto-stopped OBS recording after ShowDrive DAW capture',
        });
      }
    } catch {
      // Non-fatal sync error
    }
  }
}

export const obsBridgeEngine = new ObsBridgeEngine();
