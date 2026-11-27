// Servidor do Vida de Streamer Online: arquivos do jogo (HTTP), multiplayer (WebSocket)
// e o painel do administrador (/admin). Normalmente é iniciado pelo server/index.js,
// que o religa quando o painel pede para reiniciar.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { createAdmin } from './admin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = process.env.CONFIG_FILE || path.join(ROOT, 'config.json');
export const RESTART_CODE = 75;

// ---------------------------------------------------------------- registros (aba "Registros" do painel)
const logs = [];
let logSeq = 0;
for (const lvl of ['log', 'warn', 'error']) {
  const orig = console[lvl].bind(console);
  console[lvl] = (...args) => {
    orig(...args);
    const text = args.map(a => (a instanceof Error ? (a.stack || a.message) : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })())).join(' ');
    if (!text.trim()) return;
    logs.push({ id: ++logSeq, at: Date.now(), lvl, text });
    if (logs.length > 800) logs.shift();
  };
}

// ---------------------------------------------------------------- configuração
const DEFAULTS = { porta: 3000, nomeDoServidor: 'Servidor da Galera', senhaDoServidor: '', minutosReaisPorDiaNoJogo: 24, dinheiroInicial: 500, senhaAdmin: '', adminSomenteLocal: false };
let fileCfg = {};
try { fileCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8').replace(/^﻿/, '')); } catch (e) { if (e.code !== 'ENOENT') console.warn('[config] Não consegui ler o config.json, usando o padrão:', e.message); }
const cfg = { ...DEFAULTS, ...fileCfg };
const portFromEnv = !!process.env.PORT;
if (portFromEnv) cfg.porta = +process.env.PORT;
if (process.env.ADMIN_PASS) cfg.senhaAdmin = process.env.ADMIN_PASS;

function saveConfig() {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) out[k] = cfg[k];
  if (portFromEnv) out.porta = fileCfg.porta ?? DEFAULTS.porta;
  if (process.env.ADMIN_PASS) out.senhaAdmin = fileCfg.senhaAdmin ?? '';
  for (const [k, v] of Object.entries(fileCfg)) if (!(k in out)) out[k] = v;
  try { fs.writeFileSync(CONFIG_FILE, JSON.stringify(out, null, 2) + '\n'); } catch (e) { console.error('[config] Não consegui salvar o config.json:', e.message); }
}

// senha do painel criada automaticamente na primeira vez
let newAdminPass = false;
if (!cfg.senhaAdmin) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  cfg.senhaAdmin = Array.from(crypto.randomBytes(10), b => abc[b % abc.length]).join('');
  newAdminPass = true;
  saveConfig();
}

const dataFile = process.env.SAVE_FILE || path.join(ROOT, 'data', 'mundo.json');
const game = new Game(cfg, dataFile);
const supervised = typeof process.send === 'function';

// ---------------------------------------------------------------- arquivos
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const gzCache = new Map();

function serveFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); return; }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache' };
    const wantsGz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /text|javascript|json|svg/.test(type);
    fs.readFile(file, (err2, buf) => {
      if (err2) { res.writeHead(500); res.end(); return; }
      if (wantsGz && buf.length > 1024) {
        const key = file + ':' + st.mtimeMs;
        let gz = gzCache.get(key);
        if (!gz) { gz = zlib.gzipSync(buf); gzCache.set(key, gz); }
        headers['Content-Encoding'] = 'gzip';
        res.writeHead(200, headers);
        res.end(gz);
      } else {
        res.writeHead(200, headers);
        res.end(buf);
      }
    });
  });
}

// ---------------------------------------------------------------- desligar / reiniciar
let closing = false;
function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  console.log(code === RESTART_CODE ? '\nReiniciando: salvando o mundo...' : '\nSalvando o mundo...');
  try { game.shutdown(); } catch (e) { console.error(e); }
  try { for (const ws of wss.clients) ws.terminate(); } catch { /* ok */ }
  setTimeout(() => process.exit(code), 150);
}
const restart = () => { game.broadcast({ t: 'restart', text: 'O servidor está reiniciando...' }); setTimeout(() => shutdown(RESTART_CODE), 300); };
const stop = () => { game.broadcast({ t: 'restart', text: 'O servidor foi desligado pelo administrador.', off: true }); setTimeout(() => shutdown(0), 300); };

const admin = createAdmin({ game, cfg, saveConfig, logs, restart, stop, supervised });

// ---------------------------------------------------------------- HTTP + WebSocket
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); res.end(); return; }
  if (pathname === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(game.info()));
    return;
  }
  if (pathname.startsWith('/api/admin/')) {
    admin.handle(req, res, pathname).catch(e => {
      console.error('[admin]', e);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, e: 'Erro interno.' })); }
    });
    return;
  }
  if (pathname === '/admin') { res.writeHead(302, { Location: '/admin/' }); res.end(); return; }
  let base = path.join(ROOT, 'public');
  if (pathname.startsWith('/shared/')) { base = path.join(ROOT, 'shared'); pathname = pathname.slice('/shared'.length); }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.normalize(path.join(base, pathname));
  if (!file.startsWith(base)) { res.writeHead(403); res.end(); return; }
  serveFile(req, res, file);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });
wss.on('connection', (ws, req) => game.connect(ws, req));

server.listen(cfg.porta, '0.0.0.0', () => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) ips.push(a.address);
  }
  console.log('');
  console.log('  ==================================================');
  console.log('   VIDA DE STREAMER ONLINE - servidor ligado!');
  console.log('  ==================================================');
  console.log(`   Você joga em:   http://localhost:${cfg.porta}`);
  for (const ip of ips) console.log(`   Amigos (rede/VPN): http://${ip}:${cfg.porta}`);
  console.log(`   Painel do administrador: http://localhost:${cfg.porta}/admin`);
  console.log(`   Senha do painel: ${cfg.senhaAdmin}${newAdminPass ? '   (criada agora e salva no config.json)' : ''}`);
  console.log('   Para desligar: feche esta janela ou aperte Ctrl+C');
  console.log('');
  if (process.argv.includes('--abrir') && process.platform === 'win32') {
    import('node:child_process').then(cp => cp.spawn('cmd', ['/c', 'start', '', `http://localhost:${cfg.porta}`], { detached: true, stdio: 'ignore' }).unref());
  }
});

// 78 = erro de configuração: o processo principal não tenta religar
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n[ERRO] A porta ${cfg.porta} já está em uso. Feche o outro servidor ou mude "porta" no config.json.\n`);
  else console.error(e);
  clearInterval(game.timer);
  process.exit(78);
});

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sig, () => shutdown(0));
if (supervised) {
  // o processo principal pede para desligar, ou fechou de repente
  process.on('message', m => { if (m === 'stop') shutdown(0); });
  process.on('disconnect', () => shutdown(0));
}
process.on('uncaughtException', e => {
  console.error('[ERRO GRAVE]', e);
  shutdown(1);
});
