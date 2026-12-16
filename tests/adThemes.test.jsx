import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildAdThemes, parseSegment, themeFor } from '../scripts/lib/adThemes.js';
import { AdBubbleView, bubbleTree, fitLabel, packTree, repeatsByTheme, wrapLabel } from '../src/explore/viz/AdBubbles.jsx';

// Synthetic segment ids in the export's formats (no real ones).
const LIST = [
  '1P_Custom_ArtistAffinity_abc123',
  '1P_Custom_ArtistAffinity_def456',
  'targeting:00000000-0000-0000-0000-000000000000',
  'anti-targeting:00000000-0000-0000-0000-000000000001',
  '0123456789abcdef'.repeat(2),
  '[Test] - 3P_Custom_Imaginary Yacht Owners_US',
  '1P_Custom_EventAffinity_made up test not real 2025_aa11bb',
  '1P_Custom_Power_Users',
  '1P_Custom_EventAffinity_Imaginary Fest_1a2b3c',
  'Interest | Music | Funk | Funk(1P)',
  'Interest | Business and Finance | Startups | Startups(1P)',
  'Purchase Intent* | Travel and Tourism | Travel and Tourism | Travel and Tourism(1P)',
  '3P_Cat Owners_US',
  '3P_Cat Owners_ES',
  '3P_Cat Owner_AU',
  '3P_Custom_Pretend Cola Buyers_2Jan2021_US',
  '3P_Custom_Pretend Cola Buyers_4Feb2022_US',
  '3P_Custom_Software Developers and IT',
  '3P_Custom_Skin Care Buyers_2Jan2021',
  '3P_Custom_HHI $75K+_US',
  '3P_Custom_Politics_Pretend Party_US [Restricted Use]',
  '3P_Married_US',
  '2P_Acme Pharma Inc._LAL-SITE S1.26 D10ToD10 | 1_31-Mar-2026_US_Lookalike',
  '2P_Pepsico, Inc._Pretend Sippers_09-Feb-2026_US_Lookalike',
  'Custom Audience_Imaginary Startup',
];

describe('parseSegment', () => {
  it('counts opaque ids as hidden', () => {
    expect(parseSegment(LIST[0]).hidden).toBe('artists');
    expect(parseSegment(LIST[2]).hidden).toBe('targeting');
    expect(parseSegment(LIST[3]).hidden).toBe('excluded');
    expect(parseSegment(LIST[4]).hidden).toBe('ids');
    expect(parseSegment(LIST[5]).hidden).toBe('tests');
    expect(parseSegment(LIST[6]).hidden).toBe('tests');
  });

  it('strips dates and trailing country codes, keeping them as facts', () => {
    const p = parseSegment('3P_Custom_Pretend Cola Buyers_2Jan2021_US');
    expect(p).toMatchObject({ source: 'broker', name: 'Pretend Cola Buyers' });
    expect([...p.years]).toEqual([2021]);
    expect([...p.countries]).toEqual(['US']);
    // "IT" inside a name is not a country
    expect(parseSegment('3P_Custom_Software Developers and IT').name).toBe('Software Developers and IT');
  });

  it('reads brand lists, naming opaque ones by advertiser', () => {
    expect(parseSegment(LIST[22])).toMatchObject({ source: 'brand', advertiser: 'Acme Pharma', name: 'Acme Pharma lookalikes' });
    expect(parseSegment(LIST[23])).toMatchObject({ source: 'brand', advertiser: 'PepsiCo', name: 'PepsiCo: Pretend Sippers', theme: 'food' });
    expect(parseSegment(LIST[24])).toMatchObject({ source: 'brand', name: 'Imaginary Startup audience' });
  });

  it('reads Spotify labels and its interest taxonomy', () => {
    expect(parseSegment(LIST[8])).toMatchObject({ source: 'spotify', name: 'Into Imaginary Fest', theme: 'entertainment' });
    expect(parseSegment(LIST[9])).toMatchObject({ name: 'Funk music', theme: 'spotify' });
    expect(parseSegment(LIST[10])).toMatchObject({ name: 'Startups', theme: 'work' });
  });
});

describe('themeFor', () => {
  const th = (raw) => themeFor(parseSegment(raw));
  it('puts personal guesses in personal themes first', () => {
    expect(th('3P_Custom_HHI $75K+_US')).toBe('money');
    expect(th('3P_Custom_Politics_Pretend Party_US [Restricted Use]')).toBe('politics');
    expect(th('3P_Married_US')).toBe('life');
  });
  it('keeps look-alike keywords apart', () => {
    expect(th('3P_Custom_Skin Care Buyers_2Jan2021')).toBe('shopping'); // not skiing
    expect(th('3P_Custom_Cat Food Buyers_18Jan2022')).toBe('home'); // pets before food
    expect(th('3P_Professional Basketball Fans_US')).toBe('sports');
  });
});

describe('buildAdThemes', () => {
  const r = buildAdThemes(LIST);
  it('accounts for every label', () => {
    expect(r.total).toBe(LIST.length);
    expect(r.shown + r.hidden.total).toBe(LIST.length);
    expect(r.hidden).toMatchObject({ artists: 2, targeting: 1, excluded: 1, ids: 1, tests: 2 });
  });
  it('merges copies of a segment across countries and plurals', () => {
    const cats = r.themes.find((t) => t.id === 'home').segments.find((s) => /cat owner/i.test(s.name));
    expect(cats.count).toBe(3);
    expect(cats.countries).toEqual(['AU', 'ES', 'US']);
    const cola = r.themes.find((t) => t.id === 'food').segments.find((s) => s.name === 'Pretend Cola Buyers');
    expect(cola).toMatchObject({ count: 2, years: [2021, 2022] });
  });
  it('flags personal themes and brands', () => {
    expect(r.themes.filter((t) => t.personal).map((t) => t.id).sort()).toEqual(['health', 'life', 'money', 'politics']);
    expect(r.brands.find((b) => b.name === 'Acme Pharma')?.personal).toBe(true);
    expect(r.brands.find((b) => b.name === 'PepsiCo')?.personal).toBe(false);
  });
});

describe('AdBubbles', () => {
  const data = buildAdThemes(LIST);
  it('folds personal themes into one bubble until shown', () => {
    const off = bubbleTree(data, false).children.map((c) => c.id);
    expect(off).toContain('personal');
    expect(off).not.toContain('t:money');
    const on = bubbleTree(data, true).children.map((c) => c.id);
    expect(on).toContain('t:money');
    expect(on).not.toContain('personal');
    expect(on).toContain('hidden');
  });
  it('packs every bubble inside the square', () => {
    const root = packTree(bubbleTree(data, true), 500);
    for (const n of root.descendants()) {
      expect(n.x - n.r).toBeGreaterThanOrEqual(-0.01);
      expect(n.x + n.r).toBeLessThanOrEqual(500.01);
    }
  });
  it('fits labels or drops them', () => {
    expect(fitLabel('Short', 200, 12)).toBe('Short');
    expect(fitLabel('A much longer label than fits', 60, 12)).toMatch(/…$/);
    expect(fitLabel('Anything', 10, 12)).toBeNull();
  });
  it('wraps labels onto lines and marks cuts', () => {
    expect(wrapLabel('Shopping & style', 80, 12)).toEqual({ lines: ['Shopping &', 'style'], cut: false, perLine: 11 });
    const w = wrapLabel('One two three four five six seven', 60, 12, 2);
    expect(w.cut).toBe(true);
    expect(w.lines).toHaveLength(2);
    expect(w.lines[1]).toMatch(/…$/);
    expect(wrapLabel('Anything', 10, 12)).toBeNull();
  });
  it('lists only repeated segments, keeping personal ones folded', () => {
    const off = repeatsByTheme(data, false);
    expect(off.flatMap((g) => g.items.map((x) => x.seg.name))).toEqual(expect.arrayContaining(['Cat Owners', 'Pretend Cola Buyers']));
    expect(off.every((g) => g.items.every((x) => x.seg.count > 1))).toBe(true);
    expect(off.some((g) => g.theme.personal)).toBe(false);
    const html = renderToString(<AdBubbleView data={data} />);
    expect(html).toContain('Seen more than once');
  });
  it('renders without personal names by default', () => {
    const html = renderToString(<AdBubbleView data={data} />);
    expect(html).toContain('Show personal data');
    expect(html).toContain('Hidden stuff');
    expect(html).not.toContain('Pretend Party');
    expect(html).not.toContain('Acme Pharma');
  });
});
