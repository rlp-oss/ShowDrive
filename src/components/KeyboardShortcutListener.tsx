/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  keyboardShortcutEngine,
  KeyboardShortcutRule,
} from '../utils/integrations/keyboardShortcutEngine';
import { soundEngine } from '../utils/audio/audio';
import { Sparkles, Zap, Keyboard } from 'lucide-react';

interface KeyboardShortcutListenerProps {
  onExecuteAction: (action: string) => void;
  onOpenModal?: () => void;
}

export const KeyboardShortcutListener: React.FC<KeyboardShortcutListenerProps> = ({
  onExecuteAction,
  onOpenModal,
}) => {
  const [activeHudItem, setActiveHudItem] = useState<{
    key: string;
    label: string;
    icon: string;
  } | null>(null);

  useEffect(() => {
    let hudTimer: NodeJS.Timeout | null = null;

    const handleKeyDown = (e: KeyboardEvent) => {
      const matched = keyboardShortcutEngine.matchEvent(e);
      if (!matched) return;

      // Special action: Open Shortcuts Modal
      if (matched.action === 'open_shortcuts_modal') {
        e.preventDefault();
        if (onOpenModal) onOpenModal();
        return;
      }

      // Prevent default page scroll on Space or other navigation keys
      if (e.code === 'Space' || ['[', ']', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        e.preventDefault();
      }

      // Execute audio if it's a sound pad
      if (matched.soundFxName) {
        soundEngine.play(matched.soundFxName as any);
      }

      // Dispatch action to host console / app state
      onExecuteAction(matched.action);

      // Display HUD if enabled
      if (keyboardShortcutEngine.getHudEnabled()) {
        if (hudTimer) clearTimeout(hudTimer);
        setActiveHudItem({
          key: matched.displayKey,
          label: matched.label,
          icon: matched.icon,
        });

        hudTimer = setTimeout(() => {
          setActiveHudItem(null);
        }, 1800);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (hudTimer) clearTimeout(hudTimer);
    };
  }, [onExecuteAction, onOpenModal]);

  if (!activeHudItem) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 pointer-events-none animate-slide-up">
      <div className="bg-neutral-950/95 backdrop-blur-xl border border-amber-500/50 shadow-2xl shadow-amber-500/20 rounded-2xl px-4 py-2.5 flex items-center gap-3 text-white">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-fuchsia-600 flex items-center justify-center text-lg shadow-md shrink-0">
          {activeHudItem.icon}
        </div>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-700 text-amber-300 font-mono font-black text-xs shadow-inner">
              {activeHudItem.key}
            </span>
            <span className="text-[10px] text-neutral-400 font-mono uppercase tracking-wider">
              DJ Hotkey
            </span>
          </div>
          <p className="text-xs font-bold text-white max-w-[260px] truncate">
            {activeHudItem.label}
          </p>
        </div>
      </div>
    </div>
  );
};
