/** Personal museum dashboard, world cards, and create-world entry. */

import { MuseumPortalPreview } from './MuseumPortalPreview';
import { useState } from 'react';
import { ArrowRight, Plus, DoorOpen, Sparkles, BookOpen, Layers3, LockKeyhole, X, Archive } from 'lucide-react';
import type { MuseumWorld } from '../../types/world';
import type { Page } from '../../types/page';
import { worldDisplayTitle } from '../../services/worldPresentation';

interface MuseumPageProps {
  worlds: MuseumWorld[];
  userName: string;
  addWorld: () => void;
  openWorld: (world: MuseumWorld) => void;
  archiveWorld: (world: MuseumWorld) => void;
  go: (next: Page) => void;
}

export function MuseumPage({ worlds, userName, addWorld, openWorld, archiveWorld, go }: MuseumPageProps) {
  const [choosing, setChoosing] = useState(false);
  const visibleWorlds = worlds.filter(world => world.status !== 'trashed');
  const artifactCount = visibleWorlds.reduce((sum, world) =>
    sum + world.rooms.reduce((roomSum, room) => roomSum + room.items.length, 0), 0);
  const roomCount = visibleWorlds.reduce((sum, world) => sum + world.rooms.length, 0);
  const firstName = userName.trim().split(/\s+/)[0] || 'Dreamer';

  return (
    <main className="personal-museum">
      <section className="personal-museum-hero" aria-labelledby="personal-museum-title">
        <div className="personal-museum-hero-content">
          <span className="personal-museum-overline"><Sparkles size={14} /> YOUR PRIVATE COLLECTION</span>
          <h1 id="personal-museum-title">Welcome to your <em>unwritten world,</em> {firstName}.</h1>
          <p>Every great collection began with a single impossible idea. Yours is ready to grow.</p>
          <div className="personal-museum-primary-actions">
            <button type="button" className="personal-museum-gold-button" onClick={() => setChoosing(true)}><Plus size={18} /> Create <ArrowRight size={17} /></button>
            {visibleWorlds.length > 0 && (
              <button type="button" className="personal-museum-outline-button" onClick={() => openWorld(visibleWorlds[0])}><DoorOpen size={18} /> Continue exploring</button>
            )}
          </div>
        </div>
        <div className="personal-museum-hero-decor" aria-hidden="true">
          <span className="personal-museum-decor-ring one" />
          <span className="personal-museum-decor-ring two" />
          <span className="personal-museum-decor-star">✧</span>
          <span className="personal-museum-decor-label">THE UNSEEN IS WAITING</span>
        </div>
      </section>

      {choosing && <div className="atelier-gateway-backdrop portal-journey-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setChoosing(false); }}>
        <section className="atelier-gateway portal-journey" role="dialog" aria-modal="true" aria-label="Choose a museum to create in">
          <button type="button" className="atelier-gateway-close" onClick={() => setChoosing(false)} aria-label="Close"><X size={20} /></button>
          <span className="personal-museum-overline">THE THRESHOLD · CHOOSE YOUR DESTINATION</span>
          <h2>Every creation <em>needs a home.</em></h2>
          <p>Begin a new world in the Grand Hall. Every world keeps its own ideas, stories and exhibits.</p>
          <div className="portal-world-grid">
            <button type="button" className="portal-world-card portal-open" onClick={() => {
              setChoosing(false);
              /**
               * Every click creates a NEW world with a unique ID. Existing worlds remain available
               * as independent cards below.
               */
              void addWorld();
            }}>
              <span className="portal-architecture" aria-hidden="true"><MuseumPortalPreview /></span>
              <span className="portal-world-caption">01 / 01 · OPEN</span><strong>The Grand Hall</strong>
              <small>Create an entirely new world in the Grand Hall.</small><span className="portal-world-cta">Create a new world <Plus size={17} /></span>
            </button>
            {[{ title: 'Celestial Observatory', symbol: '☾' }, { title: 'Eternal Garden', symbol: '❀' }, { title: 'Forgotten Archive', symbol: '✦' }].map((env, index) =>
              <div key={env.title} className={`portal-world-card portal-locked portal-${index + 1}`} aria-disabled="true">
                <span className="portal-architecture" aria-hidden="true"><i>{env.symbol}</i><LockKeyhole size={23} /></span>
                <span className="portal-world-caption">FUTURE MUSEUM</span><strong>{env.title}</strong><small>A new architectural world is being imagined.</small><span className="portal-world-cta">Coming later <LockKeyhole size={14} /></span>
              </div>)}
          </div>

        </section>
      </div>}

      <section className="personal-museum-collection" aria-labelledby="personal-worlds-heading">
        <div className="personal-museum-collection-head">
          <div><span className="personal-museum-overline">THE COLLECTION</span><h2 id="personal-worlds-heading">Your worlds</h2><p>Each world is its own collection. Return to one or begin another.</p></div>

        </div>

        {visibleWorlds.length === 0 ? (
          <div className="personal-museum-empty">
            <div className="personal-museum-empty-door" aria-hidden="true"><span>✧</span></div>
            <div className="personal-museum-empty-copy">
              <span className="personal-museum-overline">CHAPTER ONE · THE FIRST SPARK</span>
              <h3>Every museum begins <em>with wonder.</em></h3>
              <p>There are no forms to master and no perfect words to find. Begin with an idea, and let your first world take shape.</p>
              <button type="button" className="personal-museum-gold-button" onClick={() => setChoosing(true)}>Choose your museum <ArrowRight size={17} /></button>
            </div>
          </div>
        ) : (
          <div className="personal-museum-world-grid">
            {visibleWorlds.map((world, index) => (
              <article key={world.id} className={`personal-museum-world-card color-${index % 4}`}>
                <button
                  type="button"
                  className="personal-museum-world-open"
                  onClick={() => openWorld(world)}
                  aria-label={`Open ${worldDisplayTitle(world)}`}
                >
                  <div className="personal-museum-world-door" aria-hidden="true"><span>{['✧', '☾', '✦', '◈'][index % 4]}</span></div>
                  <div className="personal-museum-world-info">
                    <span className="personal-museum-overline">{world.status === 'draft' ? 'A WORLD IN PROGRESS' : world.status === 'published' ? 'A SHARED WORLD' : 'A PRIVATE WORLD'} · {world.rooms.length} {world.rooms.length === 1 ? 'GALLERY' : 'GALLERIES'}</span>
                    <h3>{worldDisplayTitle(world)}</h3>
                    <p>{world.description || world.atmosphere || 'An unwritten world waiting to unfold.'}</p>
                    <span className="personal-museum-world-enter">Enter the Grand Hall <ArrowRight size={17} /></span>
                  </div>
                </button>
                <div className="personal-museum-world-card-actions">
                  <button
                    type="button"
                    className="personal-museum-archive-button"
                    onClick={() => archiveWorld(world)}
                    aria-label={`Move ${worldDisplayTitle(world)} to archive`}
                    title="Move to archive (can be restored)"
                  >
                    <Archive size={15} /> Move to archive
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="personal-museum-bottom" aria-label="Museum overview and tools">
        <div className="personal-museum-metric"><Layers3 size={20} /><strong>{visibleWorlds.length}</strong><span>{visibleWorlds.length === 1 ? 'World imagined' : 'Worlds imagined'}</span></div>
        <div className="personal-museum-metric"><DoorOpen size={20} /><strong>{roomCount}</strong><span>Galleries created</span></div>
        <div className="personal-museum-metric"><BookOpen size={20} /><strong>{artifactCount}</strong><span>Artifacts collected</span></div>
        <button type="button" className="personal-museum-archive-link" onClick={() => go('archive')}><LockKeyhole size={18} /><span>Collection archive</span><ArrowRight size={17} /></button>
      </section>
    </main>
  );
}
