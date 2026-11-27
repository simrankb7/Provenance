/** World editor page and update bindings. */

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, Globe2, Palette } from 'lucide-react';
import type { MuseumWorld, ArtStyle } from '../../types/world';
import type { Page } from '../../types/page';

interface Props {
  activeWorld: MuseumWorld;
  updateWorld: (id: string, patch: Partial<MuseumWorld>) => void;
  saveState: string;
  go: (next: Page) => void;
}
const sparks = [
  'A civilization that collects forgotten dreams',
  'An island where the stars fall into the ocean',
  'A kingdom built inside an ancient clock',
];
const styles: ArtStyle[] = ['surreal', 'renaissance', 'watercolor', 'illustrated', 'realistic', 'anime'];
export function WorldEditorPage({ activeWorld, updateWorld, saveState, go }: Props) {
  const [stage, setStage] = useState<1 | 2>(1);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const patch = (change: Partial<MuseumWorld>) => updateWorld(activeWorld.id, change);
  const enter = () => {
    if (!activeWorld.title.trim() || !activeWorld.description.trim()) return;
    patch({ status: 'private' });
    go('tour');
  };
  return <main className="atelier-creation-page">
    <button type="button" className="atelier-creation-back" onClick={() => stage === 2 ? setStage(1) : go('museum')}><ArrowLeft size={17} />{stage === 2 ? 'Your idea' : 'Back to my museum'}</button>
    <div className="atelier-creation-lead"><span>THE ATELIER · {stage === 1 ? 'I · THE FIRST SPARK' : 'II · GIVE IT A NAME'}</span><Globe2 size={39} /><h1>{stage === 1 ? <>Every world begins <em>with a thought.</em></> : <>Give your imagination <em>a home.</em></>}</h1><p>{stage === 1 ? 'Tell us what kind of place you imagine. A single sentence is enough.' : 'Give your world a name and choose how it should feel. You can always change these later.'}</p></div>
    <section className="atelier-creation-card">
      {stage === 1 ? <>
        <label htmlFor="world-first-idea">What does your world feel like?</label>
        <textarea id="world-first-idea" autoFocus value={activeWorld.description} onChange={e => patch({ description: e.target.value })} placeholder="Imagine a kingdom where every doorway leads to a forgotten memory…" rows={5} maxLength={5000} />
        <p className="atelier-creation-helper">Need inspiration? Choose a beginning:</p>
        <div className="atelier-creation-sparks">{sparks.map(idea => <button type="button" key={idea} onClick={() => patch({ description: idea })}><Sparkles size={15} />{idea}</button>)}</div>
        <button className="atelier-creation-next" type="button" disabled={!activeWorld.description.trim()} onClick={() => setStage(2)}>Continue <ArrowRight size={18} /></button>
      </> : <>
        <label htmlFor="world-first-name">Name your world</label>
        <input id="world-first-name" autoFocus maxLength={100} value={activeWorld.title === 'An unnamed world' ? '' : activeWorld.title} onChange={e => patch({ title: e.target.value })} placeholder="The Kingdom of Aurelith" />
        <div className="atelier-creation-preview"><span>YOUR FIRST STORY</span><p>“{activeWorld.description}”</p></div>
        <button type="button" className="atelier-creation-options" onClick={() => setDetailsOpen(value => !value)} aria-expanded={detailsOpen}><Palette size={17} /> Personalize the atmosphere <span>{detailsOpen ? '−' : '+'}</span></button>
        {detailsOpen && <div className="atelier-creation-extras"><label>Atmosphere<input value={activeWorld.atmosphere} onChange={e => patch({ atmosphere: e.target.value })} placeholder="Moonlit, ethereal, mysterious…" /></label><label>Illustration style<select value={activeWorld.style} onChange={e => patch({ style: e.target.value as ArtStyle })}>{styles.map(style => <option key={style} value={style}>{style[0].toUpperCase() + style.slice(1)}</option>)}</select></label></div>}
        <p className="atelier-creation-helper">{saveState || 'Your private world is saved as you create.'}</p>
        <button type="button" className="atelier-creation-next" disabled={!activeWorld.title.trim() || activeWorld.title === 'An unnamed world'} onClick={enter}><Check size={18} /> Enter your Grand Hall</button>
      </>}
    </section>
  </main>;
}
