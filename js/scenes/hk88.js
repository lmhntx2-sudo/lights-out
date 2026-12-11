import { GLYPHS as FUJI_GLYPHS } from '../data/fuji-glyphs.js';
import { fujiLivery } from './fuji-livery.js';
// The #88 Hong Kong Edition: the limited car for the first 1,000 Hong Kong Grand
// Prix winners, in the livery of the picture the player chose (candy red and gold,
// a bauhinia of our own, 香港 in brush strokes, the skyline in gold line art, 88).
// Also the reveal scene played when a player claims one, and playerCar(ctx), which
// every cutscene uses for the player's car.
// Car axes: +x forward (nose), +y up, +z the car's right side. Wheels stand on y = 0. About 6.2 m long.
import * as THREE from '../vendor/three.module.min.js';
import { GLYPHS } from '../data/hk88-glyphs.js';
import { makeCar, sky, lights, makeSkyline, makeHills, makeWater, mirror, neonSign, cameraPath, halo, dot, canvasTexture } from './kit.js';

export const X0 = -3.0;
export const X1 = 3.25;
export const L = X1 - X0;
export const YH = 1.15; // side livery covers y 0..YH
export const ZT = 0.9; // top livery covers z -ZT..ZT

const SW = 2048; // side canvas: the right side (+z) in the top half, the left side in the bottom half
const SH = 752;
const TW = 2048; // top canvas
const TH = 590;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// A smooth curve through [x, value] keys (cubic Hermite, Catmull-Rom tangents).
export function curve(keys) {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  return (x) => {
    if (x <= k[0][0]) return k[0][1];
    if (x >= k[k.length - 1][0]) return k[k.length - 1][1];
    let i = 0;
    while (k[i + 1][0] < x) i++;
    const p0 = k[Math.max(i - 1, 0)];
    const p1 = k[i];
    const p2 = k[i + 1];
    const p3 = k[Math.min(i + 2, k.length - 1)];
    const h = p2[0] - p1[0];
    const t = (x - p1[0]) / h;
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * h;
    const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ shape of the car

// Nose, monocoque and engine cover: a section per x, half width a, from yb to yt, roundness n.
export const BODY = {
  x0: -2.25,
  x1: 3.08,
  a: curve([[-2.25, 0.07], [-1.9, 0.1], [-1.5, 0.15], [-1.0, 0.22], [-0.6, 0.27], [-0.3, 0.33], [0.0, 0.35], [0.5, 0.33], [0.9, 0.3], [1.4, 0.24], [2.0, 0.17], [2.6, 0.11], [2.95, 0.06], [3.08, 0.012]]),
  yb: curve([[-2.25, 0.3], [-1.9, 0.22], [-1.5, 0.17], [-1.0, 0.14], [-0.5, 0.11], [0.0, 0.1], [0.9, 0.1], [1.4, 0.11], [2.0, 0.12], [2.6, 0.13], [2.95, 0.14], [3.08, 0.17]]),
  yt: curve([[-2.25, 0.64], [-1.9, 0.74], [-1.5, 0.8], [-1.0, 0.86], [-0.65, 0.9], [-0.45, 0.85], [-0.3, 0.74], [-0.15, 0.675], [0.0, 0.665], [0.5, 0.645], [0.9, 0.6], [1.4, 0.53], [2.0, 0.43], [2.6, 0.33], [2.95, 0.26], [3.08, 0.2]]),
  n: curve([[-2.25, 2.2], [-1.0, 2.5], [0, 3.4], [1.0, 3.0], [2.0, 2.5], [3.08, 2.2]]),
  split: (55 * Math.PI) / 180,
};

// Sidepods, centred at zc on each side, with an undercut beneath.
export const POD = {
  x0: -1.62,
  x1: 0.62,
  zc: curve([[-1.62, 0.2], [-1.45, 0.26], [-1.0, 0.36], [-0.5, 0.44], [0.0, 0.49], [0.4, 0.5], [0.62, 0.5]]),
  a: curve([[-1.62, 0.05], [-1.45, 0.12], [-1.0, 0.2], [-0.5, 0.25], [0.0, 0.275], [0.4, 0.265], [0.62, 0.24]]),
  yb: curve([[-1.62, 0.14], [-1.0, 0.12], [-0.5, 0.14], [0.0, 0.2], [0.4, 0.28], [0.62, 0.36]]),
  yt: curve([[-1.62, 0.34], [-1.45, 0.43], [-1.0, 0.5], [-0.5, 0.555], [0.0, 0.59], [0.4, 0.6], [0.62, 0.59]]),
  n: () => 5,
  split: (62 * Math.PI) / 180,
};

// The intake above the driver's head.
const AIRBOX = {
  x0: -0.8,
  x1: -0.17,
  a: curve([[-0.8, 0.05], [-0.62, 0.1], [-0.4, 0.13], [-0.17, 0.135]]),
  yc: curve([[-0.8, 0.9], [-0.5, 0.93], [-0.17, 0.935]]),
  r: curve([[-0.8, 0.05], [-0.62, 0.1], [-0.4, 0.12], [-0.17, 0.125]]),
};

// Stripe along the sidepod shoulder, ending in the gold nose.
const stripeY = (x) => (x > 0.62 ? lerp(POD.yt(0.62) - 0.05, 0.585, clamp((x - 0.62) / 0.1)) : POD.yt(x) - 0.05);
// Top edge of the gold on the nose and chassis sides.
const goldTop = curve([[0.64, 0.6], [1.0, 0.565], [1.5, 0.475], [2.0, 0.37], [2.4, 0.28], [2.65, 0.2], [2.8, 0.13]]);
// Lower edge of the gold wedge on top of the engine cover.
const wedgeLow = (x) => lerp(0.9, 0.6, clamp((-0.78 - x) / (2.25 - 0.78)));

// ------------------------------------------------------------------ livery

const PAINT = {
  color: {
    red: '#a8101c', rear: '#7c0b19', mid: '#b8131f', cockpit: '#a80f1f', nose: '#741032', tip: '#c0141f',
    gold: '#e4b64e', goldLight: '#ffe293', goldDark: '#b3862f', white: '#f4f0e7', ink: '#1a0508', topNose: '#651135',
  },
};
// The same artwork painted as material values: green = roughness, blue = metalness.
const MRV = { red: [0.3, 0.5], gold: [0.28, 0.7], white: [0.36, 0.0], ink: [0.5, 0.2] };
const mr = (k) => `rgb(0,${Math.round(MRV[k][0] * 255)},${Math.round(MRV[k][1] * 255)})`;

function fillStyle(g, mode, key, grad) {
  if (mode === 'mr') return mr(key);
  return grad ? grad(g) : PAINT.color[key];
}

// Five white petals, our own drawing of the bauhinia (not the official emblem: no stars).
function bauhinia(g, cx, cy, r, mode) {
  for (let k = 0; k < 5; k++) {
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.25 + (k * 2 * Math.PI) / 5);
    // A curved blade: the leading edge bulges out to a hooked tip, the trailing edge is hollow,
    // so the five petals turn like a pinwheel.
    g.beginPath();
    g.moveTo(0.05 * r, -0.05 * r);
    g.bezierCurveTo(0.58 * r, -0.16 * r, 0.82 * r, -0.62 * r, 0.44 * r, -1.0 * r);
    g.bezierCurveTo(0.34 * r, -0.9 * r, 0.24 * r, -0.9 * r, 0.1 * r, -0.88 * r);
    g.bezierCurveTo(-0.16 * r, -0.74 * r, -0.16 * r, -0.3 * r, 0.05 * r, -0.05 * r);
    g.fillStyle = mode === 'mr' ? mr('white') : PAINT.color.white;
    g.fill();
    // The curling vein and a dot, in the car's red.
    g.beginPath();
    g.moveTo(0.1 * r, -0.2 * r);
    g.bezierCurveTo(0.34 * r, -0.4 * r, 0.3 * r, -0.66 * r, 0.12 * r, -0.7 * r);
    g.strokeStyle = mode === 'mr' ? mr('red') : '#b0141e';
    g.lineWidth = 0.032 * r;
    g.lineCap = 'round';
    g.stroke();
    g.beginPath();
    g.arc(0.11 * r, -0.7 * r, 0.045 * r, 0, Math.PI * 2);
    g.fillStyle = mode === 'mr' ? mr('red') : '#b0141e';
    g.fill();
    g.restore();
  }
  // A white heart where the petals meet.
  g.beginPath();
  g.arc(cx, cy, 0.09 * r, 0, Math.PI * 2);
  g.fillStyle = mode === 'mr' ? mr('white') : PAINT.color.white;
  g.fill();
}

// The Hong Kong skyline as thin gold line art, standing on baseline y0 from x0 (car metres via P), k times life size.
function skylineArt(g, P0, mode, x0, y0, s, k = 1.3) {
  const P = (x, y) => P0(x0 + (x - x0) * k, y0 + (y - y0) * k);
  const lw = Math.max(2.2, 0.005 * s);
  g.save();
  g.strokeStyle = mode === 'mr' ? mr('gold') : PAINT.color.goldLight;
  g.lineWidth = lw;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (mode !== 'mr') {
    g.shadowColor = 'rgba(255,214,120,0.55)';
    g.shadowBlur = lw * 1.5;
  }
  const line = (pts) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [px, py] = P(x0 + x, y0 + y);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.stroke();
  };
  const box = (x, w, h, floors = 0) => {
    line([[x, 0], [x, h], [x + w, h], [x + w, 0]]);
    for (let f = 1; f <= floors; f++) line([[x, (h * f) / (floors + 1)], [x + w, (h * f) / (floors + 1)]]);
  };
  // Low blocks along the waterfront.
  box(0.0, 0.07, 0.05, 1);
  box(0.07, 0.05, 0.08, 2);
  box(0.12, 0.06, 0.06, 1);
  // A slim tower with a crown (like The Center), stepped.
  line([[0.19, 0], [0.19, 0.12], [0.2, 0.135], [0.22, 0.14], [0.24, 0.135], [0.25, 0.12], [0.25, 0]]);
  line([[0.205, 0.14], [0.205, 0.155]]);
  box(0.26, 0.05, 0.09, 3);
  // A bank tower made of triangles with crossed braces, two masts on top.
  {
    const bx = 0.33;
    const bw = 0.08;
    line([[bx, 0], [bx, 0.11], [bx + bw * 0.25, 0.15], [bx + bw * 0.55, 0.19], [bx + bw * 0.55, 0.11], [bx + bw, 0.07], [bx + bw, 0]]);
    line([[bx, 0], [bx + bw, 0.07]]);
    line([[bx + bw, 0], [bx, 0.07]]);
    line([[bx, 0.07], [bx + bw * 0.55, 0.11]]);
    line([[bx, 0.11], [bx + bw * 0.55, 0.15]]);
    line([[bx + bw * 0.25, 0.15], [bx + bw * 0.25, 0.205]]);
    line([[bx + bw * 0.5, 0.19], [bx + bw * 0.5, 0.225]]);
  }
  box(0.42, 0.05, 0.1, 4);
  // The tallest tower, tapered, with a crown of fins (like Two IFC).
  {
    const ix = 0.49;
    line([[ix, 0], [ix + 0.005, 0.17], [ix + 0.015, 0.18], [ix + 0.015, 0.195], [ix + 0.025, 0.205], [ix + 0.035, 0.195], [ix + 0.035, 0.18], [ix + 0.045, 0.17], [ix + 0.05, 0]]);
    for (const fx of [0.012, 0.025, 0.038]) line([[ix + fx, 0.17], [ix + fx, 0.215]]);
    line([[ix + 0.025, 0.205], [ix + 0.025, 0.23]]);
  }
  box(0.55, 0.06, 0.12, 4);
  // A tower with a pyramid top and a mast (like Central Plaza).
  line([[0.62, 0], [0.62, 0.15], [0.645, 0.18], [0.67, 0.15], [0.67, 0]]);
  line([[0.645, 0.18], [0.645, 0.21]]);
  box(0.68, 0.045, 0.08, 2);
  box(0.73, 0.06, 0.11, 3);
  box(0.8, 0.05, 0.07, 2);
  line([[0.85, 0], [0.85, 0.09], [0.875, 0.1], [0.9, 0.09], [0.9, 0]]);
  box(0.91, 0.07, 0.05, 1);
  box(0.98, 0.05, 0.08, 2);
  box(1.03, 0.08, 0.04, 1);
  // Harbour line underneath.
  line([[-0.02, -0.01], [1.15, -0.01]]);
  g.restore();
}

// One brush character from GLYPHS (a 1000-unit square), centred on cx, cy.
function glyph(g, ch, cx, cy, size) {
  g.save();
  g.translate(cx, cy);
  g.scale(size / 1000, size / 1000);
  g.translate(-500, -470);
  g.fill(new Path2D(GLYPHS[ch]));
  g.restore();
}

// "88" in a heavy rounded face.
function number88(g, px, py, size, rot, mode, flip = [1, 1]) {
  g.save();
  g.translate(px, py);
  g.rotate(rot);
  g.scale(flip[0], flip[1]);
  g.font = `900 ${size}px Saira, "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = mode === 'mr' ? mr('white') : PAINT.color.white;
  g.fillText('88', 0, 0);
  g.restore();
}

function drawSide(g, side, mode) {
  const half = SH / 2;
  const off = side > 0 ? 0 : half;
  const P = (x, y) => [((side > 0 ? x - X0 : X1 - x) / L) * SW, off + (1 - y / YH) * half];
  const s = SW / L; // pixels per metre
  const path = (pts) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [px, py] = P(x, y);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
  };
  const samples = (f, a, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => {
    const x = lerp(a, b, i / n);
    return [x, f(x)];
  });

  g.save();
  g.beginPath();
  g.rect(0, off, SW, half);
  g.clip();

  // Base: candy red, deeper at the back, wine-coloured on the nose, bright again at the tip.
  if (mode === 'mr') g.fillStyle = mr('red');
  else {
    const [ax] = P(-2.4, 0);
    const [bx] = P(3.2, 0);
    const grad = g.createLinearGradient(ax, 0, bx, 0);
    const at = (x) => clamp((x + 2.4) / 5.6);
    grad.addColorStop(at(-2.4), PAINT.color.rear);
    grad.addColorStop(at(-1.2), PAINT.color.mid);
    grad.addColorStop(at(0.4), PAINT.color.cockpit);
    grad.addColorStop(at(1.6), PAINT.color.nose);
    grad.addColorStop(at(2.7), PAINT.color.nose);
    grad.addColorStop(at(3.1), PAINT.color.tip);
    g.fillStyle = grad;
  }
  g.fillRect(0, off, SW, half);
  if (mode !== 'mr') {
    // A little darker low down, where the paint falls into shadow.
    const [, y0] = P(0, 0.35);
    const [, y1] = P(0, 0.0);
    const v = g.createLinearGradient(0, y0, 0, y1);
    v.addColorStop(0, 'rgba(20,0,4,0)');
    v.addColorStop(1, 'rgba(20,0,4,0.45)');
    g.fillStyle = v;
    g.fillRect(0, y0, SW, y1 - y0);
  }

  const goldGrad = (x0, y0, x1, y1) => (gg) => {
    const [ax, ay] = P(x0, y0);
    const [bx, by] = P(x1, y1);
    const gr = gg.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, PAINT.color.goldDark);
    gr.addColorStop(0.45, PAINT.color.gold);
    gr.addColorStop(0.7, PAINT.color.goldLight);
    gr.addColorStop(1, PAINT.color.gold);
    return gr;
  };

  // Gold flanks of the nose and the monocoque, rising to a point at the tip.
  path([[0.64, -0.1], [2.85, -0.1], ...samples(goldTop, 2.8, 0.64)]);
  g.fillStyle = fillStyle(g, mode, 'gold', goldGrad(0.64, 0.2, 2.8, 0.5));
  g.fill();
  // The gold line along the sidepod shoulder, back to the calligraphy.
  path([...samples((x) => stripeY(x) + 0.024, -1.4, 0.7), ...samples((x) => stripeY(x) - 0.02, 0.7, -1.4)]);
  g.fillStyle = fillStyle(g, mode, 'gold', goldGrad(-1.4, 0.4, 0.7, 0.6));
  g.fill();
  // The gold wedge on top of the engine cover, widening towards the rear wing.
  path([[-0.78, wedgeLow(-0.78)], ...samples((x) => BODY.yt(x) + 0.02, -0.78, -2.35), [-2.35, wedgeLow(-2.35)]]);
  g.fillStyle = fillStyle(g, mode, 'gold', goldGrad(-0.8, 0.9, -2.3, 0.6));
  g.fill();

  // Bauhinia under the air intake.
  {
    const [cx, cy] = P(-0.66, 0.705);
    bauhinia(g, cx, cy, 0.19 * s, mode);
  }
  // A small gold seal behind the intake.
  {
    const [cx, cy] = P(-0.34, 0.86);
    g.beginPath();
    g.arc(cx, cy, 0.036 * s, 0, Math.PI * 2);
    g.lineWidth = 0.006 * s;
    g.strokeStyle = mode === 'mr' ? mr('gold') : PAINT.color.goldLight;
    g.stroke();
    g.fillStyle = mode === 'mr' ? mr('gold') : PAINT.color.gold;
    glyph(g, '港', cx, cy, 0.05 * s);
  }
  // Dark cooling slot on the intake's flank.
  {
    const [ax, ay] = P(-0.47, 0.965);
    const [bx, by] = P(-0.27, 0.935);
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 0.028 * s;
    g.strokeStyle = mode === 'mr' ? mr('ink') : PAINT.color.ink;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
    g.restore();
  }

  // 88 at the back, under the gold wedge.
  {
    const [px, py] = P(-1.86, 0.58);
    number88(g, px, py, 0.155 * s, side > 0 ? -0.04 : 0.04, mode);
  }

  // Gold brush calligraphy: 香 above, 港 below, at the back of the sidepod.
  {
    const chars = [['香', -1.24, 0.6, -0.06], ['港', -1.42, 0.27, -0.03]];
    for (const [ch, x, y, rot] of chars) {
      const [px, py] = P(x, y);
      g.save();
      g.translate(px, py);
      g.rotate(side > 0 ? rot : -rot);
      if (mode === 'mr') g.fillStyle = mr('gold');
      else {
        const gr = g.createLinearGradient(-0.15 * s, -0.15 * s, 0.15 * s, 0.15 * s);
        gr.addColorStop(0, PAINT.color.goldLight);
        gr.addColorStop(0.5, PAINT.color.gold);
        gr.addColorStop(1, PAINT.color.goldDark);
        g.fillStyle = gr;
        g.shadowColor = 'rgba(60,10,0,0.5)';
        g.shadowBlur = 0.006 * s;
      }
      glyph(g, ch, 0, 0, 0.43 * s);
      g.restore();
    }
  }

  // Skyline line art along the lower sidepod.
  skylineArt(g, P, mode, -1.16, 0.21, s, 1.32);

  g.restore();
}

function drawTop(g, mode) {
  const s = TW / L;
  const P = (x, z) => [((x - X0) / L) * TW, ((ZT - z) / (2 * ZT)) * TH];
  // Base red, wine-coloured over the nose and the monocoque.
  if (mode === 'mr') g.fillStyle = mr('red');
  else {
    const [ax] = P(-2.4, 0);
    const [bx] = P(3.2, 0);
    const grad = g.createLinearGradient(ax, 0, bx, 0);
    const at = (x) => clamp((x + 2.4) / 5.6);
    grad.addColorStop(at(-2.4), PAINT.color.rear);
    grad.addColorStop(at(-1.0), PAINT.color.mid);
    grad.addColorStop(at(0.2), PAINT.color.cockpit);
    grad.addColorStop(at(0.9), PAINT.color.topNose);
    grad.addColorStop(at(2.6), PAINT.color.topNose);
    grad.addColorStop(at(3.05), PAINT.color.tip);
    g.fillStyle = grad;
  }
  g.fillRect(0, 0, TW, TH);
  // The engine cover wedge wraps over the top: gold right across behind the intake.
  const w = (x) => lerp(0.16, 0.0, clamp((-0.78 - x) / 0.45));
  for (const sgn of [1, -1]) {
    g.beginPath();
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = lerp(-0.78, -2.35, i / 40);
      pts.push([x, sgn * w(x)]);
    }
    pts.push([-2.35, sgn * 0.6], [-0.78, sgn * 0.6]);
    pts.forEach(([x, z], i) => {
      const [px, py] = P(x, z);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.fillStyle = mode === 'mr' ? mr('gold') : PAINT.color.gold;
    g.fill();
  }
  // 88 on the nose, read from each side.
  for (const [x, z, size] of [[2.3, 0.045, 0.085], [1.5, 0.07, 0.1]]) {
    for (const sgn of [1, -1]) {
      const [px, py] = P(x, sgn * z);
      number88(g, px, py, size * s, 0, mode, sgn > 0 ? [1, -1] : [-1, 1]);
    }
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function makeLivery() {
  const side = canvas(SW, SH);
  const sideMR = canvas(SW, SH);
  const top = canvas(TW, TH);
  const topMR = canvas(TW, TH);
  for (const sd of [1, -1]) {
    drawSide(side.getContext('2d'), sd, 'color');
    drawSide(sideMR.getContext('2d'), sd, 'mr');
  }
  drawTop(top.getContext('2d'), 'color');
  drawTop(topMR.getContext('2d'), 'mr');
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { canvases: { side, top }, side: tex(side, true), sideMR: tex(sideMR, false), top: tex(top, true), topMR: tex(topMR, false) };
}

// The livery for the light car: the colour pictures only, at half size, drawn once
// and kept, so a #88 career's cutscenes don't redraw them every time.
let lightCanvases = null;
function lightLivery() {
  if (!lightCanvases) {
    const side = canvas(SW / 2, SH / 2);
    const top = canvas(TW / 2, TH / 2);
    const sg = side.getContext('2d');
    sg.scale(0.5, 0.5);
    for (const sd of [1, -1]) drawSide(sg, sd, 'color');
    const tg = top.getContext('2d');
    tg.scale(0.5, 0.5);
    drawTop(tg, 'color');
    lightCanvases = { side, top };
  }
  const tex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { side: tex(lightCanvases.side), top: tex(lightCanvases.top) };
}

// Fine metal flakes under the clear coat, and water beads on top of it.
function noiseNormal(size, seed, draw) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,255)';
  g.fillRect(0, 0, size, size);
  draw(g, rng(seed), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function flakes() {
  return noiseNormal(256, 3, (g, r, n) => {
    const img = g.getImageData(0, 0, n, n);
    for (let i = 0; i < n * n; i++) {
      const a = r() * Math.PI * 2;
      const m = r() * 0.9;
      img.data[i * 4] = 128 + Math.cos(a) * m * 127;
      img.data[i * 4 + 1] = 128 + Math.sin(a) * m * 127;
      img.data[i * 4 + 2] = 255 - m * 60;
    }
    g.putImageData(img, 0, 0);
  });
}
function droplets() {
  return noiseNormal(512, 9, (g, r, n) => {
    for (let i = 0; i < 260; i++) {
      const x = r() * n;
      const y = r() * n;
      const rad = 2 + r() ** 2 * 9;
      // A bead as eight shaded wedges: each wedge's normal tilts away from the centre.
      for (let w = 0; w < 8; w++) {
        const a0 = (w / 8) * Math.PI * 2;
        const a1 = ((w + 1) / 8) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, rad, a0, a1);
        g.closePath();
        g.fillStyle = `rgb(${Math.round(128 + Math.cos(am) * 90)},${Math.round(128 - Math.sin(am) * 90)},220)`;
        g.fill();
      }
    }
  });
}

// ------------------------------------------------------------------ geometry helpers

// One band of a lofted surface: sections from x0 to x1, angle th0..th1 around each section.
function loftBand(prof, { side, th0, th1, ring, steps, uv }) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= steps; i++) {
    const x = lerp(prof.x0, prof.x1, i / steps);
    const a = prof.a(x);
    const yb = prof.yb ? prof.yb(x) : prof.yc(x) - prof.r(x);
    const yt = prof.yt ? prof.yt(x) : prof.yc(x) + prof.r(x);
    const yc = (yb + yt) / 2;
    const n = prof.n ? prof.n(x) : 2;
    const zc = prof.zc ? prof.zc(x) : 0;
    for (let j = 0; j <= ring; j++) {
      const th = lerp(th0, th1, j / ring);
      const c = Math.cos(th);
      const sn = Math.sin(th);
      const ez = Math.sign(c) * Math.abs(c) ** (2 / n);
      const ey = Math.sign(sn) * Math.abs(sn) ** (2 / n);
      const z = side * (zc + a * ez);
      const y = yc + (sn >= 0 ? yt - yc : yc - yb) * ey;
      pos.push(x, y, z);
      if (uv === 'top') uvs.push((x - X0) / L, (z + ZT) / (2 * ZT));
      else uvs.push(side > 0 ? (x - X0) / L : (X1 - x) / L, side > 0 ? 0.5 + (0.5 * y) / YH : (0.5 * y) / YH);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j;
      const b = a + ring + 1;
      if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
      else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// An airfoil (leading edge at the origin, chord towards -x), extruded along z.
function wingGeo(chord, thick, camber, span, bend = () => 0) {
  const sh = new THREE.Shape();
  const N = 18;
  const up = [];
  const lo = [];
  for (let i = 0; i <= N; i++) {
    const t = (1 - Math.cos((i / N) * Math.PI)) / 2;
    const th = 5 * thick * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4);
    const cm = camber * 4 * t * (1 - t);
    up.push([-t * chord, (cm + th) * chord]);
    lo.push([-t * chord, (cm - th) * chord]);
  }
  sh.moveTo(...up[0]);
  for (let i = 1; i <= N; i++) sh.lineTo(...up[i]);
  for (let i = N; i >= 0; i--) sh.lineTo(...lo[i]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, steps: 24 });
  geo.translate(0, 0, -span / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + bend(p.getZ(i)));
  geo.computeVertexNormals();
  return geo;
}

function plate(points, depth) {
  const sh = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: depth * 0.25, bevelSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function rod(a, b, r, m) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const geo = new THREE.CylinderGeometry(r, r, len, 8);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  return mesh;
}

// ------------------------------------------------------------------ materials

function carbonTexture() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#121317';
  g.fillRect(0, 0, 256, 256);
  // Twill weave: alternating light and dark slanted cells.
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const k = ((x + y) / 16) % 2;
      const gr = g.createLinearGradient(x, y, x + 16, y + 16);
      gr.addColorStop(0, k ? '#1d1f25' : '#0c0d10');
      gr.addColorStop(1, k ? '#15161b' : '#191a20');
      g.fillStyle = gr;
      g.fillRect(x, y, 16, 16);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}

function tyreTextures() {
  // Tread around u, the tyre profile along v (0 inner bead .. 1 the other bead).
  const c = canvas(2048, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#17181b';
  g.fillRect(0, 0, 2048, 256);
  // Wet tread: deep V grooves on the running surface (v 0.3..0.7).
  g.strokeStyle = '#08080a';
  g.lineWidth = 7;
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 2048;
    g.beginPath();
    g.moveTo(x, 256 * 0.3);
    g.quadraticCurveTo(x + 30, 256 * 0.5, x, 256 * 0.7);
    g.stroke();
  }
  g.lineWidth = 5;
  for (const v of [0.4, 0.6]) {
    g.beginPath();
    g.moveTo(0, v * 256);
    g.lineTo(2048, v * 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The tyre wall: white stripe arcs and our own lettering (no real brands).
function sidewallTexture(text, text2) {
  const n = 1024;
  const c = canvas(n, n);
  const g = c.getContext('2d');
  g.translate(n / 2, n / 2);
  const R = n / 2;
  const rr = R * 0.86;
  g.strokeStyle = '#f2f2f0';
  g.lineWidth = R * 0.045;
  g.lineCap = 'butt';
  for (const [a0, a1] of [[0.22 * Math.PI, 0.78 * Math.PI], [1.22 * Math.PI, 1.78 * Math.PI]]) {
    // Two stripes broken by the words, as on a rain tyre.
    g.beginPath();
    g.arc(0, 0, rr, a0 + 0.12, a1 - 0.12);
    g.stroke();
  }
  const arcText = (txt, mid, radius, size, inward) => {
    g.save();
    g.font = `900 ${size}px Saira, "Arial Black", sans-serif`;
    g.fillStyle = '#f2f2f0';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const chars = [...txt];
    const step = (size * 0.78) / radius;
    chars.forEach((ch, i) => {
      const a = mid + (inward ? -1 : 1) * (i - (chars.length - 1) / 2) * step;
      g.save();
      g.rotate(a);
      g.translate(0, inward ? radius : -radius);
      if (inward) g.rotate(Math.PI);
      g.fillText(ch, 0, 0);
      g.restore();
    });
    g.restore();
  };
  arcText(text, 0, rr, R * 0.085, false);
  arcText(text2, 0, rr, R * 0.085, true);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ the car

// Night-time reflections for the paint, so the car shines in any scene: a dark sky,
// strip lights, neon and warm lamps, as an equirectangular picture.
let envTex = null;
function nightEnv() {
  if (envTex) return envTex;
  const c = canvas(512, 256);
  const g = c.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, '#0c1020');
  v.addColorStop(0.46, '#2a2c3a');
  v.addColorStop(0.5, '#3a3440');
  v.addColorStop(1, '#060608');
  g.fillStyle = v;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#fff2e0';
  for (const [x, y, w, h] of [[40, 60, 160, 6], [260, 48, 200, 5], [120, 96, 120, 4], [330, 92, 90, 4]]) g.fillRect(x, y, w, h);
  for (const [x, y, r, col] of [[90, 112, 26, 'rgba(255,40,60,.9)'], [300, 116, 22, 'rgba(60,255,220,.7)'], [420, 108, 18, 'rgba(255,170,90,.9)']]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  envTex = new THREE.CanvasTexture(c);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  return envTex;
}

export function makeHK88Car({ quality = 1, fuji = false } = {}) {
  const g = new THREE.Group();
  // Below quality 0.8 (the player's car in the race cutscenes, small on screen) the
  // car is light enough for phones: the colour livery at half size, drawn once, and
  // plain materials without clear coat, metal flakes, water beads or rainbow chrome,
  // which are what make the first frame slow (the shaders) on a phone.
  const light = quality < 0.8;
  const liv = fuji ? fujiLivery() : light ? lightLivery() : makeLivery();
  const flk = light ? null : flakes();
  flk?.repeat.set(140, 30);
  const drops = light ? null : droplets();
  drops?.repeat.set(16, 4);
  const HEAVY = ['clearcoat', 'clearcoatRoughness', 'clearcoatNormalMap', 'clearcoatNormalScale', 'normalMap', 'normalScale', 'iridescence', 'iridescenceIOR', 'iridescenceThicknessRange', 'specularIntensity'];
  const mat = (o) => (light ? new THREE.MeshStandardMaterial(Object.fromEntries(Object.entries(o).filter(([k]) => !HEAVY.includes(k)))) : new THREE.MeshPhysicalMaterial(o));
  const paint = (map, mrMap) => (light
    ? new THREE.MeshStandardMaterial({ map, metalness: 0.45, roughness: 0.32 })
    : new THREE.MeshPhysicalMaterial({
      map, roughnessMap: mrMap, metalnessMap: mrMap, roughness: 1, metalness: 1,
      clearcoat: 1, clearcoatRoughness: 0.03,
      normalMap: flk, normalScale: new THREE.Vector2(0.32, 0.32),
      clearcoatNormalMap: drops, clearcoatNormalScale: new THREE.Vector2(0.6, 0.6),
    }));
  const mSide = paint(liv.side, liv.sideMR);
  const mTop = paint(liv.top, liv.topMR);
  const mRed = mat({ color: fuji ? '#f7e8ed' : '#a50f1c', metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, normalMap: flk, normalScale: new THREE.Vector2(0.18, 0.18) });
  const mMaroon = mat({ color: fuji ? '#18294f' : '#4c0a1e', metalness: 0.6, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, normalMap: flk, normalScale: new THREE.Vector2(0.15, 0.15) });
  // A soft clear coat on the carbon: a mirror-sharp one picks up the night
  // reflections as blocks on the flat wings in a close-up.
  const mCarbon = mat({ map: carbonTexture(), metalness: 0.3, roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.7 });
  const mBlack = new THREE.MeshStandardMaterial({ color: '#0b0b0d', metalness: 0.2, roughness: 0.6 });
  const mFloor = mat({ color: '#08090b', metalness: 0, roughness: 1, specularIntensity: 0, envMapIntensity: 0 });
  const mGoldMetal = new THREE.MeshStandardMaterial({ color: '#d9a64a', metalness: 1, roughness: 0.22 });
  const mWhite = mat({ color: '#efece4', metalness: 0, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 });
  const mGoldPaint = mat({ color: fuji ? '#e67595' : '#e4b64e', metalness: 0.7, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 });
  const mRim = new THREE.MeshStandardMaterial({ color: '#141417', metalness: 0.6, roughness: 0.38 });
  const mChrome = mat({ color: '#d8dde6', metalness: 1, roughness: 0.06, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 600] });
  const mRain = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
  const add = (geo, m, cast = true) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = cast;
    g.add(mesh);
    return mesh;
  };
  const q = quality;

  // Body, both halves, split into a side band and a top band so each gets its own artwork.
  for (const side of [1, -1]) {
    add(loftBand(BODY, { side, th0: -Math.PI / 2, th1: BODY.split, ring: Math.round(18 * q), steps: Math.round(140 * q), uv: 'side' }), mSide);
    add(loftBand(BODY, { side, th0: BODY.split, th1: Math.PI / 2, ring: Math.round(8 * q), steps: Math.round(140 * q), uv: 'top' }), mTop);
    add(loftBand(POD, { side, th0: -Math.PI / 2, th1: POD.split, ring: Math.round(16 * q), steps: Math.round(70 * q), uv: 'side' }), mSide);
    add(loftBand(POD, { side, th0: POD.split, th1: Math.PI - POD.split, ring: Math.round(8 * q), steps: Math.round(70 * q), uv: 'top' }), mTop);
    add(loftBand(POD, { side, th0: Math.PI - POD.split, th1: 1.5 * Math.PI, ring: Math.round(10 * q), steps: Math.round(70 * q), uv: 'side' }), mSide);
    add(loftBand(AIRBOX, { side, th0: -Math.PI / 2, th1: Math.PI / 2, ring: Math.round(16 * q), steps: Math.round(30 * q), uv: 'side' }), mSide);
  }
  // Rear end of the body and the back of the sidepods, closed off.
  {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mBlack);
    cap.scale.set(0.09, (BODY.yt(-2.25) - BODY.yb(-2.25)) / 2, 1);
    cap.rotation.y = -Math.PI / 2;
    cap.position.set(-2.25, (BODY.yt(-2.25) + BODY.yb(-2.25)) / 2, 0);
    g.add(cap);
  }

  // Sidepod mouths: a wide dark inlet across the front of each pod.
  for (const side of [1, -1]) {
    const sh = new THREE.Shape();
    const w2 = 0.2;
    const top = 0.555;
    const bot = 0.42;
    sh.moveTo(-w2, bot);
    sh.lineTo(w2 * 0.8, bot);
    sh.quadraticCurveTo(w2 * 1.05, bot, w2 * 1.05, bot + 0.05);
    sh.lineTo(w2, top - 0.04);
    sh.quadraticCurveTo(w2, top, w2 - 0.05, top);
    sh.lineTo(-w2 + 0.05, top);
    sh.quadraticCurveTo(-w2, top, -w2, top - 0.05);
    sh.closePath();
    const mouth = new THREE.Mesh(new THREE.ShapeGeometry(sh, 8), mBlack);
    mouth.rotation.y = Math.PI / 2;
    mouth.position.set(0.625, 0, side * 0.51);
    g.add(mouth);
  }

  // Air intake mouth, roll hoop camera and fin.
  {
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 28), mBlack);
    mouth.scale.set(0.115, 0.11, 1);
    mouth.rotation.y = Math.PI / 2;
    mouth.position.set(-0.168, 0.935, 0);
    g.add(mouth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 10, 36), mRed);
    lip.scale.set(0.125, 0.12, 0.125);
    lip.rotation.y = Math.PI / 2;
    lip.position.set(-0.17, 0.935, 0);
    g.add(lip);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.11), mBlack);
    cam.position.set(-0.33, 1.1, 0);
    g.add(cam);
    g.add(rod([-0.28, 1.05, 0], [-0.3, 1.09, 0], 0.012, mBlack));
    g.add(rod([-0.38, 1.05, 0], [-0.37, 1.09, 0], 0.012, mBlack));
    g.add(rod([-0.42, 1.11, 0], [-0.47, 1.2, 0], 0.006, mBlack));
  }

  // Cockpit, headrest and the driver.
  {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12), mBlack);
    hole.scale.set(0.36, 0.05, 0.24);
    hole.position.set(0.08, 0.655, 0);
    g.add(hole);
    for (const side of [1, -1]) {
      const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 4, 10), mRed);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(-0.2, 0.69, side * 0.16);
      g.add(pad);
    }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.125, 28, 20), mat({ color: '#3d0c12', metalness: 0.3, roughness: 0.3, clearcoat: 1 }));
    helmet.position.set(-0.06, 0.79, 0);
    // The helmet and visor as one part, so a scene can hide the driver (as with makeCar).
    const hg = new THREE.Group();
    g.add(hg);
    g.userData.helmet = hg;
    hg.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.127, 28, 12, -0.95, 1.9, 1.15, 0.5), mat({ color: '#3a4252', metalness: 1, roughness: 0.08, iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [250, 650] }));
    visor.rotation.y = Math.PI / 2;
    visor.position.copy(helmet.position);
    hg.add(visor);
  }

  // Halo: a pillar in front of the driver and a hoop round the cockpit.
  for (const side of [1, -1]) {
    const pts = [[0.68, 0.62, 0], [0.6, 0.79, 0], [0.48, 0.865, side * 0.05], [0.3, 0.88, side * 0.2], [0.05, 0.868, side * 0.28], [-0.2, 0.845, side * 0.29], [-0.34, 0.79, side * 0.29], [-0.39, 0.69, side * 0.29]];
    const curveH = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curveH, 60, 0.032, 12), mRed);
    tube.scale.y = 1;
    g.add(tube);
  }

  // Mirrors on stalks, and the little vanes and pitot on the chassis.
  for (const side of [1, -1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.1, 4, 10), mBlack);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(0.34, 0.725, side * 0.47);
    g.add(pod);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), mChrome);
    glass.rotation.y = -Math.PI / 2;
    glass.position.set(0.305, 0.725, side * 0.47);
    g.add(glass);
    g.add(rod([0.36, 0.64, side * 0.32], [0.35, 0.715, side * 0.44], 0.01, mBlack));
    g.add(rod([0.3, 0.73, side * 0.47], [0.28, 0.83, side * 0.3], 0.008, mBlack));
    for (const [x, y] of [[1.08, 0.47], [1.32, 0.42]]) {
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.07), mCarbon);
      vane.position.set(x, y, side * (BODY.a(x) + 0.02));
      vane.rotation.z = -0.25;
      g.add(vane);
    }
  }
  g.add(rod([1.62, BODY.yt(1.62) - 0.01, 0], [1.62, 0.82, 0], 0.007, mBlack));
  g.add(rod([1.62, 0.82, 0], [1.74, 0.82, 0], 0.006, mBlack));

  // Floor with its edge, the white fence ahead of the sidepods, and the diffuser.
  {
    const half = [[1.25, 0.3], [1.05, 0.52], [0.75, 0.74], [0.45, 0.82], [-1.25, 0.82], [-1.45, 0.66], [-2.15, 0.6]];
    const outline = [...half, ...half.slice().reverse().map(([x, z]) => [x, -z])];
    const sh = new THREE.Shape();
    outline.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0.065, 0);
    add(geo, mFloor);
    for (const side of [1, -1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.045, 0.012), mFloor);
      edge.position.set(-0.4, 0.088, side * 0.822);
      g.add(edge);
      const fence = new THREE.Mesh(plate([[0.64, 0.07], [1.1, 0.07], [1.08, 0.115], [0.96, 0.185], [0.8, 0.225], [0.68, 0.21]], 0.012), mWhite);
      fence.position.z = side * 0.57;
      g.add(fence);
      const fenceGold = new THREE.Mesh(plate([[0.68, 0.21], [0.8, 0.225], [0.96, 0.185], [1.08, 0.115], [1.1, 0.13], [0.97, 0.205], [0.81, 0.248], [0.67, 0.232]], 0.013), mGoldPaint);
      fenceGold.position.z = side * 0.57;
      g.add(fenceGold);
    }
    const diff = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.1), mFloor);
    diff.rotation.set(-Math.PI / 2, 0, 0);
    diff.rotateX(0.45);
    diff.position.set(-1.98, 0.17, 0);
    g.add(diff);
    for (const z of [-0.4, -0.15, 0.15, 0.4]) {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.01), mFloor);
      strake.position.set(-1.98, 0.15, z);
      strake.rotation.z = 0.42;
      g.add(strake);
    }
  }

  // Front wing: main plane and three flaps sweeping up to the endplates.
  {
    const span = 1.84;
    const els = [[3.2, 0.06, 0.34, 0.045, -0.05, 2], [2.97, 0.12, 0.23, 0.04, -0.06, 11], [2.82, 0.185, 0.19, 0.04, -0.06, 20], [2.7, 0.245, 0.15, 0.04, -0.06, 30]];
    els.forEach(([x, y, c, t, cam, ang], i) => {
      const bend = (z) => (0.03 + i * 0.02) * (Math.abs(z) / (span / 2)) ** 2.4 - (i ? 0.02 * Math.max(0, 1 - Math.abs(z) / 0.35) : 0);
      const w = new THREE.Mesh(wingGeo(c, t, cam, span, bend), mCarbon);
      w.position.set(x, y, 0);
      w.rotation.z = (-ang * Math.PI) / 180;
      g.add(w);
    });
    for (const side of [1, -1]) {
      const ep = new THREE.Mesh(plate([[3.26, 0.035], [3.22, 0.09], [3.08, 0.16], [2.9, 0.24], [2.74, 0.3], [2.62, 0.3], [2.6, 0.2], [2.62, 0.06], [2.85, 0.03]], 0.008), mCarbon);
      ep.position.z = side * 0.93;
      g.add(ep);
    }
  }

  // Rear wing in deep maroon, swan-neck mount, beam wing, rain lights, gold exhaust.
  {
    const span = 1.04;
    const tips = (z) => -0.06 * (Math.abs(z) / (span / 2)) ** 4;
    const main = new THREE.Mesh(wingGeo(0.38, 0.1, -0.08, span, tips), fuji ? mGoldPaint : mMaroon);
    main.position.set(-2.34, 0.86, 0);
    main.rotation.z = (-8 * Math.PI) / 180;
    g.add(main);
    const flap = new THREE.Mesh(wingGeo(0.24, 0.07, -0.07, span, tips), mMaroon);
    flap.position.set(-2.67, 0.94, 0);
    flap.rotation.z = (-34 * Math.PI) / 180;
    g.add(flap);
    const word = fuji ? canvasTexture(256, 128, (ctx) => {
      ctx.fillStyle = '#ffffff';
      for (const [i, path] of Object.values(FUJI_GLYPHS).entries()) {
        ctx.save();
        ctx.translate(32 + 98 * i, 10);
        ctx.scale(0.1, 0.1);
        ctx.fill(new Path2D(path));
        ctx.restore();
      }
    }) : null;
    for (const side of [1, -1]) {
      const ep = new THREE.Mesh(plate([[-2.32, 0.62], [-2.32, 0.84], [-2.38, 0.93], [-2.5, 0.99], [-2.7, 1.02], [-2.86, 1.0], [-2.95, 0.93], [-2.96, 0.75], [-2.9, 0.62]], 0.012), mMaroon);
      ep.position.z = side * 0.525;
      g.add(ep);
      if (word) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.27), new THREE.MeshBasicMaterial({ map: word, transparent: true, depthWrite: false }));
        decal.position.set(-2.65, 0.83, side * 0.535);
        if (side < 0) decal.rotation.y = Math.PI;
        g.add(decal);
      }
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.36, 0.014), mRain);
      led.position.set(-2.985, 0.68, side * 0.525);
      g.add(led);
    }
    const neck = new THREE.CatmullRomCurve3([[-2.05, 0.56, 0], [-2.22, 0.78, 0], [-2.42, 1.04, 0], [-2.58, 1.05, 0], [-2.64, 0.99, 0]].map((p) => new THREE.Vector3(...p)));
    const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(neck, 40, 0.024, 8), mCarbon);
    neckMesh.scale.z = 0.6;
    g.add(neckMesh);
    for (const [y, x] of [[0.36, -2.46], [0.43, -2.6]]) {
      const bw = new THREE.Mesh(wingGeo(0.14, 0.08, -0.05, 0.84), mCarbon);
      bw.position.set(x, y, 0);
      bw.rotation.z = -0.25;
      g.add(bw);
    }
    const crash = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.16), mCarbon);
    crash.position.set(-2.32, 0.4, 0);
    g.add(crash);
    const rain = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.11), mRain);
    rain.position.set(-2.5, 0.4, 0);
    g.add(rain);
    g.userData.rainLights = [rain];
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.32, 20, 1, true), mGoldMetal);
    ex.rotation.z = Math.PI / 2;
    ex.position.set(-2.2, 0.53, 0);
    g.add(ex);
    const exIn = new THREE.Mesh(new THREE.CircleGeometry(0.043, 20), mBlack);
    exIn.rotation.y = -Math.PI / 2;
    exIn.position.set(-2.35, 0.53, 0);
    g.add(exIn);
  }

  // Wheels: tyres with a wet tread and white stripes, black rims, a carbon deflector over each front tyre.
  const tread = tyreTextures();
  const wallTex = fuji ? null : sidewallTexture('LIGHTS OUT', 'HONG KONG 88');
  const mTyre = mat({ map: tread, roughness: 0.55, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const mWall = new THREE.MeshBasicMaterial({ map: wallTex, transparent: true, alphaTest: 0.25, color: fuji ? '#df4d68' : '#d8d8d6' });
  const wheels = [];
  for (const [x, w, front] of [[1.8, 0.3, true], [-1.8, 0.4, false]]) {
    for (const side of [1, -1]) {
      const wg = new THREE.Group();
      const R = 0.36;
      const prof = [[0.232, -w / 2 + 0.03], [0.3, -w / 2], [0.345, -w / 2 + 0.012], [0.358, -w / 2 + 0.04], [0.36, -w / 4], [0.36, w / 4], [0.358, w / 2 - 0.04], [0.345, w / 2 - 0.012], [0.3, w / 2], [0.232, w / 2 - 0.03]];
      const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), Math.round(72 * q));
      lathe.rotateX(Math.PI / 2);
      const tyre = new THREE.Mesh(lathe, mTyre);
      tyre.castShadow = true;
      wg.add(tyre);
      const ring = new THREE.Mesh(new THREE.RingGeometry(fuji ? 0.278 : 0.255, fuji ? 0.291 : R * 0.985, 72), mWall);
      ring.position.z = w / 2 + 0.004;
      wg.add(ring);
      const ring2 = ring.clone();
      ring2.position.z = -(w / 2 + 0.004);
      ring2.rotation.y = Math.PI;
      wg.add(ring2);
      const rimFace = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.232, w * 0.7, 36), mRim);
      rimFace.rotation.x = Math.PI / 2;
      wg.add(rimFace);
      for (let k = 0; k < 10; k++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.028, 0.03), mRim);
        spoke.position.set(Math.cos((k / 10) * Math.PI * 2) * 0.12, Math.sin((k / 10) * Math.PI * 2) * 0.12, w * 0.36);
        spoke.rotation.z = (k / 10) * Math.PI * 2;
        wg.add(spoke);
        const s2 = spoke.clone();
        s2.position.z = -w * 0.36;
        wg.add(s2);
      }
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.01, 36), new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.9 }));
      dish.rotation.x = Math.PI / 2;
      dish.position.z = side * w * 0.32;
      wg.add(dish);
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, w * 0.82, 6), new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 1, roughness: 0.25 }));
      nut.rotation.x = Math.PI / 2;
      wg.add(nut);
      if (front) {
        const arc = new THREE.Shape();
        const a0 = 0.75;
        const a1 = 2.2;
        arc.absarc(0, 0, 0.42, a0, a1, false);
        arc.absarc(0, 0, 0.385, a1, a0, true);
        const dg = new THREE.ExtrudeGeometry(arc, { depth: w * 0.95, bevelEnabled: false, curveSegments: 24 });
        dg.translate(0, 0, -(w * 0.95) / 2);
        const defl = new THREE.Mesh(dg, mCarbon);
        wg.add(defl);
      }
      wg.position.set(x, R, side * (front ? 0.8 : 0.78));
      g.add(wg);
      wheels.push(wg);
      // Suspension arms from the body to the wheel.
      const hub = [x, R, side * (front ? 0.66 : 0.6)];
      const inner = (dx, y) => [x + dx, y, side * (front ? 0.2 : 0.14)];
      for (const [a, b] of [[inner(-0.25, 0.42), [hub[0], 0.48, hub[2]]], [inner(0.22, 0.42), [hub[0], 0.48, hub[2]]], [inner(-0.25, 0.18), [hub[0], 0.2, hub[2]]], [inner(0.22, 0.18), [hub[0], 0.2, hub[2]]], [inner(-0.05, 0.5), [hub[0], 0.22, hub[2]]]]) {
        g.add(rod(a, b, 0.014, mCarbon));
      }
    }
  }

  // Its own reflections unless the scene brings some.
  const env = nightEnv();
  g.traverse((o) => {
    for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && !m.envMap) m.envMap = env;
  });
  g.userData.wheels = wheels;
  g.userData.livery = liv;
  g.userData.spin = (dist) => wheels.forEach((w) => (w.rotation.z = -dist / 0.36));
  return g;
}

// ------------------------------------------------------------------ in the cutscenes

// Which car a scene gives the player: the #88 when the career runs it, the team's otherwise.
export const carKind = (ctx) => (ctx?.car37 ? 'car37' : ctx?.car88 ? 'hk88' : 'team');

// The player's car for any scene, the same size as makeCar's (about 5 units, nose to +x).
const SCALE = 0.8;
export function playerCar(ctx) {
  if (carKind(ctx) === 'team') return makeCar({ ...ctx.car, helmet: ctx.helmet });
  const inner = makeHK88Car({ quality: 0.7, fuji: !!ctx.car37 });
  inner.scale.setScalar(SCALE);
  const g = new THREE.Group();
  g.add(inner);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), new THREE.MeshBasicMaterial({ map: dot(), color: '#000000', transparent: true, opacity: 0.55, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);
  g.userData = { ...inner.userData, shadow, spin: (dist) => inner.userData.wheels.forEach((w) => (w.rotation.z = -dist / (0.36 * SCALE))) };
  return g;
}

// Rain: short streaks that fall and wrap round.
function rain(n, area) {
  const pos = new Float32Array(n * 6);
  let k = 7;
  const r = () => (k = (k * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * area[0];
    const y = r() * area[1];
    const z = 4 - r() * area[2];
    pos.set([x, y, z, x - 0.03, y - 0.3, z + 0.02], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c9d4e6', transparent: true, opacity: 0.2, fog: false }));
  lines.userData.fall = (dt) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 2) {
      let y = p.getY(i) - dt * 14;
      if (y < 0) y += area[1];
      p.setY(i, y);
      p.setY(i + 1, y - 0.3);
    }
    p.needsUpdate = true;
  };
  return lines;
}

// The reveal: the #88 in a wet pit lane at night, neon overhead, the city across the
// harbour. The camera starts on the front wheel and pulls back to the whole car.
export function hk88({ scene, camera }) {
  sky(scene, { top: '#04060e', mid: '#121a33', bottom: '#0a0c14', fog: ['#121828', 40, 320] });
  lights(scene, { sky: '#8fa4d8', ground: '#1a1014', amb: 0.55, sun: '#ffe9d0', sunI: 0.9, sunPos: [-10, 18, 12] });
  // Wet ground: a dark, half-clear plane over mirrored copies of everything lit.
  scene.add(makeWater('#0b0c12', 600, 0.72));
  const city = makeSkyline({ count: 46, width: 320, depth: 40, heights: [16, 80], seed: 88, lit: 0.5 });
  city.position.set(30, 0, -170);
  scene.add(city, mirror(city, 0.25));
  scene.add(makeHills({ count: 7, width: 600, z: -260, heights: [60, 120], color: '#0d141d' }));
  // Pit garages along the left, lit inside.
  const garage = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 70), new THREE.MeshStandardMaterial({ color: '#2a2d35', emissive: '#c9d2dc', emissiveIntensity: 0.25, roughness: 0.8 }));
  garage.position.set(-9, 1.6, -30);
  scene.add(garage, mirror(garage, 0.3));
  // Neon over the lane: our Grand Prix, in two languages.
  const signs = [
    [neonSign('香港大獎賽', '#ff3a3a', { w: 5, h: 1.6 }), [-4.6, 6.2, -18]],
    [neonSign('HONG KONG GRAND PRIX', '#4ff0ff', { w: 6, h: 1.1 }), [-4.4, 4.6, -18]],
    [neonSign('茶餐廳', '#ff4fae', { w: 2.6, h: 1 }), [-2.6, 3.8, -26]],
  ];
  for (const [m, p] of signs) {
    m.position.set(...p);
    scene.add(m, mirror(m, 0.35));
  }
  // The car, its reflection, and the light on it.
  const car = makeHK88Car({ quality: 0.85 });
  car.rotation.y = -0.8;
  // Its reflection in the wet lane comes from the light car: at this opacity it looks
  // the same, and a phone compiles one set of the heavy shaders instead of two.
  const ghost = makeHK88Car({ quality: 0.7 });
  ghost.rotation.y = -0.8;
  scene.add(car, mirror(ghost, 0.38));
  const key = new THREE.SpotLight('#ffe3c4', 60, 40, 0.7, 0.7, 2);
  key.position.set(-3.6, 4.6, 1.2);
  key.target.position.set(0, 0.4, 0.4);
  const front = new THREE.SpotLight('#ffe9d2', 40, 40, 0.6, 0.8, 2);
  front.position.set(1.8, 3.6, 6.5);
  front.target.position.set(0.2, 0.4, 0.4);
  const red = new THREE.PointLight('#ff2030', 8, 0, 2);
  red.position.set(-2.4, 0.6, -2.2);
  scene.add(key, key.target, front, front.target, red);
  const glow = halo('#ff3040', 6, 0.5);
  glow.position.set(-2.4, 0.4, -2.2);
  scene.add(glow);
  const drops = rain(1600, [22, 9, 36]);
  scene.add(drops);
  const move = cameraPath(camera, [
    { t: 0, pos: [1.4, 0.55, 3.0], look: [1.0, 0.4, 0.6], fov: 32 },
    { t: 2.4, pos: [0.6, 0.9, 5.8], look: [0.2, 0.5, 0], fov: 36 },
    { t: 7.5, pos: [-0.3, 1.6, 11.4], look: [0.5, 0.5, 0.2], fov: 38 },
  ]);
  // Lights come up on the car in the first second.
  key.intensity = 0;
  front.intensity = 0;
  return {
    duration: 7.5,
    capAt: 2.4,
    cues: [[0.6, 'light'], [1.1, 'light'], [2.4, 'win']],
    update(t, dt) {
      move(t);
      const on = Math.min(1, Math.max(0, (t - 0.5) / 0.8));
      key.intensity = 60 * on;
      front.intensity = 40 * on;
      drops.userData.fall(dt);
      for (const l of car.userData.rainLights || []) l.visible = Math.floor(t * 4) % 2 === 0;
    },
  };
}
