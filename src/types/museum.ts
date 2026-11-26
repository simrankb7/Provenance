/** Shared museum domain types. */

export type Artifact = {
  id: string;
  title: string;
  subtitle: string;
  era: string;
  collection: string;
  description: string;
  story: string;
  symbol: string;
  tone: 'gold' | 'violet' | 'blue';
  related: string[];
};
export type CuratorReply = { text: string; source: 'DEMO' | 'ON_DEVICE' | 'IN_CLOUD' };
