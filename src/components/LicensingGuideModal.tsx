import React, { useState } from 'react';
import {
  COUNTRY_LICENSING_DATABASE,
  STREAMING_PLATFORM_LICENSING,
  LEGAL_STREAMING_SERVICES,
  HYBRID_INTEGRATION_GUIDE,
  CountryLicenseInfo,
  StreamingPlatformLicenseInfo,
  LegalStreamingService,
  HybridIntegrationGuide,
} from '../data/licensingGuide';
import { PLATFORM_COMPLIANCE } from '../data/subscriptionPlans';
import { PrivacyContactButton } from './PrivacyContactButton';
import {
  X,
  Globe,
  Radio,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Tv,
  FileText,
  Mail,
  HelpCircle,
  HardDrive,
  Youtube,
  Music,
  Cloud,
  Check,
  Sparkles,
  Layers,
  ArrowRight,
} from 'lucide-react';

interface LicensingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  isEmbedded?: boolean;
}

export const LicensingGuideModal: React.FC<LicensingGuideModalProps> = ({ isOpen, onClose, isEmbedded = false }) => {
  const [activeTab, setActiveTab] = useState<'countries' | 'streaming' | 'hybrid' | 'checklist'>('hybrid');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('US');
  const [selectedStreamingPlatform, setSelectedStreamingPlatform] = useState<string>('tiktok');
  const [streamingServiceFilter, setStreamingServiceFilter] = useState<'all' | 'karaoke' | 'background_music'>('all');

  if (!isOpen) return null;

  const currentCountry =
    COUNTRY_LICENSING_DATABASE.find((c) => c.countryCode === selectedCountryCode) ||
    COUNTRY_LICENSING_DATABASE[0];

  const currentPlatform =
    STREAMING_PLATFORM_LICENSING.find((p) => p.platform === selectedStreamingPlatform) ||
    STREAMING_PLATFORM_LICENSING[0];

  return (
    <div className={isEmbedded ? "w-full animate-fadeIn" : "fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"}>
      <div className={`relative w-full ${isEmbedded ? "rounded-3xl shadow-2xl" : "max-w-4xl my-auto max-h-[95vh] rounded-3xl shadow-2xl"} bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col`}>
        {/* MODAL HEADER */}
        <div className="px-6 py-5 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-white font-display">
                  Global Music Licensing &amp; Streaming Compliance
                </h2>
                <span className="text-[11px] font-semibold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  Operating Guide
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Public performance rules, PRO societies, and live streaming guidelines by country
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* NAVIGATION TABS */}
        <div className="px-6 py-2.5 bg-neutral-950/80 border-b border-neutral-800 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('hybrid')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'hybrid'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-600/30'
                : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
            🎵 Legal Streaming &amp; Hybrid Sources
          </button>
          <button
            onClick={() => setActiveTab('countries')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'countries'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/20'
                : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
            }`}
          >
            🌍 Operating Country Guide
          </button>
          <button
            onClick={() => setActiveTab('streaming')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'streaming'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/20'
                : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
            }`}
          >
            📱 TikTok, YouTube &amp; Twitch Streaming
          </button>
          <button
            onClick={() => setActiveTab('checklist')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'checklist'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/20'
                : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
            }`}
          >
            ✅ Host Compliance Checklist
          </button>
        </div>

        {/* MODAL CONTENT BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* TAB: LEGAL STREAMING & HYBRID INTEGRATION */}
          {activeTab === 'hybrid' && (
            <div className="space-y-6">
              {/* Executive Answer Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/60 via-blue-950/40 to-neutral-950 border border-cyan-800/40 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-cyan-600/20 text-cyan-400 border border-cyan-500/30">
                    <Layers className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-white font-display">
                      Legal Streaming Services &amp; Hybrid Multi-Source Architecture
                    </h3>
                    <p className="text-[11px] text-cyan-200/80">
                      Authoritative compliance guide for commercial karaoke, background music, and unified physical + streaming vaults
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-neutral-300">
                  <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Are there legal streaming services for karaoke &amp; music?</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-neutral-300">
                      <strong>Yes.</strong> For karaoke, <strong>KaraFun Business</strong> and <strong>Singa Business</strong> are fully licensed for commercial hospitality. For background music, <strong>Soundtrack Your Brand</strong> (Spotify for Business) provides legal commercial streaming with direct Spotify playlist syncing.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Can you combine YouTube, Spotify, and physical local files?</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-neutral-300">
                      <strong>Yes.</strong> ShowDrive integrates physical local files (<span className="text-amber-300 font-mono">.zip</span>, <span className="text-purple-300 font-mono">.cdg</span>, <span className="text-rose-300 font-mono">.mp4</span>), official <strong>YouTube IFrame API embeds</strong>, and <strong>Spotify / Soundtrack B2B streams</strong> into a single unified queue with automated 1s–8s fade-outs and mic ducking.
                    </p>
                  </div>
                </div>
              </div>

              {/* Streaming Services Filter */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Commercial Streaming Services &amp; Consumer Warnings:
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setStreamingServiceFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        streamingServiceFilter === 'all'
                          ? 'bg-neutral-700 text-white'
                          : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      All Services
                    </button>
                    <button
                      onClick={() => setStreamingServiceFilter('karaoke')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        streamingServiceFilter === 'karaoke'
                          ? 'bg-cyan-600 text-white'
                          : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      Karaoke Only
                    </button>
                    <button
                      onClick={() => setStreamingServiceFilter('background_music')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        streamingServiceFilter === 'background_music'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      B2B Background Music
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {LEGAL_STREAMING_SERVICES.filter(
                    (s) => streamingServiceFilter === 'all' || s.category === streamingServiceFilter
                  ).map((service) => (
                    <div
                      key={service.id}
                      className={`p-4 rounded-2xl border transition space-y-2.5 ${
                        service.canUseInBarsAndVenues
                          ? 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                          : 'bg-rose-950/20 border-rose-900/40 hover:border-rose-700/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-white">{service.name}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-neutral-800 text-cyan-300 border border-neutral-700">
                              {service.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Catalog: <span className="text-neutral-300 font-medium">{service.catalogSize}</span>
                          </p>
                        </div>

                        {service.canUseInBarsAndVenues ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3" /> Bars &amp; Venues
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0">
                            <AlertTriangle className="w-3 h-3" /> Home Only
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-neutral-300 leading-relaxed">{service.legalSummary}</p>

                      <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800/80 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 block">
                          ShowDrive Live Integration:
                        </span>
                        <p className="text-[11px] text-neutral-300 leading-relaxed">{service.howToIntegrate}</p>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-neutral-900">
                        <span className="text-[10px] text-neutral-500">
                          Recommended: {service.recommendedFor}
                        </span>
                        <a
                          href={service.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 shrink-0"
                        >
                          Visit Provider <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hybrid Multi-Source Architecture Guide */}
              <div className="space-y-3 pt-2 border-t border-neutral-800">
                <div className="flex items-center gap-2">
                  <span className="text-base">🎛️</span>
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      The 4 Pillars of ShowDrive Hybrid Multi-Source Engine
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      How local physical tracks, YouTube embeds, and Spotify B2B coexist with zero conflicts
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {HYBRID_INTEGRATION_GUIDE.map((guide) => (
                    <div
                      key={guide.id}
                      className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 transition space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{guide.icon}</span>
                        <div>
                          <h5 className="font-bold text-white text-xs">{guide.title}</h5>
                          <span className="text-[10px] text-cyan-400">{guide.sourceType}</span>
                        </div>
                      </div>

                      <div className="p-2 rounded-xl bg-neutral-900/60 border border-neutral-800/60 text-[11px]">
                        <span className="font-bold text-neutral-300">Legal Status: </span>
                        <span className="text-neutral-400">{guide.legality}</span>
                      </div>

                      <p className="text-[11px] text-neutral-300 leading-relaxed">{guide.technicalMechanism}</p>

                      <div className="space-y-1 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                          Host Operation Workflow:
                        </span>
                        {guide.crowdPilotWorkflow.map((item, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-[11px] text-neutral-300">
                            <CheckCircle2 className="w-3 h-3 text-cyan-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* DJ Mode, VDJ Official Videos, Streaming DRM & Hardware Compatibility Disclosures */}
              <div className="space-y-3 pt-4 border-t border-neutral-800">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      DJ Mode, VDJ Music Videos, Streaming DRM &amp; Booth Hardware Disclosures
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      Essential legal and technical boundaries every host and venue should know before going live
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/35 space-y-2">
                    <h5 className="text-xs font-bold text-amber-300">
                      1. Public Performance &amp; Consumer Streaming Accounts
                    </h5>
                    <p className="text-[11px] text-neutral-300 leading-relaxed">
                      Personal consumer subscriptions (Spotify, Amazon Music, Apple Music, YouTube Music) are licensed by those platforms for <strong className="text-white">personal, non-commercial listening</strong>. When performing in commercial venues (bars, restaurants, clubs, ticketed events), hosts and venues remain responsible for holding proper public performance licenses (ASCAP, BMI, SESAC, GMR, SOCAN, PPL/PRS, OneMusic) and using commercially licensed DJ pools or B2B music services. ShowDrive is a host control console and does not grant commercial music or video broadcast rights.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
                    <h5 className="text-xs font-bold text-cyan-300">
                      2. Browser DRM Mixing Boundaries (Spotify / Amazon / Apple)
                    </h5>
                    <p className="text-[11px] text-neutral-300 leading-relaxed">
                      Due to browser DRM and cross-origin iframe security, Spotify, Amazon Music, and Apple Music URLs play through their official embedded web players using your active browser login and cannot be routed through Web Audio EQ or automated crossfaders. For full <strong className="text-white">3-band EQ, MIDI crossfader, and Emergency Karaoke → DJ Auto-Fade</strong>, use Local Files (with Persistent Folder Mount) or YouTube / YouTube Music tracks (or click <strong className="text-cyan-300">Match YT</strong> on any imported track).
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
                    <h5 className="text-xs font-bold text-violet-300">
                      3. VDJ Official Music Videos &amp; YouTube Playback Policies
                    </h5>
                    <p className="text-[11px] text-neutral-300 leading-relaxed">
                      VDJ strictly filters for verified Official Artist, VEVO, and Label music videos and excludes fan edits, covers, and lyric videos. Sign into <strong className="text-white">YouTube Premium</strong> in your host browser to prevent pre-roll ads during live sets. Some record labels block third-party embedding (YouTube Error 101/150) — select an alternate verified match or keep a local backup folder mounted for mission-critical sets.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
                    <h5 className="text-xs font-bold text-emerald-300">
                      4. Hardware MIDI, Persistent Folders &amp; Pre-Show Soundcheck
                    </h5>
                    <p className="text-[11px] text-neutral-300 leading-relaxed">
                      <strong className="text-white">Web MIDI</strong> DJ controllers and <strong className="text-white">Persistent Local Music Folders</strong> require desktop Chromium browsers (<strong className="text-white">Google Chrome, Microsoft Edge, or Opera</strong>); Safari and iOS do not expose Web MIDI or persistent directory handles. Browser autoplay rules also require one user click inside the DJ Booth before automated Emergency Fade-In can start audio — run a quick 2-second deck soundcheck before doors open.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: OPERATING COUNTRY GUIDE */}
          {activeTab === 'countries' && (
            <div className="space-y-6">
              {/* Country Selector Pills */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-2">
                  Select Operating Country / Region:
                </label>
                <div className="flex flex-wrap gap-2">
                  {COUNTRY_LICENSING_DATABASE.map((country) => (
                    <button
                      key={country.countryCode}
                      onClick={() => setSelectedCountryCode(country.countryCode)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                        selectedCountryCode === country.countryCode
                          ? 'border-cyan-500 bg-cyan-950/40 text-cyan-200'
                          : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      <span className="text-base">{country.flag}</span>
                      <span>{country.countryName}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Country Overview Card */}
              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">{currentCountry.flag}</span>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {currentCountry.countryName} Music Performance Framework
                      </h3>
                      <p className="text-[11px] text-neutral-400">
                        Official rights societies &amp; legal host requirements
                      </p>
                    </div>
                  </div>

                  <a
                    href={currentCountry.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-400 font-bold text-xs flex items-center gap-1 transition shrink-0"
                  >
                    Official Portal <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* PRO Organizations Grid */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
                    Designated Performing Rights Organizations (PROs):
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentCountry.proOrganizations.map((org, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white">{org.acronym}</span>
                            <span className="text-[10px] text-neutral-500">·</span>
                            <span className="text-[11px] text-cyan-400">{org.role}</span>
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-1">{org.name}</p>
                        </div>
                        <a
                          href={org.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-neutral-500 hover:text-white shrink-0 p-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Two-Column Responsibilities */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-3.5 rounded-xl bg-neutral-900/70 border border-neutral-800/80 space-y-1.5">
                    <div className="flex items-center gap-2 text-cyan-300 font-bold">
                      <Building2 className="w-4 h-4" />
                      <span>Venue Responsibility</span>
                    </div>
                    <p className="text-neutral-300 leading-relaxed text-[11px]">
                      {currentCountry.venueResponsibility}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-neutral-900/70 border border-neutral-800/80 space-y-1.5">
                    <div className="flex items-center gap-2 text-amber-300 font-bold">
                      <Radio className="w-4 h-4" />
                      <span>Host &amp; DJ Obligations</span>
                    </div>
                    <p className="text-neutral-300 leading-relaxed text-[11px]">
                      {currentCountry.hostDjObligation}
                    </p>
                  </div>
                </div>

                {/* Backing Track Rules & Tariffs */}
                <div className="space-y-2 pt-2 border-t border-neutral-800">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Applicable Tariffs &amp; Licensing Categories:
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {currentCountry.tariffsAndPermits.map((tariff, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-300"
                      >
                        📄 {tariff}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Steps to Compliance */}
                <div className="space-y-2 pt-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Action Plan for {currentCountry.countryName}:
                  </h4>
                  <div className="space-y-1.5">
                    {currentCountry.stepsToCompliance.map((step, i) => (
                      <div key={i} className="flex items-start gap-2 text-neutral-300 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STREAMING CHANNELS GUIDE */}
          {activeTab === 'streaming' && (
            <div className="space-y-6">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-2">
                  Select Live Streaming Broadcast Channel:
                </label>
                <div className="flex flex-wrap gap-2">
                  {STREAMING_PLATFORM_LICENSING.map((platform) => (
                    <button
                      key={platform.platform}
                      onClick={() => setSelectedStreamingPlatform(platform.platform)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                        selectedStreamingPlatform === platform.platform
                          ? 'border-cyan-500 bg-cyan-950/40 text-cyan-200'
                          : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      <span className="text-base">{platform.icon}</span>
                      <span>{platform.platformName}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{currentPlatform.icon}</span>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {currentPlatform.platformName} Music Policies &amp; Setup
                      </h3>
                      <p className="text-[11px] text-neutral-400">
                        Broadcasting karaoke and live trivia to remote stream audiences
                      </p>
                    </div>
                  </div>

                  <a
                    href={currentPlatform.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-400 font-bold text-xs flex items-center gap-1 transition shrink-0"
                  >
                    Platform Policy <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <p className="text-neutral-300 leading-relaxed text-[11px]">{currentPlatform.summary}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <h4 className="font-bold text-cyan-300">Music Rights &amp; Royalties Model</h4>
                    <p className="text-neutral-300 text-[11px] leading-relaxed">
                      {currentPlatform.musicRightsModel}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <h4 className="font-bold text-fuchsia-300">Live Karaoke Performance Guidelines</h4>
                    <p className="text-neutral-300 text-[11px] leading-relaxed">
                      {currentPlatform.karaokeLivePolicy}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-800">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Recommended Production &amp; Stream Configuration:
                  </h4>
                  <div className="space-y-2">
                    {currentPlatform.recommendedSetup.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-neutral-300 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HOST COMPLIANCE CHECKLIST */}
          {activeTab === 'checklist' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-800/40 text-cyan-200">
                <div className="flex items-center gap-2 font-bold mb-1">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <span>The DJ &amp; Karaoke Host 4-Point Golden Rule</span>
                </div>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  As an independent host or venue operator, staying 100% compliant is straightforward. Follow these four steps to protect your events from copyright disputes.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-cyan-600/20 text-cyan-400 flex items-center justify-center font-bold shrink-0 text-xs">
                    1
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white">Verify Venue Blanket License</h4>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Before performing at any commercial venue (bar, restaurant, lounge), verify with management that their annual PRO blanket licenses (ASCAP/BMI in US, Entandem in Canada, PPL PRS in UK, OneMusic in Australia) are active and posted.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-cyan-600/20 text-cyan-400 flex items-center justify-center font-bold shrink-0 text-xs">
                    2
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white">Purchase Authorized Backing Tracks</h4>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Only use backing tracks legally purchased or licensed through commercial karaoke producers (e.g., Sunfly, Sound-Choice, Karaoke Version). Never rip unverified YouTube audio streams for commercial gig performances.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-cyan-600/20 text-cyan-400 flex items-center justify-center font-bold shrink-0 text-xs">
                    3
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white">Follow Streaming Platform Policies</h4>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      When live streaming on TikTok Live, YouTube Live, or Twitch, use lead-vocal-free backing stems and allow platform automated monetization splits with publishers. If streaming on Twitch, enroll in the Twitch DJ Program.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-cyan-600/20 text-cyan-400 flex items-center justify-center font-bold shrink-0 text-xs">
                    4
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white">Keep Proof of Purchase &amp; Track Invoices</h4>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Maintain a folder or cloud receipt archive of your commercial track purchases. In the event of an inspection, showing digital invoices establishes legal commercial acquisition.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-violet-600/20 text-violet-300 flex items-center justify-center font-bold shrink-0 text-xs">
                    5
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white">Pre-Show DJ &amp; VDJ Booth Readiness (Chrome/Edge + Local Backup)</h4>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Run desktop Chrome or Edge for full Web MIDI controller support and persistent local folder access. Keep YouTube Premium signed in for ad-free VDJ visuals, maintain a local audio crate for offline resilience, and press Play once on a DJ deck during soundcheck to unlock browser autoplay for Emergency Fade → DJ.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="px-6 py-3.5 border-t border-neutral-800 bg-neutral-950 space-y-2 text-xs text-neutral-500 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span>Questions or licensing assistance:</span>
              <PrivacyContactButton variant="footer" label="Privacy Contact" topic="Compliance / Licensing Inquiry" />
            </div>

            <a
              href={PLATFORM_COMPLIANCE.homeWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-400 hover:text-white flex items-center gap-1"
            >
              {PLATFORM_COMPLIANCE.homeWebsite} <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-[10px] text-neutral-500 leading-relaxed">
            Informational overview only — not formal legal advice. SOCAN®, Re:Sound®, Entandem®, ASCAP®, BMI®, SESAC®, PPL®, PRS®, OneMusic®, KaraFun®, Singa®, Sunfly®, Sound Choice®, Soundtrack Your Brand®, YouTube®, Spotify®, TikTok®, Twitch®, Google Chrome®, and Microsoft Edge® are trademarks or registered trademarks of their respective owners; ShowDrive is independent and not affiliated with or endorsed by them.
          </p>
        </div>
      </div>
    </div>
  );
};
