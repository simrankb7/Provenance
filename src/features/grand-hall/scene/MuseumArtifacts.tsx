/** Museum display fixtures and image-based exhibit rendering. */

import { fitExhibitPlaqueTitle } from '../../../services/exhibitTitles';

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';

import {
  DoubleSide,
  Object3D,
  Box3,
  CanvasTexture,
  SRGBColorSpace,
  Group,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  type MeshPhysicalMaterial,
} from 'three';

import { MuseumIllustratedExhibit, MuseumUnillustratedExhibit } from './MuseumIllustratedExhibit';
import { MuseumHoverWisps } from './MuseumHoverWisps';
import type { GallerySlot } from '../../../services/gallerySlots';
import { displayDimensions } from '../../../services/displayGeometry';

import type {
  SceneExhibit,
  MuseumTheme,
} from '../../../types/museum3d';


/**
 * Selected display-case glass fades during close inspection only. Values are camera zoom distances,
 * not glass opacity percentages.
 */
const GLASS_FADE_START_ZOOM = 2.2;
const GLASS_FADE_END_ZOOM = 0.95;
const GLASS_FADE_SPEED = 5;

const DISPLAY = {
  marble: '#302f2d',
  marbleShadow: '#222321',
  gold: '#bd995f',
  goldLight: '#e4c38c',
  glass: '#edf6ff',
  warmLight: '#fff0d5',
  highlight: '#e4c38c',
};


type DisplayMode =
  | 'central-open'
  | 'open-bust'
  | 'open-statue'
  | 'large-case'
  | 'medium-case'
  | 'small-case';

function getDisplayMode(exhibit: SceneExhibit): DisplayMode {
  // Use the slot layout already assigned to the exhibit.
  switch (exhibit.slotKind) {
    case 'central': return 'central-open';
    case 'open-bust': return 'open-bust';
    case 'open-statue': return 'open-statue';
    case 'large-case': return 'large-case';
    case 'medium-case': return 'medium-case';
    case 'small-case': return 'small-case';
    default: return exhibit.isCentral ? 'central-open' : 'small-case';
  }
}


function RectPlinth({
  width,
  depth,
  height,
  marble,
  gold,
}: {
  width: number;
  depth: number;
  height: number;
  marble: string;
  gold: string;
}) {
  return (
    <group>
      {/* Dark stone pedestal */}
      <mesh
        position={[0, height / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={marble}
          roughness={0.42}
          metalness={0.04}
        />
      </mesh>

      {/* Thin decorative lower trim */}
      <mesh position={[0, 0.10, 0]}>
        <boxGeometry
          args={[width + 0.035, 0.035, depth + 0.035]}
        />
        <meshStandardMaterial
          color={gold}
          metalness={0.72}
          roughness={0.26}
        />
      </mesh>

      {/* Upper bronze-edged top */}
      <mesh
        position={[0, height + 0.03, 0]}
        castShadow
      >
        <boxGeometry
          args={[width + 0.06, 0.06, depth + 0.06]}
        />
        <meshStandardMaterial
          color={gold}
          metalness={0.72}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}


function RoundPlinth({
  radius,
  height,
  marble,
  gold,
}: {
  radius: number;
  height: number;
  marble: string;
  gold: string;
}) {
  return (
    <group>
      {/* Main dark stone cylinder */}
      <mesh
        position={[0, height / 2, 0]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry
          args={[radius, radius + 0.05, height, 48]}
        />
        <meshStandardMaterial
          color={marble}
          roughness={0.43}
          metalness={0.04}
        />
      </mesh>

      {/* Lower gold trim */}
      <mesh position={[0, 0.10, 0]}>
        <cylinderGeometry
          args={[
            radius + 0.04,
            radius + 0.04,
            0.035,
            48,
          ]}
        />
        <meshStandardMaterial
          color={gold}
          metalness={0.72}
          roughness={0.26}
        />
      </mesh>

      {/* Gold upper rim */}
      <mesh
        position={[0, height + 0.035, 0]}
        castShadow
      >
        <cylinderGeometry
          args={[
            radius + 0.06,
            radius + 0.06,
            0.07,
            48,
          ]}
        />
        <meshStandardMaterial
          color={gold}
          metalness={0.72}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}


function GlassCase({
  width,
  height,
  depth,
  active = false,
  selected = false,
  floorZoom = 3.35,
}: {
  width: number;
  height: number;
  depth: number;
  active?: boolean;
  selected?: boolean;
  floorZoom?: number;
}) {
  const brass = DISPLAY.gold;
  const brassLight = DISPLAY.goldLight;

  /**
   * Material-only animation: no React state updates or re-renders per frame. Keep glass separate
   * from the brass frame, plaque, and pedestal.
   */
  const glassMaterials = useRef<(MeshPhysicalMaterial | null)[]>([]);

  useFrame((_, delta) => {
    const fade = selected
      ? Math.max(0, Math.min(1,
        (floorZoom - GLASS_FADE_END_ZOOM) /
        (GLASS_FADE_START_ZOOM - GLASS_FADE_END_ZOOM)
      ))
      : 1;
    const response = 1 - Math.exp(-GLASS_FADE_SPEED * Math.min(delta, 0.05));
    glassMaterials.current.forEach((material, index) => {
      if (!material) return;
      const originalOpacity = index === 4 ? 0.04 : 0.045;
      material.opacity += (originalOpacity * fade - material.opacity) * response;
    });
  });

  // Position light target according to case height.
  const lightTarget = useMemo(() => {
    const target = new Object3D();

    target.position.set(
      0,
      Math.min(0.85, height * 0.38),
      0
    );

    return target;
  }, [height]);

  return (
    <group>
      {/* ====================================== */}
      {/* FRONT AND REAR GLASS PANELS            */}
      {/* ====================================== */}

      {[-1, 1].map((side) => (
        <mesh raycast={() => { }}
          key={`glass-front-${side}`}
          position={[
            0,
            height / 2,
            side * depth / 2,
          ]}
        >
          <planeGeometry args={[width, height]} />

          <meshPhysicalMaterial
            ref={(material) => { glassMaterials.current[side === -1 ? 0 : 1] = material; }}
            color={DISPLAY.glass}
            side={DoubleSide}
            transparent
            opacity={0.045}
            roughness={0.055}
            metalness={0}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* ====================================== */}
      {/* LEFT AND RIGHT GLASS PANELS            */}
      {/* ====================================== */}

      {[-1, 1].map((side) => (
        <mesh raycast={() => { }}
          key={`glass-side-${side}`}
          position={[
            side * width / 2,
            height / 2,
            0,
          ]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <planeGeometry args={[depth, height]} />

          <meshPhysicalMaterial
            ref={(material) => { glassMaterials.current[side === -1 ? 2 : 3] = material; }}
            color={DISPLAY.glass}
            side={DoubleSide}
            transparent
            opacity={0.045}
            roughness={0.055}
            metalness={0}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* ====================================== */}
      {/* TRANSPARENT GLASS TOP                  */}
      {/* ====================================== */}

      <mesh raycast={() => { }}
        position={[0, height, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[width, depth]} />

        <meshPhysicalMaterial
          ref={(material) => { glassMaterials.current[4] = material; }}
          color={DISPLAY.glass}
          side={DoubleSide}
          transparent
          opacity={0.04}
          roughness={0.07}
          metalness={0}
          depthWrite={false}
        />
      </mesh>

      {/* ====================================== */}
      {/* VERTICAL BRONZE CORNER POSTS           */}
      {/* ====================================== */}

      {[-1, 1].flatMap((ix) =>
        [-1, 1].map((iz) => (
          <mesh raycast={() => { }}
            key={`corner-${ix}-${iz}`}
            position={[
              ix * width / 2,
              height / 2,
              iz * depth / 2,
            ]}
          >
            <boxGeometry
              args={[0.035, height, 0.035]}
            />

            <meshStandardMaterial
              color={brass}
              metalness={0.82}
              roughness={0.24}
            />
          </mesh>
        ))
      )}

      {/* ====================================== */}
      {/* UPPER AND LOWER BRONZE FRAMING         */}
      {/* ====================================== */}

      {[0.025, height - 0.025].map((y) => (
        <group key={y}>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh raycast={() => { }}
                position={[
                  0,
                  y,
                  side * depth / 2,
                ]}
              >
                <boxGeometry
                  args={[width, 0.05, 0.05]}
                />

                <meshStandardMaterial
                  color={brass}
                  metalness={0.82}
                  roughness={0.25}
                />
              </mesh>

              <mesh raycast={() => { }}
                position={[
                  side * width / 2,
                  y,
                  0,
                ]}
              >
                <boxGeometry
                  args={[0.05, 0.05, depth]}
                />

                <meshStandardMaterial
                  color={brass}
                  metalness={0.82}
                  roughness={0.25}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* ====================================== */}
      {/* LOWER INTERIOR TRIM                   */}
      {/* ====================================== */}

      <mesh position={[0, 0.07, 0]}>
        <boxGeometry
          args={[
            width - 0.12,
            0.07,
            depth - 0.12,
          ]}
        />

        <meshStandardMaterial
          color={DISPLAY.marbleShadow}
          metalness={0.22}
          roughness={0.4}
        />
      </mesh>

      {/* ====================================== */}
      {/* CONCEALED INTERIOR LIGHTING            */}
      {/* ====================================== */}

      {[-1, 1].map((side) => (
        <group key={`led-${side}`}>
          {/* Bronze LED channel */}
          <mesh raycast={() => { }}
            position={[
              0,
              height - 0.115,
              side * (depth / 2 - 0.11),
            ]}
          >
            <boxGeometry
              args={[
                width - 0.20,
                0.04,
                0.10,
              ]}
            />

            <meshStandardMaterial
              color={brassLight}
              metalness={0.72}
              roughness={0.28}
            />
          </mesh>

          {/* Glowing underside */}
          <mesh raycast={() => { }}
            position={[
              0,
              height - 0.143,
              side * (depth / 2 - 0.11),
            ]}
          >
            <boxGeometry
              args={[
                width - 0.24,
                0.012,
                0.06,
              ]}
            />

            <meshBasicMaterial
              color="#ffe8c5"
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* ====================================== */}
      {/* ACTUAL INTERNAL SPOTLIGHT              */}
      {/* ====================================== */}

      <spotLight
        position={[0, height - 0.15, 0]}
        target={lightTarget}
        color={DISPLAY.warmLight}
        intensity={active ? 31 : 21}
        angle={0.85}
        penumbra={0.9}
        distance={4.5}
        decay={2}
      />

      {/* Attach the target to the scene graph */}
      <primitive object={lightTarget} />
    </group>
  );
}

// Selectable cases are illuminated at their own rims.

/** A clear cylindrical glass vitrine, styled to match the rectangular cases.
 * Horizontal brass rims follow the glass circumference; a real visible downlight and spotlight are mounted beneath the shallow top canopy.
 */
function RoundGlassVitrine({
  radius,
  height,
  baseY,
  active,
  selected,
  floorZoom = 3.35,
}: {
  radius: number;
  height: number;
  baseY: number;
  active: boolean;
  selected: boolean;
  floorZoom?: number;
}) {
  const segments = 80;
  const glassRef = useRef<MeshPhysicalMaterial>(null);
  const roofGlassRef = useRef<MeshPhysicalMaterial>(null);
  const lightTarget = useMemo(() => {
    const target = new Object3D();
    target.position.set(0, Math.max(0.35, height * 0.38), 0);
    return target;
  }, [height]);

  // Match the existing rectangular case: glass is barely tinted and becomes even more transparent when the visitor zooms in to inspect an exhibit.
  useFrame((_, delta) => {
    const fade = selected
      ? Math.max(0, Math.min(1,
        (floorZoom - GLASS_FADE_END_ZOOM) /
        (GLASS_FADE_START_ZOOM - GLASS_FADE_END_ZOOM)
      ))
      : 1;
    const response = 1 - Math.exp(-GLASS_FADE_SPEED * Math.min(delta, 0.05));
    if (glassRef.current) {
      const targetOpacity = 0.045 * fade;
      glassRef.current.opacity += (targetOpacity - glassRef.current.opacity) * response;
    }
    if (roofGlassRef.current) {
      const targetOpacity = 0.04 * fade;
      roofGlassRef.current.opacity += (targetOpacity - roofGlassRef.current.opacity) * response;
    }
  });

  return (
    <group position={[0, baseY, 0]}>
      {/* One upright, double-sided, nearly invisible glass wall. */}
      <mesh position={[0, height / 2, 0]} raycast={() => { }}>
        <cylinderGeometry args={[radius, radius, height, segments, 1, true]} />
        <meshPhysicalMaterial
          ref={glassRef}
          color={DISPLAY.glass}
          side={DoubleSide}
          transparent
          opacity={0.045}
          roughness={0.055}
          metalness={0}
          depthWrite={false}
        />
      </mesh>

      {/* A slim interior floor flush with the marble base. */}
      <mesh position={[0, 0.026, 0]} receiveShadow raycast={() => { }}>
        <cylinderGeometry args={[radius - 0.025, radius - 0.025, 0.052, segments]} />
        <meshStandardMaterial color={DISPLAY.marbleShadow} metalness={0.12} roughness={0.48} />
      </mesh>

      {/* The glass canopy preserves a view into the illuminated vitrine. */}
      <mesh position={[0, height, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => { }}>
        <circleGeometry args={[radius - 0.035, segments]} />
        <meshPhysicalMaterial
          ref={roofGlassRef}
          color={DISPLAY.glass}
          side={DoubleSide}
          transparent
          opacity={0.04}
          roughness={0.07}
          metalness={0}
          depthWrite={false}
        />
      </mesh>

      {/* Matching bronze rims at the top and bottom of the cylinder. */}
      {[0.035, height - 0.015].map(y => (
        <mesh key={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => { }}>
          <torusGeometry args={[radius + 0.008, 0.026, 10, segments]} />
          <meshStandardMaterial color={DISPLAY.goldLight} metalness={0.82} roughness={0.25} />
        </mesh>
      ))}

      {/* Four delicate vertical brass posts, as on the rectangular vitrines. */}
      {Array.from({ length: 4 }, (_, i) => {
        const angle = Math.PI / 4 + i * Math.PI / 2;
        return (
          <mesh
            key={i}
            position={[Math.sin(angle) * radius, height / 2, Math.cos(angle) * radius]}
            raycast={() => { }}
          >
            <cylinderGeometry args={[0.009, 0.009, height - 0.06, 8]} />
            <meshStandardMaterial color={DISPLAY.gold} metalness={0.8} roughness={0.27} />
          </mesh>
        );
      })}

      {/* Visible miniature gallery light mounted to the underside of the lid. */}
      <group position={[0, height - 0.085, 0]}>
        <mesh raycast={() => { }}>
          <cylinderGeometry args={[0.16, 0.19, 0.075, 32]} />
          <meshStandardMaterial color={DISPLAY.goldLight} metalness={0.78} roughness={0.25} />
        </mesh>
        <mesh position={[0, -0.043, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => { }}>
          <circleGeometry args={[0.145, 32]} />
          <meshBasicMaterial color="#fff0d2" toneMapped={false} side={DoubleSide} />
        </mesh>
      </group>

      {/* Real downward gallery illumination, matching the rectangular cases. */}
      <spotLight
        position={[0, height - 0.15, 0]}
        target={lightTarget}
        color={DISPLAY.warmLight}
        intensity={active ? 31 : 21}
        angle={0.83}
        penumbra={0.9}
        distance={Math.max(3.7, height + 1.5)}
        decay={2}
      />
      <primitive object={lightTarget} />
    </group>
  );
}
/** Render the fixed inventory of display cases; placing artwork does not create furniture. */
export function MuseumDisplaySlot({
  slot,
  exhibit,
  active = false,
  selected = false,
  floorZoom = 3.35,
  bounds,
  onEmptySelect,
  createMode = false,
}: {
  slot: GallerySlot;
  exhibit?: SceneExhibit;
  active?: boolean;
  selected?: boolean;
  floorZoom?: number;
  bounds?: readonly [number, number, number];
  onEmptySelect?: (slotId: string) => void;
  createMode?: boolean;
  selectedForCreation?: boolean;
}) {
  if (slot.kind === 'wall') return null;
  const mode = slot.kind;
  const properties = { marble: DISPLAY.marble, gold: DISPLAY.gold };
  const dims = displayDimensions(mode, exhibit, bounds);
  const round = mode === 'central' || mode === 'open-bust' || mode === 'open-statue';
  const roundRadius = mode === 'central' ? 1.69 : 0.80;
  const roundBaseHeight = mode === 'central' ? .78 : mode === 'open-bust' ? 1.16 : 1.35;
  const roundGlassHeight = mode === 'central' ? 2.65 : 2.14;
  const structure = round ? <>
    <RoundPlinth radius={roundRadius} height={roundBaseHeight} {...properties} />
    <RoundGlassVitrine radius={roundRadius - .075} height={roundGlassHeight}
      baseY={roundBaseHeight + .07} active={active} selected={selected} floorZoom={floorZoom} />
  </> : dims ? <>
    <RectPlinth width={dims.plinthWidth} depth={dims.plinthDepth} height={dims.plinthHeight} {...properties} />
    <group position={[0, dims.baseY, 0]}>
      <GlassCase width={dims.width} height={dims.height} depth={dims.depth} active={active} selected={selected} floorZoom={floorZoom} />
    </group>
  </> : null;
  const topY = round ? roundBaseHeight + .08 : dims?.baseY ?? .9;
  return <group position={slot.position}
    onClick={!exhibit && onEmptySelect ? event => { event.stopPropagation(); onEmptySelect(slot.id); } : undefined}
    onPointerOver={!exhibit && onEmptySelect ? event => { event.stopPropagation(); document.body.style.cursor = 'pointer'; } : undefined}
    onPointerOut={!exhibit && onEmptySelect ? () => { document.body.style.cursor = 'auto'; } : undefined}>
    {structure}
    {/* Full-height invisible hit region lets a visitor click anywhere on the glass enclosure, not only on the plinth or a tiny floating cylinder. */}
    {!exhibit && onEmptySelect && dims && <mesh
      position={[0, dims.baseY + dims.height / 2, 0]}
      onClick={event => { event.stopPropagation(); onEmptySelect(slot.id); }}
      onPointerOver={event => { event.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}>
      <boxGeometry args={[dims.width, dims.height, dims.depth]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>}
    {!exhibit && onEmptySelect && round && <mesh
      position={[0, roundBaseHeight + .07 + roundGlassHeight / 2, 0]}
      onClick={event => { event.stopPropagation(); onEmptySelect(slot.id); }}
      onPointerOver={event => { event.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}>
      <cylinderGeometry args={[roundRadius - .075, roundRadius - .075, roundGlassHeight, 32]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>}
    {/* Use the same green star wisps as empty painting frames. */}
    {!exhibit && createMode && onEmptySelect && (
      <MuseumHoverWisps
        shape={round ? 'round' : 'rect'}
        variant="placement"
        width={round ? roundRadius * 2 : dims?.width ?? 1.5}
        depth={round ? roundRadius * 2 : dims?.depth ?? 1.5}
        height={round ? roundGlassHeight : dims?.height ?? 1.8}
        y={round ? roundBaseHeight + .04 : dims?.baseY ?? .9}
      />
    )}
    {active && exhibit && <pointLight position={[0, topY + .45, .35]} color="#ffdbaf" intensity={3.8} distance={3.3} decay={2} />}

  </group>;
}

/** A fixed-size museum label on either a flat or a curved plinth face. */
function curvedPlaqueGeometry(radius: number, width: number, height: number) {
  const segments = 40;
  const halfAngle = Math.asin(Math.min(.94, width / (2 * radius)));
  const verts: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const theta = (u * 2 - 1) * halfAngle;
    // Front of cylinder points toward positive Z, not positive X.
    const x = Math.sin(theta) * radius;
    const z = Math.cos(theta) * radius;
    verts.push(x, -height / 2, z, x, height / 2, z);
    uv.push(u, 0, u, 1);
    if (i < segments) { const j = i * 2; indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function ExhibitPlaque({ title, id, width, depth, height, round = false, radius = 1 }: { title: string; id: string; width: number; depth: number; height: number; round?: boolean; radius?: number }) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d'); if (!ctx) return null;
    ctx.fillStyle = '#26211d'; ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#c7a674'; ctx.lineWidth = 9; ctx.strokeRect(12, 12, 1000, 232);
    ctx.fillStyle = '#f1dfbf'; ctx.font = 'bold 55px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(fitExhibitPlaqueTitle(ctx, title, 870), 512, 116);
    ctx.fillStyle = '#c8ae83'; ctx.font = '28px Arial,sans-serif';
    ctx.fillText(`MUSEUM COLLECTION  ·  ${id.slice(0, 7).toUpperCase()}`, 512, 190);
    const result = new CanvasTexture(canvas); result.colorSpace = SRGBColorSpace; return result;
  }, [title, id]);
  useLayoutEffect(() => () => texture?.dispose(), [texture]);
  const plaqueWidth = Math.min(1.45, width * .83);
  const plaqueHeight = .33;
  const faceHeight = .285;
  // Mounted on the outward-facing side, not wrapped as a cylinder band.
  const backing = useMemo(() => round ? curvedPlaqueGeometry(radius + .039, plaqueWidth + .045, plaqueHeight) : null, [round, radius, plaqueWidth]);
  const face = useMemo(() => round ? curvedPlaqueGeometry(radius + .045, plaqueWidth, faceHeight) : null, [round, radius, plaqueWidth]);
  useLayoutEffect(() => () => { backing?.dispose(); face?.dispose(); }, [backing, face]);
  if (!texture) return null;
  if (round) {
    return <group position={[0, Math.max(.22, height * .57), 0]}>
      <mesh geometry={backing!} raycast={() => { }}>
        <meshStandardMaterial color={DISPLAY.gold} metalness={.72} roughness={.27} side={DoubleSide} />
      </mesh>
      <mesh geometry={face!} raycast={() => { }}>
        <meshBasicMaterial map={texture} toneMapped={false} side={DoubleSide} />
      </mesh>
    </group>;
  }
  return <group position={[0, Math.max(.22, height * .57), depth / 2 + .044]}>
    <mesh raycast={() => { }}><boxGeometry args={[plaqueWidth + .045, plaqueHeight, .035]} /><meshStandardMaterial color={DISPLAY.gold} metalness={.72} roughness={.27} /></mesh>
    <mesh position={[0, 0, .022]} raycast={() => { }}><planeGeometry args={[plaqueWidth, faceHeight]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh>
  </group>;
}
/** Fit a mounted illustration within its existing display without resizing the furniture. */
function FittedArtifact({ children, width, depth, height, baseY, userScale = 1, rotation = 0, onMeasure }: {
  children: ReactNode; width: number; depth: number; height: number; baseY: number; userScale?: number; rotation?: number;
  onMeasure?: (bounds: [number, number, number]) => void;
}) {
  const content = useRef<Group>(null);
  const holder = useRef<Group>(null);
  useLayoutEffect(() => {
    const root = content.current, outer = holder.current;
    if (!root || !outer) return;
    // Reset the content transform before measuring its new bounds.
    outer.position.y = 0;
    root.position.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = box.getSize(new Vector3());
    onMeasure?.([size.x, size.y, size.z]);
    const center = box.getCenter(new Vector3());
    // Inset the illustration to keep it clear of the glass walls and canopy.
    const scale = Math.min(width / Math.max(size.x, 0.001), depth / Math.max(size.z, 0.001), height / Math.max(size.y, 0.001)) * Math.max(.3, Math.min(1.3, userScale));
    // Fit relative to the current content coordinate system, without moving plinths.
    const origin = outer.worldToLocal(center.clone());
    const localBottom = outer.worldToLocal(new Vector3(center.x, box.min.y, center.z)).y;
    root.scale.setScalar(scale);
    root.position.set(-origin.x * scale, -localBottom * scale, -origin.z * scale);
    outer.position.y = baseY;
  }, [children, width, depth, height, baseY, userScale, onMeasure]);
  return <group ref={holder} rotation={[0, rotation, 0]}>
    <group ref={content}>{children}</group>
  </group>;
}


export function MuseumExhibit({
  exhibit,
  selected,
  onSelect,
  onHover,
  measuredBounds,
  onMeasure,
}: {
  exhibit: SceneExhibit;
  selected: boolean;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  measuredBounds?: readonly [number, number, number];
  onMeasure?: (id: string, bounds: [number, number, number]) => void;
  theme: MuseumTheme;
}) {
  const [hover, setHover] = useState(false);
  const handleFittedMeasurement = useCallback((nextBounds: [number, number, number]) => {
    onMeasure?.(exhibit.id, nextBounds);
  }, [onMeasure, exhibit.id]);

  const mode = getDisplayMode(exhibit);

    const caseDimensions =
    mode === 'large-case' ||
      mode === 'medium-case' ||
      mode === 'small-case'
      ? displayDimensions(mode, exhibit, measuredBounds)
      : null;

    const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    setHover(false);
    onHover?.(null);
    if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
    onSelect(exhibit.id);
  };


  const pedestalHeight = mode === 'central-open' ? .78 : mode === 'open-bust' ? 1.16 : mode === 'open-statue' ? 1.35 : caseDimensions?.plinthHeight ?? .84;
  const isRound = mode === 'central-open' || mode === 'open-bust' || mode === 'open-statue';
  const pedestalWidth = mode === 'central-open' ? 3.44 : isRound ? 1.65 : caseDimensions?.plinthWidth ?? 1.18;
  const pedestalDepth = mode === 'central-open' ? 3.44 : isRound ? 1.65 : caseDimensions?.plinthDepth ?? 1.02;

    if (exhibit.slotKind === 'wall') return null; // Wall display is owned by MuseumArchitecture.

  const baseHeight = pedestalHeight + .105;
  const fitWidth = caseDimensions ? caseDimensions.width - 0.34 : mode === 'central-open' ? 2.72 : 1.35;
  const fitDepth = caseDimensions ? caseDimensions.depth - 0.30 : mode === 'central-open' ? 2.72 : 1.32;
  const fitHeight = caseDimensions ? caseDimensions.height - 0.35 : mode === 'central-open' ? 2.32 : 1.87;
  const lightIntensity = Math.max(0, Math.min(3, exhibit.brightness ?? 1));

  return (
    <group
      position={exhibit.isCentral ? [0, 0, 0] : exhibit.position}
      onClick={click}
      onPointerOver={(event) => { event.stopPropagation(); setHover(true); onHover?.(exhibit.id); document.body.style.cursor = 'pointer'; }}
      onPointerOut={(event) => { event.stopPropagation(); setHover(false); onHover?.(null); document.body.style.cursor = 'auto'; }}
    >

      <ExhibitPlaque title={exhibit.title} id={exhibit.id}
        width={pedestalWidth} depth={pedestalDepth} height={pedestalHeight}
        round={isRound} radius={mode === 'central-open' ? 1.72 : mode === 'open-bust' ? .83 : .84} />
      <FittedArtifact
        width={fitWidth}
        depth={fitDepth}
        height={fitHeight}
        baseY={baseHeight}
        userScale={exhibit.scale}
        rotation={exhibit.rotation ?? 0}
        onMeasure={onMeasure ? handleFittedMeasurement : undefined}
      >
        {/* Render generated artwork as a mounted illustration. When no image is available, show the existing text-only exhibit placeholder. */}
        {exhibit.imageUrl ? (
          <MuseumIllustratedExhibit
            imageUrl={exhibit.imageUrl}
            placement={isRound ? 'plinth' : 'case'}
          />
        ) : (
          <MuseumUnillustratedExhibit title={exhibit.title} />
        )}
      </FittedArtifact>

      {/* Small local fill makes both open sculptures and enclosed objects legible. */}
      <pointLight position={[0, baseHeight + fitHeight * .72, 0.4]} color="#ffecd3"
        intensity={5.5 * lightIntensity} distance={4.5} decay={2} />
      <pointLight position={[-0.65, baseHeight + fitHeight * .45, -0.4]} color="#dddbff"
        intensity={1.6 * lightIntensity} distance={3} decay={2} />

      <mesh position={[0, Math.max(1.25, baseHeight + fitHeight / 2), 0]}>
        <boxGeometry args={[Math.max(fitWidth, 1.3), Math.max(fitHeight, 2), Math.max(fitDepth, 1.2)]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      {hover && !selected && (
        <MuseumHoverWisps
          shape={isRound ? 'round' : 'rect'}
          width={caseDimensions?.width ?? pedestalWidth}
          depth={caseDimensions?.depth ?? pedestalDepth}
          height={caseDimensions?.height ?? fitHeight}
          y={baseHeight + .02}
        />
      )}
    </group>
  );
}
