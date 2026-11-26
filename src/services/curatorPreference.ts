/** Persistence of the AI curator inference preference. */

import type { CuratorInferenceMode } from './aiLogic';
const STORAGE_KEY = 'provenance:curator-inference:v1';
export function readCuratorInferenceMode(): CuratorInferenceMode {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === 'cloud' || value === 'on-device' || value === 'hybrid') return value;
  } catch { /* private mode */ }
  return 'hybrid';
}
export function saveCuratorInferenceMode(value: CuratorInferenceMode): void {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode */ }
}
