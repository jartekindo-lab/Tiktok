import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface RondaTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltNormal: THREE.DataTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkNormal: THREE.DataTexture;
  sidewalkRoughness: THREE.CanvasTexture;
  wallMap: THREE.CanvasTexture;
  wallNormal: THREE.DataTexture;
  wallRoughness: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileNormal: THREE.DataTexture;
  blueRoofTileMap: THREE.CanvasTexture;
  blueRoofTileNormal: THREE.DataTexture;
  brickMap: THREE.CanvasTexture;
  brickNormal: THREE.DataTexture;
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.DataTexture;
  sarungMap: THREE.CanvasTexture;
  uniformWeaveMap: THREE.CanvasTexture;
  batikMap: THREE.CanvasTexture;
  barrierMap: THREE.CanvasTexture;
  posSignMap: THREE.CanvasTexture;
  laporSignMap: THREE.CanvasTexture;
  kompleksSignMap: THREE.CanvasTexture;
  nasgorSignMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  moonMap: THREE.CanvasTexture;
  lightHaloMap: THREE.CanvasTexture;
  lightConeMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createRondaTextures(maxAnisotropy: number): RondaTextures {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Wet-Night Asphalt Road (albedo + grain bump + puddle roughness map)
  const [aCan, aCtx] = makeCanvas(512, 256);
  const aGrad = aCtx.createLinearGradient(0, 0, 0, 256);
  aGrad.addColorStop(0, '#1e232c');
  aGrad.addColorStop(0.5, '#252b36');
  aGrad.addColorStop(1, '#1d222b');
  aCtx.fillStyle = aGrad;
  aCtx.fillRect(0, 0, 512, 256);

  // Subtle tire wear tracks & damp patches
  const puddleCenters = [
    [110, 178, 72, 26],
    [290, 82, 86, 28],
    [418, 172, 65, 22],
  ];
  for (const [px, py, rx, ry] of puddleCenters) {
    const pGrad = aCtx.createRadialGradient(px, py, 6, px, py, rx);
    pGrad.addColorStop(0, 'rgba(10, 14, 22, 0.52)');
    pGrad.addColorStop(0.65, 'rgba(14, 19, 28, 0.25)');
    pGrad.addColorStop(1, 'rgba(14, 19, 28, 0)');
    aCtx.save();
    aCtx.translate(px, py);
    aCtx.scale(1, ry / rx);
    aCtx.translate(-px, -py);
    aCtx.fillStyle = pGrad;
    aCtx.fillRect(px - rx, py - rx, rx * 2, rx * 2);
    aCtx.restore();
  }

  // Fine mineral aggregate speckle + faint weathered road cracks
  for (let i = 0; i < 6500; i++) {
    const x = (i * 97 + 13) % 512;
    const y = (i * 53 + (i >> 3) * 13) % 256;
    const v = 26 + ((i * 29) % 34);
    aCtx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    aCtx.fillRect(x, y, 1.5, 1.5);
  }
  aCtx.strokeStyle = 'rgba(12, 15, 20, 0.32)';
  aCtx.lineWidth = 1.2;
  for (let c = 0; c < 6; c++) {
    aCtx.beginPath();
    let cx = (c * 91 + 24) % 512;
    let cy = (c * 67 + 40) % 256;
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += ((c + s) % 2 === 0 ? 18 : -12);
      cy += 16;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }
  // Crisp dashed white center markings & road edges
  aCtx.fillStyle = 'rgba(232, 228, 218, 0.72)';
  for (let x = 20; x < 512; x += 128) {
    aCtx.fillRect(x, 123, 62, 9);
  }
  aCtx.fillStyle = 'rgba(218, 210, 192, 0.28)';
  aCtx.fillRect(0, 8, 512, 3);
  aCtx.fillRect(0, 245, 512, 3);
  const asphaltMap = finalizeColorTex(aCan, aniso, 3, 1);

  const [abCan, abCtx] = makeCanvas(256, 256);
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    const v = 78 + ((i * 37) % 102);
    abCtx.fillStyle = `rgb(${v},${v},${v})`;
    abCtx.fillRect(x, y, 2, 2);
  }
  // Subtle recessed asphalt cracks in height map
  abCtx.strokeStyle = '#626262';
  abCtx.lineWidth = 1.0;
  for (let c = 0; c < 4; c++) {
    abCtx.beginPath();
    let cx = (c * 71 + 19) % 256;
    let cy = (c * 53 + 22) % 256;
    abCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (c + s) % 2 === 0 ? 15 : -11;
      cy += 14;
      abCtx.lineTo(cx, cy);
    }
    abCtx.stroke();
  }
  const asphaltNormal = heightCanvasToNormalTex(abCan, 1.4, aniso, 4, 2);

  // Roughness map: bright = rough dry asphalt (~0.88), darker = damp reflective tire tracks (~0.28..0.45)
  const [arCan, arCtx] = makeCanvas(512, 256);
  arCtx.fillStyle = 'rgb(225,225,225)';
  arCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2800; i++) {
    const x = (i * 89) % 512;
    const y = (i * 61) % 256;
    const v = 185 + ((i * 19) % 58);
    arCtx.fillStyle = `rgb(${v},${v},${v})`;
    arCtx.fillRect(x, y, 3, 2);
  }
  for (const [px, py, rx, ry] of puddleCenters) {
    const rGrad = arCtx.createRadialGradient(px, py, 4, px, py, rx);
    rGrad.addColorStop(0, 'rgba(72, 72, 72, 0.9)');
    rGrad.addColorStop(0.58, 'rgba(138, 138, 138, 0.72)');
    rGrad.addColorStop(1, 'rgba(225, 225, 225, 0)');
    arCtx.save();
    arCtx.translate(px, py);
    arCtx.scale(1, ry / rx);
    arCtx.translate(-px, -py);
    arCtx.fillStyle = rGrad;
    arCtx.fillRect(px - rx, py - rx, rx * 2, rx * 2);
    arCtx.restore();
  }
  const asphaltRoughness = finalizeDataTex(arCan, aniso, 3, 1);

  // 2. Paving-block Sidewalk (albedo + tangent normal + grout roughness)
  const [swCan, swCtx] = makeCanvas(256, 128);
  const [swbCan, swbCtx] = makeCanvas(256, 128);
  const [swrCan, swrCtx] = makeCanvas(256, 128);
  swCtx.fillStyle = '#56524b';
  swCtx.fillRect(0, 0, 256, 128);
  swbCtx.fillStyle = '#383838';
  swbCtx.fillRect(0, 0, 256, 128);
  swrCtx.fillStyle = 'rgb(240,240,240)';
  swrCtx.fillRect(0, 0, 256, 128);
  swCtx.strokeStyle = 'rgba(20, 18, 16, 0.52)';
  swCtx.lineWidth = 3;
  for (let y = 0; y < 128; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 280; x += 48) {
      const tint = 96 + (((x + y) * 13) % 26);
      swCtx.fillStyle = `rgb(${tint},${tint - 4},${tint - 10})`;
      swCtx.fillRect(x + offset + 2, y + 2, 44, 28);
      swCtx.strokeRect(x + offset + 2, y + 2, 44, 28);

      // Beveled height block for crisp normal map bevels
      const bGrad = swbCtx.createLinearGradient(0, y + 2, 0, y + 30);
      bGrad.addColorStop(0, '#ededed');
      bGrad.addColorStop(0.5, '#d4d4d4');
      bGrad.addColorStop(1, '#989898');
      swbCtx.fillStyle = bGrad;
      swbCtx.fillRect(x + offset + 3, y + 3, 42, 26);

      const rv = 175 + (((x + y) * 7) % 38);
      swrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      swrCtx.fillRect(x + offset + 3, y + 3, 42, 26);
    }
  }
  const sidewalkMap = finalizeColorTex(swCan, aniso, 6, 1);
  const sidewalkNormal = heightCanvasToNormalTex(swbCan, 2.6, aniso, 6, 1);
  const sidewalkRoughness = finalizeDataTex(swrCan, aniso, 6, 1);

  // 3. Weathered Indonesian Concrete / Stucco Wall (moisture gradient, plaster grain normal & roughness)
  const [wCan, wCtx] = makeCanvas(256, 256);
  const [wbCan, wbCtx] = makeCanvas(256, 256);
  const [wrCan, wrCtx] = makeCanvas(256, 256);
  const wGrad = wCtx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0, '#cfc3b0');
  wGrad.addColorStop(0.72, '#b8ac99');
  wGrad.addColorStop(0.92, '#7d7567');
  wGrad.addColorStop(1, '#585248');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#888888';
  wbCtx.fillRect(0, 0, 256, 256);
  wrCtx.fillStyle = 'rgb(228,228,228)';
  wrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 67) % 256;
    const y = (i * 43) % 256;
    const delta = ((i * 17) % 22) - 11;
    wCtx.fillStyle = delta > 0 ? 'rgba(255,250,240,0.06)' : 'rgba(24,20,16,0.09)';
    wCtx.fillRect(x, y, 3, 2);
    const b = 118 + delta * 3;
    wbCtx.fillStyle = `rgb(${b},${b},${b})`;
    wbCtx.fillRect(x, y, 3, 2);
    const r = 205 + delta * 2;
    wrCtx.fillStyle = `rgb(${r},${r},${r})`;
    wrCtx.fillRect(x, y, 3, 2);
  }
  // Subtle plaster expansion seams
  wCtx.strokeStyle = 'rgba(40, 35, 30, 0.14)';
  wbCtx.strokeStyle = '#484848';
  wCtx.lineWidth = 1.5;
  wbCtx.lineWidth = 2;
  for (let y = 64; y < 256; y += 64) {
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    wCtx.lineTo(256, y);
    wCtx.stroke();
    wbCtx.beginPath();
    wbCtx.moveTo(0, y);
    wbCtx.lineTo(256, y);
    wbCtx.stroke();
  }
  const wallMap = finalizeColorTex(wCan, aniso, 2, 1);
  const wallNormal = heightCanvasToNormalTex(wbCan, 1.8, aniso, 2, 1);
  const wallRoughness = finalizeDataTex(wrCan, aniso, 2, 1);

  // 4. Deep Brown-Terracotta House Shingles ("genteng") albedo + curved S-tile normal
  const [rtCan, rtCtx] = makeCanvas(256, 256);
  const [rtbCan, rtbCtx] = makeCanvas(256, 256);
  rtCtx.fillStyle = '#6e3b2d';
  rtCtx.fillRect(0, 0, 256, 256);
  rtbCtx.fillStyle = '#404040';
  rtbCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    const y = row * 25.6;
    const xOff = (row % 2) * 12.8;
    for (let col = -1; col < 11; col++) {
      const x = col * 25.6 + xOff;
      const tone = ((row * 7 + col * 11) % 20) - 10;
      rtCtx.fillStyle = `rgb(${142 + tone}, ${80 + Math.round(tone * 0.55)}, ${60 + Math.round(tone * 0.45)})`;
      rtCtx.fillRect(x + 1, y + 1, 24, 24);
      rtCtx.fillStyle = 'rgba(255, 222, 198, 0.24)';
      rtCtx.fillRect(x + 4, y + 2, 16, 4);
      rtCtx.fillStyle = 'rgba(24, 10, 7, 0.52)';
      rtCtx.fillRect(x, y + 21, 26, 5);

      // Curved barrel profile horizontally + step shadow vertically
      const hCurve = rtbCtx.createLinearGradient(x, y, x + 25.6, y);
      hCurve.addColorStop(0, '#5a5a5a');
      hCurve.addColorStop(0.5, '#ededed');
      hCurve.addColorStop(1, '#505050');
      rtbCtx.fillStyle = hCurve;
      rtbCtx.fillRect(x + 1, y, 24, 22);
      rtbCtx.fillStyle = '#202020';
      rtbCtx.fillRect(x, y + 22, 26, 4);
    }
  }
  const roofTileMap = finalizeColorTex(rtCan, aniso, 3, 2);
  const roofTileNormal = heightCanvasToNormalTex(rtbCan, 3.4, aniso, 3, 2);

  // 4b. Glazed Cobalt Blue Roof Tiles for Pos Satpam (with glossy curved tile normal)
  const [brCan, brCtx] = makeCanvas(256, 256);
  const [brbCan, brbCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#1e4282';
  brCtx.fillRect(0, 0, 256, 256);
  brbCtx.fillStyle = '#303030';
  brbCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    for (let col = 0; col < 10; col++) {
      const x = col * 25.6;
      const g = brCtx.createLinearGradient(x, y, x + 25.6, y);
      g.addColorStop(0, '#163163');
      g.addColorStop(0.45, '#2b5eb8');
      g.addColorStop(0.75, '#4c80db');
      g.addColorStop(1, '#18376e');
      brCtx.fillStyle = g;
      brCtx.fillRect(x, y, 25.6, 29);
      brCtx.fillStyle = 'rgba(10, 20, 44, 0.48)';
      brCtx.fillRect(x, y + 28, 25.6, 4);

      const ng = brbCtx.createLinearGradient(x, y, x + 25.6, y);
      ng.addColorStop(0, '#4a4a4a');
      ng.addColorStop(0.55, '#f2f2f2');
      ng.addColorStop(1, '#444444');
      brbCtx.fillStyle = ng;
      brbCtx.fillRect(x, y, 25.6, 28);
      brbCtx.fillStyle = '#181818';
      brbCtx.fillRect(x, y + 28, 25.6, 4);
    }
  }
  const blueRoofTileMap = finalizeColorTex(brCan, aniso, 2, 1);
  const blueRoofTileNormal = heightCanvasToNormalTex(brbCan, 3.6, aniso, 2, 1);

  // 4c. Exposed Red-Brown Brick Accent + mortar normal map
  const [bkCan, bkCtx] = makeCanvas(128, 128);
  const [bkbCan, bkbCtx] = makeCanvas(128, 128);
  bkCtx.fillStyle = '#3b2e2a';
  bkCtx.fillRect(0, 0, 128, 128);
  bkbCtx.fillStyle = '#262626';
  bkbCtx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) {
    const y = r * 16;
    const off = (r % 2) * 16;
    for (let c = -1; c < 5; c++) {
      const tone = ((r * 5 + c * 9) % 18) - 9;
      bkCtx.fillStyle = `rgb(${108 + tone},${62 + Math.round(tone * 0.5)},${48 + Math.round(tone * 0.4)})`;
      bkCtx.fillRect(c * 32 + off + 1, y + 1, 30, 14);
      const bv = 195 + tone * 2;
      bkbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bkbCtx.fillRect(c * 32 + off + 2, y + 2, 28, 12);
    }
  }
  const brickMap = finalizeColorTex(bkCan, aniso, 1, 2);
  const brickNormal = heightCanvasToNormalTex(bkbCan, 2.8, aniso, 1, 2);

  // 5. Warm Timber Wood Grain + grain normal
  const [wdCan, wdCtx] = makeCanvas(128, 256);
  const [wdbCan, wdbCtx] = makeCanvas(128, 256);
  wdCtx.fillStyle = '#6a472d';
  wdCtx.fillRect(0, 0, 128, 256);
  wdbCtx.fillStyle = '#808080';
  wdbCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 64; i++) {
    const x = i * 2;
    const tone = 82 + ((i * 23) % 28);
    wdCtx.fillStyle = `rgb(${tone}, ${Math.round(tone * 0.68)}, ${Math.round(tone * 0.43)})`;
    wdCtx.fillRect(x, 0, 2, 256);
    const gv = 96 + ((i * 23) % 64);
    wdbCtx.fillStyle = `rgb(${gv},${gv},${gv})`;
    wdbCtx.fillRect(x, 0, 2, 256);
  }
  const woodMap = finalizeColorTex(wdCan, aniso, 1, 1);
  const woodNormal = heightCanvasToNormalTex(wdbCan, 1.5, aniso, 1, 1);

  // 6. Woven Plaid Sarung Texture
  const [srCan, srCtx] = makeCanvas(128, 128);
  srCtx.fillStyle = '#0f766e';
  srCtx.fillRect(0, 0, 128, 128);
  srCtx.fillStyle = 'rgba(20, 40, 52, 0.55)';
  for (let i = 0; i < 128; i += 32) {
    srCtx.fillRect(i, 0, 12, 128);
    srCtx.fillRect(0, i, 128, 12);
  }
  srCtx.fillStyle = 'rgba(250, 204, 21, 0.35)';
  for (let i = 16; i < 128; i += 32) {
    srCtx.fillRect(i, 0, 3, 128);
    srCtx.fillRect(0, i, 128, 3);
  }
  const sarungMap = finalizeColorTex(srCan, aniso, 2, 2);

  // 6b. Subtle twill weave texture for guard uniforms (satpam / hansip / santai)
  const [uwCan, uwCtx] = makeCanvas(256, 256);
  uwCtx.fillStyle = '#e5e7eb';
  uwCtx.fillRect(0, 0, 256, 256);
  uwCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  uwCtx.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 6) {
    uwCtx.beginPath();
    uwCtx.moveTo(i, 0);
    uwCtx.lineTo(i + 256, 256);
    uwCtx.stroke();
  }
  uwCtx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  uwCtx.lineWidth = 1;
  for (let i = -256; i < 512; i += 6) {
    uwCtx.beginPath();
    uwCtx.moveTo(i + 3, 0);
    uwCtx.lineTo(i + 259, 256);
    uwCtx.stroke();
  }
  // Subtle micro-grain for cotton/poly cloth feel
  for (let i = 0; i < 900; i++) {
    const gx = (i * 53) % 256;
    const gy = (i * 97) % 256;
    uwCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
    uwCtx.fillRect(gx, gy, 2, 2);
  }
  const uniformWeaveMap = finalizeColorTex(uwCan, aniso, 2, 2);

  // 6c. Indonesian batik motif (warm maroon base with golden-ochre kawung & parang accents)
  const [btCan, btCtx] = makeCanvas(256, 256);
  btCtx.fillStyle = '#5c1d11';
  btCtx.fillRect(0, 0, 256, 256);
  // Soft woven undertone
  btCtx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
  btCtx.lineWidth = 2;
  for (let i = -256; i < 512; i += 32) {
    btCtx.beginPath();
    btCtx.moveTo(i, 0);
    btCtx.lineTo(i + 256, 256);
    btCtx.stroke();
  }
  // Repeating Kawung four-petal rosettes + center dots
  const drawKawung = (cx: number, cy: number, r: number) => {
    btCtx.save();
    btCtx.translate(cx, cy);
    for (let k = 0; k < 4; k++) {
      btCtx.rotate(Math.PI / 2);
      btCtx.fillStyle = k % 2 === 0 ? '#d97706' : '#b45309';
      btCtx.beginPath();
      btCtx.ellipse(r * 0.56, 0, r * 0.48, r * 0.27, 0, 0, Math.PI * 2);
      btCtx.fill();
      btCtx.strokeStyle = '#fef3c7';
      btCtx.lineWidth = 1.4;
      btCtx.stroke();
      btCtx.fillStyle = '#451a03';
      btCtx.beginPath();
      btCtx.arc(r * 0.72, 0, r * 0.08, 0, Math.PI * 2);
      btCtx.fill();
    }
    btCtx.fillStyle = '#fde68a';
    btCtx.beginPath();
    btCtx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    btCtx.fill();
    btCtx.restore();
  };
  for (let y = 0; y <= 256; y += 64) {
    for (let x = 0; x <= 256; x += 64) {
      drawKawung(x, y, 22);
      drawKawung(x + 32, y + 32, 16);
    }
  }
  // Subtle diagonal dotted parang ribbons between rosettes
  btCtx.fillStyle = 'rgba(254, 243, 199, 0.42)';
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      btCtx.beginPath();
      btCtx.arc(x + 32, y + 4, 2.5, 0, Math.PI * 2);
      btCtx.arc(x + 4, y + 32, 2.5, 0, Math.PI * 2);
      btCtx.fill();
    }
  }
  const batikMap = finalizeColorTex(btCan, aniso, 2, 2);

  // 7. Red-white diagonal portal barrier stripe texture
  const [bCan, bCtx] = makeCanvas(512, 64);
  bCtx.fillStyle = '#f8fafc';
  bCtx.fillRect(0, 0, 512, 64);
  bCtx.fillStyle = '#dc2626';
  for (let x = -32; x < 544; x += 64) {
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x + 32, 0);
    bCtx.lineTo(x + 12, 64);
    bCtx.lineTo(x - 20, 64);
    bCtx.closePath();
    bCtx.fill();
  }
  const barrierMap = finalizeColorTex(bCan, aniso, 1, 1);
  barrierMap.wrapS = THREE.ClampToEdgeWrapping;
  barrierMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Indonesian Signboards (matching crisp architectural signage in reference)
  const [psCan, psCtx] = makeCanvas(512, 128);
  psCtx.fillStyle = '#e5e7eb';
  psCtx.fillRect(0, 0, 512, 128);
  psCtx.strokeStyle = '#334155';
  psCtx.lineWidth = 10;
  psCtx.strokeRect(8, 8, 496, 112);
  psCtx.fillStyle = '#0f172a';
  psCtx.font = '800 56px system-ui, -apple-system, sans-serif';
  psCtx.textAlign = 'center';
  psCtx.textBaseline = 'middle';
  psCtx.fillText('POS SATPAM', 256, 67);
  const posSignMap = finalizeColorTex(psCan, aniso, 1, 1);
  posSignMap.wrapS = THREE.ClampToEdgeWrapping;
  posSignMap.wrapT = THREE.ClampToEdgeWrapping;

  const [lsCan, lsCtx] = makeCanvas(512, 96);
  lsCtx.fillStyle = '#e5ddd0';
  lsCtx.fillRect(0, 0, 512, 96);
  lsCtx.strokeStyle = '#7f1d1d';
  lsCtx.lineWidth = 6;
  lsCtx.strokeRect(6, 6, 500, 84);
  lsCtx.fillStyle = '#991b1b';
  lsCtx.font = '700 31px system-ui, -apple-system, sans-serif';
  lsCtx.textAlign = 'center';
  lsCtx.textBaseline = 'middle';
  lsCtx.fillText('TAMU 1x24 JAM WAJIB LAPOR', 256, 50);
  const laporSignMap = finalizeColorTex(lsCan, aniso, 1, 1);
  laporSignMap.wrapS = THREE.ClampToEdgeWrapping;
  laporSignMap.wrapT = THREE.ClampToEdgeWrapping;

  const [ksCan, ksCtx] = makeCanvas(512, 160);
  ksCtx.fillStyle = '#ddd4c4';
  ksCtx.fillRect(0, 0, 512, 160);
  ksCtx.strokeStyle = '#44403c';
  ksCtx.lineWidth = 10;
  ksCtx.strokeRect(8, 8, 496, 144);
  ksCtx.fillStyle = '#1c1917';
  ksCtx.font = '700 34px system-ui, -apple-system, sans-serif';
  ksCtx.textAlign = 'center';
  ksCtx.fillText('KOMPLEKS', 256, 58);
  ksCtx.fillStyle = '#1c1917';
  ksCtx.font = '800 42px system-ui, -apple-system, sans-serif';
  ksCtx.fillText('GRIYA ASRI RT 04', 256, 114);
  const kompleksSignMap = finalizeColorTex(ksCan, aniso, 1, 1);
  kompleksSignMap.wrapS = THREE.ClampToEdgeWrapping;
  kompleksSignMap.wrapT = THREE.ClampToEdgeWrapping;

  const [nsCan, nsCtx] = makeCanvas(512, 160);
  nsCtx.fillStyle = '#0369a1';
  nsCtx.fillRect(0, 0, 512, 160);
  nsCtx.strokeStyle = '#f8fafc';
  nsCtx.lineWidth = 8;
  nsCtx.strokeRect(8, 8, 496, 144);
  nsCtx.fillStyle = '#fef08a';
  nsCtx.font = '800 54px system-ui, -apple-system, sans-serif';
  nsCtx.textAlign = 'center';
  nsCtx.fillText('NASI GORENG', 256, 68);
  nsCtx.fillStyle = '#ffffff';
  nsCtx.font = '700 34px system-ui, -apple-system, sans-serif';
  nsCtx.fillText('TEK-TEK MALAM', 256, 120);
  const nasgorSignMap = finalizeColorTex(nsCan, aniso, 1, 1);
  nasgorSignMap.wrapS = THREE.ClampToEdgeWrapping;
  nasgorSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Soft radial contact shadow
  const [csCan, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  csGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(csCan);

  // 10. Rich twilight-to-midnight sky dome with varied subtle stars
  const [skCan, skCtx] = makeCanvas(512, 512);
  const skGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skGrad.addColorStop(0, '#050914');
  skGrad.addColorStop(0.42, '#0f1a33');
  skGrad.addColorStop(0.76, '#1f2e4d');
  skGrad.addColorStop(1, '#2d3b59');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const sx = (i * 137 + 19) % 512;
    const sy = (i * 71 + 11) % 320;
    const sr = i % 7 === 0 ? 1.5 : i % 3 === 0 ? 1.0 : 0.7;
    const sa = 0.25 + (i % 6) * 0.11;
    skCtx.fillStyle =
      i % 9 === 0 ? `rgba(186, 230, 253, ${sa.toFixed(2)})` : `rgba(255, 246, 214, ${sa.toFixed(2)})`;
    skCtx.beginPath();
    skCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    skCtx.fill();
  }
  const skyMap = finalizeColorTex(skCan, aniso, 1, 1);
  skyMap.wrapS = THREE.ClampToEdgeWrapping;
  skyMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10b. Wispy moonlit night cloud sprite texture
  const [clCan, clCtx] = makeCanvas(512, 256);
  clCtx.clearRect(0, 0, 512, 256);
  const cloudPuffs: [number, number, number, number, number][] = [
    [130, 148, 130, 56, 0.16],
    [256, 128, 170, 66, 0.2],
    [375, 142, 135, 52, 0.15],
  ];
  for (const [cx, cy, rx, ry, al] of cloudPuffs) {
    const cg = clCtx.createRadialGradient(cx, cy, 12, cx, cy, rx);
    cg.addColorStop(0, `rgba(148, 176, 218, ${al})`);
    cg.addColorStop(0.5, `rgba(82, 108, 152, ${(al * 0.55).toFixed(2)})`);
    cg.addColorStop(1, 'rgba(30, 45, 78, 0)');
    clCtx.save();
    clCtx.translate(cx, cy);
    clCtx.scale(1, ry / rx);
    clCtx.translate(-cx, -cy);
    clCtx.fillStyle = cg;
    clCtx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
    clCtx.restore();
  }
  const cloudMap = finalizeColorTex(clCan, aniso, 1, 1);
  cloudMap.wrapS = THREE.ClampToEdgeWrapping;
  cloudMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Realistic glowing crescent moon with craters & soft limb (no ugly overlapping black sphere!)
  const [mCan, mCtx] = makeCanvas(256, 256);
  mCtx.clearRect(0, 0, 256, 256);
  // Subtle lunar earthshine glow disc
  const mOuter = mCtx.createRadialGradient(128, 128, 48, 128, 128, 122);
  mOuter.addColorStop(0, 'rgba(254, 243, 199, 0.28)');
  mOuter.addColorStop(0.55, 'rgba(191, 219, 254, 0.1)');
  mOuter.addColorStop(1, 'rgba(191, 219, 254, 0)');
  mCtx.fillStyle = mOuter;
  mCtx.fillRect(0, 0, 256, 256);

  // Draw crescent via offscreen composite
  const [mcCan, mcCtx] = makeCanvas(256, 256);
  mcCtx.beginPath();
  mcCtx.arc(128, 128, 74, 0, Math.PI * 2);
  const discGrad = mcCtx.createRadialGradient(104, 110, 12, 128, 128, 76);
  discGrad.addColorStop(0, '#fffbeb');
  discGrad.addColorStop(0.65, '#fef3c7');
  discGrad.addColorStop(1, '#fde68a');
  mcCtx.fillStyle = discGrad;
  mcCtx.fill();

  // Lunar maria / subtle craters inside disc
  mcCtx.globalCompositeOperation = 'source-atop';
  const craters = [
    [96, 102, 18, 0.08],
    [114, 148, 22, 0.07],
    [82, 134, 11, 0.1],
    [104, 78, 12, 0.07],
  ];
  for (const [cx, cy, cr, alpha] of craters) {
    mcCtx.fillStyle = `rgba(146, 120, 84, ${alpha})`;
    mcCtx.beginPath();
    mcCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    mcCtx.fill();
  }
  // Cut out shadow crescent cleanly using destination-out
  mcCtx.globalCompositeOperation = 'destination-out';
  const cutGrad = mcCtx.createRadialGradient(156, 106, 46, 156, 106, 74);
  cutGrad.addColorStop(0, 'rgba(0,0,0,0.97)');
  cutGrad.addColorStop(0.84, 'rgba(0,0,0,0.94)');
  cutGrad.addColorStop(1, 'rgba(0,0,0,0)');
  mcCtx.fillStyle = cutGrad;
  mcCtx.beginPath();
  mcCtx.arc(156, 106, 74, 0, Math.PI * 2);
  mcCtx.fill();

  mCtx.drawImage(mcCan, 0, 0);
  const moonMap = finalizeColorTex(mCan, aniso, 1, 1);
  moonMap.wrapS = THREE.ClampToEdgeWrapping;
  moonMap.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Radial Light Halo (for bulbs, lamps, fairy lights)
  const [lhCan, lhCtx] = makeCanvas(128, 128);
  const lhGrad = lhCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  lhGrad.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
  lhGrad.addColorStop(0.25, 'rgba(253, 224, 71, 0.45)');
  lhGrad.addColorStop(0.65, 'rgba(245, 158, 11, 0.12)');
  lhGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  lhCtx.fillStyle = lhGrad;
  lhCtx.fillRect(0, 0, 128, 128);
  const lightHaloMap = finalizeColorTex(lhCan, aniso, 1, 1);
  lightHaloMap.wrapS = THREE.ClampToEdgeWrapping;
  lightHaloMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Vertical Volumetric Light Cone Fade
  const [lcCan, lcCtx] = makeCanvas(128, 256);
  const lcGrad = lcCtx.createLinearGradient(0, 0, 0, 256);
  lcGrad.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
  lcGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.15)');
  lcGrad.addColorStop(0.8, 'rgba(245, 158, 11, 0.04)');
  lcGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  lcCtx.fillStyle = lcGrad;
  lcCtx.fillRect(0, 0, 128, 256);
  const lightConeMap = finalizeColorTex(lcCan, aniso, 1, 1);
  lightConeMap.wrapS = THREE.ClampToEdgeWrapping;
  lightConeMap.wrapT = THREE.ClampToEdgeWrapping;

  const all: THREE.Texture[] = [
    asphaltMap,
    asphaltNormal,
    asphaltRoughness,
    sidewalkMap,
    sidewalkNormal,
    sidewalkRoughness,
    wallMap,
    wallNormal,
    wallRoughness,
    roofTileMap,
    roofTileNormal,
    blueRoofTileMap,
    blueRoofTileNormal,
    brickMap,
    brickNormal,
    woodMap,
    woodNormal,
    sarungMap,
    uniformWeaveMap,
    batikMap,
    barrierMap,
    posSignMap,
    laporSignMap,
    kompleksSignMap,
    nasgorSignMap,
    contactShadowMap,
    skyMap,
    cloudMap,
    moonMap,
    lightHaloMap,
    lightConeMap,
  ];

  return {
    asphaltMap,
    asphaltNormal,
    asphaltRoughness,
    sidewalkMap,
    sidewalkNormal,
    sidewalkRoughness,
    wallMap,
    wallNormal,
    wallRoughness,
    roofTileMap,
    roofTileNormal,
    blueRoofTileMap,
    blueRoofTileNormal,
    brickMap,
    brickNormal,
    woodMap,
    woodNormal,
    sarungMap,
    uniformWeaveMap,
    batikMap,
    barrierMap,
    posSignMap,
    laporSignMap,
    kompleksSignMap,
    nasgorSignMap,
    contactShadowMap,
    skyMap,
    cloudMap,
    moonMap,
    lightHaloMap,
    lightConeMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
