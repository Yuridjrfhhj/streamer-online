// Chat do servidor (tecla T): só quem está na mesma cidade lê.
import { G, S, emit } from '../core.js';
import { net } from '../net.js';
import { esc } from './ui.js';
import { requestLock } from '../player/input.js';

let input = null;
export const chat = { open: false };

function lines() { return document.querySelector('#chat .lines'); }

export function addChat(m) {
  const box = lines();
  if (!box) return;
  const d = document.createElement('div');
  d.className = 'ln' + (m.sys ? ' sys' : '') + (m.admin ? ' adm' : '');
  d.innerHTML = m.sys ? esc(m.text) : `<b style="color:${esc(m.color || '#c9b6ff')}">${esc(m.name)}:</b> ${esc(m.text)}`;
  box.appendChild(d);
  while (box.children.length > 40) box.firstChild.remove();
  setTimeout(() => d.classList.add('fade'), m.admin ? 20000 : 12000);
}

// o administrador limpou o chat de todo mundo
export function clearChat() {
  const box = lines();
  if (box) box.innerHTML = '';
}

export function openChat() {
  if (chat.open) return;
  const root = document.getElementById('chat');
  if (!root) return;
  chat.open = true;
  root.classList.add('open');
  input = document.createElement('input');
  input.className = 'input';
  input.maxLength = 200;
  input.placeholder = `Chat do Servidor ${S.server ? S.server.id : ''}... (Enter envia, Esc cancela)`;
  root.appendChild(input);
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => input.focus(), 10);
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      const t = input.value.trim();
      if (t) net.send({ t: 'chat', text: t });
      closeChat();
      requestLock();
    } else if (e.key === 'Escape') closeChat();
  });
  input.addEventListener('blur', () => setTimeout(closeChat, 100));
  emit('ui:change');
}

export function closeChat() {
  if (!chat.open) return;
  chat.open = false;
  document.getElementById('chat')?.classList.remove('open');
  if (input) input.remove();
  input = null;
  emit('ui:change');
}
void G;
