// Central knobs for the data pipeline.
export const APP_NAME = "Jack's Wrapped";

/** Country assumed when Spotify logs a placeholder code (ZZ, A1...), mostly 2018-2019. */
export const DEFAULT_COUNTRY = 'US';

/** Every time-of-day and day-boundary stat uses this zone. */
export const TIME_ZONE = 'America/New_York';

/** Spotify's own rule: a play counts as a stream at >= 30 seconds. */
export const STREAM_MS = 30_000;

/** Two plays belong to the same session if the gap between them is under this. */
export const SESSION_GAP_MS = 30 * 60_000;

/**
 * Account-export end times are truncated to the minute, extended ones are exact.
 * Account rows within this window of the extended history's first-to-last period
 * are treated as already covered by it.
 */
export const DEDUP_WINDOW_MS = 90_000;

/** Length of the precomputed top lists. */
export const TOP_N = 50;

/**
 * A year is shown (year picker, story, Explore, year-over-year) only if its data spans at least
 * this many days, first to last listening day. Hidden years still count toward "All time".
 */
export const MIN_YEAR_SPAN_DAYS = 183;

/** Minimum total listening (music + podcasts) for a day to count toward a streak. */
export const STREAK_MIN_MS = 60_000;
