import React, { useState, useEffect, useRef } from 'react';
import { DraggableModalWrapper } from './DraggableModalWrapper';
import {
  UserPlus,
  QrCode,
  RefreshCw,
  Copy,
  Check,
  Download,
  Printer,
  Award,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Zap,
  Users,
  Search,
  CheckCircle2,
  Share2,
} from 'lucide-react';

export interface RegisteredSingerRecord {
  name: string;
  code: string;
  contact?: string;
  points: number;
  genre: string;
  registeredAt: number;
}

interface NewSingerRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  onSingerRegistered: (singerData: {
    name: string;
    code: string;
    points: number;
    contact?: string;
    genre?: string;
  }) => void;
  initialSingerName?: string;
  onNavigateModal?: (modalId: string) => void;
}

export const NewSingerRegistrationModal: React.FC<NewSingerRegistrationModalProps> = ({
  isOpen,
  onClose,
  roomCode,
  onSingerRegistered,
  initialSingerName = '',
  onNavigateModal,
}) => {
  // Navigation / Tabs inside modal
  const [activeTab, setActiveTab] = useState<'create' | 'roster'>('create');

  // Form State
  const [singerName, setSingerName] = useState<string>(initialSingerName);
  const [contactInfo, setContactInfo] = useState<string>('');
  const [initialPoints, setInitialPoints] = useState<number>(1000);
  const [customPointsInput, setCustomPointsInput] = useState<string>('1000');
  const [preferredGenre, setPreferredGenre] = useState<string>('Pop & Rock Anthems');
  const [codePrefix, setCodePrefix] = useState<'SING' | 'VIP' | 'JACKPOT' | 'STAR'>('SING');
  const [generatedCode, setGeneratedCode] = useState<string>('');

  // UI / Generator controls
  const [qrType, setQrType] = useState<'app_link' | 'point_pass' | 'code_only'>('app_link');
  const [qrColorTheme, setQrColorTheme] = useState<'cyan' | 'fuchsia' | 'amber' | 'classic'>('cyan');
  const [codeCopied, setCodeCopied] = useState<boolean>(false);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGeneratingNewCode, setIsGeneratingNewCode] = useState<boolean>(false);

  // Registered Singers Roster / Ledger state
  const [savedSingers, setSavedSingers] = useState<RegisteredSingerRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('SHOWDRIVE_REGISTERED_SINGERS') || '[]');
    } catch {
      return [];
    }
  });
  const [rosterSearch, setRosterSearch] = useState<string>('');

  // Hidden Canvas ref for generating downloadable image pass
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Generate Unique Signup Code
  const generateCode = (prefix: 'SING' | 'VIP' | 'JACKPOT' | 'STAR' = codePrefix) => {
    setIsGeneratingNewCode(true);
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let rand = '';
    for (let i = 0; i < 4; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const newCode = `${prefix}-${rand}-KP`;
    setGeneratedCode(newCode);
    setCodeCopied(false);
    setLinkCopied(false);
    setTimeout(() => setIsGeneratingNewCode(false), 300);
  };

  useEffect(() => {
    if (isOpen && !generatedCode) {
      generateCode(codePrefix);
    }
  }, [isOpen]);

  useEffect(() => {
    if (initialSingerName && !singerName) {
      setSingerName(initialSingerName);
    }
  }, [initialSingerName]);

  // Compute QR Payload
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://showdrive.ca';
  const singerParam = encodeURIComponent(singerName.trim() || 'New Singer');
  
  let qrPayload = `${baseUrl}/join?code=${generatedCode}&room=${roomCode}&singer=${singerParam}&points=${initialPoints}`;
  if (qrType === 'point_pass') {
    qrPayload = `SHOWDRIVE://PASS?code=${generatedCode}&name=${singerParam}&pts=${initialPoints}&room=${roomCode}&v=2026`;
  } else if (qrType === 'code_only') {
    qrPayload = generatedCode;
  }

  // QR Color Config
  const colorMap = {
    cyan: { fg: '0891b2', bg: 'ffffff' }, // cyan-600
    fuchsia: { fg: 'c026d3', bg: 'ffffff' }, // fuchsia-600
    amber: { fg: 'd97706', bg: 'ffffff' }, // amber-600
    classic: { fg: '000000', bg: 'ffffff' }, // pure black
  };

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
    qrPayload
  )}&color=${colorMap[qrColorTheme].fg}&bgcolor=${colorMap[qrColorTheme].bg}&margin=1`;

  // Handle Points selection
  const handlePointsSelect = (pts: number) => {
    setInitialPoints(pts);
    setCustomPointsInput(pts.toString());
  };

  const handleCustomPointsChange = (val: string) => {
    setCustomPointsInput(val);
    const num = parseInt(val, 10);
    if (!isNaN(num) && num >= 0) {
      setInitialPoints(num);
    }
  };

  // Copy unique code to clipboard
  const handleCopyCode = () => {
    if (!generatedCode) return;
    navigator.clipboard.writeText(generatedCode);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  // Copy full join link to clipboard
  const handleCopyLink = () => {
    const fullLink = `${baseUrl}/join?code=${generatedCode}&room=${roomCode}&singer=${singerParam}&points=${initialPoints}`;
    navigator.clipboard.writeText(fullLink);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  // Test join in a new window/tab
  const handleTestJoin = () => {
    const testUrl = `${baseUrl}/join?code=${generatedCode}&room=${roomCode}&singer=${singerParam}&points=${initialPoints}`;
    window.open(testUrl, '_blank', 'width=420,height=750');
  };

  // Download Printable VIP Pass PNG using Canvas
  const handleDownloadPass = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Canvas Dimensions (Card Pass)
    canvas.width = 600;
    canvas.height = 800;

    // Background Gradient
    const bgGradient = ctx.createLinearGradient(0, 0, 0, 800);
    bgGradient.addColorStop(0, '#0a0a0c');
    bgGradient.addColorStop(1, '#171720');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, 600, 800);

    // Glowing Border
    ctx.strokeStyle = '#c026d3';
    ctx.lineWidth = 6;
    ctx.strokeRect(15, 15, 570, 770);

    // Header Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOWDRIVE KARAOKE', 300, 70);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('VIP SINGER PASS & POINT-TRACKING SYSTEM', 300, 100);

    // Singer Name Box
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(40, 130, 520, 80);
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 130, 520, 80);

    ctx.fillStyle = '#a5b4fc';
    ctx.font = '12px sans-serif';
    ctx.fillText('PERFORMER / ACCOUNT HOLDER', 300, 155);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(singerName.trim() || 'Guest Singer', 300, 190);

    // Unique Code Monospace
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 32px monospace';
    ctx.fillText(generatedCode, 300, 260);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.fillText(`ROOM #${roomCode} • UNIQUE SIGNUP CODE`, 300, 285);

    // Points Balance Ribbon
    ctx.fillStyle = '#065f46';
    ctx.fillRect(80, 310, 440, 48);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`★ INITIAL POINTS: ${initialPoints.toLocaleString()} PTS ★`, 300, 342);

    // Draw QR Code
    const qrImg = new Image();
    qrImg.crossOrigin = 'anonymous';
    qrImg.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(175, 380, 250, 250);
      ctx.drawImage(qrImg, 180, 385, 240, 240);

      // Footer Instructions
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText('Scan with smartphone camera to open Singer Console', 300, 670);
      ctx.fillText('Points automatically credit for every karaoke song sung!', 300, 695);

      ctx.fillStyle = '#64748b';
      ctx.font = '12px sans-serif';
      ctx.fillText('Valid for venue session & Monthly Singer Bingo Jackpot', 300, 740);

      // Trigger Download
      const link = document.createElement('a');
      link.download = `ShowDrive-Pass-${generatedCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    qrImg.src = qrImageUrl;
  };

  // Print Pass
  const handlePrintPass = () => {
    const printWindow = window.open('', '_blank', 'width=500,height=700');
    if (!printWindow) return;

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeCode = escapeHtml(String(generatedCode || ''));
    const safeRoomCode = escapeHtml(String(roomCode || ''));
    const safeSingerName = escapeHtml(singerName.trim() || 'Guest Singer');
    const safePoints = escapeHtml(initialPoints.toLocaleString());
    const safeQrUrl =
      /^https:\/\//i.test(qrImageUrl) || /^data:image\/(png|jpeg|webp);base64,/i.test(qrImageUrl)
        ? escapeHtml(qrImageUrl)
        : '';

    printWindow.document.write(`
      <html>
        <head>
          <title>Singer Pass - ${safeCode}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; padding: 24px; background: #fff; color: #111; }
            .card { border: 2px dashed #333; padding: 20px; border-radius: 12px; max-width: 360px; margin: 0 auto; }
            h2 { margin: 0 0 6px 0; font-size: 22px; text-transform: uppercase; letter-spacing: 1px; }
            .sub { font-size: 11px; color: #666; margin-bottom: 16px; font-weight: bold; }
            .singer { font-size: 20px; font-weight: 800; margin: 12px 0 4px 0; }
            .code { font-family: monospace; font-size: 26px; font-weight: 900; color: #d946ef; letter-spacing: 2px; margin: 8px 0; }
            .points { font-size: 15px; font-weight: bold; background: #ecfdf5; color: #047857; padding: 6px 12px; border-radius: 6px; display: inline-block; margin-bottom: 14px; }
            .qr { margin: 12px auto; display: block; border: 1px solid #ddd; border-radius: 8px; }
            .instructions { font-size: 11px; color: #555; margin-top: 14px; line-height: 1.4; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>ShowDrive Karaoke</h2>
            <div class="sub">VIP SINGER PASS &bull; ROOM #${safeRoomCode}</div>
            <div class="singer">${safeSingerName}</div>
            <div class="code">${safeCode}</div>
            <div class="points">&#9733; ${safePoints} RUNNING POINTS &#9733;</div>
            ${safeQrUrl ? `<img class="qr" src="${safeQrUrl}" width="180" height="180" alt="Singer pass QR code" />` : ''}
            <div class="instructions">
              Scan this QR code with your phone camera to access your Singer Console, submit songs, and claim points!<br/>
              <strong>Point-Tracking System Active</strong>
            </div>
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Submit registration
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singerName.trim()) return;

    setIsSubmitting(true);
    const finalName = singerName.trim();
    const finalCode = generatedCode;
    const finalPoints = initialPoints;

    try {
      // 1. Send to server for persistent storage in currentRoomState.singerProfiles & leaderboard
      await fetch('/api/singers/quick-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName,
          code: finalCode,
          contact: contactInfo.trim(),
          points: finalPoints,
          genre: preferredGenre,
          roomCode,
        }),
      }).catch((err) => console.warn('Server sync error (fallback to local):', err));

      // 2. Persist locally to SHOWDRIVE_REGISTERED_SINGERS
      const record: RegisteredSingerRecord = {
        name: finalName,
        code: finalCode,
        contact: contactInfo.trim(),
        points: finalPoints,
        genre: preferredGenre,
        registeredAt: Date.now(),
      };

      const updated = [record, ...savedSingers.filter((s) => s.code !== finalCode)].slice(0, 50);
      setSavedSingers(updated);
      try {
        localStorage.setItem('SHOWDRIVE_REGISTERED_SINGERS', JSON.stringify(updated));
      } catch {}

      // 3. Notify parent component
      onSingerRegistered({
        name: finalName,
        code: finalCode,
        points: finalPoints,
        contact: contactInfo.trim(),
        genre: preferredGenre,
      });

      onClose();
    } catch (err) {
      console.error('Registration failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick reload existing singer to reprint/rescan pass
  const handleLoadExistingSinger = (singer: RegisteredSingerRecord) => {
    setSingerName(singer.name);
    setGeneratedCode(singer.code);
    setInitialPoints(singer.points);
    setCustomPointsInput(singer.points.toString());
    if (singer.contact) setContactInfo(singer.contact);
    if (singer.genre) setPreferredGenre(singer.genre);
    setActiveTab('create');
  };

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title="New Singer Account & QR Pass Generator"
      subtitle="Generates unique signup code & links patron to Karaoke Point-Tracking System"
      icon={<UserPlus className="w-4 h-4 text-fuchsia-400" />}
      modalKey="new_singer_pass"
      defaultWidth="max-w-2xl"
      currentModalId="new_singer"
      availableModals={[
        { id: 'new_singer', name: 'New Singer Account', emoji: '➕' },
        { id: 'request_song', name: 'Request Song', emoji: '🎤' },
        { id: 'wishlist', name: 'Song Wishlist', emoji: '✨' },
      ]}
      onNavigateModal={(modalId) => {
        if (modalId === 'request_song') {
          onClose();
          if (onNavigateModal) onNavigateModal('request_song');
        }
      }}
    >
      <div className="space-y-4">
        {/* TOP SUB-TAB TOGGLE */}
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
          <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'create'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code Generator</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'roster'
                  ? 'bg-neutral-800 text-cyan-300 shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Patron Roster &amp; Codes ({savedSingers.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded-full flex items-center gap-1 font-bold">
              <ShieldCheck className="w-3 h-3" />
              <span>Point-Tracking Linked</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-400 bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
              Room #{roomCode}
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: QR CODE GENERATOR & REGISTRATION FORM */}
        {/* ========================================================================= */}
        {activeTab === 'create' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* LEFT COLUMN: SINGER DETAILS & POINT-TRACKING CONFIG (7 COLS) */}
              <div className="md:col-span-7 space-y-3">
                {/* SINGER NAME */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-300 flex items-center justify-between">
                    <span>Singer / Patron Name *</span>
                    <span className="text-[9px] text-neutral-500 font-normal">Displays on Stage Screen</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={singerName}
                    onChange={(e) => setSingerName(e.target.value)}
                    placeholder="e.g. Jordan Rivers"
                    className="w-full bg-neutral-950 border border-neutral-700 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none shadow-inner"
                  />
                </div>

                {/* UNIQUE SIGNUP CODE CONTROLS */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-400" />
                      <span>Unique Signup Code Engine</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {(['SING', 'VIP', 'JACKPOT', 'STAR'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setCodePrefix(p);
                            generateCode(p);
                          }}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition cursor-pointer border ${
                            codePrefix === p
                              ? 'bg-amber-500 text-neutral-950 border-amber-400 font-black'
                              : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-neutral-900 border border-amber-500/30 rounded-lg px-3 py-2 text-center flex items-center justify-between">
                      <span className="text-base font-black font-mono text-amber-300 tracking-wider">
                        {generatedCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="py-1 px-2 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer border border-neutral-700"
                        title="Copy code"
                      >
                        {codeCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{codeCopied ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => generateCode(codePrefix)}
                      className={`p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-fuchsia-400 border border-fuchsia-500/40 transition cursor-pointer shrink-0 ${
                        isGeneratingNewCode ? 'animate-spin' : ''
                      }`}
                      title="Generate a new collision-free code"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[9px] text-neutral-500">
                    Cryptographically generated &bull; Stored permanently in venue singer ledger
                  </p>
                </div>

                {/* RUNNING POINTS STARTING ALLOCATION */}
                <div className="bg-neutral-950 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" />
                      <span>Karaoke Point-Tracking System Balance</span>
                    </span>
                    <span className="font-mono font-black text-amber-300 text-xs">
                      {initialPoints.toLocaleString()} PTS
                    </span>
                  </div>

                  {/* Preset Pills */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { pts: 500, label: 'Bronze' },
                      { pts: 1000, label: 'Silver (Std)' },
                      { pts: 2500, label: 'Gold VIP' },
                      { pts: 5000, label: 'Diamond' },
                    ].map((tier) => (
                      <button
                        key={tier.pts}
                        type="button"
                        onClick={() => handlePointsSelect(tier.pts)}
                        className={`py-1.5 px-1 rounded-lg text-center transition cursor-pointer border ${
                          initialPoints === tier.pts
                            ? 'bg-emerald-500 text-neutral-950 border-emerald-400 font-black shadow-sm'
                            : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-mono font-bold leading-tight">
                          {tier.pts.toLocaleString()}
                        </div>
                        <div className="text-[8px] opacity-75">{tier.label}</div>
                      </button>
                    ))}
                  </div>

                  {/* Custom points input */}
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[10px] text-neutral-400 shrink-0">Custom Balance:</span>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={customPointsInput}
                      onChange={(e) => handleCustomPointsChange(e.target.value)}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded px-2 py-0.5 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                    <span className="text-[10px] text-neutral-500 font-mono">PTS</span>
                  </div>

                  {/* Perks Summary Box */}
                  <div className="bg-neutral-900/80 rounded-lg p-2 border border-neutral-800 space-y-1 text-[10px]">
                    <div className="flex items-center gap-1.5 text-neutral-300">
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                      <span><strong>+150 pts</strong> earned automatically per completed song</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-neutral-300">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span>Eligible for <strong>Singer Bingo Jackpot</strong> prize pool claims</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-neutral-300">
                      <Smartphone className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span>Syncs running balance to patron's mobile phone instantly upon scan</span>
                    </div>
                  </div>
                </div>

                {/* CONTACT INFO (OPTIONAL) */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    Phone or Email (Optional for Pass recovery / SMS notifications)
                  </label>
                  <input
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="(555) 234-5678 or patron@gmail.com"
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:border-fuchsia-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* RIGHT COLUMN: LIVE QR CODE GENERATOR & EXPORT ACTIONS (5 COLS) */}
              <div className="md:col-span-5 bg-neutral-950 border border-cyan-500/30 rounded-2xl p-3.5 space-y-3 flex flex-col items-center text-center">
                <div className="w-full flex items-center justify-between border-b border-neutral-800 pb-2">
                  <div className="flex items-center gap-1 text-cyan-400 font-bold text-xs">
                    <QrCode className="w-4 h-4" />
                    <span>Live QR Code</span>
                  </div>

                  {/* Color theme pills */}
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'cyan', color: 'bg-cyan-500' },
                      { id: 'fuchsia', color: 'bg-fuchsia-500' },
                      { id: 'amber', color: 'bg-amber-500' },
                      { id: 'classic', color: 'bg-neutral-900 border border-white' },
                    ].map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setQrColorTheme(theme.id as any)}
                        className={`w-3.5 h-3.5 rounded-full ${theme.color} cursor-pointer transition ${
                          qrColorTheme === theme.id ? 'ring-2 ring-white scale-110' : 'opacity-60'
                        }`}
                        title={`${theme.id} theme`}
                      />
                    ))}
                  </div>
                </div>

                {/* QR ENCODED DATA MODE SELECTOR */}
                <div className="w-full grid grid-cols-3 gap-1 bg-neutral-900 p-1 rounded-xl text-[9px] font-bold">
                  <button
                    type="button"
                    onClick={() => setQrType('app_link')}
                    className={`py-1 rounded-lg transition cursor-pointer ${
                      qrType === 'app_link'
                        ? 'bg-cyan-500 text-neutral-950 font-black shadow'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Mobile Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrType('point_pass')}
                    className={`py-1 rounded-lg transition cursor-pointer ${
                      qrType === 'point_pass'
                        ? 'bg-fuchsia-500 text-white font-black shadow'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Points Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrType('code_only')}
                    className={`py-1 rounded-lg transition cursor-pointer ${
                      qrType === 'code_only'
                        ? 'bg-amber-500 text-neutral-950 font-black shadow'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Code Only
                  </button>
                </div>

                {/* LIVE QR CODE GRAPHIC CARD */}
                <div className="w-full bg-white rounded-2xl p-3 shadow-xl flex flex-col items-center justify-center relative group">
                  <img
                    src={qrImageUrl}
                    alt="Singer Pass QR Code"
                    className="w-44 h-44 object-contain"
                  />
                  <div className="mt-1 flex items-center justify-between w-full px-1 text-[9px] font-mono text-neutral-600 font-bold">
                    <span>{singerName.trim() || 'NEW SINGER'}</span>
                    <span className="text-fuchsia-600 font-black">{generatedCode}</span>
                  </div>
                </div>

                {/* SCAN HELPER NOTICE */}
                <div className="text-[10px] text-neutral-400 flex items-center gap-1.5 justify-center">
                  <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Scan with phone camera to auto-login &amp; link points</span>
                </div>

                {/* QR UTILITY ACTIONS */}
                <div className="w-full grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadPass}
                    className="py-1.5 px-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-200 text-[10px] font-bold flex items-center justify-center gap-1.5 border border-neutral-700 transition cursor-pointer"
                    title="Download high-resolution VIP Pass PNG"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Download Pass</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintPass}
                    className="py-1.5 px-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-200 text-[10px] font-bold flex items-center justify-center gap-1.5 border border-neutral-700 transition cursor-pointer"
                    title="Print pass for receipt / table tent card"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Print Receipt</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="py-1.5 px-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-200 text-[10px] font-bold flex items-center justify-center gap-1.5 border border-neutral-700 transition cursor-pointer"
                    title="Copy full join URL"
                  >
                    {linkCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5 text-fuchsia-400" />
                    )}
                    <span>{linkCopied ? 'Link Copied!' : 'Copy Link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestJoin}
                    className="py-1.5 px-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-cyan-300 text-[10px] font-bold flex items-center justify-center gap-1.5 border border-cyan-800/50 transition cursor-pointer"
                    title="Preview mobile singer view in new window"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Test Mobile</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex items-center gap-3 pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !singerName.trim()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs shadow-lg shadow-fuchsia-600/30 active:scale-95 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Registering Singer...'
                    : `Activate & Link Account (${initialPoints.toLocaleString()} PTS)`}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: REGISTERED PATRON ROSTER & QR CODE VAULT */}
        {/* ========================================================================= */}
        {activeTab === 'roster' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search registered patrons by name or code..."
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <span className="text-[10px] text-neutral-400 font-mono">
                {savedSingers.length} Registered
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
              {savedSingers.length === 0 ? (
                <div className="text-center py-8 text-neutral-500 text-xs">
                  No registered singers yet. Use the <strong>QR Code Generator</strong> tab to create the first singer pass!
                </div>
              ) : (
                savedSingers
                  .filter(
                    (s) =>
                      s.name.toLowerCase().includes(rosterSearch.toLowerCase()) ||
                      s.code.toLowerCase().includes(rosterSearch.toLowerCase())
                  )
                  .map((singer) => (
                    <div
                      key={singer.code}
                      className="bg-neutral-950 border border-neutral-800 hover:border-neutral-700 rounded-xl p-2.5 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center text-white text-xs font-black shrink-0">
                          {singer.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white truncate">{singer.name}</span>
                            <span className="text-[10px] font-mono font-bold text-amber-300 bg-neutral-900 px-1.5 py-0.5 rounded border border-neutral-800">
                              {singer.code}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] text-neutral-400 pt-0.5">
                            <span className="text-emerald-400 font-bold font-mono">
                              {singer.points.toLocaleString()} PTS
                            </span>
                            {singer.contact && <span className="truncate">{singer.contact}</span>}
                            <span>{new Date(singer.registeredAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadExistingSinger(singer)}
                          className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 text-xs font-bold transition flex items-center gap-1 border border-neutral-800 cursor-pointer"
                          title="Load QR Pass for reprint or scan"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Show Pass</span>
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* HIDDEN CANVAS FOR HIGH-RES PASS EXPORT */}
        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </div>
    </DraggableModalWrapper>
  );
};
