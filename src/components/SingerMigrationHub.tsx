import React, { useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Database,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Music,
  Users,
  Search,
  Download,
  Play,
  RotateCcw,
  Sparkles,
  ArrowRight,
  Filter,
  FileText,
  HelpCircle,
  Sliders,
  FolderOpen,
  QrCode,
  Key,
  Mail,
  Copy,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react';
import {
  SingerProfile,
  SingerPerformance,
  MigrationSoftwarePreset,
  ParsedSingerMigrationRecord,
  SingerMigrationSummary,
} from '../types';
import {
  parseRawMigrationText,
  buildSingerProfilesFromMigration,
  exportSingerProfilesToCSV,
  SAMPLE_MIGRATION_PRESETS,
} from '../utils/integrations/singerMigrationEngine';

interface SingerMigrationHubProps {
  existingProfiles: Record<string, SingerProfile>;
  onSaveProfiles: (updatedProfiles: Record<string, SingerProfile>) => void;
  onQueueHistoricalSong?: (song: {
    songTitle: string;
    artist: string;
    keyShift: number;
    singerName: string;
    notes?: string;
  }) => void;
  onOpenAiGuide?: () => void;
  activeVenueName?: string;
}

export const SingerMigrationHub: React.FC<SingerMigrationHubProps> = ({
  existingProfiles,
  onSaveProfiles,
  onQueueHistoricalSong,
  onOpenAiGuide,
  activeVenueName = 'Main Stage Lounge',
}) => {
  const [selectedPreset, setSelectedPreset] = useState<MigrationSoftwarePreset>('compuhost');
  const [rawText, setRawText] = useState('');
  const [defaultLocation, setDefaultLocation] = useState(activeVenueName);
  const [mergeStrategy, setMergeStrategy] = useState<'merge' | 'replace' | 'skip_existing'>('merge');

  // Preview & execution states
  const [parsedRecords, setParsedRecords] = useState<ParsedSingerMigrationRecord[]>([]);
  const [previewSummary, setPreviewSummary] = useState<SingerMigrationSummary | null>(null);
  const [previewProfiles, setPreviewProfiles] = useState<Record<string, SingerProfile> | null>(null);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Directory inspection states
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [selectedSingerId, setSelectedSingerId] = useState<string | null>(null);

  // Activation pass modal states
  const [selectedProfileForPass, setSelectedProfileForPass] = useState<SingerProfile | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Parse whenever rawText or preset or defaultLocation changes
  const handleParse = (textToParse: string, preset = selectedPreset, loc = defaultLocation) => {
    if (!textToParse.trim()) {
      setParsedRecords([]);
      setPreviewSummary(null);
      setPreviewProfiles(null);
      return;
    }
    const records = parseRawMigrationText(textToParse, preset, loc);
    setParsedRecords(records);
    if (records.length > 0) {
      const { updatedProfiles, summary } = buildSingerProfilesFromMigration(
        records,
        loc,
        mergeStrategy,
        preset,
        existingProfiles
      );
      setPreviewSummary(summary);
      setPreviewProfiles(updatedProfiles);
    } else {
      setPreviewSummary(null);
      setPreviewProfiles(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        setRawText(content);
        handleParse(content);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadSample = (presetKey: 'compuhost' | 'karafun' | 'songbookdb' | 'openkj') => {
    setSelectedPreset(presetKey);
    const sample = SAMPLE_MIGRATION_PRESETS[presetKey];
    setRawText(sample.text);
    handleParse(sample.text, presetKey);
    setImportSuccessMessage(null);
  };

  const handleCommitMigration = () => {
    if (!previewProfiles || parsedRecords.length === 0) return;
    setIsProcessing(true);
    setTimeout(() => {
      onSaveProfiles(previewProfiles);
      setIsProcessing(false);
      setImportSuccessMessage(
        `🎉 Successfully migrated ${previewSummary?.uniqueSingers || 0} customer profiles (${previewSummary?.totalRecords || 0} song performances) into ShowDrive!`
      );
      setRawText('');
      setParsedRecords([]);
      setPreviewSummary(null);
      setPreviewProfiles(null);
    }, 400);
  };

  const handleExportCSV = () => {
    const csvData = exportSingerProfilesToCSV(existingProfiles);
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ShowDrive_Customer_Singers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter existing profiles for the directory
  const allProfiles = Object.values(existingProfiles);
  const allLocations = Array.from(
    new Set(
      allProfiles.flatMap((p) => [
        p.location || 'Main Venue',
        ...(p.venueHistory || []),
        ...p.performances.map((perf) => perf.location || ''),
      ])
    )
  ).filter(Boolean);

  const filteredProfiles = allProfiles.filter((p) => {
    const matchesSearch =
      p.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.performances.some(
        (perf) =>
          perf.songTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
          perf.artist.toLowerCase().includes(searchQuery.toLowerCase())
      );
    const matchesLoc =
      locationFilter === 'all' ||
      p.location?.toLowerCase() === locationFilter.toLowerCase() ||
      p.venueHistory?.some((v) => v.toLowerCase() === locationFilter.toLowerCase()) ||
      p.performances.some((perf) => perf.location?.toLowerCase() === locationFilter.toLowerCase());

    return matchesSearch && matchesLoc;
  });

  const activeSelectedProfile = selectedSingerId ? existingProfiles[selectedSingerId] : null;

  return (
    <div className="space-y-6">
      {/* HEADER BANNER */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-cyan-950/60 via-purple-950/50 to-neutral-900 border border-cyan-500/30 shadow-2xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-3 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-cyan-400" /> Legacy System Migration Hub
              </span>
              <span className="text-xs text-neutral-400">Zero Data Loss • Instant Index Sync</span>
            </div>
            <h1 className="text-2xl font-black text-white font-display tracking-tight">
              Customer &amp; Singer History Migration Engine
            </h1>
            <p className="text-xs text-neutral-300 max-w-2xl mt-1 leading-relaxed">
              Transfer existing singer names, song histories, key shift adjustments, and venue locations directly from{' '}
              <strong className="text-cyan-300">CompuHost®, KaraFun®, SongbookDB™, OpenKJ, Karma®, VirtualDJ®, or CSV/Microsoft Excel®</strong>.
              Preserves regular history so regulars can be queued with 1 click when they walk in.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAiGuide && (
              <button
                onClick={onOpenAiGuide}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition shadow-lg flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>AI Migration Guide</span>
              </button>
            )}
            <button
              onClick={handleExportCSV}
              className="py-2.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-bold transition flex items-center gap-2 cursor-pointer shrink-0"
              title="Export all customer histories to CSV"
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* SUCCESS NOTIFICATION TOAST */}
      {importSuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{importSuccessMessage}</span>
          </div>
          <button
            onClick={() => setImportSuccessMessage(null)}
            className="text-emerald-400 hover:text-white text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MIGRATION CONTROLLER TABS & WORKFLOW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: IMPORT WORKSPACE (7 COLS) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="p-5 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-cyan-400" /> 1. Select Legacy System &amp; Source File
              </h2>
              <span className="text-xs text-neutral-500">Auto-Index Detection</span>
            </div>

            {/* PRESET SELECTOR BUTTONS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'compuhost', label: 'CompuHost®', desc: 'History.csv / Singers' },
                { id: 'karafun', label: 'KaraFun®', desc: 'Session History CSV' },
                { id: 'songbookdb', label: 'SongbookDB™', desc: 'Requests TSV / CSV' },
                { id: 'openkj', label: 'OpenKJ', desc: 'Rotation History' },
                { id: 'karma', label: 'Karma® Karaoke', desc: 'SingerHistory.csv' },
                { id: 'virtualdj', label: 'VirtualDJ®', desc: 'History M3U / CSV' },
                { id: 'custom_csv', label: 'Custom CSV', desc: 'Microsoft Excel® / Sheets' },
                { id: 'json', label: 'JSON Database', desc: 'Direct Array' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedPreset(p.id as MigrationSoftwarePreset);
                    if (rawText) handleParse(rawText, p.id as MigrationSoftwarePreset);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    selectedPreset === p.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-bold text-white truncate">{p.label}</div>
                  <div className="text-[10px] text-neutral-500 truncate">{p.desc}</div>
                </button>
              ))}
            </div>

            {/* QUICK SAMPLE TEST BUTTONS */}
            <div className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-400 flex items-center gap-1 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Don't have a file ready? Load sample data:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(['compuhost', 'karafun', 'songbookdb', 'openkj'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => handleLoadSample(k)}
                    className="py-1 px-2.5 rounded-lg bg-neutral-900 hover:bg-cyan-950 hover:text-cyan-300 text-neutral-300 border border-neutral-800 text-[10px] font-semibold transition cursor-pointer"
                  >
                    Test {k.charAt(0).toUpperCase() + k.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* FILE UPLOAD & TEXT AREA */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-neutral-300">
                  Upload CSV/TSV or Paste Data Text
                </label>
                <label className="py-1 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-bold cursor-pointer transition flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Browse File...</span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,.json"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  handleParse(e.target.value);
                }}
                placeholder="Paste CSV rows here or drop file... e.g.&#10;Singer,Title,Artist,Key,Date,Location&#10;Default Singer,Default Song Title,Default Artist,0,2026-01-01,Default Venue"
                rows={6}
                className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-mono text-neutral-200 placeholder-neutral-600 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition"
              />
            </div>

            {/* CONFIGURATION & FALLBACKS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                  Default Venue / Location Fallback
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={defaultLocation}
                    onChange={(e) => {
                      setDefaultLocation(e.target.value);
                      if (rawText) handleParse(rawText, selectedPreset, e.target.value);
                    }}
                    placeholder="e.g. Rusty Anchor Pub"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <span className="text-[10px] text-neutral-500 mt-0.5 block">
                  Applied to rows with missing location tags
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                  Deduplication &amp; Merge Policy
                </label>
                <select
                  value={mergeStrategy}
                  onChange={(e) => {
                    setMergeStrategy(e.target.value as any);
                    if (rawText) handleParse(rawText);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="merge">Merge &amp; Append Song History (Recommended)</option>
                  <option value="replace">Overwrite Existing Singer History</option>
                  <option value="skip_existing">Skip If Singer Already Exists</option>
                </select>
                <span className="text-[10px] text-neutral-500 mt-0.5 block">
                  Keeps existing badges &amp; follower counts intact
                </span>
              </div>
            </div>

            {/* COMMIT BUTTON & SUMMARY BAR */}
            {previewSummary && (
              <div className="pt-3 border-t border-neutral-800 space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-800/40">
                    <span className="text-base font-black text-cyan-300 font-display">
                      {previewSummary.uniqueSingers}
                    </span>
                    <span className="text-[10px] text-neutral-400 block font-bold">Singers Detected</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40">
                    <span className="text-base font-black text-purple-300 font-display">
                      {previewSummary.totalRecords}
                    </span>
                    <span className="text-[10px] text-neutral-400 block font-bold">Song Performances</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-800/40">
                    <span className="text-base font-black text-amber-300 font-display">
                      {previewSummary.uniqueLocations.length}
                    </span>
                    <span className="text-[10px] text-neutral-400 block font-bold">Venues Indexed</span>
                  </div>
                </div>

                <button
                  onClick={handleCommitMigration}
                  disabled={isProcessing}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-xs uppercase tracking-wider transition shadow-xl shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>
                    {isProcessing ? 'Importing Customer Data...' : `Commit & Transfer ${previewSummary.uniqueSingers} Singers into ShowDrive`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* PARSED PREVIEW ACCORDION */}
          {previewSummary && (
            <div className="p-5 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center justify-between">
                <span>Migration Preview ({previewSummary.singersList.length} Customers)</span>
                <span className="text-[10px] text-neutral-500">Ready to save</span>
              </h3>

              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {previewSummary.singersList.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-neutral-950 border border-neutral-800/80 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{item.username}</span>
                        <span className="px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800/50 text-[10px] font-bold">
                          📍 {item.location}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-0.5 truncate max-w-md">
                        {item.sampleSongs.join(', ')}
                      </p>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-neutral-800 text-neutral-300 font-mono text-[11px] shrink-0">
                      {item.songCount} {item.songCount === 1 ? 'song' : 'songs'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ACTIVE CUSTOMER DIRECTORY & QUEUE SHORTCUTS (5 COLS) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-5 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                  <Users className="w-4 h-4 text-fuchsia-400" /> Transferred Customers &amp; Regulars ({allProfiles.length})
                </h2>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Search regulars to review past keys or drop favorites into the queue
                </p>
              </div>
            </div>

            {/* SEARCH & VENUE FILTER */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by singer, song, or artist..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                />
              </div>

              {allLocations.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  <span className="text-[10px] text-neutral-500 font-bold uppercase shrink-0">Venue:</span>
                  <button
                    onClick={() => setLocationFilter('all')}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition shrink-0 cursor-pointer ${
                      locationFilter === 'all'
                        ? 'bg-fuchsia-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    All Venues
                  </button>
                  {allLocations.map((loc) => (
                    <button
                      key={loc}
                      onClick={() => setLocationFilter(loc)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition shrink-0 cursor-pointer ${
                        locationFilter.toLowerCase() === loc.toLowerCase()
                          ? 'bg-fuchsia-600 text-white'
                          : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* SINGER DIRECTORY LIST */}
            <div className="max-h-[460px] overflow-y-auto space-y-2 pr-1">
              {filteredProfiles.length === 0 ? (
                <div className="p-6 rounded-2xl bg-neutral-950 text-center text-xs text-neutral-500 space-y-2">
                  <p>No singers match your query.</p>
                  <p className="text-[11px] text-neutral-600">
                    Use the import tool on the left or try the sample data to populate customer history.
                  </p>
                </div>
              ) : (
                filteredProfiles.map((profile) => {
                  const isSelected = selectedSingerId === profile.id;
                  const recentSongs = profile.performances.slice(0, 3);
                  return (
                    <div
                      key={profile.id}
                      className={`p-3 rounded-2xl border transition cursor-pointer ${
                        isSelected
                          ? 'bg-neutral-950 border-fuchsia-500/80 shadow-md'
                          : 'bg-neutral-950/70 border-neutral-800/80 hover:border-neutral-700'
                      }`}
                      onClick={() => setSelectedSingerId(isSelected ? null : profile.id)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${
                              profile.avatarColor || 'from-fuchsia-600 to-amber-500'
                            } flex items-center justify-center text-white text-xs font-black shrink-0`}
                          >
                            {profile.username.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-white truncate">{profile.username}</span>
                              {profile.importedFrom && (
                                <span className="px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-400 border border-cyan-800/60 text-[9px] font-bold uppercase">
                                  {profile.importedFrom}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-neutral-400 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 text-cyan-400" />
                              {profile.location || 'Main Venue'} • {profile.performances.length} songs
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedProfileForPass(profile);
                              setEmailInput('');
                              setEmailStatus(null);
                              setCopiedCode(false);
                              setCopiedLink(false);
                            }}
                            className="py-1 px-2 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-800/80 text-cyan-300 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer shadow-sm"
                            title="Show QR Code & Activation Pass for Singer"
                          >
                            <QrCode className="w-3 h-3 text-cyan-400" />
                            <span>{profile.activationCode || 'Pass'}</span>
                          </button>
                          <span className="text-xs font-bold text-neutral-400">
                            {isSelected ? '▲' : '▼'}
                          </span>
                        </div>
                      </div>

                      {/* EXPANDED SINGER HISTORY & QUEUE SHORTCUTS */}
                      {isSelected && (
                        <div className="mt-3 pt-3 border-t border-neutral-800/80 space-y-2 animate-fadeIn">
                          <div className="flex items-center justify-between text-[11px] font-bold text-neutral-400">
                            <span>Song History ({profile.performances.length})</span>
                            <span className="text-[10px] text-neutral-500">Tap to Queue</span>
                          </div>

                          <div className="space-y-1.5">
                            {profile.performances.map((perf) => (
                              <div
                                key={perf.id}
                                className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2 text-xs hover:border-neutral-700 transition"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-white truncate text-[11px]">{perf.songTitle}</div>
                                  <div className="text-[10px] text-neutral-400 truncate">
                                    {perf.artist} {perf.location && `• 📍 ${perf.location}`}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {perf.keyShift !== 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[9px] text-amber-300 font-mono font-bold">
                                      Key {perf.keyShift > 0 ? `+${perf.keyShift}` : perf.keyShift}
                                    </span>
                                  )}
                                  {onQueueHistoricalSong && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onQueueHistoricalSong({
                                          songTitle: perf.songTitle,
                                          artist: perf.artist,
                                          keyShift: perf.keyShift,
                                          singerName: profile.username,
                                          notes: `Transferred history (${perf.location || 'Main Venue'})`,
                                        });
                                      }}
                                      className="py-1 px-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                                      title="Add this track to active live rotation"
                                    >
                                      <Play className="w-2.5 h-2.5 fill-current" />
                                      <span>Queue</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SINGER CLAIM PASS & MAGIC QR MODAL */}
      {selectedProfileForPass && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-cyan-500/40 rounded-3xl p-6 max-w-lg w-full shadow-2xl relative space-y-5 animate-scaleUp">
            {/* Modal Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${
                    selectedProfileForPass.avatarColor || 'from-fuchsia-600 to-amber-500'
                  } flex items-center justify-center text-white text-sm font-black shadow-lg`}
                >
                  {selectedProfileForPass.username.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-lg font-black text-white font-display flex items-center gap-2">
                    {selectedProfileForPass.username}
                    {selectedProfileForPass.claimed ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Claimed
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                        <Key className="w-3 h-3" /> Ready to Claim
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-neutral-400">
                    {selectedProfileForPass.location || 'Main Venue'} • {selectedProfileForPass.performances.length} songs in history
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedProfileForPass(null)}
                className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* QR Code & Activation Code Display */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-center gap-4">
              <div className="p-2.5 rounded-xl bg-white shrink-0 shadow-md">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                    `https://showdrive.ca?claim=${selectedProfileForPass.activationCode}`
                  )}`}
                  alt="Singer Activation QR Code"
                  className="w-32 h-32 block rounded"
                />
              </div>

              <div className="space-y-3 flex-1 text-center sm:text-left">
                <div>
                  <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider block">
                    Unique Activation Code
                  </span>
                  <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                    <span className="text-2xl font-black font-mono tracking-widest text-cyan-300 bg-neutral-900 px-3 py-1 rounded-xl border border-neutral-800">
                      {selectedProfileForPass.activationCode}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(selectedProfileForPass.activationCode || '');
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition cursor-pointer"
                      title="Copy Activation Code"
                    >
                      {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider block">
                    Magic Direct Link
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `https://showdrive.ca?claim=${selectedProfileForPass.activationCode}`
                      );
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="mt-1 text-xs text-fuchsia-400 hover:text-fuchsia-300 flex items-center justify-center sm:justify-start gap-1 font-mono transition cursor-pointer"
                  >
                    <span>showdrive.ca?claim={selectedProfileForPass.activationCode}</span>
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Email Passcode (OTP) Section */}
            <div className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 space-y-2.5">
              <span className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-cyan-400" /> Email Passcode to Patron (Optional Backup)
              </span>
              <p className="text-[11px] text-neutral-500">
                Send a 6-digit one-time passcode directly to the singer's inbox for persistent mobile sign-in.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="patron@gmail.com"
                  className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-cyan-500"
                />
                <button
                  disabled={isSendingOtp || !emailInput.trim()}
                  onClick={async () => {
                    if (!selectedProfileForPass || !emailInput.trim()) return;
                    setIsSendingOtp(true);
                    setEmailStatus(null);
                    try {
                      const res = await fetch('/api/singers/send-otp', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          singerId: selectedProfileForPass.id,
                          email: emailInput.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        setEmailStatus(`✓ ${data.message || `One-time passcode sent to ${emailInput.trim()}! Valid for 15 minutes.`}`);
                      } else {
                        setEmailStatus(`⚠️ ${data.error || 'Failed to send OTP'}`);
                      }
                    } catch (err: any) {
                      setEmailStatus(`⚠️ Network error: ${err.message}`);
                    } finally {
                      setIsSendingOtp(false);
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
                >
                  {isSendingOtp ? 'Sending...' : 'Send Pass'}
                </button>
              </div>
              {emailStatus && (
                <p className="text-[11px] font-mono font-bold text-cyan-400 mt-1">{emailStatus}</p>
              )}
            </div>

            {/* DJ Efficiency Recommendation Advice */}
            <div className="p-3.5 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 text-[11px] text-cyan-200/90 leading-relaxed">
              <strong className="text-cyan-300 block mb-0.5">⚡ Live Venue Operational Speed Tip:</strong>
              Scanning this QR code with their mobile phone camera takes exactly <strong>1 second</strong>. It completely bypasses noisy club shouting, manual typing errors, and email spam filter delays. The singer's key shift adjustments, favorites, and venue loyalty points persist permanently on their device!
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
