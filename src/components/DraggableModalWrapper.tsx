import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Minus,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  Eye,
  EyeOff,
  Compass,
} from 'lucide-react';

export interface ModalNavItem {
  id: string;
  name: string;
  emoji?: string;
}

export interface DraggableModalWrapperProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
  defaultWidth?: string; // e.g. 'max-w-xl', 'max-w-2xl', 'max-w-4xl'
  modalKey?: string; // for persisting position/collapsed state
  hideBackdrop?: boolean;
  headerRightExtra?: React.ReactNode;
}

export const DraggableModalWrapper: React.FC<DraggableModalWrapperProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  currentModalId,
  onNavigateModal,
  availableModals,
  defaultWidth = 'max-w-2xl',
  modalKey,
  hideBackdrop = false,
  headerRightExtra,
}) => {
  // State for dragging position
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; initialX: number; initialY: number }>({
    mouseX: 0,
    mouseY: 0,
    initialX: 0,
    initialY: 0,
  });

  // State for Auto Format / Window Fit
  const [isAutoFormatted, setIsAutoFormatted] = useState(false);

  // State for Show/Hide (Collapse/Minimize) to increase viewing space
  const [isMinimized, setIsMinimized] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);

  // Load saved position/state if available
  useEffect(() => {
    if (modalKey) {
      try {
        const saved = localStorage.getItem(`crowdpilot_modal_${modalKey}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.position) setPosition(parsed.position);
          if (parsed.isAutoFormatted !== undefined) setIsAutoFormatted(parsed.isAutoFormatted);
        }
      } catch {}
    }
  }, [modalKey]);

  // Save state
  const saveState = (pos: { x: number; y: number }, autoFit: boolean) => {
    if (modalKey) {
      try {
        localStorage.setItem(
          `crowdpilot_modal_${modalKey}`,
          JSON.stringify({ position: pos, isAutoFormatted: autoFit })
        );
      } catch {}
    }
  };

  // Drag handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only drag from header, ignore buttons/inputs
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) {
      return;
    }
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      initialX: position.x,
      initialY: position.y,
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const deltaX = e.clientX - dragStartRef.current.mouseX;
      const deltaY = e.clientY - dragStartRef.current.mouseY;

      // Constrain inside window
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const maxDeltaX = winW / 2 - 100;
      const maxDeltaY = winH / 2 - 100;

      const newX = Math.max(-maxDeltaX, Math.min(maxDeltaX, dragStartRef.current.initialX + deltaX));
      const newY = Math.max(-maxDeltaY, Math.min(maxDeltaY, dragStartRef.current.initialY + deltaY));

      setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      if (isDragging) {
        setIsDragging(false);
        saveState(position, isAutoFormatted);
      }
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, position, isAutoFormatted]);

  // Touch drag for touchscreens / tablets
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
    if (e.touches.length === 1) {
      setIsDragging(true);
      dragStartRef.current = {
        mouseX: e.touches[0].clientX,
        mouseY: e.touches[0].clientY,
        initialX: position.x,
        initialY: position.y,
      };
    }
  };

  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (!isDragging || e.touches.length !== 1) return;
      const deltaX = e.touches[0].clientX - dragStartRef.current.mouseX;
      const deltaY = e.touches[0].clientY - dragStartRef.current.mouseY;
      setPosition({
        x: dragStartRef.current.initialX + deltaX,
        y: dragStartRef.current.initialY + deltaY,
      });
    };

    const handleTouchEnd = () => {
      if (isDragging) {
        setIsDragging(false);
        saveState(position, isAutoFormatted);
      }
    };

    if (isDragging) {
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleTouchEnd);
    }
    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging, position, isAutoFormatted]);

  // Navigation handlers
  const handlePrevModal = () => {
    if (!availableModals || !onNavigateModal || !currentModalId) return;
    const currentIndex = availableModals.findIndex((m) => m.id === currentModalId);
    if (currentIndex > 0) {
      onNavigateModal(availableModals[currentIndex - 1].id);
    } else {
      onNavigateModal(availableModals[availableModals.length - 1].id);
    }
  };

  const handleNextModal = () => {
    if (!availableModals || !onNavigateModal || !currentModalId) return;
    const currentIndex = availableModals.findIndex((m) => m.id === currentModalId);
    if (currentIndex < availableModals.length - 1) {
      onNavigateModal(availableModals[currentIndex + 1].id);
    } else {
      onNavigateModal(availableModals[0].id);
    }
  };

  if (!isOpen) return null;

  // MINIMIZED DOCK CHIP (SHOW/HIDE TOGGLE TO INCREASE VIEWING SPACE)
  if (isMinimized) {
    return (
      <div
        className="fixed bottom-4 right-4 z-50 bg-neutral-900 border-2 border-fuchsia-500 rounded-2xl p-2.5 px-4 shadow-2xl flex items-center gap-3 animate-fadeIn cursor-pointer hover:bg-neutral-850"
        onClick={() => setIsMinimized(false)}
        title="Click to Restore Modal and Expand Content"
      >
        <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
        <span className="text-xs font-black text-white flex items-center gap-1.5">
          {icon}
          <span>{title} (Minimized)</span>
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsMinimized(false);
          }}
          className="p-1 px-2.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer"
        >
          <Eye className="w-3 h-3" />
          <span>Show Modal</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="p-1 text-neutral-400 hover:text-white cursor-pointer ml-1"
          title="Close Modal"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-fadeIn ${
        hideBackdrop ? 'pointer-events-none' : 'bg-black/75 backdrop-blur-xs'
      }`}
    >
      <div
        ref={modalRef}
        style={{
          transform: isAutoFormatted ? 'none' : `translate(${position.x}px, ${position.y}px)`,
          transition: isDragging ? 'none' : 'transform 0.15s ease-out',
        }}
        className={`pointer-events-auto bg-neutral-900 border-2 border-neutral-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden relative ${
          isAutoFormatted
            ? 'w-[98vw] h-[94vh] max-w-none'
            : `${defaultWidth} w-full max-h-[92vh]`
        } ${isDragging ? 'ring-2 ring-cyan-400 select-none shadow-cyan-900/40' : ''}`}
      >
        {/* ========================================================================= */}
        {/* MODAL HEADER & DRAG HANDLE (DRAG AND DROP ANYWHERE) */}
        {/* ========================================================================= */}
        <div
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          className="bg-neutral-950 border-b border-neutral-800 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none shrink-0"
          title="Drag and drop header to move modal anywhere on screen"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-5 h-5 flex items-center justify-center text-neutral-500 hover:text-white shrink-0">
              <GripHorizontal className="w-4 h-4" />
            </div>

            {icon && <div className="shrink-0">{icon}</div>}

            <div className="min-w-0 truncate">
              <div className="flex items-center gap-1.5 truncate">
                <h3 className="text-xs sm:text-sm font-black text-white font-display uppercase tracking-wide truncate">
                  {title}
                </h3>
                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-400 shrink-0 hidden sm:inline">
                  Draggable
                </span>
              </div>
              {subtitle && <p className="text-[10px] text-neutral-400 truncate">{subtitle}</p>}
            </div>
          </div>

          {/* ======================================================================= */}
          {/* NAVIGATION BAR & SHOW/HIDE CONTROLS */}
          {/* ======================================================================= */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Modal Navigation (if available) */}
            {availableModals && availableModals.length > 1 && onNavigateModal && (
              <div className="flex items-center gap-0.5 bg-neutral-900 border border-neutral-800 rounded-xl p-0.5 mr-1 hidden sm:flex">
                <button
                  type="button"
                  onClick={handlePrevModal}
                  className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
                  title="Previous Modal"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <select
                  value={currentModalId}
                  onChange={(e) => onNavigateModal(e.target.value)}
                  className="bg-transparent text-[10px] font-bold text-neutral-300 outline-none cursor-pointer px-1 py-0.5 max-w-[120px] truncate"
                  title="Switch to another modal directly"
                >
                  {availableModals.map((m) => (
                    <option key={m.id} value={m.id} className="bg-neutral-950 text-white">
                      {m.emoji ? `${m.emoji} ` : ''}
                      {m.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleNextModal}
                  className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
                  title="Next Modal"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {headerRightExtra}

            {/* Auto Format to Window Size Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !isAutoFormatted;
                setIsAutoFormatted(next);
                saveState(position, next);
              }}
              className={`p-1.5 rounded-xl border transition cursor-pointer ${
                isAutoFormatted
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
              }`}
              title={
                isAutoFormatted
                  ? 'Restore compact window size'
                  : 'Auto Format: Fit modal to full window size'
              }
            >
              {isAutoFormatted ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {/* Show / Hide (Minimize to Dock) Button to Increase Viewing Space */}
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-amber-400 border border-neutral-800 transition cursor-pointer flex items-center gap-1"
              title="Hide / Minimize modal to dock to increase viewing space"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold hidden md:inline">Hide</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-rose-400 border border-neutral-800 transition cursor-pointer ml-0.5"
              title="Close Modal"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MODAL CONTENT CONTAINER (AUTO FORMATS AND SCROLLS SMOOTHLY) */}
        {/* ========================================================================= */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4 max-h-[calc(92vh-50px)]">
          {children}
        </div>
      </div>
    </div>
  );
};
