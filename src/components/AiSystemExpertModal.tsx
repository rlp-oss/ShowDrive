import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  X,
  Send,
  Building2,
  Sliders,
  Music,
  Trophy,
  Tag,
  Radio,
  Play,
  Volume2,
  HelpCircle,
  CheckCircle2,
  ChevronRight,
  ArrowRight,
  Zap,
  RotateCw,
  Award,
  Users,
  Flame,
  MessageSquare,
  Bot,
  User as UserIcon,
  Loader2,
  ExternalLink,
  Database,
  FileSpreadsheet,
  FolderOpen,
  SlidersHorizontal,
  Layers,
  GripVertical,
  ListOrdered,
  CheckSquare,
  Square,
  Trash2,
  Plus,
  ShieldCheck,
  Search,
  ChevronUp,
  ChevronDown,
  Check,
  RotateCcw,
} from 'lucide-react';
import { Venue, RoomState, SoundEffectTrigger } from '../types';
import { RACK_MODULES, PRESET_RACKS, RackModuleId, RackPresetId } from '../types/rack';

interface AiSystemExpertModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomState: RoomState;
  onSelectVenue?: (venueId: string) => void;
  onCreateVenue?: (venueData: { name: string; code: string; address: string; city: string; themeColor: Venue['themeColor'] }) => void;
  onTriggerSound?: (sound: SoundEffectTrigger['name']) => void;
  onStartTrivia?: (params?: { topic?: string; era?: string }) => void;
  onStartWheelGame?: (params?: { roundNumber?: number; isFinalRound?: boolean }) => void;
  onSpinWheel?: () => void;
  onSetAnnouncement?: (text: string, category: 'specials' | 'karaoke' | 'trivia' | 'general') => void;
  onSetAutopilot?: (config: Record<string, unknown>) => void;
  onTriggerVirtualHostCue?: (cueType: string) => void;
  onOpenTab?: (tabName: string) => void;
  onApplyRackPreset?: (presetId: RackPresetId) => void;
  onUpdateRackModules?: (modules: RackModuleId[]) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  actions?: Array<{ label: string; type: string; payload?: Record<string, unknown> }>;
  timestamp: number;
}

export const AiSystemExpertModal: React.FC<AiSystemExpertModalProps> = ({
  isOpen,
  onClose,
  roomState,
  onSelectVenue,
  onCreateVenue,
  onTriggerSound,
  onStartTrivia,
  onStartWheelGame,
  onSpinWheel,
  onSetAnnouncement,
  onSetAutopilot,
  onTriggerVirtualHostCue,
  onOpenTab,
  onApplyRackPreset,
  onUpdateRackModules,
}) => {
  const [activeTab, setActiveTab] = useState<'wizard' | 'rack_builder' | 'migration' | 'chat' | 'commands'>('wizard');
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [selectedMigrationSystem, setSelectedMigrationSystem] = useState<
    'compuhost' | 'karafun' | 'songbookdb' | 'openkj' | 'karma' | 'virtualdj' | 'csv_custom'
  >('compuhost');

  // Rack Builder State
  const [activeRackPreset, setActiveRackPreset] = useState<RackPresetId>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_preset');
      if (saved && ['karaoke', 'karaoke_gameshow', 'dj', 'dj_gameshow', 'gameshow', 'custom'].includes(saved)) {
        return saved as RackPresetId;
      }
    } catch {}
    return 'karaoke';
  });

  const [mountedRackModules, setMountedRackModules] = useState<RackModuleId[]>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_modules');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return PRESET_RACKS.karaoke.moduleIds;
  });

  const [rackAppliedFeedback, setRackAppliedFeedback] = useState<string | null>(null);
  const [rackSearchQuery, setRackSearchQuery] = useState('');
  const [rackCategoryFilter, setRackCategoryFilter] = useState<'all' | 'karaoke' | 'dj' | 'gameshow' | 'system'>('all');

  const handleSelectPresetInModal = (presetId: RackPresetId) => {
    setActiveRackPreset(presetId);
    if (presetId !== 'custom') {
      const modules = PRESET_RACKS[presetId].moduleIds;
      setMountedRackModules(modules);
      try {
        localStorage.setItem('crowdpilot_rack_preset', presetId);
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(modules));
        window.dispatchEvent(new Event('crowdpilot_rack_updated'));
      } catch {}
      if (onApplyRackPreset) onApplyRackPreset(presetId);
      if (onUpdateRackModules) onUpdateRackModules(modules);
      setRackAppliedFeedback(`Preset loaded: ${PRESET_RACKS[presetId].name}`);
      setTimeout(() => setRackAppliedFeedback(null), 3000);
    }
  };

  const handleAddModuleInModal = (moduleId: RackModuleId) => {
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      if (prev.includes(moduleId)) return prev;
      const next = [...prev, moduleId];
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(next));
        window.dispatchEvent(new Event('crowdpilot_rack_updated'));
      } catch {}
      if (onUpdateRackModules) onUpdateRackModules(next);
      return next;
    });
    const def = RACK_MODULES.find((m) => m.id === moduleId);
    setRackAppliedFeedback(`Added ${def?.shortName || moduleId} to rack`);
    setTimeout(() => setRackAppliedFeedback(null), 2500);
  };

  const handleRemoveModuleInModal = (moduleId: RackModuleId) => {
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      const next = prev.filter((id) => id !== moduleId);
      const finalNext: RackModuleId[] = next.length > 0 ? next : ['karaoke'];
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(finalNext));
        window.dispatchEvent(new Event('crowdpilot_rack_updated'));
      } catch {}
      if (onUpdateRackModules) onUpdateRackModules(finalNext);
      return finalNext;
    });
    const def = RACK_MODULES.find((m) => m.id === moduleId);
    setRackAppliedFeedback(`Removed ${def?.shortName || moduleId} from rack`);
    setTimeout(() => setRackAppliedFeedback(null), 2500);
  };

  const handleMoveModuleUp = (index: number) => {
    if (index <= 0) return;
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(index - 1, 0, item);
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(next));
        window.dispatchEvent(new Event('crowdpilot_rack_updated'));
      } catch {}
      if (onUpdateRackModules) onUpdateRackModules(next);
      return next;
    });
  };

  const handleMoveModuleDown = (index: number) => {
    if (index >= mountedRackModules.length - 1) return;
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(index + 1, 0, item);
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(next));
        window.dispatchEvent(new Event('crowdpilot_rack_updated'));
      } catch {}
      if (onUpdateRackModules) onUpdateRackModules(next);
      return next;
    });
  };

  const handleApplyRackToConsole = () => {
    try {
      localStorage.setItem('crowdpilot_rack_preset', activeRackPreset);
      localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(mountedRackModules));
      window.dispatchEvent(new Event('crowdpilot_rack_updated'));
    } catch {}
    if (onUpdateRackModules) onUpdateRackModules(mountedRackModules);
    setRackAppliedFeedback('✅ Performance Rack applied to Host Console!');
    setTimeout(() => setRackAppliedFeedback(null), 3500);
  };

  // Wizard Step 1: Venue Setup form
  const [wizVenueName, setWizVenueName] = useState('');
  const [wizVenueCode, setWizVenueCode] = useState('');
  const [wizVenueAddress, setWizVenueAddress] = useState('');
  const [wizVenueCity, setWizVenueCity] = useState('');
  const [wizVenueTheme, setWizVenueTheme] = useState<Venue['themeColor']>('purple');

  // Wizard Step 6: Promotion quick form
  const [wizPromoText, setWizPromoText] = useState('🍹 Happy Hour: 2-for-1 Drafts & Margaritas at the bar until 10 PM!');

  // Chat states
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      id: 'init_msg',
      role: 'model',
      content: `### 👋 Welcome to ShowDrive Maestro AI!

I am your **AI System Expert & Venue Operations Copilot**. I can walk you step by step through:

1. **🏢 Venue Setup**: Create isolated venues with dedicated song lists, regulars, and specials.
2. **🎛️ Performance Rack Builder**: Select your show format (Karaoke Only, Karaoke + Game Show, DJ Only, DJ + Game Show, Game Show Only) with 1-click presets and add/remove rack management.
3. **🥁 FX & DJ Soundboard**: Configure 8 pads, synth drops, and generate custom Lyria AI sound effects.
4. **📚 Media Vault**: Connect karaoke drives, CDG+MP3 / MP4 video stems, and the 3-month AI Wishlist auto-search engine.
5. **🎯 Game Shows**: Host Speed Trivia battles, 12 Virtual Balloons, Singer Fortune Wheel & Vocal Championship.
6. **🍹 Promotions**: Create and broadcast drink specials, performer perks, and discount codes across Stage and Mobile.

Choose a quick prompt below or ask me any question!`,
      actions: [
        { label: '🎛️ Performance Rack Builder', type: 'OPEN_TAB', payload: { tab: 'rack_builder' } },
        { label: '🏢 Guided Venue Setup', type: 'OPEN_TAB', payload: { tab: 'venue' } },
        { label: '🎛️ Configure Sound FX', type: 'OPEN_TAB', payload: { tab: 'fx' } },
        { label: '⚡ Launch Trivia Battle', type: 'START_TRIVIA', payload: { era: 'all', topic: 'music' } },
        { label: '🎡 Start Fortune Wheel', type: 'START_WHEEL_GAME', payload: { roundNumber: 1 } },
      ],
      timestamp: Date.now(),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, activeTab]);

  if (!isOpen) return null;

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || inputMessage;
    if (!textToSend.trim() || isSending) return;

    const userMsg: ChatMessage = {
      id: 'usr_' + Date.now(),
      role: 'user',
      content: textToSend.trim(),
      timestamp: Date.now(),
    };

    setChatHistory((prev) => [...prev, userMsg]);
    setInputMessage('');
    setIsSending(true);

    try {
      const res = await fetch('/api/ai/expert-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.content,
          conversationHistory: chatHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json();
      if (data.reply) {
        setChatHistory((prev) => [
          ...prev,
          {
            id: 'ai_' + Date.now(),
            role: 'model',
            content: data.reply,
            actions: data.actions || [],
            timestamp: Date.now(),
          },
        ]);
      } else {
        throw new Error(data.error || 'No response from expert');
      }
    } catch (err: unknown) {
      console.warn('AI chat request warning:', err);
      setChatHistory((prev) => [
        ...prev,
        {
          id: 'ai_fallback_' + Date.now(),
          role: 'model',
          content: `Here are the key operational steps for your request:\n\n1. Ensure your active venue is selected in Venue Manager.\n2. In the Host Console, you can trigger trivia rounds, launch the Singer Fortune Wheel, or drop Sound FX.\n3. Your promotions are broadcasted directly to Stage Display and Guest mobile screens.`,
          actions: [
            { label: '🎺 Drop Air Horn', type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } },
            { label: '⚡ Start Trivia Round', type: 'START_TRIVIA', payload: { topic: 'music', era: 'all' } },
            { label: '🎡 Launch Fortune Wheel', type: 'START_WHEEL_GAME', payload: { roundNumber: 1 } },
          ],
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const executeAction = (action: { label: string; type: string; payload?: Record<string, unknown> }) => {
    switch (action.type) {
      case 'SELECT_VENUE':
        if (action.payload?.venueId && onSelectVenue) {
          onSelectVenue(String(action.payload.venueId));
        }
        break;
      case 'START_TRIVIA':
        if (onStartTrivia) {
          onStartTrivia({
            topic: action.payload?.topic as string | undefined,
            era: action.payload?.era as string | undefined,
          });
        }
        break;
      case 'START_WHEEL_GAME':
        if (onStartWheelGame) {
          onStartWheelGame({
            roundNumber: (action.payload?.roundNumber as number) || 1,
            isFinalRound: Boolean(action.payload?.isFinalRound),
          });
        }
        break;
      case 'SPIN_WHEEL':
        if (onSpinWheel) onSpinWheel();
        break;
      case 'TRIGGER_SOUND':
        if (action.payload?.sound && onTriggerSound) {
          onTriggerSound(action.payload.sound as SoundEffectTrigger['name']);
        }
        break;
      case 'SET_ANNOUNCEMENT':
        if (action.payload?.text && onSetAnnouncement) {
          onSetAnnouncement(
            String(action.payload.text),
            (action.payload.category as 'specials' | 'karaoke' | 'trivia' | 'general') || 'specials'
          );
        }
        break;
      case 'SET_AUTOPILOT_CONFIG':
        if (onSetAutopilot && action.payload) {
          onSetAutopilot(action.payload);
        }
        break;
      case 'TRIGGER_VIRTUAL_HOST_CUE':
        if (onTriggerVirtualHostCue && action.payload?.cueType) {
          onTriggerVirtualHostCue(String(action.payload.cueType));
        }
        break;
      case 'SET_RACK_PRESET':
        if (action.payload?.preset) {
          handleSelectPresetInModal(action.payload.preset as RackPresetId);
        }
        break;
      case 'OPEN_TAB':
        if (action.payload?.tab === 'migration') {
          setActiveTab('migration');
        } else if (action.payload?.tab === 'rack_builder') {
          setActiveTab('rack_builder');
        } else if (action.payload?.tab === 'wizard') {
          setActiveTab('wizard');
        }
        if (onOpenTab && action.payload?.tab) {
          onOpenTab(String(action.payload.tab));
        }
        break;
    }
  };

  const handleWizCreateVenue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wizVenueName.trim() || !wizVenueCode.trim() || !onCreateVenue) return;
    onCreateVenue({
      name: wizVenueName.trim(),
      code: wizVenueCode.trim().toUpperCase(),
      address: wizVenueAddress.trim() || 'Main Entertainment Stage',
      city: wizVenueCity.trim() || 'Austin, TX',
      themeColor: wizVenueTheme,
    });
    setWizVenueName('');
    setWizVenueCode('');
    setWizardStep(2);
  };

  const handleWizBroadcastPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wizPromoText.trim() || !onSetAnnouncement) return;
    onSetAnnouncement(wizPromoText.trim(), 'specials');
    if (onTriggerSound) onTriggerSound('fanfare');
  };

  const renderRackBuilderSection = (isWizardMode: boolean = false) => {
    const filteredAvailableModules = RACK_MODULES.filter((m) => {
      const matchesSearch =
        m.name.toLowerCase().includes(rackSearchQuery.toLowerCase()) ||
        m.shortName.toLowerCase().includes(rackSearchQuery.toLowerCase()) ||
        m.description.toLowerCase().includes(rackSearchQuery.toLowerCase());
      const matchesCategory =
        rackCategoryFilter === 'all' || m.category === rackCategoryFilter;
      return matchesSearch && matchesCategory;
    });

    const mountedDefinitions = mountedRackModules
      .map((id) => RACK_MODULES.find((m) => m.id === id))
      .filter((def): def is NonNullable<typeof def> => Boolean(def));

    return (
      <div className="space-y-6">
        {/* Step Indicator Header (if in wizard mode) */}
        {isWizardMode && (
          <div className="border-b border-slate-800 pb-3">
            <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 2 of 6</span>
            <h3 className="text-lg font-bold text-white mt-1">Select Show Format &amp; Build Performance Rack</h3>
            <p className="text-xs text-slate-400 mt-1">
              Select your entertainment style for tonight to configure your modular host rack in 1 click, or add and remove individual tools.
            </p>
          </div>
        )}

        {/* Question Banner */}
        <div className="p-5 rounded-2xl bg-gradient-to-r from-violet-950/80 via-purple-950/50 to-slate-900 border border-violet-500/40 shadow-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-violet-400" /> Show Format &amp; Modular Rack Builder
            </span>
            <span className="text-xs text-neutral-400 font-mono">
              Active Format: <strong className="text-violet-300 capitalize">{activeRackPreset.replace('_', ' + ')}</strong>
            </span>
          </div>
          <h3 className="text-xl font-black text-white font-display">
            What are you using ShowDrive for tonight?
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Select what type of event you are hosting. Each preset mounts the optimal audio controls, video decks, game shows, and crowd interaction modules directly into your Host Console side-rack.
          </p>
        </div>

        {/* 5 Show Format Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'karaoke',
                format: 'Karaoke Only',
                subtitle: 'Pure singing rotation & requests',
                badge: 'Core Singing',
                accent: 'from-fuchsia-600 to-pink-600',
              },
              {
                id: 'karaoke_gameshow',
                format: 'Karaoke + Game Show',
                subtitle: 'Singing mixed with crowd games & trivia',
                badge: 'Host Favorite',
                accent: 'from-violet-600 to-purple-600',
              },
              {
                id: 'dj',
                format: 'DJ Only (Sound Producer)',
                subtitle: 'Dual-deck mixer, sound drops & macro pad',
                badge: 'Sound & Decks',
                accent: 'from-blue-600 to-indigo-600',
              },
              {
                id: 'dj_gameshow',
                format: 'DJ + Game Show',
                subtitle: 'Club DJing with live Singer Bingo Jackpot & trivia',
                badge: 'High Energy',
                accent: 'from-amber-500 to-orange-600',
              },
              {
                id: 'gameshow',
                format: 'Game Show Only',
                subtitle: 'Crowd Trivia, Fortune Wheel, 12 Balloons & Polls',
                badge: 'Trivia & Prizes',
                accent: 'from-emerald-600 to-teal-600',
              },
            ] as const
          ).map((item) => {
            const presetDef = PRESET_RACKS[item.id];
            const isSelected = activeRackPreset === item.id;

            return (
              <div
                key={item.id}
                onClick={() => handleSelectPresetInModal(item.id)}
                className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between relative group ${
                  isSelected
                    ? 'bg-violet-950/60 border-violet-400 ring-2 ring-violet-500/50 shadow-xl'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-2xl">{presetDef.emoji}</span>
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                        isSelected
                          ? 'bg-violet-500 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-white group-hover:text-violet-300 transition-colors">
                    {presetDef.name}
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {presetDef.description}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {presetDef.moduleIds.slice(0, 5).map((mId) => {
                      const mod = RACK_MODULES.find((m) => m.id === mId);
                      return (
                        <span
                          key={mId}
                          className="px-1.5 py-0.5 rounded bg-slate-950/70 border border-slate-800 text-[10px] text-slate-300 font-medium"
                        >
                          {mod?.emoji} {mod?.shortName || mId}
                        </span>
                      );
                    })}
                    {presetDef.moduleIds.length > 5 && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-400 font-medium">
                        +{presetDef.moduleIds.length - 5} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-medium">
                    {presetDef.moduleIds.length} modules configured
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectPresetInModal(item.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-violet-600 hover:bg-violet-500 text-white shadow'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Active Preset</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3 h-3" />
                        <span>Quick Set Up</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Feedback Alert Banner */}
        {rackAppliedFeedback && (
          <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-between animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{rackAppliedFeedback}</span>
            </div>
            <span className="text-[10px] uppercase font-mono text-emerald-400">Synced to Host Console</span>
          </div>
        )}

        {/* RACK MANAGEMENT: Active Mounted Tools */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-violet-400" />
                <h4 className="text-sm font-bold text-white">
                  Active Performance Rack ({mountedRackModules.length} Mounted Tools)
                </h4>
                {activeRackPreset === 'custom' && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                    Custom Rack
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Priority order in your column menu. Use arrows to reorder, or click Remove to unmount any tool.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const allIds = RACK_MODULES.map((m) => m.id);
                  setActiveRackPreset('custom');
                  setMountedRackModules(allIds);
                  try {
                    localStorage.setItem('crowdpilot_rack_preset', 'custom');
                    localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(allIds));
                    window.dispatchEvent(new Event('crowdpilot_rack_updated'));
                  } catch {}
                  if (onUpdateRackModules) onUpdateRackModules(allIds);
                  setRackAppliedFeedback('Mounted all 18 performance tools!');
                  setTimeout(() => setRackAppliedFeedback(null), 3000);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Mount All ({RACK_MODULES.length})
              </button>
              <button
                type="button"
                onClick={handleApplyRackToConsole}
                className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold transition shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Apply to Host Console</span>
              </button>
            </div>
          </div>

          {/* Mounted Modules List */}
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {mountedDefinitions.map((mod, index) => (
              <div
                key={mod.id}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] font-mono font-bold text-violet-400 shrink-0">
                    #{index + 1}
                  </span>
                  <span className="text-xl shrink-0">{mod.emoji}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{mod.name}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 uppercase font-mono">
                        {mod.category}
                      </span>
                      {mod.badge && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-violet-900/40 text-violet-300 border border-violet-700/50">
                          {mod.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">{mod.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Reorder Buttons */}
                  <div className="flex items-center bg-slate-900 rounded-lg border border-slate-800 p-0.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveModuleUp(index)}
                      title="Move Up"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === mountedDefinitions.length - 1}
                      onClick={() => handleMoveModuleDown(index)}
                      title="Move Down"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Remove Button */}
                  <button
                    type="button"
                    onClick={() => handleRemoveModuleInModal(mod.id)}
                    title={`Remove ${mod.shortName} from rack`}
                    className="px-2.5 py-1 rounded-lg bg-red-950/30 border border-red-800/40 text-red-300 hover:bg-red-900/50 hover:text-red-200 text-xs font-medium transition flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3 text-red-400" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* MODULE LIBRARY: Add Tools to Rack */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">Module Library (Add Tools to Rack)</h4>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Search or browse tools to add to your live performance rack.
              </p>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'karaoke', label: '🎤 Karaoke' },
                  { id: 'dj', label: '🎧 DJ' },
                  { id: 'gameshow', label: '🏆 Game Shows' },
                  { id: 'system', label: '⚙️ System' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setRackCategoryFilter(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    rackCategoryFilter === cat.id
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search module library by title, tag, or function..."
              value={rackSearchQuery}
              onChange={(e) => setRackSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>

          {/* Filtered Modules Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredAvailableModules.map((mod) => {
              const isMounted = mountedRackModules.includes(mod.id);

              return (
                <div
                  key={mod.id}
                  className={`p-3 rounded-xl border transition-all flex flex-col justify-between ${
                    isMounted
                      ? 'bg-slate-950/60 border-slate-800/80 opacity-75'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xl">{mod.emoji}</span>
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                        {mod.category}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{mod.name}</div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {mod.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-900 flex items-center justify-between">
                    {isMounted ? (
                      <>
                        <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                          <Check className="w-3 h-3" /> Mounted
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveModuleInModal(mod.id)}
                          className="text-[10px] text-red-400 hover:text-red-300 font-medium"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] text-slate-500">Unmounted</span>
                        <button
                          type="button"
                          onClick={() => handleAddModuleInModal(mod.id)}
                          className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold transition flex items-center gap-1 shadow cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add to Rack</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Wizard Footer Navigation */}
        {isWizardMode ? (
          <div className="flex items-center justify-between pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setWizardStep(1)}
              className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
            >
              Back to Step 1: Venue Setup
            </button>
            <button
              type="button"
              onClick={() => {
                handleApplyRackToConsole();
                setWizardStep(3);
              }}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-lg flex items-center space-x-1.5 cursor-pointer"
            >
              <span>Apply &amp; Continue to Sound FX</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-400" />
              <span className="text-xs text-slate-300 font-medium">
                Changes apply instantly across your Host Console side-rack and modular views.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyRackToConsole}
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold transition shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Apply Rack to Host Console</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-slate-900/95 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/25">
              <Bot className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold text-white">ShowDrive System Expert AI</h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>Powered by Gemini 3.8 Flash</span>
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Step-by-step walkthroughs to configure venues, sound FX, music libraries, game shows, and live promotions.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Mode Selector */}
        <div className="px-6 py-2.5 bg-slate-950/40 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <button
              onClick={() => setActiveTab('wizard')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'wizard'
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Step-by-Step Guided Setup</span>
            </button>
            <button
              onClick={() => setActiveTab('rack_builder')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'rack_builder'
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-violet-400" />
              <span>Performance Rack Builder</span>
            </button>
            <button
              onClick={() => setActiveTab('migration')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'migration'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-cyan-400" />
              <span>Customer &amp; Singer Migration Guide</span>
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'chat'
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Ask AI Expert (Interactive Chat)</span>
            </button>
            <button
              onClick={() => setActiveTab('commands')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'commands'
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Common Functions Command Deck</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 hidden sm:flex items-center space-x-2">
            <span>Active:</span>
            <span className="font-semibold text-white">📍 {roomState.activeVenue?.name || 'Default Venue'}</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: GUIDED SETUP WIZARD */}
          {activeTab === 'wizard' && (
            <div className="space-y-6">
              {/* Stepper progress */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {[
                  { step: 1, label: '1. Venue Setup', icon: Building2 },
                  { step: 2, label: '2. Rack Builder', icon: SlidersHorizontal },
                  { step: 3, label: '3. Sound FX & Pads', icon: Sliders },
                  { step: 4, label: '4. Media Library', icon: Music },
                  { step: 5, label: '5. Game Shows', icon: Trophy },
                  { step: 6, label: '6. Promotions & Ads', icon: Tag },
                ].map((item) => {
                  const Icon = item.icon;
                  const isDone = wizardStep > item.step;
                  const isCurrent = wizardStep === item.step;

                  return (
                    <button
                      key={item.step}
                      onClick={() => setWizardStep(item.step)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isCurrent
                          ? 'bg-violet-600/30 border-violet-500 shadow-md ring-1 ring-violet-500/50'
                          : isDone
                          ? 'bg-slate-800/60 border-slate-700 text-slate-300'
                          : 'bg-slate-900/40 border-slate-800 text-slate-500'
                      }`}
                    >
                      <div className="flex items-center space-x-1.5 mb-1">
                        <Icon className={`w-4 h-4 ${isCurrent ? 'text-violet-400' : isDone ? 'text-emerald-400' : 'text-slate-500'}`} />
                        {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                      <span className={`block text-xs font-bold truncate ${isCurrent ? 'text-white' : 'text-slate-300'}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* STEP 1: VENUE SETUP */}
              {wizardStep === 1 && (
                <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 1 of 6</span>
                    <h3 className="text-lg font-bold text-white mt-1">Set Up Your Dedicated Venue</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Each venue has its own dedicated song queue, regular singers roster, and drink/food specials. Switching venues instantly swaps the live queue and mobile branding.
                    </p>
                  </div>

                  <form onSubmit={handleWizCreateVenue} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Venue Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Electric Soundstage & Taproom"
                          value={wizVenueName}
                          onChange={(e) => setWizVenueName(e.target.value)}
                          className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Room Code (for Mobile Guests) *</label>
                        <input
                          type="text"
                          required
                          maxLength={8}
                          placeholder="e.g. STAGE"
                          value={wizVenueCode}
                          onChange={(e) => setWizVenueCode(e.target.value.toUpperCase())}
                          className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-violet-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Street Address</label>
                        <input
                          type="text"
                          placeholder="e.g. 100 Live Music Way"
                          value={wizVenueAddress}
                          onChange={(e) => setWizVenueAddress(e.target.value)}
                          className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">City, State</label>
                        <input
                          type="text"
                          placeholder="e.g. Austin, TX"
                          value={wizVenueCity}
                          onChange={(e) => setWizVenueCity(e.target.value)}
                          className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setWizardStep(2)}
                        className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                      >
                        Skip to Next Step
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-lg shadow-violet-500/25 flex items-center space-x-1.5 cursor-pointer"
                      >
                        <span>Create Venue & Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 2: PERFORMANCE RACK BUILDER */}
              {wizardStep === 2 && renderRackBuilderSection(true)}

              {/* STEP 3: FX & SOUNDBOARD */}
              {wizardStep === 3 && (
                <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 3 of 6</span>
                    <h3 className="text-lg font-bold text-white mt-1">Configure DJ Sound FX & Soundpads</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Test your sound drops below, or generate custom audio effects using Lyria AI to attach to any pad button.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { id: 'airhorn', label: 'Air Horn', icon: '🎺', color: 'from-amber-500 to-orange-600' },
                      { id: 'scratch', label: 'Vinyl Scratch', icon: '💿', color: 'from-fuchsia-600 to-pink-600' },
                      { id: 'cheer', label: 'Crowd Roar', icon: '👏', color: 'from-emerald-500 to-teal-600' },
                      { id: 'buzzer', label: 'Wrong Buzzer', icon: '❌', color: 'from-red-600 to-rose-700' },
                      { id: 'ding', label: 'Point Ding', icon: '✨', color: 'from-cyan-500 to-blue-600' },
                      { id: 'drumroll', label: 'Drumroll', icon: '🥁', color: 'from-purple-600 to-indigo-600' },
                      { id: 'fanfare', label: 'Winner Fanfare', icon: '🏆', color: 'from-yellow-400 to-amber-600' },
                      { id: 'clock', label: 'Urgent Tick', icon: '⏱️', color: 'from-violet-600 to-purple-800' },
                    ].map((pad) => (
                      <button
                        key={pad.id}
                        onClick={() => onTriggerSound && onTriggerSound(pad.id as SoundEffectTrigger['name'])}
                        className={`p-4 rounded-xl bg-gradient-to-br ${pad.color} text-white shadow-md hover:scale-105 active:scale-95 transition-all text-center flex flex-col items-center justify-center space-y-1`}
                      >
                        <span className="text-2xl">{pad.icon}</span>
                        <span className="text-xs font-bold">{pad.label}</span>
                        <span className="text-[10px] text-white/80">Click to Play</span>
                      </button>
                    ))}
                  </div>

                  <div className="p-4 rounded-xl bg-violet-950/40 border border-violet-800/40 flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-white flex items-center space-x-1.5">
                        <Sparkles className="w-4 h-4 text-violet-400" />
                        <span>Lyria AI Custom SFX Generator</span>
                      </h4>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Create custom drops (e.g. "90s reggae horn with echo") and assign them directly to any sound pad button.
                      </p>
                    </div>
                    <button
                      onClick={() => onOpenTab && onOpenTab('fx')}
                      className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-violet-600 hover:bg-violet-500 text-white shadow transition-all cursor-pointer"
                    >
                      Open Soundboard
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Back to Step 2: Rack Builder
                    </button>
                    <button
                      type="button"
                      onClick={() => setWizardStep(4)}
                      className="px-5 py-2.5 text-xs font-bold rounded-xl bg-violet-600 hover:bg-violet-500 text-white shadow-lg flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>Continue to Media Library</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: MEDIA LIBRARY */}
              {wizardStep === 4 && (
                <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 4 of 6</span>
                    <h3 className="text-lg font-bold text-white mt-1">Set Up Your Song & Media Library</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      ShowDrive handles CDG+MP3 zip karaoke packages, MP4 synchronized video stems, and Google Drive cloud archives.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center space-x-2">
                        <Music className="w-4 h-4 text-violet-400" />
                        <span>Media Vault Folders</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        Scan local hard drive directories (e.g. C:/Karaoke/2026) or connect Google Drive shared folders to auto-import song catalogs.
                      </p>
                      <button
                        onClick={() => onOpenTab && onOpenTab('library')}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold transition-colors cursor-pointer"
                      >
                        Manage Media Vault
                      </button>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <h4 className="text-xs font-bold text-white flex items-center space-x-2">
                        <Sparkles className="w-4 h-4 text-cyan-400" />
                        <span>3-Month AI Wishlist Agent</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        When singers request tracks not in your vault, the AI background agent scans global catalogs every 2 weeks for 3 months until acquired.
                      </p>
                      <button
                        onClick={() => onOpenTab && onOpenTab('wishlist')}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-cyan-900/40 border border-cyan-700/50 hover:bg-cyan-900/60 text-xs text-cyan-300 font-semibold transition-colors cursor-pointer"
                      >
                        View Song Wishlist
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setWizardStep(5)}
                      className="px-5 py-2.5 text-xs font-bold rounded-xl bg-violet-600 hover:bg-violet-500 text-white shadow-lg flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>Continue to Game Shows</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 5: GAME SHOWS & COMPETITIONS */}
              {wizardStep === 5 && (
                <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 5 of 6</span>
                    <h3 className="text-lg font-bold text-white mt-1">Set Up Game Shows & Contests</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Choose between Speed Trivia Battles with streak multipliers, the Singer Fortune Wheel with Grand Finale retention, or 5-Judge Karaoke Tournaments.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between">
                      <div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Rapid Speed Battles
                        </span>
                        <h4 className="text-sm font-bold text-white mt-2">Crowd Trivia with Combo Multipliers</h4>
                        <p className="text-xs text-slate-400 mt-1">
                          Consecutive correct answers reward players with up to 3.0x combo score multipliers displayed next to their names.
                        </p>
                      </div>
                      <button
                        onClick={() => onStartTrivia && onStartTrivia({ era: 'all', topic: 'music' })}
                        className="mt-4 w-full py-2 text-xs font-bold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center justify-center space-x-1 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Launch Trivia Round</span>
                      </button>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between">
                      <div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">
                          Host Grand Finale
                        </span>
                        <h4 className="text-sm font-bold text-white mt-2">Singer Fortune Wheel</h4>
                        <p className="text-xs text-slate-400 mt-1">
                          Prizes grow each round. To stop winners leaving early, all previous winners qualify for the Final Spin spun by the Host for $100 Cash!
                        </p>
                      </div>
                      <button
                        onClick={() => onStartWheelGame && onStartWheelGame({ roundNumber: 1 })}
                        className="mt-4 w-full py-2 text-xs font-bold rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white transition-all flex items-center justify-center space-x-1 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Fortune Wheel</span>
                      </button>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between">
                      <div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                          Official Tournament
                        </span>
                        <h4 className="text-sm font-bold text-white mt-2">Karaoke Vocal Championship</h4>
                        <p className="text-xs text-slate-400 mt-1">
                          3 rounds, vocal genres, 5 signed-in official judges (60% weight), and anonymous crowd rating on mobile (40% weight).
                        </p>
                      </div>
                      <button
                        onClick={() => onOpenTab && onOpenTab('games')}
                        className="mt-4 w-full py-2 text-xs font-bold rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-all flex items-center justify-center space-x-1 cursor-pointer"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>Manage Vocal Contest</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setWizardStep(4)}
                      className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setWizardStep(6)}
                      className="px-5 py-2.5 text-xs font-bold rounded-xl bg-violet-600 hover:bg-violet-500 text-white shadow-lg flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>Continue to Promotions & Ads</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 6: PROMOTIONS & ADS */}
              {wizardStep === 6 && (
                <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider">Step 6 of 6</span>
                    <h3 className="text-lg font-bold text-white mt-1">Set Up Promotions & Broadcast Specials</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Broadcast drink specials, performer food perks, and VIP table packages across Stage Display tickers and Guest mobile screens.
                    </p>
                  </div>

                  <form onSubmit={handleWizBroadcastPromo} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Broadcast Text for Stage & Mobile Screen Tickers
                      </label>
                      <input
                        type="text"
                        required
                        value={wizPromoText}
                        onChange={(e) => setWizPromoText(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setWizardStep(5)}
                        className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 shadow-lg flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Radio className="w-4 h-4" />
                        <span>Push Live Announcement to Stage & Guests</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB: PERFORMANCE RACK BUILDER */}
          {activeTab === 'rack_builder' && renderRackBuilderSection(false)}

          {/* TAB: LEGACY SYSTEM & DATABASE MIGRATION GUIDE */}
          {activeTab === 'migration' && (
            <div className="space-y-6">
              {/* Guide Header Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/80 via-blue-950/50 to-slate-900 border border-cyan-500/40 shadow-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-cyan-400" /> Legacy Software File &amp; Database Migration Guide
                  </span>
                  <span className="text-xs text-neutral-400 font-mono">Index Architecture v3.2</span>
                </div>
                <h3 className="text-xl font-black text-white font-display">
                  Which File from Which System to Export for Instant ShowDrive Transfer
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Moving from another hosting software? ShowDrive’s established index maps existing singer names, song histories, key shift adjustments, and venue tags into live profiles. Here is the exact file to locate for each system.
                </p>
              </div>

              {/* System Selector Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {[
                  { id: 'compuhost', name: 'CompuHost', file: 'History.csv' },
                  { id: 'karafun', name: 'KaraFun', file: 'history_export.csv' },
                  { id: 'songbookdb', name: 'SongbookDB', file: 'requests.tsv' },
                  { id: 'openkj', name: 'OpenKJ', file: 'openkj.sqlite' },
                  { id: 'karma', name: 'Karma Karaoke', file: 'SingerHistory.csv' },
                  { id: 'virtualdj', name: 'VirtualDJ', file: 'history.csv' },
                  { id: 'csv_custom', name: 'Excel / CSV', file: 'Any Spreadsheet' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedMigrationSystem(s.id as any)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedMigrationSystem === s.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-lg'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-white truncate">{s.name}</div>
                    <div className="text-[10px] text-cyan-400 font-mono truncate">{s.file}</div>
                  </button>
                ))}
              </div>

              {/* System Detail Card */}
              {selectedMigrationSystem === 'compuhost' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-bold text-white">CompuHost Karaoke System Migration</h4>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          100% Automatic Column Detection
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Transfers entire historical patron singer roster, past songbook choices, and key shifts.
                      </p>
                    </div>

                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with CompuHost</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /> Exact File Name &amp; Default Directory
                      </span>
                      <div className="space-y-1.5 font-mono text-[11px]">
                        <div>
                          <span className="text-slate-400">Target File: </span>
                          <strong className="text-amber-300 font-bold">History.csv</strong>{' '}
                          <span className="text-slate-500">(or Singers.csv / Singers.dbf)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 break-all text-neutral-300">
                          C:\Program Files (x86)\Karaoke CompuHost\Data\History.csv
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-normal">
                        <strong>Export Steps in CompuHost:</strong> Click <em>File &rarr; Export Data &rarr; Singer History</em>. Choose CSV format and save to your desktop.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Established Indexing in ShowDrive
                      </span>
                      <ul className="space-y-1.5 text-slate-300 text-[11px]">
                        <li>• <strong className="text-white">Singer Name</strong> &rarr; Creates or updates permanent <code className="text-cyan-300">SingerProfile</code>.</li>
                        <li>• <strong className="text-white">Song Title &amp; Artist</strong> &rarr; Indexed into chronologically sorted performance history.</li>
                        <li>• <strong className="text-white">Key Shift (+1, -2, etc.)</strong> &rarr; Preserved so DJ booth automatically recalls customer pitch.</li>
                        <li>• <strong className="text-white">Venue / Location</strong> &rarr; Populates multi-venue history for location filtering.</li>
                        <li>• <strong className="text-white">Visits Count &amp; Badges</strong> &rarr; Automatically computes VIP Headliner milestones.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'karafun' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-bold text-white">KaraFun Business &amp; Host Migration</h4>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          Direct CSV Export Support
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Transfers session histories, regular singers list, and favorite tracks.
                      </p>
                    </div>

                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with KaraFun</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /> Exact File Name &amp; Export Location
                      </span>
                      <div className="space-y-1.5 font-mono text-[11px]">
                        <div>
                          <span className="text-slate-400">Target File: </span>
                          <strong className="text-amber-300 font-bold">history_export.csv</strong>{' '}
                          <span className="text-slate-500">(or karafun_favorites.csv)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 break-all text-neutral-300">
                          Documents\KaraFun\Export\history_export.csv
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-normal">
                        <strong>Export Steps in KaraFun:</strong> Open KaraFun app &rarr; <em>Settings / Session Management</em> &rarr; <em>History</em> &rarr; Click <strong>Export Session History to CSV</strong>.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Established Indexing in ShowDrive
                      </span>
                      <ul className="space-y-1.5 text-slate-300 text-[11px]">
                        <li>• <strong className="text-white">Singer Name</strong> &rarr; Creates ShowDrive patron profile with stylish avatar.</li>
                        <li>• <strong className="text-white">Song Title &amp; Artist</strong> &rarr; Logged with timestamps and matched to ShowDrive catalog.</li>
                        <li>• <strong className="text-white">1-Click Live Queue</strong> &rarr; When the singer walks in, tap their name to drop favorites straight into queue.</li>
                        <li>• <strong className="text-white">Loyalty Points</strong> &rarr; Patron gets instant 500 monthly bonus points for venue perks.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'songbookdb' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-bold text-white">SongbookDB Database Migration</h4>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          TSV &amp; CSV Tab-Delimited
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Migrates singer requests, venue codes, and transpositions directly from cloud backups.
                      </p>
                    </div>

                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with SongbookDB</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /> Exact File Name &amp; Download Path
                      </span>
                      <div className="space-y-1.5 font-mono text-[11px]">
                        <div>
                          <span className="text-slate-400">Target File: </span>
                          <strong className="text-amber-300 font-bold">requests_export.tsv</strong>{' '}
                          <span className="text-slate-500">(or singers_export.csv)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 break-all text-neutral-300">
                          SongbookDB Host Dashboard &rarr; Account / Tools &rarr; Export All History
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-normal">
                        <strong>Export Steps in SongbookDB:</strong> Log into your DJ dashboard &rarr; Go to <em>Tools &amp; Backups</em> &rarr; Click <strong>Download Full Performer History</strong>.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Established Indexing in ShowDrive
                      </span>
                      <ul className="space-y-1.5 text-slate-300 text-[11px]">
                        <li>• <strong className="text-white">Username</strong> &rarr; Preserved so singers use their familiar handle on mobile screens.</li>
                        <li>• <strong className="text-white">Venue Code / Name</strong> &rarr; Maps each performance to the exact venue where it occurred.</li>
                        <li>• <strong className="text-white">Key Transposition</strong> &rarr; Automatically applied when the host cues up their songs.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'openkj' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-bold text-white">OpenKJ Rotation History Migration</h4>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          SQLite DB &amp; CSV Rotation Export
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Transfers rotation queues, key shifts, and venue locations from OpenKJ.
                      </p>
                    </div>

                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with OpenKJ</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /> Exact File Name &amp; Directory
                      </span>
                      <div className="space-y-1.5 font-mono text-[11px]">
                        <div>
                          <span className="text-slate-400">Target File: </span>
                          <strong className="text-amber-300 font-bold">rotation_history.csv</strong>{' '}
                          <span className="text-slate-500">(or openkj.sqlite)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 break-all text-neutral-300">
                          Windows: C:\Users\&lt;YourUser&gt;\.openkj\rotation_history.csv<br />
                          macOS: ~/.openkj/openkj.sqlite
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-normal">
                        <strong>Export Steps in OpenKJ:</strong> File &rarr; Export &rarr; <em>Export Singer Rotation &amp; Queue History to CSV</em>.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Established Indexing in ShowDrive
                      </span>
                      <ul className="space-y-1.5 text-slate-300 text-[11px]">
                        <li>• <strong className="text-white">Singer &amp; Song</strong> &rarr; Formats into unified ShowDrive rotation engine.</li>
                        <li>• <strong className="text-white">KeyChange</strong> &rarr; Converts directly to ShowDrive semitone pitch shifts.</li>
                        <li>• <strong className="text-white">VenueName</strong> &rarr; Indexed for venue regulars filtering.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'karma' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <h4 className="text-lg font-bold text-white">Karma Karaoke / TriceraSoft Migration</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Transfers performer logs, history timelines, and key adjustments.
                      </p>
                    </div>
                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with Karma</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px]">Exact File Name &amp; Path</span>
                      <div className="font-mono text-[11px] p-2 rounded-lg bg-slate-900 border border-slate-800 text-neutral-300">
                        C:\Karaoke\KarmaData\SingerHistory.csv
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Export from Karma via <em>Settings &rarr; History Logs &rarr; Export to CSV</em>.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px]">ShowDrive Index</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Maps Performer, Title, Artist, Date, and Key into ShowDrive’s singer profiles and 1-click rotation queue.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'virtualdj' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <h4 className="text-lg font-bold text-white">VirtualDJ Pro History Migration</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Extracts karaoke song logs and singer tags from VirtualDJ history playlists.
                      </p>
                    </div>
                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with VirtualDJ</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px]">Exact File Name &amp; Path</span>
                      <div className="font-mono text-[11px] p-2 rounded-lg bg-slate-900 border border-slate-800 text-neutral-300">
                        Documents\VirtualDJ\History\YYYY-MM-DD.m3u or history.csv
                      </div>
                      <p className="text-[11px] text-slate-400">
                        In VirtualDJ sidebar &rarr; expand <em>History</em> &rarr; right-click date &rarr; choose <em>Export as CSV</em>.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px]">ShowDrive Index</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Converts played track titles, artists, and singer notes into ShowDrive’s performance log.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {selectedMigrationSystem === 'csv_custom' && (
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <h4 className="text-lg font-bold text-white">Excel, Google Sheets &amp; Custom CSV Migration</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Copy and paste directly from any spreadsheet without reformatting.
                      </p>
                    </div>
                    <button
                      onClick={() => onOpenTab && onOpenTab('migration')}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>Launch Migration Hub with Custom CSV</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px]">Supported Column Headers</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        ShowDrive’s intelligent indexer automatically detects any of these column names:
                      </p>
                      <div className="font-mono text-[10px] space-y-1 text-neutral-300">
                        <div><strong>Singer:</strong> Singer, Customer, Performer, Username, Name</div>
                        <div><strong>Song:</strong> Song, Title, Song Title, Track, Track Name</div>
                        <div><strong>Artist:</strong> Artist, Band, Performer</div>
                        <div><strong>Key:</strong> Key, Key Shift, Pitch, Semitones</div>
                        <div><strong>Location:</strong> Location, Venue, Bar, Pub, Club</div>
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px]">Quick Copy-Paste Tip</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        You do not even need to save a file! Simply select all cells in Excel or Google Sheets, press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono">Ctrl+C</kbd>, and paste directly into ShowDrive’s Migration Hub.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Bar at Bottom of Migration Guide */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span className="text-xs text-slate-300 font-medium">
                    Ready to populate your customer database right now?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpenTab && onOpenTab('migration')}
                    className="py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Open Host Migration Workspace &rarr;</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('chat')}
                    className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition cursor-pointer"
                  >
                    Ask AI Migration Questions
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INTERACTIVE AI EXPERT CHAT */}
          {activeTab === 'chat' && (
            <div className="flex flex-col h-[520px] bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden">
              {/* Message scroll list */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {chatHistory.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start space-x-3 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow ${
                          isUser
                            ? 'bg-violet-600 text-white'
                            : 'bg-gradient-to-tr from-indigo-500 to-fuchsia-600 text-white'
                        }`}
                      >
                        {isUser ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                      </div>

                      <div
                        className={`max-w-[82%] p-4 rounded-2xl text-xs leading-relaxed space-y-2 ${
                          isUser
                            ? 'bg-violet-600 text-white rounded-tr-none'
                            : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none shadow-md'
                        }`}
                      >
                        <div className="whitespace-pre-wrap font-sans">{msg.content}</div>

                        {/* Executable 1-Click Action Buttons */}
                        {msg.actions && msg.actions.length > 0 && (
                          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-2">
                            {msg.actions.map((act, i) => (
                              <button
                                key={i}
                                onClick={() => executeAction(act)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-600/40 hover:bg-violet-600 text-violet-200 hover:text-white border border-violet-500/50 shadow-sm transition-all flex items-center space-x-1"
                              >
                                <Zap className="w-3.5 h-3.5 text-amber-400" />
                                <span>{act.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {isSending && (
                  <div className="flex items-center space-x-2 text-xs text-slate-400 p-2">
                    <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                    <span>Maestro AI is thinking and formulating actions...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Prompt Suggestion Chips */}
              <div className="px-4 py-2 bg-slate-900/90 border-t border-slate-800 flex items-center space-x-2 overflow-x-auto text-[11px] no-scrollbar">
                <span className="text-slate-500 font-semibold shrink-0">Suggestions:</span>
                {[
                  'Which file do I export from CompuHost?',
                  'How to migrate KaraFun singer history',
                  'Transfer SongbookDB database to ShowDrive',
                  'Migrate OpenKJ rotation history',
                  'How do I set up a new venue?',
                  'Configure soundpads & Lyria FX',
                  'Start 90s rock trivia battle',
                  'Create 2-for-1 happy hour special',
                ].map((sugg, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendMessage(sugg)}
                    className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0 border border-slate-700 transition-colors"
                  >
                    {sugg}
                  </button>
                ))}
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="p-3 bg-slate-900 border-t border-slate-800 flex items-center space-x-2"
              >
                <input
                  type="text"
                  placeholder="Ask anything about venue setup, FX, games, promotions, or operating functions..."
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={!inputMessage.trim() || isSending}
                  className="p-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white shadow-md transition-all"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* TAB 3: COMMON FUNCTIONS COMMAND DECK */}
          {activeTab === 'commands' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-white">Common Live Functions & Instant Dispatches</h3>
                <p className="text-xs text-slate-400">
                  Quick-fire operational triggers to control your live DJ set, trivia games, fortune wheel, and venue announcements.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  onClick={() => onTriggerSound && onTriggerSound('airhorn')}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">🎺</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors">
                    Drop Air Horn
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Instant DJ reggaeton air horn blast</p>
                </button>

                <button
                  onClick={() => onTriggerSound && onTriggerSound('cheer')}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">👏</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                    Trigger Crowd Applause
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Swells venue energy for performers</p>
                </button>

                <button
                  onClick={() => onStartTrivia && onStartTrivia({ topic: 'music', era: 'all' })}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">⚡</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-cyan-400 transition-colors">
                    Start Live Trivia Battle
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Launches speed round with combo streaks</p>
                </button>

                <button
                  onClick={() => onStartWheelGame && onStartWheelGame({ roundNumber: 1 })}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-fuchsia-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">🎡</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-fuchsia-400 transition-colors">
                    Launch Singer Fortune Wheel
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Selects singer in queue to spin for prizes</p>
                </button>

                <button
                  onClick={() => onSpinWheel && onSpinWheel()}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-yellow-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">💫</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-yellow-400 transition-colors">
                    Spin Active Wheel
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Spins the fortune wheel live on stage</p>
                </button>

                <button
                  onClick={() =>
                    onSetAnnouncement &&
                    onSetAnnouncement('🍹 Happy Hour: 2-for-1 craft drafts and cocktails at the bar!', 'specials')
                  }
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">🍹</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors">
                    Broadcast Happy Hour Special
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Displays on Stage and Mobile tickers</p>
                </button>

                <button
                  onClick={() => onTriggerVirtualHostCue && onTriggerVirtualHostCue('singer_call')}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-violet-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">🎙️</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-violet-400 transition-colors">
                    Call Singer to Mic
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Virtual Host audible announcement</p>
                </button>

                <button
                  onClick={() => onOpenTab && onOpenTab('venue')}
                  className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-blue-500/60 transition-all text-left group"
                >
                  <span className="text-2xl block mb-1">🏢</span>
                  <h4 className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors">
                    Open Venue Switcher
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1">Manage venues, songs, singers & deals</p>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>AI Operations Copilot: Venues, FX, Libraries, Game Shows & Promotions</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors"
          >
            Close Expert
          </button>
        </div>
      </div>
    </div>
  );
};
