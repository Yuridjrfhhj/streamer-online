// Gerador de nomes e mensagens dos espectadores simulados.

const rnd = a => a[Math.floor(Math.random() * a.length)];

const BASES = ['gamer', 'pro', 'dark', 'lil', 'mega', 'super', 'ze', 'ana', 'lu', 'gabi', 'rafa', 'biel', 'duda', 'vini', 'mari', 'leo', 'juh',
  'caio', 'bia', 'thi', 'nanda', 'pedrinho', 'guizao', 'tio', 'tia', 'noob', 'sniper', 'ninja', 'lobo', 'gato', 'dragao', 'kaka', 'fefe',
  'matheus', 'luiza', 'joao', 'carol', 'nego', 'bruxo', 'reidelas', 'rainha', 'neymar', 'craque', 'mito', 'lenda', 'pipoca', 'paçoca',
  'brigadeiro', 'coxinha', 'açaí', 'capivara', 'tatu', 'sabiá', 'tucano', 'jacaré', 'boto', 'mandioca', 'feijão', 'pastel', 'bolacha',
  'biscoito', 'zika', 'turbo', 'nitro', 'pixel', 'byte', 'bug', 'lag', 'ping', 'fps', 'xand', 'manu', 'lari', 'isa', 'davi', 'enzo', 'valentina'];
const SUFFIX = ['123', '_br', '2005', 'gamer', '_ofc', 'xd', '007', '_zika', 'tv', '_rj', '_sp', 'oficial', '777', '_pro', '99', 'zin', '_mg',
  '_ba', '2010', 'yt', '_live', 'god', 'king', 'queen', '_xx', '01', '_nordeste', '_pe', '_rs', 'zera', 'play', '_jogos'];
const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#9775fa', '#f783ac', '#e599f7', '#66d9e8', '#a9e34b', '#ff8787'];

export function viewerName() {
  const b = rnd(BASES);
  const r = Math.random();
  if (r < 0.15) return 'xX_' + b + '_Xx';
  if (r < 0.3) return b.charAt(0).toUpperCase() + b.slice(1) + rnd(SUFFIX);
  if (r < 0.4) return b + Math.floor(Math.random() * 9999);
  return b + rnd(SUFFIX);
}
export function viewerColor() { return rnd(COLORS); }

const P = {
  greet: ['salve salve!', 'eae mano', 'boa noite chat', 'cheguei!', 'primeira vez aqui 👋', 'salve do RJ', 'salve de Recife', 'oi oi', 'boa tarde streamer',
    'tamo junto', 'salve de BH', 'salve de Manaus', 'fala tu', 'colei na live', 'vim pela recomendação', 'salve de Curitiba', 'opa'],
  generic: ['kkkkkkk', 'KKKKKKKKK', 'que isso', 'boa!', 'GG', 'mds', 'nossa', 'top demais', 'essa live tá boa', 'bora!!!', 'vamo que vamo', 'hahaha',
    'slk', 'tmj', 'eita', '👀', '🔥🔥🔥', 'aí sim', 'clipa isso', 'rsrs', 'brabo', 'que sorte kkk', 'calma calma', 'respira', 'vai dar bom',
    'cara é bom demais', 'olha isso', 'tô rindo sozinho', 'que tenso', 'arrasou', 'muito bom', 'vamo!!', 'POG', 'kkkk eu não acredito', 'confia'],
  question: ['qual seu setup?', 'quantos anos vc tem?', 'de onde vc é?', 'qual sua placa de vídeo?', 'joga com quem?', 'que horas acaba a live?',
    'qual seu jogo favorito?', 'vc trabalha com o que?', 'como faz pra virar streamer?', 'qual mouse vc usa?', 'tem discord?', 'vai ter sorteio?',
    'qual a sua internet?', 'faz live todo dia?', 'qual seu time?', 'me dá uma dica pra começar a jogar?'],
  lag: ['tá travando muito', 'lag!!!', 'live pixelada', 'tá congelando aqui', 'troca a internet mano', 'fps baixo hein', 'travou tudo kkk', 'o PC tá pedindo socorro'],
  noMic: ['cadê o áudio?', 'tá mutado?', 'não tem som', 'liga o mic!', 'sem microfone? kkk', 'fala alguma coisa'],
  badMic: ['mic chiando', 'áudio meio robótico kkk', 'compra um microfone melhor'],
  noCam: ['liga a cam!', 'mostra o rosto', 'cadê a câmera?', 'quero ver a reação', 'cam on por favor'],
  tired: ['vc parece cansado', 'vai dormir mano kkk', 'bocejando aí?', 'toma um café', 'olheira gigante kkk'],
  hungry: ['ouvi sua barriga roncando kkk', 'pede um lanche', 'come alguma coisa', 'bora fazer um miojo'],
  thirsty: ['bebe uma água', 'hidrata aí', 'voz seca kkk'],
  dirty: ['toma banho kkkk', 'cabelo tá zoado', 'tá suado hein', 'que cara de quem acordou agora'],
  afk: ['cadê vc?', 'foi no banheiro?', 'alô??', 'streamer sumiu', 'afk?', 'voltaaaa', 'a live tá sem ninguém kkk', 'chat abandonado'],
  hype: ['MELHOR LIVE', 'que live boa', 'tô rindo muito', 'vou chamar os amigos', 'seguindo!', 'chat tá on fire 🔥', 'essa live merece mais views',
    'LENDA', 'sem condições kkkkk', 'compartilhei no grupo'],
  donation: ['toma um café!', 'pra ajudar no setup', 'melhor streamer', 'compra um mic novo kkk', 'manda salve', 'pra pizza', 'sucesso mano',
    'tmj sempre', 'pra internet nova kkk', 'merece demais', 'pro energético', 'vai que vai!', 'pra placa de vídeo nova'],
  troll: ['live paia', 'que jogador ruim', 'desinstala', 'vai trabalhar kkk', 'zzz', 'tô dormindo aqui', 'conteúdo fraco', 'noob demais', 'meu irmão joga melhor'],
  challenge: ['ganhe a próxima rodada sem morrer', 'faça 3 jogadas perfeitas seguidas', 'termine a fase sem tomar dano', 'vença usando só a pistola',
    'acerte o próximo lance difícil', 'faça uma jogada épica AGORA', 'jogue de olhos meio fechados kkk', 'vença sem usar o especial'],
  epicHit: ['CLIPA ISSO!!!', 'QUE JOGADA', 'INSANO', 'NÃO ACREDITO', 'mano do céu', 'LENDA!!!', 'absurdo', 'isso foi limpo demais', 'GGWP'],
  epicMiss: ['F', 'kkkkkkk errou', 'quase', 'foi por pouco', 'F no chat', 'tá nervoso? kkk', 'vish'],
  joke: ['KKKKKKKKKK', 'essa foi boa kkk', 'tô chorando de rir', 'piada de tiozão kkk', 'kkkkk socorro'],
  jokeBad: ['...', 'que piada ruim', 'grilo cantando 🦗', 'nem ri', 'tio do pavê é vc?'],
  ask: ['seguindo!', 'já sigo!', 'segui agora', 'deixei o follow', 'ativei o sininho'],
  giveaway: ['EU QUERO', 'me escolhe!!', 'participando!', 'sorteio!!!', 'eu nunca ganho nada kkk', 'vai que é hoje'],
  raid: ['RAID!!!', 'viemos da raid', 'chegamos!!!', 'salve da raid 🚀'],
  quiet: ['fala com a gente', 'tá mudo?', 'lê o chat!', 'alô streamer', 'responde aí', 'cadê a conversa?', 'conta alguma coisa'],
};

const GENRE = {
  chat: ['conta aquela história', 'qual foi a melhor coisa do seu dia?', 'lê meu comentário!', 'vai jogar hoje?', 'adoro live só de conversa', 'que papo bom', 'mostra o setup', 'o que vc tá vendo aí?', 'abre um jogo aí depois', 'kkkkk essa história', 'conselho amoroso quando?'],
  fps: ['HEADSHOT', 'mira no boneco kkk', 'tá de wall?', 'recarrega!!', 'atrás de vc!', 'que spray', 'clutch!!', 'joga de sniper', 'rush B!'],
  br: ['cai em outro lugar', 'zona tá fechando!', 'pega o colete', 'booyah!', 'tem um no telhado', 'loot ruim kkk', 'top 1 hoje?', 'usa o gel!'],
  horror: ['NÃO ABRE ESSA PORTA', 'eu teria saído correndo', 'que medo', 'tem algo atrás', 'sustooo', 'eu não jogaria isso nem pago', 'aaaaaa', 'liga a lanterna'],
  rpg: ['upa o personagem', 'faz a side quest', 'esse boss é difícil', 'equipa a espada nova', 'vai de mago', 'morreu de novo kkk', 'rola pra desviar'],
  racing: ['freia!!', 'que curva', 'nitro agora!', 'pega o vácuo', 'bateu kkk', 'tá em primeiro?', 'carro top', 'última volta!'],
  sports: ['GOOOOL', 'chuta!', 'que drible', 'juiz ladrão', 'passa a bola', 'que defesa do goleiro', 'joga com o Brasil', 'pênalti!!'],
  moba: ['gank no mid', 'compra item de vida', 'farmando bonito', 'não vai sozinho', 'que ult', 'feeder kkk', 'push na torre', 'pega o dragão'],
  sandbox: ['faz uma casa', 'cuidado com o explosivo kkk', 'pega diamante', 'constrói um castelo', 'que build linda', 'nunca cave pra baixo'],
  platformer: ['pula!', 'que timing', 'esse chefe é difícil', 'quase', 'speedrun?', 'pixel perfect', 'pega a moedinha'],
  cards: ['joga a carta azul', 'que mão boa', 'blefa!', 'esse deck é roubado', 'calma pensa antes', 'combo de cartas!'],
  fighting: ['combo!!!', 'defende!', 'que especial', 'usa o especial kkk', 'perfect!', 'spamando o mesmo golpe kkk', 'K.O.!'],
  sim: ['pousa com cuidado', 'que paisagem', 'turbulência!', 'liga o piloto automático kkk', 'muito realista', 'trem de pouso!!'],
  party: ['é o vermelho!', 'impostor confirmado', 'vota nele', 'suspeito demais', 'skip!', 'ele tava na elétrica'],
  farm: ['planta morango', 'casa com alguém da vila', 'rega as plantas', 'que fazenda bonita', 'vai pescar', 'compra uma vaca'],
  openworld: ['rouba aquele carro', 'foge da polícia!', 'que perseguição', 'pula do prédio kkk', 'faz uma missão', 'cinco estrelas kkk'],
  fishing: ['fisga!!', 'esse é dos grandes', 'cuidado com a linha', 'joga mais pro fundo', 'que paz essa live', 'pescador mente muito kkk', 'solta um pouco!', 'peixão!', 'lambari de novo kkk'],
  obstacle: ['PULA!', 'kkkkk caiu', 'cuidado com a marreta', 'vai vai vai', 'foi empurrado kkk', 'quase na coroa', 'esse piso some!', 'que tombo kkkk', 'classifica!'],
  tanks: ['atira!!', 'recarrega logo', 'protege o casco', 'vai pra colina', 'tem um atrás da pedra', 'que canhão', 'flanqueia ele', 'segura o ponto!', 'ricocheteou kkk'],
  extreme: ['que manobra!', 'perdeu o portão kkk', 'olha a árvore!', 'gira gira', 'que descida', 'vai de cabeça kkk', 'bate o recorde', 'tá voando', 'neve na cara kkk'],
  space: ['atrás de você!', 'desvia do asteroide', 'usa o impulso', 'que tiro', 'trava a mira', 'piloto de elite', 'cuidado com o escudo', 'tá superaquecendo!', 'pew pew kkk'],
};

// reações do chat ao que acontece na gameplay
const GP = {
  kill: ['HEADSHOT', 'que mira!', 'amassou', 'eliminou!', 'brabo demais', 'que bala', 'tá jogando muito'],
  streak: ['QUE SEQUÊNCIA', 'IMPARÁVEL', 'tá on hoje hein', 'monstro!!', 'alguém para esse cara'],
  death: ['F', 'kkkk morreu', 'F no chat', 'foi de base', 'acontece', 'lag kkk'],
  win: ['GG!!', 'VITÓRIA!', 'GGWP', 'mitou', 'que partida!', 'campeão!'],
  lose: ['perdeu kkk', 'não foi dessa vez', 'bora de novo', 'F', 'próxima é nossa'],
  goal: ['GOOOOL', 'QUE GOLAÇO', 'no ângulo!', 'pro fundo da rede!', 'chute de craque'],
  fail: ['quase', 'vish', 'kkkk', 'errou feio', 'foi por pouco'],
  collect: ['boa!', 'isso aí', 'pegou!', 'mais um', 'tá indo bem'],
  boss: ['DERRUBOU O CHEFE!!!', 'LENDÁRIO', 'CLIPA ISSO', 'NÃO ACREDITO', 'que luta!!'],
  crash: ['bateu kkk', 'barbeiro!', 'olha a placa', 'perdeu o freio', 'carteira de papelão'],
  hit: ['toma!', 'acertou', 'combo!', 'bate mais', 'vai vai vai'],
  scare: ['AAAAAAA', 'que susto kkk', 'eu pulei da cadeira', 'socorro', 'gritei aqui'],
  epic: ['ÉPICO!!!', 'CLIPA CLIPA', 'mano do céu', 'INSANO', 'isso foi absurdo'],
  idle: ['joga aí!', 'vai jogar ou não?', 'tá parado por que?', 'acorda!', 'cadê a gameplay?'],
};
export function gameLine(type) { return rnd(GP[type] || P.generic); }

export function pick(kind) { return rnd(P[kind]); }
export function genreLine(genre) { return rnd(GENRE[genre] || P.generic); }

// Escolhe uma mensagem conforme o contexto da live
export function contextLine(ctx) {
  const w = [];
  w.push(['generic', 30], ['greet', ctx.sec < 240 ? 14 : 4], ['genre', 26], ['question', 5]);
  if (ctx.lag) w.push(['lag', 18]);
  if (!ctx.mic) w.push(['noMic', 16]); else if (ctx.mic === 1) w.push(['badMic', 2]);
  if (!ctx.cam) w.push(['noCam', 6]);
  if (ctx.needs.energy < 25) w.push(['tired', 8]);
  if (ctx.needs.hunger < 25) w.push(['hungry', 6]);
  if (ctx.needs.thirst < 25) w.push(['thirsty', 5]);
  if (ctx.cam && ctx.needs.hygiene < 30) w.push(['dirty', 7]);
  if (ctx.hype > 1.1) w.push(['hype', 14]);
  if (ctx.hype < 0.35) w.push(['troll', 5]);
  let total = 0;
  for (const [, n] of w) total += n;
  let r = Math.random() * total;
  for (const [k, n] of w) {
    r -= n;
    if (r <= 0) return k === 'genre' ? genreLine(ctx.genre) : pick(k);
  }
  return pick('generic');
}

export function donationAmount(viewers) {
  const base = [1, 1, 1, 2, 2, 2, 3, 3, 5, 5, 5, 5, 10, 10, 20, 50];
  const mult = 1 + Math.log10(1 + viewers) * 0.1;
  return Math.round(rnd(base) * mult);
}
