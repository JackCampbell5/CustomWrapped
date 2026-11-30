// "This fall" story slides, from Spotify's technical logs (techlog.json, optional). They join the
// story for the year the logs cover, just before the summary. Same add(id, label, Component, when)
// pattern as slides.jsx.
import { Art } from '../components/Art.jsx';
import * as f from '../lib/format.js';
import { ShareBars } from './charts.jsx';
import { Big, fitSize, Footnote, Kicker, M, Stagger, Sub, Title } from './primitives.jsx';

const VERB = { skip: 'skipping', pause: 'pausing', play: 'hitting play', seek: 'jumping around', back: 'going back' };

/** @param {any} tech techlog.json, or null */
export function addFallSlides(add, s, tech) {
  const F = tech?.fall;
  if (!F || s.year !== F.year) return;
  const when = `${f.dateShort(F.window.first)} – ${f.dateShort(F.window.last)}`;

  const o = F.outputs;
  const main = o?.items[0];
  const song = main?.top[0];
  add(
    'fall-outputs',
    'What you listened through this fall',
    ({ palette }) => (
      <Stagger className="flex h-full flex-col justify-between">
        <M>
          <Kicker>This fall, you listened through</Kicker>
        </M>
        <div>
          <M v="pop">
            <Big size={fitSize(main.label, 22, 9)}>{main.label}</Big>
          </M>
          <M>
            <Title size="7cqw">{main.pct}% of your songs.</Title>
          </M>
        </div>
        <M v="fade">
          <ShareBars ink={palette.ink} items={o.items.slice(0, 4).map((x, i) => ({ label: x.label, pct: x.pct, highlight: i === 0 }))} />
        </M>
        {song && (
          <M className="flex items-center gap-[4cqw]">
            <Art kind="tracks" item={song} small className="h-[16cqw] w-[16cqw] shrink-0 rounded-[1.6cqw] shadow-lg" />
            <div className="min-w-0">
              <p className="text-[3.4cqw] font-extrabold uppercase tracking-[0.15em] opacity-80">Its song</p>
              <p className="truncate text-[5.4cqw] font-black">{song.name}</p>
              <Sub>{song.artist}</Sub>
            </div>
          </M>
        )}
        <Footnote>From Spotify’s technical logs, {when}.</Footnote>
      </Stagger>
    ),
    Boolean(main && o.items.length >= 2),
  );

  const devs = (F.buttons?.devices ?? []).filter((d) => d.kind !== 'other');
  const [a, b] = devs;
  add(
    'fall-buttons',
    'The buttons you press',
    () => (
      <Stagger className="flex h-full flex-col justify-center gap-[6cqw]">
        <M>
          <Kicker>{f.int(F.buttons.presses)} button presses later</Kicker>
        </M>
        <M v="pop">
          <Title size="9.5cqw">
            Your {a.label} {/s$/i.test(a.label) ? 'are' : 'is'} for {VERB[a.signature]}.
          </Title>
        </M>
        {b && b.signature !== a.signature && (
          <M>
            <Title size="9.5cqw" className="opacity-80">
              Your {b.label} {/s$/i.test(b.label) ? 'are' : 'is'} for {VERB[b.signature]}.
            </Title>
          </M>
        )}
        {F.volume && (
          <M>
            <Sub>
              And you keep the volume at {F.volume.avg}%. You went all the way up {f.plural(F.volume.maxed, 'time')}.
            </Sub>
          </M>
        )}
      </Stagger>
    ),
    Boolean(a),
  );

  const d = F.daylists;
  add(
    'fall-daylists',
    'Your daylists',
    () => (
      <Stagger className="flex h-full flex-col justify-between">
        <M>
          <Kicker>Spotify named {f.int(d.count)} daylists for you</Kicker>
        </M>
        <div>
          <M>
            <Sub>Mostly</Sub>
          </M>
          <M v="pop">
            <Big size={fitSize(d.terms[0].term, 24, 10)}>{d.terms[0].term}</Big>
          </M>
        </div>
        <div className="flex flex-col gap-[2.4cqw]">
          <M>
            <p className="text-[3.4cqw] font-extrabold uppercase tracking-[0.15em] opacity-80">And once, just once</p>
          </M>
          {d.oneOfAKind.slice(0, 4).map((x) => (
            <M key={x.title} v="slide">
              <p className="text-[5.2cqw] font-black leading-tight">{x.title}</p>
            </M>
          ))}
        </div>
      </Stagger>
    ),
    Boolean(d?.terms[0] && d.oneOfAKind.length >= 2),
  );
}
