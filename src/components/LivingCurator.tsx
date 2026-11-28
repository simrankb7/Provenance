/** Conversational curator interface and response presentation. */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, Sparkles, RotateCcw } from 'lucide-react';
import { askLivingCurator, askMuseumGuide, type CuratorTurn, type CuratorInferenceMode } from '../services/aiLogic';
import { CuratorInferenceSelector } from './CuratorInferenceSelector';
import { readCuratorInferenceMode, saveCuratorInferenceMode } from '../services/curatorPreference';
import type { MuseumItem, MuseumWorld } from '../types/world';
import './LivingCurator.css';

const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === 'true';

type Message = CuratorTurn & { id: number; source?: 'ON_DEVICE' | 'IN_CLOUD' | 'DEMO'; requestedMode?: CuratorInferenceMode; elapsedMs?: number };

type Props = { item?: MuseumItem; world: MuseumWorld; onFocusExhibit?: (id: string) => void };

const QUESTIONS = [
  'What makes this discovery mysterious?',
  'How was it supposedly discovered?',
  'What might happen if someone used it?',
];
const MUSEUM_QUESTIONS = [
  'What should I explore first?',
  'Show me something mysterious.',
  'Tell me about this collection.',
];

/** On-demand contextual conversation. No AI calls until a visitor asks. */
export function LivingCurator({ item, world, onFocusExhibit }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inferenceMode, setInferenceMode] = useState<CuratorInferenceMode>(readCuratorInferenceMode);
  const changeInference = (mode: CuratorInferenceMode) => { if (PUBLIC_DEMO) return; setInferenceMode(mode); saveCuratorInferenceMode(mode); };
  const nextId = useRef(0);
  const currentRequest = useRef(0);
  const transcriptEnd = useRef<HTMLDivElement>(null);

  // Changing exhibits or worlds must never carry another object's conversation over.
  useEffect(() => {
    currentRequest.current++;
    setMessages([]);
    setQuestion('');
    setBusy(false);
    setError('');
  }, [item?.id, world.id]);

  useEffect(() => {
    if (messages.length) transcriptEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => () => { currentRequest.current++; }, []);

  const ask = async (value: string) => {
    if (PUBLIC_DEMO) return;
    const text = value.trim();
    if (busy || !text || text.length > 350) return;
    const history: CuratorTurn[] = messages.slice(-4).map(({ role, text }) => ({ role, text }));
    const requestedMode = inferenceMode;
    const requestId = ++currentRequest.current;
    setBusy(true);
    setError('');
    setQuestion('');
    setMessages(previous => [...previous, { id: ++nextId.current, role: 'visitor', text }]);
    try {
      const reply = item
        ? await askLivingCurator(item, text, world, history, requestedMode)
        : await askMuseumGuide(world, text, history, requestedMode);
      if (requestId !== currentRequest.current) return;
      setMessages(previous => [...previous, {
        id: ++nextId.current,
        role: 'curator',
        text: reply.text,
        source: reply.source,
        requestedMode,
        elapsedMs: reply.elapsedMs,
      }]);
    } catch (cause) {
      if (requestId !== currentRequest.current) return;
      setError(cause instanceof Error ? cause.message : 'The curator could not answer right now.');
    } finally {
      if (requestId === currentRequest.current) setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (PUBLIC_DEMO) return;
    void ask(question);
  };

  const reset = () => {
    currentRequest.current++;
    setMessages([]);
    setQuestion('');
    setError('');
    setBusy(false);
  };

  const museumExhibits = world.rooms.flatMap(room => room.items).slice(0, 10);
  const suggestions = item ? QUESTIONS : MUSEUM_QUESTIONS;

  return (
    <section className="living-curator" aria-label={item ? `Ask the Living Curator about ${item.title}` : 'Ask the Living Curator about your museum'}>
      <div className="living-curator-header">
        <span className="living-curator-title"><MessageCircle size={17} /> The Living Curator</span>
        {messages.length > 0 && <button type="button" className="living-curator-reset" onClick={reset} aria-label="Start a new curator conversation"><RotateCcw size={13} /> New conversation</button>}
      </div>
      <p className="living-curator-intro">{item ? <>Ask about <strong>{item.title}</strong>. Explore its imagined history, mysteries, and meaning.</> : 'Ask about your collection, or choose a real exhibit to explore.'}</p>
      <CuratorInferenceSelector value={inferenceMode} onChange={changeInference} disabled={PUBLIC_DEMO || busy} />
      {messages.length === 0 && <div className="living-curator-suggestions" aria-label="Suggested questions">
        {suggestions.map(prompt => <button key={prompt} type="button" disabled={PUBLIC_DEMO || busy} title={PUBLIC_DEMO ? 'AI conversations are unavailable in the public demo' : undefined} onClick={() => void ask(prompt)}><Sparkles size={13} />{prompt}</button>)}
      </div>}
      {messages.length > 0 && <div className="living-curator-transcript" role="log" aria-label="Curator conversation" aria-live="polite">
        {messages.map(message => <div key={message.id} className={`living-curator-message living-curator-${message.role}`}>
          <span className="living-curator-speaker">{message.role === 'visitor' ? 'You' : 'Curator'}</span>
          <p>{message.text}</p>
          {message.source && <small className="living-curator-inference-label">
            {message.source === 'ON_DEVICE' ? '● Verified on-device Gemini Nano' : message.source === 'IN_CLOUD' ? '● Verified cloud Gemini' : 'Demo response'}
            {message.elapsedMs != null ? ` · ${(message.elapsedMs / 1000).toFixed(1)}s` : ''}
            {message.requestedMode === 'hybrid' ? ' · Hybrid selected' : ''}
          </small>}
        </div>)}
        <div ref={transcriptEnd} />
      </div>}
      {busy && <p className="living-curator-status" role="status">The curator is considering your question…</p>}
      {error && <p className="living-curator-error" role="alert">{error}</p>}
      <form className="living-curator-form" onSubmit={submit}>
        <label className="living-curator-question-label" htmlFor={`living-curator-question-${item?.id ?? 'museum'}`}>Your question</label>
        <div className="living-curator-compose">
          <textarea id={`living-curator-question-${item?.id ?? 'museum'}`} value={question} maxLength={350} rows={2} onChange={event => setQuestion(event.target.value)} placeholder={item ? "What else can you tell me about this discovery?" : "What should I see in this museum?"} disabled={PUBLIC_DEMO || busy} />
          <button type="submit" disabled={PUBLIC_DEMO || busy || !question.trim()} aria-label="Ask the curator" title={PUBLIC_DEMO ? 'AI conversations are unavailable in the public demo' : undefined}><Send size={17} /></button>
        </div>
      </form>
      {!item && onFocusExhibit && museumExhibits.length > 0 && (
        <div className="living-curator-works">
          <span>Explore an actual work</span>
          {museumExhibits.map(exhibit => (
            <button key={exhibit.id} type="button" onClick={() => onFocusExhibit(exhibit.id)}>
              {exhibit.title} <span aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
      )}
      <p className="living-curator-footnote">{PUBLIC_DEMO ? 'AI conversations are unavailable in this public demo. You can still explore the museum and its exhibits.' : 'AI curator: Hybrid mode uses on-device AI when available and may fall back to the cloud. Cloud usage may incur charges.'}</p>
    </section>
  );
}
