// O que os jogos de sala têm em comum no navegador: começar e terminar a partida, receber o estado e mandar a posição.
import { net } from '../net.js';

export class SalaBase {
  constructor({ name = 'Você', onEvent = () => {}, muted = false } = {}) {
    this.name = name;
    this.onEvent = onEvent;
    this.muted = muted;
    this.online = false;
    this.layout = null;
    this.q = '';
    this.qc = '';
    this.w = null;       // último estado que veio do servidor
    this.y = null;       // parte só deste jogador
    this.sendT = 0;
    this.outbox = [];
    this.menuT = 0;
  }

  begin(m) {
    this.online = true;
    this.w = null;
    this.y = null;
    this.outbox = [];
    this.init = m.init || {};
    this.kind = m.kind;
    this.onBegin(m);
  }

  end() {
    this.online = false;
    this.w = null;
    this.y = null;
    this.silence();
    this.onEnd();
  }

  onBegin() {}
  onEnd() {}
  onSnap() {}
  silence() {}
  heavy() { return 0; }
  menuTick(dt) { this.menuT += dt; }

  applySnap(m) {
    this.w = m.s;
    this.y = m.y;
    this.snapAt = performance.now();
    this.onSnap(m.s, m.y);
  }

  act(a) { this.outbox.push(a); }

  // manda a posição 15 vezes por segundo, e na hora se tiver alguma ação
  send(dt, state) {
    this.sendT -= dt;
    if (this.sendT > 0 && !this.outbox.length) return;
    const msg = { t: 'sl', p: state };
    if (this.sendT <= 0) this.sendT = 1 / 15;
    if (this.outbox.length) { msg.a = this.outbox; this.outbox = []; }
    net.send(msg);
  }
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const r2 = v => Math.round(v * 100) / 100;
export const lerpAng = (a, b, k) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};
