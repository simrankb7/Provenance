/** Procedural and reusable surfaces for the Grand Hall. */

import { useMemo } from 'react';
import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

import type { MuseumPalette } from './MuseumVisualTheme';


function finishTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
) {
  const texture = new CanvasTexture(canvas);

  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;

  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return texture;
}


function marbleTexture(
  base: string,
  lines: string,
  tiles: number
) {
  const canvas = document.createElement('canvas');

  canvas.width = 512;
  canvas.height = 512;

  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 22; i++) {
    ctx.beginPath();

    ctx.lineWidth = i % 4 === 0 ? 1.5 : 0.7;
    ctx.strokeStyle = lines;

    const offset = (i * 73) % 580 - 34;

    for (let x = -20; x <= 540; x += 7) {
      const y =
        offset +
        x * 0.24 +
        Math.sin((x + i * 17) * 0.021) *
        (6 + (i % 8));

      if (x === -20) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.stroke();
  }

  return finishTexture(canvas, tiles, tiles);
}


function skyBaseTexture(
  top: string,
  bottom: string
) {
  const canvas = document.createElement('canvas');

  canvas.width = 2048;
  canvas.height = 1024;

  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  // Deep midnight blue toward the upper sky, fading into lavender and warm light below.
  const gradient = ctx.createLinearGradient(
    0,
    0,
    0,
    1024
  );

  gradient.addColorStop(0, '#08153f');
  gradient.addColorStop(0.18, '#16326d');
  gradient.addColorStop(0.45, top);
  gradient.addColorStop(0.7, bottom);
  gradient.addColorStop(1, '#ffd7cb');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2048, 1024);

  // Soft golden horizon illumination.
  const horizonGlow = ctx.createRadialGradient(
    1024,
    850,
    20,
    1024,
    850,
    700
  );

  horizonGlow.addColorStop(
    0,
    'rgba(255,240,210,0.58)'
  );

  horizonGlow.addColorStop(
    0.35,
    'rgba(255,220,195,0.18)'
  );

  horizonGlow.addColorStop(
    1,
    'rgba(255,220,195,0)'
  );

  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, 2048, 1024);

  // High atmospheric blue glow.
  const highGlow = ctx.createRadialGradient(
    1024,
    210,
    0,
    1024,
    210,
    640
  );

  highGlow.addColorStop(
    0,
    'rgba(121,180,255,0.25)'
  );

  highGlow.addColorStop(
    1,
    'rgba(121,180,255,0)'
  );

  ctx.fillStyle = highGlow;
  ctx.fillRect(0, 0, 2048, 1024);

  // Crescent moon.
  ctx.save();
  ctx.translate(1215, 110);
  ctx.rotate(-0.15);

  ctx.fillStyle = 'rgba(219,240,255,0.95)';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(8, -3, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';

  return finishTexture(canvas);
}


function starTexture() {
  const canvas = document.createElement('canvas');

  canvas.width = 2048;
  canvas.height = 1024;

  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  ctx.clearRect(0, 0, 2048, 1024);

  // Numerous small stars.
  for (let i = 0; i < 780; i++) {
    const x = (i * 683.77) % 2048;
    const y = (i * 367.91) % 930;

    const radius =
      i % 23 === 0
        ? 2.1
        : i % 9 === 0
          ? 1.2
          : 0.45;

    const alpha = 0.32 + (i % 5) * 0.1;

    ctx.fillStyle = `rgba(255,245,250,${alpha})`;

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Larger sparkling stars.
    if (i % 19 === 0) {
      ctx.strokeStyle =
        `rgba(240,245,255,${alpha * 0.65})`;

      ctx.lineWidth = 0.7;

      ctx.beginPath();

      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);

      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);

      ctx.stroke();
    }
  }

  // Faint shooting-star streaks.
  const streaks = [
    [164, 142, 230, 110],
    [1640, 150, 1720, 124],
    [1320, 320, 1380, 294],
  ] as const;

  for (const [x1, y1, x2, y2] of streaks) {
    const gradient = ctx.createLinearGradient(
      x1,
      y1,
      x2,
      y2
    );

    gradient.addColorStop(
      0,
      'rgba(255,255,255,0)'
    );

    gradient.addColorStop(
      0.5,
      'rgba(255,240,245,0.65)'
    );

    gradient.addColorStop(
      1,
      'rgba(255,255,255,0)'
    );

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  return finishTexture(canvas);
}


function paintCloudCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  alpha = 1
) {
  // Small overlapping cloud shapes.
  const puffs = [
    [-1.15, 0.28, 0.62],
    [-0.8, 0.02, 0.72],
    [-0.42, -0.22, 0.92],
    [-0.06, -0.38, 1.05],
    [0.32, -0.18, 0.96],
    [0.70, 0.08, 0.78],
    [1.02, 0.25, 0.58],
    [-0.18, 0.22, 1.1],
    [0.16, 0.42, 0.84],
  ] as const;

  for (const [dx, dy, size] of puffs) {
    const x = cx + dx * scale * 120;
    const y = cy + dy * scale * 72;

    const rx = scale * 105 * size;
    const ry = scale * 74 * size;

    const gradient = ctx.createRadialGradient(
      x - rx * 0.18,
      y - ry * 0.25,
      0,
      x,
      y,
      Math.max(rx, ry)
    );

    gradient.addColorStop(
      0,
      color.replace(
        'ALPHA',
        String(0.9 * alpha)
      )
    );

    gradient.addColorStop(
      0.38,
      color.replace(
        'ALPHA',
        String(0.52 * alpha)
      )
    );

    gradient.addColorStop(
      0.72,
      color.replace(
        'ALPHA',
        String(0.18 * alpha)
      )
    );

    gradient.addColorStop(
      1,
      color.replace('ALPHA', '0')
    );

    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      rx,
      ry,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();
  }
}


function cloudLayerTexture(
  kind: 'far' | 'near'
) {
  const canvas = document.createElement('canvas');

  canvas.width = 2048;
  canvas.height = 1024;

  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  ctx.clearRect(0, 0, 2048, 1024);

  if (kind === 'far') {
    // Small scattered distant clouds.
    const clusters = [
      [180, 180, 0.42],
      [430, 250, 0.36],
      [750, 160, 0.48],
      [1080, 220, 0.40],
      [1380, 135, 0.52],
      [1690, 240, 0.38],
      [1900, 170, 0.44],
    ] as const;

    for (const [x, y, scale] of clusters) {
      // Bright cloud tops.
      paintCloudCluster(
        ctx,
        x,
        y,
        scale,
        'rgba(248,242,255,ALPHA)',
        0.82
      );

      // Lavender cloud shadows.
      paintCloudCluster(
        ctx,
        x + 8,
        y + 12,
        scale * 0.85,
        'rgba(198,188,255,ALPHA)',
        0.32
      );
    }
  } else {
    // Foreground clouds are slightly larger, but remain concentrated high in the sky.
    const clusters = [
      [230, 290, 0.58],
      [680, 170, 0.70],
      [1130, 260, 0.62],
      [1510, 190, 0.76],
      [1860, 310, 0.55],
    ] as const;

    for (const [x, y, scale] of clusters) {
      // Soft illuminated tops.
      paintCloudCluster(
        ctx,
        x,
        y,
        scale,
        'rgba(252,248,255,ALPHA)',
        0.90
      );

      // Blue-lavender shadow.
      paintCloudCluster(
        ctx,
        x + 12,
        y + 18,
        scale * 0.90,
        'rgba(206,196,255,ALPHA)',
        0.38
      );

      // Gentle pink highlights.
      paintCloudCluster(
        ctx,
        x + 4,
        y + 28,
        scale * 0.78,
        'rgba(255,212,228,ALPHA)',
        0.22
      );
    }
  }

  return finishTexture(canvas);
}


export function useMuseumTextures(
  colors: MuseumPalette
) {
  return useMemo(
    () => ({
      marble: marbleTexture(
        colors.marble,
        'rgba(125,103,132,.13)',
        5
      ),

      skyBase: skyBaseTexture(
        colors.skyTop,
        colors.skyBottom
      ),

      skyStars: starTexture(),

      skyCloudsFar: cloudLayerTexture('far'),

      skyCloudsNear: cloudLayerTexture('near'),
    }),
    [colors]
  );
}
