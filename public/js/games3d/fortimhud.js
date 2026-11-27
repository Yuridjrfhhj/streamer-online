// Fortim: dia ou noite, fogueira, recursos e a barra de ferramentas.
import { TOOLS, BLOCKS } from '/shared/fortim.js';

const mmss = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export function drawFortimHud(x, w, h, s) {
  if (!s || !s.sd || s.menu) return;
  const u = Math.max(0.85, Math.min(w / 1100, h / 620));
  const serif = `Georgia, 'Times New Roman', serif`;
  x.textBaseline = 'alphabetic';
  if (s.hurt > 0) { x.fillStyle = `rgba(160,20,10,${Math.min(0.42, s.hurt)})`; x.fillRect(0, 0, w, h); }

  // dia ou noite
  x.textAlign = 'center';
  x.fillStyle = 'rgba(30,18,8,.72)';
  x.fillRect(w / 2 - 150 * u, 10 * u, 300 * u, 62 * u);
  x.font = `700 ${21 * u}px ${serif}`;
  x.fillStyle = s.ph ? '#a9bcff' : '#ffdf9e';
  x.fillText(s.ph ? `Noite ${s.ni}` : `Dia ${s.ni}`, w / 2, 33 * u);
  x.font = `${13 * u}px ${serif}`;
  x.fillStyle = '#e8d9bd';
  x.fillText(s.ph ? `${s.left} criatura${s.left === 1 ? '' : 's'} restando` : `a noite chega em ${mmss(s.pt)}`, w / 2, 49 * u);
  // fogueira
  const bw = 270 * u, bx = w / 2 - bw / 2, by = 56 * u;
  x.fillStyle = 'rgba(0,0,0,.6)';
  x.fillRect(bx, by, bw, 9 * u);
  const k = Math.max(0, s.co / s.cm);
  x.fillStyle = k > 0.5 ? '#ff9a3c' : k > 0.25 ? '#ff6a2a' : '#d6301a';
  x.fillRect(bx, by, bw * k, 9 * u);

  // recursos
  x.textAlign = 'left';
  x.fillStyle = 'rgba(30,18,8,.72)';
  x.fillRect(14 * u, 14 * u, 150 * u, 54 * u);
  x.font = `700 ${16 * u}px ${serif}`;
  x.fillStyle = '#d9a86a';
  x.fillText(`Madeira  ${s.w}`, 24 * u, 36 * u);
  x.fillStyle = '#c9c6bc';
  x.fillText(`Pedra  ${s.s}`, 24 * u, 58 * u);

  // vida
  const hw = 180 * u, hx = 14 * u, hy = h - 28 * u;
  x.fillStyle = 'rgba(0,0,0,.6)';
  x.fillRect(hx, hy, hw, 13 * u);
  x.fillStyle = s.hp > 35 ? '#7fbf5a' : '#d6301a';
  x.fillRect(hx, hy, hw * (s.hp || 0) / 100, 13 * u);

  // barra de ferramentas
  const sl = 58 * u, gap = 5 * u, total = TOOLS.length * (sl + gap) - gap, ox = w / 2 - total / 2, oy = h - sl - 12 * u;
  TOOLS.forEach((t, i) => {
    const px = ox + i * (sl + gap);
    x.fillStyle = i === s.tool ? 'rgba(232,207,156,.92)' : 'rgba(30,18,8,.75)';
    x.fillRect(px, oy, sl, sl);
    x.strokeStyle = i === s.tool ? '#fff3da' : 'rgba(232,207,156,.3)';
    x.lineWidth = 2;
    x.strokeRect(px, oy, sl, sl);
    x.textAlign = 'left';
    x.font = `700 ${11 * u}px ${serif}`;
    x.fillStyle = i === s.tool ? '#2a1a0a' : '#e8cf9c';
    x.fillText(i + 1, px + 5 * u, oy + 14 * u);
    x.textAlign = 'center';
    x.font = `700 ${10.5 * u}px ${serif}`;
    x.fillText(t.short, px + sl / 2, oy + 32 * u);
    if (t.block) {
      const B = BLOCKS[t.block];
      x.font = `700 ${10 * u}px ${serif}`;
      const can = s.w >= B.wood && s.s >= B.stone;
      x.fillStyle = can ? (i === s.tool ? '#2a1a0a' : '#c9e8a8') : '#ff7a6a';
      x.fillText(`${B.wood ? B.wood + 'm ' : ''}${B.stone ? B.stone + 'p' : ''}`, px + sl / 2, oy + sl - 4 * u);
    }
  });

  // mira
  x.strokeStyle = 'rgba(255,255,255,.75)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(w / 2 - 7, h / 2); x.lineTo(w / 2 + 7, h / 2);
  x.moveTo(w / 2, h / 2 - 7); x.lineTo(w / 2, h / 2 + 7);
  x.stroke();

  x.textAlign = 'center';
  if (s.st === 0) {
    x.font = `700 ${32 * u}px ${serif}`;
    x.fillStyle = '#f1e2c2';
    x.fillText('O sol ainda está alto.', w / 2, h * 0.38);
    x.font = `${16 * u}px ${serif}`;
    x.fillText('Corte árvores, quebre pedras e cerque a fogueira antes da noite.', w / 2, h * 0.44);
  } else if (s.dead > 0) {
    x.fillStyle = 'rgba(20,6,0,.55)';
    x.fillRect(0, 0, w, h);
    x.font = `700 ${30 * u}px ${serif}`;
    x.fillStyle = '#ffd9b0';
    x.fillText(`Você caiu. Volta em ${Math.ceil(s.dead)}...`, w / 2, h * 0.45);
  } else if (s.ph === 0 && s.pt < 12) {
    x.font = `italic ${18 * u}px ${serif}`;
    x.fillStyle = '#ffd9a0';
    x.fillText('Está escurecendo...', w / 2, h * 0.2);
  }
  if (s.co <= 0) {
    x.fillStyle = 'rgba(0,0,0,.65)';
    x.fillRect(0, 0, w, h);
    x.font = `700 ${42 * u}px ${serif}`;
    x.fillStyle = '#ffb48a';
    x.fillText('A fogueira apagou.', w / 2, h * 0.45);
  }
  if (s.fq) { x.textAlign = 'right'; x.font = `600 ${11 * u}px Segoe UI`; x.fillStyle = s.fc || '#e8e0d0'; x.fillText(s.fq, w - 12 * u, 22 * u); }
}
