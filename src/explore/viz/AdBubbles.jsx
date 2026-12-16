// "What advertisers think you're into": every ad segment in the Account export as packed bubbles.
//   outer bubble = a theme (Food & drink, Cars & travel...)    inner bubble = one segment, sized by how many copies of it the file has
//   outline      = who made it: solid Spotify, dashed a brand's lookalike list, dotted an outside data broker
//   grey bubbles = personal themes (money, health, family, politics), folded into one until "Show personal data" is on,
//                  and the hidden stuff (artist codes, targeting ids, test lists) that the file can't name.
// Click a bubble to zoom into it; the side panel lists its segments, and a segment opens its detail card.
import { hierarchy, pack } from 'd3-hierarchy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useViz } from '../../data/load.js';
import * as f from '../../lib/format.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { downloadSvgAsPng, escapeXml, wrapChars } from '../../lib/saveImage.js';
import { Icon } from '../Nav.jsx';
import { T } from '../theme.js';
import { Empty, useHideTip, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const SOURCE = {
  spotify: { label: 'Spotify', dash: undefined, long: 'Spotify’s own label, made from how you use the app.' },
  brand: { label: 'A brand', dash: '5 3', long: 'A brand gave Spotify its customer list, and Spotify matched you as someone similar (a “lookalike”).' },
  broker: { label: 'Data broker', dash: '1.5 3', long: 'Bought from an outside data company and matched to your account.' },
};
const COLOR_ORDER = ['spotify', 'entertainment', 'food', 'shopping', 'sports', 'travel', 'home', 'work'];
// [key, one, many, why]
const HIDDEN_TEXT = [
  ['artists', 'artist they tag you as a fan of', 'artists they tag you as a fan of', 'Each one is stored as a code, so the file never says which artist.'],
  ['targeting', 'targeting list known only by an ID', 'targeting lists known only by an ID', 'Campaign audiences you are in, with no name attached.'],
  ['excluded', 'list that keeps ads away from you', 'lists that keep ads away from you', '“Anti-targeting”: advertisers use these to skip people like you.'],
  ['tests', 'test list nobody cleaned up', 'test lists nobody cleaned up', 'Spotify and advertisers trying things out. Some are named “test not real”.'],
  ['ids', 'other unreadable code', 'other unreadable codes', 'A bare id with no name.'],
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth || 640);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Cut a label to what fits in `px` at `font` px, or null when not even a word fits. */
export function fitLabel(text, px, font) {
  const n = Math.floor(px / (font * 0.56));
  if (n < 4) return null;
  return text.length <= n ? text : `${text.slice(0, n - 1).trimEnd()}…`;
}

/**
 * Word-wrap a label into at most `maxLines` lines of `px` width at `font` px.
 * @returns {{ lines: string[], cut: boolean, perLine: number } | null}  null when not even 4 characters fit
 */
export function wrapLabel(text, px, font, maxLines = 2) {
  const n = Math.floor(px / (font * 0.56));
  if (n < 4) return null;
  let lines = [];
  for (const w of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last != null && `${last} ${w}`.length <= n) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  const ell = (l) => (l.length >= n ? `${l.slice(0, n - 1).trimEnd()}…` : `${l}…`);
  let cut = false;
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = ell(lines[maxLines - 1]);
    cut = true;
  }
  lines = lines.map((l) => {
    if (l.length <= n) return l;
    cut = true;
    return `${l.slice(0, n - 1).trimEnd()}…`;
  });
  return { lines, cut, perLine: n };
}

/** Theme color (read at render time, so it follows the light/dark switch). */
export function themeColor(theme) {
  if (theme.personal) return T.text2;
  const i = COLOR_ORDER.indexOf(theme.id);
  return i >= 0 ? T.series[i] : T.axis;
}

/**
 * The bubble tree for one state of the personal switch.
 * @returns {{ id: string, kind: 'root'|'theme'|'locked'|'hidden'|'seg', value?: number, theme?: any, seg?: any, children?: any[] }}
 */
export function bubbleTree(data, showPersonal) {
  const themes = data.themes.filter((t) => showPersonal || !t.personal);
  const locked = showPersonal ? [] : data.themes.filter((t) => t.personal);
  const children = themes.map((t) => ({
    id: `t:${t.id}`,
    kind: 'theme',
    theme: t,
    children: t.segments.map((s, i) => ({ id: `s:${t.id}:${i}`, kind: 'seg', value: s.count, seg: s, theme: t })),
  }));
  if (locked.length) children.push({ id: 'personal', kind: 'locked', value: locked.reduce((a, t) => a + t.count, 0), themes: locked });
  if (data.hidden?.total) children.push({ id: 'hidden', kind: 'hidden', value: data.hidden.total });
  return { id: 'root', kind: 'root', children };
}

/** Packed layout in an S×S square. */
export function packTree(tree, S) {
  const root = hierarchy(tree, (d) => d.children)
    .sum((d) => (d.children ? 0 : d.value ?? 0))
    .sort((a, b) => b.value - a.value);
  return pack().size([S, S]).padding((d) => (d.depth === 0 ? Math.max(4, S * 0.012) : 1.5))(root);
}

/** Zoom transform that fits `node` in the square. */
function viewFor(node, S) {
  const k = S / (node.r * 2 * 1.04);
  return { k, tx: S / 2 - node.x * k, ty: S / 2 - node.y * k };
}

export function BubbleChart({ data, showPersonal, focus, onFocus, selected, onSelect }) {
  const [ref, W] = useWidth();
  const reduced = usePrefersReducedMotion();
  const tip = useTip();
  const hideTip = useHideTip();
  // Zooming slides bubbles out from under the pointer without a mouseleave, so drop any open tooltip.
  useEffect(() => hideTip(), [focus, showPersonal, hideTip]);
  const S = clamp(W, 280, 720);
  const root = useMemo(() => packTree(bubbleTree(data, showPersonal), S), [data, showPersonal, S]);
  const nodes = useMemo(() => root.descendants().slice(1), [root]);
  const focusNode = (focus && root.children?.find((n) => n.data.id === focus)) || root;
  const { k, tx, ty } = viewFor(focusNode, S);
  const at = (n) => [n.x * k + tx, n.y * k + ty, n.r * k];
  const motion = reduced ? undefined : 'transform 650ms cubic-bezier(.2,.7,.2,1), opacity 400ms';

  const fill = (n) => {
    const d = n.data;
    if (d.kind === 'hidden') return T.empty;
    if (d.kind === 'locked') return T.text2;
    return themeColor(d.theme);
  };

  return (
    <div ref={ref} className="w-full">
      <svg
        width={S}
        height={S}
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto block max-w-full touch-manipulation select-none"
        role="group"
        aria-label={focus ? 'Zoomed in on one group. Click outside the bubble to zoom out.' : 'Ad segment themes as bubbles'}
        onClick={() => onFocus(null)}
      >
        <g style={{ transform: `translate(${tx}px, ${ty}px) scale(${k})`, transformOrigin: '0 0', transition: motion }}>
          {nodes.map((n) => {
            const d = n.data;
            const top = n.depth === 1;
            const c = fill(n);
            const inFocus = !focus || focus === d.id || n.parent?.data.id === focus;
            const isSel = d.kind === 'seg' && selected === d.id;
            const dash = d.kind === 'seg' ? SOURCE[d.seg.source]?.dash : d.kind === 'hidden' ? '6 4' : undefined;
            const zoomedHere = focus && focus === (top ? d.id : n.parent.data.id);
            const click = (e) => {
              e.stopPropagation();
              if (top) onFocus(focus === d.id ? null : d.id);
              else if (zoomedHere) onSelect(isSel ? null : d.id);
              else onFocus(n.parent.data.id);
            };
            const tipProps =
              d.kind === 'seg' && zoomedHere
                ? tip(d.seg.name, `${d.theme.label} · ${SOURCE[d.seg.source].label}${d.seg.count > 1 ? ` · ${d.seg.count} copies` : ''}`)
                : {};
            return (
              <circle
                key={d.id}
                cx={n.x}
                cy={n.y}
                r={n.r}
                fill={c}
                fillOpacity={top ? (d.kind === 'theme' ? 0.1 : 0.22) : isSel ? 0.95 : zoomedHere ? 0.6 : 0.42}
                stroke={isSel ? T.text : c}
                strokeWidth={isSel ? 2.5 : top ? 1.5 : 1}
                strokeDasharray={dash}
                vectorEffect="non-scaling-stroke"
                opacity={inFocus ? 1 : 0.25}
                className="cursor-pointer transition-[fill-opacity] hover:[fill-opacity:0.8]"
                style={{ transition: reduced ? undefined : 'opacity 400ms' }}
                onClick={click}
                {...tipProps}
              />
            );
          })}
        </g>

        {/* Labels sit outside the scaled group so text stays crisp; each one glides to its new spot. */}
        <g pointerEvents="none" fontFamily="inherit">
          {nodes.map((n) => {
            const d = n.data;
            const [x, y, r] = at(n);
            const top = n.depth === 1;
            const zoomedHere = focus && focus === (top ? d.id : n.parent.data.id);
            let wrap;
            let sub;
            let font;
            if (top) {
              if (focus === d.id && d.kind === 'theme') return null; // its segments are labelled instead; the panel names the group
              font = clamp(r / 4.2, 10.5, 17);
              const name = d.kind === 'hidden' ? 'Hidden stuff' : d.kind === 'locked' ? 'Personal (hidden)' : d.theme.label;
              wrap = wrapLabel(name, r * 1.75, font);
              sub = d.kind === 'hidden' ? `${f.int(d.value)} unreadable` : `${f.int(n.value)} labels`;
              if (r < 34) sub = null;
            } else {
              if (!zoomedHere || r < 15) return null;
              font = clamp(r / 3.4, 9, 14);
              wrap = wrapLabel(d.seg.name, r * 1.8, font, 3);
              // A stub like "V8 Bu…" says nothing: leave small bubbles to the tooltip and the list.
              if (wrap?.cut && wrap.perLine < 7) wrap = null;
              sub = r > 34 && d.seg.count > 1 ? `×${d.seg.count}` : null;
            }
            if (!wrap) return null;
            const dim = focus && !zoomedHere && !(top && focus === d.id);
            const lh = font * 1.1;
            const rows = wrap.lines.length + (sub ? 1 : 0);
            const y0 = -((rows - 1) * lh) / 2 + font * 0.35;
            const halo = { stroke: T.surface, strokeWidth: 3, strokeLinejoin: 'round', paintOrder: 'stroke' };
            return (
              <g key={d.id} style={{ transform: `translate(${x}px, ${y}px)`, transition: motion, opacity: dim ? 0 : 1 }}>
                <text textAnchor="middle" fontSize={font} fontWeight={top ? 800 : 600} fill={T.text} {...halo}>
                  {wrap.lines.map((l, i) => (
                    <tspan key={i} x="0" y={y0 + i * lh}>
                      {l}
                    </tspan>
                  ))}
                </text>
                {sub && (
                  <text textAnchor="middle" y={y0 + wrap.lines.length * lh} fontSize={Math.max(10, font * 0.78)} fill={T.text2} {...halo}>
                    {sub}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function SourceKey({ counts }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {Object.entries(SOURCE).map(([id, s]) => (
        <li key={id} className="flex items-center gap-2">
          <svg width="22" height="12" aria-hidden="true" className="shrink-0">
            <line x1="1" y1="6" x2="21" y2="6" stroke={T.text} strokeWidth="2" strokeDasharray={s.dash} />
          </svg>
          <span className="text-fg">{s.label}</span>
          {counts && <span className="ml-auto tabular-nums">{f.int(counts[id] ?? 0)}</span>}
        </li>
      ))}
    </ul>
  );
}

function PersonalButton({ on, onToggle, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full border border-strong/10 bg-surface px-3.5 py-1.5 text-sm font-semibold text-fg transition-colors hover:bg-strong/5 ${className}`}
    >
      <Icon name={on ? 'eyeOff' : 'eye'} className="h-4 w-4" />
      {on ? 'Hide personal data' : 'Show personal data'}
    </button>
  );
}

function SegmentDetail({ seg, theme }) {
  const years = seg.years?.length ? (seg.years.length === 1 ? String(seg.years[0]) : `${seg.years[0]}–${seg.years.at(-1)}`) : null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-strong/10 bg-surface p-3">
      <p className="font-semibold text-balance text-fg">{seg.name}</p>
      <p className="flex items-start gap-2 text-pretty">
        <svg width="22" height="12" aria-hidden="true" className="mt-1 shrink-0">
          <line x1="1" y1="6" x2="21" y2="6" stroke={themeColor(theme)} strokeWidth="2" strokeDasharray={SOURCE[seg.source].dash} />
        </svg>
        <span>{SOURCE[seg.source].long}</span>
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {seg.advertiser && (
          <>
            <dt>Advertiser</dt>
            <dd className="text-fg">{seg.advertiser}</dd>
          </>
        )}
        <dt>Copies</dt>
        <dd className="text-fg">{seg.count === 1 ? 'Filed once' : `Filed ${seg.count} times`}</dd>
        {seg.countries?.length > 0 && (
          <>
            <dt>Markets</dt>
            <dd className="text-fg">{seg.countries.map((c) => (c === 'WW' ? 'worldwide' : c)).join(', ')}</dd>
          </>
        )}
        {years && (
          <>
            <dt>Dated</dt>
            <dd className="text-fg">{years}</dd>
          </>
        )}
      </dl>
      <details className="text-xs">
        <summary className="cursor-pointer select-none hover:text-fg">Raw {seg.raw.length === 1 ? 'label' : 'labels'}</summary>
        <ul className="mt-1 flex flex-col gap-1 font-mono break-all">
          {seg.raw.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Panel({ data, showPersonal, onTogglePersonal, focus, onFocus, selected, onSelect }) {
  const back = (
    <button type="button" onClick={() => onFocus(null)} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link hover:underline">
      <Icon name="back" className="h-4 w-4" />
      All groups
    </button>
  );
  const personal = data.themes.filter((t) => t.personal);
  const personalCount = personal.reduce((a, t) => a + t.count, 0);

  if (focus === 'hidden') {
    const h = data.hidden;
    return (
      <>
        {back}
        <div>
          <p className="text-base font-bold text-fg">Hidden stuff</p>
          <p className="mt-1 text-pretty">{f.int(h.total)} labels in your file can’t be read. They still count: you’re in every one of these lists.</p>
        </div>
        <ul className="flex flex-col gap-3">
          {HIDDEN_TEXT.filter(([k]) => h[k]).map(([k, one, many, why]) => (
            <li key={k}>
              <p className="text-fg">
                <span className="font-bold tabular-nums">{f.int(h[k])}</span> {h[k] === 1 ? one : many}
              </p>
              <p className="text-xs text-pretty">{why}</p>
            </li>
          ))}
        </ul>
        {h.testNames?.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer select-none hover:text-fg">Some of the test lists</summary>
            <ul className="mt-1 flex flex-col gap-1 font-mono break-all">
              {h.testNames.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  }

  if (focus === 'personal') {
    return (
      <>
        {back}
        <div>
          <p className="text-base font-bold text-fg">Personal (hidden)</p>
          <p className="mt-1 text-pretty">
            {f.int(personalCount)} labels guess at your {personal.map((t) => t.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}. They’re folded up so this page is safe to show
            someone.
          </p>
        </div>
        <PersonalButton on={false} onToggle={onTogglePersonal} />
      </>
    );
  }

  const theme = focus?.startsWith('t:') ? data.themes.find((t) => `t:${t.id}` === focus) : null;
  if (theme) {
    const bySource = { spotify: 0, brand: 0, broker: 0 };
    for (const s of theme.segments) bySource[s.source] += s.count;
    const selIdx = selected?.startsWith(`s:${theme.id}:`) ? Number(selected.split(':')[2]) : -1;
    const sel = selIdx >= 0 ? theme.segments[selIdx] : null;
    return (
      <>
        {back}
        <div>
          <p className="flex items-center gap-2 text-base font-bold text-fg">
            <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: themeColor(theme) }} />
            {theme.label}
          </p>
          <p className="mt-1 text-pretty">{theme.blurb}</p>
          <p className="mt-2 text-xs">
            {f.plural(theme.count, 'label')} · {f.plural(theme.segments.length, 'different segment')}
          </p>
        </div>
        <SourceKey counts={bySource} />
        {sel && <SegmentDetail seg={sel} theme={theme} />}
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wider uppercase">Every segment</p>
          <ul className="-mx-1 flex max-h-80 flex-col overflow-auto">
            {theme.segments.map((s, i) => {
              const id = `s:${theme.id}:${i}`;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={selected === id}
                    onClick={() => onSelect(selected === id ? null : id)}
                    className={`flex w-full items-baseline gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-strong/5 ${selected === id ? 'bg-strong/10 text-fg' : ''}`}
                  >
                    <span className="min-w-0 flex-1 text-pretty text-fg">{s.name}</span>
                    {s.count > 1 && <span className="shrink-0 text-xs tabular-nums">×{s.count}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </>
    );
  }

  // Overview
  const visibleBrands = data.brands.filter((b) => showPersonal || !b.personal);
  const hiddenBrands = data.brands.length - visibleBrands.length;
  return (
    <>
      <div>
        <p className="text-pretty">
          <span className="font-bold text-fg">{f.int(data.shown)}</span> readable labels sorted into themes, plus <span className="font-bold text-fg">{f.int(data.hidden?.total ?? 0)}</span> that
          can’t be read. Click a bubble to look inside.
        </p>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold tracking-wider uppercase">Who made the label</p>
        <SourceKey counts={data.bySource} />
      </div>
      {visibleBrands.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wider uppercase">Brands that used your profile</p>
          <ul className="flex flex-col gap-1">
            {visibleBrands.slice(0, 6).map((b) => (
              <li key={b.name} className="flex gap-2">
                <span className="min-w-0 flex-1 truncate text-fg">{b.name}</span>
                <span className="tabular-nums">{b.count === 1 ? '1 list' : `${b.count} lists`}</span>
              </li>
            ))}
          </ul>
          {hiddenBrands > 0 && <p className="mt-1 text-xs">+ {f.plural(hiddenBrands, 'brand')} in the personal themes</p>}
        </div>
      )}
      <ul className="flex flex-col gap-1" aria-label="Groups">
        {data.themes
          .filter((t) => showPersonal || !t.personal)
          .map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onFocus(`t:${t.id}`)} className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-strong/5">
                <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: themeColor(t) }} />
                <span className="min-w-0 flex-1 text-fg">{t.label}</span>
                <span className="text-xs tabular-nums">{f.int(t.count)}</span>
              </button>
            </li>
          ))}
        {!showPersonal && personalCount > 0 && (
          <li>
            <button type="button" onClick={() => onFocus('personal')} className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-strong/5">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: T.text2 }} />
              <span className="min-w-0 flex-1 text-fg">Personal (hidden)</span>
              <span className="text-xs tabular-nums">{f.int(personalCount)}</span>
            </button>
          </li>
        )}
        {data.hidden?.total > 0 && (
          <li>
            <button type="button" onClick={() => onFocus('hidden')} className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-strong/5">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-dashed" style={{ borderColor: T.axis, background: T.empty }} />
              <span className="min-w-0 flex-1 text-fg">Hidden stuff</span>
              <span className="text-xs tabular-nums">{f.int(data.hidden.total)}</span>
            </button>
          </li>
        )}
      </ul>
    </>
  );
}


/** Segments filed more than once, per theme (indexes kept so a pill can select its bubble). */
export function repeatsByTheme(data, showPersonal) {
  return data.themes
    .filter((t) => showPersonal || !t.personal)
    .map((t) => ({ theme: t, items: t.segments.map((seg, i) => ({ seg, i })).filter((x) => x.seg.count > 1) }))
    .filter((g) => g.items.length);
}

// Every bubble on the board shares one scale, so a ×4 is the same size in every cluster.
const BLOB_K = 23; // px of radius per sqrt(copy)
const blobR = (count) => BLOB_K * Math.sqrt(count);

/** One theme's repeats packed into a blob: bubble radius from the copy count, cluster size from what it holds. */
export function packCluster(items) {
  const root = hierarchy({ children: items.map((x) => ({ ...x, value: x.seg.count })) })
    .sum((d) => d.value ?? 0)
    .sort((a, b) => b.value - a.value);
  pack()
    .radius((d) => blobR(d.value))
    .padding(4)(root);
  const pad = 6;
  const size = root.r * 2 + pad * 2;
  const ox = root.r + pad - root.x;
  const oy = root.r + pad - root.y;
  return { size, cx: size / 2, cy: size / 2, r: root.r, leaves: root.leaves().map((n) => ({ ...n.data, x: n.x + ox, y: n.y + oy, r: n.r })) };
}

function Cluster({ theme, items, onPick }) {
  const tip = useTip();
  const c = themeColor(theme);
  const L = useMemo(() => packCluster(items), [items]);
  return (
    <figure className="flex max-w-full flex-col items-center">
      <figcaption className="mb-1 flex items-center gap-2 text-sm font-semibold text-fg">
        <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: c }} />
        {theme.label}
        <span className="text-xs font-normal text-muted tabular-nums">{items.length}</span>
      </figcaption>
      <svg width={L.size} height={L.size} viewBox={`0 0 ${L.size} ${L.size}`} className="block h-auto max-w-full" role="group" aria-label={`${theme.label}: segments seen more than once`}>
        <circle cx={L.cx} cy={L.cy} r={L.r + 4} fill={c} fillOpacity={0.07} stroke={c} strokeOpacity={0.35} />
        {L.leaves.map(({ seg, i, x, y, r }) => {
          // Shrink the type until the longest word fits, so names wrap between words instead of being cut.
          const longest = Math.max(...seg.name.split(/\s+/).map((x) => x.length));
          const font = clamp(Math.min(r / 3.1, (r * 1.72) / (longest * 0.56)), 9, 15);
          const w = wrapLabel(seg.name, r * 1.72, font, r >= 40 ? 4 : 3);
          const lh = font * 1.08;
          const rows = (w?.lines.length ?? 0) + 1;
          const y0 = -((rows - 1) * lh) / 2 + font * 0.35;
          const pick = () => onPick(theme.id, i);
          return (
            <g
              key={i}
              transform={`translate(${x} ${y})`}
              role="button"
              tabIndex={0}
              aria-label={`${seg.name}, filed ${seg.count} times`}
              className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[3]"
              onClick={pick}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick())}
              {...tip(seg.name, `${SOURCE[seg.source].label} · ${seg.count} copies${seg.countries?.length ? ` · ${seg.countries.join(', ')}` : ''}`)}
            >
              <circle r={r} fill={c} fillOpacity={seg.count >= 4 ? 0.55 : 0.32} stroke={c} strokeWidth={1.75} strokeDasharray={SOURCE[seg.source].dash} className="transition-[fill-opacity] hover:[fill-opacity:0.75]" />
              <text textAnchor="middle" fill={T.text} fontSize={font} fontWeight={seg.count >= 4 ? 800 : 600} pointerEvents="none">
                {w?.lines.map((l, j) => (
                  <tspan key={j} x="0" y={y0 + j * lh}>
                    {l}
                  </tspan>
                ))}
                <tspan x="0" y={y0 + (rows - 1) * lh} fontSize={Math.max(10, font * 0.82)} fontWeight={600} fill={T.text2}>
                  ×{seg.count}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/**
 * The board as one SVG document, laid out exactly as it is on screen: each blob's <svg> is copied in
 * at its on-screen spot, captions become SVG text, and a title and note go on top.
 */
export function boardSvg(grid, { title, sub, locked }) {
  const PAD = 32;
  const box = grid.getBoundingClientRect();
  const w = Math.max(360, Math.round(box.width)) + PAD * 2;
  const font = 'Inter, Segoe UI, system-ui, -apple-system, Helvetica, Arial, sans-serif';
  const subLines = wrapChars(sub, Math.max(30, Math.floor((w - PAD * 2) / 7.4)));
  const top = PAD + 34 + subLines.length * 20 + 20; // title + note above the blobs
  const parts = [];
  for (const fig of grid.querySelectorAll('figure')) {
    const cap = fig.querySelector('figcaption');
    const svg = fig.querySelector('svg');
    if (!cap || !svg) continue;
    const cr = cap.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    const dot = cap.querySelector('span')?.style.background || T.text2;
    const capText = [...cap.childNodes].map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    const cx = cr.left - box.left + PAD;
    const cy = cr.top - box.top + top;
    parts.push(
      `<circle cx="${cx + 6}" cy="${cy + cr.height / 2}" r="6" fill="${dot}"/>` +
        `<text x="${cx + 18}" y="${cy + cr.height / 2 + 5}" font-size="14" font-weight="600" fill="${T.text}">${escapeXml(capText)}</text>`,
    );
    const vb = svg.viewBox.baseVal;
    const k = sr.width / (vb?.width || sr.width);
    parts.push(`<g transform="translate(${sr.left - box.left + PAD} ${sr.top - box.top + top}) scale(${k})">${svg.innerHTML}</g>`);
  }
  // The folded personal circle: drawn where it sits, without its button.
  const lockEl = grid.querySelector('[data-export-skip]');
  if (lockEl && locked) {
    const lr = lockEl.getBoundingClientRect();
    const x = lr.left - box.left + PAD + lr.width / 2;
    const y = lr.top - box.top + top + lr.height / 2;
    parts.push(
      `<circle cx="${x}" cy="${y}" r="${lr.width / 2 - 2}" fill="none" stroke="${T.axis}" stroke-width="2" stroke-dasharray="6 5"/>` +
        wrapChars(locked, 18)
          .map((l, i, a) => `<text x="${x}" y="${y + (i - (a.length - 1) / 2) * 18 + 5}" text-anchor="middle" font-size="14" fill="${T.text2}">${escapeXml(l)}</text>`)
          .join(''),
    );
  }
  const h = top + box.height + PAD;
  const head =
    `<text x="${PAD}" y="${PAD + 26}" font-size="28" font-weight="800" fill="${T.text}">${escapeXml(title)}</text>` +
    subLines.map((l, i) => `<text x="${PAD}" y="${PAD + 56 + i * 20}" font-size="14" fill="${T.text2}">${escapeXml(l)}</text>`).join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${font}">` +
    `<rect width="100%" height="100%" fill="${T.page}"/>${head}${parts.join('')}</svg>`;
  return { svg, w, h };
}

/** Everything seen more than once, all on one page: a blob of bubbles per theme, bubbles grow with the number of copies. */
export function RepeatsBoard({ data, showPersonal, onTogglePersonal, onPick }) {
  const groups = repeatsByTheme(data, showPersonal).sort((a, b) => b.items.length - a.items.length);
  const lockedCount = showPersonal ? 0 : repeatsByTheme(data, true).filter((g) => g.theme.personal).reduce((a, g) => a + g.items.length, 0);
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  const gridRef = useRef(null);
  const [saving, setSaving] = useState(null); // null | 'busy' | 'error'
  if (!total && !lockedCount) return null;
  const save = async () => {
    if (!gridRef.current) return;
    setSaving('busy');
    try {
      const { svg, w, h } = boardSvg(gridRef.current, {
        title: 'Seen more than once',
        sub: `${f.plural(total, 'ad segment')} Spotify’s advertisers filed me under at least twice. Bigger bubble = more copies. Outline: solid Spotify, dashed a brand, dotted a data broker.`,
        locked: lockedCount ? `${f.int(lockedCount)} more in personal themes, hidden` : null,
      });
      await downloadSvgAsPng(svg, w, h, 'ad-segments-seen-more-than-once.png');
      setSaving(null);
    } catch (e) {
      console.error(e);
      setSaving('error');
    }
  };
  return (
    <div className="mt-8 border-t border-strong/10 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-display text-2xl font-extrabold text-balance text-fg">Seen more than once</h3>
        <button
          type="button"
          onClick={save}
          disabled={saving === 'busy'}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-strong/10 bg-surface px-3.5 py-1.5 text-sm font-semibold text-fg transition-colors hover:bg-strong/5 disabled:opacity-60"
        >
          <Icon name="download" className="h-4 w-4" />
          {saving === 'busy' ? 'Saving…' : 'Save as image'}
        </button>
      </div>
      {saving === 'error' && (
        <p role="alert" className="mt-1 text-sm text-muted">
          The image couldn’t be made in this browser. Details are in the console.
        </p>
      )}
      <p className="mt-1 text-sm text-pretty text-muted">
        {f.plural(total, 'segment')} advertisers filed you under at least twice, often once per country. Bigger bubble = more copies; the outline shows who made it (solid Spotify, dashed a
        brand, dotted a data broker). Click one to find it in the bubbles above.
      </p>
      <div ref={gridRef} className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-5">
        {groups.map(({ theme, items }) => (
          <Cluster key={theme.id} theme={theme} items={items} onPick={onPick} />
        ))}
        {lockedCount > 0 && (
          <div data-export-skip className="flex aspect-square w-56 flex-col items-center justify-center gap-3 rounded-full border-2 border-dashed border-strong/15 p-6 text-center text-sm text-muted">
            <p className="text-pretty">
              <span className="font-semibold text-fg">{f.plural(lockedCount, 'more repeat')}</span> in the personal themes
            </p>
            <PersonalButton on={false} onToggle={onTogglePersonal} />
          </div>
        )}
      </div>
    </div>
  );
}

/** The whole viz for prebuilt data (viz/ads.json). */
export function AdBubbleView({ data }) {
  const [showPersonal, setShowPersonal] = useState(false);
  const [focus, setFocus] = useState(null);
  const [selected, setSelected] = useState(null);
  const panelRef = useRef(null);

  const goFocus = (id) => {
    setFocus(id);
    setSelected(null);
  };
  const togglePersonal = () => {
    const next = !showPersonal;
    setShowPersonal(next);
    // Hiding while inside a personal theme (or opening the folded bubble) goes back to the overview.
    const th = data.themes.find((t) => `t:${t.id}` === focus);
    if ((!next && th?.personal) || (next && focus === 'personal')) goFocus(null);
  };
  // Escape zooms back out.
  useEffect(() => {
    if (!focus) return undefined;
    const onKey = (e) => e.key === 'Escape' && goFocus(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus]);
  // Selecting a bubble on a phone scrolls its card into view below the chart.
  const select = (id) => {
    setSelected(id);
    if (id && panelRef.current && window.matchMedia?.('(max-width: 767px)').matches) panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const themes = data.themes.filter((t) => showPersonal || !t.personal);
  const top = [...themes].filter((t) => t.id !== 'spotify').sort((a, b) => b.count - a.count)[0];
  // A pill in the board below zooms the chart to its theme, opens its card, and scrolls back up to it.
  const pick = (themeId, i) => {
    setFocus(`t:${themeId}`);
    setSelected(`s:${themeId}:${i}`);
    document.getElementById('ad-labels')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <>
    <VizFrame
      id="ad-bubbles"
      headline={`${f.int(data.total)} labels advertisers filed you under`}
      sub={top ? `Their best guess: ${top.label.toLowerCase()} (${f.plural(top.count, 'label')}). Bigger bubble = more labels.` : 'Bigger bubble = more labels.'}
      controls={<PersonalButton on={showPersonal} onToggle={togglePersonal} />}
      height="40rem"
      insight={
        <div ref={panelRef} className="flex flex-col gap-4" aria-live="polite">
          <Panel data={data} showPersonal={showPersonal} onTogglePersonal={togglePersonal} focus={focus} onFocus={goFocus} selected={selected} onSelect={select} />
        </div>
      }
      legend={
        <>
          Each big bubble is a theme; the small bubbles inside are the segments, sized by how many times the same segment shows up in your file (often once per country). The outline says
          who made it: solid for Spotify, dashed for a brand’s lookalike list, dotted for an outside data broker. Grey bubbles are hidden: personal guesses until you choose to show them, and
          codes the file never explains. Click a bubble to zoom in, click outside it (or press Escape) to zoom out.
        </>
      }
      table={{
        caption: 'Ad segments by theme',
        columns: [
          { key: 'theme', label: 'Theme' },
          { key: 'labels', label: 'Labels', align: 'right' },
          { key: 'segments', label: 'Segments', align: 'right' },
          { key: 'top', label: 'Biggest' },
        ],
        rows: [
          ...themes.map((t) => ({ theme: t.label, labels: f.int(t.count), segments: f.int(t.segments.length), top: t.segments[0]?.name ?? '' })),
          ...(data.hidden?.total ? [{ theme: 'Hidden stuff', labels: f.int(data.hidden.total), segments: '–', top: 'Unreadable codes' }] : []),
        ],
      }}
    >
      <BubbleChart data={data} showPersonal={showPersonal} focus={focus} onFocus={goFocus} selected={selected} onSelect={select} />
    </VizFrame>
    <div className="@container">
      <RepeatsBoard data={data} showPersonal={showPersonal} onTogglePersonal={togglePersonal} onPick={pick} />
    </div>
    </>
  );
}

/** Loads viz/ads.json; `fallback` renders when the file is missing (data built before this viz existed). */
export default function AdBubbles({ fallback = null }) {
  const { loading, data } = useViz('ads');
  if (loading) return <div className="h-[40rem]" aria-busy="true" />;
  if (!data?.themes?.length) return fallback ?? <Empty>Run npm run build:data to see your ad segments as bubbles.</Empty>;
  return <AdBubbleView data={data} />;
}
