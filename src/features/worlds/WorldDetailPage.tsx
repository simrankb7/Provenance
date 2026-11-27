/** World details, room management, and exhibit actions. */

import { useState } from 'react';
import { ArrowLeft, Pencil, Trash2, Plus, DoorOpen, SlidersHorizontal, RefreshCw } from 'lucide-react';
import { GALLERY_SLOTS } from '../../services/gallerySlots';
import { creationKind, isCompatible, resolveRoomSlots } from '../../services/displayRules';
import { generateArtifactImage, deleteUnusedArtifactImages } from '../../services/artifactImage';
import type { MuseumWorld } from '../../types/world';
import { LivingCurator } from '../../components/LivingCurator';
import type { Page } from '../../types/page';
import { ExhibitArtworkPreview } from './ExhibitArtworkPreview';

interface WorldDetailPageProps { activeWorld: MuseumWorld; go: (next: Page) => void; trashWorld: (world: MuseumWorld) => void; addRoom: (world: MuseumWorld) => void; addItem: (world: MuseumWorld, roomId?: string) => void; updateWorld: (id: string, patch: Partial<MuseumWorld>) => void; }

export function WorldDetailPage({ activeWorld, go, trashWorld, addRoom, addItem, updateWorld }: WorldDetailPageProps) {
  const [generating, setGenerating] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState('');
  const [alternatives, setAlternatives] = useState<Record<string, string[]>>({});
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const patchItem = (roomId: string, itemId: string, patch: Record<string, unknown>) => {
    updateWorld(activeWorld.id, {
      rooms: activeWorld.rooms.map(r => r.id === roomId ? { ...r, items: r.items.map(item => item.id === itemId ? { ...item, ...patch } : item) } : r)
    });
  };
  const createImage = async (roomId: string, itemId: string, title: string, description: string) => {
    const room = activeWorld.rooms.find(r => r.id === roomId);
    const current = room?.items.find(i => i.id === itemId);
    if (!current) return;
    setGenerating(itemId); setGenerationError('');
    try {
      const imageUrl = await generateArtifactImage({ worldId: activeWorld.id, itemId, title, description, style: activeWorld.style, kind: current.displayType || 'artifact' });
      // Keep previews separate; don't change the saved exhibit until the visitor approves one.
      setAlternatives(previous => ({ ...previous, [itemId]: [...new Set([...(previous[itemId] ?? []), imageUrl])] }));
      setChosen(previous => ({ ...previous, [itemId]: imageUrl }));
    } catch (err) { setGenerationError(err instanceof Error ? err.message : String(err)); }
    finally { setGenerating(null); }
  };
  return (
    <main className="dream-page">
      <button
        className="dream-back"
        onClick={() => go('museum')}
      >
        <ArrowLeft size={16} />
        My museum
      </button>

      <div className="dream-world-banner">
        <div className="dream-eyebrow">
          YOUR WORLD · {activeWorld.style.toUpperCase()}
          {' · '}
          3D WALKTHROUGH AVAILABLE
        </div>

        <h1>{activeWorld.title}</h1>

        <p>
          {activeWorld.description ||
            activeWorld.atmosphere}
        </p>

        <div className="dream-actions">
          <button type="button" className="dream-primary small" onClick={() => go('tour')}><DoorOpen size={16} /> Walk through this world</button>
          <button
            className="dream-primary small"
            onClick={() => go('create')}
          >
            <Pencil size={16} />
            Edit world
          </button>

          <button
            className="dream-outline"
            onClick={() => trashWorld(activeWorld)}
          >
            <Trash2 size={16} />
            Move to Trash
          </button>
        </div>
      </div>

      <div className="dream-section-head">
        <h2>Galleries & display cases</h2>

        <button
          className="dream-outline"
          onClick={() => addRoom(activeWorld)}
        >
          <Plus size={16} />
          Add a room
        </button>
      </div>

      <div className="dream-rooms">
        {activeWorld.rooms.map((room, index) => (
          <section
            className="dream-room"
            key={room.id}
          >
            <div className="dream-room-title">
              <span className="dream-eyebrow">
                GALLERY {String(index + 1).padStart(2, '0')}
              </span>

              <h3>{room.title}</h3>
              <p>{room.description}</p>
            </div>

            <div className="dream-cases">
              {room.items.map(item => (
                <div
                  className="dream-case"
                  key={item.id}
                >
                  <ExhibitArtworkPreview item={item} />

                  <div className="dream-case-content">
                    <h4>{item.title}</h4>
                    {/* Museum placard and in-place curation controls */}
                    <small style={{ display: 'block', letterSpacing: '.08em', marginBottom: 8 }}>{(item.displayType || 'artifact').toUpperCase()} · {item.id.slice(0, 6).toUpperCase()}</small>
                    <p className="dream-case-description">{item.description}</p>
                    {(alternatives[item.id]?.length ?? 0) > 0 && <div className="provenance-variations">
                      <p>New artwork options — select one to save</p>
                      <div className="provenance-variation-grid">
                        {alternatives[item.id].map((url, index) => <button key={url} type="button"
                          className={chosen[item.id] === url ? 'chosen' : ''}
                          aria-pressed={chosen[item.id] === url}
                          onClick={() => setChosen(previous => ({ ...previous, [item.id]: url }))}>
                          <img src={url} alt={`New artwork option ${index + 1}`} loading="lazy" />
                          <span>{chosen[item.id] === url ? '✓ Selected' : `Option ${index + 1}`}</span>
                        </button>)}
                      </div>
                      <button type="button" className="dream-outline" onClick={() => {
                        const selected = chosen[item.id];
                        if (!selected) return;
                        patchItem(room.id, item.id, { imageUrl: selected });
                        void deleteUnusedArtifactImages(
                          [...alternatives[item.id], ...(item.imageUrl ? [item.imageUrl] : [])],
                          selected, activeWorld.id
                        );
                        setAlternatives(previous => { const next = { ...previous }; delete next[item.id]; return next; });
                        setChosen(previous => { const next = { ...previous }; delete next[item.id]; return next; });
                      }}>Keep selected artwork</button>
                    </div>}
                    <div className="dream-case-art-actions">
                      <button type="button" disabled={generating === item.id || import.meta.env.VITE_ENABLE_PAID_IMAGE_GENERATION !== 'true'}
                        onClick={() => void createImage(room.id, item.id, item.title, item.description)}>
                        <RefreshCw size={14} /> {generating === item.id ? 'Creating artwork…' : item.imageUrl ? 'Regenerate artwork' : 'Generate artwork'}
                      </button>
                      {import.meta.env.VITE_ENABLE_PAID_IMAGE_GENERATION !== 'true' && !item.imageUrl &&
                        <span className="dream-case-art-unavailable">Cloud image generation is disabled.</span>}
                    </div>
                    <details className="dream-case-curator"><summary>Ask the Living Curator</summary><LivingCurator key={`${activeWorld.id}:${item.id}`} world={activeWorld} item={item} /></details>
                    <details className="dream-case-settings">
                      <summary><SlidersHorizontal size={15} /> Display settings</summary>
                      <div className="dream-case-settings-body">
                        <label style={{ display: 'block', fontSize: 12, marginTop: 10 }}>Display location
                          <select aria-label={`Display location for ${item.title}`}
                            value={resolveRoomSlots(room).get(item.id) || ''}
                            onChange={e => patchItem(room.id, item.id, { slotId: e.target.value || undefined })}>
                            <option value="">Automatic available slot</option>
                            {GALLERY_SLOTS.filter(slot => isCompatible(creationKind(item), slot.kind)).map(slot => <option key={slot.id} value={slot.id} disabled={[...resolveRoomSlots(room)].some(([id, position]) => id !== item.id && position === slot.id)}>{slot.id.replaceAll('-', ' ')} ({slot.kind})</option>)}
                          </select>
                        </label>
                        {creationKind(item) !== 'painting' && <label style={{ display: 'block', fontSize: 12, marginTop: 8 }}>Artwork scale · {(item.scale ?? 1).toFixed(2)}
                          <input aria-label={`Scale ${item.title}`} type="range" min="0.3" max="1.3" step="0.05" value={item.scale ?? 1}
                            onChange={e => patchItem(room.id, item.id, { scale: Number(e.target.value) })} />
                        </label>}
                        <label style={{ display: 'block', fontSize: 12, marginTop: 8 }}>Display brightness · {(item.brightness ?? 1).toFixed(1)}
                          <input aria-label={`Brightness ${item.title}`} type="range" min="0" max="3" step="0.1" value={item.brightness ?? 1}
                            onChange={e => patchItem(room.id, item.id, { brightness: Number(e.target.value) })} />
                        </label>
                        {creationKind(item) !== 'painting' && <label style={{ display: 'block', fontSize: 12, marginTop: 8 }}>Angle · {Math.round((item.rotation ?? 0) * 180 / Math.PI)}°
                          <input aria-label={`Rotation ${item.title}`} type="range" min="-3.14" max="3.14" step="0.1" value={item.rotation ?? 0}
                            onChange={e => patchItem(room.id, item.id, { rotation: Number(e.target.value) })} />
                        </label>}
                      </div>
                    </details>

                    <button
                      onClick={() => {
                        const story = window.prompt(
                          'Edit this artifact’s story:',
                          item.story
                        );

                        if (story === null) return;

                        updateWorld(activeWorld.id, {
                          rooms: activeWorld.rooms.map(r => ({
                            ...r,
                            items: r.items.map(existing =>
                              existing.id === item.id
                                ? { ...existing, story }
                                : existing
                            )
                          }))
                        });
                      }}
                    >
                      Read / edit its story
                    </button>
                  </div>
                </div>
              ))}

              <button
                className="dream-case empty"
                onClick={() => addItem(activeWorld, room.id)}
              >
                <Plus size={22} />
                <span>Add an artifact</span>
              </button>
            </div>
          </section>
        ))}
      </div>

      {generationError && <p role="alert" style={{ color: '#a33845' }}>{generationError}</p>}

    </main>
  );
}
