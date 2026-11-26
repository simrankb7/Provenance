/** Canonical Grand Hall placement slot definitions. */

/** Immutable architectural inventory. Content occupies a slot; it never creates furniture. */
export type ExhibitSlotKind = 'central' | 'large-case' | 'medium-case' | 'small-case' | 'open-bust' | 'open-statue' | 'wall';
export interface GallerySlot {
  id: string;
  kind: ExhibitSlotKind;
  position: [number, number, number];
  /** Wall bay index in the 24-bay rotunda. */
  bayIndex?: number;
}
const R = 15.2;
const wallPosition = (i: number): [number, number, number] => {
  const a = ((i + 0.5) * Math.PI * 2) / 24;
  return [Math.sin(a) * (R - 0.1), 0, Math.cos(a) * (R - 0.1)];
};
/**
 * Fixed display inventory: six rectangular cases and three round vitrines. Slot IDs remain stable
 * for persisted worlds.
 */
export const PAINTING_BAYS = [1, 4, 7, 10, 13, 16, 19, 22] as const;
export const GALLERY_SLOTS: readonly GallerySlot[] = [
  { id: 'center', kind: 'central', position: [0, 0, 0] },
  { id: 'case-west-1', kind: 'large-case', position: [-7.3, 0, -3.8] },
  { id: 'case-east-1', kind: 'large-case', position: [7.3, 0, -3.8] },
  { id: 'case-west-2', kind: 'medium-case', position: [-7.5, 0, 3.1] },
  { id: 'case-east-2', kind: 'medium-case', position: [7.5, 0, 3.1] },
  { id: 'case-west-3', kind: 'small-case', position: [-4.3, 0, 7] },
  { id: 'case-east-3', kind: 'small-case', position: [4.3, 0, 7] },
  { id: 'plinth-west', kind: 'open-bust', position: [-4.8, 0, -8.8] },
  { id: 'plinth-east', kind: 'open-statue', position: [4.8, 0, -8.8] },
  ...PAINTING_BAYS.map((bayIndex): GallerySlot => ({
    id: `wall-${bayIndex}`, kind: 'wall', bayIndex, position: wallPosition(bayIndex)
  })),
];
export const FLOOR_SLOTS = GALLERY_SLOTS.filter(s => s.kind !== 'wall');
export const WALL_SLOTS = GALLERY_SLOTS.filter(s => s.kind === 'wall');
export function slotById(id?: string) { return GALLERY_SLOTS.find(s => s.id === id); }
export function availableSlots(occupied: readonly string[]) { return GALLERY_SLOTS.filter(s => !occupied.includes(s.id)); }
