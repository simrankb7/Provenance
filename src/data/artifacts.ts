/** Static sample artifacts for the public exhibition. */

import type { Artifact } from '../types/museum';

export const artifacts: Artifact[] = [
  {
    id: 'memory-clock', title: 'The Memory Clock', subtitle: 'A mechanism for borrowed time',
    era: 'The Age of Glass · Year 412', collection: 'The Aurelian Empire',
    description: 'An ornate instrument said to measure the years that history has forgotten.',
    story: 'Aurelian scholars believed the past could be preserved in crystal. The Memory Clock was reportedly built to capture the final hour of every forgotten city. Its thirteen hands never pointed to the same hour twice.',
    symbol: '◉', tone: 'gold', related: ['silent-crown', 'last-archive']
  },
  {
    id: 'silent-crown', title: 'The Silent Crown', subtitle: 'A sovereign without a voice',
    era: 'The Age of Glass · Year 438', collection: 'The Aurelian Empire',
    description: 'A transparent crown worn by rulers who had surrendered the right to speak.',
    story: 'According to the fictional Aurelian chronicles, monarchs wore this crown during the Ceremony of Unspoken Truths. Each jewel recorded an oath, but no one could retrieve its words after the empire fell.',
    symbol: '♛', tone: 'violet', related: ['memory-clock', 'last-archive']
  },
  {
    id: 'last-archive', title: 'The Last Archive', subtitle: 'A city contained in light',
    era: 'The Sundering · Year 501', collection: 'The Aurelian Empire',
    description: 'A crystalline sphere holding a miniature likeness of a vanished capital.',
    story: 'The Last Archive is the only surviving representation of the capital city of Aurel. Some stories claim the glass contains memories from its final night; others insist the sphere is itself the lost city.',
    symbol: '✧', tone: 'blue', related: ['memory-clock', 'silent-crown']
  }
];
