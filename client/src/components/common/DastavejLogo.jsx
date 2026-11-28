import React from 'react';

export default function DastavejLogo({ size = 32, showWordmark = false, subtitle = null, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Precision Origami 'D' Icon Mark (Midnight Sky-Indigo Theme) */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-300 hover:scale-105"
      >
        <defs>
          {/* Midnight Squircle Container Background */}
          <linearGradient id="dastavejBg_midnight" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#121622" />
            <stop offset="100%" stopColor="#090A0F" />
          </linearGradient>

          {/* Vertical Spine Facet */}
          <linearGradient id="spineGrad_sky" x1="0" y1="0" x2="0" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          {/* Top Fold Facet */}
          <linearGradient id="topGrad_sky" x1="0" y1="0" x2="128" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>

          {/* Right Curved Paper Arc */}
          <linearGradient id="arcGrad_sky" x1="128" y1="0" x2="64" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          {/* Corner Paper Fold Flare */}
          <linearGradient id="cornerGrad_sky" x1="64" y1="32" x2="100" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>

          {/* Subtle Outer Neon Rim Glow */}
          <filter id="neonRim_sky" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#38BDF8" floodOpacity="0.35" />
          </filter>
        </defs>

        {/* Outer Squircle Container with Glow */}
        <rect
          width="128"
          height="128"
          rx="32"
          fill="url(#dastavejBg_midnight)"
        />
        <rect
          x="1.5"
          y="1.5"
          width="125"
          height="125"
          rx="30.5"
          fill="none"
          stroke="rgba(56,189,248,0.42)"
          strokeWidth="1.5"
        />

        {/* The Origami Paper-Fold 'D' */}
        <g filter="url(#neonRim_sky)">
          {/* 1. Left Vertical Spine Sheet */}
          <path d="M32 28 H54 V100 H32 Z" fill="url(#spineGrad_sky)" />

          {/* 2. Top Horizontal Origami Bevel */}
          <path d="M54 28 H82 L68 48 H54 Z" fill="url(#topGrad_sky)" />

          {/* 3. Outer Right Folded Sheet Arc forming the 'D' */}
          <path
            d="M82 28 C96 28 106 38 106 54 V74 C106 90 96 100 82 100 H54 L68 80 H80 C88 80 92 76 92 70 V58 C92 52 88 48 80 48 L82 28 Z"
            fill="url(#arcGrad_sky)"
          />

          {/* 4. Bottom Horizontal Bevel */}
          <path d="M54 100 H82 L68 80 H54 Z" fill="url(#spineGrad_sky)" />

          {/* 5. Precision Document Corner Turn / Origami Flip */}
          <path d="M82 28 L106 52 H82 Z" fill="url(#cornerGrad_sky)" opacity="0.95" />

          {/* 6. Precision Crease Highlights */}
          <line x1="54" y1="28" x2="54" y2="100" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
          <line x1="68" y1="48" x2="68" y2="80" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          <line x1="82" y1="28" x2="106" y2="52" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" />
        </g>
      </svg>

      {/* Modern Wordmark Styling */}
      {showWordmark && (
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5 leading-none">
            <span className="font-headline font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
              Dastavej
            </span>
            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-md font-bold tracking-wider bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400 border border-sky-200/80 dark:border-sky-500/30">
              Vault
            </span>
          </div>
          {subtitle !== null && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal truncate mt-0.5 leading-tight">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
