import { itemKey, norm } from '../../scripts/lib/normalize.js';

/** Resolve the art.json key for an item. kind: tracks | artists | albums | shows */
export function artKey(kind, { k, name, artist }) {
  if (k) return k;
  if (kind === 'tracks' || kind === 'albums') return itemKey(artist, name);
  return norm(name);
}
