// Estado global do cliente, eventos e configurações.
export const G = { time: 0 };

export const S = {
  me: null,
  name: '',
  minute: 480, minuteAt: performance.now(), msPerMin: 1000,
  plots: [], players: new Map(), cars: [],
  crypto: { price: 0, hist: [] }, trends: { hot: [], cold: [] }, lives: [], lb: [],
  live: null,      // atualização da minha live
  myId: null,
};

const listeners = {};
export function on(evt, fn) { (listeners[evt] ||= []).push(fn); return () => off(evt, fn); }
export function off(evt, fn) { const l = listeners[evt]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
export function emit(evt, ...args) {
  for (const fn of [...(listeners[evt] || [])]) {
    try { fn(...args); } catch (e) { console.error(`[evento ${evt}]`, e); }
  }
}

export function gameMinute() { return S.minute + (performance.now() - S.minuteAt) / S.msPerMin; }
export function syncMinute(m) { if (S.minuteLock) return; S.minute = m; S.minuteAt = performance.now(); }

const DEFAULTS = { sens: 1, vol: 0.6, shadows: true, quality: 'media', gfxV: 2, fov: 72, invertY: false, help: true, rotStep: 45, fpsMax: 60, autoRes: true };
export const settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('vds_settings') || '{}')); } catch { /* sem localStorage */ }
// quem já jogava estava no gráfico antigo: passa para a cidade leve uma vez, depois vale o que a pessoa escolher
if (settings.gfxV !== 2) { settings.quality = 'media'; settings.gfxV = 2; }
export function saveSettings() { try { localStorage.setItem('vds_settings', JSON.stringify(settings)); } catch { /* ok */ } }

export function store(key, val) { try { if (val === undefined) return localStorage.getItem(key); if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch { return null; } return null; }
