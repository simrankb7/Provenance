/** World defaults and local demo persistence. */

import type { MuseumWorld } from '../types/world';
const KEY = 'impossible-museum-worlds-v2';
export function loadLocalWorlds(): MuseumWorld[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(data) ? data as MuseumWorld[] : []; }
  catch { return []; }
}
export function saveLocalWorlds(worlds: MuseumWorld[]): void { localStorage.setItem(KEY, JSON.stringify(worlds)); }
export function newWorld(ownerId: string): MuseumWorld {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), ownerId, title: 'An unnamed world', description: '', atmosphere: 'A quiet place awaiting imagination', style: 'surreal', displayMode: '2d', status: 'draft', createdAt: now, updatedAt: now,
    rooms: [{ id: crypto.randomUUID(), title: 'The First Gallery', description: 'The first room in a world that has yet to be discovered.', items: [] }]
  };
}
export const demoUserId = 'local-demo-visitor';
