// Maré Mansa: tempo, placar por peso, força do lançamento, aviso de fisgada e a briga com o peixe.
import { SPECIES } from '/shared/mare.js';
import { hudScale, hudText, hudBar, fmtTime } from './kit.js';
import { kgText } from './mare.js';

export function drawMareHud(x, w, h, s) {
  if (!s || s.menu || !s.p) return;
  const u = hudScale(w, h);
  x.textBaseline = 'alphabetic';
  x.shadowBlur = 0;
  // tempo
  hudText(x, fmtTime(s.tl), w / 2, 58 * u, 30 * u, s.tl < 30 ? '#ff8a65' : '#fff', 'center', '900');
  // placar
  const rows = (s.i || []).map((inf, i) => ({ inf, p: s.p[i], i })).filter(r => r.p && !r.p[7]).sort((a, b) => b.p[5] - a.p[5]);
  x.fillStyle = 'rgba(12,28,40,.6)';
  x.fillRect(10 * u, 12 * u, 232 * u, (rows.length * 22 + 30) * u);
  hudText(x, 'TORNEIO', 20 * u, 31 * u, 12 * u, '#ffd9a0', 'left', '800');
  rows.forEach((r, k) => {
    const me = r.i === s.me, y = (52 + k * 22) * u;
    hudText(x, `${k + 1}º ${r.inf[0]}`.slice(0, 22), 20 * u, y, 13 * u, me ? '#7fe3ff' : '#fff', 'left', me ? '800' : '600');
    hudText(x, `${kgText(r.p[5])} • ${r.p[6]}`, 232 * u, y, 12.5 * u, me ? '#7fe3ff' : '#dfe6ea', 'right', '700');
  });
  // o que os outros pegaram
  (s.feed || []).forEach((t, k) => hudText(x, t, w - 16 * u, (34 + k * 20) * u, 12.5 * u, '#ffe9c4', 'right', '600'));

  const cx = w / 2, by = h - 70 * u;
  if (s.st === 0) {
    hudText(x, Math.ceil(s.ct) > 0 ? String(Math.ceil(s.ct)) : 'VALENDO!', cx, h * 0.42, 90 * u, '#fff', 'center', '900');
  } else if (s.st === 2) {
    hudText(x, 'FIM DO TORNEIO', cx, h * 0.3, 44 * u, '#ffd9a0', 'center', '900');
  } else if (s.my === 0) {
    if (s.ch > 0) {
      const bw = 300 * u;
      hudBar(x, cx - bw / 2, by, bw, 16 * u, s.ch, s.ch > 0.85 ? '#ff7043' : '#7fe3ff');
      hudText(x, 'FORÇA DO LANÇAMENTO', cx, by - 8 * u, 13 * u, '#fff', 'center');
    } else hudText(x, 'Segure o clique para pegar força e solte para lançar  •  A e D miram', cx, by + 12 * u, 14 * u, '#fff', 'center', '600');
  } else if (s.my === 1) {
    hudText(x, 'Esperando o peixe...  clique para recolher e lançar em outro lugar', cx, by + 12 * u, 14 * u, '#fff', 'center', '600');
  } else if (s.my === 2) {
    const k = Math.max(0, Math.min(1, s.bt / (s.bt0 || 1))), pulse = 1 + Math.sin(performance.now() / 50) * 0.06;
    hudText(x, 'FISGOU! CLIQUE!', cx, h * 0.36, 58 * u * pulse, '#ffee58', 'center', '900');
    x.lineWidth = 8 * u; x.strokeStyle = 'rgba(0,0,0,.5)';
    x.beginPath(); x.arc(cx, h * 0.5, 34 * u, 0, 7); x.stroke();
    x.strokeStyle = k > 0.4 ? '#9ccc65' : '#ff7043';
    x.beginPath(); x.arc(cx, h * 0.5, 34 * u, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke();
  } else if (s.my === 3) {
    // tensão da linha: verde é seguro, vermelho estoura, cinza deixa o peixe escapar
    const bw = 380 * u, bx = cx - bw / 2, th = 20 * u;
    x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(bx - 3 * u, by - 3 * u, bw + 6 * u, th + 6 * u);
    x.fillStyle = '#5d6a70'; x.fillRect(bx, by, bw * 0.12, th);
    x.fillStyle = '#2e7d32'; x.fillRect(bx + bw * 0.12, by, bw * 0.68, th);
    x.fillStyle = '#f9a825'; x.fillRect(bx + bw * 0.8, by, bw * 0.12, th);
    x.fillStyle = '#c62828'; x.fillRect(bx + bw * 0.92, by, bw * 0.08, th);
    const tx = bx + bw * Math.max(0, Math.min(1, s.ten / 1.08));
    x.fillStyle = '#fff'; x.fillRect(tx - 3 * u, by - 7 * u, 6 * u, th + 14 * u);
    hudText(x, 'TENSÃO DA LINHA', bx, by - 12 * u, 12 * u, '#fff', 'left');
    hudBar(x, bx, by + th + 12 * u, bw, 9 * u, s.prog, '#7fe3ff');
    hudText(x, 'linha recolhida', bx, by + th + 38 * u, 11.5 * u, '#cfe9f2', 'left', '600');
    if (s.sg) hudText(x, 'ELE ESTÁ PUXANDO: SOLTE!', cx, by - 42 * u, 26 * u, '#ff8a65', 'center', '900');
    else hudText(x, 'segure o clique para recolher', cx, by - 42 * u, 15 * u, '#fff', 'center', '600');
  }
  if (s.msg) hudText(x, s.msg, cx, h * 0.24, 22 * u, '#ffe9c4', 'center', '800');
  if (s.card) {
    const sp = SPECIES[s.card[0]], cw = 300 * u, ch = 92 * u, px = cx - cw / 2, py = h * 0.52;
    x.fillStyle = 'rgba(12,28,40,.86)'; x.fillRect(px, py, cw, ch);
    x.fillStyle = sp.c; x.fillRect(px, py, 8 * u, ch);
    hudText(x, s.card[0] >= 5 ? 'PEIXE RARO!' : 'PEGOU!', px + 22 * u, py + 26 * u, 13 * u, s.card[0] >= 5 ? '#ffee58' : '#9ccc65', 'left', '800');
    hudText(x, sp.name, px + 22 * u, py + 56 * u, 28 * u, '#fff', 'left', '900');
    hudText(x, kgText(s.card[1]), px + cw - 16 * u, py + 56 * u, 24 * u, '#7fe3ff', 'right', '900');
    hudText(x, 'as sombras maiores ficam no meio do lago', px + 22 * u, py + 80 * u, 11 * u, '#b9cbd3', 'left', '500');
  }
  if (s.fq) hudText(x, s.fq, cx, 16 * u, 11 * u, s.fc || '#c8ccd4', 'center', '600');
}
