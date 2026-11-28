import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import DoxieIcon from './DoxieIcon';

export default function AskVaultAIFloatingButton({ onClick }) {
  const location = useLocation();

  // Load saved position or side preference
  const [side, setSide] = useState(() => {
    try {
      return localStorage.getItem('gharvault_ai_btn_side') || 'right';
    } catch {
      return 'right';
    }
  });

  const [isCompact, setIsCompact] = useState(() => {
    try {
      return localStorage.getItem('gharvault_ai_btn_compact') === 'true';
    } catch {
      return false;
    }
  });

  const [customPos, setCustomPos] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isModalOpenInDOM, setIsModalOpenInDOM] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, startLeft: 0, startTop: 0, moved: false });
  const btnRef = useRef(null);

  // Auto-hide when any modal or drawer is open in DOM (preventing overlap on modal action buttons)
  useEffect(() => {
    const checkModal = () => {
      const isLocked = document.body.style.overflow === 'hidden';
      const hasModal = document.querySelector('[role="dialog"]') || document.querySelector('.modal-backdrop');
      setIsModalOpenInDOM(Boolean(isLocked || hasModal));
    };

    checkModal();
    const observer = new MutationObserver(checkModal);
    observer.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Check if current page has sticky bottom bar (e.g. DocumentPreviewPage)
  const isPreviewPage = location.pathname.includes('/vault/documents/');

  // Touch and Mouse Drag Handlers
  const handleStart = (clientX, clientY) => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    dragStartRef.current = {
      x: clientX,
      y: clientY,
      startLeft: rect.left,
      startTop: rect.top,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMove = (clientX, clientY) => {
    if (!isDragging) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;

    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragStartRef.current.moved = true;
    }

    const maxX = window.innerWidth - (btnRef.current?.offsetWidth || 100) - 10;
    const maxY = window.innerHeight - (btnRef.current?.offsetHeight || 44) - 10;

    const newLeft = Math.max(10, Math.min(maxX, dragStartRef.current.startLeft + dx));
    const newTop = Math.max(10, Math.min(maxY, dragStartRef.current.startTop + dy));

    setCustomPos({ left: newLeft, top: newTop });
  };

  const handleEnd = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    const onMouseMove = (e) => handleMove(e.clientX, e.clientY);
    const onMouseUp = () => handleEnd();
    const onTouchMove = (e) => {
      if (e.touches[0]) handleMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchEnd = () => handleEnd();

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isDragging]);

  const toggleSide = (e) => {
    e.stopPropagation();
    const nextSide = side === 'right' ? 'left' : 'right';
    setSide(nextSide);
    setCustomPos(null);
    try {
      localStorage.setItem('gharvault_ai_btn_side', nextSide);
    } catch {}
  };

  const toggleCompact = (e) => {
    e.stopPropagation();
    const nextCompact = !isCompact;
    setIsCompact(nextCompact);
    try {
      localStorage.setItem('gharvault_ai_btn_compact', nextCompact.toString());
    } catch {}
  };

  const handleClick = (e) => {
    // If it was dragged, don't trigger modal
    if (dragStartRef.current.moved) {
      dragStartRef.current.moved = false;
      return;
    }
    onClick();
  };

  if (isModalOpenInDOM) {
    return null; // Never block modal buttons
  }

  // Calculate default position styles
  const defaultPositionClass = customPos
    ? ''
    : side === 'left'
    ? `fixed left-3 sm:left-6 ${
        isPreviewPage
          ? 'bottom-[calc(6.25rem+env(safe-area-inset-bottom,0px))] md:bottom-20'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6'
      }`
    : `fixed right-3 sm:right-6 ${
        isPreviewPage
          ? 'bottom-[calc(6.25rem+env(safe-area-inset-bottom,0px))] md:bottom-20'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6'
      }`;

  const customStyle = customPos
    ? { position: 'fixed', left: `${customPos.left}px`, top: `${customPos.top}px`, bottom: 'auto', right: 'auto' }
    : {};

  return (
    <div
      ref={btnRef}
      style={customStyle}
      className={`${defaultPositionClass} z-40 select-none touch-none transition-shadow ${
        isDragging ? 'opacity-90 scale-105 cursor-grabbing' : 'transition-transform duration-150'
      }`}
    >
      <button
        type="button"
        onClick={handleClick}
        onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
        onTouchStart={(e) => e.touches[0] && handleStart(e.touches[0].clientX, e.touches[0].clientY)}
        title="Ask Doxie (Tap to chat or drag to move)"
        className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md border border-sky-400/35 dark:border-sky-500/35 shadow-xl shadow-sky-500/15 dark:shadow-black/70 hover:border-sky-400 hover:shadow-sky-500/25 transition-all cursor-pointer active:scale-95 text-slate-900 dark:text-white group"
      >
        <DoxieIcon size={28} className="group-hover:scale-105 transition-transform" />
        <span className="text-xs font-extrabold tracking-tight bg-gradient-to-r from-sky-600 via-indigo-600 to-blue-600 dark:from-sky-300 dark:via-indigo-300 dark:to-blue-400 bg-clip-text text-transparent">
          Doxie
        </span>
      </button>
    </div>
  );
}
