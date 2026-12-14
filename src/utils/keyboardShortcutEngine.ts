/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ShortcutCategory = 'playback' | 'sound_fx' | 'pitch_deck' | 'games_host';

export interface ShortcutModifiers {
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
}

export interface KeyboardShortcutRule {
  action: string;
  label: string;
  description: string;
  category: ShortcutCategory;
  key: string; // normalized key name (e.g., 'Space', '1', 'n', '[', ']')
  code?: string; // e.g. 'Space', 'KeyN', 'Digit1'
  displayKey: string; // e.g., 'Space', 'Shift + Space', '1', 'N', '[', ']'
  modifiers?: ShortcutModifiers;
  icon: string;
  soundFxName?: string;
  isEnabled: boolean;
}

export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutRule[] = [
  // 1. PLAYBACK & DECK CONTROLS
  {
    action: 'deck_a_play_pause',
    label: 'Karaoke (Deck A) Play / Pause',
    description: 'Toggle play/pause on active karaoke singer track',
    category: 'playback',
    key: ' ',
    code: 'Space',
    displayKey: 'Space',
    modifiers: {},
    icon: '▶️',
    isEnabled: true,
  },
  {
    action: 'deck_b_play_pause',
    label: 'Background Music (Deck B) Play / Pause',
    description: 'Toggle continuous filler & background music stream',
    category: 'playback',
    key: ' ',
    code: 'Space',
    displayKey: 'Shift + Space',
    modifiers: { shift: true },
    icon: '⏯️',
    isEnabled: true,
  },
  {
    action: 'next_singer_call',
    label: 'Call Next Singer in Queue',
    description: 'Advances cue list and calls upcoming patron to the stage',
    category: 'playback',
    key: 'n',
    code: 'KeyN',
    displayKey: 'N',
    modifiers: {},
    icon: '🎤',
    isEnabled: true,
  },
  {
    action: 'mic_talkover_duck',
    label: 'Toggle Mic Talkover / Auto-Duck',
    description: 'Quickly ducks background audio by 80% for DJ announcements',
    category: 'playback',
    key: 'm',
    code: 'KeyM',
    displayKey: 'M',
    modifiers: {},
    icon: '🎙️',
    isEnabled: true,
  },

  // 2. PITCH & CROSSFADER
  {
    action: 'key_shift_up',
    label: 'Key Shift Up (+1 Semitone)',
    description: 'Raises singer key/pitch by 1 semitone',
    category: 'pitch_deck',
    key: ']',
    code: 'BracketRight',
    displayKey: ']',
    modifiers: {},
    icon: '♯',
    isEnabled: true,
  },
  {
    action: 'key_shift_down',
    label: 'Key Shift Down (-1 Semitone)',
    description: 'Lowers singer key/pitch by 1 semitone',
    category: 'pitch_deck',
    key: '[',
    code: 'BracketLeft',
    displayKey: '[',
    modifiers: {},
    icon: '♭',
    isEnabled: true,
  },
  {
    action: 'key_shift_reset',
    label: 'Reset Key Shift to 0',
    description: 'Returns track to original studio concert pitch',
    category: 'pitch_deck',
    key: '0',
    code: 'Digit0',
    displayKey: '0',
    modifiers: {},
    icon: '♮',
    isEnabled: true,
  },
  {
    action: 'crossfader_center',
    label: 'Center Crossfader (50/50 Blend)',
    description: 'Snaps crossfader to center detent',
    category: 'pitch_deck',
    key: 'c',
    code: 'KeyC',
    displayKey: 'C',
    modifiers: {},
    icon: '🎚️',
    isEnabled: true,
  },
  {
    action: 'crossfader_deck_a',
    label: 'Solo Karaoke Deck A (Crossfader Left)',
    description: 'Snaps crossfader 100% to Deck A',
    category: 'pitch_deck',
    key: 'z',
    code: 'KeyZ',
    displayKey: 'Z',
    modifiers: {},
    icon: '◀️',
    isEnabled: true,
  },
  {
    action: 'crossfader_deck_b',
    label: 'Solo BGM Deck B (Crossfader Right)',
    description: 'Snaps crossfader 100% to Deck B',
    category: 'pitch_deck',
    key: 'x',
    code: 'KeyX',
    displayKey: 'X',
    modifiers: {},
    icon: '▶️',
    isEnabled: true,
  },

  // 3. LIVE DJ SOUND FX PADS (1-8)
  {
    action: 'pad_1_airhorn',
    label: 'Pad 1: DJ Reggaeton Air Horn',
    description: 'Classic explosive club drop',
    category: 'sound_fx',
    key: '1',
    code: 'Digit1',
    displayKey: '1',
    modifiers: {},
    icon: '🎺',
    soundFxName: 'airhorn',
    isEnabled: true,
  },
  {
    action: 'pad_2_scratch',
    label: 'Pad 2: Vinyl Rewind Scratch',
    description: 'Turntable vinyl spin-back effect',
    category: 'sound_fx',
    key: '2',
    code: 'Digit2',
    displayKey: '2',
    modifiers: {},
    icon: '💿',
    soundFxName: 'scratch',
    isEnabled: true,
  },
  {
    action: 'pad_3_cheer',
    label: 'Pad 3: Crowd Roar & Applause',
    description: 'Stadium cheering for singer applause',
    category: 'sound_fx',
    key: '3',
    code: 'Digit3',
    displayKey: '3',
    modifiers: {},
    icon: '👏',
    soundFxName: 'cheer',
    isEnabled: true,
  },
  {
    action: 'pad_4_buzzer',
    label: 'Pad 4: Game Show Wrong Buzzer',
    description: 'Humorous wrong answer buzz',
    category: 'sound_fx',
    key: '4',
    code: 'Digit4',
    displayKey: '4',
    modifiers: {},
    icon: '❌',
    soundFxName: 'buzzer',
    isEnabled: true,
  },
  {
    action: 'pad_5_ding',
    label: 'Pad 5: Trivia Point Ding',
    description: 'Crisp correct answer chime',
    category: 'sound_fx',
    key: '5',
    code: 'Digit5',
    displayKey: '5',
    modifiers: {},
    icon: '✨',
    soundFxName: 'ding',
    isEnabled: true,
  },
  {
    action: 'pad_6_drumroll',
    label: 'Pad 6: Suspense Drumroll',
    description: 'Dramatic snare drum suspense swell',
    category: 'sound_fx',
    key: '6',
    code: 'Digit6',
    displayKey: '6',
    modifiers: {},
    icon: '🥁',
    soundFxName: 'drumroll',
    isEnabled: true,
  },
  {
    action: 'pad_7_fanfare',
    label: 'Pad 7: Winner Fanfare Anthem',
    description: 'Triumphant brass fanfare victory anthem',
    category: 'sound_fx',
    key: '7',
    code: 'Digit7',
    displayKey: '7',
    modifiers: {},
    icon: '🏆',
    soundFxName: 'fanfare',
    isEnabled: true,
  },
  {
    action: 'pad_8_clock',
    label: 'Pad 8: Countdown Beat / Tick',
    description: 'Urgent ticking countdown timer sound',
    category: 'sound_fx',
    key: '8',
    code: 'Digit8',
    displayKey: '8',
    modifiers: {},
    icon: '⏱️',
    soundFxName: 'applause',
    isEnabled: true,
  },

  // 4. GAMES & SHOW AUTOMATION
  {
    action: 'start_trivia',
    label: 'Start Crowd Trivia Round',
    description: 'Launches next trivia battle on big screen & guest phones',
    category: 'games_host',
    key: 't',
    code: 'KeyT',
    displayKey: 'T',
    modifiers: {},
    icon: '🎯',
    isEnabled: true,
  },
  {
    action: 'spin_wheel',
    label: 'Spin Wheel of Destiny',
    description: 'Triggers prize wheel animation on stage screen',
    category: 'games_host',
    key: 'w',
    code: 'KeyW',
    displayKey: 'W',
    modifiers: {},
    icon: '🎡',
    isEnabled: true,
  },
  {
    action: 'toggle_autopilot',
    label: 'Toggle Autopilot Engine On / Off',
    description: 'Enables continuous non-stop venue music & automatic intervals',
    category: 'games_host',
    key: 'a',
    code: 'KeyA',
    displayKey: 'A',
    modifiers: {},
    icon: '🤖',
    isEnabled: true,
  },
  {
    action: 'open_shortcuts_modal',
    label: 'Open Keyboard Shortcuts Manager',
    description: 'Opens hotkey rebind modal and reference guide',
    category: 'games_host',
    key: '?',
    code: 'Slash',
    displayKey: '?',
    modifiers: { shift: true },
    icon: '⌨️',
    isEnabled: true,
  },
];

const STORAGE_KEY = 'crowdpilot_host_keyboard_shortcuts';
const HUD_ENABLED_KEY = 'crowdpilot_shortcut_hud_enabled';

class KeyboardShortcutManager {
  private shortcuts: KeyboardShortcutRule[] = [];
  private isHudEnabled: boolean = true;
  private isMasterEnabled: boolean = true;
  private listeners: Array<() => void> = [];

  constructor() {
    this.loadFromStorage();
  }

  public loadFromStorage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge saved with default to handle new actions gracefully
          const savedMap = new Map<string, KeyboardShortcutRule>();
          parsed.forEach((s) => savedMap.set(s.action, s));

          this.shortcuts = DEFAULT_KEYBOARD_SHORTCUTS.map((def) => {
            const savedItem = savedMap.get(def.action);
            return savedItem ? { ...def, ...savedItem } : def;
          });
        } else {
          this.shortcuts = [...DEFAULT_KEYBOARD_SHORTCUTS];
        }
      } else {
        this.shortcuts = [...DEFAULT_KEYBOARD_SHORTCUTS];
      }

      const hud = localStorage.getItem(HUD_ENABLED_KEY);
      this.isHudEnabled = hud !== null ? hud === 'true' : true;
    } catch {
      this.shortcuts = [...DEFAULT_KEYBOARD_SHORTCUTS];
    }
  }

  public getShortcuts(): KeyboardShortcutRule[] {
    return this.shortcuts;
  }

  public getShortcutsByCategory(category: ShortcutCategory): KeyboardShortcutRule[] {
    return this.shortcuts.filter((s) => s.category === category);
  }

  public getHudEnabled(): boolean {
    return this.isHudEnabled;
  }

  public setHudEnabled(enabled: boolean) {
    this.isHudEnabled = enabled;
    try {
      localStorage.setItem(HUD_ENABLED_KEY, String(enabled));
    } catch {}
    this.notify();
  }

  public getMasterEnabled(): boolean {
    return this.isMasterEnabled;
  }

  public setMasterEnabled(enabled: boolean) {
    this.isMasterEnabled = enabled;
    this.notify();
  }

  public rebind(action: string, newRule: Partial<KeyboardShortcutRule>): boolean {
    const idx = this.shortcuts.findIndex((s) => s.action === action);
    if (idx === -1) return false;

    // Check for collision with other actions
    if (newRule.displayKey) {
      this.shortcuts.forEach((s) => {
        if (s.action !== action && s.displayKey.toLowerCase() === newRule.displayKey?.toLowerCase()) {
          // Swap or clear conflicting binding
          s.displayKey = '';
          s.key = '';
          s.modifiers = {};
        }
      });
    }

    this.shortcuts[idx] = {
      ...this.shortcuts[idx],
      ...newRule,
    };

    this.saveToStorage();
    this.notify();
    return true;
  }

  public resetToDefaults() {
    this.shortcuts = [...DEFAULT_KEYBOARD_SHORTCUTS];
    this.saveToStorage();
    this.notify();
  }

  public saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.shortcuts));
    } catch {}
  }

  public exportJson(): string {
    return JSON.stringify(this.shortcuts, null, 2);
  }

  public importJson(jsonStr: string): boolean {
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed) && parsed.length > 0) {
        this.shortcuts = parsed;
        this.saveToStorage();
        this.notify();
        return true;
      }
    } catch {}
    return false;
  }

  public subscribe(cb: () => void) {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== cb);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  /**
   * Evaluates if a KeyboardEvent matches a registered shortcut rule
   */
  public matchEvent(e: KeyboardEvent): KeyboardShortcutRule | null {
    if (!this.isMasterEnabled) return null;

    // Do not trigger hotkeys if user is actively typing in a text field
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return null;
    }

    // Ignore pure modifier presses
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
      return null;
    }

    const eventKey = e.key.toLowerCase();
    const eventCode = e.code;
    const hasCtrl = e.ctrlKey || e.metaKey;
    const hasShift = e.shiftKey;
    const hasAlt = e.altKey;

    for (const rule of this.shortcuts) {
      if (!rule.isEnabled) continue;

      const ruleKey = (rule.key || '').toLowerCase();
      const ruleCode = rule.code;
      const ruleMods = rule.modifiers || {};

      const reqCtrl = !!ruleMods.ctrl;
      const reqShift = !!ruleMods.shift;
      const reqAlt = !!ruleMods.alt;

      if (hasCtrl !== reqCtrl) continue;
      if (hasShift !== reqShift) continue;
      if (hasAlt !== reqAlt) continue;

      // Match by code or key
      if (
        (ruleCode && ruleCode === eventCode) ||
        (ruleKey === ' ' && eventKey === ' ') ||
        ruleKey === eventKey
      ) {
        return rule;
      }
    }

    return null;
  }

  /**
   * Helper to format a live KeyboardEvent into clean key + display string
   */
  public parseEventToShortcut(e: KeyboardEvent): {
    key: string;
    code: string;
    displayKey: string;
    modifiers: ShortcutModifiers;
  } {
    const parts: string[] = [];
    const modifiers: ShortcutModifiers = {};

    if (e.ctrlKey) {
      parts.push('Ctrl');
      modifiers.ctrl = true;
    }
    if (e.metaKey) {
      parts.push('Cmd');
      modifiers.ctrl = true;
    }
    if (e.altKey) {
      parts.push('Alt');
      modifiers.alt = true;
    }
    if (e.shiftKey) {
      parts.push('Shift');
      modifiers.shift = true;
    }

    let keyName = e.key;
    if (e.code === 'Space' || keyName === ' ') {
      keyName = 'Space';
    } else if (keyName.length === 1) {
      keyName = keyName.toUpperCase();
    }

    parts.push(keyName);

    return {
      key: e.key,
      code: e.code,
      displayKey: parts.join(' + '),
      modifiers,
    };
  }
}

export const keyboardShortcutEngine = new KeyboardShortcutManager();
