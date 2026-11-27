// Salva/carrega o mundo em um arquivo JSON (gravação atômica + backup) e guarda cópias de segurança.
import fs from 'node:fs';
import path from 'node:path';

const MAX_BACKUPS = 40;
const SAFE_NAME = /^[\w.-]+\.json$/;

export class Store {
  constructor(file) {
    this.file = file;
    this.dir = path.dirname(file);
    this.backupDir = path.join(this.dir, 'backups');
    fs.mkdirSync(this.dir, { recursive: true });
    this.lastBackup = 0;
    this.lastSave = 0;
  }

  load() {
    for (const f of [this.file, this.file + '.tmp', this.file.replace(/\.json$/, '.backup.json')]) {
      try {
        const data = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (f !== this.file) console.log(`[save] Mundo recuperado de ${path.basename(f)}`);
        return data;
      } catch (e) {
        if (e.code !== 'ENOENT') console.error(`[save] Não consegui ler ${path.basename(f)}: ${e.message}`);
      }
    }
    return null;
  }

  write(json) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, json);
    try {
      fs.renameSync(tmp, this.file);
    } catch {
      // OneDrive/antivírus às vezes bloqueiam o rename no Windows
      fs.writeFileSync(this.file, json);
      try { fs.unlinkSync(tmp); } catch { /* ok */ }
    }
  }

  save(data) {
    const json = JSON.stringify(data);
    this.write(json);
    const now = Date.now();
    this.lastSave = now;
    if (now - this.lastBackup > 10 * 60 * 1000) {
      this.lastBackup = now;
      try { fs.writeFileSync(this.file.replace(/\.json$/, '.backup.json'), json); } catch { /* sem backup desta vez */ }
    }
  }

  size() { try { return fs.statSync(this.file).size; } catch { return 0; } }

  // ---------------------------------------------------------------- cópias de segurança (pasta data/backups)
  snapshot(data, label = 'manual') {
    fs.mkdirSync(this.backupDir, { recursive: true });
    const d = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`;
    const clean = String(label).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'manual';
    let name = `${stamp}_${clean}.json`;
    for (let i = 2; fs.existsSync(path.join(this.backupDir, name)); i++) name = `${stamp}_${clean}-${i}.json`;
    fs.writeFileSync(path.join(this.backupDir, name), JSON.stringify(data));
    this.prune();
    return name;
  }

  prune() {
    const list = this.listBackups();
    for (const b of list.slice(MAX_BACKUPS)) this.deleteBackup(b.file);
  }

  listBackups() {
    let names = [];
    try { names = fs.readdirSync(this.backupDir).filter(n => SAFE_NAME.test(n)); } catch { return []; }
    return names.map(file => {
      const st = fs.statSync(path.join(this.backupDir, file));
      return { file, size: st.size, at: st.mtimeMs };
    }).sort((a, b) => b.at - a.at);
  }

  backupPath(file) {
    file = String(file || '');
    if (!SAFE_NAME.test(file) || file !== path.basename(file)) throw new Error('Nome de arquivo inválido.');
    return path.join(this.backupDir, file);
  }

  readBackup(file) { return JSON.parse(fs.readFileSync(this.backupPath(file), 'utf8')); }
  deleteBackup(file) { try { fs.unlinkSync(this.backupPath(file)); return true; } catch { return false; } }
}
