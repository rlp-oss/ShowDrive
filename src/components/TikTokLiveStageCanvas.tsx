import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  LiveStreamBackdropMode,
  LiveStreamStudioState,
  RoomState,
  SongRequest,
} from '../types';
import {
  Music2,
  Gift,
  Users,
  Mic,
  Volume2,
  VolumeX,
  Trophy,
  Sparkles,
  Radio,
} from 'lucide-react';
import { LiveStreamChatOverlay } from './LiveStreamChatOverlay';

export const DEFAULT_LIVE_STREAM_STUDIO: LiveStreamStudioState = {
  masterMode: 'venue',
  streamTitle: 'Live Karaoke & Requests Night',
  hostHandle: '@showdrivelive',
  backdropMode: 'studio_dark',
  audioRouting: 'host_studio',
  giftGoal: {
    enabled: true,
    title: 'Next Encore Song Unlock',
    giftLabel: 'Roses',
    currentCount: 0,
    targetCount: 25,
    rewardText: 'Unlock VIP Duet / Encore Request',
  },
  activeShoutout: null,
  ticker: {
    enabled: true,
    text: 'Drop your karaoke request in the app or scan the QR code · Tap & share the live to unlock our next goal!',
    speed: 'normal',
  },
  overlays: {
    showNowPlaying: true,
    showUpNext: true,
    showQrJoin: true,
    showGiftGoal: true,
    showActiveGame: true,
    showStreamHeader: true,
    showLiveChat: true,
  },
  chatMessages: [],
  updatedAt: 0,
};

function extractYouTubeId(song: SongRequest | null): string | null {
  if (!song) return null;
  if (song.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(song.youtubeId.trim())) {
    return song.youtubeId.trim();
  }
  const candidates = [song.streamUrl].filter(Boolean) as string[];
  for (const raw of candidates) {
    const match = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/);
    if (match?.[1]) return match[1];
  }
  return null;
}

interface TikTokLiveStageCanvasProps {
  roomState: RoomState;
  isCleanOutput?: boolean;
  showSafeZoneGuides?: boolean;
  backdropOverride?: LiveStreamBackdropMode;
  audioEnabledOverride?: boolean;
  playerReloadKey?: number;
  onAcknowledgeChatMessage?: (
    messageId: string,
    options?: { acknowledged?: boolean; pin?: boolean; triggerShoutout?: boolean }
  ) => void;
  onDeleteChatMessage?: (messageId: string) => void;
}

export const TikTokLiveStageCanvas: React.FC<TikTokLiveStageCanvasProps> = ({
  roomState,
  isCleanOutput = false,
  showSafeZoneGuides = false,
  backdropOverride,
  audioEnabledOverride,
  playerReloadKey = 0,
  onAcknowledgeChatMessage,
  onDeleteChatMessage,
}) => {
  const studio = roomState.liveStreamStudio || DEFAULT_LIVE_STREAM_STUDIO;
  const effectiveBackdrop: LiveStreamBackdropMode = backdropOverride || studio.backdropMode || 'studio_dark';

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Determine whether this canvas instance should play audio unmuted (prevents double-audio echo)
  const shouldPlayAudio = useMemo(() => {
    if (typeof audioEnabledOverride === 'boolean') return audioEnabledOverride;
    if (isCleanOutput) return studio.audioRouting === 'obs_stage';
    return studio.audioRouting === 'host_studio';
  }, [audioEnabledOverride, isCleanOutput, studio.audioRouting]);

  const currentSong = roomState.currentSong;
  const activeYouTubeId = extractYouTubeId(currentSong);
  const upNextSongs = useMemo(
    () =>
      (roomState.songQueue || [])
        .filter((s) => s.status === 'pending' || s.status === 'calling_singer')
        .slice(0, 2),
    [roomState.songQueue]
  );

  const activeShoutout =
    studio.activeShoutout && studio.activeShoutout.expiresAt > nowMs ? studio.activeShoutout : null;

  const goalPct = Math.min(
    100,
    Math.round(
      ((studio.giftGoal.currentCount || 0) / Math.max(1, studio.giftGoal.targetCount || 1)) * 100
    )
  );
  const goalReached = studio.giftGoal.currentCount >= studio.giftGoal.targetCount;

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?view=guest&room=${encodeURIComponent(roomState.roomCode || 'PULSE')}`
      : 'https://showdrive.ca/?view=guest';

  const backdropStyle: React.CSSProperties =
    effectiveBackdrop === 'transparent'
      ? { backgroundColor: 'transparent' }
      : effectiveBackdrop === 'chroma_green'
        ? { backgroundColor: '#00FF00' }
        : effectiveBackdrop === 'chroma_blue'
          ? { backgroundColor: '#0000FF' }
          : { backgroundColor: '#090B10' };

  const isKeyedBackdrop = effectiveBackdrop !== 'studio_dark';

  // Active game overlay summary (Poll, Trivia, or Wheel)
  const activePoll = roomState.activePoll;
  const activeTrivia =
    roomState.triviaState &&
    (roomState.triviaState.status === 'round_active' || roomState.triviaState.status === 'revealed')
      ? roomState.triviaState
      : null;
  const activeWheel =
    roomState.wheelGameState &&
    (roomState.wheelGameState.status === 'spinning' ||
      roomState.wheelGameState.status === 'landed' ||
      roomState.wheelGameState.status === 'winner_declared')
      ? roomState.wheelGameState
      : null;

  const micTalkoverActive = Boolean(roomState.autopilotConfig?.talkoverDuckingActive);

  // Build YouTube embed URL with deterministic mute flag to prevent echo
  const ytEmbedUrl = activeYouTubeId
    ? `https://www.youtube.com/embed/${activeYouTubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&mute=${
        shouldPlayAudio ? 0 : 1
      }`
    : null;

  return (
    <div
      style={backdropStyle}
      className={`relative overflow-hidden select-none text-white ${
        isCleanOutput
          ? 'w-full h-screen max-w-[56.25vh] mx-auto'
          : 'w-full aspect-[9/16] max-h-[760px] mx-auto rounded-2xl border border-white/10'
      }`}
    >
      {/* Subtle studio atmosphere only on dark studio backdrop */}
      {!isKeyedBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(217,70,239,0.14),transparent_52%),radial-gradient(circle_at_80%_72%,rgba(6,182,212,0.10),transparent_48%)]"
        />
      )}

      {/* SAFE-ZONE GUIDES (HOST PREVIEW ONLY — NEVER RENDERED ON CLEAN OBS OUTPUT) */}
      {!isCleanOutput && showSafeZoneGuides && (
        <div className="pointer-events-none absolute inset-0 z-30">
          {/* Top 12%: TikTok Host Pill & Viewer Counter */}
          <div className="absolute top-0 left-0 right-0 h-[12%] bg-amber-500/12 border-b border-dashed border-amber-400/70 flex items-center justify-center">
            <span className="text-[10px] font-mono font-semibold text-amber-200 bg-black/75 px-2 py-0.5 rounded">
              TikTok Top UI Zone (Host Name · Viewers · Top)
            </span>
          </div>
          {/* Right 16%: TikTok Like / Comment / Gift / Share Buttons */}
          <div className="absolute top-[12%] bottom-[28%] right-0 w-[16%] bg-amber-500/12 border-l border-dashed border-amber-400/70 flex items-center justify-center">
            <span className="text-[9px] font-mono font-semibold text-amber-200 bg-black/75 px-1.5 py-0.5 rounded -rotate-90 whitespace-nowrap">
              TikTok Action Rail
            </span>
          </div>
          {/* Bottom 28%: TikTok Live Chat & Comment Box */}
          <div className="absolute bottom-0 left-0 right-0 h-[28%] bg-amber-500/12 border-t border-dashed border-amber-400/70 flex items-center justify-center">
            <span className="text-[10px] font-mono font-semibold text-amber-200 bg-black/75 px-2 py-0.5 rounded">
              TikTok Live Chat &amp; Gift Overlay Zone
            </span>
          </div>
        </div>
      )}

      {/* UNOBSTRUCTED TIKTOK SAFE BROADCAST REGION (top 12.5% to bottom 28.5%, right margin 16.5% when guides active or clean layout) */}
      <div className="relative z-10 h-full w-full flex flex-col justify-between pt-[13%] pb-[29%] pl-3.5 pr-[17%]">
        {/* TOP SAFE BAND: Stream Title + Host Handle + Mic Hot Indicator */}
        <div className="space-y-2">
          {studio.overlays.showStreamHeader && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/75 border border-white/15 backdrop-blur-sm">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {studio.streamTitle || 'Live Karaoke & Requests'}
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-neutral-300 font-mono tabular-nums">
                  <span className="truncate">{studio.hostHandle || '@showdrivelive'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Room {roomState.roomCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-2.5 h-2.5 text-cyan-400" />
                    {roomState.connectedClientsCount}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {micTalkoverActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                    <Mic className="w-2.5 h-2.5" />
                    MIC ON
                  </span>
                )}
                {!isCleanOutput && (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-mono ${
                      shouldPlayAudio ? 'text-emerald-300' : 'text-neutral-400'
                    }`}
                    title={shouldPlayAudio ? 'Audio output active on this screen' : 'Audio routed to OBS/Pop-Out window'}
                  >
                    {shouldPlayAudio ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* TIMED VIEWER SHOUTOUT BANNER */}
          {activeShoutout && (
            <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-700/95 via-rose-600/95 to-amber-600/95 border border-white/25 shadow-lg">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-amber-100">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {activeShoutout.badge}
                </span>
                <span className="font-mono tabular-nums">
                  {Math.max(1, Math.ceil((activeShoutout.expiresAt - nowMs) / 1000))}s
                </span>
              </div>
              <p className="text-xs font-extrabold text-white truncate mt-0.5">
                {activeShoutout.viewerName}
              </p>
              <p className="text-[11px] text-white/90 leading-snug line-clamp-2">
                {activeShoutout.message}
              </p>
            </div>
          )}
        </div>

        {/* CENTER STAGE: EMBEDDED VIDEO / KARAOKE PLAYER + ACTIVE GAME OVERLAY */}
        <div className="space-y-2 my-auto">
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black/90 border border-white/15 shadow-xl">
            {ytEmbedUrl ? (
              <iframe
                key={`${activeYouTubeId}_${shouldPlayAudio ? 'unmuted' : 'muted'}_${playerReloadKey}`}
                src={ytEmbedUrl}
                title={currentSong ? `${currentSong.songTitle} - ${currentSong.artist}` : 'ShowDrive Live Player'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : currentSong ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-neutral-900 via-neutral-950 to-fuchsia-950/60">
                <Music2 className="w-7 h-7 text-fuchsia-400 mb-2" />
                <p className="text-sm font-bold text-white line-clamp-1">{currentSong.songTitle}</p>
                <p className="text-xs text-neutral-300 line-clamp-1">{currentSong.artist}</p>
                <p className="text-[11px] text-cyan-300 font-medium mt-2">
                  Singer: {currentSong.singerName}
                </p>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-neutral-950/95">
                <Radio className="w-6 h-6 text-neutral-500 mb-1.5" />
                <p className="text-xs font-semibold text-neutral-200">Stream Player Standby</p>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Queue or load any YouTube karaoke track to broadcast here
                </p>
              </div>
            )}

            {/* Measured contrast scrim + Now Playing lower third */}
            {studio.overlays.showNowPlaying && currentSong && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/90 via-black/65 to-transparent">
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-fuchsia-300 leading-none">
                      Now Playing · {currentSong.singerName}
                    </p>
                    <p className="text-xs font-bold text-white truncate mt-0.5">
                      {currentSong.songTitle} — {currentSong.artist}
                    </p>
                  </div>
                  {currentSong.keyShift !== 0 && (
                    <span className="text-[10px] font-mono tabular-nums text-cyan-300 shrink-0">
                      Key {currentSong.keyShift > 0 ? `+${currentSong.keyShift}` : currentSong.keyShift}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* COMPACT ACTIVE CROWD GAME OVERLAY (POLL / TRIVIA / WHEEL) */}
          {studio.overlays.showActiveGame && activePoll && (
            <div className="p-2.5 rounded-xl bg-black/80 border border-cyan-500/40 backdrop-blur-sm space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-cyan-300">
                <span>Live Viewer Poll</span>
                <span className="font-mono tabular-nums">
                  {activePoll.totalVotes || (activePoll.votes || []).reduce((sum, v) => sum + v, 0)} votes
                </span>
              </div>
              <p className="text-xs font-bold text-white leading-snug">{activePoll.question}</p>
              <div className="space-y-1">
                {activePoll.options.slice(0, 4).map((optText, idx) => {
                  const total = Math.max(
                    1,
                    activePoll.totalVotes || (activePoll.votes || []).reduce((s, v) => s + v, 0)
                  );
                  const count = activePoll.votes?.[idx] || 0;
                  const pct = Math.round((count / total) * 100);
                  return (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px] text-neutral-200">
                        <span className="truncate">{optText}</span>
                        <span className="font-mono tabular-nums text-cyan-300">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-cyan-400 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {studio.overlays.showActiveGame && !activePoll && activeTrivia && activeTrivia.currentQuestion && (
            <div className="p-2.5 rounded-xl bg-black/80 border border-fuchsia-500/40 backdrop-blur-sm space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-fuchsia-300">
                <span className="truncate">
                  {activeTrivia.currentQuestion.customTopicLabel || 'Live Trivia'} · Round {activeTrivia.roundNumber}
                </span>
                <span className="font-mono tabular-nums shrink-0 ml-2">
                  {activeTrivia.status === 'revealed' ? 'Answer Revealed' : `${activeTrivia.answersCount} answered`}
                </span>
              </div>
              <p className="text-xs font-bold text-white leading-snug">
                {activeTrivia.currentQuestion.question}
              </p>
              <div className="grid grid-cols-2 gap-1">
                {activeTrivia.currentQuestion.options.slice(0, 4).map((opt, idx) => {
                  const isCorrect =
                    activeTrivia.status === 'revealed' &&
                    idx === activeTrivia.currentQuestion?.correctAnswerIndex;
                  return (
                    <div
                      key={idx}
                      className={`px-2 py-1 rounded text-[10px] truncate border ${
                        isCorrect
                          ? 'bg-emerald-600/35 border-emerald-400 text-emerald-100 font-bold'
                          : 'bg-white/5 border-white/10 text-neutral-200'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}. {opt}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {studio.overlays.showActiveGame && !activePoll && !activeTrivia && activeWheel && (
            <div className="p-2.5 rounded-xl bg-black/80 border border-amber-500/45 backdrop-blur-sm flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-amber-300">
                  {activeWheel.status === 'spinning' ? 'Fortune Wheel Spinning Live...' : 'Fortune Wheel Winner'}
                </p>
                <p className="text-xs font-bold text-white truncate">
                  {activeWheel.winningCandidate?.singerName || activeWheel.chosenSpinner?.singerName || 'Selecting Winner'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* LOWER SAFE BAND: Live Stream Chat Overlay + Gift Goal + Up Next + Viewer QR + Ticker */}
        <div className="space-y-2">
          {/* LIVE STREAM CHAT OVERLAY (INCOMING VIEWER INTERACTIONS + ON-CANVAS HOST ACK) */}
          {studio.overlays.showLiveChat !== false && (
            <LiveStreamChatOverlay
              messages={studio.chatMessages || []}
              isCleanOutput={isCleanOutput}
              maxVisible={isCleanOutput ? 5 : 4}
              onAcknowledgeMessage={onAcknowledgeChatMessage}
              onDeleteMessage={onDeleteChatMessage}
            />
          )}

          {/* LIVE GIFT GOAL PROGRESS BAR */}
          {studio.overlays.showGiftGoal && studio.giftGoal.enabled && (
            <div className="px-3 py-2 rounded-xl bg-black/75 border border-white/15 backdrop-blur-sm space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold text-white inline-flex items-center gap-1 truncate">
                  <Gift className={`w-3 h-3 shrink-0 ${goalReached ? 'text-emerald-400' : 'text-rose-400'}`} />
                  <span className="truncate">{studio.giftGoal.title}</span>
                </span>
                <span className={`font-mono tabular-nums font-bold shrink-0 ${goalReached ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {studio.giftGoal.currentCount}/{studio.giftGoal.targetCount} {studio.giftGoal.giftLabel}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    goalReached ? 'bg-emerald-400' : 'bg-gradient-to-r from-rose-500 to-amber-400'
                  }`}
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              {studio.giftGoal.rewardText && (
                <p className="text-[10px] text-neutral-300 truncate">
                  {goalReached ? `Goal Unlocked: ${studio.giftGoal.rewardText}` : `Reward: ${studio.giftGoal.rewardText}`}
                </p>
              )}
            </div>
          )}

          {/* UP NEXT + COMPACT VIEWER QR ROW */}
          {(studio.overlays.showUpNext || studio.overlays.showQrJoin) && (
            <div className="flex items-stretch gap-2">
              {studio.overlays.showUpNext && (
                <div className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-black/75 border border-white/15 backdrop-blur-sm space-y-1">
                  <p className="text-[10px] font-semibold text-neutral-400">Up Next Queue</p>
                  {upNextSongs.length > 0 ? (
                    upNextSongs.map((s, idx) => (
                      <div key={s.id} className="flex items-center justify-between gap-1.5 text-[10px]">
                        <span className="truncate text-white font-medium">
                          <span className="font-mono text-fuchsia-300 mr-1">{idx + 1}.</span>
                          {s.songTitle}
                        </span>
                        <span className="text-neutral-400 truncate max-w-[68px] shrink-0">
                          {s.singerName}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[10px] text-neutral-400">
                      Queue open — viewers can request songs now
                    </p>
                  )}
                </div>
              )}

              {studio.overlays.showQrJoin && (
                <div className="px-2 py-1.5 rounded-xl bg-black/85 border border-white/15 flex items-center gap-2 shrink-0">
                  <div className="p-1 bg-white rounded-lg">
                    <QRCodeSVG value={joinUrl} size={44} level="M" includeMargin={false} />
                  </div>
                  <div className="text-left leading-tight">
                    <span className="text-[9px] text-neutral-400 block">Request / Play</span>
                    <span className="text-xs font-mono font-black tracking-wider text-cyan-300 block">
                      {roomState.roomCode}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SHOUTOUT / INFO TICKER */}
          {studio.ticker.enabled && studio.ticker.text.trim() && (
            <div className="px-2.5 py-1.5 rounded-lg bg-black/80 border border-white/10 overflow-hidden">
              <p className="text-[10px] text-neutral-200 truncate font-medium">
                {studio.ticker.text}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
