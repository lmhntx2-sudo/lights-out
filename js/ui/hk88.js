// The #88 Hong Kong Edition in the interface: the line on the title screen (how
// many of the 1,000 cars are left, your own number, or a claim button), the claim
// button on the race card of a Hong Kong win, the claim itself, and the picture
// to share it with.
//
// A claim sends the career so far to the leaderboard function, which replays it
// and hands out the next number. If that fails (offline, server down), the claim
// is kept and offered again on the title screen, so a win is never lost.
import { h, toast } from './dom.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { fetchCar88, claimCar88 } from '../api.js';
import { claimable } from '../engine/helpers.js';
import { CAR88_TOTAL } from '../engine/constants.js';
import { openDialog } from './modals.js';
import { playCutscene, cutscenesOn, sceneStill } from './cutscene.js';
import { carSvg } from './car.js';
import { svgImage, setFont, fit, cjk, shareActions } from './share.js';
import { siteUrl } from './day.js';

const TOTAL = CAR88_TOTAL.toLocaleString('en-US');
export const serialText = (n) => `#${String(n).padStart(4, '0')}`;
const soldOutText = () => t('All {total} #88 cars have been claimed.', { total: TOTAL });

// Something to claim with: the saved career, if it has an unclaimed Hong Kong win,
// or a claim that could not reach the server before.
function claimSource(save) {
  if (store.car88()) return null;
  if (save && claimable(save)) return { setup: save.setup, log: save.log };
  const p = store.pendingClaim();
  return p ? { setup: p.setup, log: p.actions } : null;
}

// What a win offers: { kind: 'claim', src }, 'soldout' once all 1,000 are gone, or 'none'.
export function claimOffer(save) {
  const src = claimSource(save);
  if (!src) return { kind: 'none' };
  return store.car88SoldOut() ? { kind: 'soldout' } : { kind: 'claim', src };
}

// The title screen line. The count comes from the server and stays hidden if it doesn't answer.
export function car88Line(app, save) {
  const mine = store.car88();
  const offer = claimOffer(save);
  const count = h('span', { class: 'c88-count', hidden: offer.kind !== 'soldout' }, offer.kind === 'soldout' ? soldOutText() : '');
  const btn = offer.kind === 'claim' ? claimButton(app, offer.src) : null;
  const el = h(
    'div',
    { class: 'car88-line' },
    h('b', { class: 'c88-badge' }, '88'),
    h('span', { class: 'c88-name' }, t('#88 Hong Kong Edition')),
    mine ? h('button', { class: 'c88-mine', type: 'button', title: t('Share your #88'), onClick: (e) => openCar88Share(mine.serial, e.currentTarget) }, t('Your #88: {serial}', { serial: serialText(mine.serial) })) : null,
    count,
    btn,
  );
  fetchCar88()
    .then((c) => {
      // An answer without a count (an old server, a wrong cache) says nothing.
      if (!Number.isInteger(c?.left)) return;
      if (c.left <= 0) {
        store.setCar88SoldOut(true);
        btn?.remove();
      }
      count.textContent = c.left > 0 ? t('{total} only · {left} left', { total: TOTAL, left: c.left.toLocaleString('en-US') }) : soldOutText();
      count.hidden = false;
    })
    .catch(() => {});
  return el;
}

// "Claim your #88": shown while there is a win to claim and this browser has no car yet.
export function claimButton(app, src) {
  const btn = h('button', { class: 'btn btn-go claim88', type: 'button' }, t('Claim your #88'));
  btn.addEventListener('click', () => runClaim(app, src, btn));
  return btn;
}

// The race card of a Formula 1 win at the Hong Kong Grand Prix.
export function raceClaim(app, e) {
  const me = e.me;
  if (e.trackId !== 'hongkong' || e.series !== 'F1' || !me || me.dnf || me.pos !== 1) return null;
  const offer = claimOffer(app.s);
  if (offer.kind === 'none') return null;
  if (offer.kind === 'soldout') return h('div', { class: 'claim88-card' }, h('p', null, soldOutText()));
  return h('div', { class: 'claim88-card' }, h('p', null, t('You won the Hong Kong Grand Prix. One of the {total} numbered #88 cars is yours to claim.', { total: TOTAL })), claimButton(app, offer.src));
}

// After a claim (or a sold-out answer) the button goes, and on a race card its note with it.
const gone = (btn) => (btn.closest('.claim88-card') || btn).remove();

export async function runClaim(app, src, btn) {
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = t('Claiming…');
  const owner = store.owner();
  store.setPendingClaim({ setup: src.setup, actions: src.log });
  try {
    const res = await claimCar88(src, owner);
    store.setPendingClaim(null);
    if (res.soldOut) {
      store.setCar88SoldOut(true);
      gone(btn);
      toast(soldOutText());
      return;
    }
    store.setCar88({ serial: res.serial, owner });
    gone(btn);
    // On the title screen, draw it again: your number, the new count, race number 88.
    const onTitle = !app.s && app.title;
    const after = onTitle ? () => app.showTitle({ ...app.title.opts, form: { ...app.title.form, limitedCar: 'car88', number: 88 } }) : null;
    // The 3D reveal first, when cutscenes are on; then the number and what it does.
    if (cutscenesOn(app)) await playCutscene({ scene: 'hk88', title: t('The #88 is yours'), sub: `${serialText(res.serial)} / ${TOTAL}`, kicker: '88' }, {});
    reveal(app, res.serial, after);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = label;
    toast(err.message);
  }
}

// The moment: your number, what the car does, and a picture to share.
export function reveal(app, serial, onClose = null) {
  const share = h('button', { class: 'btn btn-go', type: 'button', onClick: () => openCar88Share(serial, share) }, t('Share your #88'));
  openDialog(
    t('The #88 is yours'),
    h(
      'div',
      { class: 'reveal88' },
      h('p', { class: 'serial88' }, serialText(serial)),
      h('p', null, t('Car {serial} of {total}. Every career you start from now on runs the #88 Hong Kong Edition: a little quicker in Formula 1, and much quicker and safer in the rain (Signal 8 mode). Not in the daily season.', { serial: serialText(serial), total: TOTAL })),
      h('div', { class: 'row' }, share),
    ),
    { onClose },
  );
}

// ------------------------------------------------------------------ the share picture

export const car88ShareText = (serial, url) => t('I got the #88 Hong Kong Edition, car {serial} of only {total}. Win the Hong Kong Grand Prix in Lights Out to get yours: {url}', { serial: serialText(serial), total: TOTAL, url });

const W = 1080;
const H = 1350;
const GOLD = '#e4b64e';
const RED = '#e10600';
const BG = '#120a0d';

// A 1080x1350 picture: the car in the wet pit lane (or from above, without WebGL),
// the edition, and the serial number.
export async function renderCar88Card(serial) {
  try {
    await Promise.all([document.fonts.load('italic 900 80px Saira'), document.fonts.load('700 60px "Titillium Web"'), document.fonts.load(`600 30px "Titillium Web", ${cjk()}`)]);
  } catch {
    // fall back to whatever fonts are available
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = BG;
  g.fillRect(0, 0, W, H);

  const still = await sceneStill('hk88', {}, 3.4, W, 800);
  if (still) g.drawImage(still, 0, 150);
  else {
    const glow = g.createRadialGradient(W / 2, 540, 40, W / 2, 540, 620);
    glow.addColorStop(0, 'rgba(168,16,28,0.45)');
    glow.addColorStop(1, 'rgba(18,10,13,0)');
    g.fillStyle = glow;
    g.fillRect(0, 150, W, 800);
    const car = await svgImage(carSvg({ number: 88, helmet: '#f2f2f2', hk88: true }));
    if (car) g.drawImage(car, 90, 360, 900, 368);
  }
  // The picture fades into the page above and below, so the brand stands on plain ground.
  const fade = g.createLinearGradient(0, 790, 0, 950);
  fade.addColorStop(0, 'rgba(18,10,13,0)');
  fade.addColorStop(1, BG);
  g.fillStyle = fade;
  g.fillRect(0, 790, W, 170);
  const top = g.createLinearGradient(0, 150, 0, 270);
  top.addColorStop(0, BG);
  top.addColorStop(1, 'rgba(18,10,13,0)');
  g.fillStyle = top;
  g.fillRect(0, 150, W, 120);
  for (let x = 0; x < W; x += 60) {
    g.fillStyle = (x / 60) % 2 ? GOLD : RED;
    g.fillRect(x, 0, 60, 18);
  }
  g.fillStyle = '#ffffff';
  setFont(g, `italic 900 46px Saira, ${cjk()}`, 'expanded');
  g.fillText('LIGHTS OUT', 64, 92);
  setFont(g, `600 26px "Titillium Web", ${cjk()}`);
  g.fillStyle = '#e9d8b0';
  g.fillText(t('Racing career simulator'), 66, 128);

  // The edition, the number, and how to get one.
  const edition = t('#88 Hong Kong Edition').toUpperCase();
  g.fillStyle = GOLD;
  fit(g, edition, 64, W - 128, (s) => `italic 900 ${s}px Saira, ${cjk()}`);
  g.fillText(edition, 64, 1000);
  g.fillStyle = '#ffffff';
  setFont(g, 'italic 900 190px Saira', 'expanded');
  const num = serialText(serial);
  g.fillText(num, 56, 1178);
  const nw = g.measureText(num).width;
  setFont(g, 'italic 900 60px Saira', 'expanded');
  g.fillStyle = '#e9d8b0';
  g.fillText(`/ ${TOTAL}`, 56 + nw + 22, 1178);

  g.fillStyle = '#0b0b10';
  g.fillRect(0, H - 130, W, 130);
  for (let x = 0; x < W; x += 60) {
    g.fillStyle = (x / 60) % 2 ? GOLD : RED;
    g.fillRect(x, H - 130, 60, 8);
  }
  const how = t('Win the Hong Kong Grand Prix to claim one.');
  g.fillStyle = '#ffffff';
  fit(g, how, 34, W - 128, (s) => `700 ${s}px "Titillium Web", ${cjk()}`);
  g.fillText(how, 64, H - 70);
  g.fillStyle = '#9a8f99';
  setFont(g, `600 26px "Titillium Web", ${cjk()}`);
  g.fillText(t('Play free at {host}', { host: location.host }), 64, H - 30);
  return c;
}

// Draw the picture (a 3D frame takes a moment) and show it with the share buttons.
export async function openCar88Share(serial, btn = null) {
  if (btn) btn.disabled = true;
  try {
    const canvas = await renderCar88Card(serial);
    const url = canvas.toDataURL('image/png');
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const name = `lights-out-88-${String(serial).padStart(4, '0')}.png`;
    const actions = shareActions({ url, blob, name, title: t('#88 Hong Kong Edition'), text: car88ShareText(serial, siteUrl()), copied: t('Copied. Paste it anywhere.') });
    openDialog(t('Share your #88'), h('div', { class: 'share-preview' }, h('img', { src: url, alt: t('#88 Hong Kong Edition {serial}', { serial: serialText(serial) }) }), h('div', { class: 'row' }, actions)));
  } finally {
    if (btn) btn.disabled = false;
  }
}
