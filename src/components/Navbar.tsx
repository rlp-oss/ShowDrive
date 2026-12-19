import React, { useEffect, useState } from 'react';
import { ClientConsoleView, User, Venue, HostSubscriptionStatus } from '../types';
import {
  Tv,
  Smartphone,
  ShieldCheck,
  LogIn,
  LogOut,
  Radio,
  Building2,
  ExternalLink,
  Settings,
  Menu,
  PanelLeftClose,
  Home,
  Users,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  Gamepad2,
  Trophy,
  Gift,
  Sparkles,
  SlidersHorizontal,
  Monitor,
  Mic2,
  CalendarDays,
  CreditCard,
  Terminal,
  Wrench,
} from 'lucide-react';
import { ShowDriveLogo } from './ShowDriveLogo';
import { SiteWideSearchBar, SiteWideQueuePayload } from './SiteWideSearchBar';
import { LocalBridgeStatusPill } from './LocalBridgeNotice';

interface NavbarProps {
  currentView: ClientConsoleView;
  onChangeView: (view: ClientConsoleView) => void;
  isConnected: boolean;
  currentUser: User | null;
  activeVenue?: Venue;
  currentSubscription?: HostSubscriptionStatus;
  isHostSidebarVisible?: boolean;
  onToggleHostSidebar?: () => void;
  onSetHostSidebarVisible?: (visible: boolean) => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onOpenVenueManager?: () => void;
  onOpenSettings?: (tab?: 'profile' | 'navigation' | 'venues' | 'roster' | 'schedule' | 'screens' | 'offline' | 'library' | 'database' | 'security' | 'data' | 'admin') => void;
  onOpenVideoSettings?: () => void;
  onOpenBoothAudioSettings?: () => void;
  onOpenSingerMigration?: () => void;
  onOpenEngineerPayouts?: () => void;
  onOpenMonthlyPrizes?: () => void;
  onOpenPromotionsModal?: () => void;
  onOpenAiExpert?: () => void;
  onOpenSubscriptionModal?: () => void;
  onOpenLicensingGuide?: () => void;
  onNavigateToHostTab?: (tab: 'karaoke' | 'dj' | 'games' | 'library' | 'media' | 'sunday_studio') => void;
  onQueueSong?: (song: SiteWideQueuePayload) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onChangeView,
  isConnected,
  currentUser,
  activeVenue,
  isHostSidebarVisible,
  onToggleHostSidebar,
  onSetHostSidebarVisible,
  onOpenAuthModal,
  onLogout,
  onOpenVenueManager,
  onOpenSettings,
  onOpenVideoSettings,
  onOpenBoothAudioSettings,
  onOpenSingerMigration,
  onOpenEngineerPayouts,
  onOpenMonthlyPrizes,
  onOpenPromotionsModal,
  onOpenAiExpert,
  onOpenSubscriptionModal,
  onNavigateToHostTab,
  onQueueSong,
}) => {
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [isSetupAdminOpen, setIsSetupAdminOpen] = useState(false);

  const isControlled = typeof isHostSidebarVisible === 'boolean' && (Boolean(onToggleHostSidebar) || Boolean(onSetHostSidebarVisible));
  const isMenuOpen = isControlled ? Boolean(isHostSidebarVisible) : internalMenuOpen;

  const setMenuOpen = (next: boolean) => {
    if (isControlled) {
      if (onSetHostSidebarVisible) {
        onSetHostSidebarVisible(next);
      } else if (onToggleHostSidebar && next !== isMenuOpen) {
        onToggleHostSidebar();
      }
    } else {
      setInternalMenuOpen(next);
    }
  };

  const toggleMenu = () => setMenuOpen(!isMenuOpen);
  const closeMenu = () => setMenuOpen(false);

  // Close Master Side Menu on Escape or toggle with Ctrl/Cmd + B
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isMenuOpen) {
        closeMenu();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        event.preventDefault();
        toggleMenu();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen]);

  const handleSelectView = (view: ClientConsoleView) => {
    onChangeView(view);
    closeMenu();
  };

  const userInitials = currentUser?.username
    ? currentUser.username
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'SD';

  const userRoleLabel = currentUser
    ? currentUser.hostPermissions?.isAssignedShowHost
      ? 'Show Host'
      : currentUser.role
    : '';

  return (
    <>
      {/* Minimal Clean Header: Menu Toggle + Brand + Top Search Bar + Local Bridge Status Pill */}
      <header className="sticky top-0 z-40 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800/90">
        <div className="max-w-[1920px] mx-auto px-2.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          {/* Left: Master Side Menu Toggle + Return to Landing Page Icon */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMenu}
              aria-expanded={isMenuOpen}
              aria-controls="master-side-menu"
              aria-label={isMenuOpen ? 'Hide Master Menu' : 'Open Master Menu'}
              title={isMenuOpen ? 'Hide Master Menu (Ctrl+B)' : 'Open Master Menu (Ctrl+B)'}
              className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isMenuOpen
                  ? 'bg-neutral-800 border-neutral-700 text-white'
                  : 'bg-neutral-900/70 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800 hover:border-neutral-700'
              }`}
            >
              {isMenuOpen ? <PanelLeftClose className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('landing')}
              className="flex items-center shrink-0 cursor-pointer group rounded-lg px-1 py-0.5 transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              title="Return to Landing Page"
              aria-label="ShowDrive — Return to Landing Page"
            >
              <ShowDriveLogo size="sm" showText={true} />
            </button>
          </div>

          {/* Center & Right: Host DJ Quick-Search + Local Bridge (hidden on Guest & Stage views) */}
          {currentView !== 'guest' && currentView !== 'stage' ? (
            <>
              <div className="flex-1 max-w-5xl mx-auto min-w-0">
                <SiteWideSearchBar
                  activeVenue={activeVenue}
                  onNavigateToView={(view) => onChangeView(view)}
                  onNavigateToHostTab={onNavigateToHostTab}
                  onQueueSong={onQueueSong}
                  onOpenAuthModal={onOpenAuthModal}
                  onOpenSubscriptionModal={onOpenSubscriptionModal}
                  className="w-full"
                />
              </div>

              <div className="flex items-center shrink-0">
                <LocalBridgeStatusPill variant="header" />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              {currentView === 'guest' && (
                <span className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] font-mono font-bold text-fuchsia-300 whitespace-nowrap">
                  Room #{activeVenue?.code || 'LIVE'}
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Backdrop Scrim for Master Side Menu */}
      <div
        onClick={closeMenu}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] transition-opacity duration-200 ${
          isMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Hideable Master Side Menu */}
      <aside
        id="master-side-menu"
        aria-label="Master Navigation Menu"
        aria-hidden={!isMenuOpen}
        className={`fixed top-0 left-0 bottom-0 z-50 w-72 sm:w-80 max-w-[86vw] bg-neutral-950 border-r border-neutral-800 shadow-2xl flex flex-col transition-transform duration-200 ease-out ${
          isMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Header: Brand + Hide Button */}
        <div className="px-4 h-14 border-b border-neutral-800/90 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSelectView('landing')}
            className="flex items-center gap-2.5 cursor-pointer group text-left min-w-0"
            title="Return to Landing Page"
          >
            <ShowDriveLogo
              size="sm"
              showText={true}
              subtitle="Live DJ, Karaoke & Recording Studio"
            />
          </button>

          <button
            type="button"
            onClick={closeMenu}
            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Hide Master Menu"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
            <span>Hide</span>
          </button>
        </div>

        {/* Scrollable Navigation & Workspace Controls */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* Console Views (Previously Top-Left Sliding Menu) */}
          <nav aria-label="Console views" className="space-y-1">
            <div className="px-2.5 pb-1.5 text-xs font-medium text-neutral-500">
              Workspaces
            </div>

            <button
              type="button"
              onClick={() => handleSelectView('landing')}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                currentView === 'landing'
                  ? 'bg-neutral-800 text-white'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
              }`}
            >
              <Home className="w-4 h-4 text-neutral-400 shrink-0" />
              <span className="truncate">Home</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('host')}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 cursor-pointer whitespace-nowrap ${
                currentView === 'host'
                  ? 'sd-brand-cyan'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <Radio className={`w-4 h-4 shrink-0 ${currentView === 'host' ? 'text-cyan-300' : 'text-neutral-400'}`} />
              <span className="truncate">Host Deck</span>
            </button>

            {onNavigateToHostTab && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onNavigateToHostTab('games');
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 text-amber-200 hover:text-white hover:bg-amber-950/40 border border-amber-500/20 cursor-pointer whitespace-nowrap"
                  title="Open Game Shows & Points Studio (Bingo, Trivia, Prize Wheel, Vocal Contest & Polls)"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0 text-amber-400" />
                  <span className="truncate">Game Shows &amp; Points</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onNavigateToHostTab('library');
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent cursor-pointer whitespace-nowrap"
                  title="Open Media Library (Local Drives, Google Drive, Playlists & Streaming)"
                >
                  <FolderOpen className="w-4 h-4 shrink-0 text-cyan-400" />
                  <span className="truncate">Media Library</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onNavigateToHostTab('sunday_studio');
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent cursor-pointer whitespace-nowrap"
                  title="Open Recording Studio & Mini-DAW"
                >
                  <Mic2 className="w-4 h-4 shrink-0 text-rose-400" />
                  <span className="truncate">Recording Studio</span>
                </button>
              </>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleSelectView('stage')}
                className={`flex-1 px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 cursor-pointer whitespace-nowrap min-w-0 ${
                  currentView === 'stage'
                    ? 'sd-brand-gold'
                    : 'text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent'
                }`}
              >
                <Tv className={`w-4 h-4 shrink-0 ${currentView === 'stage' ? 'text-amber-300' : 'text-neutral-400'}`} />
                <span className="truncate">Stage</span>
              </button>
              {(onOpenVideoSettings || onOpenSettings) && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    if (onOpenVideoSettings) {
                      onOpenVideoSettings();
                    } else {
                      onOpenSettings?.('screens');
                    }
                  }}
                  className="p-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Multi-Output Stage & Pop-Out Monitor Routing"
                  aria-label="Multi-Output Stage and Pop-Out Monitor Routing"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleSelectView('guest')}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                currentView === 'guest'
                  ? 'bg-cyan-600/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <Smartphone className={`w-4 h-4 shrink-0 ${currentView === 'guest' ? 'text-cyan-400' : 'text-neutral-400'}`} />
              <span className="truncate">Guest</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('social')}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                currentView === 'social'
                  ? 'bg-rose-600/20 text-rose-200 border border-rose-500/40'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <Users className={`w-4 h-4 shrink-0 ${currentView === 'social' ? 'text-rose-400' : 'text-neutral-400'}`} />
              <span className="truncate">Social</span>
            </button>
          </nav>

          {/* Points, Prizes & Crowd Rewards */}
          {(onOpenMonthlyPrizes || onOpenPromotionsModal || onOpenAiExpert) && (
            <div className="pt-4 border-t border-neutral-800/80 space-y-1">
              <div className="px-2.5 pb-1 text-xs font-medium text-neutral-500">
                Points, Prizes &amp; Tools
              </div>

              {onOpenMonthlyPrizes && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onOpenMonthlyPrizes();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 text-neutral-200 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer whitespace-nowrap"
                  title="Monthly Championship Points Leaderboard & Season Prizes"
                >
                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">Monthly Prizes &amp; Points</span>
                </button>
              )}

              {onOpenPromotionsModal && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onOpenPromotionsModal();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 text-neutral-200 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer whitespace-nowrap"
                  title="Venue Promotions, Drink Deals & Points Redemption Receipts"
                >
                  <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">Promotions &amp; Deals</span>
                </button>
              )}

              {onOpenAiExpert && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onOpenAiExpert();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 text-neutral-200 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer whitespace-nowrap"
                  title="Open ShowDrive AI Stage Copilot"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="truncate">AI Stage Copilot</span>
                </button>
              )}
            </div>
          )}

          {/* Clear Visual Divider + Collapse-by-Default Setup & Admin Group */}
          <div className="pt-4 border-t-2 border-neutral-800 space-y-2">
            <button
              type="button"
              onClick={() => setIsSetupAdminOpen((prev) => !prev)}
              aria-expanded={isSetupAdminOpen}
              className="w-full px-2.5 py-2 rounded-lg bg-neutral-900/50 hover:bg-neutral-900 border border-neutral-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              title="Toggle Setup & Admin tools (collapsed by default during live shows)"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300 truncate">
                  Setup &amp; Admin
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-medium text-neutral-500">
                  {isSetupAdminOpen ? 'Hide' : 'Expand'}
                </span>
                {isSetupAdminOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                )}
              </div>
            </button>

            {isSetupAdminOpen && (
              <div className="space-y-1.5 pl-1 pt-0.5">
                {onOpenVenueManager && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenVenueManager();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    title="Switch or edit venue details"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Building2 className="w-4 h-4 text-neutral-400 shrink-0" />
                      <div className="flex flex-col text-left min-w-0">
                        <span className="text-xs font-semibold text-white truncate">
                          {activeVenue ? activeVenue.name : 'Default Venue'}
                        </span>
                        <span className="text-[10px] text-neutral-400 truncate">
                          Active venue &amp; settings
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  </button>
                )}

                {onOpenBoothAudioSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenBoothAudioSettings();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800/80 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    title="Configure Auto-Fade, Ambient Filler Music & Library Separation"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-medium text-white truncate">Booth Audio &amp; Auto-Fade</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  </button>
                )}

                {onOpenVideoSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenVideoSettings();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800/80 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    title="Configure External TVs, Pop-Out Stage Window & Split-Monitor Video Outputs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Monitor className="w-4 h-4 text-purple-400 shrink-0" />
                      <span className="text-xs font-medium text-white truncate">Stage &amp; Video Outputs</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  </button>
                )}

                {onOpenSingerMigration && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenSingerMigration();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800/80 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    title="Import CSV singer histories & migrate singer profiles"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Mic2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-medium text-white truncate">Singer History Migration</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  </button>
                )}

                {onOpenEngineerPayouts && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenEngineerPayouts();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800/80 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    title="Configure Engineer Payout Pricing, Stripe Connect Express Escrow & Tax Exports"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CreditCard className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span className="text-xs font-medium text-white truncate">Engineer Payouts &amp; Pricing</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  </button>
                )}

                {onOpenSettings && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        onOpenSettings('schedule');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800/80 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      title="Manage Host Schedules, Shifts & Roster Permissions"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CalendarDays className="w-4 h-4 text-sky-400 shrink-0" />
                        <span className="text-xs font-medium text-white truncate">Host Schedules &amp; Roster</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        onOpenSettings('admin');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800 border border-amber-500/25 text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      title="Database, Security Policy, Data Management & Local Admin Console"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs font-medium text-white truncate">Local Admin Console</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Real-Time Connection State (live WebSocket status) */}
            <div
              className="px-3 pt-1 flex items-center justify-between text-xs text-neutral-400"
              title={isConnected ? 'Real-Time WebSocket Connected' : 'Reconnecting to Server...'}
            >
              <span>Live sync</span>
              <span className="flex items-center gap-1.5 text-neutral-300">
                <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span>{isConnected ? 'Synced' : 'Reconnecting'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Account Footer: User Name, Role & Sign Out / Sign In */}
        <div className="p-3 border-t border-neutral-800 bg-neutral-950 shrink-0 space-y-2">
          {currentUser ? (
            <>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  if (onOpenSettings) {
                    onOpenSettings('profile');
                  } else {
                    onOpenSubscriptionModal?.();
                  }
                }}
                className="w-full px-3 py-2.5 rounded-lg hover:bg-neutral-900 flex items-center gap-3 transition-colors cursor-pointer text-left"
                title="Account & Profile Settings"
              >
                <div className="w-9 h-9 rounded-full bg-neutral-800 border border-neutral-700 text-cyan-300 text-xs font-bold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-sm font-semibold text-white leading-tight truncate">
                    {currentUser.username}
                  </span>
                  <span className="text-xs text-neutral-400 capitalize flex items-center gap-1 mt-0.5 truncate">
                    <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate">{userRoleLabel}</span>
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onLogout();
                }}
                className="w-full py-2 px-3 rounded-lg bg-neutral-900 hover:bg-rose-950/50 border border-neutral-800 hover:border-rose-500/40 text-neutral-300 hover:text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                closeMenu();
                onOpenAuthModal();
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
