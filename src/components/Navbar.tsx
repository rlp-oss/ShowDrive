import React from 'react';
import { ClientConsoleView, User, Venue, HostSubscriptionStatus } from '../types';
import { Tv, Smartphone, ShieldCheck, LogIn, LogOut, Radio, Building2, ExternalLink, Settings } from 'lucide-react';
import { CrowdPilotLogo } from './CrowdPilotLogo';
import { SiteWideSearchBar } from './SiteWideSearchBar';

interface NavbarProps {
  currentView: ClientConsoleView;
  onChangeView: (view: ClientConsoleView) => void;
  isConnected: boolean;
  currentUser: User | null;
  activeVenue?: Venue;
  currentSubscription?: HostSubscriptionStatus;
  isHostSidebarVisible?: boolean;
  onToggleHostSidebar?: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onOpenVenueManager?: () => void;
  onOpenSettings?: (tab?: 'profile' | 'navigation' | 'venues' | 'roster' | 'screens' | 'library' | 'database' | 'security' | 'data' | 'admin') => void;
  onOpenAiExpert?: () => void;
  onOpenSubscriptionModal?: () => void;
  onOpenLicensingGuide?: () => void;
  onNavigateToHostTab?: (tab: 'karaoke' | 'dj' | 'games') => void;
  onQueueSong?: (song: { singerName?: string; songTitle: string; artist?: string; genre?: string; era?: string; notes?: string }) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onChangeView,
  isConnected,
  currentUser,
  activeVenue,
  onOpenAuthModal,
  onLogout,
  onOpenVenueManager,
  onOpenSettings,
  onOpenSubscriptionModal,
  onNavigateToHostTab,
  onQueueSong,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-neutral-950/85 backdrop-blur-md border-b border-neutral-800">
      <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* ShowDrive Brand Logo */}
        <div
          onClick={() => onChangeView('landing')}
          className="flex items-center gap-3 shrink-0 cursor-pointer group"
          title="ShowDrive - Return to Home"
        >
          <CrowdPilotLogo size="sm" showText={true} />
        </div>

        {/* Multi-Console View Switcher */}
        <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-xl p-1 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => onChangeView('landing')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              currentView === 'landing'
                ? 'bg-neutral-800 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView('host')}
            className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              currentView === 'host'
                ? 'bg-fuchsia-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Host Deck</span>
          </button>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onChangeView('stage')}
              className={`py-1.5 px-3 rounded-l-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                currentView === 'stage'
                  ? 'bg-amber-500 text-neutral-950 font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Stage</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings && onOpenSettings('screens')}
              className="py-1.5 px-1.5 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border-l border-neutral-700 transition cursor-pointer text-xs flex items-center"
              title="Stage & External Monitor Display Settings"
            >
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeView('guest')}
            className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              currentView === 'guest'
                ? 'bg-cyan-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Guest</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView('social')}
            className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              currentView === 'social'
                ? 'bg-rose-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <span className="hidden md:inline">Social</span>
            <span className="md:hidden">Feed</span>
          </button>
        </div>

        {/* SITE-WIDE SEARCH BAR */}
        <div className="flex-1 flex items-center justify-center max-w-lg mx-auto px-2">
          <SiteWideSearchBar
            onNavigateToView={(view) => onChangeView(view)}
            onNavigateToHostTab={onNavigateToHostTab}
            onQueueSong={onQueueSong}
            className="w-full"
          />
        </div>

        {/* Streamlined Right Action Zone */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Compact Active Venue Shortcut */}
          {onOpenVenueManager && (
            <button
              type="button"
              onClick={onOpenVenueManager}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-xs font-medium hidden xl:flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Switch or edit venue details"
            >
              <Building2 className="w-3.5 h-3.5 text-neutral-400" />
              <span className="max-w-[130px] truncate">{activeVenue ? activeVenue.name : 'Default Venue'}</span>
            </button>
          )}

          {/* Real-Time Connection State (only real live WebSocket telemetry) */}
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-neutral-400 whitespace-nowrap"
            title={isConnected ? 'Real-Time WebSocket Connected' : 'Reconnecting to Server...'}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span>{isConnected ? 'Synced' : 'Reconnecting'}</span>
          </div>

          {/* Unified Settings & Local Admin Console Trigger */}
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => onOpenSettings('profile')}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Open Settings, Venue, Screen, Library, Database, Security & Local Admin Console"
            >
              <Settings className="w-3.5 h-3.5 text-cyan-400" />
              <span>Settings</span>
            </button>
          )}

          {/* User Account / Auth */}
          {currentUser ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => (onOpenSettings ? onOpenSettings('profile') : onOpenSubscriptionModal?.())}
                className="hidden lg:flex flex-col text-right hover:opacity-85 transition cursor-pointer"
                title="Account & Profile Settings"
              >
                <span className="text-xs font-semibold text-white leading-tight max-w-[120px] truncate">
                  {currentUser.username}
                </span>
                <span className="text-[10px] text-neutral-400 capitalize flex items-center gap-0.5 justify-end">
                  <ShieldCheck className="w-2.5 h-2.5 text-cyan-400" />{' '}
                  {currentUser.hostPermissions?.isAssignedShowHost ? 'Show Host' : currentUser.role}
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="p-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-rose-400 transition cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="py-1.5 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

