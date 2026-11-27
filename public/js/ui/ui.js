import { partnerStatus } from '/shared/logic.js';
// Infraestrutura de interface: painéis, notificações, confirmações e ações com feedback.
import { G, emit } from '../core.js';
import { sfx } from '../audio.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Clique delegado: elementos com data-act="nome" chamam handlers[nome](dataset, el, evento)
export function delegate(root, handlers) {
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t || !root.contains(t) || t.disabled) return;
    const fn = handlers[t.dataset.act];
    if (fn) { e.preventDefault(); sfx('click'); fn(t.dataset, t, e); }
  });
}

export function toast(text, kind = 'info', ms = 4200) {
  const box = document.getElementById('toasts');
  const el = h(`<div class="toast ${kind}">${esc(text)}</div>`);
  box.appendChild(el);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
  if (kind === 'good') sfx('good'); else if (kind === 'bad') sfx('bad'); else if (kind === 'ach') sfx('ach'); else sfx('note');
}

// Executa uma promessa (geralmente net.call) mostrando o erro como notificação
export async function act(promise, okMsg, kind = 'good') {
  try {
    const r = await promise;
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, kind);
    return r === undefined ? true : r;
  } catch (e) {
    toast(e.message || String(e), 'bad');
    return undefined;
  }
}

// ---------------------------------------------------------------- painéis
const layer = () => document.getElementById('layer');
const stack = [];

export const ui = {
  stack,
  anyOpen() { return stack.length > 0; },
  isOpen(name) { return stack.some(p => p.name === name); },
  top() { return stack[stack.length - 1]; },

  // abre um elemento como painel modal. opts: { name, onClose, keep }
  open(el, opts = {}) {
    if (!opts.keep) this.closeAll();
    const entry = { el, name: opts.name || '', onClose: opts.onClose, noEsc: !!opts.noEsc };
    stack.push(entry);
    layer().appendChild(el);
    if (document.pointerLockElement) document.exitPointerLock();
    emit('ui:change');
    return entry;
  },

  close(entry) {
    if (!entry) entry = stack[stack.length - 1];
    if (!entry) return;
    const i = stack.indexOf(entry);
    if (i < 0) return;
    stack.splice(i, 1);
    entry.el.remove();
    try { if (entry.onClose) entry.onClose(); } catch (e) { console.error(e); }
    emit('ui:change');
  },

  closeName(name) { for (const e of [...stack]) if (e.name === name) this.close(e); },
  closeAll() { for (const e of [...stack].reverse()) this.close(e); },
};

// Painel padrão com título e botão de fechar
export function panel(title, bodyHtml = '', opts = {}) {
  const ov = h(`<div class="overlay"><div class="panel" style="${opts.width ? `width:min(${opts.width}px,94vw)` : ''}">
    <div class="panel-h"><h2>${title}</h2>${opts.extra || ''}<button class="x" title="Fechar (Esc)">✕</button></div>
    <div class="panel-b scroll"></div></div></div>`);
  const body = ov.querySelector('.panel-b');
  if (typeof bodyHtml === 'string') body.innerHTML = bodyHtml; else if (bodyHtml) body.appendChild(bodyHtml);
  const entry = ui.open(ov, { name: opts.name, onClose: opts.onClose, keep: opts.keep });
  ov.querySelector('.x').onclick = () => ui.close(entry);
  ov.addEventListener('mousedown', e => { if (e.target === ov && !opts.sticky) ui.close(entry); });
  return { root: ov, body, entry, close: () => ui.close(entry) };
}

export function confirmBox(text, okLabel = 'Confirmar', danger = false) {
  return new Promise(res => {
    const p = panel('Confirmar', `<p style="margin:0 0 16px;line-height:1.5">${esc(text)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-act="no">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(okLabel)}</button></div>`,
    { name: 'confirm', keep: true, width: 420, onClose: () => res(false) });
    delegate(p.body, { ok: () => { p.entry.onClose = null; p.close(); res(true); }, no: () => p.close() });
  });
}

export function promptBox(title, fields, okLabel = 'OK') {
  return new Promise(res => {
    const html = fields.map((f, i) => `<label class="muted small" style="display:block;margin:8px 0 4px">${esc(f.label)}</label>
      <input class="input" data-i="${i}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} maxlength="${f.maxlength || 120}" placeholder="${esc(f.placeholder || '')}">`).join('');
    const p = panel(title, `${html}<div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-act="no">Cancelar</button><button class="btn primary" data-act="ok">${esc(okLabel)}</button></div>`,
      { name: 'prompt', keep: true, width: 420, onClose: () => res(null) });
    const inputs = $$('input', p.body);
    setTimeout(() => { if (inputs[0]) { inputs[0].focus(); if (inputs[0].select) inputs[0].select(); } }, 30);
    const ok = () => { const vals = inputs.map(i => i.value); p.entry.onClose = null; p.close(); res(vals); };
    p.body.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    delegate(p.body, { ok, no: () => p.close() });
  });
}

// Esc fecha o painel do topo
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !stack.length) return;
  const top = stack[stack.length - 1];
  if (top.noEsc) return;
  e.preventDefault();
  ui.close(top);
}, true);

export function itemIcon(def) { return def ? def.icon : '❔'; }
export function pct(v) { return Math.round(v * 100) + '%'; }
void G;

// o que falta para virar parceiro
export function partnerBarsHtml(ch, liveMin = 0) {
  const p = partnerStatus(ch, liveMin);
  const bar = (name, v, need, unit = '') => `<div class="pt-bar ${v >= need ? 'ok' : ''}"><span>${name}</span><div><i style="width:${Math.min(100, v / Math.max(1, need) * 100)}%"></i></div><span>${Math.floor(v).toLocaleString('pt-BR')}${unit} / ${need.toLocaleString('pt-BR')}${unit}</span></div>`;
  return `<div class="pt-bars"><b>🏆 Para virar parceiro</b>${bar('Seguidores', p.f, p.needF)}${bar('Inscritos', p.s, p.needS)}${bar('Horas de live', p.h, p.needH, ' h')}</div>`;
}
