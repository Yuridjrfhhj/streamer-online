// Usar o PC em 3D: a câmera sai da cabeça do jogador e se aproxima do monitor de verdade, e a tela do computador
// fica "colada" na tela do monitor 3D (com a mesa e o quarto em volta). Ao levantar, a câmera volta.
// Parado na frente do monitor, o mundo 3D é desenhado só uma vez: o fundo não muda e a GPU fica livre para os jogos.
import * as THREE from 'three';
import { G } from '../core.js';
import { player } from '../player/controller.js';
import { monitorFor } from '../engine/screens.js';

const IN = 0.85, OUT = 0.55;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), C = new THREE.Vector3(), SC = new THREE.Vector3();
const M4 = new THREE.Matrix4();

const st = {
  on: false, mesh: null, el: null, rect: null, t: 0, dir: 0, settled: false, need: 0, done: null,
  fromP: new THREE.Vector3(), fromQ: new THREE.Quaternion(), toP: new THREE.Vector3(), toQ: new THREE.Quaternion(),
  sw: 0, sh: 0,
};

// pose da câmera parada na frente da tela: a tela aparece no meio da janela com o tamanho pedido (rect)
function screenPose() {
  const m = st.mesh, cam = G.camera;
  m.updateWorldMatrix(true, false);
  m.getWorldPosition(C);
  m.getWorldScale(SC);
  N.set(0, 0, 1).transformDirection(m.matrixWorld);
  U.set(0, 1, 0).transformDirection(m.matrixWorld);
  R.set(1, 0, 0).transformDirection(m.matrixWorld);
  st.sw = m.userData.screen.w * SC.x;
  st.sh = m.userData.screen.h * SC.y;
  const vh = window.innerHeight;
  const dist = st.sh * vh / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * st.rect.h);
  st.toP.copy(C).addScaledVector(N, dist);
  M4.lookAt(st.toP, C, U);
  st.toQ.setFromRotationMatrix(M4);
}

function seatPose(q, p) {
  const s = player.seat;
  if (!s || !s.cam) return false;
  p.copy(s.cam);
  M4.lookAt(s.cam, s.target, V.set(0, 1, 0));
  q.setFromRotationMatrix(M4);
  return true;
}

// ---------------------------------------------------------------- homografia: o retângulo da tela -> 4 pontos na janela
const adj = m => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
const mm = (a, b) => { const c = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.push(a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]); return c; };
const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const basis = p => { const m = [p[0], p[2], p[4], p[1], p[3], p[5], 1, 1, 1], v = mv(adj(m), [p[6], p[7], 1]); return mm(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]); };
function cssQuad(w, h, dst) {
  const t = mm(basis(dst), adj(basis([0, 0, w, 0, 0, h, w, h])));
  const k = t[8];
  return `matrix3d(${t[0] / k},${t[3] / k},0,${t[6] / k},${t[1] / k},${t[4] / k},0,${t[7] / k},0,0,1,0,${t[2] / k},${t[5] / k},0,1)`;
}

// coloca a tela do PC exatamente sobre a tela do monitor 3D, do jeito que a câmera vê agora
function glue() {
  const cam = G.camera, vw = window.innerWidth, vh = window.innerHeight, pts = [];
  cam.updateMatrixWorld();
  for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    V.copy(C).addScaledVector(R, sx * st.sw / 2).addScaledVector(U, sy * st.sh / 2).project(cam);
    if (V.z > 1) return false;
    pts.push((V.x + 1) / 2 * vw, (1 - V.y) / 2 * vh);
  }
  st.el.style.transform = cssQuad(st.rect.w, st.rect.h, pts);
  return true;
}
function settle() {
  st.el.style.transform = `translate(${Math.round((window.innerWidth - st.rect.w) / 2)}px, ${Math.round((window.innerHeight - st.rect.h) / 2)}px)`;
}

export const pcFocus = {
  get active() { return st.on; },
  get animating() { return st.on && !st.settled; },

  // começa a aproximação. el = a tela do PC (DOM), rect = o tamanho dela na janela. Devolve false se não dá (sem monitor, celular)
  enter(pcUid, el, rect) {
    const mesh = monitorFor(pcUid);
    if (!mesh) { this.reset(); return false; }
    st.mesh = mesh; st.el = el; st.rect = rect; st.on = true; st.settled = false; st.done = null;
    st.fromP.copy(G.camera.position); st.fromQ.copy(G.camera.quaternion);
    screenPose();
    st.t = 0; st.dir = 1; st.need = 2;
    document.body.classList.add('pc-3d-on');
    glue();
    return true;
  },

  // a janela mudou de tamanho ou o monitor mudou
  relayout(rect) {
    if (!st.on || st.dir < 0) return;
    st.rect = rect;
    screenPose();
    if (st.settled) { G.camera.position.copy(st.toP); G.camera.quaternion.copy(st.toQ); settle(); }
    st.need = 2;
  },

  // levantar: a câmera volta para a cabeça do jogador e só então ele fica de pé
  leave(done) {
    if (!st.on) { if (done) done(); return; }
    st.fromP.copy(G.camera.position); st.fromQ.copy(G.camera.quaternion);
    if (!seatPose(st.toQ, st.toP)) { this.reset(); if (done) done(); return; }
    st.el = null; st.t = 0; st.dir = -1; st.settled = false; st.done = done || null;
    document.body.classList.remove('pc-3d-on');
  },

  reset() {
    st.on = false; st.el = null; st.dir = 0; st.settled = false;
    document.body.classList.remove('pc-3d-on');
  },

  // a cada quadro, depois do jogador: move a câmera e cola a tela
  update(dt) {
    if (!st.on) return;
    const cam = G.camera;
    if (st.settled) { cam.position.copy(st.toP); cam.quaternion.copy(st.toQ); return; }
    st.t = Math.min(1, st.t + dt / (st.dir > 0 ? IN : OUT));
    const k = ease(st.t);
    cam.position.lerpVectors(st.fromP, st.toP, k);
    cam.quaternion.slerpQuaternions(st.fromQ, st.toQ, k);
    if (st.dir > 0 && st.el) {
      // durante a aproximação a tela pode passar por trás da câmera: aí fica escondida
      st.el.style.visibility = glue() ? '' : 'hidden';
      if (st.t >= 1) { st.settled = true; settle(); st.el.style.visibility = ''; st.need = 2; }
    } else if (st.dir < 0 && st.t >= 1) {
      const done = st.done;
      this.reset();
      if (done) done();
    }
  },

  // o mundo atrás do PC precisa ser desenhado neste quadro?
  wantsRender() {
    if (!st.on) return false;
    if (!st.settled) return true;
    if (st.need > 0) { st.need--; return true; }
    return false;
  },
};
