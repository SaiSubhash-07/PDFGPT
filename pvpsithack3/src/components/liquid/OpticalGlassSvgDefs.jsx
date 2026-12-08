import React from 'react';

/**
 * Global SVG Optical Filters mounted once in root layout.
 * Used strictly on decorative glass rim/refraction underlay layers — never on readable text.
 */
export function OpticalGlassSvgDefs() {
  return (
    <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
      <defs>
        <filter id="liquid-refract" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.014 0.022"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="14"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <filter id="liquid-ripple-lens" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence
            type="turbulence"
            baseFrequency="0.024 0.032"
            numOctaves="2"
            seed="19"
            result="waveNoise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="waveNoise"
            scale="18"
            xChannelSelector="R"
            yChannelSelector="B"
          />
        </filter>
      </defs>
    </svg>
  );
}
