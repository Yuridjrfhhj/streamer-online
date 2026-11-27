// Assistir a um jogo 3D: desenha o estado recebido do streamer (painel "Assistir" e monitores 3D da cidade).
// Usa um único canvas 3D pequeno. Ele é criado na primeira vez e liberado quando ninguém mais está olhando.
import { G3D } from './index.js';

const W = 640, H = 360;
const TIER = { name: 'Live', scale: 1, shadows: false, aa: false, far: 110, props: true };
let view = null, viewGame = null, layout = null, lastDraw = 0, lastRender = 0, broken = false, idleTimer = null;

function freeView() {
  if (view) view.dispose();
  view = null;
  viewGame = null;
  if (idleTimer) { clearInterval(idleTimer); idleTimer = null; }
}

function ensure(gameId) {
  if (broken) return null;
  if (view && viewGame === gameId) return view;
  freeView();
  const def = G3D[gameId];
  if (!def) return null;
  try {
    layout = def.layout();
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    Object.defineProperty(c, 'clientWidth', { value: W });
    Object.defineProperty(c, 'clientHeight', { value: H });
    view = new def.View(c, TIER, layout, { smooth: true, preserve: true });
    view.renderer.setPixelRatio(1);
    view.renderer.setSize(W, H, false);
    viewGame = gameId;
    idleTimer = setInterval(() => { if (view && performance.now() - lastDraw > 20000) freeView(); }, 5000);
  } catch (e) {
    console.warn('[jogo 3D] sem 3D para assistir:', e);
    broken = true;
    view = null;
  }
  return view;
}

function waiting(x, title, text) {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a2a33'); g.addColorStop(1, '#101014');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ffd9b8'; x.font = '900 34px "Segoe UI", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(title, W / 2, H / 2 - 18);
  x.fillStyle = '#d8cfc8'; x.font = '600 15px "Segoe UI", Arial';
  x.fillText(text, W / 2, H / 2 + 18);
  x.textAlign = 'left';
}

const defs = {};
export function spectatorDef(gameId) {
  if (defs[gameId]) return defs[gameId];
  const def = G3D[gameId];
  return (defs[gameId] = {
    is3d: true,
    hint: def.hint,
    init() { return {}; },
    update() {},
    draw(x, s) {
      if (!s || (!s.m && !s.ca)) { waiting(x, def.title, 'O streamer ainda não entrou na partida...'); return; }
      const v = ensure(gameId);
      if (!v) { waiting(x, def.title, 'Seu navegador não conseguiu abrir o 3D.'); return; }
      const now = performance.now();
      lastDraw = now;
      if (now - lastRender > 40) {
        const dt = Math.min(0.2, (now - lastRender) / 1000);
        lastRender = now;
        v.apply(s, dt);
        v.render();
      }
      x.drawImage(v.canvas, 0, 0, W, H);
      def.hud(x, W, H, { ...s, fq: s.fq ? `Ao vivo • ${s.fq}` : 'Ao vivo' }, layout);
    },
  });
}
