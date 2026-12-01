// Shared shell for the data visualizations: headline stat + optional controls, the viz itself,
// a side insight panel (below the viz on narrow containers), an optional legend and a table fallback.
import { Component } from 'react';
import { TableView } from '../ui.jsx';

/** Keeps one broken visualization from blanking the whole page; shows a short notice instead. */
export class VizBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('Visualization failed to render:', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <p role="alert" className="rounded-xl bg-white/[0.04] p-4 text-sm text-[#9c9c9c]">
        This visualization couldn&rsquo;t be drawn. The rest of the page still works; details are in the browser console.
      </p>
    );
  }
}

/**
 * Defers rendering of offscreen content (content-visibility: auto) and reserves space so the page doesn't jump.
 * @param {{ height?: string, children: any, className?: string }} p  height: intrinsic block size, any CSS length
 */
export function Deferred({ height = '15rem', children, className = '' }) {
  return (
    <div className={`defer-render ${className}`} style={{ containIntrinsicSize: `auto none auto ${height}` }}>
      {children}
    </div>
  );
}

/**
 * @param {{
 *   id?: string,
 *   headline: any, sub?: any, insight?: any, legend?: any, controls?: any,
 *   table?: { caption: string, columns: { key: string, label: string, align?: 'left'|'right'|'center' }[], rows: Record<string, any>[] },
 *   height?: string, insightPlacement?: 'side'|'below', children: any
 * }} p
 */
export default function VizFrame({ id, headline, sub, insight, legend, controls, table, height, insightPlacement = 'side', children }) {
  const below = insightPlacement === 'below';
  return (
    <div id={id} className="@container">
      <VizBoundary>
      <Deferred height={height}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-display text-3xl font-extrabold text-balance text-[#efefef] @3xl:text-4xl">{headline}</p>
            {sub && <p className="mt-1 text-sm text-pretty text-[#9c9c9c]">{sub}</p>}
          </div>
          {controls && <div className="shrink-0">{controls}</div>}
        </div>
        <div className={`mt-5 grid gap-6 ${insight && !below ? '@3xl:grid-cols-[minmax(0,1fr)_18rem]' : ''}`}>
          <div className="min-w-0">
            {children}
            {legend && (
              <details className="mt-3 text-sm text-[#9c9c9c]">
                <summary className="cursor-pointer select-none hover:text-[#efefef]">How to read this</summary>
                <div className="mt-2 text-pretty">{legend}</div>
              </details>
            )}
          </div>
          {insight && <aside data-placement={insightPlacement} className={`flex flex-col gap-4 rounded-xl bg-white/[0.04] p-4 text-sm text-[#9c9c9c] ${below ? '' : 'self-start'}`}>{insight}</aside>}
        </div>
        {table && (
          <TableView
            caption={table.caption}
            columns={table.columns.map((c) => ({ label: c.label, align: c.align }))}
            rows={table.rows.map((r) => table.columns.map((c) => r[c.key]))}
          />
        )}
      </Deferred>
      </VizBoundary>
    </div>
  );
}
