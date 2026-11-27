// Tabelas de regras do jogo — compartilhadas entre servidor e navegador.

export const RULES = {
  bagSlots: 30,
  deliveryFee: 25,
  deliverySeconds: 40,
  kwhPrice: 3.2,
  needsPerMinute: { hunger: 100 / (26 * 60), thirst: 100 / (18 * 60), energy: 100 / (20 * 60), hygiene: 100 / (30 * 60) },
  sleepPerSecond: 1.7,        // energia recuperada por segundo dormindo (cama básica)
  affiliateFollowers: 50,     // afiliado: libera inscrições e anúncios, pagando só uma parte
  affiliateShare: 0.5,        // quanto o afiliado recebe de anúncios e inscrições (parceiro recebe tudo)
  partnerFollowers: 5000,     // para virar parceiro é preciso ter os três ao mesmo tempo
  partnerSubs: 200,
  partnerHours: 200,          // horas no relógio do jogo (com o padrão, 1 hora do jogo = 1 minuto real)
  sellRate: 0.35,             // revenda na loja física
  onlineSellRate: 0.25,       // revenda no site de usados
  peripheralRange: 2.6,       // distância máx. de periféricos até o PC
  billEveryDays: 3,           // de quantos em quantos dias do jogo as contas chegam (os preços são por conta)
  billDueDays: 3,
  paintPrice: 300,            // pintura das paredes
  floorPrice: 800,            // troca de piso
  netChangeFee: 20,           // taxa para subir de plano de internet (descer é grátis)
  towPrice: 60,               // guincho
  carSellRate: 0.45,          // revenda de veículos
  hospitalFee: 500,           // conta do hospital ao desmaiar de fome/sede
  loanMax: 100000,            // limite máximo de empréstimo
  loanInterest: 0.25,         // juros do empréstimo
  subPrice: 25,               // inscrição paga por um jogador no canal de outro
  subPay: 5,                  // quanto cada inscrito novo paga ao streamer na live
  subDaily: 0.25,             // renda diária por inscrito
  cryptoFee: 0.03,            // taxa da CriptoBolsa em cada compra/venda
  jobOffersPerDay: 3,         // pedidos novos de serviço de PC por dia
  sponsorCooldownDays: 10,    // dias para poder assinar de novo com a mesma marca
  maxCars: 4,                 // veículos por jogador
  // multiplicadores ajustáveis no painel do administrador (1 = normal)
  followersMult: 1, donationsMult: 1, adsMult: 1, subsMult: 1,
  needsMult: 1, billsMult: 1, miningMult: 1, jobsMult: 1,
};

export const HOUSES = [
  { tier: 0, name: 'Kitnet', price: 0, daily: 70, kwh: 3, desc: 'Um cômodo com cozinha americana e banheiro. Aconchegante (e apertado).' },
  { tier: 1, name: 'Casa Pequena', price: 25000, daily: 180, kwh: 5, desc: 'Ganha sala de estar e um quarto separado.' },
  { tier: 2, name: 'Casa Grande', price: 150000, daily: 450, kwh: 9, desc: 'Garagem para o carro e um escritório só para as lives.' },
  { tier: 3, name: 'Mansão', price: 750000, daily: 1100, kwh: 16, desc: 'Suíte master, salão gigante e piscina. Vida de famoso!' },
];

export const WALL_COLORS = [
  { id: 'branco', name: 'Branco Gelo', color: '#ece8e1' },
  { id: 'areia', name: 'Areia', color: '#e4d2b4' },
  { id: 'cinza', name: 'Cinza Urbano', color: '#b7bcc2' },
  { id: 'azul', name: 'Azul Sereno', color: '#9db8d6' },
  { id: 'verde', name: 'Verde Sálvia', color: '#a9c2a0' },
  { id: 'rosa', name: 'Rosa Antigo', color: '#dfb3b3' },
  { id: 'grafite', name: 'Grafite', color: '#4b5058' },
  { id: 'roxo', name: 'Roxo Gamer', color: '#5e4a86' },
];

export const FLOOR_STYLES = [
  { id: 'madeira', name: 'Madeira Clara' },
  { id: 'madeira_escura', name: 'Madeira Escura' },
  { id: 'porcelanato', name: 'Porcelanato' },
  { id: 'carpete', name: 'Carpete Grafite' },
  { id: 'cimento', name: 'Cimento Queimado' },
];

export const NET_PLANS = [
  { id: 0, name: 'NetVelox Básico', down: 15, up: 3, daily: 10 },
  { id: 1, name: 'NetVelox 50 Mega', down: 50, up: 10, daily: 18 },
  { id: 2, name: 'NetVelox 100 Mega', down: 100, up: 25, daily: 28 },
  { id: 3, name: 'NetVelox Fibra 300', down: 300, up: 80, daily: 45 },
  { id: 4, name: 'NetVelox Fibra 600', down: 600, up: 200, daily: 70 },
  { id: 5, name: 'NetVelox Giga Streamer', down: 1000, up: 400, daily: 100 },
];

export const CARS = [
  { id: 'moto', name: 'Moto Street 160', price: 14000, max: 26, accel: 9, grip: 3.2, type: 'moto' },
  { id: 'popular', name: 'Popular 1.0 Flex', price: 32000, max: 28, accel: 5.5, grip: 2.4, type: 'popular' },
  { id: 'hatch', name: 'Hatch Turbo', price: 75000, max: 36, accel: 7.5, grip: 2.7, type: 'hatch' },
  { id: 'suv', name: 'SUV Urbano', price: 140000, max: 34, accel: 6.5, grip: 2.5, type: 'suv' },
  { id: 'gt', name: 'Esportivo GT', price: 380000, max: 48, accel: 11, grip: 3.2, type: 'gt' },
  { id: 'hyper', name: 'Hiperesportivo V12', price: 1200000, max: 60, accel: 14, grip: 3.6, type: 'hyper' },
];
export const CAR_COLORS = ['#d32f2f', '#1565c0', '#f5f5f5', '#212121', '#ffb300', '#2e7d32', '#8e24aa', '#9e9e9e', '#ff6d00', '#00bcd4'];

// Patrocínios: pagam por minuto (do jogo) de live até completar o contrato
export const SPONSORS = [
  { id: 'energix', name: 'EnergiX Energético', min: 100, perMin: 0.03, minutes: 360, bonus: 50, color: '#c6ff00' },
  { id: 'pizzaria', name: 'Pizzaria Bella Nonna', min: 400, perMin: 0.06, minutes: 480, bonus: 120, color: '#ff7043' },
  { id: 'trono', name: 'Cadeiras TronoGamer', min: 1000, perMin: 0.12, minutes: 600, bonus: 350, color: '#e53935' },
  { id: 'netvelox', name: 'NetVelox Fibra', min: 5000, perMin: 0.3, minutes: 720, bonus: 1200, color: '#00b0ff' },
  { id: 'kabumega', name: 'KaBuMega Hardware', min: 20000, perMin: 0.8, minutes: 900, bonus: 3500, color: '#ff6f00' },
  { id: 'roxinho', name: 'Banco Roxinho', min: 100000, perMin: 2.4, minutes: 1200, bonus: 15000, color: '#8e24aa' },
  { id: 'hypercar', name: 'Motors Hyper', min: 500000, perMin: 7, minutes: 1440, bonus: 60000, color: '#ffd600' },
];

export const ACHIEVEMENTS = [
  { id: 'first_live', name: 'Primeira live', desc: 'Faça sua primeira transmissão.', reward: 30 },
  { id: 'f10', name: 'Primeiros fãs', desc: 'Alcance 10 seguidores.', reward: 30 },
  { id: 'aff', name: 'Afiliado', desc: 'Alcance 50 seguidores e libere as inscrições.', reward: 100 },
  { id: 'partner', name: 'Parceiro oficial', desc: 'Tenha 5.000 seguidores, 200 inscritos e 200 horas de live.', reward: 3000 },
  { id: 'f1k', name: 'Mil seguidores', desc: 'Alcance 1.000 seguidores.', reward: 400 },
  { id: 'f10k', name: 'Placa de Prata', desc: 'Alcance 10 mil seguidores.', reward: 1200, plaque: 'plaque_silver' },
  { id: 'f100k', name: 'Placa de Ouro', desc: 'Alcance 100 mil seguidores.', reward: 6000, plaque: 'plaque_gold' },
  { id: 'f1m', name: 'Placa de Diamante', desc: 'Alcance 1 milhão de seguidores.', reward: 30000, plaque: 'plaque_diamond' },
  { id: 'donation', name: 'Primeira doação', desc: 'Receba uma doação durante a live.', reward: 15 },
  { id: 'v100', name: 'Casa cheia', desc: 'Tenha 100 espectadores ao mesmo tempo.', reward: 200 },
  { id: 'v1000', name: 'Estádio lotado', desc: 'Tenha 1.000 espectadores ao mesmo tempo.', reward: 1000 },
  { id: 'gpu60', name: 'PC Gamer de verdade', desc: 'Monte um PC com placa de vídeo nota 60+.', reward: 100 },
  { id: 'miner', name: 'Minerador', desc: 'Alcance 100 MH/s de mineração.', reward: 100 },
  { id: 'car', name: 'Habilitado', desc: 'Compre seu primeiro veículo.', reward: 50 },
  { id: 'house1', name: 'Casa própria', desc: 'Faça a primeira reforma da casa.', reward: 200 },
  { id: 'mansion', name: 'Vida de rico', desc: 'Tenha uma mansão.', reward: 5000 },
  { id: 'job', name: 'Técnico de PC', desc: 'Entregue um serviço de montagem ou conserto.', reward: 50 },
  { id: 'sponsor', name: 'Patrocinado', desc: 'Assine um contrato de patrocínio.', reward: 50 },
  { id: 'raid', name: 'Invasão!', desc: 'Faça uma raid na live de um amigo.', reward: 50 },
  { id: 'epic10', name: 'Jogador nato', desc: 'Vença 10 partidas, chefes ou desafios do chat jogando nas lives.', reward: 120 },
];

// Lojas físicas da cidade: quais categorias cada balcão vende
export const SHOPS = {
  tech: { name: 'TechMania Informática', cats: ['case', 'mobo', 'cpu', 'cooler', 'ram', 'gpu', 'psu', 'sto', 'monitor', 'keyboard', 'mouse', 'headset', 'mic', 'webcam', 'light', 'green', 'deck', 'capture', 'router', 'acc', 'rig', 'asic'], sells: true },
  decor: { name: 'CasaDecor Móveis', cats: ['desk', 'chair', 'bed', 'sofa', 'table', 'tv', 'kitchen', 'storage', 'decor', 'plant', 'wall', 'rug', 'lamp', 'work'] },
  market: { name: 'Supermercado BomPreço', cats: ['food', 'drink'], shopKey: 'market' },
  snack: { name: 'Lanchonete do Zé', cats: ['food', 'drink'], shopKey: 'snack' },
  games: { name: 'Games & Cia', games: true },
  cars: { name: 'AutoShow Veículos' },
  realty: { name: 'Imobiliária Lar Doce Lar' },
  bank: { name: 'Banco Nacional' },
};

export const STARTER = {
  hunger: 75, thirst: 70, energy: 90, hygiene: 85,
  games: [],
};
