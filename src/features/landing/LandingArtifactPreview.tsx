/** Interactive sample-artifact preview for visitors. */

import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, useTexture } from '@react-three/drei';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';
import { getLandingSampleExhibit } from '../../services/sampleExhibitImages';

interface LandingArtifactPreviewProps {
  exhibitIndex: number;
}

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2') || test.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * A framed illustration has physical depth for orbit and zoom interactions. The artwork itself remains a 2D image.
 */
function FramedSampleImage({ url }: { url: string }) {
  const texture = useTexture(url);
  texture.colorSpace = SRGBColorSpace;

  const image = texture.image as { width?: number; height?: number } | undefined;
  const aspect = Math.max(0.1, (image?.width ?? 4) / Math.max(1, image?.height ?? 5));
  const height = Math.min(2.9, 2.25 / aspect);
  const width = height * aspect;

  return (
    <group rotation={[0, -0.10, 0]}>
      {/* Physical depth makes rotation legible without inventing a sculpture. */}
      <mesh position={[0, 0, -0.036]} castShadow>
        <boxGeometry args={[width + 0.16, height + 0.16, 0.07]} />
        <meshStandardMaterial color="#b99a70" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.007]}>
        <planeGeometry args={[width + 0.08, height + 0.08]} />
        <meshBasicMaterial color="#241b2c" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} color="#ffffff" toneMapped={false} />
      </mesh>
    </group>
  );
}

export function LandingArtifactPreview({ exhibitIndex }: LandingArtifactPreviewProps) {
  const [webgl] = useState(supportsWebGL);
  const exhibit = getLandingSampleExhibit(exhibitIndex);

  return (
    <div
      className="landing-object-viewport"
      role="group"
      aria-label={`Interactive preview of ${exhibit.alt} Drag to rotate the illustrated exhibit and scroll to zoom.`}
    >
      {webgl ? (
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.1, 5.9], fov: 38, near: 0.1, far: 60 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'low-power',
            toneMapping: ACESFilmicToneMapping,
            outputColorSpace: SRGBColorSpace,
          }}
          style={{ touchAction: 'none' }}
        >
          <ambientLight intensity={1.65} />
          <directionalLight position={[3, 4, 5]} intensity={2.2} color="#ffe3b6" />
          <Suspense fallback={null}>
            <FramedSampleImage key={exhibit.imageUrl} url={exhibit.imageUrl} />
          </Suspense>
          <OrbitControls
            key={exhibit.imageUrl}
            makeDefault
            enablePan={false}
            enableRotate
            enableZoom
            enableDamping
            dampingFactor={0.07}
            minDistance={3.2}
            maxDistance={9}
            minPolarAngle={0.4}
            maxPolarAngle={Math.PI - 0.4}
            target={[0, 0, 0]}
          />
        </Canvas>
      ) : (
        <img
          src={exhibit.imageUrl}
          alt={exhibit.alt}
          style={{ width: '84%', height: '84%', objectFit: 'contain', margin: '8%' }}
        />
      )}
      <div className="landing-object-controls" aria-hidden="true">
        <span className="landing-object-orbit">⟲</span>
        DRAG TO ROTATE <span>·</span> SCROLL TO ZOOM
      </div>
    </div>
  );
}
