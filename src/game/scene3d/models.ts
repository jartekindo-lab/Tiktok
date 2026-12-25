import * as THREE from 'three';
import type { ResidentOutfit } from '../types';
import type { RondaTextures } from './textures';

const SHADOW_MAT_BASE = {
  transparent: true,
  depthWrite: false,
  opacity: 0.65,
};

export function createContactShadow(tex: THREE.Texture, radius = 0.65): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, ...SHADOW_MAT_BASE });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

export function createBeveledBoxGeo(
  w: number,
  h: number,
  d: number,
  radius = 0.04,
  bevel = 0.025
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.02, w / 2 - bevel);
  const hh = Math.max(0.02, h / 2 - bevel);
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const depth = Math.max(0.02, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

export interface PosSatpamRig {
  group: THREE.Group;
  kentonganPivot: THREE.Group;
  bulbPivot: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  lightPos: THREE.Vector3;
}

export function buildPosSatpam(textures: RondaTextures, castShadow: boolean): PosSatpamRig {
  const group = new THREE.Group();

  const stuccoMat = new THREE.MeshStandardMaterial({
    map: textures.wallMap,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.wallRoughness,
    color: 0xb8ae9e,
    roughness: 0.94,
    metalness: 0.0,
  });
  const trimConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xa3abb5,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.72,
    metalness: 0.06,
  });
  const baseSlateMat = new THREE.MeshStandardMaterial({
    color: 0x47505c,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.8,
    metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: 0xc98b5b,
    roughness: 0.68,
    metalness: 0.0,
  });
  // Signature glazed cobalt-blue ceramic roof tiles with curved normal map + clearcoat
  const blueRoofMat = new THREE.MeshPhysicalMaterial({
    map: textures.blueRoofTileMap,
    normalMap: textures.blueRoofTileNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.72,
    clearcoatRoughness: 0.2,
  });
  const blueRibMat = new THREE.MeshPhysicalMaterial({
    color: 0x2654a8,
    roughness: 0.24,
    metalness: 0.1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.18,
  });
  const whiteFasciaMat = new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.52 });
  const interiorBackMat = new THREE.MeshStandardMaterial({
    color: 0xfde2a8,
    emissive: 0xd97706,
    emissiveIntensity: 0.44,
    roughness: 0.62,
  });
  const glassPaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.1 });
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0xb87e3c,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.66,
    metalness: 0.0,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.75,
    roughness: 0.15,
  });

  // 1. Beveled concrete plinth slab
  const plinth = new THREE.Mesh(createBeveledBoxGeo(2.74, 0.15, 2.28, 0.05, 0.02), baseSlateMat);
  plinth.position.y = 0.075;
  plinth.receiveShadow = true;
  plinth.castShadow = castShadow;
  group.add(plinth);

  // 2. Lower masonry walls + base plinth trim
  const lowerBody = new THREE.Mesh(createBeveledBoxGeo(2.26, 1.06, 1.88, 0.04, 0.02), stuccoMat);
  lowerBody.position.y = 0.68;
  lowerBody.castShadow = castShadow;
  lowerBody.receiveShadow = true;
  group.add(lowerBody);

  const dadoTrim = new THREE.Mesh(createBeveledBoxGeo(2.32, 0.22, 1.94, 0.03, 0.015), baseSlateMat);
  dadoTrim.position.y = 0.25;
  group.add(dadoTrim);

  // 3. Corner masonry pillars + header + beveled timber window frame
  const postGeo = createBeveledBoxGeo(0.2, 1.46, 0.2, 0.025, 0.012);
  const postCoords: [number, number][] = [
    [-1.04, -0.85],
    [1.04, -0.85],
    [-1.04, 0.85],
    [1.04, 0.85],
  ];
  for (const [px, pz] of postCoords) {
    const post = new THREE.Mesh(postGeo, stuccoMat);
    post.position.set(px, 1.84, pz);
    post.castShadow = castShadow;
    group.add(post);
  }
  const winHeader = new THREE.Mesh(createBeveledBoxGeo(2.28, 0.28, 1.9, 0.03, 0.015), stuccoMat);
  winHeader.position.y = 2.44;
  group.add(winHeader);

  // Timber window frame surround & cross mullions
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.09), woodMat);
  frameTop.position.set(0, 2.26, 0.89);
  const frameBot = frameTop.clone();
  frameBot.position.y = 1.27;
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.04, 0.08), woodMat);
  mullion.position.set(0.22, 1.75, 0.9);
  const transBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.045, 0.07), woodMat);
  transBar.position.set(0, 1.92, 0.89);
  group.add(frameTop, frameBot, mullion, transBar);

  // 4. Warm lit interior with wood desk, vintage radio with green dial, thermos & logbook
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.18, 0.14), interiorBackMat);
  backWall.position.set(0, 1.78, -0.78);
  group.add(backWall);

  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.04, 1.54), glassPaneMat);
  sideWinL.position.set(-1.04, 1.74, 0);
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = 1.04;
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.02, 0.04), glassPaneMat);
  frontGlass.position.set(0, 1.75, 0.88);
  group.add(sideWinL, sideWinR, frontGlass);

  // Interior wooden counter desk + radio receiver + patrol logbook + thermos
  const innerDesk = new THREE.Mesh(createBeveledBoxGeo(1.52, 0.11, 0.58, 0.02, 0.01), woodMat);
  innerDesk.position.set(-0.18, 1.32, -0.34);
  group.add(innerDesk);
  const radioBox = new THREE.Mesh(
    createBeveledBoxGeo(0.34, 0.22, 0.22, 0.02, 0.01),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.3 })
  );
  radioBox.position.set(-0.38, 1.49, -0.38);
  const radioDial = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.06, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0x86efac,
      emissive: 0x22c55e,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  radioDial.position.set(-0.38, 1.5, -0.26);
  const logBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.03, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.72 })
  );
  logBook.position.set(0.18, 1.39, -0.32);
  logBook.rotation.y = 0.18;
  group.add(radioBox, radioDial, logBook);

  // Beveled window sill ledge + coffee mug
  const sill = new THREE.Mesh(createBeveledBoxGeo(2.36, 0.09, 2.02, 0.03, 0.015), trimConcreteMat);
  sill.position.y = 1.22;
  group.add(sill);

  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.15, 12), mugMat);
  mug.position.set(0.45, 1.34, 0.72);
  group.add(mug);

  // 5. Slanted Glazed Blue Ceramic Tile Roof + 3D Curved Tile Ribs + White Fascia
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 2.74, 0.08);
  roofGroup.rotation.x = 0.22;

  const roof = new THREE.Mesh(createBeveledBoxGeo(2.96, 0.15, 2.52, 0.03, 0.018), blueRoofMat);
  roof.castShadow = castShadow;
  roofGroup.add(roof);

  // 10 sculpted 3D corrugated ceramic tile ridges running along the roof slope
  const ribGeo = new THREE.CylinderGeometry(0.068, 0.074, 2.56, 8, 1, false, 0, Math.PI);
  ribGeo.rotateX(Math.PI / 2);
  for (let i = -4.5; i <= 4.5; i += 1) {
    const rib = new THREE.Mesh(ribGeo, blueRibMat);
    rib.position.set(i * 0.295, 0.075, 0);
    roofGroup.add(rib);
  }

  const fascia = new THREE.Mesh(createBeveledBoxGeo(3.02, 0.09, 2.58, 0.025, 0.012), whiteFasciaMat);
  fascia.position.y = -0.1;
  roofGroup.add(fascia);
  group.add(roofGroup);

  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.04, 10), blueRibMat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, 3.04, -1.06);
  group.add(ridge);

  // 6. Framed Enamel Signboards ("POS SATPAM" & "TAMU WAJIB LAPOR")
  const signFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.65,
  });
  const posSignFrame = new THREE.Mesh(createBeveledBoxGeo(1.82, 0.42, 0.08, 0.03, 0.012), signFrameMat);
  posSignFrame.position.set(0, 2.38, 1.37);
  const posSignMat = new THREE.MeshStandardMaterial({
    map: textures.posSignMap,
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.08,
  });
  const posSign = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.35, 0.05), posSignMat);
  posSign.position.set(0, 2.38, 1.395);
  group.add(posSignFrame, posSign);

  const laporSignMat = new THREE.MeshStandardMaterial({
    map: textures.laporSignMap,
    color: 0xe7e5e4,
    roughness: 0.58,
  });
  const laporSign = new THREE.Mesh(createBeveledBoxGeo(1.38, 0.25, 0.05, 0.02, 0.01), laporSignMat);
  laporSign.position.set(-0.22, 0.86, 0.96);
  group.add(laporSign);

  // 7. Bamboo kentongan tucked cleanly on right corner post
  const kentonganPivot = new THREE.Group();
  kentonganPivot.position.set(1.2, 2.32, 0.84);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), woodMat);
  rope.position.y = -0.11;
  kentonganPivot.add(rope);
  const kentonganBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.1, 0.54, 14),
    bambooMat
  );
  kentonganBody.position.y = -0.48;
  kentonganBody.castShadow = castShadow;
  kentonganPivot.add(kentonganBody);
  // Bamboo node rings
  for (const ny of [-0.3, -0.66]) {
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.012, 6, 14), woodMat);
    node.rotation.x = Math.PI / 2;
    node.position.y = ny;
    kentonganPivot.add(node);
  }
  const slit = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.26, 0.21),
    new THREE.MeshBasicMaterial({ color: 0x1c1108 })
  );
  slit.position.y = -0.48;
  kentonganPivot.add(slit);
  group.add(kentonganPivot);

  // 8. Hanging warm shade bulb INSIDE booth center
  const bulbPivot = new THREE.Group();
  bulbPivot.position.set(0.24, 2.38, 0.15);
  const wire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6),
    new THREE.MeshBasicMaterial({ color: 0x111827 })
  );
  wire.position.y = -0.14;
  bulbPivot.add(wire);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.12, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.26,
      metalness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  shade.position.y = -0.28;
  bulbPivot.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), bulbMat);
  bulb.position.y = -0.35;
  bulbPivot.add(bulb);

  const haloSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.lightHaloMap,
      color: 0xfef08a,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  haloSprite.scale.set(0.85, 0.85, 1);
  haloSprite.position.y = -0.35;
  bulbPivot.add(haloSprite);

  const coneMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.3, 16, 1, true),
    new THREE.MeshBasicMaterial({
      map: textures.lightConeMap,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  coneMesh.position.y = -0.98;
  bulbPivot.add(coneMesh);
  group.add(bulbPivot);

  // 9. Beveled warm timber wooden bench under front window
  for (const bz of [1.06, 1.18, 1.3]) {
    const plank = new THREE.Mesh(createBeveledBoxGeo(1.24, 0.055, 0.095, 0.015, 0.008), woodMat);
    plank.position.set(-0.22, 0.45, bz);
    plank.castShadow = castShadow;
    group.add(plank);
  }
  const legGeo = createBeveledBoxGeo(0.08, 0.42, 0.34, 0.015, 0.008);
  const legL = new THREE.Mesh(legGeo, woodMat);
  legL.position.set(-0.68, 0.21, 1.18);
  const legR = new THREE.Mesh(legGeo, woodMat);
  legR.position.set(0.24, 0.21, 1.18);
  group.add(legL, legR);

  return {
    group,
    kentonganPivot,
    bulbPivot,
    bulbMat,
    lightPos: new THREE.Vector3(0.24, 2.02, 0.35),
  };
}

export interface PortalGateRig {
  group: THREE.Group;
  armPivot: THREE.Group;
  energyFill: THREE.Mesh;
  energyMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
}

export function buildPortalGate(textures: RondaTextures, castShadow: boolean): PortalGateRig {
  const group = new THREE.Group();

  const yellowHousingMat = new THREE.MeshPhysicalMaterial({
    color: 0xeab308,
    roughness: 0.28,
    metalness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const blackHazardMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.58,
    metalness: 0.2,
  });
  const concretePadMat = new THREE.MeshStandardMaterial({
    map: textures.wallMap,
    normalMap: textures.wallNormal,
    color: 0x94a3b8,
    roughness: 0.88,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.22,
    metalness: 0.84,
  });
  const redCapMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.24,
    metalness: 0.35,
  });
  const barrierMat = new THREE.MeshPhysicalMaterial({
    map: textures.barrierMap,
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  // Chamfered concrete anchor pad
  const pad = new THREE.Mesh(createBeveledBoxGeo(0.88, 0.1, 0.78, 0.04, 0.015), concretePadMat);
  pad.position.set(0, 0.05, 0);
  pad.receiveShadow = true;
  group.add(pad);

  // Beveled industrial bright yellow portal pedestal housing + rounded crown cap
  const pedestal = new THREE.Mesh(createBeveledBoxGeo(0.62, 1.24, 0.54, 0.08, 0.025), yellowHousingMat);
  pedestal.position.set(0, 0.72, 0);
  pedestal.castShadow = castShadow;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  const topCrown = new THREE.Mesh(createBeveledBoxGeo(0.64, 0.14, 0.56, 0.08, 0.03), yellowHousingMat);
  topCrown.position.set(0, 1.38, 0);
  group.add(topCrown);

  // Side cooling louver vents
  for (const ly of [0.95, 1.05, 1.15]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.03, 0.26), blackHazardMat);
    vent.position.set(0, ly, 0);
    group.add(vent);
  }

  // Black hazard stripes on lower plinth
  const stripe1 = new THREE.Mesh(createBeveledBoxGeo(0.64, 0.09, 0.56, 0.04, 0.01), blackHazardMat);
  stripe1.position.set(0, 0.18, 0);
  const stripe2 = stripe1.clone();
  stripe2.position.y = 0.35;
  group.add(stripe1, stripe2);

  // Recessed Traffic-Light Indicator Module with hood visors
  const signalBox = new THREE.Mesh(createBeveledBoxGeo(0.25, 0.48, 0.09, 0.03, 0.01), blackHazardMat);
  signalBox.position.set(0, 0.78, 0.27);
  group.add(signalBox);

  const redLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xef4444,
      emissiveIntensity: 1.6,
      roughness: 0.18,
    })
  );
  redLed.position.set(0, 0.9, 0.31);
  group.add(redLed);

  const energyMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.9,
    roughness: 0.16,
  });
  const energyFill = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), energyMat);
  energyFill.position.set(0, 0.68, 0.31);
  group.add(energyFill);

  // Machined Metallic/Red Circular Pivot Hub + Mounting Bolts + Beveled Barrier Boom
  const hubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.16, 20), metalTrimMat);
  hubOuter.rotation.x = Math.PI / 2;
  hubOuter.position.set(0, 1.15, 0.34);
  const hubInner = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.19, 18), redCapMat);
  hubInner.rotation.x = Math.PI / 2;
  hubInner.position.set(0, 1.15, 0.34);
  group.add(hubOuter, hubInner);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6), metalTrimMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(Math.cos(a) * 0.165, 1.15 + Math.sin(a) * 0.165, 0.42);
    group.add(bolt);
  }

  const armPivot = new THREE.Group();
  armPivot.position.set(0, 1.15, 0.35);
  const arm = new THREE.Mesh(createBeveledBoxGeo(3.45, 0.16, 0.08, 0.03, 0.01), barrierMat);
  arm.position.set(1.52, 0, 0);
  arm.castShadow = castShadow;
  armPivot.add(arm);

  const rubberGuard = new THREE.Mesh(
    new THREE.BoxGeometry(3.38, 0.03, 0.09),
    blackHazardMat
  );
  rubberGuard.position.set(1.52, -0.08, 0);
  armPivot.add(rubberGuard);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), beaconMat);
  beacon.position.set(3.22, 0.12, 0);
  armPivot.add(beacon);
  group.add(armPivot);

  // Right-side beveled yellow-black striped bollard catcher
  const cPad = new THREE.Mesh(createBeveledBoxGeo(0.48, 0.08, 0.48, 0.03, 0.01), concretePadMat);
  cPad.position.set(3.05, 0.04, 0.15);
  group.add(cPad);
  for (let b = 0; b < 5; b++) {
    const band = new THREE.Mesh(
      createBeveledBoxGeo(0.32, 0.2, 0.32, 0.04, 0.012),
      b % 2 === 0 ? blackHazardMat : yellowHousingMat
    );
    band.position.set(3.05, 0.18 + b * 0.2, 0.15);
    band.castShadow = castShadow;
    group.add(band);
  }

  return { group, armPivot, energyFill, energyMat, beaconMat };
}

export interface PakSatpamRig {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  baton: THREE.Mesh;
  coffeeMug: THREE.Mesh;
  snotBubble: THREE.Mesh;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  labelAnchor: THREE.Vector3;
}

export function buildPakSatpam(textures: RondaTextures, castShadow: boolean): PakSatpamRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.6));

  // Pixar-style cloth sheen & warm realistic skin tones
  const navyMat = new THREE.MeshPhysicalMaterial({
    color: 0x223b66,
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.45,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0x6085c4),
  });
  const darkNavyMat = new THREE.MeshStandardMaterial({ color: 0x162745, roughness: 0.56 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1a2742, roughness: 0.78 });
  const bootMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0f17,
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe4a97e, roughness: 0.58 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xd98a64, roughness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.85 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.82 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x1c1410, roughness: 0.08, clearcoat: 1.0 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Sculpted capsule legs + leather boots with sole rim & toe cap
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.32, 8, 14);
  legGeo.translate(0, -0.24, 0);
  const legL = new THREE.Mesh(legGeo, pantMat);
  legL.position.set(-0.145, 0.58, 0);
  legL.castShadow = castShadow;
  const bootL = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.14, 8, 12), bootMat);
  bootL.rotation.x = Math.PI / 2;
  bootL.scale.set(1.12, 1.0, 0.84);
  bootL.position.set(0, -0.5, 0.05);
  const soleL = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.145, 6, 10), darkNavyMat);
  soleL.rotation.x = Math.PI / 2;
  soleL.scale.set(1.16, 1.02, 0.35);
  soleL.position.set(0, -0.545, 0.05);
  legL.add(bootL, soleL);

  const legR = new THREE.Mesh(legGeo, pantMat);
  legR.position.set(0.145, 0.58, 0);
  legR.castShadow = castShadow;
  legR.add(bootL.clone(), soleL.clone());
  group.add(legL, legR);

  // Sculpted organic Lathe torso silhouette (tapered chest & friendly belly)
  const body = new THREE.Group();
  body.position.y = 0.58;
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.04),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.33, 0.38),
    new THREE.Vector2(0.31, 0.62),
    new THREE.Vector2(0.23, 0.74),
    new THREE.Vector2(0.0, 0.76),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 20), navyMat);
  torso.scale.set(1.06, 1.0, 0.75);
  torso.castShadow = castShadow;
  body.add(torso);

  // Tailored collar & inner white shirt V-peek
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 8, 16), darkNavyMat);
  collar.rotation.x = Math.PI / 2 + 0.18;
  collar.position.set(0, 0.74, 0.02);
  const undershirt = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.14, 4),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 })
  );
  undershirt.rotation.x = Math.PI;
  undershirt.position.set(0, 0.68, 0.19);
  body.add(collar, undershirt);

  // Shirt pockets with beveled flaps & silver buttons
  const pocketGeo = createBeveledBoxGeo(0.13, 0.15, 0.04, 0.015, 0.006);
  const pocketL = new THREE.Mesh(pocketGeo, darkNavyMat);
  pocketL.position.set(-0.14, 0.48, 0.225);
  const pocketR = pocketL.clone();
  pocketR.position.x = 0.14;
  body.add(pocketL, pocketR);

  for (const by of [0.24, 0.4, 0.56]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), silverMat);
    btn.position.set(0, by, 0.245);
    body.add(btn);
  }

  // Walkie-talkie (HT) clipped to left chest
  const htBody = new THREE.Mesh(
    createBeveledBoxGeo(0.075, 0.15, 0.05, 0.012, 0.005),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.25 })
  );
  htBody.position.set(-0.24, 0.56, 0.21);
  const htAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.14, 6), bootMat);
  htAnt.position.set(-0.25, 0.69, 0.21);
  body.add(htBody, htAnt);

  // Utility belt & brushed silver/gold buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.335, 0.11, 20), bootMat);
  belt.scale.set(1.06, 1, 0.76);
  belt.position.y = 0.09;
  body.add(belt);
  const buckle = new THREE.Mesh(createBeveledBoxGeo(0.14, 0.11, 0.05, 0.015, 0.008), silverMat);
  buckle.position.set(0, 0.09, 0.245);
  body.add(buckle);

  // Shield badge & navy epaulets
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.032, 8), goldMat);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0.15, 0.57, 0.24);
  body.add(badge);
  const epGeo = createBeveledBoxGeo(0.15, 0.045, 0.2, 0.015, 0.006);
  const epL = new THREE.Mesh(epGeo, darkNavyMat);
  epL.position.set(-0.25, 0.74, 0);
  const epR = epL.clone();
  epR.position.x = 0.25;
  body.add(epL, epR);

  // Tapered sleeves + skin forearms + articulated thumb hands
  const sleeveGeo = new THREE.CapsuleGeometry(0.095, 0.14, 6, 10);
  sleeveGeo.translate(0, -0.1, 0);
  const forearmGeo = new THREE.CapsuleGeometry(0.072, 0.16, 6, 10);
  forearmGeo.translate(0, -0.28, 0);

  const armL = new THREE.Group();
  armL.position.set(-0.4, 0.66, 0);
  const sleeveL = new THREE.Mesh(sleeveGeo, navyMat);
  sleeveL.castShadow = castShadow;
  const forearmL = new THREE.Mesh(forearmGeo, skinMat);
  forearmL.castShadow = castShadow;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat);
  handL.position.y = -0.43;
  const thumbL = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.045, 4, 6), skinMat);
  thumbL.position.set(0.065, -0.41, 0.055);
  thumbL.rotation.z = -0.5;
  armL.add(sleeveL, forearmL, handL, thumbL);
  body.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.4, 0.66, 0);
  const sleeveR = new THREE.Mesh(sleeveGeo, navyMat);
  sleeveR.castShadow = castShadow;
  const forearmR = new THREE.Mesh(forearmGeo, skinMat);
  forearmR.castShadow = castShadow;
  const handR = handL.clone();
  const thumbR = thumbL.clone();
  thumbR.position.x = -0.065;
  thumbR.rotation.z = 0.5;
  armR.add(sleeveR, forearmR, handR, thumbR);

  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.52, 12), bootMat);
  baton.position.set(0, -0.42, 0.2);
  baton.rotation.x = Math.PI * 0.4;
  baton.castShadow = castShadow;
  armR.add(baton);

  const coffeeMug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.085, 0.2, 14),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.22 })
  );
  coffeeMug.position.set(0, -0.4, 0.22);
  coffeeMug.visible = false;
  armR.add(coffeeMug);
  body.add(armR);

  // Neck + sculpted expressive Pixar-style head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.15, 14), skinMat);
  neck.position.y = 0.8;
  body.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.88;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), skinMat);
  skull.scale.set(1.03, 1.0, 0.96);
  skull.position.y = 0.27;
  skull.castShadow = castShadow;
  head.add(skull);

  // Subtle warm cheeks, ears & sculpted nose
  const cheekGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.scale.set(1.1, 0.85, 0.55);
  cheekL.position.set(-0.17, 0.21, 0.245);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.17;
  const earGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.65, 1.05, 0.85);
  earL.position.set(-0.315, 0.25, 0);
  const earR = earL.clone();
  earR.position.x = 0.315;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), blushMat);
  nose.scale.set(0.98, 0.88, 1.12);
  nose.position.set(0, 0.225, 0.315);
  head.add(cheekL, cheekR, earL, earR, nose);

  // Sculpted mustache & expressive arched eyebrows
  const stacheL = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.115, 6, 10), hairMat);
  stacheL.position.set(-0.078, 0.155, 0.305);
  stacheL.rotation.z = Math.PI * 0.43;
  const stacheR = stacheL.clone();
  stacheR.position.x = 0.078;
  stacheR.rotation.z = -Math.PI * 0.43;
  head.add(stacheL, stacheR);

  const browGeo = new THREE.CapsuleGeometry(0.018, 0.08, 4, 8);
  browGeo.rotateZ(Math.PI / 2);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(-0.11, 0.365, 0.282);
  browL.rotation.z = 0.08;
  const browR = browL.clone();
  browR.position.x = 0.11;
  browR.rotation.z = -0.08;
  head.add(browL, browR);

  // Pixar-style eyes: sclera + glossy dark iris + crisp white catchlights
  const eyeGeo = new THREE.SphereGeometry(0.056, 12, 10);
  const irisGeo = new THREE.SphereGeometry(0.038, 12, 10);
  const catchGeo = new THREE.SphereGeometry(0.013, 8, 6);

  const eyeL = new THREE.Mesh(eyeGeo, scleraMat);
  eyeL.scale.set(1.0, 1.05, 0.68);
  eyeL.position.set(-0.108, 0.285, 0.275);
  const irisL = new THREE.Mesh(irisGeo, irisMat);
  irisL.position.set(0, 0, 0.032);
  const catchL = new THREE.Mesh(catchGeo, catchlightMat);
  catchL.position.set(0.014, 0.016, 0.032);
  irisL.add(catchL);
  eyeL.add(irisL);

  const eyeR = new THREE.Mesh(eyeGeo, scleraMat);
  eyeR.scale.set(1.0, 1.05, 0.68);
  eyeR.position.set(0.108, 0.285, 0.275);
  const irisR = irisL.clone();
  eyeR.add(irisR);
  head.add(eyeL, eyeR);

  // Peaked security cap (topi pet) with glossy visor & metallic emblem
  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.19, 20), darkNavyMat);
  capCrown.position.y = 0.57;
  head.add(capCrown);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.055, 20), silverMat);
  capBand.position.y = 0.48;
  head.add(capBand);
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.36, 0.038, 18, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
    bootMat
  );
  visor.position.set(0, 0.46, 0.11);
  head.add(visor);
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.028, 8), goldMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 0.58, 0.325);
  head.add(emblem);

  // Sleeping snot bubble
  const snotBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
      roughness: 0.08,
      clearcoat: 1.0,
    })
  );
  snotBubble.position.set(0.12, 0.19, 0.36);
  snotBubble.visible = false;
  head.add(snotBubble);

  body.add(head);
  group.add(body);

  return {
    group,
    body,
    head,
    armR,
    armL,
    legL,
    legR,
    baton,
    coffeeMug,
    snotBubble,
    eyeL,
    eyeR,
    labelAnchor: new THREE.Vector3(0, 2.38, 0),
  };
}

export interface ResidentRig {
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  umbrella: THREE.Group;
  vipCrown: THREE.Group;
}

export function buildResident3D(
  outfit: ResidentOutfit,
  textures: RondaTextures,
  seed: number,
  castShadow: boolean
): ResidentRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.45));

  const skinColors = [0xf0c298, 0xe2ac80, 0xd49669, 0xf3cca8];
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColors[seed % skinColors.length],
    roughness: 0.68,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1916, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });

  const bodyColor =
    outfit === 'ojol'
      ? 0x16a34a
      : outfit === 'sarung'
        ? 0xf1f5f9
        : outfit === 'daster'
          ? 0xe11d48
          : outfit === 'hoodie'
            ? 0x4338ca
            : [0xd96b43, 0x248277, 0xd9a441, 0x3b6998][seed % 4];
  const lowerColor = outfit === 'daster' ? 0x9f1239 : 0x334155;

  const topMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.78 });
  const lowMat =
    outfit === 'sarung'
      ? new THREE.MeshStandardMaterial({ map: textures.sarungMap, color: 0xffffff, roughness: 0.85 })
      : new THREE.MeshStandardMaterial({ color: lowerColor, roughness: 0.84 });

  const legGeo = new THREE.CapsuleGeometry(0.085, 0.28, 6, 12);
  legGeo.translate(0, -0.21, 0);
  const legL = new THREE.Mesh(legGeo, lowMat);
  legL.position.set(-0.115, 0.46, 0);
  const shoeL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.11, 6, 10), shoeMat);
  shoeL.rotation.x = Math.PI / 2;
  shoeL.scale.set(1.1, 1.0, 0.78);
  shoeL.position.set(0, -0.42, 0.04);
  legL.add(shoeL);

  const legR = new THREE.Mesh(legGeo, lowMat);
  legR.position.set(0.115, 0.46, 0);
  legR.add(shoeL.clone());
  group.add(legL, legR);

  const body = new THREE.Group();
  body.position.y = 0.46;

  if (outfit === 'sarung' || outfit === 'daster') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.46, 16), lowMat);
    skirt.position.y = 0.04;
    body.add(skirt);
  }

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.58, 16), topMat);
  torso.scale.set(1.06, 1, 0.72);
  torso.position.y = 0.34;
  torso.castShadow = castShadow;
  body.add(torso);

  if (outfit === 'ojol') {
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.252, 0.255, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35 })
    );
    stripe.scale.set(1.06, 1, 0.73);
    stripe.position.y = 0.31;
    body.add(stripe);
  } else if (outfit === 'hoodie' || seed % 3 === 0) {
    const pack = new THREE.Mesh(
      createBeveledBoxGeo(0.32, 0.4, 0.16, 0.04, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 })
    );
    pack.position.set(0, 0.36, -0.22);
    body.add(pack);
  }

  const armGeo = new THREE.CapsuleGeometry(0.07, 0.26, 6, 10);
  armGeo.translate(0, -0.17, 0);
  const armL = new THREE.Mesh(armGeo, topMat);
  armL.position.set(-0.31, 0.56, 0);
  const rHandGeo = new THREE.SphereGeometry(0.068, 8, 8);
  const rHandL = new THREE.Mesh(rHandGeo, skinMat);
  rHandL.position.y = -0.33;
  armL.add(rHandL);

  const armR = new THREE.Mesh(armGeo, topMat);
  armR.position.set(0.31, 0.56, 0);
  armR.add(rHandL.clone());
  body.add(armL, armR);

  // Small plastic kresek bag in hand for some late-night snack buyers
  if (seed % 2 === 1 && outfit !== 'ojol') {
    const kresek = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({
        color: seed % 4 === 1 ? 0xef4444 : 0xf8fafc,
        roughness: 0.38,
      })
    );
    kresek.scale.set(0.85, 1.25, 0.75);
    kresek.position.set(0, -0.38, 0.04);
    armR.add(kresek);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.12, 10), skinMat);
  neck.position.y = 0.67;
  body.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), skinMat);
  head.position.y = 0.87;
  head.castShadow = castShadow;
  // Expressive eyes + catchlights & small nose
  const rNose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), skinMat);
  rNose.position.set(0, -0.02, 0.235);
  const rEyeMat = new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.1, clearcoat: 1.0 });
  const rEyeGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const rEyeL = new THREE.Mesh(rEyeGeo, rEyeMat);
  rEyeL.position.set(-0.08, 0.02, 0.215);
  const rCatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.01, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  rCatch.position.set(0.01, 0.012, 0.025);
  rEyeL.add(rCatch);
  const rEyeR = rEyeL.clone();
  rEyeR.position.x = 0.08;
  head.add(rNose, rEyeL, rEyeR);
  body.add(head);

  if (outfit === 'ojol') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
      new THREE.MeshPhysicalMaterial({
        color: 0x15803d,
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 0.92,
      })
    );
    helmet.position.y = 0.88;
    body.add(helmet);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.265, 0.265, 0.12, 14, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.08,
        clearcoat: 1,
        side: THREE.DoubleSide,
      })
    );
    visor.position.set(0, 0.88, 0.03);
    body.add(visor);
  } else if (outfit === 'sarung') {
    const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.16, 16), hairMat);
    peci.position.y = 1.1;
    body.add(peci);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.252, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.y = 0.89;
    body.add(hair);
  }

  // Folded-in toggleable rain umbrella (shown automatically during rain)
  const umbrella = new THREE.Group();
  const umbColor = [0x0ea5e9, 0xf43f5e, 0xfbbf24, 0x10b981, 0x8b5cf6][seed % 5];
  const umbPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.72, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 })
  );
  umbPole.position.set(0.24, 1.08, 0.14);
  const umbCanopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.44),
    new THREE.MeshStandardMaterial({
      color: umbColor,
      roughness: 0.45,
      side: THREE.DoubleSide,
    })
  );
  umbCanopy.position.set(0.12, 1.24, 0.08);
  umbrella.add(umbPole, umbCanopy);
  umbrella.visible = false;
  body.add(umbrella);

  // Golden VIP Sultan crown & subtle halo ring (shown for Top 3 Sultan donors)
  const vipCrown = new THREE.Group();
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.88,
  });
  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.1, 6), crownMat);
  crownBand.position.y = 1.26;
  const gemMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 4), crownMat);
    tip.position.set(Math.cos(a) * 0.14, 1.35, Math.sin(a) * 0.14);
    vipCrown.add(tip);
  }
  const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 6, 18), gemMat);
  crownHalo.rotation.x = Math.PI / 2;
  crownHalo.position.y = 1.38;
  vipCrown.add(crownBand, crownHalo);
  vipCrown.visible = false;
  body.add(vipCrown);

  group.add(body);
  return { group, body, legL, legR, armL, armR, umbrella, vipCrown };
}

export interface NasgorCartRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export function buildNasgorCart3D(textures: RondaTextures, castShadow: boolean): NasgorCartRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 1.4));

  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.55, metalness: 0.1 });
  const woodFrameMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    color: 0xb45309,
    roughness: 0.76,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.85 });
  const lpgMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.38, metalness: 0.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.84,
    roughness: 0.12,
    clearcoat: 0.9,
  });

  // Cart base box + lower gas tank rack
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.9, 1.02), blueMat);
  cartBody.position.y = 0.85;
  cartBody.castShadow = castShadow;
  group.add(cartBody);

  // Authentic green 3kg LPG cylinder ("gas melon") mounted on side rack
  const lpgBody = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 14), lpgMat);
  lpgBody.position.set(0.95, 0.58, 0.32);
  const lpgCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.08, 12), lpgMat);
  lpgCollar.position.set(0.95, 0.78, 0.32);
  group.add(lpgBody, lpgCollar);

  // Sign panel front
  const signMat = new THREE.MeshStandardMaterial({
    map: textures.nasgorSignMap,
    color: 0xffffff,
    roughness: 0.48,
  });
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 0.68), signMat);
  signFront.position.set(0, 0.86, 0.525);
  group.add(signFront);

  // Illuminated glass showcase + stainless corner posts
  const glassBox = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.72, 0.88), glassMat);
  glassBox.position.y = 1.66;
  group.add(glassBox);

  // Slanted awning roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.13, 1.26), woodFrameMat);
  roof.position.y = 2.1;
  roof.castShadow = castShadow;
  group.add(roof);

  // Hanging lantern bulb inside showcase
  const cartBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  cartBulb.position.set(0.2, 1.92, 0);
  group.add(cartBulb);

  // Wok & exhaust stove on side
  const wok = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.35,
      metalness: 0.7,
      side: THREE.DoubleSide,
    })
  );
  wok.position.set(-0.62, 1.48, 0.32);
  group.add(wok);

  // Spoked bicycle wheels
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.TorusGeometry(0.35, 0.06, 8, 18);
  const spokeGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.66, 6);
  for (const wx of [-0.62, 0.68]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, 0.39, 0.52);
    const s1 = new THREE.Mesh(spokeGeo, rimMat);
    const s2 = new THREE.Mesh(spokeGeo, rimMat);
    s2.rotation.z = Math.PI / 2;
    const s3 = new THREE.Mesh(spokeGeo, rimMat);
    s3.rotation.z = Math.PI / 4;
    wheel.add(s1, s2, s3);
    group.add(wheel);
    wheels.push(wheel);
  }

  // Abang Nasgor vendor behind cart
  const vendor = new THREE.Group();
  vendor.position.set(1.42, 0, 0);
  const vTorso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 0.34, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.72 })
  );
  vTorso.position.y = 0.84;
  vTorso.castShadow = castShadow;
  const vLegs = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.52, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
  );
  vLegs.position.y = 0.26;
  const vHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xe6ae82, roughness: 0.68 })
  );
  vHead.position.y = 1.38;
  const vCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.75 })
  );
  vCap.position.y = 1.56;
  vendor.add(vTorso, vLegs, vHead, vCap);
  group.add(vendor);

  return { group, wheels };
}

export function buildFightingCats3D(textures: RondaTextures): { group: THREE.Group; spinCore: THREE.Group } {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.92));

  const spinCore = new THREE.Group();
  spinCore.position.y = 0.66;

  const dustMat = new THREE.MeshStandardMaterial({
    color: 0xeae2d1,
    roughness: 0.96,
    transparent: true,
    opacity: 0.86,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.34 + (i % 2) * 0.08, 10, 8), dustMat);
    puff.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.18, Math.sin(a) * 0.34);
    spinCore.add(puff);
  }

  const makeCat = (color: number, ox: number) => {
    const cat = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.68 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.22, 6, 10), mat);
    body.rotation.z = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), mat);
    head.position.set(0.22, 0.12, 0.08);
    const earGeo = new THREE.ConeGeometry(0.08, 0.18, 4);
    const earL = new THREE.Mesh(earGeo, mat);
    earL.position.set(0.16, 0.32, 0.14);
    const earR = earL.clone();
    earR.position.z = 0.02;
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.26, 4, 8), mat);
    tail.position.set(-0.26, 0.22, 0);
    tail.rotation.z = 0.6;
    cat.add(body, head, earL, earR, tail);
    cat.position.set(ox, 0.14, 0.22);
    return cat;
  };

  spinCore.add(makeCat(0xea580c, -0.26));
  spinCore.add(makeCat(0x1f2937, 0.26));
  group.add(spinCore);
  return { group, spinCore };
}

export function buildPocong3D(textures: RondaTextures, castShadow: boolean): THREE.Group {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.44));

  const shroudMat = new THREE.MeshStandardMaterial({
    color: 0xeff4fa,
    emissive: 0x1e293b,
    emissiveIntensity: 0.16,
    roughness: 0.92,
  });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  // Sculpted kain kafan silhouette via LatheGeometry
  const pts = [
    new THREE.Vector2(0.12, 0.0),
    new THREE.Vector2(0.19, 0.22),
    new THREE.Vector2(0.14, 0.32),
    new THREE.Vector2(0.28, 0.62),
    new THREE.Vector2(0.21, 0.78),
    new THREE.Vector2(0.32, 1.06),
    new THREE.Vector2(0.24, 1.38),
    new THREE.Vector2(0.1, 1.52),
    new THREE.Vector2(0.16, 1.68),
    new THREE.Vector2(0.0, 1.78),
  ];
  const shroudGeo = new THREE.LatheGeometry(pts, 18);
  const shroud = new THREE.Mesh(shroudGeo, shroudMat);
  shroud.castShadow = castShadow;
  group.add(shroud);

  // Rope ties at head, waist, and knees
  const knotTie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 6, 14), tieMat);
  knotTie.rotation.x = Math.PI / 2;
  knotTie.position.y = 1.52;
  const waistTie = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 6, 14), tieMat);
  waistTie.rotation.x = Math.PI / 2;
  waistTie.position.y = 0.78;
  const kneeTie = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 14), tieMat);
  kneeTie.rotation.x = Math.PI / 2;
  kneeTie.position.y = 0.32;
  group.add(knotTie, waistTie, kneeTie);

  // Shadowed cute-spooky face
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 })
  );
  face.position.set(0, 1.19, 0.16);
  const eyeGeo = new THREE.SphereGeometry(0.04, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, darkMat);
  eyeL.position.set(-0.07, 1.21, 0.33);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.07;
  group.add(face, eyeL, eyeR);

  return group;
}

export function buildHouse3D(
  width: number,
  height: number,
  depth: number,
  wallColor: number,
  roofColor: number,
  litWindows: boolean[],
  textures?: RondaTextures,
  hasPorchDoor = false,
  hasBrickAccent = false
): THREE.Group {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures?.wallMap,
    normalMap: textures?.wallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures?.wallRoughness,
    color: wallColor,
    roughness: 0.92,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures?.roofTileMap,
    normalMap: textures?.roofTileNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    color: roofColor,
    roughness: 0.68,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.65 });
  const woodTrimMat = new THREE.MeshStandardMaterial({
    map: textures?.woodMap,
    normalMap: textures?.woodNormal,
    color: 0x854d2b,
    roughness: 0.68,
  });
  const litMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    roughness: 0.24,
  });
  const darkWinMat = new THREE.MeshPhysicalMaterial({
    color: 0x162033,
    roughness: 0.14,
    clearcoat: 0.9,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  base.position.y = height / 2;
  group.add(base);

  // Brick accent column on left corner with mortar normal map
  if (hasBrickAccent && textures?.brickMap) {
    const brickPillar = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.24, height * 0.56, depth + 0.06),
      new THREE.MeshStandardMaterial({
        map: textures.brickMap,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.88,
      })
    );
    brickPillar.position.set(-width * 0.34, height * 0.28, 0.02);
    group.add(brickPillar);
  }

  // Steep pitched terracotta shingle roof + crisp beveled white eaves & ridge cap
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(width, depth) * 0.86, 2.08, 4),
    roofMat
  );
  roof.position.y = height + 1.0;
  roof.rotation.y = Math.PI / 4;
  group.add(roof);

  const eaves = new THREE.Mesh(
    createBeveledBoxGeo(width + 0.36, 0.13, depth + 0.36, 0.02, 0.012),
    trimMat
  );
  eaves.position.y = height - 0.04;
  group.add(eaves);

  // Concrete porch canopy over front lower floor
  const canopy = new THREE.Mesh(
    createBeveledBoxGeo(width * 0.78, 0.13, 0.74, 0.02, 0.012),
    trimMat
  );
  canopy.position.set(0, 2.28, depth / 2 + 0.32);
  group.add(canopy);

  // Outdoor AC condenser box with fan grille
  const acUnit = new THREE.Mesh(createBeveledBoxGeo(0.56, 0.38, 0.26, 0.02, 0.01), trimMat);
  acUnit.position.set(-width * 0.34, 3.05, depth / 2 + 0.13);
  group.add(acUnit);
  const acFan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
  );
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(-width * 0.38, 3.05, depth / 2 + 0.26);
  group.add(acFan);

  // Recessed framed windows with projecting sills, cross-mullions & warm porch sconce
  const cols = 2;
  const rows = height > 3.6 ? 2 : 1;
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = (c === 0 ? -1 : 1) * (width * 0.24);
      const wy = 1.4 + r * 1.6;
      if (hasPorchDoor && r === 0 && c === 0) {
        const doorFrame = new THREE.Mesh(
          createBeveledBoxGeo(0.88, 1.88, 0.08, 0.02, 0.01),
          trimMat
        );
        doorFrame.position.set(wx, 0.96, depth / 2 + 0.02);
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.74, 0.1), woodTrimMat);
        door.position.set(wx, 0.92, depth / 2 + 0.03);
        const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), litMat);
        sconce.position.set(wx + 0.52, 1.55, depth / 2 + 0.07);
        group.add(doorFrame, door, sconce);
      } else {
        const frame = new THREE.Mesh(
          createBeveledBoxGeo(0.84, 0.9, 0.07, 0.015, 0.008),
          trimMat
        );
        frame.position.set(wx, wy, depth / 2 + 0.02);
        const winSill = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.16), trimMat);
        winSill.position.set(wx, wy - 0.46, depth / 2 + 0.05);
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.74, 0.09),
          litWindows[idx] ? litMat : darkWinMat
        );
        win.position.set(wx, wy, depth / 2 + 0.03);
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.74, 0.11), trimMat);
        barV.position.set(wx, wy, depth / 2 + 0.035);
        const barH = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.11), trimMat);
        barH.position.set(wx, wy, depth / 2 + 0.035);
        group.add(frame, winSill, win, barV, barH);
      }
      idx += 1;
    }
  }
  return group;
}

export function buildTropicalTree3D(scale = 1, tint = 0x224c3e): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b281d, roughness: 0.92 });
  const leafDark = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.85, flatShading: true });
  const leafMid = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tint).offsetHSL(0.01, 0.04, 0.04),
    roughness: 0.82,
    flatShading: true,
  });
  const leafLight = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tint).offsetHSL(-0.01, 0.05, 0.07),
    roughness: 0.78,
    flatShading: true,
  });

  // Organic slightly curved trunk + natural limb forks
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.06, 1.15, 0.04),
    new THREE.Vector3(0.04, 2.35, -0.02),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.2, 8, false), trunkMat);
  group.add(trunk);

  const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.15, 8), trunkMat);
  forkL.position.set(-0.32, 2.2, 0.05);
  forkL.rotation.z = 0.48;
  const forkR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.05, 8), trunkMat);
  forkR.position.set(0.32, 2.15, -0.05);
  forkR.rotation.z = -0.48;
  group.add(forkL, forkR);

  // Rich multi-lobed organic faceted canopy (12 varied leaf puffs instead of 5 smooth spheres)
  const puffs: [number, number, number, number, number][] = [
    [0, 3.05, 0, 0.92, 0],
    [-0.78, 2.55, 0.26, 0.72, 1],
    [0.8, 2.6, -0.2, 0.7, 2],
    [0.14, 2.48, 0.56, 0.66, 1],
    [-0.28, 3.35, -0.25, 0.64, 2],
    [0.42, 3.15, 0.32, 0.62, 1],
    [-0.48, 2.95, -0.42, 0.6, 0],
    [0.62, 2.42, 0.38, 0.56, 2],
    [-0.95, 2.35, -0.18, 0.54, 0],
    [0.05, 3.55, 0.08, 0.55, 2],
  ];
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  for (const [cx, cy, cz, cr, matIdx] of puffs) {
    const mat = matIdx === 0 ? leafDark : matIdx === 1 ? leafMid : leafLight;
    const c = new THREE.Mesh(puffGeo, mat);
    c.scale.set(cr * 1.12, cr * 0.84, cr * 1.05);
    c.position.set(cx, cy, cz);
    c.rotation.set(cx * 0.8, cy * 0.5, cz * 0.7);
    group.add(c);
  }

  group.scale.setScalar(scale);
  return group;
}

export function buildStreetLamp3D(textures?: RondaTextures): { group: THREE.Group; lightPos: THREE.Vector3 } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.36, metalness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 2.2,
    roughness: 0.14,
  });

  // Ribbed cast-iron base plinth + decorative collar + tapered shaft
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.36, 14), poleMat);
  baseFlange.position.y = 0.18;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 8, 14), poleMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.38;
  group.add(baseFlange, collar);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 4.9, 12), poleMat);
  post.position.y = 2.55;
  group.add(post);

  // Curved gooseneck arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.8, 0),
    new THREE.Vector3(-0.32, 5.05, 0),
    new THREE.Vector3(-0.85, 4.95, 0),
    new THREE.Vector3(-1.05, 4.78, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 14, 0.045, 8, false), poleMat);
  group.add(arm);

  // Beveled luminaire hood + glowing lamp lens
  const hood = new THREE.Mesh(createBeveledBoxGeo(0.44, 0.11, 0.28, 0.03, 0.015), poleMat);
  hood.position.set(-1.06, 4.78, 0);
  group.add(hood);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bulbMat);
  bulb.position.set(-1.06, 4.71, 0);
  bulb.scale.set(1.3, 0.55, 0.95);
  group.add(bulb);

  if (textures) {
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.lightHaloMap,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.45, 1.45, 1);
    halo.position.set(-1.06, 4.68, 0);
    group.add(halo);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 3.7, 22, 1, true),
      new THREE.MeshBasicMaterial({
        map: textures.lightConeMap,
        color: 0xfde68a,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    cone.position.set(-1.06, 2.85, 0);
    group.add(cone);
  }

  return { group, lightPos: new THREE.Vector3(-1.06, 4.5, 0) };
}

export function buildPottedPlant3D(): THREE.Group {
  const group = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0x8f4328, roughness: 0.85 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x261c15, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.65 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.36, 14), potMat);
  pot.position.y = 0.18;
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 6, 14), potMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.35;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), soilMat);
  soil.position.y = 0.35;
  group.add(pot, potRim, soil);

  for (let i = 0; i < 8; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.44 + (i % 3) * 0.08, 5), leafMat);
    const a = (i / 8) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.075, 0.54, Math.sin(a) * 0.075);
    blade.rotation.z = -Math.cos(a) * 0.26;
    blade.rotation.x = Math.sin(a) * 0.26;
    group.add(blade);
  }
  return group;
}

export interface MalingRig {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  sack: THREE.Group;
}

export function buildMalingAyam3D(textures: RondaTextures, castShadow: boolean): MalingRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.58));

  const darkCloth = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.72 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.92 });
  const combMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.46, 6, 12), darkCloth);
  body.position.y = 0.84;
  body.rotation.x = 0.28; // sneaky hunch
  body.castShadow = castShadow;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), darkCloth);
  head.position.set(0, 1.38, 0.12);
  head.castShadow = castShadow;
  // Balaclava eye slit
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), skinMat);
  slit.position.set(0, 1.39, 0.3);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
  eL.position.set(-0.06, 1.39, 0.34);
  const eR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
  eR.position.set(0.06, 1.39, 0.34);
  group.add(head, slit, eL, eR);

  // Chicken sack slung over shoulder with flapping chicken head peeking out
  const sack = new THREE.Group();
  sack.position.set(-0.22, 1.08, -0.18);
  const bagMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), sackMat);
  bagMesh.scale.set(0.95, 1.25, 0.9);
  const cHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
  cHead.position.set(-0.04, 0.34, 0.05);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.08), combMat);
  comb.position.set(-0.04, 0.43, 0.05);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(-0.04, 0.33, 0.14);
  sack.add(bagMesh, cHead, comb, beak);
  group.add(sack);

  const makeLeg = (x: number): THREE.Group => {
    const lg = new THREE.Group();
    lg.position.set(x, 0.48, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.44, 8), darkCloth);
    leg.position.y = -0.22;
    const shoe = new THREE.Mesh(createBeveledBoxGeo(0.14, 0.1, 0.24, 0.03, 0.015), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
    shoe.position.set(0, -0.44, 0.05);
    lg.add(leg, shoe);
    return lg;
  };
  const legL = makeLeg(-0.12);
  const legR = makeLeg(0.12);
  group.add(legL, legR);

  return { group, legL, legR, sack };
}

export interface MotorBikeRig {
  group: THREE.Group;
  wheelF: THREE.Mesh;
  wheelR: THREE.Mesh;
  exhaustPos: THREE.Vector3;
}

export function buildMotorBrong3D(
  textures: RondaTextures,
  castShadow: boolean,
  variant: 'brong' | 'ojol' = 'brong'
): MotorBikeRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.92));

  const isOjol = variant === 'ojol';
  const bodyColor = isOjol ? 0x15803d : 0xdc2626;
  const accentColor = isOjol ? 0x22c55e : 0xfacc15;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.65, metalness: 0.4 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
  });

  // Wheels oriented along X axis (bike drives toward -X by default)
  const wheelGeo = new THREE.TorusGeometry(0.24, 0.075, 8, 18);
  const rimGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12);
  rimGeo.rotateX(Math.PI / 2);

  const wheelF = new THREE.Mesh(wheelGeo, tyreMat);
  wheelF.position.set(-0.58, 0.32, 0);
  wheelF.add(new THREE.Mesh(rimGeo, rimMat));

  const wheelR = new THREE.Mesh(wheelGeo, tyreMat);
  wheelR.position.set(0.56, 0.32, 0);
  wheelR.add(new THREE.Mesh(rimGeo, rimMat));
  group.add(wheelF, wheelR);

  // Chassis & fairing
  const deck = new THREE.Mesh(createBeveledBoxGeo(1.05, 0.26, 0.34, 0.06, 0.02), bodyMat);
  deck.position.set(0, 0.56, 0);
  deck.castShadow = castShadow;
  const frontShield = new THREE.Mesh(createBeveledBoxGeo(0.28, 0.62, 0.38, 0.06, 0.02), bodyMat);
  frontShield.position.set(-0.42, 0.78, 0);
  frontShield.rotation.z = -0.22;
  frontShield.castShadow = castShadow;
  const seat = new THREE.Mesh(createBeveledBoxGeo(0.68, 0.12, 0.3, 0.04, 0.02), darkMat);
  seat.position.set(0.22, 0.74, 0);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 8), darkMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.36, 1.08, 0);
  group.add(deck, frontShield, seat, handleBar);

  // Oversized racing exhaust ("knalpot brong")
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(isOjol ? 0.045 : 0.072, isOjol ? 0.038 : 0.055, 0.64, 10),
    rimMat
  );
  exhaust.rotation.z = Math.PI / 2 - 0.18;
  exhaust.position.set(0.52, 0.42, 0.2);
  group.add(exhaust);

  // Headlight + volumetric beam cone
  const hLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), headlightMat);
  hLamp.position.set(-0.56, 0.88, 0);
  const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.18), taillightMat);
  tLamp.position.set(0.58, 0.72, 0);
  group.add(hLamp, tLamp);

  const beamCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 3.2, 16, 1, true),
    new THREE.MeshBasicMaterial({
      map: textures.lightConeMap,
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beamCone.rotation.z = -Math.PI / 2 + 0.12;
  beamCone.position.set(-2.1, 0.68, 0);
  group.add(beamCone);

  // Rider wearing helmet & jacket
  const riderMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.75 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.4, 6, 10), riderMat);
  torso.position.set(0.08, 1.12, 0);
  torso.rotation.z = 0.2;
  torso.castShadow = castShadow;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 12),
    new THREE.MeshPhysicalMaterial({
      color: isOjol ? 0x16a34a : 0x0f172a,
      roughness: 0.22,
      clearcoat: 0.9,
    })
  );
  helmet.position.set(0.02, 1.56, 0);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.11, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 })
  );
  visor.position.set(-0.14, 1.56, 0);
  group.add(torso, helmet, visor);

  return { group, wheelF, wheelR, exhaustPos: new THREE.Vector3(0.82, 0.46, 0.2) };
}

export interface HansipRig {
  group: THREE.Group;
  head: THREE.Group;
  armR: THREE.Group;
}

/** Friendly co-host Bang Hansip / Pak RT sitting near Pos Satpam with hot coffee */
export function buildBangHansip3D(textures: RondaTextures, castShadow: boolean): HansipRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.56));

  const hansipGreen = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.78 });
  const darkPants = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfa274, roughness: 0.65 });
  const sarungMat = new THREE.MeshStandardMaterial({
    map: textures.sarungMap,
    color: 0xffffff,
    roughness: 0.88,
  });

  // Seated legs & flip-flops
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.26, 5, 10);
  const legL = new THREE.Mesh(legGeo, darkPants);
  legL.position.set(-0.12, 0.34, 0.18);
  legL.rotation.x = Math.PI / 2 - 0.15;
  const legR = legL.clone();
  legR.position.x = 0.12;
  const shinL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.34, 8), skinMat);
  shinL.position.set(-0.12, 0.18, 0.32);
  const shinR = shinL.clone();
  shinR.position.x = 0.12;
  group.add(legL, legR, shinL, shinR);

  // Torso with draped sarung scarf over shoulder
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.32, 6, 12), hansipGreen);
  torso.position.set(0, 0.68, 0);
  torso.castShadow = castShadow;
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.44), sarungMat);
  scarf.position.set(-0.14, 0.72, 0.02);
  scarf.rotation.z = 0.12;
  group.add(torso, scarf);

  // Left arm resting + right arm holding coffee cup
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 5, 8), hansipGreen);
  armL.position.set(-0.26, 0.68, 0.08);
  armL.rotation.x = -0.6;
  group.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.26, 0.78, 0);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 5, 8), hansipGreen);
  armMesh.position.set(0, -0.14, 0.12);
  armMesh.rotation.x = -1.1;
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.055, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.25 })
  );
  cup.position.set(0, -0.16, 0.28);
  armR.add(armMesh, cup);
  group.add(armR);

  // Friendly head + traditional black peci
  const head = new THREE.Group();
  head.position.set(0, 1.12, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  skull.castShadow = castShadow;
  const peci = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.21, 0.15, 14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
  );
  peci.position.y = 0.2;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeMat);
  eL.position.set(-0.07, 0.02, 0.195);
  const eR = eL.clone();
  eR.position.x = 0.07;
  const stache = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.035, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
  );
  stache.position.set(0, -0.06, 0.21);
  head.add(skull, peci, eL, eR, stache);
  group.add(head);

  return { group, head, armR };
}

export interface DogRig {
  group: THREE.Group;
  tail: THREE.Mesh;
  head: THREE.Group;
}

/** Cute kampung guard dog beside Pos Satpam that barks at maling/pocong/razia */
export function buildAnjingKampung3D(textures: RondaTextures, castShadow: boolean): DogRig {
  const group = new THREE.Group();
  group.add(createContactShadow(textures.contactShadowMap, 0.5));

  const furMat = new THREE.MeshStandardMaterial({ color: 0xc28748, roughness: 0.86 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xead2b2, roughness: 0.9 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 6, 10), furMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.34, 0);
  body.castShadow = castShadow;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), bellyMat);
  chest.position.set(0.18, 0.33, 0);
  group.add(body, chest);

  const legGeo = new THREE.CylinderGeometry(0.045, 0.038, 0.24, 6);
  for (const [lx, lz] of [
    [-0.16, -0.09],
    [-0.16, 0.09],
    [0.16, -0.09],
    [0.16, 0.09],
  ]) {
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.position.set(lx, 0.13, lz);
    group.add(leg);
  }

  const head = new THREE.Group();
  head.position.set(0.32, 0.52, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), furMat);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), bellyMat);
  snout.position.set(0.14, -0.03, 0);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), noseMat);
  nose.position.set(0.22, -0.01, 0);
  const earGeo = new THREE.ConeGeometry(0.055, 0.14, 4);
  const earL = new THREE.Mesh(earGeo, furMat);
  earL.position.set(-0.02, 0.17, -0.1);
  earL.rotation.x = -0.35;
  const earR = earL.clone();
  earR.position.z = 0.1;
  earR.rotation.x = 0.35;
  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const eL = new THREE.Mesh(eyeGeo, noseMat);
  eL.position.set(0.11, 0.05, -0.065);
  const eR = eL.clone();
  eR.position.z = 0.065;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 6, 12), collarMat);
  collar.rotation.y = Math.PI / 2;
  collar.position.set(-0.05, -0.12, 0);
  head.add(skull, snout, nose, earL, earR, eL, eR, collar);
  group.add(head);

  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.22, 4, 6), furMat);
  tail.position.set(-0.34, 0.48, 0);
  tail.rotation.z = 0.65;
  group.add(tail);

  return { group, tail, head };
}


