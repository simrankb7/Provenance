/** Text-inference preference selector for the AI curator. */

import { Cloud, Cpu, RefreshCw } from 'lucide-react';
import type { CuratorInferenceMode } from '../services/aiLogic';
import './CuratorInferenceSelector.css';

const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === 'true';

/** A request preference; completed replies still reveal the actual inference source. */
export function CuratorInferenceSelector({
  value,
  onChange,
  disabled = false,
}: {
  value: CuratorInferenceMode;
  onChange: (mode: CuratorInferenceMode) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="curator-mode-picker" disabled={disabled}>
      <legend>How should the curator answer?</legend>
      <div className="curator-mode-buttons">
        <button type="button" aria-pressed={value === 'hybrid'} className={value === 'hybrid' ? 'selected' : ''} onClick={() => onChange('hybrid')} disabled={disabled} title={PUBLIC_DEMO ? 'AI inference is unavailable in the public demo.' : 'Use on-device when available; otherwise use the cloud'}>
          <RefreshCw size={14} /> Hybrid
        </button>
        <button type="button" aria-pressed={value === 'on-device'} className={value === 'on-device' ? 'selected' : ''} onClick={() => onChange('on-device')} disabled={disabled} title={PUBLIC_DEMO ? 'AI inference is unavailable in the public demo.' : 'Only use Gemini Nano 4 in Chrome. No cloud fallback.'}>
          <Cpu size={14} /> On-device
        </button>
        <button type="button" aria-pressed={value === 'cloud'} className={value === 'cloud' ? 'selected' : ''} onClick={() => onChange('cloud')} disabled={disabled} title={PUBLIC_DEMO ? 'AI inference is unavailable in the public demo.' : 'Only use the cloud Gemini model; usage may be billed'}>
          <Cloud size={14} /> Cloud
        </button>
      </div>
      <small>
        {PUBLIC_DEMO
          ? 'AI inference is unavailable in the public demo.'
          : value === 'hybrid'
            ? 'Prefers Gemini Nano 4 in Chrome; may use billed cloud fallback.'
            : value === 'on-device'
              ? 'Gemini Nano 4 only (Chrome). Requests fail if the on-device model is unavailable.'
              : 'Cloud only. Gemini API requests may incur charges.'}
      </small>
    </fieldset>
  );
}
