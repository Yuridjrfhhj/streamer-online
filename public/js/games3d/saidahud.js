// Última Saída: objetivo, fôlego, o que dá para usar, mapa da ala e os sustos.
import { hospital, CELL } from '/shared/saida.js';

function miniMap(x, s, w, h) {
  const m = hospital(s.sd);
  const k = Math.min(w * 0.72 / m.W, h * 0.72 / m.H);
  const ox = (w - m.W * k) / 2, oy = (h - m.H * k) / 2;
  x.fillStyle = 'rgba(214,201,170,.94)';
  x.fillRect(ox - 14, oy - 14, m.W * k + 28, m.H * k + 28);
  for (let cy = 0; cy < m.H; cy++) for (let cx = 0; cx < m.W; cx++) {
    if (m.cells[cy * m.W + cx] === 0) continue;
    x.fillStyle = '#efe6ce';
    x.fillRect(ox + cx * k, oy + cy * k, k + 0.4, k + 0.4);
  }
  const dot = (wx, wz, c, r) => { x.fillStyle = c; x.beginPath(); x.arc(ox + wx / CELL * k, oy + wz / CELL * k, r, 0, 7); x.fill(); };
  (s.ge || []).forEach(g => dot(g[0], g[1], g[2] ? '#1c8a3a' : '#a0261f', 5));
  dot(m.exit[0], m.exit[1], s.op ? '#1c8a3a' : '#222', 6);
  dot(s.x, s.z, '#1a56c4', 4.5);
  x.fillStyle = '#3a2b1a';
  x.font = '700 13px Georgia, serif';
  x.textAlign = 'center';
  x.fillText('ALA NORTE: vermelho, gerador • preto, saída • azul, você', w / 2, oy + m.H * k + 10);
}

export function drawSaidaHud(x, w, h, s) {
  if (!s || !s.sd || s.menu) return;
  const u = Math.max(0.85, Math.min(w / 1100, h / 620));
  x.textBaseline = 'alphabetic';
  // sustos e medo escurecem as bordas
  const fear = s.fear || 0;
  if (fear > 0.05) {
    const g = x.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.68);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(40,0,0,${fear * 0.75})`);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }
  if (s.sc > 0) { x.fillStyle = `rgba(180,10,10,${Math.min(0.75, s.sc * 0.7)})`; x.fillRect(0, 0, w, h); }

  // objetivo, como anotação à mão
  x.textAlign = 'left';
  x.font = `700 ${15 * u}px 'Courier New', monospace`;
  const gOn = (s.ge || []).filter(g => g[2]).length;
  const lines = [[`Fusíveis ${s.fu}/3`, s.fu >= 3], [`Geradores ${gOn}/2`, gOn >= 2], [s.op ? 'A SAÍDA ABRIU. CORRA.' : 'Saída trancada', s.op]];
  lines.forEach(([t, ok], i) => { x.fillStyle = ok ? '#a6e0a8' : '#d8c9a6'; x.fillText(`${ok ? '[x]' : '[ ]'} ${t}`, 18 * u, (28 + i * 21) * u); });

  // fôlego: só aparece quando importa
  if ((s.stam ?? 100) < 99) {
    const bw = 170 * u, bx = w / 2 - bw / 2, by = h - 34 * u;
    x.fillStyle = 'rgba(0,0,0,.6)';
    x.fillRect(bx, by, bw, 6 * u);
    x.fillStyle = s.tired ? '#b3202a' : '#d8c9a6';
    x.fillRect(bx, by, bw * s.stam / 100, 6 * u);
  }

  // mira e o que dá para usar
  x.fillStyle = 'rgba(255,255,255,.45)';
  x.beginPath(); x.arc(w / 2, h / 2, 1.8 * u, 0, 7); x.fill();
  x.textAlign = 'center';
  if (s.pr) {
    x.font = `700 ${16 * u}px 'Courier New', monospace`;
    const tw = x.measureText(s.pr).width;
    x.fillStyle = 'rgba(0,0,0,.72)';
    x.fillRect(w / 2 - tw / 2 - 12 * u, h * 0.62 - 18 * u, tw + 24 * u, 26 * u);
    x.fillStyle = '#efe4cc';
    x.fillText(s.pr, w / 2, h * 0.62);
  }

  // companheiros
  const mates = (s.ps || []).filter(p => p[0] !== s.me);
  x.textAlign = 'right';
  x.font = `${13 * u}px 'Courier New', monospace`;
  mates.forEach((p, i) => {
    const st = p[6] === 1 ? 'CAÍDO' : p[6] === 2 ? 'fora' : 'vivo';
    x.fillStyle = p[6] === 1 ? '#ff7a7a' : p[6] === 2 ? '#a6e0a8' : '#d8c9a6';
    x.fillText(`${(s.nm && s.nm[p[0]]) || '?'}: ${st}`, w - 16 * u, (26 + i * 18) * u);
  });

  x.textAlign = 'center';
  if (s.st === 0) {
    x.fillStyle = 'rgba(0,0,0,.72)';
    x.fillRect(0, 0, w, h);
    x.font = `${30 * u}px 'Times New Roman', serif`;
    x.fillStyle = '#d8c9a6';
    x.fillText('3h07. A energia caiu.', w / 2, h * 0.42);
    x.font = `${16 * u}px 'Courier New', monospace`;
    x.fillText('Ache os fusíveis. Ligue os geradores. Saia pela porta oeste.', w / 2, h * 0.5);
    x.fillText('Ele escuta quem corre.', w / 2, h * 0.55);
  }
  if (s.you === 1) {
    x.fillStyle = 'rgba(20,0,0,.5)';
    x.fillRect(0, 0, w, h);
    x.font = `${34 * u}px 'Times New Roman', serif`;
    x.fillStyle = '#ffb3a8';
    x.fillText('Você caiu.', w / 2, h * 0.45);
    x.font = `${15 * u}px 'Courier New', monospace`;
    x.fillText(mates.some(p => p[6] === 0) ? 'Espere alguém te reanimar.' : 'Não sobrou ninguém.', w / 2, h * 0.51);
  } else if (s.you === 2) {
    x.fillStyle = 'rgba(0,0,0,.75)';
    x.fillRect(0, 0, w, h);
    x.font = `${34 * u}px 'Times New Roman', serif`;
    x.fillStyle = '#d9f5d6';
    x.fillText('Você saiu.', w / 2, h * 0.45);
    x.font = `${15 * u}px 'Courier New', monospace`;
    x.fillText('Esperando os outros...', w / 2, h * 0.51);
  } else if (s.hid) {
    x.fillStyle = 'rgba(0,0,0,.86)';
    x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(180,180,170,.09)';
    for (let i = 0; i < 4; i++) x.fillRect(w * 0.38, h * (0.42 + i * 0.03), w * 0.24, h * 0.012);
    x.font = `${14 * u}px 'Courier New', monospace`;
    x.fillStyle = '#d8c9a6';
    x.fillText('[E] Sair do armário', w / 2, h * 0.72);
  }
  if (s.mp) miniMap(x, s, w, h);
  if (s.fq) { x.font = `600 ${11 * u}px Segoe UI`; x.fillStyle = s.fc || 'rgba(200,204,212,.8)'; x.fillText(s.fq, w / 2, 16 * u); }
}
