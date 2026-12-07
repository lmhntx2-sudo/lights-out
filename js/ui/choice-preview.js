// Localhost only: /#choice=kaitak_invite or /#choice=hk_gp drives a career to
// that decision and presses the real button, so the cutscene goes through act().
// :88 gives the player the #88. The language is whatever the page already set.
import { newGame, prompt, advance, choose, pickOffer, autoPick } from '../engine/game.js';
import { mountGame } from './game.js';

function bestOffer(s, offers) {
  const ok = offers.map((o, i) => ({ o, i })).filter(({ o }) => (o.kind === 'seat' || o.kind === 'stay' || o.kind === 'reserve') && !(o.cost && o.cost > s.driver.money));
  const rank = (o) => (o.series === 'F1' ? 100 : 0) + ({ F2: 30, F3: 20, F4: 10 }[o.series] || 0) + (o.kind === 'reserve' ? -50 : 0) + (o.tier || 0) * 2;
  ok.sort((a, b) => rank(b.o) - rank(a.o));
  return !ok.length || s.driver.age >= 37 ? offers.length - 1 : ok[0].i;
}

// Stop on the press that should play the scene: the season review that reveals
// the envelope, or the Hong Kong choice itself (the scene plays when it is taken).
function drive(seed, target, car88) {
  const s = newGame({
    seed, first: 'Test', last: 'Driver', nat: 'HK', style: 'fighter', bg: 'royalty',
    helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: car88 ? 88 : 44, kaitak: true,
    ...(car88 ? { car88: { serial: 88, owner: 'previewpreviewpreview' } } : {}),
  });
  for (let k = 0; k < 30000 && s.stage !== 'retired'; k++) {
    const p = prompt(s);
    if (p.type === 'choice') {
      if (target === 'hk_gp' && s.pending?.id === 'hk_gp') return s;
      choose(s, autoPick(s));
      continue;
    }
    if (p.type === 'offers') {
      pickOffer(s, bestOffer(s, p.offers));
      continue;
    }
    if (target === 'kaitak_invite' && s.stage === 'seasonEnd') {
      const snap = JSON.parse(JSON.stringify(s));
      advance(s);
      if (s.pending?.id === 'kaitak_invite') return snap;
      continue;
    }
    advance(s);
  }
  return null;
}

export function previewChoice(app, spec) {
  const [id, mod] = String(spec || '').split(':');
  const target = id === 'hk_gp' ? 'hk_gp' : 'kaitak_invite';
  const car88 = mod === '88';
  app.settings = { ...app.settings, cuts: true, anim: 'full' };
  let s = null;
  for (let i = 0; i < 24 && !s; i++) s = drive(`choice-${target}-${i}`, target, car88);
  if (!s) {
    document.body.append('No career reached that decision.');
    return;
  }
  app.s = s;
  mountGame(app);
  // The dock ignores a tap in its first moment. This press is the preview, not a double tap.
  app.view.dockAt = 0;
  requestAnimationFrame(() => {
    const btn = target === 'hk_gp' ? document.querySelector('.dock .choice') : document.querySelector('.dock .btn-go');
    btn?.click();
  });
}
