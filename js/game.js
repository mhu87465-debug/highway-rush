/* Highway Rush – 3D highway racer with rigid-body crash physics.
   Conventions: car models face -Z. yaw 0 = driving toward -Z. Positive yaw turns left.
   World is absolute; a floating origin keeps numbers small. */
(() => {
'use strict';
const THREE = T;
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const wrap = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };

// ---------- Constants ----------
const LANES = [-5.55, -1.85, 1.85, 5.55];   // one-way highway: all four lanes run the same way (lane 0 = fast lane)
const ROAD_HALF = 7.4, WALL_OUT = 7.8;
const SEG_LEN = 60, NSEG = 10;
const GRAV = 26;
const TRAFFIC = [   // spd = cruise-speed multiplier (each model drives like its own kind of car)
  { id: 'compact', mass: 950, spd: .85 }, { id: 'coupe', mass: 1250, spd: 1.1 }, { id: 'hatchback', mass: 1100, spd: 1.0 }, { id: 'minivan', mass: 1900, spd: .85 },
  { id: 'offroad', mass: 2100, spd: .95 }, { id: 'pickup', mass: 2300, spd: .9 }, { id: 'sedan', mass: 1400, spd: 1.0 }, { id: 'sport', mass: 1300, spd: 1.18 },
  { id: 'suv', mass: 2100, spd: 1.0 }, { id: 'wagon', mass: 1500, spd: 1.0 },
];
const PAINTS = ['#d4182b', '#ff7a1a', '#ffc21a', '#7bd62f', '#12b5a0', '#1f6fe0', '#7a3fe0', '#f2f2f2', '#15161a', '#9aa3ad'];
const TRAFFIC_PAINTS = ['#b3262e', '#2b5fb8', '#dfe3e8', '#1d1f24', '#8a9099', '#d8a21b', '#2f8a4a', '#6d3a8c', '#c85a1e', '#4e6a82'];

// ---------- Renderer / scene ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.localClippingEnabled = true;
let maxPR = Math.min(window.devicePixelRatio || 1, 1.75), pr = maxPR;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 700);
scene.add(camera);
const FOG = new THREE.Color('#e7b08f');
scene.fog = new THREE.Fog(FOG, 120, 470);

function gradTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2c4f9c'); gr.addColorStop(.45, '#7f8fc4'); gr.addColorStop(.78, '#f1a384'); gr.addColorStop(1, '#ffd2a3');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = gradTex();
try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; } catch (e) { console.warn('env', e); }
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x7a6450, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2c0, 2.3); sun.position.set(-25, 40, 50); scene.add(sun);

function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(.4, inner.replace(/[\d.]+\)$/, '.45)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTex();
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb070, transparent: true, opacity: .75, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
sunSprite.scale.set(260, 260, 1); sunSprite.position.set(-60, 30, -520); camera.add(sunSprite);

// ---------- Road & scenery ----------
function roadTexture() {
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#2d2f34'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},0,${Math.random() * .05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const U = x => (x + 7.6) / 15.2 * W;
  g.fillStyle = 'rgba(0,0,0,.14)'; for (const x of LANES) { g.fillRect(U(x - 1.15), 0, 22, H); g.fillRect(U(x + .75), 0, 22, H); }
  g.fillStyle = '#e8e8e8'; g.fillRect(U(-7.35) - 4, 0, 9, H); g.fillRect(U(7.35) - 4, 0, 9, H);
  const per = H / 5; g.fillStyle = '#e8e8e8';
  for (let i = 0; i < 5; i++) { g.fillRect(U(-3.7) - 3, i * per, 6, per * .28); g.fillRect(U(0) - 3, i * per, 6, per * .28); g.fillRect(U(3.7) - 3, i * per, 6, per * .28); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapT = THREE.RepeatWrapping; return t;
}
function windowTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#262c3a'; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) { g.fillStyle = Math.random() < .35 ? '#ffd98a' : '#3a4256'; g.fillRect(x, y, 5, 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const M = {
  road: new THREE.MeshLambertMaterial({ map: roadTexture() }),
  shoulder: new THREE.MeshLambertMaterial({ color: 0x4b4741 }),
  grass: new THREE.MeshLambertMaterial({ color: 0x57703d }),
  concrete: new THREE.MeshLambertMaterial({ color: 0xa6a6a0 }),
  rail: new THREE.MeshLambertMaterial({ color: 0xb9c0c6 }),
  pole: new THREE.MeshLambertMaterial({ color: 0x4a4f57 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xfff1c9 }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x4a3524 }),
  leaf: new THREE.MeshLambertMaterial({ color: 0x2f5a2a }),
  leaf2: new THREE.MeshLambertMaterial({ color: 0x3d6b2f }),
  sign: new THREE.MeshLambertMaterial({ color: 0x1b6b3c }),
  signWhite: new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }),
  bld: new THREE.MeshLambertMaterial({ map: windowTex() }),
};
const G = {
  road: new THREE.PlaneGeometry(15.2, SEG_LEN),
  shoulder: new THREE.PlaneGeometry(3.4, SEG_LEN),
  grass: new THREE.PlaneGeometry(500, SEG_LEN),
  rail: new THREE.BoxGeometry(.18, .55, SEG_LEN),
  pole: new THREE.CylinderGeometry(.12, .16, 9, 6),
  arm: new THREE.BoxGeometry(2.6, .14, .14),
  head: new THREE.BoxGeometry(.9, .14, .4),
  trunk: new THREE.CylinderGeometry(.25, .35, 3, 6),
  cone: new THREE.ConeGeometry(2.1, 6.5, 7),
  box: new THREE.BoxGeometry(1, 1, 1),
};
const segs = [];
function makeSeg() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const road = add(G.road, M.road, 0, 0, 0); road.rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) { const sh = add(G.shoulder, M.shoulder, s * 9.3, -.005, 0); sh.rotation.x = -Math.PI / 2; }
  const gr = add(G.grass, M.grass, 0, -.03, 0); gr.rotation.x = -Math.PI / 2;
  add(G.rail, M.rail, -WALL_OUT - .1, .6, 0); add(G.rail, M.rail, WALL_OUT + .1, .6, 0);
  const s = { g, trees: [], lamps: [], blds: [], gantry: null, z: 0 };
  // lamps (2 per side)
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const L = new THREE.Group();
    const p = new THREE.Mesh(G.pole, M.pole); p.position.y = 4.5; L.add(p);
    const a = new THREE.Mesh(G.arm, M.pole); a.position.set(-side * 1.3, 8.95, 0); L.add(a);
    const h = new THREE.Mesh(G.head, M.lamp); h.position.set(-side * 2.5, 8.85, 0); L.add(h);
    L.position.set(side * 9.6, 0, -SEG_LEN / 2 + SEG_LEN * (i + .5) / 2); g.add(L); s.lamps.push(L);
  }
  for (let i = 0; i < 14; i++) {
    const t = new THREE.Group();
    const tr = new THREE.Mesh(G.trunk, M.trunk); tr.position.y = 1.5; t.add(tr);
    const c = new THREE.Mesh(G.cone, Math.random() < .5 ? M.leaf : M.leaf2); c.position.y = 6; t.add(c);
    g.add(t); s.trees.push(t);
  }
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(G.box, M.bld); g.add(b); s.blds.push(b); }
  // gantry sign
  const gt = new THREE.Group();
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(G.pole, M.pole); p.position.set(sx * 8.8, 4.5, 0); p.scale.set(1.4, 1.2, 1.4); gt.add(p); }
  const beam = new THREE.Mesh(G.box, M.pole); beam.scale.set(18, .5, .5); beam.position.y = 9.1; gt.add(beam);
  for (const sx of [-4.2, 4.2]) { const b = new THREE.Mesh(G.box, M.sign); b.scale.set(6, 2.6, .2); b.position.set(sx, 7.6, 0); gt.add(b); const w = new THREE.Mesh(G.box, M.signWhite); w.scale.set(4.4, .3, .22); w.position.set(sx, 7.9, 0); gt.add(w); }
  g.add(gt); s.gantry = gt;
  scene.add(g); return s;
}
function layoutSeg(s, z) {
  s.z = z; s.g.position.z = z;
  s.lamps.forEach((L, i) => L.position.z = -SEG_LEN / 2 + SEG_LEN * (i % 2 + .5) / 2);
  for (const t of s.trees) {
    const side = Math.random() < .5 ? -1 : 1; t.position.set(side * rnd(13, 90), 0, rnd(-SEG_LEN / 2, SEG_LEN / 2));
    const k = rnd(.7, 1.6); t.scale.set(k, k * rnd(.9, 1.4), k); t.visible = true;
  }
  for (const b of s.blds) {
    const side = Math.random() < .5 ? -1 : 1, w = rnd(10, 26), h = rnd(14, 75), d = rnd(10, 26);
    b.scale.set(w, h, d); b.position.set(side * rnd(70, 140), h / 2 - .1, rnd(-SEG_LEN / 2, SEG_LEN / 2));
    b.material = M.bld; b.visible = Math.random() < .8;
  }
  s.gantry.visible = Math.random() < .22; s.gantry.position.z = rnd(-15, 15);
}
for (let i = 0; i < NSEG; i++) { const s = makeSeg(); layoutSeg(s, -i * SEG_LEN + SEG_LEN * 1.5); segs.push(s); }

// ---------- Car models ----------
const templates = {};
const loader = new T.GLTFLoader();
function loadModel(id) {
  return fetch('models/car_' + id + '.txt').then(r => { if (!r.ok) throw new Error('model ' + id); return r.text(); }).then(b64 => {
    const bin = atob(b64.trim()), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Promise((res, rej) => loader.parse(buf.buffer, '', gltf => {
    let root = gltf.scene; root.updateMatrixWorld(true);
    { // some source models were baked at an angle: find the car's long axis and square it up with the road
      const pts = [], v = new THREE.Vector3();
      root.traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); pts.push(v.x, v.z); } });
      let mx = 0, mz = 0; const n = pts.length / 2; for (let i = 0; i < pts.length; i += 2) { mx += pts[i]; mz += pts[i + 1]; } mx /= n; mz /= n;
      let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < pts.length; i += 2) { const x = pts[i] - mx, z = pts[i + 1] - mz; sxx += x * x; szz += z * z; sxz += x * z; }
      const ang = .5 * Math.atan2(2 * sxz, szz - sxx);
      if (Math.abs(ang) > .026) {
        const pivot = new THREE.Group(); pivot.add(root); pivot.rotation.y = -ang; pivot.updateMatrixWorld(true);
        const c = new THREE.Box3().setFromObject(pivot, true).getCenter(new THREE.Vector3()); pivot.position.set(-c.x, 0, -c.z); root = pivot;
      }
    }
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true), size = box.getSize(new THREE.Vector3());
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material, n = m.name;
      if (n === 'glass') { m.transparent = true; m.opacity = .6; m.depthWrite = false; m.roughness = .05; m.metalness = .1; }
      if (n === 'paint') { m.roughness = .3; m.metalness = .45; }
      if (n === 'taillight') { m.emissive = new THREE.Color(0xff1a10); m.emissiveIntensity = 1.2; }
    });
    templates[id] = { root, w: size.x, h: size.y, l: size.z };
    res();
    }, rej));
  });
}
const shadowMat = new THREE.MeshBasicMaterial({ map: (() => { const t = radialTex('rgba(0,0,0,.85)', 'rgba(0,0,0,0)'); return t; })(), transparent: true, depthWrite: false, opacity: .8 });
const shadowGeo = new THREE.PlaneGeometry(1, 1);
const glowGeo = new THREE.PlaneGeometry(1, 1);
const redGlow = new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 });
const flameMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a1f, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .95 });
const whiteGlow = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 });

function makeCar(id, color, mass, opts = {}) {
  const t = templates[id]; const model = t.root.clone(true);
  const paints = [], allMats = [];
  model.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.set(color); paints.push(o.material); } else if (opts.kind === 'player') o.material = o.material.clone(); if (opts.kind === 'player') allMats.push(o.material); });
  const wrap = new THREE.Group(); wrap.rotation.order = 'YXZ';
  const inner = new THREE.Group(); inner.add(model); inner.position.y = -t.h / 2; wrap.add(inner);
  const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(t.w * 1.5, t.l * 1.25, 1); sh.position.y = -t.h / 2 + .03; wrap.add(sh);
  // lights (sprites)
  const lights = { tail: [], head: [] };
  for (const sx of [-1, 1]) {
    const r = new THREE.Sprite(redGlow.clone()); r.scale.set(.55, .55, 1); r.position.set(sx * t.w * .36, -t.h / 2 + t.h * .6, t.l / 2 + .05); wrap.add(r); lights.tail.push(r);
    const h = new THREE.Sprite(whiteGlow.clone()); h.scale.set(.8, .8, 1); h.position.set(sx * t.w * .35, -t.h / 2 + t.h * .45, -t.l / 2 - .05); wrap.add(h); lights.head.push(h);
  }
  const flames = [];
  if (opts.kind === 'player' || opts.kind === 'rival') for (const sx of [-1, 1]) { const f = new THREE.Sprite(flameMat.clone()); f.scale.set(.9, 1.8, 1); f.position.set(sx * t.w * .28, -t.h / 2 + t.h * .38, t.l / 2 + 1); f.visible = false; wrap.add(f); flames.push(f); }
  scene.add(wrap);
  const e = {
    flames, leanX: 0, leanZ: 0, steer: 0, stats: null, prevVf: null, recoverT: 0, finished: false, finishT: 0, laneCd: 0,
    id, wrap, inner, model, paints, allMats, baseColor: new THREE.Color(color), lights, kind: opts.kind || 'traffic',
    x: 0, y: t.h / 2, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, vy: 0, w: 0, wp: 0, wr: 0,
    hl: t.l / 2, hw: t.w / 2, hh: t.h / 2, H: t.h, mass, I: mass * (t.l * t.l + t.w * t.w) / 12,
    state: 'drive', dead: false, dmg: 0, passed: false, speed: 0, same: true, lane: 0, brake: 0, smokeT: 0, age: 0,
  };
  return e;
}
function disposeCar(e) { scene.remove(e.wrap); for (const p of e.paints) p.dispose(); e.lights.tail.concat(e.lights.head, e.flames).forEach(s => s.material.dispose()); }

// ---------- Particles ----------
const sparkPool = [], smokePool = [], debrisPool = [];
const sparkMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffc860, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const smokeTex = radialTex('rgba(70,70,70,.7)', 'rgba(70,70,70,0)');
for (let i = 0; i < 160; i++) { const s = new THREE.Sprite(sparkMat.clone()); s.visible = false; scene.add(s); sparkPool.push({ s, life: 0, vx: 0, vy: 0, vz: 0 }); }
for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: .5 })); s.visible = false; scene.add(s); smokePool.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 }); }
const debrisGeo = new THREE.BoxGeometry(.28, .12, .2);
for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(debrisGeo, new THREE.MeshLambertMaterial({ color: 0xffffff })); m.visible = false; scene.add(m); debrisPool.push({ m, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0 }); }
const take = pool => { for (const p of pool) if (p.life <= 0) return p; return null; };
function sparks(x, y, z, n, spd = 10, dir) {
  for (let i = 0; i < n; i++) {
    const p = take(sparkPool); if (!p) return;
    p.life = rnd(.25, .7); p.s.visible = true; p.s.position.set(x, y, z); const sz = rnd(.15, .4); p.s.scale.set(sz, sz, 1);
    const a = rnd(0, TAU); p.vx = Math.cos(a) * spd * rnd(.2, 1) + (dir ? dir.x * spd * .3 : 0); p.vz = Math.sin(a) * spd * rnd(.2, 1) + (dir ? dir.z * spd * .3 : 0); p.vy = rnd(2, spd * .7);
  }
}
function smoke(x, y, z, size = 1.4, vy = 2, life = 1.2, dark = false) {
  const p = take(smokePool); if (!p) return;
  p.life = p.max = life * rnd(.7, 1.2); p.s.visible = true; p.s.position.set(x, y, z); p.size = size; p.s.scale.set(size, size, 1);
  p.vx = rnd(-1, 1); p.vz = rnd(-1, 1); p.vy = vy; p.s.material.opacity = dark ? .75 : .5;
}
function debris(x, y, z, color, n, spd = 8) {
  for (let i = 0; i < n; i++) {
    const p = take(debrisPool); if (!p) return;
    p.life = rnd(1.5, 3.2); p.m.visible = true; p.m.position.set(x, y, z); p.m.material.color.set(Math.random() < .25 ? 0x9fb8c4 : Math.random() < .3 ? 0x151515 : color);
    p.m.scale.setScalar(rnd(.6, 2.2)); const a = rnd(0, TAU);
    p.vx = Math.cos(a) * spd * rnd(.2, 1); p.vz = Math.sin(a) * spd * rnd(.2, 1); p.vy = rnd(3, spd * 1.1); p.rx = rnd(-12, 12); p.ry = rnd(-12, 12);
  }
}
function stepParticles(dt) {
  for (const p of sparkPool) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; } p.vy -= 20 * dt; p.s.position.x += p.vx * dt; p.s.position.y = Math.max(.05, p.s.position.y + p.vy * dt); p.s.position.z += p.vz * dt; p.s.material.opacity = clamp(p.life * 3, 0, 1); }
  for (const p of smokePool) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; } const k = 1 - p.life / p.max; p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; const sz = p.size * (1 + k * 2.4); p.s.scale.set(sz, sz, 1); p.s.material.opacity = (1 - k) * (p.s.material.opacity > .6 ? .7 : .45); }
  for (const p of debrisPool) {
    if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.m.visible = false; continue; }
    p.vy -= GRAV * dt; const m = p.m; m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
    if (m.position.y < .08) { m.position.y = .08; p.vy = -p.vy * .35; p.vx *= .7; p.vz *= .7; p.rx *= .6; p.ry *= .6; }
    m.rotation.x += p.rx * dt; m.rotation.z += p.ry * dt;
  }
}
function shiftParticles(dz) { for (const pool of [sparkPool, smokePool]) for (const p of pool) if (p.life > 0) p.s.position.z += dz; for (const p of debrisPool) if (p.life > 0) p.m.position.z += dz; }

// ---------- Audio ----------
let ac = null, muted = false, eng = null;
try { muted = localStorage.getItem('hr_muted') === '1'; } catch (e) {}
let noiseBuf = null;
function unlockAudio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (ac.state === 'suspended') ac.resume();
  if (!eng && ac) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 600; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(ac.destination); o.start(); o2.start(); eng = { o, o2, f, g };
  }
}
function noise(dur, vol, f0 = 1800, f1 = 200) {
  if (!ac || muted) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + dur);
}
function tone(freq, dur, type = 'sine', vol = .05, slide = 0) {
  if (!ac || muted) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + .02);
}
const sfx = {
  crash: s => { const k = clamp(s / 40, .15, 1); noise(.5 + k * .5, .1 + k * .25, 3200, 120); tone(90, .45, 'sawtooth', .08 * k + .03, -50); if (k > .4) setTimeout(() => noise(.35, .1 * k, 2200, 100), 90); },
  scrape: () => noise(.18, .05, 5000, 1500),
  near: () => { noise(.28, .06, 4200, 900); tone(880, .12, 'sine', .035, 400); },
  pick: () => tone(660, .1, 'sine', .05, 300),
  nitro: () => noise(.5, .06, 900, 3000),
  coin: n => tone(880 + Math.min(n, 10) * 55, .09, 'sine', .045, 260),
  beep: () => tone(440, .16, 'square', .04),
  go: () => tone(880, .5, 'square', .05),
  ui: () => tone(620, .06, 'sine', .04, 200),
  buy: () => { tone(523, .1, 'triangle', .06); setTimeout(() => tone(659, .1, 'triangle', .06), 90); setTimeout(() => tone(784, .2, 'triangle', .06), 180); },
  fail: () => tone(180, .2, 'sawtooth', .05, -60),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .25, 'triangle', .06), i * 110)),
};
function updateEngine(v, nitro) {
  if (!eng || !ac) return;
  const t = ac.currentTime, vol = muted || state !== 'play' && state !== 'over' ? 0 : state === 'over' ? .0 : .035;
  eng.o.frequency.setTargetAtTime(55 + v * 2.4 + (nitro ? 20 : 0), t, .05); eng.o2.frequency.setTargetAtTime((55 + v * 2.4) * .5, t, .05);
  eng.f.frequency.setTargetAtTime(350 + v * 14, t, .08); eng.g.gain.setTargetAtTime(vol, t, .1);
}
// ---------- Car catalogue, save data, missions ----------
const CARS = [
  { id: 'compact',   name: 'Rust Bucket',        sub: 'It runs. Mostly. Everybody starts here.', trait: 'Featherweight: agile, but gets tossed around',  maxV: 46, accel: 7.5,  hand: .8,  brake: 38, nitro: 70,  boost: 1.2, grip: 6.0, armor: 1.15, mass: 950,  price: 0 },
  { id: 'hatchback', name: 'City Hatch',         sub: 'Peppy little commuter',                   trait: 'Zippy: quick to turn in',                       maxV: 52, accel: 9,    hand: .95, brake: 40, nitro: 75,  boost: 1.25, grip: 6.5, armor: 1.1,  mass: 1100, price: 1200 },
  { id: 'sedan',     name: 'Family Sedan',       sub: 'Comfortable and dependable',              trait: 'Balanced: no weak spots',                       maxV: 58, accel: 10,   hand: .95, brake: 42, nitro: 80,  boost: 1.3, grip: 6.5, armor: 1.0,  mass: 1400, price: 3000 },
  { id: 'wagon',     name: 'Estate Wagon',       sub: 'Room for the whole crew',                 trait: 'Stable: big nitro tank, good brakes',           maxV: 62, accel: 10.5, hand: .95, brake: 46, nitro: 95,  boost: 1.3, grip: 6.8, armor: .95,  mass: 1500, price: 5000 },
  { id: 'pickup',    name: 'Crew Pickup',        sub: 'Big bumper, big mass',                    trait: 'Battering ram: takes less damage, hits hard',   maxV: 58, accel: 9.5,  hand: .8,  brake: 38, nitro: 85,  boost: 1.2, grip: 5.5, armor: .72,  mass: 2300, price: 7500 },
  { id: 'offroad',   name: 'Trail Runner 4x4',   sub: 'Heavy, tough, loves a crash',             trait: 'Tank: grippy and armored, slower to turn',      maxV: 62, accel: 10,   hand: .85, brake: 43, nitro: 90,  boost: 1.3, grip: 7.4, armor: .68,  mass: 2100, price: 10000 },
  { id: 'coupe',     name: 'Classic Coupe',      sub: 'Balanced all-rounder',                    trait: 'Smooth: strong nitro punch',                    maxV: 70, accel: 12,   hand: 1.0, brake: 46, nitro: 100, boost: 1.4, grip: 7.0, armor: 1.0,  mass: 1250, price: 16000 },
  { id: 'sport',     name: 'Street Sport',       sub: 'Light track-day weapon',                  trait: 'Sharp: best brakes and cornering for the price', maxV: 78, accel: 13.5, hand: 1.12, brake: 52, nitro: 110, boost: 1.5, grip: 7.9, armor: .95,  mass: 1300, price: 28000 },
  { id: 'porsche',   name: '911 Carrera 4S',     sub: 'German grand tourer',                     trait: 'Planted: AWD grip, superb handling',            maxV: 85, accel: 15,   hand: 1.18, brake: 54, nitro: 115, boost: 1.55, grip: 8.4, armor: .85,  mass: 1500, price: 48000 },
  { id: 'lambo',     name: 'Countach LPI 800-4', sub: 'Italian V12 hypercar',                    trait: 'Nitro monster: fastest, but twitchy',           maxV: 94, accel: 17,   hand: 1.0, brake: 50, nitro: 130, boost: 1.9, grip: 6.8, armor: 1.0,  mass: 1600, price: 80000 },
];
const carIndex = id => Math.max(0, CARS.findIndex(c => c.id === id));
const SAVE_KEY = 'hr_save_v2';
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayNum = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
function loadSave() {
  const d = { coins: 0, owned: { compact: 1 }, sel: 'compact', paint: {}, up: {}, best: 0, bestRace: 0, dist: 0, streak: 0, lastGift: '', day: '', missions: [], lvl: 1, mmBias: 0, lossStreak: 0, stats: { wrecks: 0, near: 0, coins: 0, races: 0, wins: 0 }, muted: false };
  let s = null; try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) {}
  s = Object.assign(d, s || {}); s.stats = Object.assign(d.stats, s.stats || {});
  if (!s.owned || !s.owned.compact) s.owned = Object.assign({ compact: 1 }, s.owned || {});
  if (!CARS.some(c => c.id === s.sel) || !s.owned[s.sel]) s.sel = 'compact';
  if (!s.best) { try { s.best = +localStorage.getItem('hr_best') || 0; } catch (e) {} }
  return s;
}
let save = loadSave();
// ---- AI matchmaking: rivals drive cars slightly better than yours; they adapt to how you're doing ----
const power = d => d.maxV + d.accel * 2.2 + d.nitro * .05;
const RANKED = CARS.slice().sort((a, b) => power(a) - power(b));
function matchmake() {
  const my = CARS[carIndex(save.sel)], pi = RANKED.findIndex(c => c.id === my.id), top = RANKED.length - 1;
  const lvl = save.lvl || 1;
  const fac = clamp(1.015 + .012 * (lvl - 1) + (save.mmBias || 0), .92, 1.25);
  const tiers = [pi + 1, pi + 1, pi + 2 + (lvl > 5 ? 1 : 0)].map(i => RANKED[Math.min(top, i)]);
  return { lvl, fac, cars: tiers.sort(() => Math.random() - .5), pct: Math.round((fac - 1) * 100) };
}
function mmReport(place, finished) {
  const before = save.lvl || 1; let msg = '';
  if (finished && place === 1) { save.lvl = before + 1; save.mmBias = Math.min(.08, (save.mmBias || 0) + .012); save.lossStreak = 0; msg = `LEVEL UP! LV ${before} → ${save.lvl}`; }
  else if (finished && place === 2) { save.mmBias = Math.min(.08, (save.mmBias || 0) + .004); save.lossStreak = 0; msg = `Close! Beat the leader to reach LV ${before + 1}`; }
  else { save.lossStreak = (save.lossStreak || 0) + 1; save.mmBias = Math.max(-.08, (save.mmBias || 0) - .02); msg = 'Matchmaking eased: rivals a bit slower next time'; if (save.lossStreak >= 3 && before > 1) { save.lvl = before - 1; save.lossStreak = 0; msg = `Dropped to LV ${save.lvl} so you can climb again`; } }
  return msg;
}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
const upOf = def => { const u = save.up[def.id] || (save.up[def.id] = { spd: 0, acc: 0, arm: 0, hnd: 0 }); if (u.hnd == null) u.hnd = 0; return u; };
function statsOf(def) { const u = upOf(def); return { maxV: def.maxV * (1 + .04 * u.spd), accel: def.accel * (1 + .07 * u.acc), hand: def.hand * (1 + .07 * u.hnd), mass: def.mass, armor: def.armor * (1 - .08 * u.arm), brake: def.brake, nitroCap: def.nitro, boost: def.boost, grip: def.grip }; }
const upCost = (def, lv) => Math.round((250 + def.price * .04) * (lv + 1) * 1.15 / 10) * 10;
const paintOf = def => save.paint[def.id] || (def.id === 'compact' ? '#8d7f6a' : PAINTS[0]);

const MPOOL = [
  { k: 'near', t: n => `Pull off ${n} near misses`, g: [10, 20, 35], r: [250, 450, 800], mode: 'sum' },
  { k: 'dist', t: n => `Drive ${n / 1000} km`, g: [3000, 6000, 10000], r: [250, 500, 900], mode: 'sum' },
  { k: 'wreck', t: n => `Wreck ${n} cars`, g: [3, 6, 10], r: [200, 400, 700], mode: 'sum' },
  { k: 'coins', t: n => `Collect ${n} coins`, g: [40, 90, 160], r: [250, 500, 850], mode: 'sum' },
  { k: 'speed', t: n => `Reach ${n} km/h`, g: [140, 190, 250], r: [200, 400, 700], mode: 'max' },
  { k: 'win', t: n => `Win ${n} AI race${n > 1 ? 's' : ''}`, g: [1, 2, 3], r: [400, 700, 1100], mode: 'sum' },
  { k: 'combo', t: n => `Chain a x${n} near-miss combo`, g: [3, 5, 8], r: [250, 450, 800], mode: 'max' },
];
function seeded(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
function genMissions(day) {
  const r = seeded(day), pool = MPOOL.slice(), out = [];
  for (let i = 0; i < 3; i++) { const m = pool.splice((r() * pool.length) | 0, 1)[0], tier = Math.min(2, (r() * 3) | 0); out.push({ k: m.k, g: m.g[tier], r: m.r[tier], p: 0, claimed: false }); }
  return out;
}
function ensureDay() { const t = dayKey(); if (save.day !== t || !save.missions.length || save.missions.some(m => !MPOOL.find(x => x.k === m.k))) { save.day = t; save.missions = genMissions(t); persist(); } }
function track(k, v) {
  for (const m of save.missions) if (m.k === k) { const def = MPOOL.find(x => x.k === k); m.p = def.mode === 'max' ? Math.max(m.p, v) : Math.min(m.g, m.p + v); }
  if (k === 'near') save.stats.near += v; if (k === 'wreck') save.stats.wrecks += v; if (k === 'coins') save.stats.coins += v;
}
const missionDef = m => MPOOL.find(x => x.k === m.k);
const claimable = () => save.missions.filter(m => m.p >= m.g && !m.claimed).length;
const GIFT = [100, 150, 250, 400, 600, 900, 2000];
function giftInfo() {
  const t = dayKey(); if (save.lastGift === t) return { claimed: true, day: ((save.streak - 1) % 7 + 7) % 7, next: save.streak };
  const y = dayKey(new Date(Date.now() - 864e5)); const next = save.lastGift === y ? save.streak + 1 : 1; return { claimed: false, day: (next - 1) % 7, next };
}
const EVENTS = [
  { id: 'rush', icon: '🚦', name: 'Rush Hour', desc: 'Dense traffic · Coins ×2', dens: 1.7, coin: 2, score: 1, cap: 34 },
  { id: 'night', icon: '🌙', name: 'Night Run', desc: 'Lights out · Score ×1.5 · Coins ×1.5', night: true, coin: 1.5, score: 1.5 },
  { id: 'fast', icon: '⚡', name: 'Fast Lane', desc: 'Traffic moves 35% faster · Score ×2 · Coins ×1.5', spdMul: 1.35, coin: 1.5, score: 2 },
];
const featured = () => EVENTS[dayNum() % EVENTS.length];

// ---------- State ----------
let state = 'loading', menuScreen = 'home';
let player = null, traffic = [], rivals = [], race = null;
let mode = 'endless', diff = 1, activeEvent = null, gIdx = 0;
let stopT = 0, stopped = false; let score = 0, dist = 0, combo = 0, comboT = 0, nearCount = 0, crashCount = 0, wreckCount = 0, runCoins = 0, coinChain = 0, coinChainT = 0, oncomingTotal = 0, runTime = 0;
let shake = 0, timeScale = 1, slowT = 0, camYaw = 0, camX = 0, spawnT = 0, coinT = 0, deadT = 0, popAcc = 0, menuSlide = 0;
const coinMult = () => (activeEvent ? activeEvent.coin : 1) * (activeEvent && activeEvent === featured() ? 1.5 : 1);
const scoreMult = () => activeEvent ? activeEvent.score : 1;

// ---------- Night mode ----------
function nightTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#05081a'); gr.addColorStop(.6, '#141c3d'); gr.addColorStop(1, '#2b3560');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const dayBg = scene.background, nightBg = nightTex(); let night = false;
M.bld.emissiveMap = M.bld.map; M.bld.emissive = new THREE.Color(0xffffff); M.bld.emissiveIntensity = 0;
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); g.translate(32, 256); g.scale(.13, 1);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-260, -260, 520, 260);
  const t = new THREE.CanvasTexture(c); return t; })();
const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 38), new THREE.MeshBasicMaterial({ map: beamTex, color: 0xfff0c0, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
beam.rotation.order = 'YXZ'; beam.rotation.x = -Math.PI / 2; beam.visible = false; scene.add(beam);
function setNight(on) {
  if (on === night) return; night = on;
  scene.background = on ? nightBg : dayBg; scene.fog.color.set(on ? '#0b1226' : '#e7b08f'); scene.fog.near = on ? 50 : 120; scene.fog.far = on ? 320 : 470;
  hemi.intensity = on ? .5 : 1.25; hemi.color.set(on ? 0x7c92d8 : 0xcfe0ff); sun.intensity = on ? .6 : 2.3; sun.color.set(on ? 0x93a9ff : 0xffe2c0);
  scene.environmentIntensity = on ? .2 : .55; sunSprite.visible = !on; M.bld.emissiveIntensity = on ? 1.15 : 0; beam.visible = false;
}

// ---------- Coins ----------
const coinGeo = new THREE.CylinderGeometry(.55, .55, .14, 20); coinGeo.rotateX(Math.PI / 2);
const MAXC = 160;
const coinMesh = new THREE.InstancedMesh(coinGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .85, roughness: .25, emissive: 0x553300, emissiveIntensity: 1 }), MAXC);
coinMesh.frustumCulled = false; coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(coinMesh);
const coinData = []; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
for (let i = 0; i < MAXC; i++) { coinData.push({ alive: false, x: 0, z: 0, val: 10, ph: 0, pop: 0 }); coinMesh.setColorAt(i, _c.set(0xffc21a)); }
function updateCoins(t, dt) {
  for (let i = 0; i < MAXC; i++) {
    const c = coinData[i];
    if (!c.alive) { _m.makeScale(0, 0, 0); } else { _e.set(0, t * 4 + c.ph, 0); _q.setFromEuler(_e); _p.set(c.x, 1.05 + Math.sin(t * 3 + c.ph) * .12, c.z); _s.setScalar(1); _m.compose(_p, _q, _s); }
    coinMesh.setMatrixAt(i, _m);
  }
  coinMesh.instanceMatrix.needsUpdate = true;
}
function clearCoins() { for (const c of coinData) c.alive = false; }
function spawnCoinLine() {
  const lane = (Math.random() * 4) | 0, n = 5 + ((Math.random() * 5) | 0), z0 = player.z - rnd(260, 420), amp = Math.random() < .4 ? 1.1 : 0, val = Math.random() < .2 ? 20 : 10;
  for (let k = 0; k < n; k++) {
    const idx = coinData.findIndex(c => !c.alive); if (idx < 0) break; const c = coinData[idx];
    c.alive = true; c.x = LANES[lane] + Math.sin(k * .9) * amp; c.z = z0 - k * 6.5; c.val = val; c.ph = k * .5;
    coinMesh.setColorAt(idx, _c.set(val > 10 ? 0x35e0ff : 0xffc21a));
  }
  coinMesh.instanceColor.needsUpdate = true;
}
let bankT = 0;
function bankSoon() { const n = performance.now(); if (n - bankT > 2500) { bankT = n; persist(); } }
function collectCoin(c) {
  c.alive = false; const v = Math.round(c.val * coinMult()); runCoins += v; save.coins += v; bankSoon();   // banked instantly so quitting/closing never loses coins
  coinChain++; coinChainT = 1.2; track('coins', 1);
  sparks(c.x, 1, c.z, 5, 5); sfx.coin(coinChain);
  const el = $('coinHud'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}

// ---------- Finish gate ----------
function checkerTex(rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#111';
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const gate = new THREE.Group();
for (const sx of [-1, 1]) { const p = new THREE.Mesh(G.box, M.pole); p.scale.set(.7, 10, .7); p.position.set(sx * 8.9, 5, 0); gate.add(p); }
const banner = new THREE.Mesh(new THREE.BoxGeometry(18.4, 2.4, .4), new THREE.MeshBasicMaterial({ map: checkerTex(18, 2) })); banner.position.y = 9.4; gate.add(banner);
const lineMesh = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 2.4), new THREE.MeshBasicMaterial({ map: checkerTex(14, 2) })); lineMesh.rotation.x = -Math.PI / 2; lineMesh.position.y = .04; gate.add(lineMesh);
gate.visible = false; scene.add(gate);

// ---------- Input ----------
const inp = { left: 0, right: 0, brake: 0, nitro: 0, gas: 0 };
const keys = {};
const ptrs = new Map();
function ctlAt(x, y) { const el = document.elementFromPoint(x, y); const p = el && el.closest && el.closest('[data-ctl]'); return p ? p.dataset.ctl : null; }
function refreshPads() {
  const act = new Set(ptrs.values());
  for (const n of ['left', 'right', 'brake', 'nitro', 'gas']) { $('c' + n[0].toUpperCase() + n.slice(1)).classList.toggle('down', act.has(n)); }
  inp.left = act.has('left') ? 1 : 0; inp.right = act.has('right') ? 1 : 0; inp.brake = act.has('brake') ? 1 : 0; inp.nitro = act.has('nitro') ? 1 : 0; inp.gas = act.has('gas') ? 1 : 0;
}
addEventListener('pointerdown', e => { unlockAudio(); if (state !== 'play') return; const c = ctlAt(e.clientX, e.clientY); if (c) { ptrs.set(e.pointerId, c); refreshPads(); e.preventDefault(); } }, { passive: false });
addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, ctlAt(e.clientX, e.clientY)); refreshPads(); });
const upP = e => { if (ptrs.delete(e.pointerId)) refreshPads(); };
addEventListener('pointerup', upP); addEventListener('pointercancel', upP);
addEventListener('keydown', e => { keys[e.code] = 1; unlockAudio(); if (e.code === 'Escape' || e.code === 'KeyP') state === 'play' ? pauseGame() : state === 'paused' && resumeGame(); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys[e.code] = 0);
document.addEventListener('touchmove', e => { if (!e.target.closest || !e.target.closest('.box')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pauseGame(); });
function readInput() {
  const L = inp.left || keys.ArrowLeft || keys.KeyA, R = inp.right || keys.ArrowRight || keys.KeyD;
  if (autoOn) return autoInput();
  return { steer: (R ? 1 : 0) - (L ? 1 : 0), brake: inp.brake || keys.ArrowDown || keys.KeyS || keys.Space, gas: inp.gas || keys.ArrowUp || keys.KeyW, nitro: inp.nitro || keys.ShiftLeft || keys.ShiftRight || keys.KeyN };
}

// ---------- Physics ----------
function speedOf(e) { return -(e.vx * Math.sin(e.yaw) + e.vz * Math.cos(e.yaw)); } // forward speed
const restH = e => Math.abs(Math.cos(e.pitch) * Math.cos(e.roll)) * e.hh + Math.abs(Math.sin(e.pitch)) * e.hl + Math.abs(Math.sin(e.roll)) * e.hw;
function corners(e) {
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw), hx = -s, hz = -c, rx = c, rz = -s, out = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) out.push([e.x + hx * e.hl * a + rx * e.hw * b, e.z + hz * e.hl * a + rz * e.hw * b]);
  return out;
}
function inBox(e, px, pz) {
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw), dx = px - e.x, dz = pz - e.z;
  const lf = dx * -s + dz * -c, lr = dx * c + dz * -s; return Math.abs(lf) <= e.hl && Math.abs(lr) <= e.hw;
}
function obb(a, b) {
  const axes = []; for (const e of [a, b]) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); axes.push([-s, -c], [c, -s]); }
  const ca = corners(a), cb = corners(b); let best = Infinity, bn = null;
  for (const [ax, az] of axes) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of ca) { const p = x * ax + z * az; a0 = Math.min(a0, p); a1 = Math.max(a1, p); }
    for (const [x, z] of cb) { const p = x * ax + z * az; b0 = Math.min(b0, p); b1 = Math.max(b1, p); }
    const ov = Math.min(a1, b1) - Math.max(a0, b0); if (ov <= 0) return null;
    if (ov < best) { best = ov; const d = (b.x - a.x) * ax + (b.z - a.z) * az; bn = d >= 0 ? [ax, az] : [-ax, -az]; }
  }
  let sx = 0, sz = 0, n = 0;
  for (const [x, z] of cb) if (inBox(a, x, z)) { sx += x; sz += z; n++; }
  for (const [x, z] of ca) if (inBox(b, x, z)) { sx += x; sz += z; n++; }
  if (!n) { sx = (a.x + b.x) / 2; sz = (a.z + b.z) / 2; n = 1; }
  return { nx: bn[0], nz: bn[1], depth: best, px: sx / n, pz: sz / n };
}
function wreckify(e) {
  if (e.state === 'wreck') return; e.state = 'wreck';
  const tail = e.lights.tail.concat(e.lights.head); for (const s of tail) s.visible = false;
  if (e.kind === 'traffic') { wreckCount++; track('wreck', 1); } if (e.kind === 'rival') e.recoverT = 0;
}
function launch(e, sev, ratio) {
  // sev: closing speed; ratio: how much this body is the "lighter" one (0..1+)
  if (sev < 12) return;
  const k = clamp((sev - 10) / 40, 0, 1) * ratio;
  e.vy += rnd(.4, 1) * (3 + k * 9); e.wr += (Math.random() < .5 ? -1 : 1) * rnd(.4, 1) * (2 + k * 9); e.wp += rnd(-1, 1) * (1 + k * 4);
}
function addDamage(e, amt) {
  e.dmg = clamp(e.dmg + amt, 0, 100);
  const k = e.dmg / 100; const col = e.baseColor.clone().lerp(new THREE.Color(0x1a1512), k * .65);
  for (const p of e.paints) p.color.copy(col);
  e.inner.scale.set(1 + k * .03, 1 - k * .07, 1 - k * .1);
}
function carBlast(e, x, y, z, sev, nx, nz) {
  const k = clamp(sev / 35, 0, 1);
  sparks(x, .5, z, 8 + (k * 26) | 0, 8 + k * 12, { x: nx, z: nz });
  if (sev > 7) debris(x, .6, z, e.baseColor, 3 + (k * 14) | 0, 6 + k * 12);
  if (sev > 14) for (let i = 0; i < 3; i++) smoke(x, .8, z, rnd(1.6, 3), rnd(1.5, 3.5), 1.4, true);
}
function resolve(a, b, c) {
  const rAx = c.px - a.x, rAz = c.pz - a.z, rBx = c.px - b.x, rBz = c.pz - b.z, nx = c.nx, nz = c.nz;
  // push apart (mass-weighted)
  const ia = 1 / a.mass, ib = 1 / b.mass, tot = ia + ib, corr = c.depth + .005;
  a.x -= nx * corr * (ia / tot); a.z -= nz * corr * (ia / tot); b.x += nx * corr * (ib / tot); b.z += nz * corr * (ib / tot);
  const vAx = a.vx + a.w * rAz, vAz = a.vz - a.w * rAx, vBx = b.vx + b.w * rBz, vBz = b.vz - b.w * rBx;
  const vn = (vBx - vAx) * nx + (vBz - vAz) * nz;
  if (vn >= 0) return 0;
  const rAxn = rAz * nx - rAx * nz, rBxn = rBz * nx - rBx * nz, e = .22;
  const j = -(1 + e) * vn / (ia + ib + rAxn * rAxn / a.I + rBxn * rBxn / b.I);
  a.vx -= j * nx * ia; a.vz -= j * nz * ia; b.vx += j * nx * ib; b.vz += j * nz * ib;
  a.w -= rAxn * j / a.I; b.w += rBxn * j / b.I;
  // tangential friction
  const tx = -nz, tz = nx, vt = (vBx - vAx) * tx + (vBz - vAz) * tz, jt = clamp(-vt * .12 / (ia + ib), -Math.abs(j) * .4, Math.abs(j) * .4);
  a.vx -= jt * tx * ia; a.vz -= jt * tz * ia; b.vx += jt * tx * ib; b.vz += jt * tz * ib;
  return -vn;
}
function collide(a, b) {
  if (Math.abs(a.z - b.z) > 9 || Math.abs(a.x - b.x) > 7) return;
  if (Math.abs(a.y - b.y) > 2.2) return; // one is high in the air
  const c = obb(a, b); if (!c) return;
  const sev = resolve(a, b, c);
  if (sev <= 0.5) return;
  const ratioA = b.mass / (a.mass + b.mass) * 1.6, ratioB = a.mass / (a.mass + b.mass) * 1.6;
  for (const [e, o, r] of [[a, b, ratioA], [b, a, ratioB]]) {
    if ((e.kind === 'traffic' && sev > 3.5) || (e.kind === 'rival' && sev > 10)) wreckify(e);
    if (sev > 4) { launch(e, sev, r); addDamage(e, sev * .9 * (e.kind === 'player' ? 0 : 1)); }
  }
  const p = a.kind === 'player' ? a : b.kind === 'player' ? b : null;
  carBlast(a, c.px, 0, c.pz, sev, c.nx, c.nz);
  if (sev > 3) {
    sfx.crash(sev);
    const gk = clamp(sev / 30, 0, 1.5);
    if (p) {
      shake = Math.max(shake, .25 + gk * .8); crashCount++;
      const dmg = sev > 5 ? sev * 1.05 : 0; hurt(dmg);
      if (sev > 12) { timeScale = .22; slowT = .08 + gk * .22; }
      $('flash').style.transition = 'none'; $('flash').style.opacity = clamp(gk * .8, .2, .9); requestAnimationFrame(() => { $('flash').style.transition = 'opacity .6s'; $('flash').style.opacity = 0; });
      combo = 0; comboT = 0;
      if (sev > 9 && !player.dead) popup(wreckTag(sev), 'red');
    } else shake = Math.max(shake, .08 * gk);
  }
}
function wreckTag(sev) { return sev > 38 ? 'DEVASTATING!' : sev > 24 ? 'BIG CRASH!' : 'CRASH!'; }
function hurt(d) {
  if (!player || player.dead || d <= 0) return;
  d *= player.stats.armor;
  player.dmgHP = Math.max(0, (player.dmgHP === undefined ? 100 : player.dmgHP) - d);
  addDamage(player, d);
  if (player.dmgHP <= 0) kill();
}
function kill() {
  player.dead = true; wreckify(player); deadT = 0; player.wr += rnd(-3, 3);
  timeScale = .3; slowT = 1.6; shake = Math.max(shake, 1.2);
}
function walls(e, dt) {
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw), ext = Math.abs(c) * e.hw + Math.abs(s) * e.hl;
  const lo = -WALL_OUT, hi = WALL_OUT;
  let hit = 0;
  if (e.x - ext < lo) { const vn = -e.vx; e.x = lo + ext; if (e.vx < 0) { e.vx = -e.vx * .3; hit = vn; } }
  if (e.x + ext > hi) { const vn = e.vx; e.x = hi - ext; if (e.vx > 0) { e.vx = -e.vx * .3; hit = vn; } }
  if (hit > 0) {
    const wx = e.x + (e.x < 0 ? -1 : 1) * 0; const sdir = (e.x - (lo + hi) / 2) > 0 ? 1 : -1;
    const px = sdir > 0 ? hi : lo;
    sparks(px, .5, e.z, 6 + Math.min(30, hit * 2) | 0, 8 + hit);
    e.vz *= 1 - Math.min(.35, hit * .012); e.w += -sdir * hit * .05 * (Math.sin(e.yaw) > 0 ? 1 : -1) + rnd(-.1, .1) * hit * .1;
    if (hit > 2.5) {
      sfx.crash(hit * 1.3); if (e.kind === 'player') { shake = Math.max(shake, .12 + hit * .03); hurt(hit * 1.6); if (hit > 6) popup('WALL HIT!', 'red'); if (hit > 12) { timeScale = .35; slowT = .12; } }
      if (hit > 14) launch(e, hit * 1.4, .8);
    } else sfx.scrape();
  }
}
function airborne(e) { return e.y > restH(e) + .06 || e.vy > .4; }
function stepBody(e, dt) {
  // vertical + tumbling
  if (airborne(e)) {
    e.vy -= GRAV * dt; e.y += e.vy * dt; e.pitch += e.wp * dt; e.roll += e.wr * dt; e.w *= Math.exp(-.2 * dt);
    const fl = restH(e);
    if (e.y <= fl) {
      e.y = fl;
      if (e.vy < -3) { sparks(e.x, .3, e.z, 6, 6); if (e.vy < -6) { sfx.crash(-e.vy * 1.5); debris(e.x, .5, e.z, e.baseColor, 2, 5); if (e.kind === 'player') { shake = Math.max(shake, .2); hurt(-e.vy * .5); } } e.vy = -e.vy * .28; e.vx *= .9; e.vz *= .9; e.wr *= .55; e.wp *= .55; } else e.vy = 0;
    }
  } else {
    e.y = restH(e); e.vy = 0;
    const settleRoll = (e.kind === 'player' && !e.dead) ? TAU : Math.PI;
    e.roll += (Math.round(e.roll / settleRoll) * settleRoll - e.roll) * Math.min(1, dt * 7); e.pitch += (Math.round(e.pitch / settleRoll) * settleRoll - e.pitch) * Math.min(1, dt * 7);
    e.wr *= Math.exp(-6 * dt); e.wp *= Math.exp(-6 * dt);
    e.roll += e.wr * dt; e.pitch += e.wp * dt;
  }
  e.x += e.vx * dt; e.z += e.vz * dt; e.yaw += e.w * dt;
  walls(e, dt);
}
function stepPlayer(e, dt, ip) {
  const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), hx = -sy, hz = -cy, rx = cy, rz = -sy;
  let vf = e.vx * hx + e.vz * hz, vl = e.vx * rx + e.vz * rz;
  const grounded = !airborne(e), st = e.stats;
  { const ax = (vf - (e.prevVf === null ? vf : e.prevVf)) / Math.max(dt, 1e-4); e.prevVf = vf; const k = Math.min(1, dt * 6);
    e.leanX += (clamp(ax * .0022, -.05, .05) - e.leanX) * k; e.leanZ += (e.steer * .045 * Math.min(1, Math.abs(vf) / 50) - e.leanZ) * k; }
  e.brake = 0;
  if (!e.dead) {
    const gas = !!ip.gas;
    if (e.nitro <= .01) e.nitroLock = true; else if (e.nitroLock && !ip.nitro && e.nitro > e.nitroCap * .2) e.nitroLock = false;   // empty tank: let go and wait for a refill, holding can't cheat it
    const nit = ip.nitro && !e.nitroLock && e.nitro > 0 && grounded;   // nitro works on its own, no need to hold gas
    if (grounded) {
      let a = (gas || nit) ? st.accel * Math.max(0, 1 - vf / (st.maxV + (nit ? 12 + 8 * st.boost : 0))) : 0;
      if (nit) { a += st.accel * st.boost; e.nitro = Math.max(0, e.nitro - 16 * dt); if (!e.nitroOn) sfx.nitro(); }
      e.nitroOn = nit;
      if (ip.brake) { vf -= st.brake * dt; e.brake = 1; }
      vf += a * dt - (.00055 * vf * vf + .2) * dt;
      vl += e.steer * st.hand * 22 * Math.min(1, Math.max(0, vf) / 20) * dt;   // direct lateral push so the car can stay pointed down the road
      vl *= Math.exp(-(ip.brake ? st.grip * .5 : st.grip) * dt);
      e.vx = hx * vf + rx * vl; e.vz = hz * vf + rz * vl;
    }
    e.steer += (ip.steer - e.steer) * Math.min(1, dt * 9);
    const maxYaw = (.06 / (1 + Math.max(0, vf) / 60) + .015) * st.hand;
    const err = wrap(-e.steer * maxYaw - e.yaw), gain = Math.abs(err) > 1.0 ? 9 : 30;
    if (grounded) { e.w += (gain * err - 9 * e.w) * dt; e.w = clamp(e.w, -5, 5); if (Math.abs(e.yaw) > .5) e.yaw += err * Math.min(1, dt * 3); } else e.w *= Math.exp(-.5 * dt);
    if (Math.abs(e.steer) > .1 && grounded && vf > 10 && Math.abs(vl) > 3) { // tyre squeal / slide smoke
      e.smokeT -= dt; if (e.smokeT <= 0) { e.smokeT = .06; smoke(e.x + rx * e.hw * rnd(-1, 1), .25, e.z + hz * -e.hl, .9, .8, .7); }
    }
  } else {
    const gr = grounded ? 1 : 0; const sp = Math.hypot(e.vx, e.vz);
    if (gr && sp > .01) { const d = Math.min(sp, 7 * dt), k = (sp - d) / sp; e.vx *= k; e.vz *= k; }
    e.w *= Math.exp(-1.6 * dt);
  }
  stepBody(e, dt);
}
function stepTraffic(e, dt) {
  if (e.state === 'drive') {
    // follow whoever is ahead in this lane
    let tgt = e.cruise;
    for (const o of traffic.concat([player], rivals)) {
      if (o === e || o.state === 'wreck' && o.kind === 'traffic' && false) continue;
      if (Math.abs(o.x - e.x) > 2.2) continue;
      const ahead = e.same ? e.z - o.z : o.z - e.z; // distance ahead
      const gap = ahead - o.hl - e.hl;
      if (ahead > 0 && gap < 26) {
        const os = (o.kind === 'player' || o.kind === 'rival') ? Math.max(0, speedOf(o)) : (o.state === 'wreck' ? 0 : o.speed);
        if (e.same === (o.kind === 'player' || o.kind === 'rival' || o.same)) tgt = Math.min(tgt, os * (gap < 8 ? .7 : 1));
      }
    }
    e.speed += clamp(tgt - e.speed, -22 * dt, 6 * dt); e.brake = tgt < e.speed - .5 ? 1 : 0;
    e.vx = 0; e.vz = -e.speed; e.x += (LANES[e.lane] - e.x) * Math.min(1, dt * 3); e.z += e.vz * dt;
    e.yaw = 0; e.w = 0; e.pitch = e.roll = 0;
    for (const s of e.lights.tail) s.material.opacity = e.brake ? 1 : .6;
  } else {
    const sp = Math.hypot(e.vx, e.vz), gr = !airborne(e);
    if (gr && sp > .01) { const d = Math.min(sp, (6 + (e.dmg > 40 ? 2 : 0)) * dt), k = (sp - d) / sp; e.vx *= k; e.vz *= k; }
    e.w *= Math.exp(-(gr ? 1.8 : .15) * dt);
    if (sp > 6 && e.smokeT-- < 0) { e.smokeT = 6; smoke(e.x, .8, e.z, 1.8, 2, 1.4, true); }
    stepBody(e, dt);
    // wrecks never stay slanted across the road: once at rest they pop away
    e.wreckAge = (e.wreckAge || 0) + dt;
    if (gr && sp < 1.5) e.restT = (e.restT || 0) + dt; else e.restT = Math.max(0, (e.restT || 0) - dt * .5);
    if (e.fade > 0 || e.restT > .6 || e.wreckAge > 3.2) {
      if (!e.fade) { e.fade = 1e-3; smoke(e.x, .8, e.z, 2.2, 2.6, 1.2, true); }
      e.fade += dt * 3.5; e.wrap.scale.setScalar(Math.max(.001, 1 - e.fade)); if (e.fade >= 1) e.remove = true;
    }
  }
}
function applyTransform(e) {
  e.wrap.position.set(e.x, e.y, e.z); e.wrap.rotation.set(e.pitch, e.yaw, e.roll, 'YXZ'); e.inner.rotation.set(e.leanX, 0, e.leanZ);
}
// ---------- Spawning ----------
function spawnTraffic(zFar) {
  const ev = activeEvent;
  const lane = (Math.random() * 4) | 0;
  const same = true, def = pick(TRAFFIC), L = templates[def.id].l;
  const z = player.z - (zFar || rnd(280, 520));
  for (const o of traffic) if (o.lane === lane && Math.abs(o.z - z) < 40 + L) return false;
  const e = makeCar(def.id, pick(TRAFFIC_PAINTS), def.mass);
  e.lane = lane; e.same = same; e.x = LANES[lane]; e.z = z;
  e.cruise = [rnd(29, 40), rnd(24, 34), rnd(19, 29), rnd(14, 24)][lane] * def.spd * ((ev && ev.spdMul) || 1); e.speed = e.cruise;
  e.yaw = 0; e.vz = -e.speed;
  e.lights.tail.forEach(s => s.visible = true); e.lights.head.forEach(s => s.visible = night);
  e.pass = false; traffic.push(e); applyTransform(e); return true;
}
function clearTraffic() { for (const e of traffic) disposeCar(e); traffic.length = 0; }
function clearRivals() { for (const e of rivals) disposeCar(e); rivals.length = 0; $('tags').innerHTML = ''; $('rtrack').innerHTML = ''; }

// ---------- Rival AI ----------
const RIVAL_DEFS = [{ n: 'VIPER', c: '#ffd21a' }, { n: 'NOVA', c: '#7a3fe0' }, { n: 'BLAZE', c: '#ff7a1a' }];
const LUXURY = ['lambo', 'porsche', 'sport', 'coupe'];
const fwdSpeed = o => (o.kind === 'player' || o.kind === 'rival') ? speedOf(o) : o.state === 'wreck' ? Math.max(0, speedOf(o)) : (o.same ? o.speed : -o.speed);
function blocker(e, laneX, ahead, behind) {
  let best = null;
  for (const list of [traffic, rivals, [player]]) for (const o of list) {
    if (o === e || Math.abs(o.x - laneX) > 2.2) continue; const dz = e.z - o.z;
    if (dz > -behind && dz < ahead && (!best || dz < best.dz)) best = { o, dz, os: fwdSpeed(o) };
  }
  return best;
}
function makeRivals() {
  const ps = statsOf(CARS[carIndex(save.sel)]), mm = matchmake(), fac = mm.fac; race.mm = mm;
  const grid = [[0, -10], [1, -10], [3, -10]].sort(() => Math.random() - .5);
  RIVAL_DEFS.forEach((rd, i) => {
    const def = mm.cars[i];
    const e = makeCar(def.id, rd.c, def.mass, { kind: 'rival' });
    e.name = rd.n; e.carName = def.name; e.color = rd.c; e.lane = grid[i][0]; e.x = LANES[e.lane]; e.z = race.startZ + grid[i][1]; e.vz = 0; e.speed = 0;
    e.aiMax = Math.max(40, (def.maxV * .5 + ps.maxV * .5) * fac * rnd(.97, 1.03)); e.aiAcc = Math.max(7, (def.accel * .5 + ps.accel * .5) * fac * rnd(.95, 1.06)); e.same = true;
    e.lights.head.forEach(s => s.visible = night); applyTransform(e); rivals.push(e);
    const tg = document.createElement('div'); tg.className = 'tg'; tg.textContent = rd.n + ' · ' + def.name; tg.style.borderColor = rd.c; tg.style.color = rd.c; $('tags').appendChild(tg); e.tag = tg;
    const dot = document.createElement('u'); dot.style.background = rd.c; e.dot = dot; $('rtrack').appendChild(dot);
  });
  const me = document.createElement('u'); me.style.background = '#fff'; me.textContent = '▲'; player.dot = me; $('rtrack').appendChild(me);
}
function recoverRival(e) {
  e.state = 'drive'; e.roll = e.pitch = e.wp = e.wr = e.vy = e.w = e.yaw = 0; e.y = e.hh; e.speed = 0; e.vx = e.vz = 0; e.recoverT = 0;
  e.lane = LANES.reduce((b, x, i) => Math.abs(x - e.x) < Math.abs(LANES[b] - e.x) ? i : b, 0); addDamage(e, -e.dmg); e.lights.tail.forEach(s => s.visible = true); e.lights.head.forEach(s => s.visible = night);
}
function stepRival(e, dt) {
  if (e.state === 'wreck') {
    const sp = Math.hypot(e.vx, e.vz), gr = !airborne(e);
    if (gr && sp > .01) { const d = Math.min(sp, 6 * dt), k = (sp - d) / sp; e.vx *= k; e.vz *= k; }
    e.w *= Math.exp(-(gr ? 1.8 : .15) * dt); stepBody(e, dt);
    if (gr && sp < 4) { e.recoverT += dt; if (e.recoverT > 1.3) recoverRival(e); } else e.recoverT = 0;
    return;
  }
  const R = race, frozen = R.cd > 0;
  e.speed = Math.max(0, -e.vz);   // absorb collision impulses
  const diffP = (R.startZ - e.z) - (R.startZ - player.z);
  let tgt = e.aiMax * (1 + clamp(-diffP / 1800, -.07, .06));
  e.nitroOn = !frozen && diffP < -70 && !e.finished; if (e.nitroOn) tgt *= 1.12;
  if (e.finished) tgt = 30; if (frozen) tgt = 0;
  e.laneCd -= dt;
  const ah = blocker(e, LANES[e.lane], 55, 0);
  if (ah) {
    const gap = ah.dz - ah.o.hl - e.hl;
    if (gap < 26 + e.speed * .7 && ah.os < e.speed + 1) {
      if (e.laneCd <= 0 && !e.finished) { for (const nl of (Math.random() < .5 ? [e.lane + 1, e.lane - 1] : [e.lane - 1, e.lane + 1])) if (nl >= 0 && nl < 4 && !blocker(e, LANES[nl], 65, 22)) { e.lane = nl; e.laneCd = 1.5; break; } }
      tgt = Math.min(tgt, Math.max(0, ah.os) * (gap < 10 ? .6 : .95));
    }
  }
  e.speed += clamp(tgt - e.speed, -28 * dt, e.aiAcc * dt); e.brake = tgt < e.speed - .5 ? 1 : 0;
  e.vx = clamp((LANES[e.lane] - e.x) * 2.4, -4.5, 4.5); e.vz = -e.speed; e.x += e.vx * dt; e.z += e.vz * dt;
  e.yaw += (-e.vx * .05 - e.yaw) * Math.min(1, dt * 6); e.w = 0; e.y = e.hh; e.pitch = e.roll = 0; e.leanZ = -e.vx * .012;
  if (!e.finished && e.z <= R.finishZ) { e.finished = true; e.finishT = R.t; }
}

// ---------- Game flow ----------
function buildPlayer(def, color) {
  if (player) disposeCar(player);
  const e = makeCar(def.id, color, def.mass, { kind: 'player' });
  e.def = def; e.stats = statsOf(def); e.x = 1.85; e.z = 0; e.nitroCap = e.stats.nitroCap; e.nitro = e.nitroCap * .6; e.nitroLock = false; e.steer = 0; e.dmgHP = 100; e.vz = 0; e.nitroOn = false;
  e.lights.head.forEach(s => s.visible = false); e.lights.tail.forEach(s => s.scale.set(.7, .7, 1));
  player = e; applyTransform(e); return e;
}
function startGame() {
  clearRun(); ensureDay();
  const def = CARS[carIndex(save.sel)]; buildPlayer(def, paintOf(def));
  score = dist = combo = comboT = nearCount = crashCount = wreckCount = runCoins = coinChain = oncomingTotal = runTime = 0; shake = 0; timeScale = 1; slowT = 0; spawnT = 0; coinT = 2; deadT = 0; stopT = 0; stopped = false;
  setNight(!!(activeEvent && activeEvent.night));
  if (night) player.lights.head.forEach(s => s.visible = true);
  segs.forEach((s, i) => layoutSeg(s, -i * SEG_LEN + SEG_LEN * 1.5 + player.z));
  if (mode === 'race') {
    race = { on: true, len: 4000, startZ: 0, finishZ: -4000, t: 0, cd: 3, go: false, finished: false, place: 0, pt: 0, finT: 0, half: false };
    player.x = LANES[2]; player.vz = 0; makeRivals(); $('racebox').classList.add('on'); showCd('3'); sfx.beep();
  } else { race = null; player.vz = -26; for (let i = 0; i < 14; i++) spawnTraffic(rnd(60, 480)); }
  $('evBanner').textContent = activeEvent ? activeEvent.icon + ' ' + activeEvent.name.toUpperCase() : ''; $('evBanner').classList.toggle('on', !!activeEvent);
  camYaw = 0; camX = player.x; setState('play'); popup("HOLD GAS · DON'T STOP or you're out!", 'red');
}
function clearRun() {
  clearTraffic(); clearRivals(); clearCoins(); race = null; gate.visible = false; beam.visible = false;
  ptrs.clear(); refreshPads(); $('racebox').classList.remove('on'); $('pop').innerHTML = ''; $('cd').classList.remove('on'); $('fx').style.opacity = 0;
}
function setState(s) {
  state = s;
  $('menu').classList.toggle('on', s === 'menu'); $('hud').classList.toggle('on', s === 'play' || s === 'paused' || s === 'over');
  $('controls').classList.toggle('on', s === 'play' || s === 'paused'); $('pause').classList.toggle('on', s === 'paused'); $('over').classList.toggle('on', s === 'over');
  $('loading').classList.toggle('on', s === 'loading'); $('tags').style.display = (s === 'play' && race) ? 'block' : 'none';
}
function pauseGame() { if (state !== 'play') return; ptrs.clear(); refreshPads(); setState('paused'); }
function resumeGame() { if (state === 'paused') setState('play'); }
function toMenu() { clearRun(); setNight(false); setState('menu'); openScreen('home'); }
function showCd(t) { const el = $('cd'); el.textContent = t; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(showCd.t); showCd.t = setTimeout(() => el.classList.remove('on'), 950); }
function popup(text, cls = '') {
  const d = document.createElement('div'); d.className = 'pp ' + cls; d.textContent = text; d.style.top = (popAcc++ % 3 * 38) + 'px'; $('pop').appendChild(d); setTimeout(() => d.remove(), 1150);
}
const fmtT = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
function racePlace() {
  if (!race) return 1; if (race.finished) return race.place;
  const pp = race.startZ - player.z; let n = 1; for (const r of rivals) if (r.finished || (race.startZ - r.z) > pp) n++; return n;
}

function stepGame(dt) {
  const p = player;
  if (race && race.cd > 0) {
    const prev = Math.ceil(race.cd); race.cd -= dt; const cur = Math.ceil(race.cd);
    if (race.cd <= 0) { showCd('GO!'); sfx.go(); race.go = true; spawnT = .5; } else if (cur !== prev) { showCd(String(cur)); sfx.beep(); }
    stepParticles(dt); return;
  }
  runTime += dt; if (race && !race.finished) race.t += dt;
  const finishedNow = race && race.finished;
  if (state === 'play' || state === 'over') stepPlayer(p, dt, (state === 'play' && !finishedNow) ? readInput() : { steer: 0, brake: finishedNow ? 1 : 0, nitro: 0, gas: 0 });
  if (p.dead) { deadT += dt; if (deadT > 2.3 && state === 'play') endGame(); }
  for (const e of traffic) stepTraffic(e, dt);
  for (const e of rivals) stepRival(e, dt);
  // collisions
  const all = [p, ...rivals, ...traffic], dyn = a => a.kind !== 'traffic' || a.state === 'wreck';
  for (let i = 0; i < all.length; i++) { const a = all[i], ad = dyn(a); for (let j = i + 1; j < all.length; j++) { const b = all[j]; if (!ad && !dyn(b)) continue; collide(a, b); } }
  const v = Math.max(0, speedOf(p));
  if (race && !race.finished && !p.dead) {
    if (p.z <= race.finishZ) { race.finished = true; race.pt = race.t; race.place = 1 + rivals.filter(r => r.finished).length; popup(race.place === 1 ? '🏆 1ST PLACE!' : `FINISH! P${race.place}`, 'gold'); sfx.fanfare(); }
    else if (!race.half && race.startZ - p.z > race.len / 2) { race.half = true; popup('HALFWAY'); }
  }
  if (race && race.finished) { race.finT += dt; if (race.finT > 2.4 && state === 'play') endGame(); }
  if (state === 'play' && !p.dead && !(race && race.finished)) {
    // stop completely and you're out
    if (runTime > 4 && v < 2.5) { stopT += dt; if (stopT > 3) { stopped = true; endGame(); return; } } else stopT = Math.max(0, stopT - dt * 2);
    dist += v * dt;
    const mult = (1 + Math.min(4, combo) * .25) * scoreMult();
    score += v * dt * .55 * mult;
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (coinChainT > 0) { coinChainT -= dt; if (coinChainT <= 0) coinChain = 0; }
    if (!p.nitroOn) p.nitro = Math.min(p.nitroCap, p.nitro + (p.nitroLock ? .8 : 1.5) * dt);
    for (const e of traffic) {
      if (!e.pass && e.z - p.z > 0 && e.state === 'drive') {
        e.pass = true; const clear = Math.abs(e.x - p.x) - e.hw - p.hw;
        if (clear < 1.35) {
          combo++; comboT = 4; nearCount++; track('near', 1); track('combo', combo);
          const bonus = Math.round((60 + v * 2.2) * (1 + Math.min(5, combo) * .3) * scoreMult());
          score += bonus; p.nitro = Math.min(p.nitroCap, p.nitro + 7); popup(`NEAR MISS +${bonus}`); sfx.near();
        }
      }
    }
    // coins
    coinT -= dt; if (coinT <= 0) { spawnCoinLine(); coinT = rnd(1.4, 2.8); }
    for (const c of coinData) { if (!c.alive) continue; if (Math.abs(c.z - p.z) < 2.2 && Math.abs(c.x - p.x) < 1.7) collectCoin(c); else if (c.z > p.z + 30 || c.z < p.z - 700) c.alive = false; }
  } else for (const c of coinData) if (c.alive && c.z > p.z + 30) c.alive = false;
  for (let i = traffic.length - 1; i >= 0; i--) { const e = traffic[i], rel = e.z - p.z; if (e.remove || rel > 110 || rel < -720 || Math.abs(e.x) > 40) { disposeCar(e); traffic.splice(i, 1); } }
  if (state === 'play' && (!race || race.go)) {
    spawnT -= dt; const dens = (1 + Math.min(1.6, dist / 6000)) * (activeEvent && activeEvent.dens || 1), cap = activeEvent && activeEvent.cap || 26;
    if (spawnT <= 0 && traffic.length < cap) { spawnTraffic(); spawnT = rnd(.25, .8) / dens; }
  }
  for (const s of segs) if (s.z > p.z + SEG_LEN * 1.6) { let minZ = Infinity; for (const o of segs) minZ = Math.min(minZ, o.z); layoutSeg(s, minZ - SEG_LEN); }
  if (p.z < -3000) shiftWorld(3000);
  stepParticles(dt);
  if ((p.dmgHP < 45 && !p.dead) || (p.dead && deadT < 6)) { p.smokeT -= dt; if (p.smokeT <= 0) { p.smokeT = p.dead ? .06 : .09; const hx = -Math.sin(p.yaw), hz = -Math.cos(p.yaw); smoke(p.x + hx * p.hl * .8, p.y + .3, p.z + hz * p.hl * .8, 1.3 + (1 - p.dmgHP / 100), 2.4, 1.1, true); } }
}
function shiftWorld(dz) {
  player.z += dz; for (const e of traffic) e.z += dz; for (const e of rivals) e.z += dz; for (const c of coinData) c.z += dz;
  for (const s of segs) { s.z += dz; s.g.position.z += dz; } shiftParticles(dz); camera.position.z += dz;
  if (race) { race.startZ += dz; race.finishZ += dz; }
}

function countUp(el, target, prefix = '') {
  const t0 = performance.now(), dur = 1200; (function f() { const k = Math.min(1, (performance.now() - t0) / dur); el.textContent = prefix + Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(f); })();
}
function endGame() {
  if (state !== 'play') return;
  const s = Math.floor(score), isRace = !!race; let total = runCoins; const lines = [['Coins collected', '🪙 ' + runCoins]];
  const scoreBonus = Math.floor(s / 90 * coinMult()); total += scoreBonus; lines.push(['Score bonus', '🪙 ' + scoreBonus]);
  let title = stopped ? 'YOU STOPPED!' : 'WRECKED', tcol = 'var(--bad)', board = '';
  if (isRace) {
    const finished = race.finished, place = finished ? race.place : rivals.length + 1;
    const entries = rivals.map(r => ({ n: r.name, t: r.finished ? r.finishT : race.t + Math.max(0, r.z - race.finishZ) / Math.max(r.aiMax * .85, speedOf(r)) + 1, me: false }));
    entries.push({ n: 'YOU', t: finished ? race.pt : 1e9, me: true });
    entries.sort((a, b) => a.t - b.t);
    board = entries.map((e, i) => `<div class="${e.me ? 'me' : ''}"><span>${i + 1}</span><span>${e.n}</span><span>${e.t >= 1e8 ? 'DNF' : fmtT(e.t)}</span></div>`).join('');
    const reward = finished ? Math.round([800, 500, 300, 150][place - 1] * Math.min(2.6, 1 + .12 * ((race.mm ? race.mm.lvl : 1) - 1)) * coinMult()) : 40;
    total += reward; lines.push([finished ? `Race reward (P${place})` : 'Race reward (DNF)', '🪙 ' + reward]);
    if (finished) { title = place === 1 ? '🏆 VICTORY!' : 'P' + place + ' FINISH'; tcol = place === 1 ? 'var(--acc)' : '#fff'; if (place === 1) { track('win', 1); save.stats.wins++; } }
    track('race', 1); save.stats.races++; const mmMsg = mmReport(place, finished); lines.push(['Matchmaking', mmMsg]);
    if (finished && (!save.bestRace || race.pt < save.bestRace)) save.bestRace = race.pt;
  }
  if (activeEvent && coinMult() > 1) lines.push(['Event multiplier', '×' + coinMult()]);
  save.coins += total - runCoins; save.dist += dist; if (s > save.best) { save.best = s; } track('dist', Math.floor(dist)); persist();
  $('oTitle').textContent = title; $('oTitle').style.color = tcol;
  $('oScore').textContent = s.toLocaleString(); $('oBest').textContent = s >= save.best && s > 0 ? '🏆 New best score!' : 'Best ' + save.best.toLocaleString();
  $('oInfo').textContent = isRace ? `Race time ${race.finished ? fmtT(race.pt) : 'DNF'}${save.bestRace ? ' · best ' + fmtT(save.bestRace) : ''}` : `${(dist / 1000).toFixed(2)} km · ${nearCount} near misses · ${wreckCount} cars wrecked`;
  $('oBoard').innerHTML = board; $('oLines').innerHTML = lines.map(l => `<div><span>${l[0]}</span><b>${l[1]}</b></div>`).join('');
  setState('over'); $('hud').classList.add('on'); updateCoinUI(); countUp($('oCoins'), total, '🪙 +');
  if (isRace && race.finished && race.place === 1) sfx.fanfare();
}

// ---------- Cockpit view (inside the car: turning wheel, blocky hands) ----------
let camMode = save.cam ? 1 : 0;
const cockpit = new THREE.Group(); cockpit.visible = false; camera.add(cockpit);
const CK = { dark: new THREE.MeshLambertMaterial({ color: 0x17191f, emissive: 0x080808 }), skin: new THREE.MeshLambertMaterial({ color: 0xe6a96b, emissive: 0x1a1208 }), sleeve: new THREE.MeshLambertMaterial({ color: 0x2f5fc4, emissive: 0x0a1020 }), hood: new THREE.MeshLambertMaterial({ color: 0xaa2222 }) };
const ckBox = (w, h, d, m, x, y, z, par = cockpit) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); par.add(o); return o; };
CK.dark.depthTest = CK.skin.depthTest = CK.sleeve.depthTest = false;
const wheelG = new THREE.Group(); wheelG.position.set(0, -.27, -.66); wheelG.scale.setScalar(.82); wheelG.rotation.x = -.62; cockpit.add(wheelG);
const spin = new THREE.Group(); wheelG.add(spin);
{ const rim = new THREE.Mesh(new THREE.TorusGeometry(.19, .026, 8, 20), CK.dark); spin.add(rim);
  ckBox(.36, .03, .03, CK.dark, 0, 0, 0, spin); ckBox(.03, .17, .03, CK.dark, 0, -.09, 0, spin); ckBox(.08, .08, .05, CK.dark, 0, 0, 0, spin);
  ckBox(.09, .03, .03, CK.sleeve, 0, .19, .0, spin); }   // blue top marker so you can see the wheel turn
const hands = [-1, 1].map(sx => { const g = new THREE.Group(); ckBox(.075, .07, .1, CK.skin, 0, 0, 0, g); ckBox(.095, .04, .035, CK.skin, 0, 0, -.045, g); spin.add(g); g.position.set(sx * .19, 0, 0); return g; });
const arms = [-1, 1].map(() => ckBox(.085, .085, 1, CK.sleeve, 0, 0, 0));
const handArm = [-1, 1].map(() => ckBox(.075, .075, .12, CK.skin, 0, 0, 0));
const FAKE = new THREE.Group(); cockpit.add(FAKE);   // generic dash, pillars and a hood in your paint colour; the outside model is unchanged and only hidden while you're inside
ckBox(1.5, .16, .36, CK.dark, 0, -.44, -.5, FAKE); ckBox(1.7, .05, .9, CK.dark, 0, .44, -.3, FAKE); ckBox(.07, .8, .07, CK.dark, -.66, .08, -.5, FAKE).rotation.z = .3; ckBox(.07, .8, .07, CK.dark, .66, .08, -.5, FAKE).rotation.z = -.3;
const hoodMesh = ckBox(1.3, .05, 1.5, CK.hood, 0, -.36, -1.45, FAKE);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
function updateCockpitRig(p, dt) {
  if (!updateCockpitRig.set) { updateCockpitRig.set = 1; cockpit.traverse(o => { if (o.isMesh) o.renderOrder = 999; }); }
  const target = -p.steer * 1.5; spin.rotation.z += (target - spin.rotation.z) * Math.min(1, dt * 14);
  spin.updateMatrix(); wheelG.updateMatrix();
  [-1, 1].forEach((sx, i) => {
    _a.set(sx * .19, 0, 0).applyMatrix4(spin.matrix).applyMatrix4(wheelG.matrix);   // hand position in rig space
    _b.set(sx * .38, -.74, .25);                                                     // shoulder
    const len = _a.distanceTo(_b), dir = _a.clone().sub(_b).normalize();
    arms[i].position.copy(_b).addScaledVector(dir, len * .42); arms[i].scale.z = len * .84; arms[i].quaternion.setFromUnitVectors(_z, dir);
    handArm[i].visible = false;
  });
}
// Inside view uses the real car model: its roof and pillars behind the windscreen are sliced away so you look out over your own hood.
const clipA = new THREE.Plane(), clipB = new THREE.Plane(), clipPair = [clipA, clipB]; let clipOn = false;
function setClip(p, on) {
  if (!p.allMats) return;
  if (on) { clipA.set(new THREE.Vector3(0, -1, 0), p.hh * .3).applyMatrix4(p.wrap.matrixWorld); clipB.set(new THREE.Vector3(0, 0, -1), -p.hl * .5).applyMatrix4(p.wrap.matrixWorld); }
  if (on === clipOn && p === setClip.last) return;
  if (!on && clipOn) { p.lights.tail.forEach(l => l.visible = true); p.lights.head.forEach(l => l.visible = night); }
  clipOn = on; setClip.last = p;
  for (const m of p.allMats) { m.clippingPlanes = on ? clipPair : null; m.clipIntersection = true; m.needsUpdate = true; }
}
function setCamMode(m) { camMode = m; document.body.classList.toggle('inside', !!m); save.cam = m; persist(); const b = $('camBtn'); if (b) b.classList.toggle('on', !!m); }

// ---------- Camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt, menuOrbit) {
  const p = player;
  if (menuOrbit) {
    const a = performance.now() / 4200, r = 6.2;
    camera.fov = 42; camera.updateProjectionMatrix();
    setClip(p, false); cockpit.visible = false; p.wrap.visible = true; camera.near = .2; camera.updateProjectionMatrix();
    camera.position.set(p.x + Math.sin(a) * r - menuSlide * .3, 1.9 + Math.sin(a * .7) * .3, p.z + Math.cos(a) * r); camera.lookAt(p.x - menuSlide * .5, .6, p.z); return;
  }
  const inside = camMode === 1 && !p.dead && state !== 'over';
  if (inside) {
    p.wrap.visible = true; cockpit.visible = true; FAKE.visible = false; for (const l of p.lights.tail.concat(p.lights.head, p.flames)) l.visible = false; if (camera.near > .1) { camera.near = .06; camera.updateProjectionMatrix(); }
    applyTransform(p); p.wrap.updateMatrixWorld(true); setClip(p, true);
    CK.hood.color.copy(p.paints[0] ? p.paints[0].color : CK.hood.color);
    _a.set(-p.hw * .3, p.hh * .62, p.hl * .02); p.wrap.localToWorld(camera.position.copy(_a));
    _b.set(-p.hw * .3, p.hh * .55, -30); p.wrap.localToWorld(_b);
    if (shake > 0) { camera.position.x += rnd(-1, 1) * shake * .1; camera.position.y += rnd(-1, 1) * shake * .08; }
    camera.lookAt(_b); if (shake > 0) camera.rotation.z += rnd(-1, 1) * shake * .02;
    const v2 = Math.max(0, speedOf(p)); const fovI = 74 + Math.min(1, v2 / 90) * 10 + (p.nitroOn ? 8 : 0);
    camera.fov += (fovI - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); updateCockpitRig(p, dt); return;
  }
  setClip(p, false); cockpit.visible = false; p.wrap.visible = true; if (camera.near < .1) { camera.near = .2; camera.updateProjectionMatrix(); }
  const v = Math.max(0, speedOf(p)), nit = p.nitroOn ? 1 : 0;
  camYaw = 0;   // camera always straight down the road so the car reads as facing forward
  const cdIntro = race && race.cd > 0 ? race.cd / 3 : 0;
  const back = 6.6 + v * .04 + nit * 1.2 + cdIntro * 2.5, up = 2.35 + v * .01 + cdIntro * .8;
  camX += (p.x - camX) * Math.min(1, dt * 26);   // stay right behind the car so we never see its side
  const tx = camX + Math.sin(camYaw) * back, tz = p.z + Math.cos(camYaw) * back;
  camPos.set(tx, up + Math.max(0, p.y - p.hh) * .6, tz); camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rnd(-1, 1) * shake * .25; camera.position.y += rnd(-1, 1) * shake * .2; camera.position.z += rnd(-1, 1) * shake * .12; }
  camLook.set(camX, 1.2, p.z - Math.cos(camYaw) * 14); camera.lookAt(camLook);
  if (shake > 0) camera.rotation.z += rnd(-1, 1) * shake * .015;
  const fovT = 60 + Math.min(1, v / 90) * 16 + nit * 8 + (p.dead ? -6 : 0);
  camera.fov += (fovT - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix();
}

// ---------- HUD ----------
let hudT = 0; const _v = new THREE.Vector3();
function updateHUD(dt) {
  const p = player, v = Math.max(0, speedOf(p));
  $('fx').style.opacity = String(clamp((v - 48) / 50, 0, .55) + (p.nitroOn ? .25 : 0));
  if (race) updateRaceHud();
  hudT -= dt; if (hudT > 0) return; hudT = .06;
  $('score').textContent = Math.floor(score).toLocaleString();
  $('sub').textContent = `${Math.floor(dist).toLocaleString()} m · best ${Math.max(save.best, Math.floor(score)).toLocaleString()}`;
  $('rc').textContent = runCoins.toLocaleString();
  $('spd').textContent = Math.round(v * 3.6); track('speed', Math.round(v * 3.6));
  const sw = $('stopWarn'); if (stopT > .8 && state === 'play') { sw.textContent = `KEEP MOVING!  ${Math.max(1, Math.ceil(3 - stopT))}`; sw.classList.add('on'); } else sw.classList.remove('on');
  $('hp').firstElementChild.style.width = Math.round(p.dmgHP) + '%'; $('nit').firstElementChild.style.width = Math.round(p.nitro / p.nitroCap * 100) + '%';
  const m = $('mult'), parts = []; if (combo >= 2) parts.push('COMBO ×' + (1 + Math.min(4, combo) * .25).toFixed(2).replace(/0$/, ''));
  m.textContent = parts.join(' · '); m.classList.toggle('on', parts.length > 0);
}
function updateRaceHud() {
  const pl = racePlace(); $('racepos').innerHTML = `${pl}<small>/${rivals.length + 1}</small>`; $('rtime').textContent = fmtT(race.t) + (race.cd > 0 ? '' : '');
  const f = e => clamp((race.startZ - e.z) / race.len, 0, 1) * 100 + '%';
  for (const r of rivals) r.dot.style.left = f(r); player.dot.style.left = f(player);
  for (const r of rivals) {
    _v.set(r.x, r.y + r.hh + .9, r.z).project(camera); const ahead = r.z < player.z && player.z - r.z < 230, on = ahead && _v.z < 1 && Math.abs(_v.x) < 1.05 && state === 'play';
    r.tag.style.display = on ? 'block' : 'none'; if (on) { r.tag.style.left = (_v.x * .5 + .5) * innerWidth + 'px'; r.tag.style.top = (-_v.y * .5 + .5) * innerHeight + 'px'; }
  }
}

// ---------- Menu / garage / events ----------
function toast(text, cls = 'gold') {
  let box = $('toast'); if (!box) { box = document.createElement('div'); box.id = 'toast'; box.style.cssText = 'position:fixed;left:0;right:0;top:38%;pointer-events:none;z-index:6;text-align:center'; document.body.appendChild(box); }
  const d = document.createElement('div'); d.className = 'pp ' + cls; d.textContent = text; d.style.fontSize = '30px'; box.appendChild(d); setTimeout(() => d.remove(), 1150);
}
function updateCoinUI(bump) { $('coinTxt').textContent = save.coins.toLocaleString(); if (bump) { const c = $('coinChip'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } }
function previewCar(idx, dir = 0) {
  gIdx = idx; const def = CARS[idx], owned = !!save.owned[def.id];
  buildPlayer(def, paintOf(def)); player.x = 1.85; player.z = 0; player.vx = player.vz = 0; menuSlide = dir * 8;
  player.lights.tail.forEach(s => s.visible = true);
  if (!owned) for (const m of player.paints) m.color.set('#3a3d44');
}
function openScreen(n) {
  menuScreen = n; for (const id of ['Home', 'Garage', 'Events']) $('scr' + id).classList.toggle('on', id.toLowerCase() === n);
  if (n === 'home') { previewCar(carIndex(save.sel), 1); refreshHome(); }
  if (n === 'garage') { previewCar(carIndex(save.sel)); refreshGarage(); }
  if (n === 'events') renderEvents();
  updateCoinUI();
}
function refreshHome() {
  ensureDay();
  document.querySelectorAll('.mode').forEach(b => b.classList.toggle('sel', b.dataset.mode === mode));
  { const mm = matchmake(); $('mmInfo').innerHTML = `LEVEL <b>${mm.lvl}</b> · rivals: ${[...new Set(mm.cars.map(c => c.name))].join(', ')}`; }
  $('raceOpts').style.visibility = mode === 'race' ? 'visible' : 'hidden';
  const ec = $('evChip'); ec.classList.toggle('on', !!activeEvent); ec.textContent = activeEvent ? `${activeEvent.icon} ${activeEvent.name} ✕` : '';
  const def = CARS[carIndex(save.sel)], u = upOf(def); $('carTag').textContent = `${def.name}  ·  upgrades ${u.spd + u.acc + u.arm + u.hnd}/20`;
  $('evDot').classList.toggle('on', claimable() > 0); $('giftDot').classList.toggle('on', !giftInfo().claimed);
}
function refreshGarage() {
  const def = CARS[gIdx], owned = !!save.owned[def.id], st = statsOf(def), u = upOf(def);
  $('gName').textContent = def.name; $('gSub').textContent = def.sub + (owned ? '' : '  ·  🔒 locked');
  $('bSpd').style.width = st.maxV / 105 * 100 + '%'; $('bAcc').style.width = st.accel / 21 * 100 + '%'; $('bHnd').style.width = Math.min(100, st.hand / 1.7 * 100) + '%'; $('bArm').style.width = (100 - st.armor * 100) / 40 * 100 + '%';
  $('bBrk').style.width = st.brake / 56 * 100 + '%'; $('bNit').style.width = st.nitroCap / 130 * 100 + '%'; $('bTgh').style.width = clamp((1.3 - st.armor) / .65, 0, 1) * 100 + '%'; $('bWgt').style.width = def.mass / 2400 * 100 + '%'; $('gTrait').textContent = '★ ' + def.trait;
  for (const [k, id, key] of [['spd', 'upSpd', 'bSpdW'], ['acc', 'upAcc', 'bAccW'], ['arm', 'upArm', 'bArmW'], ['hnd', 'upHnd', 'bHndW']]) {
    const b = $(id), lv = u[k]; b.className = 'ubtn' + (lv >= 5 ? ' max' : ''); b.disabled = !owned;
    b.textContent = lv >= 5 ? 'MAX' : `LV${lv} · 🪙 ${upCost(def, lv).toLocaleString()}`; $(key).classList.toggle('up', lv > 0);
  }
  const a = $('gAction');
  if (!owned) { a.className = ''; a.textContent = `BUY  🪙 ${def.price.toLocaleString()}`; }
  else if (save.sel === def.id) { a.className = 'sel'; a.textContent = '✓ SELECTED'; } else { a.className = 'owned'; a.textContent = 'SELECT'; }
  $('lockTag').classList.toggle('on', !owned); $('swatches').style.display = owned ? 'flex' : 'none';
  [...$('swatches').children].forEach((el, i) => el.classList.toggle('sel', PAINTS[i] === paintOf(def)));
  $('dots').innerHTML = CARS.map((c, i) => `<i class="${i === gIdx ? 'on' : ''}"></i>`).join('');
}
function renderEvents() {
  ensureDay();
  $('missions').innerHTML = save.missions.map((m, i) => { const d = missionDef(m), ready = m.p >= m.g && !m.claimed;
    return `<div class="mis"><b>${d.t(m.g)}</b><button class="claim ${m.claimed ? 'done' : ready ? 'ready' : ''}" data-m="${i}">${m.claimed ? '✓ CLAIMED' : ready ? 'CLAIM 🪙' + m.r : '🪙 ' + m.r}</button><div class="bar"><i style="width:${Math.min(100, m.p / m.g * 100)}%"></i></div></div>`; }).join('')
    + `<div style="opacity:.6;font-size:13px;margin-top:8px">New missions every day · Total distance ${(save.dist / 1000).toFixed(1)} km · Race wins ${save.stats.wins}</div>`;
  const f = featured();
  $('events').innerHTML = EVENTS.map(e => `<div class="evc ${e === f ? 'hot' : ''} ${activeEvent === e ? 'act' : ''}"><i>${e.icon}</i><div><b>${e.name}${e === f ? '<span class="tag">TODAY ×1.5 🪙</span>' : ''}</b><span>${e.desc}</span></div><button data-e="${e.id}">${activeEvent === e ? 'ACTIVE ✓' : 'SELECT'}</button></div>`).join('')
    + `<div style="opacity:.6;font-size:13px">Pick an event, then press PLAY on the main menu. Works in Endless and AI Race.</div>`;
  $('missions').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const m = save.missions[+b.dataset.m]; if (m.p >= m.g && !m.claimed) { m.claimed = true; save.coins += m.r; persist(); sfx.buy(); updateCoinUI(true); toast('+' + m.r + ' 🪙'); renderEvents(); } });
  $('events').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const e = EVENTS.find(x => x.id === b.dataset.e); activeEvent = activeEvent === e ? null : e; sfx.ui(); renderEvents(); });
}
function openGift() {
  const g = giftInfo(); $('giftTxt').textContent = g.claimed ? 'Come back tomorrow for the next reward!' : `Day ${g.next} reward: 🪙 ${GIFT[g.day]}`;
  $('giftDays').innerHTML = GIFT.map((c, i) => `<div class="${i === g.day && !g.claimed ? 'on' : i < g.day || (g.claimed && i <= g.day) ? 'past' : ''}">Day ${i + 1}<b>🪙${c}</b></div>`).join('');
  $('giftClaim').disabled = g.claimed; $('giftModal').classList.add('on');
}
$('giftClaim').onclick = () => { const g = giftInfo(); if (g.claimed) return; save.streak = g.next; save.lastGift = dayKey(); save.coins += GIFT[g.day]; persist(); sfx.buy(); updateCoinUI(true); toast('+' + GIFT[g.day] + ' 🪙'); $('giftModal').classList.remove('on'); refreshHome(); };
$('giftClose').onclick = () => $('giftModal').classList.remove('on'); $('gift').onclick = openGift;
function buildSwatches() {
  const box = $('swatches'); box.innerHTML = '';
  PAINTS.forEach((c, i) => { const b = document.createElement('button'); b.className = 'sw'; b.style.background = c; b.setAttribute('aria-label', 'Colour ' + (i + 1));
    b.onclick = () => { const def = CARS[gIdx]; if (!save.owned[def.id]) return; save.paint[def.id] = c; persist(); sfx.ui(); const s = menuSlide; previewCar(gIdx); menuSlide = s; refreshGarage(); }; box.appendChild(b); });
}
const go = d => { sfx.ui(); previewCar((gIdx + d + CARS.length) % CARS.length, d); refreshGarage(); };
$('prev').onclick = () => go(-1); $('next').onclick = () => go(1);
$('gAction').onclick = () => {
  const def = CARS[gIdx];
  if (!save.owned[def.id]) {
    if (save.coins >= def.price) { save.coins -= def.price; save.owned[def.id] = 1; save.sel = def.id; persist(); sfx.buy(); updateCoinUI(true); toast('NEW CAR! ' + def.name, 'gold'); sparks(player.x, 1, player.z, 60, 14); previewCar(gIdx); refreshGarage(); }
    else { sfx.fail(); toast('Not enough coins', 'red'); const c = $('coinChip'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  } else if (save.sel !== def.id) { save.sel = def.id; persist(); sfx.ui(); refreshGarage(); }
};
function upgrade(key) {
  const def = CARS[gIdx], u = upOf(def); if (!save.owned[def.id] || u[key] >= 5) return; const cost = upCost(def, u[key]);
  if (save.coins < cost) { sfx.fail(); toast('Not enough coins', 'red'); return; }
  save.coins -= cost; u[key]++; persist(); sfx.buy(); updateCoinUI(true); toast('UPGRADED!'); player.stats = statsOf(def); refreshGarage();
}
$('upSpd').onclick = () => upgrade('spd'); $('upAcc').onclick = () => upgrade('acc'); $('upArm').onclick = () => upgrade('arm'); $('upHnd').onclick = () => upgrade('hnd');
$('goGarage').onclick = () => { sfx.ui(); openScreen('garage'); }; $('goEvents').onclick = () => { sfx.ui(); openScreen('events'); };
$('gBack').onclick = () => { sfx.ui(); openScreen('home'); }; $('eBack').onclick = () => { sfx.ui(); openScreen('home'); };
document.querySelectorAll('.mode').forEach(b => b.onclick = () => { mode = b.dataset.mode; sfx.ui(); refreshHome(); });
$('evChip').onclick = () => { activeEvent = null; refreshHome(); };
$('play').onclick = () => { unlockAudio(); startGame(); };
$('pauseBtn').onclick = pauseGame; $('camBtn').onclick = () => { setCamMode(camMode ? 0 : 1); sfx.ui(); popup(camMode ? 'INSIDE VIEW' : 'CHASE VIEW'); };
addEventListener('keydown', e => { if (e.code === 'KeyC' && state === 'play') setCamMode(camMode ? 0 : 1); }); $('resume').onclick = resumeGame; $('quit').onclick = () => { if (state === 'paused') { save.dist += dist; track('dist', Math.floor(dist)); persist(); } toMenu(); };
addEventListener('pagehide', persist); document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
$('retry').onclick = () => startGame(); $('toHome').onclick = toMenu;
let logoTaps = 0, logoT = 0;
$('logo').onclick = () => { if (state !== 'menu') return; const n = performance.now(); logoTaps = n - logoT < 600 ? logoTaps + 1 : 1; logoT = n; if (logoTaps >= 7) { logoTaps = 0; save.coins += 25000; persist(); updateCoinUI(true); sfx.buy(); toast('+25,000 🪙 (dev bonus)'); if (menuScreen === 'garage') refreshGarage(); } };
function setMute(m) { muted = m; save.muted = m; try { localStorage.setItem('hr_muted', m ? '1' : '0'); } catch (e) {} $('sndBtn').textContent = m ? '🔇' : '🔊'; $('pSound').textContent = 'Sound: ' + (m ? 'Off' : 'On'); }
$('sndBtn').onclick = () => { unlockAudio(); setMute(!muted); }; $('pSound').onclick = () => setMute(!muted);
setMute(muted);

// ---------- Resize / main loop ----------
const rotateEl = $('rotate');
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const portrait = h > w * 1.05; rotateEl.style.display = portrait ? 'flex' : 'none'; if (portrait && state === 'play') pauseGame();
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150));
let last = 0, acc = 0, fAcc = 0, fN = 0, adaptCool = 3, clock = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts; let d = (ts - last) / 1000; last = ts; if (d > .1) d = .1; clock += d;
  fAcc += d; fN++; adaptCool -= d;
  if (fN >= 45) { const avg = fAcc / fN; fAcc = fN = 0; if (adaptCool <= 0) { if (avg > .024 && pr > .85) { pr = Math.max(.85, pr - .2); resize(); adaptCool = 2.5; } else if (avg < .0145 && pr < maxPR) { pr = Math.min(maxPR, pr + .15); resize(); adaptCool = 6; } } }
  if (!player) { renderer.render(scene, camera); return; }
  if (state === 'play' || state === 'over') {
    if (slowT > 0) { slowT -= d; if (slowT <= 0) timeScale = 1; } else timeScale += (1 - timeScale) * Math.min(1, d * 6);
    const sdt = d * timeScale; acc += sdt;
    let n = 0; while (acc >= 1 / 120 && n++ < 8) { stepGame(1 / 120); acc -= 1 / 120; }
    shake = Math.max(0, shake - d * 1.6);
    updateCamera(sdt, false); updateHUD(d); updateEngine(Math.max(0, speedOf(player)), player.nitroOn);
  } else if (state === 'menu') {
    menuSlide *= Math.exp(-d * 6); player.x = 1.85 + menuSlide; player.yaw = menuSlide * .12; updateCamera(d, true); stepParticles(d); updateEngine(0, false);
  } else if (state === 'paused') { updateCamera(0, false); updateEngine(0, false); }
  // visuals
  applyTransform(player);
  const lamp = state === 'menu' ? .6 : player.brake ? 1 : .55; player.lights.tail.forEach(s => s.material.opacity = lamp);
  for (const e of traffic) applyTransform(e);
  for (const e of rivals) { applyTransform(e); e.lights.tail.forEach(s => s.material.opacity = e.brake ? 1 : .6); }
  for (const e of [player, ...rivals]) for (const f of e.flames) { const on = !!(e.nitroOn && e.state === 'drive' && state !== 'menu'); f.visible = on && !(e === player && cockpit.visible); if (on) { const k = 1 + Math.random() * .5; f.scale.set(.9 * k, 2 * k, 1); } }
  if (night && state !== 'menu') { beam.visible = true; const hx = -Math.sin(player.yaw), hz = -Math.cos(player.yaw); beam.position.set(player.x + hx * (player.hl + 17), .06, player.z + hz * (player.hl + 17)); beam.rotation.y = player.yaw; } else beam.visible = false;
  if (race) { gate.position.z = race.finishZ; const dz = player.z - race.finishZ; gate.visible = dz > -80 && dz < 520; }
  updateCoins(clock, d);
  renderer.render(scene, camera);
}

// ---------- Boot ----------
(async function boot() {
  resize();
  const ids = [...new Set([...CARS.map(c => c.id), ...TRAFFIC.map(c => c.id)])]; let done = 0;
  try {
    await Promise.all(ids.map(id => loadModel(id).then(() => { done++; $('ldfill').style.width = (done / ids.length * 100) + '%'; $('ldtxt').textContent = `Loading cars… ${done}/${ids.length}`; })));
  } catch (e) { $('ldtxt').textContent = 'Could not load car models.'; console.error(e); return; }
  setCamMode(camMode); ensureDay(); buildSwatches(); setState('menu'); openScreen('home'); requestAnimationFrame(frame);
})();

// debug / test hook
let autoOn = false;
function autoInput() {
  const p = player, cand = [0, 1, 2, 3].filter(l => Math.abs(LANES[l] - p.x) < 4.2);
  const ttc = lx => { let best = 99; for (const o of [...traffic, ...rivals]) { if (Math.abs(o.x - lx) > 2.2) continue; const dz = p.z - o.z; if (dz > 0 && dz < 90) { const cl = speedOf(p) - fwdSpeed(o); best = Math.min(best, cl > 0 ? dz / cl : 99); } } return best; };
  let bl = cand[0], bt = -1; for (const l of cand) { const t = ttc(LANES[l]) + (Math.abs(p.x - LANES[l]) < 1 ? .6 : 0); if (t > bt) { bt = t; bl = l; } }
  const dx = LANES[bl] - p.x; return { steer: Math.abs(dx) < .35 ? 0 : Math.sign(dx), brake: ttc(p.x) < 1.1 && bt < 1.4 ? 1 : 0, nitro: 0, gas: 1 };
}
window.__hr = { get templates() { return templates; }, auto(v) { autoOn = v; }, sim(sec) { const out = { nan: false, maxV: 0 }; for (let i = 0; i < sec * 120; i++) { if (state !== 'play') break; stepGame(1 / 120); const p = player; if (![p.x, p.y, p.z, p.vx, p.vz, p.yaw].every(Number.isFinite)) { out.nan = true; break; } out.maxV = Math.max(out.maxV, speedOf(p)); for (const e of [...traffic, ...rivals]) if (![e.x, e.y, e.z, e.vx, e.vz, e.yaw].every(Number.isFinite)) out.nan = true; } out.state = state; out.score = Math.floor(score); out.dist = Math.floor(dist); out.traffic = traffic.length; out.wrecks = wreckCount; out.hp = Math.round(player.dmgHP); out.stopT = stopT; return out; }, get coins() { return runCoins; }, coinData, get state() { return state; }, get player() { return player; }, get traffic() { return traffic; }, get rivals() { return rivals; }, get race() { return race; }, get save() { return save; }, start: startGame, setMode(m, d, ev) { mode = m; activeEvent = ev ? EVENTS.find(x => x.id === ev) : null; }, endGame, camera, renderer };
})();
