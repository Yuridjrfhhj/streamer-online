// Mostra a tela de outra pessoa a partir do snapshot da live: a área de trabalho ou um jogo 3D.
import { spectatorDef } from '../games3d/spectator.js';
import { drawDeskSnap } from './desk.js';
import { GAME_BY_ID } from '/shared/games.js';

export const is3dGame = gameId => !!(GAME_BY_ID[gameId] && GAME_BY_ID[gameId].engine === '3d');

// Desenha a gameplay de outra pessoa a partir do snapshot recebido
export function drawSnap(ctx, gameId, snap, t, scale = 1) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  try {
    // área de trabalho ou cena do Estúdio, mesmo com um jogo minimizado
    if (snap.d) drawDeskSnap(ctx, snap, t);
    else if (is3dGame(gameId)) spectatorDef(gameId).draw(ctx, snap, t, false);
  } catch { /* snapshot incompleto */ }
  ctx.restore();
}
