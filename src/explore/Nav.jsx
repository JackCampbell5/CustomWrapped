// Explore navigation: icon + label links, used both by the desktop sidebar and the mobile drawer.
import { useEffect, useRef } from 'react';
import { hrefFor } from '../lib/route.js';

/** Decorative 20px line icons (the label beside each one names the page). */
const PATHS = {
  overview: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  history: 'M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4',
  top: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  habits: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
  listening: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
  podcasts: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  account: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0',
  fall: 'M5 19C5 10 11 4 20 4c0 9-6 15-15 15zM5 19l8-8',
  scenes: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  picks: 'M9 3h6M10 3v6l-3 4h10l-3-4V3M12 13v8',
  pin: 'M9 3h6M10 3v6l-3 4h10l-3-4V3M12 13v8',
  grip: 'M5 9h14M5 15h14',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  back: 'M15 6l-6 6 6 6',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
};

export function Icon({ name, className = 'h-5 w-5', filled = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The list of page links. `onNavigate` runs after a link is followed (the drawer closes itself). */
export function NavList({ tabs, current, scopeId, onNavigate }) {
  return (
    <ul className="flex flex-col gap-1">
      {tabs.map((t) => (
        <li key={t.id}>
          <a
            href={hrefFor('explore', scopeId, t.id === 'overview' ? undefined : t.id)}
            aria-current={t.id === current ? 'page' : undefined}
            onClick={onNavigate}
            className={`flex min-h-11 items-start gap-3 rounded-xl px-3 py-2 transition-colors ${
              t.id === current ? 'bg-strong/10 text-fg' : 'text-fg2 hover:bg-strong/5 hover:text-fg'
            }`}
          >
            <Icon name={t.icon} className="mt-0.5 h-5 w-5" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{t.label}</span>
              {t.blurb && <span className="mt-0.5 block text-xs leading-snug text-pretty text-muted">{t.blurb}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Mobile menu: a modal <dialog> drawer that slides in from the left. The swipe is native scroll
 * snapping (a sheet stop and a closed stop), so it follows your finger; an IntersectionObserver on
 * the sheet closes the dialog once it has fully left the screen. Escape and tapping outside slide it out.
 */
export function Drawer({ id, open, onClose, children, label = 'Explore menu' }) {
  const dialog = useRef(null);
  const scroller = useRef(null);
  const sheet = useRef(null);
  const closeBtn = useRef(null);

  // Open: show modally, focus the Close button, then scroll the sheet into view.
  // (React doesn't render autoFocus as the attribute showModal() looks for, so focus it here.)
  useEffect(() => {
    const d = dialog.current;
    if (!open || !d || d.open) return;
    d.showModal();
    closeBtn.current?.focus({ preventScroll: true });
    const sc = scroller.current;
    const slideIn = () => sc.scrollTo({ left: 0, behavior: 'auto' });
    if (CSS.supports('scroll-initial-target', 'nearest')) slideIn();
    else {
      // Without scroll-initial-target the drawer would appear already open; start it at the closed stop.
      sc.scrollTo({ left: sc.offsetWidth, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(slideIn));
    }
  }, [open]);

  // Closed from outside (a page link was followed): close at once, so the dialog's focus restore
  // happens before the new page moves focus to its heading.
  useEffect(() => {
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  // The sheet's visibility is the source of truth for "closed", whichever way it left.
  useEffect(() => {
    const d = dialog.current;
    const visible = 1 / window.innerWidth;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1).intersectionRatio < visible && d.open) d.close(); // fires `close` -> onClose
      },
      { root: d, threshold: [visible, 1] },
    );
    io.observe(sheet.current);
    // Backdrop fade fallback where scroll-driven animations aren't supported.
    const sc = scroller.current;
    const fade = () => d.style.setProperty('--drawer-backdrop', String(1 - sc.scrollLeft / sheet.current.offsetWidth));
    const noTimeline = !CSS.supports('animation-timeline: scroll()');
    if (noTimeline) sc.addEventListener('scroll', fade);
    return () => {
      io.disconnect();
      if (noTimeline) sc.removeEventListener('scroll', fade);
    };
  }, [onClose]);

  const slideOut = () => scroller.current.scrollTo({ left: scroller.current.offsetWidth, behavior: 'auto' });

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- Escape is handled by `cancel`; this is the tap-outside dismiss
    <dialog
      id={id}
      ref={dialog}
      aria-label={label}
      className="Drawer"
      onClick={(e) => {
        if (!sheet.current.contains(e.target)) slideOut();
      }}
      // Every way the dialog closes (swipe, Close, Escape, tap outside, a link, or the browser closing it
      // directly on a repeated Escape) ends here, so the parent's open state never goes stale.
      onClose={onClose}
      onCancel={(e) => {
        if (e.cancelable) {
          e.preventDefault();
          slideOut();
        }
      }}
    >
      <div ref={scroller} className="Drawer-scroller">
        <nav ref={sheet} aria-label="Explore pages" className="Drawer-sheet">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <span className="font-display text-lg font-extrabold">Jack's Wrapped</span>
            <button ref={closeBtn} type="button" onClick={slideOut} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-strong/10 hover:text-fg">
              <Icon name="close" />
            </button>
          </div>
          <div className="overflow-y-auto px-3 pb-6">{children}</div>
        </nav>
      </div>
    </dialog>
  );
}
