/** Image preview for exhibits in the world-management screens. */

import { ImageOff } from 'lucide-react';
import type { MuseumItem } from '../../types/world';

export function ExhibitArtworkPreview({ item }: { item: MuseumItem }) {
  if (item.imageUrl) {
    return (
      <div className="dream-case-artwork dream-case-artwork-image">
        <img
          src={item.imageUrl}
          alt={`Artwork for ${item.title}`}
          loading="lazy"
        />
        <span className="dream-case-artwork-label">CREATED ARTWORK</span>
      </div>
    );
  }

  return (
    <div className="dream-case-artwork dream-case-artwork-empty">
      <ImageOff size={24} strokeWidth={1.25} aria-hidden="true" />
      <strong>No artwork generated yet</strong>
      <span>
        The exhibit's name and story are saved. Generate an image to
        display the actual creation here.
      </span>
    </div>
  );
}
