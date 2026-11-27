// Ícones dos programas do PC do jogo (desenhos próprios em SVG, sem imagens externas).
const P = (d, extra = '') => `<path d="${d}" ${extra}/>`;
const S = (d, w = 2) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const GLYPH = {
  streamhub: P('M9 7.2v9.6L17 12z'),
  browser: `<circle cx="12" cy="12" r="8.2" fill="none" stroke="#fff" stroke-width="1.8"/>${S('M3.8 12h16.4M12 3.8c3.4 3.2 3.4 13.2 0 16.4M12 3.8c-3.4 3.2-3.4 13.2 0 16.4', 1.5)}`,
  vapor: P('M7 8h10a4.5 4.5 0 0 1 4.3 5.7l-.8 2.8a2.3 2.3 0 0 1-4 .9L14.7 15.5H9.3l-1.8 1.9a2.3 2.3 0 0 1-4-.9l-.8-2.8A4.5 4.5 0 0 1 7 8z') + '<circle cx="16.5" cy="11" r="1.1" fill="#16283c"/><circle cx="14.6" cy="12.8" r="1.1" fill="#16283c"/><path d="M6.4 10.2h1.5v1.1h1.1v1.5H7.9v1.1H6.4v-1.1H5.3v-1.5h1.1z" fill="#16283c"/>',
  bank: P('M12 3.5 21 8v2H3V8zM5 11.5h2.4v6.2H5zm5.8 0h2.4v6.2h-2.4zm5.8 0H19v6.2h-2.4zM3 19h18v1.8H3z'),
  crypto: S('M3.5 16.5 8.5 11l3.6 3 7.4-8', 2.2) + S('M15 6h4.6v4.6', 2.2),
  jobs: P('M21 7.2a5 5 0 0 1-6.7 4.7l-7 7a2.1 2.1 0 0 1-3-3l7-7a5 5 0 0 1 6.5-6.6l-3.3 3.3.5 2.9 2.9.5z'),
  sponsor: P('M12 20.6s-8-5.1-8-10.9a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 10.9-8 10.9z'),
  house: P('M3 11.4 12 3.6l9 7.8V21h-6.4v-6.2H9.4V21H3z'),
  net: S('M3.6 10a12 12 0 0 1 16.8 0M6.8 13.3a7.5 7.5 0 0 1 10.4 0M10 16.5a3 3 0 0 1 4 0', 2) + '<circle cx="12" cy="19.4" r="1.2" fill="#fff"/>',
  cars: P('M5.4 10.8 7 6.6a2 2 0 0 1 1.9-1.3h6.2A2 2 0 0 1 17 6.6l1.6 4.2 1.7 1a1.5 1.5 0 0 1 .7 1.3V18h-2.6a2.2 2.2 0 0 1-4.3 0H9.9a2.2 2.2 0 0 1-4.3 0H3v-4.9a1.5 1.5 0 0 1 .7-1.3zM7.5 10.5h9l-1.1-3.1H8.6z'),
  food: P('M4 11c0-3.6 3.6-6 8-6s8 2.4 8 6zM3.5 12.6h17v1.6h-17zM4.5 15.8h15v1.2a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17z'),
  ach: P('M7 3.5h10V5h3.6v2.6a4 4 0 0 1-3.8 4A5.2 5.2 0 0 1 13 15v2.5h3V20H8v-2.5h3V15a5.2 5.2 0 0 1-3.8-3.4 4 4 0 0 1-3.8-4V5H7zM4.8 6.8v.8A2.2 2.2 0 0 0 7 9.7V6.8zm14.4 0H17v2.9a2.2 2.2 0 0 0 2.2-2.1z'),
  rank: P('M4 13.5h4.2V20H4zM9.9 8h4.2v12H9.9zM15.8 11h4.2v9h-4.2z'),
  map: P('M3.5 6.4 9 4.2l6 2.2 5.5-2.2v13.4L15 19.8l-6-2.2-5.5 2.2zM9.6 6.6v9.4l4.8 1.8V8.4z'),
  sys: P('M3 4.5h18v11.8H3zM5 6.5v7.8h14V6.5zM8.5 18h7v1.8h-7z'),
  settings: S('M4.5 7h9M17.5 7h2M4.5 12h2M10.5 12h9M4.5 17h7M15.5 17h4', 1.9) + '<circle cx="15.5" cy="7" r="2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="8.5" cy="12" r="2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="13.5" cy="17" r="2" fill="none" stroke="#fff" stroke-width="1.8"/>',
  store: S('M3.5 4.5h2.6l2.4 10.8h9.6l2-7.8H7', 1.9) + '<circle cx="9.6" cy="18.8" r="1.6" fill="#fff"/><circle cx="17" cy="18.8" r="1.6" fill="#fff"/>',
  decor: P('M5 10.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V12a2.4 2.4 0 0 1 2 2.4V18h-2v2h-2v-2H7v2H5v-2H3v-3.6A2.4 2.4 0 0 1 5 12z'),
  market: P('M6 8h12l1.5 12.5h-15zM9 8a3 3 0 0 1 6 0h-1.7a1.3 1.3 0 0 0-2.6 0z'),
  desapega: S('M7 7.5h10l-2.4-2.4M17 16.5H7l2.4 2.4', 2) + S('M19 9v2M5 13v2', 2),
  studio: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="12" cy="12" r="4.3" fill="#fff"/>',
  pistaquente: P('M4 14.6l1.5-3.9A2.4 2.4 0 0 1 7.7 9h7.4a2.4 2.4 0 0 1 2 1l2 2.8 1.6.5a1.2 1.2 0 0 1 .9 1.2v2H19a2.4 2.4 0 0 1-4.7 0H9.2a2.4 2.4 0 0 1-4.7 0H3v-1.1a.9.9 0 0 1 1-.8z') + S('M3 6.5h6M5 4h7', 1.6),
  fortim: P('M3 20V8.5h2.6V11h2.8V8.5H11V11h2V8.5h2.6V11h2.8V8.5H21V20h-6.2v-4.6a2.8 2.8 0 0 0-5.6 0V20z'),
  ultimasaida: P('M6.5 3h11v18h-11zM14.5 11.2a1 1 0 1 0 0 2.1 1 1 0 0 0 0-2.1z') + '<path d="M3 21h18" stroke="#fff" stroke-width="1.8"/>',
  maremansa: P('M3.5 12c2.6-3.6 6-5.2 9.4-4.6 2.4.4 4.2 1.9 5.3 3.4l2.8-2.5v7.4l-2.8-2.5c-1.1 1.5-2.9 3-5.3 3.4-3.4.6-6.800-1-9.400-4.600z') + '<circle cx="8.2" cy="11" r="1" fill="#0f5d6e"/>',
  tropeco: P('M12 2.6 14.2 7l4.8.7-3.500 3.400.8 4.800L12 13.600l-4.300 2.300.8-4.800L5 7.700 9.800 7z') + S('M5 20h14M8 17.5v2.5M16 17.5v2.5', 1.8),
  cascoduro: P('M4 13.500h16a2.500 2.500 0 0 1 0 5H4a2.500 2.500 0 0 1 0-5zM7 9h8l1.500 3.500H5.500zM14.500 9.800l6-1.800.4 1.400-6 1.800z') + '<circle cx="7" cy="16" r="1.1" fill="#5a4a22"/><circle cx="12" cy="16" r="1.1" fill="#5a4a22"/><circle cx="17" cy="16" r="1.1" fill="#5a4a22"/>',
  nevesolta: P('M3 19.500 9.500 7l3.500 5.200 2.200-3.200L21 19.500z') + '<path d="M9.500 7l-2 3.900 2-.9 1.300 1.300 1-1.800z" fill="#1c5d8f"/>' + S('M4 21.500l16-2', 1.8),
  orbitazero: P('M12 2.500c2.600 2.400 4 5.600 4 9.200 0 1.700-.3 3.300-.9 4.800H8.900c-.6-1.500-.9-3.100-.9-4.800 0-3.600 1.400-6.800 4-9.200zM6.800 13.500 4 17.500l3.800-.6zM17.200 13.500l2.800 4-3.800-.6zM10.300 18h3.400l-1.700 3.500z') + '<circle cx="12" cy="9.600" r="1.700" fill="#2b1a6b"/>',
  tirocerto: '<circle cx="12" cy="12" r="7.4" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="#fff"/><path d="M12 2.2v4.4M12 17.4v4.4M2.2 12h4.4M17.4 12h4.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  craque: '<circle cx="12" cy="12" r="8.6" fill="#fff"/><path d="M12 7.4l4.2 3-1.6 4.9H9.4l-1.6-4.9z" fill="#0e6b3b"/><path d="M12 3.4v4M20.2 9.4l-4 1M16.9 19l-2.3-3.7M7.1 19l2.3-3.7M3.8 9.4l4 1" stroke="#0e6b3b" stroke-width="1.5"/>',
  golaco: '<circle cx="15.2" cy="8" r="4.4" fill="#fff"/><path d="M3 18.6l1.3-3.5a1.6 1.6 0 0 1 1.5-1h7.3a1.6 1.6 0 0 1 1.3.7l1.7 2.4 2.3.5a1 1 0 0 1 .8 1v1.2H3z" fill="#fff"/><circle cx="7" cy="20" r="1.6" fill="#0b4a26"/><circle cx="15.6" cy="20" r="1.6" fill="#0b4a26"/>',
  baixa: P('M10.2 3.6h3.6v8.2h3.5L12 17.4l-5.3-5.6h3.5zM4 18.6h16v2H4z'),
  game: `<circle cx="12" cy="12" r="6.6" fill="none" stroke="#fff" stroke-width="1.8"/>${S('M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21', 1.8)}<circle cx="12" cy="12" r="1.5" fill="#fff"/>`,
  trash: '',
};

const TILES = {
  streamhub: ['#a970ff', '#6b2bd9'], browser: ['#35a0ff', '#0d5bd1'], vapor: ['#2a475e', '#16283c'], bank: ['#26b36a', '#0f6b3c'],
  crypto: ['#ffb02e', '#e0701a'], jobs: ['#35c3f0', '#0676ad'], sponsor: ['#ff5d8f', '#c2185b'], house: ['#27c2ad', '#00806f'],
  net: ['#40a4ff', '#0058c2'], cars: ['#f25555', '#a81616'], food: ['#ff6464', '#c81e2a'], ach: ['#f5c842', '#b98500'],
  rank: ['#7f71ea', '#4a3ab8'], map: ['#54b85b', '#1f7a37'], sys: ['#7d8ea0', '#3f4e5e'], settings: ['#8e9aa6', '#4c5863'],
  pistaquente: ['#ff5fae', '#7a1fb8'], fortim: ['#d9a86a', '#6e3f18'], ultimasaida: ['#6a1c22', '#120608'],
  maremansa: ['#4fc7b4', '#0f5d6e'], tropeco: ['#ff9ec0', '#d6457f'], cascoduro: ['#c8a765', '#5a4a22'], nevesolta: ['#8fd3ff', '#1c5d8f'], orbitazero: ['#8f72ff', '#2b1a6b'],
  studio: ['#ff4b6e', '#a80f30'], golaco: ['#35d07f', '#0e6b3b'], craque: ['#2bd46f', '#0a5c35'], tirocerto: ['#ff7a4d', '#a3261a'],
  baixa: ['#4fd2a3', '#0c7d68'], store: ['#2f7ff0', '#ff8a00'], decor: ['#c98347', '#7e4217'], market: ['#ee3a3a', '#f5a800'], desapega: ['#2ccdb6', '#0b8a7a'], game: ['#ff8f42', '#a33f12'],
};

// ícone quadrado arredondado de um programa
export function appIcon(id, size = 48) {
  if (id === 'folder') return folderIcon(size);
  if (id === 'trash') return trashIcon(size);
  const t = TILES[id] || ['#667', '#334'];
  return `<span class="osi" style="width:${size}px;height:${size}px;background:linear-gradient(145deg,${t[0]},${t[1]})"><svg viewBox="0 0 24 24" fill="#fff" width="${Math.round(size * 0.68)}" height="${Math.round(size * 0.68)}">${GLYPH[id] || ''}</svg></span>`;
}

export function folderIcon(size = 48) {
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" class="osi-free"><path d="M4 12a4 4 0 0 1 4-4h10.6a4 4 0 0 1 2.8 1.2L24 12h16a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#e8a91f"/><path d="M4 18a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v20a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#fcd462"/></svg>`;
}

export function trashIcon(size = 48) {
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" class="osi-free"><path d="M11 15h26l-2.6 26a3 3 0 0 1-3 2.7H16.6a3 3 0 0 1-3-2.7z" fill="#bcd6ee"/><path d="M11 15h26l-.5 5H11.5z" fill="#8fb4d6"/><rect x="8" y="9" width="32" height="6" rx="2.4" fill="#d8e8f6"/><path d="M19 22l1 16M24 22v16M29 22l-1 16" stroke="#7fa3c4" stroke-width="2" stroke-linecap="round"/></svg>`;
}

// logo próprio do sistema do jogo (StreamOS)
export function osLogo(size = 22) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><defs><linearGradient id="oslg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cf0ff"/><stop offset="1" stop-color="#9b6bff"/></linearGradient></defs><path d="M12 1.6 21 6.8v10.4L12 22.4 3 17.2V6.8z" fill="url(#oslg)"/><path d="M10 8v8l6.2-4z" fill="#10131a"/></svg>`;
}
