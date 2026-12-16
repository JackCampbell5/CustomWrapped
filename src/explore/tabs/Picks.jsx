// "My picks": the sections you pinned (the Pin button on any section), in your order.
// A pin follows the year picker unless you lock it to one year or All time, so one page can mix
// years. The list lives in this browser until you save it to src/picks.json (src/lib/picks.js).
import { Reorder, useDragControls } from 'framer-motion';
import { useRef, useState } from 'react';
import { useJson } from '../../data/load.js';
import * as f from '../../lib/format.js';
import { Icon } from '../Nav.jsx';
import { SECTION_BY_ID } from '../sections.jsx';
import { TABS } from '../tabs.js';
import { PickScopeContext } from '../ui.jsx';

const PAGE_LABEL = Object.fromEntries(TABS.map((t) => [t.id, t.label]));
const labelOf = (id) => SECTION_BY_ID[id]?.label ?? id;

export default function Picks({ s, index, tech, onPick, picks }) {
  const [editing, setEditing] = useState(false);
  const list = picks.picks;
  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-pretty text-muted">
            {list.length
              ? 'Your favorite sections from every page. A pick follows the year at the top unless you lock it to one year in Edit.'
              : 'Nothing pinned yet. Use the Pin button beside any section’s title to add it here.'}
          </p>
          {list.length > 0 && (
            <button
              type="button"
              aria-expanded={editing}
              aria-controls="picks-editor"
              onClick={() => setEditing((x) => !x)}
              className={`min-h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${editing ? 'bg-fg text-inv hover:bg-strong' : 'border border-strong/10 bg-surface text-fg hover:border-strong/25'}`}
            >
              {editing ? 'Done' : 'Edit order'}
            </button>
          )}
        </div>
        <SaveBar picks={picks} />
        {editing && list.length > 0 && <Editor picks={picks} index={index} />}
      </div>
      {list.map((pin) => (
        <Picked key={pin.id} pin={pin} s={s} index={index} tech={tech} onPick={onPick} />
      ))}
    </>
  );
}

/** Whether this browser's picks are in src/picks.json yet, and how to put them there. */
function SaveBar({ picks }) {
  const dev = import.meta.env.DEV;
  if (!picks.unsaved) {
    return picks.saving === 'saved' ? <p className="text-sm text-muted">Saved to src/picks.json. Commit it to keep these picks everywhere.</p> : null;
  }
  const error = picks.saving && picks.saving !== 'saving' && picks.saving !== 'saved' ? picks.saving : null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-strong/10 bg-surface px-4 py-3 text-sm">
      <span className="mr-auto text-fg2">{dev ? 'These picks are only in this browser so far.' : 'These picks are only in this browser. Download them and put the file in src/ to keep them.'}</span>
      {dev ? (
        <button type="button" onClick={picks.save} disabled={picks.saving === 'saving'} className="min-h-9 rounded-full bg-fg px-4 font-semibold text-inv hover:bg-strong disabled:opacity-60">
          {picks.saving === 'saving' ? 'Saving…' : 'Save to project'}
        </button>
      ) : (
        <button type="button" onClick={picks.download} className="min-h-9 rounded-full bg-fg px-4 font-semibold text-inv hover:bg-strong">
          Download picks.json
        </button>
      )}
      <button
        type="button"
        onClick={() => window.confirm('Undo your changes and go back to the picks in src/picks.json?') && picks.discard()}
        className="min-h-9 rounded-full px-3 text-muted hover:bg-strong/10 hover:text-fg"
      >
        Undo changes
      </button>
      {error && (
        <p role="alert" className="w-full text-warn">
          {error}
        </p>
      )}
    </div>
  );
}

/** Reorder by dragging the handle, or with the arrow buttons; set each pick's year; remove. */
function Editor({ picks, index }) {
  const list = picks.picks;
  const heading = useRef(null);
  const [said, say] = useState('');
  const move = (id, by) => {
    const i = list.findIndex((x) => x.id === id);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    picks.move(id, by);
    say(`${labelOf(id)} moved to ${j + 1} of ${list.length}.`);
  };
  const remove = (id) => {
    picks.toggle(id);
    say(`${labelOf(id)} removed.`);
    heading.current?.focus();
  };
  return (
    <div id="picks-editor" className="rounded-2xl border border-strong/10 bg-well p-3 sm:p-4">
      <h3 ref={heading} tabIndex={-1} className="mb-3 text-base font-semibold focus:outline-none">
        Order and years
      </h3>
      <Reorder.Group as="ol" axis="y" values={list.map((x) => x.id)} onReorder={picks.order} className="flex flex-col gap-2">
        {list.map((pin, i) => (
          <Row key={pin.id} pin={pin} first={i === 0} last={i === list.length - 1} index={index} picks={picks} move={move} remove={remove} />
        ))}
      </Reorder.Group>
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}

const iconBtn = 'grid h-9 w-9 shrink-0 place-items-center rounded-full text-fg2 hover:bg-strong/10 hover:text-fg aria-disabled:opacity-30 aria-disabled:hover:bg-transparent';

function Row({ pin, first, last, index, picks, move, remove }) {
  const controls = useDragControls();
  const def = SECTION_BY_ID[pin.id];
  const label = labelOf(pin.id);
  return (
    <Reorder.Item value={pin.id} dragListener={false} dragControls={controls} className="flex flex-wrap items-center gap-2 rounded-xl border border-strong/10 bg-surface py-1.5 pl-1.5 pr-2 max-sm:pb-2.5 sm:flex-nowrap">
      {/* Pointer-only handle; the arrow buttons do the same from the keyboard. */}
      <span aria-hidden="true" onPointerDown={(e) => controls.start(e)} className="grid h-9 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-full text-muted hover:bg-strong/10 active:cursor-grabbing">
        <Icon name="grip" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{label}</span>
        <span className="block truncate text-xs text-muted">{def ? PAGE_LABEL[def.page] : 'This section no longer exists'}</span>
      </span>
      <select
        aria-label={`Year for ${label}`}
        value={pin.scope ?? ''}
        onChange={(e) => picks.setScope(pin.id, e.target.value || null)}
        className="order-last min-h-9 w-full rounded-full border border-strong/10 bg-sidebar px-3 text-sm text-fg sm:order-none sm:w-auto"
      >
        <option value="">Follows the year picker</option>
        {index.scopes.map((x) => (
          <option key={x.id} value={x.id}>
            Always {f.scopeLabel(x.id)}
          </option>
        ))}
        {pin.scope && !index.scopes.some((x) => x.id === pin.scope) && <option value={pin.scope}>Always {f.scopeLabel(pin.scope)}</option>}
      </select>
      {/* aria-disabled, not disabled, so focus stays on the button when the row reaches an end. */}
      <button type="button" aria-label={`Move ${label} up`} aria-disabled={first || undefined} onClick={() => move(pin.id, -1)} className={iconBtn}>
        <Icon name="up" className="h-4 w-4" />
      </button>
      <button type="button" aria-label={`Move ${label} down`} aria-disabled={last || undefined} onClick={() => move(pin.id, 1)} className={iconBtn}>
        <Icon name="down" className="h-4 w-4" />
      </button>
      <button type="button" aria-label={`Remove ${label}`} onClick={() => remove(pin.id)} className={iconBtn}>
        <Icon name="close" className="h-4 w-4" />
      </button>
    </Reorder.Item>
  );
}

/** One pinned section, drawn with the year picker's stats or the year it's locked to. */
function Picked({ pin, s, index, tech, onPick }) {
  const def = SECTION_BY_ID[pin.id];
  const other = pin.scope && pin.scope !== s.scope ? pin.scope : null;
  const loaded = useJson(other ? `stats-${other}` : null);
  if (!def) return null;
  if (other && loaded.loading) return null;
  const ss = other ? loaded.data : s;
  const scope = pin.scope ?? s.scope;
  if (!ss || !def.show(ss, index, tech)) {
    return (
      <p className="rounded-2xl border border-dashed border-strong/15 px-4 py-3 text-sm text-muted">
        {def.label} has nothing to show for {f.scopeLabel(scope)}.
      </p>
    );
  }
  return (
    <PickScopeContext.Provider value={pin.scope ?? null}>
      <def.C s={ss} index={index} tech={tech} onPick={onPick} />
    </PickScopeContext.Provider>
  );
}
