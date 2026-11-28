/** Grand Hall page: exploration, creation studio, and exhibit interactions. */

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Eye, Home, Landmark,
  Map, MousePointer2, Sparkles, X, ZoomIn, ZoomOut, Keyboard, RotateCcw, MessageCircle, PenTool,
} from 'lucide-react';

import { creationKind, displayOptions, isCompatible, type CreationKind } from '../../services/displayRules';
import { GALLERY_SLOTS } from '../../services/gallerySlots';
import type { MuseumItem } from '../../types/world';
import { LivingCurator } from '../../components/LivingCurator';
import { MuseumStudio, type ExhibitPreview } from './MuseumStudio';
import type { MuseumWorld } from '../../types/world';
import { worldDisplayTitle } from '../../services/worldPresentation';
import type { Page } from '../../types/page';
import type { MuseumSceneDefinition } from '../../types/museum3d';
import { Museum3DCanvas } from './scene/Museum3DCanvas';
import { isArtworkTextureCached, preloadArtworkTexture } from './scene/useSafeArtworkTexture';
import { buildRoomScene, SAMPLE_MUSEUM_3D } from '../../services/museumSceneBuilder';

interface Props {
  world?: MuseumWorld | null;
  go: (page: Page) => void;
  start: () => void;
  onCreate?: (roomId: string, input: { title: string; description: string; story: string; type: CreationKind; slotId: string; scale: number; brightness: number; rotation: number; imageUrl?: string }) => string | undefined;
  onPatch?: (roomId: string, itemId: string, patch: Partial<MuseumItem>) => void;
  onRenameGallery?: (roomId: string, title: string) => void;
  onRenameWorld?: (title: string) => void;
  initialCreation?: 'artifact' | 'painting' | null;
  initialRoomId?: string | null;
  saveState?: string;
  entranceComplete?: boolean;
}


// Wall painting inspection distance bounds.
const DEFAULT_PAINTING_ZOOM = 3.35;
const MIN_PAINTING_ZOOM = 1.7;
const MAX_PAINTING_ZOOM = 4.6;
const PAINTING_ZOOM_STEP = 0.35;

/** Floor inspection keeps the camera within the same limits enforced by MuseumCameraController. */
const DEFAULT_FLOOR_ZOOM = 3.35;
const MIN_FLOOR_ZOOM = 0.35;
const MAX_FLOOR_ZOOM = DEFAULT_FLOOR_ZOOM;
const FLOOR_ZOOM_STEP = 0.25;

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function Explore3DPage({ world, go, onCreate, onPatch, onRenameWorld, initialCreation, initialRoomId, saveState = '', entranceComplete = true }: Props) {
  const scenes = useMemo<MuseumSceneDefinition[]>(
    () => world
      ? world.rooms.map((room) => buildRoomScene(room, world))
      : [SAMPLE_MUSEUM_3D],
    [world]
  );

  const worldItemCount = world?.rooms.reduce((sum, room) => sum + room.items.length, 0) ?? 0;
  const [roomIndex, setRoomIndex] = useState(() => initialRoomId ? Math.max(0, world?.rooms.findIndex(r => r.id === initialRoomId) ?? 0) : 0);
  const [studioMode, setStudioMode] = useState<'explore' | 'create' | 'curate'>(
    initialCreation ? 'create' : world && worldItemCount === 0 ? 'curate' : 'explore'
  );
  const [curatorOpen, setCuratorOpen] = useState(false);
  const [creationStep, setCreationStep] = useState<'imagine' | 'review' | 'place'>('imagine');
  const [creationKindValue, setCreationKindValue] = useState<CreationKind>('artifact');
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [editingWorldName, setEditingWorldName] = useState(false);
  const [worldName, setWorldName] = useState(world ? worldDisplayTitle(world) : '');
  const [draftPreview, setDraftPreview] = useState<ExhibitPreview | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [homeToken, setHomeToken] = useState(0);
  const [showMap, setShowMap] = useState(false);
  const [showGuide, setShowGuide] = useState(
    () => typeof window !== 'undefined' &&
      window.localStorage.getItem('museum3d-first-tour-v2') !== 'complete'
  );
  const [paintingZoom, setPaintingZoom] = useState(DEFAULT_PAINTING_ZOOM);
  const [floorZoom, setFloorZoom] = useState(DEFAULT_FLOOR_ZOOM);
  const [resetViewToken, setResetViewToken] = useState(0);
  const [webGL] = useState(supportsWebGL);
  const [reducedMotion] = useState(
    () => typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const baseScene = scenes[roomIndex] || scenes[0];
  // A temporary exhibit is rendered in its chosen location during review, but is NOT added to room.items or sent to Firestore until the visitor places it.
  const scene = useMemo<MuseumSceneDefinition | undefined>(() => {
    if (!baseScene || !draftPreview || !world) return baseScene;
    const room = world.rooms[roomIndex];
    if (!room || baseScene.exhibits.some(exhibit => exhibit.slotId === draftPreview.slotId)) return baseScene;
    const previewItem: MuseumItem = {
      id: 'promanance-uncommitted-preview', title: draftPreview.title,
      description: draftPreview.description, story: draftPreview.story,
      displayType: draftPreview.type, symbol: '✧', createdAt: Date.now(),
      slotId: draftPreview.slotId, scale: draftPreview.scale, brightness: draftPreview.brightness, rotation: draftPreview.rotation,
      ...(draftPreview.imageUrl ? { imageUrl: draftPreview.imageUrl } : {}),
    };
    return buildRoomScene({ ...room, items: [...room.items, previewItem] }, world);
  }, [baseScene, draftPreview, roomIndex, world]);
  // Prepare saved artwork before exposing the gallery. The exact same cached textures are subsequently reused by the wall and floor exhibit renderers.
  const savedArtworkUrls = useMemo(
    () => [...new Set((baseScene?.exhibits ?? [])
      .map(exhibit => exhibit.imageUrl)
      .filter((url): url is string => Boolean(url)))],
    [baseScene],
  );
  const artworkSignature = JSON.stringify(savedArtworkUrls);
  const [artworkLoad, setArtworkLoad] = useState<{
    signature: string;
    finished: boolean;
    failedUrls: string[];
  }>({ signature: '', finished: false, failedUrls: [] });
  const [artworkRetry, setArtworkRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (savedArtworkUrls.length === 0) {
      setArtworkLoad({ signature: artworkSignature, finished: true, failedUrls: [] });
      return;
    }
    if (savedArtworkUrls.every(isArtworkTextureCached)) {
      setArtworkLoad({ signature: artworkSignature, finished: true, failedUrls: [] });
      return;
    }

    setArtworkLoad({ signature: artworkSignature, finished: false, failedUrls: [] });
    const prepare = async () => {
      const results = await Promise.allSettled(
        savedArtworkUrls.map(async url => {
          // Retry transient networking failures, but do not block indefinitely.
          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              await preloadArtworkTexture(url);
              return;
            } catch (error) {
              if (attempt === 2) throw error;
              await new Promise<void>(resolve => setTimeout(resolve, 500 * (attempt + 1)));
            }
          }
        }),
      );
      if (cancelled) return;
      const failedUrls = savedArtworkUrls.filter((_, index) => results[index].status === 'rejected');
      setArtworkLoad({ signature: artworkSignature, finished: true, failedUrls });
      if (failedUrls.length > 0) {
        console.warn(`[Museum artwork] ${failedUrls.length} saved image(s) could not be loaded.`);
      }
    };
    void prepare();
    return () => { cancelled = true; };
  }, [artworkSignature, artworkRetry]);

  const artworkPreparing = savedArtworkUrls.some(url => !isArtworkTextureCached(url)) &&
    (artworkLoad.signature !== artworkSignature || !artworkLoad.finished);
  const artworkFailedCount = artworkLoad.signature === artworkSignature
    ? artworkLoad.failedUrls.length : 0;

  const activeRoom = world?.rooms[roomIndex];
  useEffect(() => {
    if (studioMode === 'curate' && draftPreview && selectedId &&
      activeRoom?.items.some(item => item.id === selectedId)) {
      setDraftPreview(null);
    }
  }, [activeRoom, selectedId, studioMode, draftPreview]);
  const selected = scene?.exhibits.find((exhibit) => exhibit.id === selectedId) || null;
  const selectedItem = world?.rooms.flatMap(room => room.items).find(item => item.id === selectedId);
  const isExplore = studioMode === 'explore';
  const inspectingPainting = selected?.slotKind === 'wall';
  const inspectingFloorArtifact = selected !== null && selected.slotKind !== 'wall';

  const selectedCuratedItem = activeRoom?.items.find(item => item.id === selectedId) ?? null;
  const selectedCuratedKind = selectedCuratedItem ? creationKind(selectedCuratedItem) : null;
  const selectedCuratedIsPainting = selectedCuratedKind === 'painting';


  const resetZoom = () => {
    setPaintingZoom(DEFAULT_PAINTING_ZOOM);
    setFloorZoom(DEFAULT_FLOOR_ZOOM);
  };

  // Reset distance AND orientation, even when already at default distance.
  const resetArtifactView = () => {
    setFloorZoom(DEFAULT_FLOOR_ZOOM);
    setResetViewToken((value) => value + 1);
  };

  const zoomPaintingIn = () => setPaintingZoom((value) =>
    Math.max(MIN_PAINTING_ZOOM, Number((value - PAINTING_ZOOM_STEP).toFixed(2)))
  );
  const zoomPaintingOut = () => setPaintingZoom((value) =>
    Math.min(MAX_PAINTING_ZOOM, Number((value + PAINTING_ZOOM_STEP).toFixed(2)))
  );

  const zoomFloorIn = () => setFloorZoom((value) =>
    Math.max(MIN_FLOOR_ZOOM, Number((value - FLOOR_ZOOM_STEP).toFixed(2)))
  );
  const zoomFloorOut = () => setFloorZoom((value) =>
    Math.min(MAX_FLOOR_ZOOM, Number((value + FLOOR_ZOOM_STEP).toFixed(2)))
  );

  const stopInspection = () => {
    setSelectedId(null);
    resetZoom();
  };

  const select = (id: string) => {
    if (studioMode === 'create') return; // Keep the placement workspace open.
    setActiveSlotId(null);
    setSelectedId(id);
    resetZoom();
    setShowGuide(false);
  };

  const focusExhibit = (id: string) => {
    const targetRoom = world?.rooms.findIndex(room => room.items.some(item => item.id === id)) ?? -1;
    if (targetRoom < 0) return;
    if (targetRoom !== roomIndex) {
      setRoomIndex(targetRoom);
      setHomeToken(value => value + 1);
    }
    select(id);
  };

  const chooseRoom = (next: number) => {
    setDraftPreview(null);
    setActiveSlotId(null);
    setRoomIndex(next);
    setSelectedId(null);
    setHomeToken((value) => value + 1);
    setShowMap(false);
    setCuratorOpen(false);
    resetZoom();
  };

  const closeGuide = () => {
    setShowGuide(false);
    window.localStorage.setItem('museum3d-first-tour-v2', 'complete');
  };

  const entrance = () => {
    setDraftPreview(null);
    setActiveSlotId(null);
    setSelectedId(null);
    setHomeToken((value) => value + 1);
    resetZoom();
  };

  useEffect(() => {
    const esc = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      if (showGuide) {
        setShowGuide(false);
        window.localStorage.setItem('museum3d-first-tour-v2', 'complete');
        return;
      }
      if (showMap) {
        setShowMap(false);
        return;
      }
      if (activeSlotId) {
        setDraftPreview(null);
        setActiveSlotId(null);
        return;
      }
      if (selectedId) {
        setSelectedId(null);
        setPaintingZoom(DEFAULT_PAINTING_ZOOM);
        setFloorZoom(DEFAULT_FLOOR_ZOOM);
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [selectedId, activeSlotId, showMap, showGuide]);

  const chooseEmptySlot = (slotId: string) => {
    if (!world || !onCreate || !activeRoom || studioMode !== 'create' || creationStep !== 'place') return;
    const target = GALLERY_SLOTS.find(slot => slot.id === slotId);
    if (!target || !isCompatible(creationKindValue, target.kind)) return;
    if (baseScene?.exhibits.some(exhibit => exhibit.slotId === slotId)) return;
    setSelectedId(null);
    setActiveSlotId(slotId);
    setStudioMode('create');
    setShowGuide(false);
    setShowMap(false);
  };
  const selectableSlotIds = studioMode === 'create' && creationStep === 'place' ?
    GALLERY_SLOTS.filter(slot => isCompatible(creationKindValue, slot.kind) &&
      !baseScene?.exhibits.some(item => item.slotId === slot.id)).map(slot => slot.id) : [];
  const createInSelectedSlot = (roomId: string, input: Parameters<NonNullable<Props['onCreate']>>[1]) => {
    const createdId = onCreate?.(roomId, input);
    if (!createdId) return false;
    /**
     * Preserve the current preview until the updated world is rendered. Clearing it in the same
     * tick can make the canvas flash an empty frame.
     */
    setActiveSlotId(null);
    setSelectedId(createdId);
    setCreationStep('imagine');
    setStudioMode('curate');
    return true;
  };

  const changeMode = (mode: 'explore' | 'create' | 'curate') => {
    setDraftPreview(null);
    setActiveSlotId(null);
    setCuratorOpen(false);
    setSelectedId(null);
    resetZoom();
    setStudioMode(mode);
  };

  const back = () => go(world ? 'museum' : 'landing');

  return (
    <main className={`museum3d-page${isExplore ? ' museum3d-page-explore' : ' museum3d-page-workspace'}`}>
      <div className="museum3d-head">
        <button type="button" className="museum3d-text-action" onClick={back}>
          <ArrowLeft size={17} /> {world ? 'Your world' : 'The beginning'}
        </button>
        <div className="museum3d-head-heading">
          <span>THE MUSEUM EXPERIENCE</span>
          {editingWorldName ? (
            <form className="museum-world-rename" onSubmit={event => {
              event.preventDefault();
              if (worldName.trim()) onRenameWorld?.(worldName);
              setEditingWorldName(false);
            }}>
              <input aria-label="World name" autoFocus maxLength={100} value={worldName} onChange={event => setWorldName(event.target.value)} />
              <button type="submit">Save</button>
            </form>
          ) : <div className="museum3d-world-name">
            <h1>{world ? worldDisplayTitle(world) : 'The Museum of Impossible Things'}</h1>
            {world && !isExplore && onRenameWorld && <button type="button" title="Rename this world" aria-label="Rename this world" onClick={() => { setWorldName(worldDisplayTitle(world)); setEditingWorldName(true); }}>✎</button>}
          </div>}
        </div>
        <div className="museum3d-head-actions">
          {world && onCreate && onPatch && (
            <>
              <div className="museum3d-mode-toolbar" role="group" aria-label="Museum viewing mode">
                <button type="button" className={isExplore ? 'active' : ''} aria-pressed={isExplore} onClick={() => changeMode('explore')}><Eye size={15} /> Explore</button>
                <button type="button" className={!isExplore ? 'active' : ''} aria-pressed={!isExplore} onClick={() => changeMode('curate')}><PenTool size={15} /> Curate</button>
              </div>
              <div className={`museum3d-save-indicator${saveState === 'Saving changes…' ? ' is-saving' : ''}`} aria-live="polite">
                <span className="museum3d-save-indicator-dot" aria-hidden="true" />
                {saveState || 'Autosave enabled'}
              </div>
            </>
          )}
          <button
            type="button"
            className="museum3d-help"
            onClick={() => setShowGuide((value) => !value)}
            aria-expanded={showGuide}
          >
            <Keyboard size={17} /> <span>Guide</span>
          </button>
        </div>
      </div>

      <div className="museum3d-layout">
        <section
          className={`museum3d-stage${inspectingPainting ? ' museum3d-stage-painting' : ''}`}
          aria-label="Interactive 3D museum"
        >
          {/* One title only: the editable world name is displayed above the canvas. */}

          {webGL && scene && !artworkPreparing ? (
            <Museum3DCanvas
              key={scene.id}
              scene={scene}
              selectedId={selectedId ?? (draftPreview ? 'promanance-uncommitted-preview' : null)}
              activeSlotId={activeSlotId}
              createMode={studioMode === 'create' && creationStep === 'place'}
              selectableSlotIds={selectableSlotIds}
              onSelect={select}
              onEmptySlot={world && onCreate ? chooseEmptySlot : undefined}
              homeToken={homeToken}
              reducedMotion={reducedMotion}
              paintingZoom={paintingZoom}
              floorZoom={floorZoom}
              resetViewToken={resetViewToken}
            />
          ) : artworkPreparing ? (
            <div className="museum3d-preparing-stage" aria-hidden="true" />
          ) : (
            <div className="museum3d-fallback">
              <Landmark size={34} />
              <h2>3D preview unavailable</h2>
              <p>Your browser does not support WebGL. You can still see the illustrated exhibition.</p>
              <button type="button" onClick={() => go('preview')}>
                Open illustrated exhibition <ArrowRight size={16} />
              </button>
            </div>
          )}

          {artworkPreparing && (
            <div className="museum3d-artwork-loading" role="status" aria-live="polite">
              <span className="museum3d-artwork-spinner" aria-hidden="true" />
              <strong>Preparing your collection</strong>
              <span>Loading your saved artworks…</span>
            </div>
          )}
          {!artworkPreparing && artworkFailedCount > 0 && (
            <div className="museum3d-artwork-warning" role="status">
              {artworkFailedCount} artwork image{artworkFailedCount === 1 ? '' : 's'} could not load.
              <button type="button" onClick={() => setArtworkRetry(value => value + 1)}>Retry artwork</button>
            </div>
          )}

          {world && studioMode === 'create' && creationStep === 'place' && !activeSlotId && (
            <div className="museum3d-placement-hint" role="status" aria-live="polite">
              <Sparkles size={16} aria-hidden="true" />
              <span>Choose a green-starred display to preview your creation</span>
            </div>
          )}

          {selected && (
            <div className="museum3d-inspect-actions">
              {inspectingPainting && (
                <div className="museum3d-zoom-actions" aria-label="Painting zoom">
                  <button
                    type="button"
                    onClick={zoomPaintingOut}
                    disabled={paintingZoom >= MAX_PAINTING_ZOOM}
                    aria-label="Zoom out of painting"
                    title="Zoom out"
                  >
                    <ZoomOut size={17} />
                  </button>
                  <span>Painting view</span>
                  <button
                    type="button"
                    onClick={zoomPaintingIn}
                    disabled={paintingZoom <= MIN_PAINTING_ZOOM}
                    aria-label="Zoom into painting"
                    title="Zoom in"
                  >
                    <ZoomIn size={17} />
                  </button>
                </div>
              )}

              {inspectingFloorArtifact && (
                <div className="museum3d-zoom-actions" aria-label="Artifact zoom">
                  <button
                    type="button"
                    onClick={zoomFloorOut}
                    disabled={floorZoom >= MAX_FLOOR_ZOOM}
                    aria-label="Zoom out of artifact"
                    title="Zoom out toward original distance"
                  >
                    <ZoomOut size={17} />
                  </button>
                  <span>Artifact view</span>
                  <button
                    type="button"
                    onClick={zoomFloorIn}
                    disabled={floorZoom <= MIN_FLOOR_ZOOM}
                    aria-label="Zoom into artifact"
                    title="Examine artifact closely"
                  >
                    <ZoomIn size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={resetArtifactView}
                    aria-label="Reset artifact view"
                    title="Reset view"
                  >
                    <RotateCcw size={16} />
                  </button>
                </div>
              )}

              <button
                type="button"
                className="museum3d-exit-inspection"
                onClick={stopInspection}
              >
                <X size={16} /> Exit {inspectingPainting ? 'painting' : 'artifact'} view
                <kbd>Esc</kbd>
              </button>
            </div>
          )}

          {webGL && (
            <div className="museum3d-scene-actions">
              <button type="button" onClick={entrance}>
                <Home size={16} /> Entrance
              </button>
              {scenes.length > 1 && <button type="button" onClick={() => setShowMap(value => !value)} aria-expanded={showMap}>
                <Map size={16} /> Galleries
              </button>}
            </div>
          )}

          {isExplore && !showGuide && (
            <>
              {selected && (
                <aside className="museum-explore-label" aria-label="Selected exhibit information">
                  <div className="museum-explore-label-top">EXHIBIT IN FOCUS <button type="button" onClick={stopInspection} aria-label="Close exhibit information"><X size={15} /></button></div>
                  <h2>{selected.title}</h2>
                  <p>{selected.description}</p>
                  <details>
                    <summary>Read its fictional history</summary>
                    <p>{selected.story}</p>
                  </details>
                  {world && <button className="museum-explore-ask" type="button" onClick={() => setCuratorOpen(true)}><Sparkles size={15} /> Ask about this exhibit</button>}
                </aside>
              )}
              {world && <div className="museum-curator-dock">
                {!curatorOpen ? (
                  <button className="museum-curator-launcher" type="button" onClick={() => setCuratorOpen(true)} aria-label="Open the Living Curator">
                    <MessageCircle size={17} /> <span>Ask the Curator</span><Sparkles size={13} />
                  </button>
                ) : (
                  <aside className="museum-curator-popover" aria-label="Living Curator conversation">
                    <div className="museum-curator-popover-bar"><span>YOUR MUSEUM GUIDE</span><button type="button" onClick={() => setCuratorOpen(false)} aria-label="Close the curator"><X size={17} /></button></div>
                    <LivingCurator key={`${world.id}:${selectedItem?.id ?? 'museum'}`} world={world} item={selectedItem} onFocusExhibit={focusExhibit} />
                  </aside>
                )}
              </div>}
            </>
          )}

          {showGuide && entranceComplete && (
            <aside className="museum3d-help-panel" aria-label="First visitor controls">
              <button
                type="button"
                className="museum3d-close"
                aria-label="Close guide"
                onClick={closeGuide}
              >
                <X size={17} />
              </button>
              <span className="museum3d-guide-eyebrow">WELCOME TO THE GRAND HALL</span>
              <h3>Your visit begins here</h3>
              <p>
                Walk among impossible artworks. Select a display to examine its
                mounted illustration, or select a painting for a straight-on view.
                Use zoom controls to explore the details of each work.
              </p>
              <div className="museum3d-guide-keys">
                <div>
                  <div className="museum3d-key-row">
                    <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
                  </div>
                  <span>Walk and turn</span>
                </div>
                <div>
                  <div className="museum3d-key-row">
                    <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>
                  </div>
                  <span>Arrow controls</span>
                </div>
                <div>
                  <div className="museum3d-key-row"><kbd>Mouse</kbd></div>
                  <span>Drag to look</span>
                </div>
                <div>
                  <div className="museum3d-key-row"><kbd>Esc</kbd></div>
                  <span>Exit inspection</span>
                </div>
              </div>
              <button type="button" className="museum3d-guide-start" onClick={closeGuide}>
                Begin exploring <ArrowRight size={16} />
              </button>
            </aside>
          )}

          {showMap && scenes.length > 1 && (
            <aside className="museum3d-map-panel">
              <div className="museum3d-map-title">
                <strong>Choose a gallery</strong>
                <button
                  type="button"
                  aria-label="Close room list"
                  onClick={() => setShowMap(false)}
                >
                  <X size={16} />
                </button>
              </div>
              {scenes.map((room, i) => (
                <button
                  key={room.id}
                  type="button"
                  className={i === roomIndex ? 'active' : ''}
                  onClick={() => chooseRoom(i)}
                >
                  {room.title} <ArrowRight size={15} />
                </button>
              ))}
            </aside>
          )}
        </section>

        {!isExplore && <aside className="museum3d-sidebar" aria-label="Museum creative workspace">
          {world && onCreate && <div className="museum-workspace-navigation">
            <button type="button" onClick={() => changeMode('create')} className={studioMode === 'create' ? 'active' : ''} aria-pressed={studioMode === 'create'}><Sparkles size={15} /> Create</button>
            <button type="button" onClick={() => changeMode('curate')} className={studioMode === 'curate' ? 'active' : ''} aria-pressed={studioMode === 'curate'}><PenTool size={15} /> Arrange</button>
          </div>}
          {world && activeRoom && studioMode === 'create' && onCreate && (
            <MuseumStudio key={activeRoom.id} world={world} room={activeRoom}
              slotId={activeSlotId} onChooseSlot={chooseEmptySlot} onClose={() => { setDraftPreview(null); setActiveSlotId(null); setStudioMode('curate'); }}
              onPreview={setDraftPreview} onCreate={createInSelectedSlot}
              onPhaseChange={(step, kind) => { setCreationStep(step); setCreationKindValue(kind); if (step !== 'place') setActiveSlotId(null); }} />

          )}
          {world && studioMode === 'curate' && !activeSlotId && activeRoom && onPatch && <div className="display-curate-panel">
            <span className="display-choose-eyebrow">CURATE YOUR COLLECTION</span>
            <h2>Arrange your works.</h2>
            <p>Select an existing work to move, scale or rotate it.</p>
            <div className="display-choose-list">
              {activeRoom.items.map(item => <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} className={selectedId === item.id ? 'active' : ''}>
                <span>{item.title}</span><ArrowRight size={16} />
              </button>)}
            </div>
            {selectedCuratedItem && selectedCuratedKind && (() => {
              const item = selectedCuratedItem;
              const options = displayOptions(activeRoom, selectedCuratedKind, item.id);
              return <div className="display-curate-controls">
                <h3>{item.title}</h3>
                <label>Display <select value={item.slotId ?? ''} onChange={e => onPatch(activeRoom.id, item.id, { slotId: e.target.value })}>
                  {options.filter(option => option.compatible && option.available).map(option =>
                    <option key={option.id} value={option.id}>{option.label} · {option.id}</option>)}
                </select></label>
                <label>Brightness <input type="range" min="0" max="3" step="0.1" value={item.brightness ?? 1}
                  onChange={e => onPatch(activeRoom.id, item.id, { brightness: Number(e.target.value) })} /></label>
                {!selectedCuratedIsPainting && <>
                  <label>Size <input type="range" min="0.3" max="1" step="0.05" value={item.scale ?? 0.85}
                    onChange={e => onPatch(activeRoom.id, item.id, { scale: Number(e.target.value) })} /></label>
                  <label>Rotation <input type="range" min="-3.14" max="3.14" step="0.1" value={item.rotation ?? 0}
                    onChange={e => onPatch(activeRoom.id, item.id, { rotation: Number(e.target.value) })} /></label>
                </>}
              </div>;
            })()}
          </div>}

        </aside>}
      </div>

      <p className="museum3d-footnote">
        <MousePointer2 size={14} /> Select a work to inspect ·{' '}
        <strong>Esc</strong> exits inspection · Use zoom controls to examine details ·{' '}
        Use Entrance only to restart your visit
      </p>
    </main>
  );
}
