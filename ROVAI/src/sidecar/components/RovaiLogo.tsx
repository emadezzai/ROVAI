import React, { useId } from 'react';

export interface RovaiLogoProps {
  size?: number;
  className?: string;
  variant?: 'full' | 'icon' | 'badge';
  animated?: boolean;
}

/**
 * ROVAI Brand Mascot — Flame-Orange Axolotl:
 * Inspired by the signature coral-orange axolotl (#FF4F01 body, #FF8A66 feathery gills,
 * #FEF6EC cream belly & freckles, #201515 glossy eyes & smile).
 * Crisp and unmistakable from 16px toolbar badges up to hero empty states.
 */
export const RovaiLogo: React.FC<RovaiLogoProps> = ({
  size = 24,
  className = '',
  variant = 'icon',
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const bodyGrad = `ax-body-${uid}`;
  const gillGrad = `ax-gill-${uid}`;
  const badgeGrad = `ax-badge-${uid}`;

  const isBadge = variant === 'badge';

  return (
    <div
      className={`rovai-brand-mark ${animated ? 'animated' : ''} ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${size}px`,
        height: `${size}px`,
        position: 'relative',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={bodyGrad} x1="16" y1="10" x2="48" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF5F14" />
            <stop offset="55%" stopColor="#FF4F01" />
            <stop offset="100%" stopColor="#E63E00" />
          </linearGradient>
          <linearGradient id={gillGrad} x1="6" y1="10" x2="58" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF9E75" />
            <stop offset="100%" stopColor="#FF7D54" />
          </linearGradient>
          <linearGradient id={badgeGrad} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF9F3" />
            <stop offset="100%" stopColor="#FFE8D9" />
          </linearGradient>
        </defs>

        {isBadge && (
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="16"
            fill={`url(#${badgeGrad})`}
            stroke="#FFD2BD"
            strokeWidth="2"
          />
        )}

        {/* Soft floor shadow */}
        <ellipse cx="32" cy="58.5" rx="13" ry="2.6" fill="#201515" fillOpacity="0.1" />

        {/* Playful curved tail (right) */}
        <path
          d="M42 46.5C49 46.5 54.5 43.5 57.5 38.5C55.5 46.5 50 51.5 41.5 51.5Z"
          fill={`url(#${gillGrad})`}
        />

        {/* Left feathery gills (3 branches) */}
        <path
          d="M19.5 18.5C14.5 15 11.8 11.2 10.6 7.5"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M16.5 23.5C11.5 21.8 8.2 19.6 6.2 17"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M16 29C11.2 29 7.8 28.2 5.8 26.8"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />

        {/* Right feathery gills (3 branches) */}
        <path
          d="M44.5 18.5C49.5 15 52.2 11.2 53.4 7.5"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M47.5 23.5C52.5 21.8 55.8 19.6 57.8 17"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M48 29C52.8 29 56.2 28.2 58.2 26.8"
          stroke={`url(#${gillGrad})`}
          strokeWidth="4.6"
          strokeLinecap="round"
        />

        {/* Chubby body */}
        <ellipse cx="32" cy="46.2" rx="11.2" ry="10.2" fill={`url(#${bodyGrad})`} />

        {/* Left arm reaching down */}
        <path
          d="M23 41.8C18.5 43.2 15.2 46 13.8 49"
          stroke="#FF4F01"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <circle cx="12.5" cy="49.5" r="1.5" fill="#FF8A66" />
        <circle cx="14.2" cy="50.8" r="1.5" fill="#FF8A66" />
        <circle cx="15.8" cy="49.8" r="1.4" fill="#FF8A66" />

        {/* Right arm waving hello */}
        <path
          d="M40.8 41.5C43.2 38.2 44.8 35.5 45.8 32.8"
          stroke="#FF4F01"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <circle cx="44.8" cy="31.5" r="1.4" fill="#FF8A66" />
        <circle cx="46.8" cy="31.6" r="1.4" fill="#FF8A66" />
        <circle cx="47.8" cy="33.2" r="1.3" fill="#FF8A66" />

        {/* Cute little legs & coral toes */}
        <path d="M25.5 52.5L24.5 56.5" stroke="#FF4F01" strokeWidth="4.4" strokeLinecap="round" />
        <circle cx="22.8" cy="57.2" r="1.45" fill="#FF8A66" />
        <circle cx="24.6" cy="57.8" r="1.45" fill="#FF8A66" />
        <circle cx="26.5" cy="57.2" r="1.45" fill="#FF8A66" />

        <path d="M38.5 52.5L39.5 56.5" stroke="#FF4F01" strokeWidth="4.4" strokeLinecap="round" />
        <circle cx="37.5" cy="57.2" r="1.45" fill="#FF8A66" />
        <circle cx="39.4" cy="57.8" r="1.45" fill="#FF8A66" />
        <circle cx="41.2" cy="57.2" r="1.45" fill="#FF8A66" />

        {/* Warm cream belly */}
        <ellipse cx="32" cy="47.5" rx="6.6" ry="6.2" fill="#FEF6EC" />

        {/* Big adorable rounded head */}
        <ellipse cx="32" cy="25.5" rx="16.2" ry="13.4" fill={`url(#${bodyGrad})`} />

        {/* Cream head freckles */}
        <circle cx="28.2" cy="15.8" r="1.75" fill="#FEF6EC" />
        <circle cx="36.2" cy="14.6" r="1.25" fill="#FEF6EC" />
        <circle cx="39.2" cy="17.2" r="0.95" fill="#FEF6EC" />

        {/* Rosy coral cheeks */}
        <circle cx="20.4" cy="29.4" r="3.1" fill="#FF9E75" />
        <circle cx="43.6" cy="29.4" r="3.1" fill="#FF9E75" />

        {/* Glossy espresso eyes + bright catchlights */}
        <circle cx="23.8" cy="24.5" r="2.75" fill="#201515" />
        <circle cx="24.7" cy="23.4" r="0.95" fill="#FFFFFF" />

        <circle cx="40.2" cy="24.5" r="2.75" fill="#201515" />
        <circle cx="41.1" cy="23.4" r="0.95" fill="#FFFFFF" />

        {/* Happy warm smile */}
        <path
          d="M27.2 29.8C29 32.1 35 32.1 36.8 29.8"
          stroke="#201515"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
