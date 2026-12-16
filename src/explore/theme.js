// Dashboard color tokens for both color schemes (validated reference palette: light and dark columns).
// Page chrome (backgrounds, text, borders) lives in CSS variables (src/index.css) and switches by itself;
// this file holds the same values for code that needs real hex strings: SVG/canvas drawing, chart
// libraries and color interpolation. T is swapped in place by setPalette() (src/lib/scheme.js calls it
// before re-rendering), so always read T.x at render time, never copy a value into a module constant.
export const DARK = {
  page: '#0b0b0b',
  surface: '#191919',
  text: '#efefef',
  text2: '#9c9c9c',
  grid: '#303030',
  axis: '#474747',
  border: 'rgba(255,255,255,0.10)',
  hover: 'rgba(255,255,255,0.05)', // chart hover band behind a bar
  // categorical, fixed order
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  // sequential blue for magnitude on a dark surface: low = dark (recedes), high = light
  seq: ['#0f4a96', '#1b64be', '#338ced', '#6aabf1', '#b6d5f8'],
  empty: '#242424',
  home: '#4a4a4a', // "home" zone in the places chart: a neutral that recedes
};

export const LIGHT = {
  page: '#f9f9f9',
  surface: '#ffffff',
  text: '#191919',
  text2: '#666666',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  border: 'rgba(0,0,0,0.10)',
  hover: 'rgba(0,0,0,0.05)',
  series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  // sequential blue on a light surface: low = light (recedes), high = dark
  seq: ['#b6d5f8', '#6aabf1', '#338ced', '#1b64be', '#0f4a96'],
  empty: '#ececec',
  home: '#b5b5b5',
};

export const T = { ...DARK, series: [...DARK.series], seq: [...DARK.seq] };

// Live bindings: importers always see the current scheme's value.
export let MUSIC = T.series[0];
export let PODCAST = T.series[1];

/** Swap every token to the given scheme ('light' | 'dark'). */
export function setPalette(scheme) {
  const p = scheme === 'light' ? LIGHT : DARK;
  Object.assign(T, p, { series: [...p.series], seq: [...p.seq] });
  MUSIC = T.series[0];
  PODCAST = T.series[1];
}

/** Bin a value into the sequential ramp using thresholds from the non-zero values (quantiles). */
export function seqScale(values) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] ?? 0;
  const cuts = [q(0.2), q(0.4), q(0.6), q(0.8)];
  const empty = T.empty;
  const seq = T.seq;
  return (v) => {
    if (!v) return empty;
    let i = 0;
    while (i < cuts.length && v > cuts[i]) i++;
    return seq[i];
  };
}

// Song garden petals by the time of day a song leans toward ('any' = no lean). Checked against the dark page (>= 3:1); the lightness-band check is waived
// because the band is also always named in text (tooltip, table, legend). The garden is a night scene in both schemes.
export const BAND = { dawn: '#ff8a65', day: '#f2d03b', dusk: '#d9387c', night: '#6a5cf0', any: '#a9a3c4' };
