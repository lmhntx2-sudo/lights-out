import { THREE, sky, lights, makeTrack, makeCar, makeWater, makeCrowd, makeFalling, seg } from './kit.js';
import { playerCar } from './hk88.js';

function box(parent, color, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function mountain(parent) {
  const profile = [[0, 86], [12, 84], [24, 79], [39, 67], [63, 44], [91, 21], [128, 0]];
  const geo = new THREE.LatheGeometry(profile.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const pos = geo.getAttribute('position');
  const colors = [];
  const snow = new THREE.Color('#edf5fb');
  const rock = new THREE.Color('#506c8e');
  for (let i = 0; i < pos.count; i++) {
    const edge = 50 + 6 * Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 7);
    const c = pos.getY(i) > edge ? snow : rock;
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true }));
  mesh.position.set(290, -4, 0);
  parent.add(mesh);
}

function lakeside(scene) {
  const world = new THREE.Group();
  scene.add(world);
  sky(scene, { top: '#477bb1', mid: '#b2d3e8', bottom: '#e5e9ed' });
  lights(scene, { sky: '#d7ecff', ground: '#8490a0', amb: 1.7, sunI: 2.5 });
  const water = makeWater('#466f91', 1100, 1);
  water.position.y = -1.8;
  world.add(water);
  mountain(world);
  world.add(makeTrack({ length: 200, width: 12, kerb: ['#456c9a', '#f3f7fb'] }));
  for (const z of [-7, 7]) {
    box(world, '#b7c5ce', [200, 0.16, 0.18], [0, 0.65, z]);
    for (let x = -96; x <= 96; x += 8) box(world, '#8e9aa8', [0.22, 0.95, 0.24], [x, 0.28, z]);
  }
  box(world, '#685f61', [100, 1.8, 24], [-76, -0.95, -19]);
  box(world, '#536477', [62, 4.8, 9], [-72, 2.4, -16]);
  box(world, '#edf2f5', [66, 0.3, 12], [-72, 5, -16]);
  for (let x = -99; x < -42; x += 4) box(world, '#8eabbe', [2.8, 1.55, 0.06], [x, 3.3, -11.47]);
  const crowd = makeCrowd({ rows: 5, cols: 24, flags: 0, colors: ['#192a50', '#e5e9ee', '#be5672'] });
  crowd.position.set(-72, 0, -12);
  world.add(crowd);
  return world;
}

export function fujigp({ scene, camera }, ctx) {
  const world = lakeside(scene);
  const field = [playerCar(ctx), ...['#a13b56', '#419893', '#ea9a45', '#425da1'].map(color => makeCar({ color }))];
  world.add(...field);
  return {
    duration: 8,
    update(t) {
      const x = -94 + 22 * t;
      field.forEach((car, i) => {
        car.position.set(x - i * 6, 0.04, i % 2 ? 1.6 : -1.5);
        car.userData.spin?.(x);
      });
      camera.position.set(x - 10 - 6 * seg(t, 3, 8), 3 + 5 * seg(t, 3, 8), 9);
      camera.lookAt(x + 21, 2.5, 0);
    },
  };
}

export function car37({ scene, camera }, ctx) {
  const world = lakeside(scene);
  const car = playerCar({ ...ctx, car37: true });
  scene.add(car);
  const petals = makeFalling(world, { count: 45, colors: ['#ed8aac', '#f5b6cc', '#f2f7ff'], center: [0, 2, 0], area: [17, 4, 6], size: [0.17, 0.12], drift: 2, shape: 'petal' });
  const studio = new THREE.Group();
  studio.position.x = 700;
  scene.add(studio);
  box(studio, '#0b101c', [80, 0.2, 80], [0, -0.12, 0]);
  const spot = new THREE.SpotLight('#dceaff', 100, 28, 0.38, 0.7, 1.4);
  spot.position.set(0, 10, 3);
  spot.target = studio;
  studio.add(spot);
  studio.visible = false;
  const winterSky = scene.background;
  const night = new THREE.Color('#090d18');
  const skyMesh = scene.children.find(child => child.isMesh && child.geometry.type === 'SphereGeometry');
  return {
    duration: 14,
    update(t) {
      const inside = t < 4.4;
      const indoors = t >= 9;
      world.visible = !indoors;
      petals.mesh.visible = !inside && !indoors;
      studio.visible = indoors;
      scene.background = indoors ? night : winterSky;
      if (skyMesh) skyMesh.visible = !indoors;
      if (indoors) {
        car.position.set(700, 0, 0);
        car.rotation.y = 0.65 * (t - 9);
        camera.position.set(704.7, 2.6, 5.8);
        camera.lookAt(700, 0.4, 0);
      } else {
        const x = -30 + t * 12;
        car.position.set(x, 0.04, 0);
        car.rotation.y = 0;
        car.userData.spin?.(x);
        if (inside) {
          camera.position.set(x + 0.45, 0.91, 0);
          camera.lookAt(x + 30, 2.5, 0);
        } else {
          camera.position.set(x - 4.8, 1.4, 4.9);
          camera.lookAt(x + 2, 0.55, 0);
          petals.mesh.position.x = x - 2;
          petals.update(t - 4.4);
        }
      }
    },
  };
}
