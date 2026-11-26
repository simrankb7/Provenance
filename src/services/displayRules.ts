/** Compatibility rules for artifact types and display slots. */

import { GALLERY_SLOTS, type ExhibitSlotKind } from './gallerySlots';
import type { MuseumItem, MuseumRoom } from '../types/world';

/** Existing bust and statue records share the modern illustrated-artifact display rules. */
export type CreationKind = 'artifact' | 'painting' | 'bust' | 'statue';
export type NewCreationKind = 'artifact' | 'painting';

export const DISPLAY_KIND_LABELS: Record<ExhibitSlotKind, string> = {
  central: 'Grand circular glass case',
  'large-case': 'Large archival display case',
  'medium-case': 'Archival display case',
  'small-case': 'Compact archival display case',
  'open-bust': 'West circular glass case',
  'open-statue': 'East circular glass case',
  wall: 'Gilded painting frame',
};

export function creationKind(item: MuseumItem): NewCreationKind {
  // The presence of an illustration doesn't turn an artifact into a painting.
  if (item.displayType === 'painting' || item.slotId?.startsWith('wall-')) return 'painting';
  return 'artifact';
}

export function isCompatible(kind: CreationKind, slot: ExhibitSlotKind): boolean {
  if (kind === 'painting') return slot === 'wall';
  // Artifact illustrations may occupy either rectangular or round vitrines.
  return slot === 'large-case' || slot === 'medium-case' || slot === 'small-case' ||
    slot === 'central' || slot === 'open-bust' || slot === 'open-statue';
}

/** Assign compatible display slots without mutating saved records; preserve valid saved placements. */
export function resolveRoomSlots(room: MuseumRoom): Map<string, string> {
  const used = new Set<string>();
  const resolved = new Map<string, string>();
  for (const item of room.items) {
    const kind = creationKind(item);
    const saved = GALLERY_SLOTS.find(s => s.id === item.slotId);
    const slot = (saved && !used.has(saved.id) && isCompatible(kind, saved.kind) ? saved : undefined)
      ?? GALLERY_SLOTS.find(s => !used.has(s.id) && isCompatible(kind, s.kind));
    if (!slot) continue; // Overflow stays safely in the collection page.
    used.add(slot.id);
    resolved.set(item.id, slot.id);
  }
  return resolved;
}

export function displayOptions(room: MuseumRoom, kind: CreationKind, exceptId?: string) {
  const occupied = new Set([...resolveRoomSlots(room)].filter(([id]) => id !== exceptId).map(([, slot]) => slot));
  return GALLERY_SLOTS.filter(s => isCompatible(kind, s.kind)).map(slot => ({
    ...slot, available: !occupied.has(slot.id), compatible: true,
    label: DISPLAY_KIND_LABELS[slot.kind],
  }));
}

export function firstAvailableDisplay(room: MuseumRoom, kind: CreationKind): string | null {
  return displayOptions(room, kind).find(slot => slot.available)?.id ?? null;
}
