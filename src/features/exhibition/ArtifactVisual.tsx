/** Reusable visual presentation for exhibition artifacts. */

import type { Artifact } from '../../types/museum';

export function ArtifactVisual({ artifact, large = false }: { artifact: Artifact; large?: boolean }) {
  return (
    <div className={`artifact-visual ${artifact.tone} ${large ? 'large' : ''}`} aria-label={`Decorative illustration representing ${artifact.title}`} role="img">
      <div className="artifact-halo" />
      <div className="artifact-aura" />
      <div className="artifact-glyph">{artifact.symbol}</div>
      <div className="artifact-plinth" />
      <span className="visual-grain" />
    </div>
  );
}
