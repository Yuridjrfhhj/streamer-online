// Lista dos jogos 3D: cada um diz como simular, desenhar e explicar seus controles.
import { FerroSim } from './ferrovelho.js';
import { View3D } from './view3d.js';
import { drawHud } from './hud3d.js';
import { buildLayout } from './arena.js';
import { GolacoSim } from './golaco.js';
import { GolacoView } from './golacoview.js';
import { drawGolacoHud } from './golacohud.js';
import { golacoMenu, startOnline } from './golacomenu.js';
import { net } from '../net.js';
import { TiroClient } from './tiroclient.js';
import { TiroView } from './tiroview.js';
import { drawTiroHud } from './tirohud.js';
import { tiroMenu, beginMatch, tiroClose } from './tiromenu.js';
import { tiroMap } from '/shared/tiromaps.js';
import { CraqueSim } from './craque.js';
import { CraqueView } from './craqueview.js';
import { drawCraqueHud } from './craquehud.js';
import { craqueMenu, startCraqueOnline } from './craquemenu.js';
import { PistaClient } from './pista.js';
import { PistaView } from './pistaview.js';
import { drawPistaHud } from './pistahud.js';
import { SaidaClient } from './saida.js';
import { SaidaView } from './saidaview.js';
import { drawSaidaHud } from './saidahud.js';
import { FortimClient } from './fortim.js';
import { FortimView } from './fortimview.js';
import { drawFortimHud } from './fortimhud.js';
import { MareClient } from './mare.js';
import { MareView } from './mareview.js';
import { drawMareHud } from './marehud.js';
import { TropecoClient } from './tropeco.js';
import { TropecoView } from './tropecoview.js';
import { drawTropecoHud } from './tropecohud.js';
import { CascoClient } from './casco.js';
import { CascoView } from './cascoview.js';
import { drawCascoHud } from './cascohud.js';
import { NeveClient } from './neve.js';
import { NeveView } from './neveview.js';
import { drawNeveHud } from './nevehud.js';
import { OrbitaClient } from './orbita.js';
import { OrbitaView } from './orbitaview.js';
import { drawOrbitaHud } from './orbitahud.js';
import { salaMenu, salaBegin, salaClose } from './salamenu.js';

export const G3D = {
  ferrovelho: {
    Sim: FerroSim, View: View3D, hud: drawHud, layout: buildLayout,
    title: 'FERRO-VELHO', color: '#ffb37a', shadow: '#6a2c0c', tagline: 'O pátio é seu. Se sobrar alguém.', playHint: 'Você contra 7 bots. 15 abates vencem.', menuCam: { c: [0, 1.6, 0], r: 16, h: 5 },
    sub: 'Mata-mata no pátio de sucata • você contra 7 bots • 15 abates vencem',
    hint: 'WASD anda • mouse mira • clique atira • R recarrega • Q troca de arma • Tab placar',
    loading: 'Carregando o pátio...',
    keys: [['WASD', 'andar'], ['Mouse', 'mirar'], ['Botão esq.', 'atirar'], ['Botão dir.', 'mira'], ['Shift', 'correr'], ['Espaço', 'pular'], ['C', 'agachar'], ['R', 'recarregar'], ['Q', 'trocar arma'], ['Tab', 'placar'], ['Esc', 'pausar']],
    touch: [['aim', '🎯'], ['jump', '⤒'], ['reload', 'R'], ['swap', '⇄']], fireLabel: 'FOGO', look: true,
    low: 'melhore a placa de vídeo para ter sombras e mais FPS',
  },
  golaco: {
    Sim: GolacoSim, View: GolacoView, hud: drawGolacoHud, layout: () => null,
    title: 'GOLAÇO TURBO', color: '#8affb2', shadow: '#0b4a26', menuCam: { c: [0, 2, 0], r: 62, h: 22, sp: 0.05 },
    sub: 'Futebol de carros • X1 no estádio do bairro • 3 minutos de partida',
    hint: 'W/S acelera e freia • A/D vira • Espaço pula • Shift ou clique dá turbo • C derrapa • R troca a câmera',
    loading: 'Enchendo a bola...',
    keys: [['W / S', 'acelerar e frear'], ['A / D', 'virar'], ['Espaço', 'pular (2× dá cambalhota)'], ['Shift ou clique', 'turbo'], ['C', 'derrapar'], ['R', 'câmera na bola ou no carro'], ['Tab', 'placar'], ['Esc', 'pausar']],
    touch: [['jump', '⤒'], ['swap', '🎥']], fireLabel: 'TURBO', look: false,
    low: 'melhore a placa de vídeo para ter sombras e mais FPS',
    menu: golacoMenu,
    begin: startOnline,
    close: host => { if (host.sim && host.sim.online) net.call('x1Leave').catch(() => {}); },
  },
  tirocerto: {
    Sim: TiroClient, View: TiroView, hud: drawTiroHud, layout: () => tiroMap('cruzamento'),
    title: 'TIRO CERTO', color: '#ff8f5c', shadow: '#6e1f12',
    sub: 'FPS urbano online • dois times • 5 minutos • mais abates vence',
    hint: 'WASD anda • mouse mira • clique atira • Shift corre • R recarrega • Q troca de arma • Tab placar',
    loading: 'Entrando na cidade...',
    keys: [['WASD', 'andar'], ['Mouse', 'mirar'], ['Botão esq.', 'atirar'], ['Botão dir.', 'mira'], ['Shift', 'correr (gasta fôlego)'], ['Espaço', 'pular'], ['C', 'agachar'], ['R', 'recarregar'], ['Q', 'trocar arma'], ['1 2 3', 'morto: escolher arma'], ['Tab', 'placar'], ['Esc', 'menu']],
    touch: [['aim', '🎯'], ['jump', '⤒'], ['reload', 'R'], ['swap', '⇄']], fireLabel: 'FOGO', look: true,
    low: 'melhore a placa de vídeo para ter sombras e mais FPS',
    menu: tiroMenu,
    begin: beginMatch,
    close: tiroClose,
  },
  craque: {
    Sim: CraqueSim, View: CraqueView, hud: drawCraqueHud, layout: () => null,
    title: 'CRAQUE 26', color: '#7dffb0', shadow: '#0a4a28', tagline: 'Temporada 26', menuCam: { c: [0, 1, 0], r: 60, h: 24, sp: 0.04 },
    sub: 'Futebol 11 contra 11 • X1 contra o bot ou contra outro jogador',
    hint: 'WASD anda • J passa (segure para lançar) • K chuta (segure para dar força) • Shift corre',
    loading: 'Enchendo o estádio...',
    keys: [['WASD', 'andar'], ['J', 'passe (segure: lançamento)'], ['K', 'chute (segure: força)'], ['Shift', 'correr'], ['Sem a bola: J', 'trocar de jogador'], ['Sem a bola: K', 'carrinho'], ['Tab', 'estatísticas'], ['Esc', 'pausar']],
    touch: [['jump', '⚽'], ['aim', '🏃']], fireLabel: 'CHUTE', look: false,
    low: 'melhore a placa de vídeo para ter sombras e mais FPS',
    menu: craqueMenu,
    begin: startCraqueOnline,
    close: host => { if (host.sim && host.sim.online) net.call('fcLeave').catch(() => {}); },
  },
  pistaquente: {
    Sim: PistaClient, View: PistaView, hud: drawPistaHud, layout: () => null,
    title: 'PISTA QUENTE', color: '#ff5fae', shadow: '#5a0a3a', tagline: 'A cidade dorme. A pista não.',
    sub: 'Corrida de rua • até 8 carros • 3 circuitos',
    hint: 'W/S acelera e freia • A/D vira • Shift derrapa e carrega o turbo • Espaço solta o turbo',
    loading: 'Aquecendo os pneus...',
    keys: [['W / S', 'acelerar e frear'], ['A / D', 'virar'], ['Shift', 'derrapar (carrega o turbo)'], ['Espaço', 'turbo'], ['R', 'voltar para a pista'], ['C', 'trocar a câmera'], ['Tab', 'classificação'], ['Esc', 'menu']],
    touch: [['aim', '↯'], ['jump', '🔥'], ['reload', 'R']], fireLabel: 'ACELERA', look: false,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  fortim: {
    Sim: FortimClient, View: FortimView, hud: drawFortimHud, layout: () => null,
    title: 'Fortim', color: '#e8cf9c', shadow: '#4b2c10', tagline: 'Ergue de dia. Defende de noite.',
    sub: 'Construa e sobreviva • sozinho ou com até 4 pessoas',
    hint: 'WASD anda • mouse olha • clique usa a ferramenta • 1 a 6 escolhem • botão direito desmonta',
    loading: 'Acendendo a fogueira...',
    keys: [['WASD', 'andar'], ['Mouse', 'olhar'], ['Clique', 'usar a ferramenta'], ['Botão dir.', 'desmontar bloco'], ['Shift', 'correr'], ['1 a 6', 'escolher ferramenta'], ['Rodinha', 'trocar ferramenta'], ['Esc', 'menu']],
    touch: [['aim', '🔨'], ['swap', '⇄']], fireLabel: 'USAR', look: true,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  ultimasaida: {
    Sim: SaidaClient, View: SaidaView, hud: drawSaidaHud, layout: () => null,
    title: 'ÚLTIMA SAÍDA', color: '#d8c9a6', shadow: '#3a0d10', tagline: 'Ele escuta.',
    sub: 'Terror cooperativo • de 1 a 4 pessoas • um hospital e uma saída',
    hint: 'WASD anda • mouse olha • Shift corre (faz barulho) • C agacha • F lanterna • E usa',
    loading: 'Abrindo a ala norte...',
    keys: [['WASD', 'andar'], ['Mouse', 'olhar'], ['Shift', 'correr (faz barulho)'], ['C', 'agachar (silencioso)'], ['F', 'lanterna'], ['E', 'pegar, usar e se esconder'], ['Segurar E', 'ligar gerador e reanimar'], ['Tab', 'mapa'], ['Esc', 'menu']],
    touch: [['jump', 'E'], ['swap', '🔦'], ['aim', '🏃']], fireLabel: 'USAR', look: true,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  maremansa: {
    Sim: MareClient, View: MareView, hud: drawMareHud, layout: () => null,
    title: 'Maré Mansa', color: '#9be7d8', shadow: '#0f3d46', tagline: 'O lago acorda cedo.',
    sub: 'Pescaria • sozinho ou em torneio com até 6 pessoas',
    hint: 'A/D mira • segure o clique para lançar • clique na fisgada • segure para recolher e solte quando o peixe puxar',
    loading: 'Separando as iscas...',
    keys: [['A / D', 'mirar'], ['Segurar o clique', 'pegar força e lançar'], ['Clique', 'fisgar quando o peixe morder'], ['Segurar o clique', 'recolher a linha'], ['Soltar o clique', 'quando o peixe der um puxão'], ['Espaço', 'faz o mesmo que o clique'], ['Esc', 'menu']],
    touch: [], fireLabel: 'LINHA', look: false,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  tropeco: {
    Sim: TropecoClient, View: TropecoView, hud: drawTropecoHud, layout: () => null,
    title: 'TROPEÇO', color: '#ffd166', shadow: '#b83b6e', tagline: 'Cair faz parte.',
    sub: 'Corrida de obstáculos nas nuvens • até 10 corredores',
    hint: 'WASD corre • mouse gira a câmera • Espaço pula • caiu, volta do último ponto de controle',
    loading: 'Inflando as plataformas...',
    keys: [['WASD', 'correr'], ['Mouse', 'girar a câmera'], ['Espaço', 'pular'], ['Tab', 'classificação'], ['Esc', 'menu']],
    touch: [['jump', '⤒']], fireLabel: 'PULO', look: true,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  cascoduro: {
    Sim: CascoClient, View: CascoView, hud: drawCascoHud, layout: () => null,
    title: 'CASCO DURO', color: '#e3c887', shadow: '#3a3218', tagline: 'Operação Duna Seca',
    sub: 'Batalha de tanques • 4 contra 4 • domine o ponto',
    hint: 'W/S anda • A/D vira o casco • mouse gira a torre • clique atira • botão direito aproxima',
    loading: 'Abastecendo os tanques...',
    keys: [['W / S', 'frente e ré'], ['A / D', 'virar o casco'], ['Mouse', 'girar a torre'], ['Clique', 'atirar (recarrega em 2,6 s)'], ['Botão dir.', 'aproximar a mira'], ['Tab', 'placar'], ['Esc', 'menu']],
    touch: [['aim', '🔭']], fireLabel: 'FOGO', look: true,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  nevesolta: {
    Sim: NeveClient, View: NeveView, hud: drawNeveHud, layout: () => null,
    title: 'NEVE SOLTA', color: '#bfe6ff', shadow: '#123a63', tagline: 'Temporada de inverno',
    sub: 'Snowboard • 3 montanhas • sozinho ou contra até 6',
    hint: 'A/D viram • W agacha e acelera • S freia • no ar, A/D giram a prancha',
    loading: 'Encerando a prancha...',
    keys: [['A / D', 'virar (no ar: girar)'], ['W', 'agachar e acelerar'], ['S ou Espaço', 'frear'], ['Tab', 'classificação'], ['Esc', 'menu']],
    touch: [['aim', 'FREIO']], fireLabel: 'AGACHA', look: false,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
  orbitazero: {
    Sim: OrbitaClient, View: OrbitaView, hud: drawOrbitaHud, layout: () => null,
    title: 'ÓRBITA ZERO', color: '#9d8cff', shadow: '#1a0f4a', tagline: 'Setor 7 • Estação Aurora',
    sub: 'Combate de naves • todos contra todos • até 6 pilotos',
    hint: 'mouse guia a nave • clique atira • W/S potência • A/D gira • Shift impulso',
    loading: 'Abrindo a escotilha...',
    keys: [['Mouse', 'guiar a nave'], ['Clique ou Espaço', 'atirar (o laser esquenta)'], ['W / S', 'mais e menos potência'], ['A / D', 'girar no próprio eixo'], ['Shift ou botão dir.', 'impulso'], ['Tab', 'placar'], ['Esc', 'menu']],
    touch: [['aim', 'TURBO']], fireLabel: 'LASER', look: true,
    menu: salaMenu, begin: salaBegin, close: salaClose,
  },
};
