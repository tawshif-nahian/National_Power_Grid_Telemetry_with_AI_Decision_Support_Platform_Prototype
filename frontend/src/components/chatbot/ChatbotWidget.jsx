/**
 * What it does: Renders the global floating circular chat head at the bottom-right of every page and hosts `PayraChatPanel` for admins.
 * Who uses it: Mounted once in `frontend/src/App.jsx` outside `<Routes>` so conversation history persists across page navigation.
 * What it talks to: Calls `useAuth` hook to check admin status and renders `PayraChatPanel` for admins (never talks to Supabase directly).
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { MessageCircle, X, Lock } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import PayraChatPanel from "../../features/cost-modelling/components/PayraChatPanel";

export default function ChatbotWidget() {
  const { isAdmin } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const closeTimerRef = useRef(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePanel = useCallback(() => {
    clearCloseTimer();
    setIsOpen(false);
    setIsPinned(false);
  }, [clearCloseTimer]);

  const handleMouseEnter = () => {
    clearCloseTimer();
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    if (isPinned) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 220);
  };

  const handleCircleClick = () => {
    clearCloseTimer();
    if (isOpen && isPinned) {
      closePanel();
    } else if (isOpen && !isPinned) {
      setIsPinned(true);
    } else {
      setIsOpen(true);
      setIsPinned(true);
    }
  };

  const handlePanelInteraction = () => {
    clearCloseTimer();
    setIsPinned(true);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        closePanel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closePanel]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  return (
    <div
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Floating Panel Container Above the Chat Head */}
      <div
        role="dialog"
        aria-label="Payra cost model assistant panel"
        aria-hidden={!isOpen}
        onMouseDownCapture={handlePanelInteraction}
        onKeyDownCapture={(e) => {
          if (e.key !== "Escape") {
            handlePanelInteraction();
          }
        }}
        className={`mb-3 w-[calc(100vw-2rem)] sm:w-[34rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl bg-surface border border-border shadow-lg transition-opacity duration-150 ease-out motion-reduce:transition-none ${
          isOpen
            ? "opacity-100 visible pointer-events-auto"
            : "opacity-0 invisible pointer-events-none h-0 mb-0 border-0 overflow-hidden"
        }`}
      >
        {/* Top Control Strip with Pin Status & Close Button */}
        <div className="flex items-center justify-between px-4 py-2 bg-bg border-b border-border rounded-t-2xl">
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
            {isPinned ? "Pinned Open (Press Esc to Close)" : "Preview Mode (Click Inside to Pin)"}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              closePanel();
            }}
            aria-label="Close assistant panel"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-surface hover:border-accent text-text-secondary hover:text-text-primary text-[11px] font-mono transition-colors motion-reduce:transition-none cursor-pointer"
          >
            <span>Close</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {isAdmin ? (
          <PayraChatPanel />
        ) : (
          <div className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-text-primary font-heading font-bold text-sm">
              <Lock className="h-4 w-4 text-status-info shrink-0" />
              <span>Admin Access Required</span>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Cost model questions are available to admins. Please log in.
            </p>
          </div>
        )}
      </div>

      {/* Circular Chat Head Button (Info Status Color + White Icon) */}
      <button
        type="button"
        onClick={handleCircleClick}
        aria-label="Payra cost model assistant"
        aria-expanded={isOpen}
        className="h-13 w-13 rounded-full bg-status-info text-white shadow-md hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-status-info focus:ring-offset-2 focus:ring-offset-bg flex items-center justify-center transition-opacity duration-150 ease-out motion-reduce:transition-none cursor-pointer"
      >
        <MessageCircle className="h-6 w-6 text-white" />
      </button>
    </div>
  );
}
