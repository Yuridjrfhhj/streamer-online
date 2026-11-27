// Montagem de PCs (peças no gabinete) e rigs de mineração.
import { ITEMS } from '../../shared/items.js';
import { PART_SLOTS, parseSlot, getPart, canInstall, emptyParts } from '../../shared/logic.js';
import { fail } from '../util.js';

function findCase(g, p, uid) {
  const it = g.findPlaced(p, uid) || g.findBag(p, uid);
  if (!it || ITEMS[it.id].cat !== 'case') fail('Gabinete não encontrado.');
  it.d ||= {};
  it.d.parts ||= emptyParts();
  it.d.games ||= {};
  return it;
}

function guardLive(g, p, uid) {
  const L = g.live.get(p.id);
  if (L && L.pcUid === uid) fail('Encerre a live antes de abrir o PC.');
}

function touched(g, p, it) {
  g.markMe(p);
  if (p.placed.includes(it)) g.markHouse(p);
}

export const pcRpcs = {
  pcInstall(p, a) {
    const cs = findCase(this, p, a.pc);
    guardLive(this, p, cs.uid);
    if (!PART_SLOTS.includes(a.slot)) fail('Slot inválido.');
    const part = this.findBag(p, a.uid);
    if (!part) fail('A peça não está na mochila.');
    const err = canInstall(ITEMS[cs.id], cs.d.parts, a.slot, part);
    if (err) fail(err);
    this.takeBag(p, part.uid);
    const s = parseSlot(a.slot);
    if (s.idx >= 0) cs.d.parts[s.kind][s.idx] = part;
    else cs.d.parts[s.kind] = part;
    touched(this, p, cs);
    return true;
  },

  pcRemove(p, a) {
    const cs = findCase(this, p, a.pc);
    guardLive(this, p, cs.uid);
    if (!PART_SLOTS.includes(a.slot)) fail('Slot inválido.');
    const P = cs.d.parts;
    const s = parseSlot(a.slot);
    if (!getPart(P, a.slot)) fail('Esse slot está vazio.');
    const list = [[s.kind, s.idx]];
    if (s.kind === 'mobo') {
      for (const k of ['cpu', 'cooler', 'gpu']) if (P[k]) list.push([k, -1]);
      P.ram.forEach((r, i) => r && list.push(['ram', i]));
      P.sto.forEach((r, i) => r && list.push(['sto', i]));
    }
    if (s.kind === 'cpu' && P.cooler) list.push(['cooler', -1]);
    this.needBag(p, list.length);
    for (const [k, i] of list) {
      const it = i >= 0 ? P[k][i] : P[k];
      if (!it) continue;
      if (i >= 0) P[k][i] = null; else P[k] = null;
      p.inv.push(it);
    }
    touched(this, p, cs);
    return list.length;
  },

  rigInsert(p, a) {
    const rig = this.findPlaced(p, a.rig);
    if (!rig || ITEMS[rig.id].cat !== 'rig') fail('Rig não encontrado.');
    const slot = a.slot | 0;
    const slots = ITEMS[rig.id].slots;
    if (slot < 0 || slot >= slots) fail('Slot inválido.');
    rig.d.gpus ||= [];
    while (rig.d.gpus.length < slots) rig.d.gpus.push(null);
    if (rig.d.gpus[slot]) fail('Esse slot já tem uma placa.');
    const gpu = this.findBag(p, a.uid);
    if (!gpu || ITEMS[gpu.id].cat !== 'gpu') fail('Só placas de vídeo entram no rig.');
    this.takeBag(p, gpu.uid);
    rig.d.gpus[slot] = gpu;
    touched(this, p, rig);
    return true;
  },

  rigRemove(p, a) {
    const rig = this.findPlaced(p, a.rig);
    if (!rig || ITEMS[rig.id].cat !== 'rig') fail('Rig não encontrado.');
    const slot = a.slot | 0;
    const gpu = rig.d.gpus && rig.d.gpus[slot];
    if (!gpu) fail('Slot vazio.');
    this.needBag(p, 1);
    rig.d.gpus[slot] = null;
    p.inv.push(gpu);
    touched(this, p, rig);
    return true;
  },
};
