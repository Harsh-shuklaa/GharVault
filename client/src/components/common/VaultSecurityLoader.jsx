import React from 'react';
import { ShieldCheck, Lock } from 'lucide-react';

export default function VaultSecurityLoader({
  message = 'Verifying Encrypted Vault Session...',
  subtitle = 'AES-256 Bit Cryptographic Security Active',
  fullScreen = true,
}) {
  const containerClass = fullScreen
    ? 'relative min-h-screen bg-[#F8FAFC] dark:bg-[#090A0F] flex flex-col items-center justify-center text-center p-6 transition-colors font-sans overflow-hidden'
    : 'relative w-full py-16 flex flex-col items-center justify-center text-center p-6 font-sans overflow-hidden';

  return (
    <div className={containerClass}>
      {/* Subtle Dot-Matrix Texture */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(currentColor_1px,transparent_1px)] [background-size:24px_24px] opacity-[0.03] dark:opacity-[0.06] text-slate-900 dark:text-white"
        aria-hidden="true"
      />

      {/* Ambient Top Glow */}
      <div
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-sky-500/10 blur-3xl"
        aria-hidden="true"
      />

      {/* Central Radar Pulse Shield */}
      <div className="relative z-10 flex items-center justify-center mb-6">
        <div className="absolute w-24 h-24 rounded-3xl bg-sky-500/15 animate-ping opacity-60" />
        <div className="absolute w-20 h-20 rounded-2xl bg-indigo-500/20 animate-pulse" />

        {/* Shield Container */}
        <div className="relative w-16 h-16 rounded-2xl bg-white dark:bg-[#121622] border border-sky-500/30 flex items-center justify-center shadow-xl shadow-sky-500/15 z-10">
          <ShieldCheck className="w-8 h-8 text-sky-600 dark:text-sky-400" />

          {/* Micro Lock Badge */}
          <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-tr from-sky-500 via-indigo-500 to-blue-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#090A0F] shadow-sm">
            <Lock size={11} strokeWidth={2.6} />
          </div>
        </div>
      </div>

      {/* Message and Subtitle */}
      <div className="relative z-10 space-y-1.5 max-w-sm">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
          {message}
        </h3>
        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium tracking-wide">
          {subtitle}
        </p>
      </div>

      {/* Smooth Sliding Sky-Indigo Progress Beam */}
      <div className="relative z-10 w-52 h-1.5 rounded-full bg-slate-200 dark:bg-[#182030] overflow-hidden mt-5 border border-slate-300/40 dark:border-[#1E293B]">
        <div className="h-full w-2/5 bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 rounded-full animate-progressSlide shadow-sm shadow-sky-500/40" />
      </div>

      {/* Micro Status Badges */}
      <div className="relative z-10 flex items-center gap-2 mt-4 text-[10px] font-mono text-slate-400 dark:text-slate-500">
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
        <span>ZERO-KNOWLEDGE PRIVACY</span>
        <span>•</span>
        <span>DASTAVEJ VAULT</span>
      </div>
    </div>
  );
}
