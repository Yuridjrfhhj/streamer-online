// Resolução automática do mundo: mede quanto a placa demora de verdade e ajusta aos poucos para segurar o FPS.
// A interface não muda: só o 3D fica um pouco mais suave quando a placa aperta, e volta quando sobra folga.
const MIN_SCALE = 0.8, STEP_DOWN = 0.92, STEP_UP = 1.05;

export class DynRes {
  constructor(renderer, maxRatio) {
    this.renderer = renderer;
    this.gl = renderer.getContext();
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.maxRatio = maxRatio;
    this.ratio = Math.min(1, maxRatio);
    this.gpuMs = 0;
    this.query = null;
    this.waiting = null;
    this.frames = 0;
    this.acc = 0;
    this.n = 0;
    this.slow = 0;
    this.fast = 0;
    this.hold = 0;
    renderer.setPixelRatio(this.ratio);
  }

  // mede só de vez em quando: a medida em si também custa
  begin() {
    this.frames++;
    if (!this.ext || this.query || this.waiting || this.frames % 12) return;
    this.query = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.query);
  }

  end() {
    const { gl, ext } = this;
    if (this.query) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.waiting = this.query; this.query = null; return; }
    if (!this.waiting) return;
    if (!gl.getQueryParameter(this.waiting, gl.QUERY_RESULT_AVAILABLE)) return;
    if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      const ms = gl.getQueryParameter(this.waiting, gl.QUERY_RESULT) / 1e6;
      this.gpuMs = this.gpuMs ? this.gpuMs * 0.7 + ms * 0.3 : ms;
    }
    gl.deleteQuery(this.waiting);
    this.waiting = null;
  }

  // frameMs: tempo real entre dois quadros; budget: tempo que o limite de FPS pede
  update(frameMs, budget, auto) {
    this.acc += frameMs;
    this.n++;
    if (this.acc < 1000) return;
    const avg = this.acc / this.n;
    this.acc = 0;
    this.n = 0;
    this.lastAvg = avg;
    if (!auto) { this.apply(Math.min(1, this.maxRatio)); return; }
    if (this.hold > 0) { this.hold--; return; }
    const late = avg > budget * 1.12;
    // sem o medidor da placa, só o tempo real diz se está sobrando
    const roomy = this.gpuMs ? this.gpuMs < budget * 0.62 : false;
    this.slow = late ? this.slow + 1 : 0;
    this.fast = !late && roomy ? this.fast + 1 : 0;
    if (this.slow >= 2) { this.slow = 0; this.hold = 2; this.apply(Math.max(MIN_SCALE, this.ratio * STEP_DOWN)); }
    else if (this.fast >= 5) { this.fast = 0; this.hold = 3; this.apply(Math.min(this.maxRatio, this.ratio * STEP_UP)); }
  }

  apply(r) {
    r = Math.round(r * 100) / 100;
    if (r === this.ratio) return;
    this.ratio = r;
    this.renderer.setPixelRatio(r);
  }
}
