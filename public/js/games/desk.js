// O que a captura de tela mostra quando não há jogo em primeiro plano: a área de trabalho com as janelas abertas,
// a cena "Só a câmera" e a tela "Volto já". Desenha só a partir do estado, em tela lógica de 640x360.
const W = 640, H = 360;
const TAU = Math.PI * 2;

let wall = null;
function wallpaper() {
  if (wall) return wall;
  wall = document.createElement('canvas');
  wall.width = W; wall.height = H;
  const x = wall.getContext('2d');
  x.fillStyle = '#01050b'; x.fillRect(0, 0, W, H);
  const cx = W / 2, cy = 142, r = 196;
  const g = x.createRadialGradient(cx, cy + r, 4, cx, cy + r, r * 1.9);
  g.addColorStop(0, '#1dffa0'); g.addColorStop(0.2, '#07a18e'); g.addColorStop(0.45, '#0b5a88'); g.addColorStop(0.72, '#04203a'); g.addColorStop(1, '#00040a');
  x.save();
  x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.restore();
  const rim = x.createLinearGradient(cx - r, 0, cx + r, 0);
  rim.addColorStop(0, '#3d8cff'); rim.addColorStop(0.5, '#ffffff'); rim.addColorStop(1, '#a24bff');
  x.strokeStyle = rim; x.lineWidth = 2.5;
  x.beginPath(); x.arc(cx, cy, r, 0.12, Math.PI - 0.12); x.stroke();
  return wall;
}

const ICONS = ['#35a0ff', '#2a475e', '#a970ff', '#ff8f42', '#2f7ff0', '#26b36a', '#40a4ff', '#f25555', '#27c2ad', '#ff6464', '#35c3f0', '#ffb02e'];

function lines(x, px, py, w, n, c, gap = 10) {
  x.fillStyle = c;
  for (let i = 0; i < n; i++) x.fillRect(px, py + i * gap, w * (0.5 + ((i * 37) % 50) / 100), 3);
}

// o miolo de cada programa, simplificado: dá para reconhecer o que está aberto
const BODY = {
  browser(x, a, b, w, h) {
    x.fillStyle = '#35363a'; x.fillRect(a, b, w, 12);
    x.fillStyle = '#202124'; x.beginPath(); x.roundRect(a + 18, b + 3, w - 30, 6, 3); x.fill();
    x.fillStyle = '#f2f3f5'; x.fillRect(a, b + 12, w, h - 12);
    x.fillStyle = '#0d5bd1'; x.fillRect(a, b + 12, w, 14);
    const cols = Math.max(2, Math.floor(w / 50)), cw = (w - 8) / cols;
    for (let j = 0; j < 3; j++) for (let i = 0; i < cols; i++) {
      const py = b + 30 + j * 42;
      if (py + 36 > b + h) break;
      x.fillStyle = '#fff'; x.fillRect(a + 4 + i * cw, py, cw - 4, 37);
      x.fillStyle = '#d7dbe0'; x.fillRect(a + 7 + i * cw, py + 3, cw - 10, 19);
      x.fillStyle = '#f47f12'; x.fillRect(a + 7 + i * cw, py + 28, cw - 10, 6);
    }
  },
  vapor(x, a, b, w, h) {
    x.fillStyle = '#171d25'; x.fillRect(a, b, w, h);
    x.fillStyle = '#0f141a'; x.fillRect(a, b, w, 12);
    const C = ['#2f9e44', '#d9722a', '#7b4bd6', '#d63c3c', '#3f51b5', '#c9a227'];
    const cols = Math.max(2, Math.floor(w / 60)), cw = (w - 8) / cols;
    let k = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < cols; i++) {
      const py = b + 16 + j * 32;
      if (py + 28 > b + h) break;
      x.fillStyle = C[k++ % C.length]; x.fillRect(a + 4 + i * cw, py, cw - 4, 28);
    }
  },
  crypto(x, a, b, w, h) {
    x.fillStyle = '#0b0e11'; x.fillRect(a, b, w, h);
    x.strokeStyle = '#3ddc84'; x.lineWidth = 1.5;
    x.beginPath();
    for (let i = 0; i <= 24; i++) {
      const px = a + 6 + i * (w - 12) / 24, py = b + h * 0.55 + Math.sin(i * 0.9) * h * 0.12 + Math.cos(i * 0.37) * h * 0.14;
      x[i ? 'lineTo' : 'moveTo'](px, py);
    }
    x.stroke();
  },
  sys(x, a, b, w, h) {
    x.fillStyle = '#1b1b1d'; x.fillRect(a, b, w, h);
    x.fillStyle = '#2a2a2d'; x.fillRect(a + 4, b + 4, w - 8, 9);
    x.fillStyle = '#3a3a3d'; x.fillRect(a + 40, b + 22, w * 0.45, 7);
    x.fillStyle = '#26a0da'; x.fillRect(a + 40, b + 22, w * 0.1, 7);
    lines(x, a + 6, b + 22, 26, 3, '#55555a');
  },
  studio(x, a, b, w, h, mirror) {
    x.fillStyle = '#16161a'; x.fillRect(a, b, w, h);
    const pw = w * 0.68, ph = Math.min(pw * 9 / 16, h * 0.62);
    if (mirror) x.drawImage(mirror, a + 4, b + 4, pw, ph);
    else { x.fillStyle = '#000'; x.fillRect(a + 4, b + 4, pw, ph); }
    x.fillStyle = '#26262c'; x.fillRect(a + 4, b + ph + 8, pw, Math.max(0, h - ph - 12));
    x.fillStyle = '#101014'; x.fillRect(a + pw + 8, b + 4, w - pw - 12, h - 8);
    lines(x, a + pw + 11, b + 9, w - pw - 18, Math.floor((h - 16) / 9), '#6b6f7a', 9);
    x.fillStyle = '#ff2d55'; x.fillRect(a + 8, b + ph + 12, 30, 7);
  },
  jobs(x, a, b, w, h) {
    x.fillStyle = '#16202a'; x.fillRect(a, b, w, h);
    for (let i = 0; i < Math.floor((h - 8) / 20); i++) {
      x.fillStyle = '#233240'; x.fillRect(a + 5, b + 5 + i * 20, w - 10, 16);
      x.fillStyle = '#35c3f0'; x.fillRect(a + 8, b + 8 + i * 20, 10, 10);
      x.fillStyle = '#7f93a6'; x.fillRect(a + 22, b + 10 + i * 20, w * 0.5, 3);
    }
  },
  game(x, a, b, w, h) {
    const g = x.createLinearGradient(0, b, 0, b + h);
    g.addColorStop(0, '#2a3a5c'); g.addColorStop(1, '#17201a');
    x.fillStyle = g; x.fillRect(a, b, w, h);
    x.fillStyle = '#fff'; x.font = '700 9px Segoe UI'; x.textAlign = 'center';
    x.fillText('JOGO PAUSADO', a + w / 2, b + h / 2);
    x.textAlign = 'left';
  },
};

function drawDesktop(x, s, mirror) {
  x.drawImage(wallpaper(), 0, 0, W, H);
  ICONS.forEach((c, i) => {
    x.fillStyle = c;
    x.beginPath(); x.roundRect(6 + (i % 2) * 22, 6 + Math.floor(i / 2) * 22, 15, 15, 3); x.fill();
  });
  for (const w of s.w || []) {
    const [a, b, ww, hh, app, title, act] = w;
    x.save();
    x.beginPath(); x.roundRect(a, b, ww, hh, 3); x.clip();
    x.fillStyle = act ? '#202024' : '#2a2a2d'; x.fillRect(a, b, ww, 9);
    x.fillStyle = act ? '#e8e9ec' : '#9b9ea4'; x.font = '600 6.5px Segoe UI'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillText(String(title || ''), a + 4, b + 5);
    const fn = BODY[app] || (cx => { cx.fillStyle = '#17171a'; cx.fillRect(a, b + 9, ww, hh - 9); lines(cx, a + 6, b + 16, ww - 12, Math.floor((hh - 22) / 10), '#5c5f68'); });
    fn(x, a, b + 9, ww, hh - 9, mirror);
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 0.6;
    x.beginPath(); x.roundRect(a, b, ww, hh, 3); x.stroke();
  }
  x.fillStyle = 'rgba(28,28,30,0.92)'; x.fillRect(0, H - 16, W, 16);
  x.fillStyle = '#7cf0ff'; x.fillRect(W / 2 - 42, H - 12, 9, 9);
  ['#7d8ea0', '#35a0ff', '#2a475e', '#ff4b6e'].forEach((c, i) => { x.fillStyle = c; x.fillRect(W / 2 - 28 + i * 14, H - 12, 9, 9); });
  x.fillStyle = '#e8e9ec'; x.font = '600 7px Segoe UI'; x.textAlign = 'right'; x.textBaseline = 'middle';
  x.fillText(s.k || '', W - 6, H - 8);
  x.textAlign = 'left';
}

function drawCameraScene(x, s, t) {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#30264c'); g.addColorStop(1, '#14101f');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // parede com LED e prateleira, como um cenário de live
  x.fillStyle = '#ff4fd8'; x.globalAlpha = 0.5 + Math.sin(t * 1.3) * 0.15; x.fillRect(0, 60, W, 3); x.globalAlpha = 1;
  x.fillStyle = '#00d9ff'; x.globalAlpha = 0.5; x.fillRect(0, 74, W, 2); x.globalAlpha = 1;
  x.fillStyle = '#3a2f24'; x.fillRect(40, 118, 150, 7); x.fillRect(450, 118, 150, 7);
  ['#ffd166', '#3ddc84', '#ff5a6a', '#4dabf7', '#b26bff'].forEach((c, i) => { x.fillStyle = c; x.fillRect(52 + i * 26, 96, 15, 22); x.fillRect(462 + i * 26, 100, 15, 18); });
  // streamer falando
  const cy = 175 + Math.sin(t * 1.6) * 3;
  x.fillStyle = s.shirt || '#5b6ee1';
  x.beginPath(); x.roundRect(W / 2 - 115, cy + 72, 230, 130, 40); x.fill();
  x.fillStyle = s.skin || '#e0ac69';
  x.fillRect(W / 2 - 22, cy + 50, 44, 34);
  x.beginPath(); x.arc(W / 2, cy, 66, 0, TAU); x.fill();
  x.fillStyle = s.hair || '#3b2a1e';
  x.beginPath(); x.arc(W / 2, cy - 16, 67, Math.PI, TAU); x.fill();
  x.fillStyle = '#1b1b22';
  const blink = (t % 4) < 0.14 ? 1 : 7;
  x.beginPath(); x.ellipse(W / 2 - 24, cy + 2, 6, blink, 0, 0, TAU); x.fill();
  x.beginPath(); x.ellipse(W / 2 + 24, cy + 2, 6, blink, 0, 0, TAU); x.fill();
  const talk = 3 + Math.abs(Math.sin(t * 9) * Math.sin(t * 2.3)) * 11;
  x.fillStyle = '#6b2430';
  x.beginPath(); x.ellipse(W / 2, cy + 34, 16, talk, 0, 0, TAU); x.fill();
  if (s.nm) {
    x.fillStyle = 'rgba(10,8,18,0.72)'; x.beginPath(); x.roundRect(14, H - 40, Math.max(120, s.nm.length * 9 + 24), 26, 6); x.fill();
    x.fillStyle = '#fff'; x.font = '800 14px Segoe UI'; x.textBaseline = 'middle'; x.fillText(s.nm, 26, H - 27);
  }
}

function drawBrb(x, s, t) {
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#3a1f78'); g.addColorStop(1, '#0d0a1f');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 2;
  for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(W / 2, H / 2, 60 + i * 42 + ((t * 18) % 42), 0, TAU); x.stroke(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = '900 58px Segoe UI'; x.fillText('VOLTO JÁ', W / 2, H / 2 - 16);
  x.fillStyle = '#d6c8ff'; x.font = '600 17px Segoe UI'; x.fillText(s.nm ? `${s.nm} deu uma saidinha. Não vai embora!` : 'Não vai embora!', W / 2, H / 2 + 30);
  x.textAlign = 'left';
}

// mirror: só no próprio Estúdio, para o efeito de espelho da tela capturando a si mesma
export function drawDeskSnap(x, s, t, mirror) {
  if (s.sc === 'camera') drawCameraScene(x, s, t);
  else if (s.sc === 'brb') drawBrb(x, s, t);
  else drawDesktop(x, s, mirror);
}
