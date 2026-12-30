import type { AvatarConfig } from '@raja-rani/shared';

interface AvatarFacePortraitProps {
  avatar: AvatarConfig;
  size?: number;
  className?: string;
}

/**
 * Crisp 2D vector portrait mirroring the player's 3D character customization
 * (skin tone, gender, hair style/color, outfit, and accessories) without
 * spawning an extra WebGL context.
 */
export function AvatarFacePortrait({
  avatar,
  size = 48,
  className = '',
}: AvatarFacePortraitProps) {
  const isFemale = avatar.gender === 'female';
  const skin = avatar.skinTone || '#C68642';
  const hair = avatar.hairColor || '#1C1917';
  const shirt = avatar.shirtColor || '#2563EB';
  const style = avatar.hairStyle;
  const acc = avatar.accessory;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      className={`shrink-0 rounded-full border-2 border-amber-300/60 shadow-inner ${className}`}
      aria-label={`${avatar.displayName} portrait`}
    >
      <defs>
        <radialGradient id={`bg-${avatar.shirtColor.replace('#', '')}`} cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#4c2c18" />
          <stop offset="100%" stopColor="#1e1109" />
        </radialGradient>
      </defs>

      {/* Warm portrait background */}
      <rect width="80" height="80" rx="40" fill={`url(#bg-${avatar.shirtColor.replace('#', '')})`} />

      {/* Back Hair Layers */}
      {style === 'long' && (
        <path
          d="M17 38 C16 20, 64 20, 63 38 L67 74 L13 74 Z"
          fill={hair}
        />
      )}
      {style === 'bob' && (
        <path
          d="M17 38 C16 18, 64 18, 63 38 L63 58 C63 62, 54 62, 52 57 L28 57 C26 62, 17 62, 17 58 Z"
          fill={hair}
        />
      )}
      {style === 'bun' && <circle cx="40" cy="15" r="10" fill={hair} />}
      {style === 'ponytail' && (
        <ellipse cx="59" cy="40" rx="7" ry="15" transform="rotate(-16 59 40)" fill={hair} />
      )}
      {style === 'braid' && (
        <g>
          <circle cx="56" cy="48" r="6" fill={hair} />
          <circle cx="58" cy="57" r="5.5" fill={hair} />
          <circle cx="59" cy="65" r="4.8" fill={hair} />
          <polygon points="59,68 54,76 64,76" fill="#f59e0b" />
        </g>
      )}
      {acc === 'flowers' && (
        <g fill="#fffbeb">
          <circle cx="29" cy="21" r="4" />
          <circle cx="35" cy="18.5" r="4.2" />
          <circle cx="41" cy="18" r="4.2" />
          <circle cx="47" cy="18.8" r="4.2" />
          <circle cx="52" cy="21.5" r="4" />
        </g>
      )}

      {/* Shoulders & Shirt */}
      <path d="M13 80 C15 62, 65 62, 67 80 Z" fill={shirt} />
      <path
        d="M32 63 Q40 70 48 63"
        fill="none"
        stroke={isFemale ? '#fbbf24' : '#fef3c7'}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {isFemale && (
        <g fill="#fbbf24">
          <circle cx="33" cy="66.5" r="1.4" />
          <circle cx="36.5" cy="68.5" r="1.4" />
          <circle cx="40" cy="69.4" r="1.6" />
          <circle cx="43.5" cy="68.5" r="1.4" />
          <circle cx="47" cy="66.5" r="1.4" />
        </g>
      )}

      {/* Neck */}
      <rect x="34" y="53" width="12" height="12" rx="5" fill={skin} />

      {/* Ears */}
      <ellipse cx="21.5" cy="42" rx="4" ry="5.5" fill={skin} />
      <ellipse cx="58.5" cy="42" rx="4" ry="5.5" fill={skin} />

      {/* Gold Jhumka Earrings */}
      {acc === 'bindi_earrings' && (
        <g fill="#fbbf24">
          <circle cx="20.5" cy="47.5" r="2.1" />
          <polygon points="20.5,48.5 16.5,56 24.5,56" />
          <circle cx="59.5" cy="47.5" r="2.1" />
          <polygon points="59.5,48.5 55.5,56 63.5,56" />
        </g>
      )}

      {/* Smooth Head */}
      <ellipse cx="40" cy="40" rx="18" ry="19.5" fill={skin} />

      {/* Rosy Cheeks */}
      <ellipse cx="28.5" cy="45.5" rx="4.2" ry="2.4" fill="#fb7185" opacity={isFemale ? 0.48 : 0.22} />
      <ellipse cx="51.5" cy="45.5" rx="4.2" ry="2.4" fill="#fb7185" opacity={isFemale ? 0.48 : 0.22} />

      {/* Eyes */}
      <ellipse cx="32.5" cy="40" rx="3.7" ry="4" fill="#f8fafc" />
      <ellipse cx="47.5" cy="40" rx="3.7" ry="4" fill="#f8fafc" />
      <circle cx="32.5" cy="40.2" r="2.3" fill="#18181b" />
      <circle cx="47.5" cy="40.2" r="2.3" fill="#18181b" />
      <circle cx="33.5" cy="39" r="0.9" fill="#ffffff" />
      <circle cx="48.5" cy="39" r="0.9" fill="#ffffff" />

      {/* Female Eyelashes */}
      {isFemale && (
        <g stroke="#18181b" strokeWidth="1.4" strokeLinecap="round">
          <line x1="28.8" y1="37.2" x2="26.8" y2="35.6" />
          <line x1="51.2" y1="37.2" x2="53.2" y2="35.6" />
        </g>
      )}

      {/* Eyebrows */}
      <path d="M28 33.8 Q32.5 31.8 37 33.5" fill="none" stroke={hair} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M43 33.5 Q47.5 31.8 52 33.8" fill="none" stroke={hair} strokeWidth="2.1" strokeLinecap="round" />

      {/* Bindi */}
      {(acc === 'bindi_earrings' || (acc === 'flowers' && isFemale)) && (
        <circle cx="40" cy="31.5" r="2" fill={acc === 'flowers' ? '#e11d48' : '#dc2626'} />
      )}

      {/* Cute Nose */}
      <ellipse cx="40" cy="44.2" rx="1.9" ry="1.5" fill="#000000" opacity="0.12" />

      {/* Smile */}
      <path
        d="M34 49.5 Q40 54.5 46 49.5"
        fill="none"
        stroke="#7f1d1d"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Mustache */}
      {acc === 'mustache' && (
        <g fill={hair}>
          <path d="M40 47.2 Q34 46.5 31 49.8 Q35 50.5 40 48.8 Z" />
          <path d="M40 47.2 Q46 46.5 49 49.8 Q45 50.5 40 48.8 Z" />
        </g>
      )}

      {/* Glasses / Sunglasses */}
      {(acc === 'glasses' || acc === 'sunglasses') && (
        <g>
          <circle
            cx="32.5"
            cy="40"
            r="6.2"
            fill={acc === 'sunglasses' ? '#0f172a' : '#e0f2fe'}
            fillOpacity={acc === 'sunglasses' ? 0.92 : 0.3}
            stroke={acc === 'sunglasses' ? '#0f172a' : '#d97706'}
            strokeWidth="1.9"
          />
          <circle
            cx="47.5"
            cy="40"
            r="6.2"
            fill={acc === 'sunglasses' ? '#0f172a' : '#e0f2fe'}
            fillOpacity={acc === 'sunglasses' ? 0.92 : 0.3}
            stroke={acc === 'sunglasses' ? '#0f172a' : '#d97706'}
            strokeWidth="1.9"
          />
          <line
            x1="38.7"
            y1="40"
            x2="41.3"
            y2="40"
            stroke={acc === 'sunglasses' ? '#0f172a' : '#d97706'}
            strokeWidth="1.9"
          />
        </g>
      )}

      {/* Front Hair Layers */}
      {style !== 'bald' && (
        <>
          <path d="M21.5 36 C21 19, 59 19, 58.5 36 C54 25, 45 24, 40 27 C34 24, 25 25, 21.5 36 Z" fill={hair} />
          {style === 'spiky' && (
            <g fill={hair}>
              <polygon points="28,23 32,9 37,21" />
              <polygon points="36,21 40,6 45,21" />
              <polygon points="44,21 49,9 53,23" />
            </g>
          )}
          {style === 'curly' && (
            <g fill={hair}>
              <circle cx="26" cy="24" r="6.5" />
              <circle cx="35" cy="19" r="7" />
              <circle cx="45" cy="19" r="7" />
              <circle cx="54" cy="24" r="6.5" />
            </g>
          )}
        </>
      )}

      {/* Cap / Crown */}
      {acc === 'cap' && (
        <g>
          <path d="M20 29 C20 14, 60 14, 60 29 Z" fill="#1d4ed8" />
          <ellipse cx="40" cy="29.5" rx="22" ry="4" fill="#1e3a8a" />
        </g>
      )}
      {acc === 'crown_hat' && (
        <g>
          <polygon points="26,24 27,10 34,17 40,7 46,17 53,10 54,24" fill="#f59e0b" stroke="#fde68a" strokeWidth="1" />
          <rect x="26" y="21" width="28" height="4.5" rx="1.5" fill="#d97706" />
        </g>
      )}
    </svg>
  );
}
