import * as f from '../../lib/format.js';

/** Calendar years present in a stats doc (one for a year scope, all of them for "all"). */
export function yearsIn(s) {
  if (s.year) return [s.year];
  return [...new Set(Object.keys(s.habits.calendar).map((d) => +d.slice(0, 4)))].sort();
}

/** persona.centerHour (0-24+, may pass midnight) -> "1:30 AM". */
export function centerClock(h) {
  if (h == null) return '-';
  const hh = Math.floor(h % 24);
  const mm = Math.round((h % 1) * 60) % 60;
  return f.clock(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
}
