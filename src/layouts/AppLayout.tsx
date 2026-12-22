import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { KeyboardShortcutsDialog } from '../components/layout/KeyboardShortcutsDialog';
import { QuickSearchDialog } from '../components/layout/QuickSearchDialog';
import { Sidebar } from '../components/layout/Sidebar';
import { getFocusableElements, trapTabFocus } from '../utils/focus';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  readStoredBoolean,
  writeStoredBoolean,
} from '../utils/theme';

export function AppLayout() {
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readStoredBoolean(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      false,
      typeof window !== 'undefined' ? window.localStorage : null,
    ),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const previousMobileFocusRef = useRef<HTMLElement | null>(null);

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeStoredBoolean(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        next,
        typeof window !== 'undefined' ? window.localStorage : null,
      );
      return next;
    });
  }, []);

  // Sync with Settings preference changes.
  useEffect(() => {
    const handlePref = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setSidebarCollapsed(custom.detail);
      }
    };
    window.addEventListener('taskora:sidebar-preference', handlePref);
    return () => window.removeEventListener('taskora:sidebar-preference', handlePref);
  }, []);

  // Close mobile drawer when route changes.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Focus management and body scroll lock for mobile drawer.
  useEffect(() => {
    if (!mobileMenuOpen) return;

    previousMobileFocusRef.current = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (!mobileDrawerRef.current) return;
      const focusable = getFocusableElements(mobileDrawerRef.current);
      (focusable[0] ?? mobileDrawerRef.current).focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      previousMobileFocusRef.current?.focus?.();
    };
  }, [mobileMenuOpen]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, [, Esc/Tab for mobile drawer).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (event.key === '[' && !isEditable && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        toggleSidebarCollapse();
        return;
      }

      if (mobileMenuOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setMobileMenuOpen(false);
          return;
        }
        if (event.key === 'Tab' && mobileDrawerRef.current) {
          trapTabFocus(mobileDrawerRef.current, event);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, toggleSidebarCollapse]);

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:inline-flex focus:items-center focus:rounded-[10px] focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-ink focus:shadow-surface-md"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <div className="hidden lg:block sticky top-0 h-screen shrink-0">
        <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebarCollapse} />
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px] animate-overlay-in"
          />
          <div ref={mobileDrawerRef} tabIndex={-1} className="relative z-10 h-full animate-fade-in outline-none">
            <Sidebar
              collapsed={false}
              onToggleCollapse={toggleSidebarCollapse}
              isMobileDrawer
              onCloseMobile={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 outline-none scroll-mt-16"
        >
          <div className="mx-auto w-full max-w-[1200px] animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>

      <QuickSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <KeyboardShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
