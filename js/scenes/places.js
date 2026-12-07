// Home-crowd cutscenes: the driver's city celebrating. Hong Kong, Japan, Korea,
// Taiwan and Macau each have their own; every other country gets a grandstand
// in its flag's colours. Same contract as moments.js.
import { playerCar } from './hk88.js';
import {
  THREE, sky, lights, mat, glowMat, halo, ground, makeTrack, makeCar, makeFigure, makeCrowd, makeFireworks, makeFalling,
  makePuffs, makeFlag, makeHills, makeWater, makeSkyline, mirror, neonSign, canvasTexture, windowsTexture, cameraPath, dot,
  clamp, lerp, seg, smooth, easeOut, rand, FLAG_COLORS,
} from './kit.js';

// Put an object somewhere and return it.
const at = (o, x, y, z) => (o.position.set(x, y, z), o);

const NEON = ['#ff3b7a', '#ff2a2a', '#38e8ff', '#3dff8a', '#ffd23d', '#b35cff'];

// A tower lit up in the driver's colours, with the race number on it.
function tribute(ctx, w = 9, h = 70) {
  const tex = canvasTexture(256, 512, (g, cw, ch) => {
    g.fillStyle = ctx.car.color;
    g.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? ctx.helmet.c2 : ctx.helmet.c1;
      g.fillRect(0, ch * 0.06 + i * 26, cw, 14);
      g.fillRect(0, ch * 0.8 + i * 26, cw, 14);
    }
    g.fillStyle = ctx.car.accent;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Upright, and 88 as two 8s. An italic 88 clipped by this face reads as a 6.
    const num = String(ctx.number ?? '');
    const face = (px) => `900 ${px}px Saira, "Arial Black", sans-serif`;
    if (num === '88') {
      g.font = face(112);
      g.fillText('8', cw * 0.34, ch / 2);
      g.fillText('8', cw * 0.66, ch / 2);
    } else {
      let px = 140;
      g.font = face(px);
      while (px > 48 && g.measureText(num).width > cw - 28) g.font = face((px -= 6));
      g.fillText(num, cw / 2, ch / 2);
    }
  });
  const sideTex = windowsTexture(77, { lit: 0.6 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [
    new THREE.MeshLambertMaterial({ color: '#141824', emissive: '#ffffff', emissiveMap: sideTex }),
    new THREE.MeshLambertMaterial({ color: '#141824', emissive: '#ffffff', emissiveMap: sideTex }),
    mat('#141824'),
    mat('#141824'),
    new THREE.MeshBasicMaterial({ map: tex, fog: false }),
    new THREE.MeshLambertMaterial({ color: '#141824', emissive: '#ffffff', emissiveMap: sideTex }),
  ]);
  m.position.y = h / 2;
  return m;
}

// A tower that tapers: square in plan, `rb` at the bottom and `rt` at the top.
function taper(rb, rt, h, seed, color = '#141824', lit = 0.5) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, 4, 1);
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 4, uv.getY(k) * (h / 14));
  const tex = windowsTexture(seed, { lit, cool: '#cfe6ff' });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: '#ffffff', emissiveMap: tex }));
  m.rotation.y = Math.PI / 4;
  m.position.y = h / 2;
  return m;
}

function outline(mesh, color) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color, fog: false }));
  l.position.copy(mesh.position);
  l.rotation.copy(mesh.rotation);
  return l;
}

function fireworksShow(scene, fw, { from, n, x = [-80, 80], y = [40, 70], z = -90, colors, gap = 0.32, seed = 3 }) {
  const r = rand(seed);
  for (let i = 0; i < n; i++) fw.launch(from + i * gap + r() * 0.15, [lerp(x[0], x[1], r()), lerp(y[0], y[1], r()), z - r() * 30], colors[i % colors.length]);
}

// A street of buildings with neon signs hanging over it, running along z.
function neonStreet(scene, { words, z0 = 40, z1 = 140, half = 9, seed = 2 }) {
  const r = rand(seed);
  const signs = [];
  for (const side of [-1, 1]) {
    let z = z0;
    while (z < z1) {
      const w = 6 + r() * 4;
      const h = 16 + r() * 26;
      const b = new THREE.Mesh(new THREE.BoxGeometry(8, h, w), new THREE.MeshLambertMaterial({ color: '#141721', emissive: '#ffffff', emissiveMap: windowsTexture(seed * 13 + Math.floor(z), { lit: 0.5 }) }));
      b.position.set(side * (half + 4), h / 2, z + w / 2);
      scene.add(b);
      for (let k = 0; k < 2; k++) {
        const word = words[Math.floor(r() * words.length)];
        const sign = neonSign(word, NEON[Math.floor(r() * NEON.length)], { vertical: [...word].length > 1 && r() < 0.7, w: 3 + [...word].length * 0.9, h: 1.6 });
        sign.position.set(side * (half - 1.4 - r() * 1.6), 6 + r() * (h - 10), z + 1 + r() * (w - 2));
        scene.add(sign);
        signs.push(sign);
      }
      z += w + 0.4;
    }
  }
  const road = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 20, z1 - z0 + 30), mat('#121319', { rough: 0.35, metal: 0.4 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.06, (z0 + z1) / 2);
  scene.add(road);
  return {
    update(t) {
      for (const s of signs) {
        const f = s.userData.flicker;
        s.material.color.setScalar(Math.sin(t * 23 + f * 7) > 0.97 ? 0.35 : 1);
      }
    },
  };
}

// ------------------------------------------------------------------ Hong Kong: neon street, then the harbour

// Hong Kong Island at night: the skyline with Two IFC, the Bank of China Tower,
// Central Plaza and a tower lit in the driver's colours, facing +z.
function centralSkyline(ctx) {
  const island = new THREE.Group();
  island.add(makeSkyline({ count: 60, width: 460, depth: 30, heights: [14, 62], seed: 21, lit: 0.55 }));
  // Two Ifc: a tall tower with a stepped crown.
  const ifc = new THREE.Group();
  [[12, 120], [10, 14], [8, 10], [6, 8]].reduce((y, [w, h]) => {
    const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshLambertMaterial({ color: '#1b2233', emissive: '#ffffff', emissiveMap: windowsTexture(41, { lit: 0.6, cool: '#d8ecff' }) }));
    part.position.y = y + h / 2;
    ifc.add(part);
    return y + h;
  }, 0);
  ifc.position.set(-80, 0, 0);
  island.add(ifc);
  // Bank of China: a tapering prism with lit edges.
  const boc = taper(10, 1.4, 140, 43);
  island.add(boc, outline(boc, '#e8f4ff'));
  // Central Plaza: a pointed top and a mast.
  const cp = new THREE.Group();
  const cpBody = new THREE.Mesh(new THREE.BoxGeometry(10, 104, 10), new THREE.MeshLambertMaterial({ color: '#1b2233', emissive: '#ffffff', emissiveMap: windowsTexture(45, { lit: 0.5, warm: '#ffe9a8' }) }));
  cpBody.position.y = 52;
  const cpTop = new THREE.Mesh(new THREE.ConeGeometry(7.5, 14, 4), glowMat('#ffd27a'));
  cpTop.rotation.y = Math.PI / 4;
  cpTop.position.y = 111;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 26, 6), glowMat('#ffd27a'));
  mast.position.y = 130;
  cp.add(cpBody, cpTop, mast);
  cp.position.set(70, 0, 6);
  island.add(cp);
  const tr = tribute(ctx, 9, 76);
  tr.position.x = -30;
  island.add(tr);
  return island;
}

// A Symphony of Lights: lasers from the rooftops of centralSkyline placed at z.
// flip: -1 when the skyline is turned round; lean: which way the beams tip.
function symphony(scene, { z, x0 = 0, flip = 1, lean = -1 }) {
  const lasers = [[-80, 150, '#3cff9b'], [0, 140, '#4aa8ff'], [70, 130, '#c86bff'], [-30, 76, '#3cff9b'], [120, 60, '#4aa8ff'], [-150, 55, '#ff4fa3']].map(([x, y, c], i) => {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 400, 6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    beam.geometry.translate(0, 200, 0);
    const holder = new THREE.Group();
    holder.position.set(x0 + x * flip, y, z);
    holder.add(beam);
    scene.add(holder);
    return { holder, i };
  });
  return {
    update(t) {
      lasers.forEach(({ holder, i }) => {
        holder.rotation.z = Math.sin(t * 0.7 + i * 1.3) * 0.6;
        holder.rotation.x = lean * (0.35 - Math.cos(t * 0.5 + i) * 0.25);
      });
    },
  };
}

export function hk({ scene, camera }, ctx) {
  sky(scene, { top: '#03050f', mid: '#18214d', bottom: '#0a0f22', stars: 120, fog: ['#0d1430', 160, 900] });
  scene.add(new THREE.HemisphereLight('#5a6cff', '#100a08', 0.6));
  // Street light, so the red taxi and the green and white ferry keep their colours.
  scene.add(new THREE.AmbientLight('#ffe9cc', 0.9));
  scene.add(makeWater('#071226', 3000, 0.86));
  const island = centralSkyline(ctx);
  island.position.z = -170;
  scene.add(island);
  const refl = mirror(island, 0.28);
  refl.position.z = -170;
  scene.add(refl);
  scene.add(makeHills({ count: 7, width: 800, z: -360, heights: [90, 170], color: '#0a0f1c', seed: 4 }));
  const lasers = symphony(scene, { z: -170 });
  // The Star Ferry crossing the harbour.
  const ferry = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(14, 1.8, 4), mat('#f2f1ea', { rough: 0.6 }));
  hull.position.y = 0.9;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 3.6), mat('#2f7d4f', { rough: 0.6 }));
  deck.position.y = 2.6;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.3, 4), mat('#f2f1ea'));
  roof.position.y = 3.5;
  ferry.add(hull, deck, roof);
  for (let i = 0; i < 6; i++) {
    const l = halo('#ffe4a8', 1.2, 0.8);
    l.position.set(-5 + i * 2, 2.6, 2);
    ferry.add(l);
  }
  ferry.position.z = -70;
  scene.add(ferry);
  // Kowloon: the neon street the camera starts in.
  const street = neonStreet(scene, { words: ['茶餐廳', '大押', '海鮮酒家', '麻雀', '金行', '涼茶', '燒臘', '冰室'], seed: 3 });
  const promenade = new THREE.Mesh(new THREE.PlaneGeometry(400, 30), mat('#1a1b22', { rough: 0.8 }));
  promenade.rotation.x = -Math.PI / 2;
  promenade.position.set(0, 0.05, 25);
  scene.add(promenade);
  // A red taxi.
  const taxi = new THREE.Group();
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 4.2), mat('#c8102e', { rough: 0.4, metal: 0.3 }));
  tb.position.y = 0.7;
  const tc = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), mat('#c9ccd2', { rough: 0.3, metal: 0.4 }));
  tc.position.set(0, 1.4, 0.2);
  taxi.add(tb, tc);
  for (const x of [-0.6, 0.6]) {
    const head = halo('#fff6dc', 1.6, 0.9);
    head.position.set(x, 0.75, -2.2);
    taxi.add(head);
  }
  taxi.position.set(-2.5, 0, 120);
  scene.add(taxi);
  const fw = makeFireworks(scene, { size: 2.6 });
  fireworksShow(scene, fw, { from: 2.6, n: 18, x: [-120, 120], y: [50, 95], z: -110, colors: ['#ff3b3b', '#ffd76a', '#ffffff', '#ff7ac8', ctx.car.color], gap: 0.3 });
  const cam = cameraPath(camera, [
    { t: 0, pos: [0, 2.2, 128], look: [0, 8, 40], fov: 52 },
    { t: 2.6, pos: [0, 7, 84], look: [0, 22, -60], fov: 48 },
    { t: 8.6, pos: [0, 30, 40], look: [0, 46, -170], fov: 46 },
  ]);
  return {
    duration: 8.6,
    capAt: 3.0,
    cues: [],
    update(t, dt) {
      street.update(t);
      taxi.position.z = 120 - t * 18;
      ferry.position.x = -70 + t * 6;
      lasers.update(t);
      fw.update(t, dt);
      cam(t);
    },
  };
}

// ------------------------------------------------------------------ Hong Kong Grand Prix: the harbourfront at night

// Advertising boards along a wall, one long repeating strip.
function boards() {
  const tex = canvasTexture(1024, 48, (g, w, h) => {
    const panels = [['#de2910', '#ffffff', 'LIGHTS OUT'], ['#101218', '#ffd23d', '香港大獎賽'], ['#f4f4f4', '#101218', 'HONG KONG'], ['#101218', '#ffffff', 'GRAND PRIX']];
    panels.forEach(([bg, fg, word], i) => {
      g.fillStyle = bg;
      g.fillRect(i * (w / 4), 0, w / 4, h);
      g.fillStyle = fg;
      g.font = '900 italic 30px Saira, "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(word, i * (w / 4) + w / 8, h / 2 + 1);
    });
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// The harbourfront at night, shared by the first-time announcement and the
// race-day choice. The player's car is the #88 livery when the career runs it.
function harbourNight({ scene }, ctx) {
  const L = 2400;
  sky(scene, { top: '#03050f', mid: '#1a2352', bottom: '#0c1226', stars: 90, fog: ['#0d1430', 220, 1100] });
  // Moonlight off the harbour and floodlights over the track.
  lights(scene, { sky: '#93a6ff', ground: '#2c2016', amb: 0.95, sun: '#ffeccc', sunI: 1.6, sunPos: [30, 60, -50] });
  scene.add(new THREE.AmbientLight('#ffe9cc', 0.35));
  scene.add(makeWater('#071226', 4000, 0.9));
  const land = new THREE.Mesh(new THREE.PlaneGeometry(L, 700), mat('#16171d', { rough: 0.9 }));
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, 0.03, -12 + 350);
  scene.add(land);
  const track = makeTrack({ length: L, width: 13, color: '#33363e' });
  track.position.y = 0.04;
  scene.add(track);

  // Concrete walls on both sides, boards facing the track.
  const ads = boards();
  ads.repeat.set(L / 40, 1);
  const concrete = mat('#9aa0a8', { rough: 0.9 });
  const board = new THREE.MeshStandardMaterial({ map: ads, roughness: 0.7, emissive: '#ffffff', emissiveMap: ads, emissiveIntensity: 0.35 });
  for (const [z, face] of [[-8, 4], [8, 5]]) {
    const faces = [concrete, concrete, concrete, concrete, concrete, concrete];
    faces[face] = board;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(L, 1.1, 0.45), faces);
    wall.position.set(0, 0.6, z);
    scene.add(wall);
  }
  // Floodlights on the city side, and lamps along the harbour wall.
  for (let x = -L / 2 + 20; x < L / 2; x += 34) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 13, 6), mat('#5d636d', { metal: 0.6 }));
    pole.position.set(x, 6.5, 9.4);
    scene.add(pole);
    const lamp = halo('#fff4dc', 3.6, 0.85);
    lamp.position.set(x, 13.2, 9.4);
    scene.add(lamp);
    const low = halo('#ffd9a0', 1.4, 0.7);
    low.position.set(x + 17, 1.6, -8.6);
    scene.add(low);
  }

  // The waterfront grandstand, in red and white, and the city behind it.
  const grand = makeCrowd({ rows: 9, cols: 260, colors: [ctx.car.color, '#ffffff', '#de2910', '#f2c230', '#2b4fa8', '#de2910'], flagColors: FLAG_COLORS.HK, flags: 0.3, seed: 8 });
  grand.position.set(-40, 0.05, 10.5);
  scene.add(grand);
  const wheel = ferrisWheel(24, ['#ff3b3b', '#ff6b6b', '#ffd1d1', '#ff3b3b']);
  wheel.position.set(70, 0, 46);
  scene.add(wheel);
  // The Convention Centre: a long low roof like a bird's wing, at the far end of the straight.
  const hkcec = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#2c3442', { rough: 0.5, metal: 0.3 }));
  hkcec.scale.set(1.9, 0.32, 0.8);
  hkcec.position.set(330, 0, 40);
  scene.add(hkcec);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(40, 0.35, 6, 64), glowMat('#bfe3ff'));
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.9, 0.8, 1);
  rim.position.set(330, 0.4, 40);
  scene.add(rim);
  const island = centralSkyline(ctx);
  island.rotation.y = Math.PI;
  island.position.z = 110;
  scene.add(island);
  // The Peak, well behind the towers.
  scene.add(makeHills({ count: 8, width: 1600, z: 780, heights: [170, 260], color: '#0b1020', seed: 4 }));
  const lasers = symphony(scene, { z: 110, flip: -1, lean: 1 });
  // Kowloon across the water, with its reflection, and the city's lights on the harbour.
  const kowloon = makeSkyline({ count: 70, width: 900, depth: 40, heights: [10, 48], seed: 31, lit: 0.5 });
  const icc = new THREE.Mesh(new THREE.BoxGeometry(11, 118, 11), new THREE.MeshLambertMaterial({ color: '#1b2233', emissive: '#ffffff', emissiveMap: windowsTexture(52, { lit: 0.55, cool: '#d8ecff' }) }));
  icc.position.set(-160, 59, -10);
  kowloon.add(icc);
  kowloon.position.z = -430;
  scene.add(kowloon);
  const kRefl = mirror(kowloon, 0.3);
  kRefl.position.z = -430;
  scene.add(kRefl);
  const shimmer = canvasTexture(16, 256, (g, w, h) => {
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(255,255,255,${(y / h) ** 1.5 * (0.35 + 0.65 * ((y * 7919) % 13) / 13)})`;
      g.fillRect(0, y, w, 1);
    }
  });
  const rs = rand(17);
  for (let i = 0; i < 26; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + rs() * 4, 60 + rs() * 70), new THREE.MeshBasicMaterial({ map: shimmer, color: ['#ffd58a', '#bfe3ff', '#ffffff', '#ff8a8a', '#c9a8ff'][i % 5], transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    strip.rotation.x = -Math.PI / 2;
    // From the shore out towards the camera, brightest at the shore.
    strip.geometry.translate(0, strip.geometry.parameters.height / 2, 0);
    strip.position.set(-260 + i * 21 + rs() * 8, 0.06, -13);
    scene.add(strip);
  }

  // The field: you lead, the others queue up behind on alternate lines.
  const field = [{ ...ctx.car, helmet: ctx.helmet }, ...ctx.rivals.slice(0, 6).map((r) => ({ color: r.color, accent: r.accent }))];
  const cars = field.map((c, i) => {
    // The player leads, in the #88 when the career runs it.
    const m = i === 0 ? playerCar(ctx) : makeCar(c);
    scene.add(m);
    const z = i % 2 ? 1.9 : -1.9;
    m.position.z = z;
    return { m, gap: i === 0 ? 0 : 9 + i * 7 + (i % 2) * 2, z };
  });
  const lead = (t) => -150 + t * 70;
  const fw = makeFireworks(scene, { size: 2.8 });
  return { cars, grand, wheel, lasers, fw, lead };
}

export function hkgp(stage, ctx) {
  const { scene, camera } = stage;
  const { cars, grand, wheel, lasers, fw, lead } = harbourNight(stage, ctx);
  fireworksShow(scene, fw, { from: 3.6, n: 20, x: [-160, 200], y: [55, 110], z: 30, colors: ['#de2910', '#ffffff', '#ffd76a', ctx.car.color, '#ff7ac8'], gap: 0.26 });

  // Trackside on the harbour wall as the pack goes by, then up over the water.
  const shot1 = (t) => {
    // On a tall phone screen, look up a little: less road, more grandstand and city.
    const tall = camera.aspect < 0.8;
    camera.position.set(lerp(16, 10, t / 3.2), lerp(1.0, 1.5, t / 3.2) + (tall ? 0.6 : 0), -6.2);
    camera.lookAt(clamp(lead(t), -70, 80) + 4, tall ? 3.6 : 1.2, 0.6);
    if (camera.fov !== 38) {
      camera.fov = 38;
      camera.updateProjectionMatrix();
    }
  };
  const shot2 = cameraPath(camera, [
    { t: 3.2, pos: [70, 4, -26], look: [170, 5, 6], fov: 44 },
    { t: 5.8, pos: [40, 22, -120], look: [70, 26, 40], fov: 46 },
    { t: 9.4, pos: [-10, 44, -250], look: [20, 44, 80], fov: 44 },
  ]);
  return {
    duration: 9.4,
    capAt: 3.6,
    cues: [[0.5, 'go'], [1.1, 'go'], [3.8, 'win']],
    update(t, dt) {
      for (const c of cars) {
        const x = lead(t) - c.gap;
        c.m.position.x = x;
        c.m.userData.spin(x);
      }
      grand.userData.update(t, 0.8);
      wheel.userData.update(t);
      lasers.update(t);
      fw.update(t, dt);
      if (t < 3.2) shot1(t);
      else shot2(t);
    },
  };
}

// The race-day call at Central. Same harbour, new cameras: the wheel when the
// lap comes alive, the wall by the Convention Centre when it does not, and the
// waterfront straight for the other option. branch is { picked, ok }.
export function hkgpchoice(stage, ctx) {
  const { scene, camera } = stage;
  const { cars, grand, wheel, lasers, fw, lead } = harbourNight(stage, ctx);
  const branch = ctx.branch || { picked: 0, ok: true };
  const dive = branch.picked === 1;
  const ok = branch.ok !== false;
  if (ok) fireworksShow(scene, fw, { from: 3.5, n: 14, x: [10, 200], y: [40, 100], z: 24, colors: ['#de2910', '#ffffff', '#ffd76a', ctx.car.color], gap: 0.24 });
  const sparks = makePuffs(scene, { color: '#ffb15a', max: 70, life: 0.55, size: 0.55, additive: true, gravity: 3, grow: 0.5 });
  const fov = (f) => {
    if (camera.fov !== f) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  };
  const place = (t) => {
    const slide = !dive && !ok ? smooth(seg(t, 3.3, 5.1)) : 0;
    const pass = dive ? smooth(seg(t, 2.8, 5.4)) : 0;
    for (const [i, c] of cars.entries()) {
      let gap = c.gap;
      if (dive && ok && i === 1) gap = lerp(c.gap - 14, c.gap + 8, pass);
      if (dive && !ok && i === 0) gap = lerp(0, 16, pass);
      if (dive && !ok && i === 1) gap = lerp(c.gap - 8, c.gap - 18, pass);
      const x = lead(t) - gap;
      const z = c.z + (i === 0 ? slide * 8.4 : 0);
      c.m.position.x = x;
      c.m.position.z = z;
      c.m.rotation.y = i === 0 ? slide * 0.62 : 0;
      c.m.userData.spin(x);
      if (i === 0 && slide > 0.15 && slide < 0.96) sparks.emit(t, [x + 1.2, 0.35, z + 0.4], [6, 1.4, 2], 2, 0.8);
    }
    return { x: lead(t), slide };
  };
  const cam = (t, x) => {
    const tall = camera.aspect < 0.8;
    const yLift = tall ? 0.7 : 0;
    if (!dive && ok) {
      // Low, just behind the car, so the livery reads and the wheel sits above it.
      if (t < 4.8) {
        const u = smooth(seg(t, 0.3, 4.4));
        camera.position.set(x - lerp(12, 6, u), 1.85 + yLift, lerp(-11, -8, u));
        camera.lookAt(x + 1, lerp(1.4, 6, u) + yLift * 0.3, lerp(-1, 14, u));
        fov(tall ? 56 : 50);
      } else {
        const u = smooth(seg(t, 4.8, 7.2));
        camera.position.set(lerp(x - 8, 30, u), lerp(2.2, 30, u), lerp(-7.5, -60, u));
        camera.lookAt(lerp(x + 4, 160, u), lerp(6, 22, u), lerp(12, 30, u));
        fov(48);
      }
      return;
    }
    if (!dive) {
      // Across the track, so the slide into the city-side wall reads.
      camera.position.set(x - 5, 1.55 + yLift, -7);
      camera.lookAt(x + 2, 1.0, 6);
      fov(tall ? 54 : 44);
      return;
    }
    camera.position.set(x - 11, 1.7 + yLift, -8);
    camera.lookAt(x + 7, 1.4, 0.4);
    fov(tall ? 52 : 40);
  };
  return {
    duration: 7.2,
    capAt: 2.4,
    cues: ok ? [[0.4, 'go'], [1.15, 'go'], [3.6, dive ? 'go' : 'win']] : [[0.4, 'go'], [4.3, 'ko']],
    update(t, dt) {
      const { x } = place(t);
      grand.userData.update(t, ok ? 1.15 : 0.9);
      wheel.userData.update(t);
      lasers.update(t);
      fw.update(t, dt);
      sparks.update(t, dt);
      cam(t, x);
    },
  };
}

// ------------------------------------------------------------------ Kai Tak: the secret race on the old runway

// Lots of small lights in one draw call: [x, y, z] positions and [r, g, b] colours.
function lightCloud(pos, cols, size, { opacity = 1, fog = false } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, map: dot(), vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog }));
}

// The old runway: dark tarmac with the dashed centre line and the side stripes, repeating along x.
function runwayTexture() {
  const tex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#24272e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${0.012 + (i % 5) * 0.006})`;
      g.fillRect((i * 53) % w, (i * 29) % h, 30 + (i % 7) * 9, 5 + (i % 3) * 5);
    }
    g.fillStyle = '#d9dde3';
    g.fillRect(0, h / 2 - 2, w * 0.55, 4);
    g.fillRect(0, 7, w, 3);
    g.fillRect(0, h - 10, w, 3);
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// A jumbo jet as points, nose towards +x, about 70 long and 70 across: the drone
// show's shape. Each point has a part, so the drones can be coloured by it.
function jetShape() {
  const pts = [];
  const add = (x, y, z, part) => pts.push({ p: [x, y, z], part });
  const L = 70;
  for (let i = 0; i <= 44; i++) {
    const u = i / 44; // tail to nose
    const x = -L / 2 + u * L;
    const rad = 3.3 * Math.min(1, 0.12 + u / 0.3, 0.3 + (1 - u) / 0.12);
    const n = Math.max(6, Math.round(rad * 3.2));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      add(x, Math.sin(a) * rad, Math.cos(a) * rad, Math.abs(Math.sin(a)) < 0.35 && u > 0.15 && u < 0.95 ? 'stripe' : 'body');
    }
    // The upper deck over the front of the fuselage.
    if (u > 0.66 && u < 0.92) for (let k = -2; k <= 2; k++) add(x, rad + 1.5 * Math.sin(((u - 0.66) / 0.26) * Math.PI), k * 0.9, 'body');
  }
  for (const side of [-1, 1]) {
    // Wings, swept back from the middle, with a light at each tip.
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const span = 3.5 + u * 31;
      const chord = 13 * (1 - u) + 3.5 * u;
      const steps = Math.max(2, Math.round(chord / 1.6));
      for (let j = 0; j <= steps; j++) add(6 - u * 17 - (j / steps) * chord, -1.2 + u * 1.8, side * span, u > 0.93 ? (side < 0 ? 'red' : 'green') : 'body');
    }
    for (const e of [0.3, 0.62]) {
      const span = 3.5 + e * 31;
      for (let i = 0; i <= 5; i++) {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          add(9 - e * 17 - i * 1.1, -3.4 + Math.sin(a) * 1.2, side * span + Math.cos(a) * 1.2, 'body');
        }
      }
    }
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const chord = 7 * (1 - u) + 2 * u;
      for (let j = 0; j <= 3; j++) add(-L / 2 + 7 - u * 5 - (j / 3) * chord, 1.2, side * (1.5 + u * 11), 'body');
    }
  }
  for (let i = 0; i <= 9; i++) {
    const u = i / 9;
    const chord = 11 * (1 - u) + 3 * u;
    for (let j = 0; j <= 4; j++) add(-L / 2 + 10 - u * 8 - (j / 4) * chord, 2.5 + u * 13, 0, 'fin');
  }
  return pts;
}

// The orange and white checkerboard on the hill at Kowloon Tsai.
function checkerboard() {
  const tex = canvasTexture(160, 100, (g, w, h) => {
    const n = 8;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < Math.ceil(h / s); j++) {
        g.fillStyle = (i + j) % 2 ? '#ffffff' : '#ff5a1f';
        g.fillRect(i * s, j * s, s, s);
      }
    }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(80, 50), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
}

// Lion Rock, the crouching lion above Kowloon, as a flat silhouette: its head at
// the west end (on the left, seen from Kai Tak), the face a steep drop, the back
// sloping away east.
function lionRock(color = '#0b0e1c') {
  const s = new THREE.Shape();
  [[-640, 0], [-560, 34], [-522, 96], [-494, 176], [-472, 246], [-452, 304], [-430, 354], [-398, 392], [-356, 414], [-312, 414], [-276, 398], [-252, 372], [-226, 358], [-170, 352], [-90, 340], [10, 318], [120, 288], [240, 248], [380, 198], [520, 138], [660, 72], [800, 0]]
    .forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color, fog: false }));
}

// Many copies of one shape in one draw call: [x, y, z, sx, sy, sz] for each.
function instanced(geo, material, list) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  const o = new THREE.Object3D();
  list.forEach(([x, y, z, sx = 1, sy = 1, sz = 1], i) => {
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.count = list.length;
  return m;
}

// Kowloon City under the old approach: tenement blocks with water tanks, stair
// huts and aerials on the roofs, neon signs on the walls and the streets glowing
// orange between them. Blocks come in three heights, one draw call each.
function kowloonCity(scene, { x0, x1, z0, z1, clear, sees, seed = 5 }) {
  const r = rand(seed);
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const roof = mat('#24262d', { rough: 1 });
  const kinds = [[14, 20, 10], [20, 27, 13], [27, 35, 16]].map(([lo, hi, rows], k) => {
    const wall = new THREE.MeshLambertMaterial({ color: '#1c1e26', emissive: '#ffffff', emissiveMap: windowsTexture(seed * 11 + k, { lit: 0.55, warm: '#ffcf8a', cool: '#d6ecff', cols: 10, rows }) });
    return { lo, hi, mats: [wall, wall, roof, roof, wall, wall], list: [] };
  });
  const tanks = [];
  const huts = [];
  const masts = [];
  const fronts = [];
  const cell = 26;
  for (let x = x0; x < x1; x += cell) {
    for (let z = z0; z < z1; z += cell) {
      if (r() < 0.1 || clear?.(x + cell / 2, z + cell / 2)) continue;
      const w = 14 + r() * 8;
      const d = 14 + r() * 8;
      const h = 14 + r() * 21;
      const cx = x + w / 2 + r() * (cell - w);
      const cz = z + d / 2 + r() * (cell - d);
      kinds[h < 20 ? 0 : h < 27 ? 1 : 2].list.push([cx, 0, cz, w, h, d]);
      if (r() < 0.75) tanks.push([cx + (r() - 0.5) * w * 0.5, h, cz + (r() - 0.5) * d * 0.5]);
      if (r() < 0.5) huts.push([cx + (r() - 0.5) * w * 0.4, h, cz + (r() - 0.5) * d * 0.4]);
      if (r() < 0.6) masts.push([cx + (r() - 0.5) * w * 0.6, h, cz + (r() - 0.5) * d * 0.6]);
      fronts.push({ x: cx + w / 2, z: cz, h, d });
    }
  }
  for (const k of kinds) scene.add(instanced(unit, k.mats, k.list));
  scene.add(instanced(new THREE.CylinderGeometry(1.7, 1.7, 2.8, 10).translate(0, 1.4, 0), mat('#4a525e', { rough: 0.7 }), tanks));
  scene.add(instanced(new THREE.BoxGeometry(4.5, 3, 4.5).translate(0, 1.5, 0), mat('#2c2f38', { rough: 0.9 }), huts));
  // Fishbone TV aerials, every one in a single set of lines.
  const seg = [];
  for (const [x, y, z] of masts) {
    seg.push(x, y, z, x, y + 6, z);
    for (let k = 0; k < 4; k++) seg.push(x - 1.4, y + 2.5 + k * 1.1, z, x + 1.4, y + 2.5 + k * 1.1, z);
  }
  const aer = new THREE.BufferGeometry();
  aer.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  scene.add(new THREE.LineSegments(aer, new THREE.LineBasicMaterial({ color: '#8a919c' })));
  // The streets: an orange glow in the gaps between the blocks.
  const glow = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff9a3c';
    for (let i = 0; i < 8; i++) {
      g.fillRect(i * 32 + 27, 0, 4, h);
      g.fillRect(0, i * 32 + 27, w, 4);
    }
  });
  glow.wrapS = glow.wrapT = THREE.RepeatWrapping;
  glow.repeat.set((x1 - x0) / 208, (z1 - z0) / 208);
  const streets = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  streets.rotation.x = -Math.PI / 2;
  streets.position.set((x0 + x1) / 2, 0.2, (z0 + z1) / 2);
  scene.add(streets);
  // Neon on the walls that face the runway, the old shop signs of Kowloon.
  const words = ['茶餐廳', '大押', '涼茶', '金行', '冰室', '酒家', '麻雀', '九龍城', '雀館', '小菜', '燒臘', '士多'];
  const signs = [];
  const near = fronts.filter((f) => f.h > 18 && sees && f.x < sees[0] - 12).sort((a, b) => Math.hypot(a.x - sees[0], a.z - sees[2]) - Math.hypot(b.x - sees[0], b.z - sees[2])).slice(0, 12);
  const east = fronts.filter((f) => f.h > 18).sort((a, b) => b.x - a.x).slice(0, 5);
  const fr = [...near, ...east];
  for (let i = 0; i < fr.length; i++) {
    const f = fr[i];
    const word = words[i % words.length];
    const sign = neonSign(word, NEON[i % NEON.length], { vertical: true, w: 3 + [...word].length * 2.4, h: 2.4 });
    sign.rotation.y = Math.PI / 2;
    sign.position.set(f.x + 0.6, 5 + r() * (f.h - 12), f.z + (r() - 0.5) * f.d * 0.6);
    scene.add(sign);
    signs.push(sign);
  }
  return {
    update(t) {
      for (const s of signs) s.material.color.setScalar(Math.sin(t * 19 + s.userData.flicker * 7) > 0.96 ? 0.3 : 1);
    },
  };
}

// A red-sailed junk, the oldest picture of Victoria Harbour, bow towards -z.
function junk() {
  const g = new THREE.Group();
  const side = new THREE.Shape();
  [[-15, 3.4], [-12.5, 0.4], [10, 0], [14.5, 3.8], [11.5, 3.2], [-11.5, 3.6]].forEach(([x, y], i) => (i ? side.lineTo(x, y) : side.moveTo(x, y)));
  const hullGeo = new THREE.ExtrudeGeometry(side, { depth: 6, bevelEnabled: false });
  hullGeo.translate(0, 0, -3);
  const hull = new THREE.Mesh(hullGeo, mat('#3d2416', { rough: 0.8 }));
  g.add(hull);
  const sailMat = new THREE.MeshStandardMaterial({ color: '#e0442a', roughness: 0.7, emissive: '#8a1c0c', side: THREE.DoubleSide });
  const batten = mat('#2a160c');
  for (const [x, h, w] of [[-7.5, 14, 8], [0.5, 19, 10.5], [8.5, 12, 7]]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, h + 4, 6), batten);
    mast.position.set(x, (h + 4) / 2 + 2, 0);
    g.add(mast);
    // A fan-shaped batten sail, aft of the mast.
    const sail = new THREE.Shape();
    [[0, 0], [w * 0.95, 0.6], [w * 1.2, h * 0.55], [w * 0.9, h], [0.2, h * 0.92]].forEach(([sx, sy], i) => (i ? sail.lineTo(sx, sy) : sail.moveTo(sx, sy)));
    const sm = new THREE.Mesh(new THREE.ShapeGeometry(sail), sailMat);
    sm.position.set(x, 4.5, 0);
    sm.scale.x = -1;
    g.add(sm);
    for (let k = 1; k < 6; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w * (1 + 0.2 * Math.sin((k / 6) * Math.PI)), 0.38, 0.3), batten);
      b.position.set(x - (w * (1 + 0.2 * Math.sin((k / 6) * Math.PI))) / 2, 4.5 + (k / 6) * h, 0.05);
      g.add(b);
    }
  }
  for (let i = 0; i < 6; i++) {
    const l = halo('#ffcf7a', 1.4, 0.85);
    l.position.set(-11 + i * 4.4, 4.4, 3.2);
    g.add(l);
  }
  // Seen side-on from the runway, sailing across the bay.
  g.rotation.y = Math.PI / 2;
  return g;
}

// The start gantry's board.
function kaiTakBoard() {
  const tex = canvasTexture(512, 80, (g, w, h) => {
    g.fillStyle = '#c8102e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    g.font = '900 52px "Noto Sans CJK TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    g.fillText('啟德', w / 2 - 14, h / 2 + 2);
    g.textAlign = 'left';
    g.font = '900 italic 48px Saira, sans-serif';
    g.fillText('KAI TAK', w / 2 + 6, h / 2 + 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(20, 3.1), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
}

// Where the drone jet is: a curve over the checkerboard and Kowloon City onto the
// runway (the old approach, turn and all), then down the runway ahead of the cars.
function jetPath(t) {
  const P = [[-2600, 210, 620], [-2180, 160, 290], [-1880, 92, 22], [-1540, 70, 18]];
  if (t <= 2.4) {
    const u = t / 2.4;
    const b = [(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3];
    return [0, 1, 2].map((k) => b.reduce((s, w, i) => s + w * P[i][k], 0));
  }
  const fast = Math.min(t, 4.6) - 2.4;
  const slow = Math.max(0, t - 4.6);
  const x = -1540 + 160 * fast + 90 * slow;
  const y = t < 4.6 ? lerp(70, 45, fast / 2.2) : lerp(45, 30, smooth(Math.min(1, slow / 5.8)));
  const z = lerp(18, 0, Math.min(1, fast / 2.2));
  return [x, y, z];
}

export function kaitak({ scene, camera }, ctx) {
  const X0 = -1250;
  const X1 = 1350;
  const L = X1 - X0;
  const MID = (X0 + X1) / 2;
  const dome = sky(scene, { top: '#0a0f2e', mid: '#3d2d68', bottom: '#201638', stars: 60, fog: ['#1f1b46', 520, 3200] });
  lights(scene, { sky: '#9aa6ff', ground: '#2a1f16', amb: 1.05, sun: '#ffe6c4', sunI: 1.7, sunPos: [-60, 80, 50] });
  scene.add(new THREE.AmbientLight('#ffe2c0', 0.45));
  scene.add(makeWater('#0e1c3e', 7000, 0.86));

  // ------------------------------------------------ the runway
  const land = new THREE.Mesh(new THREE.PlaneGeometry(L + 300, 150), mat('#16171d', { rough: 0.95 }));
  land.rotation.x = -Math.PI / 2;
  land.position.set(MID, 0.03, -20);
  scene.add(land);
  const tex = runwayTexture();
  tex.repeat.set(L / 60, 1);
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(L, 46), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(MID, 0.05, 0);
  scene.add(runway);
  const START = -1185;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(3, 30), new THREE.MeshBasicMaterial({ map: canvasTexture(16, 160, (g, w, h) => {
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 20; j++) {
        g.fillStyle = (i + j) % 2 ? '#111' : '#eee';
        g.fillRect(i * (w / 2), j * (h / 20), w / 2, h / 20);
      }
    }
  }) }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(START - 6, 0.07, 0);
  scene.add(line);
  // Edge lights all the way to the cruise terminal, green across the threshold.
  const edge = [];
  const edgeC = [];
  for (let x = X0; x <= X1; x += 11) {
    for (const z of [-23.5, 23.5]) {
      edge.push(x, 0.5, z);
      edgeC.push(1, 0.9, 0.7);
    }
  }
  for (let z = -22; z <= 22; z += 3) {
    edge.push(X0, 0.5, z);
    edgeC.push(0.3, 1, 0.45);
  }
  scene.add(lightCloud(edge, edgeC, 1.6));
  // Floodlights on masts down both sides.
  const masts = [];
  const flood = [];
  const floodC = [];
  for (let x = X0 + 30; x < X1; x += 64) {
    for (const z of [-31, 31]) {
      masts.push([x, 0, z]);
      flood.push(x, 15, z);
      floodC.push(1, 0.95, 0.85);
    }
  }
  scene.add(instanced(new THREE.CylinderGeometry(0.16, 0.2, 15, 5).translate(0, 7.5, 0), mat('#5d636d', { metal: 0.6 }), masts));
  scene.add(lightCloud(flood, floodC, 8, { opacity: 0.9 }));

  // The start lights, under a board that says where you are.
  const gantry = new THREE.Group();
  const steel = mat('#4a505a', { metal: 0.6, rough: 0.5 });
  for (const z of [-13, 13]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.5, 0.5), steel);
    post.position.set(0, 4.75, z);
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.3, 26.5), mat('#202329'));
  beam.position.set(0, 7.6, 0);
  gantry.add(beam);
  const board = kaiTakBoard();
  board.rotation.y = Math.PI / 2;
  board.position.set(0.35, 9.9, 0);
  gantry.add(board);
  const reds = [];
  for (let k = 0; k < 5; k++) {
    for (const y of [7.3, 7.95]) {
      const l = halo('#ff2a1a', 1.7, 0);
      l.position.set(0.5, y, -4 + k * 2);
      gantry.add(l);
      reds.push({ l, on: 3.0 + k * 0.25 });
    }
  }
  gantry.position.x = START;
  scene.add(gantry);

  // ------------------------------------------------ Kowloon City and the approach
  const CAM = [-1698, 25.8, 72];
  const city = kowloonCity(scene, { x0: -1990, x1: -1300, z0: -240, z1: 260, clear: (x, z) => Math.hypot(x - CAM[0], z - CAM[2]) < 22 || x > -1330, sees: CAM, seed: 6 });
  // Our own roof: parapet, water tank, aerial and the washing out on a bamboo pole.
  const home = new THREE.Group();
  const homeWall = new THREE.MeshLambertMaterial({ color: '#1c1e26', emissive: '#ffffff', emissiveMap: windowsTexture(91, { lit: 0.5, cols: 9, rows: 12 }) });
  const homeRoof = mat('#2a2c33', { rough: 1 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(24, 24, 22), [homeWall, homeWall, homeRoof, homeRoof, homeWall, homeWall]);
  block.position.y = 12;
  home.add(block);
  const ledge = mat('#3a3d46', { rough: 1 });
  for (const [x, z, w, d] of [[0, -11, 24, 0.4], [0, 11, 24, 0.4], [-12, 0, 0.4, 22], [12, 0, 0.4, 22]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), ledge);
    p.position.set(x, 24.55, z);
    home.add(p);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 3, 12), mat('#56606d', { rough: 0.6 }));
  tank.position.set(-6, 25.5, -6);
  home.add(tank);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 9, 6), mat('#c9b27a', { rough: 0.8 }));
  pole.rotation.z = Math.PI / 2;
  pole.position.set(-6, 26.6, 8);
  home.add(pole);
  const clothes = ['#e8473c', '#f4f1e8', '#3c6fe0', '#f2c230', '#ff8fb3', '#3fb27f'].map((c, i) => {
    const piece = new THREE.Mesh(new THREE.PlaneGeometry(0.75 + (i % 3) * 0.2, 1 + (i % 2) * 0.35), mat(c, { rough: 0.9, side: THREE.DoubleSide }));
    piece.geometry.translate(0, -0.55, 0);
    piece.position.set(-9.6 + i * 1.3, 26.55, 8);
    home.add(piece);
    return piece;
  });
  home.position.set(CAM[0] - 2, 0, CAM[2] - 2);
  scene.add(home);
  // Lead-in lights on the rooftops along the curve, flashing in turn towards the runway.
  const lead = [];
  const leadC = [];
  const LEAD = 22;
  for (let i = 0; i < LEAD; i++) {
    const [x, , z] = jetPath(0.9 + (i / LEAD) * 1.5);
    lead.push(x, 37, z);
    leadC.push(1, 1, 1);
  }
  const leadIn = lightCloud(lead, leadC, 5);
  scene.add(leadIn);
  const leadCol = leadIn.geometry.attributes.color;

  // The checkerboard on its hill at Kowloon Tsai, and Lion Rock behind.
  const hill = new THREE.Mesh(new THREE.ConeGeometry(170, 130, 9), mat('#0e1420', { rough: 1, flat: true }));
  hill.position.set(-2260, 63, 310);
  scene.add(hill);
  const board2 = checkerboard();
  board2.position.set(-2190, 88, 268);
  board2.lookAt(CAM[0], CAM[1], CAM[2]);
  scene.add(board2);
  const boardGlow = halo('#ffb37a', 170, 0.2);
  boardGlow.position.set(-2185, 88, 266);
  scene.add(boardGlow);
  const lion = lionRock();
  lion.position.set(-3300, -10, 160);
  lion.lookAt(CAM[0], 60, CAM[2]);
  scene.add(lion);
  scene.add(makeHills({ count: 9, width: 2600, z: 0, heights: [150, 240], color: '#090d18', seed: 9 }).translateZ(-1050).translateX(-600));

  // ------------------------------------------------ the city around the bay
  const stadium = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(64, 70, 24, 40, 1, true), new THREE.MeshLambertMaterial({ color: '#1c2230', emissive: '#ffffff', emissiveMap: windowsTexture(73, { lit: 0.35, cool: '#cfe6ff', cols: 40, rows: 4 }) }));
  bowl.position.y = 12;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(66, 66, 1.2, 40), mat('#2a3242', { metal: 0.4, rough: 0.4 }));
  lid.position.y = 24.6;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(66, 0.7, 6, 80), glowMat('#bfe3ff'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 25.4;
  stadium.add(bowl, lid, ring);
  stadium.scale.set(1.25, 1, 1);
  stadium.position.set(-1000, 0, -235);
  scene.add(stadium);
  const towerWall = new THREE.MeshLambertMaterial({ color: '#1a1d26', emissive: '#ffffff', emissiveMap: windowsTexture(71, { lit: 0.6, cols: 10, rows: 26 }) });
  const tr2 = rand(71);
  const towers = [];
  for (let x = -1040; x < 60; x += 70 + tr2() * 30) towers.push([x, 0, -104 - tr2() * 24, 24 + tr2() * 8, 52 + tr2() * 36, 20 + tr2() * 6]);
  scene.add(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [towerWall, towerWall, mat('#2a2c33'), mat('#2a2c33'), towerWall, towerWall], towers));
  const kwunTong = makeSkyline({ count: 70, width: 1900, depth: 60, heights: [24, 100], seed: 61, lit: 0.55 });
  kwunTong.position.set(300, 0, -480);
  scene.add(kwunTong);
  const ktRefl = mirror(kwunTong, 0.28);
  ktRefl.position.copy(kwunTong.position);
  scene.add(ktRefl);
  const hungHom = makeSkyline({ count: 50, width: 1500, depth: 40, heights: [12, 56], seed: 62, lit: 0.5 });
  hungHom.position.set(-300, 0, 430);
  scene.add(hungHom);
  const hhRefl = mirror(hungHom, 0.28);
  hhRefl.position.copy(hungHom.position);
  scene.add(hhRefl);
  const island = centralSkyline(ctx);
  island.scale.setScalar(1.6);
  island.position.set(1300, 0, 420);
  island.lookAt(-900, 0, 100);
  scene.add(island);
  const isRefl = mirror(island, 0.3);
  isRefl.position.copy(island.position);
  isRefl.rotation.copy(island.rotation);
  scene.add(isRefl);
  const lasers = symphony(scene, { z: 420, x0: 1300, flip: -1, lean: 1 });
  const peaks = makeHills({ count: 9, width: 3000, z: 0, heights: [220, 330], color: '#0a0f1d', seed: 12 });
  peaks.position.set(1300, 0, 820);
  scene.add(peaks);
  // The cruise terminal at the tip, with a ship alongside.
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(220, 12, 48), new THREE.MeshLambertMaterial({ color: '#1b2230', emissive: '#ffffff', emissiveMap: windowsTexture(81, { lit: 0.5, cols: 30, rows: 3 }) }));
  terminal.position.set(X1 + 60, 6, 0);
  scene.add(terminal);
  const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 220, 24, 1, false, 0, Math.PI), mat('#2f8f73', { rough: 0.5, metal: 0.3, emissive: '#0d3a2c' }));
  tRoof.rotation.z = Math.PI / 2;
  // A low arch: the local x axis is the height once the cylinder lies along the runway.
  tRoof.scale.set(0.35, 1, 1);
  tRoof.position.set(X1 + 60, 12, 0);
  scene.add(tRoof);
  const ship = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(260, 16, 30), mat('#eef0f2', { rough: 0.5 }));
  hull.position.y = 8;
  const decks = new THREE.Mesh(new THREE.BoxGeometry(220, 22, 26), new THREE.MeshLambertMaterial({ color: '#d8dde4', emissive: '#ffffff', emissiveMap: windowsTexture(83, { lit: 0.8, warm: '#ffe2a8', cols: 60, rows: 7 }) }));
  decks.position.set(-10, 27, 0);
  ship.add(hull, decks);
  ship.position.set(X1 + 40, 0, 58);
  scene.add(ship);
  // The Star Ferry, green and white, and a few sampans with lanterns.
  const ferry = new THREE.Group();
  const fHull = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 6.5), mat('#f2f1ea', { rough: 0.6 }));
  fHull.position.y = 1.2;
  const fDeck = new THREE.Mesh(new THREE.BoxGeometry(19, 2.4, 6), mat('#2f7d4f', { rough: 0.6, emissive: '#0f2a19' }));
  fDeck.position.y = 3.6;
  const fRoof = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.4, 6.4), mat('#f2f1ea'));
  fRoof.position.y = 5;
  ferry.add(fHull, fDeck, fRoof);
  for (let i = 0; i < 8; i++) {
    const l = halo('#ffe4a8', 1.5, 0.85);
    l.position.set(-8 + i * 2.3, 3.6, 3.2);
    ferry.add(l);
  }
  ferry.position.set(-640, 0, 250);
  scene.add(ferry);
  const sampans = [[-980, 210], [-520, 150], [-300, 330], [-860, 380]].map(([x, z], i) => {
    const b = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(9, 1.4, 3), mat('#4a3020', { rough: 0.8 }));
    hull.position.y = 0.7;
    const lamp = halo(i % 2 ? '#ffb36b' : '#ff6b6b', 3.2, 0.9);
    lamp.position.y = 3;
    b.add(hull, lamp);
    b.position.set(x, 0, z);
    scene.add(b);
    return b;
  });
  // The junk, crossing the bay beside the runway.
  const boat = junk();
  boat.position.set(-790, 0, 150);
  scene.add(boat);
  // City lights on the water, from both shores towards the runway.
  const shimmer = canvasTexture(16, 256, (g, w, h) => {
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(255,255,255,${(y / h) ** 1.5 * (0.35 + 0.65 * ((y * 7919) % 13) / 13)})`;
      g.fillRect(0, y, w, 1);
    }
  });
  const rs = rand(23);
  for (let i = 0; i < 64; i++) {
    const far = i % 2 ? 1 : -1;
    const len = 110 + rs() * 170;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2 + rs() * 5, len), new THREE.MeshBasicMaterial({ map: shimmer, color: ['#ffd58a', '#bfe3ff', '#ffffff', '#ff9a8a', '#c9a8ff'][i % 5], transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    strip.rotation.x = -Math.PI / 2;
    strip.geometry.translate(0, len / 2, 0);
    if (far < 0) strip.rotation.z = Math.PI;
    const fromIsland = far > 0 && i % 4 === 1 && i > 20;
    if (fromIsland) strip.scale.y = 2.6;
    if (fromIsland) strip.scale.y = 1.1;
    strip.position.set(fromIsland ? 1000 + (i % 24) * 26 : -1100 + Math.floor(i / 2) * 70 + rs() * 30, 0.06, fromIsland ? 380 : far > 0 ? 415 : -465);
    scene.add(strip);
  }
  const fw = makeFireworks(scene, { size: 3 });
  fireworksShow(scene, fw, { from: 6.9, n: 28, x: [500, 1500], y: [100, 190], z: 300, colors: ['#de2910', '#ffffff', '#ffd76a', ctx.car.color, '#ff7ac8'], gap: 0.13 });

  // ------------------------------------------------ the drone show and the field
  // A jumbo jet in the driver's colours, flown by drones: the old landing, over the
  // rooftops and the checkerboard turn, then down the runway ahead of the cars.
  const shape = jetShape();
  const n = shape.length;
  const car = new THREE.Color(ctx.car.color);
  const fin = new THREE.Color(ctx.helmet.c2);
  const cols = [];
  for (const { part } of shape) {
    const c = part === 'stripe' ? car : part === 'fin' ? fin : part === 'red' ? new THREE.Color('#ff3030') : part === 'green' ? new THREE.Color('#33ff77') : new THREE.Color('#eaf4ff');
    cols.push(c.r, c.g, c.b);
  }
  const drones = lightCloud(new Array(n * 3).fill(0), cols, 2.7);
  // The points move every frame, so their bounds from the first frame mean nothing.
  drones.frustumCulled = false;
  scene.add(drones);
  const dpos = drones.geometry.attributes.position;
  const landing = [halo('#ffffff', 12, 0), halo('#ffffff', 12, 0)];
  const beacon = halo('#ff2a2a', 6, 0);
  for (const hh of [...landing, beacon]) scene.add(hh);
  const S = 1.35;
  const rot = new THREE.Matrix4();
  const tmp = new THREE.Vector3();
  const heading = (t) => {
    const [ax, , az] = jetPath(t);
    const [bx, , bz] = jetPath(t + 0.05);
    return Math.atan2(bz - az, bx - ax);
  };
  const placeJet = (t) => {
    const [cx, cy, cz] = jetPath(t);
    const yaw = heading(t);
    // Bank into the turn, the way the jumbos did over Kowloon City.
    const turn = (heading(t + 0.05) - heading(t - 0.05)) / 0.1;
    const roll = clamp(turn * 0.45, -0.6, 0.6);
    rot.makeRotationY(-yaw).multiply(new THREE.Matrix4().makeRotationX(roll));
    for (let i = 0; i < n; i++) {
      const [px, py, pz] = shape[i].p;
      tmp.set(px * S, py * S, pz * S).applyMatrix4(rot);
      dpos.setXYZ(i, cx + tmp.x, cy + tmp.y, cz + tmp.z);
    }
    dpos.needsUpdate = true;
    landing.forEach((hh, k) => {
      tmp.set(9 * S, -2 * S, (k ? 6 : -6) * S).applyMatrix4(rot);
      hh.position.set(cx + tmp.x, cy + tmp.y, cz + tmp.z);
      hh.material.opacity = 0.95;
    });
    tmp.set(-4 * S, 4.6 * S, 0).applyMatrix4(rot);
    beacon.position.set(cx + tmp.x, cy + tmp.y, cz + tmp.z);
    beacon.material.opacity = Math.sin(t * 9) > 0.6 ? 0.95 : 0.1;
    return [cx, cy, cz];
  };

  const field = [{ ...ctx.car, helmet: ctx.helmet }, ...ctx.rivals.slice(0, 6).map((r) => ({ color: r.color, accent: r.accent }))];
  const cars = field.map((c, i) => {
    // The player leads, in the #88 when the career runs it.
    const m = i === 0 ? playerCar(ctx) : makeCar(c);
    scene.add(m);
    m.position.z = i % 2 ? 2.6 : -2.6;
    return { m, gap: i === 0 ? 0 : 7 + i * 7 + (i % 2) * 2 };
  });
  // On the grid until lights out at 4.6 s, then away down the runway.
  const GO = 4.6;
  const leadX = (t) => (t < GO ? START - 10 : t < GO + 1.11 ? START - 10 + 45 * (t - GO) ** 2 : START - 10 + 55.4 + 100 * (t - GO - 1.11));
  const carX = (t, gap) => leadX(t) - gap * (t < GO ? 0.55 : 0.55 + 0.45 * smooth(Math.min(1, (t - GO) / 2)));

  // ------------------------------------------------ the shots
  const fov = (f) => {
    if (camera.fov !== f) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  };
  const look = new THREE.Vector3();
  // A rooftop in Kowloon City: the checkerboard, Lion Rock, and the jet coming over.
  const shot1 = (t) => {
    const tall = camera.aspect < 0.8;
    camera.position.set(...CAM);
    const ahead = jetPath(t + 0.35);
    const w = smooth(seg(t, 0.5, 1.5));
    look.set(lerp(-2150, ahead[0], w), lerp(tall ? 92 : 130, ahead[1], w), lerp(tall ? 230 : 170, ahead[2], w));
    // Never straight up: keep the view below about 55 degrees.
    const dx = look.x - CAM[0];
    const dz = look.z - CAM[2];
    const flat = Math.hypot(dx, dz);
    look.y = Math.min(look.y, CAM[1] + flat * 1.4);
    camera.lookAt(look);
    fov(tall ? 68 : 58);
  };
  // Beside the grid as the lights come on, the jet comes over and the field goes.
  const shot2 = (t) => {
    const tall = camera.aspect < 0.8;
    camera.position.set(lerp(-1114, -1104, seg(t, 2.6, 6.6)), 2.0 + (tall ? 0.6 : 0), 20);
    camera.lookAt(-1210, tall ? 18 : 15, -4);
    fov(tall ? 66 : 52);
  };
  const wide = cameraPath(camera, [
    { t: 6.6, pos: [-1182, 5.5, 18], look: [-950, 12, 0], fov: 50 },
    { t: 8.5, pos: [-1080, 34, 70], look: [-700, 32, -6], fov: 50 },
    { t: 10.4, pos: [-900, 62, 105], look: [-420, 22, 30], fov: 50 },
  ]);
  const tallWide = cameraPath(camera, [
    { t: 6.6, pos: [-1182, 5.5, 18], look: [-950, 14, 0], fov: 64 },
    { t: 8.5, pos: [-1090, 38, 62], look: [-700, 30, -6], fov: 64 },
    { t: 10.4, pos: [-930, 70, 95], look: [-480, 26, 40], fov: 64 },
  ]);
  return {
    duration: 10.4,
    capAt: 7.0,
    cues: [[0.9, 'jet'], [3.0, 'light'], [3.25, 'light'], [3.5, 'light'], [3.75, 'light'], [4.0, 'light'], [GO, 'go'], [GO + 0.5, 'go'], [7.2, 'win']],
    update(t, dt) {
      placeJet(t);
      for (const r of reds) r.l.material.opacity = t >= r.on && t < GO ? 0.95 : 0;
      for (const c of cars) {
        const x = carX(t, c.gap);
        c.m.position.x = x;
        c.m.userData.spin(x);
      }
      // The lead-in lights run towards the runway, one after another.
      const k = Math.floor(t * 14) % LEAD;
      for (let i = 0; i < LEAD; i++) leadCol.setXYZ(i, ...(i === k || i === (k + 1) % LEAD ? [1, 1, 1] : [0.25, 0.22, 0.18]));
      leadCol.needsUpdate = true;
      clothes.forEach((c, i) => (c.rotation.x = Math.sin(t * 2.3 + i * 0.9) * 0.18));
      boat.position.z = 150 - t * 2.5;
      boat.position.y = Math.sin(t * 1.3) * 0.25;
      ferry.position.x = -640 + t * 5;
      sampans.forEach((b, i) => (b.position.y = Math.sin(t * 1.6 + i) * 0.2));
      city.update(t);
      lasers.update(t);
      fw.update(t, dt);
      if (t < 2.6) shot1(t);
      else if (t < 6.6) shot2(t);
      else (camera.aspect < 0.8 ? tallWide : wide)(t);
      dome.position.copy(camera.position);
    },
  };
}

// ------------------------------------------------------------------ Japan: Suzuka in spring

function sakura(seed) {
  const g = new THREE.Group();
  const r = rand(seed);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 4, 7), mat('#4a3426', { rough: 1, flat: true }));
  trunk.position.y = 2;
  g.add(trunk);
  const pinks = ['#f7c6d9', '#f4b6cf', '#fbd7e5', '#efa9c4'];
  for (let i = 0; i < 6; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 + r() * 1.1, 0), mat(pinks[i % 4], { rough: 0.9, flat: true }));
    blob.position.set((r() - 0.5) * 3, 4.6 + r() * 1.8, (r() - 0.5) * 3);
    g.add(blob);
  }
  return g;
}

function ferrisWheel(radius = 22, cols = ['#ff7a8a', '#ffd166', '#7bd3ff', '#9be58a', '#c79bff', '#ffffff']) {
  const g = new THREE.Group();
  const steel = mat('#e9edf2', { rough: 0.4, metal: 0.5 });
  const wheel = new THREE.Group();
  wheel.position.y = radius + 4;
  g.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.35, 6, 64), steel));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.2, 6, 64), steel));
  const N = 24;
  const cars = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, radius, 0.12), steel);
    spoke.position.set(Math.cos(a) * radius / 2, Math.sin(a) * radius / 2, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheel.add(spoke);
    const gond = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 1.4), mat(cols[i % cols.length], { rough: 0.5, emissive: cols[i % cols.length], glow: 0.25 }));
    wheel.add(gond);
    cars.push({ gond, a });
    const bulb = halo(cols[i % cols.length], 1.6, 0.9);
    bulb.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0.4);
    wheel.add(bulb);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 16), steel);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (const z of [-1.2, 1.2]) for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, radius + 6, 0.6), steel);
    leg.position.set(s * 6, (radius + 4) / 2, z);
    leg.rotation.z = s * 0.24;
    g.add(leg);
  }
  g.userData.update = (t) => {
    wheel.rotation.z = t * 0.06;
    for (const c of cars) {
      c.gond.position.set(Math.cos(c.a) * radius, Math.sin(c.a) * radius - 1.2, 0);
      c.gond.rotation.z = -wheel.rotation.z;
    }
  };
  return g;
}

export function jp({ scene, camera }, ctx) {
  sky(scene, { top: '#3d5d9a', mid: '#f4a983', bottom: '#8a6276', sun: [0.55, 0.1, -1], sunColor: '#ffbf8a', fog: ['#d9a088', 90, 900] });
  lights(scene, { sky: '#ffd6c2', ground: '#3b4a2a', amb: 1.2, sun: '#ffc79a', sunI: 2.2, sunPos: [60, 25, -100] });
  ground(scene, '#557f3c');
  scene.add(makeTrack({ length: 1000, width: 14 }));
  // Mount Fuji far away, with its snow cap.
  const fuji = new THREE.Mesh(new THREE.ConeGeometry(300, 170, 9), mat('#56658a', { rough: 1, flat: true }));
  fuji.position.set(-260, 85, -820);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(300 * (52 / 170), 52, 9), mat('#f4f1f6', { rough: 1, flat: true }));
  cap.position.set(-260, 170 - 26 + 0.5, -820);
  scene.add(fuji, cap, makeHills({ count: 9, width: 1200, z: -500, heights: [30, 70], color: '#5f6f86', seed: 8 }));
  const wheel = ferrisWheel(24);
  wheel.position.set(70, 0, -90);
  scene.add(wheel);
  // A torii by the track.
  const torii = new THREE.Group();
  const red = mat('#d6452b', { rough: 0.6 });
  for (const x of [-3.6, 3.6]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 9, 12), red);
    p.position.set(x, 4.5, 0);
    torii.add(p);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 0.5), red);
  nuki.position.y = 7;
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.55, 0.85), red);
  shimaki.position.y = 8.6;
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.45, 1.05), mat('#1d1b1b'));
  kasagi.position.y = 9.1;
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.4), red);
  strut.position.y = 7.9;
  torii.add(nuki, shimaki, kasagi, strut);
  torii.position.set(-18, 0, -13);
  torii.rotation.y = 0.15;
  scene.add(torii);
  const r = rand(5);
  for (let i = 0; i < 18; i++) {
    const tree = sakura(i + 1);
    tree.position.set(-70 + i * 9 + r() * 4, 0, -16 - r() * 18);
    tree.scale.setScalar(0.9 + r() * 0.5);
    scene.add(tree);
  }
  const crowd = makeCrowd({ rows: 9, cols: 90, colors: ['#ffffff', '#bc002d', '#ffffff', '#1d3b8b', ctx.car.color, '#f2c230'], flagColors: ['#ffffff', '#bc002d'], flags: 0.3, seed: 12 });
  crowd.position.set(0, 0, 12);
  scene.add(crowd);
  const hinomaru = makeFlag((g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#bc002d';
    g.beginPath();
    g.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2);
    g.fill();
  }, { w: 4.5, h: 3, pole: 10 });
  hinomaru.position.set(-30, 0, 10);
  scene.add(hinomaru);
  const me = playerCar(ctx);
  me.position.set(-140, 0, -2.5);
  scene.add(me);
  const petals = makeFalling(scene, { count: 600, colors: ['#ffd1e0', '#ffc0d6', '#ffe6ef', '#f7b3cc'], center: [-10, 12, -6], area: [45, 6, 22], speed: 1.1, drift: 1.8, shape: 'petal', size: [0.28, 0.28], unlit: true });
  const fw = makeFireworks(scene, { size: 2.4 });
  fireworksShow(scene, fw, { from: 3.6, n: 12, x: [-60, 120], y: [55, 85], z: -120, colors: ['#ff9ec4', '#ffd76a', '#9ad0ff', '#ffffff', ctx.car.color], gap: 0.38, seed: 9 });
  const shot2 = cameraPath(camera, [
    { t: 3.6, pos: [-6, 9, 44], look: [-10, 18, -100], fov: 46 },
    { t: 8.6, pos: [8, 15, 52], look: [-30, 34, -220], fov: 48 },
  ]);
  return {
    duration: 8.6,
    capAt: 3.4,
    cues: [],
    update(t, dt) {
      const x = -140 + t * 70;
      me.position.x = x;
      me.userData.spin(x);
      wheel.userData.update(t);
      hinomaru.userData.update(t, 5, 0.3);
      crowd.userData.update(t, t > 1.6 ? 1 : 0.4);
      petals.update(t);
      fw.update(t, dt);
      if (t < 3.6) {
        camera.position.set(lerp(-4, 2, t / 3.6), 1.4, -9);
        camera.lookAt(clamp(x, -40, 40), 1.4, 0);
        if (camera.fov !== 38) {
          camera.fov = 38;
          camera.updateProjectionMatrix();
        }
      } else shot2(t);
    },
  };
}

// ------------------------------------------------------------------ Korea: the Han river at night

function taegukgi(g, w, h) {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R = h * 0.25;
  g.save();
  g.translate(cx, cy);
  g.rotate(-Math.atan2(2, 3));
  g.fillStyle = '#0047a0';
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#cd2e3a';
  g.beginPath();
  g.arc(0, 0, R, Math.PI, 0);
  g.fill();
  g.beginPath();
  g.arc(-R / 2, 0, R / 2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0047a0';
  g.beginPath();
  g.arc(R / 2, 0, R / 2, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // The four trigrams, drawn as bars along the diagonals.
  const tri = (angle, pattern) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(angle);
    g.fillStyle = '#000000';
    pattern.forEach((broken, i) => {
      const y = R * 1.55 + i * R * 0.24;
      if (broken) {
        g.fillRect(-R * 0.5, y, R * 0.45, R * 0.15);
        g.fillRect(R * 0.05, y, R * 0.45, R * 0.15);
      } else g.fillRect(-R * 0.5, y, R, R * 0.15);
    });
    g.restore();
  };
  const a = Math.atan2(2, 3);
  tri(-Math.PI / 2 - a + Math.PI, [0, 0, 0]);
  tri(Math.PI / 2 - a + Math.PI, [1, 1, 1]);
  tri(-Math.PI / 2 + a, [1, 0, 1]);
  tri(Math.PI / 2 + a, [0, 1, 0]);
}

// The cheer: "Dae-han-min-guk!" then clap clap, clap clap clap. Returns 0..1 for how high everyone is.
const CLAPS = [1.25, 1.5, 1.85, 2.02, 2.19];
function chant(t) {
  const u = t % 2.4;
  if (u < 1.0) return Math.max(0, Math.sin((u / 1.0) * Math.PI)) * 1.6;
  let b = 0;
  for (const c of CLAPS) b = Math.max(b, Math.max(0, 1 - Math.abs(u - c) / 0.08) * 0.5);
  return b;
}

export function kr({ scene, camera }, ctx) {
  sky(scene, { top: '#04050d', mid: '#171c46', bottom: '#0b0d1c', stars: 220, fog: ['#10142e', 180, 1000] });
  scene.add(new THREE.HemisphereLight('#5a62c8', '#140a0a', 0.8));
  // Floodlights on the riverside crowd, from the water and from behind.
  const front = new THREE.SpotLight('#ffe6d6', 600, 70, 0.75, 0.5, 1.2);
  front.position.set(0, 16, -6);
  front.target.position.set(0, 2, 18);
  const back = new THREE.PointLight('#ffd2b0', 200, 26, 1.4);
  back.position.set(0, 10, 30);
  scene.add(front, front.target, back);
  const river = makeWater('#070f24', 3000, 0.86);
  scene.add(river);
  const city = new THREE.Group();
  city.add(makeSkyline({ count: 56, width: 560, depth: 30, heights: [12, 56], seed: 31, lit: 0.5, cool: '#cfe6ff' }));
  const lotte = taper(12, 2.5, 190, 33, '#18202c', 0.55);
  lotte.position.x = 75;
  city.add(lotte, outline(lotte, '#bfe1ff'));
  const crown = halo('#e8f6ff', 12, 0.8);
  crown.position.set(75, 192, 0);
  city.add(crown);
  city.position.z = -190;
  scene.add(city);
  const refl = mirror(city, 0.28);
  refl.position.z = -190;
  scene.add(refl);
  // Namsan and N Seoul Tower, its observation deck changing colour.
  const namsan = new THREE.Mesh(new THREE.ConeGeometry(110, 70, 9), mat('#0b1220', { rough: 1, flat: true }));
  namsan.position.set(-110, 35, -330);
  scene.add(namsan);
  const tower = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.8, 44, 12), mat('#d8dde6', { rough: 0.5 }));
  stem.position.y = 22;
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 5.5, 7, 20), new THREE.MeshBasicMaterial({ color: '#7ad7ff', fog: false }));
  pod.position.y = 46;
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 34, 6), mat('#d8dde6'));
  ant.position.y = 66;
  const tip = halo('#ff4d4d', 4, 0.9);
  tip.position.y = 84;
  tower.add(stem, pod, ant, tip);
  tower.position.set(-110, 68, -330);
  scene.add(tower);
  // Banpo Bridge and its rainbow fountain.
  const bridge = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(700, 2, 12), mat('#2b3140', { rough: 0.7 }));
  deck.position.y = 7;
  bridge.add(deck);
  for (let x = -330; x <= 330; x += 30) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7, 6), mat('#2b3140'));
    pier.position.set(x, 3.5, 0);
    bridge.add(pier);
  }
  bridge.position.z = -80;
  scene.add(bridge);
  const JETS = 70;
  const PER = 40;
  const fpos = new Float32Array(JETS * PER * 3);
  const fcol = new Float32Array(JETS * PER * 3);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  fg.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
  const fountain = new THREE.Points(fg, new THREE.PointsMaterial({ size: 1.7, map: dot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(fountain);
  const hue = new THREE.Color();
  const updateFountain = (t) => {
    for (let j = 0; j < JETS; j++) {
      const x = -300 + j * (600 / JETS);
      for (let k = 0; k < PER; k++) {
        const u = (k / PER + t * 0.5) % 1;
        const i = (j * PER + k) * 3;
        fpos[i] = x;
        fpos[i + 1] = 6.4 + 4 * u - 10.4 * u * u;
        fpos[i + 2] = -73.5 + 16 * u;
        hue.setHSL(((x + 300) / 600 + t * 0.08) % 1, 1, 0.5);
        fcol[i] = hue.r;
        fcol[i + 1] = hue.g;
        fcol[i + 2] = hue.b;
      }
    }
    fg.attributes.position.needsUpdate = true;
    fg.attributes.color.needsUpdate = true;
  };
  // The riverside: the red crowd, neon behind them.
  const park = new THREE.Mesh(new THREE.PlaneGeometry(400, 80), mat('#10180f', { rough: 1 }));
  park.rotation.x = -Math.PI / 2;
  park.position.set(0, 0.05, 40);
  scene.add(park);
  const crowd = makeCrowd({ rows: 8, cols: 54, colors: ['#d7141f', '#c10f1a', '#e63a3a', '#d7141f', '#ffffff'], flagColors: ['#ffffff'], flags: 0.22, seed: 21 });
  crowd.position.set(0, 0.05, 14);
  scene.add(crowd);
  const flag = makeFlag(taegukgi, { w: 4.5, h: 3, pole: 9 });
  flag.position.set(-11, 0, 12);
  scene.add(flag);
  const flag2 = makeFlag(taegukgi, { w: 4.5, h: 3, pole: 9 });
  flag2.position.set(13, 0, 13);
  scene.add(flag2);
  const r = rand(14);
  const words = ['치킨', 'PC방', '노래방', '호프', '편의점', '떡볶이'];
  const signs = [];
  for (let i = 0; i < 9; i++) {
    const h = 14 + r() * 20;
    const b = new THREE.Mesh(new THREE.BoxGeometry(9, h, 8), new THREE.MeshLambertMaterial({ color: '#151826', emissive: '#ffffff', emissiveMap: windowsTexture(60 + i, { lit: 0.5 }) }));
    b.position.set(-44 + i * 11, h / 2, 46);
    scene.add(b);
    const sign = neonSign(words[i % words.length], NEON[i % NEON.length], { w: 6, h: 2.2 });
    sign.position.set(-44 + i * 11, 6 + r() * (h - 9), 41.9);
    sign.rotation.y = Math.PI;
    scene.add(sign);
    signs.push(sign);
  }
  const fw = makeFireworks(scene, { size: 2.6 });
  fireworksShow(scene, fw, { from: 3.4, n: 16, x: [-140, 140], y: [50, 90], z: -120, colors: ['#ffd76a', '#ffffff', '#cd2e3a', '#4a8bff', ctx.car.color], gap: 0.3, seed: 6 });
  const shot1 = cameraPath(camera, [
    { t: 0, pos: [-3, 2.4, 3], look: [0, 3.2, 20], fov: 46 },
    { t: 3.4, pos: [3, 3, 5], look: [0, 3.6, 20], fov: 42 },
  ]);
  const shot2 = cameraPath(camera, [
    { t: 3.4, pos: [0, 10, 32], look: [0, 14, -80], fov: 48 },
    { t: 8.8, pos: [10, 18, 40], look: [-30, 34, -220], fov: 50 },
  ]);
  const cues = [];
  for (const k of [0, 1]) for (const c of CLAPS) cues.push([0.3 + k * 2.4 + c, 'clap']);
  return {
    duration: 8.8,
    capAt: 3.0,
    cues,
    update(t, dt) {
      const beat = chant(Math.max(0, t - 0.3));
      crowd.userData.update(t, 1, beat);
      flag.userData.update(t, 5, 0.3);
      flag2.userData.update(t + 1, 5, 0.3);
      updateFountain(t);
      pod.material.color.setHSL((t * 0.08) % 1, 0.8, 0.6);
      for (const s of signs) s.material.color.setScalar(Math.sin(t * 19 + s.userData.flicker * 5) > 0.97 ? 0.35 : 1);
      fw.update(t, dt);
      (t < 3.4 ? shot1 : shot2)(t);
    },
  };
}

// ------------------------------------------------------------------ Taiwan: sky lanterns and Taipei 101

function taipei101() {
  const g = new THREE.Group();
  const lines = [];
  const add = (mesh) => {
    g.add(mesh);
    const l = outline(mesh, '#7affd6');
    g.add(l);
    lines.push(l);
  };
  const base = new THREE.Mesh(new THREE.CylinderGeometry(13, 16, 36, 4), new THREE.MeshLambertMaterial({ color: '#16202a', emissive: '#ffffff', emissiveMap: windowsTexture(101, { lit: 0.45, cool: '#bfffe8' }) }));
  base.rotation.y = Math.PI / 4;
  base.position.y = 18;
  add(base);
  let y = 36;
  for (let i = 0; i < 8; i++) {
    const seg8 = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 9.5, 16, 4), new THREE.MeshLambertMaterial({ color: '#16202a', emissive: '#ffffff', emissiveMap: windowsTexture(102 + i, { lit: 0.5, cool: '#bfffe8' }) }));
    seg8.rotation.y = Math.PI / 4;
    seg8.position.y = y + 8;
    add(seg8);
    y += 16;
  }
  for (const [rb, rt, h] of [[7, 5, 8], [4.5, 3, 7], [2.5, 1.6, 6]]) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 4), mat('#1d2832'));
    top.rotation.y = Math.PI / 4;
    top.position.y = y + h / 2;
    add(top);
    y += h;
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.8, 34, 6), mat('#d8dde6'));
  spire.position.y = y + 17;
  g.add(spire);
  const tip = halo('#ff4d4d', 6, 0.9);
  tip.position.y = y + 35;
  g.add(tip);
  g.userData.lines = lines;
  g.userData.height = y + 35;
  return g;
}

export function tw({ scene, camera }, ctx) {
  sky(scene, { top: '#050816', mid: '#1f2554', bottom: '#2a1f3a', stars: 320, fog: ['#1a1830', 140, 1000] });
  scene.add(new THREE.HemisphereLight('#6a66c8', '#1a1008', 0.55));
  const warm = new THREE.PointLight('#ffb35a', 60, 40, 1.4);
  warm.position.set(0, 6, 6);
  scene.add(warm);
  ground(scene, '#0e1410');
  scene.add(makeHills({ count: 8, width: 900, z: -230, heights: [22, 48], color: '#0e1322', seed: 2 }));
  scene.add(makeHills({ count: 10, width: 700, z: -100, heights: [10, 24], color: '#121a2a', seed: 3 }));
  const t101 = taipei101();
  t101.position.set(60, 0, -330);
  scene.add(t101);
  const city = makeSkyline({ count: 40, width: 260, depth: 30, heights: [6, 26], seed: 51, lit: 0.6 });
  city.position.set(60, 0, -315);
  scene.add(city);
  // A little village street with paper lanterns strung across it.
  const r = rand(4);
  const wall = mat('#3a332c', { rough: 0.9 });
  const roofM = mat('#4a2a22', { rough: 0.9, flat: true });
  for (let i = 0; i < 10; i++) {
    const h = 3.5 + r() * 2.5;
    const house = new THREE.Mesh(new THREE.BoxGeometry(6, h, 5), wall);
    house.position.set(-36 + i * 8, h / 2, -22 - r() * 6);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.4, 2, 4), roofM);
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = 0.8;
    roof.position.set(house.position.x, h + 1, house.position.z);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1), glowMat('#ffc070'));
    win.position.set(house.position.x + (r() - 0.5) * 2, h * 0.55, house.position.z + 2.51);
    scene.add(house, roof, win);
  }
  for (let i = 0; i < 18; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), glowMat('#e8302a'));
    l.scale.y = 1.25;
    l.position.set(-30 + i * 3.6, 7 + Math.sin(i * 0.9) * 0.5, -16);
    scene.add(l, at(halo('#ff5a3a', 2.2, 0.5), l.position.x, l.position.y, l.position.z));
  }
  // The people letting their lanterns go.
  const people = [0, 1, 2, 3, 4].map((i) => {
    const f = makeFigure({ suit: [ctx.car.color, '#f2efe8', '#2b4fa8', '#e8b04a', '#3d7f3c'][i], head: '#e9dccb', hair: ['#1b1b1b', '#3d2a1a', '#2a1d14', '#1b1b1b', '#6b4a2b'][i] });
    f.position.set(-5 + i * 2.5, 0, 2 + (i % 2) * 1.5);
    f.rotation.y = -Math.PI / 2 + (i - 2) * 0.15;
    scene.add(f);
    return f;
  });
  // Lanterns: one per person (the first carries the number) and hundreds rising from the valley.
  const paper = (text) => canvasTexture(64, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffe6a8');
    gr.addColorStop(1, '#ff9a3a');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    if (text) {
      g.fillStyle = '#c0121a';
      g.font = '900 26px "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif';
      g.textAlign = 'center';
      g.fillText('加油', w / 2, 40);
      g.font = '900 italic 24px Saira, sans-serif';
      g.fillText(text, w / 2, 74);
    }
  });
  const heroes = people.map((p, i) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.42, 1.2, 4, 1), new THREE.MeshBasicMaterial({ map: paper(i === 0 ? `#${ctx.number}` : ''), fog: false }));
    l.rotation.y = Math.PI / 4;
    const glow = halo('#ffad55', 3.2, 0.55);
    scene.add(l, glow);
    return { l, glow, p, at: 1.0 + i * 0.25, sp: 1.6 + i * 0.12, ph: i };
  });
  const N = 320;
  const lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.38, 1, 4, 1), new THREE.MeshBasicMaterial({ color: '#ffb04d', fog: false }), N);
  const gpos = new Float32Array(N * 3);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
  const glows = new THREE.Points(gg, new THREE.PointsMaterial({ size: 3, map: dot(), color: '#ff9a3a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const fly = Array.from({ length: N }, () => ({ x: (r() - 0.5) * 260, y: r() * 70, z: -10 - r() * 200, sp: 1 + r() * 1.8, ph: r() * 6 }));
  scene.add(lanterns, glows);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0));
  const one = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  const fw = makeFireworks(scene, { size: 3.2 });
  const top = t101.userData.height;
  const T = t101.position;
  for (let i = 0; i < 18; i++) fw.launch(2.4 + i * 0.3, [T.x + (i % 2 ? 1 : -1) * (16 + (i % 3) * 7), 50 + ((i * 37) % Math.round(top - 60)), T.z + 6], ['#ffd76a', '#ff4d4d', '#ffffff', ctx.car.color][i % 4]);
  const shot1 = cameraPath(camera, [
    { t: 0, pos: [3, 1.6, 13], look: [0, 2.6, 0], fov: 46 },
    { t: 3.2, pos: [2, 2.2, 14], look: [0, 14, -10], fov: 48 },
  ]);
  const shot2 = cameraPath(camera, [
    { t: 3.2, pos: [-6, 7, 26], look: [30, 60, -330], fov: 46 },
    { t: 8.8, pos: [-14, 12, 42], look: [45, 95, -330], fov: 48 },
  ]);
  return {
    duration: 8.8,
    capAt: 3.2,
    cues: [],
    update(t, dt) {
      heroes.forEach((h) => {
        const up = Math.max(0, t - h.at);
        const hand = h.p.position;
        h.l.position.set(hand.x + Math.sin(up * 0.8 + h.ph) * up * 0.3, 2.6 + up * h.sp + up * up * 0.25, hand.z + Math.cos(up * 0.6 + h.ph) * up * 0.2);
        h.glow.position.copy(h.l.position);
        h.p.userData.arms.forEach((a) => (a.rotation.x = up > 0 ? -2.7 + Math.min(1.6, up) : -2.9));
      });
      fly.forEach((f, i) => {
        const y = (f.y + t * f.sp) % 90;
        v.set(f.x + Math.sin(t * 0.4 + f.ph) * 1.5, y, f.z);
        m4.compose(v, q, one);
        lanterns.setMatrixAt(i, m4);
        gpos[i * 3] = v.x;
        gpos[i * 3 + 1] = v.y;
        gpos[i * 3 + 2] = v.z;
      });
      lanterns.instanceMatrix.needsUpdate = true;
      gg.attributes.position.needsUpdate = true;
      t101.userData.lines.forEach((l, i) => l.material.color.setHSL((0.42 + t * 0.05 + i * 0.01) % 1, 0.9, 0.6));
      fw.update(t, dt);
      (t < 3.2 ? shot1 : shot2)(t);
    },
  };
}

// ------------------------------------------------------------------ Macau: the Guia Circuit at night

export function mo({ scene, camera }, ctx) {
  sky(scene, { top: '#05060f', mid: '#1d1a44', bottom: '#120f22', stars: 150, fog: ['#141230', 140, 1000] });
  scene.add(new THREE.HemisphereLight('#6a64c8', '#140c08', 0.7));
  ground(scene, '#16171d');
  scene.add(makeTrack({ length: 900, width: 11, color: '#26272d' }));
  // Armco, catch fencing and floodlights.
  const steel = mat('#b9bec8', { metal: 0.7, rough: 0.35 });
  for (const z of [-6.3, 6.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(900, 0.5, 0.2), steel);
    rail.position.set(0, 0.7, z);
    scene.add(rail);
  }
  const fenceTex = canvasTexture(64, 64, (g) => {
    g.strokeStyle = 'rgba(210,215,225,.75)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(64, 64);
    g.moveTo(64, 0);
    g.lineTo(0, 64);
    g.stroke();
  });
  fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping;
  fenceTex.repeat.set(300, 2);
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(900, 4.5), new THREE.MeshBasicMaterial({ map: fenceTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  fence.position.set(0, 3, 6.6);
  scene.add(fence);
  for (let x = -180; x <= 180; x += 40) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 14, 6), steel);
    pole.position.set(x, 7, -9);
    const pool = new THREE.PointLight('#fff1d8', 220, 40, 1.5);
    pool.position.set(x, 12, -6);
    scene.add(pole, pool, at(halo('#fff3d6', 5, 0.7), x, 14, -9));
  }
  scene.add(new THREE.AmbientLight('#ffe9c8', 0.4));
  neonStreet(scene, { words: ['葡撻', '杏仁餅', '酒店', '茶餐廳', '豬扒包', '當舖'], z0: -60, z1: -14, half: 30, seed: 7 });
  // Grand Lisboa, Macau Tower and the Guia lighthouse.
  const lisboa = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c99a2e', { emissive: '#ffb733', glow: 0.7, metal: 0.4 }));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 84, 10), new THREE.MeshLambertMaterial({ color: '#3a2c14', emissive: '#ffffff', emissiveMap: windowsTexture(88, { lit: 0.7, warm: '#ffd36b' }) }));
  body.position.y = 52;
  const crownL = new THREE.Mesh(new THREE.CylinderGeometry(24, 7, 44, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#ffc94a', side: THREE.DoubleSide, wireframe: true, fog: false }));
  crownL.position.y = 116;
  const ball = halo('#ffe08a', 26, 0.6);
  ball.position.y = 120;
  lisboa.add(dome, body, crownL, ball);
  lisboa.position.set(50, 0, -170);
  scene.add(lisboa);
  const mtower = new THREE.Group();
  const mstem = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5, 150, 12), mat('#c9ced8', { rough: 0.5, emissive: '#3a4a66', glow: 0.6 }));
  mstem.position.y = 75;
  const mpod = new THREE.Mesh(new THREE.CylinderGeometry(11, 9.5, 9, 24), new THREE.MeshLambertMaterial({ color: '#202a3a', emissive: '#ffffff', emissiveMap: windowsTexture(89, { lit: 0.8, cool: '#bfe3ff' }) }));
  mpod.position.y = 140;
  const mring = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.4, 6, 40), glowMat('#7fd6ff'));
  mring.rotation.x = Math.PI / 2;
  mring.position.y = 145;
  const mmast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 44, 6), mat('#c9ced8', { emissive: '#3a4a66', glow: 0.6 }));
  mmast.position.y = 166;
  const mtip = halo('#ff4d4d', 4, 0.9);
  mtip.position.y = 189;
  mtower.add(mstem, mpod, mring, mmast, mtip);
  mtower.position.set(-75, 0, -260);
  scene.add(mtower);
  const hill = new THREE.Mesh(new THREE.ConeGeometry(80, 60, 9), mat('#0d1418', { rough: 1, flat: true }));
  hill.position.set(-10, 30, -380);
  const house = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 14, 10), mat('#f2f2ee', { rough: 0.6 }));
  house.position.set(-10, 67, -380);
  const lamp = halo('#fff6cc', 5, 0.95);
  lamp.position.set(-10, 75, -380);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 9, 260, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.geometry.translate(0, 130, 0);
  beam.rotation.z = Math.PI / 2;
  const beamHolder = new THREE.Group();
  beamHolder.position.set(-10, 75, -380);
  beamHolder.add(beam);
  scene.add(hill, house, lamp, beamHolder);
  const me = playerCar(ctx);
  me.position.set(-60, 0, 3.5);
  scene.add(me);
  const sparks = makePuffs(scene, { color: '#ffb347', life: 0.35, size: 0.6, additive: true, max: 200 });
  for (let i = 0; i < 60; i++) sparks.emit(0.6 + i * 0.03, [0, 0.1, 3.5], [-12, 2, 0], 1, 2);
  const fw = makeFireworks(scene, { size: 2.8 });
  fireworksShow(scene, fw, { from: 3.2, n: 16, x: [-120, 140], y: [60, 110], z: -230, colors: ['#ffd76a', '#ffffff', '#3cd28a', '#ff6b6b', ctx.car.color], gap: 0.32, seed: 10 });
  const shot2 = cameraPath(camera, [
    { t: 3.3, pos: [-6, 10, 18], look: [-10, 50, -220], fov: 50 },
    { t: 8.8, pos: [6, 20, 30], look: [-20, 75, -260], fov: 52 },
  ]);
  return {
    duration: 8.8,
    capAt: 3.2,
    cues: [],
    update(t, dt) {
      const x = -62 + t * 50;
      me.position.x = x;
      me.userData.spin(x);
      // Sparks follow the car as it scrapes along.
      sparks.update(t, dt);
      if (t < 2.6) for (let i = 0; i < 2; i++) sparks.emit(t, [x - 1.8, 0.1, 3.5 + (Math.random() - 0.5)], [-10, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3], 1, 1.5);
      beamHolder.rotation.y = t * 1.2;
      crownL.rotation.y = t * 0.2;
      fw.update(t, dt);
      if (t < 3.3) {
        camera.position.set(8, 0.9, -5);
        camera.lookAt(clamp(x, -30, 60), 1, 3);
        if (camera.fov !== 36) {
          camera.fov = 36;
          camera.updateProjectionMatrix();
        }
      } else shot2(t);
    },
  };
}

// ------------------------------------------------------------------ anywhere else: the home grandstand

const STRIPES = {
  v: { FR: ['#0055a4', '#ffffff', '#ef4135'], IT: ['#009246', '#ffffff', '#ce2b37'], BE: ['#000000', '#fae042', '#ed2939'] },
  h: {
    DE: ['#000000', '#dd0000', '#ffce00'], NL: ['#ae1c28', '#ffffff', '#21468b'], AT: ['#ed2939', '#ffffff', '#ed2939'], HU: ['#ce2939', '#ffffff', '#477050'],
    PL: ['#ffffff', '#dc143c'], CO: ['#fcd116', '#fcd116', '#003893', '#ce1126'], TH: ['#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'],
    AR: ['#74acdf', '#ffffff', '#74acdf'], IN: ['#ff9933', '#ffffff', '#138808'],
  },
  cross: { DK: ['#c8102e', '#ffffff'], SE: ['#006aa7', '#fecc00'], FI: ['#ffffff', '#002f6c'] },
};

// The flag drawn on a canvas, for the countries whose flag is stripes or a cross.
export function flagDrawer(nat) {
  if (STRIPES.v[nat]) return (g, w, h) => STRIPES.v[nat].forEach((c, i, a) => ((g.fillStyle = c), g.fillRect((i * w) / a.length, 0, w / a.length + 1, h)));
  if (STRIPES.h[nat]) {
    return (g, w, h) => {
      STRIPES.h[nat].forEach((c, i, a) => ((g.fillStyle = c), g.fillRect(0, (i * h) / a.length, w, h / a.length + 1)));
      if (nat === 'AR') ((g.fillStyle = '#f6b40e'), g.beginPath(), g.arc(w / 2, h / 2, h * 0.1, 0, 7), g.fill());
      if (nat === 'IN') ((g.strokeStyle = '#000080'), (g.lineWidth = 3), g.beginPath(), g.arc(w / 2, h / 2, h * 0.13, 0, 7), g.stroke());
    };
  }
  if (STRIPES.cross[nat]) {
    const [bg, fg] = STRIPES.cross[nat];
    return (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.fillRect(w * 0.3, 0, h * 0.2, h);
      g.fillRect(0, h * 0.4, w, h * 0.2);
    };
  }
  if (nat === 'CH') return (g, w, h) => ((g.fillStyle = '#da291c'), g.fillRect(0, 0, w, h), (g.fillStyle = '#fff'), g.fillRect(w / 2 - 10, h / 2 - 34, 20, 68), g.fillRect(w / 2 - 34, h / 2 - 10, 68, 20));
  if (nat === 'BR') {
    return (g, w, h) => {
      g.fillStyle = '#009c3b';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffdf00';
      g.beginPath();
      g.moveTo(w / 2, 10);
      g.lineTo(w - 14, h / 2);
      g.lineTo(w / 2, h - 10);
      g.lineTo(14, h / 2);
      g.fill();
      g.fillStyle = '#002776';
      g.beginPath();
      g.arc(w / 2, h / 2, h * 0.24, 0, 7);
      g.fill();
    };
  }
  if (nat === 'JP') return (g, w, h) => ((g.fillStyle = '#fff'), g.fillRect(0, 0, w, h), (g.fillStyle = '#bc002d'), g.beginPath(), g.arc(w / 2, h / 2, h * 0.3, 0, 7), g.fill());
  if (nat === 'KR') return taegukgi;
  return null;
}

export function home({ scene, camera }, ctx) {
  const colors = FLAG_COLORS[ctx.nat] || ['#e10600', '#ffffff', '#1d3b8b'];
  sky(scene, { top: '#3f78c9', mid: '#b5d6f2', bottom: '#8aa0b0', sun: [0.4, 0.45, -1], sunColor: '#fff3d0', fog: ['#b9cde0', 120, 900] });
  lights(scene, { sky: '#dbeaff', ground: '#3b4a2a', amb: 1.3, sun: '#fff1d6', sunI: 2.4, sunPos: [40, 60, -60] });
  ground(scene, '#4f7d3a');
  scene.add(makeTrack({ length: 1000, width: 15 }));
  const crowd = makeCrowd({ rows: 12, cols: 110, colors: [...colors, ...colors, '#ffffff'], flagColors: colors, flags: 0.4, seed: 17 });
  crowd.position.set(0, 0, 12);
  scene.add(crowd);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(84, 0.6, 16), mat('#dfe3ea', { rough: 0.6 }));
  roof.position.set(0, 13, 18);
  scene.add(roof);
  for (const x of [-40, -13, 13, 40]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 13, 0.6), mat('#9aa1ad'));
    col.position.set(x, 6.5, 25.5);
    scene.add(col);
  }
  const draw = flagDrawer(ctx.nat);
  const flags = [];
  if (draw) {
    for (const x of [-24, 0, 24]) {
      const f = makeFlag(draw, { w: 5, h: 3.3, pole: 6 });
      f.position.set(x, 13.3, 12);
      scene.add(f);
      flags.push(f);
    }
  }
  // Coloured smoke flares in the stands.
  const flares = colors.map((c) => makePuffs(scene, { color: c, life: 3, size: 4, max: 60 }));
  flares.forEach((p, i) => {
    for (let k = 0; k < 40; k++) p.emit(0.5 + k * 0.18, [-30 + i * 22 + (k % 3) * 6, 4 + (k % 4), 16 + (k % 2) * 4], [0.6, 2.2, -0.6], 1, 0.6);
  });
  const me = playerCar(ctx);
  scene.add(me);
  const glove = new THREE.Group();
  const gl = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), mat('#1b1b20'));
  gl.position.y = 0.3;
  glove.add(gl);
  glove.position.set(-0.05, 1.05, 0.28);
  me.add(glove);
  const confetti = makeFalling(scene, { count: 500, colors, center: [0, 14, 4], area: [30, 4, 8], start: 2.4, speed: 2, size: [0.3, 0.12] });
  const fw = makeFireworks(scene, { size: 3.4, count: 120 });
  fireworksShow(scene, fw, { from: 3, n: 10, x: [-60, 60], y: [40, 60], z: 60, colors, gap: 0.45, seed: 13 });
  const shot2 = cameraPath(camera, [
    { t: 3.4, pos: [6, 3, -16], look: [0, 6, 14], fov: 46 },
    { t: 8.4, pos: [-10, 9, -26], look: [0, 10, 14], fov: 50 },
  ]);
  return {
    duration: 8.4,
    capAt: 2.8,
    cues: [],
    update(t, dt) {
      const x = -60 + t * 14;
      me.position.set(x, 0, -3);
      me.userData.spin(x);
      glove.rotation.x = Math.sin(t * 6) * 0.6;
      crowd.userData.update(t, 1);
      flags.forEach((f, i) => f.userData.update(t + i, 5, 0.3));
      flares.forEach((p) => p.update(t, dt));
      confetti.update(t);
      fw.update(t, dt);
      if (t < 3.4) {
        camera.position.set(x + 7, 1.6, -11);
        camera.lookAt(x, 1.5, 4);
        if (camera.fov !== 40) {
          camera.fov = 40;
          camera.updateProjectionMatrix();
        }
      } else shot2(t);
    },
  };
}
