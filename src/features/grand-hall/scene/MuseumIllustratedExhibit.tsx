/** Image-based exhibits with physical display stands and text-only placeholders. */

import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useSafeArtworkTexture } from './useSafeArtworkTexture';

/**
 * An illustrated discovery is a mounted image in a real 3D exhibition fixture.
 * It is deliberately NOT presented as a reconstructed volumetric sculpture.
 * Built in local exhibit coordinates with its bottom on y=0 for FittedArtifact.
 */
export function MuseumIllustratedExhibit({
  imageUrl,
  placement,
}: {
  imageUrl: string;
  placement: 'case' | 'plinth' | 'feature';
}) {
  const texture = useSafeArtworkTexture(imageUrl);
  const isReady = Boolean(texture?.image);
  const image = texture?.image as { width?: number; height?: number } | undefined;
  const ratio = Math.max(0.05, (image?.width ?? 4) / Math.max(1, image?.height ?? 5));

  const artworkHeight = placement === 'case' ? 1.62 : placement === 'feature' ? 1.9 : 1.75;
  const maxArtworkWidth = placement === 'case' ? 1.50 : placement === 'feature' ? 2.15 : 1.32;
  const fittedHeight = Math.min(artworkHeight, maxArtworkWidth / ratio);
  const artworkWidth = fittedHeight * ratio;
  const panelWidth = artworkWidth + 0.19;
  const panelHeight = fittedHeight + 0.19;
  const panelBottom = placement === 'case' ? 0.18 : 0.34;
  const centerY = panelBottom + panelHeight / 2;
  const standLength = placement === 'case' ? 0.22 : 0.38;

  /**
   * The artwork is a true Three.js texture; it never stretches to a square. The underlying
   * architecture remains 3D and receives ordinary gallery lights.
   */
  return (
    <group>
      {/* Solid rear panel makes the installation believable from every angle. */}
      <mesh position={[0, centerY, -0.025]} castShadow receiveShadow raycast={() => { }}>
        <boxGeometry args={[panelWidth, panelHeight, 0.065]} />
        <meshStandardMaterial color="#28222c" roughness={0.78} metalness={0.12} />
      </mesh>
      {/* Champagne metal inset, deliberately finer than the architectural frame. */}
      <mesh position={[0, centerY, 0.015]} castShadow raycast={() => { }}>
        <boxGeometry args={[panelWidth + 0.018, panelHeight + 0.018, 0.018]} />
        <meshStandardMaterial color="#b99a70" metalness={0.70} roughness={0.31} />
      </mesh>
      {/* Dark archival mat gives art breathing space without masking it. */}
      <mesh position={[0, centerY, 0.030]} raycast={() => { }}>
        <planeGeometry args={[panelWidth - 0.030, panelHeight - 0.030]} />
        <meshStandardMaterial color="#1f1b26" roughness={0.91} />
      </mesh>
      {/* Force a fresh material when the asynchronous texture becomes ready.
          Generated JPEG/PNG artwork is displayed as an opaque image, avoiding
          transparent-object sorting and depth-write artifacts inside cases. */}
      <mesh position={[0, centerY, 0.037]} raycast={() => { }}>
        <planeGeometry args={[artworkWidth, fittedHeight]} />
        {isReady ? (
          <meshBasicMaterial
            key={texture!.uuid}
            map={texture!}
            color="white"
            toneMapped={false}
            transparent={false}
            depthWrite
          />
        ) : (
          <meshBasicMaterial
            key="artwork-loading"
            color="#30263d"
            toneMapped={false}
            transparent={false}
            depthWrite
          />
        )}
      </mesh>
      {/* A real metal stand, not a floating plane. */}
      <mesh position={[0, standLength / 2, -0.065]} castShadow raycast={() => { }}>
        <cylinderGeometry args={[0.026, 0.034, standLength, 12]} />
        <meshStandardMaterial color="#a98b65" metalness={0.72} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.025, -0.05]} castShadow raycast={() => { }}>
        <boxGeometry args={[Math.max(0.38, panelWidth * 0.52), 0.05, placement === 'case' ? 0.25 : 0.38]} />
        <meshStandardMaterial color="#665344" metalness={0.44} roughness={0.46} />
      </mesh>
    </group>
  );
}

/** Restrained honest fallback for exhibits without generated images (no invented object). */
export function MuseumUnillustratedExhibit({ title }: { title: string }) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 740;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#241e2a';
    ctx.fillRect(0, 0, 600, 740);
    ctx.strokeStyle = '#8c7458';
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, 548, 688);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e4cda5';
    ctx.font = '26px Georgia';
    ctx.fillText('AN IMAGINED DISCOVERY', 300, 270);
    ctx.font = '21px Georgia';
    const shortened = title.length > 32 ? title.slice(0, 31) + '…' : title;
    ctx.fillText(shortened, 300, 345, 520);
    ctx.fillStyle = '#ae9bab';
    ctx.font = '20px Arial';
    ctx.fillText('Illustration not yet created', 300, 455);
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    return result;
  }, [title]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <group>
      <mesh position={[0, 1.05, -0.02]} castShadow raycast={() => { }}>
        <boxGeometry args={[1.16, 1.63, .06]} />
        <meshStandardMaterial color="#b99a70" metalness={.68} roughness={.36} />
      </mesh>
      <mesh position={[0, 1.05, .021]} raycast={() => { }}>
        <planeGeometry args={[1.09, 1.55]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, .14, -.07]} raycast={() => { }}>
        <cylinderGeometry args={[.025, .03, .30, 12]} />
        <meshStandardMaterial color="#b99a70" metalness={.72} roughness={.3} />
      </mesh>
      <mesh position={[0, .025, -.06]} raycast={() => { }}>
        <boxGeometry args={[.58, .05, .32]} />
        <meshStandardMaterial color="#423642" roughness={.5} />
      </mesh>
    </group>
  );
}
