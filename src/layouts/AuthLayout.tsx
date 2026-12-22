import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark, ThemeSwitcher } from '../components/ui';

const AUTH_ARCHITECTURE_IMAGE = '/src/assets/images/taskora_auth_architecture_1797867926049.jpg';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-12 bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[8px] focus:bg-primary focus:px-3.5 focus:py-2 focus:text-[13px] focus:font-medium focus:text-primary-fg focus:shadow-surface-md"
      >
        Skip to main content
      </a>

      {/* Left Architectural Brand Panel (Desktop) */}
      <div className="relative hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between overflow-hidden bg-slate-900 p-10 xl:p-12">
        {!imageFailed ? (
          <img
            src={AUTH_ARCHITECTURE_IMAGE}
            alt="Calm architectural studio workspace"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950"
          />
        )}

        {/* Measured contrast scrim for crisp readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/55"
        />

        <div className="relative z-10">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2.5 rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-indigo-500 text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
                <rect x="4" y="5" width="16" height="3.2" rx="1.6" fill="currentColor" />
                <rect x="4" y="10.4" width="11" height="3.2" rx="1.6" fill="currentColor" opacity="0.88" />
                <rect x="4" y="15.8" width="6.5" height="3.2" rx="1.6" fill="currentColor" opacity="0.72" />
                <circle cx="17.8" cy="14.7" r="2.6" fill="currentColor" />
              </svg>
            </span>
            <span className="font-display text-[18px] font-bold tracking-[-0.02em] text-white">
              Taskora
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-3">
          <h2 className="font-display text-[28px] xl:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white">
            Make teamwork flow.
          </h2>
          <p className="text-[15px] leading-6 text-slate-200">
            One calm, structured workspace for small teams to organize projects, assign clear
            ownership, and stay aligned.
          </p>
        </div>
      </div>

      {/* Right Form Pane */}
      <div className="flex flex-col lg:col-span-7 xl:col-span-6 min-h-screen bg-surface">
        <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace</span>
            </Link>
          </div>
          <ThemeSwitcher variant="dropdown" />
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col items-center justify-center px-5 pb-12 pt-4 sm:px-8 outline-none"
        >
          <div className="w-full max-w-[416px] animate-fade-in">
            <div className="mb-8 lg:hidden">
              <BrandMark showTagline />
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
