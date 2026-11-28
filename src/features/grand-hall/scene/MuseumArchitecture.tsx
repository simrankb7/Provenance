/** Grand Hall architecture, surface finishes, gallery lighting, and wall paintings. */

import { publicAsset } from '../../../services/publicAsset';
import { fitExhibitPlaqueTitle } from '../../../services/exhibitTitles';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';

import {
  AdditiveBlending,
  CanvasTexture,
  ClampToEdgeWrapping,
  CatmullRomCurve3,
  DoubleSide,
  Object3D,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  TextureLoader,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type PointLight,
  type Texture,
} from 'three';

import type { MuseumTheme, SceneExhibit } from '../../../types/museum3d';
import { PAINTING_BAYS } from '../../../services/gallerySlots';
import { MUSEUM_PALETTES } from './MuseumVisualTheme';
import { useMuseumTextures } from './MuseumSurfaceTextures';
import { AnimatedSky } from './AnimatedSky';
import { useSafeArtworkTexture } from './useSafeArtworkTexture';
import { MuseumHoverWisps } from './MuseumHoverWisps';


type V = [number, number, number];

const R = 15.2;

// Shared roof springline: the dome and wall cornice meet here.
const DOME_BASE_Y = 8.12;
const DOME_RADIUS = R - 0.38;
const DOME_RISE = 16.4 - DOME_BASE_Y;

const PAINTING_Y = 3.80;
const PAINTING_WIDTH = 2.48;
const PAINTING_HEIGHT = 2.9;

const ARCH = {
  column: '#c9b49a',
  columnShadow: '#917a61',
  columnBase: '#ad967d',
  columnCapital: '#d9c6ab',
  arch: '#cbb79e',
  stoneTrim: '#d5c0a2',
  darkBacking: '#272528',
  gold: '#b9955d',
  goldLight: '#ddbd81',
  warmLight: '#ffdfb3',
};


// Offset applied to the chandelier suspension below the dome.
const CHANDELIER_DROP = 0.25;

// Chandelier's non-shadow-casting atmospheric light.
const CHANDELIER_FILL_INTENSITY = 27;


function Block({
  at,
  dims,
  color,
  metal = false,
  map,
}: {
  at: V;
  dims: V;
  color: string;
  metal?: boolean;
  map?: Texture;
}) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={dims} />
      <meshStandardMaterial
        map={map}
        color={color}
        metalness={metal ? 0.68 : 0.02}
        roughness={metal ? 0.28 : 0.48}
      />
    </mesh>
  );
}


function Pillar({ at }: { at: V }) {
  const flutes = useMemo(() => {
    return Array.from({ length: 20 }, (_, i) => {
      const angle = (i * Math.PI * 2) / 20;

      const points = Array.from({ length: 48 }, (_, j) => {
        const t = j / 47;
        const y = 0.40 + t * 6.73;

        const normalized = (y - 0.2) / 7.1;
        const shaftRadius = 0.38 - normalized * 0.08;

        return new Vector3(
          Math.sin(angle) * (shaftRadius + 0.014),
          y,
          Math.cos(angle) * (shaftRadius + 0.014)
        );
      });

      return new CatmullRomCurve3(points);
    });
  }, []);

  return (
    <group position={at}>
      {/* Main tapered shaft */}
      <mesh position={[0, 3.75, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.30, 0.38, 7.1, 64]} />
        <meshStandardMaterial
          color={ARCH.column}
          roughness={0.48}
        />
      </mesh>

      {/* Surface-following flutes */}
      {flutes.map((curve, i) => (
        <mesh key={i} receiveShadow>
          <tubeGeometry args={[curve, 84, 0.012, 7, false]} />
          <meshStandardMaterial
            color={ARCH.columnShadow}
            roughness={0.69}
          />
        </mesh>
      ))}

      {/* Lower stone base */}
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.53, 0.60, 0.26, 40]} />
        <meshStandardMaterial
          color={ARCH.columnBase}
          roughness={0.46}
        />
      </mesh>

      {/* Lower transition collar */}
      <mesh position={[0, 0.325, 0]} castShadow>
        <cylinderGeometry args={[0.405, 0.45, 0.13, 40]} />
        <meshStandardMaterial
          color={ARCH.columnCapital}
          roughness={0.44}
        />
      </mesh>

      {/* Gold lower trim */}
      <mesh position={[0, 0.392, 0]}>
        <cylinderGeometry args={[0.405, 0.405, 0.026, 40]} />
        <meshStandardMaterial
          color={ARCH.gold}
          metalness={0.77}
          roughness={0.27}
        />
      </mesh>

      {/* Upper collar */}
      <mesh position={[0, 7.23, 0]} castShadow>
        <cylinderGeometry args={[0.39, 0.32, 0.14, 40]} />
        <meshStandardMaterial
          color={ARCH.columnCapital}
          roughness={0.44}
        />
      </mesh>

      {/* Decorative upper band */}
      <mesh position={[0, 7.31, 0]}>
        <cylinderGeometry args={[0.40, 0.40, 0.04, 40]} />
        <meshStandardMaterial
          color={ARCH.gold}
          metalness={0.7}
          roughness={0.28}
        />
      </mesh>

      {/* Square capital */}
      <mesh position={[0, 7.43, 0]} castShadow>
        <boxGeometry args={[1.03, 0.34, 1.03]} />
        <meshStandardMaterial
          color={ARCH.columnCapital}
          roughness={0.45}
        />
      </mesh>

      <Block
        at={[0, 7.62, 0]}
        dims={[1.15, 0.095, 1.15]}
        color={ARCH.goldLight}
        metal
      />
    </group>
  );
}


function Arc({
  r = 1.88,
  y = 4.4,
}: {
  r?: number;
  y?: number;
}) {
  const curve = useMemo(
    () =>
      new CatmullRomCurve3(
        Array.from({ length: 33 }, (_, i) => {
          const a = (Math.PI * i) / 32;

          return new Vector3(
            Math.cos(a) * r,
            y + Math.sin(a) * r,
            0
          );
        })
      ),
    [r, y]
  );

  return (
    <group>
      <mesh castShadow>
        <tubeGeometry args={[curve, 44, 0.17, 8, false]} />
        <meshStandardMaterial
          color={ARCH.arch}
          roughness={0.48}
        />
      </mesh>

      <mesh position={[0, 0, 0.055]}>
        <tubeGeometry args={[curve, 44, 0.032, 8, false]} />
        <meshStandardMaterial
          color={ARCH.goldLight}
          metalness={0.72}
          roughness={0.27}
        />
      </mesh>
    </group>
  );
}
// Fills the triangular/curved dead spaces ABOVE each arch.
// The opening BELOW the arch remains completely unobstructed.
function ArchSpandrelInfill({ stone }: { stone: Texture }) {
  const geometry = useMemo(() => {
    const radius = 1.88;
    const springY = 4.4;
    const topY = 6.50;
    const edge = 1.80;
    const panel = new Shape();

    panel.moveTo(-edge, topY);
    panel.lineTo(edge, topY);

    // Follow the original arch, keeping its opening unobstructed.
    for (let i = 0; i <= 56; i += 1) {
      const x = edge - (2 * edge * i) / 56;
      const archY = springY + Math.sqrt(
        Math.max(0, radius * radius - x * x)
      );
      panel.lineTo(x, archY);
    }

    panel.closePath();
    const shapeGeometry = new ShapeGeometry(panel, 18);

    /**
     * Continue the texture coordinates of the upper marble wall. The upper Block is 3.8 x 1.7,
     * centered at (0, 7.10).
     */
    const position = shapeGeometry.attributes.position;
    const uv = shapeGeometry.attributes.uv;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      uv.setXY(i, (x + 1.9) / 3.8, (y - 6.25) / 1.7);
    }
    uv.needsUpdate = true;

    return shapeGeometry;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh
      geometry={geometry}
      position={[0, 0, 0.125]}
      receiveShadow
      raycast={() => { }}
    >
      <meshStandardMaterial
        map={stone}
        color="#ffffff"
        side={DoubleSide}
        roughness={0.48}
        metalness={0.02}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
}


function PaintingLight({ y = 5.75, brightness = 1 }: { y?: number; brightness?: number }) {
  const lightLevel = Number.isFinite(brightness) ? Math.max(0, Math.min(3, brightness)) : 1;
  const lightTarget = useMemo(() => {
    const target = new Object3D();
    target.position.set(0, PAINTING_Y - y + 0.35, 0.08);
    return target;
  }, [y]);

  return (
    <group position={[0, y, 0]}>
      <Block
        at={[0, 0, 0.1]}
        dims={[0.34, 0.22, 0.09]}
        color={ARCH.goldLight}
        metal
      />

      {/* Support arms */}
      {[-0.55, 0.55].map((x) => (
        <mesh
          key={x}
          position={[x, -0.03, 0.3]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.025, 0.025, 0.34, 12]} />
          <meshStandardMaterial
            color={ARCH.goldLight}
            metalness={0.85}
            roughness={0.25}
          />
        </mesh>
      ))}

      {/* Brass housing */}
      <mesh position={[0, -0.08, 0.46]}>
        <boxGeometry args={[1.72, 0.14, 0.24]} />
        <meshStandardMaterial
          color={ARCH.goldLight}
          metalness={0.88}
          roughness={0.22}
        />
      </mesh>

      {/* End caps */}
      {[-0.86, 0.86].map((x) => (
        <mesh
          key={x}
          position={[x, -0.08, 0.46]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.082, 0.082, 0.055, 16]} />
          <meshStandardMaterial
            color={ARCH.goldLight}
            metalness={0.9}
            roughness={0.2}
          />
        </mesh>
      ))}

      <mesh position={[0, -0.145, 0.46]}>
        <boxGeometry args={[1.52, 0.016, 0.15]} />
        <meshStandardMaterial
          color="#c6a77c"
          emissive="#fff0cf"
          emissiveIntensity={1.1 * lightLevel}
          toneMapped={false}
        />
      </mesh>

      <spotLight
        position={[0, -0.14, 0.5]}
        target={lightTarget}
        color="#fff2dc"
        intensity={22 * lightLevel}
        angle={0.7}
        penumbra={1}
        distance={4.6}
        decay={2}
      />

      <primitive object={lightTarget} />
    </group>
  );
}


function PaintingPlaque({ title, id }: { title: string; id: string }) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 180;
    const x = c.getContext('2d'); if (!x) return null;
    x.fillStyle = '#29221e'; x.fillRect(0, 0, 1024, 180);
    x.strokeStyle = '#c2a06e'; x.lineWidth = 8; x.strokeRect(8, 8, 1008, 164);
    x.fillStyle = '#f4e1c0'; x.font = 'bold 48px Georgia'; x.textAlign = 'center';
    x.fillText(fitExhibitPlaqueTitle(x, title, 890), 512, 80);
    x.fillStyle = '#bfa781'; x.font = '25px Arial'; x.fillText(`WALL COLLECTION · ${id.slice(0, 7).toUpperCase()}`, 512, 136);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
  }, [title, id]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture ? <group position={[0, 2.10, .275]}>
    <mesh raycast={() => { }}><boxGeometry args={[1.85, .31, .045]} /><meshStandardMaterial color={ARCH.gold} metalness={.77} roughness={.29} /></mesh>
    <mesh position={[0, 0, .027]} raycast={() => { }}><planeGeometry args={[1.79, .265]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh>
  </group> : null;
}

/**
 * The painting is mounted within its permanent frame with a consistent mat. Contain the entire
 * original composition without stretching or cropping it.
 */
function WallArtwork({ url }: { url: string }) {
  const texture = useSafeArtworkTexture(url);

  /**
   * Fit the complete painting inside the existing portrait frame. Picture lights illuminate the
   * physical frame, not the image pixels.
   */
  const image = texture?.image as
    | { width?: number; height?: number }
    | undefined;

  const ratio = Math.max(
    0.05,
    (image?.width ?? 4) / Math.max(1, image?.height ?? 5)
  );

  const maxWidth = 2.10;
  const maxHeight = 2.49;
  const height = Math.min(maxHeight, maxWidth / ratio);
  const width = height * ratio;

  return (
    <group position={[0, PAINTING_Y, 0.112]}>
      {/* Dark archival mat, visible until the artwork has loaded. */}
      <mesh raycast={() => { }}>
        <planeGeometry args={[2.24, 2.65]} />
        <meshBasicMaterial color="#201c22" toneMapped={false} />
      </mesh>

      {/* A thin champagne-gold border separates the image from its dark archival mat. */}
      <mesh position={[0, 0, 0.009]} raycast={() => { }}>
        <planeGeometry args={[width + 0.052, height + 0.052]} />
        <meshStandardMaterial
          color="#b8996a"
          metalness={0.58}
          roughness={0.43}
        />
      </mesh>

      {/* Display the image's actual colors, unaffected by gallery lighting. */}
      <mesh position={[0, 0, 0.018]} raycast={() => { }}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          key={texture?.uuid ?? 'loading'}
          map={texture ?? null}
          color={texture ? '#ffffff' : '#322837'}
          toneMapped={false}
          depthWrite
        />
      </mesh>
    </group>
  );
}


function WindowBay({
  kind,
  stone,
  artwork,
  selected = false,
  slotId,
  onEmptySelect,
  onSelect,
  createMode = false,
}: {
  artwork?: SceneExhibit;
  slotId?: string;
  onEmptySelect?: (id: string) => void;
  createMode?: boolean;
  activeSlotId?: string | null;
  selected?: boolean;
  onSelect?: (id: string) => void;
  kind: 'window' | 'painting';
  stone: Texture;
}) {
  const isWindow = kind === 'window';
  const [paintingHovered, setPaintingHovered] = useState(false);

  return (
    <group>
      {/* Lower wall */}
      <Block
        at={[0, 0.88, -0.12]}
        dims={[3.8, 1.77, 0.44]}
        color="#ffffff"
        map={stone}
      />

      {/* Upper emerald marble wall: extends down to meet the side masonry and up to the existing cornice, while remaining beneath the dome cornice. */}
      <Block
        at={[0, 7.10, -0.12]}
        dims={[3.8, 1.70, 0.44]}
        color="#ffffff"
        map={stone}
      />

      {/* Side masonry */}
      {[-1.76, 1.76].map((x) => (
        <Block
          key={x}
          at={[x, 4.05, -0.12]}
          dims={[0.28, 4.42, 0.44]}
          color="#ffffff"
          map={stone}
        />
      ))}

      {isWindow ? (
        <>
          {/* Transparent glass */}
          <mesh position={[0, 4.03, 0.04]}>
            <planeGeometry args={[3.22, 4.22]} />
            <meshPhysicalMaterial
              color="#ffffff"
              transparent
              opacity={0.035}
              roughness={0.05}
              metalness={0}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>

          {/* Vertical gold mullion */}
          <Block
            at={[0, 4.03, 0.10]}
            dims={[0.08, 4.15, 0.10]}
            color={ARCH.goldLight}
            metal
          />

          {/* Horizontal gold mullions */}
          {[3.02, 4.35].map((h) => (
            <Block
              key={h}
              at={[0, h, 0.10]}
              dims={[3.22, 0.05, 0.10]}
              color={ARCH.goldLight}
              metal
            />
          ))}

          <mesh
            position={[0, 5.28, 0.16]}
            rotation={[0, 0, Math.PI / 4]}
          >
            <torusGeometry args={[0.28, 0.025, 8, 28]} />
            <meshStandardMaterial
              color={ARCH.goldLight}
              metalness={0.7}
              roughness={0.25}
            />
          </mesh>
        </>
      ) : (
        <>
          {/* Dark painting backing */}
          <Block
            at={[0, 4.03, -0.18]}
            dims={[3.25, 4.28, 0.14]}
            color={ARCH.darkBacking}
          />

          {/* Antique brass frame */}
          <Block
            at={[0, PAINTING_Y, 0.02]}
            dims={[PAINTING_WIDTH, PAINTING_HEIGHT, 0.16]}
            color={ARCH.goldLight}
            metal
          />

          {/* Every bay has a permanent frame; only an assigned artwork fills it. */}
          {artwork?.imageUrl ? (
            <WallArtwork url={artwork.imageUrl} />
          ) : (
            <mesh position={[0, PAINTING_Y, 0.115]}>
              <planeGeometry args={[2.24, 2.65]} />
              <meshStandardMaterial color="#24202a" roughness={.85} />
            </mesh>
          )}

          {/* Available frames use the existing star effect in soft green.
              This is a placement invitation, not an image tint. */}
          {!artwork && createMode && (
            <MuseumHoverWisps
              shape="painting"
              variant="placement"
              width={PAINTING_WIDTH}
              height={PAINTING_HEIGHT}
              y={PAINTING_Y - PAINTING_HEIGHT / 2 + .1}
              z={.285}
            />
          )}
          {/* Empty picture frames can begin a new painting. */}
          <mesh
            position={[0, PAINTING_Y, 0.19]}
            onPointerOver={(event) => {
              if (!artwork && !onEmptySelect) return;
              event.stopPropagation();
              setPaintingHovered(true);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setPaintingHovered(false);
              document.body.style.cursor = 'auto';
            }}
            onClick={(event) => {
              if (!artwork && !onEmptySelect) return;
              event.stopPropagation();
              setPaintingHovered(false);
              document.body.style.cursor = 'auto';
              if (artwork) onSelect?.(artwork.id);
              else if (slotId) onEmptySelect?.(slotId);
            }}
          >
            <planeGeometry
              args={[PAINTING_WIDTH, PAINTING_HEIGHT]}
            />
            <meshBasicMaterial
              transparent
              opacity={0}
              depthWrite={false}
              colorWrite={false}
              side={DoubleSide}
            />
          </mesh>

          {paintingHovered && !selected && (
            <MuseumHoverWisps
              shape="painting"
              width={PAINTING_WIDTH}
              height={PAINTING_HEIGHT}
              y={PAINTING_Y - PAINTING_HEIGHT / 2 + .1}
              z={.285}
            />
          )}
          {artwork && <PaintingPlaque title={artwork.title} id={artwork.id} />}

          <PaintingLight y={5.65} brightness={artwork?.brightness ?? (createMode ? 1.6 : 1)} />
        </>
      )}

      {/* The spandrel shares the emerald-marble wall texture and follows the arch curve.
          The archway remains open for the window or painting bay. */}
      <ArchSpandrelInfill stone={stone} />
      <Arc />

      <Block
        at={[0, 1.79, 0.1]}
        dims={[3.66, 0.17, 0.62]}
        color={ARCH.stoneTrim}
      />

      <Block
        at={[0, 1.89, 0.18]}
        dims={[3.68, 0.045, 0.56]}
        color={ARCH.gold}
        metal
      />

      <mesh position={[0, 7.0, 0.05]}>
        <sphereGeometry args={[0.14, 12, 8]} />
        <meshStandardMaterial
          color={ARCH.goldLight}
          metalness={0.78}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}


function RotundaWalls({
  stone,
  exhibits = [],
  selectedId,
  onSelect,
  onEmptySelect,
  createMode,
  activeSlotId,
  selectableSlotIds = [],
}: {
  stone: Texture;
  exhibits?: SceneExhibit[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onEmptySelect?: (id: string) => void;
  createMode?: boolean;
  activeSlotId?: string | null;
  selectableSlotIds?: string[];
}) {
  const bays = 24;

  return (
    <group>
      {/* Eight generous, evenly spaced gallery bays, without covering the windows elsewhere. */}
      {Array.from({ length: bays }, (_, i) => {
        const a = ((i + 0.5) * Math.PI * 2) / bays;

        return (
          <group
            key={i}
            position={[
              Math.sin(a) * (R - 0.1),
              0,
              Math.cos(a) * (R - 0.1),
            ]}
            rotation={[0, a + Math.PI, 0]}
          >
            <WindowBay
              stone={stone}
                      kind={PAINTING_BAYS.includes(i as typeof PAINTING_BAYS[number]) ? 'painting' : 'window'}
              artwork={exhibits.find(e => e.slotId === `wall-${i}`)}
              selected={exhibits.some(e => e.slotId === `wall-${i}` && e.id === selectedId)}
              onSelect={onSelect}
              slotId={`wall-${i}`}
              onEmptySelect={onEmptySelect && selectableSlotIds.includes(`wall-${i}`) ? onEmptySelect : undefined}
              createMode={createMode && selectableSlotIds.includes(`wall-${i}`)}
              activeSlotId={activeSlotId}
            />
          </group>
        );
      })}

      {/* Continuous colonnade */}
      {Array.from({ length: bays }, (_, i) => {
        const a = (i * Math.PI * 2) / bays;

        return (
          <Pillar
            key={i}
            at={[
              Math.sin(a) * (R - 0.72),
              0,
              Math.cos(a) * (R - 0.72),
            ]}
          />
        );
      })}

      {/* Continuous sloping cornice bridges the outer masonry to the dome. */}
      <mesh position={[0, 7.92, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[DOME_RADIUS, R - 0.08, 0.40, 144, 1, true]} />
        <meshStandardMaterial
          color={ARCH.columnCapital}
          side={DoubleSide}
          metalness={0.05}
          roughness={0.38}
        />
      </mesh>

      {/* Circular architectural rings */}
      {[0.49, 7.78, 8.12].map((y, i) => (
        <mesh
          key={y}
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, y, 0]}
        >
          <torusGeometry
            args={[R - 0.38, i === 1 ? 0.2 : 0.095, 8, 144]}
          />
          <meshStandardMaterial
            color={
              i === 1
                ? ARCH.columnCapital
                : ARCH.goldLight
            }
            metalness={i === 1 ? 0.05 : 0.72}
            roughness={0.32}
          />
        </mesh>
      ))}
    </group>
  );
}


function SuspensionCable({
  from,
  to,
}: {
  from: V;
  to: V;
}) {
  const transform = useMemo(() => {
    const start = new Vector3(...from);
    const end = new Vector3(...to);

    const direction = new Vector3().subVectors(end, start);
    const length = direction.length();

    const midpoint = new Vector3()
      .addVectors(start, end)
      .multiplyScalar(0.5);

    const quaternion = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      direction.normalize()
    );

    return { midpoint, quaternion, length };
  }, [
    from[0], from[1], from[2],
    to[0], to[1], to[2],
  ]);

  return (
    <mesh
      position={transform.midpoint}
      quaternion={transform.quaternion}
      castShadow
    >
      <cylinderGeometry
        args={[0.012, 0.012, transform.length, 8]}
      />
      <meshStandardMaterial
        color={ARCH.gold}
        metalness={0.8}
        roughness={0.25}
      />
    </mesh>
  );
}
function GrandChandelier({
  animate,
}: {
  animate: boolean;
}) {
  const chandelierRef = useRef<Group>(null);
  const glowRefs = useRef<(Mesh | null)[]>([]);
  const lightRef = useRef<PointLight>(null);

  const ceilingY = 16.12;

  const rings = useMemo(
    () => [
      {
        radius: 2.15,
        y: 9.25 - CHANDELIER_DROP,
        count: 12,
      },
      {
        radius: 1.50,
        y: 8.75 - CHANDELIER_DROP,
        count: 8,
      },
      {
        radius: 0.78,
        y: 8.25 - CHANDELIER_DROP,
        count: 6,
      },
    ],
    []
  );

  const centerBottom = 8.0 - CHANDELIER_DROP;


  const shadowTarget = useMemo(() => {
    const target = new Object3D();

    // Aim toward the floor below the central chandelier.
    target.position.set(0, -0.03, 0);

    return target;
  }, []);


  const glowTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;

    const size = 128;
    const canvas = document.createElement('canvas');

    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );

    gradient.addColorStop(0, 'rgba(255,248,230,0.9)');
    gradient.addColorStop(0.12, 'rgba(255,231,195,0.55)');
    gradient.addColorStop(0.35, 'rgba(255,209,159,0.20)');
    gradient.addColorStop(0.65, 'rgba(255,190,135,0.06)');
    gradient.addColorStop(1, 'rgba(255,180,120,0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;

    return texture;
  }, []);

  useEffect(() => {
    return () => glowTexture?.dispose();
  }, [glowTexture]);


  useFrame(({ clock }) => {
    if (!animate) return;

    const t = clock.getElapsedTime();

    // Tiny movement of the suspended chandelier.
    if (chandelierRef.current) {
      chandelierRef.current.rotation.y =
        Math.sin(t * 0.08) * 0.004;
    }

    // Gentle breathing of individual pearls.
    glowRefs.current.forEach((mesh, i) => {
      if (!mesh) return;

      const material = mesh.material as MeshStandardMaterial;

      material.emissiveIntensity =
        1.15 +
        Math.sin(t * 0.38 + i * 0.55) * 0.12;
    });

    // Soft atmospheric variation.
    if (lightRef.current) {
      lightRef.current.intensity =
        CHANDELIER_FILL_INTENSITY +
        Math.sin(t * 0.25) * 1.2;
    }
  });

  return (
    <group>
      {/* ==================================================== */}
      {/* CEILING MOUNT                                        */}
      {/* ==================================================== */}

      <mesh position={[0, ceilingY, 0]} castShadow>
        <cylinderGeometry args={[0.40, 0.28, 0.22, 32]} />
        <meshStandardMaterial
          color="#c6a16c"
          metalness={0.82}
          roughness={0.24}
        />
      </mesh>

      {/* ==================================================== */}
      {/* CHANDELIER BODY                                      */}
      {/* ==================================================== */}

      <group ref={chandelierRef}>
        {/* Central suspension rod */}
        <mesh
          position={[0, (ceilingY + centerBottom) / 2, 0]}
          castShadow
        >
          <cylinderGeometry
            args={[0.03, 0.03, ceilingY - centerBottom, 12]}
          />
          <meshStandardMaterial
            color="#c6a16c"
            metalness={0.82}
            roughness={0.26}
          />
        </mesh>

        {/* Decorative lower finial */}
        <mesh
          position={[0, centerBottom - 0.14, 0]}
          castShadow
        >
          <sphereGeometry args={[0.19, 20, 16]} />
          <meshStandardMaterial
            color="#edd3a0"
            metalness={0.68}
            roughness={0.22}
          />
        </mesh>

        {/* ================================================== */}
        {/* THREE SUSPENDED GOLD RINGS                         */}
        {/* ================================================== */}

        {rings.map((ring, ringIndex) => (
          <group key={ringIndex}>
            {/* Brass ring: primary floor-shadow geometry */}
            <mesh
              position={[0, ring.y, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow
            >
              <torusGeometry
                args={[ring.radius, 0.085, 12, 96]}
              />
              <meshStandardMaterial
                color="#c6a16c"
                metalness={0.8}
                roughness={0.25}
              />
            </mesh>

            {/* Fine engraved inner rim: a second slender concentric line. */}
            <mesh position={[0, ring.y + .055, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[ring.radius - .11, .014, 8, 96]} />
              <meshStandardMaterial color="#f1d7a4" metalness={.8} roughness={.23} />
            </mesh>

            {/* Small brass finials catch the chandelier light without creating extra cases. */}
            {Array.from({ length: ring.count }, (_, i) => {
              const angle = (i * Math.PI * 2) / ring.count;
              return <mesh key={`finial-${ringIndex}-${i}`}
                position={[Math.sin(angle) * ring.radius, ring.y + .105, Math.cos(angle) * ring.radius]}
                castShadow>
                <sphereGeometry args={[.035, 12, 8]} />
                <meshStandardMaterial color="#f6d9a5" metalness={.75} roughness={.24} />
              </mesh>;
            })}

            {/* Shadow-casting suspension cables */}
            {Array.from({ length: 4 }, (_, i) => {
              const a = (i * Math.PI) / 2;

              const x = Math.sin(a) * ring.radius;
              const z = Math.cos(a) * ring.radius;

              return (
                <SuspensionCable
                  key={`cable-${ringIndex}-${i}`}
                  from={[0, ceilingY - 0.12, 0]}
                  to={[x, ring.y, z]}
                />
              );
            })}

            {/* ================================================= */}
            {/* WARM GLASS PEARLS                                */}
            {/* ================================================= */}

            {Array.from({ length: ring.count }, (_, i) => {
              const a = (i * Math.PI * 2) / ring.count;

              const x = Math.sin(a) * ring.radius;
              const z = Math.cos(a) * ring.radius;

              const globalIndex =
                rings
                  .slice(0, ringIndex)
                  .reduce((sum, r) => sum + r.count, 0) + i;

              return (
                <group
                  key={`pearl-${ringIndex}-${i}`}
                  position={[x, ring.y - 0.22, z]}
                >
                  {/* Brass socket */}
                  <mesh
                    position={[0, 0.16, 0]}
                    castShadow
                  >
                    <cylinderGeometry
                      args={[0.075, 0.085, 0.08, 12]}
                    />
                    <meshStandardMaterial
                      color="#d6b27c"
                      metalness={0.82}
                      roughness={0.25}
                    />
                  </mesh>

                  {/* Inner luminous pearl */}
                  {/* No castShadow: luminous bulbs should not create dark spherical floor shadows. */}
                  <mesh
                    ref={(mesh) => {
                      glowRefs.current[globalIndex] = mesh;
                    }}
                  >
                    <sphereGeometry args={[0.13, 20, 16]} />
                    <meshStandardMaterial
                      color="#fff5df"
                      emissive="#ffd6a3"
                      emissiveIntensity={1.15}
                      roughness={0.18}
                      metalness={0}
                    />
                  </mesh>

                  {/* Translucent glass shell */}
                  <mesh>
                    <sphereGeometry args={[0.17, 20, 16]} />
                    <meshPhysicalMaterial
                      color="#fff0dd"
                      transparent
                      opacity={0.13}
                      roughness={0.08}
                      depthWrite={false}
                    />
                  </mesh>

                  {/* Smooth round halo, not a square */}
                  {glowTexture && (
                    <sprite scale={[1.02, 1.02, 1]}>
                      <spriteMaterial
                        map={glowTexture}
                        color="#ffe2b5"
                        transparent
                        opacity={0.34}
                        blending={AdditiveBlending}
                        depthWrite={false}
                        depthTest
                        toneMapped={false}
                      />
                    </sprite>
                  )}
                </group>
              );
            })}
          </group>
        ))}
      </group>

      {/* ==================================================== */}
      {/* DREAMY NON-SHADOW-CASTING FILL LIGHTS                 */}
      {/* ==================================================== */}

      <pointLight
        ref={lightRef}
        position={[0, 8.7 - CHANDELIER_DROP, 0]}
        color="#ffe1bb"
        intensity={CHANDELIER_FILL_INTENSITY}
        distance={16}
        decay={2}
      />

      {/* Gentle warm light below chandelier */}
      <pointLight
        position={[0, 8.0 - CHANDELIER_DROP, 0]}
        color="#fff0d9"
        intensity={11}
        distance={12}
        decay={2}
      />

      {/* Lavender atmosphere near the dome */}
      <pointLight
        position={[0, 10.7, 0]}
        color="#d5b9f5"
        intensity={7}
        distance={14}
        decay={2}
      />

      {/* ==================================================== */}
      {/* PRIMARY CHANDELIER SHADOW PROJECTOR                  */}
      {/* ==================================================== */}

      {/*
        This light is placed ABOVE the chandelier rings.

        It is close to the center to preserve the elegant
        circular geometry of the projected floor shadows.

        Only this spotlight casts chandelier shadows.
      */}


      <spotLight
        position={[0.35, 13.8, 0.25]}
        target={shadowTarget}
        castShadow
        color="#ffddb0"
        intensity={180}
        angle={0.58}
        penumbra={0.18}
        distance={30}
        decay={2}
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.00015}
        shadow-normalBias={0.008}
        shadow-radius={1}
        shadow-camera-near={0.5}
        shadow-camera-far={25}
      />


      <primitive object={shadowTarget} />
    </group>
  );
}


function WallBaseLighting() {
  const radius = R - 0.45;

  return (
    <group>
      {/* Antique brass lighting track */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0.37, 0]}
      >
        <torusGeometry args={[radius, 0.035, 8, 160]} />
        <meshStandardMaterial
          color={ARCH.gold}
          metalness={0.75}
          roughness={0.3}
        />
      </mesh>

      {/* Warm luminous strip */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0.41, 0]}
      >
        <torusGeometry args={[radius, 0.013, 8, 160]} />
        <meshBasicMaterial
          color="#ffe0ad"
          toneMapped={false}
        />
      </mesh>

      {/* Gentle wall-washing lights */}
      {Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI * 2) / 8;

        return (
          <pointLight
            key={i}
            position={[
              Math.sin(angle) * (R - 0.85),
              0.50,
              Math.cos(angle) * (R - 0.85),
            ]}
            color="#ffd7a2"
            intensity={3}
            distance={4.2}
            decay={2}
          />
        );
      })}
    </group>
  );
}


function Roof({
  skyBase,
  skyStars,
  skyCloudsFar,
  skyCloudsNear,
  animate,
}: {
  skyBase: Texture | null;
  skyStars: Texture | null;
  skyCloudsFar: Texture | null;
  skyCloudsNear: Texture | null;
  animate: boolean;
}) {
  const ribs = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => {
        const a = (i * Math.PI * 2) / 20;

        return new CatmullRomCurve3(
          Array.from({ length: 20 }, (_, j) => {
            const t = (j / 19) * (Math.PI / 2);

            return new Vector3(
              Math.sin(a) * DOME_RADIUS * Math.cos(t),
              DOME_BASE_Y + DOME_RISE * Math.sin(t),
              Math.cos(a) * DOME_RADIUS * Math.cos(t)
            );
          })
        );
      }),
    []
  );

  return (
    <group>
      {/* Animated four-layer celestial sky */}
      <AnimatedSky
        skyBase={skyBase}
        skyStars={skyStars}
        skyCloudsFar={skyCloudsFar}
        skyCloudsNear={skyCloudsNear}
        animate={animate}
      />

      {/* Subtle transparent dome */}
      <mesh position={[0, DOME_BASE_Y, 0]} scale={[1, DOME_RISE / (DOME_RADIUS + 0.06), 1]}>
        <sphereGeometry
          args={[
            DOME_RADIUS + 0.06,
            64,
            32,
            0,
            Math.PI * 2,
            0,
            Math.PI / 2,
          ]}
        />
        <meshPhysicalMaterial
          color="#f0dfec"
          side={DoubleSide}
          transparent
          opacity={0.015}
          metalness={0.04}
          roughness={0.14}
          depthWrite={false}
        />
      </mesh>

      {/* Radial gold dome ribs */}
      {ribs.map((curve, i) => (
        <mesh key={i}>
          <tubeGeometry args={[curve, 70, 0.085, 7, false]} />
          <meshStandardMaterial
            color={ARCH.goldLight}
            metalness={0.76}
            roughness={0.26}
          />
        </mesh>
      ))}

      {/* Decorative dome rings */}
      {[5.2, 9.4, 14.6].map((r) => (
        <mesh
          key={r}
          rotation={[Math.PI / 2, 0, 0]}
          position={[
            0,
            DOME_BASE_Y + DOME_RISE * Math.sqrt(
              Math.max(0, 1 - (r / DOME_RADIUS) ** 2)
            ),
            0,
          ]}
        >
          <torusGeometry args={[r, 0.075, 8, 100]} />
          <meshStandardMaterial
            color={ARCH.goldLight}
            metalness={0.72}
            roughness={0.28}
          />
        </mesh>
      ))}

      {/* Dome finial */}
      <mesh position={[0, 16.45, 0]}>
        <sphereGeometry args={[0.37, 16, 12]} />
        <meshStandardMaterial
          color={ARCH.goldLight}
          metalness={0.75}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}


export function MuseumArchitecture({
  theme,
  exhibits = [],
  selectedId,
  onSelect,
  onEmptySelect,
  createMode,
  activeSlotId,
  selectableSlotIds = [],
}: {
  theme: MuseumTheme;
  exhibits?: SceneExhibit[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onEmptySelect?: (id: string) => void;
  createMode?: boolean;
  activeSlotId?: string | null;
  selectableSlotIds?: string[];
}) {
  const colors = MUSEUM_PALETTES[theme];

  const {
    skyBase,
    skyStars,
    skyCloudsFar,
    skyCloudsNear,
  } = useMuseumTextures(colors);


  const [sourceFloor, sourceStone] = useLoader(TextureLoader, [
    publicAsset('/textures/luxury-floor.png'),
    publicAsset('/textures/luxury-wall.png'),
  ]);

  const [floorTexture, stone] = useMemo(() => {
    // Ornamental marble floor.
    const floor = sourceFloor.clone();

    floor.colorSpace = SRGBColorSpace;
    floor.wrapS = ClampToEdgeWrapping;
    floor.wrapT = ClampToEdgeWrapping;
    floor.repeat.set(1, 1);
    floor.offset.set(0, 0);
    floor.anisotropy = 8;
    floor.needsUpdate = true;

    // Emerald marble wall texture.
    const wall = sourceStone.clone();

    wall.colorSpace = SRGBColorSpace;
    wall.wrapS = RepeatWrapping;
    wall.wrapT = RepeatWrapping;
    wall.repeat.set(1, 1);
    wall.anisotropy = 8;
    wall.needsUpdate = true;

    return [floor, wall];
  }, [sourceFloor, sourceStone]);

  useEffect(() => {
    return () => {
      floorTexture.dispose();
      stone.dispose();
    };
  }, [floorTexture, stone]);

  const animate =
    typeof window === 'undefined' ||
    !window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

  return (
    <group>
      {/* ==================================================== */}
      {/* ATMOSPHERE                                           */}
      {/* ==================================================== */}

      <color
        attach="background"
        args={[colors.skyTop]}
      />

      <fog
        attach="fog"
        args={[colors.skyTop, 65, 125]}
      />

      {/* ==================================================== */}
      {/* BALANCED MUSEUM LIGHTING                             */}
      {/* ==================================================== */}

      {/* Slightly reduced ambient light helps shadows show. */}
      <ambientLight
        intensity={0.28}
        color="#e9dfd3"
      />

      <hemisphereLight
        args={[
          '#e7dce2',
          '#4f5149',
          0.65,
        ]}
      />

      {/* Main architectural directional lighting */}
      {/* Kept shadow-enabled for architectural depth. */}
      <directionalLight
        position={[-8, 17, 9]}
        color="#ffe6c7"
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-32}
        shadow-camera-right={32}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-bias={-0.0003}
      />

      {/* Delicate celestial dome fill */}
      <pointLight
        position={[0, 12, 0]}
        intensity={3}
        color="#e5d0ff"
        distance={33}
        decay={2}
      />

      {/* Warm gallery accent lighting */}
      <pointLight
        position={[8, 5, -6]}
        intensity={5}
        color={ARCH.warmLight}
        distance={23}
        decay={2}
      />

      {/* ==================================================== */}
      {/* CELESTIAL DOME                                      */}
      {/* ==================================================== */}

      <Roof
        skyBase={skyBase}
        skyStars={skyStars}
        skyCloudsFar={skyCloudsFar}
        skyCloudsNear={skyCloudsNear}
        animate={animate}
      />

      {/* ==================================================== */}
      {/* DREAMY CHANDELIER + SHADOW PROJECTION                */}
      {/* ==================================================== */}

      <GrandChandelier animate={animate} />

      {/* ==================================================== */}
      {/* DARK ORNAMENTAL MARBLE FLOOR                         */}
      {/* ==================================================== */}

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.03, 0]}
        receiveShadow
      >
        <circleGeometry args={[R - 0.04, 160]} />

        <meshStandardMaterial
          map={floorTexture}
          color="#ffffff"
          roughness={0.32}
          metalness={0.02}
        />
      </mesh>

      {/* ==================================================== */}
      {/* WALLS, COLUMNS, WINDOWS, PAINTINGS                   */}
      {/* ==================================================== */}

      <RotundaWalls
        stone={stone}
          exhibits={exhibits}
        selectedId={selectedId}
        onSelect={onSelect}
        onEmptySelect={onEmptySelect}
        createMode={createMode}
        activeSlotId={activeSlotId}
        selectableSlotIds={selectableSlotIds}
      />

      {/* ==================================================== */}
      {/* CONCEALED LOWER WALL LIGHTING                        */}
      {/* ==================================================== */}

      <WallBaseLighting />

    </group>
  );
}
