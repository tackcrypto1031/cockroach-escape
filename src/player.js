// The cockroach: runs its planned road by itself, sidesteps, makes the three jumps, and carries the first-person camera.
import * as THREE from 'three';
import { V, Q, clamp, lerp, sstep, damp, wrapAng, fnoise, noise1 } from './util.js';
import { RX, RZ, H } from './world.js';
import { COMFORT } from './comfort.js';
import { Route, CRUISE } from './route.js';
const ease = u => u * u * u * (u * (u * 6 - 15) + 10);
export class Player {
  constructor(grid, cookies) { this.g = grid; this.c = COMFORT.mid; this.p = V(); this.v = V(); this.route = new Route(grid, cookies); this.reset(); }
  reset() { this.p.set(-3.1, H, -5); this.v.set(0, 0, 0); Object.assign(this, { yaw: 2.7, pitch: .75, tr: 0, pr: 0, mode: 'ground', fly: 0, modeT: 0, groundT: 0, gait: 0, roll: 0, shake: 0, kick: 0, fov: 70, eat: 0, t: 0, lift: 0, flow: 0, tunnel: 0, speed: 0, run: 0, nav: null, perch: 0, hold: 0, justLanded: false }); this.pyaw = this.yaw; this.pp = this.p.clone(); }
  get airborne() { return this.mode !== 'ground'; }
  // take over exactly where the film leaves off
  handOver(p, q, fov) { this.p.copy(p); const f = V(0, 0, -1).applyQuaternion(q); this.yaw = Math.atan2(f.x, f.z); this.pitch = Math.asin(clamp(f.y, -1, 1)); this.fov = fov; this.hold = .28; this.pyaw = this.yaw; this.pp.copy(p); }
  begin(avoid) { this.route.begin(this.p.x, this.p.z, this.yaw, avoid); this.route.fill(); }
  // where will the roach be in T seconds if nobody presses anything
  where(T) { return this.route.predict(T); }
  dodge(left) { return this.route.dodge(left); }
  hit() { this.route.st.stun = .55; this.shake = 2.6; this.kick = 1; }
  // ---- in the air: go(where, seconds, bow) flies to a spot that may itself be moving
  go(get, dur, up = 0, side = 0, snap = false) { this.mode = 'fly'; this.perch = 0; this.nav = { a: this.p.clone(), get, dur, t: 0, up, side, snap, done: false }; }
  takeOff(get, man, stand) {
    const b = get(), a = this.p, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, g = this.g; let best = 0, bs = 1e9; this.modeT = 0; const up = clamp(l * .5, 2.5, 6.5);
    for (const side of [0, 4, -4, 8, -8, 12, -12]) { let c = Math.abs(side) * .12; for (let i = 1; i < 24; i++) { const u = i / 24, e = ease(u), k = Math.sin(Math.PI * e), x = a.x + dx * e - dz / l * side * k, z = a.z + dz * e + dx / l * side * k, y = this.flyY(a.y, b.y, u, up); for (const m of [man, stand]) c += Math.max(0, 3.6 - Math.hypot(x - m.x, z - m.z)) * (u < .85 ? 1 : 0); if (Math.abs(x) > RX - 1 || Math.abs(z) > RZ - 1) c += 5; else c += Math.max(0, g.top[g.i2(x, z)] + .9 - y); } if (c < bs) { bs = c; best = side; } } this.go(get, clamp(1 + l / 15, 1.25, 2.3) * this.c.climb, up, best); this.nav.first = true;
  }
  flyY(a, b, u, up) { const k = 1 - (1 - u) ** 2.4; return lerp(a, b, k) + up * Math.sin(Math.PI * ease(u)); }
  follow(get) { this.mode = 'fly'; this.nav = { a: this.p.clone(), get, dur: 1e-3, t: 1, up: 0, side: 0, done: true }; this.perch = 0; }
  land(man) { if (this.mode !== 'fly') return; this.mode = 'land'; this.modeT = 0; this.nav = null; this.perch = 0; this.from = this.p.clone(); let x = this.p.x, z = this.p.z; if (man) { const f = [Math.sin(man.yaw), Math.cos(man.yaw)], d = (x - man.x) * f[0] + (z - man.z) * f[1]; if (d < 9) { x += f[0] * (9 - d); z += f[1] * (9 - d); } } const a = this.g.landing(clamp(x, -RX + 1, RX - 1), clamp(z, -RZ + 1, RZ - 1)) || [-3, -5]; this.target = V(a[0], H, a[1]); this.landD = this.c.drop * clamp(.65 + Math.hypot(a[0] - this.p.x, a[1] - this.p.z) / 20, .9, 1.6); }
  // o: go = follow the road, look = a point to face while in the air, avoid = the man
  update(dt, o) {
    this.t += dt; this.modeT += dt; const g = this.g, c = this.c, R = this.route; let ev = null, wantY = this.yaw, wantP = .08;
    if (this.mode === 'ground') {
      this.groundT += dt; R.avoid = o.avoid; if (this.hold > 0) this.hold -= dt; else { R.update(); if (o.go) R.advance(R.st, dt); } const q = R.place(R.st), a = R.at(R.st.s), L = R.at(R.st.s + c.ahead); { const o = this.p.clone(); this.p.set(q.x, H, q.z); g.collide(this.p, .42); const x = this.p.x - o.x, z = this.p.z - o.z, l = Math.hypot(x, z), m = 34 * dt; if (l > m) this.p.set(o.x + x / l * m, H, o.z + z / l * m); } wantY = Math.hypot(L.x - a.x, L.z - a.z) > .5 ? Math.atan2(L.x - a.x, L.z - a.z) : a.h; if (this.hold > 0) { wantY = this.yaw; wantP = this.pitch; }
    } else if (this.mode === 'land') {
      const u = clamp(this.modeT / this.landD), e = u * u * (3 - 2 * u); this.p.set(lerp(this.from.x, this.target.x, e), lerp(this.from.y, H, ease(u)), lerp(this.from.z, this.target.z, e)); if (u >= 1) { this.mode = 'ground'; this.groundT = 0; this.shake = Math.max(this.shake, .5); this.justLanded = true; R.begin(this.p.x, this.p.z, this.yaw, o.avoid); R.fill(); }
    } else if (this.nav) {
      if (o.look) { const x = o.look.x - this.p.x, z = o.look.z - this.p.z; wantY = Math.atan2(x, z); wantP = clamp(Math.atan2(o.look.y - this.p.y, Math.hypot(x, z)), -.8, .95); }
      const n = this.nav, b = n.get(); n.t += dt; const u = clamp(n.t / n.dur), e = ease(u), k = Math.sin(Math.PI * e), dx = b.x - n.a.x, dz = b.z - n.a.z, l = Math.hypot(dx, dz) || 1; if (u < 1) { this.p.set(n.a.x + dx * e - dz / l * n.side * k, n.first ? this.flyY(n.a.y, b.y, u, n.up) : lerp(n.a.y, b.y, e) + n.up * k, n.a.z + dz * e + dx / l * n.side * k); } else { if (!n.done && (n.t > n.dur + 1.6 || n.snap || !o.look || Math.abs(wrapAng(wantY - this.yaw)) + Math.abs(wantP - this.pitch) < .3)) { n.done = true; ev = 'arrive'; } this.p.lerp(b, 1 - Math.exp(-dt * 12)); }
    }
    // the view follows softly and never faster than the comfort level allows
    const air = this.airborne, yc = c.yaw * (air ? 1.35 : 1), pc = c.pitch * (air ? 1.7 : 1); let dy = wrapAng(wantY - this.yaw); if (!air) dy = Math.sign(dy) * Math.max(0, Math.abs(dy) - c.dead); this.tr = damp(this.tr, clamp(dy * (air ? 2.6 : c.gain), -yc, yc), air ? 7 : 5, dt); this.yaw = wrapAng(this.yaw + this.tr * dt); this.pr = damp(this.pr, clamp((wantP - this.pitch) * 3, -pc, pc), 6, dt); this.pitch += this.pr * dt;
    this.v.copy(this.p).sub(this.pp).multiplyScalar(1 / Math.max(dt, 1e-4)); this.fly = damp(this.fly, this.mode === 'fly' ? 1 - this.perch : this.mode === 'land' ? 1 - sstep(.8, 1, this.modeT / (this.landD || 1)) : 0, 12, dt); const s = Math.hypot(this.v.x, this.v.z); this.speed = damp(this.speed, s, 14, dt); this.run = air ? 0 : clamp(this.speed / 6); this.gait += air ? 0 : s * 3.3 * dt + this.run * 9 * dt;
    this.shake *= Math.exp(-dt * 7); this.kick *= Math.exp(-dt * 5); this.eat = Math.max(0, this.eat - dt * 2.2); this.roll = damp(this.roll, clamp(this.tr * .12, -.3, .3) * c.lean, 6, dt); this.lift = damp(this.lift, air || this.hold > 0 ? 0 : Math.max(0, Math.min(c.eye, g.cover(this.p.x, this.p.z) - .12) - H), 3.5, dt);
    // how much is streaming past the eyes right now: turning, climbing or falling, running
    const yr = Math.abs(wrapAng(this.yaw - this.pyaw)) / Math.max(dt, 1e-4); this.pyaw = this.yaw; const busy = c.tunnel * clamp(Math.max(yr / 1.7, Math.abs(this.v.y) / 14, this.run * .38)); this.pp.copy(this.p); this.tunnel = damp(this.tunnel, busy, busy > this.tunnel ? 9 : 2.5, dt); this.flow = damp(this.flow, c.flow * this.run, 5, dt); return ev;
  }
  camera(cam) {
    const c = this.c, t = this.t, R = this.run, S = this.shake * c.shake, j = S * .055, e = (k, s) => noise1(t * k, s), gait = this.gait, b = c.bob, w = c.sway;
    const q = Q().setFromAxisAngle(V(0, 1, 0), this.yaw + Math.PI).multiply(Q().setFromAxisAngle(V(1, 0, 0), this.pitch)).multiply(Q().setFromEuler(new THREE.Euler(j * e(31, 1) + b * R * .010 * Math.sin(gait * 2 + 1) + w * .010 * fnoise(t * .9, 70), j * e(29, 2) + b * R * .014 * Math.sin(gait) + w * .012 * fnoise(t * .8, 71), j * .8 * e(27, 3) + b * R * .02 * Math.sin(gait + .6) + this.roll + this.kick * c.kick * Math.sin(t * 13), 'YXZ')));
    cam.quaternion.copy(q); cam.position.copy(this.p); cam.position.y += this.lift + .014 * R * Math.sin(gait * 2) * b + .004 * w * Math.sin(t * 5.2) + (this.p.y < 3 ? S * .05 * Math.abs(e(24, 5)) : 0); if (this.p.y < 1) cam.position.y = Math.max(.12, cam.position.y);
    const wantF = (c.fov || (this.airborne ? 84 : 78 + 9 * clamp(this.speed / CRUISE))) + (cam.aspect < 1 ? 8 : 0); this.fov = damp(this.fov, wantF, 3.5, 1 / 60); const f = cam.aspect < 1 ? Math.min(100, this.fov) : this.fov; if (Math.abs(cam.fov - f) > .02) { cam.fov = f; cam.updateProjectionMatrix(); }
    return q;
  }
}
