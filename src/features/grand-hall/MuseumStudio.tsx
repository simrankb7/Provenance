/** Guided creation workflow for artifact descriptions, images, and placement. */

import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Image as ImageIcon, Sparkles, WandSparkles, X, PencilLine } from 'lucide-react';
import type { MuseumRoom, MuseumWorld } from '../../types/world';
import { isCompatible, resolveRoomSlots, type CreationKind, DISPLAY_KIND_LABELS } from '../../services/displayRules';
import { GALLERY_SLOTS, slotById } from '../../services/gallerySlots';
import { createExhibitCopy, createMuseumText, type CuratorInferenceMode } from '../../services/aiLogic';
import { CuratorInferenceSelector } from '../../components/CuratorInferenceSelector';
import { readCuratorInferenceMode, saveCuratorInferenceMode } from '../../services/curatorPreference';
import { MAX_EXHIBIT_TITLE_LENGTH, limitExhibitTitleInput, normalizeExhibitTitle } from '../../services/exhibitTitles';
import { generateArtifactImage, deleteUnusedArtifactImages } from '../../services/artifactImage';
import { preloadArtworkTexture } from './scene/useSafeArtworkTexture';
import { validateCreation } from '../../services/safety';

const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === 'true';

const STYLES = ['renaissance', 'realistic', 'surreal', 'watercolor', 'illustrated', 'anime'] as const;
type Step = 'imagine' | 'review' | 'place';
type Draft = {
  type: CreationKind; name: string; idea: string; description: string;
  story: string; style: string; curatorHelp: boolean; imageUrl: string;
  imageCandidates: string[]; size: number; brightness: number; rotation: number; step: Step; source: string;
};
export type ExhibitPreview = {
  slotId: string; type: CreationKind; title: string; description: string;
  story: string; scale: number; brightness: number; rotation: number; imageUrl?: string;
};
type Input = {
  title: string; description: string; story: string; type: CreationKind;
  slotId: string; scale: number; brightness: number; rotation: number; imageUrl?: string
};
type Props = {
  world: MuseumWorld; room: MuseumRoom; slotId?: string | null;
  onClose: () => void; onPreview: (preview: ExhibitPreview | null) => void;
  onChooseSlot?: (slotId: string) => void;
  onPhaseChange?: (step: Step, kind: CreationKind) => void;
  onCreate: (roomId: string, input: Input) => boolean;
};
function storageKey(worldId: string, roomId: string) {
  return `provenance:creation:v3:${worldId}:${roomId}`;
}
function readDraft(key: string, worldStyle: string): Draft {
  const fresh: Draft = {
    type: 'artifact', name: '', idea: '', description: '', story: '',
    style: worldStyle || 'surreal', curatorHelp: true, imageUrl: '', imageCandidates: [],
    size: 0.85, brightness: 1, rotation: 0, step: 'imagine', source: ''
  };
  try { const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Draft>; return { ...fresh, ...saved, brightness: Number.isFinite(saved.brightness) ? Math.max(0, Math.min(3, saved.brightness!)) : 1, rotation: Number.isFinite(saved.rotation) ? saved.rotation! : 0, name: limitExhibitTitleInput(saved.name ?? ''), imageCandidates: Array.isArray(saved.imageCandidates) ? saved.imageCandidates : [], type: saved.type === 'painting' ? 'painting' : 'artifact' }; }
  catch { return fresh; }
}
function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

/** Broad creative directions, not prewritten artifacts: Nano still invents the idea. */
const SURPRISE_DIRECTIONS = [
  'organic structures and unfamiliar botanical forms',
  'ceramics, glasswork, and impossible material properties',
  'imaginary marine discoveries and deep-water cultures',
  'woven, folded, and embroidered ceremonial objects',
  'sculptural forms inspired by sound and movement',
  'unusual scientific instruments unrelated to timekeeping',
  'fictional architecture represented through a small collectible object',
  'invented wildlife and symbolic cultural artwork',
  'miniature landscapes and geology that could not exist',
  'playful surreal household objects with unexpected purposes',
  'mythical botanical specimens and natural pigments',
  'light, shadow, reflection, and optical illusions',
] as const;

const SURPRISE_HISTORY_LIMIT = 5;

function surpriseHistoryKey(worldId: string) {
  return `provenance:surprise-history:v1:${worldId}`;
}

type SurpriseEntry = { direction: number; idea: string };

function readSurpriseHistory(worldId: string): SurpriseEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(surpriseHistoryKey(worldId)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((entry): entry is SurpriseEntry =>
      entry && Number.isInteger(entry.direction) &&
      entry.direction >= 0 && entry.direction < SURPRISE_DIRECTIONS.length &&
      typeof entry.idea === 'string'
    ).slice(-SURPRISE_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function rememberSurprise(worldId: string, entry: SurpriseEntry) {
  try {
    const next = [...readSurpriseHistory(worldId), entry].slice(-SURPRISE_HISTORY_LIMIT);
    localStorage.setItem(surpriseHistoryKey(worldId), JSON.stringify(next));
  } catch {
    // The idea still works in private browsing / restricted storage.
  }
}

function chooseSurpriseDirection(history: SurpriseEntry[]): number {
  // Avoid all recently used directions when possible; use a random starting point.
  const recentDirections = new Set(history.map(entry => entry.direction));
  const choices = SURPRISE_DIRECTIONS.map((_, index) => index)
    .filter(index => !recentDirections.has(index));
  const available = choices.length ? choices : SURPRISE_DIRECTIONS.map((_, index) => index);
  return available[Math.floor(Math.random() * available.length)];
}

/** Visitor chooses the object first, then approves the image, then selects a compatible display. */
export function MuseumStudio({ world, room, slotId, onClose, onPreview, onCreate, onPhaseChange, onChooseSlot }: Props) {
  const key = storageKey(world.id, room.id);
  const [draft, setDraft] = useState<Draft>(() => readDraft(key, world.style));
  const [busy, setBusy] = useState<'text' | 'image' | 'idea' | null>(null);
  const [notice, setNotice] = useState('');
  const [inferenceMode, setInferenceMode] = useState<CuratorInferenceMode>(readCuratorInferenceMode);
  const changeInference = (mode: CuratorInferenceMode) => { setInferenceMode(mode); saveCuratorInferenceMode(mode); };
  const slot = slotById(slotId ?? undefined);
  const compatibleSlots = useMemo(() => {
    const occupied = new Set(resolveRoomSlots(room).values());
    return GALLERY_SLOTS.filter(candidate => isCompatible(draft.type, candidate.kind) && !occupied.has(candidate.id));
  }, [draft.type, room]);
  const canPlace = !!slot && compatibleSlots.some(candidate => candidate.id === slot.id);
  const imagesEnabled = !PUBLIC_DEMO && import.meta.env.VITE_ENABLE_PAID_IMAGE_GENERATION === 'true';
  const [imageReady, setImageReady] = useState(false);
  const [imageError, setImageError] = useState('');
  useEffect(() => {
    if (!draft.imageUrl) {
      setImageReady(true);
      setImageError('');
      return;
    }
    let cancelled = false;
    setImageReady(false);
    setImageError('');
    // Preload the same texture that the 3D display will render. Once this resolves, clicking an empty frame can show the art without another fetch.
    void preloadArtworkTexture(draft.imageUrl)
      .then(texture => {
        if (cancelled) return;
        const image = texture.image as { width?: number; height?: number } | undefined;
        if ((image?.width ?? 0) > 0 && (image?.height ?? 0) > 0) {
          setImageReady(true);
        } else {
          setImageError('The selected artwork has no usable dimensions. Choose another variation.');
        }
      })
      .catch(error => {
        if (!cancelled) {
          console.warn('[Museum preview] Image preload failed:', error);
          setImageError('The selected artwork cannot load in the 3D gallery. Check Storage permissions or choose another image.');
        }
      });
    return () => { cancelled = true; };
  }, [draft.imageUrl]);

  const update = (patch: Partial<Draft>) => setDraft(previous => ({ ...previous, ...patch }));
  const discardVariations = () => {
    if (draft.imageCandidates.length) void deleteUnusedArtifactImages(draft.imageCandidates, '', world.id);
    update({ imageUrl: '', imageCandidates: [] });
  };
  const changeAppearance = (idea: string) => { discardVariations(); update({ idea, description: '' }); };

  useEffect(() => { setDraft(readDraft(key, world.style)); setNotice(''); }, [key, world.style]);
  useEffect(() => { onPhaseChange?.(draft.step, draft.type); }, [draft.step, draft.type, onPhaseChange]);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* limited storage */ }
  }, [key, draft]);
  useLayoutEffect(() => {
    if (!slot || !canPlace || draft.step !== 'place') { onPreview(null); return; }
    onPreview({
      slotId: slot.id, type: draft.type,
      title: normalizeExhibitTitle(draft.name) || 'Untitled creation',
      description: draft.description.trim() || draft.idea.trim(), story: draft.story,
      scale: draft.size, brightness: draft.brightness, rotation: draft.rotation, ...(draft.imageUrl ? { imageUrl: draft.imageUrl } : {}),
    });
  }, [slot?.id, canPlace, draft.step, draft.type, draft.name, draft.description,
  draft.idea, draft.story, draft.size, draft.brightness, draft.rotation, draft.imageUrl, onPreview]);

  const surprise = async () => {
    if (PUBLIC_DEMO || busy) return;
    setBusy('idea');
    setNotice('');

    const history = readSurpriseHistory(world.id);
    const directionIndex = chooseSurpriseDirection(history);
    const recentIdeas = history.map(entry => entry.idea.slice(0, 180));
    const prompt = [
      `Invent exactly ONE original, family-friendly fictional ${draft.type} for a museum.`,
      `Creative direction for THIS request: ${SURPRISE_DIRECTIONS[directionIndex]}.`,
      `Visual style: ${draft.style}.`,
      'Be specific about its form, materials, colors, and unusual purpose.',
      'Vary the subject and silhouette substantially from earlier suggestions.',
      'Do not default to hourglasses, clocks, or other timekeeping devices.',
      'This is a new invention, not an existing franchise or historical object.',
      ...(recentIdeas.length
        ? [`Recently suggested ideas (do not repeat or closely paraphrase): ${JSON.stringify(recentIdeas)}.`]
        : []),
      'Reply with just 1-2 vivid sentences. No heading, bullet points, or introduction.',
    ].join('\n');

    try {
      const response = await createMuseumText(prompt, world, inferenceMode);
      const idea = response.text.trim().slice(0, 1000);
      if (!idea) throw new Error('The curator returned an empty suggestion.');
      const invalid = validateCreation(idea);
      if (invalid) throw new Error(invalid);

      /**
       * Keep cloud costs predictable: never retry automatically behind the user's back. Remember
       * successful suggestions so the next click can request something different.
       */
      rememberSurprise(world.id, { direction: directionIndex, idea });
      if (draft.imageCandidates.length) {
        void deleteUnusedArtifactImages(draft.imageCandidates, '', world.id);
      }
      update({
        idea,
        imageUrl: '',
        imageCandidates: [],
        name: '',
        story: '',
        description: '',
      });
    } catch (error) {
      setNotice(`The curator couldn't invent an idea: ${message(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const createStory = async () => {
    if (PUBLIC_DEMO) return;
    const invalid = validateCreation(draft.idea);
    if (invalid) { setNotice(invalid); return; }
    if (busy) return;
    setBusy('text'); setNotice('');
    try {
      const result = await createExhibitCopy(draft.type,
        `${draft.idea}\nStyle: ${draft.style}. ${draft.name.trim() ? `Keep the visitor's exact chosen name: ${draft.name.trim()}` : ''}`,
        world, inferenceMode);
      setDraft(previous => ({
        ...previous,
        name: normalizeExhibitTitle(previous.name) || normalizeExhibitTitle(result.title),
        description: previous.description.trim() || result.description,
        story: previous.curatorHelp ? result.story : previous.story,
        source: result.source === 'ON_DEVICE' ? 'On-device curator' : 'Cloud curator',
        step: 'review'
      }));
    } catch (error) { setNotice(`The curator couldn't respond: ${message(error)}. You can continue manually.`); }
    finally { setBusy(null); }
  };
  const continueManually = () => {
    const invalid = validateCreation(draft.idea);
    if (invalid) { setNotice(invalid); return; }
    update({ step: 'review', description: draft.description || draft.idea });
    setNotice('');
  };
  const makeImage = async () => {
    if (busy || !imagesEnabled) return;
    setBusy('image'); setNotice('');
    try {
      const imageUrl = await generateArtifactImage({
        worldId: world.id, itemId: crypto.randomUUID(),
        title: draft.name || 'An imaginary exhibit',
        description: draft.description || draft.idea,
        style: draft.style, kind: draft.type,
      });
      setDraft(previous => ({ ...previous, imageUrl, imageCandidates: [...new Set([...previous.imageCandidates, imageUrl])] }));
      setNotice('New variation added. Select your favorite, or generate another.');
    } catch (error) { setNotice(`Image generation failed: ${message(error)}`); }
    finally { setBusy(null); }
  };
  const confirm = () => {
    if (draft.imageUrl && !imageReady) {
      setNotice(imageError || 'Wait for the selected artwork to finish loading before placing it.');
      return;
    }
    if (!slot || !canPlace) { setNotice('Choose an available, compatible display in the Grand Hall first.'); return; }
    const invalid = validateCreation(`${draft.name} ${draft.description || draft.idea}`);
    if (invalid) { setNotice(invalid); return; }
    const created = onCreate(room.id, {
      title: normalizeExhibitTitle(draft.name) || 'Untitled creation',
      description: (draft.description || draft.idea).slice(0, 2000),
      story: draft.story.slice(0, 5000), type: draft.type, slotId: slot.id,
      scale: draft.size, brightness: draft.brightness, rotation: draft.rotation,
      ...(draft.imageUrl ? { imageUrl: draft.imageUrl } : {}),
    });
    if (!created) {
      setNotice('That display is no longer available. Please choose another one.');
      return;
    }
    void deleteUnusedArtifactImages(draft.imageCandidates, draft.imageUrl, world.id);
    try { localStorage.removeItem(key); } catch { /* private browsing */ }
    /**
     * Parent switches directly to Arrange with this exhibit selected. Do not clear onPreview here:
     * the scene transitions with the saved record.
     */

  };
  return <section className="provenance-atelier" aria-label="Create a museum exhibit">
    <header className="provenance-atelier-head">
      <div><small>THE GRAND HALL · CREATION STUDIO</small>
        <h2>{draft.step === 'imagine' ? 'Imagine something impossible.' : draft.step === 'review' ? 'Bring your idea to life.' : 'Give it a home.'}</h2>
      </div>
      <button type="button" onClick={onClose} title="Close and keep this draft" aria-label="Close and keep draft"><X size={18} /></button>
    </header>

    <div
      className="provenance-atelier-progress"
      aria-label="Exhibit creation progress"
    >
      {([
        { id: 'imagine', label: 'Imagine' },
        { id: 'review', label: 'Preview' },
        { id: 'place', label: 'Place' }
      ] as const).map((step, index, steps) => {
        const currentIndex = steps.findIndex(
          item => item.id === draft.step
        );

        return (
          <div
            key={step.id}
            className={[
              'provenance-progress-step',
              index === currentIndex ? 'active' : '',
              index < currentIndex ? 'completed' : ''
            ].filter(Boolean).join(' ')}
            aria-current={
              index === currentIndex ? 'step' : undefined
            }
          >
            <span className="provenance-progress-circle">
              {index < currentIndex ? '✓' : index + 1}
            </span>
            <span className="provenance-progress-label">
              {step.label}
            </span>
          </div>
        );
      })}
    </div>

    {draft.step === 'imagine' && <>
      <label className="provenance-field">What will you create?
        <select value={draft.type} onChange={event => { discardVariations(); update({ type: event.target.value as CreationKind }); }}>
          <option value="artifact">An artifact</option><option value="painting">A painting</option>
        </select>
      </label>
      <label className="provenance-field">Describe how it should look
        <textarea rows={4} maxLength={2000} value={draft.idea} onChange={event => changeAppearance(event.target.value)} placeholder="A silver cat holding an enchanted compass, marked with stars…" />
      </label>
      <button type="button" className="provenance-secondary" onClick={() => void surprise()} disabled={PUBLIC_DEMO || !!busy} title={PUBLIC_DEMO ? 'AI ideas are unavailable in public demo mode' : undefined}><Sparkles size={15} /> {busy === 'idea' ? 'Finding inspiration…' : 'Surprise me with an AI idea'}</button>
      <label className="provenance-field">Name <small>optional · max {MAX_EXHIBIT_TITLE_LENGTH} characters</small>
        <input value={draft.name} maxLength={MAX_EXHIBIT_TITLE_LENGTH} onChange={event => update({ name: limitExhibitTitleInput(event.target.value) })} placeholder="Leave blank for the curator to suggest" />
      </label>
      <CuratorInferenceSelector value={inferenceMode} onChange={changeInference} disabled={PUBLIC_DEMO || !!busy} />
      <label className="provenance-check"><input type="checkbox" checked={draft.curatorHelp} onChange={event => update({ curatorHelp: event.target.checked })} disabled={PUBLIC_DEMO || !!busy} /> Let the curator write a fictional history</label>
      <button className="provenance-primary" disabled={PUBLIC_DEMO || !!busy || !draft.idea.trim()} type="button" onClick={() => void createStory()} title={PUBLIC_DEMO ? 'AI Curator is unavailable in public demo mode' : undefined}><WandSparkles size={16} />{busy === 'text' ? 'Writing your story…' : 'Continue with the AI curator'}</button>
      <button className="provenance-secondary" disabled={!!busy || !draft.idea.trim()} type="button" onClick={continueManually}><PencilLine size={15} /> Continue with my own words</button>
    </>}
    {draft.step === 'review' && <>
      <button className="provenance-back" type="button" onClick={() => update({ step: 'imagine' })}><ArrowLeft size={14} /> Change the original idea</button>
      <label className="provenance-field">Exhibit name <small>max {MAX_EXHIBIT_TITLE_LENGTH} characters</small><input maxLength={MAX_EXHIBIT_TITLE_LENGTH} value={draft.name} onChange={event => update({ name: limitExhibitTitleInput(event.target.value) })} /></label>
      <label className="provenance-field">Appearance<textarea maxLength={2000} rows={3} value={draft.description} onChange={event => { discardVariations(); update({ description: event.target.value }); }} /></label>
      <label className="provenance-field">Fictional museum history<textarea maxLength={5000} rows={3} value={draft.story} onChange={event => update({ story: event.target.value })} /></label>
      {draft.source && <small className="provenance-source">Written with {draft.source} · Fully editable</small>}
      <label className="provenance-field">Artistic style
        <select value={draft.style} onChange={event => { update({ style: event.target.value }); setNotice('Style updated. Select Generate image preview or Try another image to see this style. Your existing images are kept until placement.'); }} disabled={!!busy}>
          {STYLES.map(style => <option key={style} value={style}>{style[0].toUpperCase() + style.slice(1)}</option>)}
        </select>
        <small className="provenance-field-note">Choose a style for your next generated image. Changing it won't charge you or regenerate automatically.</small>
      </label>
      <div className="provenance-image-stage">
        {draft.imageUrl ? <img src={draft.imageUrl} alt={`Generated preview of ${draft.name || draft.type}`} /> : <div className="provenance-image-placeholder"><ImageIcon size={30} /><p>{draft.type === 'painting' ? 'Preview your painting' : 'Preview an illustrated discovery for your display case'}</p></div>}
      </div>
      {draft.imageCandidates.length > 0 && <div className="provenance-variations" aria-label="Generated image alternatives">
        <p>Choose your favorite image ({draft.imageCandidates.length} generated)</p>
        <div className="provenance-variation-grid">
          {draft.imageCandidates.map((url, index) => <button key={url} type="button"
            className={url === draft.imageUrl ? 'chosen' : ''}
            aria-label={`Select image variation ${index + 1}`}
            aria-pressed={url === draft.imageUrl}
            onClick={() => update({ imageUrl: url })}>
            <img src={url} alt={`Variation ${index + 1}`} loading="lazy" />
            <span>{url === draft.imageUrl ? '✓ Selected' : `Option ${index + 1}`}</span>
          </button>)}
        </div>
        <small>Unused images are removed from Storage after you place your exhibit.</small>
      </div>}
      <button className="provenance-primary" type="button" onClick={() => void makeImage()} disabled={!imagesEnabled || !!busy} title={!imagesEnabled ? 'AI image generation is unavailable in this mode' : undefined}><ImageIcon size={16} />{busy === 'image' ? 'Generating your image…' : draft.imageUrl ? 'Try another image' : 'Generate image preview'}</button>
      {inferenceMode === 'on-device' && imagesEnabled && (
        <p className="provenance-hint" role="note">
          Image generation uses cloud AI, even when the text curator is set to On-device. Cloud charges may apply.
        </p>
      )}
      {!imagesEnabled && <p className="provenance-hint">{PUBLIC_DEMO ? 'The public demo uses manually created exhibits; cloud image generation is disabled.' : "Image generation is currently off. Enable paid Firebase image generation when you're ready; you can still save a text-based exhibit."}</p>}
      {notice && <p className="provenance-notice" role="status">{notice}</p>}
      <button className="provenance-primary provenance-choose-display" type="button" disabled={!!busy} onClick={() => { setNotice(''); update({ step: 'place' }); }}><Check size={16} /> {draft.type === 'painting' ? 'Choose a frame' : 'Choose where it belongs'}</button>
    </>}
    {draft.step === 'place' && <>
      <button className="provenance-back" type="button" onClick={() => update({ step: 'review' })}><ArrowLeft size={14} /> Back to preview</button>
      {!slotId && (
        <p className="museum-place-guidance museum-place-guidance-animated" role="status">
          <Sparkles size={16} aria-hidden="true" />
          Ready to preview: choose a green-starred empty {draft.type === 'painting' ? 'painting frame' : 'display case'} in the Grand Hall.
        </p>
      )}
      {draft.imageUrl && <img className="provenance-place-thumbnail" src={draft.imageUrl} alt="Approved exhibit" />}
      <label className="provenance-field provenance-display-title-field">Short display title <small>Printed on the museum plaque · max {MAX_EXHIBIT_TITLE_LENGTH} characters</small>
        <input value={draft.name} maxLength={MAX_EXHIBIT_TITLE_LENGTH} onChange={event => update({ name: limitExhibitTitleInput(event.target.value) })} placeholder="A short title for the display" />
        <small className="provenance-field-note">Long titles may be shortened on small plaques. Edit this before placing; your image and story are preserved.</small>
      </label>
      {onChooseSlot && <label className="provenance-field">Available displays
        <select value={slotId ?? ''} onChange={event => { if (event.target.value) onChooseSlot(event.target.value); }}>
          <option value="">Choose an empty display…</option>
          {compatibleSlots.map(candidate => <option key={candidate.id} value={candidate.id}>
            {DISPLAY_KIND_LABELS[candidate.kind]} · {candidate.id}
          </option>)}
        </select>
      </label>}
      {slot && <div className="provenance-slot-choice"><Check size={16} /> {DISPLAY_KIND_LABELS[slot.kind]} {canPlace ? 'selected' : 'is not compatible or available'}</div>}
      {slot && canPlace && <div className="provenance-placement-settings" aria-label="Adjust your exhibit before placing">
        <span className="provenance-placement-settings-title">Fine-tune your display</span>
        <label className="provenance-field">{draft.type === 'painting' ? 'Picture light' : 'Display brightness'} · {draft.brightness.toFixed(1)}
          <input type="range" min="0" max="3" step="0.1" value={draft.brightness}
            onChange={event => update({ brightness: Number(event.target.value) })} />
        </label>
        {draft.type !== 'painting' && <>
          <label className="provenance-field">Size · {Math.round(draft.size * 100)}%
            <input type="range" min="0.3" max="1" step="0.05" value={draft.size}
              onChange={event => update({ size: Number(event.target.value) })} />
          </label>
          <label className="provenance-field">Rotation · {Math.round(draft.rotation * 180 / Math.PI)}°
            <input type="range" min="-3.14" max="3.14" step="0.1" value={draft.rotation}
              onChange={event => update({ rotation: Number(event.target.value) })} />
          </label>
        </>}
      </div>}
      {draft.imageUrl && !imageReady && <p className="provenance-notice" role="status">{imageError || 'Checking your selected artwork for the 3D gallery…'}</p>}
      <button className="provenance-primary" type="button" disabled={!canPlace || !!busy || (!!draft.imageUrl && !imageReady)} onClick={confirm}><Check size={16} /> Place in my collection</button>
      <p className="provenance-hint">This exhibit is a draft until you confirm. Your account save is handled by the museum after placement.</p>
    </>}
    {notice && draft.step !== 'review' && <p className="provenance-notice" role="status">{notice}</p>}
    <p className="provenance-hint">Your unfinished draft is preserved on this browser.</p>
  </section>;
}
