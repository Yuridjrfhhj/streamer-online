// Menu de pausa, perfil de jogadores, ranking, mapa e ajuda.
import { S, store } from '../core.js';
import { net } from '../net.js';
import { esc, panel, act, delegate, ui, promptBox } from './ui.js';
import { rankingHtml, settingsHtml, settingsHandlers, drawMap } from './apps.js';
import { openBag } from './inventory.js';
import { openPhone, openPhoneApp } from './phone.js';
import { openWatch } from './live.js';
import { requestLock } from '../player/input.js';
import { HOUSES } from '/shared/data.js';
import { compact, money } from '/shared/logic.js';

export function openMenu() {
  if (ui.isOpen('menu')) return;
  const p = panel('⏸️ Pausa', `<div class="menu">
      <button class="btn primary block" data-act="resume">▶ Continuar</button>
      <button class="btn block" data-act="bag">🎒 Mochila (Tab)</button>
      <button class="btn block" data-act="phone">📱 Celular (C)</button>
      <button class="btn block" data-act="map">🗺️ Mapa (M)</button>
      <button class="btn block" data-act="servers">🌐 Servidores</button>
      <button class="btn block" data-act="settings">⚙️ Configurações</button>
      <button class="btn block" data-act="help">❓ Como jogar</button>
      <button class="btn danger block" data-act="logout">🚪 Sair da conta</button>
      <div class="small muted" style="text-align:center;margin-top:8px">${esc(S.name)} • Servidor ${S.server ? S.server.id : '?'} (${S.players.size}/${S.server ? S.server.cap : 20}) • ${S.server ? S.server.total : S.players.size} online no total</div></div>`,
  { name: 'menu', width: 420, onClose: () => setTimeout(requestLock, 30) });
  delegate(p.body, {
    resume: () => p.close(),
    bag: () => { p.close(); openBag(); },
    phone: () => { p.close(); openPhone(); },
    map: () => { p.close(); openMap(); },
    servers: () => { p.close(); openPhoneApp('servers'); },
    settings: () => { p.close(); openSettings(); },
    help: () => { p.close(); openHelp(); },
    logout: () => { store('vds_token', null); location.reload(); },
  });
}

export function openSettings() {
  const p = panel('⚙️ Configurações', settingsHtml(), { name: 'settings', width: 520, onClose: () => setTimeout(requestLock, 30) });
  const h = settingsHandlers();
  delegate(p.body, h);
  p.body.addEventListener('input', e => { const t = e.target.closest('[data-change]'); if (t) h[t.dataset.change](t.value); });
  p.body.addEventListener('click', () => setTimeout(() => { if (ui.isOpen('settings')) p.body.innerHTML = settingsHtml(); }, 50));
}

export function openHelp() {
  panel('❓ Como jogar', `<div style="line-height:1.7">
    <h3>Objetivo</h3>Comece numa kitnet com um PC fraco e vire o maior streamer da cidade! Faça lives, ganhe seguidores, doações e patrocínios, melhore seu PC e sua casa, compre carros e dispute o topo do ranking com seus amigos.
    <h3 style="margin-top:12px">Controles</h3>
    <span class="kbd">W A S D</span> andar • <span class="kbd">Shift</span> correr • <span class="kbd">Espaço</span> pular • <span class="kbd">E</span> interagir • <span class="kbd">R</span> ação secundária<br>
    <span class="kbd">F</span> mover móvel • <span class="kbd">G</span> guardar móvel • <span class="kbd">Tab</span> mochila • <span class="kbd">C</span> celular • <span class="kbd">M</span> mapa • <span class="kbd">T</span> chat • <span class="kbd">1</span>–<span class="kbd">6</span> informações • <span class="kbd">H</span> soltar o mouse • <span class="kbd">Esc</span> menu
    <h3 style="margin-top:12px">Computador</h3>O PC vem só com o sistema e o Navegador. Abra o site <b>BaixaTudo</b> para baixar o <b>Vapor</b> (jogos) e o <b>Estúdio Live</b> (lives). Lojas, banco e internet são sites do Navegador. Se levantar do PC, o que estiver aberto continua aberto até você voltar; para fechar tudo, use <b>Desligar</b> no menu iniciar.
    <h3 style="margin-top:12px">Lives</h3>Sente no PC (E), abra o <b>Estúdio Live</b> e clique em <b>Iniciar transmissão</b>. A live começa em <b>Só conversando</b>. Para jogar, é só abrir um jogo instalado: o Estúdio identifica sozinho e muda a categoria. Fechou o jogo, volta a ser conversa. Jogue bem, aceite os <b>desafios do chat</b>, converse e responda os eventos (teclas 1-3). Vai sair do PC? Troque para a cena <b>Volto já</b> para o público não despencar. Seus amigos veem a sua tela ao vivo pelo <b>StreamHub</b>, no Navegador.
    <h3 style="margin-top:12px">Qualidade da live</h3>Depende do desempenho do PC no jogo, da internet (upload), microfone, câmera, iluminação, decoração da casa e de como você está (fome, sono, banho). Periféricos precisam estar perto do PC.
    <h3 style="margin-top:12px">Dinheiro</h3>Dinheiro é difícil aqui. No começo a live paga pouco: os <b>serviços de PC</b> (3 pedidos novos por dia) seguram as contas. Depois vêm doações, anúncios e inscrições (a partir de 50 seguidores), patrocínios (cada marca só fecha de novo depois de 10 dias) e mineração. Peças usadas perdem muito valor na revenda. As contas chegam a cada 3 dias: pague no Banco ou deixe o débito automático ligado.
    <h3 style="margin-top:12px">Necessidades</h3>Coma, beba, durma e tome banho. Se a fome ou a sede zerarem você vai parar no hospital; se a energia zerar você desmaia.
    <h3 style="margin-top:12px">Servidores</h3>Cada servidor é uma cidade com até 20 pessoas. Você só encontra na rua, e só lê no chat, quem está no seu servidor. O resto vale para todos: assistir lives, X1 do Golaço, Tiro Certo, ranking, doações e PIX. Quando um servidor enche, abre outro. Para ficar com um amigo, troque em <b>Servidores</b>, no menu de pausa ou no celular, se o dele tiver vaga. Sua casa vai junto com você, mesmo que o lote mude.
    <h3 style="margin-top:12px">Multiplayer</h3>Visite a casa de quem está no seu servidor (toque a campainha!), assista às lives de qualquer um no StreamHub, mande mensagens, doações e faça raids. O preço da StreamCoin é o mesmo para todo mundo.</div>`,
  { name: 'help', width: 760, onClose: () => setTimeout(requestLock, 30) });
}

export function openRanking() {
  panel('🏆 Ranking dos streamers', rankingHtml(), { name: 'ranking', width: 560, onClose: () => setTimeout(requestLock, 30) });
}

export function openMap() {
  if (ui.isOpen('map')) { ui.closeName('map'); return; }
  const p = panel('🗺️ Mapa da cidade', '<canvas class="map-cv" id="bigMap" width="1100" height="780"></canvas>', { name: 'map', width: 1000, onClose: () => { clearInterval(t); setTimeout(requestLock, 30); } });
  const draw = () => drawMap(p.body.querySelector('#bigMap'));
  const t = setInterval(draw, 500);
  draw();
}

export async function openProfile(id) {
  const r = await act(net.call('profile', { id }));
  if (!r) return;
  const p = panel(`👤 ${esc(r.name)}`, `<div class="stat-row">
      <div class="stat"><div class="l">Seguidores</div><div class="v">${compact(r.followers)}</div></div>
      <div class="stat"><div class="l">Inscritos</div><div class="v">${compact(r.subs)}</div></div>
      <div class="stat"><div class="l">Casa</div><div class="v" style="font-size:16px">${HOUSES[r.tier].name}</div><div class="small muted">${r.server ? `Servidor ${r.server}, lote ${r.plot + 1}` : 'Offline'}</div></div>
      <div class="stat"><div class="l">Conquistas</div><div class="v">${r.achievements}</div></div></div>
    <div class="row wrap">${r.live ? '<button class="btn live" data-act="watch">📺 Assistir live</button>' : ''}
      <button class="btn ${r.following ? '' : 'primary'}" data-act="follow">${r.following ? '💜 Seguindo' : '💜 Seguir canal'}</button>
      <button class="btn good" data-act="pix">💸 Enviar PIX</button></div>`,
  { name: 'profile', width: 560, onClose: () => setTimeout(requestLock, 30) });
  delegate(p.body, {
    watch: () => { p.close(); openWatch(id); },
    follow: () => act(net.call('follow', { id }), f => (f ? `💜 Agora você segue ${r.name}!` : 'Você deixou de seguir.')).then(() => p.close()),
    pix: async () => {
      const v = await promptBox(`PIX para ${r.name}`, [{ label: 'Valor (R$)', type: 'number', value: 50, min: 1 }], 'Enviar');
      if (v) act(net.call('pix', { to: r.name, amount: +v[0] }), `💸 PIX de ${money(+v[0])} enviado!`);
    },
  });
}
