import React from 'react';

/**
 * Premium Doxie Brand Icon
 * Custom vector mark: Midnight obsidian orb with luminous Sky-Indigo geometric 4-point AI star + specular facet.
 */
export default function DoxieIcon({ size = 24, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="doxieOrbBg" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="55%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#090A0F" />
        </linearGradient>
        <linearGradient id="doxieStarGrad" x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id="doxieRim" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.4" />
        </linearGradient>
      </defs>

      {/* Outer Midnight Glass Squircle/Circle */}
      <rect x="2" y="2" width="44" height="44" rx="14" fill="url(#doxieOrbBg)" />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="13.25" stroke="url(#doxieRim)" strokeWidth="1.5" />

      {/* Subtle Inner Radial Specular Highlight */}
      <circle cx="16" cy="14" r="9" fill="#38BDF8" fillOpacity="0.12" />

      {/* Main Geometric Doxie 4-Point Spark */}
      <path
        d="M24 10C25.3 17.6 30.4 22.7 38 24C30.4 25.3 25.3 30.4 24 38C22.7 30.4 17.6 25.3 10 24C17.6 22.7 22.7 17.6 24 10Z"
        fill="url(#doxieStarGrad)"
      />

      {/* Crisp Inner Diamond Core */}
      <path
        d="M24 18.5L26.5 24L24 29.5L21.5 24L24 18.5Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />

      {/* Micro Orbital Accent Dot */}
      <circle cx="34.5" cy="13.5" r="2.2" fill="#BAE6FD" />
    </svg>
  );
}
