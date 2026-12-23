// Sharing a run: one picture with the result and a QR code to the game, or just the address.
export const LINK = 'https://tackcrypto1031.github.io/cockroach-escape/';
// the QR code of LINK, one hex number per row (made by dev/qr.py; change both together)
const QR = '1fcc8ae7f 1049e9041 175d8ef5d 17517145d 1755a4a5d 105af5041 1fd55557f 1720800 17c4ed57c 1a9516e6d 135f340d6 151c70fdf 14c247bb 1d2f79247 14644a8fa 9b917cec 75e1b7b1 1cb25eeed 107c29834 a93acfbf 1c665059b 158b24f49 11f5f999a 1599e393d 12c7eb7f0 1a56d15 1fc225b56 105033b1e 175fe65f9 1753fab97 175bc5d68 104b5181c 1fdd987e2'.split(' ').map(h => BigInt('0x' + h)), N = QR.length;
const W = 1080, H = 1350, INK = '#0a0a0a', PAP = '#fff', RED = '#e5001a', YEL = '#ffe100', HAN = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', NUM = `Anton,"Arial Narrow",Impact,${HAN}`;
export const words = r => (r.won ? `我在《蟑螂大逃亡》用 ${r.time}拿滿 1000 分通關。` : `我在《蟑螂大逃亡》撐了 ${r.time}，拿到 ${r.score} 分。`) + `換你逃逃看：${LINK}`;
const pic = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const soon = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

export async function card(r) {
  const all = '蟑螂大逃亡逃回窩裡了強制通關！撐換你逃看掃直接玩電腦手機都可以分' + r.time + r.rows.flat().join('');
  const [bg, art] = await Promise.all([pic('assets/poster.webp'), pic(`assets/ui_${r.won ? 'roach' : 'slipper'}.webp`), soon(Promise.all([document.fonts.load(`900 60px "Noto Sans TC"`, all), document.fonts.load('400 60px Anton', '0123456789./')]).catch(() => { }), 4000)]);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const poly = (f, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); if (f) { g.fillStyle = f; g.fill(); } };
  const text = (s, x, y, font, fill, al = 'left') => { g.font = font; g.fillStyle = fill; g.textAlign = al; g.fillText(s, x, y); return g.measureText(s).width; };
  const at = (x, y, deg, f) => { g.save(); g.translate(x, y); g.rotate(deg * Math.PI / 180); f(); g.restore(); };
  // letters cut out of paper, the same scraps as in the game's title
  const scraps = (s, x, y, em, seed) => { for (let i = 0; i < s.length; i++) { const k = (i * 7 + seed * 3 + (i >> 2)) % 4, rot = [-7, 5, -3, 8, -5, 4][(i * 5 + seed) % 6], sc = [1, 1.13, .94, 1.06, 1.1][(i * 3 + seed) % 5], w = em * 1.24, h = em * 1.16; g.save(); g.translate(x + w / 2, y); g.rotate(rot * Math.PI / 180); g.scale(sc, sc); poly([PAP, '#303035', RED, PAP][k], -w * .47, -h * .43, w * .48, -h / 2, w / 2, h * .45, -w / 2, h / 2); text(s[i], 0, em * .36, `900 ${em}px ${HAN}`, [INK, PAP, PAP, RED][k], 'center'); g.restore(); x += w + em * .05; } };
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  // the man with the slipper, behind a slanted edge
  if (bg) { g.save(); poly(null, 560, 0, W, 0, W, 610, 430, 690); g.clip(); const s = 1.02; g.drawImage(bg, 8, -96, 1600 * s, 900 * s); g.restore(); } poly(RED, 540, 0, 562, 0, 432, 690, 398, 694);
  at(52, 128, -5, () => { scraps('蟑螂', 0, 0, 148, 1); scraps('大逃亡', 40, 178, 148, 3); });
  // the result
  at(56, 512, -3, () => { const n = String(r.score), big = n.length > 3 ? 236 : 300; text(r.won ? '強制通關！' : '逃回窩裡了', 0, 300 - big, `900 60px ${HAN}`, PAP); g.font = `400 ${big}px ${NUM}`; const w = g.measureText(n).width; text(n, 13, 303, g.font, RED); text(n, 0, 292, g.font, PAP); text('分', w + 26, 292, `900 76px ${HAN}`, PAP); });
  if (art) at(r.won ? 868 : 872, 690, r.won ? 5 : 8, () => { const h = 430, w = h * art.width / art.height; g.drawImage(art, -w / 2, -h / 2, w, h); });
  text(`${r.won ? '' : '撐了 '}${r.time}${r.won ? '通關' : ''}`, 56, 880, `900 42px ${HAN}`, YEL);
  // the numbers behind it
  r.rows.forEach(([name, val], i) => { const x = 56 + (i % 2) * 492, y = 912 + (i >> 1) * 66; g.fillStyle = '#3a3a3a'; g.fillRect(x, y, 476, 3); text(name, x, y + 46, `700 31px ${HAN}`, '#d6d6d6'); text(val, x + 476, y + 46, `900 33px ${HAN}`, PAP, 'right'); });
  // the way in
  poly(PAP, 0, 1078, W, 1056, W, H, 0, H); const m = 7, x0 = 48, y0 = 1100; g.fillStyle = INK; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (QR[y] >> BigInt(N - 1 - x) & 1n) g.fillRect(x0 + x * m, y0 + y * m, m, m);
  text('換你逃逃看', 316, 1178, `900 68px ${HAN}`, INK); text('掃 QR Code 直接玩，電腦手機都可以', 318, 1244, `700 35px ${HAN}`, INK); text(LINK.replace(/^https:\/\/|\/$/g, ''), 318, 1302, `700 31px ${HAN}`, RED);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', .93));
}

// true when the address is on the clipboard
export async function copyLink() {
  try { await navigator.clipboard.writeText(LINK); return true; } catch { /* old browser, or not allowed here */ }
  const t = document.createElement('textarea'); t.value = LINK; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px;-webkit-user-select:text;user-select:text'; const f = document.activeElement; document.body.append(t); t.select(); t.setSelectionRange(0, 999); let ok = false; try { ok = document.execCommand('copy'); } catch { /* no */ } t.remove(); f?.focus?.({ preventScroll: true }); return ok;
}
