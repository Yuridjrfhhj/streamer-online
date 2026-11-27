// Jogos do PC: todos são 3D de verdade (nomes fictícios).
// cpu/gpu = nota de processador e de placa de vídeo para 30 e 20 FPS no Médio em 1080p (os degraus saem de gameReq, em logic.js);
// ram = memória mínima (GB); vram = memória de vídeo no Médio em 1080p (GB); threads = núcleos que o jogo aproveita;
// tech = até que geração de DLSZ e de FSZ o jogo vai; size em GB; pop = popularidade (0..1)

export const GENRES = {
  fps: 'Tiro (FPS)', sports: 'Esporte', racing: 'Corrida', horror: 'Terror', sandbox: 'Sobrevivência',
  fishing: 'Pescaria', obstacle: 'Festa', tanks: 'Batalha de tanques', extreme: 'Esporte radical', space: 'Espaço',
};

export const GAMES = [
  { id: 'maremansa', name: 'Maré Mansa', genre: 'fishing', engine: '3d', price: 50, tech: { fsz: 1 }, cpu: 12, gpu: 6, ram: 4, vram: 1.2, threads: 2, size: 12, pop: 0.7, color: '#2a9d8f', desc: 'Pescaria num lago ao amanhecer: lance a linha, fisgue na hora certa e brigue com o peixe sem estourar a linha. Sozinho ou em torneio com até 6 pessoas.' },
  { id: 'golaco', name: 'Golaço Turbo', genre: 'sports', engine: '3d', price: 60, tech: { fsz: 1 }, cpu: 14, gpu: 7, ram: 4, vram: 1.5, threads: 2, size: 14, pop: 0.78, color: '#2f9e44', desc: 'Futebol de carros com uma bola gigante: X1 contra o bot ou contra outro jogador, no estádio do bairro, à noite. Pule, dê turbo e faça o gol.' },
  { id: 'ferrovelho', name: 'Ferro-Velho', genre: 'fps', engine: '3d', price: 80, tech: { fsz: 1 }, cpu: 16, gpu: 8, ram: 4, vram: 1.5, threads: 2, size: 18, pop: 0.72, color: '#d9722a', desc: 'FPS em primeira pessoa num pátio de sucata: 8 jogadores, 15 abates vencem.' },
  { id: 'tropeco', name: 'Tropeço', genre: 'obstacle', engine: '3d', price: 90, tech: { fsz: 2 }, cpu: 22, gpu: 13, ram: 8, vram: 2.5, threads: 4, size: 20, pop: 0.88, color: '#ff8fab', desc: 'Corrida de obstáculos nas nuvens com até 10 participantes: barras giratórias, plataformas que somem e marretas. Caiu, volta do último ponto.' },
  { id: 'tirocerto', name: 'Tiro Certo', genre: 'fps', engine: '3d', price: 120, tech: { dlsz: 2, fsz: 2 }, cpu: 26, gpu: 16, ram: 8, vram: 3, threads: 4, size: 32, pop: 0.82, color: '#e0533c', desc: 'FPS urbano online: dois times de 1 a 5 jogadores e 5 minutos de partida, com 4 armas e 3 mapas. Tem salas, bots, ranqueada e campeonato.' },
  { id: 'cascoduro', name: 'Casco Duro', genre: 'tanks', engine: '3d', price: 140, tech: { dlsz: 3, fsz: 3 }, cpu: 30, gpu: 22, ram: 8, vram: 3.5, threads: 4, size: 34, pop: 0.8, color: '#b08d57', desc: 'Batalha de tanques no deserto, de 2 contra 2 até 4 contra 4: domine o ponto do meio para pontuar. O canhão demora a recarregar, então cada tiro conta.' },
  { id: 'craque', name: 'Craque 26', genre: 'sports', engine: '3d', price: 150, tech: { dlsz: 2, fsz: 2 }, cpu: 32, gpu: 24, ram: 8, vram: 4, threads: 4, size: 24, pop: 0.9, color: '#1f9d55', desc: 'Futebol 11 contra 11 em estádio lotado: X1 contra o bot ou contra outro jogador. WASD anda, J passa, K chuta e Shift corre.' },
  { id: 'nevesolta', name: 'Neve Solta', genre: 'extreme', engine: '3d', price: 170, tech: { dlsz: 4, fsz: 3 }, cpu: 36, gpu: 32, ram: 8, vram: 5, threads: 6, size: 38, pop: 0.78, color: '#5bc0eb', desc: 'Snowboard montanha abaixo: passe pelos portões, desvie das árvores e gire nas rampas para ganhar impulso. Três montanhas, sozinho ou contra até 6.' },
  { id: 'pistaquente', name: 'Pista Quente', genre: 'racing', engine: '3d', price: 180, tech: { dlsz: 3, fsz: 3 }, cpu: 44, gpu: 38, ram: 8, vram: 5, threads: 6, size: 40, pop: 0.86, color: '#ff2f92', desc: 'Corrida de rua em 3 circuitos: até 8 carros, turbo carregado na derrapagem e atalhos arriscados. Contra bots ou contra jogadores de qualquer servidor.' },
  { id: 'fortim', name: 'Fortim', genre: 'sandbox', engine: '3d', price: 200, tech: { fsz: 2 }, cpu: 58, gpu: 34, ram: 16, vram: 4, threads: 8, size: 28, pop: 0.8, color: '#c98f4a', desc: 'De dia, junte madeira e pedra e levante muros e torres. À noite, defenda a fogueira das hordas. Sozinho ou com até 4 pessoas, e a partida fica salva.' },
  { id: 'ultimasaida', name: 'Última Saída', genre: 'horror', engine: '3d', price: 250, tech: { dlsz: 3, fsz: 3 }, cpu: 52, gpu: 70, ram: 16, vram: 7, threads: 6, size: 46, pop: 0.93, color: '#b3202a', desc: 'Terror cooperativo num hospital abandonado: de 1 a 4 pessoas, só com a lanterna, atrás de fusíveis e geradores para abrir a saída. A criatura caça pelo barulho.' },
  { id: 'orbitazero', name: 'Órbita Zero', genre: 'space', engine: '3d', price: 280, tech: { dlsz: 5, fsz: 4 }, cpu: 50, gpu: 68, ram: 16, vram: 9, threads: 8, size: 62, pop: 0.9, color: '#7b5cff', desc: 'Combate de naves num campo de asteroides em volta de uma estação destruída: todos contra todos, até 6 pilotos. É o que mais pede memória de vídeo, e o único com DLSZ 5.' },
];

// Categoria da live quando nenhum jogo está aberto (não aparece nas lojas)
export const NO_GAME = 'conversa';
const CHATTING = { id: NO_GAME, name: 'Só conversando', genre: 'chat', noGame: true, price: 0, cpu: 2, gpu: 1, ram: 2, size: 0, pop: 0.5, color: '#9146ff' };

export const GAME_BY_ID = Object.fromEntries([...GAMES, CHATTING].map(g => [g.id, g]));
export function gameDef(id) { return GAME_BY_ID[id]; }
