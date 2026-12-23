// The room: pre-lit meshes plus the grids that answer "can a roach / a man / a flyer be here?"
import * as THREE from 'three';
import { V, clamp, lerp, b64, scaled } from './util.js';
import { roomMat, floorMat, cookieMat } from './look.js';
export const RX = 30, RZ = 24, RH = 26, H = .17;
const S = 1 / 512;
export function geoOf(g, norm = 127) { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(scaled(b64(g.p, 'i16'), S), 3)); o.setAttribute('normal', new THREE.BufferAttribute(b64(g.nr, 'i8'), 3, true)); if (g.uv) { const u = b64(g.uv[1], g.uv[0]); o.setAttribute('uv', new THREE.BufferAttribute(u, 2, g.uv[0] === 'u16')); } o.setIndex(new THREE.BufferAttribute(b64(g.i[1], g.i[0]), 1)); return o; }
export function buildRoom(R, tex) {
  const group = new THREE.Group(); for (const k in R.groups) { const g = R.groups[k], o = geoOf(g); o.setAttribute('aC', new THREE.BufferAttribute(b64(g.c, 'u8'), 4, true)); const m = new THREE.Mesh(o, roomMat(k, k === 'wall' ? tex.tile_plaster : tex[k] || tex.atlas, R.maxL)); m.name = k; m.matrixAutoUpdate = false; if (k === 'glass') m.renderOrder = 5; group.add(m); }
  const [x0, x1, z0, z1] = R.floor, fg = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), floor = new THREE.Mesh(fg, floorMat(tex, R.floor)); floor.name = 'floor'; group.add(floor); return { group, floor };
}
// exact squared distance transform, one line at a time
function edt(f, w, h) { const n = Math.max(w, h), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), s = new Float64Array(n); const line = (o, st, m) => { for (let i = 0; i < m; i++) s[i] = f[o + i * st]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let r; do { r = ((s[q] + q * q) - (s[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (r <= z[k] && --k > -1); k++; v[k] = q; z[k] = r; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + s[v[k]]; } for (let i = 0; i < m; i++) f[o + i * st] = d[i]; }; for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return f; }
const bits = (s, n) => { const b = b64(s), o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = b[i >> 3] >> (i & 7) & 1; return o; };
export class Grids {
  constructor(g) {
    this.c = g.cell; this.w = g.gx; this.h = g.gz; const n = this.w * this.h, low = bits(g.low, n), a = new Float64Array(n), b = new Float64Array(n); for (let i = 0; i < n; i++) { a[i] = low[i] ? 0 : 1e9; b[i] = low[i] ? 1e9 : 0; } edt(a, this.w, this.h); edt(b, this.w, this.h); this.d = new Float32Array(n); for (let i = 0; i < n; i++) this.d[i] = (Math.sqrt(a[i]) - Math.sqrt(b[i])) * this.c + (low[i] ? this.c / 2 : -this.c / 2);
    this.c2 = g.c2; this.w2 = g.hx; this.h2 = g.hz; const m = this.w2 * this.h2, dec = s => scaled(b64(s), .1); this.under = dec(g.under); this.top = dec(g.top); const hu = bits(g.human, m), fl = bits(g.fly, m); this.solid = hu; const inf = (src, r, mx, mz) => { const o = new Uint8Array(m), k = Math.ceil(r / this.c2); for (let j = 0; j < this.h2; j++) for (let i = 0; i < this.w2; i++) { const [x, z] = this.at2(j * this.w2 + i); let bad = Math.abs(x) > RX - mx || Math.abs(z) > RZ - mz; for (let y = -k; y <= k && !bad; y++) for (let q = -k; q <= k && !bad; q++) { const I = i + q, J = j + y; if (I >= 0 && J >= 0 && I < this.w2 && J < this.h2 && src[J * this.w2 + I] && Math.hypot(q, y) * this.c2 <= r) bad = true; } o[j * this.w2 + i] = bad ? 1 : 0; } return o; };
    this.wall = inf(hu, 1.25, 1.6, 1.6); this.air = inf(fl, .9, .9, .9); this.dist = new Float32Array(m); this.prev = new Int32Array(m); this.heap = new Int32Array(m * 4);
    // everything a man can walk to from the doorway
    this.bfs(.1, -17.4); this.walk = new Uint8Array(m); for (let i = 0; i < m; i++) this.walk[i] = this.dist[i] < 1e8 ? 1 : 0;
    // everything a roach can crawl to from the film's hand-over point
    const seen = this.reach = new Uint8Array(n), st = [this.i1(-3.1, -5)]; seen[st[0]] = 1; while (st.length) { const i = st.pop(), x = i % this.w; for (const q of [i - 1, i + 1, i - this.w, i + this.w]) if (q >= 0 && q < n && Math.abs(q % this.w - x) < 2 && !seen[q] && this.d[q] > .24) { seen[q] = 1; st.push(q); } }
  }
  i1(x, z) { return clamp(Math.floor((z + RZ) / this.c), 0, this.h - 1) * this.w + clamp(Math.floor((x + RX) / this.c), 0, this.w - 1); }
  i2(x, z) { return clamp(Math.floor((z + RZ) / this.c2), 0, this.h2 - 1) * this.w2 + clamp(Math.floor((x + RX) / this.c2), 0, this.w2 - 1); }
  at2(i) { return [(i % this.w2 + .5) * this.c2 - RX, (Math.floor(i / this.w2) + .5) * this.c2 - RZ]; }
  sdf(x, z) { const u = clamp((x + RX) / this.c - .5, 0, this.w - 1.001), v = clamp((z + RZ) / this.c - .5, 0, this.h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.w + i, d = this.d; return lerp(lerp(d[k], d[k + 1], a), lerp(d[k + this.w], d[k + this.w + 1], a), b); }
  // keep a floor crawler of radius r out of furniture and walls; returns how hard it was pushed
  collide(p, r) { let push = 0; for (let n = 0; n < 4; n++) { const d = this.sdf(p.x, p.z); if (d < r) { const e = .09, gx = this.sdf(p.x + e, p.z) - this.sdf(p.x - e, p.z), gz = this.sdf(p.x, p.z + e) - this.sdf(p.x, p.z - e), l = Math.hypot(gx, gz) || 1; p.x += gx / l * (r - d); p.z += gz / l * (r - d); push += r - d; } p.x = clamp(p.x, -RX + r, RX - r); p.z = clamp(p.z, -RZ + r, RZ - r); } return push; }
  cover(x, z) { return this.under[this.i2(x, z)]; }
  openSky(x, z) { return this.top[this.i2(x, z)] < .45 && this.sdf(x, z) > .5; }
  // nearest place where a flyer can come straight down
  landing(x, z) { let best = null, bd = 1e9; for (let i = 0; i < this.top.length; i++) { if (this.top[i] >= .45) continue; const [a, b] = this.at2(i), d = (a - x) ** 2 + (b - z) ** 2; if (d < bd && Math.abs(a) < RX - .8 && Math.abs(b) < RZ - .8 && this.reach[this.i1(a, b)] && this.sdf(a, b) > .5) { bd = d; best = [a, b]; } } return best; }
  // walking distances for the man from (x,z), 8-connected
  bfs(x, z) {
    const { dist: D, prev: P, wall: W, w2: w, heap: Hh } = this, n = D.length; D.fill(1e9); let s = this.i2(x, z); if (W[s]) { let b = 1e9, k = s; for (let i = 0; i < n; i++) if (!W[i] && (!this.walk || this.walk[i])) { const [a, c] = this.at2(i), d = (a - x) ** 2 + (c - z) ** 2; if (d < b) { b = d; k = i; } } s = k; }
    // bucketed Dijkstra: costs 2 and 3 approximate 1 and 1.41
    const B = [[s], [], [], []]; D[s] = 0; P[s] = -1; let cur = 0, idle = 0; while (idle < 4) { const q = B[cur & 3]; if (!q.length) { cur++; idle++; continue; } idle = 0; const list = B[cur & 3] = []; for (const i of q) { if (D[i] !== cur) continue; const X = i % w, Y = (i / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = X + dx, b = Y + dy; if (a < 0 || b < 0 || a >= w || b >= this.h2) continue; const k = b * w + a; if (W[k] || (dx && dy && (W[Y * w + a] || W[b * w + X]))) continue; const c = cur + (dx && dy ? 3 : 2); if (c < D[k]) { D[k] = c; P[k] = i; B[c & 3].push(k); } } } if (!list.length) cur++; }
    this.src = s; return s;
  }
  path(i) { const o = []; for (let k = i; k >= 0 && o.length < 400; k = this.prev[k]) o.push(this.at2(k)); return o.reverse(); }
  clearLine(x0, z0, x1, z1) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / .3); for (let i = 0; i <= n; i++) if (this.wall[this.i2(lerp(x0, x1, i / n), lerp(z0, z1, i / n))]) return false; return true; }
}
export { cookieMat };
