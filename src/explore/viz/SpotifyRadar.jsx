// "Spotify's radar" (Behind the scenes): two slide-shaped (16:9) graphics of what the app logged
// around you. One is Wi-Fi devices + nearby Spotify users by how often they were logged; the other is
// every Bluetooth device by signal strength, sized by how often it was seen. Each can highlight a few
// devices with detail cards, and "Save image" exports exactly what's on screen (highlights included).
// Follows the light/dark toggle; the saved image is whichever scheme is on screen.
import { createContext, useContext, useMemo, useRef, useState } from 'react';
import * as f from '../../lib/format.js';
import { useScheme } from '../../lib/scheme.js';
import { DARK, LIGHT } from '../theme.js';
import { useShowTip } from '../ui.jsx';
import { ONCE_AT, angleOf, bleSize, clockOf, dayAfter, noise, polar, seenDistance, seenT, signalDistance, signalT, signalWord } from './radarLayout.js';

const W = 1600;
const H = 900;
const CX = 800;
const CY = 455;
const R0 = 34;
const R1 = 385;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
// Chart colors for a scheme: the theme tokens plus the radar's own quiet fills.
const palette = (scheme) =>
  scheme === 'light'
    ? { ...LIGHT, band: '#f4f4f4', ring: '#dcdcdc', soft: '#ececec', card: '#f7f7f7' }
    : { ...DARK, band: '#1e1e1e', ring: '#333333', soft: '#2a2a2a', card: '#232323' };
const PalCtx = createContext(palette('dark'));
const useC = () => useContext(PalCtx);
const rOf = (t) => R0 + t * (R1 - R0);
const NEAR_SIZE = [8, 5.5];
const LX = 48; // left column
const RX = 1232; // right column

// ---------------------------------------------------------------- small SVG text helpers
function wrap(s, max) {
  const out = [];
  let line = '';
  for (const w of String(s).split(' ')) {
    if (line && (line + ' ' + w).length > max) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}
function Lines({ x, y, text, max, lh, ...attrs }) {
  return wrap(text, max).map((l, i) => (
    <text key={i} x={x} y={y + i * lh} fontFamily={FONT} {...attrs}>
      {l}
    </text>
  ));
}
function T({ children, ...a }) {
  const C = useC();
  return (
    <text fontFamily={FONT} fill={C.text} {...a}>
      {children}
    </text>
  );
}
const haloOf = (C) => ({ paintOrder: 'stroke', stroke: C.surface, strokeWidth: 4, strokeLinejoin: 'round' });

// ---------------------------------------------------------------- the shared radar frame
function Frame({ rings, bandFrom, bandLabel }) {
  const C = useC();
  const rb = bandFrom != null ? rOf(bandFrom) : null;
  return (
    <g aria-hidden="true">
      {rb != null && (
        <path
          d={`M ${CX - R1} ${CY} a ${R1} ${R1} 0 1 0 ${2 * R1} 0 a ${R1} ${R1} 0 1 0 ${-2 * R1} 0 Z M ${CX - rb} ${CY} a ${rb} ${rb} 0 1 1 ${2 * rb} 0 a ${rb} ${rb} 0 1 1 ${-2 * rb} 0 Z`}
          fill={C.band}
          fillRule="evenodd"
        />
      )}
      <circle cx={CX} cy={CY} r={R1} fill="none" stroke={C.ring} />
      {rb != null && <circle cx={CX} cy={CY} r={rb} fill="none" stroke={C.ring} />}
      {rings.map(([, t]) => (
        <circle key={t} cx={CX} cy={CY} r={rOf(t)} fill="none" stroke={C.ring} strokeDasharray="2 5" />
      ))}
      {Array.from({ length: 8 }, (_, k) => {
        const a = k * 45;
        const [x1, y1] = polar(CX, CY, a, R0);
        const [x2, y2] = polar(CX, CY, a, R1 + 6);
        const [lx, ly] = polar(CX, CY, a, R1 + 24);
        return (
          <g key={k}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.soft} />
            <T x={lx} y={ly + 5} textAnchor="middle" fontSize={16} fill={C.text2} fontWeight={k % 2 ? 400 : 600}>
              {f.hourLabel(k * 3)}
            </T>
          </g>
        );
      })}
      {/* Ring labels sit in the quiet 3-6am stretch */}
      {[...rings, ...(bandLabel ? [[bandLabel, (bandFrom + 1) / 2 + 0.03]] : [])].map(([label, t]) => {
        const [x, y] = polar(CX, CY, 66, rOf(t));
        return (
          <T key={label} x={x + 4} y={y - 4} fontSize={14} fill={C.text2} {...haloOf(C)} stroke={C.band}>
            {label}
          </T>
        );
      })}
    </g>
  );
}

function Me() {
  const C = useC();
  return (
    <g>
      <circle cx={CX} cy={CY} r={10} fill={C.text} stroke={C.surface} strokeWidth={2} />
      <T x={CX} y={CY + 31} textAnchor="middle" fontSize={17} fontWeight={800} {...haloOf(C)}>
        Me
      </T>
    </g>
  );
}

/** A numbered badge just outside a highlighted dot, pointing away from the centre. */
function Badge({ p, n, r }) {
  const C = useC();
  const dx = p.x - CX;
  const dy = p.y - CY;
  const len = Math.hypot(dx, dy) || 1;
  const [ux, uy] = len < 30 ? [0.7, -0.7] : [dx / len, dy / len];
  const bx = p.x + ux * (r + 22);
  const by = p.y + uy * (r + 22);
  return (
    <g>
      <circle cx={p.x} cy={p.y} r={r + 6} fill="none" stroke={C.text} strokeWidth={2.5} />
      <line x1={p.x + ux * (r + 6)} y1={p.y + uy * (r + 6)} x2={bx - ux * 14} y2={by - uy * 14} stroke={C.text} strokeWidth={2} />
      <circle cx={bx} cy={by} r={14} fill={C.text} />
      <T x={bx} y={by + 6} textAnchor="middle" fontSize={17} fontWeight={800} fill={C.surface}>
        {n}
      </T>
    </g>
  );
}

/** Detail cards for the highlighted devices, stacked in the right column. */
function Cards({ items, y0 }) {
  const C = useC();
  let y = y0;
  return items.map((h, k) => {
    const top = y;
    const height = 60 + h.lines.length * 23;
    y += height + 14;
    return (
      <g key={k}>
        <rect x={RX - 4} y={top} width={W - RX - 14} height={height} rx={12} fill={C.card} stroke={C.ring} />
        <circle cx={RX + 18} cy={top + 26} r={13} fill={C.text} />
        <T x={RX + 18} y={top + 32} textAnchor="middle" fontSize={16} fontWeight={800} fill={C.surface}>
          {k + 1}
        </T>
        <T x={RX + 40} y={top + 22} fontSize={12.5} fontWeight={700} fill={C.text2} letterSpacing={1}>
          {h.why.toUpperCase()}
        </T>
        <circle cx={RX + 44} cy={top + 39} r={5} fill={h.color} />
        <T x={RX + 56} y={top + 46} fontSize={19} fontWeight={700}>
          {h.title}
        </T>
        {h.lines.map((l, i) => (
          <T key={i} x={RX + 40} y={top + 74 + i * 23} fontSize={16} fill={C.text2}>
            {l}
          </T>
        ))}
      </g>
    );
  });
}

function HowTo({ items, y0 = 72 }) {
  const C = useC();
  let y = y0 + 40;
  return (
    <g>
      <T x={RX} y={y0} fontSize={14} fontWeight={700} fill={C.text2} letterSpacing={1.5}>
        HOW TO READ IT
      </T>
      {items.map(([head, body]) => {
        const top = y;
        const lines = wrap(body, 34).length;
        y += 30 + lines * 22 + 20;
        return (
          <g key={head}>
            <T x={RX} y={top} fontSize={19} fontWeight={700}>
              {head}
            </T>
            <Lines x={RX} y={top + 26} text={body} max={34} lh={22} fontSize={16.5} fill={C.text2} />
          </g>
        );
      })}
    </g>
  );
}

function Header({ title, sub }) {
  const C = useC();
  return (
    <g>
      <T x={LX} y={74} fontSize={15} fontWeight={700} fill={C.text2} letterSpacing={2}>
        SPOTIFY’S RADAR
      </T>
      {title.map((l, i) => (
        <T key={i} x={LX} y={124 + i * 50} fontSize={46} fontWeight={800}>
          {l}
        </T>
      ))}
      <Lines x={LX} y={124 + title.length * 50 - 6} text={sub} max={40} lh={21} fontSize={16} fill={C.text2} />
    </g>
  );
}

function Stat({ y, color, value, label, note, r = 9 }) {
  const C = useC();
  const labelLines = wrap(label, 28).length;
  return (
    <g>
      {color && <circle cx={LX + 10} cy={y - 16} r={r} fill={color} />}
      <T x={LX + (color ? 30 : 0)} y={y} fontSize={48} fontWeight={800}>
        {value}
      </T>
      <Lines x={LX + (color ? 30 : 0)} y={y + 30} text={label} max={28} lh={22} fontSize={19} fontWeight={600} fill={C.text} />
      {note && <Lines x={LX + (color ? 30 : 0)} y={y + 36 + labelLines * 22} text={note} max={34} lh={21} fontSize={16} fill={C.text2} />}
    </g>
  );
}

function Kicker({ y, text }) {
  const C = useC();
  const n = wrap(text, 32).length;
  return (
    <g>
      <rect x={LX} y={y - 20} width={4} height={n * 24 + 6} rx={2} fill={C.text} />
      <Lines x={LX + 16} y={y} text={text} max={32} lh={24} fontSize={18} fontWeight={700} fill={C.text} />
    </g>
  );
}

function Source({ text }) {
  const C = useC();
  const n = wrap(text, 50).length;
  return <Lines x={RX} y={H - 24 - (n - 1) * 16} text={text} max={50} lh={16} fontSize={12.5} fill={C.text2} />;
}

// ---------------------------------------------------------------- hover: nearest dot within reach
function useNearestTip(svgRef, pts, describe) {
  const show = useShowTip();
  const onPointerMove = (e) => {
    const svg = svgRef.current;
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    let best = null;
    let bd = 16 * 16;
    for (const p of pts) {
      const d = (p.x - pt.x) ** 2 + (p.y - pt.y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return show(null);
    const s = new DOMPoint(best.x, best.y).matrixTransform(ctm);
    const { value, label } = describe(best);
    show({ x: s.x, y: s.y - 6, value, label });
  };
  return { onPointerMove, onPointerLeave: () => show(null) };
}

// ---------------------------------------------------------------- save as PNG (what's on screen)
export function saveSvgAsPng(svg, name, scale = 2) {
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', W * scale);
  clone.setAttribute('height', H * scale);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    c.getContext('2d').drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    c.toBlob((blob) => {
      const a = document.createElement('a');
      a.download = name;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };
  img.src = url;
}

const when = (first, day, minute) => `${f.dateShort(dayAfter(first, day))}, ${clockOf(minute)}`;
const rangeText = (sp) => `${f.dateShort(sp.first)} – ${f.dateShortYear(sp.last)}`;

// ================================================================ 1. Wi-Fi devices + nearby Spotify users
export function NearRadar({ R, highlight, svgRef }) {
  const scheme = useScheme();
  const C = useMemo(() => palette(scheme), [scheme]);
  const N = R.near;
  const colors = [C.series[0], C.series[1]];
  const pts = useMemo(
    () =>
      N.points.map(([g, minute, day, n, name, days], i) => {
        const [x, y] = polar(CX, CY, angleOf(minute, i, g ? 0.8 : 1.5), rOf(seenDistance(n, i)));
        return { i, g, minute, day, n, days, name: g ? 'Nearby Spotify user' : N.names[name], x, y };
      }),
    [N],
  );
  const tip = useNearestTip(svgRef, pts, (p) => ({
    value: p.name,
    label: `${p.g ? 'Detected' : 'Logged'} ${f.int(p.n)}× on ${f.plural(p.days, 'day')} · first ${when(R.span.first, p.day, p.minute)}`,
  }));
  const hl = highlight ? N.highlights.map((h) => ({ ...h, p: pts[h.i] })) : [];
  const cards = hl.map(({ p, why, lastDay, lastMinute }) => ({
    why,
    title: p.name,
    color: colors[p.g],
    lines: [
      `${p.g ? 'Detected' : 'Logged'} ${f.int(p.n)}× on ${f.plural(p.days, 'day')}`,
      `First seen ${when(R.span.first, p.day, p.minute)}`,
      `Last seen ${when(R.span.first, lastDay, lastMinute)}`,
    ],
  }));
  // A few recognizable names when not highlighting (the "fingerprint" of each place)
  const labels = highlight
    ? []
    : ['Google Home Mini', 'PlayStation', 'Sony TV']
        .map((name) => pts.filter((p) => p.g === 0 && p.name === name).sort((a, b) => b.n - a.n)[0])
        .filter(Boolean);
  const rings = [['3×', seenT(3)], ['10×', seenT(10)], ['100×', seenT(100)]];
  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="near-t near-d" className="block h-auto w-full rounded-xl" {...tip}>
      <title id="near-t">Spotify’s radar: devices and people around me</title>
      <desc id="near-d">{`${N.counts[0]} devices on Wi-Fi networks and ${N.counts[1]} nearby Spotify users, placed by the time of day first seen (around the circle) and how often Spotify logged them (closer to the centre = more often).`}</desc>
      <PalCtx.Provider value={C}>
      <rect width={W} height={H} fill={C.surface} />
      <Frame rings={rings} bandFrom={ONCE_AT} bandLabel="seen once" />
      {[1, 0].map((g) => (
        <g key={g} opacity={highlight ? 0.45 : 1}>
          {pts
            .filter((p) => p.g === g)
            .map((p) => (
              <circle key={p.i} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={NEAR_SIZE[g]} fill={colors[g]} stroke={C.surface} strokeWidth={1.5} />
            ))}
        </g>
      ))}
      {hl.map(({ p }) => (
        <circle key={p.i} cx={p.x} cy={p.y} r={NEAR_SIZE[p.g]} fill={colors[p.g]} stroke={C.surface} strokeWidth={1.5} />
      ))}
      {labels.map((p) => {
        const right = p.x >= CX;
        return (
          <T key={p.i} x={p.x + (right ? 13 : -13)} y={p.y + 5} fontSize={16} fontWeight={600} textAnchor={right ? 'start' : 'end'} {...haloOf(C)}>
            {p.name}
          </T>
        );
      })}
      <Me />
      {hl.map(({ p }, k) => (
        <Badge key={p.i} p={p} n={k + 1} r={NEAR_SIZE[p.g]} />
      ))}

      <Header title={['Devices and people', 'around me']} sub={`What my Spotify app logged, ${rangeText(R.span)}`} />
      <Stat y={318} color={colors[0]} value={f.int(N.counts[0])} label="Devices on networks I joined" note="TVs, speakers, consoles. Each place I go has its own mix." />
      <Stat y={486} color={colors[1]} r={7} value={f.int(N.counts[1])} label="Nearby Spotify users" note="Other phones broadcasting Spotify Jam IDs (“Social Radar”)." />
      {R.locationChecks && <Kicker y={720} text={`I denied location access. Spotify re-checked ${f.int(R.locationChecks)} times.`} />}

      <HowTo
        items={
          highlight
            ? [['Closer to me', 'The more often Spotify logged it. Around the circle: time of day first seen.']]
            : [
                ['Around the circle', 'The time of day Spotify first logged it.'],
                ['Closer to me', 'The more often Spotify logged it. Things at home sit near the middle; one-time passers-by sit in the outer band.'],
              ]
        }
      />
      {highlight && <Cards items={cards} y0={260} />}
      {!highlight && <Source text="Source: my Spotify data export, Technical Log Information (ConnectDeviceDiscovered, JamNearbyBroadcastTokenDetected). Counts are distinct device ids and broadcast ids; phones rotate them, so these are sightings, not people." />}
      </PalCtx.Provider>
    </svg>
  );
}

// ================================================================ 2. Bluetooth devices by signal strength
export function BluetoothRadar({ R, highlight, svgRef }) {
  const scheme = useScheme();
  const C = useMemo(() => palette(scheme), [scheme]);
  const B = R.ble;
  const color = C.series[2];
  const pts = useMemo(() => {
    const list = B.points.map(([minute, day, n, rssi, type, days], i) => {
      const [x, y] = polar(CX, CY, angleOf(minute, i, 0.5), rOf(signalDistance(rssi, i)));
      return { i, minute, day, n, rssi, days, name: B.types[type], x, y, r: bleSize(n) };
    });
    return list;
  }, [B]);
  // Draw small/seen-once first so the repeat visitors sit on top.
  const order = useMemo(() => [...pts].sort((a, b) => a.n - b.n || noise(a.i) - noise(b.i)), [pts]);
  const tip = useNearestTip(svgRef, pts, (p) => ({
    value: p.name,
    label: `${p.rssi} dBm (${signalWord(p.rssi)}) · seen ${f.int(p.n)}× on ${f.plural(p.days, 'day')} · first ${when(R.span.first, p.day, p.minute)}`,
  }));
  const hl = highlight ? B.highlights.map((h) => ({ ...h, p: pts[h.i] })) : [];
  const cards = hl.map(({ p, why, lastDay, lastMinute }) => ({
    why,
    title: p.name,
    color,
    lines: [
      `Signal ${p.rssi} dBm: ${signalWord(p.rssi)}`,
      `Seen ${f.int(p.n)}× on ${f.plural(p.days, 'day')}`,
      `First seen ${when(R.span.first, p.day, p.minute)}`,
      ...(p.n > 1 ? [`Last seen ${when(R.span.first, lastDay, lastMinute)}`] : []),
    ],
  }));
  const rings = [['very close', signalT(-55)], ['close', signalT(-70)], ['nearby', signalT(-85)]];
  const oncePct = Math.round((B.once / B.count) * 100);
  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="ble-t ble-d" className="block h-auto w-full rounded-xl" {...tip}>
      <title id="ble-t">Spotify’s radar: every Bluetooth device near me</title>
      <desc id="ble-d">{`${B.count} Bluetooth devices, placed by the time of day first seen (around the circle) and signal strength (closer to the centre = physically closer). Bigger dots were seen more times.`}</desc>
      <PalCtx.Provider value={C}>
      <rect width={W} height={H} fill={C.surface} />
      <Frame rings={rings} bandFrom={signalT(-85)} bandLabel="far away" />
      <g opacity={highlight ? 0.4 : 1}>
        {order.map((p) => (
          <circle key={p.i} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={p.r.toFixed(2)} fill={color} fillOpacity={0.75} stroke={C.surface} strokeWidth={0.6} />
        ))}
      </g>
      {hl.map(({ p }) => (
        <circle key={p.i} cx={p.x} cy={p.y} r={p.r} fill={color} stroke={C.surface} strokeWidth={1} />
      ))}
      <Me />
      {hl.map(({ p }, k) => (
        <Badge key={p.i} p={p} n={k + 1} r={p.r} />
      ))}

      <Header title={['Every Bluetooth', 'device near me']} sub={`What my Spotify app scanned, ${rangeText(R.span)}`} />
      <Stat y={318} color={color} value={f.int(B.count)} label="Bluetooth devices Spotify logged" note={`Including ${f.int(B.apple)} iPhones and other Apple devices.`} />
      <Stat y={486} value={`${oncePct}%`} label="were seen only once" note="Strangers passing by: a class, a bus, a store." />
      {B.busiestDay && <Kicker y={690} text={`${f.int(B.busiestDay.count)} different devices on ${f.dateShort(B.busiestDay.date)} alone.`} />}

      <HowTo
        items={
          highlight
            ? [['Closer to me', 'A stronger signal: physically closer. Bigger dot: seen more times.']]
            : [
                ['Around the circle', 'The time of day Spotify first logged it.'],
                ['Closer to me', 'A stronger Bluetooth signal, so that device was physically closer to me.'],
                ['Bigger dot', 'Seen more times.'],
              ]
        }
      />
      {!highlight && (
        <g>
          {[1, 3, 8].map((n, k) => (
            <g key={n}>
              <circle cx={RX + 12 + k * 62} cy={478} r={bleSize(n) * 1.4} fill={color} fillOpacity={0.85} />
              <T x={RX + 12 + k * 62} y={510} textAnchor="middle" fontSize={14} fill={C.text2}>
                {`${n}×`}
              </T>
            </g>
          ))}
        </g>
      )}
      {highlight && <Cards items={cards} y0={240} />}
      {!highlight && <Source text="Source: my Spotify data export, Technical Log Information (BLEDeviceDiscoverySnapshot). Signal is the strongest reading for each device. Phones rotate Bluetooth ids, so these are sightings, not people." />}
      </PalCtx.Provider>
    </svg>
  );
}

// ================================================================ wrapper with the two buttons
export function RadarCard({ title, subtitle, file, children }) {
  const [highlight, setHighlight] = useState(false);
  const svgRef = useRef(null);
  const show = useShowTip();
  return (
    <div className="rounded-2xl border border-strong/10 bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-balance text-fg">{title}</h3>
          <p className="mt-0.5 text-sm text-pretty text-muted">{subtitle}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            aria-pressed={highlight}
            onClick={() => {
              show(null);
              setHighlight((v) => !v);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${highlight ? 'border-transparent bg-fg text-inv' : 'border-strong/15 text-muted hover:text-fg'}`}
          >
            Highlight devices
          </button>
          <button
            type="button"
            onClick={() => svgRef.current && saveSvgAsPng(svgRef.current, `${file}${highlight ? '-highlights' : ''}.png`)}
            className="rounded-full border border-strong/15 px-3.5 py-1.5 text-sm font-semibold text-muted transition-colors hover:text-fg"
          >
            Save image
          </button>
        </div>
      </div>
      {children({ highlight, svgRef })}
    </div>
  );
}
