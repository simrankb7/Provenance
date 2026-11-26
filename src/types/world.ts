/** Persisted museum-world, room, and item types. */

export type ArtStyle = 'watercolor' | 'renaissance' | 'surreal' | 'illustrated' | 'realistic' | 'anime';
export type DisplayMode = '2d' | '3d';
export type WorldStatus = 'draft' | 'private' | 'published' | 'trashed';
export interface MuseumItem {
  id: string;
  title: string;
  description: string;
  story: string;
  symbol: string;
  createdAt: number;
  displayType?: import('../services/displayRules').CreationKind;
  slotId?: string;
  imageUrl?: string;
  scale?: number;
  brightness?: number;
  rotation?: number;
}
export interface MuseumRoom {
  id: string;
  title: string;
  description: string;
  items: MuseumItem[];
  views?: Partial<Record<'left' | 'front' | 'right', string>>;
}
/** Retain relationship records stored by earlier museum versions without rewriting user data. */
export interface ExhibitConnection {
  id: string;
  sourceExhibitId: string;
  targetExhibitId: string;
  description: string;
  createdAt: number;
}
export interface MuseumWorld {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  atmosphere: string;
  style: ArtStyle;
  displayMode: DisplayMode;
  status: WorldStatus;
  rooms: MuseumRoom[];
  connections?: ExhibitConnection[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}
export type InferenceSource = 'DEMO' | 'ON_DEVICE' | 'IN_CLOUD';
export interface AIReply { text: string; source: InferenceSource; elapsedMs?: number; }
