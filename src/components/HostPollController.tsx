import React, { useState } from 'react';
import { LivePoll } from '../types';
import { BarChart3, Plus, Trash2, Play, CheckCircle2, XCircle, Sparkles, Users, RefreshCw } from 'lucide-react';

interface HostPollControllerProps {
  activePoll: LivePoll | null;
  onStartPoll: (question: string, options: string[]) => void;
  onClosePoll: () => void;
  onClearPoll: () => void;
}

const POLL_PRESETS = [
  {
    title: '🎤 Karaoke Face-Off',
    question: 'Who won that epic karaoke duel?',
    options: ['Singer 1 (First Performer)', 'Singer 2 (Second Performer)'],
  },
  {
    title: '🎸 Next Crowd Genre',
    question: 'What vibe should the DJ spin next?',
    options: ['80s Rock Anthems', '90s Pop Singalongs', '2000s Hip-Hop & R&B', 'Modern Viral Hits'],
  },
  {
    title: '⚡ Event Pacing Choice',
    question: 'What should we do right now?',
    options: ['More Crowd Trivia Battles', 'More Karaoke Singalongs', 'DJ Dance Floor Break'],
  },
  {
    title: '🔥 Encore / Song Rating',
    question: 'Should the current singer do an encore track?',
    options: ['Yes! Drop the encore! 🔥', 'Next singer in queue! 🎤'],
  },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const OPTION_COLORS = [
  'from-fuchsia-600 to-pink-600',
  'from-cyan-500 to-blue-600',
  'from-amber-500 to-orange-500',
  'from-emerald-500 to-teal-600',
];

export const HostPollController: React.FC<HostPollControllerProps> = ({
  activePoll,
  onStartPoll,
  onClosePoll,
  onClearPoll,
}) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['Option 1', 'Option 2']);
  const [showCreator, setShowCreator] = useState(false);

  const handleAddOption = () => {
    if (options.length < 4) {
      setOptions([...options, `Option ${options.length + 1}`]);
    }
  };

  const handleRemoveOption = (index: number) => {
    if (options.length > 2) {
      setOptions(options.filter((_, i) => i !== index));
    }
  };

  const handleOptionChange = (index: number, val: string) => {
    const updated = [...options];
    updated[index] = val;
    setOptions(updated);
  };

  const handleLaunchCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (cleanOptions.length >= 1) {
      onStartPoll(question.trim(), cleanOptions);
      setQuestion('');
      setShowCreator(false);
    }
  };

  const handleLaunchPreset = (preset: typeof POLL_PRESETS[0]) => {
    onStartPoll(preset.question, preset.options);
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 md:p-6 shadow-2xl space-y-5">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-fuchsia-600 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30">
            <BarChart3 className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg md:text-xl font-black text-white font-display">
                Real-Time Audience Polls
              </h2>
              {activePoll && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    activePoll.status === 'active'
                      ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                      : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  }`}
                >
                  {activePoll.status === 'active' ? '🔴 Poll Active' : '🏆 Poll Closed'}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400">
              Launch 1-4 option live polls with real-time percentage graphs on the Stage Display
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!showCreator && (
            <button
              onClick={() => setShowCreator(true)}
              className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-cyan-500 hover:from-fuchsia-500 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-fuchsia-600/20 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create Custom Poll
            </button>
          )}
        </div>
      </div>

      {/* ACTIVE POLL DASHBOARD */}
      {activePoll ? (
        <div className="p-5 rounded-2xl bg-neutral-950 border border-fuchsia-500/40 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-400 block mb-1">
                Now Live on Audience Consoles &amp; Stage
              </span>
              <h3 className="text-base md:text-lg font-extrabold text-white leading-snug">
                {activePoll.question}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-mono font-bold text-cyan-300">
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                <span>{activePoll.totalVotes} Votes</span>
              </div>

              {activePoll.status === 'active' ? (
                <button
                  onClick={onClosePoll}
                  className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Close Poll
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-400 px-2 py-1 bg-emerald-500/10 rounded-lg">
                  Finalized
                </span>
              )}

              <button
                onClick={onClearPoll}
                className="py-1.5 px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-red-400 text-xs border border-neutral-700 transition cursor-pointer"
                title="Dismiss Poll from Stage"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Real-time Percentage Result Bars */}
          <div className="space-y-3 pt-1">
            {activePoll.options.map((option, idx) => {
              const votes = activePoll.votes[idx] || 0;
              const total = activePoll.totalVotes || 0;
              const percent = total > 0 ? Math.round((votes / total) * 100) : 0;
              const gradient = OPTION_COLORS[idx % OPTION_COLORS.length];

              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-neutral-800 text-neutral-300 font-mono text-[11px] font-bold flex items-center justify-center">
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-white">{option}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-neutral-400 text-[11px]">{votes} votes</span>
                      <span className="text-white font-extrabold">{percent}%</span>
                    </div>
                  </div>

                  {/* Visual Bar */}
                  <div className="w-full h-3 rounded-full bg-neutral-900 overflow-hidden border border-neutral-800/80">
                    <div
                      className={`h-full bg-gradient-to-r ${gradient} transition-all duration-300`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800 text-center text-xs text-neutral-400">
          No poll currently active on the Stage Display. Select a quick preset or build a custom poll below!
        </div>
      )}

      {/* QUICK PRESET POLLS */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" /> 1-Click Crowd Presets
          </h4>
          <span className="text-[11px] text-neutral-500">Fast triggers for live DJ/Karaoke pacing</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {POLL_PRESETS.map((preset, i) => (
            <div
              key={i}
              className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-fuchsia-500/60 transition flex flex-col justify-between space-y-2 group"
            >
              <div>
                <span className="font-bold text-xs text-fuchsia-300 block mb-1">{preset.title}</span>
                <p className="text-xs text-white font-semibold leading-snug">{preset.question}</p>
                <div className="mt-2 space-y-0.5 text-[10px] text-neutral-400">
                  {preset.options.map((opt, idx) => (
                    <div key={idx} className="truncate">
                      • {opt}
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => handleLaunchPreset(preset)}
                className="w-full mt-2 py-1.5 px-3 rounded-xl bg-neutral-800 group-hover:bg-fuchsia-600 text-neutral-200 group-hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" /> Launch to Stage
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* CUSTOM POLL CREATOR MODAL / FORM */}
      {showCreator && (
        <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <h4 className="font-bold text-sm text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-400" /> Build Custom Audience Poll (1-4 Options)
            </h4>
            <button
              onClick={() => setShowCreator(false)}
              className="text-xs text-neutral-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleLaunchCustom} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">Poll Question *</label>
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. Which track was the best performance of Round 1?"
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-neutral-300">
                  Poll Options (1 to 4)
                </label>
                {options.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="text-[11px] text-fuchsia-400 hover:text-fuchsia-300 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Option
                  </button>
                )}
              </div>

              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 text-center font-mono font-bold text-xs text-neutral-400">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <input
                    type="text"
                    required
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-1 text-neutral-500 hover:text-red-400"
                      title="Remove option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreator(false)}
                className="py-1.5 px-3 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="submit"
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-cyan-500 hover:from-fuchsia-500 hover:to-cyan-400 text-white font-bold text-xs shadow-lg transition cursor-pointer"
              >
                Launch Poll to Stage &amp; Mobile
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
