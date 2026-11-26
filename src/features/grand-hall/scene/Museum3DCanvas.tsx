/** React Three Fiber canvas and museum interaction orchestration. */

import {
  Suspense,
  useCallback,
  useRef,
  useState,
  type PointerEvent,
  type MouseEvent,
} from 'react';

import { Canvas } from '@react-three/fiber';

import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  SRGBColorSpace,
  MathUtils,
} from 'three';

import type {
  MuseumSceneDefinition,
} from '../../../types/museum3d';

import { MuseumArchitecture } from './MuseumArchitecture';
import { MuseumCameraController } from './MuseumCameraController';

import {
  MuseumDisplaySlot,
  MuseumExhibit,
} from './MuseumArtifacts';

import { FLOOR_SLOTS, slotById } from '../../../services/gallerySlots';


// Free walking mouse sensitivity.
const WALK_YAW_SENSITIVITY = 0.0035;
const WALK_PITCH_SENSITIVITY = 0.002;

// Free walking vertical viewing limits.
const WALK_MIN_PITCH = -0.5;
const WALK_MAX_PITCH = 0.5;

// Floor-artifact inspection sensitivity.
const INSPECTION_YAW_SENSITIVITY = 0.005;
const INSPECTION_PITCH_SENSITIVITY = 0.003;

/* These are input limits. MuseumCameraController applies the final elevation limits. */
const INSPECTION_MIN_PITCH = -0.5;
const INSPECTION_MAX_PITCH = 0.5;

// Slightly reduce rotation sensitivity at extreme close-up.
const MIN_CLOSEUP_SENSITIVITY = 0.55;

/* Distance the pointer must move before a click becomes an intentional camera drag. */
const DRAG_THRESHOLD = 3;


interface Props {
  scene: MuseumSceneDefinition;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEmptySlot?: (id: string) => void;
  createMode?: boolean;
  selectableSlotIds?: string[];
  activeSlotId?: string | null;
  homeToken: number;
  reducedMotion: boolean;

  // Painting inspection distance.
  paintingZoom?: number;

  // Floor exhibit inspection distance.
  floorZoom?: number;

  // Incrementing this token restores the default inspection orientation and distance.
  resetViewToken?: number;
}


export function Museum3DCanvas({
  scene,
  selectedId,
  onSelect,
  onEmptySlot,
  createMode = false,
  selectableSlotIds = [],
  activeSlotId = null,
  homeToken,
  reducedMotion,
  paintingZoom = 3.35,
  floorZoom = 3.35,
  resetViewToken = 0,
}: Props) {


  /* Slot placement is resolved once in museumSceneBuilder. */

  const arrangedExhibits = scene.exhibits;

  const chosenExhibit = arrangedExhibits.find(exhibit => exhibit.id === selectedId) ?? null;
  // Camera-only focal point for an empty display. No object is created here.
  const emptyFocusSlot = activeSlotId ? slotById(activeSlotId) : undefined;
  const selected = chosenExhibit ?? (emptyFocusSlot ? {
    id: `focus-${emptyFocusSlot.id}`, title: 'Empty display',
    description: '', story: '',
    position: [...emptyFocusSlot.position] as [number, number, number],
    slotId: emptyFocusSlot.id, slotKind: emptyFocusSlot.kind,
  } : null);

  const inspectingPainting =
    selected?.slotKind === 'wall';

  const inspectingFloorArtifact =
    selected !== null &&
    selected.slotKind !== 'wall';


  const lookDrag = useRef({
    yaw: 0,
    pitch: 0,
  });

  const down = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    pointerId: number;
  } | null>(null);

  const [dragging, setDragging] = useState(false);

  // Prevent an intentional drag from accidentally selecting or resetting an artifact.
  const didDrag = useRef(false);


  const [hoveredId, setHoveredId] =
    useState<string | null>(null);

  const [bounds, setBounds] =
    useState<
      Record<string, [number, number, number]>
    >({});

  const handleMeasure = useCallback(
    (
      id: string,
      next: [number, number, number]
    ) => {
      setBounds((previous) => {
        const prior = previous[id];

        // Avoid triggering a render when the exhibit dimensions have not changed.
        if (
          prior &&
          prior.every(
            (value, i) =>
              Math.abs(value - next[i]) < 0.002
          )
        ) {
          return previous;
        }

        return {
          ...previous,
          [id]: next,
        };
      });
    },
    []
  );


  const onPointerDown = (
    event: PointerEvent<HTMLDivElement>
  ) => {

    /* Only use the primary mouse button for camera dragging. Touch and pen input remain supported. */
    if (
      event.pointerType === 'mouse' &&
      event.button !== 0
    ) {
      return;
    }

    if (!event.isPrimary) {
      return;
    }

    didDrag.current = false;

    down.current = {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      pointerId: event.pointerId,
    };
  };


  const onPointerMove = (
    event: PointerEvent<HTMLDivElement>
  ) => {

    const pointer = down.current;

    if (
      !pointer ||
      pointer.pointerId !== event.pointerId
    ) {
      return;
    }

    // Paintings remain in their straight-on inspection mode.
    if (inspectingPainting) {
      return;
    }

    const dx =
      event.clientX - pointer.x;

    const dy =
      event.clientY - pointer.y;

    const totalDistance = Math.hypot(
      event.clientX - pointer.startX,
      event.clientY - pointer.startY
    );

    // Distinguish clicking from intentional dragging.
    if (
      !didDrag.current &&
      totalDistance < DRAG_THRESHOLD
    ) {
      return;
    }

    if (!didDrag.current) {
      didDrag.current = true;
      setDragging(true);
    }


    if (inspectingFloorArtifact) {

      // As the camera gets very close, make manual rotation slightly more precise.
      const zoomFactor = MathUtils.clamp(
        floorZoom / 3.35,
        MIN_CLOSEUP_SENSITIVITY,
        1
      );

      // Horizontal rotation around the object.
      lookDrag.current.yaw -=
        dx *
        INSPECTION_YAW_SENSITIVITY *
        zoomFactor;

      /* Vertical pointer motion is converted into a constrained spherical orbit by the camera controller. */
      lookDrag.current.pitch = MathUtils.clamp(
        lookDrag.current.pitch -
        dy *
        INSPECTION_PITCH_SENSITIVITY *
        zoomFactor,

        INSPECTION_MIN_PITCH,
        INSPECTION_MAX_PITCH
      );

    }


    else {

      // Preserve free-look input while no exhibit is being inspected.
      lookDrag.current.yaw -=
        dx * WALK_YAW_SENSITIVITY;

      lookDrag.current.pitch = MathUtils.clamp(
        lookDrag.current.pitch -
        dy * WALK_PITCH_SENSITIVITY,

        WALK_MIN_PITCH,
        WALK_MAX_PITCH
      );

    }

    down.current = {
      ...pointer,
      x: event.clientX,
      y: event.clientY,
    };
  };


  const end = () => {
    down.current = null;
    setDragging(false);
  };


  const handleClickCapture = (
    event: MouseEvent<HTMLDivElement>
  ) => {
    if (!didDrag.current) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    didDrag.current = false;
  };

  // Additional selection protection for R3F events.
  const handleSelect = (id: string) => {

    if (didDrag.current) {
      return;
    }

    // Clicking the currently inspected artifact should not reset its zoom or orbit angle.
    if (id === selectedId) {
      return;
    }

    onSelect(id);
  };

  const handleEmptySlot = (id: string) => {
    if (didDrag.current) return;
    onEmptySlot?.(id);
  };


  return (
    <div
      className={
        `museum3d-canvas-container${dragging
          ? ' museum3d-dragging'
          : ''
        }`
      }

      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onClickCapture={handleClickCapture}

      style={{
        touchAction: 'none',
      }}
    >
      <Canvas

        shadows={{
          enabled: true,
          type: PCFShadowMap,
        }}

        dpr={[1, 1.5]}

        camera={{
          position: [0, 1.72, 7.15],
          fov: 66,
          near: 0.08,
          far: 160,
        }}

        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
          outputColorSpace: SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>

          {/* ================================================ */}
          {/* MUSEUM ARCHITECTURE                              */}
          {/* ================================================ */}

          <MuseumArchitecture
            theme={scene.theme}
            exhibits={arrangedExhibits}
            selectedId={selectedId}
            onSelect={handleSelect}
            onEmptySelect={onEmptySlot ? handleEmptySlot : undefined}
            selectableSlotIds={selectableSlotIds}
            createMode={createMode}
            activeSlotId={activeSlotId}
          />

          {/* ================================================ */}
          {/* PERMANENT DISPLAY SLOTS                          */}
          {/* ================================================ */}

          {/* Every case and platform exists independently of the artifacts placed inside it. */}

          {FLOOR_SLOTS.map((slot) => {

            const exhibit =
              arrangedExhibits.find(
                (item) => item.slotId === slot.id
              );

            const isSelected =
              exhibit !== undefined &&
              exhibit.id === selectedId;

            const isActive =
              exhibit !== undefined &&
              (
                exhibit.id === hoveredId ||
                isSelected
              );

            return (
              <MuseumDisplaySlot
                key={slot.id}
                slot={slot}
                exhibit={exhibit}

                bounds={
                  exhibit
                    ? bounds[exhibit.id]
                    : undefined
                }

                active={isActive || (createMode && !exhibit && selectableSlotIds.includes(slot.id)) || activeSlotId === slot.id}
                selectedForCreation={activeSlotId === slot.id}
                createMode={createMode && selectableSlotIds.includes(slot.id)}

                selected={isSelected}

                onEmptySelect={onEmptySlot && selectableSlotIds.includes(slot.id) ? handleEmptySlot : undefined}
                floorZoom={
                  isSelected
                    ? floorZoom
                    : 3.35
                }
              />
            );
          })}

          {/* ================================================ */}
          {/* MUSEUM ARTIFACTS                                 */}
          {/* ================================================ */}

          {arrangedExhibits.map((exhibit) => (
            <MuseumExhibit
              key={exhibit.id}
              exhibit={exhibit}
              theme={scene.theme}

              selected={
                exhibit.id === selectedId
              }

              onSelect={handleSelect}

              onHover={setHoveredId}

              measuredBounds={
                bounds[exhibit.id]
              }

              onMeasure={handleMeasure}
            />
          ))}

          {/* ================================================ */}
          {/* CAMERA NAVIGATION AND 3D INSPECTION             */}
          {/* ================================================ */}

          <MuseumCameraController
            selected={selected}
            returnHome={homeToken}
            moveEnabled={!reducedMotion}
            reducedMotion={reducedMotion}
            lookDrag={lookDrag}
            paintingZoom={paintingZoom}
            floorZoom={floorZoom}
            resetViewToken={resetViewToken}
          />

        </Suspense>
      </Canvas>
    </div>
  );
}
