import React from 'react';

export const ArchitecturalHeroArtwork: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0 bg-[#E6F1FC] dark:bg-[#060B19] transition-colors duration-300"
    >
      {/* Attached Architectural Skyscraper & Glowing Blueprint Wireframe Background */}
      <img
        src="/assets/aistudio/image_43beb160.png"
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center z-0 transition-all duration-500 dark:brightness-[0.42] dark:contrast-125 dark:saturate-110"
      />

      {/* Smooth Left-Side Gradient Overlay for Crisp Typography Readability */}
      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/75 to-transparent dark:from-[#060B19]/95 dark:via-[#060B19]/80 dark:to-[#060B19]/30 transition-colors duration-300 z-[1]" />

      {/* Subtle Horizon Blend & Mobile Readability Veil */}
      <div className="absolute inset-0 bg-gradient-to-t from-white/40 via-transparent to-white/25 dark:from-[#060B19]/90 dark:via-transparent dark:to-[#060B19]/45 transition-colors duration-300 z-[1]" />
      <div className="lg:hidden absolute inset-0 bg-white/45 dark:bg-[#060B19]/55 transition-colors duration-300 z-[1]" />
    </div>
  );
};

