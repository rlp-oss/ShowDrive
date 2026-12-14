import React, { useState, useMemo } from 'react';
import {
  HostSubscriptionStatus,
  LiveStreamAudioRouting,
  LiveStreamBackdropMode,
  LiveStreamChatSource,
  LiveStreamStudioState,
  RoomState,
  SongRequest,
  SongStatus,
  SoundEffectTrigger,
  TriviaTopic,
  User,
} from '../types';
import { DEFAULT_LIVE_STREAM_STUDIO, TikTokLiveStageCanvas } from './TikTokLiveStageCanvas';
import { soundEngine } from '../utils/audio';
import {
  Radio,
  Search,
  Play,
  SkipForward,
  CheckCircle2,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Copy,
  Check,
  Eye,
  EyeOff,
  Gift,
  Sparkles,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Sliders,
  Gamepad2,
  Youtube,
  Link2,
  RefreshCw,
  Plus,
  RotateCcw,
  Trophy,
  BarChart3,
  HelpCircle,
  Lock,
  MessageSquare,
  Send,
  Pin,
  CheckCheck,
  X,
} from 'lucide-react';

interface YouTubeSearchResultItem {
  videoId: string;
  title: string;
  artist: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSec?: number;
  url: string;
}

interface TikTokLiveHostStudioProps {
  roomState: RoomState;
  currentUser: User | null;
  currentSubscription?: HostSubscriptionStatus;
  onUpdateStudio: (patch: Partial<LiveStreamStudioState>) => void;
  onIncrementGiftGoal: (delta: number, reset?: boolean) => void;
  onTriggerShoutout: (payload: { viewerName: string; message: string; badge?: string; durationSec?: number }) => void;
  onClearShoutout: () => void;
  onSubmitSong: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onLoadToDeck: (payload: { songId?: string; song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>; autoplay?: boolean }) => void;
  onUpdateSongStatus: (songId: string, status: SongStatus) => void;
  onReorderQueue: (songId: string, direction: 'up' | 'down') => void;
  onRemoveSong: (songId: string) => void;
  onSetMicTalkover: (active: boolean) => void;
  onTriggerSound: (sound: SoundEffectTrigger['name']) => void;
  onStartPoll: (question: string, options: string[]) => void;
  onClosePoll: () => void;
  onClearPoll: () => void;
  onStartWheelGame: () => void;
  onSpinWheel: (initiatedBy: string) => void;
  onResetWheelGame: () => void;
  onStartTriviaQuestion: (topic?: TriviaTopic) => void;
  onRevealTriviaAnswer: () => void;
  onNextTriviaRound: () => void;
  onResetTrivia: () => void;
  onOpenSubscriptionModal: () => void;
  onSendStreamChat?: (payload: {
    senderName: string;
    senderHandle?: string;
    text: string;
    source?: LiveStreamChatSource;
    badge?: string;
  }) => void;
  onAcknowledgeStreamChat?: (
    messageId: string,
    options?: { acknowledged?: boolean; pin?: boolean; triggerShoutout?: boolean }
  ) => void;
  onDeleteStreamChat?: (messageId: string) => void;
  onClearStreamChat?: () => void;
  onRequestLibraryTrackLoad?: (item: import('./HostTrackLoadModal').PendingLibraryTrackLoad) => void;
}

const STREAM_SOUND_PADS: { id: SoundEffectTrigger['name']; label: string; keyHint: string }[] = [
  { id: 'airhorn', label: 'Airhorn', keyHint: '1' },
  { id: 'cheer', label: 'Crowd Cheer', keyHint: '2' },
  { id: 'drumroll', label: 'Drumroll', keyHint: '3' },
  { id: 'fanfare', label: 'Fanfare', keyHint: '4' },
  { id: 'ding', label: 'Correct Ding', keyHint: '5' },
  { id: 'buzzer', label: 'Buzzer', keyHint: '6' },
  { id: 'scratch', label: 'DJ Scratch', keyHint: '7' },
  { id: 'clock', label: 'Timer Tick', keyHint: '8' },
];

export const TikTokLiveHostStudio: React.FC<TikTokLiveHostStudioProps> = ({
  roomState,
  currentUser,
  currentSubscription,
  onUpdateStudio,
  onIncrementGiftGoal,
  onTriggerShoutout,
  onClearShoutout,
  onSubmitSong,
  onLoadToDeck,
  onUpdateSongStatus,
  onReorderQueue,
  onRemoveSong,
  onSetMicTalkover,
  onTriggerSound,
  onStartPoll,
  onClosePoll,
  onClearPoll,
  onStartWheelGame,
  onSpinWheel,
  onResetWheelGame,
  onStartTriviaQuestion,
  onRevealTriviaAnswer,
  onNextTriviaRound,
  onResetTrivia,
  onOpenSubscriptionModal,
  onSendStreamChat,
  onAcknowledgeStreamChat,
  onDeleteStreamChat,
  onClearStreamChat,
  onRequestLibraryTrackLoad,
}) => {
  const studio = roomState.liveStreamStudio || DEFAULT_LIVE_STREAM_STUDIO;

  // Monitor & OBS output local UI controls
  const [showSafeZoneGuides, setShowSafeZoneGuides] = useState(true);
  const [copiedObsUrl, setCopiedObsUrl] = useState(false);
  const [playerReloadKey, setPlayerReloadKey] = useState(0);
  const [directorTab, setDirectorTab] = useState<'overlays' | 'chat' | 'audio' | 'games'>('overlays');

  // Live Stream Chat Director state
  const [chatFilter, setChatFilter] = useState<'all' | 'pending' | 'pinned'>('all');
  const [chatComposerMode, setChatComposerMode] = useState<'host' | 'tiktok' | 'gift'>('host');
  const [chatComposerSender, setChatComposerSender] = useState('');
  const [chatComposerBadge, setChatComposerBadge] = useState('');
  const [chatComposerText, setChatComposerText] = useState('');
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);

  // Left column: YouTube Search & URL Import
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'karaoke' | 'music'>('karaoke');
  const [searchResults, setSearchResults] = useState<YouTubeSearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [urlImportMessage, setUrlImportMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Right column: Shoutout form & Poll form
  const [shoutoutViewer, setShoutoutViewer] = useState('');
  const [shoutoutMessage, setShoutoutMessage] = useState('');
  const [shoutoutBadge, setShoutoutBadge] = useState('Top Gifter');
  const [pollQuestion, setPollQuestion] = useState('Which genre should we sing next?');
  const [pollOptionsText, setPollOptionsText] = useState('90s Throwbacks, Country Hits, Pop Anthems, Rock Classics');
  const [streamTriviaTopic, setStreamTriviaTopic] = useState('');
  const [isGeneratingStreamTrivia, setIsGeneratingStreamTrivia] = useState(false);
  const [streamTriviaError, setStreamTriviaError] = useState<string | null>(null);
  const [isSfxMuted, setIsSfxMuted] = useState(soundEngine.getMuted());

  const chatMessages = studio.chatMessages || [];
  const pendingAckCount = useMemo(
    () => chatMessages.filter((m) => m.source !== 'host' && !m.acknowledged).length,
    [chatMessages]
  );
  const filteredChatMessages = useMemo(() => {
    const ordered = [...chatMessages].reverse();
    if (chatFilter === 'pending') return ordered.filter((m) => m.source !== 'host' && !m.acknowledged);
    if (chatFilter === 'pinned') return ordered.filter((m) => m.pinned);
    return ordered;
  }, [chatMessages, chatFilter]);

  const chatWebhookUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/api/livestream/chat';
    return `${window.location.origin}/api/livestream/chat`;
  }, []);

  const handleCopyWebhookUrl = () => {
    navigator.clipboard.writeText(chatWebhookUrl).catch(() => {});
    setCopiedWebhookUrl(true);
    setTimeout(() => setCopiedWebhookUrl(false), 2000);
  };

  const handleSubmitChatComposer = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatComposerText.trim();
    if (!text || !onSendStreamChat) return;
    const isHostReply = chatComposerMode === 'host';
    onSendStreamChat({
      senderName: isHostReply
        ? currentUser?.username || studio.hostHandle || 'DJ Host'
        : chatComposerSender.trim() || (chatComposerMode === 'gift' ? '@top_gifter' : '@live_viewer'),
      senderHandle: isHostReply
        ? studio.hostHandle || undefined
        : chatComposerSender.trim().startsWith('@')
          ? chatComposerSender.trim()
          : undefined,
      text,
      source: chatComposerMode,
      badge: chatComposerBadge.trim() || (chatComposerMode === 'gift' ? 'Gift' : undefined),
    });
    setChatComposerText('');
  };

  const isEntitled = Boolean(
    currentSubscription?.active &&
      (currentSubscription.accessLimits?.liveStreamingMode ??
        ['free_trial', 'creator_streamer', 'pro_dj', 'business_venue'].includes(currentSubscription.tier))
  );

  const pendingQueue = useMemo(
    () => (roomState.songQueue || []).filter((s) => s.status === 'pending' || s.status === 'calling_singer'),
    [roomState.songQueue]
  );

  const obsBrowserSourceUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const bgParam =
      studio.backdropMode === 'chroma_green'
        ? 'chroma-green'
        : studio.backdropMode === 'chroma_blue'
          ? 'chroma-blue'
          : studio.backdropMode === 'transparent'
            ? 'transparent'
            : 'studio';
    const audioParam = studio.audioRouting === 'obs_stage' ? '1' : '0';
    return `${window.location.origin}/?view=tiktok-stage&bg=${bgParam}&audio=${audioParam}&room=${encodeURIComponent(
      roomState.roomCode || 'PULSE'
    )}`;
  }, [roomState.roomCode, studio.audioRouting, studio.backdropMode]);

  const handleCopyObsUrl = () => {
    if (!obsBrowserSourceUrl) return;
    navigator.clipboard.writeText(obsBrowserSourceUrl).catch(() => {});
    setCopiedObsUrl(true);
    setTimeout(() => setCopiedObsUrl(false), 2200);
  };

  const handleSearchYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setSearchError(null);
    const token = localStorage.getItem('pulsebeat_token') || '';
    try {
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(q)}&mode=${searchMode}&limit=8`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSearchError(data.error || 'Could not search YouTube right now.');
        setSearchResults([]);
        return;
      }
      setSearchResults(Array.isArray(data.results) ? data.results : []);
    } catch {
      setSearchError('Could not reach YouTube search service.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleImportYouTubeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = youtubeUrlInput.trim();
    if (!url) return;
    setIsImportingUrl(true);
    setUrlImportMessage(null);
    const token = localStorage.getItem('pulsebeat_token') || '';
    try {
      const res = await fetch('/api/streaming/parse-playlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url, platform: 'youtube' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        setUrlImportMessage({
          type: 'err',
          text: data.error || 'Could not import that YouTube karaoke/music URL.',
        });
        return;
      }
      const tracksToQueue = data.tracks.slice(0, 10);
      tracksToQueue.forEach((t: { title: string; artist?: string; youtubeId?: string; externalUrl?: string }) => {
        onSubmitSong({
          singerName: currentUser?.username || 'Stream Host',
          songTitle: t.title,
          artist: t.artist || 'YouTube Karaoke',
          keyShift: 0,
          genre: 'Karaoke',
          era: 'Live Stream',
          youtubeId: t.youtubeId,
          streamUrl: t.externalUrl,
          source: 'youtube',
        });
      });
      setYoutubeUrlInput('');
      setUrlImportMessage({
        type: 'ok',
        text: `Added ${tracksToQueue.length} track${tracksToQueue.length > 1 ? 's' : ''} to your live stream queue.`,
      });
    } catch {
      setUrlImportMessage({ type: 'err', text: 'Network error while importing URL.' });
    } finally {
      setIsImportingUrl(false);
    }
  };

  const handlePlayNextFromQueue = () => {
    if (roomState.currentSong) {
      onUpdateSongStatus(roomState.currentSong.id, 'completed');
    }
    const next = pendingQueue[0];
    if (next) {
      onLoadToDeck({ songId: next.id, autoplay: true });
    }
  };

  const handleFireShoutout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shoutoutViewer.trim() && !shoutoutMessage.trim()) return;
    onTriggerShoutout({
      viewerName: shoutoutViewer.trim() || 'VIP Supporter',
      message: shoutoutMessage.trim() || 'Thank you for supporting the live stream!',
      badge: shoutoutBadge.trim() || 'Top Supporter',
      durationSec: 15,
    });
    setShoutoutViewer('');
    setShoutoutMessage('');
  };

  const handleLaunchPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = pollOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (!pollQuestion.trim() || opts.length < 2) return;
    onStartPoll(pollQuestion.trim(), opts);
  };

  // Subscription Gate for Party Pass / One Week Pass / Free Accounts
  if (!isEntitled) {
    return (
      <div className="max-w-2xl mx-auto my-8 p-8 rounded-2xl bg-[#11151E] border border-white/10 text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-400">
            Live Streaming Mode · Creator · Pro DJ · Business · 14-Day Free Trial
          </p>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Unlock Standalone TikTok Live Streaming Mode
          </h2>
          <p className="text-sm text-neutral-400 leading-relaxed max-w-lg mx-auto">
            Run a dedicated 9:16 vertical player, TikTok UI safe-zone guides, live gift goals, viewer shoutout tickers, soundboard pads, and transparent OBS browser sources. Included with Home Streaming &amp; Creator ($24.99/mo), Pro DJ, Commercial Business, or the 14-Day Free Trial.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenSubscriptionModal}
            className="px-5 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
          >
            Start 14-Day Free Trial or Upgrade Plan
          </button>
        </div>
      </div>
    );
  }

  const micTalkoverActive = Boolean(roomState.autopilotConfig?.talkoverDuckingActive);

  return (
    <div className="w-full space-y-4 text-neutral-100">
      {/* TOP BROADCAST OUTPUT & OBS TOOLBAR (Single-Elevation, Clean Controls) */}
      <div className="p-3.5 rounded-2xl bg-[#11151E] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-white flex items-center gap-2 whitespace-nowrap">
            <Radio className="w-4 h-4 text-rose-500" />
            TikTok Live Host Studio
          </span>
          <span className="text-neutral-500" aria-hidden="true">·</span>
          <span className="text-neutral-400 font-mono tabular-nums whitespace-nowrap">
            Room {roomState.roomCode}
          </span>
          <span className="text-neutral-500" aria-hidden="true">·</span>
          <span className="text-neutral-400 font-mono tabular-nums whitespace-nowrap">
            {roomState.connectedClientsCount} connected
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Audio Routing Toggle (Prevents Double-Audio Echo) */}
          <div className="flex items-center p-0.5 rounded-xl bg-black/50 border border-white/10 text-[11px]">
            <button
              type="button"
              onClick={() => onUpdateStudio({ audioRouting: 'host_studio' as LiveStreamAudioRouting })}
              className={`px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
                studio.audioRouting === 'host_studio'
                  ? 'bg-neutral-800 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Audio: Studio
            </button>
            <button
              type="button"
              onClick={() => onUpdateStudio({ audioRouting: 'obs_stage' as LiveStreamAudioRouting })}
              className={`px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
                studio.audioRouting === 'obs_stage'
                  ? 'bg-neutral-800 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Audio: OBS Window
            </button>
          </div>

          {/* Safe Zone Guides Toggle */}
          <button
            type="button"
            onClick={() => setShowSafeZoneGuides((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              showSafeZoneGuides
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                : 'bg-black/40 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            {showSafeZoneGuides ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>TikTok Safe Zones</span>
          </button>

          {/* Copy OBS Browser Source URL */}
          <button
            type="button"
            onClick={handleCopyObsUrl}
            className="px-3 py-1.5 rounded-xl bg-black/40 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            {copiedObsUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedObsUrl ? 'OBS URL Copied' : 'Copy OBS Browser URL'}</span>
          </button>

          {/* Pop Out Clean 9:16 Capture Window */}
          <a
            href={obsBrowserSourceUrl || '/?view=tiktok-stage'}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Pop Out Clean 9:16</span>
          </a>
        </div>
      </div>

      {/* MAIN 3-COLUMN TIKTOK BROADCAST WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (4 COLS): LIVE SONG QUEUE + YOUTUBE SEARCH & URL DECK */}
        <section className="xl:col-span-4 rounded-2xl bg-[#11151E] border border-white/10 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h3 className="text-sm font-bold text-white">Live Queue &amp; Player Deck</h3>
              <p className="text-xs text-neutral-400 font-mono tabular-nums">
                {pendingQueue.length} queued · {roomState.currentSong ? 'On Air' : 'Standby'}
              </p>
            </div>
            <button
              type="button"
              onClick={handlePlayNextFromQueue}
              disabled={pendingQueue.length === 0}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Play Next</span>
            </button>
          </div>

          {/* Built-in YouTube Karaoke/Music Search */}
          <form onSubmit={handleSearchYouTube} className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-neutral-200 flex items-center gap-1.5">
                <Youtube className="w-3.5 h-3.5 text-rose-500" />
                YouTube Karaoke Search
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/50 border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSearchMode('karaoke')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    searchMode === 'karaoke' ? 'bg-neutral-800 text-white' : 'text-neutral-400'
                  }`}
                >
                  Karaoke
                </button>
                <button
                  type="button"
                  onClick={() => setSearchMode('music')}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                    searchMode === 'music' ? 'bg-neutral-800 text-white' : 'text-neutral-400'
                  }`}
                >
                  Music
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search artist or song title..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{isSearching ? '...' : 'Find'}</span>
              </button>
            </div>
          </form>

          {searchError && (
            <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-xl px-3 py-2">
              {searchError}
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {searchResults.map((item) => (
                <div
                  key={item.videoId}
                  className="p-2 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-neutral-400 truncate">{item.channelTitle || item.artist}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const songPayload = {
                          singerName: currentUser?.username || 'Stream Host',
                          songTitle: item.title,
                          artist: item.artist || item.channelTitle || 'YouTube',
                          keyShift: 0,
                          genre: searchMode === 'karaoke' ? 'Karaoke' : 'Music',
                          era: 'YouTube',
                          youtubeId: item.videoId,
                          streamUrl: item.url,
                          source: 'youtube' as const,
                        };
                        if (onRequestLibraryTrackLoad) {
                          onRequestLibraryTrackLoad({
                            librarySource: 'Live Stream Search',
                            defaultAction: 'deck',
                            formatLabel: 'YOUTUBE',
                            song: songPayload,
                          });
                        } else {
                          onLoadToDeck({ song: songPayload, autoplay: true });
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[11px] font-bold cursor-pointer"
                      title="Load track to cue or deck"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const songPayload = {
                          singerName: currentUser?.username || 'Stream Host',
                          songTitle: item.title,
                          artist: item.artist || item.channelTitle || 'YouTube',
                          keyShift: 0,
                          genre: searchMode === 'karaoke' ? 'Karaoke' : 'Music',
                          era: 'YouTube',
                          youtubeId: item.videoId,
                          streamUrl: item.url,
                          source: 'youtube' as const,
                        };
                        if (onRequestLibraryTrackLoad) {
                          onRequestLibraryTrackLoad({
                            librarySource: 'Live Stream Search',
                            defaultAction: 'queue',
                            formatLabel: 'YOUTUBE',
                            song: songPayload,
                          });
                        } else {
                          onSubmitSong(songPayload);
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold cursor-pointer"
                      title="Add to stream queue"
                    >
                      + Queue
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Direct YouTube URL / Playlist Paste */}
          <form onSubmit={handleImportYouTubeUrl} className="space-y-1.5 pt-2 border-t border-white/10">
            <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-cyan-400" />
              Paste YouTube Karaoke / Playlist URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={youtubeUrlInput}
                onChange={(e) => setYoutubeUrlInput(e.target.value)}
                placeholder="https://youtube.com/watch?v=... or playlist URL"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isImportingUrl || !youtubeUrlInput.trim()}
                className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                {isImportingUrl ? 'Loading...' : 'Import'}
              </button>
            </div>
            {urlImportMessage && (
              <p
                className={`text-[11px] ${
                  urlImportMessage.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {urlImportMessage.text}
              </p>
            )}
          </form>

          {/* Active Live Queue List */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-neutral-200">Active Song Queue</span>
              {roomState.currentSong && (
                <button
                  type="button"
                  onClick={() => onUpdateSongStatus(roomState.currentSong!.id, 'completed')}
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Finish Current
                </button>
              )}
            </div>

            {pendingQueue.length === 0 ? (
              <div className="p-4 rounded-xl bg-black/30 border border-white/5 text-center text-xs text-neutral-400">
                No queued songs yet. Search YouTube above or have viewers scan the QR code to submit requests.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {pendingQueue.map((song, idx) => (
                  <div
                    key={song.id}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        <span className="font-mono text-fuchsia-300 mr-1.5">{idx + 1}.</span>
                        {song.songTitle}
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {song.artist} · {song.singerName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadToDeck({ songId: song.id, autoplay: true })}
                        className="p-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white cursor-pointer"
                        title="Load and play now"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderQueue(song.id, 'up')}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 text-neutral-300 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderQueue(song.id, 'down')}
                        disabled={idx === pendingQueue.length - 1}
                        className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 text-neutral-300 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSong(song.id)}
                        className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-600/80 text-neutral-400 hover:text-white cursor-pointer"
                        title="Remove from queue"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CENTER COLUMN (4 COLS): EMBEDDED 9:16 VERTICAL LIVE MONITOR */}
        <section className="xl:col-span-4 rounded-2xl bg-[#11151E] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div>
              <h3 className="text-sm font-bold text-white">9:16 Live Stream Monitor</h3>
              <p className="text-[11px] text-neutral-400">
                Live preview · Audio routed to{' '}
                <span className="text-neutral-200 font-semibold">
                  {studio.audioRouting === 'host_studio' ? 'Host Studio' : 'OBS Pop-Out'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlayerReloadKey((k) => k + 1)}
              className="px-2.5 py-1.5 rounded-lg bg-black/50 hover:bg-neutral-800 border border-white/10 text-[11px] font-semibold text-neutral-300 flex items-center gap-1 cursor-pointer"
              title="Reload embedded player stream"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reload</span>
            </button>
          </div>

          <TikTokLiveStageCanvas
            roomState={roomState}
            isCleanOutput={false}
            showSafeZoneGuides={showSafeZoneGuides}
            playerReloadKey={playerReloadKey}
            onAcknowledgeChatMessage={(messageId, options) => {
              onAcknowledgeStreamChat?.(messageId, options);
              if (options?.acknowledged !== false && !options?.triggerShoutout) {
                soundEngine.play('ding');
              }
            }}
            onDeleteChatMessage={onDeleteStreamChat}
          />

          {/* Quick Backdrop Selector for OBS Browser Source */}
          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-neutral-400 font-medium">OBS / Pop-Out Backdrop Mode</span>
              <span className="font-mono text-neutral-500">1080×1920 Portrait</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[11px]">
              {(
                [
                  { id: 'studio_dark', label: 'Dark Studio' },
                  { id: 'transparent', label: 'Transparent' },
                  { id: 'chroma_green', label: 'Chroma Green' },
                  { id: 'chroma_blue', label: 'Chroma Blue' },
                ] as { id: LiveStreamBackdropMode; label: string }[]
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => onUpdateStudio({ backdropMode: bg.id })}
                  className={`py-1.5 px-2 rounded-lg border font-semibold transition cursor-pointer whitespace-nowrap ${
                    studio.backdropMode === bg.id
                      ? 'bg-cyan-600/20 border-cyan-400 text-cyan-200'
                      : 'bg-black/40 border-white/10 text-neutral-400 hover:text-white'
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (4 COLS): STREAM DIRECTOR CONTROLS (OVERLAYS / AUDIO / GAMES) */}
        <section className="xl:col-span-4 rounded-2xl bg-[#11151E] border border-white/10 p-4 space-y-4">
          {/* Segmented Director Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/50 border border-white/10 text-[11px]">
            <button
              type="button"
              onClick={() => setDirectorTab('overlays')}
              className={`py-2 px-1.5 rounded-lg font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                directorTab === 'overlays' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Overlays</span>
            </button>
            <button
              type="button"
              onClick={() => setDirectorTab('chat')}
              className={`py-2 px-1.5 rounded-lg font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap relative ${
                directorTab === 'chat' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
              <span>Chat</span>
              {pendingAckCount > 0 && (
                <span className="px-1 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-mono tabular-nums leading-tight">
                  {pendingAckCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDirectorTab('audio')}
              className={`py-2 px-1.5 rounded-lg font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                directorTab === 'audio' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => setDirectorTab('games')}
              className={`py-2 px-1.5 rounded-lg font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                directorTab === 'games' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              <span>Games</span>
            </button>
          </div>

          {/* TAB 1: OVERLAYS, GIFT GOALS & SHOUTOUT TICKER */}
          {directorTab === 'overlays' && (
            <div className="space-y-4">
              {/* Stream Header Identity */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-neutral-400">Stream Title</label>
                  <input
                    type="text"
                    value={studio.streamTitle}
                    onChange={(e) => onUpdateStudio({ streamTitle: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-neutral-400">TikTok Handle</label>
                  <input
                    type="text"
                    value={studio.hostHandle}
                    onChange={(e) => onUpdateStudio({ hostHandle: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Live Gift Goal Controller */}
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-rose-400" />
                    Viewer Gift Goal
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                    {studio.giftGoal.currentCount} / {studio.giftGoal.targetCount} {studio.giftGoal.giftLabel}
                  </span>
                </div>

                {/* Quick Live Gift Increment Buttons */}
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 5, 10, 50].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => onIncrementGiftGoal(delta)}
                      className="py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 font-mono font-bold text-xs cursor-pointer"
                    >
                      +{delta}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onIncrementGiftGoal(0, true)}
                    className="py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    title="Reset gift counter to 0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={studio.giftGoal.title}
                    onChange={(e) =>
                      onUpdateStudio({ giftGoal: { ...studio.giftGoal, title: e.target.value } })
                    }
                    placeholder="Goal Title"
                    className="col-span-2 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={studio.giftGoal.targetCount}
                    onChange={(e) =>
                      onUpdateStudio({
                        giftGoal: {
                          ...studio.giftGoal,
                          targetCount: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        },
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                    title="Goal Target"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={studio.giftGoal.giftLabel}
                    onChange={(e) =>
                      onUpdateStudio({ giftGoal: { ...studio.giftGoal, giftLabel: e.target.value } })
                    }
                    placeholder="Gift Name (e.g. Roses)"
                    className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="text"
                    value={studio.giftGoal.rewardText}
                    onChange={(e) =>
                      onUpdateStudio({ giftGoal: { ...studio.giftGoal, rewardText: e.target.value } })
                    }
                    placeholder="Goal Reward"
                    className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Timed Viewer Shoutout Launcher */}
              <form onSubmit={handleFireShoutout} className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Fire Live Viewer Shoutout
                  </span>
                  {studio.activeShoutout && (
                    <button
                      type="button"
                      onClick={onClearShoutout}
                      className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer"
                    >
                      Clear Active
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={shoutoutViewer}
                    onChange={(e) => setShoutoutViewer(e.target.value)}
                    placeholder="@viewer_username"
                    className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                  />
                  <input
                    type="text"
                    value={shoutoutBadge}
                    onChange={(e) => setShoutoutBadge(e.target.value)}
                    placeholder="Badge (e.g. Galaxy Gifter)"
                    className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={shoutoutMessage}
                    onChange={(e) => setShoutoutMessage(e.target.value)}
                    placeholder="Shoutout message on screen..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Trigger
                  </button>
                </div>
              </form>

              {/* Ticker & Overlay Visibility Switches */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white">Bottom Stream Ticker</label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStudio({ ticker: { ...studio.ticker, enabled: !studio.ticker.enabled } })
                    }
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                      studio.ticker.enabled ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {studio.ticker.enabled ? 'Visible' : 'Hidden'}
                  </button>
                </div>
                <input
                  type="text"
                  value={studio.ticker.text}
                  onChange={(e) => onUpdateStudio({ ticker: { ...studio.ticker, text: e.target.value } })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                />

                <div className="grid grid-cols-2 gap-1.5 pt-2">
                  {(
                    [
                      { key: 'showStreamHeader', label: 'Stream Header' },
                      { key: 'showNowPlaying', label: 'Now Playing' },
                      { key: 'showUpNext', label: 'Up Next Queue' },
                      { key: 'showGiftGoal', label: 'Gift Goal Bar' },
                      { key: 'showQrJoin', label: 'Viewer QR + Code' },
                      { key: 'showActiveGame', label: 'Game Overlays' },
                      { key: 'showLiveChat', label: 'Live Chat Overlay' },
                    ] as const
                  ).map((item) => {
                    const active = item.key === 'showLiveChat'
                      ? studio.overlays.showLiveChat !== false
                      : Boolean(studio.overlays[item.key]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          onUpdateStudio({
                            overlays: {
                              ...studio.overlays,
                              [item.key]: !active,
                            },
                          })
                        }
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-black/40 border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="text-[10px] font-mono">{active ? 'ON' : 'OFF'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE STREAM CHAT FEED, HOST ACKNOWLEDGMENT & BRIDGE */}
          {directorTab === 'chat' && (
            <div className="space-y-3.5">
              {/* Visibility & Filter Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/50 border border-white/10 text-[11px]">
                  {(
                    [
                      { id: 'all', label: `All (${chatMessages.length})` },
                      { id: 'pending', label: `Needs Ack (${pendingAckCount})` },
                      { id: 'pinned', label: 'Pinned' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setChatFilter(tab.id)}
                      className={`px-2 py-1 rounded font-semibold transition cursor-pointer ${
                        chatFilter === tab.id ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStudio({
                        overlays: {
                          ...studio.overlays,
                          showLiveChat: studio.overlays.showLiveChat === false,
                        },
                      })
                    }
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      studio.overlays.showLiveChat !== false
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-black/40 border-white/10 text-neutral-400'
                    }`}
                  >
                    {studio.overlays.showLiveChat !== false ? 'Canvas ON' : 'Canvas OFF'}
                  </button>
                  {chatMessages.length > 0 && onClearStreamChat && (
                    <button
                      type="button"
                      onClick={onClearStreamChat}
                      className="px-2 py-1 rounded-lg bg-black/50 hover:bg-rose-600/30 border border-white/10 text-[10px] font-semibold text-neutral-300 hover:text-rose-200 cursor-pointer"
                      title="Clear all chat overlay messages"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Host Reply / Relay Viewer Message Composer */}
              <form onSubmit={handleSubmitChatComposer} className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-white">Post to Live Chat Overlay</span>
                  <div className="flex items-center gap-1 text-[10px]">
                    {(
                      [
                        { id: 'host', label: 'DJ Reply' },
                        { id: 'tiktok', label: 'Relay Viewer' },
                        { id: 'gift', label: 'Log Gift' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChatComposerMode(m.id)}
                        className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                          chatComposerMode === m.id
                            ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                            : 'bg-neutral-900 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {chatComposerMode !== 'host' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={chatComposerSender}
                      onChange={(e) => setChatComposerSender(e.target.value)}
                      placeholder="@viewer_handle"
                      className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                    <input
                      type="text"
                      value={chatComposerBadge}
                      onChange={(e) => setChatComposerBadge(e.target.value)}
                      placeholder={chatComposerMode === 'gift' ? 'e.g. 50 Roses' : 'Badge (optional)'}
                      className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                )}

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={chatComposerText}
                    onChange={(e) => setChatComposerText(e.target.value)}
                    placeholder={
                      chatComposerMode === 'host'
                        ? 'Send a live host reply onto the stream chat...'
                        : 'Paste or type incoming TikTok viewer comment...'
                    }
                    maxLength={180}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    disabled={!chatComposerText.trim()}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send</span>
                  </button>
                </div>
              </form>

              {/* Incoming Viewer Messages Inbox */}
              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {filteredChatMessages.length === 0 ? (
                  <div className="p-4 rounded-xl bg-black/30 border border-white/5 text-center text-xs text-neutral-400">
                    {chatFilter === 'pending'
                      ? 'All viewer messages have been acknowledged.'
                      : chatFilter === 'pinned'
                        ? 'No pinned messages yet. Pin any viewer message to feature it on the 9:16 canvas.'
                        : 'No live stream chat messages yet. Connected guests can chat from the Room QR link, or post above.'}
                  </div>
                ) : (
                  filteredChatMessages.map((msg) => {
                    const isAck = Boolean(msg.acknowledged);
                    return (
                      <div
                        key={msg.id}
                        className={`p-2.5 rounded-xl border space-y-1.5 ${
                          msg.pinned
                            ? 'bg-cyan-950/35 border-cyan-400/50'
                            : isAck
                              ? 'bg-black/35 border-emerald-500/25'
                              : 'bg-black/55 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                            <span className="font-bold text-white truncate">
                              {msg.senderHandle || msg.senderName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono uppercase text-neutral-300 shrink-0">
                              {msg.badge || msg.source}
                            </span>
                            {msg.pinned && (
                              <span className="text-[10px] font-bold text-cyan-300 inline-flex items-center gap-0.5">
                                <Pin className="w-2.5 h-2.5" /> Pinned
                              </span>
                            )}
                            {isAck && (
                              <span className="text-[10px] font-bold text-emerald-300 inline-flex items-center gap-0.5">
                                <CheckCheck className="w-3 h-3" /> Ack&apos;d
                              </span>
                            )}
                          </div>
                          {onDeleteStreamChat && (
                            <button
                              type="button"
                              onClick={() => onDeleteStreamChat(msg.id)}
                              className="text-neutral-500 hover:text-rose-300 cursor-pointer shrink-0"
                              title="Remove message"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-neutral-200 leading-snug break-words">{msg.text}</p>

                        {onAcknowledgeStreamChat && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                onAcknowledgeStreamChat(msg.id, { acknowledged: !isAck });
                                if (!isAck) soundEngine.play('ding');
                              }}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                                isAck
                                  ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-200'
                                  : 'bg-neutral-900 hover:bg-emerald-600/25 border-white/10 text-neutral-200'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              <span>{isAck ? 'Acknowledged' : 'Acknowledge'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAcknowledgeStreamChat(msg.id, {
                                  acknowledged: true,
                                  pin: !msg.pinned,
                                })
                              }
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                                msg.pinned
                                  ? 'bg-cyan-600/30 border-cyan-400/50 text-cyan-200'
                                  : 'bg-neutral-900 hover:bg-cyan-600/25 border-white/10 text-neutral-300'
                              }`}
                            >
                              <Pin className="w-3 h-3" />
                              <span>{msg.pinned ? 'Unpin' : 'Pin to Canvas'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAcknowledgeStreamChat(msg.id, {
                                  acknowledged: true,
                                  triggerShoutout: true,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-fuchsia-600/25 hover:bg-fuchsia-600/40 border border-fuchsia-400/40 text-fuchsia-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Shoutout</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* External TikTok Chat Connector Webhook Info */}
              <div className="p-2.5 rounded-xl bg-black/35 border border-white/10 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-semibold text-neutral-300">
                    TikFinity / Streamer.bot Chat Bridge (POST)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyWebhookUrl}
                    className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedWebhookUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedWebhookUrl ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
                <p className="text-[10px] font-mono text-neutral-500 truncate">{chatWebhookUrl}</p>
              </div>
            </div>
          )}

          {/* TAB 2: AUDIO, MIC TALKOVER & SOUNDBOARD PADS */}
          {directorTab === 'audio' && (
            <div className="space-y-4">
              {/* Mic Talkover (Auto-Duck) */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-white">Mic Talkover &amp; Auto-Duck</p>
                    <p className="text-[11px] text-neutral-400">
                      Flags MIC ON across the stream stage and lowers background audio cleanly.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSetMicTalkover(!micTalkoverActive)}
                  className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    micTalkoverActive
                      ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-100'
                  }`}
                >
                  {micTalkoverActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{micTalkoverActive ? 'MIC TALKOVER ACTIVE — CLICK TO RELEASE' : 'Activate Mic Talkover'}</span>
                </button>
              </div>

              {/* Soundboard SFX Master Mute */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-white">Live Stream Soundboard Pads</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isSfxMuted;
                    setIsSfxMuted(next);
                    soundEngine.setMuted(next);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] font-semibold text-neutral-300 flex items-center gap-1 cursor-pointer"
                >
                  {isSfxMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>{isSfxMuted ? 'SFX Muted' : 'SFX Active'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {STREAM_SOUND_PADS.map((pad) => (
                  <button
                    key={pad.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play(pad.id);
                      onTriggerSound(pad.id);
                    }}
                    className="p-3 rounded-xl bg-black/50 hover:bg-fuchsia-600/25 active:scale-[0.98] border border-white/10 hover:border-fuchsia-400/50 text-left transition cursor-pointer flex items-center justify-between"
                  >
                    <span className="text-xs font-bold text-white">{pad.label}</span>
                    <span className="text-[10px] font-mono text-neutral-500">PAD {pad.keyHint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: CROWD GAMES (LIVE POLLS, FORTUNE WHEEL, QUICK TRIVIA) */}
          {directorTab === 'games' && (
            <div className="space-y-4">
              {/* Live Stream Poll */}
              <form onSubmit={handleLaunchPoll} className="space-y-2 pb-3 border-b border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                    Stream Viewer Poll
                  </span>
                  {roomState.activePoll && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={onClosePoll}
                        className="text-amber-300 hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={onClearPoll}
                        className="text-rose-300 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Poll question for stream viewers..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <input
                  type="text"
                  value={pollOptionsText}
                  onChange={(e) => setPollOptionsText(e.target.value)}
                  placeholder="Comma-separated options (2–4)"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Launch Live Poll on Stream</span>
                </button>
              </form>

              {/* Singer Fortune Wheel */}
              <div className="space-y-2 pb-3 border-b border-white/10">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  Fortune Wheel Overlay
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={onStartWheelGame}
                    className="py-2 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Wheel
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpinWheel(currentUser?.username || 'Stream Host')}
                    className="py-2 px-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Spin Live
                  </button>
                  <button
                    type="button"
                    onClick={onResetWheelGame}
                    className="py-2 px-2 rounded-lg bg-black/50 hover:bg-neutral-800 border border-white/10 text-neutral-300 text-xs font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Quick Stream Trivia & Topic Generator */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-fuchsia-400" />
                    Live Fact-Checked Trivia Overlay
                  </span>
                  {roomState.triviaState.activeTopicLabel && (
                    <span className="text-[10px] text-cyan-300 font-semibold truncate max-w-[140px]">
                      {roomState.triviaState.activeTopicLabel}
                    </span>
                  )}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const topic = streamTriviaTopic.trim();
                    if (topic.length < 2) {
                      setStreamTriviaError('Enter a topic (e.g. "2000s Pop", "NBA", "Star Wars")');
                      return;
                    }
                    setIsGeneratingStreamTrivia(true);
                    setStreamTriviaError(null);
                    const token = localStorage.getItem('pulsebeat_token') || '';
                    try {
                      const res = await fetch('/api/gameshow/generate-questions', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          ...(token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {}),
                        },
                        body: JSON.stringify({
                          topic,
                          count: 5,
                          difficulty: 'mixed',
                          loadIntoRoom: true,
                          startImmediately: true,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok || !data.success) {
                        setStreamTriviaError(data.error || 'Could not generate trivia questions.');
                      }
                    } catch {
                      setStreamTriviaError('Could not reach the game show generator.');
                    } finally {
                      setIsGeneratingStreamTrivia(false);
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={streamTriviaTopic}
                    onChange={(e) => setStreamTriviaTopic(e.target.value)}
                    placeholder="Custom topic (e.g. 90s R&B, Movies)..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="submit"
                    disabled={isGeneratingStreamTrivia}
                    className="px-2.5 py-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isGeneratingStreamTrivia ? 'Making...' : 'Generate'}
                  </button>
                </form>
                {streamTriviaError && (
                  <p className="text-[11px] text-rose-300">{streamTriviaError}</p>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStartTriviaQuestion('music')}
                    className="py-2 px-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Random Music Trivia
                  </button>
                  <button
                    type="button"
                    onClick={onRevealTriviaAnswer}
                    className="py-2 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Reveal Answer
                  </button>
                  <button
                    type="button"
                    onClick={onNextTriviaRound}
                    className="py-2 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Next Random Q
                  </button>
                  <button
                    type="button"
                    onClick={onResetTrivia}
                    className="py-2 px-2 rounded-lg bg-black/50 hover:bg-neutral-800 border border-white/10 text-neutral-300 text-xs font-semibold cursor-pointer"
                  >
                    Reset Trivia
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
