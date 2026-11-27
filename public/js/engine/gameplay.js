// Animações 2D das "gameplays" (usadas nos monitores 3D, no painel da live e para quem assiste).
import { GAME_BY_ID } from '/shared/games.js';

const TAU = Math.PI * 2;
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function sky(x, w, h, top, bot, horizon = 0.5) {
  const g = x.createLinearGradient(0, 0, 0, h * horizon);
  g.addColorStop(0, top); g.addColorStop(1, bot);
  x.fillStyle = g; x.fillRect(0, 0, w, h * horizon);
}

const R = {
  fps(x, w, h, t, alt) {
    sky(x, w, h, alt ? '#ff9d5c' : '#5aa0e6', alt ? '#ffd8a8' : '#cfe6ff');
    x.fillStyle = alt ? '#b08a5a' : '#8a8f80'; x.fillRect(0, h * 0.5, w, h * 0.5);
    for (let i = 0; i < 6; i++) {
      const p = ((t * 0.4 + i / 6) % 1);
      const s = 0.2 + p * p * 1.4;
      x.fillStyle = `rgba(60,55,50,${0.35 + p * 0.5})`;
      x.fillRect(w * 0.5 - w * 0.3 * s - 20 * s, h * 0.5 - 40 * s, 22 * s, 40 * s + 6 * s);
      x.fillRect(w * 0.5 + w * 0.3 * s, h * 0.5 - 50 * s, 26 * s, 50 * s + 6 * s);
    }
    for (let i = 0; i < 3; i++) {
      const ex = w * (0.25 + 0.25 * i + 0.06 * Math.sin(t * 1.3 + i)), ey = h * 0.52 + Math.sin(t * 3 + i) * 3;
      x.fillStyle = i === 1 ? '#c0392b' : '#2c3e50';
      x.fillRect(ex - 5, ey - 18, 10, 18); x.beginPath(); x.arc(ex, ey - 22, 5, 0, TAU); x.fill();
    }
    x.fillStyle = '#2b2b2b';
    x.beginPath(); x.moveTo(w * 0.62, h); x.lineTo(w * 0.72, h * 0.72); x.lineTo(w * 0.8, h * 0.74); x.lineTo(w * 0.84, h); x.fill();
    if ((t * 2) % 1 < 0.12) { x.fillStyle = '#ffe28a'; x.beginPath(); x.arc(w * 0.72, h * 0.71, 8, 0, TAU); x.fill(); }
    x.strokeStyle = '#3dff7a'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(w / 2 - 8, h / 2); x.lineTo(w / 2 - 3, h / 2); x.moveTo(w / 2 + 3, h / 2); x.lineTo(w / 2 + 8, h / 2);
    x.moveTo(w / 2, h / 2 - 8); x.lineTo(w / 2, h / 2 - 3); x.moveTo(w / 2, h / 2 + 3); x.lineTo(w / 2, h / 2 + 8); x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 12px Segoe UI'; x.fillText('❤ 100', 8, h - 8);
    x.textAlign = 'right'; x.fillText('24 / 90', w - 8, h - 8); x.textAlign = 'left';
    if (alt) { x.fillStyle = 'rgba(140,60,220,0.18)'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillText('RESTAM ' + (20 - Math.floor(t / 6) % 18), 8, 16); }
  },
  br(x, w, h, t) { R.fps(x, w, h, t, true); },
  horror(x, w, h, t) {
    x.fillStyle = '#050405'; x.fillRect(0, 0, w, h);
    const cx = w / 2 + Math.sin(t * 1.3) * w * 0.12, cy = h / 2 + Math.cos(t * 1.7) * h * 0.08;
    const g = x.createRadialGradient(cx, cy, 5, cx, cy, w * 0.35);
    g.addColorStop(0, 'rgba(255,240,200,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(120,100,90,0.35)';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.35, h * 0.35); x.lineTo(w * 0.35, h * 0.65); x.lineTo(0, h);
    x.moveTo(w, 0); x.lineTo(w * 0.65, h * 0.35); x.lineTo(w * 0.65, h * 0.65); x.lineTo(w, h); x.stroke();
    if (Math.sin(t * 0.9) > 0.92) { x.fillStyle = '#ff1a1a'; x.beginPath(); x.arc(w * 0.47, h * 0.45, 3, 0, TAU); x.arc(w * 0.53, h * 0.45, 3, 0, TAU); x.fill(); }
    if (t % 9 < 0.25) { x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(0, 0, w, h); x.fillStyle = '#300'; x.font = 'bold 40px Segoe UI'; x.textAlign = 'center'; x.fillText('😱', w / 2, h / 2 + 14); x.textAlign = 'left'; }
  },
  rpg(x, w, h, t) {
    x.fillStyle = '#2f6b2f'; x.fillRect(0, 0, w, h);
    const ts = 20;
    for (let i = 0; i < w / ts + 1; i++) for (let j = 0; j < h / ts + 1; j++) {
      if (hash(i * 7 + j * 13) > 0.85) { x.fillStyle = '#245a24'; x.fillRect(i * ts, j * ts, ts, ts); }
      if (hash(i * 3 + j * 29) > 0.93) { x.fillStyle = '#1d3d14'; x.beginPath(); x.arc(i * ts + 10, j * ts + 10, 9, 0, TAU); x.fill(); }
    }
    x.fillStyle = '#c9a66b'; x.fillRect(0, h * 0.45, w, ts);
    const hx = w / 2 + Math.cos(t) * w * 0.25, hy = h * 0.5 + Math.sin(t * 2) * 10;
    x.fillStyle = '#3a6ad6'; x.fillRect(hx - 6, hy - 10, 12, 14); x.fillStyle = '#f1c27d'; x.fillRect(hx - 5, hy - 18, 10, 8);
    x.strokeStyle = '#ddd'; x.lineWidth = 2; x.beginPath(); x.moveTo(hx + 6, hy - 4); x.lineTo(hx + 14, hy - 14 + Math.sin(t * 8) * 4); x.stroke();
    for (let i = 0; i < 3; i++) {
      const sx = w * (0.2 + i * 0.3), sy = h * 0.75 + Math.abs(Math.sin(t * 4 + i)) * -6;
      x.fillStyle = '#7ad151'; x.beginPath(); x.ellipse(sx, sy, 9, 7, 0, 0, TAU); x.fill();
    }
    x.fillStyle = '#000a'; x.fillRect(6, 6, 104, 12); x.fillStyle = '#e74c3c'; x.fillRect(8, 8, 70 + Math.sin(t) * 20, 8);
  },
  racing(x, w, h, t, city) {
    sky(x, w, h, city ? '#ff7eb3' : '#4aa3ff', city ? '#ffd29a' : '#d6ecff', 0.45);
    x.fillStyle = city ? '#3c3f46' : '#4f8a3a'; x.fillRect(0, h * 0.45, w, h * 0.55);
    x.fillStyle = '#2d2f33';
    x.beginPath(); x.moveTo(w * 0.47, h * 0.45); x.lineTo(w * 0.53, h * 0.45); x.lineTo(w * 0.95, h); x.lineTo(w * 0.05, h); x.fill();
    for (let i = 0; i < 8; i++) {
      const p = ((t * 1.6 + i / 8) % 1), y = h * 0.45 + p * p * h * 0.55, s = p * p;
      x.fillStyle = '#fff'; x.fillRect(w / 2 - 1 - s * 3, y, 2 + s * 6, 4 + s * 10);
      if (city) { x.fillStyle = `hsl(${(i * 50) % 360},60%,${30 + p * 20}%)`; x.fillRect(w * 0.02 + (1 - p) * w * 0.3, y - 60 * s, 30 * s, 60 * s); }
      else { x.fillStyle = '#2e6b2a'; x.beginPath(); x.arc(w * 0.5 - w * 0.48 * p, y - 12 * s, 12 * s, 0, TAU); x.arc(w * 0.5 + w * 0.48 * p, y - 12 * s, 12 * s, 0, TAU); x.fill(); }
    }
    const cx = w / 2 + Math.sin(t * 0.8) * w * 0.08;
    x.fillStyle = city ? '#ff2d55' : '#ffcc00'; x.fillRect(cx - 28, h * 0.78, 56, 22);
    x.fillStyle = '#111'; x.fillRect(cx - 30, h * 0.9, 12, 10); x.fillRect(cx + 18, h * 0.9, 12, 10);
    x.fillStyle = '#ff3b3b'; x.fillRect(cx - 24, h * 0.8, 8, 4); x.fillRect(cx + 16, h * 0.8, 8, 4);
    x.fillStyle = '#fff'; x.font = 'bold 13px Segoe UI'; x.fillText(Math.floor(180 + Math.sin(t) * 40) + ' km/h', 8, h - 8);
  },
  openworld(x, w, h, t) { R.racing(x, w, h, t, true); },
  sports(x, w, h, t) {
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#2f8f3f' : '#349c45'; x.fillRect(i * w / 8, 0, w / 8, h); }
    x.strokeStyle = '#ffffffcc'; x.lineWidth = 2; x.strokeRect(6, 6, w - 12, h - 12);
    x.beginPath(); x.moveTo(w / 2, 6); x.lineTo(w / 2, h - 6); x.stroke();
    x.beginPath(); x.arc(w / 2, h / 2, 22, 0, TAU); x.stroke();
    const bx = w / 2 + Math.sin(t * 1.1) * w * 0.35, by = h / 2 + Math.sin(t * 1.9) * h * 0.3;
    for (let i = 0; i < 10; i++) {
      const tx = bx + Math.sin(t * 0.7 + i * 1.7) * 60 * (i % 2 ? 1 : -1), ty = by + Math.cos(t * 0.9 + i) * 40;
      x.fillStyle = i % 2 ? '#e63946' : '#1d4ed8'; x.beginPath(); x.arc(Math.max(10, Math.min(w - 10, tx)), Math.max(10, Math.min(h - 10, ty)), 5, 0, TAU); x.fill();
    }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(bx, by, 3.5, 0, TAU); x.fill();
    x.fillStyle = '#000b'; x.fillRect(w / 2 - 50, 8, 100, 16); x.fillStyle = '#fff'; x.font = 'bold 11px Segoe UI'; x.textAlign = 'center';
    x.fillText(`BRA ${Math.floor(t / 23) % 4} x ${Math.floor(t / 37) % 3} ARG`, w / 2, 20); x.textAlign = 'left';
  },
  moba(x, w, h, t) {
    x.fillStyle = '#1f3b26'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#3c6e8f'; x.lineWidth = 10; x.beginPath(); x.moveTo(w, 0); x.lineTo(0, h); x.stroke();
    x.strokeStyle = '#8d7a52'; x.lineWidth = 8;
    x.beginPath(); x.moveTo(12, h - 12); x.lineTo(w - 12, 12); x.moveTo(12, h - 12); x.lineTo(12, 12); x.lineTo(w - 12, 12); x.moveTo(12, h - 12); x.lineTo(w - 12, h - 12); x.lineTo(w - 12, 12); x.stroke();
    for (let i = 0; i < 8; i++) {
      const p = (t * 0.08 + i / 8) % 1;
      x.fillStyle = '#4aa3ff'; x.fillRect(12 + p * (w - 24) - 2, h - 12 - p * (h - 24) - 2, 4, 4);
      x.fillStyle = '#ff5a5a'; x.fillRect(w - 12 - p * (w - 24) - 2, 12 + p * (h - 24) - 2, 4, 4);
    }
    x.fillStyle = '#ffd166'; x.beginPath(); x.arc(w / 2 + Math.sin(t) * 30, h / 2 + Math.cos(t * 1.3) * 20, 6, 0, TAU); x.fill();
  },
  sandbox(x, w, h, t) {
    sky(x, w, h, '#69b7ff', '#bfe3ff', 1);
    x.fillStyle = '#fff6a0'; x.fillRect(w * 0.8, 14, 22, 22);
    const bs = 12, off = (t * 20) % bs, start = Math.floor(t * 20 / bs);
    for (let i = -1; i < w / bs + 1; i++) {
      const col = start + i, hh = 5 + Math.floor(hash(col) * 4 + Math.sin(col * 0.3) * 2);
      for (let j = 0; j < hh; j++) {
        x.fillStyle = j === hh - 1 ? '#5fae3a' : j > hh - 4 ? '#8a5a35' : '#7d7d7d';
        x.fillRect(i * bs - off, h - (j + 1) * bs, bs - 1, bs - 1);
      }
    }
    x.fillStyle = '#2d6be0'; x.fillRect(w * 0.3, h - 9 * bs + Math.abs(Math.sin(t * 3)) * -8, 10, 20);
  },
  platformer(x, w, h, t) {
    sky(x, w, h, '#2c1f5c', '#6a4cc2', 1);
    const off = (t * 40) % 80;
    for (let i = -1; i < w / 80 + 2; i++) { x.fillStyle = '#3ddc84'; x.fillRect(i * 80 - off, h * 0.75 - (i % 3) * 18, 50, 8); }
    const jy = Math.abs(Math.sin(t * 3)) * 40;
    x.fillStyle = '#ffd166'; x.fillRect(w * 0.3, h * 0.75 - 22 - jy, 14, 16);
    for (let i = 0; i < 4; i++) { x.fillStyle = '#ffe066'; x.beginPath(); x.arc(((i * 90 - t * 40) % (w + 40) + w + 40) % (w + 40), h * 0.45, 5, 0, TAU); x.fill(); }
  },
  cards(x, w, h, t) {
    x.fillStyle = '#0f5132'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#0b3d26'; x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.42, h * 0.36, 0, 0, TAU); x.fill();
    for (let i = 0; i < 5; i++) {
      const fl = Math.cos(t * 1.5 + i * 0.6);
      const cw = 26 * Math.abs(fl), cx = w / 2 - 80 + i * 40;
      x.fillStyle = fl > 0 ? '#fff' : '#c1121f'; x.fillRect(cx - cw / 2, h / 2 - 20, cw, 40);
      if (fl > 0.3) { x.fillStyle = i % 2 ? '#c1121f' : '#111'; x.font = 'bold 14px Segoe UI'; x.textAlign = 'center'; x.fillText('AKQJ'[i % 4], cx, h / 2 + 5); x.textAlign = 'left'; }
    }
  },
  fighting(x, w, h, t) {
    sky(x, w, h, '#ff6a3d', '#ffc371', 0.7);
    x.fillStyle = '#5b3a29'; x.fillRect(0, h * 0.7, w, h * 0.3);
    const hit = Math.sin(t * 4) > 0.6;
    x.fillStyle = '#2d6be0'; x.fillRect(w * 0.35 + (hit ? 8 : 0), h * 0.42, 18, 36); x.fillRect(w * 0.35 + 18 + (hit ? 8 : 0), h * 0.47, hit ? 18 : 8, 6);
    x.fillStyle = '#e03131'; x.fillRect(w * 0.58 + (hit ? 4 : 0), h * 0.42, 18, 36);
    x.fillStyle = '#000a'; x.fillRect(8, 8, w * 0.4, 8); x.fillRect(w * 0.6 - 8, 8, w * 0.4, 8);
    x.fillStyle = '#ffd166'; x.fillRect(8, 8, w * 0.4 * (0.6 + 0.3 * Math.sin(t * 0.3)), 8); x.fillRect(w * 0.6 - 8, 8, w * 0.4 * (0.5 + 0.3 * Math.cos(t * 0.4)), 8);
    if (t % 12 < 1) { x.fillStyle = '#fff'; x.font = '900 34px Segoe UI'; x.textAlign = 'center'; x.fillText('K.O.!', w / 2, h / 2); x.textAlign = 'left'; }
  },
  sim(x, w, h, t) {
    x.save(); x.translate(w / 2, h / 2); x.rotate(Math.sin(t * 0.5) * 0.18);
    x.fillStyle = '#6fb3ff'; x.fillRect(-w, -h, w * 2, h);
    x.fillStyle = '#5b8f4a'; x.fillRect(-w, 0, w * 2, h);
    x.fillStyle = '#ffffffcc'; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(((i * 120 - t * 30) % 480) - 200, -40 - i * 8, 30, 10, 0, 0, TAU); x.fill(); }
    x.restore();
    x.strokeStyle = '#111'; x.lineWidth = 16; x.strokeRect(0, 0, w, h);
    x.fillStyle = '#3dff7a'; x.font = 'bold 11px Segoe UI'; x.fillText('ALT ' + (32000 + Math.floor(Math.sin(t * 0.3) * 800)) + ' ft', 14, h - 14);
  },
  party(x, w, h, t) {
    x.fillStyle = '#5b5f6b'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#4a4e59'; for (let i = 0; i < w; i += 24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    const cols = ['#e03131', '#2f9e44', '#1971c2', '#f08c00', '#ae3ec9', '#f8f9fa'];
    cols.forEach((c, i) => {
      const cx = w * (0.15 + 0.14 * i) + Math.sin(t + i) * 15, cy = h * 0.5 + Math.cos(t * 1.3 + i * 2) * h * 0.25;
      x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, 8, 11, 0, 0, TAU); x.fill();
      x.fillStyle = '#9fd8ff'; x.fillRect(cx - 2, cy - 6, 8, 5);
    });
    if (t % 15 < 2) { x.fillStyle = '#000c'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff2d55'; x.font = '900 22px Segoe UI'; x.textAlign = 'center'; x.fillText('REUNIÃO DE EMERGÊNCIA', w / 2, h / 2); x.textAlign = 'left'; }
  },
  farm(x, w, h, t) {
    x.fillStyle = '#7cc45a'; x.fillRect(0, 0, w, h);
    const ts = 22;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 6; j++) {
      x.fillStyle = '#8a5a35'; x.fillRect(i * ts + 20, j * ts + 10, ts - 3, ts - 3);
      const g = (t * 0.2 + hash(i * 9 + j)) % 1;
      x.fillStyle = g > 0.7 ? '#ff4d6d' : '#3a9d3a';
      x.beginPath(); x.arc(i * ts + 30, j * ts + 20, 2 + g * 6, 0, TAU); x.fill();
    }
    x.fillStyle = '#f1c27d'; x.fillRect(w * 0.5 + Math.sin(t) * 60, h * 0.85, 10, 12);
  },
};

export function drawGame(x, w, h, gameId, t) {
  const g = GAME_BY_ID[gameId];
  if (g && g.noGame) { drawDesktop(x, w, h); return; }
  const fn = R[g ? g.genre : gameId] || R.fps;
  x.save();
  fn(x, w, h, t);
  x.restore();
}

export function drawDesktop(x, w, h) {
  x.fillStyle = '#01050b'; x.fillRect(0, 0, w, h);
  const r = h * 0.56, cx = w / 2, cy = h * 0.4;
  const g = x.createRadialGradient(cx, cy + r, 2, cx, cy + r, r * 1.9);
  g.addColorStop(0, '#1dffa0'); g.addColorStop(0.25, '#07a18e'); g.addColorStop(0.55, '#0b5a88'); g.addColorStop(1, '#00040a');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
  const ic = ['#35a0ff', '#ff4b6e', '#2a475e', '#ff8f42', '#2f7ff0', '#26b36a'];
  ic.forEach((c, i) => { x.fillStyle = c; x.fillRect(6 + (i % 2) * 16, 6 + Math.floor(i / 2) * 16, 11, 11); });
  x.fillStyle = 'rgba(28,28,30,0.92)'; x.fillRect(0, h - 11, w, 11);
}

export function drawTv(x, w, h, t) {
  const ch = Math.floor(t / 20) % 3;
  if (ch === 0) R.sports(x, w, h, t);
  else if (ch === 1) R.racing(x, w, h, t);
  else {
    x.fillStyle = '#0b2545'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#c1121f'; x.fillRect(0, h * 0.78, w, h * 0.12);
    x.fillStyle = '#fff'; x.font = 'bold 12px Segoe UI';
    x.fillText('JORNAL DA CIDADE • StreamCoin oscila e streamers batem recordes...'.slice(0, 60), (w - (t * 40) % (w * 2)), h * 0.86);
    x.fillStyle = '#f1c27d'; x.beginPath(); x.arc(w / 2, h * 0.4, 22, 0, TAU); x.fill();
    x.fillStyle = '#1d3557'; x.fillRect(w / 2 - 30, h * 0.52, 60, 40);
  }
  x.fillStyle = '#fff8'; x.font = 'bold 10px Segoe UI'; x.fillText('TV', w - 22, 14);
}

// Sobreposição de "live" (para monitores e para quem assiste)
export function drawLiveOverlay(x, w, h, info) {
  if (info && info.badge === false) { /* sem selo: a página já mostra "AO VIVO" */ }
  else {
    x.fillStyle = '#ff2d55'; x.fillRect(8, 8, 50, 16);
    x.fillStyle = '#fff'; x.font = 'bold 11px Segoe UI'; x.textAlign = 'left'; x.fillText('AO VIVO', 12, 20);
  }
  if (info && info.v !== undefined && info.badge !== false) {
    x.fillStyle = '#000a'; x.fillRect(62, 8, 54, 16);
    x.fillStyle = '#fff'; x.fillText('👁 ' + info.v, 66, 20);
  }
  if (info && info.cam) {
    const cw = w * 0.22, chh = cw * 0.75, cx = w - cw - 8, cy = h - chh - 8;
    x.fillStyle = '#2a2340'; x.fillRect(cx, cy, cw, chh);
    x.fillStyle = info.skin || '#e0ac69'; x.beginPath(); x.arc(cx + cw / 2, cy + chh * 0.45, chh * 0.25, 0, TAU); x.fill();
    x.fillStyle = info.shirt || '#5b6ee1'; x.fillRect(cx + cw * 0.25, cy + chh * 0.72, cw * 0.5, chh * 0.28);
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(cx, cy, cw, chh);
  }
}
