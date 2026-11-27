// Painel do administrador — Vida de Streamer Online.
// Tudo passa pela API /api/admin/* (protegida pela senha do painel).
import { ROADS, BUILDINGS, PARKS, PLOTS, plotToWorld } from '/shared/city.js';

// ---------------------------------------------------------------- utilidades
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = v => BRL.format(Math.round((Number(v) || 0) * 100) / 100);
const num = v => Number(v || 0).toLocaleString('pt-BR');
const dt = t => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const hms = t => new Date(t).toLocaleTimeString('pt-BR');
const bytes = n => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
function ago(t) {
  if (!t) return '—';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'agora há pouco';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} dia(s)`;
}
function dur(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m} min`;
  const hh = Math.floor(m / 60);
  if (hh < 48) return `${hh} h ${m % 60} min`;
  return `${Math.floor(hh / 24)} dias ${hh % 24} h`;
}
const stat = (l, v, s = '') => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

const S = { token: null, pass: null, name: '', section: 'overview', nav: 0, timers: [], gtimer: null, lists: null, bootId: null, expectRestart: false, supervised: true };
try { S.token = sessionStorage.getItem('vds_admin'); } catch { /* sem storage */ }
const saveToken = t => { try { if (t) sessionStorage.setItem('vds_admin', t); else sessionStorage.removeItem('vds_admin'); } catch { /* ok */ } };

function toast(msg, kind = 'info', ms = 3600) {
  const el = h(`<div class="toast ${kind}">${esc(msg)}</div>`);
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 500);
}

function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

// ---------------------------------------------------------------- API
let downP = null;
function serverDown(title = '📡 Sem conexão com o servidor', msg = 'Tentando reconectar... (confira se a janela do servidor está aberta)') {
  if (downP) return downP;
  const ov = h(`<div class="waiting"><div class="spinner"></div><h2>${title}</h2><div class="muted">${msg}</div></div>`);
  document.body.appendChild(ov);
  downP = new Promise(resolve => {
    const t = setInterval(async () => {
      try {
        const r = await fetch('/api/info', { cache: 'no-store' });
        if (!r.ok) return;
        const i = await r.json();
        if (S.expectRestart && i.boot === S.bootId) return; // ainda é o processo antigo
        clearInterval(t);
        S.bootId = i.boot;
        S.expectRestart = false;
        ov.remove();
        downP = null;
        resolve(true);
      } catch { /* ainda fora do ar */ }
    }, 1500);
  });
  return downP;
}

async function doLogin(pass) {
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha: pass }) });
    const j = await r.json();
    if (!j.ok) return j.e || 'Não foi possível entrar.';
    S.token = j.token;
    S.pass = pass;
    S.name = j.name;
    saveToken(j.token);
    return true;
  } catch { return 'Sem conexão com o servidor.'; }
}

// entra de novo sozinho (ex.: depois que o servidor reiniciou); várias chamadas juntas usam o mesmo login
let reloginP = null;
function relogin() {
  if (!S.pass) return Promise.resolve(false);
  reloginP ||= doLogin(S.pass).then(r => { setTimeout(() => { reloginP = null; }, 3000); return r === true; });
  return reloginP;
}

async function api(fn, a = {}, opt = {}) {
  let r;
  try {
    r = await fetch('/api/admin/run', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify({ fn, a }) });
  } catch {
    if (opt.noWait || opt.waited) throw new Error('Sem conexão com o servidor.');
    await serverDown();
    return api(fn, a, { ...opt, waited: true });
  }
  let j;
  try { j = await r.json(); } catch { throw new Error('Resposta inválida do servidor.'); }
  if (j.relogin) {
    if (!opt.relogged && (await relogin())) return api(fn, a, { ...opt, relogged: true });
    if ($('.shell')) showLogin('Sua sessão do painel expirou. Entre de novo.');
    throw new Error('Sessão expirada.');
  }
  if (!j.ok) throw new Error(j.e || 'Erro.');
  return j.r;
}

// executa uma ação mostrando o resultado; devolve undefined se deu erro
async function run(fn, a, okMsg) {
  try {
    const r = await api(fn, a);
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'good');
    return r === undefined || r === null ? true : r;
  } catch (e) {
    if (e.message !== 'Sessão expirada.') toast(e.message, 'bad', 5000);
    return undefined;
  }
}

function every(ms, fn) {
  let busy = false;
  const t = setInterval(async () => {
    if (busy || document.hidden || downP) return;
    busy = true;
    try { await fn(); } catch { /* tenta de novo depois */ }
    busy = false;
  }, ms);
  S.timers.push(t);
}
function stopTimers() { S.timers.forEach(clearInterval); S.timers = []; }

// cliques em [data-a] dentro de um elemento
function on(root, handlers) {
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-a]');
    if (!t || !root.contains(t) || t.disabled) return;
    const fn = handlers[t.dataset.a];
    if (!fn) return;
    e.preventDefault();
    fn(t.dataset, t, e);
  });
}

// ---------------------------------------------------------------- janelas (modais)
const isTop = el => { const all = $$('.overlay'); return all[all.length - 1] === el; };

function modal({ title, body, wide, buttons = [] }) {
  return new Promise(resolve => {
    const el = h(`<div class="overlay"><div class="modal ${wide ? 'wide' : ''}"><div class="modal-h"><h2>${title}</h2><button class="x" title="Fechar">×</button></div><div class="modal-b"></div>${buttons.length ? '<div class="modal-f"></div>' : ''}</div></div>`);
    const b = $('.modal-b', el);
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
    const onKey = e => {
      if (!isTop(el)) return;
      if (e.key === 'Escape') close(null);
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { const p = $('.modal-f .btn.primary, .modal-f .btn.danger', el); if (p) { e.preventDefault(); p.click(); } }
    };
    const close = v => { el.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    document.addEventListener('keydown', onKey);
    el.addEventListener('mousedown', e => { if (e.target === el) close(null); });
    $('.x', el).onclick = () => close(null);
    const f = $('.modal-f', el);
    for (const bt of buttons) {
      const x = h(`<button class="btn ${bt.cls || ''}">${bt.label}</button>`);
      x.onclick = async () => {
        if (!bt.click) { close(bt.value ?? null); return; }
        const v = await bt.click(b);
        if (v === false) return;
        close(v === undefined ? true : v);
      };
      f.appendChild(x);
    }
    document.body.appendChild(el);
    const first = $('input:not([type=checkbox]), select, textarea', b);
    if (first) setTimeout(() => first.focus(), 40);
  });
}

async function confirmBox(text, opt = {}) {
  const body = `<p style="margin-top:0">${text}</p>${opt.typed ? `<label class="f">Para confirmar, digite <b>${esc(opt.typed)}</b></label><input class="input" id="typed" autocomplete="off">` : ''}`;
  const r = await modal({
    title: opt.title || 'Confirmar', body,
    buttons: [
      { label: 'Cancelar', value: false },
      { label: opt.ok || 'Confirmar', cls: opt.danger ? 'danger' : 'primary', click: b => { if (opt.typed && $('#typed', b).value.trim() !== opt.typed) { toast(`Digite exatamente: ${opt.typed}`, 'bad'); return false; } return true; } },
    ],
  });
  return r === true;
}

// formulário simples: campos -> objeto com os valores (ou null se cancelar)
function form(title, fields, okLabel = 'Salvar', opt = {}) {
  const body = h('<div></div>');
  if (opt.note) body.appendChild(h(`<p class="muted" style="margin-top:0">${opt.note}</p>`));
  for (const f of fields) {
    let inp;
    if (f.type === 'select') inp = `<select class="input" data-k="${f.key}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(f.value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') inp = `<textarea class="input" data-k="${f.key}" maxlength="${f.max || 300}" placeholder="${esc(f.placeholder || '')}">${esc(f.value ?? '')}</textarea>`;
    else if (f.type === 'check') inp = `<label class="check"><input type="checkbox" data-k="${f.key}" ${f.value ? 'checked' : ''}> ${esc(f.label)}</label>`;
    else inp = `<input class="input" data-k="${f.key}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} step="any" placeholder="${esc(f.placeholder || '')}" autocomplete="off">`;
    body.appendChild(h(`<div style="margin-bottom:6px">${f.type === 'check' ? '' : `<label class="f">${esc(f.label)}</label>`}${inp}${f.help ? `<div class="small muted" style="margin-top:4px">${f.help}</div>` : ''}</div>`));
  }
  return modal({
    title, body,
    buttons: [{ label: 'Cancelar', value: null }, {
      label: okLabel, cls: opt.danger ? 'danger' : 'primary',
      click: b => { const o = {}; for (const el of $$('[data-k]', b)) o[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; return o; },
    }],
  });
}

// ---------------------------------------------------------------- login e estrutura
function showLogin(msg) {
  stopTimers();
  clearInterval(S.gtimer);
  S.nav++;
  $$('.overlay').forEach(o => o.remove());
  $('#app').innerHTML = `<div class="login"><div class="login-card"><div class="logo">🛡️</div><h1>Painel do <b>Administrador</b></h1><p>Vida de Streamer Online</p>
    <label class="f">Senha do painel</label><input class="input" id="lp" type="password" autocomplete="current-password">
    <div class="login-err" id="le">${esc(msg || '')}</div><button class="btn primary block" id="lb">Entrar</button>
    <div class="small muted" style="margin-top:14px;text-align:center">A senha aparece na janela preta do servidor e fica guardada no arquivo <b>config.json</b> (campo "senhaAdmin").</div></div></div>`;
  const go2 = async () => {
    const p = $('#lp').value;
    if (!p) { $('#le').textContent = 'Digite a senha.'; return; }
    $('#lb').disabled = true;
    $('#le').textContent = 'Entrando...';
    const r = await doLogin(p);
    $('#lb').disabled = false;
    if (r !== true) { $('#le').textContent = r; $('#lp').select(); } else start();
  };
  $('#lb').onclick = go2;
  $('#lp').onkeydown = e => { if (e.key === 'Enter') go2(); };
  setTimeout(() => $('#lp').focus(), 60);
}

const SECTIONS = [
  ['overview', '📊', 'Visão geral'], ['players', '👥', 'Jogadores'], ['plots', '🌐', 'Servidores e casas'], ['cars', '🚗', 'Veículos'],
  ['lives', '🔴', 'Lives'], ['tourney', '🏆', 'Campeonato'], ['economy', '💰', 'Economia e preços'], ['world', '🌎', 'Mundo'], ['chat', '💬', 'Chat e moderação'],
  ['server', '🖥️', 'Servidor'], ['logs', '📜', 'Registros'],
];

async function start() {
  try {
    const hi = await api('hello');
    S.name = hi.name;
    S.supervised = hi.supervised;
    S.lists = await api('lists');
    const info = await (await fetch('/api/info', { cache: 'no-store' })).json();
    S.bootId = info.boot;
  } catch (e) {
    if (e.message !== 'Sessão expirada.') showLogin(e.message);
    return;
  }
  renderShell();
  go(location.hash.slice(1) || 'overview');
}

function closeMenu() { $('#side')?.classList.remove('open'); $$('.scrim').forEach(s => s.remove()); }

function renderShell() {
  $('#app').innerHTML = `<div class="shell"><aside class="side" id="side">
      <div class="brand"><span class="ic">🛡️</span><div><b id="srvName">${esc(S.name)}</b><span>Painel do administrador</span></div></div>
      ${SECTIONS.map(([id, ic, name]) => `<div class="nav" data-sec="${id}"><span class="ic">${ic}</span>${name}<span class="cnt hidden" id="cnt-${id}"></span></div>`).join('')}
      <div class="grow"></div>
      <a class="nav" href="/" target="_blank" rel="noopener"><span class="ic">🎮</span>Abrir o jogo</a>
      <div class="nav" id="logout"><span class="ic">🚪</span>Sair do painel</div>
    </aside>
    <div class="main"><div class="top"><button class="btn small menu-btn" id="menuBtn">☰</button><h2 id="secTitle"></h2>
      <span class="pill ok" id="pillOnline">…</span><span class="pill hide-m" id="pillTime">…</span></div>
      <div class="content" id="content"></div></div></div>`;
  $$('.nav[data-sec]').forEach(n => (n.onclick = () => { closeMenu(); go(n.dataset.sec); }));
  $('#logout').onclick = async () => {
    try { await fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + S.token } }); } catch { /* ok */ }
    S.token = null;
    S.pass = null;
    saveToken(null);
    showLogin('Você saiu do painel.');
  };
  $('#menuBtn').onclick = () => {
    $('#side').classList.add('open');
    const s = h('<div class="scrim"></div>');
    s.onclick = closeMenu;
    document.body.appendChild(s);
  };
  window.onhashchange = () => { const id = location.hash.slice(1); if (id && id !== S.section && $('#content')) go(id); };
  clearInterval(S.gtimer);
  S.gtimer = setInterval(() => { if (!document.hidden && !downP) refreshStatus(); }, 5000);
  refreshStatus();
}

function setCnt(id, v) {
  const el = $('#cnt-' + id);
  if (!el) return;
  el.textContent = v;
  el.classList.toggle('hidden', !v);
}
async function refreshStatus() {
  try {
    const o = await api('overview');
    S.last = o;
    if (!$('#pillOnline')) return;
    $('#pillOnline').textContent = `${o.online} online`;
    $('#pillTime').textContent = `Dia ${o.day} • ${o.time}${o.frozen ? ' ⏸️' : ''}`;
    $('#srvName').textContent = o.name;
    setCnt('players', o.online || '');
    setCnt('lives', o.lives || '');
  } catch { /* ignora */ }
}

async function go(id) {
  if (!SECTIONS.some(s => s[0] === id)) id = 'overview';
  stopTimers();
  S.section = id;
  const nav = ++S.nav;
  if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  $$('.nav[data-sec]').forEach(n => n.classList.toggle('on', n.dataset.sec === id));
  const sec = SECTIONS.find(s => s[0] === id);
  $('#secTitle').textContent = `${sec[1]} ${sec[2]}`;
  const content = $('#content');
  content.innerHTML = '';
  const root = h('<div class="col" style="gap:16px"><div class="empty">Carregando...</div></div>');
  content.appendChild(root);
  const ctx = { alive: () => nav === S.nav && root.isConnected };
  try { await RENDER[id](root, ctx); } catch (e) { if (ctx.alive()) root.innerHTML = `<div class="banner bad">Erro: ${esc(e.message)}</div>`; }
}

// reiniciar/desligar com a tela de espera
async function doRestart(secs) {
  const r = await run('restart', { secs });
  if (r === undefined) return;
  if (secs > 0) { toast(`Reinício agendado. Os jogadores foram avisados.`, 'good'); if (S.section === 'overview' || S.section === 'server') go(S.section); return; }
  S.expectRestart = true;
  stopTimers();
  await serverDown('🔄 Reiniciando o servidor...', 'O mundo foi salvo. Ele volta sozinho em alguns segundos.');
  if (await relogin()) { toast('Servidor reiniciado! ✅', 'good'); go(S.section); } else showLogin('O servidor reiniciou. Entre de novo.');
}
async function doShutdown(secs) {
  const r = await run('shutdown', { secs });
  if (r === undefined) return;
  if (secs > 0) { toast('Desligamento agendado. Os jogadores foram avisados.', 'good'); go(S.section); return; }
  S.expectRestart = true;
  stopTimers();
  await serverDown('🔌 Servidor desligado', 'Para ligar de novo, abra o INICIAR-SERVIDOR.bat no computador do servidor. Esta página volta sozinha quando ele estiver ligado.');
  if (await relogin()) go(S.section); else showLogin('O servidor foi ligado de novo. Entre outra vez.');
}

async function announceForm() {
  const v = await form('📢 Aviso para todos os jogadores', [
    { key: 'text', label: 'Mensagem', type: 'textarea', max: 300, placeholder: 'Ex.: Evento na praça às 20h! Todo mundo ganha R$ 1.000 de presente.' },
    { key: 'big', label: 'Mostrar em faixa grande no meio da tela', type: 'check', value: false },
  ], 'Enviar aviso');
  if (v && v.text.trim()) await run('announce', v, 'Aviso enviado para todos! 📢');
}

// ================================================================ seções
const RENDER = {};

// ---------------------------------------------------------------- campeonato do Tiro Certo
RENDER.tourney = async (root, ctx) => {
  const when = at => new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const local = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const STATUS = { open: 'Inscrições abertas', running: 'Em andamento', done: 'Terminado', canceled: 'Cancelado' };
  const form = () => {
    const d = new Date(Date.now() + 3600000);
    return `<div class="card"><div class="card-h"><h3>Marcar um campeonato</h3></div>
      <div class="muted small" style="margin-bottom:10px">Só você consegue marcar. Os jogadores se inscrevem dentro do Tiro Certo. No horário, o servidor monta os times pelos pontos da ranqueada e faz um mata-mata, com partidas de 5 minutos e sem empate. É preciso ter pelo menos 2 times com inscritos online.</div>
      <label class="f">Nome</label><input class="input" id="tName" maxlength="50" placeholder="Ex.: Copa do Bairro">
      <label class="f">Dia e horário</label><input class="input" id="tAt" type="datetime-local" value="${local(d)}">
      <label class="f">Jogadores por time (1 a 5)</label><input class="input num" id="tSize" type="number" min="1" max="5" value="5">
      <label class="f">Prêmio em R$, dividido entre o time campeão</label><input class="input num" id="tPrize" type="number" min="0" value="0">
      <div class="row" style="margin-top:12px"><button class="btn primary" data-a="create">🏆 Marcar campeonato</button></div></div>`;
  };
  const bracket = t => t.rounds.map((rd, i) => `<div class="card"><div class="card-h"><h3>${rd.length === 1 ? 'Final' : rd.length === 2 ? 'Semifinal' : 'Rodada ' + (i + 1)}</h3></div>${rd.map(m => `<div class="row" style="justify-content:space-between;padding:3px 0"><span>${esc(t.teams[m.a].name)} ${m.b === null ? '<span class="muted">(passa direto)</span>' : 'x ' + esc(t.teams[m.b].name)}</span><span class="muted">${m.score ? m.score.join(' × ') + ' • ' : ''}${m.w !== null ? 'venceu ' + esc(t.teams[m.w].name) : m.state === 'play' ? 'ao vivo' : m.state === 'call' ? 'chamando' : 'aguardando'}</span></div>`).join('')}</div>`).join('');
  const draw = async () => {
    const o = await api('tourney');
    if (!ctx.alive()) return;
    const t = o.tourney;
    const active = t && (t.status === 'open' || t.status === 'running');
    // não apaga o formulário enquanto você preenche
    if (!active && $('#tName', root) && root.dataset.form === '1') return;
    root.dataset.form = active ? '0' : '1';
    root.innerHTML = `${t ? `<div class="card"><div class="card-h"><h3>🏆 ${esc(t.name)}</h3><span class="pill ${t.status === 'running' ? 'ok' : ''}">${STATUS[t.status]}</span></div>
        <div class="kv"><span class="k">Data</span><span>${when(t.at)}</span><span class="k">Formato</span><span>${t.teamSize} × ${t.teamSize}, mata-mata</span><span class="k">Prêmio</span><span>R$ ${Number(t.prize).toLocaleString('pt-BR')}</span><span class="k">Inscritos</span><span>${t.entrants.length ? t.entrants.map(esc).join(', ') : 'ninguém ainda'}</span>${t.champion !== null ? `<span class="k">Campeão</span><span>${esc(t.teams[t.champion].name)}${t.teamSize > 1 ? ': ' + t.teams[t.champion].members.map(esc).join(', ') : ''}</span>` : ''}${t.note ? `<span class="k">Observação</span><span>${esc(t.note)}</span>` : ''}</div>
        ${active ? `<div class="row" style="margin-top:12px">${t.status === 'open' ? '<button class="btn primary" data-a="start">▶ Começar agora</button>' : '<button class="btn" data-a="end">⏹ Encerrar partidas em andamento</button>'}<button class="btn" data-a="cancel">✕ Cancelar campeonato</button></div>` : ''}</div>${t.rounds.length ? bracket(t) : ''}` : ''}
      ${active ? '' : form()}
      <div class="card"><div class="card-h"><h3>Tiro Certo agora</h3></div><div class="muted small">${o.rooms.length ? o.rooms.map(r => `${esc(r.name)} (${r.players} jogadores${r.playing ? ', em partida' : ''})`).join(' • ') : 'Nenhuma sala aberta.'} • ${o.queue} na fila da ranqueada</div></div>`;
  };
  on(root, {
    create: async () => {
      const at = new Date($('#tAt', root).value).getTime();
      const r = await run('tourneyCreate', { name: $('#tName', root).value, at, teamSize: +$('#tSize', root).value, prize: +$('#tPrize', root).value }, 'Campeonato marcado! Todos foram avisados no chat. 🏆');
      if (r !== undefined) { root.dataset.form = '0'; draw(); }
    },
    start: async () => { if ((await run('tourneyStart', {}, 'O campeonato começou!')) !== undefined) draw(); },
    cancel: async () => { if (await confirmBox('Cancelar o campeonato? As partidas em andamento serão encerradas.')) { await run('tourneyCancel', {}, 'Campeonato cancelado.'); root.dataset.form = '0'; draw(); } },
    end: async () => { await run('tiroEndMatches', {}, 'Partidas encerradas com o placar atual.'); draw(); },
  });
  await draw();
  every(3000, draw);
};

// ---------------------------------------------------------------- visão geral
RENDER.overview = async (root, ctx) => {
  const draw = async () => {
    const o = await api('overview');
    if (!ctx.alive()) return;
    root.innerHTML = `
      ${o.pending ? `<div class="banner warn">⏳ O servidor ${o.pending.kind === 'restart' ? 'vai reiniciar' : 'vai desligar'} em <b data-cd="${o.pending.at}">…</b><span class="grow"></span><button class="btn small" data-a="cancel">Cancelar</button></div>` : ''}
      ${o.maintenance ? `<div class="banner warn">🛠️ Modo manutenção LIGADO: ninguém consegue entrar no jogo.${o.maintenance.msg ? ' Mensagem: “' + esc(o.maintenance.msg) + '”' : ''}<span class="grow"></span><button class="btn small" data-a="maintOff">Desligar manutenção</button></div>` : ''}
      ${o.closedReg ? '<div class="banner info">🔒 O cadastro de novos personagens está fechado.<span class="grow"></span><button class="btn small" data-a="regOpen">Abrir cadastro</button></div>' : ''}
      ${o.frozen ? '<div class="banner info">⏸️ O tempo da cidade está congelado.<span class="grow"></span><button class="btn small" data-a="unfreeze">Voltar a passar</button></div>' : ''}
      ${!o.supervised ? '<div class="banner bad">⚠️ O servidor não foi aberto pelo INICIAR-SERVIDOR.bat, então o botão Reiniciar não funciona (Desligar funciona).</div>' : ''}
      <div class="stats">
        ${stat('Online agora', o.online, `${o.accounts} conta(s) no total`)}
        ${stat('Lives ao vivo', o.lives)}
        ${stat('Servidores abertos', o.servers.length, o.servers.length ? o.servers.map(s => `nº ${s.id}: ${s.n}/${s.cap}`).join(' • ') : 'abrem quando alguém entra')}
        ${stat('Dia e hora', `Dia ${o.day} • ${o.time}`, o.frozen ? 'tempo congelado' : `1 dia = ${o.dayMinutes} min reais`)}
        ${stat('Dinheiro na cidade', money(o.totalMoney), 'soma de todos os jogadores')}
        ${stat('Seguidores', num(o.totalFollowers), 'soma de todos os canais')}
        ${stat('StreamCoin', money(o.crypto))}
        ${stat('Servidor ligado há', dur(o.uptime), `Node ${esc(o.node)}`)}
        ${stat('Memória usada', bytes(o.mem))}
        ${stat('Arquivo do mundo', bytes(o.saveSize), o.lastSave ? 'salvo ' + ago(o.lastSave) : 'ainda não salvo')}
        ${stat('Backups', o.backups)}
        ${stat('Preços alterados', o.overrides, 'mudanças na economia')}
        ${stat('Banidos', o.bannedPlayers, `${o.bannedIps} IP(s) bloqueado(s)`)}
        ${stat('Veículos na cidade', o.cars)}
      </div>
      <div class="card"><div class="card-h"><h3>🗺️ Mapa ao vivo</h3>${o.servers.length > 1 ? `<select class="input" id="mapSrv" style="width:auto">${o.servers.map(s => `<option value="${s.id}" ${s.id === mapServer(o) ? 'selected' : ''}>Servidor ${s.id}</option>`).join('')}</select>` : ''}<span class="small muted">Clique num jogador para abrir • borda vermelha = fazendo live</span></div>
        <canvas class="citymap" id="cmap" width="1080" height="700"></canvas></div>
      <div class="grid g2">
        <div class="card"><div class="card-h"><h3>🟢 Jogadores online</h3></div>
          <div class="list">${o.onlineList.map(p => `<div class="li"><div class="grow"><span class="t">${esc(p.name)}</span> <span class="chip info">Servidor ${p.srv}</span> ${p.live ? '<span class="chip live">AO VIVO</span>' : ''} <span class="small muted mono">${esc(p.ip)}</span></div>
            <button class="btn small" data-a="open" data-id="${p.id}">Abrir</button><button class="btn small" data-a="kick" data-id="${p.id}" data-n="${esc(p.name)}">Expulsar</button></div>`).join('') || '<div class="empty">Ninguém online agora.</div>'}</div></div>
        <div class="card"><div class="card-h"><h3>⚡ Ações rápidas</h3></div>
          <div class="row">
            <button class="btn primary" data-a="announce">📢 Aviso para todos</button>
            <button class="btn" data-a="save">💾 Salvar agora</button>
            <button class="btn" data-a="backup">🗂️ Criar backup</button>
            <button class="btn" data-a="maint">🛠️ ${o.maintenance ? 'Desligar' : 'Ligar'} manutenção</button>
            <button class="btn warn" data-a="restart">🔄 Reiniciar servidor</button>
          </div>
          <div class="sep"></div><h3>🔗 Endereços</h3>
          <div class="kv"><span class="k">Você (neste PC)</span><span class="mono">http://localhost:${o.port}</span>
            ${o.addresses.map(a => `<span class="k">Amigos (rede/VPN)</span><span class="mono">${esc(a)}</span>`).join('')}
            <span class="k">Este painel</span><span class="mono">http://localhost:${o.port}/admin</span></div>
          <div class="sep"></div><h3>💰 Mais ricos</h3>
          <div class="list">${o.richest.map((p, i) => `<div class="li"><b>${i + 1}º</b><span class="grow">${esc(p.name)}</span><b class="good">${money(p.money)}</b></div>`).join('') || '<div class="empty">Sem jogadores ainda.</div>'}</div>
        </div>
      </div>`;
    tickCountdowns(root);
    drawCityMap($('#cmap', root), o);
    const sel = $('#mapSrv', root);
    if (sel) sel.onchange = () => { S.mapSrv = +sel.value; drawCityMap($('#cmap', root), o); };
  };
  root.addEventListener('click', e => {
    const cv = e.target.closest('#cmap');
    if (!cv || !cv._dots) return;
    const r = cv.getBoundingClientRect();
    const mx = (e.clientX - r.left) * cv.width / r.width, my = (e.clientY - r.top) * cv.height / r.height;
    let best = null, bd = 30;
    for (const d of cv._dots) { const dd = Math.hypot(d.a - mx, d.b - my); if (dd < bd) { bd = dd; best = d; } }
    if (best) openPlayer(best.id, draw);
  });
  on(root, {
    cancel: async () => { if (await run('cancelPending', {}, 'Agendamento cancelado.') !== undefined) draw(); },
    maintOff: async () => { if (await run('maintenance', { on: false }, 'Manutenção desligada.') !== undefined) draw(); },
    regOpen: async () => { if (await run('closedReg', { on: false }, 'Cadastro aberto.') !== undefined) draw(); },
    unfreeze: async () => { if (await run('freeze', { on: false }, 'O tempo voltou a passar.') !== undefined) draw(); },
    open: d => openPlayer(d.id, draw),
    kick: async d => {
      const v = await form(`Expulsar ${d.n}`, [{ key: 'reason', label: 'Motivo (opcional)' }], 'Expulsar', { danger: true });
      if (v && await run('kick', { id: d.id, reason: v.reason }, `${d.n} foi expulso.`) !== undefined) draw();
    },
    announce: announceForm,
    save: () => run('saveNow', {}, 'Mundo salvo! 💾'),
    backup: async () => {
      const v = await form('Criar backup', [{ key: 'label', label: 'Nome do backup (opcional)', placeholder: 'ex.: antes-do-evento' }], 'Criar backup');
      if (v) await run('backupNow', v, f => `Backup criado: ${f}`);
    },
    maint: async () => {
      if (S.last && S.last.maintenance) { if (await run('maintenance', { on: false }, 'Manutenção desligada.') !== undefined) draw(); return; }
      const v = await form('Ligar modo manutenção', [
        { key: 'msg', label: 'Mensagem para quem tentar entrar', placeholder: 'ex.: Atualizando o servidor, volta em 10 minutos' },
        { key: 'kick', label: 'Desconectar quem está jogando agora', type: 'check', value: true },
      ], 'Ligar manutenção', { danger: true });
      if (v && await run('maintenance', { on: true, msg: v.msg, kick: v.kick }, 'Manutenção ligada.') !== undefined) draw();
    },
    restart: async () => { if (await confirmBox('Reiniciar o servidor agora? O mundo é salvo e os jogadores voltam sozinhos em alguns segundos.', { ok: 'Reiniciar agora' })) doRestart(0); },
  });
  await draw();
  every(4000, draw);
  every(1000, () => tickCountdowns(root));
};

// mapa da cidade com os jogadores online (mesmo desenho do mapa do celular do jogo)
const MAP = { x0: -135, x1: 135, z0: -55, z1: 190 };
// cada servidor é uma cidade: o mapa mostra uma por vez
const mapServer = o => (o.servers.some(s => s.id === S.mapSrv) ? S.mapSrv : o.servers.length ? o.servers[0].id : null);
function drawCityMap(cv, o) {
  const srvId = mapServer(o);
  const here = o.servers.find(s => s.id === srvId);
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  const sx = W / (MAP.x1 - MAP.x0), sz = H / (MAP.z1 - MAP.z0);
  const P = (wx, wz) => [(wx - MAP.x0) * sx, (wz - MAP.z0) * sz];
  x.fillStyle = '#35592e'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#4a4e57';
  for (const r of ROADS) { const [a, b] = P(r.x0, r.z0), [c, d] = P(r.x1, r.z1); x.fillRect(a, b, c - a, d - b); }
  for (const pk of PARKS) { const [a, b] = P(pk.x0, pk.z0), [c, d] = P(pk.x1, pk.z1); x.fillStyle = pk.id === 'praca' ? '#a89f8c' : '#4f8a3f'; x.fillRect(a, b, c - a, d - b); }
  x.textAlign = 'center';
  for (const bd of BUILDINGS) {
    const [a, b] = P(bd.x0, bd.z0), [c, d] = P(bd.x1, bd.z1);
    x.fillStyle = bd.color; x.fillRect(a, b, c - a, d - b);
    x.fillStyle = '#fff'; x.font = 'bold 13px Segoe UI'; x.fillText(bd.name, (a + c) / 2, (b + d) / 2 + 4);
  }
  for (const pl of PLOTS) {
    const [ax, az] = plotToWorld(pl, 0, 0), [bx, bz] = plotToWorld(pl, 26, 26);
    const [a, b] = P(Math.min(ax, bx), Math.min(az, bz)), [c, d] = P(Math.max(ax, bx), Math.max(az, bz));
    const owner = here ? here.plots[pl.id] : null;
    x.fillStyle = owner ? '#8d6e63' : '#5f7d52'; x.fillRect(a + 2, b + 2, c - a - 4, d - b - 4);
    x.fillStyle = '#fff'; x.font = '12px Segoe UI'; x.fillText(owner ? `🏠 ${owner}` : `Lote ${pl.id + 1}`, (a + c) / 2, (b + d) / 2 + 4);
  }
  const dots = [];
  for (const p of o.onlineList) {
    if (p.srv !== srvId) continue;
    const [a, b] = P(p.x, p.z);
    x.beginPath(); x.arc(a, b, 8, 0, Math.PI * 2);
    x.fillStyle = p.color || '#4dabf7'; x.fill();
    x.lineWidth = 3; x.strokeStyle = p.live ? '#ff2d55' : '#fff'; x.stroke();
    x.font = 'bold 13px Segoe UI'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.75)';
    const label = `${p.car ? '🚗 ' : ''}${p.name}${p.live ? ' 🔴' : ''}`;
    x.strokeText(label, a, b - 13); x.fillStyle = '#fff'; x.fillText(label, a, b - 13);
    dots.push({ id: p.id, a, b });
  }
  cv._dots = dots;
}

function tickCountdowns(root) {
  for (const el of $$('[data-cd]', root)) {
    const s = Math.max(0, Math.round((+el.dataset.cd - Date.now()) / 1000));
    el.textContent = s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
  }
}

// ---------------------------------------------------------------- jogadores
RENDER.players = async (root, ctx) => {
  let filter = S.pf || 'all', q = S.pq || '', list = [];
  root.innerHTML = `<div class="card"><div class="row">
      <input class="input" id="pq" placeholder="🔎 Buscar por nome ou IP..." value="${esc(q)}" style="max-width:300px">
      <div class="tabs" style="margin:0">${[['all', 'Todos'], ['online', 'Online'], ['banned', 'Banidos']].map(([k, l]) => `<div class="tab ${filter === k ? 'on' : ''}" data-a="filter" data-k="${k}">${l}</div>`).join('')}</div>
      <span class="grow"></span><button class="btn primary" data-a="create">➕ Criar conta</button><button class="btn" data-a="mass">👥 Ações para todos</button></div></div>
    <div class="card" style="padding:0"><div class="table-wrap" style="border:none"><table><thead><tr><th>Jogador</th><th class="r">Dinheiro</th><th class="r">Seguidores</th><th>Casa</th><th>Último acesso</th><th>IP</th><th></th></tr></thead><tbody id="ptb"><tr><td colspan="7"><div class="empty">Carregando...</div></td></tr></tbody></table></div></div>`;
  const draw = () => {
    const qq = q.trim().toLowerCase();
    const rows = list.filter(p => (filter === 'all' || (filter === 'online' ? p.online : !!p.banned)) && (!qq || p.name.toLowerCase().includes(qq) || String(p.ip || '').includes(qq)));
    $('#ptb', root).innerHTML = rows.map(p => `<tr class="clickable" data-a="open" data-id="${p.id}">
      <td><div class="row nowrap"><span class="dot" style="background:${esc(p.look && p.look.shirt || '#888')}"></span><b>${esc(p.name)}</b>${p.online ? '<span class="chip ok">online</span>' : ''}${p.live ? '<span class="chip live">AO VIVO</span>' : ''}${p.banned ? '<span class="chip bad">banido</span>' : ''}${p.mutedUntil ? '<span class="chip warn">silenciado</span>' : ''}</div></td>
      <td class="r">${money(p.money)}</td><td class="r">${num(p.followers)}</td><td>${esc(p.house)}${p.server ? ` • servidor ${p.server}, lote ${p.plot + 1}` : ''}</td>
      <td>${p.online ? '<span class="good">agora</span>' : ago(p.lastSeen)}</td><td class="mono">${esc(p.ip || '—')}</td>
      <td><button class="btn small" data-a="open" data-id="${p.id}">Abrir</button></td></tr>`).join('') || `<tr><td colspan="7"><div class="empty">${list.length ? 'Nenhum jogador encontrado.' : 'Nenhum jogador criou personagem ainda.'}</div></td></tr>`;
  };
  const load = async () => { list = await api('players'); if (ctx.alive()) draw(); };
  $('#pq', root).oninput = e => { q = S.pq = e.target.value; draw(); };
  on(root, {
    filter: d => { filter = S.pf = d.k; $$('.tab', root).forEach(t => t.classList.toggle('on', t.dataset.k === d.k)); draw(); },
    open: d => openPlayer(d.id, load),
    create: async () => {
      const v = await form('Criar conta de jogador', [{ key: 'name', label: 'Nome (3 a 16 letras)' }, { key: 'pass', label: 'Senha (mínimo 3 caracteres)' }], 'Criar conta',
        { note: 'A conta ganha uma casa livre. Funciona mesmo com o cadastro fechado.' });
      if (v && await run('createPlayer', v, 'Conta criada! ✅') !== undefined) load();
    },
    mass: () => massActions(load),
  });
  await load();
  every(5000, load);
};

function itemOptions(filter = '') {
  const f = filter.trim().toLowerCase();
  const cats = S.lists.categories;
  return S.lists.items.filter(i => !f || i.name.toLowerCase().includes(f) || (cats[i.cat] || '').toLowerCase().includes(f))
    .map(i => `<option value="${i.id}">${i.icon} ${esc(i.name)} — ${esc(cats[i.cat] || i.cat)} (${money(i.price)})</option>`).join('');
}

async function massActions(onDone) {
  const body = h(`<div class="col">
    <div class="card"><h3>💰 Dar dinheiro para todos</h3><div class="row"><input class="input num" id="mm" type="number" value="1000"><label class="check"><input type="checkbox" id="mmOn"> só quem está online</label><button class="btn good" data-a="money">Dar</button></div><div class="small muted">Use um valor negativo para tirar.</div></div>
    <div class="card"><h3>🎁 Dar item para todos</h3><input class="input" id="miq" placeholder="🔎 Filtrar itens..."><select class="input" id="mis" size="6" style="margin-top:6px">${itemOptions()}</select>
      <div class="row" style="margin-top:8px"><span class="small muted">Quantidade</span><input class="input num" id="min" type="number" min="1" value="1"><label class="check"><input type="checkbox" id="miOn"> só quem está online</label><button class="btn primary" data-a="item">Dar item</button></div></div>
    <div class="card"><h3>❤️ Encher fome, sede, energia e higiene de quem está online</h3><button class="btn" data-a="fill">Encher todos</button></div>
    <div class="card"><h3>👢 Desconectar todos</h3><div class="row"><input class="input grow" id="mk" placeholder="Motivo (opcional)"><button class="btn danger" data-a="kick">Desconectar todos</button></div></div>
  </div>`);
  $('#miq', body).oninput = e => { $('#mis', body).innerHTML = itemOptions(e.target.value); };
  on(body, {
    money: async () => { const r = await run('giveMoneyAll', { amount: $('#mm', body).value, onlineOnly: $('#mmOn', body).checked }, n => `Dinheiro enviado para ${n} jogador(es).`); if (r !== undefined) onDone && onDone(); },
    item: async () => { const id = $('#mis', body).value; if (!id) { toast('Escolha um item.', 'bad'); return; } await run('giveItemAll', { item: id, q: $('#min', body).value, onlineOnly: $('#miOn', body).checked }, n => `Item enviado para ${n} jogador(es).`); },
    fill: () => run('fillNeedsAll', {}, n => `${n} jogador(es) renovados.`),
    kick: async () => { if (await confirmBox('Desconectar todos os jogadores agora?', { danger: true, ok: 'Desconectar' })) { await run('kickAll', { reason: $('#mk', body).value }, n => `${n} jogador(es) desconectados.`); onDone && onDone(); } },
  });
  await modal({ title: '👥 Ações para todos os jogadores', body, wide: true });
}

// ---------------------------------------------------------------- janela do jogador
const NEED_LABEL = { hunger: '🍔 Fome', thirst: '🥤 Sede', energy: '⚡ Energia', hygiene: '🚿 Higiene' };
const PTABS = [['resumo', '📋 Resumo'], ['dinheiro', '💰 Dinheiro e canal'], ['itens', '🎒 Itens, jogos e veículos'], ['casa', '🏠 Casa'], ['acoes', '✨ Ações'], ['moder', '🛡️ Moderação'], ['perigo', '⚠️ Perigo']];

async function openPlayer(id, onChange) {
  let tab = 'resumo', p = null, others = [], carColor = S.lists.carColors[0];
  const el = h(`<div class="overlay"><div class="modal wide"><div class="modal-h"><h2 id="pmT">Carregando...</h2><button class="btn small" data-a="reload" title="Atualizar">🔄</button><button class="x" title="Fechar">×</button></div>
    <div class="modal-b"><div class="tabs" id="pmTabs"></div><div id="pmB"><div class="empty">Carregando...</div></div></div></div></div>`);
  document.body.appendChild(el);
  let changed = false;
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey); if (changed && onChange) onChange(); };
  const onKey = e => { if (e.key === 'Escape' && isTop(el)) close(); };
  document.addEventListener('keydown', onKey);
  el.addEventListener('mousedown', e => { if (e.target === el) close(); });
  $('.x', el).onclick = close;

  const load = async () => {
    try {
      [p, others] = await Promise.all([api('player', { id }), api('players')]);
    } catch (e) { toast(e.message, 'bad'); close(); return; }
    draw();
  };
  const draw = () => {
    $('#pmT', el).innerHTML = `<span class="dot" style="display:inline-block;vertical-align:middle;background:${esc(p.look.shirt)}"></span> ${esc(p.name)} ${p.online ? '<span class="chip ok">online</span>' : '<span class="chip">offline</span>'}${p.live ? ' <span class="chip live">AO VIVO</span>' : ''}${p.banned ? ' <span class="chip bad">banido</span>' : ''}${p.mutedUntil ? ' <span class="chip warn">silenciado</span>' : ''}`;
    $('#pmTabs', el).innerHTML = PTABS.map(([k, l]) => `<div class="tab ${tab === k ? 'on' : ''}" data-a="tab" data-k="${k}">${l}</div>`).join('');
    $('#pmB', el).innerHTML = PT[tab]();
  };
  // executa uma ação neste jogador e atualiza a janela
  const act = async (fn, a, msg) => {
    const r = await run(fn, { id, ...a }, msg);
    if (r !== undefined) { changed = true; if (el.isConnected) await load(); }
    return r;
  };
  const val = sel => { const x = $(sel, el); return x ? x.value : ''; };

  const PT = {
    resumo: () => `<div class="stats">
        ${stat('Dinheiro', money(p.money))}
        ${stat('Seguidores', num(p.ch.followers), `${num(p.ch.subs)} inscritos${p.ch.partner ? ' • parceiro' : ''}`)}
        ${stat('Casa', esc(p.house), p.server ? `servidor ${p.server}, lote ${p.plot + 1}` : 'offline')}
        ${stat('Internet', esc(p.netName))}
        ${stat('StreamCoin', Number(p.crypto.coins).toFixed(4))}
        ${stat('Conquistas', `${p.ach}/${p.achTotal}`)}
        ${stat('Lives feitas', p.ch.streams, `${(p.ch.minutes / 60).toFixed(1)} h ao vivo • recorde ${num(p.ch.peak)}`)}
        ${stat('Ganhos com lives', money(p.ch.earned), `doações ${money(p.ch.donations)}`)}
        ${stat('Serviços de PC', p.jobs.done, `${p.jobs.active} em andamento`)}
        ${stat('Contas pendentes', money(p.bank.unpaidTotal), `${p.bank.unpaid} conta(s)${p.bank.cut ? ' • ENERGIA CORTADA' : ''}`)}
      </div>
      <h3 style="margin-top:16px">Necessidades</h3>
      <div class="needs">${Object.keys(NEED_LABEL).map(k => `<div class="need"><div class="row"><span>${NEED_LABEL[k]}</span><b>${Math.round(p.needs[k])}%</b></div><div class="bar"><i style="width:${Math.round(p.needs[k])}%"></i></div></div>`).join('')}</div>
      <div class="kv" style="margin-top:16px">
        <span class="k">ID da conta</span><span class="mono">${esc(p.id)}</span>
        <span class="k">Conta criada</span><span>${dt(p.created)}</span>
        <span class="k">Último acesso</span><span>${p.online ? '<span class="good">online agora</span>' : ago(p.lastSeen)}</span>
        <span class="k">IP</span><span class="mono">${esc(p.ip || '—')}</span>
        <span class="k">Posição</span><span class="mono">x ${Number(p.pos.x).toFixed(1)} • z ${Number(p.pos.z).toFixed(1)}</span>
        <span class="k">Veículos</span><span>${p.carList.length}</span>
        ${p.liveInfo ? `<span class="k">Live</span><span>${esc(p.liveInfo.game)} — “${esc(p.liveInfo.title)}” • ${num(p.liveInfo.viewers)} espectadores</span>` : ''}
        ${p.sponsor ? `<span class="k">Patrocínio</span><span>${esc(p.sponsor)}</span>` : ''}
        ${p.sleeping ? '<span class="k">Estado</span><span>😴 dormindo</span>' : ''}
        ${p.banned ? `<span class="k">Banido</span><span class="bad">${esc(p.banned.reason || 'sem motivo')} (${dt(p.banned.at)})</span>` : ''}
        ${p.mutedUntil ? `<span class="k">Silenciado até</span><span class="warn">${dt(p.mutedUntil)}</span>` : ''}
      </div>`,

    dinheiro: () => `<div class="grid g2">
        <div class="card"><h3>💰 Dinheiro</h3><div class="row"><input class="input num" id="mAmt" type="number" value="1000"><button class="btn good" data-a="give">Dar</button><button class="btn danger" data-a="take">Tirar</button><button class="btn" data-a="setMoney">Definir saldo exato</button></div>
          <div class="row" style="margin-top:8px">${[100, 1000, 10000, 100000, 1000000].map(v => `<button class="btn small" data-a="giveQ" data-v="${v}">+${money(v)}</button>`).join('')}</div></div>
        <div class="card"><h3>💜 Canal</h3><div class="fields"><div><label class="f">Seguidores</label><input class="input" id="chF" type="number" min="0" value="${p.ch.followers}"></div><div><label class="f">Inscritos</label><input class="input" id="chS" type="number" min="0" value="${p.ch.subs}"></div></div>
          <label class="check" style="margin-top:10px"><input type="checkbox" id="chP" ${p.ch.partner ? 'checked' : ''}> Parceiro (recebe anúncios e inscrições inteiros)</label>
          <div style="margin-top:10px"><button class="btn primary" data-a="setCh">Salvar canal</button></div></div>
        <div class="card"><h3>📈 StreamCoin</h3><div class="row"><input class="input num" id="coins" type="number" step="0.0001" min="0" value="${p.crypto.coins}"><button class="btn" data-a="setCoins">Definir</button></div><div class="small muted" style="margin-top:6px">Já minerou ${Number(p.crypto.mined).toFixed(4)} STC.</div></div>
        <div class="card"><h3>🏦 Banco</h3><div class="small muted">${p.bank.unpaid} conta(s) pendente(s): ${money(p.bank.unpaidTotal)}${p.bank.loan ? ` • empréstimo: falta ${money(p.bank.loan.left)}` : ''}${p.bank.cut ? ' • <b class="bad">energia cortada</b>' : ''}</div>
          <div class="row" style="margin-top:8px"><button class="btn" data-a="clearBills">Perdoar todas as contas</button><button class="btn" data-a="clearLoan" ${p.bank.loan ? '' : 'disabled'}>Quitar empréstimo</button></div></div>
      </div>
      <h3 style="margin-top:16px">📄 Extrato</h3>
      <div class="list">${p.bank.tx.map(t => `<div class="li"><span class="grow">${esc(t.d)}</span><b class="${t.v >= 0 ? 'good' : 'bad'}">${t.v >= 0 ? '+' : ''}${money(t.v)}</b></div>`).join('') || '<div class="empty">Sem movimentações.</div>'}</div>`,

    itens: () => `<div class="grid g2">
        <div class="card"><h3>🎁 Dar item</h3><input class="input" id="itQ" placeholder="🔎 Filtrar itens (nome ou categoria)..."><select class="input" id="itSel" size="8" style="margin-top:6px">${itemOptions()}</select>
          <div class="row" style="margin-top:8px"><span class="small muted">Quantidade</span><input class="input num" id="itN" type="number" min="1" value="1"><button class="btn primary" data-a="giveItem">Dar item</button></div>
          <div class="small muted" style="margin-top:6px">O que não couber na mochila fica na porta da casa.</div></div>
        <div class="card"><div class="card-h"><h3>🎒 Mochila (${p.inv.length})</h3><button class="btn small danger" data-a="clearInv" ${p.inv.length ? '' : 'disabled'}>Esvaziar</button></div>
          <div class="list scroll-y" style="max-height:300px">${p.inv.map(it => `<div class="li"><span>${it.icon}</span><span class="grow">${esc(it.name)}${it.q > 1 ? ` <b>x${it.q}</b>` : ''}</span><span class="small muted">${money(it.value)}</span><button class="btn small" data-a="rmItem" data-uid="${it.uid}">Tirar</button></div>`).join('') || '<div class="empty">Mochila vazia.</div>'}</div></div>
        <div class="card"><div class="card-h"><h3>🎮 Jogos (${p.games.length})</h3><button class="btn small" data-a="allGames">Dar todos</button></div>
          <div class="row"><select class="input grow" id="gSel" style="width:auto">${S.lists.games.filter(g => !p.games.some(x => x.id === g.id)).map(g => `<option value="${g.id}">${esc(g.name)} (${esc(g.genre)})</option>`).join('') || '<option value="">Já tem todos</option>'}</select><button class="btn primary" data-a="giveGame">Dar</button></div>
          <div class="row" style="margin-top:10px">${p.games.map(g => `<span class="chip">${esc(g.name)} <a href="#" data-a="rmGame" data-g="${g.id}" title="Tirar este jogo">✕</a></span>`).join('')}</div></div>
        <div class="card"><h3>🚗 Veículos (${p.carList.length})</h3>
          <div class="row"><select class="input grow" id="cSel" style="width:auto">${S.lists.cars.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><button class="btn primary" data-a="giveCar">Dar</button></div>
          <div class="row" style="margin-top:8px">${S.lists.carColors.map(c => `<span class="swatch ${c === carColor ? 'on' : ''}" data-a="color" data-c="${c}" style="background:${c}"></span>`).join('')}</div>
          <div class="list" style="margin-top:10px">${p.carList.map(c => `<div class="li"><span class="dot" style="background:${esc(c.color)}"></span><span class="grow">${esc(c.name)}</span><button class="btn small" data-a="towCar" data-uid="${c.uid}">Guinchar p/ casa</button><button class="btn small danger" data-a="rmCar" data-uid="${c.uid}">Remover</button></div>`).join('') || '<div class="empty">Sem veículos.</div>'}</div></div>
      </div>`,

    casa: () => {
      return `<div class="grid g2">
        <div class="card"><h3>🏠 Tipo de casa</h3><div class="row">${S.lists.houses.map(x => `<button class="btn ${p.tier === x.tier ? 'primary' : ''}" data-a="tier" data-t="${x.tier}">${esc(x.name)}</button>`).join('')}</div>
          <div class="small muted" style="margin-top:6px">Ao diminuir a casa, os móveis que ficarem do lado de fora vão para a mochila (ou para a porta).</div></div>
        <div class="card"><h3>🚪 Porta</h3><div class="row"><span>${p.houseState.locked ? '🔒 Trancada' : '🔓 Destrancada'}</span><button class="btn" data-a="lock">${p.houseState.locked ? 'Destrancar' : 'Trancar'}</button></div></div>
        <div class="card"><h3>🎨 Cor das paredes</h3><div class="row">${S.lists.walls.map(w => `<button class="btn small ${p.houseState.wall === w.id ? 'primary' : ''}" data-a="wall" data-w="${w.id}"><span class="dot" style="background:${w.color}"></span>${esc(w.name)}</button>`).join('')}</div></div>
        <div class="card"><h3>🪵 Piso</h3><div class="row">${S.lists.floors.map(f => `<button class="btn small ${p.houseState.floor === f.id ? 'primary' : ''}" data-a="floor" data-f="${f.id}">${esc(f.name)}</button>`).join('')}</div></div>
        <div class="card"><h3>📦 Móveis e encomendas</h3><div class="small muted">${p.placed} móveis na casa • ${p.boxes} encomenda(s) na porta • ${p.deliveries} a caminho</div>
          <div class="row" style="margin-top:8px"><button class="btn" data-a="starter">Recolocar móveis iniciais</button><button class="btn" data-a="boxes">Limpar encomendas</button><button class="btn danger" data-a="clearHouse">Esvaziar a casa</button></div></div>
      </div>`;
    },

    acoes: () => {
      const online = others.filter(o => o.online && o.id !== p.id);
      return `<div class="grid g2">
        <div class="card"><h3>✨ Teletransportar</h3>${p.online ? `<div class="row"><select class="input grow" id="tpSel" style="width:auto">${S.lists.dests.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}${online.length ? `<optgroup label="Até um jogador">${online.map(o => `<option value="player:${o.id}">👤 ${esc(o.name)}</option>`).join('')}</optgroup>` : ''}</select><button class="btn primary" data-a="tp">Teletransportar</button></div>
          <div class="row" style="margin-top:8px"><input class="input num" id="tpX" type="number" placeholder="x"><input class="input num" id="tpZ" type="number" placeholder="z"><button class="btn" data-a="tpXY">Ir para coordenadas</button></div>` : '<div class="small muted">O jogador precisa estar online.</div>'}</div>
        <div class="card"><h3>❤️ Necessidades</h3><div class="fields">${Object.keys(NEED_LABEL).map(k => `<div><label class="f">${NEED_LABEL[k]}</label><input class="input" type="number" min="0" max="100" id="nd-${k}" value="${Math.round(p.needs[k])}"></div>`).join('')}</div>
          <div class="row" style="margin-top:10px"><button class="btn good" data-a="fill">Encher tudo</button><button class="btn" data-a="setNeeds">Salvar valores</button>${p.sleeping ? '<button class="btn" data-a="wake">Acordar</button>' : ''}</div></div>
        <div class="card"><h3>🏆 Conquistas</h3><div class="small muted">${p.ach}/${p.achTotal} desbloqueadas.</div><div class="row" style="margin-top:8px"><button class="btn" data-a="unlockAch">Liberar todas (com os prêmios)</button><button class="btn" data-a="resetAch">Zerar conquistas</button></div></div>
        <div class="card"><h3>🔴 Live</h3>${p.liveInfo ? `<div>${esc(p.liveInfo.game)} • ${num(p.liveInfo.viewers)} espectadores</div><div class="row" style="margin-top:8px"><button class="btn danger" data-a="endLive">Encerrar a live</button></div>` : '<div class="small muted">Não está ao vivo agora.</div>'}</div>
        <div class="card"><h3>📶 Plano de internet</h3><div class="row">${S.lists.nets.map(n => `<button class="btn small ${p.net === n.id ? 'primary' : ''}" data-a="net" data-n="${n.id}">${esc(n.name)}</button>`).join('')}</div></div>
        <div class="card"><h3>📩 Mensagem privada</h3><div class="row"><input class="input grow" id="pmMsg" maxlength="300" placeholder="Aparece só na tela deste jogador"><button class="btn primary" data-a="msg" ${p.online ? '' : 'disabled'}>Enviar</button></div>${p.online ? '' : '<div class="small muted" style="margin-top:6px">O jogador precisa estar online.</div>'}</div>
      </div>`;
    },

    moder: () => `<div class="grid g2">
        <div class="card"><h3>👢 Expulsar</h3><div class="row"><input class="input grow" id="kickR" placeholder="Motivo (opcional)"><button class="btn warn" data-a="kick" ${p.online ? '' : 'disabled'}>Expulsar</button></div>${p.online ? '' : '<div class="small muted" style="margin-top:6px">Não está online.</div>'}</div>
        <div class="card"><h3>🔇 Silenciar no chat</h3>${p.mutedUntil ? `<div class="warn">Silenciado até ${dt(p.mutedUntil)}</div><button class="btn" data-a="unmute" style="margin-top:8px">Tirar o silêncio</button>`
          : `<div class="row">${[[10, '10 min'], [60, '1 hora'], [1440, '1 dia'], [10080, '7 dias']].map(([m, l]) => `<button class="btn small" data-a="mute" data-m="${m}">${l}</button>`).join('')}</div>`}</div>
        <div class="card"><h3>🚫 Banir</h3>${p.banned ? `<div class="bad">Banido: ${esc(p.banned.reason || 'sem motivo')}</div><button class="btn good" data-a="unban" style="margin-top:8px">Desbanir</button>`
          : `<input class="input" id="banR" placeholder="Motivo (aparece para o jogador)"><label class="check" style="margin-top:8px"><input type="checkbox" id="banIp"> Bloquear também o IP (${esc(p.ip || 'desconhecido')})</label><div style="margin-top:8px"><button class="btn danger" data-a="ban">Banir</button></div>`}</div>
        <div class="card"><h3>✏️ Nome</h3><div class="row"><input class="input grow" id="newName" maxlength="16" value="${esc(p.name)}"><button class="btn" data-a="rename">Renomear</button></div></div>
        <div class="card"><h3>🔑 Senha</h3><div class="row"><input class="input grow" id="newPass" placeholder="Nova senha (mínimo 3)" autocomplete="off"><button class="btn" data-a="setPass">Trocar senha</button></div><div class="small muted" style="margin-top:6px">Use quando o jogador esquecer a senha.</div></div>
        <div class="card"><h3>📱 Sessões</h3><div class="small muted">Desconecta e obriga a entrar de novo com nome e senha em todos os aparelhos.</div><button class="btn" data-a="logoutAll" style="margin-top:8px">Encerrar sessões</button></div>
      </div>`,

    perigo: () => `<div class="card danger"><div class="list danger-list">
        <div class="li"><div><b>Resetar progresso</b><div class="small muted">Mantém nome e senha. Todo o resto volta ao começo (dinheiro, itens, canal, carros...).</div></div><button class="btn danger" data-a="reset">Resetar progresso</button></div>
        <div class="li"><div><b>Excluir conta</b><div class="small muted">Apaga o jogador, libera a casa e remove os veículos. Um backup é feito antes.</div></div><button class="btn danger" data-a="del">Excluir conta</button></div>
      </div></div>`,
  };

  el.addEventListener('input', e => { if (e.target.id === 'itQ') $('#itSel', el).innerHTML = itemOptions(e.target.value); });
  on(el, {
    tab: d => { tab = d.k; draw(); },
    reload: load,
    give: () => act('giveMoney', { amount: Math.abs(+val('#mAmt')) }, 'Dinheiro enviado! 💰'),
    take: () => act('giveMoney', { amount: -Math.abs(+val('#mAmt')) }, 'Dinheiro retirado.'),
    giveQ: d => act('giveMoney', { amount: +d.v }, `+${money(+d.v)} enviado!`),
    setMoney: () => act('setMoney', { value: val('#mAmt') }, 'Saldo definido.'),
    setCh: () => act('setChannel', { followers: val('#chF'), subs: val('#chS'), partner: $('#chP', el).checked }, 'Canal atualizado.'),
    setCoins: () => act('setCoins', { value: val('#coins') }, 'StreamCoins definidas.'),
    clearBills: () => act('clearBills', {}, n => `${n} conta(s) perdoada(s).`),
    clearLoan: () => act('clearLoan', {}, 'Empréstimo quitado.'),
    giveItem: () => { const it = val('#itSel'); if (!it) { toast('Escolha um item na lista.', 'bad'); return; } act('giveItem', { item: it, q: val('#itN') }, r => (r.door ? 'Item enviado (parte ficou na porta de casa).' : 'Item enviado! 🎁')); },
    rmItem: d => act('removeInvItem', { uid: d.uid }, 'Item retirado.'),
    clearInv: async () => { if (await confirmBox(`Apagar TODOS os itens da mochila de ${esc(p.name)}?`, { danger: true, ok: 'Esvaziar' })) act('clearInv', {}, 'Mochila esvaziada.'); },
    allGames: () => act('giveGame', { game: '*' }, 'Todos os jogos liberados! 🎮'),
    giveGame: () => { const g = val('#gSel'); if (g) act('giveGame', { game: g }, 'Jogo enviado! 🎮'); },
    rmGame: d => act('removeGame', { game: d.g }, 'Jogo retirado.'),
    color: d => { carColor = d.c; $$('.swatch', el).forEach(s => s.classList.toggle('on', s.dataset.c === d.c)); },
    giveCar: () => act('giveCar', { car: val('#cSel'), color: carColor }, 'Veículo entregue na casa! 🚗'),
    towCar: d => act('towCar', { uid: d.uid }, 'Veículo guinchado para casa.'),
    rmCar: async d => { if (await confirmBox('Remover este veículo?', { danger: true, ok: 'Remover' })) act('removeCar', { uid: d.uid }, 'Veículo removido.'); },
    tier: async d => {
      if (+d.t < p.tier && !(await confirmBox('Diminuir a casa? Móveis que ficarem do lado de fora vão para a mochila ou para a porta.', { ok: 'Diminuir' }))) return;
      act('setHouse', { tier: +d.t }, r => (r.moved ? `Casa alterada. ${r.moved} móvel(is) foram guardados.` : 'Casa alterada! 🏠'));
    },
    lock: () => act('setHouse', { locked: !p.houseState.locked }, p.houseState.locked ? 'Porta destrancada.' : 'Porta trancada.'),
    wall: d => act('setHouse', { wall: d.w }, 'Paredes pintadas! 🎨'),
    floor: d => act('setHouse', { floor: d.f }, 'Piso trocado!'),
    starter: () => act('restoreStarter', {}, n => `${n} móveis iniciais colocados.`),
    boxes: () => act('clearBoxes', {}, n => `${n} encomenda(s) removida(s).`),
    clearHouse: async () => { if (await confirmBox(`Apagar TODOS os móveis da casa de ${esc(p.name)} (incluindo computadores)?`, { danger: true, ok: 'Esvaziar a casa' })) act('clearHouse', {}, n => `${n} móveis removidos.`); },
    tp: () => act('teleport', { to: val('#tpSel') }, 'Teletransportado! ✨'),
    tpXY: () => act('teleport', { to: 'xy', x: val('#tpX'), z: val('#tpZ') }, 'Teletransportado! ✨'),
    fill: () => act('fillNeeds', {}, 'Necessidades cheias! ❤️'),
    setNeeds: () => { const a = {}; for (const k of Object.keys(NEED_LABEL)) a[k] = val('#nd-' + k); act('setNeeds', a, 'Necessidades salvas.'); },
    wake: () => act('wake', {}, 'Jogador acordado.'),
    unlockAch: () => act('unlockAch', {}, 'Conquistas liberadas! 🏆'),
    resetAch: async () => { if (await confirmBox('Zerar todas as conquistas deste jogador? (os prêmios já recebidos não são tirados)', { ok: 'Zerar' })) act('resetAch', {}, 'Conquistas zeradas.'); },
    endLive: () => act('endLive', {}, 'Live encerrada.'),
    net: d => act('setNet', { plan: +d.n }, 'Plano de internet trocado.'),
    msg: () => { const t = val('#pmMsg').trim(); if (!t) { toast('Escreva a mensagem.', 'bad'); return; } act('message', { text: t }, 'Mensagem enviada! 📩'); },
    kick: () => act('kick', { reason: val('#kickR') }, 'Jogador expulso.'),
    mute: d => act('mute', { minutes: +d.m }, 'Jogador silenciado. 🔇'),
    unmute: () => act('unmute', {}, 'Silêncio retirado.'),
    ban: async () => { if (await confirmBox(`Banir ${esc(p.name)}? Ele será desconectado e não conseguirá entrar.`, { danger: true, ok: 'Banir' })) act('ban', { reason: val('#banR'), ip: $('#banIp', el).checked }, r => (r.ip ? `Banido (IP ${r.ip} bloqueado).` : 'Jogador banido. 🚫')); },
    unban: () => act('unban', {}, 'Jogador desbanido.'),
    rename: () => act('rename', { name: val('#newName') }, 'Nome alterado.'),
    setPass: () => { const v = val('#newPass'); if (v.length < 3) { toast('A senha precisa ter pelo menos 3 caracteres.', 'bad'); return; } act('setPassword', { pass: v }, 'Senha trocada! Avise o jogador.'); },
    logoutAll: () => act('logoutAll', {}, 'Sessões encerradas.'),
    reset: async () => { if (await confirmBox(`Resetar TODO o progresso de <b>${esc(p.name)}</b>?`, { danger: true, typed: 'RESETAR', ok: 'Resetar progresso' })) act('resetPlayer', {}, 'Progresso resetado.'); },
    del: async () => {
      if (!(await confirmBox(`Excluir a conta de <b>${esc(p.name)}</b> para sempre? (um backup é feito antes)`, { danger: true, typed: 'EXCLUIR', ok: 'Excluir conta' }))) return;
      if (await run('deletePlayer', { id }, 'Conta excluída.') !== undefined) { changed = true; close(); }
    },
  });
  await load();
}

// ---------------------------------------------------------------- casas
RENDER.plots = async (root, ctx) => {
  const draw = async () => {
    const r = await api('plots');
    if (!ctx.alive()) return;
    root.innerHTML = `<div class="hint">Cada servidor é uma cidade com até ${r.cap} pessoas e ${r.lots} lotes. Um servidor novo só abre quando não existe nenhum ou todos estão cheios, e fecha quando fica vazio. A casa acompanha o jogador, em qualquer lote. O chat é de cada servidor. Lives, X1, Tiro Certo, ranking e PIX funcionam entre todos.</div>
      ${r.servers.map(sh => `<div class="card"><div class="card-h"><h3>🌐 Servidor ${sh.id}</h3><span class="chip info">${sh.n}/${r.cap} pessoas</span></div>
        <div class="plots">${sh.plots.filter(x => x.owner).map(x => `<div class="plot"><span class="n">Lote ${x.i + 1}</span>
          <div class="row"><b>${esc(x.name)}</b>${x.live ? '<span class="chip live">AO VIVO</span>' : ''}</div>
          <div class="small muted">${esc(x.house)} • ${x.placed} móveis${x.boxes ? ` • ${x.boxes} encomenda(s)` : ''}</div>
          <div class="small">${x.locked ? '🔒 trancada' : '🔓 destrancada'} • porta ${x.door ? 'aberta' : 'fechada'}${x.tier >= 2 ? ` • portão ${x.garage ? 'aberto' : 'fechado'}` : ''}</div>
          <div class="row" style="margin-top:4px"><button class="btn small primary" data-a="open" data-id="${x.owner}">Abrir jogador</button><button class="btn small" data-a="door" data-s="${sh.id}" data-i="${x.i}" data-o="${x.door ? 0 : 1}">${x.door ? 'Fechar porta' : 'Abrir porta'}</button></div></div>`).join('')}</div></div>`).join('') || '<div class="empty">Nenhum servidor aberto: não tem ninguém online agora.</div>'}`;
  };
  on(root, {
    open: d => openPlayer(d.id, draw),
    door: async d => { if (await run('setDoor', { srv: +d.s, plot: +d.i, open: d.o === '1' }) !== undefined) draw(); },
  });
  await draw();
  every(6000, draw);
};

// ---------------------------------------------------------------- veículos
RENDER.cars = async (root, ctx) => {
  const draw = async () => {
    const cars = await api('cars');
    if (!ctx.alive()) return;
    root.innerHTML = `<div class="card"><div class="row"><span class="grow muted">${cars.length} veículo(s) na cidade.</span><button class="btn primary" data-a="give">➕ Dar veículo</button><button class="btn" data-a="towAll">🛻 Guinchar todos para casa</button></div></div>
      <div class="card" style="padding:0"><div class="table-wrap" style="border:none"><table><thead><tr><th>Veículo</th><th>Dono</th><th>Posição</th><th>Dirigindo agora</th><th></th></tr></thead><tbody>
      ${cars.map(c => `<tr><td><div class="row nowrap"><span class="dot" style="background:${esc(c.color)}"></span><b>${esc(c.name)}</b></div></td><td><a href="#" data-a="open" data-id="${c.owner}">${esc(c.ownerName)}</a></td>
        <td class="mono">x ${c.x} • z ${c.z}</td><td>${c.driver ? esc(c.driver) : '—'}</td>
        <td><div class="row nowrap"><button class="btn small" data-a="tow" data-uid="${c.uid}">Guinchar</button><button class="btn small danger" data-a="rm" data-uid="${c.uid}">Remover</button></div></td></tr>`).join('') || '<tr><td colspan="5"><div class="empty">Ninguém comprou veículo ainda.</div></td></tr>'}
      </tbody></table></div></div>`;
  };
  on(root, {
    open: d => openPlayer(d.id, draw),
    tow: async d => { if (await run('towCar', { uid: d.uid }, 'Veículo guinchado.') !== undefined) draw(); },
    rm: async d => { if (await confirmBox('Remover este veículo do dono?', { danger: true, ok: 'Remover' }) && await run('removeCar', { uid: d.uid }, 'Veículo removido.') !== undefined) draw(); },
    towAll: async () => { if (await run('towAllCars', {}, n => `${n} veículo(s) guinchados.`) !== undefined) draw(); },
    give: async () => {
      const players = await api('players');
      if (!players.length) { toast('Ainda não há jogadores.', 'bad'); return; }
      const v = await form('Dar veículo', [
        { key: 'id', label: 'Para quem', type: 'select', options: players.map(p => [p.id, p.name]) },
        { key: 'car', label: 'Modelo', type: 'select', options: S.lists.cars.map(c => [c.id, c.name]) },
        { key: 'color', label: 'Cor', type: 'select', options: S.lists.carColors.map((c, i) => [c, ['Vermelho', 'Azul', 'Branco', 'Preto', 'Amarelo', 'Verde', 'Roxo', 'Prata', 'Laranja', 'Ciano'][i] || c]) },
      ], 'Dar veículo');
      if (v && await run('giveCar', v, 'Veículo entregue! 🚗') !== undefined) draw();
    },
  });
  await draw();
  every(5000, draw);
};

// ---------------------------------------------------------------- lives
RENDER.lives = async (root, ctx) => {
  const draw = async () => {
    const lives = await api('lives');
    if (!ctx.alive()) return;
    root.innerHTML = `<div class="card"><div class="row"><span class="grow muted">${lives.length ? `${lives.length} live(s) acontecendo agora.` : 'Ninguém está ao vivo agora.'}</span><button class="btn danger" data-a="endAll" ${lives.length ? '' : 'disabled'}>🛑 Encerrar todas</button></div></div>
      <div class="lives">${lives.map(l => `<div class="card"><div class="card-h"><h3><span class="chip live">AO VIVO</span> ${esc(l.name)}</h3><span class="small muted">${dur(l.sec * 1000)}</span></div>
        <div class="small"><b>${esc(l.game)}</b> — “${esc(l.title)}”</div>
        <div class="mini-stats">${stat('Espectadores', num(l.viewers), `recorde ${num(l.peak)}`)}${stat('Animação', Math.round(l.hype * 50) + '%')}${stat('Qualidade', Math.round(l.q * 100) + '%')}</div>
        <div class="small muted">Ganhou nesta live: +${num(l.gained.f)} seguidores • +${l.gained.s} inscritos • ${money(l.gained.d + l.gained.ads)} • ${l.watchers} jogador(es) assistindo</div>
        <div class="livechat" style="margin-top:8px">${l.chat.map(c => `<div>${c.u ? `<b>${esc(c.u)}:</b> ` : ''}${esc(c.m)}</div>`).join('') || '<div class="muted">Chat vazio.</div>'}</div>
        <div class="row" style="margin-top:10px"><button class="btn small primary" data-a="boost" data-id="${l.id}" data-n="${esc(l.name)}">🚀 Mandar espectadores</button><button class="btn small" data-a="say" data-id="${l.id}" data-n="${esc(l.name)}">💬 Falar no chat</button><button class="btn small" data-a="open" data-id="${l.id}">Abrir jogador</button><button class="btn small danger" data-a="end" data-id="${l.id}" data-n="${esc(l.name)}">Encerrar</button></div>
      </div>`).join('')}</div>`;
  };
  on(root, {
    open: d => openPlayer(d.id, draw),
    boost: async d => {
      const v = await form(`🚀 Impulsionar a live de ${d.n}`, [
        { key: 'viewers', label: 'Espectadores extras (chegam como uma raid)', type: 'number', value: 100, min: 0 },
        { key: 'hype', label: 'Animação do chat (0 a 2)', type: 'number', value: 0.5, min: -2, max: 2 },
      ], 'Mandar');
      if (v && await run('liveBoost', { id: d.id, viewers: v.viewers, hype: v.hype }, 'Live impulsionada! 🚀') !== undefined) draw();
    },
    say: async d => {
      const v = await form(`💬 Mensagem no chat da live de ${d.n}`, [{ key: 'text', label: 'Mensagem (aparece como 🛡️ ADMIN)' }], 'Enviar');
      if (v && v.text.trim() && await run('liveSay', { id: d.id, text: v.text }, 'Mensagem enviada.') !== undefined) draw();
    },
    end: async d => { if (await confirmBox(`Encerrar a live de ${esc(d.n)}?`, { danger: true, ok: 'Encerrar' }) && await run('endLive', { id: d.id }, 'Live encerrada.') !== undefined) draw(); },
    endAll: async () => { if (await confirmBox('Encerrar TODAS as lives agora?', { danger: true, ok: 'Encerrar todas' }) && await run('endAllLives', {}, n => `${n} live(s) encerrada(s).`) !== undefined) draw(); },
  });
  await draw();
  every(3000, draw);
};

// ---------------------------------------------------------------- economia e preços
const KIND_TABS = [['item', '🛒 Itens das lojas'], ['game', '🎮 Jogos'], ['car', '🚗 Veículos'], ['house', '🏠 Casas'], ['net', '📶 Internet'], ['sponsor', '🤝 Patrocínios'], ['ach', '🏆 Conquistas'], ['rules', '⚙️ Regras e multiplicadores']];
const KIND_COLS = {
  item: [['price', 'Preço', 'R$'], ['off', 'À venda', 'bool']],
  game: [['price', 'Preço', 'R$'], ['pop', 'Popularidade (0 a 1, pode passar)', '']],
  car: [['price', 'Preço', 'R$'], ['max', 'Vel. máxima (m/s)', 'vel'], ['accel', 'Aceleração', '']],
  house: [['price', 'Preço da reforma', 'R$'], ['daily', 'Custo por conta', 'R$'], ['kwh', 'Energia por conta (kWh)', '']],
  net: [['daily', 'Preço por conta', 'R$'], ['down', 'Download (Mbps)', ''], ['up', 'Upload (Mbps)', '']],
  sponsor: [['bonus', 'Bônus ao assinar', 'R$'], ['perMin', 'R$ por minuto de live', 'R$'], ['minutes', 'Duração (min de live)', ''], ['min', 'Seguidores mínimos', '']],
  ach: [['reward', 'Recompensa', 'R$']],
};
const RULE_GROUPS = [
  ['mult', '✖️ Multiplicadores da economia', 'Multiplicam ganhos e gastos do jogo todo. 1 = normal, 2 = dobro, 0,5 = metade, 0 = desliga.'],
  ['lojas', '🛒 Lojas, entregas e mochila'], ['casa', '🏠 Casa e contas'], ['banco', '🏦 Banco'], ['lives', '🎥 Lives e canal'], ['vida', '❤️ Personagem'], ['veiculos', '🚗 Veículos'],
];
const RULE_INFO = {
  followersMult: ['mult', 'Seguidores ganhos nas lives'], donationsMult: ['mult', 'Valor das doações do chat'], adsMult: ['mult', 'Dinheiro dos anúncios'],
  subsMult: ['mult', 'Chance de ganhar inscritos'], jobsMult: ['mult', 'Pagamento dos serviços de PC (novos pedidos)'], miningMult: ['mult', 'Mineração de StreamCoin'],
  billsMult: ['mult', 'Contas da casa (aluguel, luz e internet)'], needsMult: ['mult', 'Velocidade da fome, sede, sono e higiene'],
  deliveryFee: ['lojas', 'Taxa de entrega (R$)'], deliverySeconds: ['lojas', 'Tempo de entrega (segundos)'], sellRate: ['lojas', 'Revenda na loja física (0,35 = 35% do preço)'],
  onlineSellRate: ['lojas', 'Revenda no site de usados (0,25 = 25%)'], bagSlots: ['lojas', 'Espaços na mochila'],
  paintPrice: ['casa', 'Pintura das paredes (R$)'], floorPrice: ['casa', 'Troca de piso (R$)'], kwhPrice: ['casa', 'Preço do kWh de energia (R$)'],
  netChangeFee: ['casa', 'Taxa para trocar o plano de internet (R$)'], billDueDays: ['casa', 'Dias para pagar as contas antes do corte'], billEveryDays: ['casa', 'De quantos em quantos dias as contas chegam'],
  loanMax: ['banco', 'Empréstimo máximo (R$)'], loanInterest: ['banco', 'Juros do empréstimo (0,25 = 25%)'], cryptoFee: ['banco', 'Taxa da CriptoBolsa em cada operação (0,03 = 3%)'],
  affiliateFollowers: ['lives', 'Seguidores para virar afiliado'], affiliateShare: ['lives', 'Parte que o afiliado recebe de anúncios e inscrições (0,5 = metade)'], partnerSubs: ['lives', 'Inscritos para virar parceiro'], partnerHours: ['lives', 'Horas de live para virar parceiro (relógio do jogo)'],
  partnerFollowers: ['lives', 'Seguidores para virar parceiro'], subPrice: ['lives', 'Preço da inscrição entre jogadores (R$)'], subPay: ['lives', 'Quanto cada inscrito novo paga na live (R$)'], subDaily: ['lives', 'Renda diária por inscrito (R$)'], jobOffersPerDay: ['lives', 'Pedidos novos de serviço de PC por dia'], sponsorCooldownDays: ['lives', 'Dias para a mesma marca fechar contrato de novo'], peripheralRange: ['lives', 'Distância máxima dos periféricos até o PC (metros)'],
  hospitalFee: ['vida', 'Conta do hospital ao desmaiar de fome/sede (R$)'], sleepPerSecond: ['vida', 'Energia recuperada por segundo dormindo'],
  towPrice: ['veiculos', 'Guincho (R$)'], carSellRate: ['veiculos', 'Revenda de veículos (0,45 = 45%)'], maxCars: ['veiculos', 'Máximo de veículos por jogador'],
};

RENDER.economy = async (root, ctx) => {
  let cat = await api('catalog');
  if (!ctx.alive()) return;
  const E = { tab: S.econTab || 'item', changes: {}, q: '', fcat: '' };
  const count = () => Object.values(E.changes).reduce((a, o) => a + (typeof o === 'object' ? Object.keys(o).length : 1), 0);
  const cell = (r, f, unit) => {
    const ch = E.changes[r.key] || {};
    const v = f in ch ? ch[f] : r.cur[f];
    if (unit === 'bool') return `<td class="r"><input type="checkbox" data-key="${esc(r.key)}" data-f="${f}" ${v ? '' : 'checked'} title="Marcado = à venda nas lojas"></td>`;
    const base = r.base[f];
    return `<td class="r"><input class="input sm" type="number" step="any" min="0" data-key="${esc(r.key)}" data-f="${f}" value="${v}">${r.cur[f] !== base ? `<div class="small muted">original: ${unit === 'R$' ? money(base) : base}</div>` : ''}${unit === 'vel' ? `<div class="small muted">${Math.round(v * 3.6)} km/h</div>` : ''}</td>`;
  };
  const rowChanged = r => KIND_COLS[E.tab].some(([f]) => { const ch = E.changes[r.key] || {}; const v = f in ch ? ch[f] : r.cur[f]; return v !== r.base[f]; });
  const table = () => {
    const k = E.tab;
    const cols = KIND_COLS[k];
    let rows = cat[k];
    if (k === 'item') {
      const q = E.q.trim().toLowerCase();
      rows = rows.filter(r => (!E.fcat || r.cat === E.fcat) && (!q || r.name.toLowerCase().includes(q)));
    }
    return `<div class="table-wrap scroll-y" style="max-height:62vh"><table><thead><tr><th>${KIND_TABS.find(x => x[0] === k)[1].replace(/^\S+\s/, '')}</th>${k === 'item' ? '<th>Categoria</th><th>Loja</th>' : ''}${k === 'game' ? '<th>Gênero</th>' : ''}${cols.map(c => `<th class="r">${c[1]}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr class="${rowChanged(r) ? 'changed' : ''}" data-row="${esc(r.key)}"><td>${r.icon ? r.icon + ' ' : ''}<b>${esc(r.name)}</b>${r.desc ? `<div class="small muted">${esc(r.desc)}</div>` : ''}</td>${k === 'item' ? `<td>${esc(r.catName)}</td><td class="small muted">${esc(r.shop)}</td>` : ''}${k === 'game' ? `<td class="small muted">${esc(r.genre)}</td>` : ''}${cols.map(([f, , u]) => cell(r, f, u)).join('')}</tr>`).join('') || `<tr><td colspan="9"><div class="empty">Nada encontrado.</div></td></tr>`}</tbody></table></div>`;
  };
  const rulesView = () => RULE_GROUPS.map(([g, title, help]) => {
    const rs = cat.rules.filter(r => (RULE_INFO[r.key] || ['lojas'])[0] === g);
    if (!rs.length) return '';
    return `<div class="card"><h3>${title}</h3>${help ? `<div class="small muted" style="margin:-4px 0 10px">${help}</div>` : ''}<div class="list">${rs.map(r => {
      const v = r.key in E.changes ? E.changes[r.key] : r.cur;
      return `<div class="li ${v !== r.base ? 'changed' : ''}" data-row="${r.key}" style="${v !== r.base ? 'background:rgba(145,70,255,.12)' : ''}"><div class="grow"><div class="t">${esc((RULE_INFO[r.key] || [0, r.key])[1])}</div><div class="small muted">original: ${r.base}${r.int ? ' • número inteiro' : ''} • de ${r.min} até ${num(r.max)}</div></div>
        ${g === 'mult' ? [0.5, 1, 2, 5].map(m => `<button class="btn small ${v === m ? 'primary' : ''}" data-a="preset" data-k="${r.key}" data-v="${m}">${String(m).replace('.', ',')}×</button>`).join('') : ''}
        <input class="input sm" style="width:120px" type="number" step="any" data-rule="${r.key}" value="${v}"></div>`;
    }).join('')}</div></div>`;
  }).join('');
  const draw = () => {
    const k = E.tab;
    const n = count();
    const cats = k === 'item' ? [...new Map(cat.item.map(r => [r.cat, r.catName])).entries()] : [];
    root.innerHTML = `<div class="hint">💡 Os preços novos valem na hora para todo mundo (lojas, celular e computador do jogo). Valores alterados ficam destacados; clique em “Salvar alterações” para aplicar. ${cat.count ? `<b>${cat.count}</b> valor(es) diferentes do original no momento.` : 'Tudo está com os valores originais.'}</div>
      <div class="tabs">${KIND_TABS.map(([id, l]) => `<div class="tab ${k === id ? 'on' : ''}" data-a="tab" data-k="${id}">${l}</div>`).join('')}</div>
      <div class="card"><div class="row">
        ${k === 'item' ? `<input class="input" id="eq" placeholder="🔎 Buscar item..." value="${esc(E.q)}" style="max-width:220px"><select class="input" id="ecat" style="width:auto"><option value="">Todas as categorias</option>${cats.map(([c, nm]) => `<option value="${c}" ${E.fcat === c ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select>` : ''}
        ${k !== 'rules' ? `<span class="small muted">Reajustar ${k === 'item' && E.fcat ? 'esta categoria' : 'tudo'} em</span><input class="input num" id="pct" type="number" value="10" style="width:80px"><span class="small muted">%</span><button class="btn small" data-a="scale">Aplicar reajuste</button>` : ''}
        <span class="grow"></span>
        <button class="btn" data-a="discard" ${n ? '' : 'disabled'}>Descartar</button>
        <button class="btn primary" data-a="save" ${n ? '' : 'disabled'}>💾 Salvar alterações${n ? ` (${n})` : ''}</button>
      </div></div>
      ${k === 'rules' ? rulesView() : `<div class="card" style="padding:0">${table()}</div>`}
      <div class="row"><button class="btn small" data-a="resetKind">↩️ Restaurar originais desta aba</button><button class="btn small danger" data-a="resetAll">↩️ Restaurar TODOS os preços e regras originais</button></div>`;
  };
  const setChange = (key, f, v, cur) => {
    if (E.tab === 'rules') { if (v === cur) delete E.changes[key]; else E.changes[key] = v; return; }
    const o = E.changes[key] ||= {};
    if (v === cur) delete o[f]; else o[f] = v;
    if (!Object.keys(o).length) delete E.changes[key];
  };
  const refreshBar = () => {
    const n = count();
    const sv = $('[data-a="save"]', root), ds = $('[data-a="discard"]', root);
    if (sv) { sv.disabled = !n; sv.textContent = `💾 Salvar alterações${n ? ` (${n})` : ''}`; }
    if (ds) ds.disabled = !n;
  };
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'eq') { E.q = t.value; const tb = $('.table-wrap', root); if (tb) tb.outerHTML = table(); return; }
    if (t.dataset.rule) {
      const r = cat.rules.find(x => x.key === t.dataset.rule);
      if (t.value === '') return;
      setChange(r.key, null, Number(t.value), r.cur);
      refreshBar();
      return;
    }
    if (t.dataset.key && t.type !== 'checkbox') {
      const r = cat[E.tab].find(x => x.key === t.dataset.key);
      if (t.value === '') return;
      setChange(r.key, t.dataset.f, Number(t.value), r.cur[t.dataset.f]);
      t.closest('tr').classList.toggle('changed', rowChanged(r));
      refreshBar();
    }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'ecat') { E.fcat = t.value; draw(); return; }
    if (t.dataset.key && t.type === 'checkbox') {
      const r = cat[E.tab].find(x => x.key === t.dataset.key);
      setChange(r.key, 'off', !t.checked, r.cur.off);
      t.closest('tr').classList.toggle('changed', rowChanged(r));
      refreshBar();
    }
  });
  on(root, {
    tab: async d => {
      if (count() && !(await confirmBox('Você tem alterações não salvas nesta aba. Descartar e trocar de aba?', { ok: 'Descartar' }))) return;
      E.tab = S.econTab = d.k; E.changes = {}; draw();
    },
    discard: () => { E.changes = {}; draw(); },
    preset: d => { const r = cat.rules.find(x => x.key === d.k); setChange(r.key, null, +d.v, r.cur); draw(); },
    save: async () => {
      const r = await run('setPrices', { kind: E.tab, changes: E.changes }, 'Alterações salvas e enviadas para todos! ✅');
      if (r !== undefined) { cat = r; E.changes = {}; draw(); }
    },
    scale: async () => {
      const pct = +$('#pct', root).value;
      if (!pct) { toast('Digite uma porcentagem (ex.: 10 ou -20).', 'bad'); return; }
      const what = E.tab === 'item' && E.fcat ? `os itens da categoria “${esc(cat.item.find(x => x.cat === E.fcat).catName)}”` : `todos os valores da aba “${KIND_TABS.find(x => x[0] === E.tab)[1]}”`;
      if (!(await confirmBox(`${pct > 0 ? 'Aumentar' : 'Diminuir'} ${what} em ${Math.abs(pct)}%?${count() ? ' (as alterações não salvas serão descartadas)' : ''}`, { ok: 'Aplicar reajuste' }))) return;
      const r = await run('scalePrices', { kind: E.tab, percent: pct, cat: E.tab === 'item' ? E.fcat : undefined }, 'Reajuste aplicado! ✅');
      if (r !== undefined) { cat = r; E.changes = {}; draw(); }
    },
    resetKind: async () => {
      if (!(await confirmBox(`Voltar todos os valores da aba “${KIND_TABS.find(x => x[0] === E.tab)[1]}” para o original?`, { ok: 'Restaurar' }))) return;
      const r = await run('resetPrices', { kind: E.tab }, 'Valores originais restaurados.');
      if (r !== undefined) { cat = r; E.changes = {}; draw(); }
    },
    resetAll: async () => {
      if (!(await confirmBox('Voltar TODOS os preços, regras e multiplicadores do jogo para o original?', { danger: true, ok: 'Restaurar tudo' }))) return;
      const r = await run('resetPrices', { kind: 'all' }, 'Tudo voltou ao original.');
      if (r !== undefined) { cat = r; E.changes = {}; draw(); }
    },
  });
  draw();
};

// ---------------------------------------------------------------- mundo
RENDER.world = async (root, ctx) => {
  let o = await api('overview');
  if (!ctx.alive()) return;
  const games = S.lists.games;
  let hot = new Set(o.trends.hot), cold = new Set(o.trends.cold);
  const draw = () => {
    root.innerHTML = `<div class="grid g2">
      <div class="card"><h3>🕐 Horário da cidade</h3>
        <div style="font-size:30px;font-weight:800" id="wclock">Dia ${o.day} • ${o.time}</div><div class="small muted" id="wfrozen">${o.frozen ? '⏸️ tempo congelado' : `1 dia do jogo = ${o.dayMinutes} minutos reais`}</div>
        <div class="row" style="margin-top:12px">${[['🌅 Manhã', 7], ['☀️ Meio-dia', 12], ['🌇 Fim de tarde', 18], ['🌙 Noite', 21], ['🌌 Madrugada', 2]].map(([l, hr]) => `<button class="btn small" data-a="setH" data-h="${hr}">${l}</button>`).join('')}</div>
        <div class="row" style="margin-top:10px"><input class="input num" id="th" type="number" min="0" max="23" placeholder="hora" style="width:80px"><span>:</span><input class="input num" id="tm" type="number" min="0" max="59" placeholder="min" style="width:80px"><button class="btn" data-a="setTime">Definir horário</button></div>
        <div class="sep"></div>
        <div class="row"><button class="btn primary" data-a="skip">⏭️ Pular para o próximo dia</button><button class="btn" data-a="day">📅 Definir número do dia</button></div>
        <div class="small muted" style="margin-top:6px">Pular o dia gera as contas do dia, novos pedidos de serviço e novas tendências.</div>
        <div class="sep"></div>
        <div class="row"><button class="toggle ${o.frozen ? 'on' : ''}" data-a="freeze" aria-label="Congelar tempo"></button><span>Congelar o tempo</span></div>
        <div class="row" style="margin-top:10px"><span class="small muted">Duração de 1 dia do jogo:</span><input class="input num" id="dl" type="number" min="1" max="1440" value="${o.dayMinutes}" style="width:90px"><span class="small muted">minutos reais</span><button class="btn small" data-a="dayLen">Salvar</button></div>
      </div>
      <div class="card"><h3>📈 StreamCoin (mercado de cripto)</h3>
        <div style="font-size:30px;font-weight:800" id="wcoin">${money(o.crypto)}</div>
        <div class="row" style="margin-top:12px"><input class="input num" id="cp" type="number" min="5" max="5000" value="${o.crypto}"><button class="btn" data-a="setCoin">Definir preço</button></div>
        <div class="row" style="margin-top:10px"><button class="btn good" data-a="up">🚀 Disparar alta</button><button class="btn danger" data-a="down">📉 Provocar queda</button><button class="btn" data-a="resetCoin">↩️ Resetar mercado</button></div>
        <div class="small muted" style="margin-top:6px">O preço é o mesmo para todos os jogadores (entre R$ 5 e R$ 5.000).</div>
      </div></div>
      <div class="card"><div class="card-h"><h3>🔥 Jogos em alta e em baixa hoje</h3><button class="btn small" data-a="randT">🎲 Sortear</button><button class="btn small primary" data-a="saveT">💾 Salvar tendências</button></div>
        <div class="small muted" style="margin-bottom:8px">Clique num jogo para trocar: normal → 🔥 em alta (+50% de público) → ❄️ em baixa (-30%) → normal.</div>
        <div class="row">${games.map(g => `<button class="btn small ${hot.has(g.id) ? 'warn' : cold.has(g.id) ? 'primary' : ''}" data-a="trend" data-g="${g.id}">${hot.has(g.id) ? '🔥 ' : cold.has(g.id) ? '❄️ ' : ''}${esc(g.name)}</button>`).join('')}</div></div>`;
  };
  const refresh = async () => {
    o = await api('overview');
    if (!ctx.alive()) return;
    const c = $('#wclock', root);
    if (c) { c.textContent = `Dia ${o.day} • ${o.time}`; $('#wfrozen', root).textContent = o.frozen ? '⏸️ tempo congelado' : `1 dia do jogo = ${o.dayMinutes} minutos reais`; $('#wcoin', root).textContent = money(o.crypto); $('[data-a="freeze"]', root).classList.toggle('on', o.frozen); }
  };
  on(root, {
    setH: async d => { if (await run('setTime', { hour: +d.h, minute: 0 }, `Horário: ${String(d.h).padStart(2, '0')}:00`) !== undefined) refresh(); },
    setTime: async () => { const hr = $('#th', root).value, mi = $('#tm', root).value || 0; if (hr === '') { toast('Digite a hora.', 'bad'); return; } if (await run('setTime', { hour: hr, minute: mi }, 'Horário definido.') !== undefined) refresh(); },
    skip: async () => { if (await confirmBox('Pular para as 07:00 do próximo dia? As contas do dia são geradas para quem está online.', { ok: 'Pular dia' }) && await run('skipDay', {}, 'Novo dia! ☀️') !== undefined) setTimeout(refresh, 400); },
    day: async () => { const v = await form('Definir número do dia', [{ key: 'day', label: 'Dia', type: 'number', value: o.day, min: 1 }], 'Definir'); if (v && await run('setDay', v, 'Dia definido.') !== undefined) refresh(); },
    freeze: async () => { if (await run('freeze', { on: !o.frozen }, !o.frozen ? 'Tempo congelado ⏸️' : 'O tempo voltou a passar ▶️') !== undefined) refresh(); },
    dayLen: async () => { if (await run('setDayLength', { minutes: $('#dl', root).value }, 'Duração do dia salva.') !== undefined) refresh(); },
    setCoin: async () => { if (await run('setCrypto', { price: $('#cp', root).value }, 'Preço da StreamCoin definido.') !== undefined) refresh(); },
    up: () => run('cryptoEvent', { dir: 'up' }, 'Alta disparada! 🚀 (dura cerca de 1 minuto)'),
    down: () => run('cryptoEvent', { dir: 'down' }, 'Queda provocada! 📉 (dura cerca de 1 minuto)'),
    resetCoin: async () => { if (await confirmBox('Resetar o mercado da StreamCoin (preço e histórico)?', { ok: 'Resetar' }) && await run('cryptoReset', {}, 'Mercado resetado.') !== undefined) refresh(); },
    trend: d => {
      if (hot.has(d.g)) { hot.delete(d.g); cold.add(d.g); } else if (cold.has(d.g)) cold.delete(d.g); else hot.add(d.g);
      draw();
    },
    saveT: () => run('setTrends', { hot: [...hot], cold: [...cold] }, 'Tendências salvas! 🔥'),
    randT: async () => { const r = await run('randomTrends', {}, 'Novas tendências sorteadas!'); if (r !== undefined) { hot = new Set(r.hot); cold = new Set(r.cold); draw(); } },
  });
  draw();
  every(2000, refresh);
};

// ---------------------------------------------------------------- chat e moderação
RENDER.chat = async (root, ctx) => {
  const [words, bans, ov] = await Promise.all([api('badWords'), api('bans'), api('overview')]);
  if (!ctx.alive()) return;
  const servers = ov.servers;
  let lastSig = '';
  root.innerHTML = `<div class="grid g2">
    <div class="card"><h3>📢 Aviso para todos</h3><textarea class="input" id="an" maxlength="300" placeholder="Ex.: Evento na praça às 20h!"></textarea>
      <div class="row" style="margin-top:8px"><label class="check"><input type="checkbox" id="anBig"> Faixa grande no meio da tela</label><span class="grow"></span><button class="btn primary" data-a="announce">Enviar aviso</button></div></div>
    <div class="card"><h3>💬 Falar no chat como ADMIN</h3><div class="row"><select class="input" id="saySrv" style="width:auto"><option value="">Todos os servidores</option>${servers.map(s => `<option value="${s.id}">Servidor ${s.id}</option>`).join('')}</select><input class="input grow" id="say" maxlength="200" placeholder="Mensagem no chat"><button class="btn primary" data-a="say">Enviar</button></div>
      <div class="sep"></div><h3>🧹 Limpar o chat</h3><div class="row"><button class="btn" data-a="clear">Limpar a tela de todos</button><button class="btn danger" data-a="clearAll">Limpar telas + histórico</button></div></div>
  </div>
  <div class="card"><div class="card-h"><h3>📜 Histórico do chat (cidade e lives)</h3><label class="check small"><input type="checkbox" id="auto" checked> rolar sozinho</label></div>
    <div class="chatlog" id="log"><div class="empty">Carregando...</div></div>
    <div class="small muted" style="margin-top:6px">Passe o mouse (ou toque) numa mensagem para silenciar, expulsar ou banir quem escreveu.</div></div>
  <div class="grid g2">
    <div class="card"><h3>🤬 Palavras bloqueadas</h3><div class="small muted" style="margin-bottom:6px">Separe por vírgula ou uma por linha. Elas viram ***** no chat da cidade e das lives.</div>
      <textarea class="input" id="bw" style="min-height:120px">${esc(words.join(', '))}</textarea><div style="margin-top:8px"><button class="btn primary" data-a="words">Salvar palavras</button></div></div>
    <div class="card"><h3>🚫 Banidos</h3><div id="bans"></div>
      <div class="sep"></div><h3>Bloquear um IP</h3><div class="row"><input class="input grow" id="ipIn" placeholder="ex.: 177.10.20.30"><input class="input grow" id="ipR" placeholder="Motivo (opcional)"><button class="btn danger" data-a="banIp">Bloquear</button></div></div>
  </div>`;
  const drawBans = b => {
    $('#bans', root).innerHTML = `<div class="list">${b.players.map(p => `<div class="li"><span class="grow"><b>${esc(p.name)}</b> <span class="small muted">${esc(p.reason || 'sem motivo')} • ${dt(p.at)}</span></span><button class="btn small good" data-a="unban" data-id="${p.id}">Desbanir</button></div>`).join('')}
      ${b.ips.map(x => `<div class="li"><span class="grow"><span class="mono">${esc(x.ip)}</span> <span class="small muted">${esc(x.name ? x.name + ' • ' : '')}${esc(x.reason || '')} • ${dt(x.at)}</span></span><button class="btn small good" data-a="unbanIp" data-ip="${esc(x.ip)}">Liberar IP</button></div>`).join('')}
      ${!b.players.length && !b.ips.length ? '<div class="empty">Ninguém banido. 😇</div>' : ''}</div>`;
  };
  drawBans(bans);
  const load = async () => {
    const log = await api('chatLog');
    const sig = log.length + ':' + (log.length ? log[log.length - 1].at : 0);
    if (!ctx.alive() || sig === lastSig) return;
    lastSig = sig;
    const box = $('#log', root);
    box.innerHTML = log.map(l => `<div class="cline ${l.id ? '' : 'adm'}"><span class="tm">${hms(l.at)}</span><span class="grow"><b>${esc(l.name)}</b>${l.live ? ` <span class="chip info">live de ${esc(l.live)}</span>` : l.srv ? ` <span class="chip">servidor ${l.srv}</span>` : ''}: ${esc(l.text)}</span>
      ${l.id ? `<span class="acts"><button class="btn small" data-a="mute" data-id="${l.id}" data-n="${esc(l.name)}">🔇 10 min</button><button class="btn small" data-a="kick" data-id="${l.id}" data-n="${esc(l.name)}">Expulsar</button><button class="btn small danger" data-a="ban" data-id="${l.id}" data-n="${esc(l.name)}">Banir</button></span>` : ''}</div>`).join('') || '<div class="empty">Ninguém falou nada ainda.</div>';
    if ($('#auto', root).checked) box.scrollTop = box.scrollHeight;
  };
  const reloadBans = async () => drawBans(await api('bans'));
  on(root, {
    announce: async () => { const t = $('#an', root).value.trim(); if (!t) { toast('Escreva o aviso.', 'bad'); return; } if (await run('announce', { text: t, big: $('#anBig', root).checked }, 'Aviso enviado! 📢') !== undefined) { $('#an', root).value = ''; load(); } },
    say: async () => { const t = $('#say', root).value.trim(); if (!t) return; if (await run('sayChat', { text: t, srv: $('#saySrv', root).value || null }) !== undefined) { $('#say', root).value = ''; load(); } },
    clear: () => run('clearChat', { log: false }, 'Chat limpo na tela de todos.'),
    clearAll: async () => { if (await confirmBox('Limpar o chat de todos e apagar o histórico aqui do painel?', { ok: 'Limpar tudo' }) && await run('clearChat', { log: true }, 'Chat e histórico limpos.') !== undefined) { lastSig = ''; load(); } },
    words: () => run('setBadWords', { words: $('#bw', root).value }, w => `${w.length} palavra(s) bloqueada(s).`),
    mute: d => run('mute', { id: d.id, minutes: 10 }, `${d.n} silenciado por 10 minutos.`),
    kick: async d => { if (await confirmBox(`Expulsar ${esc(d.n)}?`, { ok: 'Expulsar', danger: true })) run('kick', { id: d.id, reason: 'comportamento no chat' }, `${d.n} expulso.`); },
    ban: async d => {
      const v = await form(`Banir ${d.n}`, [{ key: 'reason', label: 'Motivo', value: 'comportamento no chat' }, { key: 'ip', label: 'Bloquear também o IP', type: 'check' }], 'Banir', { danger: true });
      if (v && await run('ban', { id: d.id, reason: v.reason, ip: v.ip }, `${d.n} banido.`) !== undefined) reloadBans();
    },
    unban: async d => { if (await run('unban', { id: d.id }, 'Desbanido.') !== undefined) reloadBans(); },
    unbanIp: async d => { if (await run('unbanIp', { ip: d.ip }, 'IP liberado.') !== undefined) reloadBans(); },
    banIp: async () => { const ip = $('#ipIn', root).value.trim(); if (!ip) { toast('Digite o IP.', 'bad'); return; } if (await run('banIp', { ip, reason: $('#ipR', root).value }, 'IP bloqueado.') !== undefined) { $('#ipIn', root).value = ''; reloadBans(); } },
  });
  $('#say', root).onkeydown = e => { if (e.key === 'Enter') $('[data-a="say"]', root).click(); };
  await load();
  every(2500, load);
};

// ---------------------------------------------------------------- servidor
RENDER.server = async (root, ctx) => {
  const [cfg, o, backups] = await Promise.all([api('getConfig'), api('overview'), api('backups')]);
  if (!ctx.alive()) return;
  root.innerHTML = `
    ${o.pending ? `<div class="banner warn">⏳ O servidor ${o.pending.kind === 'restart' ? 'vai reiniciar' : 'vai desligar'} em <b data-cd="${o.pending.at}">…</b><span class="grow"></span><button class="btn small" data-a="cancel">Cancelar</button></div>` : ''}
    <div class="grid g2">
      <div class="card"><h3>🔄 Reiniciar ou desligar</h3>
        <div class="row"><span class="small muted">Quando:</span><select class="input" id="when" style="width:auto">${[[0, 'Agora'], [30, 'Em 30 segundos'], [60, 'Em 1 minuto'], [120, 'Em 2 minutos'], [300, 'Em 5 minutos'], [600, 'Em 10 minutos']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        <div class="row" style="margin-top:10px"><button class="btn warn" data-a="restart" ${S.supervised ? '' : 'disabled'}>🔄 Reiniciar servidor</button><button class="btn danger" data-a="shutdown">🔌 Desligar servidor</button></div>
        <div class="small muted" style="margin-top:8px">Reiniciar salva o mundo, desliga e liga de novo sozinho (os jogadores voltam automaticamente). Com tempo marcado, todo mundo recebe avisos de contagem regressiva. Desligar fecha o servidor de vez: para ligar de novo, abra o INICIAR-SERVIDOR.bat.</div>
        ${S.supervised ? '' : '<div class="banner bad" style="margin-top:8px">O servidor não foi aberto pelo INICIAR-SERVIDOR.bat, então o reinício automático não está disponível.</div>'}
      </div>
      <div class="card"><h3>🚪 Entrada de jogadores</h3>
        <div class="row"><button class="toggle ${o.maintenance ? 'on' : ''}" data-a="maint"></button><div class="grow"><b>Modo manutenção</b><div class="small muted">Ninguém consegue entrar no jogo (quem já está jogando pode ser desconectado).</div></div></div>
        <div class="row" style="margin-top:12px"><button class="toggle ${o.closedReg ? '' : 'on'}" data-a="reg"></button><div class="grow"><b>Cadastro de novos personagens ${o.closedReg ? 'fechado' : 'aberto'}</b><div class="small muted">Quando fechado, só quem já tem conta consegue entrar.</div></div></div>
      </div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>⚙️ Configurações do servidor</h3>
        <label class="f">Nome do servidor</label><input class="input" id="cName" maxlength="40" value="${esc(cfg.nomeDoServidor)}">
        <label class="f">Senha para entrar no jogo (deixe vazio para não pedir)</label><input class="input" id="cPass" maxlength="64" value="${esc(cfg.senhaDoServidor)}" autocomplete="off">
        <div class="fields"><div><label class="f">Minutos reais por dia do jogo</label><input class="input" id="cDay" type="number" min="1" max="1440" value="${cfg.minutosReaisPorDiaNoJogo}"></div>
          <div><label class="f">Dinheiro inicial (novos jogadores)</label><input class="input" id="cMoney" type="number" min="0" value="${cfg.dinheiroInicial}"></div>
          <div><label class="f">Porta (precisa reiniciar)</label><input class="input" id="cPort" type="number" min="1" max="65535" value="${cfg.porta}"></div></div>
        <label class="check" style="margin-top:10px"><input type="checkbox" id="cLocal" ${cfg.adminSomenteLocal ? 'checked' : ''}> Painel do administrador só no computador do servidor</label>
        <div class="small muted" style="margin-top:4px">Com essa opção, o painel não abre pelo celular, pela rede nem pelo túnel.</div>
        <div style="margin-top:12px"><button class="btn primary" data-a="saveCfg">💾 Salvar configurações</button></div></div>
      <div class="card"><h3>🔑 Senha do painel</h3>
        <label class="f">Nova senha (mínimo 6 caracteres)</label><input class="input" id="ap1" type="password" autocomplete="new-password">
        <label class="f">Repita a nova senha</label><input class="input" id="ap2" type="password" autocomplete="new-password">
        <div style="margin-top:12px"><button class="btn primary" data-a="adminPass">Trocar senha do painel</button></div>
        <div class="small muted" style="margin-top:8px">A senha fica no config.json (campo "senhaAdmin"). Se esquecer, abra esse arquivo no Bloco de Notas.</div></div>
    </div>
    <div class="card"><div class="card-h"><h3>💾 Salvamento e backups</h3><button class="btn" data-a="save">Salvar agora</button><button class="btn" data-a="backup">🗂️ Criar backup</button><button class="btn" data-a="export">⬇️ Baixar mundo atual</button><button class="btn" data-a="import">⬆️ Carregar mundo (.json)</button><input type="file" id="impFile" accept=".json,application/json" class="hidden"></div>
      <div class="small muted" style="margin-bottom:10px">O mundo é salvo sozinho a cada 30 segundos. Backups ficam na pasta data\\backups (os 40 mais novos). Antes de ações perigosas um backup é criado automaticamente.</div>
      <div class="table-wrap scroll-y" style="max-height:360px"><table><thead><tr><th>Backup</th><th>Data</th><th class="r">Tamanho</th><th></th></tr></thead><tbody>
        ${backups.map(b => `<tr><td class="mono">${esc(b.file)}</td><td>${dt(b.at)}</td><td class="r">${bytes(b.size)}</td><td><div class="row nowrap"><button class="btn small" data-a="dl" data-f="${esc(b.file)}">Baixar</button><button class="btn small warn" data-a="restore" data-f="${esc(b.file)}">Restaurar</button><button class="btn small danger" data-a="delB" data-f="${esc(b.file)}">Apagar</button></div></td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">Nenhum backup ainda.</div></td></tr>'}
      </tbody></table></div></div>
    <div class="card danger"><h3>☠️ Zona de perigo</h3><div class="list danger-list">
      <div class="li"><div><b>Resetar o progresso de TODOS</b><div class="small muted">Todos voltam ao começo, mantendo nome, senha e casa.</div></div><button class="btn danger" data-a="resetAll">Resetar todos</button></div>
      <div class="li"><div><b>Excluir TODOS os jogadores</b><div class="small muted">Apaga todas as contas e libera todas as casas. Preços, banidos e configurações continuam.</div></div><button class="btn danger" data-a="delAll">Excluir todos</button></div>
      <div class="li"><div><b>Resetar o MUNDO inteiro</b><div class="small muted">Apaga todas as contas e recomeça a cidade do zero (dia 1, mercado novo).</div></div><button class="btn danger" data-a="resetWorld">Resetar mundo</button></div>
    </div><div class="small muted" style="margin-top:8px">Todas essas ações criam um backup antes, então dá para desfazer em “Restaurar”.</div></div>`;
  tickCountdowns(root);
  every(1000, () => tickCountdowns(root));
  const when = () => +$('#when', root).value;
  on(root, {
    cancel: async () => { if (await run('cancelPending', {}, 'Agendamento cancelado.') !== undefined) go('server'); },
    restart: async () => { const s = when(); if (await confirmBox(s ? `Reiniciar o servidor daqui a ${s >= 60 ? s / 60 + ' minuto(s)' : s + ' segundos'}? Os jogadores recebem avisos.` : 'Reiniciar o servidor agora?', { ok: 'Reiniciar' })) doRestart(s); },
    shutdown: async () => { const s = when(); if (await confirmBox(`Desligar o servidor${s ? ` daqui a ${s >= 60 ? s / 60 + ' minuto(s)' : s + ' segundos'}` : ' agora'}? Para ligar de novo será preciso abrir o INICIAR-SERVIDOR.bat no computador.`, { danger: true, ok: 'Desligar' })) doShutdown(s); },
    maint: async () => {
      if (o.maintenance) { if (await run('maintenance', { on: false }, 'Manutenção desligada.') !== undefined) go('server'); return; }
      const v = await form('Ligar modo manutenção', [
        { key: 'msg', label: 'Mensagem para quem tentar entrar', placeholder: 'ex.: Atualizando o servidor, volta em 10 minutos' },
        { key: 'kick', label: 'Desconectar quem está jogando agora', type: 'check', value: true },
      ], 'Ligar manutenção', { danger: true });
      if (v && await run('maintenance', { on: true, msg: v.msg, kick: v.kick }, 'Manutenção ligada.') !== undefined) go('server');
    },
    reg: async () => { if (await run('closedReg', { on: !o.closedReg }, o.closedReg ? 'Cadastro aberto.' : 'Cadastro fechado.') !== undefined) go('server'); },
    saveCfg: async () => {
      const r = await run('setConfig', {
        nomeDoServidor: $('#cName', root).value, senhaDoServidor: $('#cPass', root).value, minutosReaisPorDiaNoJogo: $('#cDay', root).value,
        dinheiroInicial: $('#cMoney', root).value, porta: $('#cPort', root).value, adminSomenteLocal: $('#cLocal', root).checked,
      });
      if (r === undefined) return;
      if (!r.changed.length) toast('Nada mudou.', 'info');
      else toast(`Salvo: ${r.changed.join(', ')}.${r.needRestart ? ' Reinicie o servidor para usar a porta nova.' : ''}`, 'good', 6000);
      refreshStatus();
    },
    adminPass: async () => {
      const a = $('#ap1', root).value, b = $('#ap2', root).value;
      if (a.length < 6) { toast('A senha precisa ter pelo menos 6 caracteres.', 'bad'); return; }
      if (a !== b) { toast('As duas senhas não são iguais.', 'bad'); return; }
      if (await run('setAdminPassword', { pass: a }, 'Senha do painel trocada! 🔑') !== undefined) { S.pass = a; $('#ap1', root).value = ''; $('#ap2', root).value = ''; }
    },
    save: () => run('saveNow', {}, 'Mundo salvo! 💾'),
    backup: async () => {
      const v = await form('Criar backup', [{ key: 'label', label: 'Nome do backup (opcional)', placeholder: 'ex.: antes-do-evento' }], 'Criar backup');
      if (v && await run('backupNow', v, f => `Backup criado: ${f}`) !== undefined) go('server');
    },
    export: async () => {
      const data = await run('exportSave');
      if (data === undefined) return;
      const d = new Date();
      download(`mundo-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, data);
    },
    import: () => $('#impFile', root).click(),
    dl: async d => { const data = await run('downloadBackup', { file: d.f }); if (data !== undefined) download(d.f, data); },
    restore: async d => {
      if (!(await confirmBox(`Restaurar o backup <b>${esc(d.f)}</b>? O mundo atual é guardado num backup antes, e todos os jogadores são desconectados.`, { danger: true, ok: 'Restaurar backup' }))) return;
      if (await run('restoreBackup', { file: d.f }, 'Backup restaurado! ✅') !== undefined) go('server');
    },
    delB: async d => { if (await confirmBox(`Apagar o backup ${esc(d.f)}?`, { danger: true, ok: 'Apagar' }) && await run('deleteBackup', { file: d.f }, 'Backup apagado.') !== undefined) go('server'); },
    resetAll: async () => { if (await confirmBox('Resetar o progresso de TODOS os jogadores?', { danger: true, typed: 'RESETAR TODOS', ok: 'Resetar todos' })) { const r = await run('resetAllPlayers', { confirm: 'RESETAR TODOS' }, x => `${x.n} jogador(es) resetados. Backup: ${x.backup}`); if (r !== undefined) go('server'); } },
    delAll: async () => { if (await confirmBox('Excluir TODAS as contas de jogadores?', { danger: true, typed: 'EXCLUIR TODOS', ok: 'Excluir todos' })) { const r = await run('deleteAllPlayers', { confirm: 'EXCLUIR TODOS' }, x => `${x.n} conta(s) excluída(s). Backup: ${x.backup}`); if (r !== undefined) go('server'); } },
    resetWorld: async () => { if (await confirmBox('Resetar o MUNDO inteiro (todas as contas, casas, carros, horário e mercado)?', { danger: true, typed: 'RESETAR MUNDO', ok: 'Resetar o mundo' })) { const r = await run('resetWorld', { confirm: 'RESETAR MUNDO' }, x => `Mundo resetado. Backup: ${x.backup}`); if (r !== undefined) go('server'); } },
  });
  $('#impFile', root).onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { toast('Esse arquivo não é um JSON válido.', 'bad'); return; }
    const n = data && data.players ? Object.keys(data.players).length : 0;
    if (!(await confirmBox(`Carregar o mundo do arquivo <b>${esc(file.name)}</b> (${n} conta(s))? O mundo atual é guardado num backup antes, e todos são desconectados.`, { danger: true, ok: 'Carregar mundo' }))) return;
    if (await run('importSave', { data }, r => `Mundo carregado (${r.players} contas)! Backup do anterior: ${r.safety}`) !== undefined) go('server');
  };
};

// ---------------------------------------------------------------- registros
RENDER.logs = async (root, ctx) => {
  let after = 0, filter = '';
  const lines = [];
  root.innerHTML = `<div class="card"><div class="card-h"><h3>🖥️ Console do servidor</h3><input class="input" id="lf" placeholder="🔎 Filtrar..." style="max-width:220px"><label class="check small"><input type="checkbox" id="la" checked> rolar sozinho</label></div>
      <div class="console" id="con"></div></div>
    <div class="card"><div class="card-h"><h3>🛡️ Auditoria (tudo o que foi feito no painel)</h3><button class="btn small" data-a="reloadA">🔄 Atualizar</button><button class="btn small danger" data-a="clearA">Limpar</button></div>
      <div class="table-wrap scroll-y" style="max-height:420px"><table><thead><tr><th>Quando</th><th>IP</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody id="aud"></tbody></table></div></div>`;
  const con = $('#con', root);
  const render = () => {
    const f = filter.toLowerCase();
    con.innerHTML = lines.filter(l => !f || l.text.toLowerCase().includes(f)).map(l => `<div class="${l.lvl}"><span class="tm">[${hms(l.at)}]</span> ${esc(l.text)}</div>`).join('') || '<div class="tm">Nada por aqui.</div>';
    if ($('#la', root).checked) con.scrollTop = con.scrollHeight;
  };
  const load = async () => {
    const got = await api('logs', { after });
    if (!ctx.alive() || !got.length) return;
    after = got[got.length - 1].id;
    lines.push(...got);
    if (lines.length > 800) lines.splice(0, lines.length - 800);
    render();
  };
  const loadAudit = async () => {
    const a = await api('audit');
    if (!ctx.alive()) return;
    $('#aud', root).innerHTML = a.map(x => `<tr><td>${dt(x.at)}</td><td class="mono">${esc(x.ip)}</td><td><b>${esc(x.action)}</b></td><td style="white-space:normal">${esc(x.detail)}</td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">Nenhuma ação registrada.</div></td></tr>';
  };
  $('#lf', root).oninput = e => { filter = e.target.value; render(); };
  on(root, {
    reloadA: loadAudit,
    clearA: async () => { if (await confirmBox('Apagar o histórico de auditoria?', { danger: true, ok: 'Apagar' }) && await run('clearAudit', {}, 'Auditoria limpa.') !== undefined) loadAudit(); },
  });
  await Promise.all([load(), loadAudit()]);
  every(2000, load);
  every(10000, loadAudit);
};

// ---------------------------------------------------------------- início
(async () => {
  if (S.token) {
    try { await api('hello', {}, { noWait: true }); start(); return; } catch { /* sessão velha */ }
  }
  showLogin();
})();
