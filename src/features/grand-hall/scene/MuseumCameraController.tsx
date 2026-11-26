/** Museum camera movement, zoom limits, and exhibit inspection. */

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3, PerspectiveCamera, OrthographicCamera } from 'three';

import type { SceneExhibit } from '../../../types/museum3d';
import { FLOOR_SLOTS, slotById } from '../../../services/gallerySlots';

type Navigation = {
  selected: SceneExhibit | null;
  returnHome: number;
  moveEnabled: boolean;
  reducedMotion: boolean;
  lookDrag: MutableRefObject<{ yaw: number; pitch: number }>;
  paintingZoom?: number;
  floorZoom?: number;
  resetViewToken?: number;
};


const EYE = 1.72;
const ENTRANCE = new Vector3(0, EYE, 10.2);
const ROOM_RADIUS = 12.75;
const WALKER_RADIUS = 0.36;

const TRAVEL_SPEED = 3.5;
// Faster exit and case retreat, independent of ordinary gallery travel.
const RETREAT_SPEED = 5.5;
const EXIT_SMOOTHING = 7.0;
const EXIT_POSITION_TOLERANCE = 0.05;
const EXIT_LOOK_TOLERANCE = 0.10;
const TRAVEL_SLOW_RADIUS = 1.0;
const INSPECTION_ORBIT_SPEED = 0.09;
const ZOOM_SMOOTHING = 4.0;

/* Existing Canvas drag input is clamped to +/- 0.5. Map that interval to a larger inspection-only elevation range. */
const INSPECTION_MAX_ELEVATION = 1.30; // about 75 degrees above
const INSPECTION_MIN_ELEVATION = -0.95; // about 54 degrees below
const INSPECTION_PITCH_MULTIPLIER = 2.6;
const INSPECTION_ANGLE_SPEED = 2.2; // radians per second, avoids large chords
const INSPECTION_ANGLE_SMOOTHING = 9;
const INSPECTION_FLOOR_CLEARANCE = 0.15;

/**
 * Zoom is a distance from the artwork, not a camera FOV change. The default position is also the
 * farthest zoom-out setting.
 */
export const DEFAULT_FLOOR_ZOOM = 3.35;
export const MAX_FLOOR_ZOOM = DEFAULT_FLOOR_ZOOM;
export const MIN_FLOOR_ZOOM = 0.35;

// The central display starts farther back, but loses this extra distance as the visitor zooms toward a close-up.
const CENTRAL_DEFAULT_OFFSET = 1.15;

// Near the artwork, automatic orbit slows to a stop so that a visitor can study the details without an unwanted sweep.
const ORBIT_PAUSE_DISTANCE = 0.95;
const ORBIT_FULL_SPEED_DISTANCE = 2.0;

// A slightly shorter near plane avoids cutting off surfaces when the camera is close to the exhibit.
const NORMAL_CAMERA_NEAR = 0.08;
const CLOSE_CAMERA_NEAR = 0.02;

const GRID_STEP = 0.5;
const GRID_RADIUS = 12.5;
const GRID_SIZE = Math.round((2 * GRID_RADIUS) / GRID_STEP) + 1;

const keys = new Set<string>();

type RoundObstacle = { id: string; x: number; z: number; radius: number };
type RectObstacle = { id: string; x: number; z: number; halfWidth: number; halfDepth: number };
type Obstacle = RoundObstacle | RectObstacle;

// Collisions are tied to permanent furniture, not generated artwork.
const FLOOR_OBSTACLES: Obstacle[] = FLOOR_SLOTS.map((slot) => {
  if (slot.kind === 'central') {
    return { id: slot.id, x: slot.position[0], z: slot.position[2], radius: 1.72 };
  }
  if (slot.kind === 'open-bust' || slot.kind === 'open-statue') {
    return { id: slot.id, x: slot.position[0], z: slot.position[2], radius: 0.85 };
  }
  return {
    id: slot.id,
    x: slot.position[0],
    z: slot.position[2],
    halfWidth: slot.kind === 'large-case' ? 1.30 : 1.02,
    halfDepth: slot.kind === 'large-case' ? 0.82 : 0.73,
  };
});

// Ordinary walking and inter-artifact travel still collide with every permanent archival case; retired platforms are no longer obstacles.
function walkable(x: number, z: number, ignoredSlotId?: string): boolean {
  if (Math.hypot(x, z) > ROOM_RADIUS) return false;
  for (const obstacle of FLOOR_OBSTACLES) {
    if (obstacle.id === ignoredSlotId) continue;
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;
    if ('radius' in obstacle) {
      if (Math.hypot(dx, dz) < obstacle.radius + WALKER_RADIUS) return false;
    } else {
      const nx = MathUtils.clamp(dx, -obstacle.halfWidth, obstacle.halfWidth);
      const nz = MathUtils.clamp(dz, -obstacle.halfDepth, obstacle.halfDepth);
      if (Math.hypot(dx - nx, dz - nz) < WALKER_RADIUS) return false;
    }
  }
  return true;
}

function segmentWalkable(a: Vector3, b: Vector3, ignoredSlotId?: string): boolean {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(length / 0.12));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!walkable(MathUtils.lerp(a.x, b.x, t), MathUtils.lerp(a.z, b.z, t), ignoredSlotId)) {
      return false;
    }
  }
  return true;
}

function nearestWalkable(point: Vector3): Vector3 {
  if (walkable(point.x, point.z)) return point.clone();
  for (let radius = 0.2; radius <= 5; radius += 0.2) {
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const x = point.x + Math.sin(angle) * radius;
      const z = point.z + Math.cos(angle) * radius;
      if (walkable(x, z)) return new Vector3(x, point.y, z);
    }
  }
  return point.clone();
}

function pointFor(index: number): Vector3 {
  return new Vector3(
    -GRID_RADIUS + (index % GRID_SIZE) * GRID_STEP,
    EYE,
    -GRID_RADIUS + Math.floor(index / GRID_SIZE) * GRID_STEP
  );
}

function nearestGridIndex(point: Vector3): number {
  let best = -1;
  let bestDist = Infinity;
  const cx = Math.round((point.x + GRID_RADIUS) / GRID_STEP);
  const cz = Math.round((point.z + GRID_RADIUS) / GRID_STEP);
  for (let radius = 0; radius < GRID_SIZE; radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        const gx = cx + dx;
        const gz = cz + dz;
        if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) continue;
        const index = gz * GRID_SIZE + gx;
        const candidate = pointFor(index);
        if (!walkable(candidate.x, candidate.z)) continue;
        const distance = candidate.distanceToSquared(point);
        if (distance < bestDist) { bestDist = distance; best = index; }
      }
    }
    if (best !== -1) break;
  }
  return best;
}

// A* route through ordinary walking space. Inspection movement is NOT routed through this grid once the visitor approaches the selected artwork itself.
function findTravelRoute(from: Vector3, to: Vector3): Vector3[] {
  const goal = nearestWalkable(new Vector3(to.x, EYE, to.z));
  const start = new Vector3(from.x, EYE, from.z);
  if (segmentWalkable(start, goal)) return [goal];

  const startIndex = nearestGridIndex(start);
  const endIndex = nearestGridIndex(goal);
  if (startIndex < 0 || endIndex < 0) return [];

  const total = GRID_SIZE * GRID_SIZE;
  const gScore = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open: number[] = [startIndex];
  const openSet = new Set<number>([startIndex]);
  const endPoint = pointFor(endIndex);
  gScore[startIndex] = 0;

  const neighbors = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];

  while (open.length) {
    let bestAt = 0;
    let bestCost = Infinity;
    for (let j = 0; j < open.length; j++) {
      const p = pointFor(open[j]);
      const cost = gScore[open[j]] + Math.hypot(p.x - endPoint.x, p.z - endPoint.z);
      if (cost < bestCost) { bestCost = cost; bestAt = j; }
    }
    const current = open.splice(bestAt, 1)[0];
    openSet.delete(current);
    if (current === endIndex) break;
    closed[current] = 1;
    const gx = current % GRID_SIZE;
    const gz = Math.floor(current / GRID_SIZE);
    const here = pointFor(current);

    for (const [dx, dz] of neighbors) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      const next = nz * GRID_SIZE + nx;
      if (closed[next]) continue;
      const nextPoint = pointFor(next);
      if (!segmentWalkable(here, nextPoint)) continue;
      const cost = gScore[current] + Math.hypot(dx, dz) * GRID_STEP;
      if (cost >= gScore[next]) continue;
      parent[next] = current;
      gScore[next] = cost;
      if (!openSet.has(next)) { open.push(next); openSet.add(next); }
    }
  }

  if (endIndex !== startIndex && parent[endIndex] === -1) return [];

  const raw: Vector3[] = [goal];
  let current = endIndex;
  while (current !== startIndex && current >= 0) {
    raw.push(pointFor(current));
    current = parent[current];
  }
  raw.push(pointFor(startIndex));
  raw.push(start.clone());
  raw.reverse();

  const simplified: Vector3[] = [];
  let cursor = 0;
  while (cursor < raw.length - 1) {
    let furthest = cursor + 1;
    for (let j = raw.length - 1; j > cursor + 1; j--) {
      if (segmentWalkable(raw[cursor], raw[j])) { furthest = j; break; }
    }
    simplified.push(raw[furthest]);
    cursor = furthest;
  }
  if (simplified.length === 0 || simplified[simplified.length - 1].distanceTo(goal) > 0.01) {
    simplified.push(goal);
  }
  let previousPoint = start;
  for (const waypoint of simplified) {
    if (!segmentWalkable(previousPoint, waypoint)) return [];
    previousPoint = waypoint;
  }
  return simplified;
}

function inspectionLook(exhibit: SceneExhibit): Vector3 {
  return new Vector3(
    exhibit.position[0],
    exhibit.slotKind === 'wall' ? 3.85
      : exhibit.isCentral ? 2.05
        : exhibit.slotKind === 'open-statue' ? 2.6 : 1.48,
    exhibit.position[2]
  );
}

function floorViewingRadius(exhibit: SceneExhibit, floorZoom: number): number {
  const base = MathUtils.clamp(floorZoom, MIN_FLOOR_ZOOM, MAX_FLOOR_ZOOM);
  if (!exhibit.isCentral) return base;
  const fraction = MathUtils.clamp(
    (base - MIN_FLOOR_ZOOM) / (DEFAULT_FLOOR_ZOOM - MIN_FLOOR_ZOOM), 0, 1
  );
  return base + CENTRAL_DEFAULT_OFFSET * fraction;
}

function preferredViewingPosition(exhibit: SceneExhibit, paintingZoom: number): Vector3 {
  const [x, , z] = exhibit.position;
  if (exhibit.slotKind === 'wall') {
    const slot = slotById(exhibit.slotId);
    const angle = slot?.bayIndex === undefined
      ? Math.atan2(x, z)
      : ((slot.bayIndex + 0.5) * Math.PI * 2) / 24;
    return nearestWalkable(new Vector3(
      x - Math.sin(angle) * paintingZoom,
      EYE,
      z - Math.cos(angle) * paintingZoom
    ));
  }
  // Every floor exhibit starts at its original front-facing distance.
  return nearestWalkable(new Vector3(x, EYE, z + floorViewingRadius(exhibit, DEFAULT_FLOOR_ZOOM)));
}

/**
 * During examination ONLY, the selected display's collision shape is ignored. Other display cases
 * and the walls are not. Do not push the camera outward past its starting view. A fixed focus and
 * true spherical radius: zoom never changes elevation.
 */
function inspectionPosition(
  exhibit: SceneExhibit,
  angle: number,
  radius: number,
  elevation: number
): Vector3 {
  const focus = inspectionLook(exhibit);
  const horizontalRadius = radius * Math.cos(elevation);
  return new Vector3(
    focus.x + Math.sin(angle) * horizontalRadius,
    focus.y + Math.sin(elevation) * radius,
    focus.z + Math.cos(angle) * horizontalRadius
  );
}

function minimumInspectionElevation(exhibit: SceneExhibit, maxRadius: number) {
  const pedestalTop = exhibit.isCentral ? 0.85
    : exhibit.slotKind === 'open-statue' ? 1.42
      : exhibit.slotKind === 'open-bust' ? 1.23 : 0.73;
  const minimumY = Math.max(INSPECTION_FLOOR_CLEARANCE, pedestalTop);
  // Use the largest radius so zoom-out at the chosen angle stays above the base.
  return Math.max(INSPECTION_MIN_ELEVATION, Math.asin(MathUtils.clamp(
    (minimumY - inspectionLook(exhibit).y) / Math.max(maxRadius, 0.001), -1, 1
  )));
}

function shortestAngle(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// When exiting from INSIDE glass, first retreat outward through the selected case only, before enabling normal collision routing.
function safeRetreatFromExhibit(exhibit: SceneExhibit, from: Vector3): Vector3 {
  const [x, , z] = exhibit.position;
  let dx = from.x - x;
  let dz = from.z - z;
  if (Math.hypot(dx, dz) < 0.001) { dx = 0; dz = 1; }
  const angle = Math.atan2(dx, dz);
  const maxRadius = floorViewingRadius(exhibit, DEFAULT_FLOOR_ZOOM);
  const minRadius = Math.hypot(dx, dz);
  const scanStart = Math.max(minRadius, 0.2);

  for (let r = scanStart; r <= maxRadius + 3; r += 0.08) {
    const next = new Vector3(x + Math.sin(angle) * r, EYE, z + Math.cos(angle) * r);
    if (walkable(next.x, next.z) && segmentWalkable(from, next, exhibit.slotId)) {
      return next;
    }
  }
  // When a different case blocks the radial escape, keep the current view rather than crossing that other display.
  return from.clone().setY(EYE);
}

export function MuseumCameraController({
  selected,
  returnHome,
  moveEnabled,
  reducedMotion,
  lookDrag,
  paintingZoom = 3.35,
  floorZoom = DEFAULT_FLOOR_ZOOM,
  resetViewToken = 0,
}: Navigation) {
  const { camera } = useThree();

  const position = useRef(ENTRANCE.clone());
  const lookAt = useRef(new Vector3(0, 2.2, 0));
  const heading = useRef(0);
  const orbitAngle = useRef(0);
  const renderedOrbitAngle = useRef(0);
  const renderedOrbitPitch = useRef(0);
  const manualOrbit = useRef(false);
  const inspecting = useRef(false);
  const previewHold = useRef(0);
  const frontPreview = useRef(false);
  const lastSelected = useRef<string | null>(null);
  const previousExhibit = useRef<SceneExhibit | null>(null);
  const lastHome = useRef(returnHome);
  const homeRoute = useRef<Vector3[]>([]);
  const homeAfterExit = useRef(false);
  const exitTarget = useRef<Vector3 | null>(null);
  const exitLook = useRef<Vector3 | null>(null);
  const travelWaypoints = useRef<Vector3[]>([]);
  const travelTargetId = useRef<string | null>(null);
  const travelVelocity = useRef(0);
  const retreatTarget = useRef<Vector3 | null>(null);
  const retreatFromSlot = useRef<string | null>(null);
  const pendingTravel = useRef<SceneExhibit | null>(null);
  const currentFloorRadius = useRef(DEFAULT_FLOOR_ZOOM);
  const initialView = useRef<{ angle: number; elevation: number; radius: number } | null>(null);
  const lastResetToken = useRef(resetViewToken);
  const resettingView = useRef(false);
  const lastFloorZoom = useRef(floorZoom);

  function captureInitialView(exhibit: SceneExhibit) {
    if (exhibit.slotKind === 'wall') return;
    const offset = position.current.clone().sub(inspectionLook(exhibit));
    const radius = Math.max(offset.length(), MIN_FLOOR_ZOOM);
    const angle = Math.atan2(offset.x, offset.z);
    const elevation = Math.atan2(offset.y, Math.hypot(offset.x, offset.z));
    initialView.current = { angle, elevation, radius };
    currentFloorRadius.current = radius;
    orbitAngle.current = angle;
    renderedOrbitAngle.current = angle;
    renderedOrbitPitch.current = elevation;
    lookDrag.current.yaw = 0;
    lookDrag.current.pitch = 0;
    manualOrbit.current = false;
    resettingView.current = false;
    lastFloorZoom.current = zoomSettings.current.floorZoom;
  }
  const zoomSettings = useRef({ paintingZoom, floorZoom });
  zoomSettings.current.paintingZoom = paintingZoom;
  zoomSettings.current.floorZoom = floorZoom;

  function alignFreeLook() {
    const direction = lookAt.current.clone().sub(position.current).normalize();
    const yaw = -Math.atan2(direction.x, -direction.z);
    heading.current = yaw;
    lookDrag.current.yaw = yaw;
    lookDrag.current.pitch = MathUtils.clamp(
      Math.atan2(direction.y, Math.hypot(direction.x, direction.z)), -0.5, 0.5
    );
    lookAt.current.copy(position.current).addScaledVector(direction, 7);
  }

  function startTravel(exhibit: SceneExhibit) {
    const goal = preferredViewingPosition(exhibit, zoomSettings.current.paintingZoom);
    const goalDistance = Math.hypot(goal.x - position.current.x, goal.z - position.current.z);
    const route = goalDistance > 1.1 || previousExhibit.current
      ? findTravelRoute(position.current, goal)
      : [];
    travelWaypoints.current = route;
    travelTargetId.current = route.length ? exhibit.id : null;
    travelVelocity.current = 0;
    if (goalDistance > 1.1 && !route.length) {
      // Never fly straight through other exhibits when routing fails.
      inspecting.current = false;
      alignFreeLook();
      return;
    }
    if (!route.length) {
      orbitAngle.current = Math.atan2(
        position.current.x - exhibit.position[0],
        position.current.z - exhibit.position[2]
      );
      lookDrag.current.yaw = 0;
      lookDrag.current.pitch = 0;
      renderedOrbitAngle.current = orbitAngle.current;
      renderedOrbitPitch.current = 0;
      manualOrbit.current = false;
      frontPreview.current = false;
      captureInitialView(exhibit);
    }
  }

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))
      ) return;
      if ([
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
        'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight',
      ].includes(event.code)) {
        keys.add(event.code);
        event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => keys.delete(event.code);
    const blur = () => keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      keys.clear();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    const nextId = selected?.id ?? null;
    if (nextId === lastSelected.current) return;
    const oldExhibit = previousExhibit.current;
    const existingRetreat = retreatTarget.current ?? exitTarget.current;
    const existingRetreatSlot = retreatFromSlot.current;
    initialView.current = null;
    resettingView.current = false;
    lastFloorZoom.current = zoomSettings.current.floorZoom;
    homeRoute.current = [];
    homeAfterExit.current = false;
    const wasInspecting = lastSelected.current !== null;

    travelWaypoints.current = [];
    travelTargetId.current = null;
    travelVelocity.current = 0;
    retreatTarget.current = null;
    retreatFromSlot.current = null;
    pendingTravel.current = null;
    exitTarget.current = null;
    exitLook.current = null;

    if (selected) {
      inspecting.current = true;
      manualOrbit.current = false;
      renderedOrbitPitch.current = 0;
      previewHold.current = 0;
      currentFloorRadius.current = floorViewingRadius(selected, DEFAULT_FLOOR_ZOOM);
      const distance = Math.hypot(
        position.current.x - selected.position[0],
        position.current.z - selected.position[2]
      );
      frontPreview.current = selected.slotKind !== 'wall' && (wasInspecting || distance > 6);

      if (existingRetreat && existingRetreatSlot &&
        !walkable(position.current.x, position.current.z) &&
        walkable(existingRetreat.x, existingRetreat.z) &&
        segmentWalkable(position.current, existingRetreat, existingRetreatSlot)) {
        // Finish the existing safe retreat, then travel to the new selection.
        retreatTarget.current = existingRetreat;
        retreatFromSlot.current = existingRetreatSlot;
        pendingTravel.current = selected;
      } else if (oldExhibit && oldExhibit.slotKind !== 'wall' && !walkable(position.current.x, position.current.z)) {
        // Pull back through the selected case before moving toward another exhibit.
        const safe = safeRetreatFromExhibit(oldExhibit, position.current);
        if (safe.distanceTo(position.current) > 0.01) {
          retreatTarget.current = safe;
          retreatFromSlot.current = oldExhibit.slotId ?? null;
          pendingTravel.current = selected;
        } else {
          // No safe path out: avoid a straight-line jump through furniture.
          inspecting.current = false;
          alignFreeLook();
        }
      } else {
        startTravel(selected);
      }
    } else if (wasInspecting) {
      inspecting.current = false;
      frontPreview.current = false;
      const gaze = lookAt.current.clone().sub(position.current).normalize();
      const direction = new Vector3(-gaze.x, 0, -gaze.z);
      if (direction.lengthSq() < 0.005) direction.set(0, 0, 1);
      direction.normalize();

      let destination = position.current.clone();
      if (oldExhibit && oldExhibit.slotKind !== 'wall' && !walkable(position.current.x, position.current.z)) {
        destination = safeRetreatFromExhibit(oldExhibit, position.current);
        retreatFromSlot.current = oldExhibit.slotId ?? null;
      } else {
        for (let distance = 1.5; distance > 0; distance -= 0.1) {
          const next = position.current.clone().addScaledVector(direction, distance);
          if (segmentWalkable(position.current, next)) { destination = next; break; }
        }
      }
      destination.y = EYE;
      exitTarget.current = destination;
      const levelDirection = new Vector3(gaze.x, 0, gaze.z).normalize();
      if (levelDirection.lengthSq() < 0.01) levelDirection.set(0, 0, -1);
      exitLook.current = destination.clone().addScaledVector(levelDirection, 7);
    }

    previousExhibit.current = selected;
    lastSelected.current = nextId;
    // Only a different selection starts navigation: changing zoom must not.
  }, [selected?.id]);

  useEffect(() => {
    if (returnHome === lastHome.current) return;
    lastHome.current = returnHome;
    travelWaypoints.current = [];
    travelTargetId.current = null;
    travelVelocity.current = 0;
    // Reuse the retreat already prepared by deselection, if needed.
    const oldExhibit = previousExhibit.current;
    const existingRetreat = retreatTarget.current ?? exitTarget.current;
    retreatTarget.current = null;
    pendingTravel.current = null;
    inspecting.current = false;
    frontPreview.current = false;
    previousExhibit.current = null;
    lastSelected.current = null;
    homeRoute.current = [];
    homeAfterExit.current = false;
    exitTarget.current = null;
    exitLook.current = null;
    if (!walkable(position.current.x, position.current.z)) {
      const safe = oldExhibit && oldExhibit.slotKind !== 'wall'
        ? safeRetreatFromExhibit(oldExhibit, position.current)
        : existingRetreat;
      if (oldExhibit && !retreatFromSlot.current) retreatFromSlot.current = oldExhibit.slotId ?? null;
      if (safe && walkable(safe.x, safe.z) && segmentWalkable(position.current, safe, retreatFromSlot.current ?? undefined)) {
        exitTarget.current = safe.clone().setY(EYE);
        homeAfterExit.current = true;
      }
    } else {
      retreatFromSlot.current = null;
      homeRoute.current = findTravelRoute(position.current, ENTRANCE);
    }
  }, [returnHome]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const smooth = reducedMotion ? 1 : 1 - Math.exp(-3.0 * dt);
    const zoomSmooth = reducedMotion ? 1 : 1 - Math.exp(-ZOOM_SMOOTHING * dt);
    if (resetViewToken !== lastResetToken.current) {
      lastResetToken.current = resetViewToken;
      if (selected && selected.slotKind !== 'wall' && initialView.current) {
        resettingView.current = true;
        manualOrbit.current = true;
        frontPreview.current = false;
        lookDrag.current.yaw = 0;
        lookDrag.current.pitch = 0;
        orbitAngle.current = initialView.current.angle;
      }
    }
    const walking = moveEnabled && ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].some((key) => keys.has(key));

    /**
     * Allow very close details without changing the camera field of view. Only update the
     * projection when the actual near value changes.
     */
    const newNear = selected && selected.slotKind !== 'wall' ? CLOSE_CAMERA_NEAR : NORMAL_CAMERA_NEAR;
    if ((camera instanceof PerspectiveCamera || camera instanceof OrthographicCamera) &&
      Math.abs(camera.near - newNear) > 0.0001) {
      camera.near = newNear;
      camera.updateProjectionMatrix();
    }

    // Let walking interrupt the exit as soon as the camera is clear of furniture.
    if (walking && exitTarget.current && !selected && walkable(position.current.x, position.current.z)) {
      retreatFromSlot.current = null;
      exitTarget.current = null;
      exitLook.current = null;
      homeAfterExit.current = false;
      alignFreeLook();
    }
    if (walking && homeRoute.current.length) {
      homeRoute.current = [];
      alignFreeLook();
    }

    if (retreatTarget.current && pendingTravel.current) {
      const destination = retreatTarget.current;
      const remaining = position.current.distanceTo(destination);
      const step = Math.min(remaining, RETREAT_SPEED * dt);
      if (remaining > 0.001) {
        const candidate = position.current.clone().lerp(destination, step / remaining);
        if (segmentWalkable(position.current, candidate, retreatFromSlot.current ?? undefined)) {
          position.current.copy(candidate);
        } else {
          pendingTravel.current = null;
          retreatTarget.current = null;
          inspecting.current = false;
          alignFreeLook();
        }
      }
      // Maintain a natural view toward the next work while stepping out.
      if (pendingTravel.current) {
        const target = inspectionLook(pendingTravel.current);
        lookAt.current.lerp(target, 1 - Math.exp(-2.1 * dt));
        if (position.current.distanceTo(destination) <= 0.03 &&
          walkable(destination.x, destination.z) &&
          segmentWalkable(position.current, destination, retreatFromSlot.current ?? undefined)) {
          position.current.copy(destination);
          const next = pendingTravel.current;
          pendingTravel.current = null;
          retreatTarget.current = null;
          retreatFromSlot.current = null;
          startTravel(next);
        }
      }
    }

    else if (
      selected && inspecting.current &&
      travelTargetId.current === selected.id &&
      travelWaypoints.current.length > 0
    ) {
      const waypoint = travelWaypoints.current[0];
      const dx = waypoint.x - position.current.x;
      const dz = waypoint.z - position.current.z;
      const remaining = Math.hypot(dx, dz);
      const isFinal = travelWaypoints.current.length === 1;
      const targetSpeed = isFinal
        ? TRAVEL_SPEED * MathUtils.clamp(remaining / TRAVEL_SLOW_RADIUS, 0.12, 1)
        : TRAVEL_SPEED;
      travelVelocity.current = MathUtils.damp(travelVelocity.current, targetSpeed, 4.5, dt);
      const step = Math.min(remaining, travelVelocity.current * dt);

      if (remaining > 0.001 && step > 0) {
        const candidate = new Vector3(
          position.current.x + (dx / remaining) * step,
          EYE,
          position.current.z + (dz / remaining) * step
        );
        if (segmentWalkable(position.current, candidate)) {
          position.current.x = candidate.x;
          position.current.z = candidate.z;
        } else {
          travelWaypoints.current = [];
          travelTargetId.current = null;
          inspecting.current = false;
          alignFreeLook();
        }
      }
      position.current.y = MathUtils.damp(position.current.y, EYE, 4.5, dt);
      lookAt.current.lerp(inspectionLook(selected), 1 - Math.exp(-2.1 * dt));

      if (Math.hypot(waypoint.x - position.current.x, waypoint.z - position.current.z) <= 0.001 && travelTargetId.current === selected.id) {
        travelWaypoints.current.shift();
        if (!travelWaypoints.current.length) {
          travelTargetId.current = null;
          travelVelocity.current = 0;
          orbitAngle.current = Math.atan2(
            position.current.x - selected.position[0],
            position.current.z - selected.position[2]
          );
          lookDrag.current.yaw = 0;
          lookDrag.current.pitch = 0;
          renderedOrbitAngle.current = orbitAngle.current;
          renderedOrbitPitch.current = 0;
          manualOrbit.current = false;
          previewHold.current = 0;
          captureInitialView(selected);
        }
      }
    }

    else if (selected && inspecting.current) {
      if (selected.slotKind === 'wall') {
        const targetPosition = preferredViewingPosition(selected, zoomSettings.current.paintingZoom);
        targetPosition.y = 3.85;
        position.current.lerp(targetPosition, smooth);
      } else {
        if (!initialView.current) captureInitialView(selected);
        const initial = initialView.current!;
        const zoom = MathUtils.clamp(zoomSettings.current.floorZoom, MIN_FLOOR_ZOOM, MAX_FLOOR_ZOOM);
        const zoomChanged = Math.abs(zoom - lastFloorZoom.current) > 0.0001;
        lastFloorZoom.current = zoom;
        const fraction = (zoom - MIN_FLOOR_ZOOM) / (MAX_FLOOR_ZOOM - MIN_FLOOR_ZOOM);
        const requestedRadius = MathUtils.lerp(Math.min(MIN_FLOOR_ZOOM, initial.radius), initial.radius, fraction);

        /**
         * Freeze the automatic orbit when the visitor zooms or drags. This prevents backing out on
         * a different axis than zooming in.
         */
        if (zoomChanged || Math.abs(lookDrag.current.yaw) > 0.0001 ||
          Math.abs(lookDrag.current.pitch) > 0.0001) {
          manualOrbit.current = true;
          frontPreview.current = false;
          if (!resettingView.current && zoomChanged && Math.abs(lookDrag.current.yaw) < 0.0001) {
            orbitAngle.current = renderedOrbitAngle.current;
          }
        }
        if (resettingView.current && (Math.abs(lookDrag.current.yaw) > 0.0001 ||
          Math.abs(lookDrag.current.pitch) > 0.0001)) {
          resettingView.current = false;
        }
        if (frontPreview.current) {
          previewHold.current += dt;
          if (previewHold.current > 1.7) frontPreview.current = false;
        } else if (!reducedMotion && !manualOrbit.current) {
          orbitAngle.current += dt * INSPECTION_ORBIT_SPEED * MathUtils.smoothstep(
            currentFloorRadius.current, ORBIT_PAUSE_DISTANCE, ORBIT_FULL_SPEED_DISTANCE
          );
        }

        const minElevation = Math.min(initial.elevation, minimumInspectionElevation(selected, initial.radius));
        const wantedAngle = resettingView.current ? initial.angle : orbitAngle.current + lookDrag.current.yaw;
        const wantedElevation = resettingView.current ? initial.elevation : MathUtils.clamp(
          initial.elevation + lookDrag.current.pitch * INSPECTION_PITCH_MULTIPLIER,
          minElevation, INSPECTION_MAX_ELEVATION
        );
        const angleBlend = reducedMotion ? 1 : 1 - Math.exp(-INSPECTION_ANGLE_SMOOTHING * dt);
        const angleError = shortestAngle(renderedOrbitAngle.current, wantedAngle);
        const elevationError = wantedElevation - renderedOrbitPitch.current;
        const nextAngle = renderedOrbitAngle.current + MathUtils.clamp(
          angleError * angleBlend, -INSPECTION_ANGLE_SPEED * dt, INSPECTION_ANGLE_SPEED * dt
        );
        const nextElevation = renderedOrbitPitch.current + MathUtils.clamp(
          elevationError * angleBlend, -INSPECTION_ANGLE_SPEED * dt, INSPECTION_ANGLE_SPEED * dt
        );
        // Reset rotates toward the initial view before backing out, avoiding a zoom-out that rises high over the display case.
        const aligningReset = resettingView.current &&
          (Math.abs(angleError) > 0.008 || Math.abs(elevationError) > 0.008);
        const radiusGoal = resettingView.current
          ? (aligningReset ? currentFloorRadius.current : initial.radius)
          : requestedRadius;
        const nextRadius = MathUtils.lerp(currentFloorRadius.current, radiusGoal, zoomSmooth);

        const tryPose = (angle: number, elevation: number, radius: number) => {
          const candidate = inspectionPosition(selected, angle, radius, elevation);
          if (!segmentWalkable(position.current, candidate, selected.slotId)) return false;
          position.current.copy(candidate);
          renderedOrbitAngle.current = angle;
          renderedOrbitPitch.current = elevation;
          currentFloorRadius.current = radius;
          return true;
        };

        // Interpolate spherical coordinates only, not Cartesian position a second time. Commit radius and angles only after a valid step.
        if (!tryPose(nextAngle, nextElevation, nextRadius)) {
          if (aligningReset) {
            // If a neighboring case blocks the reset turn, move inward first.
            tryPose(renderedOrbitAngle.current, renderedOrbitPitch.current,
              MathUtils.lerp(currentFloorRadius.current, Math.min(0.95, currentFloorRadius.current), zoomSmooth));
          } else {
            // Allow radial zoom independently of an obstructed orbit.
            tryPose(renderedOrbitAngle.current, renderedOrbitPitch.current, nextRadius);
          }
        }
        if (resettingView.current &&
          Math.abs(shortestAngle(renderedOrbitAngle.current, initial.angle)) < 0.008 &&
          Math.abs(renderedOrbitPitch.current - initial.elevation) < 0.008 &&
          Math.abs(currentFloorRadius.current - initial.radius) < 0.008 &&
          tryPose(initial.angle, initial.elevation, initial.radius)) {
          resettingView.current = false;
          orbitAngle.current = initial.angle;
          lookDrag.current.yaw = 0;
          lookDrag.current.pitch = 0;

          /**
           * Reset restores the original automatic inspection mode. Resume orbit only AFTER the
           * reset pose has been reached.
           */
          lastFloorZoom.current = zoom;
          frontPreview.current = false;
          previewHold.current = 0;
          manualOrbit.current = false;
        }
      }
      lookAt.current.lerp(inspectionLook(selected), smooth);
    }

    else if (exitTarget.current) {
      const target = exitTarget.current;
      const exitSmooth = reducedMotion ? 1 : 1 - Math.exp(-EXIT_SMOOTHING * dt);
      const next = position.current.clone().lerp(target, exitSmooth);
      if (segmentWalkable(position.current, next, retreatFromSlot.current ?? undefined)) {
        position.current.copy(next);
      }
      if (exitLook.current) lookAt.current.lerp(exitLook.current, exitSmooth);
      if (
        position.current.distanceTo(target) < EXIT_POSITION_TOLERANCE &&
        (!exitLook.current || lookAt.current.distanceTo(exitLook.current) < EXIT_LOOK_TOLERANCE) &&
        walkable(target.x, target.z) &&
        segmentWalkable(position.current, target, retreatFromSlot.current ?? undefined)
      ) {
        position.current.copy(target);
        if (exitLook.current) lookAt.current.copy(exitLook.current);
        exitTarget.current = null;
        exitLook.current = null;
        retreatFromSlot.current = null;
        if (homeAfterExit.current) {
          homeAfterExit.current = false;
          homeRoute.current = findTravelRoute(position.current, ENTRANCE);
        }
        alignFreeLook();
      }
    }
    else if (homeRoute.current.length > 0) {
      const waypoint = homeRoute.current[0];
      const distance = position.current.distanceTo(waypoint);
      const step = Math.min(distance, TRAVEL_SPEED * dt);
      const next = distance > 0.0001
        ? position.current.clone().lerp(waypoint, step / distance)
        : waypoint.clone();
      if (segmentWalkable(position.current, next)) {
        position.current.copy(next);
        if (position.current.distanceTo(waypoint) < 0.0001) homeRoute.current.shift();
      } else {
        homeRoute.current = [];
      }
      lookAt.current.lerp(new Vector3(0, 2.2, 0), smooth);
      if (!homeRoute.current.length) alignFreeLook();
    }

    else {
      if (moveEnabled) {
        if (keys.has('KeyA') || keys.has('ArrowLeft')) lookDrag.current.yaw += dt;
        if (keys.has('KeyD') || keys.has('ArrowRight')) lookDrag.current.yaw -= dt;
        heading.current = MathUtils.damp(heading.current, lookDrag.current.yaw, 9, dt);
        const movement = +(keys.has('KeyW') || keys.has('ArrowUp')) -
          +(keys.has('KeyS') || keys.has('ArrowDown'));
        if (movement) {
          const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.7 : 2.35;
          const forward = new Vector3(Math.sin(-heading.current), 0, -Math.cos(heading.current));
          const next = position.current.clone().addScaledVector(forward, movement * speed * dt);
          if (walkable(next.x, position.current.z)) position.current.x = next.x;
          if (walkable(position.current.x, next.z)) position.current.z = next.z;
        }
      }
      position.current.y = MathUtils.damp(position.current.y, EYE, 7, dt);
      const desiredLook = new Vector3(
        position.current.x + Math.sin(-heading.current) * 7,
        position.current.y + Math.tan(lookDrag.current.pitch) * 6,
        position.current.z - Math.cos(heading.current) * 7
      );
      lookAt.current.lerp(desiredLook, Math.min(1, dt * 11));
    }

    camera.position.copy(position.current);
    camera.lookAt(lookAt.current);
  });

  return null;
}
