import { h, toast } from './dom.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { claimLimitedCar, fetchBoard } from '../api.js';
import { fujiClaimable } from '../engine/helpers.js';
import { openDialog } from './modals.js';
import { cutscenesOn, playCutscene } from './cutscene.js';
import { shareActions, svgImage } from './share.js';
import { siteUrl } from './day.js';
import { CAR37_TOTAL } from '../engine/constants.js';
import { car, carSvg } from './car.js';
import { serialText } from './hk88.js';

async function shareCar(serial) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 1350);
  gradient.addColorStop(0, '#121e3e');
  gradient.addColorStop(1, '#62465d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = '#51739b';
  ctx.beginPath();
  ctx.moveTo(112, 630);
  ctx.lineTo(480, 250);
  ctx.lineTo(584, 250);
  ctx.lineTo(970, 630);
  ctx.fill();
  ctx.fillStyle = '#edf5ff';
  ctx.beginPath();
  ctx.moveTo(383, 350);
  ctx.lineTo(480, 250);
  ctx.lineTo(584, 250);
  ctx.lineTo(690, 354);
  ctx.lineTo(563, 312);
  ctx.lineTo(504, 338);
  ctx.lineTo(481, 308);
  ctx.fill();
  const height = 630 - (serial / CAR37_TOTAL) * 380;
  ctx.fillRect(140, height, 800, 2);
  ctx.font = '28px sans-serif';
  ctx.fillText(`${serial.toLocaleString()} m`, 147, height - 10);
  ctx.drawImage(await svgImage(carSvg({ fuji: true, number: 37 })), 110, 655, 860, 352);
  ctx.textAlign = 'center';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(t('#37 Fuji Edition'), 540, 1100);
  ctx.font = '38px sans-serif';
  ctx.fillText(`${serialText(serial)} / 3,776`, 540, 1185);
  const url = canvas.toDataURL('image/png');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const title = t('#37 Fuji Edition');
  const actions = shareActions({ url, blob, name: `lights-out-fuji-${serial}.png`, title, text: `${title} · ${serialText(serial)} / 3,776 ${siteUrl()}`, copied: t('Copied. Paste it anywhere.') });
  openDialog(title, h('div', { class: 'share-preview' }, h('img', { src: url, alt: title }), h('div', { class: 'row' }, actions)));
}

function showCar(owned) {
  openDialog(t('#37 Fuji Edition'), h('div', { class: 'reveal88' },
    car({ fuji: true, number: 37 }),
    h('p', { class: 'serial88' }, `${serialText(owned.serial)} / 3,776`),
    h('p', null, t('Still Water')),
    h('button', { class: 'btn btn-go', type: 'button', onClick: () => shareCar(owned.serial).catch(err => toast(err.message)) }, t('Share')),
  ));
}

function claimButton(app, save) {
  const pending = store.pendingFujiClaim();
  const src = fujiClaimable(save) ? { setup: save.setup, log: save.log } :
    pending && { setup: pending.setup, log: pending.actions };
  if (!src || store.car37()) return null;
  const button = h('button', { class: 'btn btn-go claim88', type: 'button' }, t('Claim your #37'));
  button.addEventListener('click', async () => {
    button.disabled = true;
    const owner = store.owner();
    store.setPendingFujiClaim({ setup: src.setup, actions: src.log });
    let result;
    try {
      result = await claimLimitedCar(src, owner, 'car37');
      if (!result.soldOut && (!Number.isInteger(result.serial) || result.serial < 1 || result.serial > CAR37_TOTAL)) {
        throw new Error(t('The claim could not be read.'));
      }
    } catch (error) {
      toast(error.message);
      button.disabled = false;
      return;
    }
    store.setPendingFujiClaim(null);
    button.remove();
    if (result.soldOut) {
      toast(t('The summit has been reached.'));
      return;
    }
    const owned = { serial: result.serial, owner };
    store.setCar37(owned);
    if (cutscenesOn(app)) await playCutscene({
      scene: 'car37', title: t('#37 Fuji Edition'), sub: `${serialText(owned.serial)} / 3,776`, kicker: '37',
    }, { car37: true, number: 37 });
    if (!app.s && app.title) app.showTitle({ ...app.title.opts, form: { ...app.title.form, limitedCar: 'car37', number: 37 } });
    showCar(owned);
  });
  return button;
}

export function fujiRaceClaim(app, race) {
  if (race.series !== 'F1' || race.trackId !== 'fuji' || race.me?.pos !== 1 || race.me.dnf) return null;
  return claimButton(app, app.s);
}

export function fujiLine(app, save) {
  const owned = store.car37();
  const button = claimButton(app, save);
  const count = h('span', { class: 'c88-count', hidden: true });
  fetchBoard('car37').then((data) => {
    if (data?.board !== 'car37' || !Number.isInteger(data.issued)) return;
    if (data.left === 0) button?.remove();
    count.hidden = false;
    count.textContent = data.left === 0 ? t('The summit has been reached.') :
      t('{issued} of 3,776 m climbed', { issued: data.issued.toLocaleString() });
  }).catch(() => {});
  return h('div', { class: 'car88-line' },
    h('b', { class: 'c88-badge' }, '37'), h('span', { class: 'c88-name' }, t('#37 Fuji Edition')),
    owned ? h('button', { class: 'c88-mine', type: 'button', onClick: () => showCar(owned) }, serialText(owned.serial)) : button,
    count,
  );
}
