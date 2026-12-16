// Explore shell. Desktop (lg+): a sticky sidebar menu with icons, and a top bar with the year picker.
// Mobile: a top bar with a menu button that opens the same menu as a slide-in drawer (Nav.jsx).
// Overview and My picks have their own pages in ./tabs/; every other page is its sections from ./sections.jsx.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useJson } from '../data/load.js';
import * as f from '../lib/format.js';
import { usePicks } from '../lib/picks.js';
import { navigate } from '../lib/route.js';
import { forceDark, toggleScheme, useScheme } from '../lib/scheme.js';
import { Drawer, Icon, NavList } from './Nav.jsx';
import Search from './Search.jsx';
import { PageSections, SECTION_BY_ID } from './sections.jsx';
import { ALIASES, visibleTabs } from './tabs.js';
import Overview from './tabs/Overview.jsx';
import Picks from './tabs/Picks.jsx';
import { PicksContext, Section, Segmented, TipLayer } from './ui.jsx';

const pinnable = (id) => id in SECTION_BY_ID;

export default function Explore({ index, scopeId, tab: tabParam }) {
  // Explore follows the light/dark choice; the story and start page stay dark. Layout effect: before paint.
  useLayoutEffect(() => {
    forceDark(false);
    return () => forceDark(true);
  }, []);
  // Subscribing here re-renders the whole page when the scheme changes, so charts pick up the new palette.
  const scheme = useScheme();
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
  const picks = usePicks();
  const picksCtx = { has: picks.has, toggle: picks.toggle, pinnable };

  const [wanted, section] = ALIASES[tabParam] ?? [tabParam];
  // My picks stays in the menu while you're on it, even after unpinning the last section.
  const tabs = s ? visibleTabs(s, index, tech.data, picks.picks, wanted === 'picks' ? 'picks' : null) : [];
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
  const current = tabs.find((t) => t.id === tab);

  // "On this page": the page's top-level sections, read from the DOM so it always matches what's
  // shown (a year without trips has no Places). Re-read when sections appear later (history.json).
  const [sections, setSections] = useState([]);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    const read = () => {
      const found = [...main.querySelectorAll(':scope > section[id], :scope > div:not([hidden]) > section[id]')].map((el) => ({ id: el.id, title: el.querySelector('h2')?.textContent?.trim() })).filter((x) => x.title);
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
    <PicksContext.Provider value={picksCtx}>
      <TipLayer>
        <div className="min-h-full bg-page font-sans text-fg lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
          {/* The menu and year picker add ~20 controls before the content; let keyboard users skip them. */}
          <a
            href="#content"
            onClick={(e) => (e.preventDefault(), mainRef.current?.focus())}
            className="sr-only z-50 rounded-full bg-fg px-4 py-2 font-semibold text-inv focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to content
          </a>

          {/* Desktop sidebar */}
          <aside className="sticky top-0 hidden h-screen flex-col border-r border-strong/10 bg-sidebar lg:flex">
            <div className="flex items-center gap-2 px-4 pb-4 pt-5">
              <button onClick={() => navigate('home')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-strong/10 hover:text-fg" aria-label="Back to start">
                ←
              </button>
              <p className="font-display text-lg font-extrabold leading-tight tracking-tight">Jack's Wrapped</p>
            </div>
            <nav aria-label="Explore pages" className="flex-1 overflow-y-auto px-3">
              <NavList tabs={tabs} current={tab} scopeId={scopeId} />
            </nav>
            <div className="p-4">
              <button onClick={() => navigate('story', scopeId)} className="w-full rounded-full bg-fg px-4 py-2 text-sm font-bold text-inv hover:bg-strong">
                ▶ Play the {f.scopeLabel(scopeId)} story
              </button>
            </div>
          </aside>

          <div className="min-w-0">
            <header ref={headerRef} className="sticky top-0 z-30 border-b border-strong/10 bg-page/90 backdrop-blur">
              <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
                {/* Mobile: menu button + current page name */}
                <button
                  ref={menuBtn}
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Menu"
                  aria-expanded={menuOpen}
                  aria-controls="explore-drawer"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg hover:bg-strong/10 lg:hidden"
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
                  className="min-h-11 rounded-full border border-strong/10 bg-surface px-3 text-sm font-semibold text-fg xl:hidden"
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
                {/* Two states: follow the system, or the opposite of it (see src/lib/scheme.js). Icon = the scheme on screen. */}
                <button
                  type="button"
                  onClick={toggleScheme}
                  aria-label={scheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  title={scheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-strong/10 hover:text-fg"
                >
                  <Icon name={scheme === 'dark' ? 'moon' : 'sun'} className="h-5 w-5" />
                </button>
                <button
                  onClick={() => navigate('story', scopeId)}
                  className="shrink-0 rounded-full bg-fg px-4 py-2 text-sm font-bold text-inv hover:bg-strong lg:hidden"
                  aria-label={`Play the ${f.scopeLabel(scopeId)} story`}
                >
                  ▶ <span aria-hidden="true">Story</span>
                </button>
              </div>
              {/* On this page: one row that stays under the top bar and scrolls sideways when it doesn't fit. */}
              {s && sections.length >= 2 && (
                <nav aria-label="On this page" className="mx-auto max-w-6xl px-4 sm:px-6">
                  <div ref={barRef} className="jumpbar flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-2.5">
                    <span className="shrink-0 pr-1 text-xs font-semibold uppercase tracking-wider text-muted">On this page</span>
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
                          active === x.id ? 'border-fg bg-fg font-semibold text-inv' : 'border-strong/10 bg-surface text-fg2 hover:border-strong/25 hover:text-fg'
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
                <button onClick={() => navigate('home')} className="mt-4 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-strong/5 hover:text-fg">
                  <span aria-hidden="true" className="w-5 text-center">
                    ←
                  </span>
                  Back to start
                </button>
              </Drawer>
            </div>

            {!s ? (
              <p className="p-10 text-center text-muted">Loading…</p>
            ) : (
              <main id="content" ref={mainRef} tabIndex={-1} className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-8 focus:outline-none sm:px-6">
                <p className={`-mb-8 text-sm ${s.coverage?.partial && !s.coverage?.joined ? 'text-warn' : 'text-muted'}`}>
                  {f.coverageNote(s.coverage, s.scope)} · times in {index.timeZone.replace('_', ' ')}
                </p>
                {tab === 'overview' ? (
                  <Overview s={s} index={index} tech={tech.data} onPick={pick} go={go} />
                ) : tab === 'picks' ? (
                  <Picks s={s} index={index} tech={tech.data} onPick={pick} picks={picks} />
                ) : (
                  tab !== 'search' && <PageSections page={tab} s={s} index={index} tech={tech.data} onPick={pick} />
                )}
                {/* Search stays mounted so its query and selection survive page changes. */}
                <div hidden={tab !== 'search'}>
                  <Section id="lookup" title="Look anything up" subtitle="Your personal history with any artist, song or podcast.">
                    <Search picked={picked} />
                  </Section>
                </div>
                <footer className="pb-10 text-xs text-muted">Built {new Date(index.generatedAt).toLocaleString()} from your Spotify export. Nothing here leaves your computer.</footer>
              </main>
            )}
          </div>
        </div>
      </TipLayer>
    </PicksContext.Provider>
  );
}
