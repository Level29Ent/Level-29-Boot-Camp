// Realistic procedural PBR military textures, materials, and tactical cover props.
import * as THREE from 'three';

function hash(x, y, s = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d'), size };
}

function toTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function buildPbrSet(kind, opts = {}, registry = null) {
  const size = opts.size || 256;
  const rx = opts.repeatX ?? 2;
  const ry = opts.repeatY ?? 2;
  const baseHex = opts.color;
  const { c: albC, g: ag } = makeCanvas(size);
  const { c: bmpC, g: bg } = makeCanvas(size);
  const { c: rghC, g: rg } = makeCanvas(size);

  if (kind === 'concrete') {
    ag.fillStyle = baseHex || '#bdb59d'; ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#d4d4d4'; rg.fillRect(0, 0, size, size);
    // Panel seams & form-tie holes
    ag.strokeStyle = 'rgba(58,52,42,0.38)'; ag.lineWidth = 2;
    bg.strokeStyle = '#383838'; bg.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      ag.beginPath(); ag.moveTo(0, y); ag.lineTo(size, y); ag.stroke();
      bg.beginPath(); bg.moveTo(0, y); bg.lineTo(size, y); bg.stroke();
      for (let x = 32; x < size; x += 64) {
        ag.fillStyle = 'rgba(42,39,33,0.45)'; ag.fillRect(x - 2, y + 28, 4, 4);
        bg.fillStyle = '#242424'; bg.fillRect(x - 2, y + 28, 4, 4);
      }
    }
    // Weathering streaks & grit
    for (let i = 0; i < 4200; i++) {
      const x = Math.floor(hash(i, 1, 7) * size), y = Math.floor(hash(i, 2, 7) * size);
      const v = hash(i, 3, 7);
      const w = v > 0.88 ? 3 : 2, h = v > 0.92 ? 6 : 2;
      ag.fillStyle = v > 0.5 ? 'rgba(235,228,208,0.16)' : 'rgba(62,56,46,0.18)';
      ag.fillRect(x, y, w, h);
      const bVal = Math.floor(96 + v * 68);
      bg.fillStyle = `rgb(${bVal},${bVal},${bVal})`; bg.fillRect(x, y, w, h);
      const rVal = Math.floor(175 + v * 70);
      rg.fillStyle = `rgb(${rVal},${rVal},${rVal})`; rg.fillRect(x, y, w, h);
    }
    // Subtle hairline cracks
    ag.strokeStyle = 'rgba(48,44,36,0.3)'; ag.lineWidth = 1;
    for (let c = 0; c < 4; c++) {
      let cx = hash(c, 9, 3) * size, cy = hash(c, 10, 3) * size;
      ag.beginPath(); ag.moveTo(cx, cy);
      for (let s = 0; s < 7; s++) { cx += (hash(c, s, 11) - 0.5) * 28; cy += hash(c, s, 12) * 18; ag.lineTo(cx, cy); }
      ag.stroke();
    }
  } else if (kind === 'corrugated') {
    ag.fillStyle = baseHex || '#a99e7e'; ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#9a9a9a'; rg.fillRect(0, 0, size, size);
    const ribs = 16, ribW = size / ribs;
    for (let x = 0; x < size; x++) {
      const phase = ((x % ribW) / ribW) * Math.PI * 2;
      const shade = Math.sin(phase);
      const lum = Math.floor(128 + shade * 68);
      bg.fillStyle = `rgb(${lum},${lum},${lum})`; bg.fillRect(x, 0, 1, size);
      ag.fillStyle = shade > 0 ? `rgba(255,250,235,${(shade * 0.14).toFixed(3)})` : `rgba(20,22,18,${(-shade * 0.22).toFixed(3)})`;
      ag.fillRect(x, 0, 1, size);
      const rVal = Math.floor(132 - shade * 24);
      rg.fillStyle = `rgb(${rVal},${rVal},${rVal})`; rg.fillRect(x, 0, 1, size);
    }
    // Welded horizontal seam + subtle rust wear
    ag.fillStyle = 'rgba(72,48,30,0.22)';
    for (let i = 0; i < 650; i++) {
      const x = Math.floor(hash(i, 4, 21) * size), y = Math.floor(hash(i, 5, 21) * size);
      ag.fillRect(x, y, 3, 5);
      rg.fillStyle = '#e5e5e5'; rg.fillRect(x, y, 3, 5);
    }
  } else if (kind === 'brick') {
    ag.fillStyle = '#8c8370'; ag.fillRect(0, 0, size, size); // mortar
    bg.fillStyle = '#3c3c3c'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#eaeaea'; rg.fillRect(0, 0, size, size);
    const bh = 16, bw = 32;
    const tones = baseHex ? [baseHex] : ['#9c6e53', '#8f6249', '#a97b5d', '#865b45', '#966b52'];
    for (let row = 0; row < size / bh; row++) {
      const offset = (row % 2) * (bw / 2);
      for (let col = -1; col <= size / bw; col++) {
        const x = col * bw + offset, y = row * bh;
        const t = tones[Math.floor(hash(col + 5, row + 5, 31) * tones.length)];
        ag.fillStyle = t; ag.fillRect(x + 2, y + 2, bw - 3, bh - 3);
        const bv = Math.floor(165 + hash(col, row, 32) * 55);
        bg.fillStyle = `rgb(${bv},${bv},${bv})`; bg.fillRect(x + 2, y + 2, bw - 3, bh - 3);
        const rv = Math.floor(190 + hash(col, row, 33) * 45);
        rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(x + 2, y + 2, bw - 3, bh - 3);
      }
    }
  } else if (kind === 'gravel' || kind === 'asphalt') {
    const isAsphalt = kind === 'asphalt';
    ag.fillStyle = baseHex || (isAsphalt ? '#525652' : '#afa68b'); ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#787878'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = isAsphalt ? '#cccccc' : '#e6e6e6'; rg.fillRect(0, 0, size, size);
    const count = isAsphalt ? 5500 : 7000;
    for (let i = 0; i < count; i++) {
      const x = Math.floor(hash(i, 1, 41) * size), y = Math.floor(hash(i, 2, 41) * size);
      const v = hash(i, 3, 41);
      const sz = v > 0.85 ? 3 : 2;
      if (isAsphalt) {
        ag.fillStyle = v > 0.55 ? 'rgba(130,134,128,0.28)' : 'rgba(28,30,28,0.34)';
      } else {
        ag.fillStyle = v > 0.66 ? 'rgba(218,210,185,0.42)' : v > 0.33 ? 'rgba(145,136,112,0.38)' : 'rgba(92,86,70,0.42)';
      }
      ag.fillRect(x, y, sz, sz);
      const bv = Math.floor(70 + v * 125);
      bg.fillStyle = `rgb(${bv},${bv},${bv})`; bg.fillRect(x, y, sz, sz);
    }
  } else if (kind === 'wood') {
    ag.fillStyle = baseHex || '#8b6f4e'; ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#c8c8c8'; rg.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const gWave = Math.sin(y * 0.14) * 14 + (hash(y, 1, 51) - 0.5) * 22;
      ag.fillStyle = gWave > 0 ? 'rgba(225,195,152,0.16)' : 'rgba(48,33,18,0.22)';
      ag.fillRect(0, y, size, 2);
      const bv = Math.floor(120 + gWave);
      bg.fillStyle = `rgb(${bv},${bv},${bv})`; bg.fillRect(0, y, size, 2);
    }
    ag.strokeStyle = 'rgba(34,24,14,0.45)'; ag.lineWidth = 2;
    for (let y = 64; y < size; y += 64) { ag.beginPath(); ag.moveTo(0, y); ag.lineTo(size, y); ag.stroke(); }
  } else if (kind === 'sandbag') {
    ag.fillStyle = baseHex || '#a99a74'; ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#ececec'; rg.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const weave = ((x + y) % 8 === 0) ? 1 : -1;
        ag.fillStyle = weave > 0 ? 'rgba(235,222,188,0.16)' : 'rgba(65,56,38,0.22)';
        ag.fillRect(x, y, 3, 3);
        const bv = weave > 0 ? 156 : 102;
        bg.fillStyle = `rgb(${bv},${bv},${bv})`; bg.fillRect(x, y, 3, 3);
      }
    }
  } else { // brushed tactical steel / gunmetal
    ag.fillStyle = baseHex || '#4e5552'; ag.fillRect(0, 0, size, size);
    bg.fillStyle = '#848484'; bg.fillRect(0, 0, size, size);
    rg.fillStyle = '#707070'; rg.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const v = hash(y, 2, 61);
      ag.fillStyle = v > 0.5 ? 'rgba(210,220,218,0.09)' : 'rgba(18,22,22,0.14)';
      ag.fillRect(0, y, size, 1);
      const rv = Math.floor(80 + v * 75);
      rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(0, y, size, 2);
    }
    // Edge wear rivets
    ag.fillStyle = 'rgba(185,195,190,0.32)';
    for (let i = 16; i < size; i += 32) {
      ag.fillRect(8, i, 4, 4); ag.fillRect(size - 12, i, 4, 4);
      bg.fillStyle = '#dcdcdc'; bg.fillRect(8, i, 4, 4); bg.fillRect(size - 12, i, 4, 4);
    }
  }

  const map = toTex(albC, rx, ry, true);
  const bumpMap = toTex(bmpC, rx, ry, false);
  const roughnessMap = toTex(rghC, rx, ry, false);
  if (registry?.textures) registry.textures.push(map, bumpMap, roughnessMap);

  const defaults = {
    concrete: { roughness: 0.92, metalness: 0.04, bumpScale: 0.045 },
    corrugated: { roughness: 0.58, metalness: 0.44, bumpScale: 0.065 },
    brick: { roughness: 0.94, metalness: 0.02, bumpScale: 0.055 },
    gravel: { roughness: 0.98, metalness: 0.0, bumpScale: 0.075 },
    asphalt: { roughness: 0.88, metalness: 0.05, bumpScale: 0.04 },
    wood: { roughness: 0.84, metalness: 0.04, bumpScale: 0.04 },
    sandbag: { roughness: 0.96, metalness: 0.0, bumpScale: 0.05 },
    steel: { roughness: 0.42, metalness: 0.72, bumpScale: 0.03 },
  }[kind] || { roughness: 0.8, metalness: 0.1, bumpScale: 0.03 };

  const mat = new THREE.MeshStandardMaterial({
    color: opts.tint || '#ffffff',
    map,
    bumpMap,
    bumpScale: opts.bumpScale ?? defaults.bumpScale,
    roughnessMap,
    roughness: opts.roughness ?? defaults.roughness,
    metalness: opts.metalness ?? defaults.metalness,
  });
  if (registry?.materials) registry.materials.push(mat);
  return mat;
}

export function buildSandbagBunker(parent, registry, x, y, z, rotY = 0, count = 4) {
  const mat = registry._sandbagMat || (registry._sandbagMat = buildPbrSet('sandbag', { repeatX: 2, repeatY: 1 }, registry));
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const geo = new THREE.BoxGeometry(0.54, 0.21, 0.34);
  for (let row = 0; row < 3; row++) {
    const bags = Math.max(2, count - (row === 2 ? 1 : 0));
    for (let i = 0; i < bags; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((i - (bags - 1) / 2) * 0.56 + (row % 2 ? 0.12 : 0), 0.11 + row * 0.2, (row % 2 ? 0.02 : -0.02));
      m.rotation.y = ((i + row) % 2 ? 0.05 : -0.04);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
  }
  parent.add(group);
  return group;
}

export function buildAmmoCrate(parent, registry, x, y, z, rotY = 0) {
  const wood = registry._woodMat || (registry._woodMat = buildPbrSet('wood', { color: '#6b6d49', repeatX: 1, repeatY: 1 }, registry));
  const steel = registry._steelMat || (registry._steelMat = buildPbrSet('steel', { color: '#39403c', repeatX: 1, repeatY: 1 }, registry));
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.58), wood);
  body.position.y = 0.26;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.62), wood);
  lid.position.y = 0.55;
  lid.castShadow = lid.receiveShadow = true;
  g.add(lid);
  for (const sx of [-0.36, 0.36]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.63), steel);
    strap.position.set(sx, 0.29, 0);
    g.add(strap);
  }
  parent.add(g);
  return g;
}

export function decorateBreachDoor(doorMesh, facingAxis, registry) {
  const steel = registry._steelMat || (registry._steelMat = buildPbrSet('steel', { color: '#454d4a', repeatX: 1, repeatY: 2 }, registry));
  const chargeMat = new THREE.MeshStandardMaterial({
    color: '#ffb938',
    emissive: '#ff9618',
    emissiveIntensity: 0.75,
    roughness: 0.35,
    metalness: 0.4,
  });
  if (registry?.materials) registry.materials.push(chargeMat);
  // Tactical breach frame reinforcement + glowing amber breach marker on both sides of door
  const offsets = facingAxis === 'x'
    ? [[-0.09, 0, 0], [0.09, 0, 0]]
    : [[0, 0, -0.09], [0, 0, 0.09]];
  const chargeMeshes = [];
  for (const [ox, oy, oz] of offsets) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(facingAxis === 'x' ? 0.04 : 1.45, 0.08, facingAxis === 'x' ? 1.45 : 0.04),
      steel
    );
    bar.position.set(ox, oy + 0.15, oz);
    doorMesh.add(bar);
    const charge = new THREE.Mesh(
      new THREE.BoxGeometry(facingAxis === 'x' ? 0.05 : 0.26, 0.32, facingAxis === 'x' ? 0.26 : 0.05),
      chargeMat
    );
    charge.position.set(ox * 1.15, oy + 0.05, oz * 1.15);
    doorMesh.add(charge);
    chargeMeshes.push(charge);
  }
  doorMesh.userData.chargeMat = chargeMat;
  doorMesh.userData.chargeMeshes = chargeMeshes;
}
