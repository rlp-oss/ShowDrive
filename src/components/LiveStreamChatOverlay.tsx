import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LiveStreamChatMessage } from '../types';
import {
  MessageSquare,
  Check,
  CheckCheck,
  Pin,
  Sparkles,
  X,
  Gift,
  ChevronDown,
  ChevronUp,
  Radio,
} from 'lucide-react';

export interface LiveStreamChatOverlayProps {
  messages: LiveStreamChatMessage[];
  /** When true (OBS / clean 9:16 pop-out), hides host interactive action buttons & collapse chrome */
  isCleanOutput?: boolean;
  /** Maximum number of recent unpinned messages shown in the scrolling stack */
  maxVisible?: number;
  onAcknowledgeMessage?: (
    messageId: string,
    options?: { acknowledged?: boolean; pin?: boolean; triggerShoutout?: boolean }
  ) => void;
  onDeleteMessage?: (messageId: string) => void;
}

const SOURCE_STYLES: Record<
  LiveStreamChatMessage['source'],
  { badgeBg: string; badgeText: string; defaultLabel: string; nameColor: string }
> = {
  tiktok: {
    badgeBg: 'bg-rose-500/25 border-rose-400/40',
    badgeText: 'text-rose-200',
    defaultLabel: 'LIVE',
    nameColor: 'text-rose-300',
  },
  gift: {
    badgeBg: 'bg-amber-500/25 border-amber-400/50',
    badgeText: 'text-amber-200',
    defaultLabel: 'GIFT',
    nameColor: 'text-amber-300',
  },
  host: {
    badgeBg: 'bg-fuchsia-500/30 border-fuchsia-400/50',
    badgeText: 'text-fuchsia-200',
    defaultLabel: 'DJ HOST',
    nameColor: 'text-fuchsia-300',
  },
  viewer: {
    badgeBg: 'bg-cyan-500/20 border-cyan-400/40',
    badgeText: 'text-cyan-200',
    defaultLabel: 'VIEWER',
    nameColor: 'text-cyan-300',
  },
};

function formatRelativeAge(createdAt: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAt) / 1000));
  if (diffSec < 10) return 'now';
  if (diffSec < 60) return `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h`;
}

export const LiveStreamChatOverlay: React.FC<LiveStreamChatOverlayProps> = ({
  messages,
  isCleanOutput = false,
  maxVisible = 6,
  onAcknowledgeMessage,
  onDeleteMessage,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const listRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef<number>(messages.length);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const pinnedMessage = useMemo(
    () => messages.find((m) => m.pinned) || null,
    [messages]
  );

  const visibleMessages = useMemo(() => {
    const filtered = pinnedMessage
      ? messages.filter((m) => m.id !== pinnedMessage.id)
      : messages;
    return filtered.slice(-maxVisible);
  }, [messages, pinnedMessage, maxVisible]);

  const unacknowledgedCount = useMemo(
    () => messages.filter((m) => m.source !== 'host' && !m.acknowledged).length,
    [messages]
  );

  // Smoothly keep the newest incoming message visible at the bottom of the chat stack
  useEffect(() => {
    if (messages.length > prevCountRef.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  // On clean OBS output, don't render an empty placeholder box if no messages exist yet
  if (isCleanOutput && messages.length === 0) {
    return null;
  }

  return (
    <div className="w-full space-y-1.5 pointer-events-auto">
      {/* Compact Studio Header Strip (Host Preview Only) */}
      {!isCleanOutput && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-black/80 border border-white/15 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 min-w-0">
            <MessageSquare className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="text-[10px] font-bold text-white truncate">
              Live Stream Chat
            </span>
            {unacknowledgedCount > 0 ? (
              <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/40 text-[9px] font-mono font-bold text-rose-200 tabular-nums">
                {unacknowledgedCount} new
              </span>
            ) : (
              <span className="text-[9px] font-mono text-emerald-300/90">
                All ack&apos;d
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            className="text-[10px] font-semibold text-neutral-300 hover:text-white flex items-center gap-0.5 cursor-pointer shrink-0"
            title={isCollapsed ? 'Expand Live Chat Overlay' : 'Collapse Live Chat Overlay'}
          >
            <span>{isCollapsed ? 'Show' : 'Hide'}</span>
            {isCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      )}

      {/* Pinned / Highlighted Viewer Message */}
      {pinnedMessage && (!isCollapsed || isCleanOutput) && (
        <div className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-950/95 via-fuchsia-950/90 to-black/95 border border-cyan-400/60 shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between gap-1.5 mb-0.5">
            <div className="flex items-center gap-1 min-w-0 text-[9px] font-bold text-cyan-200">
              <Pin className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
              <span className="uppercase tracking-wider">Featured</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-white">
                {pinnedMessage.senderHandle || pinnedMessage.senderName}
              </span>
            </div>

            {!isCleanOutput && onAcknowledgeMessage && (
              <button
                type="button"
                onClick={() =>
                  onAcknowledgeMessage(pinnedMessage.id, {
                    acknowledged: true,
                    pin: false,
                  })
                }
                className="text-[9px] font-semibold text-neutral-300 hover:text-white cursor-pointer shrink-0"
                title="Unpin featured message"
              >
                Unpin
              </button>
            )}
          </div>
          <p className="text-[11px] font-semibold text-white leading-snug line-clamp-2">
            {pinnedMessage.text}
          </p>
        </div>
      )}

      {/* Scrolling Live Viewer Messages Feed */}
      {(!isCollapsed || isCleanOutput) && (
        <div
          ref={listRef}
          className={`space-y-1 overflow-y-auto pr-0.5 ${
            isCleanOutput ? 'max-h-[148px]' : 'max-h-[136px]'
          }`}
        >
          {visibleMessages.length === 0 && !pinnedMessage ? (
            <div className="px-2.5 py-2 rounded-xl bg-black/65 border border-white/10 text-[10px] text-neutral-400 flex items-center gap-2">
              <Radio className="w-3 h-3 text-cyan-400/70 shrink-0" />
              <span className="truncate">
                Waiting for viewer chat · Guests can send messages via Room QR or Director Chat tab
              </span>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const style = SOURCE_STYLES[msg.source] || SOURCE_STYLES.viewer;
              const isAck = Boolean(msg.acknowledged);
              const badgeLabel = msg.badge || style.defaultLabel;

              return (
                <div
                  key={msg.id}
                  className={`group px-2.5 py-1.5 rounded-xl backdrop-blur-md border transition-colors ${
                    msg.source === 'gift'
                      ? 'bg-amber-950/80 border-amber-400/50'
                      : isAck
                        ? 'bg-black/65 border-emerald-500/35'
                        : 'bg-black/80 border-white/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap leading-none mb-0.5">
                        <span
                          className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded border text-[8px] font-extrabold uppercase tracking-wide ${style.badgeBg} ${style.badgeText}`}
                        >
                          {msg.source === 'gift' && <Gift className="w-2 h-2" />}
                          {badgeLabel}
                        </span>
                        <span className={`text-[10px] font-bold truncate max-w-[115px] ${style.nameColor}`}>
                          {msg.senderHandle || msg.senderName}
                        </span>
                        <span className="text-[9px] font-mono text-neutral-500 tabular-nums">
                          {formatRelativeAge(msg.createdAt, nowMs)}
                        </span>
                        {isAck && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-300"
                            title="Acknowledged by DJ host"
                          >
                            <CheckCheck className="w-2.5 h-2.5" />
                            <span>Ack</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-100 leading-snug break-words">
                        {msg.text}
                      </p>
                    </div>

                    {/* Direct On-Canvas DJ Host Quick-Ack Controls (Host Studio Only) */}
                    {!isCleanOutput && (
                      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                        {onAcknowledgeMessage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onAcknowledgeMessage(msg.id, { acknowledged: !isAck })
                              }
                              className={`p-1 rounded-md border transition cursor-pointer ${
                                isAck
                                  ? 'bg-emerald-600/30 border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/45'
                                  : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-emerald-600/30 hover:border-emerald-400/50 hover:text-emerald-200'
                              }`}
                              title={isAck ? 'Mark unacknowledged' : 'Acknowledge viewer message'}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAcknowledgeMessage(msg.id, { acknowledged: true, pin: true })
                              }
                              className="p-1 rounded-md bg-white/5 border border-white/10 text-neutral-300 hover:bg-cyan-600/30 hover:border-cyan-400/50 hover:text-cyan-200 transition cursor-pointer"
                              title="Pin & feature message on canvas"
                            >
                              <Pin className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAcknowledgeMessage(msg.id, {
                                  acknowledged: true,
                                  triggerShoutout: true,
                                })
                              }
                              className="p-1 rounded-md bg-white/5 border border-white/10 text-neutral-300 hover:bg-fuchsia-600/30 hover:border-fuchsia-400/50 hover:text-fuchsia-200 transition cursor-pointer"
                              title="Acknowledge & fire timed on-screen shoutout"
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                            </button>
                          </>
                        )}
                        {onDeleteMessage && (
                          <button
                            type="button"
                            onClick={() => onDeleteMessage(msg.id)}
                            className="p-1 rounded-md bg-white/5 border border-white/10 text-neutral-400 hover:bg-rose-600/35 hover:border-rose-400/50 hover:text-rose-200 transition cursor-pointer"
                            title="Dismiss message"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
