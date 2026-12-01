// Turn a few characters of a TrueType font into SVG paths, so the game can draw
// them on any phone without shipping the font. Used for the #88 livery's 香港.
//
// Usage: node tools/glyphs.mjs <font.ttf> <characters> > js/data/hk88-glyphs.js
//
// Reads only what that needs: cmap (format 4 or 12), head, maxp, hhea, loca and
// glyf (simple and composite glyphs, quadratic curves). Paths come out in a
// 1000-unit square with y pointing down, the way a canvas draws.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

export function readFont(buf) {
  const tables = {};
  const n = buf.readUInt16BE(4);
  for (let i = 0; i < n; i++) {
    const at = 12 + 16 * i;
    tables[buf.toString('latin1', at, at + 4)] = { off: buf.readUInt32BE(at + 8), len: buf.readUInt32BE(at + 12) };
  }
  for (const t of ['cmap', 'head', 'maxp', 'hhea', 'loca', 'glyf']) if (!tables[t]) throw new Error(`The font has no ${t} table (only TrueType outlines are read).`);
  const head = tables.head.off;
  const upm = buf.readUInt16BE(head + 18);
  const longLoca = buf.readInt16BE(head + 50) === 1;
  const numGlyphs = buf.readUInt16BE(tables.maxp.off + 4);
  const ascender = buf.readInt16BE(tables.hhea.off + 4);
  const descender = buf.readInt16BE(tables.hhea.off + 6);
  const loca = (g) => (longLoca ? buf.readUInt32BE(tables.loca.off + 4 * g) : 2 * buf.readUInt16BE(tables.loca.off + 2 * g));
  return { buf, tables, upm, numGlyphs, ascender, descender, loca, glyphIndex: cmapReader(buf, tables.cmap.off) };
}

function cmapReader(buf, base) {
  const count = buf.readUInt16BE(base + 2);
  let f4 = null;
  let f12 = null;
  for (let i = 0; i < count; i++) {
    const at = base + 4 + 8 * i;
    const platform = buf.readUInt16BE(at);
    const encoding = buf.readUInt16BE(at + 2);
    const sub = base + buf.readUInt32BE(at + 4);
    const format = buf.readUInt16BE(sub);
    if (platform === 3 && encoding === 10 && format === 12) f12 = sub;
    if ((platform === 3 && encoding === 1) || platform === 0) {
      if (format === 4 && !f4) f4 = sub;
      if (format === 12 && !f12) f12 = sub;
    }
  }
  return (cp) => {
    if (f12) {
      const groups = buf.readUInt32BE(f12 + 12);
      for (let i = 0; i < groups; i++) {
        const at = f12 + 16 + 12 * i;
        const start = buf.readUInt32BE(at);
        const end = buf.readUInt32BE(at + 4);
        if (cp >= start && cp <= end) return buf.readUInt32BE(at + 8) + (cp - start);
      }
    }
    if (f4 && cp <= 0xffff) {
      const segs = buf.readUInt16BE(f4 + 6) / 2;
      const ends = f4 + 14;
      const starts = ends + 2 * segs + 2;
      const deltas = starts + 2 * segs;
      const ranges = deltas + 2 * segs;
      for (let i = 0; i < segs; i++) {
        if (cp > buf.readUInt16BE(ends + 2 * i)) continue;
        const start = buf.readUInt16BE(starts + 2 * i);
        if (cp < start) return 0;
        const delta = buf.readInt16BE(deltas + 2 * i);
        const range = buf.readUInt16BE(ranges + 2 * i);
        if (!range) return (cp + delta) & 0xffff;
        const g = buf.readUInt16BE(ranges + 2 * i + range + 2 * (cp - start));
        return g ? (g + delta) & 0xffff : 0;
      }
    }
    return 0;
  };
}

// The contours of one glyph as arrays of { x, y, on } in font units, y up.
export function glyphContours(font, g, depth = 0) {
  const { buf, tables, loca } = font;
  const start = loca(g);
  if (loca(g + 1) === start) return [];
  const at = tables.glyf.off + start;
  const nc = buf.readInt16BE(at);
  if (nc >= 0) return simpleGlyph(buf, at, nc);
  if (depth > 6) throw new Error('Composite glyphs nest too deep.');
  // Composite: components placed by offset, with an optional scale.
  const out = [];
  let p = at + 10;
  for (;;) {
    const flags = buf.readUInt16BE(p);
    const comp = buf.readUInt16BE(p + 2);
    p += 4;
    let dx;
    let dy;
    if (flags & 1) {
      dx = buf.readInt16BE(p);
      dy = buf.readInt16BE(p + 2);
      p += 4;
    } else {
      dx = buf.readInt8(p);
      dy = buf.readInt8(p + 1);
      p += 2;
    }
    if (!(flags & 2)) throw new Error('Composite glyphs aligned by point numbers are not supported.');
    let [a, b, c, d] = [1, 0, 0, 1];
    const f2 = (o) => buf.readInt16BE(o) / 16384;
    if (flags & 8) {
      a = d = f2(p);
      p += 2;
    } else if (flags & 0x40) {
      a = f2(p);
      d = f2(p + 2);
      p += 4;
    } else if (flags & 0x80) {
      [a, b, c, d] = [f2(p), f2(p + 2), f2(p + 4), f2(p + 6)];
      p += 8;
    }
    for (const contour of glyphContours(font, comp, depth + 1)) {
      out.push(contour.map(({ x, y, on }) => ({ x: a * x + c * y + dx, y: b * x + d * y + dy, on })));
    }
    if (!(flags & 0x20)) break;
  }
  return out;
}

function simpleGlyph(buf, at, nc) {
  const ends = [];
  for (let i = 0; i < nc; i++) ends.push(buf.readUInt16BE(at + 10 + 2 * i));
  const n = nc ? ends[nc - 1] + 1 : 0;
  let p = at + 10 + 2 * nc;
  p += 2 + buf.readUInt16BE(p);
  const flags = [];
  while (flags.length < n) {
    const f = buf.readUInt8(p++);
    flags.push(f);
    if (f & 8) {
      const rep = buf.readUInt8(p++);
      for (let k = 0; k < rep; k++) flags.push(f);
    }
  }
  const coords = (short, same) => {
    const out = [];
    let v = 0;
    for (const f of flags) {
      if (f & short) {
        const d = buf.readUInt8(p++);
        v += f & same ? d : -d;
      } else if (!(f & same)) {
        v += buf.readInt16BE(p);
        p += 2;
      }
      out.push(v);
    }
    return out;
  };
  const xs = coords(2, 16);
  const ys = coords(4, 32);
  const contours = [];
  let s = 0;
  for (const e of ends) {
    const pts = [];
    for (let i = s; i <= e; i++) pts.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) });
    contours.push(pts);
    s = e + 1;
  }
  return contours;
}

// SVG path for contours with quadratic curves; implied on-curve points between two off-curve ones.
export function contoursToPath(contours, map) {
  const r = (v) => Math.round(v * 10) / 10;
  const pt = (q) => {
    const [x, y] = map(q.x, q.y);
    return `${r(x)} ${r(y)}`;
  };
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
  let d = '';
  for (const c of contours) {
    if (c.length < 2) continue;
    let startIdx = c.findIndex((q) => q.on);
    let start;
    let pts;
    if (startIdx < 0) {
      start = mid(c[c.length - 1], c[0]);
      pts = c;
    } else {
      start = c[startIdx];
      pts = [...c.slice(startIdx + 1), ...c.slice(0, startIdx)];
    }
    d += `M${pt(start)}`;
    let ctrl = null;
    for (const q of [...pts, start]) {
      if (q.on) {
        d += ctrl ? `Q${pt(ctrl)} ${pt(q)}` : `L${pt(q)}`;
        ctrl = null;
      } else if (ctrl) {
        const m = mid(ctrl, q);
        d += `Q${pt(ctrl)} ${pt(m)}`;
        ctrl = q;
      } else {
        ctrl = q;
      }
    }
    d += 'Z';
  }
  return d;
}

export function glyphPath(font, ch) {
  const g = font.glyphIndex(ch.codePointAt(0));
  if (!g) throw new Error(`The font has no glyph for ${ch}.`);
  const k = 1000 / font.upm;
  // Put the em square on 0..1000: the ascender at the top, y pointing down.
  const top = (font.ascender * 1000) / (font.ascender - font.descender);
  return contoursToPath(glyphContours(font, g), (x, y) => [x * k, top - y * k]);
}

if (process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]))) {
  const [file, chars] = process.argv.slice(2);
  if (!file || !chars) {
    console.error('Usage: node tools/glyphs.mjs <font.ttf> <characters>');
    process.exit(1);
  }
  const font = readFont(readFileSync(file));
  const entries = [...chars].map((ch) => `  '${ch}': '${glyphPath(font, ch)}',`);
  console.log(`// Brush strokes for the #88 livery's ${chars}, from the Ma Shan Zheng font
// (SIL Open Font License 1.1, https://github.com/google/fonts/tree/main/ofl/mashanzheng),
// as SVG paths in a 1000-unit square with y pointing down. Made by tools/glyphs.mjs;
// the font itself is not part of the game.
export const GLYPHS = {
${entries.join('\n')}
};`);
}
