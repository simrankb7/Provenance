/** Geometry helpers shared by exhibit display components. */

import type { ExhibitSlotKind } from './gallerySlots';
import type { SceneExhibit } from '../types/museum3d';

export interface DisplayDimensions { width: number; depth: number; height: number; baseY: number; plinthWidth: number; plinthDepth: number; plinthHeight: number }

/** Case dimensions stay inside the existing architectural slot. The case is not newly spawned. */
export function displayDimensions(kind: ExhibitSlotKind, exhibit?: SceneExhibit, bounds?: readonly [number, number, number]): DisplayDimensions | null {
  const defaults: Partial<Record<ExhibitSlotKind, DisplayDimensions>> = {
    /**
     * The artwork sits inside a tall, brass-framed vitrine. The art mount itself is fitted
     * independently; the glass never scales to the artwork.
     */
    'large-case': { width: 2.26, depth: 1.42, height: 2.02, baseY: .82, plinthWidth: 2.32, plinthDepth: 1.48, plinthHeight: .76 },
    'medium-case': { width: 1.88, depth: 1.26, height: 1.90, baseY: .80, plinthWidth: 1.94, plinthDepth: 1.32, plinthHeight: .74 },
    'small-case': { width: 1.55, depth: 1.12, height: 1.72, baseY: .78, plinthWidth: 1.61, plinthDepth: 1.18, plinthHeight: .72 },
  };
  // The inventory stays architecturally consistent regardless of artwork size.
  void exhibit; void bounds;
  return defaults[kind] ? { ...defaults[kind]! } : null;
}
