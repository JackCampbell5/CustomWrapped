import { createContext, useContext, useState } from 'react';
import { artKey } from '../lib/artKey.js';
import { gradientHues } from '../lib/hash.js';
import { useJson } from '../data/load.js';

const ArtContext = createContext(null);

export function ArtProvider({ children }) {
  const { data } = useJson('art');
  return <ArtContext.Provider value={data && data.tracks ? data : null}>{children}</ArtContext.Provider>;
}

export { artKey };
export const useArtMeta = () => useContext(ArtContext);

/** Deterministic gradient art used when there is no Spotify image (or no API keys). */
export function GradientArt({ seed, label, className = '', round = false }) {
  const { h1, h2, angle } = gradientHues(seed || label || '?');
  const initials = String(label ?? '?')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <div
      aria-hidden="true"
      className={`relative grid place-items-center overflow-hidden @container ${round ? 'rounded-full' : ''} ${className}`}
      style={{
        background: `radial-gradient(circle at 28% 22%, hsl(${h1} 95% 72% / .95), transparent 55%), radial-gradient(circle at 80% 85%, hsl(${h2} 90% 60% / .9), transparent 60%), linear-gradient(${angle}deg, hsl(${h1} 80% 48%), hsl(${h2} 85% 38%))`,
      }}
    >
      <span aria-hidden="true" className="text-[34cqw] font-black leading-none tracking-tighter text-white/90 mix-blend-overlay">
        {initials || '♪'}
      </span>
    </div>
  );
}

/**
 * Album / artist / show art with graceful fallback.
 * Decorative (alt=""): every caller shows the name as text right beside the art.
 * @param {{ kind: 'tracks'|'artists'|'albums'|'shows', item: {k?: string, key?: string, name: string, artist?: string}, small?: boolean, round?: boolean, priority?: boolean, className?: string }} props
 *   priority: the view's main (LCP) image; loads eagerly at high priority. Use on at most one image per view.
 */
export function Art({ kind, item, small = false, round = false, priority = false, className = '' }) {
  const meta = useArtMeta();
  const [failed, setFailed] = useState(false);
  const key = artKey(kind, { k: item?.key ?? item?.k, name: item?.name, artist: item?.artist });
  const m = meta?.[kind]?.[key];
  const src = m ? (small ? m.imgSm ?? m.img : m.img ?? m.imgSm) : null;
  const label = item?.name ?? '';
  if (!src || failed) return <GradientArt seed={key} label={label} round={round} className={className} />;
  return (
    <img
      src={src}
      alt=""
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${round ? 'rounded-full' : ''} ${className}`}
    />
  );
}
