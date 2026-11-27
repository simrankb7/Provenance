/** Public-facing exhibition preview page. */

import { ArrowLeft, ArrowRight, DoorOpen } from 'lucide-react';
import { artifacts } from '../../data/artifacts';
import { ArtifactVisual } from './ArtifactVisual';
import type { Page } from '../../types/page';

interface ExhibitionPageProps { go: (next: Page) => void; start: () => void; }

export function ExhibitionPage({ go, start }: ExhibitionPageProps) {
  return (
    <main className="dream-page">
      <button
        className="dream-back"
        onClick={() => go('landing')}
      >
        <ArrowLeft size={16} />
        The beginning
      </button>

      <div className="dream-page-head">
        <span className="dream-eyebrow">
          SAMPLE EXHIBITION · COLLECTION 001
        </span>

        <h1>
          The Aurelian <em>Empire</em>
        </h1>

        <p>
          Three objects from a civilization that believed
          memories could be caught in glass.
        </p>
      </div>

      <div className="explore-entry-banner">
        <div><span className="dream-eyebrow">AN EXPERIENTIAL EXHIBITION</span><h2>Step inside the Aurelian galleries.</h2><p>Look left and right, move from room to room, and inspect the imagined objects up close.</p></div>
        <button type="button" className="dream-primary" onClick={() => go('explore')}><DoorOpen size={18} /> Enter the gallery <ArrowRight size={16} /></button>
      </div>
      <div className="dream-artifacts">
        {artifacts.map(artifact => (
          <article
            key={artifact.id}
            className="dream-artifact"
          >
            <ArtifactVisual artifact={artifact} />

            <span className="dream-eyebrow">
              {artifact.era}
            </span>

            <h3>{artifact.title}</h3>
            <p>{artifact.description}</p>

            <details>
              <summary>
                Read its forgotten history
              </summary>

              <p>{artifact.story}</p>
            </details>
          </article>
        ))}
      </div>

      <div className="dream-invitation compact">
        <h2>Your collection could be next.</h2>

        <button
          className="dream-primary"
          onClick={start}
        >
          Enter the museum
          <ArrowRight size={16} />
        </button>
      </div>
    </main>
  );
}
