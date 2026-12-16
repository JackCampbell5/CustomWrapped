// Spotify client pacing: a per-run call budget and a log line per request. fetch is faked; nothing
// reaches Spotify.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApi, CallLimitError } from '../scripts/lib/spotify/api.js';

const auth = { token: async () => 'token', invalidate: () => {} };

afterEach(() => vi.unstubAllGlobals());

describe('createApi', () => {
  it('logs every request and stops at maxCalls without contacting Spotify again', async () => {
    const fetch = vi.fn(async () => new Response('{"id":"x"}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const lines = [];
    const api = createApi({ auth, minIntervalMs: 0, maxCalls: 2, log: (s) => lines.push(s) });

    await api.artist('a1');
    await api.search('Some Artist', 'artist');
    await expect(api.album('b1')).rejects.toBeInstanceOf(CallLimitError);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(api.calls).toBe(2);
    expect(lines).toEqual(['  [1/2] /artists/a1', '  [2/2] search artist "Some Artist"']);
  });

  it('waits minIntervalMs between requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const api = createApi({ auth, minIntervalMs: 60, maxCalls: 5 });
    const t0 = Date.now();
    await api.artist('a');
    await api.artist('b');
    await api.artist('c');
    expect(Date.now() - t0).toBeGreaterThanOrEqual(110);
  });
});
