// Programas do PC do jogo. O sistema (StreamOS) e o Navegador já vêm no computador;
// o resto se baixa no site BaixaTudo, ocupa espaço no disco e ganha ícone na área de trabalho.
export const OS_GB = 10;

export const PROGRAMS = [
  { id: 'vapor', name: 'Vapor', icon: 'vapor', size: 1, cat: 'Jogos', desc: 'Loja e biblioteca de jogos. É por ele que você baixa e abre os jogos.' },
  { id: 'studio', name: 'Estúdio Live', icon: 'studio', size: 2, cat: 'Transmissão', desc: 'Grava a tela e transmite ao vivo. Identifica sozinho o jogo que está aberto.' },
  { id: 'crypto', name: 'CriptoBolsa', icon: 'crypto', size: 1, cat: 'Finanças', desc: 'Compra e venda de StreamCoin, gráfico do preço e mineração com o PC.' },
  { id: 'jobs', name: 'Serviços PC', icon: 'jobs', size: 1, cat: 'Trabalho', desc: 'Pedidos de clientes para montar e consertar computadores.' },
];

export const PROGRAM_BY_ID = Object.fromEntries(PROGRAMS.map(a => [a.id, a]));
