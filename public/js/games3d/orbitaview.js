// Órbita Zero: céu de nebulosa, planeta, estação destruída, campo de asteroides, naves, lasers e explosões.
import * as THREE from 'three';
import { nameSprite } from '../engine/avatar.js';
import { KitView, Sparks, canvasTex, disposeTree } from './kit.js';
import { seeded } from '/shared/salakit.js';
import { fieldOf, RING_R, CORE_R, SHIP_COLORS } from '/shared/orbita.js';

const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), ID = new THREE.Quaternion(), COL = new THREE.Color(), E = new THREE.Euler();
const Z = new THREE.Vector3(0, 0, 1);

function nebula() {
  const t = canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#04030c'; x.fillRect(0, 0, w, h);
    const r = seeded(91);
    for (let i = 0; i < 26; i++) {
      const cx = r() * w, cy = h * (0.25 + r() * 0.5), rad = 60 + r() * 220, c = [[120, 60, 200], [40, 90, 200], [200, 60, 120], [40, 160, 190]][i % 4];
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.16 + r() * 0.14})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      if (cx < rad) { x.save(); x.translate(w, 0); x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); x.restore(); }
    }
    for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.8})`; const s = r() < 0.04 ? 2 : 1; x.fillRect(r() * w, r() * h, s, s); }
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
const glowTex = (c, a = 1) => canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.25, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });

function makeShip(color, shadows) {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: '#c9d1dc', roughness: 0.45, metalness: 0.55 });
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3, emissive: color, emissiveIntensity: 0.15 });
  const dark = new THREE.MeshLambertMaterial({ color: '#2a2f3a' });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6, 8), hull); body.rotation.x = Math.PI / 2; body.position.z = 0.6;
  const cock = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7fd8ff', roughness: 0.1, metalness: 0.2, emissive: '#1a5a80' }));
  cock.position.set(0, 0.45, 0.4); cock.scale.set(1, 0.7, 1.7);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 1.9), paint); wing.position.set(0, -0.1, -1.1);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 1.5), paint); fin.position.set(0, 0.7, -2.2);
  const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.75, 1.3, 10), dark); eng.rotation.x = Math.PI / 2; eng.position.z = -2.6;
  for (const s of [-1, 1]) { const gun = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2), dark); gun.position.set(s * 1.6, -0.3, 0.6); g.add(gun); }
  g.add(body, cock, wing, fin, eng);
  if (shadows) g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(120,200,255,.9)'), color: '#9fdcff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flame.position.z = -3.4;
  g.add(flame);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(4.3, 16, 12), new THREE.MeshBasicMaterial({ color: '#6fd3ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(shield);
  return { g, flame, shield, paint };
}

export class OrbitaView extends KitView {
  constructor(canvas, tier, _l, o = {}) {
    super(canvas, tier, o, { fov: 68, near: 0.5, far: 3000, box: 40 });
    this.rich = tier.props !== false;
    this.ships = new Map();
    this.hemi.color.set('#9fb4ff'); this.hemi.groundColor.set('#3a1d4a'); this.hemi.intensity = 0.9;
    this.sun.color.set('#fff0d8'); this.sun.intensity = 3;
    this.sunDir.set(0.6, 0.35, -0.72).normalize();
    this.build();
    this.boom = new Sparks(this.scene, 260, 1.4, { opacity: 1, add: true });
    this.trail = new Sparks(this.scene, 200, 0.7, { opacity: 0.7, add: true });
    this.flash = new THREE.PointLight('#ffb070', 0, 120, 1.4);
    this.scene.add(this.flash);
    this.fxSeen = new Set();
    // lasers
    this.boltM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 5), new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 60);
    this.boltM.count = 0; this.boltM.frustumCulled = false;
    this.scene.add(this.boltM);
  }

  onDispose() {
    for (const o of this.ships.values()) disposeTree(o.g);
    this.ships.clear();
    this.boom.dispose(); this.trail.dispose();
  }

  build() {
    const F = fieldOf(), root = new THREE.Group(), r = seeded(5);
    this.world = root;
    this.scene.add(root);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), new THREE.MeshBasicMaterial({ map: nebula(), side: THREE.BackSide, fog: false, depthWrite: false }));
    root.add(sky);
    // planeta e sol
    const planetTex = canvasTex(512, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2b4c8c'); g.addColorStop(0.5, '#4f86c6'); g.addColorStop(1, '#1d2f5c');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`; x.fillRect(0, r() * h, w, 1 + r() * 6); }
      for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(60,140,90,${0.3 + r() * 0.3})`; x.beginPath(); x.ellipse(r() * w, h * (0.3 + r() * 0.4), 20 + r() * 60, 8 + r() * 20, 0, 0, 7); x.fill(); }
    });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), new THREE.MeshLambertMaterial({ map: planetTex }));
    planet.position.set(-900, -420, 1300);
    const atmo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(90,160,255,.5)', 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    atmo.scale.setScalar(1180); atmo.position.copy(planet.position);
    const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,220,160,.9)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    sunS.scale.setScalar(420); sunS.position.copy(this.sunDir).multiplyScalar(2000);
    root.add(atmo, planet, sunS);
    // estação destruída
    const metal = new THREE.MeshStandardMaterial({ color: '#8a93a3', roughness: 0.55, metalness: 0.6 });
    const darkM = new THREE.MeshLambertMaterial({ color: '#2a2e38' });
    const core = new THREE.Mesh(new THREE.SphereGeometry(CORE_R * 0.85, 20, 14), metal);
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 90, 12), metal);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 3.6, 10, 64, Math.PI * 1.55), metal);
    ring.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 3.6, 10, 12, Math.PI * 0.18), metal);
    ring2.rotation.set(Math.PI / 2 + 0.25, 0.1, Math.PI * 1.7);
    root.add(core, spine, ring, ring2);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.3, sp = new THREE.Mesh(new THREE.BoxGeometry(RING_R * 0.95, 2, 2), darkM);
      sp.position.set(Math.cos(a) * RING_R / 2, 0, Math.sin(a) * RING_R / 2); sp.rotation.y = -a;
      root.add(sp);
      const pan = new THREE.Mesh(new THREE.BoxGeometry(26, 0.4, 10), new THREE.MeshStandardMaterial({ color: '#1f3f8a', roughness: 0.25, metalness: 0.7, emissive: '#0a1640' }));
      pan.position.set(0, i < 2 ? 30 + i * 13 : -30 - (i - 2) * 13, 0); pan.rotation.y = i * 0.7;
      root.add(pan);
    }
    this.blinks = [];
    for (let i = 0; i < 10; i++) {
      const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(i % 2 ? 'rgba(255,60,60,.9)' : 'rgba(80,255,160,.9)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      const a = i / 10 * Math.PI * 1.55;
      b.position.set(Math.cos(a) * RING_R, 4, Math.sin(a) * RING_R); b.scale.setScalar(5);
      this.blinks.push(b); root.add(b);
    }
    // destroços e asteroides
    const geo = new THREE.DodecahedronGeometry(1, 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { V.fromBufferAttribute(pos, i); V.multiplyScalar(0.82 + seeded(i * 13 + 7)() * 0.36); pos.setXYZ(i, V.x, V.y, V.z); }
    geo.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.05, flatShading: true }), F.rocks.length);
    F.rocks.forEach((o, i) => {
      E.set(o.s, o.s * 2, o.s * 3);
      M.compose(V.set(...o.p), Q.setFromEuler(E), SC.setScalar(o.r)); rocks.setMatrixAt(i, M);
      rocks.setColorAt(i, COL.setHSL(0.07 + r() * 0.05, 0.12 + r() * 0.12, 0.3 + r() * 0.16));
    });
    rocks.castShadow = !!this.tier.shadows; rocks.receiveShadow = !!this.tier.shadows;
    root.add(rocks);
    const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), darkM, this.rich ? 160 : 60);
    for (let i = 0; i < debris.count; i++) {
      const a = r() * Math.PI * 2, d = 30 + r() * 120;
      E.set(r() * 6, r() * 6, r() * 6);
      M.compose(V.set(Math.cos(a) * d, (r() - 0.5) * 50, Math.sin(a) * d), Q.setFromEuler(E), SC.set(0.5 + r() * 3, 0.3 + r(), 0.5 + r() * 3)); debris.setMatrixAt(i, M);
    }
    root.add(debris);
    // limite da área: uma casca quase invisível que aparece quando a nave chega perto
    this.edge = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 20), new THREE.MeshBasicMaterial({ color: '#ff4d6d', wireframe: true, transparent: true, opacity: 0, depthWrite: false }));
    root.add(this.edge);
  }

  ship(i, inf) {
    let o = this.ships.get(i);
    if (o) return o;
    o = makeShip(inf[2] || SHIP_COLORS[i % SHIP_COLORS.length], !!this.tier.shadows);
    const tag = nameSprite(inf[0], {}); tag.position.y = 3.2; tag.scale.multiplyScalar(4);
    o.g.add(tag); o.tag = tag;
    this.scene.add(o.g);
    this.ships.set(i, o);
    return o;
  }

  explode(p, big) {
    const [x, y, z] = p;
    this.boom.burst(x, y, z, big ? 70 : 10, big ? 30 : 12, 1, 0.6, 0.2, big ? 1.4 : 0.35);
    if (big) { this.boom.burst(x, y, z, 30, 14, 1, 0.95, 0.7, 0.8); this.flash.position.set(x, y, z); this.flash.intensity = 4000; }
  }

  apply(s, dt) {
    this.t += dt;
    this.boom.step(dt); this.trail.step(dt);
    this.flash.intensity *= Math.pow(0.001, dt);
    this.blinks.forEach((b, i) => { b.material.opacity = (Math.sin(this.t * 3 + i * 1.7) > 0.3) ? 1 : 0.15; });
    if (s.menu || !s.s) {
      for (const o of this.ships.values()) o.g.visible = false;
      this.boltM.count = 0;
      // vitrine: uma nave contornando a estação
      const o = this.ship('menu', ['', 0, '#38d9ff']);
      o.g.visible = true; o.tag.visible = false;
      const a = this.t * 0.25, R = 95;
      o.g.position.set(Math.cos(a) * R, 18 + Math.sin(a * 2) * 6, Math.sin(a) * R);
      V.set(-Math.sin(a), Math.cos(a * 2) * 0.12, Math.cos(a)).normalize();
      o.g.quaternion.setFromUnitVectors(Z, V); o.g.rotateZ(-0.5);
      o.flame.scale.setScalar(4);
      this.camera.position.set(Math.cos(a - 0.35) * (R + 40), 34, Math.sin(a - 0.35) * (R + 40));
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(o.g.position);
      this.sunAt(o.g.position.x, o.g.position.y, o.g.position.z);
      return;
    }
    const menu = this.ships.get('menu');
    if (menu) menu.g.visible = false;
    (s.i || []).forEach((inf, i) => {
      const e = s.s[i];
      if (!e) return;
      const o = this.ship(i, inf), mine = i === s.me, dead = e[9] & 1;
      o.g.visible = !dead && !(e[9] & 8);
      o.g.position.set(e[0], e[1], e[2]);
      o.g.quaternion.set(e[3], e[4], e[5], e[6]);
      o.tag.visible = !mine;
      const boost = e[9] & 2;
      o.flame.scale.setScalar((boost ? 7 : 3.5) + Math.random() * 0.8);
      o.shield.material.opacity = Math.max(0, o.shield.material.opacity - dt * 2.5);
      if (o.g.visible && Math.random() < (boost ? 0.9 : 0.4)) {
        V.set(0, 0, -3.6).applyQuaternion(o.g.quaternion).add(o.g.position);
        COL.set(inf[2] || '#9fdcff');
        this.trail.emit(V.x, V.y, V.z, 0, 0, 0, COL.r, COL.g, COL.b, boost ? 0.9 : 0.5);
      }
    });
    // lasers
    const bs = s.b || [];
    this.boltM.count = bs.length;
    bs.forEach((b, i) => {
      V.set(b[3], b[4], b[5]);
      Q.setFromUnitVectors(Z, V);
      M.compose(SC.set(b[0], b[1], b[2]), Q, V.set(1, 1, 1)); this.boltM.setMatrixAt(i, M);
      this.boltM.setColorAt(i, COL.set(b[6] ? '#7ff6ff' : '#ff6b81'));
    });
    this.boltM.instanceMatrix.needsUpdate = true;
    if (this.boltM.instanceColor) this.boltM.instanceColor.needsUpdate = true;
    for (const f of s.fx || []) {
      if (this.fxSeen.has(f.id)) continue;
      this.fxSeen.add(f.id);
      if (this.fxSeen.size > 400) this.fxSeen = new Set([...this.fxSeen].slice(-200));
      if (f.k === 'boom') this.explode(f.p, true);
      else if (f.k === 'spark') this.explode(f.p, false);
      else if (f.k === 'shield') { this.explode(f.p, false); }
      else if (f.k === 'hit') { const o = this.ships.get(f.to); if (o && f.s) o.shield.material.opacity = 0.45; else if (o) this.explode(o.g.position.toArray(), false); }
    }
    // câmera calculada pela nave (a mesma que o HUD usa para posicionar as marcas)
    const c = s.cm;
    if (c) {
      this.camera.position.set(c[0], c[1], c[2]);
      this.camera.up.set(c[6], c[7], c[8]);
      this.camera.lookAt(c[3], c[4], c[5]);
      if (Math.abs(this.camera.fov - s.fov) > 0.05) { this.camera.fov = s.fov; this.camera.updateProjectionMatrix(); }
      const me = s.s[s.me];
      if (me) {
        this.sunAt(me[0], me[1], me[2]);
        const d = Math.hypot(me[0], me[1], me[2]);
        this.edge.material.opacity = Math.max(0, Math.min(0.5, (d - 260) / 140));
      }
    }
  }
}
