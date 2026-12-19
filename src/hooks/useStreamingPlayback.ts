import { useState, useEffect, useRef, useCallback } from 'react';
import { StreamingPlaylistItem, SongStatus } from '../types';
import { autopilotAudioEngine } from '../utils/audio/audio';

export interface StreamingPlaybackState {
  activeTrack: StreamingPlaylistItem | null;
  isPlaying: boolean;
  playbackTimeSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  pitchShift: number;
  isDucked: boolean;
  fadeOutDurationSec: number;
  isFadingOut: boolean;
  playlistQueue: StreamingPlaylistItem[];
  currentIndex: number;
}

export interface StreamingPlaybackControls {
  state: StreamingPlaybackState;
  playTrack: (track: StreamingPlaylistItem) => void;
  togglePlayPause: () => void;
  pause: () => void;
  resume: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  setPitchShift: (semitones: number) => void;
  triggerFadeOut: (overrideSec?: number) => Promise<void>;
  setFadeOutDurationSec: (sec: number) => void;
  setPlaylistQueue: (tracks: StreamingPlaylistItem[]) => void;
  clearQueue: () => void;
  cueForStage: (
    track: StreamingPlaylistItem,
    onUpdateSongStatus?: (id: string, status: SongStatus) => void,
    matchingSongId?: string
  ) => Promise<void>;
}

export function useStreamingPlayback(initialFadeOutSec = 4): StreamingPlaybackControls {
  const [activeTrack, setActiveTrack] = useState<StreamingPlaylistItem | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackTimeSec, setPlaybackTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(200);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [pitchShift, setPitchShiftState] = useState<number>(0);
  const [isDucked, setIsDucked] = useState<boolean>(false);
  const [fadeOutDurationSec, setFadeOutDurationSec] = useState<number>(initialFadeOutSec);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [playlistQueue, setPlaylistQueueState] = useState<StreamingPlaylistItem[]>([]);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const fadeAnimationRef = useRef<number | null>(null);

  const currentIndex = activeTrack
    ? playlistQueue.findIndex((t) => t.id === activeTrack.id)
    : -1;

  // Sync with Autopilot Audio Ducking state
  useEffect(() => {
    const checkDucking = () => {
      const ducked = autopilotAudioEngine.isDucking();
      setIsDucked(ducked);
    };
    const interval = setInterval(checkDucking, 250);
    return () => clearInterval(interval);
  }, []);

  // Playback timer ticker
  useEffect(() => {
    if (isPlaying && !isFadingOut) {
      timerRef.current = setInterval(() => {
        setPlaybackTimeSec((prev) => {
          if (prev >= durationSec) {
            // Auto advance
            nextTrack();
            return 0;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, isFadingOut, durationSec, activeTrack, playlistQueue]);

  const playTrack = useCallback((track: StreamingPlaylistItem) => {
    setActiveTrack(track);
    setDurationSec(track.durationSec || 200);
    setPlaybackTimeSec(0);
    setIsPlaying(true);
    setIsFadingOut(false);
  }, []);

  const togglePlayPause = useCallback(() => {
    if (!activeTrack && playlistQueue.length > 0) {
      playTrack(playlistQueue[0]);
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [activeTrack, playlistQueue, playTrack]);

  const pause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const resume = useCallback(() => {
    if (activeTrack) {
      setIsPlaying(true);
    }
  }, [activeTrack]);

  const nextTrack = useCallback(() => {
    if (playlistQueue.length === 0) return;
    const currentIdx = activeTrack
      ? playlistQueue.findIndex((t) => t.id === activeTrack.id)
      : -1;
    const nextIdx = (currentIdx + 1) % playlistQueue.length;
    playTrack(playlistQueue[nextIdx]);
  }, [activeTrack, playlistQueue, playTrack]);

  const previousTrack = useCallback(() => {
    if (playlistQueue.length === 0) return;
    const currentIdx = activeTrack
      ? playlistQueue.findIndex((t) => t.id === activeTrack.id)
      : 0;
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : playlistQueue.length - 1;
    playTrack(playlistQueue[prevIdx]);
  }, [activeTrack, playlistQueue, playTrack]);

  const seek = useCallback((seconds: number) => {
    setPlaybackTimeSec(Math.max(0, Math.min(seconds, durationSec)));
  }, [durationSec]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const setPitchShift = useCallback((semitones: number) => {
    setPitchShiftState(Math.max(-6, Math.min(6, semitones)));
  }, []);

  // Smooth fade-out automation (1s to 8s)
  const triggerFadeOut = useCallback(async (overrideSec?: number): Promise<void> => {
    const duration = overrideSec !== undefined ? overrideSec : fadeOutDurationSec;
    setIsFadingOut(true);

    const initialVol = volume;
    const steps = Math.max(10, duration * 20);
    const intervalMs = (duration * 1000) / steps;
    const volStep = initialVol / steps;

    return new Promise<void>((resolve) => {
      let currentStep = 0;
      const fadeInterval = setInterval(() => {
        currentStep++;
        const newVol = Math.max(0, initialVol - volStep * currentStep);
        setVolumeState(newVol);

        if (currentStep >= steps || newVol <= 0.01) {
          clearInterval(fadeInterval);
          setIsPlaying(false);
          setIsFadingOut(false);
          setVolumeState(initialVol); // Restore initial target volume for next song
          resolve();
        }
      }, intervalMs);
    });
  }, [fadeOutDurationSec, volume]);

  const cueForStage = useCallback(async (
    track: StreamingPlaylistItem,
    onUpdateSongStatus?: (id: string, status: SongStatus) => void,
    matchingSongId?: string
  ) => {
    // 1. Fade out any background audio
    if (isPlaying) {
      await triggerFadeOut(fadeOutDurationSec);
    }
    // 2. Play new track
    playTrack(track);
    // 3. If tied to a queued song, update its status to 'playing'
    if (matchingSongId && onUpdateSongStatus) {
      onUpdateSongStatus(matchingSongId, 'playing');
    }
  }, [isPlaying, triggerFadeOut, fadeOutDurationSec, playTrack]);

  const setPlaylistQueue = useCallback((tracks: StreamingPlaylistItem[]) => {
    setPlaylistQueueState(tracks);
  }, []);

  const clearQueue = useCallback(() => {
    setPlaylistQueueState([]);
    setActiveTrack(null);
    setIsPlaying(false);
  }, []);

  return {
    state: {
      activeTrack,
      isPlaying,
      playbackTimeSec,
      durationSec,
      volume,
      isMuted,
      pitchShift,
      isDucked,
      fadeOutDurationSec,
      isFadingOut,
      playlistQueue,
      currentIndex,
    },
    playTrack,
    togglePlayPause,
    pause,
    resume,
    nextTrack,
    previousTrack,
    seek,
    setVolume,
    toggleMute,
    setPitchShift,
    triggerFadeOut,
    setFadeOutDurationSec,
    setPlaylistQueue,
    clearQueue,
    cueForStage,
  };
}
