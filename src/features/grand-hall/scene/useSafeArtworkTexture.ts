/** Shared artwork texture loading, caching, and retry logic. */

import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';

/** Successful artwork textures are reused across preview and saved displays. */
const textures = new Map<string, Texture>();
const pending = new Map<string, Promise<Texture>>();

function loadArtwork(url: string): Promise<Texture> {
  const existing = textures.get(url);
  if (existing) return Promise.resolve(existing);
  const inflight = pending.get(url);
  if (inflight) return inflight;

  const request = new Promise<Texture>((resolve, reject) => {
    const loader = new TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      texture => {
        texture.colorSpace = SRGBColorSpace;
        texture.needsUpdate = true;
        textures.set(url, texture);
        resolve(texture);
      },
      undefined,
      error => reject(error),
    );
  });
  pending.set(url, request);
  void request.finally(() => {
    if (pending.get(url) === request) pending.delete(url);
  }).catch(() => undefined);
  return request;
}

/** Load and cache the exact Three.js texture before a visitor chooses a display.
 * This uses the same loader and texture cache as the actual painting renderer.
 */
export function preloadArtworkTexture(url: string): Promise<Texture> {
  return loadArtwork(url);
}

/** True when a decoded texture is available for immediate display. */
export function isArtworkTextureCached(url: string): boolean {
  return textures.has(url);
}

/**
 * Image URLs can temporarily fail due to connectivity or CORS. Retry them
 * instead of blacklisting the URL until the visitor restarts the app.
 * Shared cached textures are intentionally not disposed by individual exhibits.
 */
export function useSafeArtworkTexture(url: string): Texture | null {
  // Rendering may be demand-driven: request a frame after asynchronous loading.
  const invalidate = useThree(state => state.invalidate);

  const [state, setState] = useState<{ url: string; texture: Texture | null }>(() => ({
    url,
    texture: url ? textures.get(url) ?? null : null,
  }));

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    if (!url) {
      setState({ url, texture: null });
      return;
    }

    const cached = textures.get(url);
    setState({ url, texture: cached ?? null });
    if (cached) {
      invalidate();
      return;
    }

    const tryLoad = () => {
      void loadArtwork(url).then(texture => {
        if (active) {
          setState({ url, texture });
          invalidate();
        }
      }).catch(error => {
        if (!active) return;
        attempt += 1;
        console.warn(`[Museum artwork] Load attempt ${attempt} failed:`, error);
        if (attempt < 4) timeout = setTimeout(tryLoad, 900 * attempt);
      });
    };
    tryLoad();
    return () => {
      active = false;
      if (timeout) clearTimeout(timeout);
    };
  }, [url, invalidate]);

  return state.url === url ? state.texture : textures.get(url) ?? null;
}
