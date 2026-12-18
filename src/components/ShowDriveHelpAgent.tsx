import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  X,
  Send,
  Loader2,
  BookOpen,
  RotateCcw,
  Sparkles,
  ArrowUpRight,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import type { InstructionalCategoryId, InstructionalQuickAction } from '../data/instructionalGuides';

export type HelpAgentSuggestedActionId =
  | 'open_tutorials_obs'
  | 'open_tutorials_daw'
  | 'open_tutorials_dj_booth'
  | 'open_tutorials_karaoke_screens'
  | 'open_tutorials_game_shows'
  | 'open_tutorials_contracting'
  | 'open_tutorials_all'
  | 'open_obs_panel'
  | 'open_local_bridge'
  | 'open_recording_studio';

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps?: string[];
  suggestedActions?: Array<{ id: HelpAgentSuggestedActionId; label: string }>;
  followUpPrompts?: string[];
  isError?: boolean;
}

interface ShowDriveHelpAgentProps {
  currentView: 'landing' | 'host' | 'guest' | 'stage' | 'social' | 'kiosk';
  userRole?: string;
  venueName?: string;
  roomCode?: string;
  obsConnected?: boolean;
  subscriptionTier?: string;
  externalOpenRequest?: { nonce: number; prompt?: string } | null;
  onOpenTutorials: (category?: InstructionalCategoryId) => void;
  onQuickAction?: (action: InstructionalQuickAction) => void;
}

function getStarterPrompts(view: ShowDriveHelpAgentProps['currentView']): string[] {
  if (view === 'guest') {
    return [
      'How do I request a karaoke song and change the key?',
      'How do I book a live song & video recording with the engineer?',
      'How do Crowd Trivia and Music Bingo work on my phone?',
      'How do I download my signed agreement and recorded master?',
    ];
  }
  return [
    'How do I connect OBS Studio and auto-switch scenes?',
    'How do I route REAPER or Ableton with VB-Cable / BlackHole?',
    'How do I set my recording prices and go live in the Singer App?',
    'How do I set up 2 HDMI TVs and Identify Screens?',
  ];
}

export const ShowDriveHelpAgent: React.FC<ShowDriveHelpAgentProps> = ({
  currentView,
  userRole,
  venueName,
  roomCode,
  obsConnected,
  subscriptionTier,
  externalOpenRequest,
  onOpenTutorials,
  onQuickAction,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I’m the ShowDrive Help & Guide Agent. Ask me anything about OBS Studio & plugins, DAW setup, DJ decks, 5-Stem AI, Karaoke TVs, Crowd Game Shows, or Engineer Live Contracting.',
      suggestedActions: [
        { id: 'open_tutorials_obs', label: 'OBS & Plugin Tutorials' },
        { id: 'open_tutorials_daw', label: 'DAW Video Guides' },
        { id: 'open_tutorials_all', label: 'All Feature Guides' },
      ],
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastHandledNonceRef = useRef<number>(0);

  useEffect(() => {
    if (isOpen) {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isOpen, isLoading]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    const userMessage: AgentMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/help-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-10)
            .map((m) => ({
              role: m.role,
              content: m.steps?.length ? `${m.content}\n${m.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : m.content,
            })),
          context: {
            currentView,
            userRole: userRole || (currentView === 'host' ? 'host' : currentView === 'guest' ? 'singer' : 'visitor'),
            venueName,
            roomCode,
            obsConnected,
            subscriptionTier,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Help Agent request failed (HTTP ${response.status}).`);
      }

      const assistantMsg: AgentMessage = {
        id: `agent_${Date.now()}`,
        role: 'assistant',
        content: data.answer || 'Here are the steps to help with that.',
        steps: Array.isArray(data.steps) ? data.steps : undefined,
        suggestedActions: Array.isArray(data.suggestedActions) ? data.suggestedActions : [],
        followUpPrompts: Array.isArray(data.followUpPrompts) ? data.followUpPrompts : [],
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const errMessage =
        err instanceof Error && err.message
          ? err.message
          : 'Could not reach the ShowDrive Help Agent right now.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          isError: true,
          content: `${errMessage} You can still browse every step-by-step OBS, DAW, and booth guide inside the Tutorials Hub below.`,
          suggestedActions: [{ id: 'open_tutorials_all', label: 'Open Tutorials Hub' }],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!externalOpenRequest || externalOpenRequest.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = externalOpenRequest.nonce;
    setIsOpen(true);
    if (externalOpenRequest.prompt && externalOpenRequest.prompt.trim()) {
      void sendQuestion(externalOpenRequest.prompt);
    }
  }, [externalOpenRequest]);

  // Never cover full-screen HDMI TVs or standalone kiosks
  if (currentView === 'stage' || currentView === 'kiosk') {
    return null;
  }

  const handleActionClick = (actionId: HelpAgentSuggestedActionId) => {
    switch (actionId) {
      case 'open_tutorials_obs':
        onOpenTutorials('obs');
        break;
      case 'open_tutorials_daw':
        onOpenTutorials('daw');
        break;
      case 'open_tutorials_dj_booth':
        onOpenTutorials('dj_booth');
        break;
      case 'open_tutorials_karaoke_screens':
        onOpenTutorials('karaoke_screens');
        break;
      case 'open_tutorials_game_shows':
        onOpenTutorials('game_shows');
        break;
      case 'open_tutorials_contracting':
        onOpenTutorials('contracting_payouts');
        break;
      case 'open_tutorials_all':
        onOpenTutorials('all');
        break;
      case 'open_obs_panel':
        if (onQuickAction) onQuickAction('open_obs');
        else onOpenTutorials('obs');
        break;
      case 'open_local_bridge':
        if (onQuickAction) onQuickAction('open_local_bridge');
        else onOpenTutorials('daw');
        break;
      case 'open_recording_studio':
        if (onQuickAction) onQuickAction('open_recording_studio');
        else onOpenTutorials('contracting_payouts');
        break;
    }
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Fresh chat started! Ask me how to set up OBS Studio, route your DAW, run karaoke or game shows, or configure live contracting.',
        suggestedActions: [
          { id: 'open_tutorials_obs', label: 'OBS & Plugin Tutorials' },
          { id: 'open_tutorials_daw', label: 'DAW Video Guides' },
          { id: 'open_tutorials_all', label: 'All Feature Guides' },
        ],
      },
    ]);
  };

  const starterPrompts = getStarterPrompts(currentView);

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-2rem)]">
      {isOpen && (
        <div
          className="w-[min(420px,calc(100vw-2rem))] h-[min(600px,calc(100vh-6rem))] rounded-2xl bg-neutral-950/95 backdrop-blur-md border border-neutral-800 shadow-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-label="ShowDrive Live Help Agent"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-900/95 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                  ShowDrive Help Agent
                </h3>
                <p className="text-[11px] text-neutral-400 truncate">
                  Instant guidance for OBS, DAWs, booth &amp; singers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenTutorials('all')}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-cyan-300 hover:bg-neutral-800 transition cursor-pointer"
                title="Open Full Tutorials & Video Hub"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
                title="Reset Conversation"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
                aria-label="Close Help Agent"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Stream */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2.5 ${
                    msg.role === 'user'
                      ? 'bg-cyan-600 text-white font-medium'
                      : msg.isError
                      ? 'bg-red-950/50 border border-red-500/35 text-red-100'
                      : 'bg-neutral-900 border border-neutral-800 text-neutral-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {msg.isError && <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>

                  {msg.steps && msg.steps.length > 0 && (
                    <ol className="space-y-1.5 pt-1 border-t border-neutral-800 list-none p-0 m-0">
                      {msg.steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-2 text-neutral-200">
                          <span className="w-4 h-4 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.suggestedActions.map((act) => (
                        <button
                          key={`${msg.id}_${act.id}`}
                          type="button"
                          onClick={() => handleActionClick(act.id)}
                          className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-cyan-500/40 text-[11px] font-semibold text-cyan-200 inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <span>{act.label}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {msg.followUpPrompts && msg.followUpPrompts.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                    {msg.followUpPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={isLoading}
                        onClick={() => void sendQuestion(prompt)}
                        className="text-left px-2.5 py-1 rounded-lg bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-700 text-[11px] text-neutral-300 hover:text-white transition cursor-pointer disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && !isLoading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-neutral-500">Quick questions:</p>
                <div className="flex flex-col gap-1.5">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendQuestion(prompt)}
                      className="text-left px-3 py-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-500/40 text-xs text-neutral-300 hover:text-white transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span>{prompt}</span>
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-cyan-300 bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 w-fit">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking through your ShowDrive setup...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(inputValue);
            }}
            className="p-3 border-t border-neutral-800 bg-neutral-900/90 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask anything about ShowDrive..."
              disabled={isLoading}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-cyan-500/60 focus:outline-none text-xs text-white placeholder-neutral-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className="p-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white transition cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Compact Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl border shadow-xl flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
          isOpen
            ? 'bg-neutral-900 border-neutral-700 text-neutral-200 hover:text-white'
            : 'bg-neutral-950/95 hover:bg-neutral-900 border-cyan-500/50 text-white shadow-cyan-950/40'
        }`}
        aria-expanded={isOpen}
        aria-label="Toggle ShowDrive Help Agent"
      >
        {isOpen ? (
          <>
            <X className="w-4 h-4 text-neutral-400" />
            <span className="hidden sm:inline">Close Help</span>
          </>
        ) : (
          <>
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            <span className="hidden sm:inline">Ask Help Agent</span>
          </>
        )}
      </button>
    </div>
  );
};
