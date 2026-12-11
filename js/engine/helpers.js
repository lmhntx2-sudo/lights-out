// Small helpers shared by the engine and the event scripts.

export const val = (x, s, c) => (typeof x === 'function' ? x(s, c) : x);

// Scale an F1-sized cheque down to junior-formula money.
export function pay(s, f1Amount) {
  const k = { F1: 1, F2: 0.08, F3: 0.04, F4: 0.02 }[s.career?.series] ?? 0.02;
  return Math.round((f1Amount * k) / 1000) * 1000;
}

// The content version a career started with (see CONTENT_VERSION).
export const contentVersion = (s) => s.setup?.cv ?? 1;

// Legend difficulty: see LEGEND in constants.js.
export const isLegend = (s) => s?.setup?.diff === 'legend';

// The #88 Hong Kong Edition (CAR88 in constants.js) only counts in a Formula 1
// race of a career that started with it (setup.car88, version 5), and never in a
// daily season (setup.mode 'oneseason', see oneseason.js) or a daily challenge.
export const car88On = (s, series) => series === 'F1' && contentVersion(s) >= 5 && !!s.setup?.car88 && s.setup?.mode !== 'oneseason' && !s.daily;

// A Formula 1 win at the Hong Kong Grand Prix in this career (see finishRace).
export const car37On = (s, series) => series === 'F1' && contentVersion(s) >= 6 && !!s.setup?.car37 && s.setup?.mode !== 'oneseason' && !s.daily;
export const fujiWin = (s) => !!s?.career?.cups?.some((c) => c.s === 'F1' && c.t === 'fuji');
export const fujiClaimable = (s) => fujiWin(s) && contentVersion(s) >= 6 && s.setup?.mode !== 'oneseason' && !s.daily;

export const hkWin = (s) => !!s?.career?.cups?.some((c) => c.s === 'F1' && c.t === 'hongkong');

// A Hong Kong win that can claim a #88: the race is there from version 4, and
// daily seasons and challenges never claim.
export const claimable = (s) => hkWin(s) && contentVersion(s) >= 4 && s.setup?.mode !== 'oneseason' && !s.daily;

// The secret race at Kai Tak is open for good once the player has beaten the game:
// a world title in any career (the f1_champ achievement), or a finished career
// that reached Formula 1. ach: the achievements this browser has; lives: its
// finished careers (daily seasons are kept elsewhere). New careers then start
// with setup.kaitak (see kaiTakInvited in game.js).
export const kaiTakUnlocked = ({ ach, lives }) => ach.has('f1_champ') || lives.some((l) => !l.day && l.f1?.starts > 0);

export const firstName = (full) => String(full || '').split(' ')[0];

// Second-generation careers carry the parent's story in s.setup.legacy (see
// legacy.js). Ordinary careers have none, and nothing family-related ever runs for them.
export const legacyOf = (s) => s.setup?.legacy || null;

// Your first sponsor from the money talk at fourteen is the local shop where you
// grew up. Only the words depend on it: the deal, the 'kebab' flag and the
// kebab_king achievement are the same everywhere.
export const sponsorKind = (nat) => ({ HK: 'hk', MO: 'mo', TW: 'tw', JP: 'jp', KR: 'kr' })[nat] || 'doner';

export function pushFeed(s, entry) {
  entry.n = ++s.fn;
  entry.yr = s.year;
  s.feed.push(entry);
  if (s.feed.length > 260) s.feed.splice(0, s.feed.length - 260);
  return entry;
}

export const story = (s, text, extra = {}) => pushFeed(s, { k: 'story', text, ...extra });
