// Builds js/data/circuits.js, the circuit maps, from track outlines in GeoJSON.
//
// Source: github.com/bacinger/f1-circuits (MIT, (c) Tomislav Bacinger). Download
// its circuits/*.geojson into a folder of their own and pass that folder:
//
//   node tools/circuits.mjs path/to/geojson-folder
//
// Each outline is projected flat, simplified, scaled so its longer side is 100
// units and written as one SVG path. The first point is the start/finish line
// and the points run in the race direction. Circuits the dataset has no outline
// for are drawn by hand in HAND below.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE = {
  abudhabi: 'ae-2009', australia: 'au-1953', austria: 'at-1969', baku: 'az-2016', belgium: 'be-1925',
  bahrain: 'bh-2002', brazil: 'br-1940', canada: 'ca-1978', china: 'cn-2004', hockenheim: 'de-1932',
  spain: 'es-1991', madrid: 'es-2026', paulricard: 'fr-1969', britain: 'gb-1948', hungary: 'hu-1986',
  mugello: 'it-1914', italy: 'it-1922', imola: 'it-1953', japan: 'jp-1962', monaco: 'mc-1929',
  mexico: 'mx-1962', netherlands: 'nl-1948', qatar: 'qa-2004', saudi: 'sa-2021', singapore: 'sg-2008',
  usa: 'us-2012', miami: 'us-2022', vegas: 'us-2023',
};

// The dataset starts Monaco at Casino Square; the line is on Boulevard Albert 1er.
const START = { monaco: [43.7347, 7.4214] };

// Circuits outside the dataset, from OpenStreetMap raceway ways (ODbL,
// (c) OpenStreetMap contributors). Fetch them with an Overpass query such as
//   [out:json];(way(around:1500,34.733,126.417)["highway"="raceway"];
//   way(around:1200,43.962,12.683)["highway"="raceway"];
//   way(around:1200,42.159,12.369)["highway"="raceway"];);out geom tags;
// and pass the saved JSON as the second argument. The track is the longest loop
// the raceway segments around `near` make, or the `ways` given, in order (short
// gaps between them are bridged). `sf` is the start/finish line.
const OSM = {
  korea: { near: [34.733, 126.417], sf: [34.7313, 126.4170], dir: 'acw' },
  misano: { near: [43.962, 12.683], sf: [43.9625, 12.6845], dir: 'cw' },
  // The 4.1 km layout: Traguardo, Curvone, Cimini, Campagnano, Soratte, Trincea, Semaforo, Tornantino, Esse, Roma.
  vallelunga: { ways: [1499656409, 1499656395, 1499656396, 1499656397, 1499656398, 1499656399, 624366422, 1499656401, 1499656400, 1499656402, 1499656403, 1499937318, 1499937317, 1499656404, 1499656405, 1499656406, 1499656408, 1499656407, 1499656410, 1499656394], sf: [42.1561, 12.3693], dir: 'cw' },
};
const NOT_TRACK = /pit|kart|cart|rally|long lap|course|layout|permanent/i;

// Stylised outlines, start/finish first, in the race direction, on a 100-unit
// grid (y down), drawn from the circuit's published layout.
const HAND = {
  // Guia: the seafront straights to Lisboa, up the hill to the Melco hairpin and back down.
  macau: [[62, 74], [52, 79], [44, 82], [38, 87], [28, 92], [19, 96], [14, 93], [15, 87], [20, 81], [21, 74], [25, 67], [30, 62], [28, 56], [33, 50], [39, 46], [41, 40], [47, 35], [52, 29], [58, 27], [63, 21], [70, 17], [77, 13], [84, 7], [89, 4], [92, 7], [87, 13], [81, 21], [79, 30], [77, 39], [76, 47], [72, 58], [67, 67]],
};

// Imaginary circuits, traced along real roads on an OpenStreetMap map (ODbL,
// (c) OpenStreetMap contributors): [lat, lon], start/finish first, in the race
// direction. The corners are rounded off (Catmull-Rom) before simplifying.
const TRACED = {
  // Hong Kong, the Central harbourfront layout fans picked in a vote in November
  // 2026: Lung Wo Road, Convention Avenue, Fleming Road, Harbour Road, Harcourt
  // Road, Man Yiu Street and Yiu Sing Street. About 4.2 km.
  // Kai Tak, the secret race, option C in the same vote: from Kai Tak Sports Park
  // down the old airport runway (Shing Fung Road), round the cruise terminal and
  // back, then the Checkerboard Turn onto the runway. About 6.7 km.
  kaitak: [[22.3162, 114.20151], [22.31339, 114.20471], [22.31109, 114.20722], [22.31006, 114.20852], [22.30806, 114.21073], [22.30587, 114.21313], [22.30398, 114.21523], [22.30365, 114.21574], [22.3038, 114.21618], [22.30443, 114.21686], [22.3048, 114.21706], [22.30524, 114.21678], [22.30602, 114.21594], [22.30676, 114.21509], [22.30743, 114.21485], [22.30817, 114.21433], [22.30869, 114.21333], [22.30909, 114.21233], [22.30969, 114.21153], [22.3112, 114.20992], [22.3125, 114.20832], [22.31394, 114.20672], [22.31576, 114.20471], [22.31769, 114.20251], [22.31943, 114.20051], [22.3202, 114.19978], [22.32102, 114.1995], [22.32243, 114.19958], [22.32354, 114.19962], [22.32454, 114.19934], [22.3245, 114.19882], [22.32396, 114.1971], [22.32331, 114.19574], [22.32254, 114.19485], [22.32209, 114.19481], [22.32157, 114.19525], [22.32087, 114.1963], [22.31928, 114.1981], [22.31765, 114.1999]],
  fuji: [[35.51256, 138.768565], [35.512527, 138.768272], [35.512563, 138.768021], [35.512782, 138.767418], [35.512923, 138.767114], [35.513068, 138.766926], [35.513447, 138.76659], [35.51348, 138.766479], [35.513466, 138.766221], [35.513497, 138.766154], [35.513555, 138.766131], [35.513632, 138.766153], [35.513843, 138.766326], [35.513844, 138.766364], [35.513794, 138.766351], [35.513605, 138.766213], [35.509708, 138.762787], [35.50959, 138.762736], [35.509499, 138.762733], [35.509023, 138.76283], [35.508811, 138.762848], [35.508327, 138.762717], [35.508223, 138.762769], [35.50809, 138.762951], [35.507968, 138.763217], [35.507847, 138.763614], [35.507796, 138.763702], [35.507724, 138.763752], [35.507567, 138.763757], [35.507329, 138.763678], [35.507142, 138.763553], [35.50672, 138.763155], [35.506595, 138.7631], [35.506465, 138.763099], [35.506276, 138.763189], [35.505141, 138.763959], [35.50487, 138.764074], [35.504252, 138.76425], [35.504136, 138.764324], [35.504038, 138.764438], [35.503947, 138.76462], [35.503888, 138.764868], [35.50376, 138.766669], [35.503757, 138.767153], [35.503855, 138.76802], [35.503855, 138.768231], [35.503805, 138.768482], [35.503573, 138.769314], [35.503555, 138.769523], [35.503578, 138.769689], [35.503677, 138.769966], [35.50388, 138.770327], [35.504561, 138.771169], [35.504693, 138.771299], [35.505046, 138.771452], [35.505395, 138.771673], [35.505596, 138.771753], [35.505772, 138.771771], [35.506301, 138.77172], [35.506417, 138.771736], [35.506424, 138.771799], [35.506309, 138.772011], [35.506305, 138.772096], [35.506326, 138.772151], [35.506667, 138.772542], [35.506962, 138.773095], [35.507142, 138.773369], [35.507407, 138.773667], [35.507648, 138.773857], [35.508052, 138.774042], [35.508822, 138.774228], [35.508922, 138.774287], [35.508993, 138.774383], [35.509103, 138.774317], [35.509219, 138.774311], [35.510924, 138.774652], [35.511212, 138.774679], [35.5115, 138.774663], [35.511923, 138.774561], [35.512153, 138.774445], [35.512282, 138.774341], [35.51232, 138.77424], [35.512281, 138.774057], [35.512295, 138.773994], [35.512602, 138.773742], [35.51291, 138.773375], [35.513039, 138.773117], [35.513124, 138.772783], [35.513158, 138.772349], [35.513072, 138.771634], [35.513133, 138.771368], [35.513129, 138.771234], [35.512569, 138.768606]],
  hongkong: [[22.28296, 114.16267], [22.28259, 114.16395], [22.28243, 114.16497], [22.28233, 114.16574], [22.28229, 114.16631], [22.2822, 114.16791], [22.28214, 114.16857], [22.28211, 114.16969], [22.28207, 114.17097], [22.28212, 114.17212], [22.28219, 114.17326], [22.28213, 114.17403], [22.28192, 114.17429], [22.28126, 114.17437], [22.28083, 114.17441], [22.28069, 114.17418], [22.28063, 114.17326], [22.28056, 114.17224], [22.2805, 114.17141], [22.2805, 114.17092], [22.28053, 114.17066], [22.28072, 114.17046], [22.28085, 114.1702], [22.28085, 114.16956], [22.28074, 114.16882], [22.28057, 114.16849], [22.28024, 114.16831], [22.27988, 114.16825], [22.2797, 114.16801], [22.27958, 114.16714], [22.27945, 114.16625], [22.27955, 114.16576], [22.27983, 114.16523], [22.28029, 114.16446], [22.28076, 114.16389], [22.28112, 114.16331], [22.28139, 114.16267], [22.28166, 114.16191], [22.28196, 114.16076], [22.28221, 114.15974], [22.28251, 114.159], [22.28277, 114.15862], [22.28315, 114.15867], [22.2836, 114.15895], [22.28407, 114.15923], [22.28449, 114.15948], [22.28499, 114.15979], [22.28549, 114.16007], [22.28596, 114.16035], [22.28619, 114.16043], [22.28636, 114.16038], [22.28648, 114.16053], [22.28641, 114.16072], [22.28622, 114.16073], [22.28589, 114.16053], [22.28549, 114.16027], [22.2852, 114.16038], [22.28499, 114.16076], [22.28471, 114.16127], [22.28445, 114.16144], [22.28404, 114.16137], [22.28369, 114.1614], [22.28341, 114.16163], [22.28318, 114.16211]],
};

// A closed Catmull-Rom curve through the points, `per` short segments a corner.
function roundOff(pts, per = 8, tension = 0.5) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const [t2, t3] = [t * t, t * t * t];
      out.push([0, 1].map((d) => {
        const m1 = (p2[d] - p0[d]) * tension * 0.6;
        const m2 = (p3[d] - p1[d]) * tension * 0.6;
        return (2 * t3 - 3 * t2 + 1) * p1[d] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[d] + (t3 - t2) * m2;
      }));
    }
  }
  return out;
}

// ---------------------------------------------------------------- OpenStreetMap
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180));

// Ways joined end to end in the order given, each turned to follow the last.
function osmChain(elements, ids) {
  const pts = [];
  for (const id of ids) {
    const w = elements.find((e) => e.id === id);
    if (!w) throw new Error(`way ${id} missing`);
    let p = w.geometry.map((g) => [g.lat, g.lon]);
    if (pts.length && metres(pts.at(-1), p.at(-1)) < metres(pts.at(-1), p[0])) p = p.reverse();
    if (pts.length && metres(pts.at(-1), p[0]) > 120) throw new Error(`gap before way ${id}`);
    pts.push(...p);
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += metres(pts[i - 1], pts[i]);
  return { pts, len: len + metres(pts.at(-1), pts[0]) };
}

// The longest simple loop through the raceway segments near a circuit, as [lat, lon] points.
function osmLoop(elements, spec) {
  if (spec.ways) return osmChain(elements, spec.ways);
  const ways = elements.filter((e) => e.type === 'way' && e.geometry?.length > 1 && !NOT_TRACK.test(e.tags?.name || '') && e.tags?.area !== 'yes' && metres([e.geometry[0].lat, e.geometry[0].lon], spec.near) < 2500);
  const nodes = [];
  const nodeOf = (p) => {
    let i = nodes.findIndex((q) => metres(q, p) < 6);
    if (i < 0) { nodes.push(p); i = nodes.length - 1; }
    return i;
  };
  const edges = ways.map((w) => {
    const pts = w.geometry.map((g) => [g.lat, g.lon]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += metres(pts[i - 1], pts[i]);
    return { a: nodeOf(pts[0]), b: metres(pts[0], pts.at(-1)) < 30 ? nodeOf(pts[0]) : nodeOf(pts.at(-1)), pts, len };
  });
  // A way that closes on itself is a whole circuit already.
  const closed = edges.filter((e) => e.a === e.b).sort((x, y) => y.len - x.len)[0];
  let best = closed ? { len: closed.len, path: [{ e: closed, fwd: true }] } : { len: 0, path: [] };
  const used = new Set();
  const seen = new Set();
  function walk(start, at, len, path) {
    for (const e of edges) {
      if (used.has(e) || e.a === e.b) continue;
      const fwd = e.a === at;
      if (!fwd && e.b !== at) continue;
      const next = fwd ? e.b : e.a;
      if (next === start) {
        if (len + e.len > best.len) best = { len: len + e.len, path: [...path, { e, fwd }] };
        continue;
      }
      if (seen.has(next)) continue;
      used.add(e); seen.add(next);
      walk(start, next, len + e.len, [...path, { e, fwd }]);
      used.delete(e); seen.delete(next);
    }
  }
  for (let n = 0; n < nodes.length; n++) { seen.clear(); seen.add(n); walk(n, n, 0, []); }
  const pts = [];
  for (const { e, fwd } of best.path) pts.push(...(fwd ? e.pts : [...e.pts].reverse()).slice(pts.length ? 1 : 0));
  return { pts, len: best.len };
}

// Signed area on screen (y down): positive runs clockwise.
const area = (p) => p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0);

// Turn the loop so it starts at the point nearest `sf` and runs in direction `dir`.
function startAt(ll, sf, dir) {
  let i0 = 0;
  ll.forEach((p, i) => { if (metres(p, sf) < metres(ll[i0], sf)) i0 = i; });
  let out = [...ll.slice(i0), ...ll.slice(0, i0)];
  if (dir) {
    const scr = out.map(([lat, lon]) => [lon, -lat]);
    if ((area(scr) > 0 ? 'cw' : 'acw') !== dir) out = [out[0], ...out.slice(1).reverse()];
  }
  return out;
}

// Ramer-Douglas-Peucker on a closed loop (last point = first), keeping the
// first point. The loop is cut at the point farthest from the start.
function simplify(pts, eps) {
  const keep = new Uint8Array(pts.length);
  let mid = 1;
  for (let i = 1; i < pts.length - 1; i++) {
    if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > Math.hypot(pts[mid][0] - pts[0][0], pts[mid][1] - pts[0][1])) mid = i;
  }
  keep[0] = keep[mid] = keep[pts.length - 1] = 1;
  const stack = [[0, mid], [mid, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let far = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > far) { far = d; at = i; }
    }
    if (far > eps) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function fit(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const k = 100 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  const out = pts.map(([x, y]) => [(x - x0) * k, (y - y0) * k]);
  return { pts: out, w: (Math.max(...xs) - x0) * k, h: (Math.max(...ys) - y0) * k };
}

const r1 = (n) => Math.round(n * 10) / 10;
const num = (n) => String(r1(n)).replace(/^(-?)0\./, '$1.');

// Relative path: short, and a straight segment costs one pair of numbers.
function pathOf(pts) {
  let d = `M${num(pts[0][0])} ${num(pts[0][1])}`;
  let [px, py] = [r1(pts[0][0]), r1(pts[0][1])];
  for (const [x, y] of pts.slice(1)) {
    const [rx, ry] = [r1(x), r1(y)];
    const dx = num(rx - px);
    const dy = num(ry - py);
    d += `l${dx}${dy.startsWith('-') ? '' : ' '}${dy}`;
    [px, py] = [rx, ry];
  }
  return `${d}z`;
}

// [lat, lon] loop -> simplified outline on the 100-unit grid. North is up; a
// degree of longitude shrinks with latitude.
function outline(ll) {
  if (metres(ll[0], ll.at(-1)) < 0.5) ll = ll.slice(0, -1);
  const lat0 = (ll.reduce((s, p) => s + p[0], 0) / ll.length) * (Math.PI / 180);
  const f = fit(ll.map(([lat, lon]) => [lon * Math.cos(lat0), -lat]));
  const s = simplify([...f.pts, f.pts[0]], 0.32).slice(0, -1);
  return { w: r1(f.w), h: r1(f.h), d: pathOf(s), n: s.length };
}

const [dir, osmFile] = process.argv.slice(2);
if (!dir || !osmFile) { console.error('usage: node tools/circuits.mjs <geojson folder> <overpass json>'); process.exit(1); }
const files = new Set(await readdir(dir));
const out = {};
for (const [id, file] of Object.entries(SOURCE)) {
  if (!files.has(`${file}.geojson`)) { console.error(`missing ${file}.geojson for ${id}`); process.exit(1); }
  const gj = JSON.parse(await readFile(join(dir, `${file}.geojson`), 'utf8'));
  let ll = gj.features[0].geometry.coordinates.map(([lon, lat]) => [lat, lon]);
  if (START[id]) ll = startAt(ll.slice(0, -1), START[id]);
  out[id] = outline(ll);
}
const osm = JSON.parse(await readFile(osmFile, 'utf8')).elements;
for (const [id, spec] of Object.entries(OSM)) {
  const loop = osmLoop(osm, spec);
  if (loop.len < 2000) { console.error(`no loop found for ${id} (${Math.round(loop.len)} m)`); process.exit(1); }
  out[id] = { ...outline(startAt(loop.pts, spec.sf, spec.dir)), osm: true };
  console.log(`${id}: ${Math.round(loop.len)} m of track`);
}
for (const [id, raw] of Object.entries(HAND)) {
  const f = fit(raw);
  out[id] = { w: r1(f.w), h: r1(f.h), d: pathOf(f.pts), n: f.pts.length, hand: true };
}
for (const [id, ll] of Object.entries(TRACED)) out[id] = { ...outline(roundOff(ll)), traced: true };

const note = (c) => (c.hand ? ' // drawn by hand' : c.osm ? ' // OpenStreetMap' : c.traced ? ' // traced on OpenStreetMap' : '');
const lines = Object.entries(out).map(([id, c]) => `  ${id}: { w: ${c.w}, h: ${c.h}, d: '${c.d}' },${note(c)}`);
const src = `// Circuit maps: one closed SVG path per track on a grid whose longer side is
// 100 units. The path starts at the start/finish line and runs in the race
// direction. Generated by tools/circuits.mjs from github.com/bacinger/f1-circuits
// (MIT, (c) Tomislav Bacinger). The ones marked OpenStreetMap are derived from
// OpenStreetMap data, (c) OpenStreetMap contributors, available under the Open
// Database Licence (ODbL). Macau is drawn by hand and is stylised. Hong Kong
// and Kai Tak are imaginary, traced along real roads on an OpenStreetMap map.
export const CIRCUITS = {
${lines.join('\n')}
};
`;
await writeFile(new URL('../js/data/circuits.js', import.meta.url), src);
console.log(Object.entries(out).map(([id, c]) => `${id}:${c.n}`).join(' '));
console.log(`${src.length} bytes`);
