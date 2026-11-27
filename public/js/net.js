// Conexão WebSocket com o servidor + chamadas remotas (RPC) com Promise.
import { emit } from './core.js';

// a página pode ficar guardada na memória do navegador ao sair: a conexão precisa fechar mesmo assim
window.addEventListener('pagehide', () => { if (net.ws) net.ws.close(); });

export const net = {
  ws: null, seq: 0, pending: new Map(),

  connect() {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      this.ws = ws;
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('Não foi possível conectar ao servidor.'));
      ws.onclose = () => {
        for (const p of this.pending.values()) { clearTimeout(p.to); p.rej(new Error('Conexão perdida.')); }
        this.pending.clear();
        emit('net:close');
      };
      ws.onmessage = ev => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'rpc') {
          const p = this.pending.get(m.id);
          if (!p) return;
          this.pending.delete(m.id);
          clearTimeout(p.to);
          if (m.ok) p.res(m.r); else p.rej(new Error(m.e || 'Erro.'));
          return;
        }
        emit('msg:' + m.t, m);
      };
    });
  },

  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },

  call(fn, a = {}) {
    return new Promise((res, rej) => {
      if (!this.ws || this.ws.readyState !== 1) { rej(new Error('Sem conexão com o servidor.')); return; }
      const id = ++this.seq;
      const to = setTimeout(() => { this.pending.delete(id); rej(new Error('O servidor demorou para responder.')); }, 15000);
      this.pending.set(id, { res, rej, to });
      this.send({ t: 'rpc', id, fn, a });
    });
  },
};
