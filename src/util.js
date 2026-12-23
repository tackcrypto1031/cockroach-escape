import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t));
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAng = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const hi = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
export function noise1(t, seed = 0) { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10); return lerp(hi(i * 7919 + seed * 104729 + 13), hi((i + 1) * 7919 + seed * 104729 + 13), u) * 2 - 1; }
export const fnoise = (t, seed = 0) => (noise1(t, seed) + .5 * noise1(t * 2.13, seed + 31) + .25 * noise1(t * 4.41, seed + 57)) / 1.75;
const TY = { u16: Uint16Array, u32: Uint32Array, f32: Float32Array, i16: Int16Array, i8: Int8Array, u8: Uint8Array };
export function b64(s, type = 'u8') { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return new TY[type](u.buffer); }
export const scaled = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * k; return o; };
export function frameQ(dir, zref) { const y = dir.clone().normalize(), z = zref.clone().addScaledVector(y, -zref.dot(y)); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x).addScaledVector(y, -(y.y * y.x + y.z * y.y + y.x * y.z)); z.normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); }
export function lookQ(dir, up = V(0, 1, 0)) { const z = dir.clone().normalize(), x = V().crossVectors(up, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); }
