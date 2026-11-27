// Inicia o servidor do jogo (server/app.js) e o religa quando o painel do administrador
// pede para reiniciar, ou se ele cair por algum erro.
import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app.js');
const RESTART_CODE = 75;   // pedido de reinício (painel do administrador)
const CONFIG_ERROR = 78;   // erro de configuração (ex.: porta ocupada): não adianta religar

let child = null;
let stopping = false;
let firstRun = true;
const crashes = [];

function start() {
  const args = process.argv.slice(2).filter(a => firstRun || a !== '--abrir');
  firstRun = false;
  child = fork(APP, args);
  child.on('exit', (code, signal) => {
    child = null;
    if (stopping || code === 0 || code === CONFIG_ERROR) process.exit(code === CONFIG_ERROR ? 1 : 0);
    if (code === RESTART_CODE) {
      console.log('\n  [servidor] Religando...\n');
      setTimeout(start, 700);
      return;
    }
    const now = Date.now();
    crashes.push(now);
    while (crashes.length && now - crashes[0] > 60000) crashes.shift();
    if (crashes.length > 5) {
      console.error('\n  [servidor] O servidor caiu muitas vezes seguidas. Veja os erros acima.\n');
      process.exit(1);
    }
    console.error(`\n  [servidor] O servidor parou (${signal || 'código ' + code}). Religando em 3 segundos...\n`);
    setTimeout(start, 3000);
  });
}

// Ctrl+C / fechar a janela: o servidor do jogo salva o mundo antes de sair
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(sig, () => {
    stopping = true;
    if (!child) process.exit(0);
    try { if (child.connected) child.send('stop'); } catch { /* já saiu */ }
    setTimeout(() => process.exit(0), 10000).unref();
  });
}

start();
