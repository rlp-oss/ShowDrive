import React, { useState, useEffect, useCallback } from 'react';
import { RoomState, User, SongStatus, SpeedTrapQuestionType, SingerSavedSong } from '../types';
import { SongQueueList } from './SongQueueList';
import { Leaderboard } from './Leaderboard';
import { RequestSongModal } from './RequestSongModal';
import { SongRequestSearchDrawer } from './SongRequestSearchDrawer';
import { SongWishlistModal } from './SongWishlistModal';
import { SongWishlistManager } from './SongWishlistManager';
import { SingerWheel } from './SingerWheel';
import { MonthlyPrizeModal } from './MonthlyPrizeModal';
import { SpeedTrapGuest } from './SpeedTrapGuest';
import { MusicBingoGuest } from './MusicBingoGuest';
import { TriviaStandingsOverlay } from './TriviaStandingsOverlay';
import { SingerYouTubeSongbook } from './SingerYouTubeSongbook';
import { Trophy, HelpCircle, Flame, Sparkles, Send, Megaphone, Eye, Award, BarChart3, CheckCircle2, Star, Crown, Sliders, FileText, Check, ChevronRight, Users, Building2, Tag, Coins, Lock, Zap, QrCode, Key, ShieldCheck, Play, X, RotateCcw, Camera, Video, Youtube } from 'lucide-react';
import { soundEngine } from '../utils/audio';
import { webcamEngine, WEBCAM_STAGE_FILTERS } from '../utils/webcamEngine';

interface GuestMobileConsoleProps {
  roomState: RoomState;
  currentUser: User | null;
  guestPlayerId: string;
  guestUsername: string;
  onSetGuestUsername: (name: string) => void;
  onSelectTriviaAnswer: (index: number, timeElapsedMs: number) => void;
  onUpvoteSong: (songId: string) => void;
  onSubmitSong: (song: Parameters<React.ComponentProps<typeof RequestSongModal>['onSubmitSong']>[0]) => void;
  onSendReaction: (emoji: string) => void;
  onViewSingerProfile?: (singerId: string, singerName: string) => void;
  onVotePoll?: (optionIndex: number) => void;
  onSubmitWishlist?: (item: {
    songTitle: string;
    artist: string;
    preferredFormat: 'karaoke' | 'music' | 'any';
    notes?: string;
  }) => void;
  onUpvoteWishlist?: (wishlistId: string) => void;
  onTriggerAiSearch?: (wishlistId: string) => void;
  onSingerConfirmReady?: (songId: string) => void;
  onResumePausedSong?: (songId: string) => void;
  onSkipCallingSinger?: (songId: string) => void;
  onSpinWheel?: (initiatedBy: string) => void;
  onSubmitCrowdRating?: (contestantId: string, rating: number) => void;
  onSubmitJudgeScore?: (contestantId: string, judgeId: string, pitch: number, tone: number, stagePresence: number, songChoice: number, comments?: string) => void;
  onSubmitSpeedTrapAnswer?: (questionType: SpeedTrapQuestionType, selectedOption: string | number, timeElapsedMs: number) => void;
  onCreateSpeedTrapTeam?: (teamName: string, tableNumber?: string) => void;
  onJoinSpeedTrapTeam?: (teamId: string) => void;
  onLeaveSpeedTrapTeam?: (teamId: string) => void;
  onChooseBalloon?: (balloonId: string) => void;
  onAcceptBalloonBarter?: () => void;
  onKeepBalloon?: () => void;
  onTradeBalloon?: (newBalloonId: string) => void;
  onGenerateBingoCard?: (isExtraCard?: boolean) => void;
  onDaubBingoCell?: (cardId: string, cellId: string) => void;
  onClaimBingo?: (cardId: string) => void;
  onOpenPromotionsModal?: () => void;
  onSendStreamChat?: (payload: {
    senderName: string;
    senderHandle?: string;
    text: string;
    source?: 'viewer' | 'tiktok' | 'host' | 'gift';
    badge?: string;
  }) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const POLL_ACCENT_COLORS = [
  'from-fuchsia-600/30 to-pink-600/20 border-fuchsia-500/40 text-fuchsia-300',
  'from-cyan-500/30 to-blue-600/20 border-cyan-500/40 text-cyan-300',
  'from-amber-500/30 to-orange-500/20 border-amber-500/40 text-amber-300',
  'from-emerald-500/30 to-teal-600/20 border-emerald-500/40 text-emerald-300',
];
const POLL_BAR_COLORS = [
  'bg-gradient-to-r from-fuchsia-600 to-pink-500',
  'bg-gradient-to-r from-cyan-500 to-blue-500',
  'bg-gradient-to-r from-amber-500 to-orange-500',
  'bg-gradient-to-r from-emerald-500 to-teal-500',
];

export const GuestMobileConsole: React.FC<GuestMobileConsoleProps> = ({
  roomState,
  currentUser,
  guestPlayerId,
  guestUsername,
  onSetGuestUsername,
  onSelectTriviaAnswer,
  onUpvoteSong,
  onSubmitSong,
  onSendReaction,
  onViewSingerProfile,
  onVotePoll,
  onSubmitWishlist,
  onUpvoteWishlist,
  onTriggerAiSearch,
  onSingerConfirmReady,
  onResumePausedSong,
  onSkipCallingSinger,
  onSpinWheel,
  onSubmitCrowdRating,
  onSubmitJudgeScore,
  onSubmitSpeedTrapAnswer,
  onCreateSpeedTrapTeam,
  onJoinSpeedTrapTeam,
  onLeaveSpeedTrapTeam,
  onChooseBalloon,
  onAcceptBalloonBarter,
  onKeepBalloon,
  onTradeBalloon,
  onGenerateBingoCard,
  onDaubBingoCell,
  onClaimBingo,
  onOpenPromotionsModal,
  onSendStreamChat,
}) => {
  const [guestStreamChatInput, setGuestStreamChatInput] = useState('');
  const [activeTab, setActiveTab] = useState<
    'music_bingo' | 'speed_trap' | 'trivia' | 'balloons' | 'contest' | 'songs' | 'my_songs' | 'wheel' | 'wishlist' | 'stage_cam' | 'cheers' | 'leaderboard'
  >('songs');

  // Automatic Game Screen Opening: When the host activates a game mode or question,
  // automatically open the guest interactive game screen with multiple-choice buttons!
  useEffect(() => {
    if (
      roomState.activeMode === 'music_bingo' ||
      (roomState.musicBingoState && roomState.musicBingoState.status !== 'idle')
    ) {
      setActiveTab('music_bingo');
    } else if (
      roomState.activeMode === 'speed_trap' ||
      (roomState.speedTrapState && roomState.speedTrapState.status === 'question_active')
    ) {
      setActiveTab('speed_trap');
    } else if (
      roomState.activeMode === 'trivia' ||
      (roomState.triviaState && roomState.triviaState.status === 'round_active')
    ) {
      setActiveTab('trivia');
    } else if (
      roomState.activeMode === 'balloons' ||
      (roomState.balloonGameState &&
        roomState.balloonGameState.status !== 'idle' &&
        roomState.balloonGameState.status !== 'game_over')
    ) {
      setActiveTab('balloons');
    } else if (
      roomState.activeMode === 'competition' ||
      (roomState.karaokeCompetition && roomState.karaokeCompetition.status === 'judging_open')
    ) {
      setActiveTab('contest');
    }
  }, [
    roomState.activeMode,
    roomState.musicBingoState?.status,
    roomState.speedTrapState?.status,
    roomState.triviaState?.status,
    roomState.balloonGameState?.status,
    roomState.karaokeCompetition?.status,
  ]);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [isWishlistModalOpen, setIsWishlistModalOpen] = useState(false);
  const [wishlistDefaultTitle, setWishlistDefaultTitle] = useState('');
  const [selectedAnswerIndex, setSelectedAnswerIndex] = useState<number | undefined>(undefined);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);
  const [editName, setEditName] = useState(guestUsername);
  const [isEditingName, setIsEditingName] = useState(false);

  // Competition & Judging States
  const [judgePitch, setJudgePitch] = useState(8);
  const [judgeTone, setJudgeTone] = useState(8);
  const [judgePresence, setJudgePresence] = useState(8);
  const [judgeSongChoice, setJudgeSongChoice] = useState(8);
  const [judgeComments, setJudgeComments] = useState('');
  const [hasSubmittedJudgeScore, setHasSubmittedJudgeScore] = useState(false);

  const [crowdRating, setCrowdRating] = useState<number>(8);
  const [hasVotedCrowd, setHasVotedCrowd] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isMonthlyModalOpen, setIsMonthlyModalOpen] = useState(false);
  const [scoreViewMode, setScoreViewMode] = useState<'tonight' | 'monthly'>('tonight');

  const { triviaState, currentSong, songQueue, leaderboard, activeAnnouncement, singerProfiles, activePoll, songWishlist = [] } = roomState;
  const currentQuestion = triviaState.currentQuestion;

  // Reset local answer selection when a new question arrives
  if (currentQuestion && currentQuestion.id !== lastQuestionId) {
    setLastQuestionId(currentQuestion.id);
    setSelectedAnswerIndex(undefined);
  }

  // Find own score in leaderboard and profile
  const myPlayerScore = leaderboard.find((p) => p.playerId === guestPlayerId);
  const myProfile = singerProfiles[guestPlayerId];

  // Singer personal YouTube songbook state (synced with server profile + localStorage)
  const activeSingerId = currentUser?.id || guestPlayerId;
  const activeSingerName = currentUser?.username || guestUsername;
  const savedSongsStorageKey = `crowdpilot_singer_songs_${activeSingerId}`;

  const [savedSongs, setSavedSongs] = useState<SingerSavedSong[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(savedSongsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const handleSavedSongsChange = useCallback(
    (nextSongs: SingerSavedSong[]) => {
      setSavedSongs(nextSongs);
      try {
        localStorage.setItem(savedSongsStorageKey, JSON.stringify(nextSongs));
      } catch {}
    },
    [savedSongsStorageKey]
  );

  // Hydrate from server roomState when singer profile has saved songs
  useEffect(() => {
    const serverSongs =
      singerProfiles[activeSingerId]?.savedSongs ||
      singerProfiles[guestPlayerId]?.savedSongs;
    if (Array.isArray(serverSongs) && serverSongs.length > 0) {
      setSavedSongs(serverSongs);
      try {
        localStorage.setItem(savedSongsStorageKey, JSON.stringify(serverSongs));
      } catch {}
    }
  }, [singerProfiles, activeSingerId, guestPlayerId, savedSongsStorageKey]);

  // Fetch singer's persisted YouTube song list from backend on identity load
  useEffect(() => {
    let cancelled = false;
    const loadSavedSongs = async () => {
      try {
        const headers: Record<string, string> = {};
        const token = localStorage.getItem('pulsebeat_token');
        if (token && token !== 'demo_guest_token') {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch(
          `/api/singer/my-songs?singerId=${encodeURIComponent(activeSingerId)}`,
          { headers }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.savedSongs) && data.savedSongs.length > 0) {
          setSavedSongs(data.savedSongs);
          try {
            localStorage.setItem(savedSongsStorageKey, JSON.stringify(data.savedSongs));
          } catch {}
        }
      } catch {}
    };
    loadSavedSongs();
    return () => {
      cancelled = true;
    };
  }, [activeSingerId, savedSongsStorageKey]);

  // Migrated singer history linking states
  const [isLinkHistoryModalOpen, setIsLinkHistoryModalOpen] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const linkedCode = typeof window !== 'undefined' ? localStorage.getItem('crowdpilot_linked_singer_code') : null;
  const linkedProfile = Object.values(singerProfiles).find(
    (p) =>
      (linkedCode && p.activationCode && p.activationCode.toUpperCase() === linkedCode.toUpperCase()) ||
      (p.claimedByUserId && p.claimedByUserId === guestPlayerId) ||
      p.id === guestPlayerId ||
      p.username.toLowerCase() === guestUsername.toLowerCase()
  ) || singerProfiles[guestPlayerId];
  const isSingerLinked = !!(linkedProfile && ((linkedProfile.performances && linkedProfile.performances.length > 0) || linkedProfile.claimed));

  const handleClaimCode = async (codeToClaim = claimCodeInput) => {
    if (!codeToClaim.trim()) return;
    setIsClaiming(true);
    setClaimError(null);
    setClaimSuccess(null);
    try {
      const res = await fetch('/api/singers/claim-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: codeToClaim.trim(),
          userId: guestPlayerId,
          guestName: guestUsername,
        }),
      });
      const data = await res.json();
      if (res.ok && data.profile) {
        localStorage.setItem('crowdpilot_linked_singer_code', data.profile.activationCode || codeToClaim.trim().toUpperCase());
        localStorage.setItem('pulsebeat_guest_name', data.profile.username);
        onSetGuestUsername(data.profile.username);
        setClaimSuccess(`🎉 Linked! Welcome back, ${data.profile.username}! (${data.profile.performances?.length || 0} songs loaded)`);
        soundEngine.play('fanfare');
      } else {
        setClaimError(data.error || 'Invalid activation code. Ask the host at the DJ booth.');
        soundEngine.play('buzzer');
      }
    } catch (err: any) {
      setClaimError('Network connection issue. Please retry.');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleSelectAnswer = (idx: number) => {
    if (selectedAnswerIndex !== undefined || triviaState.status === 'revealed') return;
    setSelectedAnswerIndex(idx);
    const elapsed = Math.max(0, Date.now() - (triviaState.startedAt || Date.now()));
    onSelectTriviaAnswer(idx, elapsed);
    soundEngine.play('ding');
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (editName.trim()) {
      onSetGuestUsername(editName.trim());
      setIsEditingName(false);
    }
  };

  const remainingSec =
    triviaState.status === 'round_active'
      ? Math.max(0, Math.ceil((triviaState.endsAt - Date.now()) / 1000))
      : triviaState.durationSec || 15;

  const isCalling = currentSong?.status === 'calling_singer';
  const callingSecondsLeft = currentSong?.readyDeadline
    ? Math.max(0, Math.ceil((currentSong.readyDeadline - Date.now()) / 1000))
    : 60;
  const isMySongCalling =
    currentSong &&
    (currentSong.singerId === guestPlayerId ||
      currentSong.singerName.toLowerCase() === guestUsername.toLowerCase());

  const myPausedSong = songQueue.find(
    (s) =>
      s.status === 'paused' &&
      (s.singerId === guestPlayerId || s.singerName.toLowerCase() === guestUsername.toLowerCase())
  );

  const wheelGame = roomState.wheelGameState;
  const isChosenWheelSpinner =
    wheelGame?.status === 'waiting_for_spin' &&
    (wheelGame.chosenSpinner?.singerId === guestPlayerId ||
      wheelGame.chosenSpinner?.singerName.toLowerCase() === guestUsername.toLowerCase());
  const isWheelSpinning = wheelGame?.status === 'spinning';
  const isWheelWinner =
    wheelGame?.status === 'winner_declared' &&
    (wheelGame.winningCandidate?.singerId === guestPlayerId ||
      wheelGame.winningCandidate?.singerName.toLowerCase() === guestUsername.toLowerCase());

  return (
    <div className="max-w-xl mx-auto w-full space-y-4 pb-20">
      {/* SINGER FORTUNE WHEEL SPINNER NOTIFICATION ALERT (VISUAL & AUDIO) */}
      {isChosenWheelSpinner && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-amber-500/30 via-neutral-900 to-purple-600/30 border-2 border-amber-400 shadow-2xl shadow-amber-500/40 space-y-3 animate-bounce">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-amber-400 text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
              <Sparkles className="w-3.5 h-3.5" /> YOU WERE CHOSEN TO SPIN!
            </span>
            <span className="text-xs font-mono text-amber-300 font-bold bg-black/60 px-2.5 py-1 rounded-xl border border-amber-500/40">
              Round {wheelGame.roundNumber} Prize
            </span>
          </div>

          <div>
            <h3 className="text-lg font-black text-white font-display">
              🎉 YOU'RE IN THE HOT SEAT!
            </h3>
            <p className="text-sm font-extrabold text-amber-300 mt-0.5">
              Prize on the Line: {wheelGame.currentPrize?.name} ({wheelGame.currentPrize?.valueEstimate})
            </p>
            <p className="text-xs text-neutral-300 mt-1">
              You were randomly chosen from the queue to spin the Fortune Wheel! Hit the button below to spin and claim tonight's prize!
            </p>
          </div>

          <button
            onClick={() => {
              if (onSpinWheel) onSpinWheel(guestPlayerId);
              soundEngine.play('drumroll');
            }}
            disabled={isWheelSpinning}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-yellow-300 hover:from-amber-300 hover:to-orange-400 text-black font-black text-base uppercase tracking-wider shadow-xl shadow-amber-500/30 active:scale-95 transition cursor-pointer flex items-center justify-center gap-2"
          >
            <Flame className="w-6 h-6 animate-bounce" />
            PUSH TO SPIN THE WHEEL!
          </button>
        </div>
      )}

      {/* YOU WON WHEEL PRIZE BANNER */}
      {isWheelWinner && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-emerald-950 via-neutral-900 to-emerald-950 border-2 border-emerald-400 shadow-2xl text-center space-y-2 animate-fadeIn">
          <span className="px-3 py-1 rounded-full bg-emerald-500 text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" /> YOU WON! CONGRATULATIONS!
          </span>
          <h3 className="text-xl font-black text-white">
            {wheelGame?.currentPrize?.name}
          </h3>
          <p className="text-xs text-emerald-300 font-bold">
            Value: {wheelGame?.currentPrize?.valueEstimate} • Show this screen to the Host at the booth to claim your reward!
          </p>
        </div>
      )}
      {/* AUTOPILOT SINGER CALLING & READY CONFIRMATION BANNER */}
      {isCalling && currentSong && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-amber-500/25 via-neutral-900 to-fuchsia-600/25 border-2 border-amber-400 shadow-2xl shadow-amber-500/30 space-y-3 animate-pulse">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-amber-500 text-black text-xs font-black uppercase tracking-wider animate-bounce">
              🚨 SINGER READY CHECK • ON CALL
            </span>
            <span className="font-mono text-sm font-black text-amber-300 bg-black/60 px-2.5 py-1 rounded-xl border border-amber-500/30">
              ⏱️ {callingSecondsLeft}s left
            </span>
          </div>

          <div>
            <h3 className="text-lg font-black text-white font-display">
              {isMySongCalling ? "YOU'RE UP NEXT ON STAGE!" : `Calling Singer: ${currentSong.singerName}`}
            </h3>
            <p className="text-xs text-amber-200 mt-0.5 font-semibold">
              "{currentSong.songTitle}" by {currentSong.artist}
            </p>
            <p className="text-[11px] text-neutral-300 mt-1">
              Press <strong>Ready to Sing</strong> to auto-start your karaoke track immediately. If no confirmation, your request pauses to the bottom of the queue (10m limit) while background beats keep playing!
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              onClick={() => {
                if (onSingerConfirmReady) onSingerConfirmReady(currentSong.id);
                soundEngine.play('scratch');
              }}
              className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/30 active:scale-95 transition cursor-pointer"
            >
              <span>🎤</span> I'm Ready to Sing! (Auto-Start Track)
            </button>
            <button
              onClick={() => {
                if (onSkipCallingSinger) onSkipCallingSinger(currentSong.id);
              }}
              className="py-2.5 px-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold border border-neutral-700 transition cursor-pointer"
            >
              Pause 10m (At Bar)
            </button>
          </div>
        </div>
      )}

      {/* PAUSED SONG NOTIFICATION BANNER */}
      {myPausedSong && (
        <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-500/40 shadow-lg flex items-center justify-between gap-3 animate-fadeIn">
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-amber-400 block tracking-wider">
              ⏸️ REQUEST PAUSED (AT BOTTOM OF QUEUE)
            </span>
            <p className="text-xs font-bold text-white truncate">"{myPausedSong.songTitle}" by {myPausedSong.artist}</p>
            <span className="text-[10px] text-neutral-400">
              Auto-discards in {Math.max(0, Math.ceil(((myPausedSong.pauseExpiresAt || 0) - Date.now()) / 60000))}m • Tap to resume spot
            </span>
          </div>
          <button
            onClick={() => onResumePausedSong && onResumePausedSong(myPausedSong.id)}
            className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase tracking-wider shrink-0 transition active:scale-95 cursor-pointer"
          >
            Resume Spot
          </button>
        </div>
      )}

      {/* HOST BROADCAST SPECIALS / ANNOUNCEMENT BANNER */}
      {activeAnnouncement && (
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-neutral-900 to-amber-500/20 border border-amber-500/50 shadow-lg flex items-center gap-3 animate-fadeIn">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-black flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4 animate-bounce" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-amber-400 block tracking-wider">
              {activeAnnouncement.category === 'specials' ? '🍸 VENUE SPECIAL' : '📢 HOST ANNOUNCEMENT'}
            </span>
            <p className="text-xs font-bold text-amber-100 leading-snug">{activeAnnouncement.text}</p>
          </div>
        </div>
      )}

      {/* MOBILE GUEST PROFILE / STATUS BAR */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 shadow-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => onViewSingerProfile && onViewSingerProfile(guestPlayerId, guestUsername)}
            className="w-10 h-10 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center font-black text-sm text-white shrink-0 shadow-md cursor-pointer hover:scale-105 transition"
            title="View My Badges & Profile Visits"
          >
            {guestUsername.slice(0, 2).toUpperCase()}
          </button>

          <div className="min-w-0">
            {isEditingName ? (
              <form onSubmit={handleSaveName} className="flex items-center gap-1">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-0.5 text-xs text-white"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-2 py-0.5 rounded-lg bg-fuchsia-600 text-white text-[11px] font-bold"
                >
                  Save
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-white truncate">{guestUsername}</span>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="text-[10px] text-neutral-400 hover:text-white underline"
                >
                  Edit
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
              <span className="text-amber-400 font-bold font-mono">
                {myPlayerScore ? myPlayerScore.score.toLocaleString() : 0} pts
              </span>
              {myPlayerScore?.comboMultiplier && myPlayerScore.comboMultiplier > 1 && (
                <span className="px-1.5 py-0.2 rounded bg-gradient-to-r from-orange-500 to-amber-500 text-black font-black text-[10px] shadow-sm flex items-center gap-0.5 animate-pulse">
                  <Flame className="w-2.5 h-2.5 fill-black" />
                  {myPlayerScore.comboMultiplier.toFixed(1)}x Combo
                </span>
              )}
              {myPlayerScore && myPlayerScore.streak > 1 && (
                <span className="flex items-center gap-0.5 text-orange-400 font-semibold">
                  <Flame className="w-3 h-3 fill-current" /> {myPlayerScore.streak}x Streak
                </span>
              )}
            </div>
          </div>
        </div>

        {/* My Badges, Link History & Room Code */}
        <div className="text-right shrink-0 flex items-center gap-2">
          <button
            onClick={() => {
              setIsLinkHistoryModalOpen(true);
              setClaimError(null);
              setClaimSuccess(null);
            }}
            className={`py-1 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
              isSingerLinked
                ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                : 'bg-cyan-950/80 hover:bg-cyan-900 border-cyan-500/50 text-cyan-300'
            }`}
            title="Link past song history & keys from CompuHost, KaraFun, or DJ record"
          >
            <Key className="w-3 h-3 text-cyan-400" />
            <span>{isSingerLinked ? 'Linked History' : 'Link Past Songs'}</span>
          </button>

          {onViewSingerProfile && (
            <button
              onClick={() => onViewSingerProfile(guestPlayerId, guestUsername)}
              className="py-1 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-amber-300 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
            >
              <Award className="w-3 h-3" /> Badges ({myProfile?.badges?.length || 1})
            </button>
          )}

          <div className="bg-neutral-950 px-2 py-1 rounded-xl border border-neutral-800 text-center">
            <span className="text-[9px] uppercase font-bold text-neutral-500 block">Venue Time</span>
            <span className="text-xs font-mono font-black text-amber-300">
              {new Date(Date.now() + (roomState.venueTimeOffsetMs || 0)).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          <div className="bg-neutral-950 px-2 py-1 rounded-xl border border-neutral-800 text-center">
            <span className="text-[9px] uppercase font-bold text-neutral-500 block">Room</span>
            <span className="text-xs font-mono font-black text-fuchsia-400">#{roomState.roomCode}</span>
          </div>
        </div>
      </div>

      {/* ACTIVE VENUE BANNER */}
      {roomState.activeVenue && (
        <div className="px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <Building2 className="w-4 h-4 text-violet-400 shrink-0" />
            <div>
              <span className="text-slate-400 text-[10px] uppercase font-bold block">Live Venue:</span>
              <span className="font-bold text-white">{roomState.activeVenue.name}</span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-mono text-[10px] font-bold border border-violet-500/30">
            {roomState.activeVenue.city || 'ARENA'}
          </span>
        </div>
      )}

      {/* DEDICATED VENUE SPECIALS & DRINK/FOOD PERKS */}
      {roomState.activeVenue?.promotions && roomState.activeVenue.promotions.filter((p) => p.active).length > 0 && (
        <div className="p-4 rounded-3xl bg-gradient-to-br from-amber-500/10 via-neutral-900 to-yellow-500/10 border border-amber-500/30 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center space-x-1.5">
              <Tag className="w-3.5 h-3.5 text-amber-400" />
              <span>{roomState.activeVenue.name} • Live Specials</span>
            </h4>
            <span className="text-[10px] font-semibold text-amber-400/80 bg-amber-500/20 px-2 py-0.5 rounded-full">
              Show phone to bartender/server
            </span>
          </div>

          <div className="space-y-2">
            {roomState.activeVenue.promotions
              .filter((p) => p.active)
              .map((promo) => (
                <div
                  key={promo.id}
                  className="p-3 rounded-2xl bg-neutral-950/80 border border-amber-500/20 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center space-x-1.5">
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase">
                        {promo.badgeTag || 'Special'}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{promo.title}</span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-0.5">{promo.description}</p>
                  </div>

                  {promo.discountCode && (
                    <div className="text-right shrink-0">
                      <span className="text-[9px] text-neutral-500 uppercase block font-bold">Code</span>
                      <span className="px-2 py-0.5 rounded bg-violet-900/60 text-violet-200 font-mono text-xs font-bold border border-violet-700/60">
                        {promo.discountCode}
                      </span>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 12 VIRTUAL BALLOONS GAME LIVE SPECTATOR & CONTESTANT CARD */}
      {roomState.balloonGameState && roomState.balloonGameState.status !== 'idle' && (
        <div className="bg-neutral-900 border-2 border-pink-500/60 rounded-3xl p-5 shadow-2xl space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-ping" />
              <span className="text-xs font-black uppercase tracking-wider text-pink-400 flex items-center gap-1.5">
                🎈 12 Balloons Barter Game
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40 text-[10px] font-bold uppercase">
              {roomState.balloonGameState.status === 'game_over' ? 'Finished' : 'Live On Stage'}
            </span>
          </div>

          {/* Contestant spotlight */}
          <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-neutral-500 block">Contestant On Stage</span>
              <span className="text-sm font-extrabold text-white">
                {roomState.balloonGameState.contestantName || 'Selecting Contestant...'}
              </span>
              {roomState.balloonGameState.contestantId === guestPlayerId && (
                <span className="ml-2 px-2 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider">
                  ⭐ IT'S YOU!
                </span>
              )}
            </div>

            {roomState.balloonGameState.chosenBalloonId && (() => {
              const b = roomState.balloonGameState.balloons.find(x => x.id === roomState.balloonGameState?.chosenBalloonId);
              if (!b) return null;
              const color = b.colorHex || b.hexColor || '#EF4444';
              return (
                <div className="flex items-center gap-2 text-right">
                  <div
                    className="w-7 h-9 rounded-full shadow-md flex items-center justify-center text-[11px] font-mono font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    #{b.number}
                  </div>
                  <div className="text-left">
                    <span className="text-[9px] uppercase font-bold text-neutral-500 block">Balloon</span>
                    <span className="text-xs font-bold text-pink-300">{b.colorName}</span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Current offer banner */}
          {roomState.balloonGameState.currentPointOffer > 0 && roomState.balloonGameState.status !== 'game_over' && (
            <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/50 text-center space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center justify-center gap-1.5">
                <Coins className="w-3.5 h-3.5" /> Current Host Barter Offer
              </span>
              <div className="text-2xl md:text-3xl font-mono font-black text-amber-300">
                {roomState.balloonGameState.currentPointOffer.toLocaleString()} Venue Points
              </div>
              <div className="flex items-center justify-center gap-3 text-[10px] font-mono text-neutral-400 pt-1">
                <span>Barter #{roomState.balloonGameState.barterCount}/3</span>
                <span>•</span>
                <span>Keeps: {roomState.balloonGameState.keepCount}/3</span>
                <span>•</span>
                <span>Trade: {roomState.balloonGameState.tradeCount > 0 ? 'Used' : 'Ready'}</span>
              </div>
            </div>
          )}

          {/* Traded Away Alert */}
          {roomState.balloonGameState.tradedBalloonPrize && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs">
              <span className="text-rose-400 font-bold block text-[10px] uppercase">💥 Traded Away to the Crowd:</span>
              <span className="text-white font-bold">
                {roomState.balloonGameState.tradedBalloonPrize.prizeName} ({roomState.balloonGameState.tradedBalloonPrize.pointEquivalent || roomState.balloonGameState.tradedBalloonPrize.points || 0} pts)
              </span>
            </div>
          )}

          {/* Game Over Result */}
          {roomState.balloonGameState.status === 'game_over' && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 to-pink-500/20 border border-amber-500/50 text-center space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">🏆 Final Result</span>
              <div className="text-lg font-black text-white">
                {roomState.balloonGameState.acceptedOffer
                  ? `${roomState.balloonGameState.contestantName} won ${roomState.balloonGameState.finalPointsWon?.toLocaleString()} Points!`
                  : `${roomState.balloonGameState.contestantName} won: ${roomState.balloonGameState.finalPrize?.prizeName || 'Grand Prize'}!`}
              </div>
            </div>
          )}

          <p className="text-[11px] text-neutral-400 text-center italic">
            "{roomState.balloonGameState.lastActionMessage}"
          </p>
        </div>
      )}

      {/* REAL-TIME AUDIENCE POLL INTERACTIVE CARD */}
      {activePoll && (
        <div className="bg-neutral-900 border-2 border-fuchsia-500/60 rounded-3xl p-5 shadow-2xl space-y-4 animate-fadeIn">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${activePoll.status === 'active' ? 'bg-emerald-400 animate-ping' : 'bg-red-400'}`} />
              <span className="text-xs font-black uppercase tracking-wider text-fuchsia-400 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" /> Live Audience Poll
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-neutral-400 font-mono">
                {activePoll.totalVotes} {activePoll.totalVotes === 1 ? 'Vote' : 'Votes'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  activePoll.status === 'active'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : 'bg-red-500/20 text-red-400 border border-red-500/40'
                }`}
              >
                {activePoll.status === 'active' ? 'Voting Open' : 'Voting Closed'}
              </span>
            </div>
          </div>

          {/* Question */}
          <h3 className="text-base sm:text-lg font-black text-white leading-tight font-display">
            {activePoll.question}
          </h3>

          {/* Options with real-time percentages and vote tap */}
          <div className="space-y-2.5 pt-1">
            {activePoll.options.map((option, idx) => {
              const myVoteIndex = activePoll.voters ? activePoll.voters[guestPlayerId] : undefined;
              const isSelected = myVoteIndex === idx;
              const votes = activePoll.votes[idx] || 0;
              const percent = activePoll.totalVotes > 0 ? Math.round((votes / activePoll.totalVotes) * 100) : 0;
              const maxVotes = Math.max(...activePoll.votes);
              const isLeading = maxVotes > 0 && votes === maxVotes;
              const isClosed = activePoll.status === 'closed';

              return (
                <button
                  key={idx}
                  disabled={isClosed}
                  onClick={() => {
                    if (!isClosed && onVotePoll) {
                      onVotePoll(idx);
                      soundEngine.play('ding');
                    }
                  }}
                  className={`relative w-full overflow-hidden p-3.5 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'border-fuchsia-400 bg-neutral-950/80 ring-2 ring-fuchsia-500/70 shadow-lg'
                      : 'border-neutral-800 bg-neutral-950/60 hover:border-neutral-700'
                  } ${isClosed ? 'cursor-default' : 'cursor-pointer active:scale-98'}`}
                >
                  {/* Real-time background percentage fill */}
                  <div
                    className={`absolute top-0 left-0 bottom-0 transition-all duration-500 opacity-20 ${
                      POLL_BAR_COLORS[idx % POLL_BAR_COLORS.length]
                    }`}
                    style={{ width: `${percent}%` }}
                  />

                  <div className="relative flex items-center justify-between gap-3 z-10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                          isSelected
                            ? 'bg-fuchsia-500 text-white shadow-md'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className={`text-sm font-bold truncate ${isSelected ? 'text-white' : 'text-neutral-200'}`}>
                        {option}
                      </span>
                      {isSelected && (
                        <span className="shrink-0 flex items-center gap-0.5 text-[10px] font-bold text-fuchsia-300 bg-fuchsia-500/30 px-1.5 py-0.5 rounded-full border border-fuchsia-400/40">
                          <CheckCircle2 className="w-3 h-3" /> You
                        </span>
                      )}
                      {isClosed && isLeading && (
                        <span className="shrink-0 text-[10px] font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded-full border border-amber-400/30">
                          🏆 Winner
                        </span>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-mono font-black text-white">{percent}%</span>
                      <span className="block text-[10px] text-neutral-400 font-mono">
                        {votes} {votes === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {activePoll.status === 'active' && (
            <p className="text-[11px] text-neutral-400 text-center">
              Tap any option to cast or change your vote • Live results display on stage!
            </p>
          )}
        </div>
      )}

      {/* UNIVERSAL ACTIVE GAME ALERT BANNER */}
      {roomState.musicBingoState && roomState.musicBingoState.status !== 'idle' && activeTab !== 'music_bingo' && (
        <div
          onClick={() => setActiveTab('music_bingo')}
          className="p-3.5 rounded-2xl bg-gradient-to-r from-pink-600 via-rose-600 to-purple-600 text-white font-black flex items-center justify-between gap-3 shadow-lg cursor-pointer animate-pulse"
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🎶</span>
            <div>
              <span className="text-xs uppercase tracking-wider block font-black">Singer Bingo Jackpot Active (Round {roomState.musicBingoState.roundNumber})</span>
              <span className="text-[11px] font-bold text-pink-100">
                1 Free 5x5 Card available • Tap to daub tracks and win the JACKPOT!
              </span>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-neutral-950 text-pink-300 text-xs font-black uppercase tracking-wider shrink-0">
            Play Singer Bingo →
          </span>
        </div>
      )}

      {roomState.speedTrapState && roomState.speedTrapState.status === 'question_active' && activeTab !== 'speed_trap' && (
        <div
          onClick={() => setActiveTab('speed_trap')}
          className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-rose-500 to-yellow-400 text-neutral-950 font-black flex items-center justify-between gap-3 shadow-lg cursor-pointer animate-pulse"
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xl">⚡</span>
            <div>
              <span className="text-xs uppercase tracking-wider block">Speed Trap Question Active!</span>
              <span className="text-[11px] font-bold text-neutral-900">
                Points are decaying right now — tap to lock in your multiple choice answer!
              </span>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-neutral-950 text-amber-300 text-xs font-black uppercase tracking-wider shrink-0">
            Play Now →
          </span>
        </div>
      )}

      {roomState.triviaState && roomState.triviaState.status === 'round_active' && activeTab !== 'trivia' && (
        <div
          onClick={() => setActiveTab('trivia')}
          className="p-3 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-bold flex items-center justify-between gap-3 shadow-lg cursor-pointer animate-pulse"
        >
          <div className="flex items-center gap-2">
            <span className="text-xl">🎯</span>
            <div>
              <span className="text-xs uppercase tracking-wider block font-black">Live Trivia Question!</span>
              <span className="text-[11px] text-fuchsia-100">Tap to submit your answer on time!</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-neutral-950 text-fuchsia-300 text-xs font-black shrink-0">
            Answer Now
          </span>
        </div>
      )}

      {/* LIVE STAGE CAM BANNER */}
      {roomState.hostWebcamConfig?.enabled && roomState.hostWebcamConfig.broadcastToGuests && activeTab !== 'stage_cam' && (
        <div
          onClick={() => setActiveTab('stage_cam')}
          className="p-3 rounded-2xl bg-gradient-to-r from-rose-950/80 via-neutral-900 to-rose-950/80 border border-rose-500/40 text-white font-bold flex items-center justify-between gap-3 shadow-lg cursor-pointer animate-fadeIn"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <span className="text-xs uppercase tracking-wider block font-black text-rose-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping" />
                Live Stage &amp; Host Cam
              </span>
              <span className="text-[11px] text-neutral-300">Tap to watch the live singer &amp; host feed from your seat!</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-xs font-black shrink-0">
            Watch Live →
          </span>
        </div>
      )}

      {/* MOBILE TABS NAVIGATION */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-neutral-900 border border-neutral-800 text-xs font-bold overflow-x-auto scrollbar-none">
        {roomState.hostWebcamConfig?.enabled && roomState.hostWebcamConfig.broadcastToGuests && (
          <button
            onClick={() => setActiveTab('stage_cam')}
            className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
              activeTab === 'stage_cam'
                ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white font-black shadow-md shadow-rose-600/30'
                : 'text-rose-400 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="text-xs">Stage Cam</span>
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping ml-0.5" />
          </button>
        )}
        <button
          onClick={() => setActiveTab('music_bingo')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'music_bingo'
              ? 'bg-gradient-to-r from-pink-600 via-rose-600 to-purple-600 text-white font-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🎶</span>
          <span className="text-xs">Singer Bingo</span>
          {roomState.musicBingoState && roomState.musicBingoState.status !== 'idle' && (
            <span className="w-2 h-2 rounded-full bg-pink-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('speed_trap')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'speed_trap'
              ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-yellow-400 text-neutral-950 font-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>⚡</span>
          <span className="text-xs">Speed Trap</span>
          {roomState.speedTrapState && roomState.speedTrapState.status === 'question_active' && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('balloons')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'balloons'
              ? 'bg-gradient-to-r from-red-500 via-pink-500 to-amber-500 text-white font-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🎈</span>
          <span className="text-xs">Balloons</span>
          {roomState.balloonGameState && roomState.balloonGameState.status !== 'idle' && (
            <span className="w-2 h-2 rounded-full bg-pink-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('trivia')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'trivia'
              ? 'bg-fuchsia-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🎯</span>
          <span className="text-xs">Trivia</span>
          {roomState.triviaState && roomState.triviaState.status === 'round_active' && (
            <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('contest')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'contest'
              ? 'bg-rose-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🏆</span>
          <span className="text-xs">Contest</span>
          {roomState.karaokeCompetition?.currentPerformerId && (
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('songs')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            activeTab === 'songs'
              ? 'bg-fuchsia-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🎤</span>
          <span className="text-xs">Songs</span>
        </button>
        <button
          onClick={() => setActiveTab('my_songs')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            activeTab === 'my_songs'
              ? 'bg-gradient-to-r from-red-600 to-fuchsia-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Youtube className="w-3.5 h-3.5 text-red-400" />
          <span className="text-xs">My List</span>
          {savedSongs.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-white text-[9px] font-black font-mono">
              {savedSongs.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('wheel')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'wheel'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black font-bold shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🎡</span>
          <span className="text-xs">Wheel</span>
          {wheelGame?.status === 'waiting_for_spin' && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('wishlist')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer relative ${
            activeTab === 'wishlist'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>✨</span>
          <span className="text-xs">Wishlist</span>
          {songWishlist.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-black text-[9px] font-black">
              {songWishlist.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('cheers')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            activeTab === 'cheers'
              ? 'bg-fuchsia-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>🔥</span>
          <span className="text-xs">Hype</span>
        </button>
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`py-2 px-3 rounded-xl flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            activeTab === 'leaderboard'
              ? 'bg-fuchsia-600 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <span>👑</span>
          <span className="text-xs">Scores</span>
        </button>
      </div>

      {/* MUSIC BINGO GAME SCREEN */}
      {activeTab === 'music_bingo' && (
        <div className="space-y-4">
          <MusicBingoGuest
            bingoState={roomState.musicBingoState}
            playerId={guestPlayerId}
            username={guestUsername}
            userPoints={myPlayerScore?.score ?? 1000}
            onGenerateCard={onGenerateBingoCard || (() => {})}
            onDaubCell={onDaubBingoCell || (() => {})}
            onClaimBingo={onClaimBingo || (() => {})}
            onOpenPromotionsModal={onOpenPromotionsModal || (() => {})}
          />
        </div>
      )}

      {/* SPEED TRAP GAME SCREEN */}
      {activeTab === 'speed_trap' && roomState.speedTrapState && (
        <div className="space-y-4">
          <SpeedTrapGuest
            speedTrapState={roomState.speedTrapState}
            guestPlayerId={guestPlayerId}
            guestUsername={guestUsername}
            onSubmitAnswer={onSubmitSpeedTrapAnswer || (() => {})}
            onCreateTeam={(name, table) => onCreateSpeedTrapTeam && onCreateSpeedTrapTeam(name, table)}
            onJoinTeam={(teamId) => onJoinSpeedTrapTeam && onJoinSpeedTrapTeam(teamId)}
            onLeaveTeam={(teamId) => onLeaveSpeedTrapTeam && onLeaveSpeedTrapTeam(teamId)}
          />
        </div>
      )}

      {/* 12 VIRTUAL BALLOONS GAME SCREEN */}
      {activeTab === 'balloons' && roomState.balloonGameState && (
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-neutral-900 border border-neutral-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🎈</span>
                <div>
                  <h3 className="text-sm font-bold text-white">12 Virtual Balloons Game</h3>
                  <p className="text-[11px] text-neutral-400">
                    Contestant: <strong className="text-amber-400">{roomState.balloonGameState.contestantName || 'Selecting...'}</strong>
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-pink-500/20 text-pink-300 text-[10px] font-black uppercase">
                {roomState.balloonGameState.status}
              </span>
            </div>

            {/* If Current Guest is Contestant and hasn't picked balloon yet */}
            {roomState.balloonGameState.contestantId === guestPlayerId && !roomState.balloonGameState.chosenBalloonId && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3">
                <span className="text-xs font-bold text-amber-300 block">
                  👉 It's your turn! Tap a balloon below to choose your lucky prize:
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {roomState.balloonGameState.balloons.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => onChooseBalloon && onChooseBalloon(b.id)}
                      className="p-3 rounded-2xl flex flex-col items-center gap-1 transition cursor-pointer active:scale-95 border border-white/10"
                      style={{ backgroundColor: b.colorHex || b.hexColor || '#EF4444' }}
                    >
                      <span className="text-lg">🎈</span>
                      <span className="text-[10px] font-black text-white">#{b.number}</span>
                      <span className="text-[9px] font-bold text-white/90 truncate w-full text-center">
                        {b.colorName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Contestant Barter Actions */}
            {roomState.balloonGameState.contestantId === guestPlayerId && roomState.balloonGameState.chosenBalloonId && roomState.balloonGameState.status !== 'game_over' && (
              <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 space-y-3">
                <span className="text-xs font-bold text-white block">Contestant Decision Deck:</span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => onAcceptBalloonBarter && onAcceptBalloonBarter()}
                    disabled={roomState.balloonGameState.currentPointOffer <= 0}
                    className="p-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    Accept Points
                  </button>
                  <button
                    onClick={() => onKeepBalloon && onKeepBalloon()}
                    disabled={roomState.balloonGameState.keepCount >= 3}
                    className="p-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    Keep Balloon ({3 - roomState.balloonGameState.keepCount})
                  </button>
                  <button
                    onClick={() => {
                      const otherB = roomState.balloonGameState?.balloons.find(x => x.id !== roomState.balloonGameState?.chosenBalloonId && !x.isPopped);
                      if (otherB && onTradeBalloon) onTradeBalloon(otherB.id);
                    }}
                    disabled={roomState.balloonGameState.tradeCount >= 1}
                    className="p-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    Trade Balloon
                  </button>
                </div>
              </div>
            )}

            {/* General Audience View */}
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {roomState.balloonGameState.balloons.map((b) => {
                const isChosen = b.id === roomState.balloonGameState?.chosenBalloonId;
                const isTraded = b.id === roomState.balloonGameState?.tradedBalloonId;
                return (
                  <div
                    key={b.id}
                    className={`p-2.5 rounded-2xl text-center space-y-1 border ${
                      isChosen
                        ? 'border-amber-400 ring-2 ring-amber-400/50 bg-neutral-950'
                        : isTraded
                        ? 'border-rose-500 bg-rose-950/30'
                        : 'border-neutral-800 bg-neutral-950'
                    }`}
                  >
                    <div
                      className="w-8 h-10 mx-auto rounded-full shadow-md flex items-center justify-center text-xs font-mono font-bold text-white"
                      style={{ backgroundColor: b.colorHex || b.hexColor || '#EF4444' }}
                    >
                      #{b.number}
                    </div>
                    <span className="text-[10px] font-bold text-white block truncate">{b.colorName}</span>
                    <span className="text-[9px] text-neutral-400 block">
                      {isChosen ? 'Selected' : isTraded ? 'Traded' : 'Sealed'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: INTERACTIVE TRIVIA PAD */}
      {activeTab === 'trivia' && (
        <div className="space-y-4">
          <TriviaStandingsOverlay
            leaderboard={leaderboard}
            triviaStatus={triviaState.status}
            currentUserId={guestPlayerId}
          />

          {currentQuestion ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-lg bg-fuchsia-500/20 text-fuchsia-300 text-xs font-bold">
                  Round {triviaState.roundNumber} • {currentQuestion.topic.replace('_', ' ')}
                </span>
                <span
                  className={`px-3 py-1 rounded-xl font-mono text-sm font-black border ${
                    remainingSec <= 5 && triviaState.status === 'round_active'
                      ? 'bg-red-500/20 border-red-500 text-red-400 animate-pulse'
                      : 'bg-neutral-800 border-neutral-700 text-white'
                  }`}
                >
                  ⏱️ {triviaState.status === 'round_active' ? `${remainingSec}s` : triviaState.status === 'revealed' ? 'Done' : 'Tap to Answer'}
                </span>
              </div>

              {/* COMBO MULTIPLIER NOTIFICATION */}
              {myPlayerScore?.comboMultiplier && myPlayerScore.comboMultiplier > 1 && (
                <div className="flex items-center justify-between p-2.5 rounded-2xl bg-gradient-to-r from-orange-500/20 via-amber-500/20 to-orange-500/20 border border-orange-500/50 text-orange-300 text-xs font-black animate-pulse">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 fill-current text-orange-400" />
                    <span>🔥 {myPlayerScore.comboMultiplier.toFixed(1)}x COMBO MULTIPLIER ACTIVE!</span>
                  </div>
                  <span className="text-[10px] text-amber-200 font-mono">
                    {myPlayerScore.consecutiveCorrect || 2} in a row
                  </span>
                </div>
              )}

              <h3 className="text-base font-bold text-white leading-snug">{currentQuestion.question}</h3>

              {/* 4 Huge Tap Buttons optimized for mobile thumbs */}
              <div className="grid grid-cols-1 gap-2.5 pt-2">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedAnswerIndex === idx;
                  const isRevealed = triviaState.status === 'revealed';
                  const isCorrect = idx === currentQuestion.correctAnswerIndex;

                  let btnStyle = 'border-neutral-800 bg-neutral-950 hover:border-neutral-700 text-neutral-200 cursor-pointer';

                  if (isRevealed) {
                    if (isCorrect) {
                      btnStyle = 'border-emerald-500 bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-500 cursor-default animate-pulse-correct';
                    } else if (isSelected && !isCorrect) {
                      btnStyle = 'border-red-500 bg-red-500/20 text-red-300 cursor-default animate-shake-incorrect';
                    } else {
                      btnStyle = 'border-neutral-800/60 bg-neutral-950/40 text-neutral-500 cursor-default';
                    }
                  } else if (isSelected) {
                    btnStyle = 'border-fuchsia-500 bg-fuchsia-500/30 text-white ring-2 ring-fuchsia-500 cursor-default';
                  }

                  return (
                    <button
                      key={idx}
                      disabled={selectedAnswerIndex !== undefined || isRevealed}
                      onClick={() => handleSelectAnswer(idx)}
                      className={`w-full p-4 rounded-2xl border text-left font-bold text-sm flex items-center gap-3 transition-all active:scale-98 ${btnStyle}`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                          isRevealed && isCorrect
                            ? 'bg-emerald-500 text-black'
                            : isSelected
                            ? 'bg-fuchsia-500 text-white'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="truncate">{option}</span>
                    </button>
                  );
                })}
              </div>

              {selectedAnswerIndex !== undefined && triviaState.status !== 'revealed' && (
                <div className="p-3 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/30 text-center text-xs font-bold text-fuchsia-300">
                  ✨ Option {OPTION_LETTERS[selectedAnswerIndex]} locked in! Speed bonus calculated.
                </div>
              )}

              {triviaState.status === 'revealed' && (
                <div className="p-3 rounded-xl bg-neutral-950 border border-emerald-500/30 text-xs text-neutral-300 text-center space-y-1">
                  <p className="font-bold text-emerald-400">
                    Correct Answer: {currentQuestion.options[currentQuestion.correctAnswerIndex]}
                  </p>
                  <p className="text-neutral-400 italic text-[11px]">{currentQuestion.explanation}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 rounded-3xl bg-neutral-900 border border-dashed border-neutral-800 text-center space-y-2">
              <HelpCircle className="w-10 h-10 mx-auto text-neutral-600" />
              <h3 className="text-sm font-bold text-white">Trivia Standby</h3>
              <p className="text-xs text-neutral-400">
                Waiting for the DJ Host to launch the next round...
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SONGS & LIVE REQUEST QUEUE */}
      {activeTab === 'songs' && (
        <div className="space-y-4">
          {/* SEARCH BAR & AUTO-SUGGEST & FULL CATALOG LINK */}
          <SongRequestSearchDrawer
            onSelectSong={(song) => {
              onSubmitSong({
                songTitle: song.songTitle,
                artist: song.artist,
                genre: song.genre,
                era: song.era,
                singerName: guestUsername,
                singerId: guestPlayerId,
                keyShift: 0,
              });
              soundEngine.play('cheer');
            }}
            onRequestMissingSong={(term) => {
              setWishlistDefaultTitle(term || '');
              setIsWishlistModalOpen(true);
            }}
          />

          {/* QUICK LAUNCHER: SINGER YOUTUBE PLAYLIST IMPORT */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-red-950/50 via-neutral-900 to-fuchsia-950/40 border border-red-500/30 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                <Youtube className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-white truncate">
                  {savedSongs.length > 0
                    ? `My YouTube Song List (${savedSongs.length})`
                    : 'Import Your YouTube Playlist'}
                </p>
                <p className="text-[11px] text-neutral-400 truncate">
                  {savedSongs.length > 0
                    ? 'Tap to browse your saved karaoke tracks or add another URL'
                    : 'Paste a YouTube playlist URL to build your personal song list'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('my_songs')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-red-600 to-fuchsia-600 hover:from-red-500 hover:to-fuchsia-500 text-white text-xs font-bold shrink-0 transition cursor-pointer shadow-md"
            >
              {savedSongs.length > 0 ? 'Open List' : 'Import URL'}
            </button>
          </div>

          <SongQueueList
            currentSong={currentSong}
            queue={songQueue}
            isHost={false}
            currentPlayerId={guestPlayerId}
            onUpvote={onUpvoteSong}
            onOpenRequestModal={() => setIsRequestModalOpen(true)}
            onViewSingerProfile={onViewSingerProfile}
            onSingerConfirmReady={onSingerConfirmReady}
            onResumePausedSong={onResumePausedSong}
            onSkipCallingSinger={onSkipCallingSinger}
          />
        </div>
      )}

      {/* TAB: SINGER PERSONAL YOUTUBE PLAYLIST SONGBOOK */}
      {activeTab === 'my_songs' && (
        <SingerYouTubeSongbook
          singerId={activeSingerId}
          singerName={activeSingerName}
          savedSongs={savedSongs}
          onSavedSongsChange={handleSavedSongsChange}
          onRequestSong={(song) => {
            onSubmitSong(song);
            soundEngine.play('cheer');
          }}
        />
      )}

      {/* TAB: SINGER FORTUNE WHEEL */}
      {activeTab === 'wheel' && (() => {
        const myWinTonight = wheelGame?.nightWinners?.find((w) => w.singerId === guestPlayerId);
        const hasGoldenTicket = Boolean(myWinTonight && myWinTonight.roundNumber < (wheelGame?.totalRounds || 5));
        const isFinalRound = Boolean(wheelGame?.isFinalRound || wheelGame?.roundNumber >= (wheelGame?.totalRounds || 5));

        return (
          <div className="space-y-4 animate-fadeIn">
            {/* GOLDEN TICKET HOLDER BANNER */}
            {hasGoldenTicket && (
              <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/25 via-yellow-500/15 to-amber-500/25 border-2 border-amber-400/80 shadow-lg shadow-amber-500/10 text-center animate-pulse">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider mb-1.5">
                  🎟️ GOLDEN TICKET HOLDER
                </div>
                <h4 className="text-sm font-extrabold text-white">
                  You're in Tonight's Grand Finale Final Spin!
                </h4>
                <p className="text-xs text-amber-200 mt-1">
                  Because you won Round {myWinTonight?.roundNumber} ({myWinTonight?.prizeName}), you are entered onto tonight's Final Wheel for the $100 Cash & VIP Champagne Top Prize!
                </p>
                <p className="text-[10px] font-bold text-amber-300 mt-1.5 uppercase tracking-wider">
                  ⚠️ Stay until the end of the night — the DJ Host will spin for the Grand Champion!
                </p>
              </div>
            )}

            <div className={`bg-neutral-900 border rounded-3xl p-5 shadow-2xl flex flex-col items-center ${
              isFinalRound ? 'border-amber-500/60 shadow-amber-500/10' : 'border-neutral-800'
            }`}>
              <div className="w-full flex items-center justify-between pb-3 mb-2 border-b border-neutral-800">
                <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  {isFinalRound ? '👑 Grand Finale Final Spin' : 'Singer Fortune Wheel'}
                </span>
                <span className="text-[10px] font-mono text-neutral-400 uppercase">
                  {isFinalRound ? 'Spun by Host' : '1 Win Per Person'}
                </span>
              </div>

              <SingerWheel
                wheelState={wheelGame}
                onSpin={() => onSpinWheel && onSpinWheel(guestPlayerId)}
                canSpin={!isFinalRound && isChosenWheelSpinner}
                size="md"
                showPrizeBanner={true}
              />

              {/* Spinner Instruction */}
              <div className="w-full mt-4 p-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-center">
                {isFinalRound ? (
                  <div className="space-y-1.5 py-1">
                    <span className="px-3 py-0.5 rounded-full bg-yellow-400 text-black text-[10px] font-black uppercase tracking-wider inline-block">
                      👑 GRAND FINALE • SPUN BY DJ HOST
                    </span>
                    <p className="text-xs font-bold text-white">
                      All tonight's earlier round winners are entered onto the wheel!
                    </p>
                    <p className="text-[11px] text-amber-300">
                      DJ Host is at the deck spinning to crown the Grand Champion for $100 Cash & VIP Champagne!
                    </p>
                  </div>
                ) : isChosenWheelSpinner ? (
                  <div className="space-y-2">
                    <p className="text-xs font-black text-amber-300 uppercase tracking-wider">
                      👉 IT'S YOUR TURN TO SPIN!
                    </p>
                    <button
                      onClick={() => onSpinWheel && onSpinWheel(guestPlayerId)}
                      disabled={isWheelSpinning}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition cursor-pointer"
                    >
                      PUSH TO SPIN NOW!
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-400">
                    {wheelGame?.chosenSpinner
                      ? `Currently spinning: ${wheelGame.chosenSpinner.singerName}`
                      : 'The DJ host randomly selects registered singers from the cue to spin!'}
                  </p>
                )}
              </div>
            </div>

            {/* PROGRESSIVE PRIZE LADDER ON MOBILE */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-xl">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> Progressive Prize Ladder (Values Climb)
              </h4>
              <div className="space-y-2">
                {wheelGame?.prizeLadder?.map((tier) => {
                  const isFinal = tier.tierNumber === wheelGame.totalRounds;
                  return (
                    <div
                      key={tier.tierNumber}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        tier.tierNumber === wheelGame.roundNumber
                          ? 'bg-amber-500/20 border-amber-500 text-amber-200 font-bold'
                          : isFinal
                          ? 'bg-purple-950/40 border-purple-500/50 text-purple-200 font-bold'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span>{tier.icon}</span>
                        <span className="truncate">R{tier.tierNumber}: {tier.name}</span>
                        {isFinal && (
                          <span className="px-1.5 py-0.5 rounded bg-yellow-400 text-black text-[9px] font-black uppercase">
                            Host Finale
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-amber-400 font-bold shrink-0">{tier.valueEstimate}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* TONIGHT'S WINNERS */}
            {wheelGame?.nightWinners?.length > 0 && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-xl">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> Tonight's Winners & Finalists
                </h4>
                <div className="space-y-1.5">
                  {wheelGame.nightWinners.map((winner, i) => (
                    <div key={winner.id || i} className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-white block truncate">{winner.singerName}</span>
                        <span className="text-[10px] text-emerald-400 block truncate">{winner.prizeName} ({winner.prizeValue})</span>
                      </div>
                      <span className="text-[9px] font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/30 shrink-0">
                        🎟️ Golden Ticket
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: KARAOKE COMPETITION (OFFICIAL JUDGE SECTION OR ANONYMOUS CROWD RATING) */}
      {activeTab === 'contest' && (
        <div className="space-y-4">
          {(() => {
            const comp = roomState.karaokeCompetition;
            if (!comp) return null;

            const myJudge = comp.judges?.find(
              (j) =>
                (j.assignedUserId && j.assignedUserId === guestPlayerId) ||
                (j.assignedUsername && j.assignedUsername.toLowerCase() === guestUsername.toLowerCase()) ||
                (currentUser?.username && j.assignedUsername && j.assignedUsername.toLowerCase() === currentUser.username.toLowerCase())
            );

            const activeContestant = comp.contestants?.find((c) => c.id === comp.currentPerformerId);
            const myJudgeScore = activeContestant && myJudge ? activeContestant.judgeScores?.[myJudge.id] : undefined;
            const hasVotedThisSinger = activeContestant ? !!activeContestant.crowdRatings?.[guestPlayerId] : false;

            return (
              <div className="space-y-4">
                {/* RULES NOTIFICATION BANNER */}
                {comp.rules?.sharedWithEntrants && (
                  <div className="p-3.5 rounded-2xl bg-gradient-to-r from-purple-950/60 via-neutral-900 to-purple-950/60 border border-purple-500/40 flex items-center justify-between gap-3 shadow-lg">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-purple-400 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold text-purple-300 block">
                          OFFICIAL CONTEST RULES BROADCAST
                        </span>
                        <p className="text-xs text-white truncate font-semibold">
                          Host has shared tournament guidelines and scoring rubric
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsRulesModalOpen(true)}
                      className="py-1 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shrink-0 transition cursor-pointer"
                    >
                      Read Rules
                    </button>
                  </div>
                )}

                {/* SCENARIO A: LOGGED-IN OFFICIAL JUDGE SCORING CONSOLE */}
                {myJudge ? (
                  <div className="bg-neutral-900 border-2 border-fuchsia-500/60 rounded-3xl p-5 shadow-2xl space-y-4 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                        <span className="text-xs font-black uppercase tracking-wider text-fuchsia-400 flex items-center gap-1.5">
                          <Award className="w-4 h-4" /> Official Judge #{myJudge.judgeNumber} Console
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 text-[10px] font-bold">
                        {myJudge.title}
                      </span>
                    </div>

                    {activeContestant ? (
                      <div className="space-y-4">
                        {/* Performer Card */}
                        <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-[10px] text-rose-400 uppercase font-black tracking-wider block">
                              NOW ON CENTER STAGE • R{activeContestant.roundNumber}
                            </span>
                            <h3 className="text-base font-black text-white truncate">{activeContestant.singerName}</h3>
                            <p className="text-xs text-neutral-300 truncate">"{activeContestant.songTitle}"</p>
                            <span className="text-[10px] text-neutral-400">{activeContestant.artist} • {activeContestant.vocalGenre}</span>
                          </div>
                          <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-xl shrink-0">
                            🎤
                          </div>
                        </div>

                        {myJudgeScore ? (
                          <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-center space-y-2">
                            <span className="px-3 py-1 rounded-full bg-emerald-500 text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Official Score Submitted
                            </span>
                            <h4 className="text-xl font-black font-mono text-emerald-300">
                              Average: {myJudgeScore.average.toFixed(1)} ★
                            </h4>
                            <p className="text-xs text-neutral-400">
                              P: {myJudgeScore.pitch} | T: {myJudgeScore.tone} | S: {myJudgeScore.stagePresence} | C: {myJudgeScore.songChoice}
                            </p>
                            {myJudgeScore.comments && (
                              <p className="text-xs text-neutral-300 italic">"{myJudgeScore.comments}"</p>
                            )}
                          </div>
                        ) : (
                          /* OFFICIAL 4-RUBRIC SCORING SLIDERS */
                          <div className="space-y-3.5">
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-bold text-white">1. Pitch Accuracy:</span>
                                <span className="font-mono font-black text-fuchsia-400">{judgePitch} / 10</span>
                              </div>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={judgePitch}
                                onChange={(e) => setJudgePitch(Number(e.target.value))}
                                className="w-full accent-fuchsia-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-bold text-white">2. Vocal Tone &amp; Control:</span>
                                <span className="font-mono font-black text-fuchsia-400">{judgeTone} / 10</span>
                              </div>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={judgeTone}
                                onChange={(e) => setJudgeTone(Number(e.target.value))}
                                className="w-full accent-fuchsia-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-bold text-white">3. Stage Presence &amp; Energy:</span>
                                <span className="font-mono font-black text-fuchsia-400">{judgePresence} / 10</span>
                              </div>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={judgePresence}
                                onChange={(e) => setJudgePresence(Number(e.target.value))}
                                className="w-full accent-fuchsia-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-bold text-white">4. Song Choice &amp; Musicality:</span>
                                <span className="font-mono font-black text-fuchsia-400">{judgeSongChoice} / 10</span>
                              </div>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={judgeSongChoice}
                                onChange={(e) => setJudgeSongChoice(Number(e.target.value))}
                                className="w-full accent-fuchsia-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                                Judge Critique / Commentary (Optional):
                              </label>
                              <input
                                type="text"
                                value={judgeComments}
                                onChange={(e) => setJudgeComments(e.target.value)}
                                placeholder="Great dynamics and energy on the chorus..."
                                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white"
                              />
                            </div>

                            {/* Summary & Submit */}
                            <div className="pt-2 flex items-center justify-between gap-3">
                              <div>
                                <span className="text-[10px] text-neutral-400 uppercase font-bold block">Overall Avg:</span>
                                <span className="text-xl font-black font-mono text-emerald-400">
                                  {((judgePitch + judgeTone + judgePresence + judgeSongChoice) / 4).toFixed(1)} ★
                                </span>
                              </div>

                              <button
                                onClick={() => {
                                  if (onSubmitJudgeScore && activeContestant) {
                                    onSubmitJudgeScore(
                                      activeContestant.id,
                                      myJudge.id,
                                      judgePitch,
                                      judgeTone,
                                      judgePresence,
                                      judgeSongChoice,
                                      judgeComments.trim() || undefined
                                    );
                                    soundEngine.play('ding');
                                  }
                                }}
                                className="py-3 px-5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-600 hover:from-fuchsia-500 hover:to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-fuchsia-600/30 active:scale-95 transition cursor-pointer"
                              >
                                Submit Official Judge Score
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-neutral-400 text-xs">
                        No contestant currently on center stage. Stand by for Host cue!
                      </div>
                    )}
                  </div>
                ) : (
                  /* SCENARIO B: AUDIENCE ANONYMOUS CROWD RATING POLL */
                  <div className="bg-neutral-900 border-2 border-cyan-500/50 rounded-3xl p-5 shadow-2xl space-y-4 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                        <span className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                          <Users className="w-4 h-4" /> Anonymous Crowd Rating Poll
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        100% Private Vote
                      </span>
                    </div>

                    {activeContestant ? (
                      <div className="space-y-4">
                        <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-[10px] text-cyan-400 uppercase font-black tracking-wider block">
                              NOW SINGING • ROUND {activeContestant.roundNumber}
                            </span>
                            <h3 className="text-base font-black text-white truncate">{activeContestant.singerName}</h3>
                            <p className="text-xs text-neutral-300 truncate">"{activeContestant.songTitle}"</p>
                            <span className="text-[10px] text-neutral-400">{activeContestant.artist} • {activeContestant.vocalGenre}</span>
                          </div>
                          <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-xl shrink-0">
                            🎤
                          </div>
                        </div>

                        {hasVotedThisSinger ? (
                          <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/40 text-center space-y-1.5 animate-fadeIn">
                            <span className="px-3 py-1 rounded-full bg-cyan-500 text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Anonymous Vote Recorded!
                            </span>
                            <p className="text-xs text-neutral-300 font-medium">
                              Your rating has been tallied into the Live Crowd Score on the main stage screen.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-neutral-300 font-bold">Select Your Rating:</span>
                              <span className="text-sm font-black font-mono text-cyan-300">
                                {crowdRating} of 10 Stars ★
                              </span>
                            </div>

                            {/* 1 to 10 Quick Tap Grid */}
                            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                <button
                                  key={num}
                                  onClick={() => setCrowdRating(num)}
                                  className={`py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                                    crowdRating === num
                                      ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg ring-2 ring-cyan-400'
                                      : 'bg-neutral-950 text-neutral-300 border border-neutral-800 hover:border-neutral-700'
                                  }`}
                                >
                                  {num}
                                </button>
                              ))}
                            </div>

                            {/* Quick Reaction Hype Tags */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {['🔥 Goosebumps!', '✨ Flawless Tone', '⚡ Electric Energy', '👏 Standing Ovation'].map(
                                (tag) => (
                                  <button
                                    key={tag}
                                    onClick={() => {
                                      if (onSendReaction) onSendReaction(tag.slice(0, 2));
                                      soundEngine.play('cheer');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300 hover:border-cyan-500 transition cursor-pointer"
                                  >
                                    {tag}
                                  </button>
                                )
                              )}
                            </div>

                            <button
                              onClick={() => {
                                if (onSubmitCrowdRating && activeContestant) {
                                  onSubmitCrowdRating(activeContestant.id, crowdRating);
                                  setHasVotedCrowd(true);
                                  soundEngine.play('ding');
                                }
                              }}
                              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-sm uppercase tracking-wider shadow-lg shadow-cyan-500/30 active:scale-95 transition cursor-pointer flex items-center justify-center gap-2"
                            >
                              <span>⭐</span> Cast Anonymous Rating ({crowdRating}/10)
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-neutral-400 text-xs">
                        No contestant currently on stage. Audience voting will open when the performance starts!
                      </div>
                    )}
                  </div>
                )}

                {/* TOURNAMENT ROUNDS & PRIZES SUMMARY CARD */}
                <div className="p-4 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-400" /> Contest Prizes &amp; Rewards
                    </h4>
                    <button
                      onClick={() => setIsRulesModalOpen(true)}
                      className="text-xs text-purple-400 hover:text-purple-300 underline font-bold"
                    >
                      View Rules Handbook
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {comp.prizes?.slice(0, 4).map((pz) => (
                      <div key={pz.place} className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span>{pz.icon}</span>
                          <span className="font-bold text-white truncate">{pz.title}</span>
                        </div>
                        <span className="text-amber-400 font-mono text-[11px] block mt-0.5">{pz.reward}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: 3-MONTH AI SONG WISHLIST */}
      {activeTab === 'wishlist' && (
        <SongWishlistManager
          wishlist={songWishlist}
          isHost={false}
          currentPlayerId={guestPlayerId}
          onUpvote={onUpvoteWishlist || (() => {})}
          onOpenWishlistModal={() => {
            setWishlistDefaultTitle('');
            setIsWishlistModalOpen(true);
          }}
        />
      )}

      {/* TAB 4: LIVE HYPE & CHEER PAD */}
      {activeTab === 'cheers' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
          <div className="text-center">
            <h3 className="text-base font-bold text-white font-display">Live Stage Hype Pad</h3>
            <p className="text-xs text-neutral-400">
              Tap reactions to float emojis across the Big Screen and cheer for performers!
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
            {[
              { emoji: '🔥', label: 'Pure Fire', sound: 'airhorn' },
              { emoji: '🎤', label: 'Mic Drop', sound: 'cheer' },
              { emoji: '👏', label: 'Applause', sound: 'cheer' },
              { emoji: '🌟', label: 'Superstar', sound: 'fanfare' },
              { emoji: '❤️', label: 'Big Love', sound: 'ding' },
              { emoji: '🕺', label: 'Dance Time', sound: 'scratch' },
            ].map((item) => (
              <button
                key={item.emoji}
                onClick={() => {
                  onSendReaction(item.emoji);
                  soundEngine.play(item.sound);
                }}
                className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-fuchsia-500 active:scale-95 transition flex flex-col items-center justify-center gap-1 shadow-md cursor-pointer"
              >
                <span className="text-3xl animate-bounce">{item.emoji}</span>
                <span className="text-xs font-bold text-neutral-300">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-neutral-950 text-center text-[11px] text-neutral-400 border border-neutral-800/80">
            🎉 Every reaction is broadcast in real-time to the Stage Screen and Host Desk!
          </div>

          {/* Live Stream Chat to DJ Host Canvas */}
          {onSendStreamChat && (
            <div className="pt-3 border-t border-neutral-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  Live Stream Chat to DJ Host
                </h4>
                <span className="text-[10px] font-mono text-neutral-400">
                  {(roomState.liveStreamStudio?.chatMessages || []).length} msgs
                </span>
              </div>

              {(roomState.liveStreamStudio?.chatMessages || []).length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {(roomState.liveStreamStudio?.chatMessages || []).slice(-6).map((msg) => (
                    <div
                      key={msg.id}
                      className={`px-3 py-1.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                        msg.acknowledged
                          ? 'bg-emerald-950/25 border-emerald-500/30'
                          : 'bg-neutral-950 border-neutral-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-cyan-300 mr-1.5">
                          {msg.senderHandle || msg.senderName}:
                        </span>
                        <span className="text-neutral-200 break-words">{msg.text}</span>
                      </div>
                      {msg.acknowledged && (
                        <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                          ✓ Ack
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = guestStreamChatInput.trim();
                  if (!text) return;
                  onSendStreamChat({
                    senderName: guestUsername || 'Guest Viewer',
                    text,
                    source: 'viewer',
                  });
                  setGuestStreamChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={guestStreamChatInput}
                  onChange={(e) => setGuestStreamChatInput(e.target.value)}
                  placeholder="Send a live message to the DJ host..."
                  maxLength={180}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-cyan-500 text-xs text-white placeholder-neutral-500 outline-none"
                />
                <button
                  type="submit"
                  disabled={!guestStreamChatInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: LEADERBOARDS & MONTHLY PRIZES */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-4">
          {/* Switcher: Tonight's Trivia vs Monthly Championship */}
          <div className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-neutral-900 border border-neutral-800">
            <button
              onClick={() => setScoreViewMode('tonight')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                scoreViewMode === 'tonight'
                  ? 'bg-fuchsia-600 text-white shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Tonight's Trivia Scores
            </button>
            <button
              onClick={() => setScoreViewMode('monthly')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                scoreViewMode === 'monthly'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Monthly Prize Championship
            </button>
          </div>

          {scoreViewMode === 'tonight' ? (
            <Leaderboard players={leaderboard} currentPlayerId={guestPlayerId} />
          ) : (
            <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-white font-display">
                    {roomState.monthlyChampionship?.currentMonth || 'October 2026'} Championship
                  </h3>
                  <p className="text-xs text-neutral-400">Monthly Member Leaderboard &amp; Cash Prizes</p>
                </div>
                <button
                  onClick={() => setIsMonthlyModalOpen(true)}
                  className="py-1 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase transition cursor-pointer"
                >
                  View Full Ladder
                </button>
              </div>

              {/* Top 5 Monthly Standings */}
              <div className="space-y-2">
                {roomState.monthlyChampionship?.monthlyLeaderboard?.slice(0, 5).map((entry, idx) => (
                  <div
                    key={entry.userId}
                    className="flex items-center justify-between p-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-lg font-black flex items-center justify-center text-[10px] ${
                        idx === 0 ? 'bg-amber-400 text-black' : idx === 1 ? 'bg-slate-300 text-black' : idx === 2 ? 'bg-amber-700 text-white' : 'bg-neutral-800 text-neutral-400'
                      }`}>
                        {idx + 1}
                      </span>
                      <span className="font-bold text-white">{entry.username}</span>
                      {entry.userId === guestPlayerId && (
                        <span className="px-1.5 py-0.2 rounded bg-fuchsia-500/20 text-fuchsia-300 text-[9px] font-bold">YOU</span>
                      )}
                    </div>
                    <span className="font-mono font-bold text-amber-400">{entry.monthlyPoints.toLocaleString()} pts</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* LIVE HOST & STAGE WEBCAM SCREEN */}
      {activeTab === 'stage_cam' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-rose-400" />
                <span>Live Stage Camera Feed</span>
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black uppercase border border-rose-500/40">
              ON AIR
            </span>
          </div>

          {/* Live Mobile Video Container */}
          <div className="relative aspect-video bg-neutral-950 rounded-2xl border border-neutral-800 overflow-hidden shadow-xl flex items-center justify-center">
            {roomState.hostWebcamConfig?.sourceType === 'url_stream' && roomState.hostWebcamConfig.streamUrl ? (
              <video
                src={roomState.hostWebcamConfig.streamUrl}
                autoPlay
                playsInline
                controls
                className="w-full h-full object-cover"
                style={{
                  filter: WEBCAM_STAGE_FILTERS[roomState.hostWebcamConfig.activeFilter]?.css || 'none',
                  transform: roomState.hostWebcamConfig.isMirrored ? 'scaleX(-1)' : 'none',
                }}
              />
            ) : (
              <div className="text-center p-6 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-rose-400">
                  <Video className="w-6 h-6 animate-pulse" />
                </div>
                <h4 className="text-xs font-bold text-white">
                  {roomState.hostWebcamConfig?.deviceName || 'Live Stage Cam'}
                </h4>
                <p className="text-[11px] text-neutral-400 max-w-xs">
                  Broadcasting live from the DJ host console to venue screens and mobile guests.
                </p>
                <div className="pt-2">
                  <span className="px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono text-cyan-300">
                    📍 {roomState.activeVenue?.name || 'Main Stage Lounge'}
                  </span>
                </div>
              </div>
            )}

            <div className="absolute top-2 left-2 flex items-center gap-1.5 pointer-events-none">
              <span className="px-2 py-0.5 rounded-full bg-rose-600/90 text-white font-mono text-[9px] font-black tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                STAGE CAM
              </span>
            </div>
          </div>

          {/* Stage Audience Cheer & Reactions Bar */}
          <div className="bg-neutral-950 p-3 rounded-2xl border border-neutral-800 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-neutral-400">Send Stage Cheer:</span>
            <div className="flex items-center gap-1.5">
              {['🔥', '👏', '🎤', '❤️', '🙌', '🎉'].map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => onSendReaction(emoji)}
                  className="w-8 h-8 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-center text-base transition active:scale-90 cursor-pointer"
                  title={`Send ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* RULES HANDBOOK MODAL */}
      {isRulesModalOpen && roomState.karaokeCompetition?.rules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-purple-400" /> Official Competition Rules &amp; Rubric
              </h3>
              <button
                onClick={() => setIsRulesModalOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 font-mono text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap">
              {roomState.karaokeCompetition.rules.text}
            </div>
            <div className="p-4 border-t border-neutral-800 bg-neutral-950 text-right">
              <button
                onClick={() => setIsRulesModalOpen(false)}
                className="py-1.5 px-4 rounded-xl bg-purple-600 text-white text-xs font-bold"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MONTHLY PRIZE MODAL */}
      {roomState.monthlyChampionship && (
        <MonthlyPrizeModal
          isOpen={isMonthlyModalOpen}
          onClose={() => setIsMonthlyModalOpen(false)}
          monthlyState={roomState.monthlyChampionship}
          isHost={false}
          currentUserId={guestPlayerId}
        />
      )}

      {/* Request Song Modal */}
      <RequestSongModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        onSubmitSong={onSubmitSong}
        defaultSingerName={activeSingerName}
        defaultSingerId={activeSingerId}
        savedSongs={savedSongs}
        onSavedSongsChange={handleSavedSongsChange}
      />

      {/* Song Wishlist Modal */}
      <SongWishlistModal
        isOpen={isWishlistModalOpen}
        onClose={() => setIsWishlistModalOpen(false)}
        onSubmitWishlist={(item) => {
          if (onSubmitWishlist) {
            onSubmitWishlist(item);
          }
        }}
        defaultTitle={wishlistDefaultTitle}
      />

      {/* LINK SINGER HISTORY & ACTIVATION CODE MODAL */}
      {isLinkHistoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-neutral-900 border border-cyan-500/40 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp">
            {/* Modal Header */}
            <div className="p-4 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white font-display">
                    Link Your Migrated Song History
                  </h3>
                  <p className="text-[10px] text-neutral-400">
                    Instant access to your past favorites and key pitch adjustments
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsLinkHistoryModalOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center text-xs transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Linked Status or Code Input */}
              {isSingerLinked && linkedProfile ? (
                <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" /> Successfully Linked Account
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-neutral-900 px-2 py-0.5 rounded text-cyan-300 border border-neutral-800">
                      Code: {linkedProfile.activationCode || 'CP-LINKED'}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">{linkedProfile.username}</h4>
                    <p className="text-xs text-neutral-400">
                      Location: {linkedProfile.location || 'Main Venue'} • {linkedProfile.performances.length} songs in record
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Did your host migrate your songs from CompuHost, KaraFun, or SongbookDB? Enter your 6-character activation code (e.g. <strong className="text-cyan-300">CP-8492</strong>) or the email passcode you received to link your song history:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={claimCodeInput}
                      onChange={(e) => setClaimCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. CP-8492 or OTP"
                      className="flex-1 px-3 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800 font-mono text-sm tracking-wider text-cyan-300 placeholder-neutral-600 focus:outline-none focus:border-cyan-500 uppercase font-black"
                    />
                    <button
                      disabled={isClaiming || !claimCodeInput.trim()}
                      onClick={() => handleClaimCode()}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer shrink-0 shadow-md"
                    >
                      {isClaiming ? 'Linking...' : 'Link History'}
                    </button>
                  </div>

                  {claimError && (
                    <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-800/80 text-[11px] text-red-300 flex items-center gap-1.5">
                      <span>⚠️</span> {claimError}
                    </div>
                  )}

                  {claimSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-800/80 text-[11px] text-emerald-300 flex items-center gap-1.5">
                      <span>✓</span> {claimSuccess}
                    </div>
                  )}
                </div>
              )}

              {/* SAVED HISTORICAL SONGS LIST WITH 1-CLICK QUEUE & KEY SHIFT */}
              {linkedProfile && linkedProfile.performances && linkedProfile.performances.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-neutral-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span>🎵</span> Your Saved Songs ({linkedProfile.performances.length})
                    </span>
                    <span className="text-[10px] text-neutral-500">Tap to request with key</span>
                  </div>

                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {linkedProfile.performances.map((perf) => (
                      <div
                        key={perf.id}
                        className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 transition flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <h5 className="font-bold text-xs text-white truncate">{perf.songTitle}</h5>
                          <p className="text-[11px] text-neutral-400 truncate">
                            {perf.artist} {perf.location && `• 📍 ${perf.location}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {perf.keyShift !== 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-amber-300 font-mono font-bold text-[10px]">
                              Key {perf.keyShift > 0 ? `+${perf.keyShift}` : perf.keyShift}
                            </span>
                          )}
                          <button
                            onClick={() => {
                              onSubmitSong({
                                songTitle: perf.songTitle,
                                artist: perf.artist,
                                singerName: linkedProfile.username || guestUsername,
                                singerId: guestPlayerId,
                                keyShift: perf.keyShift || 0,
                                genre: perf.genre || 'Karaoke',
                                notes: `History track from ${perf.location || 'past venue'} (Key ${perf.keyShift || 0})`,
                              });
                              setIsLinkHistoryModalOpen(false);
                            }}
                            className="py-1 px-2.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer hover:scale-105 shadow-sm"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Queue</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Host Efficiency Advice note */}
              <div className="p-3 rounded-2xl bg-neutral-950/80 border border-neutral-800 text-[11px] text-neutral-400 leading-relaxed">
                <strong className="text-white block mb-0.5">💡 Instant QR Scan:</strong>
                You can also ask the host at the DJ booth to show your personal QR code. Scanning it with your phone camera takes only 1 second and permanently remembers you across every show!
              </div>
            </div>

            <div className="p-3.5 border-t border-neutral-800 bg-neutral-950 flex justify-end">
              <button
                onClick={() => setIsLinkHistoryModalOpen(false)}
                className="py-1.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
