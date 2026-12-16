// Minimal, quota-friendly Spotify Web API client (2026 Development Mode rules):
// single-item endpoints only, search limit <= 10, throttled, honors Retry-After.
// Spotify limits apps over a rolling 30-second window and answers a long burst with a lockout of up to
// a day, so the client goes slowly (1 request/second) and stops after `maxCalls` per run; the cache
// keeps everything fetched, so the next run picks up where this one stopped.
const API = 'https://api.spotify.com/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** "/artists/abc" or 'search artist "Name"' for the call log. */
function describeRequest(pathAndQuery) {
  const [p, qs] = pathAndQuery.split('?');
  if (p !== '/search') return p;
  const q = new URLSearchParams(qs);
  return `search ${q.get('type')} "${q.get('q')}"`;
}

export class ForbiddenError extends Error {}
export class QuotaError extends Error {}
/** This run's own call budget is used up (not a Spotify error): run the build again to continue. */
export class CallLimitError extends Error {}

/** Default pace and per-run budget (build-data.js: --max-calls N overrides the budget). */
export const API_MIN_INTERVAL_MS = 1000;
export const API_MAX_CALLS = 200;

/**
 * @param {{ auth: ReturnType<import('./auth.js').createAuth>, minIntervalMs?: number, maxCalls?: number, log?: (s: string) => void }} opts
 *   Every request (retries included) is logged and counts toward maxCalls.
 */
export function createApi({ auth, minIntervalMs = API_MIN_INTERVAL_MS, maxCalls = API_MAX_CALLS, log = () => {} }) {
  let last = 0;
  let calls = 0;

  async function request(pathAndQuery, attempt = 0) {
    const wait = last + minIntervalMs - Date.now();
    if (calls >= maxCalls) throw new CallLimitError(`reached this run's limit of ${maxCalls} calls`);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    calls++;
    log(`  [${calls}/${maxCalls}] ${describeRequest(pathAndQuery)}${attempt ? ` (retry ${attempt})` : ''}`);
    const token = await auth.token();
    let res;
    try {
      res = await fetch(`${API}${pathAndQuery}`, { headers: { Authorization: `Bearer ${token}` } });
    } catch (e) {
      if (attempt < 3) {
        await sleep(1000 * 2 ** attempt);
        return request(pathAndQuery, attempt + 1);
      }
      throw e;
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after')) || 2 ** attempt;
      if (retryAfter > 300 || attempt >= 6) throw new QuotaError(`rate limited (Retry-After ${retryAfter}s)`);
      log(`  rate limited; waiting ${retryAfter}s`);
      await sleep(retryAfter * 1000 + 250);
      return request(pathAndQuery, attempt + 1);
    }
    if (res.status === 401 && attempt < 1) {
      auth.invalidate();
      return request(pathAndQuery, attempt + 1);
    }
    if (res.status === 403) throw new ForbiddenError(`403 on ${pathAndQuery.split('?')[0]}`);
    if (res.status === 404 || res.status === 400) return null;
    if (res.status >= 500 && attempt < 3) {
      await sleep(1000 * 2 ** attempt);
      return request(pathAndQuery, attempt + 1);
    }
    if (!res.ok) throw new Error(`Spotify ${res.status} on ${pathAndQuery.split('?')[0]}`);
    return res.json();
  }

  return {
    maxCalls,
    get calls() {
      return calls;
    },
    track: (id) => request(`/tracks/${encodeURIComponent(id)}`),
    artist: (id) => request(`/artists/${encodeURIComponent(id)}`),
    album: (id) => request(`/albums/${encodeURIComponent(id)}`),
    show: (id) => request(`/shows/${encodeURIComponent(id)}?market=US`),
    search: (q, type) => request(`/search?${new URLSearchParams({ q, type, limit: '10', market: 'US' })}`),
  };
}

// ---- trimming: keep only fields the app uses; every field may be missing (2026 API changes)
const imgs = (arr) =>
  Array.isArray(arr) && arr.length
    ? [...arr].filter((i) => i?.url).sort((a, b) => (b.width ?? 0) - (a.width ?? 0)).map((i) => ({ url: i.url, w: i.width ?? null }))
    : null;

export const trimAlbum = (a) =>
  a ? { id: a.id ?? null, name: a.name ?? null, releaseDate: a.release_date ?? null, images: imgs(a.images), artists: (a.artists ?? []).map((x) => ({ id: x?.id ?? null, name: x?.name ?? null })) } : null;

export const trimTrack = (t) =>
  t
    ? {
        id: t.id ?? null,
        name: t.name ?? null,
        durationMs: typeof t.duration_ms === 'number' ? t.duration_ms : null,
        explicit: typeof t.explicit === 'boolean' ? t.explicit : null,
        artists: (t.artists ?? []).map((x) => ({ id: x?.id ?? null, name: x?.name ?? null })),
        album: trimAlbum(t.album),
      }
    : null;

export const trimArtist = (a) => (a ? { id: a.id ?? null, name: a.name ?? null, genres: Array.isArray(a.genres) ? a.genres : null, images: imgs(a.images) } : null);

export const trimShow = (s) => (s ? { id: s.id ?? null, name: s.name ?? null, publisher: s.publisher ?? null, images: imgs(s.images) } : null);
