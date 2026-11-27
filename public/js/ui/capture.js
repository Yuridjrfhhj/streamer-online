// A "captura de tela" da live: sabe o que está aberto no PC, identifica o jogo rodando e avisa o servidor.
// O jogo é detectado sozinho: abriu, a live muda de categoria; fechou, volta para "Só conversando".
import { S, gameMinute } from '../core.js';
import { net } from '../net.js';
import { toast } from './ui.js';
import { clock } from '/shared/logic.js';
import { GAME_BY_ID, NO_GAME } from '/shared/games.js';

export const capture = {
  scene: 'tela',          // tela | camera | brb
  micOff: false,
  camOff: false,
  running: null,          // id do jogo com janela aberta
  foreground: null,       // { gameId, canvas? } quando o jogo está na frente de tudo
  windows: null,          // função do PC: lista as janelas abertas
};

export const detectedGame = () => capture.running || NO_GAME;
export function camVisible() { return !!(S.live && S.live.cam) && capture.scene === 'tela'; }

// fotografia da tela, em coordenadas de 640x360
export function deskSnap() {
  const me = S.me || {};
  const s = { d: 1, sc: capture.scene, k: clock(gameMinute()).str, nm: me.name || '', cm: camVisible() ? 1 : 0 };
  if (me.look) { s.skin = me.look.skin; s.shirt = me.look.shirt; s.hair = me.look.hair; }
  if (capture.scene === 'tela' && capture.windows) s.w = capture.windows();
  return s;
}

let lastAsk = 0, wanted = null;
function tick() {
  if (!S.me || !S.me.liveOn || !S.live) return;
  const now = performance.now();
  // identifica o jogo
  const want = detectedGame();
  if (S.live.game !== want && (want !== wanted || now - lastAsk > 2500)) {
    wanted = want;
    lastAsk = now;
    net.call('liveDetect', { game: want }).then(() => {
      const g = GAME_BY_ID[want];
      toast(g && !g.noGame ? `🎮 Jogo detectado: ${g.name}. A live mudou de categoria.` : '💬 Sem jogo aberto: a live voltou para "Só conversando".', 'info', 3200);
    }).catch(() => {});
  }
  // sem jogo na frente, quem assiste vê a área de trabalho (ou a cena escolhida)
  if (capture.scene !== 'tela' || !capture.foreground) net.send({ t: 'gs', s: JSON.stringify(deskSnap()), a: 0 });
}
setInterval(tick, 800);

export function resetCapture() {
  capture.scene = 'tela';
  wanted = null;
}
