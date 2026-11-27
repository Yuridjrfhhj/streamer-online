// Telas 3D com conteúdo animado (monitores, TVs, fliperama, telões), usando um pool de canvases.
import * as THREE from 'three';
import { M } from './mats.js';
import { drawGame, drawDesktop, drawTv, drawLiveOverlay } from './gameplay.js';
import { drawRemoteGame, camOnFor } from '../ui/live.js';
import { S, G } from '../core.js';
import { GAME_BY_ID } from '/shared/games.js';
import { compact } from '/shared/logic.js';

const POOL_N = 5;
const pool = [];
function makeSlot(w = 320, h = 180) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  return { c, x: c.getContext('2d'), tex, mat, user: null };
}
for (let i = 0; i < POOL_N; i++) pool.push(makeSlot());

const list = [];
const big = [];
const tmp = new THREE.Vector3();

export function registerScreen(s) { s.slot = null; list.push(s); }
// a tela 3D do monitor ligado a este PC (com mais de um, a maior)
export function monitorFor(pcUid) {
  let best = null;
  for (const s of list) if (s.kind === 'monitor' && s.pc === pcUid && s.mesh.parent && (!best || s.mesh.userData.screen.w > best.userData.screen.w)) best = s.mesh;
  return best;
}
export function unregisterScreens(tag) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].tag === tag) { if (list[i].slot) list[i].slot.user = null; list.splice(i, 1); }
  }
}

function stateOf(s) {
  if (s.kind === 'monitor') {
    const pl = S.players.get(s.owner);
    if (!pl || !s.pc) return null;
    if (pl.live && pl.live.pc === s.pc) return { k: 'live', game: pl.live.game, v: pl.live.v, look: pl.look, owner: s.owner };
    if (pl.seat === s.pc || pl.pc === s.pc) return { k: 'desk' };
    return null;
  }
  if (s.kind === 'tv') return s.on ? { k: 'tv' } : null;
  if (s.kind === 'arcade') return s.on ? { k: 'game', game: 'platformer' } : null;
  return null;
}

function draw(slot, st, t) {
  const { x, c } = slot;
  const w = c.width, h = c.height;
  if (st.k === 'live') { drawRemoteGame(x, w, h, st.owner, st.game, t, w / 640); drawLiveOverlay(x, w, h, { v: st.v, cam: camOnFor(st.owner), skin: st.look && st.look.skin, shirt: st.look && st.look.shirt }); }
  else if (st.k === 'desk') drawDesktop(x, w, h, t);
  else if (st.k === 'tv') drawTv(x, w, h, t);
  else drawGame(x, w, h, st.game, t);
  slot.tex.needsUpdate = true;
}

let acc = 0;
export function updateScreens(dt, cam) {
  acc += dt;
  if (acc >= 0.1) {
    acc = 0;
    const cands = [];
    for (const s of list) {
      const st = stateOf(s);
      if (st) {
        s.mesh.getWorldPosition(tmp);
        const d = tmp.distanceTo(cam);
        if (d < 18) { cands.push([d, s, st]); continue; }
      }
      if (s.slot) { s.slot.user = null; s.slot = null; }
      if (s.mesh.material !== M('screenoff')) s.mesh.material = M('screenoff');
    }
    cands.sort((a, b) => a[0] - b[0]);
    cands.forEach(([, s, st], i) => {
      if (i >= POOL_N) {
        if (s.slot) { s.slot.user = null; s.slot = null; }
        s.mesh.material = M('glow:#20283a');
        return;
      }
      if (!s.slot) {
        const free = pool.find(p => !p.user);
        if (!free) return;
        free.user = s;
        s.slot = free;
      }
      draw(s.slot, st, G.time);
      s.mesh.material = s.slot.mat;
    });
  }
  for (const b of big) {
    b.acc = (b.acc || 0) + dt;
    if (b.acc < b.every) continue;
    b.acc = 0;
    b.mesh.getWorldPosition(tmp);
    if (tmp.distanceTo(cam) > 130) continue;
    b.draw(b.x, b.c.width, b.c.height, G.time);
    b.tex.needsUpdate = true;
  }
}

export function bigScreen(mesh, w, h, every, drawFn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  mesh.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const b = { mesh, c, x: c.getContext('2d'), tex, every, draw: drawFn, acc: 99 };
  big.push(b);
  return b;
}

// Telão da praça: ranking dos streamers
export function drawLeaderboard(x, w, h, t) {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b1036'); g.addColorStop(1, '#07050f');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#9146ff'; x.fillRect(0, 0, w, 70);
  x.fillStyle = '#fff'; x.font = '900 40px Segoe UI'; x.textBaseline = 'middle';
  x.fillText('🏆 TOP STREAMERS DA CIDADE', 24, 37);
  const lb = S.lb || [];
  if (!lb.length) { x.font = '600 30px Segoe UI'; x.fillStyle = '#bbb'; x.fillText('Ninguém ainda... seja o primeiro!', 24, 140); }
  lb.slice(0, 7).forEach((p, i) => {
    const y = 110 + i * 54;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)';
    x.fillRect(16, y - 24, w - 32, 48);
    x.fillStyle = ['#ffd166', '#d9dde3', '#e0a46b'][i] || '#9a92c9';
    x.font = '900 30px Segoe UI'; x.fillText(`${i + 1}º`, 30, y);
    x.fillStyle = '#fff'; x.font = '700 30px Segoe UI'; x.fillText(p.name, 100, y);
    if (p.live) { x.fillStyle = '#ff2d55'; x.fillRect(w - 420, y - 15, 110, 30); x.fillStyle = '#fff'; x.font = '800 20px Segoe UI'; x.fillText('AO VIVO', w - 410, y + 1); }
    x.fillStyle = '#c9b6ff'; x.font = '700 28px Segoe UI'; x.textAlign = 'right';
    x.fillText(compact(p.f) + ' seguidores', w - 30, y); x.textAlign = 'left';
  });
  const live = S.lives && S.lives[0];
  x.fillStyle = '#000a'; x.fillRect(0, h - 44, w, 44);
  x.fillStyle = '#ff9fb3'; x.font = '700 22px Segoe UI';
  const msg = live ? `🔴 AO VIVO AGORA: ${live.name} jogando ${GAME_BY_ID[live.game]?.name || ''} — ${live.v} espectadores` : 'Abra o StreamHub no seu PC e comece sua live!';
  const tw = x.measureText(msg).width;
  x.fillText(msg, w - ((t * 90) % (w + tw)), h - 21);
  x.textBaseline = 'alphabetic';
}

// Telão do prédio da StreamHub: mostra a maior live do momento
export function drawTower(x, w, h, t) {
  const live = S.lives && S.lives[0];
  if (live) {
    drawGame(x, w, h, live.game, t);
    drawLiveOverlay(x, w, h, { v: live.v });
    x.fillStyle = '#000b'; x.fillRect(0, h - 30, w, 30);
    x.fillStyle = '#fff'; x.font = 'bold 16px Segoe UI'; x.fillText(`${live.name} — ${live.title}`.slice(0, 48), 10, h - 10);
  } else {
    x.fillStyle = '#120b26'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#9146ff'; x.beginPath(); x.arc(w / 2, h / 2 - 10, 40 + Math.sin(t * 2) * 4, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w / 2 - 12, h / 2 - 30); x.lineTo(w / 2 - 12, h / 2 + 10); x.lineTo(w / 2 + 22, h / 2 - 10); x.fill();
    x.font = '900 28px Segoe UI'; x.textAlign = 'center'; x.fillText('STREAMHUB', w / 2, h - 30); x.textAlign = 'left';
  }
}
