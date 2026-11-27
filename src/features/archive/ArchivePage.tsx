/** Archived-world listing, restoration, and permanent deletion actions. */

import { Archive, RotateCcw, Trash2 } from 'lucide-react';
import type { MuseumWorld } from '../../types/world';

interface ArchivePageProps {
  worlds: MuseumWorld[];
  restoreWorld: (world: MuseumWorld) => void;
  permanentlyDelete: (world: MuseumWorld) => Promise<void>;
}

export function ArchivePage({ worlds, restoreWorld, permanentlyDelete }: ArchivePageProps) {
  const archivedWorlds = worlds.filter(world => world.status === 'trashed');

  return (
    <main className="dream-page archive-page-shell">
      <section className="archive-hero">
        <div className="archive-hero-copy">
          <span className="dream-eyebrow">THE ARCHIVE</span>
          <h1>Nothing is ever <em>quite lost.</em></h1>
          <p>
            Restore your discarded worlds or permanently erase them from this
            collection.
          </p>
        </div>
        <div className="archive-hero-mark" aria-hidden="true">
          <span className="archive-portal-outline"><Archive size={33} /></span>
          <span className="archive-collection-count">{archivedWorlds.length.toString().padStart(2, '0')}</span>
          <small>MEMORIES PRESERVED</small>
        </div>
      </section>

      <div className="dream-world-grid archive-world-grid">
        {archivedWorlds.length === 0 ? (
          <div className="dream-empty archive-empty-state">
            <div className="archive-empty-icon" aria-hidden="true">✦</div>
            <strong>Your archive is quiet.</strong>
            <p>There are no discarded worlds waiting to be restored.</p>
          </div>
        ) : (
          archivedWorlds.map(world => (
            <div className="dream-trash-card archive-trash-card" key={world.id}>
              <span className="dream-eyebrow">DISCARDED WORLD</span>
              <h3>{world.title}</h3>
              <p>
                Moved to Trash{' '}
                {world.deletedAt
                  ? new Date(world.deletedAt).toLocaleDateString()
                  : ''}
              </p>
              <div className="archive-trash-actions">
                <button onClick={() => restoreWorld(world)}>
                  <RotateCcw size={15} />
                  Restore
                </button>

                <button
                  className="danger"
                  onClick={() => permanentlyDelete(world)}
                >
                  <Trash2 size={15} />
                  Delete permanently
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
