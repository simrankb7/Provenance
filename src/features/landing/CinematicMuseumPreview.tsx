/** Cinematic museum view shown on the public landing page. */

import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  SRGBColorSpace,
  MathUtils,
  Vector3,
} from 'three';
import { MuseumArchitecture } from '../grand-hall/scene/MuseumArchitecture';
import { MuseumDisplaySlot, MuseumExhibit } from '../grand-hall/scene/MuseumArtifacts';
import { MuseumHoverWisps } from '../grand-hall/scene/MuseumHoverWisps';
import { FLOOR_SLOTS, WALL_SLOTS } from '../../services/gallerySlots';
import { SAMPLE_MUSEUM_3D } from '../../services/museumSceneBuilder';
import type { SceneExhibit } from '../../types/museum3d';

/** The SAME Grand Hall, artifacts and glow treatment as the interactive museum. */
const GALLERY = SAMPLE_MUSEUM_3D;

/**
 * Four DISTINCT places inside the real Grand Hall.
 * Each location holds a composed view, then the camera travels around the
 * inside perimeter to the next location (never cuts across the room).
 */
export const CINEMATIC_SHOTS = [
  { title: 'Step into the extraordinary', detail: 'The Grand Hall', duration: 8 },
  { title: 'Stories held in glass', detail: 'The Eastern Collection', duration: 8 },
  { title: 'The art of the impossible', detail: 'The Painting Gallery', duration: 8 },
  { title: 'Under a celestial sky', detail: 'The Dome and Colonnade', duration: 8 },
] as const;

const SHOT_DURATION = CINEMATIC_SHOTS[0].duration;
const FILM_DURATION = CINEMATIC_SHOTS.length * SHOT_DURATION;
const CAMERA_FOV = 51;
const HOLD_SECONDS = 3.5;
const MOVE_SECONDS = SHOT_DURATION - HOLD_SECONDS;
const SEEK_SECONDS = 4.3;
const TWO_PI = Math.PI * 2;

type Point = readonly [number, number, number];
type CameraPose = { position: Vector3; target: Vector3 };

type MuseumLocation = {
  /** Azimuth around the CENTER. All positions remain well inside the outer wall. */
  angle: number;
  radius: number;
  height: number;
  /** A real feature in the gallery: platform, cases, paintings, or dome. */
  focus: Point;
};

const LOCATIONS: readonly MuseumLocation[] = [
  // Entrance-side grand hall; centered view of the rotating celestial space.
  { angle: 0.08, radius: 11.2, height: 4.55, focus: [0, 3.15, 0] },
  // On the east side, close to the medium and large glass display cases.
  { angle: 1.22, radius: 10.6, height: 3.55, focus: [7.3, 1.95, 0.4] },
  // From the north-west arc: look outward toward a real painting bay.
  { angle: 3.42, radius: 10.5, height: 4.1, focus: [-5.78, 3.85, -13.95] },
  // West colonnade, looking across the hall up toward the golden dome.
  { angle: 4.92, radius: 10.9, height: 5.1, focus: [0, 10.5, 0] },
];

function ease(t: number): number {
  const x = MathUtils.clamp(t, 0, 1);
  // Quintic smoothstep: zero velocity and acceleration at either end.
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function point(p: Point): Vector3 {
  return new Vector3(p[0], p[1], p[2]);
}

function cameraAt(location: MuseumLocation, angleOffset = 0): CameraPose {
  const angle = location.angle + angleOffset;
  return {
    position: new Vector3(
      Math.sin(angle) * location.radius,
      location.height,
      Math.cos(angle) * location.radius,
    ),
    target: point(location.focus),
  };
}

/** A calm scene hold: subtle dolly and parallax; no camera orbit in place. */
function heldPose(index: number, t: number): CameraPose {
  const location = LOCATIONS[index];
  const drift = ease(t);
  // 0.075 radians is a deliberately tiny, photographic motion.
  const base = cameraAt(location, 0.075 * drift);
  base.position.y += 0.07 * drift;
  return base;
}

/**
 * Move ALONG the circular gallery, never along a straight chord through display cases. Focus is blended independently to avoid camera whipping.
 */
function travellingPose(fromIndex: number, t: number): CameraPose {
  const nextIndex = (fromIndex + 1) % LOCATIONS.length;
  const from = LOCATIONS[fromIndex];
  const to = LOCATIONS[nextIndex];
  const blend = ease(t);
  const angleA = from.angle + 0.075;
  const angleB = nextIndex === 0 ? to.angle + TWO_PI : to.angle;
  const angle = MathUtils.lerp(angleA, angleB, blend);
  const radius = MathUtils.lerp(from.radius, to.radius, blend);
  const height = MathUtils.lerp(from.height + 0.07, to.height, blend);
  const target = point(from.focus).lerp(point(to.focus), blend);
  return {
    position: new Vector3(Math.sin(angle) * radius, height, Math.cos(angle) * radius),
    target,
  };
}

function frameAt(seconds: number): { pose: CameraPose; chapter: number } {
  const cycle = ((seconds % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
  const chapter = Math.min(LOCATIONS.length - 1, Math.floor(cycle / SHOT_DURATION));
  const local = cycle - chapter * SHOT_DURATION;
  if (local <= HOLD_SECONDS) {
    return { pose: heldPose(chapter, local / HOLD_SECONDS), chapter };
  }
  return { pose: travellingPose(chapter, (local - HOLD_SECONDS) / MOVE_SECONDS), chapter };
}

/** The main loop and chapter-selection animation both travel continuously. */
function CinematicCamera({
  playing, visible, reducedMotion, onShotChange, requestedShot,
}: {
  playing: boolean;
  visible: boolean;
  reducedMotion: boolean;
  onShotChange: (index: number) => void;
  requestedShot: number;
}) {
  const { camera } = useThree();
  const animation = useRef({
    time: 0,
    previousRequest: requestedShot,
    previousChapter: -1,
    seeking: false,
    seekElapsed: 0,
    seekStart: heldPose(0, 0),
    seekEnd: heldPose(0, 0),
    seekDestination: 0,
    // A chapter request uses a wide, safe perimeter arc via this interpolator.
    seekFromAngle: LOCATIONS[0].angle,
    seekToAngle: LOCATIONS[0].angle,
    seekFromRadius: LOCATIONS[0].radius,
    seekToRadius: LOCATIONS[0].radius,
    seekFromHeight: LOCATIONS[0].height,
    seekToHeight: LOCATIONS[0].height,
  });

  useFrame((_, delta) => {
    const state = animation.current;
    const dt = Math.min(delta, 0.05);

    if (requestedShot !== state.previousRequest) {
      state.previousRequest = requestedShot;
      const selectedIndex = MathUtils.clamp(Math.round(requestedShot), 0, LOCATIONS.length - 1);
      const currentPose = state.seeking
        ? seekPose(state, ease(state.seekElapsed / SEEK_SECONDS))
        : frameAt(state.time).pose;
      const destination = LOCATIONS[selectedIndex];
      const currentAngle = Math.atan2(currentPose.position.x, currentPose.position.z);
      // Take the short interior arc while maintaining a safe radial distance.
      const angularDifference = Math.atan2(
        Math.sin(destination.angle - currentAngle),
        Math.cos(destination.angle - currentAngle),
      );
      state.seeking = true;
      state.seekElapsed = reducedMotion ? SEEK_SECONDS : 0;
      state.seekStart = currentPose;
      state.seekEnd = heldPose(selectedIndex, 0);
      state.seekDestination = selectedIndex * SHOT_DURATION;
      state.seekFromAngle = currentAngle;
      state.seekToAngle = currentAngle + angularDifference;
      state.seekFromRadius = Math.hypot(currentPose.position.x, currentPose.position.z);
      state.seekToRadius = destination.radius;
      state.seekFromHeight = currentPose.position.y;
      state.seekToHeight = destination.height;
    }

    let pose: CameraPose;
    let chapter: number;
    if (state.seeking) {
      if (visible) state.seekElapsed = Math.min(SEEK_SECONDS, state.seekElapsed + dt);
      pose = seekPose(state, ease(state.seekElapsed / SEEK_SECONDS));
      chapter = Math.round(state.seekDestination / SHOT_DURATION);
      if (state.seekElapsed >= SEEK_SECONDS) {
        state.seeking = false;
        state.time = state.seekDestination;
      }
    } else {
      if (playing && visible && !reducedMotion) state.time += dt;
      const frame = frameAt(state.time);
      pose = frame.pose;
      chapter = frame.chapter;
    }

    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    if (chapter !== state.previousChapter) {
      state.previousChapter = chapter;
      onShotChange(chapter);
    }
  });
  return null;
}

type SeekState = {
  seekStart: CameraPose;
  seekEnd: CameraPose;
  seekFromAngle: number;
  seekToAngle: number;
  seekFromRadius: number;
  seekToRadius: number;
  seekFromHeight: number;
  seekToHeight: number;
};

function seekPose(state: SeekState, t: number): CameraPose {
  const angle = MathUtils.lerp(state.seekFromAngle, state.seekToAngle, t);
  const radius = MathUtils.lerp(state.seekFromRadius, state.seekToRadius, t);
  const height = MathUtils.lerp(state.seekFromHeight, state.seekToHeight, t);
  return {
    position: new Vector3(Math.sin(angle) * radius, height, Math.cos(angle) * radius),
    target: state.seekStart.target.clone().lerp(state.seekEnd.target, t),
  };
}

/** Add the SAME shimmering hover effect around every displayed creation.
 * This is decorative only and does not change interactive museum behavior. */
function CinematicExhibitGlow({ exhibit }: { exhibit: SceneExhibit }) {
  if (!exhibit.slotId) return null;
  if (exhibit.slotKind === 'wall') {
    const slot = WALL_SLOTS.find(s => s.id === exhibit.slotId);
    if (!slot || slot.bayIndex === undefined) return null;
    const angle = ((slot.bayIndex + 0.5) * Math.PI * 2) / 24;
    return (
      <group position={slot.position} rotation={[0, angle + Math.PI, 0]}>
        <MuseumHoverWisps shape="painting" width={2.48} height={2.9} y={2.35} z={0.285} />
      </group>
    );
  }

  const kind = exhibit.slotKind;
  const isRound = kind === 'central' || kind === 'open-bust' || kind === 'open-statue';
  const width = kind === 'central' ? 3.44 : kind === 'large-case' ? 2.2 : kind === 'medium-case' ? 1.65 : kind === 'small-case' ? 1.2 : 1.65;
  const depth = isRound ? width : kind === 'large-case' ? 1.7 : kind === 'medium-case' ? 1.3 : 1.0;
  const height = kind === 'open-statue' ? 2.2 : kind === 'open-bust' ? 1.6 : kind === 'central' ? 2.3 : 1.6;
  const baseY = kind === 'central' ? 0.815 : kind === 'open-statue' ? 1.385 : kind === 'open-bust' ? 1.195 : 0.88;
  return (
    <group position={exhibit.position}>
      <MuseumHoverWisps shape={isRound ? 'round' : 'rect'} width={width} depth={depth} height={height} y={baseY + 0.02} />
    </group>
  );
}

function MuseumStage() {
  return (
    <>
      <MuseumArchitecture theme={GALLERY.theme} exhibits={GALLERY.exhibits} />
      {FLOOR_SLOTS.map(slot => (
        <MuseumDisplaySlot
          key={slot.id}
          slot={slot}
          exhibit={GALLERY.exhibits.find(exhibit => exhibit.slotId === slot.id)}
        />
      ))}
      {GALLERY.exhibits.map(exhibit => (
        <MuseumExhibit
          key={exhibit.id}
          exhibit={exhibit}
          theme={GALLERY.theme}
          selected={false}
          onSelect={() => { /* Cinematic is intentionally non-interactive. */ }}
        />
      ))}
      {GALLERY.exhibits.map(exhibit => (
        <CinematicExhibitGlow key={`glow-${exhibit.id}`} exhibit={exhibit} />
      ))}
    </>
  );
}

function RevealWhenRendered({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  const signaled = useRef(false);
  useFrame(() => {
    if (signaled.current) return;
    frames.current++;
    // Only reveal after the museum has been rendered for several actual frames.
    if (frames.current >= 3) {
      signaled.current = true;
      onReady();
    }
  });
  return null;
}

function webglAvailable() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch { return false; }
}

export function CinematicMuseumPreview({
  playing,
  onShotChange,
  requestedShot,
  onReady,
}: {
  playing: boolean;
  onShotChange: (index: number) => void;
  requestedShot: number;
  onReady?: () => void;
}) {
  const [supported] = useState(webglAvailable);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!supported) onReady?.(); }, [supported, onReady]);
  useEffect(() => { if (ready) onReady?.(); }, [ready, onReady]);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (!supported) {
    return <div className="cinematic-museum-fallback" role="img" aria-label="The Grand Hall of the Museum of Impossible Things" />;
  }
  return (
    <div className={`cinematic-museum-canvas${ready ? " cinematic-scene-ready" : ""}`} aria-hidden="true">
      {/* A separate full-screen entrance overlay in LandingPage covers loading. */}
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 1.25]}
        camera={{ position: [0.9, 4.55, 11.2], fov: CAMERA_FOV, near: 0.1, far: 140 }}
        shadows={{ enabled: true, type: PCFShadowMap }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, outputColorSpace: SRGBColorSpace }}
      >
        <Suspense fallback={null}>
          <MuseumStage />
          <RevealWhenRendered onReady={() => setReady(true)} />
        </Suspense>
        <CinematicCamera
          playing={playing}
          visible={visible}
          reducedMotion={reducedMotion}
          requestedShot={requestedShot}
          onShotChange={onShotChange}
        />
      </Canvas>
    </div>
  );
}
