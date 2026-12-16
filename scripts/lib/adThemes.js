// Ad segments (Inferences.json) → themed bubbles for "What advertisers think you're into".
// Each raw id is parsed into a source (Spotify / brand / data broker), an advertiser, a readable
// name, countries and years; copies of the same segment merge into one bubble; opaque ids
// (artist hashes, targeting UUIDs, test lists) are only counted, in the "hidden stuff" bubble.
// Rules are generic keyword lists, so no one's real segments live in this file.

/** Theme order is draw order. `personal` themes stay folded until the reader asks to see them. */
export const THEMES = [
  { id: 'spotify', label: 'Your Spotify habits', blurb: 'Labels Spotify made itself from how you use the app: what you play, on which devices and how often.' },
  { id: 'entertainment', label: 'TV, movies & events', blurb: 'Shows, networks, genres, award nights and live events they think you watch or go to.' },
  { id: 'food', label: 'Food & drink', blurb: 'Snacks, coffee, soda, beer, restaurants: what they think ends up in your cart and your glass.' },
  { id: 'shopping', label: 'Shopping & style', blurb: 'Stores, beauty, fashion and what kind of shopper they think you are.' },
  { id: 'sports', label: 'Sports & fitness', blurb: 'Leagues, sports and workouts they think you follow or do.' },
  { id: 'travel', label: 'Cars & travel', blurb: 'Cars you might buy or own, and the kinds of trips you might take.' },
  { id: 'home', label: 'Home & pets', blurb: 'Home projects, appliances, cleaning supplies and the pets they think you have.' },
  { id: 'work', label: 'Work & tech', blurb: 'Your job, your company, and the phones, apps and gadgets they think you use.' },
  { id: 'money', label: 'Money', personal: true, blurb: 'Income brackets, savings, credit cards, loans and insurance they guess you have.' },
  { id: 'health', label: 'Health', personal: true, blurb: 'Medicine, health products and drug-company audiences they put you in.' },
  { id: 'life', label: 'Family & life stage', personal: true, blurb: 'Relationship status, kids, school, housing and age group they guess for you.' },
  { id: 'politics', label: 'Politics & causes', personal: true, blurb: 'Party, voter status and causes they think you care about.' },
  { id: 'other', label: 'Everything else', blurb: 'Segments that don’t fit any of the other groups.' },
];

export const SOURCES = {
  spotify: 'Spotify’s own label, made from how you use the app.',
  brand: 'A brand gave Spotify its own customer list, and Spotify matched you as someone similar (a “lookalike”).',
  broker: 'Bought from an outside data company and matched to your account.',
};

const COUNTRIES = 'US|CA|MX|FR|UK|GB|DE|BR|AU|ES|IT|JP|IN|NL|SE|AR|CO|CL|PH|ID|WW';
const MONTH = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
// 18Sept2019, 21-June-2021, 2Jan2021, 8Feb21, 17-Sep-26, 25-Oct-2021
const DATE_RE = new RegExp(`_?(?<!\\d)\\d{1,2}[-_ ]?(?:${MONTH})[a-z]*[-_ ]?(\\d{4}|\\d{2})(?!\\d)(US|WW)?`, 'gi');

// Brand / custom-audience advertisers: display name and theme.
const ADVERTISERS = [
  [/^eli lilly/i, 'Eli Lilly', 'health'],
  [/^orfo$/i, 'ORFO', 'health'],
  [/^novartis/i, 'Novartis', 'health'],
  [/^pfizer/i, 'Pfizer', 'health'],
  [/^(j&j|jj)$/i, 'Johnson & Johnson', 'health'],
  [/^(nativepath|medly)/i, null, 'health'],
  [/^pepsico/i, 'PepsiCo', 'food'],
  [/^tropicana/i, 'Tropicana', 'food'],
  [/^starbucks/i, 'Starbucks', 'food'],
  [/jaegermeister/i, 'Jägermeister', 'food'],
  [/^(wal-?mart)/i, 'Walmart', 'shopping'],
  [/^sephora/i, 'Sephora', 'shopping'],
  [/^retailmenot/i, 'RetailMeNot', 'shopping'],
  [/^(hulu|cbs|live nation|warner music|penguin random house)/i, null, 'entertainment'],
  [/^columbus blue jackets/i, null, 'sports'],
  [/^(kepler|capital group|vc\d+)/i, null, 'money'],
  [/^prison fellowship/i, null, 'politics'],
  [/^colorado state university/i, null, 'life'],
];

// Spotify's own interest taxonomy ("Interest | Business and Finance | Startups") already says where it belongs.
const INTEREST_GROUPS = [
  [/business|careers|technology/i, 'work'],
  [/personal finance/i, 'money'],
  [/healthy living/i, 'health'],
  [/academic|education|family|love and dating/i, 'life'],
  [/news and politics/i, 'politics'],
  [/food/i, 'food'],
  [/automotive|travel/i, 'travel'],
  [/home|pets/i, 'home'],
  [/shopping|style/i, 'shopping'],
  [/sports/i, 'sports'],
  [/weather/i, 'spotify'],
  [/books|events|fine art|hobbies|movies|pop culture|television|video gaming/i, 'entertainment'],
];

// Ordered: the first theme whose pattern matches wins. Personal themes go first, so a
// sensitive segment is never shown just because it also mentions a store or a product.
const RULES = [
  ['work', /professionals?\b(?! (and college )?(basketball|sports))|pediatricians|engineers|developers?\b|teachers|occupation|human resources|mechanics|white collar|blue collar|full-time|career/i],
  ['money', /\bhhi\b|income|invest|assets|net worth|wealth|credit card|cardholder|amex|capital ?one|equifax|financ|\bbank|santander|wells fargo|mortgage|refinanc|loan|insurance|money transfer|wire transfer|\btrader?s?\b|lottery|gambl|digital payment|mobile (pay|wallet)|points\/miles|real estate|credit|expenditure/i],
  ['health', /medic|pharma|drug store|pharmacy|allergy|cough|headache|pain relief|vitamin|supplement|health|eye drop|contact lens|glasses|dental|acne|nutrition plan|self-care/i],
  ['politics', /politic|democrat|republican|\bindependents?\b|registered|\bleft\b|\bright\b|\bpol\b|partisan|charit|non-profit|culture next/i],
  ['life', /parent|\bmoms?\b|children in|with children|without children|presence of children|toddler|boys 6|married|\bsingle\b|divorc|dating|love and|wedding|households? less|living at home|home owners|homeowner|home renters|first time home|home purchaser|likely home|moved homes|length of residence|older homes|rural|urban|spanish|immigration|expat|students?\b|college grad|high school|graduate|degree|e-learner|education|academic|gen ?z|millennial|young (professional|metro)|demographic|family and relationships|daycare|personas/i],
  ['home', /\bcats?\b|\bdogs?\b|\bpets?\b|purina|tidy ?cats|iams|litter/i],
  ['entertainment', /hgtv|movie|\btv\b|television|viewers|network|netflix|hulu|hbo|showtime|bravo|anime|cartoon|comic|marvel|drama|comedy|romance|sci-fi|horror|award|oscar|grammy|theater|theatre|concert|live entertainment|event|theme park|disney|gamer|gaming|xbox|esports|video games|readers|books|pop culture|arts|culture|fine art|music enthusiasts|musician|photography|puzzles|cord cutter|cable|dvd|vod|streamers|geek|entertainment|competition show|rom coms|crime|action|holidays|hobbies/i],
  ['food', /food|drink|beer|wine|whiskey|\brum\b|tequila|cognac|champagne|cider|spirits|liqu|alcohol|bacardi|heineken|modelo|busch|yuengling|captain ?morgan|cuervo|scotch|pernod|yellowtail|coffee|starbucks|dunkin|k-?cup|kuerig|creamer|folgers|\btea\b|snapple|lipton|juice|tropicana|\bv8\b|soda|soft drink|cola|seltzer|sparkling|vita coco|welch|snack|doritos|frito|candy|chocolate|m&m|\bmars\b|\bgum\b|ice cream|baskin|yogurt|cereal|eggo|pizza|peanut|poultry|milk|dairy|soup|campbell|hot sauce|mexican|ethnic|grocer|aldi|safeway|cook|foodie|epicurean|dine|dining|diners|restaurant|\bqsr\b|burger|mcdonald|jack in the box|church|panera|olive garden|chipotle|doordash|uber eats|calorie|sugar|gluten|protein|meal|7-eleven|convenience/i],
  ['sports', /sport|\bfans?\b|football|soccer|basketball|baseball|hockey|golf|tennis|rugby|cricket|nascar|racing|motorsport|olympic|march madness|fifa|\bski(ing|ers?)\b|snowboard|cycl|marathon|runner|yoga|pilates|fitness|workout|athletic|nike|reebok|sneaker|outdoor|hiking|boating|extreme|recreation|\bmlb\b/i],
  ['travel', /auto|\bcars?\b|vehicle|\bbev\b|phev|hybrid|electric|diesel|pickup|toyota|honda|hyundai|mazda|mitsubishi|buick|gmc|chevrolet|cadillac|lexus|lincoln|mercedes|\brv\b|jiffy|gasoline|fuel|travel|vacation|cruise|\bncl\b|hotel|flyer|tourist|car rental|beach|commut/i],
  ['home', /\bhome\b|athome|house|appliance|maytag|frigidaire|diy|renovat|garden|lawn|interior|furniture|cleaner|lysol|airwick|odor|laundry|detergent|wipe|napkin|drain|plumbing|tools|bed bath|safety|\bcats?\b|\bdogs?\b|\bpets?\b|purina|tidy ?cats|iams|litter|green living|weather|seasons|spring|summer/i],
  ['work', /business|b2b|company|companies|employees|entrepreneur|startup|freelanc|self-employed|\bsbo\b|engineer|software|\bit\b|cybersecurity|manufactur|operations|management|linkedin|productivity|asana|godaddy|squarespace|readymag|acumatica|prolific|bloomberg|industry|marketing|advertising|legal|shipping|web services|apps|tech|computing|electronics|samsung|phone|mobile|wireless|prepaid|carrier|tablet|smart tv|connected devices|headphones|sonos|dell|whatsapp|tiktok|social (media|network)|xfinity|device|android/i],
  ['shopping', /cosmet|beauty|makeup|mascara|eyeliner|blush|concealer|foundation|nail|essie|sally|skin|lotion|nivea|facial|hair|fragrance|chanel|estee|shiseido|sephora|ulta|groom|razor|shav|just for men|personal care|tampon|jewel|watch|handbag|fashion|style|apparel|jean|wrangler|clothing|\bgap\b|banana|express|nordstrom|saks|penney|\bross\b|tjx|\bdsw\b|department store|luxury|label|shopper|shopping|retail|target|walmart|costco|sam's|amazon|commerce|coupon|value|black friday|valentine|gift|back to school|staples|walgreens|\bcvs\b|bubble|big box|influenc|tastemaker|socialite|partiers|trendsetter|adventur|party|incentive|consumer|household product|purchase/i],
];

const words = (s) => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** "BuschBeerPurchasers" → "Busch Beer Purchasers" (only for long run-together words). */
const splitCamel = (s) => s.replace(/\b[A-Za-z]{10,}\b/g, (w) => (/[a-z][A-Z]/.test(w) ? w.replace(/([a-z])([A-Z])/g, '$1 $2') : w));

/** Pull dates and country codes off a segment string; returns the stripped text too. */
function stripMeta(s) {
  const years = new Set();
  const countries = new Set();
  let t = s.replace(/[_\s]*\b(duplicate|do not use)\b/gi, '').replace(DATE_RE, (m, y) => {
    years.add(y.length === 2 ? 2000 + Number(y) : Number(y));
    return '';
  });
  t = t.replace(/\b(20[12]\d)(\d{4})\b/g, (m, y) => {
    years.add(Number(y));
    return '';
  });
  // country codes only at the end ("..._US", "..._US [Restricted Use]", "..._US_LAL"), so "IT" inside a name survives
  const tail = new RegExp(`_(${COUNTRIES})(?=(_LAL|_Lookalike)?(\\s*\\[?[^\\]]*\\])?\\s*$)`);
  let m;
  while ((m = t.match(tail))) {
    countries.add(m[1]);
    t = t.slice(0, m.index) + t.slice(m.index + m[0].length);
  }
  t = t.replace(/_WW\b/g, () => (countries.add('WW'), ''));
  return { t, years, countries };
}

/** Shared tidy-up for every readable name. */
function tidy(s) {
  let t = s
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\(\s*for insights\s*\)/gi, '')
    .replace(/\b(duplicate|do not use|restricted use\]?)/gi, '')
    .replace(/\s*\|\s*\d\b/g, '')
    .replace(/\(\d+ days\)/g, '');
  t = splitCamel(words(t))
    .replace(/^[\s\-_>]+|[\s\-_>|]+$/g, '')
    .replace(/\bHHI\b/g, 'Household income')
    .replace(/\bHHs?\b/g, 'Household')
    .replace(/\s+/g, ' ')
    .trim();
  return t;
}

/** Opaque brand-list codes ("LAL-SITE S2.26 D10ToD10 | 1") read as no name at all. */
const opaque = (s) => !s || />|\bXX\b|-NF\b|\bHVH\b|\bOPD\b|\d{2,}K\b|D\d+T[o0]D\d+|LAL|swp|SHA256|untarget|hashed|\bS\d\.\d|\bQ\d|L365D|Pt\d|\d{3,}/i.test(s) || s.length > 40 || !/[a-z]{3}/.test(s);

/**
 * Parse one raw segment id.
 * @returns {{ hidden: string } | { source: 'spotify'|'brand'|'broker', name: string, advertiser?: string, theme?: string, hint?: string, years: Set<number>, countries: Set<string> }}
 */
export function parseSegment(raw) {
  const s = String(raw).trim();
  if (/ArtistAffinity/i.test(s)) return { hidden: 'artists' };
  if (/^anti-targeting:/i.test(s)) return { hidden: 'excluded' };
  if (/^targeting:/i.test(s)) return { hidden: 'targeting' };
  if (/^[0-9a-f]{32}$/i.test(s)) return { hidden: 'ids' };
  if (/(^|[\s_[\-])test/i.test(s)) return { hidden: 'tests' };

  // Spotify interest / purchase-intent taxonomy: "Interest | Music | Funk | Funk(1P)"
  if (/^(Interest|Purchase Intent\*?)\s*\|/i.test(s)) {
    const parts = s.split('|').map((x) => x.replace(/\(1P\)$/, '').trim());
    const intent = /^Purchase/i.test(parts[0]);
    const group = parts[1] ?? '';
    const leaf = tidy(parts.at(-1));
    const music = /^music$/i.test(group);
    const listening = /^(Music|Podcasts|General Audiobooks Listening|Studying and Focusing|Commuting|In-Car Listening)$/i.test(group);
    const name = intent ? `Shopping for ${leaf.toLowerCase()}` : music && leaf !== 'Music' ? `${leaf} music` : leaf;
    const theme = listening ? 'spotify' : intent ? undefined : /fitness/i.test(leaf) ? 'sports' : INTEREST_GROUPS.find(([re]) => re.test(group))?.[1];
    return { source: 'spotify', name, theme, hint: leaf, years: new Set(), countries: new Set() };
  }

  const { t, years, countries } = stripMeta(s.replace(/^\[T\]\s*-\s*/i, '').replace(/^[-\s]+/, ''));

  // Brand lists (2P) and advertiser custom audiences
  const brand = t.match(/^2P_([^_]+)_(.*)$/) ?? t.match(/^Custom Audience_(.+?)()$/);
  if (brand) {
    let adv = brand[1].trim().replace(/\s+Business$/i, '');
    let theme;
    for (const [re, label, th] of ADVERTISERS)
      if (re.test(adv)) {
        if (label) adv = label;
        theme = th;
        break;
      }
    if (/^vc\d+/i.test(adv)) adv = 'Unnamed data partner';
    adv = adv.replace(/,?\s*(Inc\.?|LLC|Corporation|Products)$/i, '').replace(/,\s*$/, '').trim();
    const rest = tidy(brand[2].replace(/_(US_)?(Lookalike|LAL)$/i, '').replace(/\bP1Yr\b|\b3P\b|\bCluster \d\b|\b\d\b$/g, ''));
    const name = !brand[2] ? `${adv} audience` : opaque(rest) ? `${adv} lookalikes` : `${adv}: ${rest}`;
    return { source: 'brand', advertiser: adv, name, theme, hint: `${adv} ${rest}`, years, countries };
  }

  // Spotify's own custom labels: 1P_Custom_...
  if (/^1P_/i.test(t)) {
    let body = t.replace(/^1P_Custom_/i, '');
    const ev = body.match(/^EventAffinity_(.+?)(_[0-9a-f-]{6,})?$/i);
    if (ev) return { source: 'spotify', name: `Into ${tidy(ev[1])}`, theme: 'entertainment', hint: ev[1], years, countries };
    body = body.replace(/^Contextual_Offers_/i, '');
    const name = tidy(body.replace(/(\d{4})_Wrapped_Engagers/i, 'Opened Wrapped $1'));
    const theme = /samsung|android|device|mobile|switchers/i.test(body) ? 'work' : /auto|car_/i.test(body) ? 'travel' : /tv|movie/i.test(body) ? 'entertainment' : 'spotify';
    return { source: 'spotify', name, theme, hint: body, years, countries };
  }

  // Data-broker segments: 3P_...
  const body = t
    .replace(/^3P_+/i, '')
    .replace(/^\s*Custom_+\s*/i, '')
    .replace(/^_+\s*/, '')
    // vendor paths "A > B > C": keep the last step, with its parent when it is only a word or two
    .replace(/^.* > (.+?) > ([^>]+)$|^.* > ([^>]+)$/, (m, a, b, c) => c ?? (b.trim().split(/\s+/).length < 3 ? `${a}: ${b}` : b))
    .replace(/^.*Composition - /i, '')
    .replace(/^(equifax IXI|AAM|Neustar|Foursquare)_/i, '')
    .replace(/^TV_\s*/i, '')
    .replace(/\bIncome \d+ - /i, '');
  let name = tidy(body);
  if (/^[A-Z]{2,}$/.test(name)) name = name; // keep acronyms like HGTV
  else if (name === name.toLowerCase()) name = titleCase(name);
  return { source: 'broker', name, hint: body, years, countries };
}

/** Theme for a parsed (visible) segment. */
export function themeFor(p) {
  if (p.theme) return p.theme;
  const text = `${p.name} ${p.hint ?? ''}`;
  for (const [id, re] of RULES) if (re.test(text)) return id;
  return 'other';
}

/** Merge key: case, punctuation and plural "s" don't make a new segment. */
const keyOf = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9$& ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
    .join(' ');

const MAX_RAW = 8;

/**
 * Build the bubble data from the raw Inferences.json list.
 * @param {string[]} list
 */
export function buildAdThemes(list) {
  const hidden = { artists: 0, targeting: 0, excluded: 0, ids: 0, tests: 0, testNames: [] };
  const leaves = new Map(); // theme|key → leaf
  const bySource = { spotify: 0, brand: 0, broker: 0 };
  for (const raw of list) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const p = parseSegment(raw);
    if (p.hidden) {
      hidden[p.hidden]++;
      if (p.hidden === 'tests' && hidden.testNames.length < 12) hidden.testNames.push(raw.trim());
      continue;
    }
    if (!p.name || p.name.length < 3) {
      hidden.ids++;
      continue;
    }
    bySource[p.source]++;
    const theme = themeFor(p);
    const k = `${theme}|${p.source === 'brand' ? 'b:' : ''}${keyOf(p.name)}`;
    let leaf = leaves.get(k);
    if (!leaf) {
      leaf = { name: p.name, theme, sources: new Set(), advertiser: p.advertiser, count: 0, countries: new Set(), years: new Set(), raw: [] };
      leaves.set(k, leaf);
    }
    leaf.count++;
    leaf.sources.add(p.source);
    for (const c of p.countries) leaf.countries.add(c);
    for (const y of p.years) if (y >= 2010 && y <= 2035) leaf.years.add(y);
    if (leaf.raw.length < MAX_RAW) leaf.raw.push(raw.trim());
  }

  const themes = THEMES.map((th) => {
    const segs = [...leaves.values()]
      .filter((l) => l.theme === th.id)
      .map((l) => ({
        name: l.name,
        // one source per bubble: brand > spotify > broker when copies disagree
        source: l.sources.has('brand') ? 'brand' : l.sources.has('spotify') ? 'spotify' : 'broker',
        ...(l.advertiser ? { advertiser: l.advertiser } : {}),
        count: l.count,
        countries: [...l.countries].sort(),
        years: [...l.years].sort(),
        raw: l.raw,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { ...th, count: segs.reduce((a, x) => a + x.count, 0), segments: segs };
  }).filter((th) => th.segments.length);

  const brands = new Map();
  for (const l of leaves.values()) if (l.advertiser) brands.set(l.advertiser, (brands.get(l.advertiser) ?? 0) + l.count);

  hidden.total = hidden.artists + hidden.targeting + hidden.excluded + hidden.ids + hidden.tests;
  return {
    total: list.length,
    shown: themes.reduce((a, t) => a + t.count, 0),
    bySource,
    themes,
    brands: [...brands].map(([name, count]) => ({ name, count, personal: THEMES.find((t) => t.id === [...leaves.values()].find((l) => l.advertiser === name)?.theme)?.personal ?? false })).sort((a, b) => b.count - a.count),
    hidden,
  };
}
