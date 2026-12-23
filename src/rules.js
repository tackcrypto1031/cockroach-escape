// Every number of the game design lives here, free of graphics, so it can be tested on its own.
export const RULES = {
  cookie: 10,            // points per biscuit
  goal: 1000,            // reaching this clears the game; the score never goes above it
  maxHits: 3,            // slipper hits until the run ends
  step: 10,              // the game speeds up every 10 s
  warn0: 1, warnStep: .1, warnMin: .2,   // time to react: 1 s, 0.1 s shorter per step, never below 0.2 s
  gap0: 2, gapStep: .2, gapMin: 1,       // one attack every 2 s, 0.2 s faster per step, at most one per second
  flight: [              // T: three jumps, each with its own time to react
    { to: 'leg', name: '腿', warn: 1, pts: 20 },
    { to: 'hand', name: '手', warn: .5, pts: 30 },
    { to: 'face', name: '臉', warn: .2, pts: 50 },
  ],
  cooldown: 10,          // seconds after a flight until the next one
  falseStart: .45,       // pressing with nothing to react to locks the key this long, so hammering it does not work
  hammer: .3,            // and every press while it is locked keeps it locked at least this long
  safe: 1.5,             // grace period after being hit
  lag: .04,              // screens and keyboards are late by about this much; without it nobody gets the full time to react
};
const round = v => Math.round(v * 1000) / 1000;
export const level = t => Math.max(0, Math.floor(t / RULES.step + 1e-9));
export const warnTime = t => round(Math.max(RULES.warnMin, RULES.warn0 - RULES.warnStep * level(t)));
export const attackGap = t => round(Math.max(RULES.gapMin, RULES.gap0 - RULES.gapStep * level(t)));

export class Tally {
  constructor() { this.cookies = 0; this.stages = RULES.flight.map(() => 0); this.hits = 0; this.dodges = 0; this.pts = { cookies: 0, flight: 0 }; }
  get score() { return this.pts.cookies + this.pts.flight; }
  get over() { return this.hits >= RULES.maxHits; }
  get won() { return this.score >= RULES.goal; }
  add(kind, n) { const v = Math.min(n, RULES.goal - this.score); this.pts[kind] += v; return v; }
  eat() { this.cookies++; return this.add('cookies', RULES.cookie); }
  stage(i) { this.stages[i]++; return this.add('flight', RULES.flight[i].pts); }
  hit() { if (!this.over) this.hits++; return this.over; }
}
// The one key. cue = { age, warn, done } for whatever is asking for a reaction right now, or null.
export class Reflex {
  constructor() { this.lock = 0; this.n = 0; this.best = Infinity; }
  update(dt) { this.lock = Math.max(0, this.lock - dt); }
  press(cue) { if (this.lock > 0) { this.lock = Math.max(this.lock, RULES.hammer); return 'locked'; } if (!cue) { this.lock = RULES.falseStart; return 'early'; } if (cue.done) return 'again'; this.n++; this.best = Math.min(this.best, cue.age); return 'hit'; }
}
export class Cooldown {
  constructor() { this.state = 'ready'; this.t = 0; }
  start() { if (this.state !== 'ready') return false; this.state = 'fly'; return true; }
  end() { if (this.state === 'fly') { this.state = 'cool'; this.t = RULES.cooldown; } }
  update(dt) { if (this.state !== 'cool') return null; this.t -= dt; if (this.t > 1e-9) return null; this.state = 'ready'; this.t = 0; return 'ready'; }
}
// The three jumps: go (on the way) -> wait (a pause of random length, so it cannot be timed) -> cue (press now!) -> go ...
export class Flight {
  constructor(rng = Math.random) { this.rng = rng; this.stage = 0; this.phase = 'off'; this.t = 0; this.wait = 0; }
  get on() { return this.phase !== 'off'; }
  get spec() { return RULES.flight[Math.min(this.stage, 2)]; }
  start() { this.stage = 0; this.phase = 'go'; this.t = 0; }
  arrived() { if (this.phase !== 'go') return; this.phase = 'wait'; this.t = 0; this.wait = this.stage === 0 ? .15 + .35 * this.rng() : .55 + .75 * this.rng(); }
  press() { if (this.phase !== 'cue') return false; this.stage++; this.phase = this.stage >= RULES.flight.length ? 'done' : 'go'; this.t = 0; return true; }
  update(dt) { this.t += dt; if (this.phase === 'wait' && this.t >= this.wait) { this.phase = 'cue'; this.t = 0; return 'cue'; } if (this.phase === 'cue' && this.t >= this.spec.warn + RULES.lag) { this.phase = 'off'; return 'miss'; } return null; }
  stop() { this.phase = 'off'; }
}
