// Explore shell: header (year picker), tab bar, and the active tab. Each tab lives in ./tabs/.
import { useEffect, useRef, useState } from 'react';
import { useJson } from '../data/load.js';
import * as f from '../lib/format.js';
import { hrefFor, navigate } from '../lib/route.js';
import Compare from './Compare.jsx';
import Search from './Search.jsx';
import { visibleTabs } from './tabs.js';
import Account from './tabs/Account.jsx';
import DeepCuts from './tabs/DeepCuts.jsx';
import Habits from './tabs/Habits.jsx';
import History from './tabs/History.jsx';
import Listening from './tabs/Listening.jsx';
import Overview from './tabs/Overview.jsx';
import Places from './tabs/Places.jsx';
import Podcasts from './tabs/Podcasts.jsx';
import Sound from './tabs/Sound.jsx';
import TopLists from './tabs/TopLists.jsx';
import { Section, Segmented, TipLayer } from './ui.jsx';

const PAGES = { overview: Overview, history: History, top: TopLists, habits: Habits, 'deep-cuts': DeepCuts, sound: Sound, listening: Listening, places: Places, podcasts: Podcasts, account: Account };

export default function Explore({ index, scopeId, tab: tabParam }) {
  const { data: s } = useJson(`stats-${scopeId}`);
  const [picked, setPicked] = useState(null);
  const tabs = s ? visibleTabs(s, index) : [];
  const tab = tabs.find((t) => t.id === tabParam)?.id ?? 'overview';
  const go = (id) => navigate('explore', scopeId, id === 'overview' ? undefined : id);

  // Braces matter: newer browsers return a Promise from scrollTo, which React would treat as a cleanup.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, scopeId]);

  // On a tab change (not the first render, not a year change), move focus to the new tab's
  // first heading so keyboard and screen-reader users land on the content they asked for.
  const mainRef = useRef(null);
  const lastTab = useRef(null);
  useEffect(() => {
    if (!s) return;
    if (lastTab.current && lastTab.current !== tab) {
      const heading = [...(mainRef.current?.querySelectorAll('h2[tabindex="-1"]') ?? [])].find((h) => h.checkVisibility?.() ?? h.offsetParent);
      heading?.focus({ preventScroll: true });
    }
    lastTab.current = tab;
  }, [tab, s]);

  // Clicking a row in any list opens its history in Search.
  const pick = (x, kind) => {
    if (kind === 'albums') return;
    setPicked({ kind, key: x.key, name: x.name, t: Date.now() });
    go('search');
  };
  const Page = PAGES[tab];

  return (
    <TipLayer>
      <div className="min-h-full bg-[#0b0b0b] font-sans text-[#efefef]">
        {/* The header has ~20 controls (years + tabs); let keyboard users jump past them. */}
        <a href="#content" onClick={(e) => (e.preventDefault(), mainRef.current?.focus())} className="sr-only z-50 rounded-full bg-[#efefef] px-4 py-2 font-semibold text-black focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0b0b]/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 pt-3 sm:px-6">
            <button onClick={() => navigate('home')} className="rounded-full px-2 py-1 text-[#9c9c9c] hover:text-[#efefef]" aria-label="Back to start">
              ←
            </button>
            <h1 className="mr-auto font-display text-xl font-extrabold tracking-tight">Jack's Wrapped · Explore</h1>
            <Segmented label="Year" options={index.scopes.map((x) => [x.id, f.scopeLabel(x.id)])} value={scopeId} onChange={(id) => navigate('explore', id, tabParam || undefined)} />
            <button onClick={() => navigate('story', scopeId)} className="rounded-full bg-[#efefef] px-4 py-1.5 text-sm font-bold text-black hover:bg-white">
              ▶ Story
            </button>
          </div>
          <nav aria-label="Explore sections" className="mx-auto max-w-6xl overflow-x-auto px-4 sm:px-6">
            <ul className="flex gap-1 whitespace-nowrap pt-2">
              {tabs.map((t) => (
                <li key={t.id}>
                  <a
                    href={hrefFor('explore', scopeId, t.id === 'overview' ? undefined : t.id)}
                    aria-current={t.id === tab ? 'page' : undefined}
                    className={`inline-block border-b-2 px-3 py-2 text-sm font-semibold transition ${t.id === tab ? 'border-[#efefef] text-[#efefef]' : 'border-transparent text-[#9c9c9c] hover:text-[#efefef]'}`}
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        {!s ? (
          <p className="p-10 text-center text-[#9c9c9c]">Loading…</p>
        ) : (
          <main id="content" ref={mainRef} tabIndex={-1} className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-8 focus:outline-none sm:px-6">
            <p className={`-mb-8 text-sm ${s.coverage?.partial ? 'text-[#d28e05]' : 'text-[#9c9c9c]'}`}>
              {f.coverageNote(s.coverage, s.scope)} · times in {index.timeZone.replace('_', ' ')}
            </p>
            {Page && <Page s={s} index={index} onPick={pick} go={go} />}
            {/* Search stays mounted so its query and selection survive tab changes. */}
            <div hidden={tab !== 'search'}>
              <Section id="lookup" title="Look anything up" subtitle="Your personal history with any artist, song or podcast.">
                <Search picked={picked} />
              </Section>
            </div>
            {tab === 'compare' && (
              <Section id="compare" title="Year vs. year" subtitle="Rank changes, minutes and habit shifts between any two years.">
                <Compare index={index} initial={s.year ? [String(s.year - 1), String(s.year)] : undefined} />
              </Section>
            )}
            <footer className="pb-10 text-xs text-[#9c9c9c]">
              Built {new Date(index.generatedAt).toLocaleString()} from your Spotify export. Nothing here leaves your computer.
            </footer>
          </main>
        )}
      </div>
    </TipLayer>
  );
}
