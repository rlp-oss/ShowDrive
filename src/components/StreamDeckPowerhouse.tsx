/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Layers,
  Sparkles,
  Sliders,
  Volume2,
  Mic,
  MicOff,
  Flame,
  Trophy,
  Zap,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Music,
  Radio,
  Building2,
  Tag,
  Megaphone,
  Gamepad2,
  Tv,
  Film,
  Disc,
  Activity,
  Cpu,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  RoomState,
  User,
  StreamDeckPageId,
  StreamDeckKeyDefinition,
  SoundEffectTrigger,
  CustomFX,
} from '../types';
import { soundEngine, autopilotAudioEngine } from '../utils/audio';
import { midiControllerEngine } from '../utils/midiControllerEngine';

interface StreamDeckPowerhouseProps {
  roomState: RoomState;
  currentUser?: User | null;
  onTriggerSound: (sound: SoundEffectTrigger['name']) => void;
  onTriggerCustomFx?: (fx: CustomFX) => void;
  onSetMicTalkover: (active: boolean) => void;
  onPlayPauseKaraoke?: () => void;
  onSkipSong?: () => void;
  onCallNextSinger?: () => void;
  onStartWheel?: () => void;
  onSpinWheel?: () => void;
  onStartTrivia?: () => void;
  onStartBalloons?: () => void;
  onStartSpeedTrap?: () => void;
  onStartBingo?: () => void;
  onSetAnnouncement?: (text: string, category: 'specials' | 'karaoke' | 'trivia' | 'general') => void;
  onTriggerVirtualHostCue?: (cueType: string) => void;
  onOpenMidiModal?: () => void;
  onOpenMigration?: () => void;
  onOpenVenueManager?: () => void;
  onToggleWebcam?: () => void;
  onOpenWebcamTab?: () => void;
}

export const StreamDeckPowerhouse: React.FC<StreamDeckPowerhouseProps> = ({
  roomState,
  currentUser,
  onTriggerSound,
  onTriggerCustomFx,
  onSetMicTalkover,
  onPlayPauseKaraoke,
  onSkipSong,
  onCallNextSinger,
  onStartWheel,
  onSpinWheel,
  onStartTrivia,
  onStartBalloons,
  onStartSpeedTrap,
  onStartBingo,
  onSetAnnouncement,
  onTriggerVirtualHostCue,
  onOpenMidiModal,
  onOpenMigration,
  onOpenVenueManager,
  onToggleWebcam,
  onOpenWebcamTab,
}) => {
  const [activePage, setActivePage] = useState<StreamDeckPageId>('cues');
  const [activeKeyFeedback, setActiveKeyFeedback] = useState<string | null>(null);
  const [deckSize, setDeckSize] = useState<'15' | '32'>('15');
  const [lastMidiTrigger, setLastMidiTrigger] = useState<string | null>(null);
  const [isMidiConnected, setIsMidiConnected] = useState<boolean>(
    midiControllerEngine.getConnectedDevices().length > 0
  );

  const isDucked = roomState.autopilotConfig?.talkoverDuckingActive || false;
  const isKaraokePlaying = roomState.currentSong?.status === 'playing';
  const isCalling = roomState.currentSong?.status === 'calling_singer';
  const isWheelWaiting = roomState.wheelGameState?.status === 'waiting_for_spin';
  const isWheelSpinning = roomState.wheelGameState?.status === 'spinning';
  const isTriviaActive = roomState.triviaState?.status === 'round_active';

  // Listen to incoming Web MIDI actions and map to Stream Deck keys
  useEffect(() => {
    const unsubscribeAction = midiControllerEngine.onAction((action, value) => {
      setLastMidiTrigger(action);
      setTimeout(() => setLastMidiTrigger(null), 1200);

      switch (action) {
        case 'pad_1_airhorn':
          onTriggerSound('airhorn');
          triggerFeedback('sound_airhorn');
          break;
        case 'pad_2_scratch':
          onTriggerSound('scratch');
          triggerFeedback('sound_scratch');
          break;
        case 'pad_3_cheer':
          onTriggerSound('cheer');
          triggerFeedback('sound_cheer');
          break;
        case 'pad_4_buzzer':
          onTriggerSound('buzzer');
          triggerFeedback('sound_buzzer');
          break;
        case 'pad_5_ding':
          onTriggerSound('ding');
          triggerFeedback('sound_ding');
          break;
        case 'pad_6_drumroll':
          onTriggerSound('drumroll');
          triggerFeedback('sound_drumroll');
          break;
        case 'pad_7_fanfare':
          onTriggerSound('fanfare');
          triggerFeedback('sound_fanfare');
          break;
        case 'pad_8_clock':
          onTriggerSound('clock');
          triggerFeedback('sound_clock');
          break;
        case 'mic_talkover_duck':
          onSetMicTalkover(!isDucked);
          triggerFeedback('cue_mic_duck');
          break;
        case 'deck_b_play_pause':
          if (onPlayPauseKaraoke) onPlayPauseKaraoke();
          triggerFeedback('cue_play_pause');
          break;
        case 'next_singer_call':
          if (onCallNextSinger) onCallNextSinger();
          triggerFeedback('cue_next_singer');
          break;
        case 'spin_wheel':
          if (onSpinWheel) onSpinWheel();
          triggerFeedback('game_spin_wheel');
          break;
        case 'start_trivia':
          if (onStartTrivia) onStartTrivia();
          triggerFeedback('game_trivia');
          break;
        case 'virtual_host_announcement':
          if (onTriggerVirtualHostCue) onTriggerVirtualHostCue('ad_break');
          triggerFeedback('cue_host_intro');
          break;
      }
    });

    const checkInterval = setInterval(() => {
      setIsMidiConnected(midiControllerEngine.getConnectedDevices().length > 0);
    }, 2000);

    return () => {
      unsubscribeAction();
      clearInterval(checkInterval);
    };
  }, [
    isDucked,
    onTriggerSound,
    onSetMicTalkover,
    onPlayPauseKaraoke,
    onCallNextSinger,
    onSpinWheel,
    onStartTrivia,
    onTriggerVirtualHostCue,
  ]);

  // Keyboard Hotkey Listener (1-8 for soundpads, Space for play/pause, M for mic duck)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      switch (e.key) {
        case '1':
          onTriggerSound('airhorn');
          triggerFeedback('sound_airhorn');
          break;
        case '2':
          onTriggerSound('scratch');
          triggerFeedback('sound_scratch');
          break;
        case '3':
          onTriggerSound('cheer');
          triggerFeedback('sound_cheer');
          break;
        case '4':
          onTriggerSound('buzzer');
          triggerFeedback('sound_buzzer');
          break;
        case '5':
          onTriggerSound('ding');
          triggerFeedback('sound_ding');
          break;
        case '6':
          onTriggerSound('drumroll');
          triggerFeedback('sound_drumroll');
          break;
        case '7':
          onTriggerSound('fanfare');
          triggerFeedback('sound_fanfare');
          break;
        case '8':
          onTriggerSound('clock');
          triggerFeedback('sound_clock');
          break;
        case 'm':
        case 'M':
          onSetMicTalkover(!isDucked);
          triggerFeedback('cue_mic_duck');
          break;
        case ' ':
          e.preventDefault();
          if (onPlayPauseKaraoke) onPlayPauseKaraoke();
          triggerFeedback('cue_play_pause');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDucked, onTriggerSound, onSetMicTalkover, onPlayPauseKaraoke]);

  const triggerFeedback = (keyId: string) => {
    setActiveKeyFeedback(keyId);
    setTimeout(() => setActiveKeyFeedback(null), 400);
  };

  // ==========================================================================
  // STREAM DECK PAGES KEY DEFINITIONS (15 TACTILE MACRO KEYS PER PAGE)
  // ==========================================================================

  const PAGES_CONFIG: Record<StreamDeckPageId, { name: string; icon: string; keys: StreamDeckKeyDefinition[] }> = {
    cues: {
      name: 'Show Cues & Mic',
      icon: '🎛️',
      keys: [
        {
          id: 'cue_next_singer',
          page: 'cues',
          label: isCalling ? 'Calling Singer...' : 'Call Next Singer',
          subLabel: roomState.songQueue[0] ? roomState.songQueue[0].singerName : 'Queue Empty',
          icon: '🎤',
          color: isCalling
            ? 'from-amber-500 to-orange-600 ring-4 ring-amber-400 animate-pulse'
            : 'from-fuchsia-600 to-pink-600',
          badge: isCalling ? 'CALLING' : 'READY',
          hotkey: 'N',
          actionType: 'NEXT_SINGER',
        },
        {
          id: 'cue_play_pause',
          page: 'cues',
          label: isKaraokePlaying ? 'Pause Karaoke' : 'Start Karaoke',
          subLabel: roomState.currentSong ? roomState.currentSong.songTitle : 'Idle',
          icon: isKaraokePlaying ? '⏸️' : '▶️',
          color: isKaraokePlaying
            ? 'from-emerald-500 to-teal-600 ring-2 ring-emerald-400'
            : 'from-neutral-800 to-neutral-900',
          badge: isKaraokePlaying ? 'LIVE' : 'STANDBY',
          hotkey: 'Space',
          actionType: 'PLAY_PAUSE',
        },
        {
          id: 'cue_mic_duck',
          page: 'cues',
          label: isDucked ? 'MIC TALKOVER ON' : 'Talkover (Duck 80%)',
          subLabel: isDucked ? 'Sidechain Ducking Active' : 'Hold to Speak',
          icon: isDucked ? '🎙️' : '🎙️',
          color: isDucked
            ? 'from-red-600 to-rose-700 ring-4 ring-red-400 animate-pulse'
            : 'from-amber-600 to-yellow-600',
          badge: isDucked ? 'DUCKED -80%' : 'AUTO',
          hotkey: 'M',
          actionType: 'MIC_DUCK',
        },
        {
          id: 'cue_skip_song',
          page: 'cues',
          label: 'Skip Song',
          subLabel: 'Advance Rotation',
          icon: '⏭️',
          color: 'from-neutral-800 to-neutral-900 hover:from-rose-900',
          actionType: 'SKIP_SONG',
        },
        {
          id: 'cue_bg_toggle',
          page: 'cues',
          label: 'Background Audio',
          subLabel: roomState.autopilotConfig?.backgroundMusicPlaying ? 'Deck A Active' : 'Muted',
          icon: '📻',
          color: roomState.autopilotConfig?.backgroundMusicPlaying
            ? 'from-cyan-600 to-blue-700'
            : 'from-neutral-800 to-neutral-900 opacity-60',
          badge: 'DECK A',
          actionType: 'PLAY_PAUSE',
        },
        {
          id: 'cue_key_up',
          page: 'cues',
          label: 'Pitch Key +1',
          subLabel: `Key ${roomState.currentSong?.keyShift !== undefined ? (roomState.currentSong.keyShift > 0 ? `+${roomState.currentSong.keyShift}` : roomState.currentSong.keyShift) : '0'}`,
          icon: '🎹',
          color: 'from-violet-700 to-indigo-800',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'cue_key_down',
          page: 'cues',
          label: 'Pitch Key -1',
          subLabel: 'Lower Semitone',
          icon: '🎹',
          color: 'from-indigo-800 to-slate-800',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'cue_host_intro',
          page: 'cues',
          label: 'Virtual MC Intro',
          subLabel: 'Hype Stage Entrance',
          icon: '🗣️',
          color: 'from-purple-600 to-fuchsia-700',
          actionType: 'VIRTUAL_HOST_CUE',
          payload: { cueType: 'singer_call' },
        },
        {
          id: 'cue_host_outro',
          page: 'cues',
          label: 'Virtual MC Outro',
          subLabel: 'Song Cheer Applause',
          icon: '👏',
          color: 'from-pink-600 to-rose-700',
          actionType: 'VIRTUAL_HOST_CUE',
          payload: { cueType: 'song_outro' },
        },
        {
          id: 'cue_emergency_loop',
          page: 'cues',
          label: 'Emergency Filler',
          subLabel: 'Instant Lounge Loop',
          icon: '🚨',
          color: 'from-amber-600 to-orange-700',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'cue_flash_ticker',
          page: 'cues',
          label: 'Flash Stage Ticker',
          subLabel: 'Show Announcement',
          icon: '📢',
          color: 'from-amber-500 to-yellow-600',
          actionType: 'ANNOUNCEMENT',
        },
        {
          id: 'cue_open_midi',
          page: 'cues',
          label: 'MIDI Controller',
          subLabel: isMidiConnected ? 'Hardware Locked' : 'Connect USB Rig',
          icon: '🎚️',
          color: isMidiConnected
            ? 'from-emerald-600 to-teal-700 ring-2 ring-emerald-400'
            : 'from-cyan-700 to-blue-800',
          badge: isMidiConnected ? 'ONLINE' : 'SETUP',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'midi_bridge' },
        },
        {
          id: 'cue_migration_link',
          page: 'cues',
          label: 'Singer Migration',
          subLabel: 'CompuHost / KaraFun',
          icon: '🔄',
          color: 'from-blue-600 to-cyan-700',
          actionType: 'PAGE_SWITCH',
          payload: { openMigration: true },
        },
        {
          id: 'cue_soundboard_nav',
          page: 'cues',
          label: 'Soundboard Drops',
          subLabel: 'Go to Bank 2',
          icon: '🥁',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'soundboard' },
        },
        {
          id: 'cue_games_nav',
          page: 'cues',
          label: 'Game Shows Bank',
          subLabel: 'Go to Bank 3',
          icon: '🎯',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'games' },
        },
      ],
    },
    soundboard: {
      name: 'Soundboard & Drops',
      icon: '🥁',
      keys: [
        {
          id: 'sound_airhorn',
          page: 'soundboard',
          label: 'Air Horn Drop',
          subLabel: 'DJ Reggaeton Blast',
          icon: '🎺',
          color: 'from-amber-500 via-orange-600 to-red-600',
          badge: 'HOTKEY: 1',
          hotkey: '1',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'airhorn' },
        },
        {
          id: 'sound_scratch',
          page: 'soundboard',
          label: 'Vinyl Scratch',
          subLabel: 'DJ Rewind Needle',
          icon: '💿',
          color: 'from-fuchsia-600 to-pink-600',
          badge: 'HOTKEY: 2',
          hotkey: '2',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'scratch' },
        },
        {
          id: 'sound_cheer',
          page: 'soundboard',
          label: 'Crowd Roar',
          subLabel: 'Full Venue Applause',
          icon: '👏',
          color: 'from-emerald-500 to-teal-600',
          badge: 'HOTKEY: 3',
          hotkey: '3',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'cheer' },
        },
        {
          id: 'sound_buzzer',
          page: 'soundboard',
          label: 'Wrong Buzzer',
          subLabel: 'Game Show Fail',
          icon: '❌',
          color: 'from-red-600 to-rose-700',
          badge: 'HOTKEY: 4',
          hotkey: '4',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'buzzer' },
        },
        {
          id: 'sound_ding',
          page: 'soundboard',
          label: 'Correct Ding',
          subLabel: 'Trivia Bell / Star',
          icon: '✨',
          color: 'from-cyan-500 to-blue-600',
          badge: 'HOTKEY: 5',
          hotkey: '5',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'ding' },
        },
        {
          id: 'sound_drumroll',
          page: 'soundboard',
          label: 'Drumroll',
          subLabel: 'Suspense Climax',
          icon: '🥁',
          color: 'from-purple-600 to-indigo-700',
          badge: 'HOTKEY: 6',
          hotkey: '6',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'drumroll' },
        },
        {
          id: 'sound_fanfare',
          page: 'soundboard',
          label: 'Winner Fanfare',
          subLabel: 'Brass Victory Anthem',
          icon: '🏆',
          color: 'from-yellow-400 to-amber-600',
          badge: 'HOTKEY: 7',
          hotkey: '7',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'fanfare' },
        },
        {
          id: 'sound_clock',
          page: 'soundboard',
          label: 'Urgent Clock',
          subLabel: 'Speed Countdown Tick',
          icon: '⏱️',
          color: 'from-violet-600 to-purple-800',
          badge: 'HOTKEY: 8',
          hotkey: '8',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'clock' },
        },
        {
          id: 'sound_lyria_sub',
          page: 'soundboard',
          label: 'Lyria AI Sub-Bass',
          subLabel: 'Generated Boom Stinger',
          icon: '⚡',
          color: 'from-rose-600 to-purple-700',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'airhorn' },
        },
        {
          id: 'sound_lyria_laser',
          page: 'soundboard',
          label: 'Lyria Laser Sweep',
          subLabel: 'Synthwave Zap Drop',
          icon: '🚀',
          color: 'from-cyan-500 to-fuchsia-600',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'scratch' },
        },
        {
          id: 'sound_stinger_rock',
          page: 'soundboard',
          label: 'Power Rock Riff',
          subLabel: 'Guitar Solo Intro',
          icon: '🎸',
          color: 'from-amber-600 to-red-700',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'fanfare' },
        },
        {
          id: 'sound_stinger_smooth',
          page: 'soundboard',
          label: 'Smooth Sax Stinger',
          subLabel: 'Lounge Vibe Hook',
          icon: '🎷',
          color: 'from-indigo-600 to-blue-700',
          actionType: 'TRIGGER_SOUND',
          payload: { sound: 'ding' },
        },
        {
          id: 'sound_cues_nav',
          page: 'soundboard',
          label: 'Back to Cues',
          subLabel: 'Bank 1',
          icon: '🎛️',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'cues' },
        },
        {
          id: 'sound_games_nav',
          page: 'soundboard',
          label: 'Game Shows',
          subLabel: 'Bank 3',
          icon: '🎯',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'games' },
        },
        {
          id: 'sound_visual_nav',
          page: 'soundboard',
          label: 'Visual FX',
          subLabel: 'Bank 4',
          icon: '🎬',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'visual_fx' },
        },
      ],
    },
    games: {
      name: 'Game Shows & Arena',
      icon: '🎯',
      keys: [
        {
          id: 'game_spin_wheel',
          page: 'games',
          label: isWheelSpinning ? 'SPINNING...' : isWheelWaiting ? 'SPIN THE WHEEL!' : 'Start Fortune Wheel',
          subLabel: roomState.wheelGameState?.currentPrize?.name || 'Drink Ticket',
          icon: '🎡',
          color: isWheelWaiting
            ? 'from-amber-400 via-orange-500 to-yellow-300 text-black font-black ring-4 ring-amber-400 animate-bounce'
            : 'from-amber-500 to-orange-600',
          badge: isWheelWaiting ? 'HOTKEY: W' : 'WHEEL',
          hotkey: 'W',
          actionType: 'SPIN_WHEEL',
        },
        {
          id: 'game_trivia',
          page: 'games',
          label: isTriviaActive ? 'Trivia Question Live' : 'Launch Speed Trivia',
          subLabel: isTriviaActive ? 'Timer Running' : 'Music & Eras Battle',
          icon: '⚡',
          color: isTriviaActive
            ? 'from-cyan-500 to-blue-600 ring-4 ring-cyan-400 animate-pulse'
            : 'from-indigo-600 to-blue-700',
          badge: isTriviaActive ? 'ACTIVE' : 'TRIVIA',
          hotkey: 'T',
          actionType: 'START_TRIVIA',
        },
        {
          id: 'game_balloons',
          page: 'games',
          label: '12 Virtual Balloons',
          subLabel: 'Barter & Trade Game',
          icon: '🎈',
          color: 'from-pink-600 via-rose-500 to-amber-500',
          badge: 'NEW GAME',
          actionType: 'START_BALLOONS',
        },
        {
          id: 'game_speed_trap',
          page: 'games',
          label: 'Speed Trap',
          subLabel: 'Fast Decaying Points',
          icon: '🏎️',
          color: 'from-amber-500 via-red-500 to-yellow-400 text-black font-black',
          badge: '5,000 PTS',
          actionType: 'START_SPEED_TRAP',
        },
        {
          id: 'game_music_bingo',
          page: 'games',
          label: 'Singer Bingo Jackpot',
          subLabel: 'Genre Card Rounds',
          icon: '🎶',
          color: 'from-purple-600 to-pink-600',
          badge: '1,000 PTS',
          actionType: 'START_BINGO',
        },
        {
          id: 'game_vocal_contest',
          page: 'games',
          label: 'Vocal Championship',
          subLabel: '5 Judges & Crowd Vote',
          icon: '🏆',
          color: 'from-rose-600 to-fuchsia-700',
          badge: '$200 CASH',
          actionType: 'START_BALLOONS',
        },
        {
          id: 'game_wheel_grand_finale',
          page: 'games',
          label: 'Grand Finale Spin',
          subLabel: '$100 Cash & Champagne',
          icon: '👑',
          color: 'from-amber-400 via-rose-500 to-yellow-300 text-black font-black',
          badge: 'TOP PRIZE',
          actionType: 'SPIN_WHEEL',
        },
        {
          id: 'game_award_points',
          page: 'games',
          label: 'Award 500 Points',
          subLabel: 'Monthly Top-Up Perk',
          icon: '🪙',
          color: 'from-emerald-600 to-teal-700',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'game_cues_nav',
          page: 'games',
          label: 'Show Cues',
          subLabel: 'Bank 1',
          icon: '🎛️',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'cues' },
        },
        {
          id: 'game_sound_nav',
          page: 'games',
          label: 'Soundboard',
          subLabel: 'Bank 2',
          icon: '🥁',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'soundboard' },
        },
        {
          id: 'game_specials_nav',
          page: 'games',
          label: 'Venue Deals',
          subLabel: 'Bank 5',
          icon: '🍹',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'specials' },
        },
      ],
    },
    visual_fx: {
      name: 'Visual Overlays & Screen FX',
      icon: '🎬',
      keys: [
        {
          id: 'vfx_confetti',
          page: 'visual_fx',
          label: 'Confetti Cannon',
          subLabel: 'Stage Shower Drops',
          icon: '🎉',
          color: 'from-amber-500 via-pink-500 to-purple-600',
          badge: 'BURST',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Confetti Cannon', icon: '🎉', triggerSound: 'fanfare' },
        },
        {
          id: 'vfx_laser',
          page: 'visual_fx',
          label: 'Laser Neon Burst',
          subLabel: 'Electric Green Beam',
          icon: '⚡',
          color: 'from-emerald-500 to-cyan-600',
          badge: 'BEAMS',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Laser Neon Burst', icon: '⚡', triggerSound: 'airhorn' },
        },
        {
          id: 'vfx_disco',
          page: 'visual_fx',
          label: 'Disco Dance Floor',
          subLabel: 'Multicolor Strobe',
          icon: '🌈',
          color: 'from-fuchsia-600 to-indigo-600',
          badge: 'STROBE',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Disco Strobe', icon: '🌈', triggerSound: 'scratch' },
        },
        {
          id: 'vfx_smoke',
          page: 'visual_fx',
          label: 'Stage Fog Machine',
          subLabel: 'Heavy Sub Bass Fog',
          icon: '💨',
          color: 'from-slate-600 to-neutral-700',
          badge: 'FOG',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Fog Machine', icon: '💨', triggerSound: 'clock' },
        },
        {
          id: 'vfx_spotlight',
          page: 'visual_fx',
          label: 'Gold VIP Spotlight',
          subLabel: 'Headliner Focus',
          icon: '👑',
          color: 'from-yellow-400 to-amber-600 text-black',
          badge: 'VIP',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Gold Spotlight', icon: '👑', triggerSound: 'ding' },
        },
        {
          id: 'vfx_red_alert',
          page: 'visual_fx',
          label: 'Red Alert Stage Siren',
          subLabel: 'Emergency Attention',
          icon: '🚨',
          color: 'from-red-600 to-rose-700',
          badge: 'SIREN',
          actionType: 'TRIGGER_FX',
          payload: { name: 'Red Alert Siren', icon: '🚨', triggerSound: 'buzzer' },
        },
        {
          id: 'vfx_clear',
          page: 'visual_fx',
          label: 'Clear Screen VFX',
          subLabel: 'Dismiss All Layers',
          icon: '🧹',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'vfx_toggle_cam',
          page: 'visual_fx',
          label: roomState.hostWebcamConfig?.enabled ? 'Stage Cam ON' : 'Stage Cam OFF',
          subLabel: roomState.hostWebcamConfig?.sourceType === 'obs_virtual_cam'
            ? 'OBS Active'
            : roomState.hostWebcamConfig?.sourceType === 'url_stream'
            ? 'URL Feed'
            : 'USB Camera',
          icon: '📹',
          color: roomState.hostWebcamConfig?.enabled
            ? 'from-rose-600 via-pink-600 to-amber-500 ring-2 ring-rose-400'
            : 'from-neutral-800 to-neutral-900 text-neutral-400',
          badge: roomState.hostWebcamConfig?.enabled ? 'LIVE' : 'MUTED',
          actionType: 'TOGGLE_WEBCAM',
        },
        {
          id: 'vfx_cam_config',
          page: 'visual_fx',
          label: 'Cam / OBS Setup',
          subLabel: 'Switch Angle / URL',
          icon: '⚙️',
          color: 'from-cyan-700 to-blue-800',
          badge: 'STUDIO',
          actionType: 'OPEN_WEBCAM',
        },
        {
          id: 'vfx_cues_nav',
          page: 'visual_fx',
          label: 'Show Cues',
          subLabel: 'Bank 1',
          icon: '🎛️',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'cues' },
        },
      ],
    },
    specials: {
      name: 'Promotions & Venue Specials',
      icon: '🍹',
      keys: [
        {
          id: 'spec_happy_hour',
          page: 'specials',
          label: '2-for-1 Drafts & Drinks',
          subLabel: 'Broadcast to Stage Ticker',
          icon: '🍹',
          color: 'from-amber-500 to-orange-600',
          badge: 'TICKER',
          actionType: 'ANNOUNCEMENT',
          payload: { text: '🍹 Happy Hour: 2-for-1 draft beers & signature house cocktails at the main bar until 10 PM!', category: 'specials' },
        },
        {
          id: 'spec_tacos',
          page: 'specials',
          label: '$3 Performer Tacos',
          subLabel: 'Show Ready Badge Perk',
          icon: '🌮',
          color: 'from-orange-600 to-red-600',
          badge: 'FOOD',
          actionType: 'ANNOUNCEMENT',
          payload: { text: '🌮 Performer Perk: Show your mobile ready badge to bartender for $3 loaded street tacos tonight!', category: 'specials' },
        },
        {
          id: 'spec_champagne',
          page: 'specials',
          label: 'VIP Table Champagne',
          subLabel: 'High Roller Alert',
          icon: '🍾',
          color: 'from-yellow-400 to-amber-600 text-black',
          badge: 'VIP',
          actionType: 'ANNOUNCEMENT',
          payload: { text: '🍾 VIP Table Special: Reserve a stage booth for complimentary champagne bucket & priority queue pass!', category: 'specials' },
        },
        {
          id: 'spec_report',
          page: 'specials',
          label: 'Night Promotions Report',
          subLabel: 'Download Business CSV',
          icon: '📥',
          color: 'from-emerald-600 to-teal-700',
          badge: 'EXPORT',
          actionType: 'PAGE_SWITCH',
          payload: { openVenues: true },
        },
        {
          id: 'spec_cues_nav',
          page: 'specials',
          label: 'Show Cues',
          subLabel: 'Bank 1',
          icon: '🎛️',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'cues' },
        },
      ],
    },
    midi_bridge: {
      name: 'Hardware MIDI Bridge',
      icon: '🎚️',
      keys: [
        {
          id: 'mb_status',
          page: 'midi_bridge',
          label: isMidiConnected ? 'MIDI Rig Connected' : 'No MIDI Detected',
          subLabel: isMidiConnected ? 'Pioneer / Numark / Generic' : 'Plug in USB Controller',
          icon: '🟢',
          color: isMidiConnected ? 'from-emerald-600 to-teal-700' : 'from-neutral-800 to-neutral-900',
          badge: 'STATUS',
          actionType: 'PAGE_SWITCH',
          payload: { openMidiModal: true },
        },
        {
          id: 'mb_open_modal',
          page: 'midi_bridge',
          label: 'Open Full MIDI Hub',
          subLabel: 'Presets & Learn Mode',
          icon: '⚙️',
          color: 'from-cyan-600 to-blue-700',
          actionType: 'PAGE_SWITCH',
          payload: { openMidiModal: true },
        },
        {
          id: 'mb_rescan',
          page: 'midi_bridge',
          label: 'Rescan USB Ports',
          subLabel: 'Refresh MIDI Access',
          icon: '🔄',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'TRIGGER_SOUND',
        },
        {
          id: 'mb_cues_nav',
          page: 'midi_bridge',
          label: 'Show Cues',
          subLabel: 'Bank 1',
          icon: '🎛️',
          color: 'from-neutral-800 to-neutral-900',
          actionType: 'PAGE_SWITCH',
          payload: { page: 'cues' },
        },
      ],
    },
  };

  const handleKeyClick = (keyDef: StreamDeckKeyDefinition) => {
    triggerFeedback(keyDef.id);

    switch (keyDef.actionType) {
      case 'TRIGGER_SOUND':
        if (keyDef.payload?.sound) {
          onTriggerSound(keyDef.payload.sound);
        } else {
          soundEngine.play('ding');
        }
        break;

      case 'TRIGGER_FX':
        if (onTriggerCustomFx && keyDef.payload) {
          onTriggerCustomFx({
            id: 'fx_' + Date.now(),
            name: keyDef.payload.name || keyDef.label,
            type: 'audio',
            mediaUrl: keyDef.payload.mediaUrl || '',
            format: 'mp3',
            durationSec: 3,
            icon: keyDef.payload.icon || '✨',
            addedBy: 'stream_deck',
            timestamp: Date.now(),
          });
        }
        break;

      case 'MIC_DUCK':
        onSetMicTalkover(!isDucked);
        break;

      case 'PLAY_PAUSE':
        if (onPlayPauseKaraoke) onPlayPauseKaraoke();
        break;

      case 'NEXT_SINGER':
        if (onCallNextSinger) onCallNextSinger();
        break;

      case 'SKIP_SONG':
        if (onSkipSong) onSkipSong();
        break;

      case 'SPIN_WHEEL':
        if (onSpinWheel) onSpinWheel();
        else if (onStartWheel) onStartWheel();
        break;

      case 'START_TRIVIA':
        if (onStartTrivia) onStartTrivia();
        break;

      case 'START_BALLOONS':
        if (onStartBalloons) onStartBalloons();
        break;

      case 'START_SPEED_TRAP':
        if (onStartSpeedTrap) onStartSpeedTrap();
        break;

      case 'START_BINGO':
        if (onStartBingo) onStartBingo();
        break;

      case 'ANNOUNCEMENT':
        if (onSetAnnouncement && keyDef.payload?.text) {
          onSetAnnouncement(keyDef.payload.text, keyDef.payload.category || 'specials');
        }
        break;

      case 'VIRTUAL_HOST_CUE':
        if (onTriggerVirtualHostCue && keyDef.payload?.cueType) {
          onTriggerVirtualHostCue(keyDef.payload.cueType);
        }
        break;

      case 'TOGGLE_WEBCAM':
        if (onToggleWebcam) onToggleWebcam();
        soundEngine.play('ding');
        break;

      case 'OPEN_WEBCAM':
        if (onOpenWebcamTab) onOpenWebcamTab();
        break;

      case 'PAGE_SWITCH':
        if (keyDef.payload?.openMidiModal && onOpenMidiModal) {
          onOpenMidiModal();
        } else if (keyDef.payload?.openMigration && onOpenMigration) {
          onOpenMigration();
        } else if (keyDef.payload?.openVenues && onOpenVenueManager) {
          onOpenVenueManager();
        } else if (keyDef.payload?.page) {
          setActivePage(keyDef.payload.page);
        }
        break;
    }
  };

  const currentPageData = PAGES_CONFIG[activePage] || PAGES_CONFIG.cues;
  const currentKeys = currentPageData.keys;

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
      {/* STREAM DECK POWERHOUSE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-rose-600 via-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-600/30">
            <Tv className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-white font-display">
                SHOWDRIVE MACRO PAD (15-KEY)
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-purple-600 text-white text-[10px] font-bold uppercase tracking-wider">
                15/32 LCD MACROS
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Live tactile macro keys for show flow, sound drops, visual overlays, game shows &amp; Web MIDI hardware
            </p>
          </div>
        </div>

        {/* Real-time Hardware Indicators & MIDI Status */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          {onOpenMidiModal && (
            <button
              onClick={onOpenMidiModal}
              className={`py-1.5 px-3 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                isMidiConnected
                  ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300 shadow-md shadow-emerald-500/20'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{isMidiConnected ? 'DJ Controller Synced' : 'Connect MIDI Rig'}</span>
            </button>
          )}

          {lastMidiTrigger && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-bold animate-pulse">
              MIDI: {lastMidiTrigger}
            </span>
          )}
        </div>
      </div>

      {/* STREAM DECK BANK SELECTOR TABS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs border-b border-neutral-800/80">
        {(Object.keys(PAGES_CONFIG) as StreamDeckPageId[]).map((pid) => {
          const page = PAGES_CONFIG[pid];
          const isSelected = activePage === pid;
          return (
            <button
              key={pid}
              onClick={() => setActivePage(pid)}
              className={`py-1.5 px-3.5 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-r from-rose-600 to-purple-600 text-white shadow-md shadow-purple-600/20'
                  : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
              }`}
            >
              <span>{page.icon}</span>
              <span>{page.name}</span>
            </button>
          );
        })}
      </div>

      {/* TACTILE 15-KEY STREAM DECK LCD GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {currentKeys.map((keyDef) => {
          const isFeedbackActive = activeKeyFeedback === keyDef.id;
          return (
            <button
              key={keyDef.id}
              onClick={() => handleKeyClick(keyDef)}
              className={`p-3.5 rounded-2xl bg-gradient-to-br ${keyDef.color} text-white text-left transition transform active:scale-95 cursor-pointer shadow-lg relative overflow-hidden group flex flex-col justify-between min-h-[110px] ${
                isFeedbackActive ? 'scale-95 brightness-150 ring-4 ring-white' : ''
              }`}
            >
              {/* Top Key Header: Icon & Badge */}
              <div className="flex items-center justify-between">
                <span className="text-2xl group-hover:scale-110 transition-transform duration-200">
                  {keyDef.icon}
                </span>
                {keyDef.badge && (
                  <span className="px-1.5 py-0.5 rounded bg-black/50 text-[9px] font-mono font-black uppercase tracking-wider backdrop-blur-sm border border-white/20">
                    {keyDef.badge}
                  </span>
                )}
              </div>

              {/* Bottom Key Info: Label & SubLabel */}
              <div>
                <h4 className="text-xs font-black tracking-tight leading-snug drop-shadow-sm">
                  {keyDef.label}
                </h4>
                {keyDef.subLabel && (
                  <p className="text-[10px] text-white/80 font-medium truncate mt-0.5">
                    {keyDef.subLabel}
                  </p>
                )}
              </div>

              {/* Hotkey Indicator Corner */}
              {keyDef.hotkey && (
                <span className="absolute bottom-1 right-2 text-[8px] font-mono text-white/50 group-hover:text-white font-bold">
                  [{keyDef.hotkey}]
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* FOOTER HELPER BAR */}
      <div className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-400">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 font-bold text-neutral-300">
            <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Hotkeys:
          </span>
          <span className="font-mono text-[11px] text-neutral-400">
            <kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-200">1-8</kbd> Sound FX •{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-200">Space</kbd> Play/Pause •{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-200">M</kbd> Mic Ducking
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onOpenMidiModal && (
            <button
              onClick={onOpenMidiModal}
              className="text-cyan-400 hover:text-cyan-300 font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <span>Setup Physical DJ Controller &rarr;</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
