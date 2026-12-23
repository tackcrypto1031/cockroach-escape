// One-shots, loops and the two film clips' soundtracks, all through Web Audio so sound survives muted autoplay rules.
const ONE = ['slap', 'whoosh', 'crunch', 'step', 'hit', 'coin', 'bonus', 'ready', 'tick', 'takeoff', 'v_roach', 'v_dontrun', 'v_stop', 'v_where', 'v_found', 'v_hehe', 'v_fly', 'v_away', 'v_help', 'v_damn', 'v_scream1', 'v_scream2', 'v_scream3', 'wing', 'scuttle', 'music', 'intro', 'outro'];
export const LOOP = 60 / 158 * 4 * 8;
export class Sound {
  constructor() { this.raw = {}; this.buf = {}; this.mute = false; this.loops = {}; }
  async fetchAll() { await Promise.all(ONE.map(async n => { try { const r = await fetch(`assets/s_${n}.mp3`); if (r.ok) this.raw[n] = await r.arrayBuffer(); } catch { /* the game plays fine without a sound */ } })); }
  // must run inside a click
  unlock() { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; if (!this.c) { this.c = new C(); this.out = this.c.createGain(); const k = this.c.createDynamicsCompressor(); k.threshold.value = -12; k.ratio.value = 5; this.out.connect(k); k.connect(this.c.destination); this.out.gain.value = this.mute ? 0 : 1; this.ready = Promise.all(Object.keys(this.raw).map(async n => { try { this.buf[n] = await this.c.decodeAudioData(this.raw[n]); } catch { /* skip */ } delete this.raw[n]; })); } this.c.resume?.().catch(() => { }); } catch { this.c = null; } }
  setMute(m) { this.mute = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 1, this.c.currentTime, .02); }
  play(n, { g = 1, rate = 1, pan = 0, at = 0 } = {}) { const c = this.c, b = this.buf[n]; if (!c || !b || c.state !== 'running') return null; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); v.connect(p); p.connect(this.out); } else v.connect(this.out); s.start(0, at); return { s, v }; }
  voice(n, o) { if (this.vo) { try { this.vo.s.stop(); } catch { /* already over */ } } this.vo = this.play('v_' + n, o); }
  loop(n, g, o = {}) { let l = this.loops[n]; if (!l && g > 0) { const c = this.c, b = this.buf[n]; if (!c || !b) return; l = this.loops[n] = { s: c.createBufferSource(), v: c.createGain() }; l.s.buffer = b; l.s.loop = true; if (o.a !== undefined) { l.s.loopStart = o.a; l.s.loopEnd = Math.min(o.b, b.duration); } l.v.gain.value = 0; l.s.connect(l.v); l.v.connect(this.out); l.s.start(0, o.at || 0); } if (l) { l.v.gain.setTargetAtTime(g, this.c.currentTime, o.k || .05); if (o.rate) l.s.playbackRate.setTargetAtTime(o.rate, this.c.currentTime, .05); } }
  stop(n, k = .15) { const l = this.loops[n]; if (!l) return; delete this.loops[n]; const t = this.c.currentTime; l.v.gain.cancelScheduledValues(t); l.v.gain.setTargetAtTime(0, t, k); l.s.stop(t + k * 6); }
  stopAll() { for (const n in this.loops) this.stop(n, .05); }
  hold(on) { if (this.c) (on ? this.c.suspend?.() : this.c.resume?.())?.catch?.(() => { }); }
}
