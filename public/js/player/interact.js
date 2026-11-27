// Mirar e interagir com o mundo (E / R / F / G).
import * as THREE from 'three';
import { G, S } from '../core.js';
import { net } from '../net.js';
import { ui, act, toast } from '../ui/ui.js';
import { setPrompt } from '../ui/hud.js';
import { player, sitAt, sleepAt, enterCar } from './controller.js';
import { placement, startMove } from './placement.js';
import { plots } from '../world/houses.js';
import { carData } from '../world/others.js';
import { ITEMS } from '/shared/items.js';
import { RULES } from '/shared/data.js';
import { FLOOR_Y } from '/shared/houses.js';
import { plotToWorld } from '/shared/city.js';
import { openComputer } from '../ui/computer.js';
import { openContainer, chooseFromBag, openRig } from '../ui/inventory.js';
import { openBuilder } from '../ui/pcbuilder.js';
import { openShop } from '../ui/shopui.js';
import { openProfile, openRanking } from '../ui/menu.js';
import { openPhoneApp } from '../ui/phone.js';
import { progress } from '../ui/overlays.js';
import { sfx } from '../audio.js';

const ray = new THREE.Raycaster();
const center = new THREE.Vector2();
let current = [];
let curKey = '';

const mineP = it => S.me && it.plot === S.me.plot;
const placedOf = it => { const P = plots[it.plot]; return P && P.data && P.data.placed ? P.data.placed.find(x => x.uid === it.uid) : null; };
const ownerName = id => { const p = S.players.get(id); return p ? p.name : 'outro jogador'; };

export function updateInteract() {
  if (!G.inGame || player.mode !== 'walk' || ui.anyOpen() || placement.active) {
    if (current.length || curKey) { current = []; curKey = ''; if (!placement.active) setPrompt(null); }
    return;
  }
  ray.setFromCamera(center, G.camera);
  ray.far = 4.6;
  const targets = G.occluders ? G.inter.concat(G.occluders()) : G.inter;
  const hits = ray.intersectObjects(targets, false);
  let it = null;
  for (const h of hits) {
    const u = h.object.userData.it;
    if (!u) break;
    const maxD = u.kind === 'car' || u.kind === 'billboard' ? 4.6 : u.kind === 'shop' || u.kind === 'player' ? 3.8 : 3.1;
    if (h.distance <= maxD) it = u;
    break;
  }
  if (!it) { if (curKey) { curKey = ''; current = []; setPrompt(null); } return; }
  const acts = actionsFor(it) || [];
  const key = it.label + '|' + acts.map(a => a[0] + a[1]).join(',');
  current = acts;
  if (key !== curKey) { curKey = key; setPrompt(it.label, acts); }
}

export function interactKey(code) {
  const k = { KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyG: 'G' }[code];
  if (!k) return false;
  const a = current.find(x => x[0] === k && x[2]);
  if (!a) return false;
  a[2]();
  curKey = '';
  return true;
}

function actionsFor(it) {
  switch (it.kind) {
    case 'shop': return [['E', it.shop === 'bank' ? 'Falar com o caixa' : 'Ser atendido', () => openShop(it.shop)]];
    case 'atm': return [['E', 'Usar o caixa eletrônico', () => openPhoneApp('bank', 'Caixa eletrônico')]];
    case 'billboard': return [['E', 'Ver ranking completo', () => openRanking()]];
    case 'fixture': return fixtureActs(it);
    case 'door': return doorActs(it);
    case 'garage': return garageActs(it);
    case 'box': return it.owner === S.myId ? [['E', 'Pegar encomenda', () => act(net.call('pickupBox', { uid: it.uid }), r => `📦 ${r} foi para a mochila.`).then(r => r && sfx('pickup'))]] : [['', `Encomenda de ${ownerName(it.owner)}`]];
    case 'car': {
      const c = carData(it.uid);
      if (!c) return [];
      if (c.owner !== S.myId) return [['', `Veículo de ${ownerName(c.owner)}`]];
      return [['E', 'Dirigir', () => { if (enterCar(c)) toast('🚗 W/S acelera/freia • A/D vira • Espaço freio de mão • E sai do carro', 'info', 6000); }]];
    }
    case 'player': return [['E', 'Ver perfil', () => openProfile(it.id)]];
    case 'item': return itemActs(it);
  }
  return [];
}

function fixtureActs(it) {
  const m = {
    shower: ['Tomar banho', 6, '🚿 Banho tomado! Cheirosinho.'],
    sink: ['Lavar o rosto', 2, '💧 Rosto lavado.'],
    counter: ['Beber água da torneira', 1.5, '💧 Matou um pouco da sede.'],
    toilet: ['Usar o banheiro', 3, '🚽 Aliviado!'],
  }[it.type];
  if (!m) return [];
  return [['E', m[0], async () => {
    if (it.type === 'shower') sfx('shower');
    if (!(await progress(m[0] + '...', m[1], it.type === 'shower'))) return;
    act(net.call('fixture', { type: it.type }), m[2]);
  }]];
}

function doorActs(it) {
  const P = plots[it.plot];
  const d = P.data;
  if (!d || !d.owner) return [];
  const acts = [['E', P.doorOpen ? 'Fechar a porta' : 'Abrir a porta', () => { sfx('door'); act(net.call('door', { plot: it.plot, open: !P.doorOpen })); }]];
  if (mineP(it)) acts.push(['R', d.locked ? 'Destrancar' : 'Trancar', () => act(net.call('lock', { locked: !d.locked }), d.locked ? '🔓 Porta destrancada' : '🔒 Porta trancada: só você entra')]);
  else acts.push(['R', 'Tocar a campainha', () => { sfx('bell'); act(net.call('ring', { plot: it.plot }), '🔔 Você tocou a campainha.'); }]);
  return acts;
}

function garageActs(it) {
  const P = plots[it.plot];
  if (!P.data || !P.data.owner) return [];
  return [['E', P.garageOpen ? 'Fechar o portão' : 'Abrir o portão', () => { sfx('door'); act(net.call('garage', { plot: it.plot, open: !P.garageOpen })); }]];
}

function nearestPc(P, from, max = RULES.peripheralRange) {
  let best = null, bd = max;
  for (const x of P.data.placed) {
    if (!ITEMS[x.id] || ITEMS[x.id].cat !== 'case') continue;
    const d = Math.hypot(x.x - from.x, x.z - from.z);
    if (d <= bd) { bd = d; best = x; }
  }
  return best;
}

function itemActs(it) {
  const P = plots[it.plot];
  const pi = placedOf(it);
  if (!pi) return [];
  const def = ITEMS[pi.id];
  const mine = mineP(it);
  const acts = [];
  switch (def.cat) {
    case 'case': if (mine) acts.push(['E', 'Usar computador', () => usePc(P, pi)], ['R', 'Abrir gabinete', () => openBuilder(pi.uid)]); break;
    case 'monitor': case 'keyboard': case 'mouse': {
      const pc = mine && nearestPc(P, pi);
      if (pc) acts.push(['E', 'Usar computador', () => usePc(P, pc)]);
      break;
    }
    case 'chair': {
      const pc = mine && nearestPc(P, pi, 1.9);
      if (pc) acts.push(['E', 'Usar computador', () => usePc(P, pc)], ['R', 'Só sentar', () => sit(P, pi)]);
      else acts.push(['E', 'Sentar', () => sit(P, pi)]);
      break;
    }
    case 'sofa': acts.push(['E', 'Sentar', () => sit(P, pi)], ['R', 'Tirar um cochilo', () => sleep(P, pi)]); break;
    case 'bed': acts.push(['E', 'Dormir', () => sleep(P, pi)]); break;
    case 'kitchen':
      if (!mine) break;
      if (def.slots) acts.push(['E', 'Abrir a geladeira', () => openContainer(P, pi)]);
      else if (pi.id === 'microwave') acts.push(['E', 'Esquentar comida', cook]);
      else acts.push(['E', 'Fazer um café', () => act(net.call('coffee'), '☕ Café quentinho! +energia').then(r => r && sfx('eat'))]);
      break;
    case 'storage': if (mine && def.slots) acts.push(['E', 'Abrir', () => openContainer(P, pi)]); break;
    case 'rig': if (mine) acts.push(['E', 'Gerenciar rig', () => openRig(pi.uid)], ['R', pi.d && pi.d.on ? 'Desligar' : 'Ligar', () => act(net.call('toggle', { uid: pi.uid }))]); break;
    case 'work': if (mine) acts.push(['E', 'Montar ou consertar um PC', workbench]); break;
  }
  if (mine && def.cat !== 'rig' && pi.d && 'on' in pi.d) {
    acts.push([acts.length ? 'R' : 'E', pi.d.on ? 'Desligar' : 'Ligar', () => act(net.call('toggle', { uid: pi.uid }))]);
  }
  if (mine) acts.push(['F', 'Mover', () => startMove(pi)], ['G', 'Guardar na mochila', () => act(net.call('pickupPlaced', { uid: pi.uid }), n => n > 1 ? `Guardado com ${n - 1} item(ns) que estavam em cima.` : 'Guardado na mochila.').then(r => r && sfx('pickup'))]);
  else if (!acts.length) acts.push(['', `Casa de ${P.data.name}`]);
  return acts;
}

async function cook() {
  const it = await chooseFromBag('Esquentar no micro-ondas', x => !!ITEMS[x.id].cook, 'Nada para esquentar. Compre miojo, lasanha ou pizza congelada no mercado.');
  if (!it) return;
  if (!(await progress('Esquentando no micro-ondas...', 4))) return;
  act(net.call('cook', { uid: it.uid }), r => `🍽️ ${r} pronto! Está na mochila.`);
}

async function workbench() {
  const it = await chooseFromBag('Qual gabinete você quer abrir?', x => ITEMS[x.id].cat === 'case', 'Nenhum gabinete na mochila. Aceite um serviço no app Serviços PC ou compre um gabinete.');
  if (it) openBuilder(it.uid);
}

// ---------------------------------------------------------------- PC, cadeira, cama
export function pcSeat(P, pc) {
  const placed = P.data.placed;
  let mon = null, md = 99;
  for (const x of placed) {
    if (!ITEMS[x.id] || ITEMS[x.id].cat !== 'monitor') continue;
    const d = Math.hypot(x.x - pc.x, x.z - pc.z);
    if (d <= RULES.peripheralRange && d < md) { md = d; mon = x; }
  }
  const f = mon || pc;
  let sx = f.x + Math.sin(f.r) * 0.85, sz = f.z + Math.cos(f.r) * 0.85;
  const chair = placed.find(x => ITEMS[x.id] && ITEMS[x.id].cat === 'chair' && Math.hypot(x.x - sx, x.z - sz) < 1.0);
  if (chair) { sx = chair.x; sz = chair.z; }
  const rot = f.r + Math.PI + P.pl.rot;
  const [wx, wz] = plotToWorld(P.pl, sx, sz);
  const [tx, tz] = plotToWorld(P.pl, f.x, f.z);
  const ty = f.y + (mon ? ITEMS[mon.id].pl.h * 0.66 : 0.3);
  const pos = new THREE.Vector3(wx, FLOOR_Y, wz);
  const cam = new THREE.Vector3(wx - Math.sin(rot) * 0.1, FLOOR_Y + 1.2, wz - Math.cos(rot) * 0.1);
  return { kind: 'pc', plot: P.i, uid: pc.uid, pos, avatarRot: rot, cam, target: new THREE.Vector3(tx, ty, tz) };
}

export async function usePc(P, pc) {
  const r = await act(net.call('seat', { plot: P.i, uid: pc.uid }));
  if (!r) return;
  sitAt(pcSeat(P, pc));
  openComputer(P, pc);
}

async function sit(P, ch) {
  const r = await act(net.call('seat', { plot: P.i, uid: ch.uid }));
  if (!r) return;
  const [wx, wz] = plotToWorld(P.pl, ch.x, ch.z);
  const rot = ch.r + P.pl.rot;
  const pos = new THREE.Vector3(wx, FLOOR_Y, wz);
  sitAt({ kind: 'chair', plot: P.i, uid: ch.uid, pos, avatarRot: rot, cam: new THREE.Vector3(wx, FLOOR_Y + 1.15, wz) });
  toast('Sentado. Aperte E ou Espaço para levantar.', 'info', 2500);
}

async function sleep(P, bed) {
  const r = await act(net.call('sleep', { plot: P.i, uid: bed.uid }));
  if (!r) return;
  const [wx, wz] = plotToWorld(P.pl, bed.x, bed.z);
  const rot = bed.r + P.pl.rot;
  const def = ITEMS[bed.id];
  const side = { x: wx + Math.cos(rot) * (def.pl.w / 2 + 0.5), y: FLOOR_Y + 0.05, z: wz - Math.sin(rot) * (def.pl.w / 2 + 0.5) };
  sleepAt({ x: wx, y: FLOOR_Y, z: wz, rot, side });
}
