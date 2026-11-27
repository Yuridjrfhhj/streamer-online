// Colocar e mover móveis na própria casa (fantasma verde/vermelho, girar em graus, apoiar em mesas e paredes).
import * as THREE from 'three';
import { G, S, settings, saveSettings } from '../core.js';
import { net } from '../net.js';
import { act, toast, promptBox } from '../ui/ui.js';
import { setPrompt } from '../ui/hud.js';
import { ITEMS } from '/shared/items.js';
import { FLOOR_Y, WALL_H, PLOT_W, PLOT_D, roomAt } from '/shared/houses.js';
import { plotToWorld } from '/shared/city.js';
import { itemObject } from '../engine/models.js';
import { query, boxRect, inRect, rectCorners, rectsOverlap } from '../world/colliders.js';
import { plots, itemRect, footprint, wallExtent } from '../world/houses.js';
import { takeWheel, down } from './input.js';
import { sfx } from '../audio.js';

const TAU = Math.PI * 2;
const Q = Math.PI / 2;
const DEG = Math.PI / 180;
// passos do giro (em graus): a tecla V alterna entre eles
export const STEPS = [90, 45, 15, 5, 1];
const norm = r => ((r % TAU) + TAU) % TAU;
// parte do ângulo de um móvel que "sobra" de 90°: itens apoiados nele seguem esse alinhamento
const gridOff = r => { const o = norm(r || 0) % Q; return o > Q - 1e-6 || o < 1e-6 ? 0 : o; };
export const toDeg = r => { const d = Math.round(norm(r) / DEG * 10) / 10; return d >= 360 ? 0 : d; };
export const fmtDeg = r => `${String(toDeg(r)).replace('.', ',')}°`;
export const rotStep = () => (STEPS.includes(settings.rotStep) ? settings.rotStep : 45);

export const placement = { active: false, hold: 0 };
export const placingDef = () => (st ? st.def : null);
let st = null;
let lastPrompt = '';
const okMat = new THREE.MeshStandardMaterial({ color: '#3ddc84', transparent: true, opacity: 0.5, emissive: '#1a6b3c', emissiveIntensity: 0.7, depthWrite: false });
const badMat = new THREE.MeshStandardMaterial({ color: '#ff4d5e', transparent: true, opacity: 0.5, emissive: '#6b1a22', emissiveIntensity: 0.7, depthWrite: false });
const ray = new THREE.Raycaster();
const center = new THREE.Vector2();
const inv = new THREE.Matrix4();

function makeGhost(id, d) {
  const g = itemObject(id, d, { cast: false });
  g.traverse(o => { if (o.isMesh) { o.material = okMat; o.castShadow = false; o.receiveShadow = false; } });
  return g;
}

const isWall = def => def.pl.on === 'wall';
// itens de parede giram inclinando no plano da parede (menos a prateleira, que precisa ficar reta)
export const canRotate = def => !!def && (!isWall(def) || !def.pl.surf);

function begin(o) {
  const P = plots[S.me.plot];
  if (!P || !P.data || !P.data.owner) { toast('Você ainda não tem casa.', 'bad'); return; }
  const pp = G.player.pos;
  if (Math.hypot(P.center.x - pp.x, P.center.z - pp.z) > 30) { toast('Vá para a sua casa para posicionar móveis.', 'warn'); return; }
  cancel();
  const def = ITEMS[o.id];
  // o giro fica guardado em relação ao alinhamento do apoio (chão = 0°, mesa girada = ângulo da mesa)
  let base = 0;
  if (o.move && o.on) { const par = P.data.placed.find(x => x.uid === o.on); if (par) base = gridOff(par.r); }
  st = { ...o, def, P, rel: norm((o.r ?? 0) - base), tilt: o.tilt || 0, ghost: makeGhost(o.id, o.d), valid: false, target: null, holdT: 0, repT: 0, off: 0 };
  P.group.add(st.ghost);
  placement.active = true;
  placement.hold = 0;
  lastPrompt = '';
  if (o.move) {
    st.hidden = [];
    const kids = new Set([o.uid]);
    let grew = true;
    while (grew) { grew = false; for (const it of P.data.placed) if (it.on && kids.has(it.on) && !kids.has(it.uid)) { kids.add(it.uid); grew = true; } }
    st.kids = kids;
    for (const c of P.furn.children) if (kids.has(c.userData.uid)) { c.visible = false; st.hidden.push(c); }
  } else st.kids = new Set();
  sfx('pickup');
}

export function startPlace(bagItem) { begin({ uid: bagItem.uid, id: bagItem.id, d: bagItem.d, move: false }); }
export function startMove(pi) { begin({ uid: pi.uid, id: pi.id, d: pi.d, move: true, r: pi.r, tilt: pi.tilt, on: pi.on }); }

export function cancel() {
  if (!st) return;
  st.ghost.removeFromParent();
  if (st.hidden) for (const c of st.hidden) c.visible = true;
  st = null;
  placement.active = false;
  placement.hold = 0;
  lastPrompt = '';
  setPrompt(null);
}

// próximo ângulo no passo atual, "grudando" na grade do passo (47° com passo 45° vai para 90° ou 45°)
function stepFrom(a, dir, step) {
  const k = norm(a) / step;
  const n = dir > 0 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1;
  return norm(n * step);
}

export function rotate(dir = 1) {
  if (!st || !canRotate(st.def)) return;
  const step = rotStep() * DEG;
  if (isWall(st.def)) st.tilt = stepFrom(st.tilt, dir, step);
  else st.rel = stepFrom(st.rel, dir, step);
}

export function cycleStep() {
  const i = STEPS.indexOf(rotStep());
  settings.rotStep = STEPS[(i + 1) % STEPS.length];
  saveSettings();
  sfx('click');
  if (st) toast(`Passo do giro: ${settings.rotStep}°`, 'info', 1400);
}

const effAngle = s => norm(s.rel + s.off);

// Digitar o ângulo exato (em graus)
export async function askAngle() {
  if (!st) return;
  const s = st;
  if (!canRotate(s.def)) { toast('Esse item não gira.', 'warn', 1600); return; }
  const wall = isWall(s.def);
  const v = await promptBox(wall ? '📐 Inclinação do item' : '📐 Ângulo do item', [{
    label: wall ? 'Inclinação na parede, em graus (0 = reto)' : 'Para onde o item fica virado, em graus (0 a 359)',
    type: 'text', inputmode: 'decimal', maxlength: 8, placeholder: 'ex.: 45 ou 22,5',
    value: String(toDeg(wall ? s.tilt : effAngle(s))).replace('.', ','),
  }], 'Girar');
  if (!v || st !== s) return;
  const n = parseFloat(String(v[0]).replace(',', '.'));
  if (!Number.isFinite(n)) { toast('Digite um número de graus (ex.: 45).', 'warn'); return; }
  const r = norm(n * DEG);
  if (wall) s.tilt = r; else s.rel = norm(r - s.off);
  sfx('click');
}

function overlaps(P, f, y0, y1) {
  const [wx, wz] = plotToWorld(P.pl, f.cx, f.cz);
  // rotação no mundo = rotação no lote + rotação do lote
  const a = Math.atan2(f.s, f.c) + P.pl.rot;
  const A = { cx: wx, cz: wz, hx: Math.max(0.001, f.hx - 0.02), hz: Math.max(0.001, f.hz - 0.02), c: Math.cos(a), s: Math.sin(a) };
  const ex = Math.abs(A.c) * A.hx + Math.abs(A.s) * A.hz, ez = Math.abs(A.s) * A.hx + Math.abs(A.c) * A.hz;
  for (const b of query(wx - ex, wz - ez, wx + ex, wz + ez)) {
    if (b.uid && st.kids.has(b.uid)) continue;
    if (b.y1 <= y0 + 0.03 || b.y0 >= y1 - 0.01) continue;
    if (rectsOverlap(A, boxRect(b))) return true;
  }
  return false;
}

export function updatePlacement(dt = 0) {
  if (!st) return;
  const w = takeWheel();
  if (w) rotate(w > 0 ? 1 : -1);
  // segurar R (ou o botão de girar no celular) gira sem parar
  const shift = down('ShiftLeft') || down('ShiftRight');
  const hold = placement.hold || (down('KeyR') ? (shift ? -1 : 1) : 0);
  if (hold && canRotate(st.def)) {
    st.holdT += dt;
    if (st.holdT > 0.4) {
      st.repT -= dt;
      if (st.repT <= 0) { rotate(hold); st.repT = rotStep() >= 45 ? 0.3 : rotStep() >= 15 ? 0.12 : 0.04; }
    }
  } else { st.holdT = 0; st.repT = 0; }

  const P = st.P, def = st.def;
  ray.setFromCamera(center, G.camera);
  ray.far = 8;
  let t = null;
  if (isWall(def)) {
    const hit = ray.intersectObjects(P.walls, false)[0];
    if (hit && hit.face) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      inv.copy(P.group.matrixWorld).invert();
      const ln = n.clone().transformDirection(inv);
      const lp = P.group.worldToLocal(hit.point.clone());
      if (Math.abs(ln.y) < 0.3) {
        const r = Math.round(Math.atan2(ln.x, ln.z) / Q) * Q;
        const hh = wallExtent(def, st.tilt).h / 2;
        const y = Math.max(FLOOR_Y + hh + 0.15, Math.min(WALL_H - hh - 0.05, lp.y));
        t = { x: lp.x + ln.x * 0.004, y, z: lp.z + ln.z * 0.004, r: norm(r), tilt: st.tilt, on: null };
      }
    }
  } else {
    inv.copy(P.group.matrixWorld).invert();
    const o = ray.ray.origin.clone().applyMatrix4(inv);
    const d = ray.ray.direction.clone().transformDirection(inv);
    let best = null;
    if (d.y < -0.01) {
      if (def.pl.on === 'any') {
        for (const s of P.surfaces) {
          if (s.uid && st.kids.has(s.uid)) continue;
          const k = (s.y - o.y) / d.y;
          if (k <= 0 || k > 8) continue;
          const x = o.x + d.x * k, z = o.z + d.z * k;
          if (x < s.x0 + 0.02 || x > s.x1 - 0.02 || z < s.z0 + 0.02 || z > s.z1 - 0.02) continue;
          if (s.hx !== undefined && !inRect(s, x, z, -0.02)) continue;
          if (!best || k < best.k) best = { k, x, z, y: s.y, on: s.uid, surf: s };
        }
      }
      let k = (FLOOR_Y - o.y) / d.y;
      let x = o.x + d.x * k, z = o.z + d.z * k;
      let y = FLOOR_Y;
      if (!roomAt(P.data.tier, x, z)) { k = (0.06 - o.y) / d.y; x = o.x + d.x * k; z = o.z + d.z * k; y = 0.06; }
      if (k > 0 && k < 9 && (!best || k < best.k)) best = { k, x, z, y, on: null };
    }
    if (best) {
      const snap = v => Math.round(v * 20) / 20;
      // em cima de um móvel girado, o item acompanha o ângulo dele
      st.off = best.surf && best.surf.uid ? gridOff(best.surf.r) : 0;
      t = { x: snap(best.x), y: best.y, z: snap(best.z), r: effAngle(st), on: best.on, surf: best.surf };
    }
  }
  let valid = false;
  if (t) {
    st.ghost.visible = true;
    st.ghost.position.set(t.x, t.y, t.z);
    st.ghost.rotation.set(0, t.r, isWall(def) ? t.tilt : 0);
    const rect = itemRect(def, t);
    valid = rect.x0 > 0.15 && rect.x1 < PLOT_W - 0.15 && rect.z0 > 0.15 && rect.z1 < PLOT_D - 0.15;
    const f = footprint(def, t);
    if (valid && t.surf) {
      const s = t.surf;
      valid = s.hx !== undefined ? rectCorners(f).every(([x, z]) => inRect(s, x, z, 0.12))
        : rect.x0 >= s.x0 - 0.12 && rect.x1 <= s.x1 + 0.12 && rect.z0 >= s.z0 - 0.12 && rect.z1 <= s.z1 + 0.12;
    }
    if (valid && !isWall(def) && (def.pl.solid || def.pl.h > 0.05)) valid = !overlaps(P, f, t.y, t.y + def.pl.h);
    if (valid && def.pl.on === 'floor' && t.on) valid = false;
  } else st.ghost.visible = false;
  st.valid = valid;
  st.target = t;
  const mat = valid ? okMat : badMat;
  st.ghost.traverse(o => { if (o.isMesh) o.material = mat; });
  promptFor(def, t, valid);
}

function promptFor(def, t, valid) {
  const rot = canRotate(def);
  const step = rotStep();
  let ang = '';
  if (rot && t) ang = isWall(def) ? ` • inclinação ${fmtDeg(t.tilt)}` : ` • ${fmtDeg(t.r)}${st.off ? ' (alinhado ao móvel)' : ''}`;
  const title = `${def.name}${ang}${t && !valid ? ' — não cabe aqui' : ''}`;
  const acts = rot
    ? [['Clique', 'Colocar'], ['R / rodinha', `Girar ${step}°`], ['V', 'Mudar o passo', cycleStep], ['B', 'Digitar graus', askAngle], ['Botão direito', 'Cancelar']]
    : [['Clique', 'Colocar'], ['Botão direito', 'Cancelar']];
  const key = title + '|' + step;
  if (key === lastPrompt) return;
  lastPrompt = key;
  setPrompt(title, acts);
}

export async function confirmPlace() {
  if (!st) return;
  if (!st.valid || !st.target) { sfx('bad'); toast('Não dá para colocar aí.', 'warn', 1800); return; }
  const t = st.target;
  const s = st;
  const args = { uid: s.uid, x: t.x, y: t.y, z: t.z, r: t.r, on: t.on };
  if (isWall(s.def) && t.tilt) args.tilt = t.tilt;
  const ok = await act(net.call(s.move ? 'move' : 'place', args));
  if (ok && st === s) { sfx('place'); s.ghost.removeFromParent(); st = null; placement.active = false; placement.hold = 0; lastPrompt = ''; setPrompt(null); }
}
