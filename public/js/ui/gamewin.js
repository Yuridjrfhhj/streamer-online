// Janela dos jogos 3D dentro do PC: entrada do jogador, integração com a live e desempenho.
// As peças do PC e o monitor decidem o FPS de verdade: o laço só desenha um quadro quando o PC do jogo "conseguiria".
import { G, S, on, settings } from '../core.js';
import { net } from '../net.js';
import { esc, h } from './ui.js';
import { touch } from '../player/touchstate.js';
import { G3D } from '../games3d/index.js';
import { savedLevel } from '../games3d/golacomenu.js';
import { liveTailHtml, eventBoxHtml } from './live.js';
import { capture, camVisible } from './capture.js';
import { GAME_BY_ID } from '/shared/games.js';
import { pcStats, gamePerf, compact, QUALITY, fpsFor, autoQuality, hitchesFor, loadSecondsFor, setupFor, UPSCALERS, UP_MODES, techFor } from '/shared/logic.js';
import { gmSubpage, gmClick, defaultMenu, gmLoading } from './gamemenu.js';
import { fastSort } from '../engine/fastgl.js';

const GAME_KEYS = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ']);
const NO_INPUT = { keys: new Set(), pressed: new Set(), dx: 0, dy: 0, fire: false, fireEdge: false, aim: false, aimEdge: false, wheel: 0, joyX: 0, joyY: 0 };
const qKey = id => `vds-graficos-${id}`;
const upKey = id => `vds-upscale-${id}`;
const BY = { gpu: 'pela placa de vídeo', vram: 'pela memória de vídeo', cpu: 'pelo processador', cores: 'pelos núcleos do processador', monitor: 'pelo monitor' };

export class GameHost {
  // host: elemento onde o jogo é desenhado. pc: gabinete em uso. opts.display: o monitor (ui/monitor.js)
  constructor(host, gameId, pc, opts = {}) {
    this.host = host;
    this.gameId = gameId;
    this.def = G3D[gameId];
    this.opts = opts;
    this.game = GAME_BY_ID[gameId];
    this.stats = pcStats(pc);
    this.perf = gamePerf(this.stats, this.game);
    this.display = opts.display || { res: [1920, 1080], hz: 60, k: 1, renderMax: 1, ss: 1, cell: 0 };
    this.setup = S.me ? setupFor(S.me.placed, pc) : {};
    let saved = null;
    try { saved = localStorage.getItem(qKey(gameId)); } catch { /* sem armazenamento */ }
    this.qKey = QUALITY[saved] ? saved : autoQuality(this.stats, this.game, this.fpsOpts());
    this.tier = QUALITY[this.qKey];
    this.up = { t: 'off', m: 'q', fg: 0 };
    try { Object.assign(this.up, JSON.parse(localStorage.getItem(upKey(gameId)) || '{}')); } catch { /* sem armazenamento */ }
    // a geração de quadros era só liga e desliga: quem tinha ligado fica em ×2
    this.up.fg = this.up.fg === true ? 2 : +this.up.fg || 0;
    this.hitch = null;
    this.touchOn = touch.on;
    this.running = false;
    this.paused = true;
    this.active = false;
    this.softLock = false;
    this.lockOk = false;
    this.dead = false;
    this.minimized = false;
    this.focused = true;
    this.first = true;
    this.input = { keys: new Set(), pressed: new Set(), dx: 0, dy: 0, fire: false, fireEdge: false, aim: false, aimEdge: false, wheel: 0, joyX: 0, joyY: 0 };
    this.ev = {};
    this.simEvent = t => { this.ev[t] = (this.ev[t] || 0) + 1; };
    this.evT = 0;
    this.snapT = 0;
    this.lastInput = 0;
    this.last = performance.now();
    this.acc = 0;
    this.fpsN = 0;
    this.rafN = 0;
    this.slowT = 0;
    this.frameN = 0;
    this.protect = 1;
    this.hitchT = 0;
    this.loadK = 0;
    this.refreshFps();

    host.innerHTML = '';
    this.el = h(`<div class="gw ${this.display.cell ? 'lowres' : ''}" data-g="${gameId}">
      <canvas class="gw-3d"></canvas>
      <canvas class="gw-hud"></canvas>
      <div class="gw-live hidden" id="gwLive"></div>
      <div class="gw-event" id="gwEvent"></div>
      <div class="gw-over" id="gwOver"></div>
    </div>`);
    this.el.style.setProperty('--gc', this.def.color);
    this.el.style.setProperty('--gs', this.def.shadow);
    host.appendChild(this.el);
    this.c3d = this.el.querySelector('.gw-3d');
    this.chud = this.el.querySelector('.gw-hud');
    this.ctx = this.chud.getContext('2d');
    this.over = this.el.querySelector('#gwOver');
    this.over.className = 'gw-over';
    // o tempo de abrir depende do disco: HD demora, NVMe é quase na hora
    const secs = loadSecondsFor(this.stats);
    const disk = ['', 'HD', 'SSD', 'SSD NVMe', 'SSD Gen5'][this.stats.stoSpeed] || 'disco';
    this.over.className = 'gw-over gm-on';
    this.over.innerHTML = gmLoading(this, secs, disk);
    setTimeout(() => this.boot(), secs * 1000);
  }

  fpsOpts() {
    const up = this.up && this.up.t !== 'off' ? this.up.t : null;
    return { res: this.display.res, hz: this.display.hz, q: this.qKey, live: !!(S.me && S.me.liveOn), capture: this.setup.capture || 0, up, upMode: this.up ? this.up.m : 'q', fg: this.up ? +this.up.fg || 0 : 0 };
  }

  refreshFps() {
    const o = this.fpsOpts();
    this.fpsInfo = fpsFor(this.stats, this.game, o);
    // engasgos: pouca memória, memória de vídeo cheia, HD lento
    this.hitch = hitchesFor(this.stats, this.game, o);
  }

  boot() {
    if (this.dead) return;
    try {
      this.sim = new this.def.Sim({ name: S.me ? S.me.name : 'Você', onEvent: this.simEvent, level: savedLevel() });
      this.makeView();
    } catch (e) {
      console.error('[jogo 3D]', e);
      this.over.innerHTML = `<div class="gw-title">${this.def.title}</div><div class="gw-sub">Não consegui abrir o 3D neste navegador. Confira se a aceleração de hardware está ligada.</div>`;
      return;
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.host);
    this.bind();
    this.showMenu(true);
    G.fvRunning = this;
    document.body.classList.add('gaming');
    this.running = true;
    this.raf = requestAnimationFrame(t => this.loop(t));
    if (touch.on) this.mountTouch();
    this.offLive = on('live:update', () => this.renderLive());
    this.renderLive();
    this.renderEvent();
    if (this.pendingOnline && this.def.begin) { const m = this.pendingOnline; this.pendingOnline = null; this.def.begin(this, m); }
  }

  makeView() {
    this.view = new this.def.View(this.c3d, this.tier, this.sim.layout);
    this.view.warm();
    const r = this.view.renderer;
    if (r) {
      fastSort(r);
      // a sombra é refeita em ritmo próprio: quem anda não precisa de sombra nova a cada quadro
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = true;
      this.shadowAt = 0;
    }
    this.resize();
  }

  // upscaling: a placa desenha menos pixels e a imagem é ampliada; a geração de quadros só muda o FPS
  setUpscale(patch) {
    Object.assign(this.up, patch);
    try { localStorage.setItem(upKey(this.gameId), JSON.stringify(this.up)); } catch { /* sem armazenamento */ }
    this.refreshFps();
    this.resize();
  }

  // trocar os gráficos recria o 3D: sombras e antisserrilhado são decididos na criação
  setQuality(k) {
    if (!QUALITY[k] || k === this.qKey) return;
    this.qKey = k;
    this.tier = QUALITY[k];
    this.protect = 1;
    try { localStorage.setItem(qKey(this.gameId), k); } catch { /* sem armazenamento */ }
    this.refreshFps();
    const old = this.c3d;
    if (this.view) this.view.dispose();
    this.c3d = h('<canvas class="gw-3d"></canvas>');
    old.replaceWith(this.c3d);
    this.makeView();
  }

  resize() {
    // com o jogador longe do PC, a janela fica fora da tela: guarda o tamanho para a volta
    if (!this.view || !this.host.isConnected) return;
    const w = Math.max(320, this.host.clientWidth), hh = Math.max(180, this.host.clientHeight);
    const d = this.display;
    const real = Math.min(window.devicePixelRatio || 1, 2) * (d.k || 1);
    // pixels desenhados por pixel da janela: o monitor limita, e os gráficos e a proteção reduzem
    // a geração do upscaling é a mais nova que a placa e o jogo têm em comum: as novas ampliam com mais nitidez
    const ver = this.up && this.up.t !== 'off' && UPSCALERS[this.up.t] ? techFor(this.stats, this.game)[this.up.t] : 0;
    const T = ver ? UPSCALERS[this.up.t].v[ver] : null;
    const upScale = T ? Math.min(1, (UP_MODES[this.up.m] || UP_MODES.q).scale + T.extra) : 1;
    const ratio = Math.min(d.renderMax, this.tier.scale * Math.min(real * (d.ss || 1), 1.6)) * this.protect * upScale;
    this.view.size(w, hh, Math.max(0.25, ratio));
    const hudR = Math.min(real, Math.max(d.renderMax, 0.85));
    this.chud.width = Math.round(w * hudR);
    this.chud.height = Math.round(hh * hudR);
    this.hudDpr = hudR;
    this.cssW = w; this.cssH = hh;
  }

  // ------------------------------------------------------------ telas
  // linha de gráficos do menu: dá para trocar e já ver quantos FPS o PC tira em cada opção
  specsHtml(readonly = false) {
    const f = this.fpsInfo;
    const d = this.display;
    const col = v => (v >= 55 ? '#9ccc65' : v >= 30 ? '#ffee58' : v >= 20 ? '#ffab40' : '#ff5252');
    const chips = Object.values(QUALITY).map(q => {
      const est = Math.round(fpsFor(this.stats, this.game, { ...this.fpsOpts(), q: q.key }).fps);
      return `<button class="gw-q ${q.key === this.qKey ? 'on' : ''}" ${readonly ? 'disabled' : ''} data-gw="q:${q.key}">${q.name}<small style="color:${col(est)}">${est} FPS</small></button>`;
    }).join('');
    const why = f.by === 'monitor' ? `limitado pelos ${d.hz} Hz do monitor` : `limitado ${BY[f.by]}`;
    const ram = this.hitch ? ` • ${this.hitch.why.join(' e ')}: o jogo vai engasgar` : '';
    return `<div class="gw-specs"><div class="gw-qs">${chips}</div>
      <div class="gw-spec-l">Monitor ${d.res[0]}×${d.res[1]} • ${d.hz} Hz • ${why}${ram}${S.me && S.me.liveOn && !this.setup.capture ? ' • a live pesa no processador' : ''}</div></div>`;
  }

  showMenu(first) {
    this.paused = true;
    if (!this.sim || !this.sim.online) { if (this.sim && this.sim.silence) this.sim.silence(); }
    this.over.className = 'gw-over gm-on';
    // Gráficos e Controles são iguais em todos os jogos, cada um com o seu visual
    if (this.gmPage) { this.over.innerHTML = gmSubpage(this); return; }
    if (this.def.menu) { this.def.menu(this, first); return; }
    defaultMenu(this, first);
  }

  hideOver() { this.gmPage = null; this.over.className = 'gw-over hidden'; this.paused = false; this.first = false; this.tiroReady = true; }

  bind() {
    this.over.addEventListener('pointermove', e => {
      if (this.gameId !== 'ultimasaida') return;
      const b = this.over.getBoundingClientRect();
      this.over.style.setProperty('--mx', `${((e.clientX - b.left) / b.width * 100).toFixed(1)}%`);
      this.over.style.setProperty('--my', `${((e.clientY - b.top) / b.height * 100).toFixed(1)}%`);
    });
    this.over.addEventListener('click', e => {
      const b = e.target.closest('[data-gw]');
      if (!b) return;
      const k = b.dataset.gw;
      if (k.startsWith('q:')) { this.setQuality(k.slice(2)); this.showMenu(this.first); return; }
      if (gmClick(this, k)) return;
      if (this.menuClick && this.menuClick(k, b)) return;
      if (k === 'quit') { if (this.opts.onQuit) this.opts.onQuit(); return; }
      if (k === 'min') { if (this.opts.onMinimize) this.opts.onMinimize(); return; }
      if (k === 'restart') this.sim.resetMatch(false);
      this.resume();
    });
    // o clique só conta dentro da janela do jogo: fora dela, é o resto do PC
    this.onDown = e => {
      if (!this.active || this.minimized) return;
      if (e.button === 0) { this.input.fire = true; this.input.fireEdge = true; }
      if (e.button === 2) { this.input.aim = true; this.input.aimEdge = true; }
      this.lastInput = performance.now();
    };
    this.onUp = e => {
      if (e.button === 0) this.input.fire = false;
      if (e.button === 2) this.input.aim = false;
    };
    this.onMove = e => {
      if (!this.active || this.minimized || !this.focused) return;
      if (!this.def.look) return;
      this.input.mx = (this.input.mx || 0) + e.movementX;
      this.input.my = (this.input.my || 0) + e.movementY;
      this.lastInput = performance.now();
    };
    this.onWheel = e => { if (this.active && this.focused && Math.abs(e.deltaY) > 4) this.input.wheel = 1; };
    this.onKey = e => {
      if (this.minimized || this.dead || !this.focused) return;
      const t = e.target;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.code === 'Escape') {
        // com o mouse preso, o navegador usa o Esc para soltar: quem pausa é o pointerlockchange
        if ((this.softLock || !this.def.look) && this.active) { e.preventDefault(); e.stopPropagation(); this.pause(); }
        return;
      }
      if (!this.active) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.input.pressed.add(e.code);
      this.input.keys.add(e.code);
      this.lastInput = performance.now();
      if (!e.repeat && S.me && S.me.liveOn) {
        if (e.code === 'KeyZ') net.call('liveAction', { k: 'chat' }).then(r => r && r.msg && this.flash(r.msg)).catch(err => this.flash(err.message));
        if (e.code === 'KeyX') net.call('liveAction', { k: 'joke' }).then(r => r && r.msg && this.flash(r.msg)).catch(err => this.flash(err.message));
      }
    };
    this.onKeyUp = e => this.input.keys.delete(e.code);
    this.onBlur = () => { this.input.keys.clear(); this.input.fire = false; this.input.aim = false; };
    this.onLock = () => {
      const locked = document.pointerLockElement === this.c3d;
      if (locked) { this.lockOk = true; this.softLock = false; this.active = true; this.hideOver(); return; }
      if (this.active && !this.softLock && this.def.look) { this.active = false; this.input.keys.clear(); this.input.fire = false; if (!this.dead && !this.minimized) this.showMenu(false); }
    };
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    this.el.addEventListener('mousedown', this.onDown);
    document.addEventListener('mouseup', this.onUp);
    document.addEventListener('mousemove', this.onMove);
    this.el.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onLock);
  }

  resume() {
    // jogo sem mira de mouse não prende o cursor: dá para clicar nas outras janelas
    if (touch.on || !this.def.look) { this.active = true; this.hideOver(); return; }
    let p;
    try { p = this.c3d.requestPointerLock(); } catch { p = null; }
    const soft = () => { this.softLock = true; this.active = true; this.hideOver(); };
    if (p && p.catch) {
      p.catch(err => {
        // logo depois do Esc o Chrome recusa por um instante: avisa e deixa clicar de novo
        if (this.lockOk && err && /exit|recently|before/i.test(err.message || '')) { this.flash('Espere um instante e clique em Continuar de novo.'); return; }
        soft();
      });
    } else if (!p) {
      setTimeout(() => { if (document.pointerLockElement !== this.c3d && !this.active) soft(); }, 300);
    }
  }

  pause() {
    this.active = false;
    this.input.keys.clear();
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement === this.c3d) document.exitPointerLock();
    this.showMenu(false);
  }

  setMinimized(v) {
    const was = this.minimized;
    this.minimized = v;
    if (v && this.active && !(this.sim && this.sim.online)) this.pause();
    if (v && this.sim && this.sim.silence) this.sim.silence();
    if (v && document.pointerLockElement === this.c3d) document.exitPointerLock();
    // voltou com o mouse solto: mostra o menu para continuar jogando
    if (!v && was && this.running && !this.active && this.over.classList.contains('hidden')) this.showMenu(false);
    if (!v) this.resize();
  }

  // a janela do jogo perdeu ou ganhou o foco do PC
  setFocus(v) {
    if (this.focused === v) return;
    this.focused = v;
    if (v) return;
    this.input.keys.clear();
    this.input.fire = false;
    this.input.aim = false;
    if (!this.sim) return;
    if (this.sim.silence) this.sim.silence();
    // contra o bot, sair da janela pausa; no X1 online a partida continua
    if (this.active && !this.sim.online) this.pause();
  }

  flash(text) {
    const old = this.el.querySelector('.gw-flash');
    if (old) old.remove();
    const f = h(`<div class="gw-flash">${esc(text)}</div>`);
    this.el.appendChild(f);
    setTimeout(() => f.remove(), 2200);
  }

  // ------------------------------------------------------------ live
  isLive() { return !!(S.me && S.me.liveOn && S.live && S.live.game === this.gameId); }

  renderLive() {
    const box = this.el.querySelector('#gwLive');
    if (!box) return;
    const live = this.isLive();
    box.classList.toggle('hidden', !live);
    if (!live) return;
    const L = S.live;
    box.innerHTML = `<div class="gwl-top"><span class="chip live">● AO VIVO</span><b>${compact(L.v)} 👁</b><div class="hype"><i style="width:${Math.min(100, L.hype * 50)}%"></i></div></div>
      ${L.ch ? `<div class="gwl-ch">🎯 ${esc(L.ch.text)} <b>${L.ch.got}/${L.ch.need}</b> • ${L.ch.left}s</div>` : ''}
      <div class="gwl-chat">${liveTailHtml(6)}</div>
      <div class="gwl-keys"><span class="kbd">Z</span> conversar <span class="kbd">X</span> piada</div>`;
  }

  renderEvent() {
    const b = this.el.querySelector('#gwEvent');
    if (b) b.innerHTML = eventBoxHtml();
  }

  // ------------------------------------------------------------ toque (celular)
  mountTouch() {
    const d = this.def;
    const t = h(`<div class="gw-touch">
      <div class="gw-tz"></div>
      <div class="gw-tb">
        <button data-k="fire" class="gwb big"><small>${d.fireLabel}</small></button>
        ${d.touch.map(([k, label]) => `<button data-k="${k}" class="gwb">${label}</button>`).join('')}
      </div>
      <button data-k="pause" class="gwb gwp">⏸</button>
      <div class="t-joy hidden"><div class="t-knob"></div></div>
    </div>`);
    this.el.appendChild(t);
    const zone = t.querySelector('.gw-tz'), joy = t.querySelector('.t-joy'), knob = t.querySelector('.t-knob');
    let joyId = null, joyO = null, lookId = null, last = null;
    zone.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch { /* ok */ }
      this.lastInput = performance.now();
      const r = this.el.getBoundingClientRect();
      if (e.clientX - r.left < r.width * 0.42 && joyId === null) {
        joyId = e.pointerId; joyO = { x: e.clientX, y: e.clientY };
        joy.style.left = (e.clientX - r.left) + 'px'; joy.style.top = (e.clientY - r.top) + 'px';
        joy.classList.remove('hidden');
      } else if (lookId === null && d.look) { lookId = e.pointerId; last = { x: e.clientX, y: e.clientY }; }
    }, { passive: false });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId === joyId) {
        let dx = e.clientX - joyO.x, dy = e.clientY - joyO.y;
        const dd = Math.hypot(dx, dy), R = 56;
        if (dd > R) { dx = dx / dd * R; dy = dy / dd * R; }
        this.input.joyX = dx / R; this.input.joyY = dy / R;
        this.input.sprint = dd > R * 1.3 && dy < 0;
        knob.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === lookId) {
        this.input.mx = (this.input.mx || 0) + (e.clientX - last.x) * 2.2;
        this.input.my = (this.input.my || 0) + (e.clientY - last.y) * 2.2;
        last = { x: e.clientX, y: e.clientY };
      }
      this.lastInput = performance.now();
    }, { passive: false });
    const end = e => {
      if (e.pointerId === joyId) { joyId = null; this.input.joyX = this.input.joyY = 0; this.input.sprint = false; joy.classList.add('hidden'); knob.style.transform = ''; }
      if (e.pointerId === lookId) lookId = null;
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    t.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      e.preventDefault();
      this.lastInput = performance.now();
      switch (b.dataset.k) {
        case 'fire': this.input.fire = true; this.input.fireEdge = true; b.classList.add('on'); break;
        case 'aim': this.input.aim = !this.input.aim; b.classList.toggle('on', this.input.aim); break;
        case 'jump': this.input.jump = true; break;
        case 'reload': this.input.reload = true; break;
        case 'swap': this.input.swap = true; break;
        case 'pause': this.pause(); break;
      }
    });
    const rel = e => { const b = e.target.closest && e.target.closest('[data-k="fire"]'); if (b) { this.input.fire = false; b.classList.remove('on'); } };
    t.addEventListener('pointerup', rel);
    t.addEventListener('pointercancel', rel);
  }

  // ------------------------------------------------------------ laço
  loop(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(t => this.loop(t));
    const real = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.rafN++;
    const online = !!(this.sim && this.sim.online);
    if (this.minimized && !online) return;
    // pausado: redesenha pouco, para não gastar GPU à toa (no menu principal a cena roda, com a câmera passeando)
    const showcase = this.paused && !online && this.first;
    if (this.paused && !online && !showcase && now - (this.pausedAt || 0) < 200) return;
    this.pausedAt = now;
    this.acc += real;
    // engasgo por falta de memória: o quadro simplesmente não sai
    if (this.hitchT > 0) { this.hitchT -= real; return; }
    if (this.hitch && !this.paused && Math.random() < real / this.hitch.every) { this.hitchT = this.hitch.ms * (0.6 + Math.random() * 0.7) / 1000; return; }
    // FPS do momento: o que o PC consegue, oscilando um pouco e caindo nas horas pesadas
    const t = now / 1000;
    const heavy = this.sim && this.sim.heavy ? this.sim.heavy() : (this.input.fire ? 0.35 : 0);
    this.loadK += (heavy - this.loadK) * Math.min(1, real * 3);
    const wobble = 1 + 0.05 * Math.sin(t * 0.7) + 0.035 * Math.sin(t * 2.3 + 1);
    this.fpsNow = Math.max(4, this.fpsInfo.fps * wobble * (1 - 0.28 * this.loadK));
    // o que aparece é o menor entre o que o PC do jogo tira e o limite de FPS escolhido nas opções
    this.capNow = settings.fpsMax > 0 ? settings.fpsMax : Infinity;
    // com o menu aberto, 30 quadros bastam para a cena passando no fundo
    const minF = 1 / Math.min(this.fpsNow, this.capNow, this.paused && !online ? 30 : Infinity);
    if (this.acc + 0.0005 < minF) return;
    const dt = Math.min(0.2, this.acc);
    this.acc = this.acc >= minF * 3 ? 0 : this.acc % minF;
    this.step(dt, now);
  }

  step(dt, now) {
    const I = this.input;
    const sens = 0.0021 * settings.sens * (1 - (this.sim.adsT || 0) * 0.42);
    I.dx = (I.mx || 0) * sens;
    I.dy = (I.my || 0) * sens * (settings.invertY ? -1 : 1);
    I.mx = 0; I.my = 0;
    const online = !!this.sim.online;
    const playing = this.active && !this.paused && this.focused;
    if (playing || online) {
      // PC fraco desenha pouco, mas o tempo do jogo não pode ficar em câmera lenta: divide o passo
      const src = playing ? I : NO_INPUT;
      let left = dt;
      while (left > 1e-4) {
        const d = Math.min(1 / 45, left);
        this.sim.update(d, src);
        left -= d;
        I.pressed.clear();
        I.fireEdge = false; I.aimEdge = false; I.jump = false; I.reload = false; I.swap = false; I.wheel = 0;
        I.dx = 0; I.dy = 0;
      }
    }
    I.pressed.clear();
    I.fireEdge = false;
    I.aimEdge = false;
    I.wheel = 0;
    I.jump = false; I.reload = false; I.swap = false;

    // contador de FPS e proteção para PCs reais fracos
    this.fpsN++;
    if (!this.fpsAt) this.fpsAt = now;
    const realElapsed = now - this.fpsAt;
    if (realElapsed >= 500) {
      const secs = realElapsed / 1000;
      const fps = this.fpsN / secs, display = this.rafN / secs;
      this.fps = fps;
      this.fpsN = 0;
      this.rafN = 0;
      this.fpsAt = now;
      this.refreshFps();
      // acima do que a tela real mostra, o contador informa o que o PC do jogo tira; abaixo, o que está saindo mesmo
      const screenMax = Math.min(display, this.capNow);
      const limited = this.fpsNow >= screenMax * 0.95 && fps >= screenMax * 0.8;
      const shown = Math.round(limited ? Math.min(this.display.hz, this.fpsNow) : fps);
      this.fpsShown = shown;
      this.sim.q = `${shown} FPS • ${this.tier.name}`;
      this.sim.qc = shown < 20 ? '#ff5252' : shown < 30 ? '#ffab40' : '#c8ccd4';
      const wanted = Math.min(this.fpsNow, screenMax);
      if (!this.paused && fps < wanted * 0.62) {
        this.slowT += 0.5;
        if (this.slowT >= 3 && this.protect > 0.45) {
          this.slowT = 0;
          this.protect = Math.max(0.45, this.protect * 0.85);
          this.resize();
        }
      } else this.slowT = 0;
    }

    // minimizado (ou com o jogador longe do PC) a partida online continua, mas não precisa desenhar
    if (!this.minimized) {
      if (this.sim.menuTick && !online) this.sim.menuTick(dt);
      const s = this.sim.snap();
      this.view.apply(s, dt);
      this.showcaseCam(now);
      if (now - this.shadowAt >= 66 && this.view.renderer) { this.shadowAt = now; this.view.renderer.shadowMap.needsUpdate = true; }
      this.view.render();
      // o HUD é desenhado à parte em 2D: com FPS alto, um quadro sim, um não já fica liso
      this.hudSkip = !this.hudSkip && Math.min(this.fpsNow, this.capNow) >= 45;
      if (!this.hudSkip) {
        const x = this.ctx;
        x.setTransform(this.hudDpr, 0, 0, this.hudDpr, 0, 0);
        x.clearRect(0, 0, this.cssW, this.cssH);
        // na tela de menu o placar do jogo não aparece por trás
        if (!(this.paused && this.first && !online)) this.def.hud(x, this.cssW, this.cssH, s, this.sim.layout);
      }
    }

    this.frameN++;
    // live: eventos da gameplay e o que os amigos veem
    if (this.isLive()) {
      const isPlaying = playing && now - this.lastInput < 8000;
      if (now - this.evT >= 1000) {
        this.evT = now;
        const ev = this.ev;
        this.ev = {};
        net.call('liveGame', { ev, a: isPlaying ? 1 : 0 }).catch(() => {});
      }
      // com o jogo atrás de outra janela, a captura mostra a área de trabalho
      const front = capture.foreground && capture.foreground.gameId === this.gameId;
      if (front && capture.scene === 'tela' && now - this.snapT >= 160) {
        this.snapT = now;
        const n = this.sim.snap(true);
        n.cm = camVisible() ? 1 : 0;
        net.send({ t: 'gs', s: JSON.stringify(n), a: isPlaying ? 1 : 0 });
      }
    } else this.ev = {};
  }

  // câmera passeando pelo cenário enquanto o menu principal está aberto
  showcaseCam(now) {
    const c = this.def.menuCam;
    if (!c || !this.paused || !this.first || this.sim.online || !this.view.camera) return;
    const a = now / 1000 * (c.sp || 0.07);
    const cam = this.view.camera;
    cam.position.set(c.c[0] + Math.sin(a) * c.r, c.c[1] + c.h, c.c[2] + Math.cos(a) * c.r);
    cam.lookAt(c.c[0], c.c[1], c.c[2]);
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    if (this.ro) this.ro.disconnect();
    if (this.offLive) this.offLive();
    if (this.offX1) this.offX1();
    if (this.lobbyT) clearInterval(this.lobbyT);
    if (this.def.close) this.def.close(this);
    if (this.sim && this.sim.silence) this.sim.silence();
    if (G.fvRunning === this) G.fvRunning = null;
    document.body.classList.remove('gaming');
    if (document.pointerLockElement === this.c3d) document.exitPointerLock();
    if (this.onDown) {
      this.el.removeEventListener('mousedown', this.onDown);
      document.removeEventListener('mouseup', this.onUp);
      document.removeEventListener('mousemove', this.onMove);
      window.removeEventListener('keydown', this.onKey, true);
      window.removeEventListener('keyup', this.onKeyUp, true);
      window.removeEventListener('blur', this.onBlur);
      document.removeEventListener('pointerlockchange', this.onLock);
    }
    if (this.view) this.view.dispose();
    this.el.remove();
  }
}
