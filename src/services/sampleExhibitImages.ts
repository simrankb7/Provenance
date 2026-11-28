/** Static sample-image paths for public demonstration exhibits. */

/**
 * Pre-generated public landing-page JPG images.
 * These do not invoke Firebase or image generation at runtime.
 * Store the files under public/images/sample-exhibits/.
 */
import { publicAsset } from './publicAsset';

const DIR = 'images/sample-exhibits';

function imagePath(filename: string): string {
  return publicAsset(`${DIR}/${encodeURIComponent(filename)}`);
}

export const SAMPLE_EXHIBIT_IMAGES = {
  instrument: imagePath('The Celestial Instrument.jpg'),
  butterfly: imagePath('The Last Mechanical Butterfly.jpg'),
  garden: imagePath('The Forgotten Celestial Garden.jpg'),
} as const;

/** Three selectable illustrations in the landing-page showcase. */
export const LANDING_SAMPLE_EXHIBITS = [
  {
    imageUrl: SAMPLE_EXHIBIT_IMAGES.instrument,
    alt: 'The Celestial Instrument, a fictional golden celestial artifact.',
  },
  {
    imageUrl: SAMPLE_EXHIBIT_IMAGES.butterfly,
    alt: 'The Last Mechanical Butterfly, a delicate gold and crystal clockwork butterfly.',
  },
  {
    imageUrl: SAMPLE_EXHIBIT_IMAGES.garden,
    alt: 'The Forgotten Celestial Garden, a vertical fantasy Renaissance painting.',
  },
] as const;

export function getLandingSampleExhibit(index: number) {
  const safeIndex = Number.isFinite(index)
    ? Math.max(0, Math.min(LANDING_SAMPLE_EXHIBITS.length - 1, Math.floor(index)))
    : 0;
  return LANDING_SAMPLE_EXHIBITS[safeIndex];
}
