/** Public landing page and museum introduction. */

import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Sparkles, Pause, Play, ArrowUpRight, Feather, Orbit, DoorOpen } from 'lucide-react';
import type { Page } from '../../types/page';
import { CINEMATIC_SHOTS, CinematicMuseumPreview } from './CinematicMuseumPreview';
import { BrandLoadingOverlay } from '../../components/BrandLoadingOverlay';
import { LandingArtifactPreview } from './LandingArtifactPreview';

type LandingPageProps = {
  start: () => void | Promise<void>;
  isDemo: boolean;
  go: (page: Page) => void;
};

// Only the first public entry in this browser tab plays the full logo-and-sand opening.
const INTRO_KEY = 'promanance:intro-shown:v1';
function introAlreadyShown(): boolean {
  try { return window.sessionStorage.getItem(INTRO_KEY) === 'yes'; }
  catch { return false; }
}

/** A cinematic introduction */
export function LandingPage({ start, isDemo }: LandingPageProps) {
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('provenance-scroll-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -50px 0px' });
    const targets = document.querySelectorAll('[data-provenance-reveal]');
    targets.forEach(target => observer.observe(target));
    return () => { observer.disconnect(); document.documentElement.classList.remove('provenance-scroll-ready'); };
  }, []);
  const [featured, setFeatured] = useState(0);
  const [shouldShowIntro] = useState(() => !introAlreadyShown());
  const [sceneReady, setSceneReady] = useState(false);
  const [minimumIntroPassed, setMinimumIntroPassed] = useState(false);
  const [openingRevealing, setOpeningRevealing] = useState(false);
  const [openingFinished, setOpeningFinished] = useState(() => !shouldShowIntro);

  useEffect(() => {
    if (!shouldShowIntro) return;
    try { window.sessionStorage.setItem(INTRO_KEY, 'yes'); } catch { /* private browsing */ }
  }, [shouldShowIntro]);

  /**
   * The logo gets time to establish itself even on a fast connection. The museum loads behind a
   * full-screen splash, never visibly underneath it.
   */
  useEffect(() => {
    if (!shouldShowIntro) return;
    const minimum = window.setTimeout(() => setMinimumIntroPassed(true), 2400);
    const safety = window.setTimeout(() => setSceneReady(true), 11000);
    return () => { window.clearTimeout(minimum); window.clearTimeout(safety); };
  }, [shouldShowIntro]);

  useEffect(() => {
    if (!shouldShowIntro || !sceneReady || !minimumIntroPassed || openingRevealing) return;
    setOpeningRevealing(true);
  }, [sceneReady, minimumIntroPassed, openingRevealing]);

  useEffect(() => {
    if (!shouldShowIntro || !openingRevealing) return;
    const finish = window.setTimeout(() => setOpeningFinished(true), 1450);
    return () => window.clearTimeout(finish);
  }, [openingRevealing]);

  const skipIntro = () => {
    // Preserve a graceful transition even when the visitor skips.
    setOpeningRevealing(true);
  };
  const [shot, setShot] = useState(0);
  const [requestedShot, setRequestedShot] = useState(0);
  const changeShot = useCallback((next: number) => setShot(next), []);
  const chooseShot = (next: number) => { setRequestedShot(next); setShot(next); };

  return (
    <main className="reimagined-landing cinematic-landing">
      {!openingFinished && (
        <BrandLoadingOverlay
          variant="intro"
          revealing={openingRevealing}
          onSkip={skipIntro}
          label="Opening Provenance"
        />
      )}
      <section className="cinematic-hero" aria-labelledby="reimagined-title">
        <CinematicMuseumPreview playing={playing} requestedShot={requestedShot} onShotChange={changeShot} onReady={() => setSceneReady(true)} />
        <div className="cinematic-hero-shade" aria-hidden="true" />
        <div className="cinematic-film-grain" aria-hidden="true" />
        <div className="cinematic-hero-content">
          <span className="reimagined-overline"><Sparkles size={14} /> AN ARCHIVE OF THE IMPOSSIBLE</span>
          <h1 id="reimagined-title"><span>What if the</span><span>impossible</span><em>had a history?</em></h1>
          <p>Somewhere between memory and imagination, a thousand untold histories are waiting. Dream of what never was, and give it a place to be remembered.</p>
          <button className="reimagined-main-cta" type="button" onClick={start}>
            {isDemo ? 'Return to your museum' : 'Create your museum'} <ArrowRight size={19} />
          </button>
          <span className="reimagined-hero-assurance">Your imagination is the only admission required.</span>
        </div>
        <div className="cinematic-shot-panel" aria-live="off">
          <span className="cinematic-shot-index">A GLIMPSE INSIDE · {String(shot + 1).padStart(2, '0')} / {String(CINEMATIC_SHOTS.length).padStart(2, '0')}</span>
          <div className="cinematic-shot-descriptor">
            <strong>{CINEMATIC_SHOTS[shot].title}</strong>
            <small>{CINEMATIC_SHOTS[shot].detail}</small>
          </div>
          <div className="cinematic-shot-actions">
            <div className="cinematic-shot-selector" aria-label="Choose a camera view">
              {CINEMATIC_SHOTS.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`View scene ${index + 1}: ${item.title}`}
                  aria-pressed={shot === index}
                  className={shot === index ? 'active' : ''}
                  onClick={() => chooseShot(index)}
                ><span /></button>
              ))}
            </div>
            <button className="cinematic-play" type="button" onClick={() => setPlaying(value => !value)} aria-label={playing ? 'Pause cinematic camera' : 'Play cinematic camera'}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>

          </div>
        </div>
        <a className="cinematic-discover" href="#the-possibilities">DISCOVER THE POSSIBILITY <span aria-hidden="true">↓</span></a>
      </section>

      <div className="landing-chapter-divider" aria-hidden="true">
        <span>∞</span><i /> <span>THE ART OF THE IMPOSSIBLE</span><i /> <span>∞</span>
      </div>

      <section id="the-possibilities" className="landing-discovery" aria-labelledby="landing-discovery-title">
        <div className="landing-discovery-intro" data-provenance-reveal>
          <span className="reimagined-overline"><Sparkles size={14} /> A MUSEUM UNLIKE ANY OTHER</span>
          <h2 id="landing-discovery-title">Every impossible thing<br />has a <em>story worth keeping.</em></h2>
          <p>Even the impossible deserves to be remembered. Imagine a wonder, uncover its forgotten story, and let it live in a world only you could have dreamed.</p>
        </div>
        <div className="landing-discovery-stage" data-provenance-reveal>
          <div className={`landing-relic-art landing-relic-${featured}`}>
            <div className="landing-relic-arch">
              <div className="landing-relic-sky" aria-hidden="true" />
              <LandingArtifactPreview exhibitIndex={featured} />
            </div>
            <span className="landing-relic-gallery-tag">THE GRAND HALL · OBJECT {String(featured + 1).padStart(2, '0')}</span>
          </div>
          <div className="landing-discovery-copy" aria-live="polite">
            <span className="landing-eyebrow">A GLIMPSE OF WHAT YOU COULD CREATE</span>
            <span className="landing-relic-number">NO. {String(featured + 1).padStart(3, '0')} <span>— A FICTIONAL COLLECTION</span></span>
            <h3>{['The Celestial Instrument', 'The Last Mechanical Butterfly', 'The Forgotten Celestial Garden'][featured]}</h3>
            <p>{[
              'A magnificent celestial instrument from an imagined observatory, fashioned to measure the distances between impossible stars.',
              'A delicate Renaissance clockwork butterfly with antique-gold filigree and crystalline wings, said to preserve the final light of a vanished kingdom.',
              'An imagined Renaissance garden preserved in a luminous painting, where celestial light falls upon a world that never existed.'
            ][featured]}</p>
            <div className="landing-relic-switcher" aria-label="Explore sample fictional exhibits">
              {['The instrument', 'The butterfly', 'The garden'].map((name, index) => (
                <button key={name} type="button" className={featured === index ? 'active' : ''} aria-pressed={featured === index} onClick={() => setFeatured(index)}>{String(index + 1).padStart(2, '0')} <span>{name}</span></button>
              ))}
            </div>
            <button type="button" className="landing-text-action" onClick={start}>Imagine your own exhibit <ArrowUpRight size={19} /></button>
            <span className="landing-preview-disclaimer">Illustrated sample exhibits · all stories are fictional</span>
          </div>
        </div>
      </section>

      <section className="landing-journey" aria-labelledby="landing-journey-title">
        <div className="landing-journey-head" data-provenance-reveal>
          <div><span className="reimagined-overline">AN INVITATION TO WONDER</span><h2 id="landing-journey-title">An idea is only<br /><em>the beginning.</em></h2></div>
          <p>Let curiosity write the first line. Your curator can weave its story; the museum becomes a home for everything your imagination dares to keep.</p>
        </div>
        <div className="landing-journey-steps" data-provenance-reveal>
          <article><div className="landing-step-mark"><Feather size={33} strokeWidth={1.1} /><span>01</span></div><h3>Dream something up.</h3><p>A forgotten object, an impossible painting, a curious sculpture. Start with a single sentence.</p></article>
          <article><div className="landing-step-mark"><Orbit size={33} strokeWidth={1.1} /><span>02</span></div><h3>Uncover its story.</h3><p>Ask the AI curator to imagine its name, its secrets, and the world it might have come from.</p></article>
          <article><div className="landing-step-mark"><DoorOpen size={33} strokeWidth={1.1} /><span>03</span></div><h3>Give it a home.</h3><p>Step into your 3D Grand Hall, place your discovery, and keep building your collection.</p></article>
        </div>
      </section>

      <section className="landing-last-door" aria-labelledby="landing-last-door-title">
        <div className="landing-last-door-architecture" aria-hidden="true"><div className="landing-last-door-opening"><span>✧</span></div></div>
        <div className="landing-last-door-content" data-provenance-reveal>
          <span className="reimagined-overline">THE DOORS ARE OPEN</span>
          <h2 id="landing-last-door-title">The next great discovery<br /><em>hasn't been imagined yet.</em></h2>
          <p>It could begin with you.</p>
          <button className="reimagined-main-cta" type="button" onClick={start}>{isDemo ? 'Return to your museum' : 'Begin your collection'} <ArrowRight size={20} /></button>
          <span className="landing-last-door-note">Create your own private museum · Begin with one idea</span>
        </div>
      </section>
    </main>
  );
}
