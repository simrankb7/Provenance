/** Museum color palettes keyed by visual theme. */

import type { MuseumTheme } from '../../../types/museum3d';

export const MUSEUM_PALETTES = {
  celestial: {
    stone: '#e4d8d5', stoneShadow: '#c3b5c3', marble: '#f1e6e0',
    gold: '#bd966c', goldLight: '#eed5a9', violet: '#766285',
    plum: '#43344e', skyTop: '#453958', skyBottom: '#be9ebc',
    crystal: '#a894cd', light: '#ffe7cd', floor: '#c9bac7',
  },
  rose: {
    stone: '#ead8d5', stoneShadow: '#caaeb7', marble: '#f6e7dc',
    gold: '#bb9370', goldLight: '#f1d7ac', violet: '#9a7b96',
    plum: '#584052', skyTop: '#6e5367', skyBottom: '#cda8b5',
    crystal: '#caa7ce', light: '#ffe2cc', floor: '#dac5c9',
  },
  nocturne: {
    stone: '#bfb8cb', stoneShadow: '#89809d', marble: '#ddd7e1',
    gold: '#bd9c7a', goldLight: '#e9d1ad', violet: '#7b659b',
    plum: '#342b4b', skyTop: '#241f3d', skyBottom: '#776b9b',
    crystal: '#9b8ccf', light: '#eadce5', floor: '#afa7c0',
  },
} as const;

export type MuseumPalette = typeof MUSEUM_PALETTES[MuseumTheme];
