/** Lowercase, strip accents, unify quotes and whitespace. Used for grouping keys. */
export function norm(s) {
  return String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’′`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export const itemKey = (owner, item) => `${norm(owner)}|${norm(item)}`;

/** Spotify's placeholder for local files and unavailable items. */
export const isUnknownTrack = (artist, track) =>
  (!artist || artist === 'Unknown Artist') && (!track || track === 'Unknown Track');

/** Codes Spotify uses when it can't place a connection: unknown, anonymous proxy, satellite, other. */
const NOT_A_COUNTRY = new Set(['ZZ', 'XX', 'A1', 'A2', 'O1', 'AP', 'EU']);

/** A real ISO country code; Spotify's placeholder codes (and missing values) become `fallback`. */
export function countryCode(raw, fallback) {
  const c = String(raw ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && !NOT_A_COUNTRY.has(c) ? c : fallback;
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
/** "FR" -> "France" (falls back to the code). */
export function countryName(code) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Model codes Spotify logged (up to 2022) -> marketing names. Unknown codes fall back to "Maker CODE". */
const MODELS = {
  'SM-A536U': 'Galaxy A53',
  'SM-F936U': 'Galaxy Z Fold4',
  'SM-G991U': 'Galaxy S21',
  KFMAWI: 'Fire HD 10 tablet',
};
/** Add or override model names (the build reads data/devices.local.json, gitignored, into this). */
export function addModels(extra) {
  for (const [code, name] of Object.entries(extra ?? {})) if (typeof name === 'string') MODELS[code] = name;
}
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** A model code's marketing name, or a readable fallback ("Samsung SM-X000"; long names stay as they are). */
export function modelName(code, maker) {
  if (!code) return undefined;
  if (MODELS[code]) return MODELS[code];
  if (/\s/.test(code) || !maker) return code;
  return `${title(maker)} ${code}`;
}

/**
 * A readable device name from a raw platform string.
 * "Android OS 12 API 31 (samsung, SM-G991U)" -> "Galaxy S21"; "Windows 10 (10.0.19045; x64)" -> "Windows 10 PC".
 * Since 2022 Spotify logs only "android" / "windows", which become "Android phone" / "Windows PC".
 */
export function deviceName(raw) {
  if (!raw) return undefined;
  const s = String(raw).trim();
  const android = /^Android(-tablet)? OS [\d.]+ API \d+ \(([^,]+), ([^)]+)\)/i.exec(s);
  if (android) {
    const code = android[3].replace(/^SAMSUNG-/i, '').trim();
    // Long model strings already name the device ("Lenovo Chromebook Duet"); short codes get the maker.
    return MODELS[code] ?? (/\s/.test(code) ? code : `${title(android[2])} ${code}`);
  }
  const lower = s.toLowerCase();
  if (lower === 'android') return 'Android phone';
  if (/^windows (\d+)/i.test(s)) return `Windows ${/^windows (\d+)/i.exec(s)[1]} PC`;
  if (lower === 'windows') return 'Windows PC';
  if (/web_player/.test(lower)) return 'Web player';
  if (/google_home_mini/.test(lower)) return 'Google Home Mini';
  if (/google_home/.test(lower)) return 'Google Home';
  if (lower === 'cast' || /cast/.test(lower)) return 'Cast device';
  if (lower === 'osx' || /os x|macos/.test(lower)) return 'Mac';
  if (/^ios|iphone/.test(lower)) return 'iPhone';
  if (lower === 'linux') return 'Linux PC';
  if (lower === 'not_applicable') return undefined;
  return platformFamily(s) ?? 'Other';
}

/**
 * Collapse a raw Spotify platform string into a family name.
 * e.g. "Android OS 14 API 34 (Fakeco, FK-1)" -> "Android"
 */
export function platformFamily(raw) {
  if (!raw) return undefined;
  const s = String(raw).toLowerCase();
  if (/web_player|web player|webplayer/.test(s)) return 'Web';
  if (/android/.test(s)) return 'Android';
  if (/\bios\b|iphone|ipad/.test(s)) return 'iOS';
  if (/windows/.test(s)) return 'Windows';
  if (/os x|macos|mac os|osx/.test(s)) return 'macOS';
  if (/linux/.test(s)) return 'Linux';
  if (/cast|sonos|speaker|alexa|echo|google_home|home_thing/.test(s)) return 'Speaker';
  if (/playstation|xbox|ps4|ps5/.test(s)) return 'Console';
  if (/\btv\b|tizen|webos|roku|fire_tv|firetv/.test(s)) return 'TV';
  if (/\bcar\b|carplay|android_auto/.test(s)) return 'Car';
  return 'Other';
}
