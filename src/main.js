import * as THREE from 'three';
import { V, Q, clamp, sstep, lerp } from './util.js';
import { Engine } from './engine.js';
import { RULES, Tally, Reflex, Cooldown, Flight, level } from './rules.js';
import { Player } from './player.js';
import { Limbs } from './limbs.js';
import { Chaser, FILM } from './chaser.js';
import { Danger, Puffs, Cookies } from './fx.js';
import { Sound, LOOP } from './audio.js';
import { Hud, $, ICON, cut } from './hud.js';
import { U } from './look.js';
import { COMFORT } from './comfort.js';
import { LINK, card, copyLink, words } from './share.js';
import { RX, RZ } from './world.js';

const TAKE = { p: V(-3.1043, .17, -5.0097), q: Q().set(-.412, .1007, -.0506, -.9042), fov: 70 }, NEST = 4.25, LOOP_END = 12.2; // room units, 1 = 10 cm
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, lite = (() => { try { return sessionStorage.getItem('roach-lite') === '1'; } catch { return false; } })(), phone = lite || touch && Math.min(screen.width, screen.height) < 900;
const body = document.body, video = { intro: $('intro'), outro: $('outro') }, snd = new Sound(); document.documentElement.classList.toggle('touch', touch); body.classList.toggle('touch', touch);
let E, hud, player, limbs, chaser, danger, puffs, cookies, tally = new Tally(), key = new Reflex(), cool = new Cooldown(), flight = new Flight(), gt = 0, inv = 0, koT = 0, lvl = 0, hurt = 0, last = 0, slow = 1, nestSrc = null, urls = {}, rafOn = true, shownAt = 0, tip = 0, due = false, by = Infinity, lost = 0, dirty = false;
// comfort level, remembered in this browser
const set = { c: calm ? 'max' : 'mid' }; try { const o = JSON.parse(localStorage.getItem('roach-set') || '{}'); if (COMFORT[o.c]) set.c = o.c; } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem('roach-set', JSON.stringify(set)); } catch { /* private mode */ } };
for (const id of ['set1', 'set2']) { $(id).innerHTML = `<b id="${id}h">防暈</b><div class="seg" role="group" aria-labelledby="${id}h">${Object.entries(COMFORT).map(([k, v]) => `<button type="button" id="${id}-${k}" data-c="${k}">${v.name}</button>`).join('')}</div><small></small>`; $(id).addEventListener('click', e => { const k = e.target.dataset?.c; if (k) { comfort(k); keep(); } }); }
function comfort(k) { set.c = k; if (player) player.c = COMFORT[k]; body.classList.toggle('still', COMFORT[k].still); body.classList.toggle('calm', k === 'max'); for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-pressed', b.dataset.c === k); for (const e of document.querySelectorAll('.set small')) e.textContent = COMFORT[k].note; }
comfort(set.c); document.querySelectorAll('[data-cut]').forEach((e, i) => { e.innerHTML = cut(e.dataset.cut, i * 2 + 1); });
const state = s => { body.dataset.state = s; }, is = s => body.dataset.state === s;
const fail = m => { $('failmsg').textContent = m; state('fail'); };
const pan = p => { const d = p.clone().sub(player.p), l = d.length() || 1; return clamp((-d.x * Math.cos(player.yaw) + d.z * Math.sin(player.yaw)) / l * .8, -.8, .8); };
const buzz = n => { if (navigator.vibrate) try { navigator.vibrate(n); } catch { /* not allowed */ } };

// ---------------------------------------------------------------- loading
$('bpause').innerHTML = ICON.pause + (touch ? '' : '<small>Esc</small>'); $('bmute').innerHTML = ICON.on; $('reload').onclick = () => location.reload();
const clip = async n => { const r = await fetch(`assets/${n}_${phone ? 'lo' : 'hi'}.mp4`); if (!r.ok) throw new Error(n); urls[n] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); video[n].src = urls[n]; };
(async () => {
  try {
    E = new Engine($('view'), phone); let a = 0, v = 0; const show = () => { const p = Math.floor((a * .85 + v * .15) * 100); $('start').firstElementChild.style.width = p + '%'; $('start').lastElementChild.textContent = `載入中 ${p}%`; }; show();
    const film = clip('intro').catch(() => { }).then(() => { v = 1; show(); }); await Promise.all([E.load(p => { a = p; show(); }), film, snd.fetchAll()]);
    hud = new Hud(); limbs = new Limbs(); E.scene.add(limbs.group, limbs.body); E.cam.layers.enable(1); danger = new Danger(E.scene); puffs = new Puffs(E.scene); cookies = new Cookies(E.scene, E.grid, E.cookieData); player = new Player(E.grid, cookies); player.c = COMFORT[set.c]; chaser = new Chaser(E.grid, E.man, on); chaser.free = chaser.spots();
    fresh(); step(1 / 60); draw(1 / 60); $('start').disabled = false; $('start').lastElementChild.textContent = '開始逃跑'; state('title'); if (document.hasFocus()) $('start').focus({ preventScroll: true }); clip('outro').catch(() => { }); last = performance.now(); requestAnimationFrame(frame); window.GAME.ready = true;
  } catch (e) { console.warn(e); fail(/WebGL|context/i.test(String(e)) ? '這個瀏覽器沒有開啟 WebGL，沒辦法畫出 3D 畫面。請換一個瀏覽器或開啟硬體加速。' : '有檔案沒載入成功，可能是網路斷了一下。'); }
})();

// ---------------------------------------------------------------- what the man does to us
const on = {
  warn(a) { danger.show(a); snd.play('tick', { g: .6, rate: 1.1 + (1 - a.warn) * .7 }); }, cancel(a) { danger.hide(a); }, swing(a) { snd.play('whoosh', { g: .55, rate: a.kind === 'throw' ? 1.25 : 1, pan: pan(a.P) }); },
  impact(a) { const d = Math.hypot(a.P.x - player.p.x, a.P.z - player.p.z), k = clamp(1.25 - d / 24, .2, 1); snd.play('slap', { g: k, rate: .94 + Math.random() * .12, pan: pan(a.P) }); puffs.dust(a.P, phone ? .5 : 1); player.shake = Math.max(player.shake, 1.35 * clamp(1.5 - d / 13, .1, 1.2)); },
  // the verdict: the key was pressed while the circle was closing, or it was not
  judge(a) {
    if (!is('play') || a.dodged || player.airborne || inv > 0) return; const over = tally.hit(); hud.lives(tally.hits); hud.cue(null); inv = RULES.safe; hurt = 1; player.hit(); snd.play('hit', { g: 1 }); buzz(120);
    if (over) knockout(); else { hud.call(tally.hits === 1 ? '沒躲開！' : '再一下就完了！'); chaser.gloat(); }
  },
  step(x, z, k) { const d = Math.hypot(x - player.p.x, z - player.p.z); if (d < 26 && !is('title')) { snd.play('step', { g: k * clamp(1 - d / 26) * .8, rate: .92 + Math.random() * .16, pan: pan(V(x, 0, z)) }); if (player.p.y < 3 && d < 9) player.shake = Math.max(player.shake, .22 * k * (1 - d / 9)); } },
  voice(n) { if (is('play') || is('ko') || is('win')) snd.voice(n, { g: .8 * clamp(1.35 - Math.hypot(chaser.x - player.p.x, chaser.z - player.p.z) / 45, .35, 1), pan: pan(V(chaser.x, 0, chaser.z)) }); },
  self(what) { if (what === 'smack') { const h = E.man.headPos; snd.play('slap', { g: 1 }); snd.play('hit', { g: .6, rate: .9 }); snd.voice('scream3', { g: .8 }); puffs.sparks(h.clone().addScaledVector(player.p.clone().sub(h).normalize(), 1.2)); hud.call('自己拍倒自己！'); buzz(60); } else { snd.play('step', { g: 1.2, rate: .55 }); snd.play('slap', { g: .5, rate: .6 }); const f = V(Math.sin(chaser.yaw), 0, Math.cos(chaser.yaw)); puffs.dust(V(chaser.x, 0, chaser.z).addScaledVector(f, -4), .8); player.shake = Math.max(player.shake, .8); } },
};

// ---------------------------------------------------------------- flow
function fresh() { tally = new Tally(); key = new Reflex(); cool = new Cooldown(); flight = new Flight(); gt = inv = koT = lvl = hurt = tip = 0; slow = 1; due = false; player.reset(); player.handOver(TAKE.p, TAKE.q, TAKE.fov); chaser.reset(); chaser.nextAt = 2.4; danger.clear(); cookies.reset(player.p); player.begin(chaser); hud.score(0); hud.lives(0); hud.time(0); hud.fly(cool); hud.cue(null); if (nestSrc) { try { nestSrc.s.stop(); } catch { /* over */ } nestSrc = null; } }
const run = v => { try { return Promise.resolve(v.play()).then(() => true, () => false); } catch { return Promise.resolve(false); } }, soon = (p, ms, no) => Promise.race([p, new Promise(r => setTimeout(r, ms, no))]), curtain = on => $('black').classList.toggle('on', on);
// some browsers (inside other apps, or saving battery) only play a video that was once started by a click: do that now for the closing clip
const bless = v => { run(v); v.pause(); };
async function start() {
  snd.unlock(); bless(video.outro); window.focus(); $('view').focus({ preventScroll: true }); fresh(); if (!urls.intro) return begin(); state('intro'); by = performance.now() + 13000; const v = video.intro; v.currentTime = 0; v.classList.add('on'); if (!await soon(run(v), 2500, false)) return is('intro') ? begin() : undefined; await snd.ready; if (is('intro')) nestSrc = snd.play('intro', { g: .9, at: v.currentTime });
}
function begin() { if (is('play')) return; state('play'); by = Infinity; curtain(false); video.intro.classList.remove('on'); setTimeout(() => video.intro.pause(), 400); if (nestSrc) { const s = nestSrc; nestSrc = null; try { s.v.gain.setTargetAtTime(0, snd.c.currentTime, .12); s.s.stop(snd.c.currentTime + .8); } catch { /* over */ } } body.classList.add('fresh'); hud.call(touch ? '紅圈一出現，馬上點畫面！' : '紅圈一出現，馬上按空白鍵！', true); }
video.intro.addEventListener('timeupdate', () => { if (is('intro') && video.intro.currentTime > 9.06) begin(); }); video.intro.addEventListener('ended', () => { if (is('intro')) begin(); });
function knockout() { state('ko'); koT = 0; slow = .28; hud.cutin('angry', '打中三下！', '逃回窩裡'); chaser.gloat(); snd.stop('music', .5); snd.stop('wing'); }
// a thousand points: the game gives up
function win() { state('win'); koT = 0; hud.cue(null); hud.call('1000 分！強制通關', true); snd.play('bonus', { g: 1 }); snd.play('ready', { g: .8 }); snd.stop('music', .8); puffs.sparks(player.p.clone().add(V(Math.sin(player.yaw) * 3, 1.2, Math.cos(player.yaw) * 3)), 70); if (!flight.on) chaser.panicRun(); danger.clear(); }
// going home. The curtain must open again whatever happens to the clip: not loaded yet, refused by the browser, or stuck half way.
// A still of the nest lies behind the video, so there is always something to see behind the result.
async function goHome() {
  curtain(true); state('outro'); by = performance.now() + 6500; snd.stopAll(); await new Promise(r => setTimeout(r, 420)); const v = video.outro; let ok = false; if (urls.outro) { v.currentTime = 0; ok = await soon(run(v), 1500, false); }
  if (!is('outro')) return; v.classList.add('on'); if (ok) { nestSrc = snd.play('outro', { g: .95 }); setTimeout(() => curtain(false), 120); } else { if (urls.outro) v.currentTime = NEST; results(); }
}
video.outro.addEventListener('timeupdate', () => { const v = video.outro; if (is('outro') && v.currentTime > 4.1) results(); if (v.dataset.loop && v.currentTime > LOOP_END) v.currentTime = NEST; });
video.outro.addEventListener('ended', () => { const v = video.outro; if (is('outro')) results(); v.dataset.loop = 1; v.currentTime = NEST; run(v); snd.loop('outro', .5, { a: NEST, b: LOOP_END, at: NEST, k: .4 }); });
const mmss = s => `${s >= 60 ? Math.floor(s / 60) + ' 分 ' : ''}${Math.floor(s % 60)} 秒`;
function results() {
  by = Infinity; curtain(false);
  const n = tally.score, won = tally.won; let old = {}; try { old = JSON.parse(localStorage.getItem('roach-best2') || '{}'); } catch { /* first time */ } const best = +old.score || 0, fast = +old.time || 0, up = won ? !fast || gt < fast : n > best;
  try { localStorage.setItem('roach-best2', JSON.stringify({ score: Math.max(best, n), time: won ? (fast ? Math.min(fast, gt) : gt) : fast })); } catch { /* private mode */ }
  const F = tally.stages, rows = [['吃餅乾', `${tally.cookies} 片`, tally.pts.cookies], ['飛到腿、手、臉', `${F[0]}、${F[1]}、${F[2]} 次`, tally.pts.flight], ['閃過拖鞋', `${tally.dodges} 次`, ''], ['最快反應', key.n ? `${key.best.toFixed(2)} 秒` : '還沒有', '']];
  $('rows').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join(''); $('rh').textContent = won ? '強制通關！' : '逃回窩裡了'; $('result').classList.toggle('won', won); $('result').querySelector('.hero').src = `assets/ui_${won ? 'roach' : 'slipper'}.webp`; $('total').firstElementChild.textContent = n;
  $('best').textContent = won ? `${mmss(gt)}通關，${up ? '新紀錄！' : `最快 ${mmss(fast)}`}` : `撐了 ${mmss(gt)}，${up ? '新紀錄！' : `最高紀錄 ${best} 分`}`; $('best').className = up ? 'new' : ''; run1 = { won, score: n, time: mmss(gt), rows: rows.map(r => r.slice(0, 2)) }; dropCard(); state('score'); shownAt = performance.now(); $('again').focus({ preventScroll: true });
}
function replay() { if (!is('score') || performance.now() - shownAt < 700) return; state('outro2'); snd.unlock(); bless(video.outro); curtain(true); snd.stopAll(); setTimeout(() => { const v = video.outro; v.classList.remove('on'); v.pause(); delete v.dataset.loop; fresh(); window.focus(); $('view').focus({ preventScroll: true }); begin(); }, 420); }
// ---------------------------------------------------------------- sharing a run
let run1 = null, shot = null, shotUrl = ''; const say = s => { $('smsg').textContent = s; };
function dropCard() { shot = null; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = ''; $('cardimg').hidden = true; $('cardimg').removeAttribute('src'); $('cardwait').textContent = '成績圖製作中'; $('ssave').disabled = $('sgo').disabled = true; say(''); }
const canFiles = f => { try { return !!navigator.share && !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
async function openShare() {
  if (!is('score') || !run1) return; state('share'); say(''); $('sgo').hidden = !navigator.share; $('ssave').classList.toggle('alt', !!navigator.share); $('copy2').focus({ preventScroll: true }); if (shot) return; const mine = run1;
  try { const b = await card(mine); if (mine !== run1) return; shot = new File([b], `cockroach-escape-${mine.score}.jpg`, { type: 'image/jpeg' }); shotUrl = URL.createObjectURL(b); $('cardimg').src = shotUrl; $('cardimg').alt = `成績圖：${words(mine)}`; $('cardimg').hidden = false; $('ssave').disabled = false; if (touch) say('長按圖片也可以儲存'); } catch (e) { console.warn(e); if (mine !== run1) return; $('cardwait').textContent = '成績圖做不出來'; say('還是可以複製連結給朋友。'); }
  $('sgo').disabled = false;
}
function closeShare() { if (!is('share')) return; state('score'); $('toshare').focus({ preventScroll: true }); }
async function sendShare() {
  if (!run1) return; try { await navigator.share(shot && canFiles(shot) ? { files: [shot], text: words(run1) } : { title: '蟑螂大逃亡', text: words(run1) }); say('分享出去了'); } catch (e) { if (e.name !== 'AbortError') { console.info('share', e.name); say('這個瀏覽器不能直接分享，請下載圖片或複製連結。'); } }
}
function saveShot() { if (!shot) return; const a = document.createElement('a'); a.href = shotUrl; a.download = shot.name; document.body.append(a); a.click(); a.remove(); say(touch ? '沒有自動存下來的話，長按圖片儲存' : '圖片已開始下載'); }
async function copyTo(b) { const ok = await copyLink(); if (ok) { b.textContent = '已複製'; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = '複製連結'; }, 1800); say(is('share') ? '連結已複製，貼給朋友就能玩' : ''); } else { if (is('score')) { await openShare(); } $('smsg').innerHTML = `複製不了，請自己選取這個網址：<a href="${LINK}" target="_blank" rel="noopener">${LINK}</a>`; } }
$('toshare').onclick = openShare; $('sback').onclick = closeShare; $('sgo').onclick = sendShare; $('ssave').onclick = saveShot; for (const id of ['copy1', 'copy2']) $(id).onclick = () => copyTo($(id)); $('share').addEventListener('click', e => { if (e.target === $('share')) closeShare(); });
function pause() { if (!is('play')) return; state('pause'); snd.hold(true); $('resume').focus({ preventScroll: true }); }
function resume() { if (!is('pause') || lost) return; snd.hold(false); state('play'); $('view').focus({ preventScroll: true }); }

// ---------------------------------------------------------------- the two things a player can do
const spot = n => () => chaser.spot(n);
const threat = () => chaser.att.find(a => !a.void && !a.judged && !player.airborne);
// what asks for a reaction right now: the slipper on the ground, or the next jump in the air
function cueNow() { if (flight.on) return flight.phase === 'cue' ? { age: Math.min(flight.t, flight.spec.warn), warn: flight.spec.warn, jump: true } : null; const a = threat(); return a ? { age: Math.min(chaser.t - a.t0, a.warn), warn: a.warn, done: a.dodged, a } : null; }
function press() {
  if (!is('play')) return; hud.tap(); if (flight.on && (flight.phase === 'go' || flight.phase === 'done') || chaser.s) return; if (!flight.on && player.airborne) return; const cue = cueNow(), r = key.press(cue); if (r === 'early') { hud.early(); snd.play('step', { g: .5, rate: 2 }); return; } if (r !== 'hit') return;
  hud.hit(cue.age); body.classList.remove('fresh');
  if (cue.jump) { const n = flight.stage; flight.press(); chaser.stage = flight.stage; snd.play('takeoff', { g: .7, rate: 1.25 }); player.go(spot(['leg', 'hand', 'face'][n]), [.55, .6, .42][n], [.5, 1.2, .3][n], 0, n === 2); }
  else { cue.a.dodged = true; tally.dodges++; const left = Math.max(0, cue.a.T - chaser.t); player.dodge(left); miss(cue.a, left); snd.play('whoosh', { g: .35, rate: 1.7 }); if (tally.dodges === 1) tip = gt + .9; }
}
// no room to step aside, or pressed at the very last moment: then it is the man who misses
function miss(a, left) { const w = player.where(left), f = player.route.at(player.route.st.s).h; let x = a.P.x - w.x, z = a.P.z - w.z, d = Math.hypot(x, z); if (d > 1.9) return; if (d < .3) { x = Math.sin(f); z = Math.cos(f); d = 1; } a.P.x = clamp(w.x + x / d * 2, -RX + .7, RX - .7); a.P.z = clamp(w.z + z / d * 2, -RZ + .7, RZ - .7); danger.move(a); }
function take() { if (!is('play') || player.mode !== 'ground' || chaser.s || !cool.start()) return; const u = chaser.scared(player.p); danger.clear(); hud.cue(null); flight.start(); player.takeOff(spot('hover'), { x: chaser.x, z: chaser.z }, u); snd.play('takeoff', { g: .9 }); hud.call('起飛！人類嚇到不敢動'); body.classList.remove('fresh'); return u; }
function arrive() {
  const n = flight.stage; if (n > 0) { const q = RULES.flight[n - 1], got = tally.stage(n - 1); hud.pop('+' + got, true); if (n < 3) hud.call(`飛到${q.name}上！`); else hud.cutin('scared', '飛到臉上！'); snd.play(n < 3 ? 'coin' : 'bonus', { g: .8, rate: 1 + n * .1 }); if (n < 3) chaser.on.voice(n === 1 ? 'scream1' : 'help'); chaser.voiceT = 1.8; player.perch = 1; }
  if (n < 3) flight.arrived(); else { chaser.smackSelf(); const f = V(Math.sin(chaser.yaw), 0, Math.cos(chaser.yaw)), at = E.man.headPos.clone(); player.follow(() => backOff(at, f)); }
}
// the roach leaves the face just before the slipper arrives, exactly as in the film
function backOff(at, f) { const s = chaser.s || FILM.away, k = sstep(FILM.leave, 40.3, s), p = (s < FILM.leave ? chaser.spot('face') : at.clone().addScaledVector(f, 2.15 + 5.6 * k).add(V(0, 1.1 * k, 0))); p.x = clamp(p.x, -RX + 1.2, RX - 1.2); p.z = clamp(p.z, -RZ + 1.2, RZ - 1.2); return p; }
function shaken() { flight.stop(); cool.end(); chaser.shake(); player.land(chaser); hud.cue(null); hud.call('太慢了，被甩掉'); snd.play('whoosh', { g: .7 }); }

// ---------------------------------------------------------------- one slice of game time
const kneeAt = s => V(s.x + Math.cos(s.yaw) * 1.1, 5.6, s.z - Math.sin(s.yaw) * 1.1);
function lookAt() { if (!player.airborne) return null; const h = E.man.headPos; if (chaser.s) return chaser.s < 40 ? h : h.clone().lerp(E.man.b.spine_02.position, .5); if (!flight.on) return null; const st = flight.stage, m = E.man; if (st === 0) return flight.phase === 'go' && player.nav?.t < player.nav?.dur ? kneeAt(chaser.stand) : m.b.calf_l.position.clone().add(V(0, .9, 0)); if (st === 1) return h.clone().lerp(m.wL, .35); return h; }
function step(dt) {
  const live = is('play'), act = live || is('win');
  if (live) { gt += dt; inv = Math.max(0, inv - dt); key.update(dt); if (cool.update(dt) === 'ready') { snd.play('ready', { g: .6 }); hud.ready(); } if (level(gt) > lvl) { lvl = level(gt); if (lvl <= 8) due = true; } if (due && !flight.on && !chaser.s && !player.airborne) { due = false; hud.faster(gt); } if (tip && gt > tip) { tip = 0; if (cool.state === 'ready') { hud.call(touch ? '按「起飛」飛去嚇人類' : '按 T 飛去嚇人類', true); hud.ready(); } } }
  if (act && player.update(dt, { go: true, look: lookAt(), avoid: chaser }) === 'arrive' && flight.on) arrive(); else if (!act) player.update(dt * .6, { go: true, look: lookAt(), avoid: chaser });
  if (live && flight.on) { const e = flight.update(dt); if (e === 'cue') { snd.play('tick', { g: .8, rate: 1.3 + .3 * flight.stage }); player.perch = flight.stage ? 1 : 0; } if (e === 'miss') shaken(); }
  const was = chaser.s, f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)); chaser.think(dt, player.p, player.v, f, gt, live && player.mode === 'ground' && player.groundT > .8 && !flight.on, T => player.where(T)); E.man.pose(chaser.state(player.p), dt);
  if (flight.on && was && (chaser.s > FILM.away || !chaser.s)) { flight.stop(); cool.end(); player.land(chaser); }
  if (player.justLanded) { player.justLanded = false; snd.play('step', { g: .4, rate: 1.7 }); puffs.dust(player.p, .3); }
  const ate = cookies.update(dt, player.t, player.p, live && !player.airborne, player.airborne ? null : { ...player.route.at(player.route.len), wind: player.route.wind }); if (ate) { const got = tally.eat(); player.eat = 1; snd.play('crunch', { g: .9, rate: .95 + Math.random() * .15 }); snd.play('coin', { g: .55 }); puffs.crumbs(V(ate.x, .1, ate.z)); hud.pop('+' + got); }
  if (live && tally.won) win(); danger.update(chaser.t, dt); puffs.update(dt); hurt *= Math.exp(-dt * 2.6);
}
function draw(dt) {
  U.uT.value = player.t; const q = player.camera(E.cam), air = player.airborne, c = player.c, cue = is('play') ? cueNow() : null; U.uFlow.value = player.flow; $('tunnel').style.opacity = player.tunnel.toFixed(3); limbs.update({ t: player.t, gait: player.gait * 2, run: player.run, fly: player.fly, eat: player.eat, alert: is('play') ? .5 : .2, fov: E.cam.fov, pitch: player.pitch, H: .17, sway: V(0, 0, 0), p: E.cam.position, q, ant: c.ant, wing: c.wing, k: 1 + player.lift / .17 });
  limbs.body.visible = player.p.y < 3 || player.fly > .3; puffs.k.value = E.h * E.pr * .5; E.render(chaser.x, chaser.z); hud.score(tally.score); hud.time(gt); hud.fly(cool, flight);
  hud.cue(cue && !cue.done ? cue : null, is('play') && flight.on && flight.phase === 'wait' ? flight.t / flight.wait : -1, key.lock); let edge = hurt * .95; if (cue && !cue.done) edge = Math.max(edge, c.still ? .55 : .5 + .2 * Math.sin(chaser.t * 26)); $('hurt').style.opacity = edge.toFixed(2);
  if (is('play') || is('win')) { if (is('play')) snd.loop('music', air ? .26 : .34, { a: LOOP * .6, b: LOOP * 1.6, k: .3 }); snd.loop('wing', player.fly > .05 ? .30 * player.fly : 0, { rate: 1 + player.speed / 60 }); snd.loop('scuttle', .42 * player.run, { rate: .85 + .35 * player.run }); }
}
let bugs = 0; const safe = f => { try { f(); } catch (e) { if (!bugs++) console.error(e); } }; // one bad moment must not stop the picture
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000; if (!(real > 0)) return; /* a coarse browser clock can show the same time twice */ last = now; if (!rafOn || document.hidden) return; const dt = Math.min(real, .1);
  if (performance.now() > by) { by = Infinity; if (is('intro')) begin(); else if (is('outro')) results(); }
  if (lost) { if (is('play')) pause(); if (is('pause') && performance.now() - lost > 6000) { lost = 0; return fail('這台裝置的繪圖功能中斷了，畫面救不回來。重新載入就能再玩，之後會自動改用比較省資源的畫質。'); } }
  if (is('play') || is('ko') || is('win')) { if (is('ko')) { koT += dt; if (koT > 1.35) return goHome(); } if (is('win')) { koT += dt; if (koT > 1.9 && (!chaser.s || chaser.s > 41.3)) return goHome(); } if (real < .5) E.pace(real); const g = dt * slow, n = Math.max(1, Math.ceil(g / .0168)); for (let i = 0; i < n; i++) safe(() => step(g / n)); safe(() => draw(g)); dirty = false; }
  else if (dirty && !lost) { dirty = false; safe(() => draw(0)); } // the window changed size, or the graphics came back, while nothing is moving
}
addEventListener('resize', () => { dirty = true; });
// the graphics chip can be taken away at any time: driver reset, low memory, the phone switching apps. Pause, and go on when it is back.
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); lost = performance.now(); try { sessionStorage.setItem('roach-lite', '1'); } catch { /* private mode */ } if (is('play')) pause(); $('gone').hidden = false; $('resume').disabled = true; });
$('view').addEventListener('webglcontextrestored', () => { lost = 0; dirty = true; $('gone').hidden = true; $('resume').disabled = false; if (is('pause')) $('resume').focus({ preventScroll: true }); });

// ---------------------------------------------------------------- input: one key to react, one key to fly
// physical key codes, so a Chinese input method in the way does not matter
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (is('share') && e.code === 'Escape') return closeShare(); if (is('play')) { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); } else if (e.code === 'KeyT') { if (!e.repeat) take(); e.preventDefault(); } else if (e.code === 'Escape' || e.code === 'KeyP') pause(); else if (e.code === 'KeyM' && !e.repeat) mute(); } else if (is('pause') && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) resume(); else if (e.code === 'Space' && (is('ko') || is('win') || is('outro') || is('outro2') || is('score') && (e.repeat || performance.now() - shownAt < 700))) e.preventDefault(); });
// a held or late Space must not click whatever button has the focus
addEventListener('keyup', e => { if (e.code === 'Space' && (is('play') || is('score') && performance.now() - shownAt < 700)) e.preventDefault(); });
// coming back from another app: phones stop videos on the way out and do not start them again
document.addEventListener('visibilitychange', () => { const home = is('outro') || is('score') || is('share'); if (document.hidden) { pause(); if (is('intro')) video.intro.pause(); if (is('intro') || home) snd.hold(true); return; } dirty = true; if (is('intro')) { by = performance.now() + 13000; run(video.intro); snd.hold(false); } else if (home) { if (is('outro')) by = performance.now() + 6000; if (urls.outro) run(video.outro); snd.hold(false); } }); if (!touch) addEventListener('blur', pause);
const view = $('view'); view.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); press(); }); view.addEventListener('contextmenu', e => e.preventDefault());
function mute() { snd.setMute(!snd.mute); $('bmute').innerHTML = snd.mute ? ICON.off : ICON.on; $('bmute').setAttribute('aria-pressed', snd.mute); $('bmute').setAttribute('aria-label', snd.mute ? '打開聲音' : '關閉聲音'); }
const tapOn = (id, f) => { $(id).addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); f(); }); $(id).addEventListener('click', e => { if (e.detail === 0) f(); }); $(id).addEventListener('contextmenu', e => e.preventDefault()); }; tapOn('dodge', press); tapOn('fly', () => (flight.on ? press() : take()));
$('start').onclick = start; $('skip').onclick = begin; $('bpause').onclick = pause; $('bmute').onclick = () => { mute(); view.focus({ preventScroll: true }); }; $('resume').onclick = resume; $('again').onclick = replay; $('again2').onclick = () => { if (lost) return; snd.hold(false); state('title'); fresh(); view.focus({ preventScroll: true }); begin(); };

// a small handle for automated tests
window.GAME = { setComfort: comfort, set, step, draw, begin, take, press, results, get player() { return player; }, get chaser() { return chaser; }, get cookies() { return cookies; }, get tally() { return tally; }, get cool() { return cool; }, get flight() { return flight; }, get key() { return key; }, get cue() { return cueNow(); }, get gt() { return gt; }, set gt(v) { gt = v; }, get E() { return E; }, set raf(v) { rafOn = v; last = performance.now(); }, set inv(v) { inv = v; }, urls, snd };
