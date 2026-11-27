// Catálogo de itens — compartilhado entre servidor e navegador.
// pl = dados de posicionamento: w (largura x), d (profundidade z), h (altura),
//      on: 'floor' | 'any' (chão ou em cima de móveis) | 'wall', solid, surf (altura do tampo)

export const CATEGORIES = {
  case: { name: 'Gabinetes', icon: '🖥️', group: 'pc' },
  mobo: { name: 'Placas-mãe', icon: '🟩', group: 'pc' },
  cpu: { name: 'Processadores', icon: '🔲', group: 'pc' },
  cooler: { name: 'Coolers', icon: '❄️', group: 'pc' },
  ram: { name: 'Memória RAM', icon: '📏', group: 'pc' },
  gpu: { name: 'Placas de vídeo', icon: '🎮', group: 'pc' },
  psu: { name: 'Fontes', icon: '🔌', group: 'pc' },
  sto: { name: 'Armazenamento', icon: '💾', group: 'pc' },
  monitor: { name: 'Monitores', icon: '🖥️', group: 'periph' },
  keyboard: { name: 'Teclados', icon: '⌨️', group: 'periph' },
  mouse: { name: 'Mouses', icon: '🖱️', group: 'periph' },
  headset: { name: 'Headsets', icon: '🎧', group: 'periph' },
  mic: { name: 'Microfones', icon: '🎙️', group: 'periph' },
  webcam: { name: 'Câmeras', icon: '📷', group: 'periph' },
  light: { name: 'Iluminação de live', icon: '💡', group: 'periph' },
  green: { name: 'Tela verde', icon: '🟢', group: 'periph' },
  deck: { name: 'Painel de atalhos', icon: '🎛️', group: 'periph' },
  capture: { name: 'Placas de captura', icon: '📹', group: 'periph' },
  router: { name: 'Roteadores', icon: '📡', group: 'periph' },
  acc: { name: 'Acessórios', icon: '🧩', group: 'periph' },
  rig: { name: 'Rigs de mineração', icon: '⛏️', group: 'mining' },
  asic: { name: 'Mineradoras ASIC', icon: '⛏️', group: 'mining' },
  desk: { name: 'Mesas', icon: '🗄️', group: 'furniture' },
  chair: { name: 'Cadeiras', icon: '🪑', group: 'furniture' },
  bed: { name: 'Camas', icon: '🛏️', group: 'furniture' },
  sofa: { name: 'Sofás e poltronas', icon: '🛋️', group: 'furniture' },
  table: { name: 'Mesas e racks', icon: '🪵', group: 'furniture' },
  tv: { name: 'TV e games', icon: '📺', group: 'furniture' },
  kitchen: { name: 'Cozinha', icon: '🍳', group: 'furniture' },
  storage: { name: 'Armários', icon: '🗄️', group: 'furniture' },
  decor: { name: 'Decoração', icon: '🖼️', group: 'furniture' },
  plant: { name: 'Plantas', icon: '🪴', group: 'furniture' },
  wall: { name: 'Parede', icon: '🖼️', group: 'furniture' },
  rug: { name: 'Tapetes', icon: '🟫', group: 'furniture' },
  lamp: { name: 'Luminárias', icon: '💡', group: 'furniture' },
  work: { name: 'Bancadas', icon: '🛠️', group: 'furniture' },
  plaque: { name: 'Placas de conquista', icon: '🏆', group: 'furniture' },
  food: { name: 'Comidas', icon: '🍔', group: 'food' },
  drink: { name: 'Bebidas', icon: '🥤', group: 'food' },
};

export const ITEMS = {};

function add(cat, shop, list) {
  for (const it of list) {
    it.cat = cat;
    if (it.shop === undefined) it.shop = shop;
    if (!it.icon) it.icon = CATEGORIES[cat].icon;
    ITEMS[it.id] = it;
  }
}

// ---------------------------------------------------------------- Peças de PC
// Gabinetes: form = maior placa-mãe que cabe (itx < matx < atx); gpuMax = placa de vídeo mais comprida (m)
const CASE_PL = { w: 0.22, d: 0.46, h: 0.47, on: 'any', solid: true };
add('case', 'tech', [
  { id: 'case_basic', name: 'Gabinete Office Básico', price: 150, form: 'matx', air: 0, decor: 0, look: { color: '#2a2c30', glass: false, rgb: false }, pl: { ...CASE_PL, h: 0.4, d: 0.4 } },
  { id: 'case_matx_rgb', name: 'Gabinete Micro-ATX Vidro RGB', price: 260, form: 'matx', air: 1, decor: 2, look: { color: '#17181c', glass: true, rgb: true }, pl: { ...CASE_PL, h: 0.42, d: 0.4 } },
  { id: 'case_itx', name: 'Gabinete Mini-ITX Compacto', price: 380, form: 'itx', air: 1, decor: 2, gpuMax: 0.27, look: { color: '#dcdee3', glass: true, rgb: false, small: true }, pl: { w: 0.2, d: 0.36, h: 0.3, on: 'any', solid: true } },
  { id: 'case_rgb', name: 'Gabinete Gamer RGB', price: 420, form: 'atx', air: 1, decor: 3, look: { color: '#141518', glass: true, rgb: true }, pl: CASE_PL },
  { id: 'case_mesh', name: 'Gabinete Airflow Mesh ARGB', price: 560, form: 'atx', air: 3, decor: 3, look: { color: '#1d1f24', glass: true, rgb: true, mesh: true }, pl: CASE_PL },
  { id: 'case_open', name: 'Gabinete Open Frame (Bancada Aberta)', price: 900, form: 'atx', air: 4, decor: 6, look: { color: '#26282d', open: true, rgb: true }, pl: { w: 0.3, d: 0.5, h: 0.5, on: 'any', solid: true } },
  { id: 'case_glass', name: 'Gabinete Vidro Panorâmico', price: 950, form: 'atx', air: 2, decor: 6, look: { color: '#e8e9ee', glass: true, rgb: true }, pl: { ...CASE_PL, w: 0.28 } },
  { id: 'case_dual', name: 'Gabinete Aquário Dual Chamber', price: 1450, form: 'atx', air: 2, decor: 8, look: { color: '#f1f2f5', glass: true, rgb: true, dual: true }, pl: { w: 0.3, d: 0.44, h: 0.46, on: 'any', solid: true } },
  { id: 'case_tower', name: 'Gabinete Full Tower Showcase', price: 1900, form: 'atx', air: 3, decor: 10, look: { color: '#1b1d22', glass: true, rgb: true, big: true }, pl: { w: 0.26, d: 0.55, h: 0.6, on: 'any', solid: true } },
  { id: 'case_client', name: 'PC do Cliente', price: 0, shop: null, form: 'atx', air: 1, decor: 0, look: { color: '#3a3f47', glass: false, rgb: false }, pl: CASE_PL },
]);
add('mobo', 'tech', [
  { id: 'mobo_h310', name: 'Placa-mãe H310M (LGA1151)', price: 300, socket: 'LGA1151', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b365', name: 'Placa-mãe B365M (LGA1151)', price: 420, socket: 'LGA1151', form: 'matx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_z390', name: 'Placa-mãe Z390 Gaming RGB (LGA1151)', price: 950, socket: 'LGA1151', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 3, rgb: true },
  { id: 'mobo_h610', name: 'Placa-mãe H610M (LGA1700)', price: 600, socket: 'LGA1700', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b760d4', name: 'Placa-mãe B760M DDR4 (LGA1700)', price: 850, socket: 'LGA1700', form: 'matx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_b760', name: 'Placa-mãe B760 Gaming (LGA1700)', price: 1100, socket: 'LGA1700', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 3 },
  { id: 'mobo_z790i', name: 'Placa-mãe Z790-I Mini-ITX (LGA1700)', price: 1900, socket: 'LGA1700', form: 'itx', ramType: 'DDR5', ramSlots: 2, stoSlots: 2, rgb: true },
  { id: 'mobo_z790', name: 'Placa-mãe Z790 Elite RGB (LGA1700)', price: 2200, socket: 'LGA1700', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
  { id: 'mobo_b860', name: 'Placa-mãe B860M (LGA1851)', price: 1150, socket: 'LGA1851', form: 'matx', ramType: 'DDR5', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_z890', name: 'Placa-mãe Z890 Apex RGB (LGA1851)', price: 2700, socket: 'LGA1851', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
  { id: 'mobo_b450', name: 'Placa-mãe B450M (AM4)', price: 380, socket: 'AM4', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_a520', name: 'Placa-mãe A520M (AM4)', price: 450, socket: 'AM4', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b550', name: 'Placa-mãe B550 Gaming Pro (AM4)', price: 900, socket: 'AM4', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 3 },
  { id: 'mobo_b550i', name: 'Placa-mãe B550-I Mini-ITX (AM4)', price: 1050, socket: 'AM4', form: 'itx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_x570', name: 'Placa-mãe X570 Master RGB (AM4)', price: 1500, socket: 'AM4', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 4, rgb: true },
  { id: 'mobo_a620', name: 'Placa-mãe A620M (AM5)', price: 800, socket: 'AM5', form: 'matx', ramType: 'DDR5', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b650m', name: 'Placa-mãe B650M (AM5)', price: 1050, socket: 'AM5', form: 'matx', ramType: 'DDR5', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_b650', name: 'Placa-mãe B650 Gaming WiFi (AM5)', price: 1450, socket: 'AM5', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 3 },
  { id: 'mobo_b650i', name: 'Placa-mãe B650E-I Mini-ITX (AM5)', price: 1800, socket: 'AM5', form: 'itx', ramType: 'DDR5', ramSlots: 2, stoSlots: 2, rgb: true },
  { id: 'mobo_x870', name: 'Placa-mãe X870E Hero RGB (AM5)', price: 3000, socket: 'AM5', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
]);
// igpu = vídeo integrado: o PC funciona sem placa de vídeo, com esse desempenho gráfico
add('cpu', 'tech', [
  { id: 'cpu_g5400', name: 'Intex Pentiun Gold G5400', price: 200, socket: 'LGA1151', score: 11, w: 54, coolReq: 1, igpu: 3 },
  { id: 'cpu_i3_9100', name: 'Intex Kore i3-9100', price: 350, socket: 'LGA1151', score: 18, w: 65, coolReq: 1, igpu: 4 },
  { id: 'cpu_i5_9400', name: 'Intex Kore i5-9400F', price: 520, socket: 'LGA1151', score: 26, w: 65, coolReq: 1 },
  { id: 'cpu_i7_9700', name: 'Intex Kore i7-9700K', price: 900, socket: 'LGA1151', score: 34, w: 95, coolReq: 2, igpu: 4 },
  { id: 'cpu_i9_9900', name: 'Intex Kore i9-9900K', price: 1250, socket: 'LGA1151', score: 39, w: 120, coolReq: 2, igpu: 4 },
  { id: 'cpu_i3_12100', name: 'Intex Kore i3-12100F', price: 620, socket: 'LGA1700', score: 30, w: 60, coolReq: 1 },
  { id: 'cpu_i5_12400', name: 'Intex Kore i5-12400F', price: 900, socket: 'LGA1700', score: 44, w: 65, coolReq: 1 },
  { id: 'cpu_i5_13400', name: 'Intex Kore i5-13400F', price: 1150, socket: 'LGA1700', score: 50, w: 65, coolReq: 1 },
  { id: 'cpu_i5_14600', name: 'Intex Kore i5-14600K', price: 1700, socket: 'LGA1700', score: 62, w: 125, coolReq: 2, igpu: 5 },
  { id: 'cpu_i7_14700', name: 'Intex Kore i7-14700K', price: 2600, socket: 'LGA1700', score: 78, w: 150, coolReq: 3, igpu: 5 },
  { id: 'cpu_i9_14900', name: 'Intex Kore i9-14900K', price: 3900, socket: 'LGA1700', score: 92, w: 200, coolReq: 3, igpu: 5 },
  { id: 'cpu_u5_245', name: 'Intex Kore Ultra 5 245K', price: 2000, socket: 'LGA1851', score: 68, w: 125, coolReq: 2, igpu: 7 },
  { id: 'cpu_u7_265', name: 'Intex Kore Ultra 7 265K', price: 2900, socket: 'LGA1851', score: 84, w: 150, coolReq: 3, igpu: 7 },
  { id: 'cpu_u9_285', name: 'Intex Kore Ultra 9 285K', price: 4300, socket: 'LGA1851', score: 96, w: 170, coolReq: 3, igpu: 8 },
  { id: 'cpu_r3_4100', name: 'AMX Ryzer 3 4100', price: 380, socket: 'AM4', score: 24, w: 65, coolReq: 1 },
  { id: 'cpu_r5_5600g', name: 'AMX Ryzer 5 5600G', price: 700, socket: 'AM4', score: 38, w: 65, coolReq: 1, igpu: 9 },
  { id: 'cpu_r5_5600', name: 'AMX Ryzer 5 5600', price: 750, socket: 'AM4', score: 42, w: 65, coolReq: 1 },
  { id: 'cpu_r7_5700x', name: 'AMX Ryzer 7 5700X', price: 1150, socket: 'AM4', score: 52, w: 65, coolReq: 1 },
  { id: 'cpu_r7_5800', name: 'AMX Ryzer 7 5800X3D', price: 1800, socket: 'AM4', score: 63, w: 105, coolReq: 2 },
  { id: 'cpu_r9_5950x', name: 'AMX Ryzer 9 5950X', price: 2300, socket: 'AM4', score: 70, w: 105, coolReq: 3 },
  { id: 'cpu_r5_8600g', name: 'AMX Ryzer 5 8600G', price: 1300, socket: 'AM5', score: 50, w: 65, coolReq: 1, igpu: 14 },
  { id: 'cpu_r5_7600', name: 'AMX Ryzer 5 7600', price: 1300, socket: 'AM5', score: 55, w: 65, coolReq: 1, igpu: 3 },
  { id: 'cpu_r7_9700x', name: 'AMX Ryzer 7 9700X', price: 2200, socket: 'AM5', score: 74, w: 105, coolReq: 2, igpu: 3 },
  { id: 'cpu_r7_7800', name: 'AMX Ryzer 7 7800X3D', price: 2700, socket: 'AM5', score: 82, w: 120, coolReq: 2, igpu: 3 },
  { id: 'cpu_r7_9800x3d', name: 'AMX Ryzer 7 9800X3D', price: 3600, socket: 'AM5', score: 96, w: 120, coolReq: 2, igpu: 3 },
  { id: 'cpu_r9_9950', name: 'AMX Ryzer 9 9950X', price: 4700, socket: 'AM5', score: 100, w: 170, coolReq: 3, igpu: 3 },
  { id: 'cpu_r9_9950x3d', name: 'AMX Ryzer 9 9950X3D', price: 5600, socket: 'AM5', score: 108, w: 170, coolReq: 3, igpu: 3 },
]);
// kind: box | tower | aio (radiador com 'fans' ventoinhas) | loop (water cooling custom)
add('cooler', 'tech', [
  { id: 'cool_box', name: 'Cooler Box Padrão', price: 50, tier: 1 },
  { id: 'cool_rgb120', name: 'Air Cooler Torre 120mm ARGB', price: 160, tier: 2, rgb: true, kind: 'tower' },
  { id: 'cool_tower', name: 'Air Cooler Torre Dupla', price: 250, tier: 2 },
  { id: 'cool_premium', name: 'Air Cooler Premium Torre Dupla', price: 520, tier: 3, kind: 'tower2' },
  { id: 'cool_wc240', name: 'Water Cooler 240mm RGB', price: 600, tier: 3, rgb: true },
  { id: 'cool_wc280', name: 'Water Cooler 280mm ARGB', price: 780, tier: 3, rgb: true, kind: 'aio', fans: 2, big: true },
  { id: 'cool_wc360', name: 'Water Cooler 360mm Elite', price: 1000, tier: 4, rgb: true },
  { id: 'cool_wc420', name: 'Water Cooler 420mm Extreme', price: 1500, tier: 4, rgb: true, kind: 'aio', fans: 3, big: true },
  { id: 'cool_custom', name: 'Water Cooling Custom (Loop Completo)', price: 3200, tier: 5, rgb: 3, kind: 'loop' },
]);
add('ram', 'tech', [
  { id: 'ram_4_d4', name: 'Memória 4GB DDR4 2400', price: 90, ramType: 'DDR4', gb: 4 },
  { id: 'ram_8_d4', name: 'Memória 8GB DDR4 3200', price: 160, ramType: 'DDR4', gb: 8 },
  { id: 'ram_8_d4r', name: 'Memória 8GB DDR4 3200 RGB', price: 210, ramType: 'DDR4', gb: 8, rgb: true },
  { id: 'ram_16_d4', name: 'Memória 16GB DDR4 3600 RGB', price: 320, ramType: 'DDR4', gb: 16, rgb: true },
  { id: 'ram_32_d4', name: 'Memória 32GB DDR4 3600 RGB', price: 700, ramType: 'DDR4', gb: 32, rgb: true },
  { id: 'ram_8_d5', name: 'Memória 8GB DDR5 4800', price: 250, ramType: 'DDR5', gb: 8 },
  { id: 'ram_16_d5', name: 'Memória 16GB DDR5 5600', price: 430, ramType: 'DDR5', gb: 16 },
  { id: 'ram_32_d5', name: 'Memória 32GB DDR5 6400 RGB', price: 900, ramType: 'DDR5', gb: 32, rgb: true },
  { id: 'ram_48_d5', name: 'Memória 48GB DDR5 6000 RGB', price: 1450, ramType: 'DDR5', gb: 48, rgb: true },
  { id: 'ram_64_d5', name: 'Memória 64GB DDR5 6400', price: 2400, ramType: 'DDR5', gb: 64 },
]);
add('gpu', 'tech', [
  { id: 'gpu_gt710', name: 'NVIDEO GTZ 710 2GB', price: 130, score: 5, w: 19, mh: 1, len: 0.15 },
  { id: 'gpu_750', name: 'NVIDEO GTZ 750 Ti', price: 250, score: 8, w: 60, mh: 4, len: 0.17 },
  { id: 'gpu_1050ti', name: 'NVIDEO GTZ 1050 Ti', price: 480, score: 12, w: 75, mh: 7, len: 0.17 },
  { id: 'gpu_1650', name: 'NVIDEO GTZ 1650', price: 800, score: 18, w: 75, mh: 10, len: 0.18 },
  { id: 'gpu_rz580', name: 'Radeen RZ 580 8GB', price: 900, score: 16, w: 185, mh: 22, len: 0.24 },
  { id: 'gpu_2060s', name: 'NVIDEO RTZ 2060 Super', price: 1250, score: 28, w: 175, mh: 22, len: 0.23 },
  { id: 'gpu_rz6600', name: 'Radeen RZ 6600', price: 1400, score: 33, w: 130, mh: 26, len: 0.21 },
  { id: 'gpu_3060', name: 'NVIDEO RTZ 3060 12GB', price: 1800, score: 38, w: 170, mh: 32, len: 0.24 },
  { id: 'gpu_4060', name: 'NVIDEO RTZ 4060', price: 1900, score: 42, w: 115, mh: 28, len: 0.2 },
  { id: 'gpu_4060ti', name: 'NVIDEO RTZ 4060 Ti 16GB', price: 2600, score: 48, w: 165, mh: 36, len: 0.24 },
  { id: 'gpu_rz7800', name: 'Radeen RZ 7800 XT', price: 3200, score: 56, w: 263, mh: 50, len: 0.27, rgb: true },
  { id: 'gpu_4070', name: 'NVIDEO RTZ 4070 Super', price: 4000, score: 62, w: 220, mh: 55, len: 0.27, rgb: true },
  { id: 'gpu_5070', name: 'NVIDEO RTZ 5070', price: 4300, score: 68, w: 250, mh: 58, len: 0.25, rgb: true },
  { id: 'gpu_rz9070', name: 'Radeen RZ 9070 XT', price: 5200, score: 76, w: 304, mh: 68, len: 0.29, rgb: true },
  { id: 'gpu_rz7900', name: 'Radeen RZ 7900 XTX', price: 6500, score: 82, w: 355, mh: 75, len: 0.29, rgb: true },
  { id: 'gpu_4080s', name: 'NVIDEO RTZ 4080 Super', price: 7600, score: 88, w: 320, mh: 86, len: 0.31, rgb: true },
  { id: 'gpu_5080', name: 'NVIDEO RTZ 5080', price: 9200, score: 96, w: 360, mh: 94, len: 0.31, rgb: true },
  { id: 'gpu_4090', name: 'NVIDEO RTZ 4090', price: 12500, score: 108, w: 450, mh: 106, len: 0.33, rgb: true },
  { id: 'gpu_5090', name: 'NVIDEO RTZ 5090', price: 14500, score: 120, w: 575, mh: 115, len: 0.31, rgb: true },
]);
add('psu', 'tech', [
  { id: 'psu_200', name: 'Fonte Genérica 200W', price: 70, watts: 200 },
  { id: 'psu_300', name: 'Fonte Genérica 300W', price: 120, watts: 300 },
  { id: 'psu_400', name: 'Fonte 400W 80 Plus White', price: 200, watts: 400 },
  { id: 'psu_500', name: 'Fonte 500W 80 Plus', price: 300, watts: 500 },
  { id: 'psu_650', name: 'Fonte 650W Bronze', price: 450, watts: 650 },
  { id: 'psu_750', name: 'Fonte 750W Gold', price: 650, watts: 750 },
  { id: 'psu_850', name: 'Fonte 850W Gold Modular', price: 850, watts: 850 },
  { id: 'psu_1000', name: 'Fonte 1000W Gold Modular', price: 1250, watts: 1000 },
  { id: 'psu_1200', name: 'Fonte 1200W Platinum', price: 1700, watts: 1200 },
  { id: 'psu_1600', name: 'Fonte 1600W Titanium', price: 2900, watts: 1600 },
]);
// speed: 1 HD (abre os jogos devagar), 2 SSD SATA, 3 SSD NVMe, 4 SSD Gen5.
// O disco guarda o sistema, os programas e os jogos. Os mais fracos são pensados no tamanho dos jogos:
// o de 80 GB guarda tudo o que existe hoje e quase não sobra espaço; cada degrau abre lugar para mais alguns.
add('sto', 'tech', [
  { id: 'sto_hdd80', name: 'HD 80GB 5400rpm', price: 55, gb: 80, speed: 1 },
  { id: 'sto_hdd120', name: 'HD 120GB 5400rpm', price: 70, gb: 120, speed: 1 },
  { id: 'sto_hdd160', name: 'HD 160GB 5400rpm', price: 85, gb: 160, speed: 1 },
  { id: 'sto_hdd320', name: 'HD 320GB 7200rpm', price: 110, gb: 320, speed: 1 },
  { id: 'sto_hdd500', name: 'HD 500GB 7200rpm', price: 150, gb: 500, speed: 1 },
  { id: 'sto_hdd1t', name: 'HD 1TB 7200rpm', price: 220, gb: 1000, speed: 1 },
  { id: 'sto_ssd120', name: 'SSD SATA 120GB', price: 95, gb: 120, speed: 2 },
  { id: 'sto_ssd480', name: 'SSD SATA 480GB', price: 230, gb: 480, speed: 2 },
  { id: 'sto_ssd1t', name: 'SSD SATA 1TB', price: 400, gb: 1000, speed: 2 },
  { id: 'sto_nvme250', name: 'SSD NVMe 250GB', price: 190, gb: 250, speed: 3 },
  { id: 'sto_nvme1t', name: 'SSD NVMe 1TB', price: 450, gb: 1000, speed: 3 },
  { id: 'sto_hdd4t', name: 'HD 4TB', price: 620, gb: 4000, speed: 1 },
  { id: 'sto_nvme2t', name: 'SSD NVMe 2TB', price: 850, gb: 2000, speed: 3 },
  { id: 'sto_hdd8t', name: 'HD 8TB', price: 1100, gb: 8000, speed: 1 },
  { id: 'sto_gen5', name: 'SSD NVMe Gen5 2TB', price: 1500, gb: 2000, speed: 4 },
  { id: 'sto_nvme4t', name: 'SSD NVMe 4TB', price: 1600, gb: 4000, speed: 3 },
]);

// ---------------------------------------------------------------- Periféricos
add('monitor', 'tech', [
  // inch, res e hz definem de verdade o tamanho e a nitidez da tela do PC, e o limite de FPS nos jogos
  { id: 'mon_17', name: 'Monitor 17" Antigo 4:3', price: 180, tier: 1, inch: 17, res: [1024, 768], hz: 60, panel: 'tn', pl: { w: 0.4, d: 0.18, h: 0.4, on: 'any', solid: true } },
  { id: 'mon_19', name: 'Monitor 19" HD', price: 350, tier: 1, inch: 19, res: [1366, 768], hz: 60, panel: 'tn', pl: { w: 0.46, d: 0.18, h: 0.38, on: 'any', solid: true } },
  { id: 'mon_24', name: 'Monitor 24" Full HD 144Hz', price: 1000, tier: 2, decor: 1, inch: 24, res: [1920, 1080], hz: 144, panel: 'va', pl: { w: 0.56, d: 0.2, h: 0.45, on: 'any', solid: true } },
  { id: 'mon_27', name: 'Monitor 27" 2K 165Hz', price: 2000, tier: 3, decor: 2, inch: 27, res: [2560, 1440], hz: 165, panel: 'ips', pl: { w: 0.63, d: 0.22, h: 0.5, on: 'any', solid: true } },
  { id: 'mon_27_4k', name: 'Monitor 27" 4K 160Hz IPS', price: 3400, tier: 4, decor: 3, inch: 27, res: [3840, 2160], hz: 160, panel: 'ips', look: { white: true }, pl: { w: 0.62, d: 0.22, h: 0.52, on: 'any', solid: true } },
  { id: 'mon_34', name: 'Monitor 34" Ultrawide Curvo', price: 4200, tier: 4, decor: 4, inch: 34, res: [3440, 1440], hz: 144, panel: 'va', pl: { w: 0.82, d: 0.25, h: 0.5, on: 'any', solid: true } },
  { id: 'mon_32_oled', name: 'Monitor 32" OLED 240Hz', price: 6900, tier: 5, decor: 5, inch: 32, res: [3840, 2160], hz: 240, panel: 'oled', look: { thin: true }, pl: { w: 0.72, d: 0.24, h: 0.56, on: 'any', solid: true } },
  { id: 'mon_49', name: 'Monitor 49" Super Ultrawide', price: 8500, tier: 5, decor: 6, inch: 49, res: [5120, 1440], hz: 120, panel: 'va', look: { thin: true }, pl: { w: 1.2, d: 0.32, h: 0.55, on: 'any', solid: true } },
]);
add('keyboard', 'tech', [
  { id: 'kb_basic', name: 'Teclado Básico', price: 40, tier: 1, pl: { w: 0.44, d: 0.15, h: 0.03, on: 'any', solid: false } },
  { id: 'kb_tkl', name: 'Teclado Mecânico TKL Branco', price: 260, tier: 2, decor: 1, look: { body: '#e9e9ec', keys: 'white' }, pl: { w: 0.36, d: 0.14, h: 0.04, on: 'any', solid: false } },
  { id: 'kb_mech', name: 'Teclado Mecânico RGB', price: 320, tier: 2, rgb: true, decor: 1, pl: { w: 0.44, d: 0.15, h: 0.04, on: 'any', solid: false } },
  { id: 'kb_pro', name: 'Teclado Pro Magnético', price: 950, tier: 3, rgb: true, decor: 2, pl: { w: 0.36, d: 0.14, h: 0.04, on: 'any', solid: false } },
  { id: 'kb_custom', name: 'Teclado Custom 75% RGB', price: 1600, tier: 4, rgb: true, decor: 3, look: { body: '#3b3f8f', alu: true }, pl: { w: 0.33, d: 0.14, h: 0.045, on: 'any', solid: false } },
]);
add('mouse', 'tech', [
  { id: 'mouse_basic', name: 'Mouse Básico', price: 30, tier: 1, pl: { w: 0.07, d: 0.11, h: 0.04, on: 'any', solid: false } },
  { id: 'mouse_gamer', name: 'Mouse Gamer RGB', price: 180, tier: 2, rgb: true, pl: { w: 0.07, d: 0.12, h: 0.04, on: 'any', solid: false } },
  { id: 'mouse_wl', name: 'Mouse Gamer Sem Fio', price: 280, tier: 2, look: { color: '#2b2f3a' }, pl: { w: 0.068, d: 0.12, h: 0.04, on: 'any', solid: false } },
  { id: 'mouse_pro', name: 'Mouse Pro Sem Fio', price: 700, tier: 3, pl: { w: 0.065, d: 0.12, h: 0.04, on: 'any', solid: false } },
  { id: 'mouse_ultra', name: 'Mouse Ultraleve 8K Pro', price: 1100, tier: 4, decor: 1, look: { color: '#ff4fa3' }, pl: { w: 0.063, d: 0.118, h: 0.038, on: 'any', solid: false } },
]);
add('headset', 'tech', [
  { id: 'hs_basic', name: 'Headset Básico c/ Microfone', price: 90, tier: 1, micTier: 1, pl: { w: 0.18, d: 0.08, h: 0.2, on: 'any', solid: false } },
  { id: 'hs_gamer', name: 'Headset Gamer 7.1', price: 420, tier: 2, micTier: 1, rgb: true, pl: { w: 0.2, d: 0.09, h: 0.21, on: 'any', solid: false } },
  { id: 'hs_studio', name: 'Fone de Estúdio Pro', price: 1200, tier: 3, micTier: 0, pl: { w: 0.2, d: 0.09, h: 0.21, on: 'any', solid: false } },
  { id: 'hs_wireless', name: 'Headset Sem Fio Pro', price: 1500, tier: 3, micTier: 2, rgb: true, decor: 1, pl: { w: 0.2, d: 0.09, h: 0.21, on: 'any', solid: false } },
]);
add('mic', 'tech', [
  { id: 'mic_lapel', name: 'Microfone de Lapela', price: 80, tier: 1, pl: { w: 0.08, d: 0.08, h: 0.06, on: 'any', solid: false } },
  { id: 'mic_usb', name: 'Microfone USB Condensador', price: 450, tier: 2, pl: { w: 0.12, d: 0.12, h: 0.28, on: 'any', solid: false } },
  { id: 'mic_xlr', name: 'Microfone XLR + Interface', price: 1800, tier: 3, decor: 1, pl: { w: 0.2, d: 0.15, h: 0.4, on: 'any', solid: false } },
  { id: 'mic_dyn', name: 'Microfone Dinâmico Broadcast + Braço', price: 3200, tier: 4, decor: 2, pl: { w: 0.3, d: 0.3, h: 0.55, on: 'any', solid: false } },
]);
add('webcam', 'tech', [
  { id: 'cam_720', name: 'Webcam 720p', price: 120, tier: 1, pl: { w: 0.1, d: 0.07, h: 0.08, on: 'any', solid: false } },
  { id: 'cam_1080', name: 'Webcam Full HD 60fps', price: 450, tier: 2, pl: { w: 0.11, d: 0.07, h: 0.09, on: 'any', solid: false } },
  { id: 'cam_4k', name: 'Câmera 4K Streamer', price: 2500, tier: 3, decor: 1, pl: { w: 0.14, d: 0.16, h: 0.3, on: 'any', solid: false } },
  { id: 'cam_mirrorless', name: 'Câmera Mirrorless + Lente', price: 7500, tier: 4, decor: 2, pl: { w: 0.16, d: 0.2, h: 0.34, on: 'any', solid: false } },
]);
add('light', 'tech', [
  { id: 'light_ring', name: 'Ring Light com Tripé', price: 150, tier: 1, pl: { w: 0.4, d: 0.4, h: 1.6, on: 'floor', solid: true } },
  { id: 'light_bar', name: 'Luminária LED de Mesa com Braço', price: 260, tier: 1, pl: { w: 0.3, d: 0.2, h: 0.45, on: 'any', solid: false } },
  { id: 'light_panel', name: 'Painel LED RGB', price: 400, tier: 1, decor: 3, pl: { w: 0.3, d: 0.12, h: 0.4, on: 'any', solid: false } },
  { id: 'light_tube', name: 'Bastão de Luz RGB (Tubo LED)', price: 520, tier: 1, decor: 3, pl: { w: 0.3, d: 0.3, h: 1.5, on: 'floor', solid: true } },
  { id: 'light_softbox', name: 'Kit Softbox Profissional', price: 650, tier: 2, pl: { w: 0.6, d: 0.6, h: 1.8, on: 'floor', solid: true } },
  { id: 'light_key', name: 'Key Light LED de Mesa', price: 900, tier: 2, decor: 1, pl: { w: 0.36, d: 0.2, h: 0.6, on: 'any', solid: false } },
]);
add('green', 'tech', [
  { id: 'green_screen', name: 'Tela Verde Retrátil', price: 380, pl: { w: 1.5, d: 0.3, h: 1.9, on: 'floor', solid: true } },
]);
add('deck', 'tech', [
  { id: 'stream_deck', name: 'Painel de Atalhos (Deck)', price: 900, tier: 1, decor: 1, pl: { w: 0.12, d: 0.09, h: 0.05, on: 'any', solid: false } },
  { id: 'stream_deck_xl', name: 'Painel de Atalhos XL (32 teclas)', price: 1700, tier: 2, decor: 2, pl: { w: 0.19, d: 0.12, h: 0.06, on: 'any', solid: false } },
]);
// placa de captura: codifica a live por hardware (alivia o processador)
add('capture', 'tech', [
  { id: 'cap_hd60', name: 'Placa de Captura Full HD60', price: 900, tier: 1, pl: { w: 0.12, d: 0.08, h: 0.025, on: 'any', solid: false } },
  { id: 'cap_4k', name: 'Placa de Captura 4K60 Pro', price: 2400, tier: 2, decor: 1, pl: { w: 0.14, d: 0.1, h: 0.03, on: 'any', solid: false } },
]);
// roteador perto do PC: conexão mais estável na live e downloads mais rápidos
add('router', 'tech', [
  { id: 'router_ac', name: 'Roteador Wi-Fi 5 Dual Band', price: 250, tier: 1, pl: { w: 0.22, d: 0.14, h: 0.17, on: 'any', solid: false } },
  { id: 'router_ax', name: 'Roteador Gamer Wi-Fi 6', price: 900, tier: 2, decor: 1, pl: { w: 0.26, d: 0.18, h: 0.2, on: 'any', solid: false } },
  { id: 'router_be', name: 'Roteador Wi-Fi 7 Tri-Band', price: 2200, tier: 3, decor: 2, pl: { w: 0.28, d: 0.2, h: 0.24, on: 'any', solid: false } },
]);
add('acc', 'tech', [
  { id: 'hs_stand', name: 'Suporte de Headset RGB', price: 150, decor: 1, pl: { w: 0.12, d: 0.12, h: 0.27, on: 'any', solid: false } },
  { id: 'pad_rgb', name: 'Mousepad Gamer RGB XL', price: 180, decor: 2, pl: { w: 0.8, d: 0.3, h: 0.004, on: 'any', solid: false, surf: 0.004 } },
  { id: 'spk_pair', name: 'Caixas de Som 2.0 de Mesa', price: 220, decor: 1, pl: { w: 0.7, d: 0.14, h: 0.2, on: 'any', solid: false } },
  { id: 'gamepad', name: 'Controle Sem Fio', price: 350, decor: 1, pl: { w: 0.16, d: 0.11, h: 0.06, on: 'any', solid: false } },
  { id: 'soundbar', name: 'Soundbar RGB', price: 650, decor: 3, pl: { w: 0.6, d: 0.09, h: 0.07, on: 'any', solid: false } },
]);

// ---------------------------------------------------------------- Mais hardware
add('cpu', 'tech', [
  { id: 'cpu_i3_10100', name: 'Intex Kore i3-10100F', price: 420, socket: 'LGA1200', score: 22, w: 65, coolReq: 1 },
  { id: 'cpu_i5_10400', name: 'Intex Kore i5-10400F', price: 650, socket: 'LGA1200', score: 32, w: 65, coolReq: 1 },
  { id: 'cpu_i5_11400', name: 'Intex Kore i5-11400F', price: 760, socket: 'LGA1200', score: 38, w: 65, coolReq: 1 },
  { id: 'cpu_i7_11700', name: 'Intex Kore i7-11700K', price: 1500, socket: 'LGA1200', score: 52, w: 125, coolReq: 2, igpu: 5 },
  { id: 'cpu_i9_11900', name: 'Intex Kore i9-11900K', price: 2000, socket: 'LGA1200', score: 58, w: 125, coolReq: 3, igpu: 5 },
  { id: 'cpu_i5_12600', name: 'Intex Kore i5-12600K', price: 1300, socket: 'LGA1700', score: 56, w: 125, coolReq: 2, igpu: 5 },
  { id: 'cpu_i7_12700', name: 'Intex Kore i7-12700K', price: 2000, socket: 'LGA1700', score: 68, w: 125, coolReq: 2, igpu: 5 },
  { id: 'cpu_i9_13900', name: 'Intex Kore i9-13900K', price: 3300, socket: 'LGA1700', score: 88, w: 180, coolReq: 3, igpu: 5 },
  { id: 'cpu_u5_225', name: 'Intex Kore Ultra 5 225F', price: 1500, socket: 'LGA1851', score: 58, w: 65, coolReq: 1 },
  { id: 'cpu_r3_3200g', name: 'AMX Ryzer 3 3200G', price: 420, socket: 'AM4', score: 20, w: 65, coolReq: 1, igpu: 6 },
  { id: 'cpu_r5_3600', name: 'AMX Ryzer 5 3600', price: 560, socket: 'AM4', score: 32, w: 65, coolReq: 1 },
  { id: 'cpu_r5_4500', name: 'AMX Ryzer 5 4500', price: 480, socket: 'AM4', score: 30, w: 65, coolReq: 1 },
  { id: 'cpu_r7_5700g', name: 'AMX Ryzer 7 5700G', price: 1050, socket: 'AM4', score: 48, w: 65, coolReq: 1, igpu: 10 },
  { id: 'cpu_r7_5800x', name: 'AMX Ryzer 7 5800X', price: 1400, socket: 'AM4', score: 58, w: 105, coolReq: 2 },
  { id: 'cpu_r9_5900x', name: 'AMX Ryzer 9 5900X', price: 1900, socket: 'AM4', score: 66, w: 105, coolReq: 2 },
  { id: 'cpu_r5_9600x', name: 'AMX Ryzer 5 9600X', price: 1800, socket: 'AM5', score: 64, w: 65, coolReq: 1, igpu: 3 },
  { id: 'cpu_r9_7900x', name: 'AMX Ryzer 9 7900X', price: 2800, socket: 'AM5', score: 80, w: 170, coolReq: 3, igpu: 3 },
  { id: 'cpu_r9_9900x', name: 'AMX Ryzer 9 9900X', price: 3600, socket: 'AM5', score: 88, w: 120, coolReq: 2, igpu: 3 },
  { id: 'cpu_r9_7950x3d', name: 'AMX Ryzer 9 7950X3D', price: 4400, socket: 'AM5', score: 98, w: 120, coolReq: 3, igpu: 3 },
  { id: 'cpu_tr_7960x', name: 'AMX Threadrunner 7960X (24 núcleos)', price: 9800, socket: 'sTR5', score: 118, w: 350, coolReq: 4 },
  { id: 'cpu_tr_7980x', name: 'AMX Threadrunner 7980X (64 núcleos)', price: 22000, socket: 'sTR5', score: 135, w: 350, coolReq: 5 },
]);
add('mobo', 'tech', [
  { id: 'mobo_h510', name: 'Placa-mãe H510M (LGA1200)', price: 480, socket: 'LGA1200', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b560', name: 'Placa-mãe B560M (LGA1200)', price: 720, socket: 'LGA1200', form: 'matx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_z590', name: 'Placa-mãe Z590 Gaming RGB (LGA1200)', price: 1500, socket: 'LGA1200', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 3, rgb: true },
  { id: 'mobo_z690', name: 'Placa-mãe Z690 Gaming (LGA1700)', price: 1700, socket: 'LGA1700', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4 },
  { id: 'mobo_b450a', name: 'Placa-mãe B450 Gaming ATX (AM4)', price: 620, socket: 'AM4', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_x670', name: 'Placa-mãe X670E Aorus RGB (AM5)', price: 2400, socket: 'AM5', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
  { id: 'mobo_trx50', name: 'Placa-mãe TRX50 Workstation (sTR5)', price: 6500, socket: 'sTR5', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
]);
add('cooler', 'tech', [
  { id: 'cool_slim', name: 'Cooler Slim Low Profile', price: 90, tier: 1, kind: 'box' },
  { id: 'cool_tower140', name: 'Air Cooler Torre 140mm', price: 190, tier: 2, kind: 'tower' },
  { id: 'cool_wc120', name: 'Water Cooler 120mm Compacto', price: 340, tier: 2, kind: 'aio', fans: 1 },
  { id: 'cool_wc360w', name: 'Water Cooler 360mm Branco com Tela LCD', price: 1300, tier: 4, rgb: true, kind: 'aio', fans: 3, big: true },
  { id: 'cool_phase', name: 'Refrigeração Extrema por Mudança de Fase', price: 4200, tier: 5, rgb: true, kind: 'loop' },
]);
add('ram', 'tech', [
  { id: 'ram_8_d4l', name: 'Memória 8GB DDR4 2666', price: 130, ramType: 'DDR4', gb: 8 },
  { id: 'ram_16_d4l', name: 'Memória 16GB DDR4 3200', price: 270, ramType: 'DDR4', gb: 16 },
  { id: 'ram_32_d4l', name: 'Memória 32GB DDR4 3200', price: 560, ramType: 'DDR4', gb: 32 },
  { id: 'ram_64_d4', name: 'Memória 64GB DDR4 3200', price: 1300, ramType: 'DDR4', gb: 64 },
  { id: 'ram_16_d5r', name: 'Memória 16GB DDR5 6000 RGB', price: 520, ramType: 'DDR5', gb: 16, rgb: true },
  { id: 'ram_24_d5', name: 'Memória 24GB DDR5 6000', price: 700, ramType: 'DDR5', gb: 24 },
  { id: 'ram_96_d5', name: 'Memória 96GB DDR5 6400 RGB', price: 3600, ramType: 'DDR5', gb: 96, rgb: true },
]);
add('gpu', 'tech', [
  { id: 'gpu_gt1030', name: 'NVIDEO GT 1030', price: 180, score: 6, w: 30, mh: 2, len: 0.15 },
  { id: 'gpu_rz550', name: 'Radeen RZ 550', price: 200, score: 7, w: 50, mh: 3, len: 0.16 },
  { id: 'gpu_1060', name: 'NVIDEO GTZ 1060 6GB', price: 650, score: 15, w: 120, mh: 16, len: 0.2 },
  { id: 'gpu_1660s', name: 'NVIDEO GTZ 1660 Super', price: 950, score: 22, w: 125, mh: 20, len: 0.21 },
  { id: 'gpu_rz6500', name: 'Radeen RZ 6500 XT', price: 980, score: 24, w: 107, mh: 18, len: 0.18 },
  { id: 'gpu_3050', name: 'NVIDEO RTZ 3050', price: 1100, score: 26, w: 130, mh: 20, len: 0.2 },
  { id: 'gpu_arko_a750', name: 'Intex Arko A750', price: 1600, score: 36, w: 225, mh: 24, len: 0.27 },
  { id: 'gpu_rz7600', name: 'Radeen RZ 7600', price: 1700, score: 40, w: 165, mh: 30, len: 0.21 },
  { id: 'gpu_arko_b580', name: 'Intex Arko B580', price: 1950, score: 44, w: 190, mh: 30, len: 0.25 },
  { id: 'gpu_5060', name: 'NVIDEO RTZ 5060', price: 2400, score: 52, w: 150, mh: 34, len: 0.21 },
  { id: 'gpu_3070', name: 'NVIDEO RTZ 3070', price: 2500, score: 50, w: 220, mh: 58, len: 0.24 },
  { id: 'gpu_rz7700', name: 'Radeen RZ 7700 XT', price: 2700, score: 52, w: 245, mh: 44, len: 0.27 },
  { id: 'gpu_5060ti', name: 'NVIDEO RTZ 5060 Ti', price: 2900, score: 58, w: 180, mh: 40, len: 0.24 },
  { id: 'gpu_rz9060', name: 'Radeen RZ 9060 XT', price: 3000, score: 60, w: 180, mh: 46, len: 0.24 },
  { id: 'gpu_3080', name: 'NVIDEO RTZ 3080', price: 4600, score: 70, w: 320, mh: 88, len: 0.29, rgb: true },
  { id: 'gpu_4070ti', name: 'NVIDEO RTZ 4070 Ti Super', price: 5400, score: 74, w: 285, mh: 66, len: 0.3, rgb: true },
  { id: 'gpu_5070ti', name: 'NVIDEO RTZ 5070 Ti', price: 5900, score: 80, w: 300, mh: 72, len: 0.3, rgb: true },
  { id: 'gpu_3090', name: 'NVIDEO RTZ 3090', price: 6900, score: 84, w: 350, mh: 110, len: 0.31, rgb: true },
  { id: 'gpu_tita', name: 'NVIDEO Titã RTZ Extreme', price: 24000, score: 135, w: 650, mh: 130, len: 0.34, rgb: true },
]);
add('psu', 'tech', [
  { id: 'psu_450', name: 'Fonte 450W 80 Plus', price: 250, watts: 450 },
  { id: 'psu_550', name: 'Fonte 550W Bronze', price: 360, watts: 550 },
  { id: 'psu_700', name: 'Fonte 700W Bronze', price: 520, watts: 700 },
  { id: 'psu_1300', name: 'Fonte 1300W Platinum', price: 2100, watts: 1300 },
  { id: 'psu_2000', name: 'Fonte 2000W Titanium', price: 4200, watts: 2000 },
]);
add('sto', 'tech', [
  { id: 'sto_ssd240', name: 'SSD SATA 240GB', price: 140, gb: 240, speed: 2 },
  { id: 'sto_nvme500', name: 'SSD NVMe 500GB', price: 300, gb: 500, speed: 3 },
  { id: 'sto_hdd2t', name: 'HD 2TB 7200rpm', price: 340, gb: 2000, speed: 1 },
  { id: 'sto_ssd2t', name: 'SSD SATA 2TB', price: 760, gb: 2000, speed: 2 },
  { id: 'sto_hdd12t', name: 'HD 12TB NAS', price: 1700, gb: 12000, speed: 1 },
  { id: 'sto_gen5_4t', name: 'SSD NVMe Gen5 4TB', price: 2900, gb: 4000, speed: 4 },
  { id: 'sto_nvme8t', name: 'SSD NVMe 8TB', price: 3300, gb: 8000, speed: 3 },
]);
add('case', 'tech', [
  { id: 'case_entry_rgb', name: 'Gabinete Gamer de Entrada ARGB', price: 210, form: 'matx', air: 1, decor: 1, look: { color: '#15161a', glass: true, rgb: true }, pl: { ...CASE_PL, h: 0.42, d: 0.4 } },
  { id: 'case_itx_glass', name: 'Gabinete Mini-ITX Vidro ARGB', price: 520, form: 'itx', air: 2, decor: 3, gpuMax: 0.3, look: { color: '#18191d', glass: true, rgb: true, small: true }, pl: { w: 0.2, d: 0.38, h: 0.32, on: 'any', solid: true } },
  { id: 'case_mesh_white', name: 'Gabinete Airflow Mesh Branco', price: 640, form: 'atx', air: 3, decor: 4, look: { color: '#e9eaee', glass: true, rgb: true, mesh: true }, pl: CASE_PL },
  { id: 'case_silent', name: 'Gabinete Silencioso Fechado', price: 720, form: 'atx', air: 1, decor: 1, look: { color: '#1a1b1f', glass: false, rgb: false }, pl: CASE_PL },
  { id: 'case_dual_black', name: 'Gabinete Aquário Dual Chamber Preto', price: 1500, form: 'atx', air: 2, decor: 8, look: { color: '#15161a', glass: true, rgb: true, dual: true }, pl: { w: 0.3, d: 0.44, h: 0.46, on: 'any', solid: true } },
  { id: 'case_tower_white', name: 'Gabinete Full Tower Branco', price: 2100, form: 'atx', air: 3, decor: 10, look: { color: '#eceef2', glass: true, rgb: true, big: true }, pl: { w: 0.26, d: 0.55, h: 0.6, on: 'any', solid: true } },
]);
add('monitor', 'tech', [
  { id: 'mon_22', name: 'Monitor 22" Full HD 75Hz', price: 550, tier: 1, inch: 22, res: [1920, 1080], hz: 75, panel: 'tn', pl: { w: 0.5, d: 0.18, h: 0.4, on: 'any', solid: true } },
  { id: 'mon_27_ips', name: 'Monitor 27" Full HD IPS 180Hz', price: 1400, tier: 2, decor: 1, inch: 27, res: [1920, 1080], hz: 180, panel: 'ips', look: { white: true }, pl: { w: 0.62, d: 0.21, h: 0.48, on: 'any', solid: true } },
  { id: 'mon_24_240', name: 'Monitor 24" Competitivo 240Hz', price: 1700, tier: 3, decor: 1, inch: 24, res: [1920, 1080], hz: 240, panel: 'tn', pl: { w: 0.56, d: 0.2, h: 0.46, on: 'any', solid: true } },
  { id: 'mon_30_uw', name: 'Monitor 30" Ultrawide 200Hz', price: 2900, tier: 3, decor: 3, inch: 30, res: [2560, 1080], hz: 200, panel: 'va', pl: { w: 0.72, d: 0.23, h: 0.46, on: 'any', solid: true } },
  { id: 'mon_45_oled', name: 'Monitor 45" OLED Curvo', price: 11000, tier: 5, decor: 7, inch: 45, res: [3440, 1440], hz: 240, panel: 'oled', look: { thin: true }, pl: { w: 1.06, d: 0.3, h: 0.62, on: 'any', solid: true } },
]);
add('keyboard', 'tech', [
  { id: 'kb_membrane', name: 'Teclado Gamer de Membrana RGB', price: 110, tier: 1, rgb: true, pl: { w: 0.44, d: 0.15, h: 0.035, on: 'any', solid: false } },
  { id: 'kb_65', name: 'Teclado 65% Sem Fio', price: 480, tier: 3, decor: 1, look: { body: '#dfe3ea', keys: 'white' }, pl: { w: 0.31, d: 0.11, h: 0.04, on: 'any', solid: false } },
  { id: 'kb_low', name: 'Teclado Mecânico Low Profile', price: 620, tier: 3, decor: 1, look: { body: '#2a2d33' }, rgb: true, pl: { w: 0.42, d: 0.13, h: 0.025, on: 'any', solid: false } },
]);
add('mouse', 'tech', [
  { id: 'mouse_ergo', name: 'Mouse Vertical Ergonômico', price: 210, tier: 2, look: { color: '#3a3f47' }, pl: { w: 0.075, d: 0.11, h: 0.05, on: 'any', solid: false } },
  { id: 'mouse_mmo', name: 'Mouse MMO 12 Botões', price: 380, tier: 3, rgb: true, pl: { w: 0.075, d: 0.12, h: 0.042, on: 'any', solid: false } },
]);
add('headset', 'tech', [
  { id: 'hs_office', name: 'Headset Office USB', price: 150, tier: 1, micTier: 1, pl: { w: 0.18, d: 0.08, h: 0.2, on: 'any', solid: false } },
  { id: 'hs_open', name: 'Fone Aberto Hi-Res', price: 2100, tier: 4, micTier: 0, decor: 1, pl: { w: 0.2, d: 0.09, h: 0.21, on: 'any', solid: false } },
]);
add('mic', 'tech', [
  { id: 'mic_gamer', name: 'Microfone Gamer USB RGB', price: 280, tier: 2, decor: 1, pl: { w: 0.14, d: 0.14, h: 0.3, on: 'any', solid: false } },
  { id: 'mic_shotgun', name: 'Microfone Shotgun de Mesa', price: 1300, tier: 3, decor: 1, pl: { w: 0.2, d: 0.15, h: 0.4, on: 'any', solid: false } },
]);
add('webcam', 'tech', [
  { id: 'cam_2k', name: 'Webcam 2K HDR', price: 700, tier: 2, decor: 1, pl: { w: 0.11, d: 0.07, h: 0.09, on: 'any', solid: false } },
  { id: 'cam_cine', name: 'Câmera de Cinema 6K', price: 14000, tier: 4, decor: 3, pl: { w: 0.18, d: 0.22, h: 0.36, on: 'any', solid: false } },
]);
add('light', 'tech', [
  { id: 'light_panel2', name: 'Painel LED Bicolor Profissional', price: 580, tier: 2, decor: 1, pl: { w: 0.32, d: 0.14, h: 0.42, on: 'any', solid: false } },
]);
add('capture', 'tech', [
  { id: 'cap_usb', name: 'Placa de Captura USB Básica', price: 350, tier: 1, pl: { w: 0.09, d: 0.06, h: 0.02, on: 'any', solid: false } },
]);
add('router', 'tech', [
  { id: 'router_mesh', name: 'Kit Mesh Wi-Fi 6 (3 unidades)', price: 1500, tier: 3, decor: 1, pl: { w: 0.24, d: 0.16, h: 0.18, on: 'any', solid: false } },
]);

// ---------------------------------------------------------------- Hardware, terceira leva
add('cpu', 'tech', [
  { id: 'cpu_ath_3000g', name: 'AMX Athlom 3000G', price: 170, socket: 'AM4', score: 9, w: 35, coolReq: 1, igpu: 4 },
  { id: 'cpu_r5_5500', name: 'AMX Ryzer 5 5500', price: 620, socket: 'AM4', score: 36, w: 65, coolReq: 1 },
  { id: 'cpu_r7_5700x3d', name: 'AMX Ryzer 7 5700X3D', price: 1550, socket: 'AM4', score: 60, w: 105, coolReq: 2 },
  { id: 'cpu_r5_8400f', name: 'AMX Ryzer 5 8400F', price: 950, socket: 'AM5', score: 46, w: 65, coolReq: 1 },
  { id: 'cpu_r5_7500f', name: 'AMX Ryzer 5 7500F', price: 1150, socket: 'AM5', score: 53, w: 65, coolReq: 1 },
  { id: 'cpu_r7_7700', name: 'AMX Ryzer 7 7700', price: 1900, socket: 'AM5', score: 66, w: 65, coolReq: 1, igpu: 3 },
  { id: 'cpu_i3_13100', name: 'Intex Kore i3-13100F', price: 650, socket: 'LGA1700', score: 34, w: 60, coolReq: 1 },
  { id: 'cpu_i5_14400', name: 'Intex Kore i5-14400F', price: 1250, socket: 'LGA1700', score: 54, w: 65, coolReq: 1 },
  { id: 'cpu_i9_12900', name: 'Intex Kore i9-12900K', price: 2500, socket: 'LGA1700', score: 76, w: 150, coolReq: 3, igpu: 5 },
  { id: 'cpu_u5_235', name: 'Intex Kore Ultra 5 235', price: 1750, socket: 'LGA1851', score: 62, w: 65, coolReq: 1, igpu: 6 },
]);
add('mobo', 'tech', [
  { id: 'mobo_a320', name: 'Placa-mãe A320M (AM4)', price: 290, socket: 'AM4', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b550m', name: 'Placa-mãe B550M (AM4)', price: 620, socket: 'AM4', form: 'matx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_x470', name: 'Placa-mãe X470 Gaming (AM4)', price: 780, socket: 'AM4', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 3 },
  { id: 'mobo_b460', name: 'Placa-mãe B460M (LGA1200)', price: 560, socket: 'LGA1200', form: 'matx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_h610i', name: 'Placa-mãe H610I Mini-ITX (LGA1700)', price: 750, socket: 'LGA1700', form: 'itx', ramType: 'DDR4', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b660m', name: 'Placa-mãe B660M DDR4 (LGA1700)', price: 780, socket: 'LGA1700', form: 'matx', ramType: 'DDR4', ramSlots: 4, stoSlots: 2 },
  { id: 'mobo_z790d4', name: 'Placa-mãe Z790 Gaming DDR4 (LGA1700)', price: 1500, socket: 'LGA1700', form: 'atx', ramType: 'DDR4', ramSlots: 4, stoSlots: 4, rgb: true },
  { id: 'mobo_h810', name: 'Placa-mãe H810M (LGA1851)', price: 850, socket: 'LGA1851', form: 'matx', ramType: 'DDR5', ramSlots: 2, stoSlots: 2 },
  { id: 'mobo_b850m', name: 'Placa-mãe B850M (AM5)', price: 1250, socket: 'AM5', form: 'matx', ramType: 'DDR5', ramSlots: 4, stoSlots: 3 },
  { id: 'mobo_x870g', name: 'Placa-mãe X870 Gaming WiFi (AM5)', price: 2100, socket: 'AM5', form: 'atx', ramType: 'DDR5', ramSlots: 4, stoSlots: 4, rgb: true },
]);
add('cooler', 'tech', [
  { id: 'cool_box_led', name: 'Cooler Box com LED', price: 70, tier: 1, rgb: true, kind: 'box' },
  { id: 'cool_tower92', name: 'Air Cooler Torre 92mm', price: 110, tier: 2, kind: 'tower' },
  { id: 'cool_tower120w', name: 'Air Cooler Torre 120mm Branco', price: 170, tier: 2, kind: 'tower' },
  { id: 'cool_top', name: 'Air Cooler Top Flow Low Profile', price: 230, tier: 2, kind: 'box' },
  { id: 'cool_dual140', name: 'Air Cooler Torre Dupla 140mm ARGB', price: 420, tier: 3, rgb: true, kind: 'tower2' },
  { id: 'cool_wc240w', name: 'Water Cooler 240mm Branco ARGB', price: 560, tier: 3, rgb: true, kind: 'aio', fans: 2 },
  { id: 'cool_wc240lcd', name: 'Water Cooler 240mm com Tela LCD', price: 880, tier: 3, rgb: true, kind: 'aio', fans: 2 },
  { id: 'cool_wc360b', name: 'Water Cooler 360mm ARGB', price: 850, tier: 4, rgb: true, kind: 'aio', fans: 3, big: true },
  { id: 'cool_wc480', name: 'Water Cooler 480mm Colosso', price: 1900, tier: 5, rgb: true, kind: 'aio', fans: 4, big: true },
  { id: 'cool_loop_white', name: 'Water Cooling Custom Branco (Tubos Rígidos)', price: 3600, tier: 5, rgb: 3, kind: 'loop' },
]);
add('ram', 'tech', [
  { id: 'ram_4_d4b', name: 'Memória 4GB DDR4 2666', price: 100, ramType: 'DDR4', gb: 4 },
  { id: 'ram_8_d4x', name: 'Memória 8GB DDR4 3600', price: 185, ramType: 'DDR4', gb: 8 },
  { id: 'ram_16_d4x', name: 'Memória 16GB DDR4 3600', price: 300, ramType: 'DDR4', gb: 16 },
  { id: 'ram_16_d4z', name: 'Memória 16GB DDR4 4000 RGB', price: 420, ramType: 'DDR4', gb: 16, rgb: true },
  { id: 'ram_32_d4z', name: 'Memória 32GB DDR4 4000 RGB', price: 880, ramType: 'DDR4', gb: 32, rgb: true },
  { id: 'ram_8_d5x', name: 'Memória 8GB DDR5 5600', price: 290, ramType: 'DDR5', gb: 8 },
  { id: 'ram_16_d5l', name: 'Memória 16GB DDR5 4800', price: 380, ramType: 'DDR5', gb: 16 },
  { id: 'ram_32_d5l', name: 'Memória 32GB DDR5 5600', price: 760, ramType: 'DDR5', gb: 32 },
  { id: 'ram_32_d5x', name: 'Memória 32GB DDR5 7200 RGB', price: 1250, ramType: 'DDR5', gb: 32, rgb: true },
  { id: 'ram_48_d5x', name: 'Memória 48GB DDR5 7200 RGB', price: 1900, ramType: 'DDR5', gb: 48, rgb: true },
]);
add('gpu', 'tech', [
  { id: 'gpu_arko_a380', name: 'Intex Arko A380', price: 700, score: 13, w: 75, mh: 9, len: 0.19 },
  { id: 'gpu_rz6400', name: 'Radeen RZ 6400', price: 620, score: 14, w: 53, mh: 12, len: 0.17 },
  { id: 'gpu_1070', name: 'NVIDEO GTZ 1070', price: 1050, score: 25, w: 150, mh: 26, len: 0.26 },
  { id: 'gpu_2070s', name: 'NVIDEO RTZ 2070 Super', price: 1500, score: 34, w: 215, mh: 36, len: 0.27 },
  { id: 'gpu_arko_b570', name: 'Intex Arko B570', price: 1650, score: 39, w: 150, mh: 28, len: 0.25 },
  { id: 'gpu_3060ti', name: 'NVIDEO RTZ 3060 Ti', price: 2100, score: 44, w: 200, mh: 60, len: 0.24 },
  { id: 'gpu_rz6700', name: 'Radeen RZ 6700 XT', price: 2000, score: 45, w: 230, mh: 44, len: 0.27 },
  { id: 'gpu_rz9070n', name: 'Radeen RZ 9070', price: 4500, score: 70, w: 220, mh: 62, len: 0.28, rgb: true },
  { id: 'gpu_6070', name: 'NVIDEO RTZ 6070', price: 5200, score: 84, w: 230, mh: 70, len: 0.26, rgb: true },
  { id: 'gpu_6080', name: 'NVIDEO RTZ 6080', price: 10500, score: 112, w: 340, mh: 104, len: 0.31, rgb: true },
  { id: 'gpu_6090', name: 'NVIDEO RTZ 6090', price: 17500, score: 142, w: 550, mh: 128, len: 0.33, rgb: true },
]);
add('psu', 'tech', [
  { id: 'psu_250', name: 'Fonte Genérica 250W', price: 95, watts: 250 },
  { id: 'psu_350', name: 'Fonte 350W 80 Plus White', price: 160, watts: 350 },
  { id: 'psu_600', name: 'Fonte 600W Bronze', price: 400, watts: 600 },
  { id: 'psu_sfx600', name: 'Fonte SFX 600W Gold (Compacta)', price: 700, watts: 600 },
  { id: 'psu_650g', name: 'Fonte 650W Gold Modular', price: 560, watts: 650 },
  { id: 'psu_750b', name: 'Fonte 750W Bronze', price: 540, watts: 750 },
  { id: 'psu_850p', name: 'Fonte 850W Platinum', price: 1050, watts: 850 },
  { id: 'psu_1000p', name: 'Fonte 1000W Platinum', price: 1500, watts: 1000 },
  { id: 'psu_1200t', name: 'Fonte 1200W Titanium', price: 2200, watts: 1200 },
  { id: 'psu_1500', name: 'Fonte 1500W Platinum', price: 2600, watts: 1500 },
]);
add('sto', 'tech', [
  { id: 'sto_hdd250', name: 'HD 250GB 5400rpm', price: 98, gb: 250, speed: 1 },
  { id: 'sto_hdd750', name: 'HD 750GB 7200rpm', price: 185, gb: 750, speed: 1 },
  { id: 'sto_hdd3t', name: 'HD 3TB 7200rpm', price: 480, gb: 3000, speed: 1 },
  { id: 'sto_hdd6t', name: 'HD 6TB', price: 850, gb: 6000, speed: 1 },
  { id: 'sto_hdd16t', name: 'HD 16TB Enterprise', price: 2300, gb: 16000, speed: 1 },
  { id: 'sto_sshd1t', name: 'HD Híbrido 1TB (SSD de cache)', price: 300, gb: 1000, speed: 2 },
  { id: 'sto_ssd4t', name: 'SSD SATA 4TB', price: 1400, gb: 4000, speed: 2 },
  { id: 'sto_nvme128', name: 'SSD NVMe 128GB', price: 130, gb: 128, speed: 3 },
  { id: 'sto_nvme2t_g4', name: 'SSD NVMe Gen4 2TB com Dissipador', price: 980, gb: 2000, speed: 3 },
  { id: 'sto_gen5_1t', name: 'SSD NVMe Gen5 1TB', price: 900, gb: 1000, speed: 4 },
  { id: 'sto_gen5_8t', name: 'SSD NVMe Gen5 8TB', price: 6200, gb: 8000, speed: 4 },
]);
add('case', 'tech', [
  { id: 'case_slim', name: 'Gabinete Slim Micro-ATX', price: 180, form: 'matx', air: 0, decor: 0, gpuMax: 0.22, look: { color: '#3a3d44', glass: false, rgb: false }, pl: { ...CASE_PL, h: 0.36, d: 0.38 } },
  { id: 'case_white_matx', name: 'Gabinete Micro-ATX Branco Vidro', price: 300, form: 'matx', air: 2, decor: 3, look: { color: '#eceef2', glass: true, rgb: true }, pl: { ...CASE_PL, h: 0.42, d: 0.4 } },
  { id: 'case_mesh_matx', name: 'Gabinete Micro-ATX Mesh ARGB', price: 340, form: 'matx', air: 3, decor: 2, look: { color: '#1b1d22', glass: true, rgb: true, mesh: true }, pl: { ...CASE_PL, h: 0.42, d: 0.4 } },
  { id: 'case_itx_dark', name: 'Gabinete Mini-ITX Preto Ventilado', price: 450, form: 'itx', air: 3, decor: 2, gpuMax: 0.31, look: { color: '#141518', glass: true, rgb: false, small: true }, pl: { w: 0.2, d: 0.38, h: 0.32, on: 'any', solid: true } },
  { id: 'case_retro', name: 'Gabinete Retrô Bege', price: 330, form: 'atx', air: 1, decor: 4, look: { color: '#d8cfb4', glass: false, rgb: false }, pl: CASE_PL },
  { id: 'case_pink', name: 'Gabinete Rosa Vidro ARGB', price: 600, form: 'atx', air: 2, decor: 5, look: { color: '#f3a6c8', glass: true, rgb: true }, pl: CASE_PL },
  { id: 'case_cube', name: 'Gabinete Cubo Dual Chamber Compacto', price: 780, form: 'matx', air: 2, decor: 5, look: { color: '#1a1b20', glass: true, rgb: true, dual: true }, pl: { w: 0.3, d: 0.4, h: 0.38, on: 'any', solid: true } },
  { id: 'case_mesh_pro', name: 'Gabinete Airflow Pro (7 Ventoinhas)', price: 880, form: 'atx', air: 4, decor: 4, look: { color: '#101114', glass: true, rgb: true, mesh: true }, pl: CASE_PL },
  { id: 'case_open_white', name: 'Gabinete Open Frame Branco', price: 1000, form: 'atx', air: 4, decor: 6, look: { color: '#e8e9ee', open: true, rgb: true }, pl: { w: 0.3, d: 0.5, h: 0.5, on: 'any', solid: true } },
  { id: 'case_wood', name: 'Gabinete Madeira e Mesh', price: 1100, form: 'atx', air: 3, decor: 7, look: { color: '#7a5a3c', glass: true, rgb: false, mesh: true }, pl: CASE_PL },
  { id: 'case_tower_rgb', name: 'Gabinete Full Tower Infinity ARGB', price: 2600, form: 'atx', air: 4, decor: 12, look: { color: '#0f1014', glass: true, rgb: true, big: true }, pl: { w: 0.26, d: 0.55, h: 0.6, on: 'any', solid: true } },
]);
add('keyboard', 'tech', [
  { id: 'kb_96', name: 'Teclado Mecânico 96% Hot-Swap RGB', price: 540, tier: 3, rgb: true, decor: 1, look: { body: '#23262d' }, pl: { w: 0.4, d: 0.14, h: 0.04, on: 'any', solid: false } },
]);
add('mouse', 'tech', [
  { id: 'mouse_white', name: 'Mouse Gamer Leve Branco', price: 240, tier: 2, look: { color: '#f0f0f2' }, pl: { w: 0.066, d: 0.12, h: 0.039, on: 'any', solid: false } },
]);
add('headset', 'tech', [
  { id: 'hs_wl_rgb', name: 'Headset Gamer Sem Fio RGB', price: 780, tier: 2, micTier: 2, rgb: true, pl: { w: 0.2, d: 0.09, h: 0.21, on: 'any', solid: false } },
]);

// ---------------------------------------------------------------- Detalhes das peças que mexem no desempenho
// (as contas ficam em logic.js: pcStats e fpsFor)
const tag = (key, map) => {
  for (const [v, ids] of Object.entries(map)) for (const id of ids.split(' ')) {
    if (!ITEMS[id]) throw new Error('peça desconhecida: ' + id);
    ITEMS[id][key] = +v;
  }
};
// núcleos do processador: jogo pesado usa vários, e a live codificada no processador ocupa os que sobram
tag('cores', {
  2: 'cpu_g5400 cpu_ath_3000g',
  4: 'cpu_i3_9100 cpu_i3_12100 cpu_i3_10100 cpu_i3_13100 cpu_r3_4100 cpu_r3_3200g',
  6: 'cpu_i5_9400 cpu_i5_12400 cpu_i5_10400 cpu_i5_11400 cpu_r5_5600g cpu_r5_5600 cpu_r5_3600 cpu_r5_4500 cpu_r5_5500 cpu_r5_8600g cpu_r5_7600 cpu_r5_9600x cpu_r5_7500f cpu_r5_8400f',
  8: 'cpu_i7_9700 cpu_i9_9900 cpu_i7_11700 cpu_i9_11900 cpu_r7_5700x cpu_r7_5800 cpu_r7_5700g cpu_r7_5800x cpu_r7_5700x3d cpu_r7_9700x cpu_r7_7800 cpu_r7_9800x3d cpu_r7_7700',
  10: 'cpu_i5_13400 cpu_i5_12600 cpu_i5_14400 cpu_u5_225',
  12: 'cpu_r9_5900x cpu_r9_7900x cpu_r9_9900x cpu_i7_12700',
  14: 'cpu_i5_14600 cpu_u5_245 cpu_u5_235',
  16: 'cpu_r9_5950x cpu_r9_9950 cpu_r9_9950x3d cpu_r9_7950x3d cpu_i9_12900',
  20: 'cpu_i7_14700 cpu_u7_265',
  24: 'cpu_i9_14900 cpu_i9_13900 cpu_u9_285 cpu_tr_7960x',
  64: 'cpu_tr_7980x',
});
// memória de vídeo (GB): gráficos altos e resolução alta pedem mais; quando falta, o jogo perde FPS e engasga
tag('vram', {
  2: 'gpu_gt710 gpu_750 gpu_gt1030',
  4: 'gpu_1050ti gpu_1650 gpu_rz550 gpu_rz6500 gpu_rz6400',
  6: 'gpu_1060 gpu_1660s gpu_arko_a380',
  8: 'gpu_rz580 gpu_2060s gpu_rz6600 gpu_4060 gpu_3050 gpu_arko_a750 gpu_rz7600 gpu_5060 gpu_3070 gpu_1070 gpu_2070s gpu_3060ti',
  10: 'gpu_3080 gpu_arko_b570',
  12: 'gpu_3060 gpu_4070 gpu_5070 gpu_arko_b580 gpu_rz7700 gpu_rz6700',
  16: 'gpu_4060ti gpu_rz7800 gpu_rz9070 gpu_4080s gpu_5080 gpu_5060ti gpu_rz9060 gpu_4070ti gpu_5070ti gpu_rz9070n gpu_6070',
  20: 'gpu_6080',
  24: 'gpu_rz7900 gpu_4090 gpu_3090',
  32: 'gpu_5090 gpu_6090',
  48: 'gpu_tita',
});
// placa-mãe: 1 de entrada (limita memória rápida e processador gastão), 2 intermediária, 3 topo de linha
tag('chip', {
  1: 'mobo_h310 mobo_h610 mobo_h510 mobo_a520 mobo_a620 mobo_a320 mobo_b460 mobo_h610i mobo_h810',
  3: 'mobo_z390 mobo_z790i mobo_z790 mobo_z890 mobo_x570 mobo_x870 mobo_z590 mobo_z690 mobo_x670 mobo_trx50 mobo_x470 mobo_z790d4 mobo_x870g',
});
for (const it of Object.values(ITEMS)) {
  if (it.cat === 'mobo' && !it.chip) it.chip = 2;
  // a velocidade da memória vem no nome (DDR4 3200, DDR5 6000...)
  if (it.cat === 'ram') it.mhz = +(/DDR\d (\d{4})/.exec(it.name) || [0, it.ramType === 'DDR5' ? 4800 : 2666])[1];
  // fonte eficiente desperdiça menos: a conta de luz do PC ligado fica menor
  if (it.cat === 'psu') it.eff = /Titanium/.test(it.name) ? 0.82 : /Platinum/.test(it.name) ? 0.85 : /Gold/.test(it.name) ? 0.88 : /Bronze/.test(it.name) ? 0.92 : /80 Plus/.test(it.name) ? 0.95 : 1;
  if (it.cat === 'cpu' && !it.cores) throw new Error('processador sem núcleos: ' + it.id);
  if (it.cat === 'gpu' && !it.vram) throw new Error('placa de vídeo sem memória: ' + it.id);
}

// ---------------------------------------------------------------- Mineração
add('rig', 'tech', [
  { id: 'rig_mini', name: 'Rig de Mineração Mini (2 GPUs)', price: 450, slots: 2, w: 40, pl: { w: 0.42, d: 0.36, h: 0.42, on: 'any', solid: true } },
  { id: 'rig_small', name: 'Rig de Mineração Compacto (4 GPUs)', price: 1000, slots: 4, w: 60, pl: { w: 0.55, d: 0.42, h: 0.5, on: 'any', solid: true } },
  { id: 'rig_frame', name: 'Rig de Mineração (6 GPUs)', price: 1600, slots: 6, w: 80, pl: { w: 0.75, d: 0.45, h: 0.55, on: 'any', solid: true } },
  { id: 'rig_big', name: 'Rig de Mineração Pro (8 GPUs)', price: 2600, slots: 8, w: 110, pl: { w: 1.0, d: 0.48, h: 0.58, on: 'any', solid: true } },
]);
add('asic', 'tech', [
  { id: 'asic_nano', name: 'Mineradora ASIC Nano', price: 1800, mh: 30, w: 170, pl: { w: 0.22, d: 0.14, h: 0.16, on: 'any', solid: true } },
  { id: 'asic_mini', name: 'Mineradora ASIC Mini', price: 4500, mh: 85, w: 480, pl: { w: 0.3, d: 0.18, h: 0.22, on: 'any', solid: true } },
  { id: 'asic_x1', name: 'Mineradora ASIC X1', price: 12000, mh: 260, w: 1400, pl: { w: 0.4, d: 0.22, h: 0.3, on: 'any', solid: true } },
  { id: 'asic_x2', name: 'Mineradora ASIC X2 Pro', price: 26000, mh: 600, w: 3000, pl: { w: 0.48, d: 0.26, h: 0.34, on: 'any', solid: true } },
  { id: 'asic_x3', name: 'Mineradora ASIC X3 Ultra', price: 52000, mh: 1250, w: 5600, pl: { w: 0.56, d: 0.3, h: 0.38, on: 'any', solid: true } },
]);

// ---------------------------------------------------------------- Móveis
add('desk', 'decor', [
  { id: 'desk_basic', name: 'Mesa Simples', price: 220, pl: { w: 1.2, d: 0.6, h: 0.75, on: 'floor', solid: true, surf: 0.75 } },
  { id: 'desk_gamer', name: 'Mesa Gamer com LED', price: 850, decor: 4, pl: { w: 1.4, d: 0.7, h: 0.75, on: 'floor', solid: true, surf: 0.75 } },
  { id: 'desk_l', name: 'Mesa em L Premium', price: 1900, decor: 6, pl: { w: 1.8, d: 1.2, h: 0.75, on: 'floor', solid: true, surf: 0.75 } },
]);
add('chair', 'decor', [
  { id: 'chair_plastic', name: 'Cadeira de Plástico', price: 45, comfort: 1.0, pl: { w: 0.5, d: 0.5, h: 0.85, on: 'floor', solid: true } },
  { id: 'chair_office', name: 'Cadeira de Escritório', price: 380, comfort: 0.88, decor: 1, pl: { w: 0.6, d: 0.6, h: 1.0, on: 'floor', solid: true } },
  { id: 'chair_gamer', name: 'Cadeira Gamer', price: 1300, comfort: 0.75, decor: 3, pl: { w: 0.65, d: 0.65, h: 1.3, on: 'floor', solid: true } },
  { id: 'chair_ergo', name: 'Cadeira Ergonômica Pro', price: 3200, comfort: 0.6, decor: 4, pl: { w: 0.65, d: 0.65, h: 1.25, on: 'floor', solid: true } },
  { id: 'bean_bag', name: 'Puff Gigante', price: 250, comfort: 0.9, decor: 1, pl: { w: 0.8, d: 0.8, h: 0.6, on: 'floor', solid: true } },
]);
add('bed', 'decor', [
  { id: 'bed_single', name: 'Cama de Solteiro', price: 450, sleep: 1.0, pl: { w: 1.0, d: 2.0, h: 0.55, on: 'floor', solid: true } },
  { id: 'bed_double', name: 'Cama de Casal', price: 1600, sleep: 1.35, decor: 3, pl: { w: 1.6, d: 2.1, h: 0.6, on: 'floor', solid: true } },
  { id: 'bed_king', name: 'Cama King Premium', price: 4800, sleep: 1.75, decor: 6, pl: { w: 2.0, d: 2.2, h: 0.65, on: 'floor', solid: true } },
]);
add('sofa', 'decor', [
  { id: 'sofa_2', name: 'Sofá 2 Lugares', price: 950, decor: 3, pl: { w: 1.6, d: 0.85, h: 0.85, on: 'floor', solid: true } },
  { id: 'sofa_big', name: 'Sofá Retrátil 3 Lugares', price: 2900, decor: 6, pl: { w: 2.4, d: 1.0, h: 0.9, on: 'floor', solid: true } },
  { id: 'armchair', name: 'Poltrona', price: 600, decor: 2, pl: { w: 0.85, d: 0.85, h: 0.95, on: 'floor', solid: true } },
]);
add('table', 'decor', [
  { id: 'table_coffee', name: 'Mesa de Centro', price: 260, decor: 1, pl: { w: 1.0, d: 0.55, h: 0.42, on: 'floor', solid: true, surf: 0.42 } },
  { id: 'table_dining', name: 'Mesa de Jantar', price: 700, decor: 2, pl: { w: 1.4, d: 0.85, h: 0.76, on: 'floor', solid: true, surf: 0.76 } },
  { id: 'tv_rack', name: 'Rack de TV', price: 420, decor: 1, pl: { w: 1.6, d: 0.45, h: 0.5, on: 'floor', solid: true, surf: 0.5 } },
  { id: 'nightstand', name: 'Criado-mudo', price: 180, decor: 1, pl: { w: 0.45, d: 0.4, h: 0.55, on: 'floor', solid: true, surf: 0.55 } },
]);
add('tv', 'decor', [
  { id: 'tv_50', name: 'Smart TV 50"', price: 2600, decor: 4, pl: { w: 1.12, d: 0.25, h: 0.72, on: 'any', solid: true } },
  { id: 'console', name: 'Videogame de Mesa', price: 3200, decor: 3, pl: { w: 0.4, d: 0.3, h: 0.1, on: 'any', solid: false } },
  { id: 'arcade', name: 'Fliperama Retrô', price: 2400, decor: 6, pl: { w: 0.7, d: 0.75, h: 1.75, on: 'floor', solid: true } },
]);
add('kitchen', 'decor', [
  { id: 'fridge_small', name: 'Geladeira Pequena', price: 900, slots: 12, accept: 'food', pl: { w: 0.6, d: 0.62, h: 1.45, on: 'floor', solid: true } },
  { id: 'fridge_big', name: 'Geladeira Duplex Inox', price: 3300, slots: 30, accept: 'food', decor: 2, pl: { w: 0.8, d: 0.72, h: 1.85, on: 'floor', solid: true } },
  { id: 'microwave', name: 'Micro-ondas', price: 450, pl: { w: 0.48, d: 0.36, h: 0.28, on: 'any', solid: true } },
  { id: 'coffee_maker', name: 'Cafeteira Elétrica', price: 260, pl: { w: 0.2, d: 0.22, h: 0.32, on: 'any', solid: false } },
]);
add('storage', 'decor', [
  { id: 'wardrobe', name: 'Guarda-roupa', price: 900, slots: 24, accept: 'any', decor: 1, pl: { w: 1.4, d: 0.58, h: 2.0, on: 'floor', solid: true } },
  { id: 'chest', name: 'Baú Organizador', price: 200, slots: 10, accept: 'any', pl: { w: 0.8, d: 0.45, h: 0.5, on: 'floor', solid: true, surf: 0.5 } },
  { id: 'shelf_books', name: 'Estante de Livros', price: 380, decor: 3, pl: { w: 1.0, d: 0.35, h: 1.8, on: 'floor', solid: true } },
  { id: 'shelf_figures', name: 'Estante com Action Figures', price: 1300, decor: 8, pl: { w: 1.0, d: 0.38, h: 1.9, on: 'floor', solid: true } },
]);
add('decor', 'decor', [
  { id: 'aquarium', name: 'Aquário', price: 1600, decor: 6, pl: { w: 0.8, d: 0.35, h: 0.5, on: 'any', solid: true } },
  { id: 'globe_lamp', name: 'Luminária Lua 3D', price: 220, decor: 2, pl: { w: 0.18, d: 0.18, h: 0.24, on: 'any', solid: false } },
  { id: 'figure', name: 'Action Figure Colecionável', price: 280, decor: 2, pl: { w: 0.12, d: 0.12, h: 0.26, on: 'any', solid: false } },
]);
add('plant', 'decor', [
  { id: 'plant_small', name: 'Vaso de Planta', price: 80, decor: 1, pl: { w: 0.3, d: 0.3, h: 0.5, on: 'any', solid: true } },
  { id: 'plant_big', name: 'Costela-de-Adão Grande', price: 260, decor: 3, pl: { w: 0.7, d: 0.7, h: 1.4, on: 'floor', solid: true } },
  { id: 'bonsai', name: 'Bonsai', price: 420, decor: 3, pl: { w: 0.35, d: 0.3, h: 0.4, on: 'any', solid: false } },
]);
add('wall', 'decor', [
  { id: 'poster_game', name: 'Pôster Gamer', price: 60, decor: 1, pl: { w: 0.6, d: 0.02, h: 0.85, on: 'wall', solid: false } },
  { id: 'painting', name: 'Quadro Abstrato', price: 180, decor: 2, pl: { w: 0.9, d: 0.04, h: 0.65, on: 'wall', solid: false } },
  { id: 'neon_live', name: 'Letreiro Neon "AO VIVO"', price: 550, decor: 5, pl: { w: 0.9, d: 0.04, h: 0.35, on: 'wall', solid: false } },
  { id: 'led_strip', name: 'Barra LED RGB de Parede', price: 130, decor: 2, pl: { w: 1.2, d: 0.03, h: 0.05, on: 'wall', solid: false } },
  { id: 'hex_lights', name: 'Painéis Hexagonais LED', price: 480, decor: 5, pl: { w: 0.9, d: 0.03, h: 0.6, on: 'wall', solid: false } },
  { id: 'wall_shelf', name: 'Prateleira de Parede', price: 140, decor: 1, pl: { w: 0.8, d: 0.22, h: 0.04, on: 'wall', solid: false, surf: 0.04 } },
  { id: 'wall_clock', name: 'Relógio de Parede', price: 90, decor: 1, pl: { w: 0.35, d: 0.04, h: 0.35, on: 'wall', solid: false } },
]);
add('rug', 'decor', [
  { id: 'rug_basic', name: 'Tapete Retangular', price: 220, decor: 2, pl: { w: 2.0, d: 1.4, h: 0.01, on: 'floor', solid: false } },
  { id: 'rug_round', name: 'Tapete Gamer Redondo', price: 360, decor: 3, pl: { w: 1.6, d: 1.6, h: 0.01, on: 'floor', solid: false } },
]);
add('lamp', 'decor', [
  { id: 'lamp_floor', name: 'Luminária de Chão', price: 320, decor: 2, pl: { w: 0.4, d: 0.4, h: 1.65, on: 'floor', solid: true } },
  { id: 'lamp_table', name: 'Abajur', price: 150, decor: 1, pl: { w: 0.25, d: 0.25, h: 0.45, on: 'any', solid: false } },
]);
add('work', 'decor', [
  { id: 'workbench', name: 'Bancada de Montagem', price: 1200, decor: 1, pl: { w: 1.6, d: 0.7, h: 0.92, on: 'floor', solid: true, surf: 0.92 } },
]);
add('plaque', null, [
  { id: 'plaque_silver', name: 'Placa de Prata (10 mil seguidores)', price: 0, decor: 8, pl: { w: 0.45, d: 0.05, h: 0.58, on: 'wall', solid: false } },
  { id: 'plaque_gold', name: 'Placa de Ouro (100 mil seguidores)', price: 0, decor: 15, pl: { w: 0.45, d: 0.05, h: 0.58, on: 'wall', solid: false } },
  { id: 'plaque_diamond', name: 'Placa de Diamante (1 milhão)', price: 0, decor: 25, pl: { w: 0.5, d: 0.06, h: 0.64, on: 'wall', solid: false } },
]);

// ---------------------------------------------------------------- Comidas e bebidas
add('drink', 'market', [
  { id: 'water', name: 'Água Mineral', price: 3, icon: '💧', stack: true, use: { thirst: 30 } },
  { id: 'soda', name: 'Refrigerante Lata', price: 7, icon: '🥤', stack: true, use: { thirst: 22, energy: 4 } },
  { id: 'energy_drink', name: 'Energético', price: 11, icon: '⚡', stack: true, use: { energy: 22, thirst: 8 } },
  { id: 'juice', name: 'Suco Natural', price: 9, icon: '🧃', stack: true, use: { thirst: 35, hunger: 4 } },
  { id: 'coffee_powder', name: 'Café em Pó (doses)', price: 18, pack: 10, icon: '🫘', stack: true, desc: 'Use na cafeteira. Cada pacote tem 10 doses.' },
  { id: 'cane_juice', name: 'Caldo de Cana', price: 9, icon: '🧉', shop: 'snack', stack: true, use: { thirst: 40, energy: 5 } },
  { id: 'coffee_cup', name: 'Cafezinho', price: 4, icon: '☕', shop: 'snack', stack: true, use: { energy: 15, thirst: 5 } },
]);
add('food', 'market', [
  { id: 'chips', name: 'Salgadinho', price: 8, icon: '🍿', stack: true, use: { hunger: 12 } },
  { id: 'sandwich', name: 'Sanduíche Natural', price: 15, icon: '🥪', stack: true, use: { hunger: 30, thirst: 3 } },
  { id: 'banana', name: 'Banana', price: 2, icon: '🍌', stack: true, use: { hunger: 8, thirst: 2 } },
  { id: 'chocolate', name: 'Barra de Chocolate', price: 6, icon: '🍫', stack: true, use: { hunger: 8, energy: 6 } },
  { id: 'noodles', name: 'Miojo', price: 4, icon: '🍜', stack: true, cook: 'noodles_hot', desc: 'Prepare no micro-ondas.' },
  { id: 'noodles_hot', name: 'Miojo Pronto', price: 0, shop: null, icon: '🍜', stack: true, use: { hunger: 25 } },
  { id: 'lasagna_frozen', name: 'Lasanha Congelada', price: 22, icon: '🧊', stack: true, cook: 'lasagna_hot', desc: 'Esquente no micro-ondas.' },
  { id: 'lasagna_hot', name: 'Lasanha Quentinha', price: 0, shop: null, icon: '🍝', stack: true, use: { hunger: 60 } },
  { id: 'pizza_frozen', name: 'Pizza Congelada', price: 32, icon: '🧊', stack: true, cook: 'pizza_hot', desc: 'Esquente no micro-ondas.' },
  { id: 'pizza_hot', name: 'Pizza Quentinha', price: 0, shop: null, icon: '🍕', stack: true, use: { hunger: 80 } },
  { id: 'burger', name: 'X-Burguer', price: 28, icon: '🍔', shop: 'snack', stack: true, use: { hunger: 55 } },
  { id: 'pastel', name: 'Pastel de Carne', price: 12, icon: '🥟', shop: 'snack', stack: true, use: { hunger: 25 } },
  { id: 'pf', name: 'Prato Feito', price: 30, icon: '🍛', shop: 'snack', stack: true, use: { hunger: 85, thirst: 5 } },
  { id: 'acai', name: 'Açaí 500ml', price: 22, icon: '🍧', shop: 'snack', stack: true, use: { hunger: 30, energy: 10, thirst: 10 } },
]);

export function item(id) { return ITEMS[id]; }
export function isPlaceable(def) { return !!(def && def.pl); }
export function isFood(def) { return def && (def.cat === 'food' || def.cat === 'drink'); }
