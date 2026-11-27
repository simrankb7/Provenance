/** Read-only Three.js preview for the museum dashboard portal. */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';
import { MuseumArchitecture } from '../grand-hall/scene/MuseumArchitecture';
import { MuseumDisplaySlot } from '../grand-hall/scene/MuseumArtifacts';
import { FLOOR_SLOTS } from '../../services/gallerySlots';
import './MuseumPortalPreview.css';


function PreviewCamera({ animate }: { animate: boolean }) {
  useFrame(({ camera, clock }) => {
    // A slow floating camera, never rotating the actual building.
    const t = animate ? clock.getElapsedTime() : 0;
    const angle = 0.32 + t * 0.045;
    const radius = 10.8 + 0.18 * Math.sin(t * 0.28);
    camera.position.set(
      Math.sin(angle) * radius,
      4.1 + 0.18 * Math.sin(t * 0.22),
      Math.cos(angle) * radius,
    );
    camera.lookAt(0, 3.5, 0);
  });
  return null;
}

function MiniatureHall({ onReady }: { onReady: () => void }) {
  useEffect(() => { onReady(); }, [onReady]);

  return (
    <>
      {/* The creation card previews a new, empty museum.
          The populated sample gallery is used on the public landing page only. */}
      <MuseumArchitecture theme="celestial" exhibits={[]} />
      {FLOOR_SLOTS.map(slot => (
        <MuseumDisplaySlot
          key={slot.id}
          slot={slot}
        />
      ))}
    </>
  );
}

function canRenderWebGL() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function MuseumPortalPreview() {
  const [webgl] = useState(canRenderWebGL);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);
  const [animate, setAnimate] = useState(() =>
    typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAnimate(!media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return (
    <div className="museum-portal-preview" aria-hidden="true">
      {/* Decorative arched silhouette remains visible while scene assets load. */}
      <div className={`museum-portal-preview-fallback${ready ? ' is-ready' : ''}`}>
        <span>✧</span>
      </div>
      {webgl && (
        <div className={`museum-portal-preview-3d${ready ? ' is-ready' : ''}`}>
          <Canvas
            dpr={[0.75, 1]}
            frameloop={animate ? 'always' : 'demand'}
            camera={{ position: [3.5, 4.1, 10], fov: 67, near: 0.1, far: 100 }}
            gl={{
              alpha: true,
              antialias: false,
              powerPreference: 'low-power',
              toneMapping: ACESFilmicToneMapping,
              outputColorSpace: SRGBColorSpace,
            }}
            shadows={false}
            style={{ pointerEvents: 'none' }}
          >
            <Suspense fallback={null}>
              <MiniatureHall onReady={handleReady} />
            </Suspense>
            <PreviewCamera animate={animate} />
          </Canvas>
        </div>
      )}
      <div className="museum-portal-preview-shine" />
      <div className="museum-portal-preview-label">LIVE GRAND HALL PREVIEW</div>
    </div>
  );
}
