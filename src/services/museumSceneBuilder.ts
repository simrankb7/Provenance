/** Conversion of saved worlds and sample exhibits into renderable scenes. */

import type { MuseumWorld, MuseumRoom, MuseumItem } from '../types/world';
import type {
  MuseumSceneDefinition,
  MuseumTheme,
  SceneExhibit,
} from '../types/museum3d';
import { slotById, type GallerySlot } from './gallerySlots';
import { resolveRoomSlots } from './displayRules';
import { SAMPLE_EXHIBIT_IMAGES } from './sampleExhibitImages';

function makeExhibit(
  item: MuseumItem,
  slot: GallerySlot
): SceneExhibit {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    story: item.story,
    position: [...slot.position],
    slotId: slot.id,
    slotKind: slot.kind,
    isCentral: false,
    imageUrl: item.imageUrl,
    scale: item.scale,
    brightness: item.brightness,
    rotation: item.rotation,
  };
}

/**
 * Public landing-page Grand Hall only: three distinct example artworks.
 * These are not saved to users' museums or Firestore.
 */
const samplePlacements: ReadonlyArray<{
  id: string;
  slotId: string;
  title: string;
  imageUrl: string;
  description: string;
  scale: number;
}> = [
    {
      id: 'celestial-instrument',
      slotId: 'center',
      title: 'The Celestial Instrument',
      imageUrl: SAMPLE_EXHIBIT_IMAGES.instrument,
      description: 'An imagined instrument for charting impossible skies.',
      scale: 0.75,
    },
    {
      id: 'mechanical-butterfly',
      slotId: 'case-east-1',
      title: 'The Last Mechanical Butterfly',
      imageUrl: SAMPLE_EXHIBIT_IMAGES.butterfly,
      description:
        'A delicate Renaissance clockwork butterfly whose crystalline wings preserve the final light of a vanished kingdom.',
      scale: 0.68,
    },
    {
      id: 'celestial-garden',
      slotId: 'wall-13',
      title: 'The Forgotten Celestial Garden',
      imageUrl: SAMPLE_EXHIBIT_IMAGES.garden,
      description: 'A Renaissance-inspired painting of an impossible celestial garden.',
      scale: 1,
    },
  ];

export const SAMPLE_MUSEUM_3D: MuseumSceneDefinition = {
  id: 'sample-grand-hall',
  title: 'The Grand Hall',
  subtitle: 'Three imagined discoveries under a celestial dome.',
  theme: 'celestial',
  exhibits: samplePlacements.map(
    ({ id, slotId, title, imageUrl, description, scale }): SceneExhibit => {
      const slot = slotById(slotId);
      if (!slot) throw new Error(`Missing sample gallery slot: ${slotId}`);
      return {
        id: `sample-${id}`,
        title,
        description,
        story: 'A fictional example of what visitors could create in Provenance.',
        position: [...slot.position],
        slotId: slot.id,
        slotKind: slot.kind,
        isCentral: false,
        imageUrl,
        scale,
        brightness: 1,
      };
    }
  ),
};

export function buildRoomScene(
  room: MuseumRoom,
  world: MuseumWorld
): MuseumSceneDefinition {
  const theme: MuseumTheme =
    world.style === 'watercolor'
      ? 'rose'
      : world.style === 'surreal'
        ? 'nocturne'
        : 'celestial';

  const resolved = resolveRoomSlots(room);
  const exhibits: SceneExhibit[] = [];
  room.items.forEach(item => {
    const slotId = resolved.get(item.id);
    const slot = slotById(slotId);
    if (slot) exhibits.push(makeExhibit(item, slot));
  });

  return {
    id: room.id,
    title: room.title || 'An Unnamed Gallery',
    subtitle:
      room.description || world.atmosphere || 'A room full of possibilities.',
    theme,
    exhibits,
  };
}
