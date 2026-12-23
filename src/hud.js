// DOM side of the game: numbers, call-outs, and the one big "press now" sign.
import { RULES, warnTime, attackGap } from './rules.js';
export const $ = id => document.getElementById(id);
const ROACH = '<svg viewBox="0 0 34 42"><g fill="none" stroke="#5a260c" stroke-width="2" stroke-linecap="round"><path d="M15 9C12 3 8 2 4 1M19 9c3-6 7-7 11-8M11 17 3 12M23 17l8-5M10 24H2M24 24h8M11 31l-7 7M23 31l7 7"/></g><path d="M17 7c6 0 8 6 8 16 0 9-3 17-8 17S9 32 9 23C9 13 11 7 17 7z" fill="#a34a16"/><path d="M17 7c4.600 0 7 3 7.600 8.500-4 2.400-11.200 2.400-15.200 0C10 10 12.400 7 17 7z" fill="#ffcf7a"/><path d="M17 17v22" stroke="#5a260c" stroke-width="1.600"/><path d="M12 20c-.8 6 0 12 2 16" stroke="#e58a3c" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
export const ICON = { pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>', on: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8c2 2 2 6 0 8M18.500 5.500c3.500 3.500 3.500 9.500 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' };
const text = (e, s) => { if (e.textContent !== s) e.textContent = s; }, again = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
// every letter gets its own scrap of paper
export const cut = (s, seed = 0) => [...s].map((c, i) => c === ' ' ? ' ' : `<i class="c${(i * 7 + seed * 3 + (i >> 2)) % 4}" style="--i:${i};--r:${[-7, 5, -3, 8, -5, 4][(i * 5 + seed) % 6]}deg;--s:${[1, 1.13, .94, 1.06, 1.1][(i * 3 + seed) % 5]}">${c}</i>`).join('');
export class Hud {
  constructor() { this.lives(0); this.pops = $('pops'); this.ring = $('cue').querySelector('.g'); this.lamps = [...$('cue').querySelectorAll('.lamps i')]; }
  lives(h) { const n = RULES.maxHits; $('lives').innerHTML = Array.from({ length: n }, (_, i) => `<span${i >= n - h ? ' class="x"' : ''}>${ROACH}</span>`).join(''); $('lives').setAttribute('aria-label', `還能挨 ${n - h} 下`); }
  score(n) { const e = $('pts'); if (e.textContent === String(n)) return; e.textContent = n; $('bar').firstElementChild.style.transform = `scaleX(${n / RULES.goal})`; if (n) again($('score'), 'up'); }
  time(t) { const s = Math.floor(t); text($('clock'), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); text($('warn'), warnTime(t).toFixed(1)); text($('gap'), attackGap(t).toFixed(1)); const top = warnTime(t) <= RULES.warnMin; $('next').style.transform = `scaleX(${top ? 1 : (t % RULES.step) / RULES.step})`; }
  faster(t) { again($('pace'), 'up'); this.cutin('angry', '拖鞋變快了！', `反應只剩 ${warnTime(t).toFixed(1)} 秒`); }
  // a slice of the man's face across the top of the picture
  cutin(who, s, sub = '') { const e = $('cutin'); $('call').className = 'cut'; e.className = ''; void e.offsetWidth; e.querySelector('.cut').innerHTML = cut(s, 5); e.querySelector('em').textContent = sub; e.className = `on ${who}`; clearTimeout(this.ct); this.ct = setTimeout(() => { e.className = ''; }, 1150); }
call(s, long) { const e = $('call'); if (this.now === s && e.classList.contains('on')) return; this.now = s; e.setAttribute('aria-label', s); e.innerHTML = cut(s, s.length); e.className = 'cut'; void e.offsetWidth; e.className = long ? 'cut on long' : 'cut on'; }
  pop(s, big) { const b = document.createElement('b'); b.textContent = s; if (big) b.className = 'big'; b.style.setProperty('--x', `${(Math.random() - .5) * 160 | 0}px`); this.pops.append(b); setTimeout(() => b.remove(), 1000); while (this.pops.children.length > 6) this.pops.firstChild.remove(); }
  // red with a closing ring = press now; three lamps = the next jump is about to be asked for
  cue(c, wait = -1, lock = 0) {
    const e = $('cue'), m = c ? 'now' : wait >= 0 ? 'wait' : ''; if (e.dataset.m !== m) e.dataset.m = m; if (c) { const p = Math.min(1, c.age / c.warn); this.ring.setAttribute('transform', `scale(${(1.62 - .62 * p).toFixed(3)}) rotate(${(p * 24).toFixed(1)})`); } else if (m) this.lamps.forEach((l, i) => l.classList.toggle('on', wait >= i / 3)); const k = lock > 0; if (this.lk !== k) { this.lk = k; document.body.classList.toggle('locked', k); } const d = $('dodge'); if (d.classList.contains('now') !== !!c) d.classList.toggle('now', !!c);
  }
  say(s, c) { const e = $('verdict'); e.innerHTML = s; e.className = ''; void e.offsetWidth; e.className = c; }
  hit(t) { this.say(`${t < .25 ? '神反應！' : t < .45 ? '漂亮！' : '閃過！'}<b>${t.toFixed(2)}</b>秒`, 'ok'); }
  early() { this.say('太早了！', 'no'); }
  tap() { again($('dodge'), 'tap'); }
  ready() { again($('fly'), 'go'); }
  fly(f, flight) { const b = $('fly'), l = b.querySelector('.lv'), em = b.querySelector('em'), on = f.state === 'fly', n = flight ? flight.stage : 0; b.classList.toggle('cool', f.state === 'cool'); text(em, f.state === 'cool' ? `${Math.ceil(f.t)} 秒` : !on ? '起飛' : n < 3 && flight.on ? `往${flight.spec.name}` : '得手'); l.style.transform = `scaleY(${f.state === 'cool' ? (1 - f.t / RULES.cooldown).toFixed(3) : on ? (n / 3).toFixed(3) : 1})`; }
}
