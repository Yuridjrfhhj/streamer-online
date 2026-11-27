// O monitor na mesa define a tela do PC: tamanho (polegadas), nitidez (resolução) e cores (tipo de painel).
// A janela do navegador é a "parede": um monitor de 19" ocupa só uma parte dela, um de 32" ocupa tudo.
import { monitorDef } from '/shared/logic.js';

// polegadas de largura que enchem a janela do navegador
const FULL_WIDTH_INCHES = 27;
const MAX_ASPECT = 2.9;     // monitores muito largos ficam neste formato, senão a tela vira uma faixa fina

// aspect3d: formato da tela do monitor 3D (no PC em 3D a tela do computador tem que caber nela)
export function monitorDisplay(id, vw, vh, isTouch, aspect3d = 0) {
  const def = monitorDef(id);
  const [rw, rh] = def.res;
  const rawAspect = rw / rh;
  const widthInches = def.inch * Math.cos(Math.atan(1 / rawAspect));
  // resolução baixa: a imagem é desenhada com "pixels" grandes
  const cell = rh <= 768 ? (rw <= 1024 ? 3 : 2) : 0;
  const renderMax = rh <= 768 ? (rw <= 1024 ? 0.42 : 0.55) : rh <= 1080 ? 1 : rh <= 1440 ? 1.25 : 1.6;
  const ss = rh >= 2160 ? 1.5 : rh >= 1440 ? 1.2 : 1;
  const base = { def, res: def.res, hz: def.hz, inch: def.inch, panel: def.panel, cell: isTouch ? 0 : cell, renderMax, ss };
  // no celular a tela já é pequena: usa ela toda
  if (isTouch) return { ...base, full: true, rectW: vw, rectH: vh, logicalW: vw, logicalH: vh, k: 1 };
  const aspect = aspect3d || Math.min(rawAspect, MAX_ASPECT);
  const frac = Math.max(0.5, Math.min(1, widthInches / FULL_WIDTH_INCHES));
  let rectW = vw * frac, rectH = rectW / aspect;
  const maxH = vh * (frac >= 1 ? 1 : 0.9);
  if (rectH > maxH) { rectH = maxH; rectW = rectH * aspect; }
  if (rectW > vw) { rectW = vw; rectH = rectW / aspect; }
  rectW = Math.round(rectW); rectH = Math.round(rectH);
  // quantos "pontos" cabem na tela: resolução baixa mostra menos coisa de cada vez
  const target = rw <= 1024 ? 600 : rh <= 768 ? 540 : rh <= 1080 ? 900 : rh <= 1440 ? 1200 : 1440;
  const logicalH = Math.max(480, Math.round(Math.min(target, rectH / 0.9)));
  const logicalW = Math.round(logicalH * (rectW / rectH));
  return { ...base, full: frac >= 1 && rectW >= vw - 1, rectW, rectH, logicalW, logicalH, k: rectH / logicalH };
}
