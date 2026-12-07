// The Kai Tak invitation, before the choice is on screen. The Hong Kong Grand
// Prix call reuses the harbour in places.js (hkgpchoice).
import {
  THREE, sky, lights, mat, halo, makeHelmet, makeSkyline, makeHills, makeWater, neonSign, canvasTexture, windowsTexture,
  cameraPath, dot, seg, smooth,
} from './kit.js';

// The pencil line on the back of the envelope. The words are the event's own.
function pencil(line) {
  return canvasTexture(640, 280, (g, w, h) => {
    g.fillStyle = '#d7d0c2';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60, 50, 40, .18)';
    g.lineWidth = 1;
    for (let y = 36; y < h; y += 34) {
      g.beginPath();
      g.moveTo(28, y);
      g.lineTo(w - 28, y);
      g.stroke();
    }
    const text = line || '';
    g.fillStyle = '#2c2924';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const font = (px) => `italic ${px}px "WenQuanYi Micro Hei", "Noto Sans CJK TC", "Noto Sans JP", "Noto Sans KR", "PingFang TC", sans-serif`;
    let px = 54;
    g.font = font(px);
    while (px > 22 && g.measureText(text).width > w - 64) g.font = font((px -= 2));
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

function bulbs(list, color, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({
    color, size, map: dot(), transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

// A hotel room after midnight. The envelope is on the bed; the window looks
// out over Kowloon toward the old runway.
export function envelope({ scene, camera }, ctx) {
  sky(scene, { top: '#05070f', mid: '#14182c', bottom: '#0a0c12', stars: 70, fog: ['#10131c', 28, 160] });
  lights(scene, { sky: '#6a78aa', ground: '#1a1210', amb: 0.28, sun: '#ffd8b0', sunI: 0.35, sunPos: [-6, 8, -10] });
  scene.add(makeWater('#071018', 400, 0.9));

  const room = new THREE.Group();
  const wall = mat('#1a1c22', { rough: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), mat('#14161c', { rough: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.04;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), mat('#121318', { rough: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 3.15;
  room.add(floor, ceil);
  // Walls, with a window cut out of the far one.
  const panel = (w, h, x, y, z, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), wall);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    room.add(m);
  };
  panel(8, 3.15, 0, 1.57, 3.4);
  panel(3.15, 7, -4, 1.57, 0, Math.PI / 2);
  panel(3.15, 7, 4, 1.57, 0, Math.PI / 2);
  panel(2.3, 3.15, -2.85, 1.57, -3.55);
  panel(2.3, 3.15, 2.85, 1.57, -3.55);
  panel(3.4, 0.7, 0, 0.35, -3.55);
  panel(3.4, 0.55, 0, 2.85, -3.55);
  scene.add(room);

  // Blinds, and the red and cyan that sweep through them.
  const blinds = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.05, 0.22), mat('#2a241f', { rough: 0.7 }));
    slat.position.set(0, 0.95 + i * 0.26, -3.42);
    slat.rotation.x = 0.5;
    blinds.add(slat);
  }
  scene.add(blinds);
  const red = new THREE.PointLight('#ff2a3a', 18, 9, 1.6);
  const cyan = new THREE.PointLight('#2ee0ff', 14, 9, 1.6);
  red.position.set(-0.8, 1.7, -3.1);
  cyan.position.set(0.9, 1.5, -3.1);
  scene.add(red, cyan);
  const wash = (color, x) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    p.position.set(x, 1.7, -3.7);
    scene.add(p);
    return p;
  };
  const redBar = wash('#ff3355', -1.1);
  const cyanBar = wash('#3ad8ff', 1.15);

  // The bed, a chair, the helmet, the envelope and the key card.
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 3.1), mat('#6a2430', { rough: 0.85 }));
  bed.position.set(-0.7, 0.28, 0.7);
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.08, 1.5), mat('#1a2744', { rough: 0.8 }));
  sheet.position.set(-0.7, 0.5, 1.35);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.42), mat('#c8c0b2', { rough: 0.9 }));
  pillow.position.set(-0.7, 0.55, -0.55);
  scene.add(bed, sheet, pillow);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.46), mat('#2a241c', { rough: 0.8 }));
  stand.position.set(-2.55, 0.25, -0.2);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 10), mat('#e6d3a4', { emissive: '#ffb45a', glow: 0.8, rough: 0.5 }));
  shade.position.set(-2.55, 0.78, -0.2);
  const lamp = halo('#ffc98a', 1.8, 0.85);
  lamp.position.set(-2.55, 0.85, -0.2);
  scene.add(stand, shade, lamp, new THREE.PointLight('#ffb46a', 6, 5, 1.4).translateX(-2.55).translateY(0.9).translateZ(-0.2));

  const chair = new THREE.Group();
  const wood = mat('#241c16', { rough: 0.85 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.55), wood);
  seat.position.y = 0.48;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.06), wood);
  back.position.set(0, 0.86, 0.24);
  for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.05), wood);
    leg.position.set(x, 0.24, z);
    chair.add(leg);
  }
  chair.add(seat, back);
  chair.position.set(-1.85, 0, 1.55);
  chair.rotation.y = 0.8;
  const helmet = makeHelmet(ctx.helmet || { c1: '#f2f2f2', c2: '#e8002d' }, 0.2);
  helmet.position.set(-1.85, 0.72, 1.48);
  helmet.rotation.y = 0.6;
  scene.add(chair, helmet);

  const env = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.34), mat('#0a0a0e', { rough: 0.4, metal: 0.25 }));
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.012, 0.18), mat('#16161c', { rough: 0.45 }));
  flap.position.set(0, 0.028, -0.1);
  flap.rotation.x = -0.45;
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.28), new THREE.MeshBasicMaterial({ map: pencil(ctx.line) }));
  note.rotation.x = Math.PI / 2;
  note.position.y = -0.01;
  env.add(body, flap, note);
  env.position.set(-0.45, 0.56, 0.35);
  env.rotation.y = -0.15;
  scene.add(env);
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.3), mat('#f4f1ea', { rough: 0.4 }));
  card.position.set(-0.95, 0.55, 0.55);
  card.rotation.y = 0.2;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.045), mat('#1a1a1e'));
  stripe.position.set(-0.95, 0.558, 0.64);
  stripe.rotation.y = 0.2;
  scene.add(card, stripe);

  // Outside the window: rooftops, then the runway lights on the harbour.
  const roofs = makeSkyline({ count: 16, width: 36, depth: 8, heights: [3, 9], seed: 13, lit: 0.4 });
  roofs.position.set(0, -1.5, -12);
  scene.add(roofs);
  const far = makeSkyline({ count: 28, width: 120, depth: 16, heights: [8, 36], seed: 27, lit: 0.55 });
  far.position.set(6, -2, -62);
  scene.add(far);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 28, 4), new THREE.MeshLambertMaterial({ color: '#161b28', emissive: '#ffffff', emissiveMap: windowsTexture(19, { lit: 0.6, cool: '#d5e8ff' }) }));
  tower.position.set(-10, 12, -48);
  scene.add(tower);
  scene.add(makeHills({ count: 5, width: 180, z: -90, heights: [16, 34], color: '#0c1018', seed: 4 }));
  const runway = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 3.2), mat('#1c1e24', { rough: 0.95 }));
  runway.position.set(14, -0.7, -28);
  runway.rotation.y = -0.35;
  scene.add(runway);
  const edge = [];
  const centre = [];
  for (let i = 0; i < 28; i++) {
    const x = -4 + i * 1.7;
    const z = -22 - i * 0.55;
    edge.push(x, -0.55, z - 1.3, x, -0.55, z + 1.3);
    if (i % 2 === 0) centre.push(x, -0.5, z);
  }
  scene.add(bulbs(edge, '#ffd9a8', 1.15));
  scene.add(bulbs(centre, '#fff6e4', 0.7));
  const signs = [
    [neonSign('茶餐廳', '#ff4d6a', { w: 3.2, h: 1.1 }), [-3.2, 4.2, -9]],
    [neonSign('金行', '#ffd23d', { w: 2.2, h: 1.3 }), [2.4, 3.4, -8.2]],
  ];
  for (const [m, p] of signs) {
    m.position.set(...p);
    scene.add(m);
  }

  const fade = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  fade.position.z = -0.4;
  fade.renderOrder = 20;
  camera.add(fade);
  scene.add(camera);

  const cam = cameraPath(camera, [
    { t: 0, pos: [2.5, 1.85, 2.55], look: [-0.9, 0.85, -0.8], fov: 50 },
    { t: 2.3, pos: [0.35, 1.12, 1.55], look: [-0.5, 0.58, 0.25], fov: 36 },
    { t: 2.6, pos: [0.2, 1.65, 1.45], look: [12, 0.4, -30], fov: 50 },
    { t: 4.5, pos: [0.0, 1.7, 0.95], look: [18, -0.2, -36], fov: 48 },
    { t: 4.8, pos: [0.05, 0.98, 1.2], look: [-0.45, 0.55, 0.32], fov: 34 },
    { t: 6.5, pos: [-0.25, 0.78, 0.85], look: [-0.45, 0.52, 0.32], fov: 30 },
  ]);
  return {
    duration: 6.5,
    capAt: 3.0,
    cues: [[2.85, 'jet']],
    update(t) {
      const sweep = Math.sin(t * 0.85);
      red.position.x = -0.7 + sweep * 1.3;
      cyan.position.x = 0.8 - sweep * 1.1;
      redBar.position.x = -1.15 + sweep * 0.7;
      cyanBar.position.x = 1.2 - sweep * 0.55;
      redBar.material.opacity = 0.35 + 0.25 * (0.5 + 0.5 * sweep);
      const flip = smooth(seg(t, 4.9, 5.8));
      env.rotation.x = flip * Math.PI;
      fade.material.opacity = smooth(seg(t, 5.85, 6.5));
      cam(t);
    },
  };
}
