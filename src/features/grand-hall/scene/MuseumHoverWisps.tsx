/** Hover and placement-availability visual effects. */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

import {
  AdditiveBlending,
  CanvasTexture,
  type Sprite,
} from 'three';


interface MuseumHoverWispsProps {
  shape: 'round' | 'rect' | 'painting';
  width: number;
  depth?: number;
  height?: number;
  y?: number;
  z?: number;
  reducedMotion?: boolean;
  variant?: 'default' | 'placement';
}

interface SparkleParticle {
  x: number;
  y: number;
  z: number;
  directionX: number;
  directionZ: number;
  phase: number;
  size: number;
  color: string;
}


// Number of sparkles around each exhibit.
export const SPARKLE_COUNT = 30;

// Seconds for a complete appear-and-fade cycle.
export const SPARKLE_DURATION = 4.5;

// Base size of each sparkle.
export const SPARKLE_SIZE = 0.15;

// Maximum sparkle opacity.
export const SPARKLE_BRIGHTNESS = 0.78;

// Distance sparkles gently rise while fading.
export const SPARKLE_DRIFT = 0.24;

/**
 * Extra sparkle height for floor exhibits. 1.0 = use the supplied exhibit height. 1.35 = extend 35%
 * above that height.
 */
export const FLOOR_SPARKLE_HEIGHT = 1.25;

// Horizontal floating movement.
export const SPARKLE_SWAY = 0.035;

// Perimeter clearance.
const FRAME_MARGIN = 0.085;
const FLOOR_MARGIN = 0.075;

const PLACEMENT_SPARKLE_COLORS = ['#a2f3bd', '#c3ffd6', '#63d99b', '#e3ffed'];

const SPARKLE_COLORS = [
  '#e8d4ff', // Soft lavender
  '#fff0c9', // Champagne
  '#d5ebff', // Icy blue
  '#fff7e8', // Warm ivory
];


/* Stable distribution across renders. Avoids sparkles suddenly jumping when React rerenders. */

function random01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}


function createSparkleTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const canvas = document.createElement('canvas');

  canvas.width = 128;
  canvas.height = 128;

  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return null;
  }

  const center = 64;

  // Soft circular glow
  const gradient = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    57
  );

  gradient.addColorStop(
    0,
    'rgba(255,255,255,1)'
  );

  gradient.addColorStop(
    0.12,
    'rgba(255,243,214,0.9)'
  );

  gradient.addColorStop(
    0.32,
    'rgba(235,211,255,0.35)'
  );

  gradient.addColorStop(
    1,
    'rgba(235,211,255,0)'
  );

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  // Delicate four-pointed star
  ctx.save();

  ctx.translate(center, center);

  ctx.shadowColor = '#fff1d9';
  ctx.shadowBlur = 10;

  ctx.fillStyle = 'rgba(255,255,255,0.9)';

  ctx.beginPath();

  ctx.moveTo(0, -43);
  ctx.quadraticCurveTo(4, -4, 43, 0);

  ctx.quadraticCurveTo(4, 4, 0, 43);
  ctx.quadraticCurveTo(-4, 4, -43, 0);

  ctx.quadraticCurveTo(-4, -4, 0, -43);
  ctx.fill();

  ctx.restore();

  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;

  return texture;
}


function rectanglePosition(
  progress: number,
  width: number,
  depth: number
): [number, number] {
  const w = width / 2 + FLOOR_MARGIN;
  const d = depth / 2 + FLOOR_MARGIN;

  const total = 4 * (w + d);

  let distance = progress * total;

  if (distance < 2 * w) {
    return [-w + distance, d];
  }

  distance -= 2 * w;

  if (distance < 2 * d) {
    return [w, d - distance];
  }

  distance -= 2 * d;

  if (distance < 2 * w) {
    return [w - distance, -d];
  }

  distance -= 2 * w;

  return [-w, -d + distance];
}


function createParticles(
  shape: MuseumHoverWispsProps['shape'],
  width: number,
  depth: number,
  height: number,
  z: number,
  variant: 'default' | 'placement',
): SparkleParticle[] {
  const safeWidth = Math.max(0.1, width);
  const safeDepth = Math.max(0.1, depth);
  const safeHeight = Math.max(0.1, height);

  const particles: SparkleParticle[] = [];

  const count = variant === 'placement' ? 16 : SPARKLE_COUNT;
  const palette = variant === 'placement' ? PLACEMENT_SPARKLE_COLORS : SPARKLE_COLORS;
  for (let i = 0; i < count; i++) {
    const u = random01(i + 1);
    const v = random01(i + 101);
    const phase = i / count;

    const size =
      SPARKLE_SIZE *
      (0.65 + random01(i + 201) * 0.7);

    const color =
      palette[
      i % palette.length
      ];

    let x = 0;
    let localY = 0;
    let localZ = 0;

    let directionX = 0;
    let directionZ = 0;


    if (shape === 'painting') {
      const edge = i % 4;

      const halfWidth =
        safeWidth / 2 + FRAME_MARGIN;

      const top = safeHeight + FRAME_MARGIN;
      const bottom = -FRAME_MARGIN;

      if (edge === 0) {
        x = -halfWidth;
        localY = v * safeHeight;

        directionX = -1;
      } else if (edge === 1) {
        x = halfWidth;
        localY = v * safeHeight;

        directionX = 1;
      } else if (edge === 2) {
        x = (u - 0.5) * safeWidth;
        localY = top;
      } else {
        x = (u - 0.5) * safeWidth;
        localY = bottom;
      }

      localZ = z + 0.02;
    }


    else if (shape === 'round') {
      const angle =
        (i / count) * Math.PI * 2;

      const radius =
        safeWidth / 2 + FLOOR_MARGIN;

      x = Math.sin(angle) * radius;
      localZ = Math.cos(angle) * radius;

      // Distribute sparkles vertically as well.
      localY =
        v * safeHeight * FLOOR_SPARKLE_HEIGHT;

      directionX = Math.sin(angle);
      directionZ = Math.cos(angle);
    }


    else {
      // Most sparkles sit near the vertical corners, with some along the rectangular perimeter.

      if (i % 3 === 0) {
        const corner = i % 4;

        x =
          corner === 0 || corner === 3
            ? -safeWidth / 2 - FLOOR_MARGIN
            : safeWidth / 2 + FLOOR_MARGIN;

        localZ =
          corner < 2
            ? safeDepth / 2 + FLOOR_MARGIN
            : -safeDepth / 2 - FLOOR_MARGIN;
      } else {
        const point = rectanglePosition(
          u,
          safeWidth,
          safeDepth
        );

        x = point[0];
        localZ = point[1];
      }

      localY =
        v * safeHeight * FLOOR_SPARKLE_HEIGHT;

      directionX = Math.sign(x);
      directionZ = Math.sign(localZ);
    }

    particles.push({
      x,
      y: localY,
      z: localZ,

      directionX,
      directionZ,

      phase,
      size,
      color,
    });
  }

  return particles;
}


export function MuseumHoverWisps({
  shape,
  width,
  depth = 1,
  height = 1,
  y = 0,
  z = 0.28,
  reducedMotion = false,
  variant = 'default',
}: MuseumHoverWispsProps) {
  const spriteRefs =
    useRef<(Sprite | null)[]>([]);

  const texture = useMemo(
    () => createSparkleTexture(),
    []
  );

  const particles = useMemo(
    () =>
      createParticles(
        shape,
        width,
        depth,
        height,
        z,
        variant
      ),
    [shape, width, depth, height, z, variant]
  );

  // Clean up shared texture when unmounted.
  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);


  useFrame(({ clock }) => {
    const time = reducedMotion
      ? 0
      : clock.elapsedTime;

    particles.forEach((particle, i) => {
      const sprite = spriteRefs.current[i];

      if (!sprite) {
        return;
      }

      // Each particle appears, shimmers, and fades.
      const progress = (
        time / SPARKLE_DURATION +
        particle.phase
      ) % 1;

      const fade = reducedMotion
        ? 0.3
        : Math.pow(
          Math.sin(Math.PI * progress),
          2
        );

      sprite.material.opacity =
        fade * SPARKLE_BRIGHTNESS;

      // Different rise amounts for paintings and floor exhibits.
      const riseDistance =
        shape === 'painting'
          ? SPARKLE_DRIFT
          : SPARKLE_DRIFT * 1.5;

      const upward = reducedMotion
        ? 0
        : progress * riseDistance;

      // Gentle outward drift.
      const outward = reducedMotion
        ? 0
        : Math.sin(progress * Math.PI) *
        SPARKLE_SWAY;

      // Small independent twinkle.
      const twinkle = reducedMotion
        ? 1
        : 0.85 +
        Math.sin(
          time * 1.5 + i * 1.7
        ) * 0.15;

      const x =
        particle.x +
        particle.directionX * outward;

      const localZ =
        particle.z +
        particle.directionZ * outward;

      sprite.position.set(
        x,
        y + particle.y + upward,
        localZ
      );

      const size = particle.size * twinkle;

      sprite.scale.set(
        size,
        size,
        1
      );
    });
  });

  if (!texture) {
    return null;
  }


  return (
    <group>
      {particles.map((particle, i) => (
        <sprite
          key={i}
          ref={(node) => {
            spriteRefs.current[i] = node;

            if (node) {
              // Effects never intercept clicks.
              node.raycast = () => { };
            }
          }}
          position={[
            particle.x,
            y + particle.y,
            particle.z,
          ]}
          scale={[
            particle.size,
            particle.size,
            1,
          ]}
        >
          <spriteMaterial
            map={texture}
            color={particle.color}
            transparent
            opacity={0}
            blending={AdditiveBlending}
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </group>
  );
}
