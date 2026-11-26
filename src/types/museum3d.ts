/** Three-dimensional scene and exhibit types. */

import type { ExhibitSlotKind } from '../services/gallerySlots';
export type MuseumTheme = 'celestial' | 'rose' | 'nocturne';
export interface SceneExhibit {
  id: string;
  title: string;
  description: string;
  story: string;
  position: [number, number, number];
  slotId?: string;
  slotKind?: ExhibitSlotKind;
  isCentral?: boolean;
  imageUrl?: string;
  scale?: number;
  brightness?: number;
  rotation?: number;
}
export interface MuseumSceneDefinition {
  id: string;
  title: string;
  subtitle: string;
  theme: MuseumTheme;
  exhibits: SceneExhibit[];
}
