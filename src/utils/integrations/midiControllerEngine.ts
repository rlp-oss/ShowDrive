/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MidiControllerPreset,
  MidiControllerPresetId,
  MidiMappingRule,
  MidiControlAction,
  ConnectedMidiDevice,
} from '../../types';
import { readMigratedStorageItem } from '../core/brandMigration';

// ============================================================================
// HARDWARE DJ CONTROLLER PRESETS (PIONEER, NUMARK, HERCULES, DENON, AKAI)
// ============================================================================

export const MIDI_CONTROLLER_PRESETS: Record<MidiControllerPresetId, MidiControllerPreset> = {
  pioneer_ddj_flx4: {
    id: 'pioneer_ddj_flx4',
    name: 'Pioneer DJ DDJ-FLX4 / DDJ-400',
    brand: 'Pioneer DJ',
    imageIcon: '🎛️',
    description: 'Industry standard 2-channel club controller with Smart Fader, 8 Hot Cue/Sampler pads, and dedicated mic controls.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 31, isContinuous: true, description: 'Fades between Background Music and Active Karaoke' },
      { action: 'deck_a_play_pause', name: 'Deck A Play / Pause', category: 'deck', statusByte: 144, data1: 11, isContinuous: false, description: 'Toggle Deck A Background Audio' },
      { action: 'deck_b_play_pause', name: 'Deck B Play / Pause (Karaoke)', category: 'deck', statusByte: 145, data1: 11, isContinuous: false, description: 'Start / Pause Active Karaoke Track' },
      { action: 'deck_a_volume', name: 'Deck A Channel Fader', category: 'audio', statusByte: 176, data1: 19, isContinuous: true, description: 'Deck A Volume Level' },
      { action: 'deck_b_volume', name: 'Deck B Channel Fader', category: 'audio', statusByte: 177, data1: 19, isContinuous: true, description: 'Deck B Karaoke Volume Level' },
      { action: 'master_volume', name: 'Master Level Knob', category: 'audio', statusByte: 176, data1: 2, isContinuous: true, description: 'Master Output Volume' },
      { action: 'mic_talkover_duck', name: 'Mic Talkover / Ducking Button', category: 'audio', statusByte: 144, data1: 64, isContinuous: false, description: 'Instant 80% Music Ducking for Host Microphone' },
      { action: 'cue_deck_a', name: 'Cue Deck A', category: 'deck', statusByte: 144, data1: 12, isContinuous: false, description: 'Preview or Return Deck A to start' },
      { action: 'cue_deck_b', name: 'Cue Deck B', category: 'deck', statusByte: 145, data1: 12, isContinuous: false, description: 'Preview or Return Deck B to start' },
      { action: 'pad_1_airhorn', name: 'Performance Pad 1 (Air Horn)', category: 'pads', statusByte: 151, data1: 0, isContinuous: false, description: 'DJ Air Horn Drop' },
      { action: 'pad_2_scratch', name: 'Performance Pad 2 (Scratch)', category: 'pads', statusByte: 151, data1: 1, isContinuous: false, description: 'Vinyl Scratch Drop' },
      { action: 'pad_3_cheer', name: 'Performance Pad 3 (Crowd Cheer)', category: 'pads', statusByte: 151, data1: 2, isContinuous: false, description: 'Applause Swell' },
      { action: 'pad_4_buzzer', name: 'Performance Pad 4 (Buzzer)', category: 'pads', statusByte: 151, data1: 3, isContinuous: false, description: 'Game Buzzer' },
      { action: 'pad_5_ding', name: 'Performance Pad 5 (Ding)', category: 'pads', statusByte: 151, data1: 4, isContinuous: false, description: 'Correct Answer Bell' },
      { action: 'pad_6_drumroll', name: 'Performance Pad 6 (Drumroll)', category: 'pads', statusByte: 151, data1: 5, isContinuous: false, description: 'Suspense Drumroll' },
      { action: 'pad_7_fanfare', name: 'Performance Pad 7 (Fanfare)', category: 'pads', statusByte: 151, data1: 6, isContinuous: false, description: 'Winner Fanfare' },
      { action: 'pad_8_clock', name: 'Performance Pad 8 (Urgent Clock)', category: 'pads', statusByte: 151, data1: 7, isContinuous: false, description: 'Countdown Beat' },
      { action: 'next_singer_call', name: 'Next Singer Ready Check', category: 'karaoke', statusByte: 144, data1: 70, isContinuous: false, description: 'Call Next Performer to the Mic' },
      { action: 'key_shift_up', name: 'Key Shift +1 Semitone', category: 'karaoke', statusByte: 144, data1: 48, isContinuous: false, description: 'Raise Active Singer Pitch by +1' },
      { action: 'key_shift_down', name: 'Key Shift -1 Semitone', category: 'karaoke', statusByte: 144, data1: 49, isContinuous: false, description: 'Lower Active Singer Pitch by -1' },
      { action: 'key_shift_reset', name: 'Key Shift Reset (Original Pitch)', category: 'karaoke', statusByte: 144, data1: 50, isContinuous: false, description: 'Reset Pitch to Original Key' },
      { action: 'spin_wheel', name: 'Spin Fortune Wheel', category: 'games', statusByte: 144, data1: 36, isContinuous: false, description: 'Trigger Live Fortune Wheel Spin' },
      { action: 'start_trivia', name: 'Start Trivia Question', category: 'games', statusByte: 144, data1: 37, isContinuous: false, description: 'Launch Next Crowd Trivia Round' },
      { action: 'virtual_host_announcement', name: 'Virtual MC Push-to-Talk', category: 'audio', statusByte: 144, data1: 65, isContinuous: false, description: 'Trigger AI Hype MC Crowd Announcement' },
      { action: 'deck_a_eq_high', name: 'Deck A EQ High Knob', category: 'audio', statusByte: 176, data1: 7, isContinuous: true, description: 'Deck A High EQ (-12dB to +12dB)' },
      { action: 'deck_a_eq_mid', name: 'Deck A EQ Mid Knob', category: 'audio', statusByte: 176, data1: 11, isContinuous: true, description: 'Deck A Mid EQ (-12dB to +12dB)' },
      { action: 'deck_a_eq_low', name: 'Deck A EQ Low Knob', category: 'audio', statusByte: 176, data1: 15, isContinuous: true, description: 'Deck A Low EQ (-12dB to +12dB)' },
      { action: 'deck_b_eq_high', name: 'Deck B EQ High Knob', category: 'audio', statusByte: 177, data1: 7, isContinuous: true, description: 'Deck B High EQ (-12dB to +12dB)' },
      { action: 'deck_b_eq_mid', name: 'Deck B EQ Mid Knob', category: 'audio', statusByte: 177, data1: 11, isContinuous: true, description: 'Deck B Mid EQ (-12dB to +12dB)' },
      { action: 'deck_b_eq_low', name: 'Deck B EQ Low Knob', category: 'audio', statusByte: 177, data1: 15, isContinuous: true, description: 'Deck B Low EQ (-12dB to +12dB)' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ Mode', category: 'deck', statusByte: 144, data1: 71, isContinuous: false, description: 'Smoothly fade out Karaoke and resume DJ playlist from saved cue' },
      { action: 'vdj_toggle', name: 'Toggle VDJ Official Video Preview', category: 'deck', statusByte: 144, data1: 72, isContinuous: false, description: 'Open or close the Official Release Music Video VDJ monitor' },
    ],
  },
  pioneer_ddj_400: {
    id: 'pioneer_ddj_400',
    name: 'Pioneer DJ DDJ-400 / DDJ-200',
    brand: 'Pioneer DJ',
    imageIcon: '🎧',
    description: 'Popular compact portable controller with Rekordbox layout and 8 rubber performance pads.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 31, isContinuous: true, description: 'Crossfade Background / Karaoke' },
      { action: 'deck_a_play_pause', name: 'Deck A Play/Pause', category: 'deck', statusByte: 144, data1: 11, isContinuous: false, description: 'Deck A Background Beat' },
      { action: 'deck_b_play_pause', name: 'Deck B Play/Pause', category: 'deck', statusByte: 145, data1: 11, isContinuous: false, description: 'Deck B Karaoke Track' },
      { action: 'deck_a_volume', name: 'Fader Ch 1', category: 'audio', statusByte: 176, data1: 19, isContinuous: true, description: 'Channel 1 Level' },
      { action: 'deck_b_volume', name: 'Fader Ch 2', category: 'audio', statusByte: 177, data1: 19, isContinuous: true, description: 'Channel 2 Level' },
      { action: 'mic_talkover_duck', name: 'Mic Ducking Button', category: 'audio', statusByte: 144, data1: 64, isContinuous: false, description: 'Sidechain Duck Music 80%' },
      { action: 'pad_1_airhorn', name: 'Pad 1 (Air Horn)', category: 'pads', statusByte: 151, data1: 0, isContinuous: false, description: 'Air Horn' },
      { action: 'pad_2_scratch', name: 'Pad 2 (Scratch)', category: 'pads', statusByte: 151, data1: 1, isContinuous: false, description: 'Scratch' },
      { action: 'pad_3_cheer', name: 'Pad 3 (Cheer)', category: 'pads', statusByte: 151, data1: 2, isContinuous: false, description: 'Crowd Cheer' },
      { action: 'pad_4_buzzer', name: 'Pad 4 (Buzzer)', category: 'pads', statusByte: 151, data1: 3, isContinuous: false, description: 'Buzzer' },
      { action: 'next_singer_call', name: 'Next Performer', category: 'karaoke', statusByte: 144, data1: 70, isContinuous: false, description: 'Call Next Performer' },
      { action: 'key_shift_up', name: 'Key Up', category: 'karaoke', statusByte: 144, data1: 48, isContinuous: false, description: 'Pitch +1' },
      { action: 'key_shift_down', name: 'Key Down', category: 'karaoke', statusByte: 144, data1: 49, isContinuous: false, description: 'Pitch -1' },
      { action: 'deck_a_eq_high', name: 'Ch 1 EQ High', category: 'audio', statusByte: 176, data1: 7, isContinuous: true, description: 'Deck A High EQ' },
      { action: 'deck_a_eq_mid', name: 'Ch 1 EQ Mid', category: 'audio', statusByte: 176, data1: 11, isContinuous: true, description: 'Deck A Mid EQ' },
      { action: 'deck_a_eq_low', name: 'Ch 1 EQ Low', category: 'audio', statusByte: 176, data1: 15, isContinuous: true, description: 'Deck A Low EQ' },
      { action: 'deck_b_eq_high', name: 'Ch 2 EQ High', category: 'audio', statusByte: 177, data1: 7, isContinuous: true, description: 'Deck B High EQ' },
      { action: 'deck_b_eq_mid', name: 'Ch 2 EQ Mid', category: 'audio', statusByte: 177, data1: 11, isContinuous: true, description: 'Deck B Mid EQ' },
      { action: 'deck_b_eq_low', name: 'Ch 2 EQ Low', category: 'audio', statusByte: 177, data1: 15, isContinuous: true, description: 'Deck B Low EQ' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ', category: 'deck', statusByte: 144, data1: 71, isContinuous: false, description: 'Crossfade Karaoke -> DJ' },
      { action: 'vdj_toggle', name: 'VDJ Video Toggle', category: 'deck', statusByte: 144, data1: 72, isContinuous: false, description: 'Toggle VDJ Official Video' },
    ],
  },
  numark_mixtrack_pro_fx: {
    id: 'numark_mixtrack_pro_fx',
    name: 'Numark Mixtrack Pro FX / Platinum FX',
    brand: 'Numark',
    imageIcon: '🎚️',
    description: 'High-energy DJ rig featuring dual paddle trigger FX switches, long pitch sliders, and 16 performance pads.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 8, isContinuous: true, description: 'Crossfader' },
      { action: 'deck_a_play_pause', name: 'Play/Pause 1', category: 'deck', statusByte: 144, data1: 0, isContinuous: false, description: 'Deck 1' },
      { action: 'deck_b_play_pause', name: 'Play/Pause 2', category: 'deck', statusByte: 145, data1: 0, isContinuous: false, description: 'Deck 2' },
      { action: 'deck_a_volume', name: 'Ch 1 Volume', category: 'audio', statusByte: 176, data1: 28, isContinuous: true, description: 'Volume 1' },
      { action: 'deck_b_volume', name: 'Ch 2 Volume', category: 'audio', statusByte: 177, data1: 28, isContinuous: true, description: 'Volume 2' },
      { action: 'pad_1_airhorn', name: 'FX Paddle Left (Air Horn)', category: 'pads', statusByte: 144, data1: 20, isContinuous: false, description: 'Paddle FX Drop' },
      { action: 'pad_2_scratch', name: 'FX Paddle Right (Scratch)', category: 'pads', statusByte: 145, data1: 20, isContinuous: false, description: 'Paddle FX Drop' },
      { action: 'pad_3_cheer', name: 'Pad 3 (Cheer)', category: 'pads', statusByte: 144, data1: 22, isContinuous: false, description: 'Crowd Cheer' },
      { action: 'mic_talkover_duck', name: 'Mic Ducking', category: 'audio', statusByte: 144, data1: 15, isContinuous: false, description: 'Mic Talkover' },
      { action: 'key_shift_up', name: 'Pitch Fader Up', category: 'karaoke', statusByte: 144, data1: 30, isContinuous: false, description: 'Pitch +1' },
      { action: 'key_shift_down', name: 'Pitch Fader Down', category: 'karaoke', statusByte: 144, data1: 31, isContinuous: false, description: 'Pitch -1' },
      { action: 'spin_wheel', name: 'Wheel Spin Trigger', category: 'games', statusByte: 144, data1: 40, isContinuous: false, description: 'Spin Fortune Wheel' },
      { action: 'deck_a_eq_high', name: 'Ch 1 Treble', category: 'audio', statusByte: 176, data1: 23, isContinuous: true, description: 'Deck A High EQ' },
      { action: 'deck_a_eq_mid', name: 'Ch 1 Mid', category: 'audio', statusByte: 176, data1: 24, isContinuous: true, description: 'Deck A Mid EQ' },
      { action: 'deck_a_eq_low', name: 'Ch 1 Bass', category: 'audio', statusByte: 176, data1: 25, isContinuous: true, description: 'Deck A Low EQ' },
      { action: 'deck_b_eq_high', name: 'Ch 2 Treble', category: 'audio', statusByte: 177, data1: 23, isContinuous: true, description: 'Deck B High EQ' },
      { action: 'deck_b_eq_mid', name: 'Ch 2 Mid', category: 'audio', statusByte: 177, data1: 24, isContinuous: true, description: 'Deck B Mid EQ' },
      { action: 'deck_b_eq_low', name: 'Ch 2 Bass', category: 'audio', statusByte: 177, data1: 25, isContinuous: true, description: 'Deck B Low EQ' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ', category: 'deck', statusByte: 144, data1: 41, isContinuous: false, description: 'Crossfade Karaoke -> DJ' },
      { action: 'vdj_toggle', name: 'VDJ Video Toggle', category: 'deck', statusByte: 144, data1: 42, isContinuous: false, description: 'Toggle VDJ Official Video' },
    ],
  },
  hercules_inpulse_300: {
    id: 'hercules_inpulse_300',
    name: 'Hercules DJControl Inpulse 300 / 500',
    brand: 'Hercules',
    imageIcon: '🕹️',
    description: 'Compact bar and pub powerhouse with dedicated Assistant button and 16 backlit performance pads.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 1, isContinuous: true, description: 'Crossfader' },
      { action: 'deck_a_play_pause', name: 'Deck 1 Play', category: 'deck', statusByte: 144, data1: 9, isContinuous: false, description: 'Play Deck 1' },
      { action: 'deck_b_play_pause', name: 'Deck 2 Play', category: 'deck', statusByte: 145, data1: 9, isContinuous: false, description: 'Play Deck 2' },
      { action: 'pad_1_airhorn', name: 'Pad 1 Airhorn', category: 'pads', statusByte: 144, data1: 36, isContinuous: false, description: 'Air Horn' },
      { action: 'pad_2_scratch', name: 'Pad 2 Scratch', category: 'pads', statusByte: 144, data1: 37, isContinuous: false, description: 'Scratch' },
      { action: 'pad_3_cheer', name: 'Pad 3 Cheer', category: 'pads', statusByte: 144, data1: 38, isContinuous: false, description: 'Cheer' },
      { action: 'virtual_host_announcement', name: 'Assistant Key (Virtual Host MC)', category: 'audio', statusByte: 144, data1: 63, isContinuous: false, description: 'AI Virtual Host Speech' },
      { action: 'next_singer_call', name: 'Next Performer Call', category: 'karaoke', statusByte: 144, data1: 64, isContinuous: false, description: 'Call Performer' },
      { action: 'mic_talkover_duck', name: 'Mic Talkover', category: 'audio', statusByte: 144, data1: 16, isContinuous: false, description: 'Mic Ducking' },
      { action: 'deck_a_eq_high', name: 'Deck 1 EQ High', category: 'audio', statusByte: 176, data1: 4, isContinuous: true, description: 'Deck A High EQ' },
      { action: 'deck_a_eq_mid', name: 'Deck 1 EQ Mid', category: 'audio', statusByte: 176, data1: 3, isContinuous: true, description: 'Deck A Mid EQ' },
      { action: 'deck_a_eq_low', name: 'Deck 1 EQ Low', category: 'audio', statusByte: 176, data1: 2, isContinuous: true, description: 'Deck A Low EQ' },
      { action: 'deck_b_eq_high', name: 'Deck 2 EQ High', category: 'audio', statusByte: 177, data1: 4, isContinuous: true, description: 'Deck B High EQ' },
      { action: 'deck_b_eq_mid', name: 'Deck 2 EQ Mid', category: 'audio', statusByte: 177, data1: 3, isContinuous: true, description: 'Deck B Mid EQ' },
      { action: 'deck_b_eq_low', name: 'Deck 2 EQ Low', category: 'audio', statusByte: 177, data1: 2, isContinuous: true, description: 'Deck B Low EQ' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ', category: 'deck', statusByte: 144, data1: 65, isContinuous: false, description: 'Crossfade Karaoke -> DJ' },
      { action: 'vdj_toggle', name: 'VDJ Video Toggle', category: 'deck', statusByte: 144, data1: 66, isContinuous: false, description: 'Toggle VDJ Official Video' },
    ],
  },
  denon_mc4000: {
    id: 'denon_mc4000',
    name: 'Denon DJ MC4000 / Prime Series',
    brand: 'Denon DJ',
    imageIcon: '⚡',
    description: 'Professional mobile DJ workhorse with steel chassis, balanced XLR booth & mic ducking controls.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 10, isContinuous: true, description: 'Crossfader' },
      { action: 'deck_a_play_pause', name: 'Deck 1 Play/Pause', category: 'deck', statusByte: 144, data1: 67, isContinuous: false, description: 'Deck 1' },
      { action: 'deck_b_play_pause', name: 'Deck 2 Play/Pause', category: 'deck', statusByte: 145, data1: 67, isContinuous: false, description: 'Deck 2' },
      { action: 'mic_talkover_duck', name: 'Dedicated Mic Ducking', category: 'audio', statusByte: 144, data1: 80, isContinuous: false, description: 'Hardware Mic Ducking' },
      { action: 'pad_1_airhorn', name: 'Sampler Pad 1', category: 'pads', statusByte: 144, data1: 40, isContinuous: false, description: 'Air Horn' },
      { action: 'pad_2_scratch', name: 'Sampler Pad 2', category: 'pads', statusByte: 144, data1: 41, isContinuous: false, description: 'Scratch' },
      { action: 'pad_3_cheer', name: 'Sampler Pad 3', category: 'pads', statusByte: 144, data1: 42, isContinuous: false, description: 'Cheer' },
      { action: 'key_shift_up', name: 'Key Sync (+1)', category: 'karaoke', statusByte: 144, data1: 25, isContinuous: false, description: 'Pitch +1' },
      { action: 'key_shift_down', name: 'Key Sync (-1)', category: 'karaoke', statusByte: 144, data1: 26, isContinuous: false, description: 'Pitch -1' },
      { action: 'deck_a_eq_high', name: 'Ch 1 High EQ', category: 'audio', statusByte: 176, data1: 11, isContinuous: true, description: 'Deck A High EQ' },
      { action: 'deck_a_eq_mid', name: 'Ch 1 Mid EQ', category: 'audio', statusByte: 176, data1: 12, isContinuous: true, description: 'Deck A Mid EQ' },
      { action: 'deck_a_eq_low', name: 'Ch 1 Low EQ', category: 'audio', statusByte: 176, data1: 13, isContinuous: true, description: 'Deck A Low EQ' },
      { action: 'deck_b_eq_high', name: 'Ch 2 High EQ', category: 'audio', statusByte: 177, data1: 11, isContinuous: true, description: 'Deck B High EQ' },
      { action: 'deck_b_eq_mid', name: 'Ch 2 Mid EQ', category: 'audio', statusByte: 177, data1: 12, isContinuous: true, description: 'Deck B Mid EQ' },
      { action: 'deck_b_eq_low', name: 'Ch 2 Low EQ', category: 'audio', statusByte: 177, data1: 13, isContinuous: true, description: 'Deck B Low EQ' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ', category: 'deck', statusByte: 144, data1: 81, isContinuous: false, description: 'Crossfade Karaoke -> DJ' },
      { action: 'vdj_toggle', name: 'VDJ Video Toggle', category: 'deck', statusByte: 144, data1: 82, isContinuous: false, description: 'Toggle VDJ Official Video' },
    ],
  },
  generic_learn: {
    id: 'generic_learn',
    name: 'Generic USB/BT MIDI Controller (Custom Learn)',
    brand: 'Custom / Universal',
    imageIcon: '🎹',
    description: 'Plug in any USB, Bluetooth, or virtual MIDI device and use MIDI Learn to map any button, knob, or fader.',
    mappings: [
      { action: 'crossfader', name: 'Crossfader', category: 'audio', statusByte: 176, data1: 1, isContinuous: true, description: 'Master Crossfader' },
      { action: 'deck_a_eq_high', name: 'Deck A EQ High', category: 'audio', statusByte: 176, data1: 2, isContinuous: true, description: 'Deck A High EQ (-12dB..+12dB)' },
      { action: 'deck_a_eq_mid', name: 'Deck A EQ Mid', category: 'audio', statusByte: 176, data1: 3, isContinuous: true, description: 'Deck A Mid EQ (-12dB..+12dB)' },
      { action: 'deck_a_eq_low', name: 'Deck A EQ Low', category: 'audio', statusByte: 176, data1: 4, isContinuous: true, description: 'Deck A Low EQ (-12dB..+12dB)' },
      { action: 'deck_b_eq_high', name: 'Deck B EQ High', category: 'audio', statusByte: 176, data1: 5, isContinuous: true, description: 'Deck B High EQ (-12dB..+12dB)' },
      { action: 'deck_b_eq_mid', name: 'Deck B EQ Mid', category: 'audio', statusByte: 176, data1: 6, isContinuous: true, description: 'Deck B Mid EQ (-12dB..+12dB)' },
      { action: 'deck_b_eq_low', name: 'Deck B EQ Low', category: 'audio', statusByte: 176, data1: 7, isContinuous: true, description: 'Deck B Low EQ (-12dB..+12dB)' },
      { action: 'mic_talkover_duck', name: 'Mic Talkover Ducking', category: 'audio', statusByte: 144, data1: 60, isContinuous: false, description: 'Sidechain Ducking' },
      { action: 'emergency_fade_dj', name: 'Emergency Fade -> DJ Mode', category: 'deck', statusByte: 144, data1: 61, isContinuous: false, description: 'Crossfade Karaoke -> DJ Playlist' },
      { action: 'vdj_toggle', name: 'VDJ Official Video Toggle', category: 'deck', statusByte: 144, data1: 62, isContinuous: false, description: 'Open/Close VDJ Preview Screen' },
      { action: 'pad_1_airhorn', name: 'Air Horn Pad', category: 'pads', statusByte: 144, data1: 36, isContinuous: false, description: 'Air Horn' },
      { action: 'next_singer_call', name: 'Next Performer', category: 'karaoke', statusByte: 144, data1: 37, isContinuous: false, description: 'Call Performer' },
      { action: 'key_shift_up', name: 'Key +1', category: 'karaoke', statusByte: 144, data1: 38, isContinuous: false, description: 'Pitch +1' },
      { action: 'key_shift_down', name: 'Key -1', category: 'karaoke', statusByte: 144, data1: 39, isContinuous: false, description: 'Pitch -1' },
    ],
  },
};

// ============================================================================
// WEB MIDI CONTROLLER ENGINE CLASS
// ============================================================================

export interface MidiPacketEvent {
  device: string;
  statusByte: number;
  data1: number;
  data2: number;
  normalizedValue: number; // 0.0 to 1.0
  action?: MidiControlAction;
  timestamp: number;
}

export type MidiActionHandler = (action: MidiControlAction, value: number, packet: MidiPacketEvent) => void;

class WebMidiControllerEngine {
  private midiAccess: any = null;
  private isSupported: boolean = false;
  private connectedDevices: ConnectedMidiDevice[] = [];
  private currentPresetId: MidiControllerPresetId = 'pioneer_ddj_flx4';
  private customMappings: MidiMappingRule[] = [];
  private actionListeners: Set<MidiActionHandler> = new Set();
  private packetListeners: Set<(packet: MidiPacketEvent) => void> = new Set();
  private learningAction: MidiControlAction | null = null;
  private onLearnCallback: ((rule: MidiMappingRule) => void) | null = null;

  constructor() {
    this.isSupported = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
    this.loadSavedPreset();
  }

  public getIsSupported(): boolean {
    return this.isSupported;
  }

  public getConnectedDevices(): ConnectedMidiDevice[] {
    return this.connectedDevices;
  }

  public getCurrentPreset(): MidiControllerPreset {
    const base = MIDI_CONTROLLER_PRESETS[this.currentPresetId] || MIDI_CONTROLLER_PRESETS.pioneer_ddj_flx4;
    if (this.currentPresetId === 'generic_learn' && this.customMappings.length > 0) {
      return { ...base, mappings: this.customMappings };
    }
    return base;
  }

  public setPreset(presetId: MidiControllerPresetId) {
    this.currentPresetId = presetId;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('showdrive_midi_preset', presetId);
    }
  }

  private loadSavedPreset() {
    if (typeof localStorage === 'undefined') return;
    const saved = readMigratedStorageItem(localStorage, 'showdrive_midi_preset', [
      'crowdpilot_midi_preset',
    ]) as MidiControllerPresetId | null;
    if (saved && MIDI_CONTROLLER_PRESETS[saved]) {
      this.currentPresetId = saved;
    }
    try {
      const custom = readMigratedStorageItem(localStorage, 'showdrive_midi_custom_mappings', [
        'crowdpilot_midi_custom_mappings',
      ]);
      if (custom) {
        this.customMappings = JSON.parse(custom);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Request MIDI hardware access from the browser
   */
  public async initialize(): Promise<{ success: boolean; devicesCount: number; message: string }> {
    if (!this.isSupported) {
      return {
        success: false,
        devicesCount: 0,
        message: 'Web MIDI API is not natively supported in this browser. Use Chrome, Edge, or Opera.',
      };
    }

    try {
      this.midiAccess = await (navigator as any).requestMIDIAccess({ sysex: false });
      this.refreshDevices();

      this.midiAccess.onstatechange = () => {
        this.refreshDevices();
      };

      return {
        success: true,
        devicesCount: this.connectedDevices.length,
        message:
          this.connectedDevices.length > 0
            ? `Connected to ${this.connectedDevices.length} MIDI Controller(s): ${this.connectedDevices.map((d) => d.name).join(', ')}`
            : 'MIDI engine initialized. Plug in a USB DJ controller (Pioneer, Numark, Hercules, etc.) to activate.',
      };
    } catch (err: any) {
      console.warn('[WebMIDI] Access request failed:', err);
      return {
        success: false,
        devicesCount: 0,
        message: `MIDI Access denied or failed: ${err.message || 'Check browser permissions'}`,
      };
    }
  }

  private refreshDevices() {
    if (!this.midiAccess) return;
    const list: ConnectedMidiDevice[] = [];
    const inputs = this.midiAccess.inputs.values();

    for (const input of inputs) {
      list.push({
        id: input.id,
        name: input.name || 'USB MIDI Controller',
        manufacturer: input.manufacturer || 'Hardware',
        state: input.state || 'connected',
        connection: input.connection || 'open',
      });

      // Attach message handler to each input port
      input.onmidimessage = this.handleMidiMessage.bind(this, input.name || 'MIDI Device');
    }

    this.connectedDevices = list;
  }

  private handleMidiMessage(deviceName: string, event: any) {
    if (!event.data || event.data.length < 2) return;

    const [statusByte, data1, data2 = 0] = event.data;
    const normalizedValue = data2 / 127;

    // Match rule in active mappings
    const preset = this.getCurrentPreset();
    const matchedRule = preset.mappings.find((m) => {
      // Mask off MIDI channel (lower 4 bits) if rule has channel unspecified
      const statusMatches = m.channel !== undefined ? m.statusByte === statusByte : (m.statusByte & 0xf0) === (statusByte & 0xf0);
      return statusMatches && m.data1 === data1;
    });

    const packet: MidiPacketEvent = {
      device: deviceName,
      statusByte,
      data1,
      data2,
      normalizedValue,
      action: matchedRule?.action,
      timestamp: Date.now(),
    };

    // Broadcast to packet sniffers
    this.packetListeners.forEach((listener) => listener(packet));

    // If learning an action, capture and bind!
    if (this.learningAction && this.onLearnCallback) {
      const isContinuous = data2 > 0 && data2 < 127; // Faders/knobs send intermediate values
      const newRule: MidiMappingRule = {
        action: this.learningAction,
        name: `Learned ${this.learningAction}`,
        category: 'audio',
        statusByte,
        data1,
        isContinuous,
        description: `Bound to ${deviceName} (Status ${statusByte}, Data1 ${data1})`,
      };

      this.addCustomMapping(newRule);
      this.onLearnCallback(newRule);
      this.learningAction = null;
      this.onLearnCallback = null;
      return;
    }

    // Execute mapped action
    if (matchedRule) {
      this.actionListeners.forEach((handler) => handler(matchedRule.action, normalizedValue, packet));
    }
  }

  public startLearning(action: MidiControlAction, onLearned: (rule: MidiMappingRule) => void) {
    this.learningAction = action;
    this.onLearnCallback = onLearned;
  }

  public cancelLearning() {
    this.learningAction = null;
    this.onLearnCallback = null;
  }

  public isLearning(): boolean {
    return this.learningAction !== null;
  }

  public addCustomMapping(rule: MidiMappingRule) {
    this.customMappings = this.customMappings.filter((m) => m.action !== rule.action);
    this.customMappings.push(rule);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('showdrive_midi_custom_mappings', JSON.stringify(this.customMappings));
    }
  }

  public clearCustomMappings() {
    this.customMappings = [];
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('showdrive_midi_custom_mappings');
      localStorage.removeItem('crowdpilot_midi_custom_mappings');
    }
  }

  public onAction(handler: MidiActionHandler): () => void {
    this.actionListeners.add(handler);
    return () => this.actionListeners.delete(handler);
  }

  public onPacket(listener: (packet: MidiPacketEvent) => void): () => void {
    this.packetListeners.add(listener);
    return () => this.packetListeners.delete(listener);
  }
}

export const midiControllerEngine = new WebMidiControllerEngine();
