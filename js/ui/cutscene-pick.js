// Which 3D cutscene, if any, a button press has earned. Pure: it reads the career
// before and after the press and the feed entries the press added, and never
// touches the engine, so careers play and replay exactly the same with or
// without cutscenes. At most one scene per press: the biggest moment wins.
// Milestone scenes win over a decision scene on the same press.
import { nation } from '../data/nations.js';
import { TRACKS } from '../data/tracks.js';
import { ACH_BY_ID, achWords } from '../engine/achievements.js';
import { eventCopy } from '../engine/story.js';
import { t, trackName } from '../i18n.js';

// Places with a scene of their own. Everyone else gets a home crowd in their flag's colours.
export const PLACES = { HK: 'hk', JP: 'jp', KR: 'kr', TW: 'tw', MO: 'mo' };

export const SCENES = ['debut', 'win', 'title', 'proposal', 'baby', 'retire', 'hk', 'hkgp', 'kaitak', 'jp', 'kr', 'tw', 'mo', 'home', 'hk88', 'envelope', 'hkgpchoice'];

// The first short quotation in an event's own text: 'Kai Tak. Midnight.',
// 「啟德。午夜。」, 「啓徳。真夜中。」, "카이탁. 자정." Nothing is written here
// that the event did not already say.
export function quotedLine(text) {
  const m = String(text || '').match(/「[^」]{1,80}」|"[^"]{1,80}"|'[^']{1,80}'/);
  return m ? m[0] : '';
}

// Captions for the localhost preview (/#cutscene=envelope, /#cutscene=hkgpchoice).
// mod may carry 88 (the Hong Kong Edition) and wall / dive / behind.
export function previewCaption(scene, nat, mod = '') {
  const flag = String(mod || '');
  if (scene === 'envelope') {
    const copy = eventCopy('kaitak_invite', { again: false, nat });
    const line = quotedLine(copy?.text);
    if (!copy?.title || !line) return null;
    return { title: copy.title, sub: line, kicker: '🤫', line, before: true };
  }
  if (scene === 'hkgpchoice') {
    const copy = eventCopy('hk_gp', { nat });
    const branch = {
      picked: flag.includes('dive') || flag.includes('behind') ? 1 : 0,
      ok: !flag.includes('wall') && !flag.includes('behind'),
    };
    const ch = copy?.choices?.[branch.picked];
    const sub = branch.ok ? ch?.ok : ch?.ko;
    if (!ch?.label || !sub) return null;
    return { title: ch.label, sub, kicker: '🇭🇰', branch };
  }
  return null;
}

// What act() remembers from before a press.
export const snapshot = (s) => ({ firsts: { ...s.career.firsts }, flags: { ...s.flags } });

export function pickCutscene(s, before, fresh, resolved, moment = {}) {
  const nat = s.driver.nat;
  const n = nation(nat);
  const place = PLACES[nat] || 'home';
  const isNew = (k) => !!s.career.firsts[k] && !before.firsts[k];
  const flagNew = (k) => !!s.flags[k] && !before.flags[k];
  const mile = (icon) => fresh.find((e) => e.k === 'mile' && e.icon === icon);
  const race = fresh.filter((e) => e.k === 'race').pop();
  const at = race?.track || '';
  const scene = (name, title, sub, extra) => ({ scene: name, title, sub, ...extra });

  const champ = fresh.find((e) => e.k === 'season' && e.champion && e.series === 'F1');
  if (champ) return scene('title', `${t('World')} ${t('Champion')}`, String(champ.year), { kicker: '🏆', title2: [t('World'), t('Champion')] });

  if (isNew('f1natwin')) return scene(place, mile(n.flag)?.title, at, { kicker: n.flag });
  if (flagNew('macau_win') && isNew('macau')) return scene('mo', mile('🏮')?.title, at, { kicker: '🏮' });
  // The secret race: the runway the first time you go, and again when you first win there.
  if (isNew('kaitak')) return scene('kaitak', mile('🛬')?.title, trackName(TRACKS.kaitak), { kicker: '🤫' });
  if (isNew('kaitakwin')) return scene('kaitak', mile('🛬')?.title, at, { kicker: '🛬' });
  const homeWin = fresh.find((e) => e.k === 'ach' && e.id === 'home_win');
  if (homeWin) return scene(place, achWords(ACH_BY_ID.home_win, nat).name, at, { kicker: n.flag });
  if (isNew('f1win')) return scene('win', mile('🏁')?.title, at, { kicker: '🏁' });
  if (isNew('koreagp')) return scene('kr', mile(n.flag)?.title, trackName(TRACKS.korea), { kicker: n.flag });
  if (isNew('hkgp')) return scene('hkgp', mile('🇭🇰')?.title, trackName(TRACKS.hongkong), { kicker: '🇭🇰' });
  if (isNew('f1first')) return scene(place, mile(n.flag)?.title, at, { kicker: n.flag });
  if (isNew('f1start')) return scene('debut', mile('🏎️')?.title, at, { kicker: '🚦' });

  if (flagNew('married') && resolved) return scene('proposal', resolved.title, resolved.out, { kicker: '💍' });
  if (flagNew('parent') && resolved) return scene('baby', resolved.title, resolved.out, { kicker: '🍼' });

  const done = fresh.find((e) => e.k === 'retire');
  if (done) return scene('retire', done.name, done.tier, { kicker: '🏁' });

  // A decision scene, only when this press did not already earn a milestone.
  // moment is what act() saw: the pending id before the press, and after it.
  const decision = decisionScene(fresh, resolved, moment);
  if (decision) return decision;
  return null;
}

// Before the Kai Tak invitation can be answered, and after the Hong Kong
// Grand Prix call, once the result is known. Words come from the feed entry,
// which is already in the player's language.
function decisionScene(fresh, resolved, moment) {
  const scene = (name, title, sub, extra) => ({ scene: name, title, sub, ...extra });
  if (moment.nowPending === 'kaitak_invite' && moment.pendId !== 'kaitak_invite') {
    const card = [...fresh].reverse().find((e) => e.k === 'event' && e.picked == null);
    const line = quotedLine(card?.text);
    if (!card?.title || !line) return null;
    return scene('envelope', card.title, line, { kicker: '🤫', before: true, line });
  }
  // After the choice: the harbour roar, or the wall at the Convention Centre,
  // or the move on the waterfront straight. One scene, the option they took.
  if (moment.pendId === 'hk_gp' && resolved?.picked != null && resolved.out) {
    const label = resolved.choices?.[resolved.picked]?.label;
    if (!label) return null;
    return scene('hkgpchoice', label, resolved.out, {
      kicker: '🇭🇰',
      branch: { picked: resolved.picked, ok: !!resolved.ok },
    });
  }
  return null;
}
