// Personagem humanoide estilizado com animações simples (andar, correr, sentar, dormir).
import * as THREE from 'three';
import { rboxG, sphG } from './geo.js';
import * as T from './textures.js';

function mesh(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

const faceTex = T.toTex(T.face(), { repeat: false });
const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, roughness: 0.8, depthWrite: false });

export function createAvatar(look) {
  const mats = {
    skin: new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.7 }),
    shirt: new THREE.MeshStandardMaterial({ color: look.shirt, roughness: 0.85 }),
    pants: new THREE.MeshStandardMaterial({ color: look.pants, roughness: 0.9 }),
    shoes: new THREE.MeshStandardMaterial({ color: look.shoes, roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.95 }),
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.11, 0.92, 0);
    mesh(leg, rboxG(0.17, 0.8, 0.19, 0.05), mats.pants, 0, -0.4, 0);
    mesh(leg, rboxG(0.18, 0.1, 0.28, 0.04), mats.shoes, 0, -0.86, 0.04);
    body.add(leg);
    legs.push(leg);
  }
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  body.add(torso);
  mesh(torso, rboxG(0.47, 0.62, 0.27, 0.08), mats.shirt, 0, 0.32, 0);
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.31, 0.58, 0);
    mesh(arm, rboxG(0.14, 0.34, 0.15, 0.05), mats.shirt, 0, -0.14, 0);
    mesh(arm, rboxG(0.115, 0.32, 0.125, 0.045), mats.skin, 0, -0.43, 0);
    torso.add(arm);
    arms.push(arm);
  }
  const head = new THREE.Group();
  head.position.y = 0.66;
  torso.add(head);
  mesh(head, rboxG(0.1, 0.08, 0.1, 0.03), mats.skin, 0, 0.02, 0);
  mesh(head, rboxG(0.33, 0.35, 0.31, 0.09), mats.skin, 0, 0.22, 0);
  const faceP = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), faceMat);
  faceP.position.set(0, 0.21, 0.157);
  head.add(faceP);
  const hair = new THREE.Group();
  head.add(hair);

  const av = { root, body, legs, arms, torso, head, hair, mats, mode: -1, look: null };
  setLook(av, look);
  return av;
}

// Nível de detalhe: 0 tudo; 1 longe (sem sombra e sem rosto, mãos e sapatos, que ali são poucos pixels); 2 muito longe (some)
export function avatarLod(av, level) {
  if (av.lod === level) return;
  av.lod = level;
  av.root.visible = level < 2;
  if (level >= 2) return;
  av.root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = level === 0;
    const src = o.material.userData.src || o.material;
    if (src === faceMat || src === av.mats.shoes) o.visible = level === 0;
  });
}

export function setLook(av, look) {
  const { mats, hair } = av;
  mats.skin.color.set(look.skin);
  mats.shirt.color.set(look.shirt);
  mats.pants.color.set(look.pants);
  mats.shoes.color.set(look.shoes);
  mats.hair.color.set(look.hair);
  if (av.look && av.look.hairStyle === look.hairStyle) { av.look = { ...look }; return; }
  av.look = { ...look };
  hair.clear();
  const h = mats.hair;
  switch (look.hairStyle) {
    case 0: // curto
      mesh(hair, rboxG(0.35, 0.12, 0.33, 0.05), h, 0, 0.39, -0.005);
      mesh(hair, rboxG(0.35, 0.2, 0.08, 0.04), h, 0, 0.3, -0.13);
      break;
    case 1: // longo
      mesh(hair, rboxG(0.36, 0.13, 0.34, 0.05), h, 0, 0.39, -0.005);
      mesh(hair, rboxG(0.37, 0.5, 0.1, 0.05), h, 0, 0.17, -0.14);
      for (const s of [-1, 1]) mesh(hair, rboxG(0.06, 0.36, 0.22, 0.03), h, s * 0.17, 0.22, -0.04);
      break;
    case 2: // moicano
      mesh(hair, rboxG(0.09, 0.15, 0.32, 0.04), h, 0, 0.42, -0.01);
      break;
    case 3: // careca
      break;
    case 4: // cacheado
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        mesh(hair, sphG(0.085, 8, 6), h, Math.sin(a) * 0.12, 0.38 + (i % 2) * 0.03, Math.cos(a) * 0.1 - 0.02);
      }
      mesh(hair, sphG(0.11, 8, 6), h, 0, 0.42, -0.02);
      break;
    case 5: // boné
      mesh(hair, rboxG(0.36, 0.12, 0.34, 0.05), av.mats.shirt, 0, 0.4, -0.005);
      mesh(hair, rboxG(0.3, 0.025, 0.16, 0.01), av.mats.shirt, 0, 0.35, 0.2);
      break;
  }
}

// modo: 0 parado, 1 andando, 2 correndo, 3 sentado, 4 dormindo, 6 dirigindo carro, 7 pilotando moto
export function animateAvatar(av, mode, t) {
  const [lL, lR] = av.legs, [aL, aR] = av.arms;
  if (mode !== av.mode) {
    av.mode = mode;
    av.body.rotation.set(0, 0, 0);
    av.body.position.set(0, 0, 0);
    av.torso.rotation.set(0, 0, 0);
    for (const x of [lL, lR, aL, aR]) x.rotation.set(0, 0, 0);
    // dentro do carro as pernas ficam escondidas na carroceria
    lL.visible = lR.visible = mode !== 6;
    if (mode === 6) {
      av.body.position.set(0, -0.44, 0);
      aL.rotation.x = aR.rotation.x = -1.2;
      aL.rotation.z = -0.12; aR.rotation.z = 0.12;
      av.torso.rotation.x = -0.1;
    } else if (mode === 7) {
      lL.rotation.set(-1.05, 0, 0.2); lR.rotation.set(-1.05, 0, -0.2);
      aL.rotation.x = aR.rotation.x = -1.35;
      aL.rotation.z = -0.3; aR.rotation.z = 0.3;
      av.torso.rotation.x = 0.42;
    }
  }
  if (mode === 6 || mode === 7) return;
  if (mode === 1 || mode === 2) {
    const sp = mode === 2 ? 11 : 7.5, amp = mode === 2 ? 0.8 : 0.5;
    const s = Math.sin(t * sp);
    lL.rotation.x = s * amp; lR.rotation.x = -s * amp;
    aL.rotation.x = -s * amp * 0.85; aR.rotation.x = s * amp * 0.85;
    av.body.position.y = Math.abs(Math.cos(t * sp)) * (mode === 2 ? 0.05 : 0.025);
    av.torso.rotation.x = mode === 2 ? 0.12 : 0.03;
  } else if (mode === 3) {
    lL.rotation.x = lR.rotation.x = -1.45;
    av.body.position.set(0, -0.44, 0);
    aL.rotation.x = aR.rotation.x = -0.95 + Math.sin(t * 9) * 0.04;
    aL.rotation.z = 0.08; aR.rotation.z = -0.08;
  } else if (mode === 4) {
    av.body.rotation.x = -Math.PI / 2;
    av.body.position.set(0, 0.62, 0.92);
    aL.rotation.x = aR.rotation.x = 0;
    av.torso.position.y = 0.92 + Math.sin(t * 1.4) * 0.004;
  } else {
    const b = Math.sin(t * 1.6) * 0.012;
    av.torso.position.y = 0.92 + b * 0.4;
    aL.rotation.z = 0.04 + b; aR.rotation.z = -0.04 - b;
    lL.rotation.x = lR.rotation.x = 0;
    aL.rotation.x = aR.rotation.x = 0;
  }
}

export function nameSprite(text, opts) {
  const c = T.label(text, opts);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  const h = 0.2;
  sp.scale.set(h * c.width / c.height, h, 1);
  sp.renderOrder = 10;
  return sp;
}
