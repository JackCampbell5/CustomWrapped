// Explore shell. Desktop (lg+): a sticky sidebar menu with icons, and a top bar with the year picker.
// Mobile: a top bar with a menu button that opens the same menu as a slide-in drawer (Nav.jsx).
// Each page lives in ./tabs/; some combine two sections (./tabs/Combined.jsx).
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useJson } from '../data/load.js';
import * as f from '../lib/format.js';
import { navigate } from '../lib/route.js';
import { Drawer, Icon, NavList } from './Nav.jsx';
import Search from './Search.jsx';
import { ALIASES, visibleTabs } from './tabs.js';
import Account from './tabs/Account.jsx';
import BehindTheScenes from './tabs/BehindTheScenes.jsx';
import { HabitsAndQuirks, HowAndWhere, OverTheYears, TopMusic } from './tabs/Combined.jsx';
import Overview from './tabs/Overview.jsx';
import Podcasts from './tabs/Podcasts.jsx';
import ThisFall from './tabs/ThisFall.jsx';
import { Section, Segmented, TipLayer } from './ui.jsx';

const PAGES = { overview: Overview, history: OverTheYears, top: TopMusic, habits: HabitsAndQuirks, listening: HowAndWhere, podcasts: Podcasts, account: Account, fall: ThisFall, scenes: BehindTheScenes };

export default function Explore({ index, scopeId, tab: tabParam }) {
  const stats = useJson(`stats-${scopeId}`);
  // Optional extra pages from the technical logs (null when techlog.json wasn't built).
  // The page isn't ready until both load, so a link to one of those pages never flashes Overview.
  const tech = useJson('techlog');
  const s = tech.loading ? null : stats.data;
  const [picked, setPicked] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtn = useRef(null);
  // Focus goes back to the menu button whenever the drawer closes (Safari never focuses a tapped
  // button, so the dialog's own focus restore isn't enough). Following a page link then moves focus
  // on to that page's heading, since the page-change effect below runs after this.
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuBtn.current?.focus({ preventScroll: true });
  }, []);
  const yearSelectId = useId();

  const tabs = s ? visibleTabs(s, index, tech.data) : [];
  const [wanted, section] = ALIASES[tabParam] ?? [tabParam];
  const tab = tabs.find((t) => t.id === wanted)?.id ?? 'overview';
  const go = (id) => navigate('explore', scopeId, id === 'overview' ? undefined : id);
  const pickYear = (id) => navigate('explore', id, tabParam || undefined);

  // New page: top of the page, or the section an old link pointed at.
  // Braces matter: newer browsers return a Promise from scrollTo, which React would treat as a cleanup.
  useEffect(() => {
    if (!s) return;
    if (section) document.getElementById(section)?.scrollIntoView();
    else window.scrollTo({ top: 0 });
  }, [tab, section, scopeId, s]);

  // On a page change (not the first render, not a year change), move focus to the new page's first
  // visible heading (or the linked section's) so keyboard and screen-reader users land on it.
  const mainRef = useRef(null);
  const lastPage = useRef(null);
  useEffect(() => {
    if (!s) return;
    const key = `${tab}#${section ?? ''}`;
    if (lastPage.current && lastPage.current !== key) {
      const scope = (section && document.getElementById(section)) || mainRef.current;
      const heading = [...(scope?.querySelectorAll('h2[tabindex="-1"]') ?? [])].find((h) => h.checkVisibility?.() ?? h.offsetParent);
      heading?.focus({ preventScroll: true });
    }
    lastPage.current = key;
  }, [tab, section, s]);

  // Clicking a row in any list opens its history in Search.
  const pick = (x, kind) => {
    if (kind === 'albums') return;
    setPicked({ kind, key: x.key, name: x.name, t: Date.now() });
    go('search');
  };
  const Page = PAGES[tab];
  const current = tabs.find((t) => t.id === tab);

  // "On this page": the page's top-level sections, read from the DOM so it always matches what's
  // shown (a year without trips has no Places). Re-read when sections appear later (history.json).
  const [sections, setSections] = useState([]);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    const read = () => {
      const found = [...main.querySelectorAll(':scope > section[id], :scope > div:not([hidden]) > section[id]')]
        .map((el) => ({ id: el.id, title: el.querySelector('h2')?.textContent?.trim() }))
        .filter((x) => x.title);
      setSections((prev) => (prev.map((x) => x.id).join() === found.map((x) => x.id).join() ? prev : found));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(main, { childList: true });
    return () => mo.disconnect();
  }, [tab, s, scopeId]);
  const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const jumpTo = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: smooth() });
    el.querySelector('h2[tabindex="-1"]')?.focus({ preventScroll: true });
  };

  // The section you're reading: the last one whose top has passed just under the sticky header.
  const headerRef = useRef(null);
  const barRef = useRef(null);
  const [active, setActive] = useState(null);
  useEffect(() => {
    if (sections.length < 2) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (headerRef.current?.offsetHeight ?? 0) + 48; // below where a jumped-to section lands (scroll-mt-36)
      let cur = sections[0].id;
      for (const x of sections) {
        const el = document.getElementById(x.id);
        if (el && el.getBoundingClientRect().top <= line) cur = x.id;
      }
      // At the very bottom the last sections can't reach the line; treat the end of the page as the last one.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) cur = sections.at(-1).id;
      setActive(cur);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [sections]);

  // Keep the active chip visible in the scrolling bar (horizontal only; never scrolls the page).
  useEffect(() => {
    const bar = barRef.current;
    const chip = bar?.querySelector(`[data-section="${active}"]`);
    if (!chip) return;
    const left = chip.offsetLeft - bar.offsetLeft;
    if (left < bar.scrollLeft || left + chip.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollTo({ left: left - 48, behavior: smooth() });
  }, [active]);

  return (
    <TipLayer>
      <div className="min-h-full bg-[#0b0b0b] font-sans text-[#efefef] lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        {/* The menu and year picker add ~20 controls before the content; let keyboard users skip them. */}
        <a href="#content" onClick={(e) => (e.preventDefault(), mainRef.current?.focus())} className="sr-only z-50 rounded-full bg-[#efefef] px-4 py-2 font-semibold text-black focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>

        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-white/10 bg-[#0e0e0e] lg:flex">
          <div className="flex items-center gap-2 px-4 pb-4 pt-5">
            <button onClick={() => navigate('home')} className="grid h-9 w-9 place-items-center rounded-full text-[#9c9c9c] hover:bg-white/10 hover:text-[#efefef]" aria-label="Back to start">
              ←
            </button>
            <p className="font-display text-lg font-extrabold leading-tight tracking-tight">Jack's Wrapped</p>
          </div>
          <nav aria-label="Explore pages" className="flex-1 overflow-y-auto px-3">
            <NavList tabs={tabs} current={tab} scopeId={scopeId} />
          </nav>
          <div className="p-4">
            <button onClick={() => navigate('story', scopeId)} className="w-full rounded-full bg-[#efefef] px-4 py-2 text-sm font-bold text-black hover:bg-white">
              ▶ Play the {f.scopeLabel(scopeId)} story
            </button>
          </div>
        </aside>

        <div className="min-w-0">
          <header ref={headerRef} className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0b0b]/90 backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
              {/* Mobile: menu button + current page name */}
              <button
                ref={menuBtn}
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Menu"
                aria-expanded={menuOpen}
                aria-controls="explore-drawer"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#efefef] hover:bg-white/10 lg:hidden"
              >
                <Icon name="menu" className="h-6 w-6" />
              </button>
              <h1 className="mr-auto min-w-0 truncate font-display text-xl font-extrabold tracking-tight">
                <span className="sr-only">Jack's Wrapped · </span>
                {current?.label ?? 'Explore'}
              </h1>
              {/* Years: a compact native select on small screens, the full picker on wide ones */}
              <label htmlFor={yearSelectId} className="sr-only">
                Year
              </label>
              <select
                id={yearSelectId}
                value={scopeId}
                onChange={(e) => pickYear(e.target.value)}
                className="min-h-11 rounded-full border border-white/10 bg-[#191919] px-3 text-sm font-semibold text-[#efefef] xl:hidden"
              >
                {index.scopes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {f.scopeLabel(x.id)}
                  </option>
                ))}
              </select>
              <div className="hidden xl:block">
                <Segmented label="Year" options={index.scopes.map((x) => [x.id, f.scopeLabel(x.id)])} value={scopeId} onChange={pickYear} />
              </div>
              <button onClick={() => navigate('story', scopeId)} className="shrink-0 rounded-full bg-[#efefef] px-4 py-2 text-sm font-bold text-black hover:bg-white lg:hidden" aria-label={`Play the ${f.scopeLabel(scopeId)} story`}>
                ▶ <span aria-hidden="true">Story</span>
              </button>
            </div>
            {/* On this page: one row that stays under the top bar and scrolls sideways when it doesn't fit. */}
            {s && sections.length >= 2 && (
              <nav aria-label="On this page" className="mx-auto max-w-6xl px-4 sm:px-6">
                <div ref={barRef} className="jumpbar flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-2.5">
                  <span className="shrink-0 pr-1 text-xs font-semibold uppercase tracking-wider text-[#9c9c9c]">On this page</span>
                  {sections.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      data-section={x.id}
                      onClick={() => {
                        setActive(x.id);
                        jumpTo(x.id);
                      }}
                      aria-current={active === x.id ? 'true' : undefined}
                      className={`min-h-8 shrink-0 rounded-full border px-3 py-1 text-sm transition-colors ${
                        active === x.id ? 'border-[#efefef] bg-[#efefef] font-semibold text-black' : 'border-white/10 bg-[#191919] text-[#c4c4c4] hover:border-white/25 hover:text-[#efefef]'
                      }`}
                    >
                      {x.title}
                    </button>
                  ))}
                </div>
              </nav>
            )}
          </header>

          <div className="lg:hidden">
            <Drawer id="explore-drawer" open={menuOpen} onClose={closeMenu}>
              <NavList tabs={tabs} current={tab} scopeId={scopeId} onNavigate={closeMenu} />
              <button onClick={() => navigate('home')} className="mt-4 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#9c9c9c] hover:bg-white/5 hover:text-[#efefef]">
                <span aria-hidden="true" className="w-5 text-center">
                  ←
                </span>
                Back to start
              </button>
            </Drawer>
          </div>

          {!s ? (
            <p className="p-10 text-center text-[#9c9c9c]">Loading…</p>
          ) : (
            <main id="content" ref={mainRef} tabIndex={-1} className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-8 focus:outline-none sm:px-6">
              <p className={`-mb-8 text-sm ${s.coverage?.partial && !s.coverage?.joined ? 'text-[#d28e05]' : 'text-[#9c9c9c]'}`}>
                {f.coverageNote(s.coverage, s.scope)} · times in {index.timeZone.replace('_', ' ')}
              </p>
              {Page && <Page s={s} index={index} tech={tech.data} onPick={pick} go={go} />}
              {/* Search stays mounted so its query and selection survive page changes. */}
              <div hidden={tab !== 'search'}>
                <Section id="lookup" title="Look anything up" subtitle="Your personal history with any artist, song or podcast.">
                  <Search picked={picked} />
                </Section>
              </div>
              <footer className="pb-10 text-xs text-[#9c9c9c]">
                Built {new Date(index.generatedAt).toLocaleString()} from your Spotify export. Nothing here leaves your computer.
              </footer>
            </main>
          )}
        </div>
      </div>
    </TipLayer>
  );
}
