/** Presentation-format helpers for museum worlds. */

import type { MuseumWorld } from '../types/world';

/** Earlier builds named the first gallery while leaving the world unnamed. */
export function worldDisplayTitle(world: MuseumWorld): string {
  const original = world.title?.trim();
  const firstGallery = world.rooms?.[0]?.title?.trim();
  if ((!original || original === 'An unnamed world') && firstGallery && firstGallery !== 'The First Gallery') return firstGallery;
  return original || 'An unnamed world';
}
