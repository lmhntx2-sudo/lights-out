// localStorage wrapper. Every read and write is guarded: private windows and
// blocked storage must never break the game, they just stop remembering.
import { GAME } from './config.js';
import { detectLang } from './i18n.js';
import { CAR88_TOTAL, CAR37_TOTAL } from './engine/constants.js';
import { claimable, fujiClaimable } from './engine/helpers.js';

const P = GAME.storagePrefix;

function get(k, fallback) {
  try {
    const v = localStorage.getItem(P + k);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function set(k, v) {
  try {
    localStorage.setItem(P + k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

function del(k) {
  try {
    localStorage.removeItem(P + k);
  } catch {
    // ignore
  }
}

const browserLang = () => {
  try {
    return detectLang(navigator.language, navigator.languages || []);
  } catch {
    return { lang: 'en', variant: 'hk' };
  }
};

// A random id for this browser's #88 claim: 24 letters and digits.
// A #88 as a backup file may carry it: a serial from 1 to 1,000 and an owner id.
const OWNER = /^[a-z0-9]{16,40}$/;
const isLimitedCar = (v, total = CAR88_TOTAL) => !!v && Number.isInteger(v.serial) && v.serial >= 1 && v.serial <= total && typeof v.owner === 'string' && OWNER.test(v.owner);

function randomId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(24);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

const reducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export const store = {
  loadGame: () => get('save', null),
  saveGame: (s) => set('save', s),
  clearGame: () => del('save'),

  lives: () => get('lives', []),
  addLife(sum) {
    const lives = get('lives', []);
    lives.unshift(sum);
    set('lives', lives.slice(0, 60));
  },

  ach: () => new Set(get('ach', [])),
  addAch(ids) {
    const all = new Set(get('ach', []));
    const fresh = ids.filter((id) => !all.has(id));
    if (fresh.length) {
      fresh.forEach((id) => all.add(id));
      set('ach', [...all]);
    }
    return fresh;
  },

  // lang is 'en', 'zh', 'ja' or 'ko'. Until the player picks one, it follows the browser.
  settings: () => ({ anim: reducedMotion() ? 'off' : 'full', lang: browserLang().lang, ...get('settings', {}) }),
  langVariant: () => browserLang().variant,
  saveSettings: (v) => set('settings', v),

  // The #88 Hong Kong Edition. owner(): the id this browser claims with, made once.
  // car88(): { serial, owner } after a claim. pendingClaim(): { setup, actions } of a
  // Hong Kong win whose claim has not reached the server yet.
  owner() {
    const id = get('owner', null);
    if (typeof id === 'string' && OWNER.test(id)) return id;
    const fresh = randomId();
    set('owner', fresh);
    return fresh;
  },
  car88: () => get('car88', null),
  setCar88: (v) => { set('car88', v); set('lastLimitedCar', 'car88'); },
  car37: () => get('car37', null),
  setCar37: (v) => { set('car37', v); set('lastLimitedCar', 'car37'); },
  lastLimitedCar: () => get('lastLimitedCar', get('car88', null) ? 'car88' : get('car37', null) ? 'car37' : ''),
  pendingFujiClaim: () => get('claim37', null),
  setPendingFujiClaim: (v) => (v ? set('claim37', v) : del('claim37')),
  pendingClaim: () => get('claim88', null),
  setPendingClaim: (v) => (v ? set('claim88', v) : del('claim88')),
  // A Hong Kong win nobody has claimed in this browser, kept as a claim to finish
  // later when its career is about to be replaced (a new career, a kid's, a backup).
  keepClaim(save) {
    let kept = false;
    for (const [edition, pending, eligible] of [['car88', 'claim88', claimable], ['car37', 'claim37', fujiClaimable]]) {
      if (save && !get(edition, null) && !get(pending, null) && eligible(save)) {
        kept = set(pending, { setup: save.setup, actions: save.log }) || kept;
      }
    }
    return kept;
  },
  // All 1,000 are gone (the counter or a claim said so). Numbers never come back.
  car88SoldOut: () => get('car88Out', false) === true,
  setCar88SoldOut: (v) => (v ? set('car88Out', true) : del('car88Out')),

  supporter: () => get('supporter', false),
  setSupporter: (v) => set('supporter', v),

  lastNudge: () => get('nudgeAt', 0),
  setNudge: () => set('nudgeAt', Date.now()),

  // Custom grid: { teamId: { name, short } }, applied to careers started from now on.
  grid: () => get('grid', {}),
  setGrid: (g) => (g && Object.keys(g).length ? set('grid', g) : del('grid')),

  // The daily season has its own save, so it never replaces a career in progress.
  loadDay: () => get('day', null),
  saveDay: (s) => set('day', s),
  // Finished daily seasons by date: { pos, pts, wins, met }.
  days: () => get('days', {}),
  markDay(day) {
    const all = get('days', {});
    all[day.date] = { pos: day.pos, pts: day.pts, wins: day.wins, met: !!day.met };
    const keep = Object.keys(all).sort().slice(-400);
    set('days', Object.fromEntries(keep.map((k) => [k, all[k]])));
  },
  // Days in a row with a finished daily season. Today counts once it is done;
  // until then the run up to yesterday still stands.
  streak(today) {
    const all = get('days', {});
    const back = (key) => new Date(Date.parse(`${key}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
    let key = all[today] ? today : back(today);
    let n = 0;
    while (all[key]) {
      n++;
      key = back(key);
    }
    return n;
  },
  // The name, number and helmet used in the last daily season, to start the next one with.
  dayDriver: () => get('dayDriver', null),
  setDayDriver: (v) => set('dayDriver', v),

  dailyDone: () => get('daily', {}),
  markDaily(date) {
    const d = get('daily', {});
    d[date] = true;
    set('daily', d);
  },

  // Global leaderboard: the last display name used, and this browser's entries.
  boardName: () => get('boardName', ''),
  setBoardName: (v) => set('boardName', v),
  boardMine: () => new Set(get('boardMine', [])),
  addBoardMine(id) {
    const ids = get('boardMine', []).filter((x) => x !== id);
    ids.unshift(id);
    set('boardMine', ids.slice(0, 200));
  },

  // Random id for the anonymous play counter (see stats.js). Not in backups.
  statsId: () => get('statsId', ''),
  setStatsId: (v) => set('statsId', v),

  exportAll: () => ({
    app: 'lights-out',
    v: 1,
    at: new Date().toISOString(),
    save: get('save', null),
    lives: get('lives', []),
    ach: get('ach', []),
    settings: get('settings', {}),
    supporter: get('supporter', false),
    grid: get('grid', {}),
    daily: get('daily', {}),
    days: get('days', {}),
    dayDriver: get('dayDriver', null),
    car88: get('car88', null),
    car37: get('car37', null),
    lastLimitedCar: get('lastLimitedCar', null),
  }),
  importAll(data) {
    if (!data || data.app !== 'lights-out') throw new Error('This file is not a Lights Out backup.');
    if (data.save) {
      store.keepClaim(get('save', null));
      set('save', data.save);
    }
    if (Array.isArray(data.lives)) set('lives', data.lives);
    if (Array.isArray(data.ach)) set('ach', [...new Set([...get('ach', []), ...data.ach])]);
    if (data.settings) set('settings', data.settings);
    if (data.supporter) set('supporter', true);
    if (data.grid && typeof data.grid === 'object' && Object.keys(data.grid).length) set('grid', data.grid);
    if (data.daily) set('daily', { ...get('daily', {}), ...data.daily });
    if (data.days && typeof data.days === 'object') set('days', { ...get('days', {}), ...data.days });
    if (data.dayDriver) set('dayDriver', data.dayDriver);
    // The #88 moves with the backup to a browser that has none of its own.
    if (isLimitedCar(data.car37, CAR37_TOTAL) && !get('car37', null)) {
      set('car37', { serial: data.car37.serial, owner: data.car37.owner });
    }
    if (isLimitedCar(data.car88) && !get('car88', null)) set('car88', { serial: data.car88.serial, owner: data.car88.owner });
    if (['car88', 'car37'].includes(data.lastLimitedCar) && get(data.lastLimitedCar, null) && !get('lastLimitedCar', null)) set('lastLimitedCar', data.lastLimitedCar);
  },
};
