/** World defaults and local demo persistence. */

import type { MuseumWorld } from '../types/world';
import { SAMPLE_EXHIBIT_IMAGES } from './sampleExhibitImages';

const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === 'true';
const KEY = PUBLIC_DEMO ? 'provenance-public-demo-worlds-v1' : 'impossible-museum-worlds-v2';

function sampleWorld(): MuseumWorld {
  const now = Date.now();
  return {
    id: 'provenance-sample-museum', ownerId: demoUserId,
    title: 'The Reverie',
    description: 'A collection of imagined histories, celestial instruments, and forgotten wonders.',
    atmosphere: 'A Renaissance grand hall under a celestial sky',
    style: 'renaissance', displayMode: '2d', status: 'private',
    createdAt: now, updatedAt: now,
    rooms: [{
      id: 'sample-first-gallery', title: 'Gallery of Wonder',
      description: 'Three inventions from histories that never existed.',
      items: [
        { id: 'sample-instrument', title: 'The Celestial Instrument',
          description: 'A gilded device said to chart constellations that never appeared in our sky.',
          story: 'In an imagined observatory beyond the edge of old maps, this instrument was used to record stars that appeared only in dreams.',
          symbol: '✧', displayType: 'artifact', slotId: 'case-west-1', imageUrl: SAMPLE_EXHIBIT_IMAGES.instrument, createdAt: now, scale: 0.8 },
        { id: 'sample-butterfly', title: 'The Last Mechanical Butterfly',
          description: 'A delicate clockwork butterfly made from gold and translucent crystal.',
          story: 'Legend says an unnamed inventor built this butterfly to preserve the final spring of a vanished kingdom.',
          symbol: '✧', displayType: 'artifact', slotId: 'case-east-1', imageUrl: SAMPLE_EXHIBIT_IMAGES.butterfly, createdAt: now, scale: 0.8 },
        { id: 'sample-garden', title: 'The Forgotten Celestial Garden',
          description: 'A painting of a garden that blooms only beneath unfamiliar constellations.',
          story: 'No cartographer could find this garden. Its flowers were said to open whenever someone remembered a place they had never visited.',
          symbol: '▧', displayType: 'painting', slotId: 'wall-4', imageUrl: SAMPLE_EXHIBIT_IMAGES.garden, createdAt: now }
      ]
    }]
  };
}

export function loadLocalWorlds(): MuseumWorld[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(data) && data.length ? data as MuseumWorld[] : PUBLIC_DEMO ? [sampleWorld()] : []; }
  catch { return PUBLIC_DEMO ? [sampleWorld()] : []; }
}
export function saveLocalWorlds(worlds: MuseumWorld[]): void { localStorage.setItem(KEY, JSON.stringify(worlds)); }
export function newWorld(ownerId: string): MuseumWorld {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), ownerId, title: 'An unnamed world', description: '', atmosphere: 'A quiet place awaiting imagination', style: 'surreal', displayMode: '2d', status: 'draft', createdAt: now, updatedAt: now,
    rooms: [{ id: crypto.randomUUID(), title: 'The First Gallery', description: 'The first room in a world that has yet to be discovered.', items: [] }]
  };
}
export const demoUserId = 'local-demo-visitor';
