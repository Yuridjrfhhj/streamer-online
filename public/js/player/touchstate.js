// Estado dos controles de toque (lido pelo controle do personagem e do carro).
export const touch = {
  on: false,   // controles de toque ativos (celular/tablet)
  mx: 0,       // joystick horizontal (-1 esquerda .. 1 direita)
  my: 0,       // joystick vertical (-1 frente .. 1 trás)
  run: false,  // correr ligado
  jump: false, // pulo pedido (consumido pelo controle)
  brake: false, // freio de mão segurado
};

// ?toque=1 força os controles de toque; ?toque=0 desliga
export function isTouchDevice() {
  const q = new URLSearchParams(location.search).get('toque');
  if (q === '1') return true;
  if (q === '0') return false;
  try { return matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0; } catch { return false; }
}
