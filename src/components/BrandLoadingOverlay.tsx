/** Branded loading overlay for authentication and museum transitions. */

import type { CSSProperties } from 'react';
import { publicAsset } from '../services/publicAsset';

/**
 * The same Provenance identity is used for the full opening and short in-app transitions.
 */
type BrandLoadingOverlayProps = {
  variant?: 'intro' | 'brief';
  revealing?: boolean;
  onSkip?: () => void;
  label?: string;
};

const SAND_GRAINS = Array.from({ length: 54 }, (_, i) => ({
  '--grain-y': `${(i * 47) % 100}%`,
  '--grain-delay': `${(i % 11) * 0.045}s`,
  '--grain-size': `${1 + (i % 4)}px`,
  '--grain-drift': `${((i * 19) % 130) - 65}px`,
} as CSSProperties));

export function BrandLoadingOverlay({
  variant = 'brief',
  revealing = false,
  onSkip,
  label = 'Opening Provenance',
}: BrandLoadingOverlayProps) {
  return (
    <div
      className={`museum-full-entrance${variant === 'brief'
        ? ' museum-full-entrance-brief'
        : ''
        }${revealing
          ? ' museum-full-entrance-revealing'
          : ''
        }`}
      role="status"
      aria-label={label}
      aria-busy={!revealing}
    >
      <div
        className="museum-splash-halo"
        aria-hidden="true"
      />

      <div className="museum-splash-logo-wrap">
        <img
          className="museum-splash-logo"
          src={publicAsset('/images/logo.png')}
          alt="Provenance"
          decoding="async"
          fetchPriority="high"
        />

        <span
          className="museum-splash-logo-glint"
          aria-hidden="true"
        >
          ✦
        </span>
      </div>

      <div
        className="museum-sand-transition"
        aria-hidden="true"
      >
        <div className="museum-sand-veil" />
        <div className="museum-sand-front" />

        {SAND_GRAINS.map((style, index) => (
          <i
            key={index}
            className="museum-sand-grain"
            style={style}
          />
        ))}
      </div>

      {variant === 'intro' && onSkip && (
        <button
          type="button"
          className="museum-entrance-skip"
          onClick={onSkip}
        >
          Skip
        </button>
      )}
    </div>
  );
}
