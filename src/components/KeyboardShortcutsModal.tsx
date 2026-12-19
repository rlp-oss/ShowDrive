/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';
import {
  KeyboardShortcutRule,
  ShortcutCategory,
  keyboardShortcutEngine,
} from '../utils/integrations/keyboardShortcutEngine';
import { soundEngine } from '../utils/audio/audio';
import { openAppWindow } from '../utils/core/windowRouter';
import {
  Keyboard,
  RotateCcw,
  Sparkles,
  Download,
  Upload,
  Check,
  AlertCircle,
  Play,
  Volume2,
  Search,
  Eye,
  Sliders,
  Zap,
  Radio,
  X,
  Printer,
  Copy,
  ExternalLink,
} from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExecuteShortcutAction?: (action: string) => void;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  onExecuteShortcutAction,
  currentModalId = 'keyboard_shortcuts',
  onNavigateModal,
  availableModals,
}) => {
  const [shortcuts, setShortcuts] = useState<KeyboardShortcutRule[]>(() =>
    keyboardShortcutEngine.getShortcuts()
  );
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [learningAction, setLearningAction] = useState<string | null>(null);
  const [isHudEnabled, setIsHudEnabled] = useState<boolean>(() =>
    keyboardShortcutEngine.getHudEnabled()
  );
  const [isMasterEnabled, setIsMasterEnabled] = useState<boolean>(() =>
    keyboardShortcutEngine.getMasterEnabled()
  );
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [copiedCheatsheet, setCopiedCheatsheet] = useState<boolean>(false);

  // Sync state when engine updates
  useEffect(() => {
    const unsub = keyboardShortcutEngine.subscribe(() => {
      setShortcuts([...keyboardShortcutEngine.getShortcuts()]);
      setIsHudEnabled(keyboardShortcutEngine.getHudEnabled());
      setIsMasterEnabled(keyboardShortcutEngine.getMasterEnabled());
    });
    return unsub;
  }, []);

  // Listen for keypress when rebind / learning mode is active
  useEffect(() => {
    if (!learningAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // Escape cancels learning
      if (e.key === 'Escape') {
        setLearningAction(null);
        setFeedbackNotice('Rebind cancelled.');
        setTimeout(() => setFeedbackNotice(null), 2000);
        return;
      }

      // Ignore bare modifier presses
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return;
      }

      const parsed = keyboardShortcutEngine.parseEventToShortcut(e);

      keyboardShortcutEngine.rebind(learningAction, {
        key: parsed.key,
        code: parsed.code,
        displayKey: parsed.displayKey,
        modifiers: parsed.modifiers,
      });

      soundEngine.play('ding');
      setFeedbackNotice(`Rebound "${learningAction}" to [${parsed.displayKey}]!`);
      setLearningAction(null);
      setTimeout(() => setFeedbackNotice(null), 2500);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [learningAction]);

  // Execute test action
  const handleTestAction = (rule: KeyboardShortcutRule) => {
    if (rule.soundFxName) {
      soundEngine.playSfx(rule.soundFxName as any);
    }

    if (onExecuteShortcutAction) {
      onExecuteShortcutAction(rule.action);
    }

    setFeedbackNotice(`Tested action: ${rule.label}`);
    setTimeout(() => setFeedbackNotice(null), 1500);
  };

  // Reset all to defaults
  const handleResetDefaults = () => {
    keyboardShortcutEngine.resetToDefaults();
    soundEngine.play('fanfare');
    setFeedbackNotice('✓ All shortcuts reset to factory DJ defaults!');
    setTimeout(() => setFeedbackNotice(null), 3000);
  };

  // Export JSON
  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(keyboardShortcutEngine.exportJson());
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', 'showdrive_shortcuts_backup.json');
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Import JSON
  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = keyboardShortcutEngine.importJson(content);
      if (success) {
        soundEngine.play('ding');
        setFeedbackNotice('✓ Successfully imported custom keyboard shortcuts layout!');
      } else {
        soundEngine.play('buzzer');
        setFeedbackNotice('Failed to import shortcuts JSON. Invalid format.');
      }
      setTimeout(() => setFeedbackNotice(null), 3000);
    };
    reader.readAsText(file);
  };

  // Copy Cheatsheet
  const handleCopyCheatsheet = () => {
    const lines = shortcuts.map((s) => `${s.displayKey.padEnd(14, ' ')} : ${s.label}`);
    const text = `ShowDrive DJ Host Keyboard Shortcuts:\n=====================================\n${lines.join('\n')}`;
    navigator.clipboard.writeText(text);
    setCopiedCheatsheet(true);
    soundEngine.play('ding');
    setTimeout(() => setCopiedCheatsheet(false), 2000);
  };

  // Print Cheatsheet
  const handlePrintCheatsheet = () => {
    const printWindow = openAppWindow('', '_blank', 'width=600,height=800');
    if (!printWindow) return;
    const rows = shortcuts
      .map(
        (s) => `
        <tr>
          <td style="padding: 6px 12px; font-family: monospace; font-weight: bold; background: #f1f5f9; border-radius: 4px; border: 1px solid #cbd5e1;">${s.displayKey}</td>
          <td style="padding: 6px 12px; font-weight: bold;">${s.label}</td>
          <td style="padding: 6px 12px; color: #64748b; font-size: 11px;">${s.description}</td>
        </tr>`
      )
      .join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>ShowDrive DJ Hotkey Cheatsheet</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #0f172a; }
            h2 { margin: 0 0 4px 0; text-transform: uppercase; font-size: 20px; }
            p { margin: 0 0 16px 0; color: #64748b; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            tr { border-bottom: 1px solid #e2e8f0; }
          </style>
        </head>
        <body>
          <h2>ShowDrive DJ Host Hotkeys Cheatsheet</h2>
          <p>Quick reference guide for booth operation and live show control</p>
          <table>
            <thead>
              <tr style="text-align: left; background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569;">
                <th style="padding: 8px 12px;">Hotkey</th>
                <th style="padding: 8px 12px;">Action</th>
                <th style="padding: 8px 12px;">Description</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Filtered Shortcuts
  const filteredShortcuts = shortcuts.filter((s) => {
    if (activeCategory !== 'all' && s.category !== activeCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchLabel = s.label.toLowerCase().includes(q);
      const matchDesc = s.description.toLowerCase().includes(q);
      const matchKey = s.displayKey.toLowerCase().includes(q);
      return matchLabel || matchDesc || matchKey;
    }
    return true;
  });

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title="Global Keyboard Shortcut Manager"
      subtitle="Trigger playback, sound FX drops, mic talkover & singer queue with hotkeys"
      icon={<Keyboard className="w-4 h-4 text-amber-400" />}
      modalKey="keyboard_shortcuts"
      defaultWidth="max-w-2xl"
      currentModalId={currentModalId}
      availableModals={availableModals}
      onNavigateModal={onNavigateModal}
    >
      <div className="space-y-4">
        {/* FEEDBACK TOAST BANNER */}
        {feedbackNotice && (
          <div className="bg-gradient-to-r from-amber-500 via-fuchsia-600 to-cyan-500 text-white font-bold text-xs py-2 px-3 rounded-xl flex items-center justify-between shadow-md animate-fade-in">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{feedbackNotice}</span>
            </span>
            <span className="text-[10px] font-mono uppercase opacity-80">Saved</span>
          </div>
        )}

        {/* LEARNING / REBIND LISTENER BANNER */}
        {learningAction && (
          <div className="bg-amber-500/20 border-2 border-amber-400 rounded-2xl p-4 text-center space-y-2 animate-pulse shadow-lg">
            <div className="w-10 h-10 rounded-full bg-amber-400 text-neutral-950 flex items-center justify-center mx-auto shadow-md">
              <Keyboard className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h4 className="text-sm font-black text-white uppercase tracking-wide">
                Listening for New Keypress...
              </h4>
              <p className="text-xs text-amber-300 font-semibold mt-0.5">
                Press any key combination on your keyboard for:{' '}
                <strong className="text-white">
                  {shortcuts.find((s) => s.action === learningAction)?.label}
                </strong>
              </p>
              <p className="text-[10px] text-neutral-400 mt-1">
                Press <kbd className="px-1.5 py-0.5 rounded bg-neutral-800 text-white border border-neutral-700">ESC</kbd> to cancel
              </p>
            </div>
          </div>
        )}

        {/* TOP CONTROLS & MASTER SWITCHES */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
          {/* Master Enabled & HUD Switches */}
          <div className="flex items-center gap-4 flex-wrap w-full sm:w-auto">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-neutral-200">
              <input
                type="checkbox"
                checked={isMasterEnabled}
                onChange={(e) => keyboardShortcutEngine.setMasterEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-400 cursor-pointer"
              />
              <span>Master Hotkeys: <strong className={isMasterEnabled ? 'text-emerald-400' : 'text-neutral-500'}>{isMasterEnabled ? 'ON' : 'OFF'}</strong></span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-neutral-300">
              <input
                type="checkbox"
                checked={isHudEnabled}
                onChange={(e) => keyboardShortcutEngine.setHudEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-cyan-400 cursor-pointer"
              />
              <span className="flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                <span>On-Screen HUD Toast</span>
              </span>
            </label>
          </div>

          {/* Cheatsheet & Reset Action Buttons */}
          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleCopyCheatsheet}
              className="py-1 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white text-[11px] font-bold border border-neutral-800 transition flex items-center gap-1 cursor-pointer"
              title="Copy text cheatsheet to clipboard"
            >
              {copiedCheatsheet ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCheatsheet ? 'Copied' : 'Cheatsheet'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintCheatsheet}
              className="py-1 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white text-[11px] font-bold border border-neutral-800 transition flex items-center gap-1 cursor-pointer"
              title="Print booth reference sheet"
            >
              <Printer className="w-3 h-3 text-amber-400" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="py-1 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-amber-400 text-[11px] font-bold border border-neutral-800 transition flex items-center gap-1 cursor-pointer"
              title="Reset all bindings to factory DJ defaults"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* SEARCH BAR & CATEGORY TABS */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actions or keys (e.g. 'Play', 'Airhorn', 'Next Singer', 'Space')..."
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs font-bold scrollbar-none">
            {[
              { id: 'all', label: `All (${shortcuts.length})`, icon: '⌨️' },
              { id: 'playback', label: 'Playback & Decks', icon: '▶️' },
              { id: 'sound_fx', label: 'DJ Sound Pads 1-8', icon: '🥁' },
              { id: 'pitch_deck', label: 'Pitch & Crossfader', icon: '🎚️' },
              { id: 'games_host', label: 'Games & Autopilot', icon: '🎯' },
            ].map((tab) => {
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`py-1 px-2.5 rounded-xl text-[11px] transition whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-500 to-fuchsia-600 text-neutral-950 font-black shadow-sm'
                      : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* SHORTCUTS LIST */}
        <div className="max-h-[380px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-neutral-900">
          {filteredShortcuts.length === 0 ? (
            <div className="text-center py-8 text-neutral-500 text-xs">
              No shortcuts found matching "{searchQuery}".
            </div>
          ) : (
            filteredShortcuts.map((rule) => {
              const isLearningThis = learningAction === rule.action;

              return (
                <div
                  key={rule.action}
                  className={`p-2.5 rounded-xl transition flex items-center justify-between gap-3 ${
                    isLearningThis
                      ? 'bg-amber-500/10 border border-amber-400 ring-2 ring-amber-400/20'
                      : 'bg-neutral-950/80 hover:bg-neutral-900 border border-neutral-800/80'
                  }`}
                >
                  {/* LEFT: ICON, ACTION LABEL & DESCRIPTION */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-base shrink-0 shadow-sm">
                      {rule.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {rule.label}
                        </span>
                        {!rule.isEnabled && (
                          <span className="text-[9px] font-mono text-neutral-500 bg-neutral-900 px-1.5 py-0.2 rounded border border-neutral-800">
                            DISABLED
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-400 truncate">
                        {rule.description}
                      </p>
                    </div>
                  </div>

                  {/* RIGHT: CURRENT HOTKEY BADGE & REBIND BUTTON */}
                  <div className="flex items-center gap-2 shrink-0">
                    {/* TEST ACTION BUTTON */}
                    <button
                      type="button"
                      onClick={() => handleTestAction(rule)}
                      className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-cyan-300 border border-neutral-800 transition cursor-pointer"
                      title="Test this action immediately"
                    >
                      <Play className="w-3 h-3" />
                    </button>

                    {/* CURRENT HOTKEY DISPLAY PILL */}
                    <div
                      className={`min-w-[80px] text-center px-2.5 py-1 rounded-xl text-xs font-mono font-black border transition ${
                        isLearningThis
                          ? 'bg-amber-400 text-neutral-950 border-amber-300 animate-pulse'
                          : rule.displayKey
                          ? 'bg-neutral-900 text-amber-300 border-neutral-700 shadow-inner'
                          : 'bg-neutral-950 text-neutral-600 border-dashed border-neutral-800'
                      }`}
                    >
                      {isLearningThis ? 'Press key...' : rule.displayKey || 'Unbound'}
                    </div>

                    {/* REBIND BUTTON */}
                    <button
                      type="button"
                      onClick={() => setLearningAction(rule.action)}
                      disabled={isLearningThis}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition flex items-center gap-1 cursor-pointer border ${
                        isLearningThis
                          ? 'bg-amber-400 text-neutral-950 border-amber-300'
                          : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white border-neutral-700'
                      }`}
                      title="Click to assign a new hotkey"
                    >
                      <Keyboard className="w-3 h-3 text-amber-400" />
                      <span>{isLearningThis ? 'Binding...' : 'Rebind'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER BACKUP & RESTORE UTILITY */}
        <div className="pt-2 border-t border-neutral-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-400">
          <div className="flex items-center gap-2 text-[11px]">
            <span>Backup layout:</span>
            <button
              type="button"
              onClick={handleExportJson}
              className="text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" /> Export JSON
            </button>
            <span>&bull;</span>
            <label className="text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 cursor-pointer">
              <Upload className="w-3 h-3" /> Import JSON
              <input
                type="file"
                accept=".json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </DraggableModalWrapper>
  );
};
