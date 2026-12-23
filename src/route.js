// The roach's own sense of direction: finds the easiest smooth way to the next biscuits and keeps the road planned ahead.
import { clamp, lerp, wrapAng } from './util.js';
import { RX, RZ } from './world.js';
export const CRUISE = 9.5;
const NH = 32, DA = 2 * Math.PI / NH, CELL = .75, DS = .25, AHEAD = 30, TURN = .8, W = Math.ceil(2 * RX / CELL), HH = Math.ceil(2 * RZ / CELL), MAX = 26000;
const N = { x: new Float32Array(MAX * 5), z: new Float32Array(MAX * 5), h: new Uint8Array(MAX * 5), g: new Float32Array(MAX * 5), c: new Float32Array(MAX * 5), p: new Int32Array(MAX * 5) }, seen = new Uint32Array(W * HH * NH); let stamp = 0;
const heap = new Int32Array(MAX * 5), key = new Float32Array(MAX * 5); let hn = 0;
const push = (i, k) => { let c = hn++; while (c > 0) { const p = (c - 1) >> 1; if (key[p] <= k) break; heap[c] = heap[p]; key[c] = key[p]; c = p; } heap[c] = i; key[c] = k; };
const pop = () => { const r = heap[0], i = heap[--hn], k = key[hn]; let c = 0; for (;;) { let q = 2 * c + 1; if (q >= hn) break; if (q + 1 < hn && key[q + 1] < key[q]) q++; if (key[q] >= k) break; heap[c] = heap[q]; key[c] = key[q]; c = q; } heap[c] = i; key[c] = k; return r; };
export class Route {
  constructor(grid, cookies) { this.g = grid; this.cookies = cookies; this.ms = 0; this.fails = 0; this.begin(-3.1, -5, 2.7); }
  // free = the roach may turn on the spot first, which costs as much as a detour
  begin(x, z, yaw, avoid) { this.X = [x]; this.Z = [z]; this.H = [yaw]; this.goals = []; this.free = true; this.avoid = avoid || null; this.st = { s: 0, v: 0, off: 0, ov: 0, to: 0, w: 5, hold: 0, brake: false, stun: 0, t: 0 }; }
  get len() { return (this.X.length - 1) * DS; }
  at(s) { const u = clamp(s / DS, 0, this.X.length - 1), i = Math.min(Math.floor(u), Math.max(0, this.X.length - 2)), f = u - i, j = Math.min(i + 1, this.X.length - 1); return { x: lerp(this.X[i], this.X[j], f), z: lerp(this.Z[i], this.Z[j], f), h: this.H[i] + wrapAng(this.H[j] - this.H[i]) * f }; }
  // slower where the road bends, so the view never has to swing faster than TURN rad/s
  speed(s) { const a = this.at(s - .5).h, b = this.at(s + 1.5).h, c = this.at(s + 3.5).h, k = Math.max(Math.abs(wrapAng(b - a)) / 2, Math.abs(wrapAng(c - b)) / 2, Math.abs(wrapAng(c - a)) / 4); return clamp(TURN / Math.max(k, 1e-3), 3.6, CRUISE); }
  // one slice of motion along the road; a pure function of st, so the man can work out where the roach will be
  advance(st, dt) {
    st.t += dt; st.stun = Math.max(0, st.stun - dt); if (st.hold > 0) { st.hold -= dt; if (st.hold <= 0) { st.to = 0; st.w = 6; st.brake = false; } }
    const vt = st.brake ? 0 : this.speed(st.s) * clamp((st.t - .1) / 1.1) * (st.stun > 0 ? .25 : 1); st.v += (vt - st.v) * (1 - Math.exp(-dt * (st.brake ? 14 : 4))); st.s = Math.min(this.len, st.s + st.v * dt);
    if (st.to) for (const u of [.8, 2, 3.2]) { const a = this.at(st.s + u); while (st.to && this.g.sdf(a.x - Math.cos(a.h) * st.to, a.z + Math.sin(a.h) * st.to) < .5) st.to = Math.abs(st.to) < .4 ? 0 : st.to * .8; } // furniture coming up on that side
    const d = st.off - st.to, q = (st.ov + st.w * d) * dt, e = Math.exp(-st.w * dt); st.ov = (st.ov - st.w * q) * e; st.off = st.to + (d + q) * e;
  }
  place(st) { const a = this.at(st.s); return { x: a.x - Math.cos(a.h) * st.off, z: a.z + Math.sin(a.h) * st.off, h: a.h }; }
  predict(T) { const st = { ...this.st }, n = Math.max(1, Math.round(T * 60)); for (let i = 0; i < n; i++) this.advance(st, T / n); return { ...this.place(st), st }; }
  // step aside: to the roomier side, or stop dead when there is no room
  dodge(left) {
    const g = this.g, s = this.st, room = side => { let best = 0; for (let D = 2.5; D >= 1; D -= .3) { let ok = true; for (let u = 0; u <= 1 && ok; u += .25) { const a = this.at(s.s + s.v * Math.min(left + .1, .8) * u); for (const k of [.55, 1]) { const x = a.x - Math.cos(a.h) * side * D * k, z = a.z + Math.sin(a.h) * side * D * k; if (g.sdf(x, z) < .4 || Math.abs(x) > RX - .5 || Math.abs(z) > RZ - .5) { ok = false; break; } } } if (ok) { best = D; break; } } return best; };
    const L = room(-1), R = room(1), D = Math.max(L, R), side = L === R ? (Math.random() < .5 ? -1 : 1) : L > R ? -1 : 1; s.hold = left + .10; s.w = clamp(3.4 / Math.max(left, .05), 12, 30); if (D < 1.7 && s.v * left > 3.4) { s.brake = true; return 'stop'; } s.to = side * Math.max(D, 1); return side < 0 ? 'left' : 'right';
  }
  update() { for (let i = this.goals.length - 1; i >= 0; i--) { const q = this.goals[i]; if (!q.c.on || this.st.s > q.s + 2) this.goals.splice(i, 1); } if (this.len - this.st.s < AHEAD) this.extend(); }
  fill() { let n = 0; while (this.len - this.st.s < AHEAD && n++ < 6) if (!this.extend()) break; }
  extend() {
    const t0 = performance.now(), open = this.cookies ? this.cookies.list.filter(c => c.on && !this.goals.some(q => q.c === c)) : []; let r = open.length ? this.search(open, 6000) : null;
    if (!r) { const w = []; for (let n = 0; n < 200 && w.length < 8; n++) { const x = (Math.random() * 2 - 1) * (RX - 2), z = (Math.random() * 2 - 1) * (RZ - 2), e = this.X.length - 1; if (this.g.reach[this.g.i1(x, z)] && this.g.sdf(x, z) > 1.2 && Math.hypot(x - this.X[e], z - this.Z[e]) > 6) w.push({ x, z }); } r = this.search(w, 12000); if (!r) { this.fails++; this.free = true; } }
    if (r) this.append(r); this.ms = Math.max(this.ms, performance.now() - t0); return !!r;
  }
  append({ pts, goal }) {
    const X = this.X, Z = this.Z, n0 = X.length - 1, b = Math.max(0, n0 - 4), P = [n0 ? [X[b], Z[b]] : [2 * X[0] - pts[1][0], 2 * Z[0] - pts[1][1]], ...pts]; const e = pts[pts.length - 1], q = pts[pts.length - 2]; P.push([2 * e[0] - q[0], 2 * e[1] - q[1]]);
    const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); for (let i = 1; i < P.length - 2; i++) for (let k = 1; k <= 4; k++) { X.push(cr(P[i - 1][0], P[i][0], P[i + 1][0], P[i + 2][0], k / 4)); Z.push(cr(P[i - 1][1], P[i][1], P[i + 1][1], P[i + 2][1], k / 4)); }
    for (let i = n0; i < X.length; i++) { const a = Math.max(0, i - 1), c = Math.min(X.length - 1, i + 1); this.H[i] = Math.atan2(X[c] - X[a], Z[c] - Z[a]); } if (goal.on) this.goals.push({ c: goal, s: this.len }); this.free = false;
  }
  // how much the road has been bending one way lately (rad, left is positive); used to alternate, because circling makes people dizzy
  get wind() { let w = 0; for (let i = this.X.length - 1, n = 0; i > 0 && n < 320; i--, n++) w += wrapAng(this.H[i] - this.H[i - 1]) * (1 - n / 320); return w; }
  // A* over position and heading: every step goes 1 unit forward and may bend a little; bends, tight gaps and dark corners cost extra
  search(goals, budget) {
    const g = this.g, e = this.X.length - 1, sx = this.X[e], sz = this.Z[e], h0 = ((Math.round(this.H[e] / DA) % NH) + NH) % NH, av = this.avoid, wb = clamp(this.wind / 5, -.75, .75); stamp++; hn = 0; let n = 0;
    const est = (x, z) => { let b = 1e9; for (const q of goals) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < b) b = d; } return Math.max(0, Math.sqrt(b) - .8); }, add = (x, z, h, c, p, cl) => { if (n >= MAX * 5) return; N.x[n] = x; N.z[n] = z; N.h[n] = h; N.g[n] = c; N.p[n] = p; N.c[n] = cl; push(n, c + est(x, z)); n++; };
    const c0 = g.sdf(sx, sz); if (this.free) for (let k = 0; k < NH; k++) { const d = Math.min(k, NH - k); add(sx, sz, (h0 + k) % NH, d * DA * 3.2, -1, c0); } else add(sx, sz, h0, 0, -1, c0);
    for (let it = 0; it < budget && hn > 0; it++) {
      const i = pop(), x = N.x[i], z = N.z[i], h = N.h[i], k = (Math.floor((z + RZ) / CELL) * W + Math.floor((x + RX) / CELL)) * NH + h; if (seen[k] === stamp) continue; seen[k] = stamp;
      if (N.p[i] >= 0) for (const q of goals) if ((q.x - x) ** 2 + (q.z - z) ** 2 < .81) { const pts = []; for (let j = i; j >= 0; j = N.p[j]) pts.push([N.x[j], N.z[j]]); pts.reverse(); if (pts.length < 2) continue; return { pts, goal: q }; }
      for (let t = -2; t <= 2; t++) {
        const H = (h + t + NH) % NH, a = H * DA, nx = x + Math.sin(a), nz = z + Math.cos(a); if (Math.abs(nx) > RX - .9 || Math.abs(nz) > RZ - .9) continue; const cl = g.sdf(nx, nz); if (cl < .55 && cl <= N.c[i]) continue; if (g.sdf((x + nx) / 2, (z + nz) / 2) < .4 && N.c[i] >= .55) continue;
        const cv = g.cover(nx, nz); let c = N.g[i] + 1 + [0, .6, 3][Math.abs(t)] * (1 + wb * Math.sign(t)) + (cl < 2 ? (2 - cl) * .9 : 0) + (cv < 1.2 ? 4 : cv < 5 ? .9 : 0); if (av) { const d = Math.hypot(nx - av.x, nz - av.z); if (d < 5) c += (5 - d) * .7; } add(nx, nz, H, c, i, cl);
      }
    } return null;
  }
}
