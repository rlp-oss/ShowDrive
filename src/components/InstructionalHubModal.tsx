import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  X,
  Search,
  Video,
  Plug,
  Disc3,
  Tv,
  Gamepad2,
  FileSignature,
  ExternalLink,
  PlayCircle,
  Download,
  Sparkles,
  Wrench,
  CheckCircle2,
  ArrowUpRight,
  MessageSquare,
} from 'lucide-react';
import {
  INSTRUCTIONAL_CATEGORIES,
  OBS_SPOTLIGHT_RESOURCES,
  CORE_DRIVER_RESOURCES,
  DAW_VIDEO_GUIDES,
  FEATURE_GUIDE_CARDS,
  type InstructionalCategoryId,
  type InstructionalQuickAction,
  type TutorialResourceLink,
} from '../data/instructionalGuides';

interface InstructionalHubModalProps {
  isOpen: boolean;
  initialCategory?: InstructionalCategoryId;
  onClose: () => void;
  isHostView?: boolean;
  onQuickAction?: (action: InstructionalQuickAction) => void;
  onOpenHelpAgent?: (initialQuestion?: string) => void;
}

const CATEGORY_ICONS: Record<InstructionalCategoryId, React.ComponentType<{ className?: string }>> = {
  all: BookOpen,
  obs: Video,
  daw: Plug,
  dj_booth: Disc3,
  karaoke_screens: Tv,
  game_shows: Gamepad2,
  contracting_payouts: FileSignature,
};

const RESOURCE_TYPE_STYLES: Record<
  TutorialResourceLink['type'],
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  video: {
    label: 'Video Tutorial',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    icon: PlayCircle,
  },
  plugin: {
    label: 'Plugin Directory',
    className: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    icon: Plug,
  },
  guide: {
    label: 'Official Guide',
    className: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    icon: BookOpen,
  },
  driver: {
    label: 'Driver Download',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    icon: Download,
  },
};

export const InstructionalHubModal: React.FC<InstructionalHubModalProps> = ({
  isOpen,
  initialCategory = 'all',
  onClose,
  isHostView = false,
  onQuickAction,
  onOpenHelpAgent,
}) => {
  const [activeCategory, setActiveCategory] = useState<InstructionalCategoryId>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory || 'all');
    }
  }, [isOpen, initialCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredObsResources = useMemo(() => {
    if (activeCategory !== 'all' && activeCategory !== 'obs') return [];
    if (!normalizedQuery) return OBS_SPOTLIGHT_RESOURCES;
    return OBS_SPOTLIGHT_RESOURCES.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.subtitle.toLowerCase().includes(normalizedQuery) ||
        (item.badge || '').toLowerCase().includes(normalizedQuery)
    );
  }, [activeCategory, normalizedQuery]);

  const filteredDawGuides = useMemo(() => {
    if (activeCategory !== 'all' && activeCategory !== 'daw') return [];
    if (!normalizedQuery) return DAW_VIDEO_GUIDES;
    return DAW_VIDEO_GUIDES.filter(
      (daw) =>
        daw.dawName.toLowerCase().includes(normalizedQuery) ||
        daw.osSupport.toLowerCase().includes(normalizedQuery) ||
        daw.midiProtocol.toLowerCase().includes(normalizedQuery) ||
        daw.audioLoopback.toLowerCase().includes(normalizedQuery) ||
        daw.setupSteps.some((s) => s.toLowerCase().includes(normalizedQuery)) ||
        daw.tutorialLinks.some(
          (l) => l.title.toLowerCase().includes(normalizedQuery) || l.subtitle.toLowerCase().includes(normalizedQuery)
        )
    );
  }, [activeCategory, normalizedQuery]);

  const filteredDriverResources = useMemo(() => {
    if (activeCategory !== 'all' && activeCategory !== 'daw' && activeCategory !== 'obs') return [];
    if (!normalizedQuery) return CORE_DRIVER_RESOURCES;
    return CORE_DRIVER_RESOURCES.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.subtitle.toLowerCase().includes(normalizedQuery) ||
        (item.badge || '').toLowerCase().includes(normalizedQuery)
    );
  }, [activeCategory, normalizedQuery]);

  const filteredFeatureGuides = useMemo(() => {
    return FEATURE_GUIDE_CARDS.filter((card) => {
      const matchesCat = activeCategory === 'all' || card.category === activeCategory;
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;
      return (
        card.title.toLowerCase().includes(normalizedQuery) ||
        card.summary.toLowerCase().includes(normalizedQuery) ||
        card.steps.some((s) => s.toLowerCase().includes(normalizedQuery)) ||
        (card.proTip || '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeCategory, normalizedQuery]);

  const totalVisibleItems =
    filteredObsResources.length +
    filteredDawGuides.length +
    filteredDriverResources.length +
    filteredFeatureGuides.length;

  const activeCategoryMeta =
    INSTRUCTIONAL_CATEGORIES.find((c) => c.id === activeCategory) || INSTRUCTIONAL_CATEGORIES[0];

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructional-hub-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-800 bg-neutral-900/90 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="instructional-hub-title" className="text-base sm:text-lg font-bold text-white leading-tight">
                ShowDrive Tutorials, OBS &amp; DAW Setup Hub
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5 line-clamp-2">
                Step-by-step OBS Studio &amp; plugin setup, DAW instructional videos, audio/MIDI drivers, and guides for every booth feature.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenHelpAgent && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHelpAgent();
                }}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ask Help Agent</span>
                <span className="sm:hidden">Ask AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tutorials Hub"
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Category Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-neutral-800 bg-neutral-950/90 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search OBS plugins, REAPER, Ableton, Logic, VB-Cable, 5-Stem AI, HDMI TVs, Contracting..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-neutral-900 border border-neutral-800 focus:border-cyan-500/60 focus:outline-none text-xs sm:text-sm text-white placeholder-neutral-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-neutral-400 shrink-0 hidden md:block">
              {activeCategoryMeta.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {INSTRUCTIONAL_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id];
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer border ${
                    isActive
                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-cyan-300' : 'text-neutral-500'}`} />
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Instructional Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-8">
          {totalVisibleItems === 0 && (
            <div className="p-8 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-3">
              <p className="text-sm font-semibold text-white">No guides matched &ldquo;{searchQuery}&rdquo;</p>
              <p className="text-xs text-neutral-400">
                Try another keyword (like OBS, Ableton, Logic, MIDI, HDMI, or Contracting) or ask the live ShowDrive Help Agent directly.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white transition cursor-pointer"
                >
                  Reset Filters
                </button>
                {onOpenHelpAgent && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = searchQuery.trim();
                      onClose();
                      onOpenHelpAgent(q ? `How do I use ${q} in ShowDrive?` : undefined);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    Ask Help Agent Instead
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 1. OBS STUDIO SETUP & PLUGIN TUTORIAL LINKS */}
          {filteredObsResources.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-cyan-400" />
                    <span>OBS Studio Setup &amp; Pro Plugin Video Tutorials</span>
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Official OBS docs, verified plugin directory (Move Transition, Source Record, Downstream Keyer), and multi-cam video guides.
                  </p>
                </div>
                {isHostView && onQuickAction && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onQuickAction('open_obs');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Open OBS Studio Panel</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredObsResources.map((item) => {
                  const meta = RESOURCE_TYPE_STYLES[item.type];
                  const Icon = meta.icon;
                  return (
                    <a
                      key={item.title}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group p-4 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-cyan-500/45 transition flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 ${meta.className}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{item.badge || meta.label}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-neutral-500 group-hover:text-cyan-300 transition shrink-0" />
                        </div>
                        <h4 className="text-sm font-bold text-white group-hover:text-cyan-200 transition leading-snug">
                          {item.title}
                        </h4>
                        <p className="text-xs text-neutral-400 leading-relaxed">{item.subtitle}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-cyan-400 group-hover:text-cyan-300 inline-flex items-center gap-1">
                        <span>Open Resource</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. DAW VIDEO TUTORIALS & SHOWDRIVE BRIDGE ROUTING */}
          {filteredDawGuides.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Plug className="w-4 h-4 text-emerald-400" />
                    <span>DAW Instructional Videos &amp; ShowDrive Bridge Setup</span>
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Step-by-step MIDI sync, loopback routing, and official video courses for 7 industry DAWs.
                  </p>
                </div>
                {isHostView && onQuickAction && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onQuickAction('open_local_bridge');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto whitespace-nowrap"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Local Bridge Installer</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredDawGuides.map((daw) => (
                  <div
                    key={daw.id}
                    className="p-4 sm:p-5 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-base font-bold text-white">{daw.dawName}</h4>
                        <span className="text-[11px] font-mono text-neutral-400 bg-neutral-950 border border-neutral-800 px-2 py-0.5 rounded-md">
                          {daw.osSupport}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded-lg bg-neutral-950 border border-neutral-800/90">
                          <span className="text-neutral-500 block">MIDI Transport</span>
                          <span className="text-neutral-200 font-medium">{daw.midiProtocol}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-neutral-950 border border-neutral-800/90">
                          <span className="text-neutral-500 block">Audio Loopback</span>
                          <span className="text-neutral-200 font-medium">{daw.audioLoopback}</span>
                        </div>
                      </div>

                      <ol className="space-y-1.5 text-xs text-neutral-300 list-none p-0 m-0">
                        {daw.setupSteps.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-relaxed">
                            <span className="w-4 h-4 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="pt-3 border-t border-neutral-800 flex flex-wrap gap-2">
                      {daw.tutorialLinks.map((link) => (
                        <a
                          key={link.title}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700/80 hover:border-cyan-500/50 text-xs font-semibold text-neutral-200 hover:text-cyan-200 inline-flex items-center gap-1.5 transition"
                          title={link.subtitle}
                        >
                          <PlayCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span>{link.title}</span>
                          <ExternalLink className="w-3 h-3 text-neutral-500 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. VIRTUAL AUDIO & MIDI DRIVERS */}
          {filteredDriverResources.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-amber-400" />
                  <span>Virtual Audio Loopback &amp; MIDI Drivers (Included in Local Installer)</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Direct official links if you ever need to reinstall or inspect VB-Cable, loopMIDI, BlackHole 2ch, or macOS IAC Driver.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {filteredDriverResources.map((drv) => (
                  <a
                    key={drv.title}
                    href={drv.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group p-3.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-emerald-500/45 transition flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                          {drv.badge}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-neutral-500 group-hover:text-emerald-300 transition" />
                      </div>
                      <h4 className="text-xs font-bold text-white group-hover:text-emerald-200 transition">
                        {drv.title}
                      </h4>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">{drv.subtitle}</p>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* 4. COMPLETE SHOWDRIVE FEATURE OPERATING GUIDES */}
          {filteredFeatureGuides.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-fuchsia-400" />
                  <span>Step-by-Step Instructions for All ShowDrive Features</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Clear operational walkthroughs for every booth control, display output, crowd game, and recording contract tool.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredFeatureGuides.map((guide) => {
                  const catMeta = INSTRUCTIONAL_CATEGORIES.find((c) => c.id === guide.category);
                  return (
                    <article
                      key={guide.id}
                      className="p-4 sm:p-5 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                            {catMeta?.shortLabel || guide.category}
                          </span>
                          {onOpenHelpAgent && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenHelpAgent(`Walk me through: ${guide.title}`);
                              }}
                              className="text-[11px] font-semibold text-neutral-400 hover:text-cyan-300 inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Ask Agent</span>
                            </button>
                          )}
                        </div>

                        <div>
                          <h4 className="text-sm sm:text-base font-bold text-white">{guide.title}</h4>
                          <p className="text-xs text-neutral-400 mt-1 leading-relaxed">{guide.summary}</p>
                        </div>

                        <ol className="space-y-2 text-xs text-neutral-200 list-none p-0 m-0">
                          {guide.steps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                              <span className="w-5 h-5 rounded-md bg-neutral-950 border border-neutral-700 text-cyan-300 text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>

                        {guide.proTip && (
                          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-100/90 leading-relaxed">
                            <strong className="text-amber-300">Pro Tip:</strong> {guide.proTip}
                          </div>
                        )}
                      </div>

                      {(guide.quickAction || (guide.resources && guide.resources.length > 0)) && (
                        <div className="pt-3 border-t border-neutral-800 flex flex-wrap items-center gap-2">
                          {isHostView && guide.quickAction && onQuickAction && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onQuickAction(guide.quickAction!);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <span>{guide.quickActionLabel || 'Open Tool'}</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {guide.resources?.map((res) => (
                            <a
                              key={res.title}
                              href={res.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5 transition"
                            >
                              <span>{res.title}</span>
                              <ExternalLink className="w-3 h-3 text-neutral-400" />
                            </a>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-neutral-800 bg-neutral-900/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-neutral-400">
          <span>
            Need personalized setup help for your specific mixer, DAW, OBS scene layout, or venue TVs?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenHelpAgent && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHelpAgent();
                }}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat with ShowDrive Help Agent</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
