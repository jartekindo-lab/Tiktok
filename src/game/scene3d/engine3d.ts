import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  PANIC_DIALOGS,
  SAMPLE_USERS,
  computeTimeOfDayPalette,
  isDawnRoosterWindow,
  pickKtpInspection,
  resolveBubbleStacks,
  type BubbleStackItem,
} from '../rules';
import { soundEngine } from '../sound';
import type {
  BossBattleState,
  BossKind,
  CameraPreset,
  ChatCommandKind,
  DisturbanceType,
  GuardMood,
  GuardUniform,
  KtpInspection,
  ResidentOutfit,
  ResidentRankId,
  ServerGameSnapshot,
  SoundboardEffect,
  TikTokGameEvent,
  TrialVerdict,
  VendorCartKind,
  VillageTheme,
  WeatherMode,
} from '../types';
import {
  buildAnjingKampung3D,
  buildBangHansip3D,
  buildBoss3D,
  buildFightingCats3D,
  buildHouse3D,
  buildLightningBolt3D,
  buildMalingAyam3D,
  buildMotorBrong3D,
  buildNasgorCart3D,
  buildPakSatpam,
  buildPatrolCar3D,
  buildPocong3D,
  buildPortalGate,
  buildPottedPlant3D,
  buildPosSatpam,
  buildResident3D,
  buildRtBoard3D,
  buildStreetLamp3D,
  buildTropicalTree3D,
  createBeveledBoxGeo,
  updateRtBoardCanvas,
  type BossRig,
  type DogRig,
  type HansipRig,
  type MalingRig,
  type MotorBikeRig,
  type NasgorCartRig,
  type PakSatpamRig,
  type PatrolCarRig,
  type PortalGateRig,
  type PosSatpamRig,
  type ResidentRig,
  type RtBoardRig,
} from './models';
import { createRondaTextures, type RondaTextures } from './textures';

const OUTFITS: ResidentOutfit[] = ['ojol', 'sarung', 'daster', 'hoodie', 'kaos'];

// Scratch math objects (zero GC per frame)
const _projVec = new THREE.Vector3();
const _colorTmp = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface ResidentActor {
  id: string;
  username: string;
  nickname: string;
  rig: ResidentRig;
  x: number;
  z: number;
  speed: number;
  phase: 'approaching' | 'waiting' | 'passing' | 'panic';
  waitTimer: number;
  walkDist: number;
  speech: string;
  speechTimer: number;
  facing: number;
  sneaking: boolean;
  rank: ResidentRankId;
  pushupTimer?: number;
  ktp: KtpInspection;
  ktpChecked: boolean;
  labelEl: HTMLDivElement;
  bubbleEl: HTMLDivElement;
  ktpEl: HTMLDivElement;
  nameEl: HTMLSpanElement;
}

interface DisturbanceActor {
  kind: DisturbanceType;
  vendorVariant?: VendorCartKind;
  group: THREE.Group;
  nasgorRig?: NasgorCartRig;
  malingRig?: MalingRig;
  bikeRig?: MotorBikeRig;
  catsSpin?: THREE.Group;
  x: number;
  z: number;
  elapsed: number;
  subTimer: number;
  state: 'enter' | 'peek' | 'flee';
  bubbleEl: HTMLDivElement;
  text: string;
}

interface FloatingParticle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SmokePuff3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
  startScale: number;
}

interface Firefly3D {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

export class PosRonda3DEngine {
  private container: HTMLElement;
  private overlayContainer: HTMLElement | null = null;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: RondaTextures;
  private skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color(0.025, 0.045, 0.105) },
    uMid: { value: new THREE.Color(0.065, 0.115, 0.22) },
    uHorizon: { value: new THREE.Color(0.14, 0.195, 0.315) },
    uStarAlpha: { value: 1.0 },
  };
  private hemiLight!: THREE.HemisphereLight;
  private moonKeyLight!: THREE.DirectionalLight;
  private moonSprite!: THREE.Sprite;
  private roadMat!: THREE.MeshStandardMaterial;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private passingOjol!: MotorBikeRig;
  private ojolActive = false;
  private ojolX = 9;
  private ojolTimer = 6.5;
  private patrolCar!: PatrolCarRig;
  private patrolActive = false;
  private patrolX = 11.5;
  private rtBoard!: RtBoardRig;
  private lastBoardKey = '';
  private currentTheme: VillageTheme = 'normal';
  private agustusanGroup!: THREE.Group;
  private ramadanGroup!: THREE.Group;
  private kliwonGroup!: THREE.Group;
  private kliwonWisps: THREE.Mesh[] = [];
  private lightningBolt!: THREE.Group;
  private posUpgradeL1!: THREE.Group;
  private posUpgradeL2!: THREE.Group;
  private posUpgradeL3!: THREE.Group;
  private discoBulbs: THREE.MeshBasicMaterial[] = [];
  private posFanBlade!: THREE.Group;
  private posLevel = 0;
  private guardUniform: GuardUniform = 'satpam';
  private guardName = 'Pak Satpam';
  private guardNameEl: HTMLDivElement | null = null;
  private cameraPreset: CameraPreset = 'normal';
  private guardDanceTimer = 0;
  private flashlightSweepTimer = 0;
  private ttsSpeaking = false;
  private blinkTimer = 3.2;
  private blinkAmount = 0;
  private fairyBulbs: Array<{ mat: THREE.MeshBasicMaterial; haloMat: THREE.SpriteMaterial; index: number }> = [];
  private fireworkPool: FloatingParticle3D[] = [];
  private fireworkCursor = 0;
  private dawnRoosterTimer = 1.2;
  private milestoneSpot!: THREE.SpotLight;
  private milestoneSpotBeam!: THREE.Mesh;

  private posRig: PosSatpamRig;
  private portalRig: PortalGateRig;
  private guardRig: PakSatpamRig;
  private hansipRig!: HansipRig;
  private dogRig!: DogRig;
  private sirenRed: THREE.PointLight;
  private sirenBlue: THREE.PointLight;
  private posLampLight: THREE.PointLight;
  private alleyLight!: THREE.PointLight;
  private streetLight!: THREE.PointLight;
  private flashlightSpot!: THREE.SpotLight;
  private flashlightBeam!: THREE.Mesh;
  private flyingCup: THREE.Mesh;
  private flyingCupActive = false;
  private flyingCupT = 0;

  // Rain ripples & lightning
  private ripples: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; active: boolean }> = [];
  private rippleCursor = 0;
  private rippleAccum = 0;
  private lightningTimer = 9.5;
  private lightningFlash = 0;

  // Guard, hansip & dog floating label DOM
  private guardLabelEl: HTMLDivElement | null = null;
  private guardBubbleEl: HTMLDivElement | null = null;
  private hansipBubbleEl: HTMLDivElement | null = null;
  private hansipSpeech = '';
  private hansipSpeechTimer = 0;
  private guardZzzEl: HTMLDivElement | null = null;
  private dogBubbleEl: HTMLDivElement | null = null;
  private dogBarkTimer = 0;

  // Dynamic actors
  private residents: ResidentActor[] = [];
  private disturbance: DisturbanceActor | null = null;
  private bossRig: BossRig | null = null;
  private bossKind: BossKind | null = null;
  private bossActive = false;
  private bossHitFlash = 0;
  private bossLastHitSeen = 0;
  private bossDefeatTimer = 0;
  private particles: FloatingParticle3D[] = [];
  private particleCursor = 0;
  private smokePool: SmokePuff3D[] = [];
  private smokeCursor = 0;
  private smokeAccum = 0;
  private steamAccum = 0;
  private fireflies: Firefly3D[] = [];
  private trees: THREE.Object3D[] = [];
  private moths: Array<{
    mesh: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    centerX: number;
    centerY: number;
    centerZ: number;
    radius: number;
    speed: number;
    phase: number;
  }> = [];
  private clouds: THREE.Object3D[] = [];
  private residentSeq = 0;

  // Animation & server state
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private onBanner?: (
    title: string,
    subtitle: string,
    accent: 'amber' | 'rose' | 'emerald' | 'sky'
  ) => void;

  private guardX = -1.35;
  private guardZ = 0.85;
  private guardMood: GuardMood = 'stand';
  private guardWalkDist = 0;
  private guardSpeech = '';
  private guardSpeechTimer = 0;
  private guardAlertJump = 0;
  private kentonganSwing = 0;

  private gateAngle = 0;
  private gateTarget = 0;
  private trauma = 0;
  private portalEnergy = 78;
  private nightMinutes = 23 * 60;
  private weatherMode: WeatherMode = 'clear';
  private blackoutActive = false;
  private directorMode = true;
  private boardMessage = '';
  private topSultanName = 'Pak RT Sultan';
  private vipUsernames = new Set<string>();
  private rankMap = new Map<string, ResidentRankId>();
  private highlightTimer = 0;
  private highlightTarget = { x: 0, y: 2.35, zoom: -2.2 };
  private avatarMap = new Map<string, string>();
  private raidEndsAt = 0;
  private disturbanceEndsAt = 0;
  private guardSleepEndsAt = 0;
  private guardCoffeeEndsAt = 0;
  private spotlightEndsAt = 0;

  // Subtle interactive camera peek (drag to tilt around diorama, springs back gently)
  private camPeekX = 0;
  private camPeekY = 0;
  private targetPeekX = 0;
  private targetPeekY = 0;
  private camFocusX = 0.12;
  private camFocusY = 2.8;
  private camFocusZ = -1.5;
  private camFocusZoom = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private baseCamPos = new THREE.Vector3(0.12, 2.75, 16.5);
  private baseCamTarget = new THREE.Vector3(0.12, 2.8, -1.5);

  constructor(
    container: HTMLElement,
    options?: {
      onBanner?: (
        title: string,
        subtitle: string,
        accent: 'amber' | 'rose' | 'emerald' | 'sky'
      ) => void;
    }
  ) {
    this.container = container;
    this.onBanner = options?.onBanner;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    this.container.appendChild(this.renderer.domElement);

    // Scene & Atmospheric Midnight Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1324);
    this.scene.fog = new THREE.FogExp2(0x131d35, 0.025);

    // Custom Night Neighborhood PMREM Environment (deep sky dome + warm sodium streetlamp reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1528);
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(12, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x243861, side: THREE.BackSide })
    );
    const warmPanelL = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 4),
      new THREE.MeshBasicMaterial({ color: 0xffb347, side: THREE.DoubleSide })
    );
    warmPanelL.position.set(-7, 3, 4);
    warmPanelL.lookAt(0, 0, 0);
    const warmPanelR = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 4),
      new THREE.MeshBasicMaterial({ color: 0xffcc66, side: THREE.DoubleSide })
    );
    warmPanelR.position.set(7, 5, 3);
    warmPanelR.lookAt(0, 0, 0);
    const moonPanel = new THREE.Mesh(
      new THREE.CircleGeometry(2.5, 16),
      new THREE.MeshBasicMaterial({ color: 0x9ab8f5, side: THREE.DoubleSide })
    );
    moonPanel.position.set(2, 9, -6);
    moonPanel.lookAt(0, 0, 0);
    envScene.add(envSky, warmPanelL, warmPanelR, moonPanel);
    this.scene.environment = pmrem.fromScene(envScene, 0.06).texture;
    pmrem.dispose();

    // Camera framed for eye-level 9:16 TikTok Live diorama matching reference
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 95);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamTarget);
    this.renderer.setSize(w, h, false);

    // GPU Post-Processing (Bloom for lamps, moon, LEDs & siren + ACES OutputPass)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.55, 0.88);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Procedural Textures
    this.textures = createRondaTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Dramatic Warm/Cool Night Lighting Rig (Warm golden Pos Satpam vs cool twilight moonlight)
    const hemi = new THREE.HemisphereLight(0x7394d6, 0x221b16, 0.68);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const moonKey = new THREE.DirectionalLight(0xa8c4fa, 0.92);
    this.moonKeyLight = moonKey;
    moonKey.position.set(5, 11, 8);
    if (!this.isSoftwareGl) {
      moonKey.castShadow = true;
      moonKey.shadow.mapSize.width = 1024;
      moonKey.shadow.mapSize.height = 1024;
      moonKey.shadow.camera.near = 2;
      moonKey.shadow.camera.far = 30;
      const d = 10;
      moonKey.shadow.camera.left = -d;
      moonKey.shadow.camera.right = d;
      moonKey.shadow.camera.top = d;
      moonKey.shadow.camera.bottom = -d;
      moonKey.shadow.bias = -0.0005;
      moonKey.shadow.normalBias = 0.02;
    }
    this.scene.add(moonKey);

    // Warm rim/fill from behind alley
    this.alleyLight = new THREE.PointLight(0xffb85c, 22, 16, 1.7);
    this.alleyLight.position.set(0.85, 3.8, -5.0);
    this.scene.add(this.alleyLight);

    // Pos Satpam warm interior/porch bulb light (subtle so sign & walls stay crisp)
    this.posLampLight = new THREE.PointLight(0xffbc3b, 14, 11, 1.7);
    this.posLampLight.position.set(-2.25, 1.95, -0.4);
    this.scene.add(this.posLampLight);

    // Streetlamp warm light on right
    this.streetLight = new THREE.PointLight(0xffcc62, 14, 13, 1.8);
    this.streetLight.position.set(3.25, 4.4, 0.2);
    this.scene.add(this.streetLight);

    // Blackout flashlight spotlight + soft volumetric cone attached to Pak Satpam
    this.flashlightSpot = new THREE.SpotLight(0xfef9c3, 0, 14, Math.PI / 6.5, 0.65, 1.2);
    this.flashlightSpot.position.set(this.guardX, 1.25, this.guardZ + 0.25);
    this.flashlightSpot.target.position.set(1.2, 0.4, 1.8);
    this.scene.add(this.flashlightSpot, this.flashlightSpot.target);

    this.flashlightBeam = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 5.2, 18, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.textures.lightConeMap,
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.flashlightBeam.rotation.z = Math.PI / 2;
    this.flashlightBeam.visible = false;
    this.scene.add(this.flashlightBeam);

    // Dual Razia Siren Lights (inactive until Kacau / Razia Gabungan)
    this.sirenRed = new THREE.PointLight(0xef4444, 0, 24, 1.4);
    this.sirenRed.position.set(-4.0, 4.6, 3.4);
    this.scene.add(this.sirenRed);

    this.sirenBlue = new THREE.PointLight(0x3b82f6, 0, 24, 1.4);
    this.sirenBlue.position.set(4.0, 4.6, 3.4);
    this.scene.add(this.sirenBlue);

    // Milestone celebratory sweeping golden Spotlight
    this.milestoneSpot = new THREE.SpotLight(0xfef08a, 0, 20, Math.PI / 5, 0.5, 1.2);
    this.milestoneSpot.position.set(0.0, 7.6, 2.2);
    this.milestoneSpot.target.position.set(-0.2, 0.0, 0.5);
    this.scene.add(this.milestoneSpot, this.milestoneSpot.target);

    // Build Environment
    this.buildWorld();

    // Hero Models matching reference composition
    this.posRig = buildPosSatpam(this.textures, !this.isSoftwareGl);
    this.posRig.group.position.set(-2.35, 0.14, -1.0);
    this.scene.add(this.posRig.group);

    this.portalRig = buildPortalGate(this.textures, !this.isSoftwareGl);
    this.portalRig.group.position.set(-0.35, 0.14, -0.35);
    this.scene.add(this.portalRig.group);

    this.guardRig = buildPakSatpam(this.textures, !this.isSoftwareGl);
    this.guardRig.group.position.set(this.guardX, 0.02, this.guardZ);
    this.scene.add(this.guardRig.group);

    // Co-host Bang Hansip seated beside Pos Satpam sipping coffee
    this.hansipRig = buildBangHansip3D(this.textures, !this.isSoftwareGl);
    this.hansipRig.group.position.set(-3.32, 0.12, 0.08);
    this.hansipRig.group.rotation.y = 0.52;
    this.scene.add(this.hansipRig.group);

    // Friendly kampung guard dog beside the pos bench
    this.dogRig = buildAnjingKampung3D(this.textures, !this.isSoftwareGl);
    this.dogRig.group.position.set(-2.85, 0.04, 1.48);
    this.dogRig.group.rotation.y = -0.35;
    this.scene.add(this.dogRig.group);

    // Rain ripple pool on wet asphalt road
    const rippleGeo = new THREE.RingGeometry(0.08, 0.14, 18);
    for (let i = 0; i < 8; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(rippleGeo, rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(0, 0.039, 2.0);
      rMesh.visible = false;
      this.scene.add(rMesh);
      this.ripples.push({ mesh: rMesh, life: 0, maxLife: 0.65, active: false });
    }

    // Flying coffee cup prop
    this.flyingCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.13, 0.3, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.3,
        roughness: 0.3,
      })
    );
    this.flyingCup.visible = false;
    this.scene.add(this.flyingCup);

    // Pre-allocate 3D Particle Pool (zero GC)
    const pGeo = new THREE.IcosahedronGeometry(0.14, 0);
    for (let i = 0; i < 48; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        active: false,
      });
    }

    // Pre-allocate Smoke / Coffee Steam Puff Pool
    const sGeo = new THREE.SphereGeometry(0.12, 8, 6);
    for (let i = 0; i < 26; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sGeo, sMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1.5,
        active: false,
        startScale: 0.7,
      });
    }

    // Subtle pointer drag listeners for gentle 3D camera peek
    this.bindPointerEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public setOverlayContainer(el: HTMLElement | null): void {
    this.overlayContainer = el;
    if (!el) return;
    el.innerHTML = '';

    // Guard fixed projected DOM labels
    const gWrap = document.createElement('div');
    gWrap.className = 'pointer-events-none absolute top-0 left-0 will-change-transform';
    gWrap.style.transform = 'translate3d(-999px,-999px,0)';

    const nameTag = document.createElement('div');
    nameTag.className =
      'whitespace-nowrap rounded-full border border-white/15 bg-slate-900/65 px-3 py-1 text-[11px] font-semibold text-white shadow-lg backdrop-blur-md';
    nameTag.textContent = this.guardName;
    gWrap.appendChild(nameTag);
    el.appendChild(gWrap);
    this.guardLabelEl = gWrap;
    this.guardNameEl = nameTag;

    const gBubble = document.createElement('div');
    gBubble.className =
      'pointer-events-none absolute top-0 left-0 hidden max-w-[186px] whitespace-normal rounded-lg border border-slate-900 bg-amber-100 px-2.5 py-1 text-center text-[10.5px] font-bold leading-tight text-slate-900 shadow-lg will-change-transform';
    el.appendChild(gBubble);
    this.guardBubbleEl = gBubble;

    const hBubble = document.createElement('div');
    hBubble.className =
      'pointer-events-none absolute top-0 left-0 hidden max-w-[172px] whitespace-normal rounded-lg border border-slate-900 bg-sky-100 px-2.5 py-1 text-center text-[10.5px] font-bold leading-tight text-slate-900 shadow-lg will-change-transform';
    el.appendChild(hBubble);
    this.hansipBubbleEl = hBubble;

    const gZzz = document.createElement('div');
    gZzz.className =
      'font-display pointer-events-none absolute top-0 left-0 hidden text-base font-bold text-amber-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] will-change-transform';
    gZzz.textContent = 'Zzz…';
    el.appendChild(gZzz);
    this.guardZzzEl = gZzz;

    const dBubble = document.createElement('div');
    dBubble.className =
      'pointer-events-none absolute top-0 left-0 hidden whitespace-nowrap rounded-lg border border-slate-900 bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-950 shadow-md will-change-transform';
    dBubble.textContent = 'GUK! GUK!';
    el.appendChild(dBubble);
    this.dogBubbleEl = dBubble;
  }

  private buildWorld(): void {
    // 1. Custom GLSL Twilight-to-Midnight Sky Dome Shader (smooth atmospheric scatter + twinkling stars)
    const skyGeo = new THREE.SphereGeometry(52, 28, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform float uStarAlpha;
        varying vec3 vWorldDir;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.18, 0.72, h));

          // Subtle moonlit atmospheric halo
          vec3 moonDir = normalize(vec3(0.1, 0.33, -0.94));
          float moonGlow = pow(max(dot(vWorldDir, moonDir), 0.0), 10.0);
          col += vec3(0.18, 0.25, 0.42) * moonGlow * uStarAlpha;

          // Procedural twinkling pinpoint stars in upper sky
          vec2 p = vWorldDir.xz / (vWorldDir.y + 0.35) * 72.0;
          vec2 cell = floor(p);
          vec2 f = fract(p) - 0.5;
          float starSeed = hash(cell);
          if (starSeed > 0.984 && h > 0.14) {
            vec2 jitter = vec2(hash(cell + 13.7), hash(cell + 47.3)) - 0.5;
            float d = length(f - jitter * 0.55);
            float pin = smoothstep(0.14, 0.015, d);
            float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + starSeed * 3.0) + starSeed * 40.0);
            col += vec3(0.90, 0.94, 1.0) * pin * twinkle * smoothstep(0.14, 0.36, h) * 0.85 * uStarAlpha;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Realistic crescent moon sprite with soft craters & lunar glow
    const moonSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.moonMap,
        color: 0xffffff,
        transparent: true,
        fog: false,
        depthWrite: false,
      })
    );
    moonSprite.position.set(1.55, 7.65, -14.8);
    moonSprite.scale.set(2.45, 2.45, 1);
    this.moonSprite = moonSprite;
    this.scene.add(moonSprite);

    // Wispy drifting moonlit night cloud sprites high in open sky
    const cloudMat = new THREE.SpriteMaterial({
      map: this.textures.cloudMap,
      color: 0xb8c7e0,
      transparent: true,
      opacity: 0.45,
      fog: false,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const cSprite = new THREE.Sprite(cloudMat);
      cSprite.scale.set(11 + (i % 2) * 2.5, 4.2, 1);
      cSprite.position.set(-6.5 + i * 4.5, 7.4 + (i % 2) * 1.1, -15.2 - (i % 2) * 1.4);
      this.scene.add(cSprite);
      this.clouds.push(cSprite);
    }

    // 2. Vast surrounding ground plane so outdoor world never floats in void
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: 0x16221b, roughness: 0.96 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = -0.04;
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    // 3. Wet-Night Asphalt Road with tangent Normal + Roughness Map + Cracked Foreground Apron
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      normalMap: this.textures.asphaltNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: this.textures.asphaltRoughness,
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.08,
    });
    const road = new THREE.Mesh(new THREE.BoxGeometry(36, 0.06, 3.3), this.roadMat);
    road.position.set(0, 0.0, 2.02);
    road.receiveShadow = true;
    this.scene.add(road);

    const frontApron = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.06, 7.5),
      new THREE.MeshStandardMaterial({
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: 0x20252f,
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    frontApron.position.set(0, -0.01, 7.42);
    frontApron.receiveShadow = true;
    this.scene.add(frontApron);

    // Inner alley road receding cleanly behind the portal gate
    const alleyRoad = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.05, 16),
      new THREE.MeshStandardMaterial({
        map: this.textures.asphaltMap,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        color: 0xcbd5e1,
        roughness: 0.78,
        metalness: 0.08,
      })
    );
    alleyRoad.position.set(0.95, 0.01, -7.2);
    alleyRoad.receiveShadow = true;
    this.scene.add(alleyRoad);

    // 4. Paving-block Sidewalk & Beveled Indonesian YELLOW-BLACK curbstones (kanstin)
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      normalMap: this.textures.sidewalkNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.textures.sidewalkRoughness,
      color: 0xffffff,
      roughness: 0.92,
    });
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(30, 0.16, 2.8), sidewalkMat);
    sidewalk.position.set(0, 0.06, -0.95);
    sidewalk.receiveShadow = true;
    this.scene.add(sidewalk);

    // Signature beveled yellow-black striped curbstones (far curb + foreground curb)
    const yellowCurbMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      normalMap: this.textures.wallNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.65,
    });
    const blackCurbMat = new THREE.MeshStandardMaterial({
      color: 0x181c23,
      normalMap: this.textures.wallNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.85,
    });
    const curbGeo = createBeveledBoxGeo(0.81, 0.17, 0.19, 0.02, 0.012);
    const frontCurbGeo = createBeveledBoxGeo(0.81, 0.14, 0.21, 0.02, 0.012);
    for (let x = -9; x <= 9; x += 0.85) {
      const mat = Math.round(x / 0.85) % 2 === 0 ? yellowCurbMat : blackCurbMat;
      const curb = new THREE.Mesh(curbGeo, mat);
      curb.position.set(x, 0.065, 0.42);
      const frontCurb = new THREE.Mesh(frontCurbGeo, mat);
      frontCurb.position.set(x, 0.04, 3.68);
      this.scene.add(curb, frontCurb);
    }

    // Cast-iron storm drain grates along curb
    const grateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.78 });
    for (const [gx, gz] of [
      [-3.2, 0.72],
      [2.6, 0.72],
    ]) {
      const grate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.36), grateMat);
      grate.position.set(gx, 0.04, gz);
      this.scene.add(grate);
    }

    // 5. Architectural Perimeter Wall ("tembok kompleks") + Grass verge + Potted plants + Signboard
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallMap,
      normalMap: this.textures.wallNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.textures.wallRoughness,
      color: 0xc2b8a8,
      roughness: 0.92,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x6b6459, roughness: 0.82 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.38, metalness: 0.75 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x264428, roughness: 0.94 });

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.85, 0.38), wallMat);
    leftWall.position.set(-5.75, 1.05, -2.05);
    leftWall.receiveShadow = true;
    const leftCap = new THREE.Mesh(createBeveledBoxGeo(9.6, 0.14, 0.52, 0.02, 0.015), capMat);
    leftCap.position.set(-5.75, 2.02, -2.05);
    this.scene.add(leftWall, leftCap);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.85, 0.38), wallMat);
    rightWall.position.set(7.55, 1.05, -2.05);
    rightWall.receiveShadow = true;
    const rightCap = new THREE.Mesh(createBeveledBoxGeo(9.6, 0.14, 0.52, 0.02, 0.015), capMat);
    rightCap.position.set(7.55, 2.02, -2.05);
    const rightGrass = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.42), grassMat);
    rightGrass.position.set(4.5, 0.19, -1.7);
    this.scene.add(rightWall, rightCap, rightGrass);

    // Gate entrance masonry pillars
    for (const px of [-1.15, 2.9]) {
      const pillar = new THREE.Mesh(createBeveledBoxGeo(0.56, 2.25, 0.54, 0.03, 0.015), wallMat);
      pillar.position.set(px, 1.2, -2.05);
      const pCap = new THREE.Mesh(createBeveledBoxGeo(0.68, 0.16, 0.66, 0.03, 0.015), capMat);
      pCap.position.set(px, 2.38, -2.05);
      this.scene.add(pillar, pCap);
    }

    // Potted tropical plants grounding wall corners
    const potL = buildPottedPlant3D();
    potL.position.set(-3.65, 0.14, -1.35);
    const potR = buildPottedPlant3D();
    potR.position.set(3.45, 0.14, -1.35);
    this.scene.add(potL, potR);

    // "KOMPLEKS GRIYA ASRI RT 04" plaque mounted prominently on right perimeter wall
    const kompleksSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.52, 0.08),
      new THREE.MeshStandardMaterial({
        map: this.textures.kompleksSignMap,
        color: 0xd6d3d1,
        roughness: 0.65,
      })
    );
    kompleksSign.position.set(3.65, 1.28, -1.8);
    this.scene.add(kompleksSign);

    // Two-tier warm festive neighborhood string lights across inner alley (tintable per theme)
    this.fairyBulbs = [];
    const strands: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
      [
        new THREE.Vector3(-1.45, 3.45, -3.9),
        new THREE.Vector3(0.25, 2.95, -3.6),
        new THREE.Vector3(1.92, 3.35, -3.1),
      ],
      [
        new THREE.Vector3(-1.15, 2.8, -2.5),
        new THREE.Vector3(0.4, 2.42, -2.35),
        new THREE.Vector3(1.92, 2.75, -2.1),
      ],
    ];
    // Slim metal anchor post on right gate pillar for string lights
    const stringPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.35, 8), ironMat);
    stringPost.position.set(1.92, 2.68, -2.1);
    this.scene.add(stringPost);

    let bulbIdx = 0;
    for (const [pA, pMid, pB] of strands) {
      const wireCurve = new THREE.CatmullRomCurve3([pA, pMid, pB]);
      const wireMesh = new THREE.Mesh(
        new THREE.TubeGeometry(wireCurve, 20, 0.008, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      this.scene.add(wireMesh);
      for (let i = 1; i < 8; i++) {
        const p = wireCurve.getPoint(i / 8);
        const bMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const hMat = new THREE.SpriteMaterial({
          map: this.textures.lightHaloMap,
          color: 0xfde047,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), bMat);
        bulb.position.set(p.x, p.y - 0.055, p.z);
        const halo = new THREE.Sprite(hMat);
        halo.scale.set(0.46, 0.46, 1);
        halo.position.copy(bulb.position);
        this.scene.add(bulb, halo);
        this.fairyBulbs.push({ mat: bMat, haloMat: hMat, index: bulbIdx++ });
      }
    }

    // Overhead neighborhood power cables skimming high above rooftops
    const leftPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.8, 8), ironMat);
    leftPole.position.set(-4.4, 3.4, -1.75);
    this.scene.add(leftPole);
    for (const dropY of [6.3, 6.6]) {
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.4, dropY, -1.75),
        new THREE.Vector3(0.0, dropY - 0.35, -0.8),
        new THREE.Vector3(4.5, dropY - 0.08, 0.2),
      ]);
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(cableCurve, 18, 0.011, 5, false),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      this.scene.add(cable);
    }

    // 6. Two-story Cozy Cluster Houses behind perimeter wall matching reference
    const h1 = buildHouse3D(
      3.9,
      4.1,
      3.4,
      0xa89d8f,
      0xba705a,
      [true, false, true, false],
      this.textures,
      false,
      true
    );
    h1.position.set(-3.4, 0, -5.8);
    const h2 = buildHouse3D(
      3.8,
      4.2,
      3.6,
      0xb2a798,
      0xc47760,
      [true, true, false, false],
      this.textures,
      false,
      false
    );
    h2.position.set(3.55, 0, -5.6);
    const h3 = buildHouse3D(
      4.3,
      4.2,
      3.4,
      0x9c9286,
      0xb06854,
      [true, true, true, true],
      this.textures,
      true,
      true
    );
    h3.position.set(0.25, 0, -10.5);
    this.scene.add(h1, h2, h3);

    // Subtle warm golden light spill under Pos Satpam
    const posPool = new THREE.Mesh(
      new THREE.CircleGeometry(1.9, 24),
      new THREE.MeshBasicMaterial({
        map: this.textures.lightHaloMap,
        color: 0xfcd34d,
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    posPool.rotation.x = -Math.PI / 2;
    posPool.position.set(-2.0, 0.036, 0.85);
    this.scene.add(posPool);

    // 7. Tropical Organic Trees peeking warmly between houses (saved for wind sway)
    const treeSpecs: Array<[number, number, number, number, number]> = [
      [-5.6, 0, -3.2, 1.05, 0x285b46],
      [5.4, 0, -3.3, 1.12, 0x2d654d],
      [-1.9, 0, -8.5, 0.95, 0x235243],
      [2.3, 0, -8.2, 0.9, 0x2b5f49],
    ];
    for (const [tx, ty, tz, sc, col] of treeSpecs) {
      const t = buildTropicalTree3D(sc, col);
      t.position.set(tx, ty, tz);
      this.scene.add(t);
      this.trees.push(t);
    }

    // 8. Curved gooseneck street lamp post on right edge
    const lamp = buildStreetLamp3D(this.textures);
    lamp.group.position.set(4.2, 0.12, 0.2);
    this.scene.add(lamp.group);

    // 9. Ambient glowing fireflies + streetlamp dust motes + fluttering moths (laron)
    const ffGeo = new THREE.SphereGeometry(0.04, 6, 6);
    const ffMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(ffGeo, ffMat);
      const baseX = i >= 7 ? 3.1 + (i - 7) * 0.26 : -4.2 + ((i * 1.15) % 8.4);
      const baseY = i >= 7 ? 3.7 + (i % 3) * 0.35 : 1.1 + (i % 4) * 0.6;
      const baseZ = i >= 7 ? 0.2 + ((i % 2) - 0.5) * 0.3 : -2.8 + (i % 3) * 1.2;
      mesh.position.set(baseX, baseY, baseZ);
      this.scene.add(mesh);
      this.fireflies.push({
        mesh,
        baseX,
        baseY,
        baseZ,
        phase: i * 1.3,
        speed: 0.75 + (i % 3) * 0.3,
      });
    }

    // Fluttering moths / laron orbiting porch bulb (-2.11, 2.16, -0.65) and streetlamp (3.25, 4.4, 0.2)
    const wingGeo = new THREE.PlaneGeometry(0.07, 0.045);
    const mothMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const mothCenters: Array<[number, number, number, number]> = [
      [-2.11, 2.16, -0.65, 0.34],
      [-2.11, 2.08, -0.65, 0.44],
      [-2.11, 2.22, -0.65, 0.28],
      [3.25, 4.35, 0.2, 0.42],
      [3.25, 4.2, 0.2, 0.52],
    ];
    for (let i = 0; i < mothCenters.length; i++) {
      const [cx, cy, cz, rad] = mothCenters[i];
      const mg = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeo, mothMat);
      wingL.position.x = -0.032;
      const wingR = new THREE.Mesh(wingGeo, mothMat);
      wingR.position.x = 0.032;
      mg.add(wingL, wingR);
      mg.position.set(cx + rad, cy, cz);
      this.scene.add(mg);
      this.moths.push({
        mesh: mg,
        wingL,
        wingR,
        centerX: cx,
        centerY: cy,
        centerZ: cz,
        radius: rad,
        speed: 2.2 + (i % 3) * 0.65,
        phase: i * 1.65,
      });
    }

    // 10. Volumetric Milestone Spotlight Cone (hidden until milestone reached)
    this.milestoneSpotBeam = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 8.2, 22, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.textures.lightConeMap,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.milestoneSpotBeam.position.set(0.0, 4.1, 1.2);
    this.milestoneSpotBeam.visible = false;
    this.scene.add(this.milestoneSpotBeam);

    // 11. Falling Rain Streaks (LineSegments toggled by weatherMode === 'rain')
    const rainCount = 260;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 18;
      const ry = Math.random() * 11;
      const rz = -4 + Math.random() * 11;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.08;
      this.rainPositions[i * 6 + 4] = ry - 0.58;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbfe0ff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // 12. Periodic passing Motor Ojol cruising foreground road
    this.passingOjol = buildMotorBrong3D(this.textures, !this.isSoftwareGl, 'ojol');
    this.passingOjol.group.position.set(9.5, 0.04, 2.75);
    this.passingOjol.group.visible = false;
    this.scene.add(this.passingOjol.group);

    // 13. 3D Patrol Car (triggered by Razia Gabungan or manual Patrol button)
    this.patrolCar = buildPatrolCar3D(this.textures, !this.isSoftwareGl);
    this.patrolCar.group.position.set(11.5, 0.04, 2.55);
    this.patrolCar.group.visible = false;
    this.scene.add(this.patrolCar.group);

    // 14. Dynamic 3D Papan Pengumuman RT 04 (freestanding on sidewalk, raised above portal arm)
    this.rtBoard = buildRtBoard3D(this.textures, !this.isSoftwareGl);
    this.rtBoard.group.position.set(3.2, 0.14, -1.0);
    this.rtBoard.group.rotation.y = -0.22;
    this.rtBoard.group.scale.setScalar(0.88);
    this.scene.add(this.rtBoard.group);

    // 15. Seasonal theme props: 17 Agustusan red/white bunting & flags
    this.agustusanGroup = new THREE.Group();
    const redFlagMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    const whiteFlagMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const pennantGeo = new THREE.ConeGeometry(0.14, 0.28, 3);
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const fx = -3.8 + t * 7.6;
      const fy = 4.35 - Math.sin(t * Math.PI) * 0.45;
      const fz = -0.55 - t * 0.55;
      const flag = new THREE.Mesh(pennantGeo, i % 2 === 0 ? redFlagMat : whiteFlagMat);
      flag.rotation.z = Math.PI;
      flag.position.set(fx, fy, fz);
      this.agustusanGroup.add(flag);
    }
    // Tall red-white twin flags flanking gate
    for (const px of [-2.05, 2.05]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.03, 3.3, 6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
      );
      pole.position.set(px, 1.75, -1.65);
      const topRed = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.19, 0.03), redFlagMat);
      topRed.position.set(px + 0.31, 3.25, -1.65);
      const botWhite = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.19, 0.03), whiteFlagMat);
      botWhite.position.set(px + 0.31, 3.06, -1.65);
      this.agustusanGroup.add(pole, topRed, botWhite);
    }
    this.agustusanGroup.visible = false;
    this.scene.add(this.agustusanGroup);

    // 16. Seasonal theme props: Ramadan / Sahur emerald & gold lanterns
    this.ramadanGroup = new THREE.Group();
    const goldLanternMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const greenLanternMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    for (let i = 0; i < 6; i++) {
      const lx = -3.1 + i * 1.24;
      const ly = 3.95 - (i % 2) * 0.28;
      const lz = -0.95;
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.55, 5),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      cord.position.set(lx, ly + 0.36, lz);
      const lantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        i % 2 === 0 ? greenLanternMat : goldLanternMat
      );
      lantern.scale.set(0.88, 1.25, 0.88);
      lantern.position.set(lx, ly, lz);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.lightHaloMap,
          color: i % 2 === 0 ? 0x34d399 : 0xfde047,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(0.85, 0.85, 1);
      halo.position.copy(lantern.position);
      this.ramadanGroup.add(cord, lantern, halo);
    }
    this.ramadanGroup.visible = false;
    this.scene.add(this.ramadanGroup);

    // 16a. Seasonal theme props: Malam Jumat Kliwon emerald ghost wisps & eerie ground mist
    this.kliwonGroup = new THREE.Group();
    const mistPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 12),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      })
    );
    mistPlane.rotation.x = -Math.PI / 2;
    mistPlane.position.set(0, 0.28, -0.5);
    this.kliwonGroup.add(mistPlane);
    const wispGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const wispCoords: Array<[number, number, number]> = [
      [-3.4, 2.4, -2.5],
      [-0.8, 3.1, -3.2],
      [2.6, 2.6, -2.1],
      [3.8, 1.9, 1.4],
      [-2.2, 1.7, 2.2],
    ];
    for (let i = 0; i < wispCoords.length; i++) {
      const [wx, wy, wz] = wispCoords[i];
      const wisp = new THREE.Mesh(
        wispGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x34d399 : 0xa78bfa,
          transparent: true,
          opacity: 0.78,
        })
      );
      wisp.position.set(wx, wy, wz);
      this.kliwonWisps.push(wisp);
      this.kliwonGroup.add(wisp);
    }
    this.kliwonGroup.visible = false;
    this.scene.add(this.kliwonGroup);

    // 16a2. Dramatic 3D lightning bolt flashed during storms & Guntur soundboard
    this.lightningBolt = buildLightningBolt3D();
    this.lightningBolt.position.set(-1.6, 0.2, -5.8);
    this.scene.add(this.lightningBolt);

    // 16b. Pos Ronda Upgrade Props (Level 1: Fan & Lounge Chair, Level 2: VIP Banner & Disco Bulbs, Level 3: Golden Hajatan Tent)
    this.posUpgradeL1 = new THREE.Group();
    const fanStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.92, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 })
    );
    fanStand.position.set(-0.62, 0.5, 0.15);
    const fanBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
    );
    fanBase.position.set(-0.62, 0.06, 0.15);
    this.posFanBlade = new THREE.Group();
    this.posFanBlade.position.set(-0.62, 0.96, 0.22);
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.015), bladeMat);
      b.position.set(Math.sin((i * Math.PI * 2) / 3) * 0.12, Math.cos((i * Math.PI * 2) / 3) * 0.12, 0);
      b.rotation.z = -(i * Math.PI * 2) / 3;
      this.posFanBlade.add(b);
    }
    const stool = new THREE.Mesh(
      createBeveledBoxGeo(0.5, 0.34, 0.42, 0.03, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 })
    );
    stool.position.set(-3.35, 0.21, 0.55);
    this.posUpgradeL1.add(fanStand, fanBase, this.posFanBlade, stool);
    this.posUpgradeL1.visible = false;
    this.scene.add(this.posUpgradeL1);

    this.posUpgradeL2 = new THREE.Group();
    const vipCanvas = document.createElement('canvas');
    vipCanvas.width = 512;
    vipCanvas.height = 96;
    const vctx = vipCanvas.getContext('2d')!;
    vctx.fillStyle = '#4c1d95';
    vctx.fillRect(0, 0, 512, 96);
    vctx.strokeStyle = '#fbbf24';
    vctx.lineWidth = 8;
    vctx.strokeRect(4, 4, 504, 88);
    vctx.fillStyle = '#fde047';
    vctx.font = 'bold 40px sans-serif';
    vctx.textAlign = 'center';
    vctx.textBaseline = 'middle';
    vctx.fillText('★ POS RONDA VIP ★', 256, 49);
    const vipTex = new THREE.CanvasTexture(vipCanvas);
    vipTex.colorSpace = THREE.SRGBColorSpace;
    const vipBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.38),
      new THREE.MeshBasicMaterial({ map: vipTex })
    );
    vipBanner.position.set(-1.65, 3.02, 0.72);
    this.posUpgradeL2.add(vipBanner);
    const discoPalette = [0xf43f5e, 0x38bdf8, 0xfacc15, 0x34d399, 0xc084fc];
    for (let i = 0; i < 5; i++) {
      const dm = new THREE.MeshBasicMaterial({ color: discoPalette[i] });
      this.discoBulbs.push(dm);
      const db = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), dm);
      db.position.set(-2.55 + i * 0.45, 2.74, 0.74);
      this.posUpgradeL2.add(db);
    }
    this.posUpgradeL2.visible = false;
    this.scene.add(this.posUpgradeL2);

    this.posUpgradeL3 = new THREE.Group();
    const tentMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.35, 0.9, 4), tentMat);
    canopy.rotation.y = Math.PI / 4;
    canopy.position.set(-2.1, 3.92, -0.1);
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    finial.position.set(-2.1, 4.44, -0.1);
    this.posUpgradeL3.add(canopy, finial);
    this.posUpgradeL3.visible = false;
    this.scene.add(this.posUpgradeL3);

    // 17. Sky Fireworks particle pool (vivid non-additive sparks so colors never wash to white)
    const fwGeo = new THREE.SphereGeometry(0.068, 6, 6);
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(fwGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.fireworkPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1.4,
        active: false,
      });
    }
  }

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;
    const onDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetPeekX = THREE.MathUtils.clamp(this.targetPeekX - dx * 0.008, -2.4, 2.4);
      this.targetPeekY = THREE.MathUtils.clamp(this.targetPeekY + dy * 0.005, -0.7, 1.4);
    };
    const onUp = () => {
      this.isDragging = false;
      this.targetPeekX = 0;
      this.targetPeekY = 0;
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  }

  public start(): void {
    if (this.frameId) return;
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const nowMs = performance.now();
      const rawDt = (nowMs - this.lastTime) / 1000;
      this.lastTime = nowMs;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt, Date.now());
      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }
      this.updateProjectedLabels();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };
    this.frameId = window.requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public destroy(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    soundEngine.stopLoops();
    this.composer?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  public syncSnapshot(snapshot: ServerGameSnapshot): void {
    this.portalEnergy = snapshot.portalEnergy;
    this.nightMinutes = snapshot.nightMinutes;
    this.weatherMode = snapshot.weatherMode;
    this.blackoutActive = snapshot.blackoutActive;
    this.directorMode = snapshot.presets?.directorMode ?? true;
    const nextTheme = snapshot.presets?.theme ?? 'normal';
    if (nextTheme !== this.currentTheme) {
      this.applyVillageTheme(nextTheme);
    }
    const nextUniform = snapshot.presets?.guardUniform ?? 'satpam';
    if (nextUniform !== this.guardUniform) {
      this.applyGuardUniform(nextUniform);
    }
    const nextGuardName = snapshot.presets?.guardName?.trim() || 'Pak Satpam';
    if (nextGuardName !== this.guardName) {
      this.guardName = nextGuardName;
      if (this.guardNameEl) this.guardNameEl.textContent = nextGuardName;
    }
    this.cameraPreset = snapshot.presets?.cameraPreset ?? 'normal';
    const nextPosLevel = Math.max(0, Math.min(3, Math.floor(snapshot.posLevel ?? 0)));
    if (nextPosLevel !== this.posLevel) {
      this.posLevel = nextPosLevel;
      this.posUpgradeL1.visible = nextPosLevel >= 1;
      this.posUpgradeL2.visible = nextPosLevel >= 2;
      this.posUpgradeL3.visible = nextPosLevel >= 3;
    }
    this.boardMessage = snapshot.presets?.boardMessage ?? '';
    this.topSultanName = snapshot.leaderboard[0]?.nickname || 'Pak RT Sultan';
    this.refreshRtBoard();

    this.raidEndsAt = snapshot.raidEndsAt;
    this.disturbanceEndsAt = snapshot.disturbanceEndsAt;
    this.guardSleepEndsAt = snapshot.guardSleepEndsAt;
    this.guardCoffeeEndsAt = snapshot.guardCoffeeEndsAt;
    this.spotlightEndsAt = snapshot.spotlightEndsAt;

    this.vipUsernames.clear();
    this.avatarMap.clear();
    for (const entry of snapshot.leaderboard.slice(0, 3)) {
      const key = entry.username.toLowerCase();
      this.vipUsernames.add(key);
      if (entry.avatarUrl) this.avatarMap.set(key, entry.avatarUrl);
    }

    this.syncBoss(snapshot.activeBoss ?? null);
  }

  public setTtsSpeaking(speaking: boolean): void {
    this.ttsSpeaking = speaking;
  }

  private applyGuardUniform(uniform: GuardUniform): void {
    this.guardUniform = uniform;
    const palette: Record<
      GuardUniform,
      { shirt: number; accent: number; pant: number; sheen: number }
    > = {
      satpam: { shirt: 0x223b66, accent: 0x162745, pant: 0x1a2742, sheen: 0x6085c4 },
      hansip: { shirt: 0x3f6212, accent: 0x1a2e05, pant: 0x1f2e17, sheen: 0x84cc16 },
      batik: { shirt: 0xffffff, accent: 0x9a3412, pant: 0x1e293b, sheen: 0xf59e0b },
      santai: { shirt: 0x0f766e, accent: 0x134e4a, pant: 0x78716c, sheen: 0x2dd4bf },
    };
    const p = palette[uniform];
    this.guardRig.shirtMat.color.setHex(p.shirt);
    this.guardRig.shirtMat.sheenColor.setHex(p.sheen);
    const nextMap = uniform === 'batik' ? this.textures.batikMap : this.textures.uniformWeaveMap;
    if (this.guardRig.shirtMat.map !== nextMap) {
      this.guardRig.shirtMat.map = nextMap;
      this.guardRig.shirtMat.needsUpdate = true;
    }
    this.guardRig.accentMat.color.setHex(p.accent);
    this.guardRig.pantMat.color.setHex(p.pant);
  }

  public triggerChatCommand(command: ChatCommandKind, pantun?: string): void {
    if (command === 'joget') {
      this.guardDanceTimer = 5.2;
      this.setGuardSpeech('Asik! Goyang pos ronda dulu!', 3.6);
      this.burstParticles(this.guardX, 1.9, this.guardZ, 12, 0xfacc15, 0x38bdf8);
      soundEngine.playKentonganHit(0.9);
    } else if (command === 'kopi') {
      this.guardCoffeeEndsAt = Math.max(this.guardCoffeeEndsAt, Date.now() + 5500);
      this.setGuardSpeech('Sruput kopi panas, mantap!', 3.2);
      this.burstParticles(this.guardX + 0.2, 1.65, this.guardZ + 0.2, 8, 0xfef3c7, 0xd97706);
    } else if (command === 'senter') {
      this.flashlightSweepTimer = 5.5;
      this.setGuardSpeech('Cek jalan dulu pakai senter!', 3.2);
      soundEngine.playWhistle();
    } else if (command === 'pantun') {
      this.setGuardSpeech(pantun ? pantun.slice(0, 48) + '…' : 'Cakep! Pantun masuk!', 4.8);
      this.guardAlertJump = 0.65;
    }
  }

  private applyVillageTheme(theme: VillageTheme): void {
    const prev = this.currentTheme;
    this.currentTheme = theme;
    this.agustusanGroup.visible = theme === 'agustusan';
    this.ramadanGroup.visible = theme === 'ramadan';
    this.kliwonGroup.visible = theme === 'kliwon';
    for (const b of this.fairyBulbs) {
      let hex = 0xfef08a;
      let haloHex = 0xfde047;
      if (theme === 'agustusan') {
        hex = b.index % 2 === 0 ? 0xef4444 : 0xffffff;
        haloHex = b.index % 2 === 0 ? 0xf87171 : 0xf1f5f9;
      } else if (theme === 'ramadan') {
        hex = b.index % 2 === 0 ? 0x10b981 : 0xfbbf24;
        haloHex = b.index % 2 === 0 ? 0x34d399 : 0xfde047;
      } else if (theme === 'kliwon') {
        hex = b.index % 2 === 0 ? 0x2dd4bf : 0xa78bfa;
        haloHex = b.index % 2 === 0 ? 0x14b8a6 : 0x7c3aed;
      }
      b.mat.color.setHex(hex);
      b.haloMat.color.setHex(haloHex);
    }
    if (prev !== theme && theme === 'ramadan') {
      soundEngine.playBedug();
    } else if (prev !== theme && theme === 'kliwon') {
      this.lightningFlash = 0.85;
      soundEngine.playThunder();
    }
  }

  private refreshRtBoard(): void {
    const themeLabel =
      this.currentTheme === 'agustusan'
        ? 'Edisi 17 Agustusan'
        : this.currentTheme === 'ramadan'
          ? 'Edisi Ramadan & Sahur'
          : this.currentTheme === 'kliwon'
            ? 'Malam Jumat Kliwon'
            : 'Malam Biasa · Aman';
    const headline = this.boardMessage || `Jaga Keamanan & Ketertiban`;
    const subline = `Top Sultan: ${this.topSultanName}`;
    const key = `${headline}|${subline}|${themeLabel}`;
    if (key === this.lastBoardKey) return;
    this.lastBoardKey = key;
    updateRtBoardCanvas(this.rtBoard, headline, subline, themeLabel);
  }

  public triggerPatrolCar(): void {
    this.patrolActive = true;
    this.patrolX = 6.2;
    this.patrolCar.group.position.set(this.patrolX, 0.04, 2.55);
    this.patrolCar.group.visible = true;
    this.trauma = Math.min(1, this.trauma + 0.35);
    soundEngine.playShortSiren();
  }

  public triggerFireworks(): void {
    const origins: Array<[number, number, number, number]> = [
      [-2.1, 6.2, -3.5, 0],
      [0.4, 6.9, -4.0, 220],
      [2.4, 6.0, -3.2, 440],
    ];
    const palette = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x10b981, 0xc084fc, 0xf97316];
    for (const [ox, oy, oz, delay] of origins) {
      window.setTimeout(() => {
        if (this.disposed) return;
        soundEngine.playFireworksPop();
        const colorHex = palette[Math.floor(Math.random() * palette.length)];
        const altHex = palette[Math.floor(Math.random() * palette.length)];
        for (let i = 0; i < 28; i++) {
          const p = this.fireworkPool[this.fireworkCursor];
          this.fireworkCursor = (this.fireworkCursor + 1) % this.fireworkPool.length;
          const theta = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const phi = Math.acos(2 * Math.random() - 1);
          const spd = 2.0 + Math.random() * 2.2;
          const dirX = Math.sin(phi) * Math.cos(theta);
          const dirY = Math.cos(phi);
          const dirZ = Math.sin(phi) * Math.sin(theta);
          p.active = true;
          p.life = 0;
          p.maxLife = 1.25 + Math.random() * 0.55;
          // Seed slightly outward from burst center so sparks immediately read as a starburst
          p.mesh.position.set(ox + dirX * 0.45, oy + dirY * 0.45, oz + dirZ * 0.25);
          p.vx = dirX * spd;
          p.vy = dirY * spd * 0.88 + 0.65;
          p.vz = dirZ * spd * 0.5;
          const mat = p.mesh.material as THREE.MeshBasicMaterial;
          mat.color.setHex(i % 3 === 0 ? altHex : colorHex);
          mat.opacity = 0.96;
          p.mesh.scale.setScalar(1.05);
          p.mesh.visible = true;
        }
      }, delay);
    }
  }

  public triggerSoundboardFeedback(effect: SoundboardEffect): void {
    if (effect === 'kentongan') {
      this.kentonganSwing = 1.25;
      this.setGuardSpeech('TONG! TONG!', 1.8);
    } else if (effect === 'peluit') {
      this.guardAlertJump = 0.65;
      this.setGuardSpeech('PRIIIT!!', 1.8);
    } else if (effect === 'gonggong') {
      this.dogBarkTimer = 2.6;
    } else if (effect === 'guntur') {
      this.lightningFlash = 1.0;
      this.trauma = Math.min(1, this.trauma + 0.35);
    } else if (effect === 'sirine') {
      this.trauma = Math.min(1, this.trauma + 0.25);
    } else if (effect === 'bedug') {
      this.trauma = Math.min(1, this.trauma + 0.22);
      this.setGuardSpeech('DUG! DUG! Sahur!', 2.2);
    } else if (effect === 'kokok') {
      this.setGuardSpeech('Kukuruyuk! Subuh!', 2.2);
    } else if (effect === 'dehem') {
      this.guardAlertJump = 0.3;
      this.setGuardSpeech('Ehem! KTP mana?', 2.0);
    } else if (effect === 'tingting') {
      this.setGuardSpeech('Bakso lewat!', 2.2);
    } else if (effect === 'tektek') {
      this.setGuardSpeech('Nasgor bang!', 2.2);
    } else if (effect === 'tepuk') {
      this.burstParticles(0.0, 2.2, 0.8, 14, 0xfde047, 0x34d399);
      this.setGuardSpeech('Mantap warga!', 2.2);
    }
  }

  public triggerHighlightCamera(x: number, y: number, zoom: number, durationSec = 3.6): void {
    this.highlightTarget = { x, y, zoom };
    this.highlightTimer = Math.max(this.highlightTimer, durationSec);
  }

  public triggerVendorPass(kind: VendorCartKind): void {
    const label = kind === 'bakso' ? 'Bakso Malang' : 'Nasi Goreng';
    if (this.disturbance) {
      this.scene.remove(this.disturbance.group);
      this.disturbance.bubbleEl.remove();
      this.disturbance = null;
    }
    const bubbleEl = document.createElement('div');
    bubbleEl.className =
      'pointer-events-none absolute top-0 left-0 max-w-[168px] whitespace-nowrap rounded-lg border-2 border-amber-400 bg-slate-950/92 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-200 shadow-lg will-change-transform';
    const text = kind === 'bakso' ? 'TING-TING! Bakso!' : 'TEK-TEK! Nasgor!';
    bubbleEl.textContent = text;
    this.overlayContainer?.appendChild(bubbleEl);
    const built = buildNasgorCart3D(this.textures, !this.isSoftwareGl, kind);
    built.group.position.set(5.4, 0.04, 3.05);
    this.scene.add(built.group);
    this.disturbance = {
      kind: 'nasgor',
      vendorVariant: kind,
      group: built.group,
      nasgorRig: built,
      x: 5.4,
      z: 3.05,
      elapsed: 0,
      subTimer: 0,
      state: 'enter',
      bubbleEl,
      text,
    };
    this.setGuardSpeech(kind === 'bakso' ? 'Bakso bang, komplit!' : 'Nasgor pedas satu!', 3.2);
    if (kind === 'bakso') soundEngine.playTingTing();
    else soundEngine.playTekTek();
    this.triggerHighlightCamera(0.45, 2.05, -2.0, 3.4);
    this.onBanner?.(
      `Gerobak ${label} Lewat!`,
      kind === 'bakso' ? 'Ting-ting! Kuah panas depan pos!' : 'Tek-tek! Pesan dulu warga!',
      kind === 'bakso' ? 'emerald' : 'amber'
    );
  }

  public triggerTrialVerdict(defendantName: string, verdict: TrialVerdict): void {
    const clean = defendantName.toLowerCase();
    const match = this.residents.find(
      (r) => r.nickname.toLowerCase().includes(clean) || r.username.toLowerCase().includes(clean)
    );
    if (verdict === 'pushup') {
      soundEngine.playLaugh();
      this.setGuardSpeech(`Push-up 10x, ${defendantName}!`, 3.6);
      this.triggerHighlightCamera(-0.15, 1.9, -2.5, 3.6);
      if (match) {
        match.pushupTimer = 4.5;
        match.speech = 'Ampun pak! 1..2..3!';
        match.speechTimer = 4.0;
      } else {
        this.spawnResident(defendantName, defendantName, 'Siap push-up pak!', 0.45, undefined, 'baru');
        const spawned = this.residents[this.residents.length - 1];
        if (spawned) {
          spawned.phase = 'waiting';
          spawned.waitTimer = 4.6;
          spawned.pushupTimer = 4.5;
        }
      }
    } else if (verdict === 'kopi') {
      this.flyingCupActive = true;
      this.flyingCupT = 0;
      this.flyingCup.visible = true;
      soundEngine.playCoffee();
      this.setGuardSpeech(`Nih kopi pahit, ${defendantName}!`, 3.6);
      this.triggerHighlightCamera(-0.9, 2.0, -2.4, 3.2);
      if (match) {
        match.speech = 'Pahit banget pak!';
        match.speechTimer = 3.5;
      }
    } else {
      soundEngine.playApplause();
      this.triggerFireworks();
      this.setGuardSpeech(`${defendantName} bebas! Jangan lupa salam!`, 3.4);
      if (match) {
        match.speech = 'Alhamdulillah bebas!';
        match.speechTimer = 3.4;
      }
    }
  }

  public triggerMilestoneCelebration(milestone: number, triggerUser: string): void {
    this.spotlightEndsAt = Date.now() + 10_000;
    this.trauma = Math.min(1, this.trauma + 0.35);
    this.setGuardSpeech(`Target ${milestone} Like!`, 3.6);
    soundEngine.playMilestoneFanfare();
    this.burstParticles(0.0, 2.4, 0.6, 26, 0xfde047, 0x34d399);
    this.onBanner?.(
      `MILESTONE ${milestone} LIKE!`,
      `Lampu sorot & kopi gratis berkat ${triggerUser}`,
      'amber'
    );
  }

  public resetVisuals(): void {
    for (const r of this.residents) {
      this.scene.remove(r.rig.group);
      r.labelEl.remove();
      r.bubbleEl.remove();
      r.ktpEl.remove();
    }
    this.residents = [];

    if (this.disturbance) {
      this.scene.remove(this.disturbance.group);
      this.disturbance.bubbleEl.remove();
      this.disturbance = null;
    }

    this.flyingCupActive = false;
    this.flyingCup.visible = false;
    this.ojolActive = false;
    this.passingOjol.group.visible = false;
    this.patrolActive = false;
    this.patrolCar.group.visible = false;
    this.guardX = -1.35;
    this.guardMood = 'stand';
    this.guardSpeech = '';
    this.guardSpeechTimer = 0;
    this.trauma = 0;
    this.gateTarget = 0;
    this.raidEndsAt = 0;
    this.disturbanceEndsAt = 0;
    this.guardSleepEndsAt = 0;
    this.guardCoffeeEndsAt = 0;
    this.spotlightEndsAt = 0;
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const s of this.smokePool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const rp of this.ripples) {
      rp.active = false;
      rp.mesh.visible = false;
    }
    this.dogBarkTimer = 0;
    this.lightningFlash = 0;
    this.blackoutActive = false;
  }

  public handleEvent(event: TikTokGameEvent): void {
    const now = Date.now();
    if (event.type === 'comment') {
      if (event.shouldSpawnResident) {
        if (event.rank) {
          this.rankMap.set((event.username || '').toLowerCase(), event.rank.id);
        }
        this.spawnResident(
          event.username,
          event.nickname,
          event.comment || 'Assalamualaikum pak!',
          undefined,
          event.ktp,
          event.rank?.id
        );
        soundEngine.playSpawn();
      }
      return;
    }

    if (event.type === 'like') {
      soundEngine.playLikeEnergy();
      const wasSleeping = now < this.guardSleepEndsAt;
      if (wasSleeping) {
        this.guardSleepEndsAt = 0;
        this.guardAlertJump = 1;
        this.setGuardSpeech('EH! KAGET!', 2.2);
        this.onBanner?.(
          'Pak Satpam Bangun!',
          `${event.nickname} tap layar membangunkan pos`,
          'emerald'
        );
      }
      this.burstParticles(-0.5, 1.8, -0.2, 10, 0xfb7185, 0xfcd34d);
      return;
    }

    if (event.type === 'gift') {
      const giftName = event.giftName || 'Gift';
      const coins = event.coins || 1;

      if (event.tier === 'small') {
        if (event.smallEffect === 'coffee') {
          this.flyingCupActive = true;
          this.flyingCupT = 0;
          this.flyingCup.visible = true;
          this.setGuardSpeech('Makasih kopinya!', 2.8);
          soundEngine.playCoffee();
          this.onBanner?.(
            'Kopi Hangat!',
            `${event.nickname} kirim ${giftName} (${coins} koin)`,
            'amber'
          );
        } else {
          this.setGuardSpeech('Hoaamm… ngantuk', 2.8);
          soundEngine.playSnore();
          this.onBanner?.(
            'Pak Satpam Ngantuk!',
            `${event.nickname} kirim ${giftName} — warga bebas lewat`,
            'amber'
          );
        }
        return;
      }

      if (event.tier === 'medium') {
        this.triggerDisturbance(event.disturbance || 'cats', event.nickname, giftName, coins);
        return;
      }

      if (event.tier === 'large') {
        this.triggerRazia(event.nickname, giftName, coins);
      }
    }
  }

  private triggerDisturbance(
    kind: DisturbanceType,
    nickname: string,
    giftName: string,
    coins: number
  ): void {
    if (this.disturbance) {
      this.scene.remove(this.disturbance.group);
      this.disturbance.bubbleEl.remove();
      this.disturbance = null;
    }
    this.trauma = Math.min(1, this.trauma + 0.4);

    const bubbleEl = document.createElement('div');
    bubbleEl.className =
      'pointer-events-none absolute top-0 left-0 whitespace-nowrap rounded-lg border border-slate-900 bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-slate-900 shadow-lg will-change-transform';
    this.overlayContainer?.appendChild(bubbleEl);

    if (kind === 'cats') {
      const built = buildFightingCats3D(this.textures);
      built.group.position.set(-4.6, 0.04, 2.25);
      this.scene.add(built.group);
      bubbleEl.textContent = 'MEONG!! GRRR!';
      this.disturbance = {
        kind: 'cats',
        group: built.group,
        catsSpin: built.spinCore,
        x: -4.6,
        z: 2.25,
        elapsed: 0,
        subTimer: 0,
        state: 'enter',
        bubbleEl,
        text: 'MEONG!! GRRR!',
      };
      this.setGuardSpeech('WOI KUCING!', 2.6);
      soundEngine.playCatFight();
      this.onBanner?.('Kucing Berantem!', `${nickname} kirim ${giftName} (${coins} koin)`, 'sky');
    } else if (kind === 'nasgor') {
      const built = buildNasgorCart3D(this.textures, !this.isSoftwareGl);
      built.group.position.set(4.8, 0.04, 3.12);
      this.scene.add(built.group);
      bubbleEl.textContent = 'TEK-TEK! Nasgor!';
      this.disturbance = {
        kind: 'nasgor',
        group: built.group,
        nasgorRig: built,
        x: 4.8,
        z: 3.12,
        elapsed: 0,
        subTimer: 0,
        state: 'enter',
        bubbleEl,
        text: 'TEK-TEK! Nasgor!',
      };
      this.setGuardSpeech('Nasgor bang, satu!', 3.2);
      soundEngine.playTekTek();
      this.onBanner?.(
        'Tukang Nasgor Lewat!',
        `Tek-tek! ${nickname} (${coins} koin)`,
        'amber'
      );
    } else if (kind === 'maling') {
      const built = buildMalingAyam3D(this.textures, !this.isSoftwareGl);
      built.group.position.set(5.4, 0.04, 1.95);
      built.group.rotation.y = -Math.PI / 2;
      this.scene.add(built.group);
      bubbleEl.textContent = 'KUKURUYUUK!!';
      this.disturbance = {
        kind: 'maling',
        group: built.group,
        malingRig: built,
        x: 5.4,
        z: 1.95,
        elapsed: 0,
        subTimer: 0,
        state: 'enter',
        bubbleEl,
        text: 'KUKURUYUUK!!',
      };
      this.kentonganSwing = 1.1;
      this.guardAlertJump = 1;
      this.setGuardSpeech('WOI MALING AYAM!', 3.2);
      soundEngine.playMalingAlert();
      this.onBanner?.('Maling Ayam Kabur!', `${nickname} kirim ${giftName} (${coins} koin)`, 'rose');
    } else if (kind === 'brong') {
      const built = buildMotorBrong3D(this.textures, !this.isSoftwareGl, 'brong');
      built.group.position.set(6.8, 0.04, 2.55);
      this.scene.add(built.group);
      bubbleEl.textContent = 'BRUUMMM!! MBER!';
      this.disturbance = {
        kind: 'brong',
        group: built.group,
        bikeRig: built,
        x: 6.8,
        z: 2.55,
        elapsed: 0,
        subTimer: 0,
        state: 'enter',
        bubbleEl,
        text: 'BRUUMMM!! MBER!',
      };
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.setGuardSpeech('PELAN-PELAN WOI!', 3.0);
      soundEngine.playMotorBrong();
      this.onBanner?.('Motor Knalpot Brong!', `${nickname} kirim ${giftName} (${coins} koin)`, 'amber');
    } else {
      const group = buildPocong3D(this.textures, !this.isSoftwareGl);
      group.position.set(5.5, 0.14, -1.2);
      this.scene.add(group);
      bubbleEl.textContent = 'Nyasar pak…';
      this.disturbance = {
        kind: 'pocong',
        group,
        x: 5.5,
        z: -1.2,
        elapsed: 0,
        subTimer: 0,
        state: 'enter',
        bubbleEl,
        text: 'Nyasar pak…',
      };
      this.setGuardSpeech('ASTAGA… POCONG?!', 3.4);
      this.guardAlertJump = 1;
      soundEngine.playPocongHop();
      this.onBanner?.('Pocong Nyasar!', `${nickname} kirim ${giftName} (${coins} koin)`, 'sky');
    }
  }

  private triggerRazia(nickname: string, giftName: string, coins: number): void {
    this.trauma = 1;
    this.kentonganSwing = 1.6;
    this.guardAlertJump = 1;
    this.setGuardSpeech('RAZIA! BUBAR!', 4.2);
    soundEngine.playRaziaAlarm();
    this.onBanner?.(
      'RAZIA GABUNGAN!',
      `${nickname} kirim ${giftName} (${coins} koin) — KACAU!`,
      'rose'
    );

    while (this.residents.length < 4) {
      const sample = SAMPLE_USERS[(this.residentSeq + this.residents.length) % SAMPLE_USERS.length];
      this.spawnResident(sample.username, sample.nickname, 'Lewat pak!', -2.2 + Math.random() * 5.2);
    }

    for (const r of this.residents) {
      r.phase = 'panic';
      r.speech = PANIC_DIALOGS[Math.floor(Math.random() * PANIC_DIALOGS.length)];
      r.speechTimer = 4.5;
      r.speed = 3.8 + Math.random() * 1.4;
      r.facing = r.x < 0 ? -1 : 1;
    }

    this.burstParticles(0.2, 2.2, 1.0, 22, 0xef4444, 0x3b82f6);
  }

  private spawnResident(
    username: string,
    nickname: string,
    comment: string,
    overrideX?: number,
    ktpInfo?: KtpInspection,
    rankOverride?: ResidentRankId
  ): void {
    if (this.residents.length >= 8) {
      const old = this.residents.shift()!;
      this.scene.remove(old.rig.group);
      old.labelEl.remove();
      old.bubbleEl.remove();
      old.ktpEl.remove();
    }
    this.residentSeq += 1;
    const ktp = ktpInfo || pickKtpInspection();
    const outfit = OUTFITS[this.residentSeq % OUTFITS.length];
    const rig = buildResident3D(outfit, this.textures, this.residentSeq, !this.isSoftwareGl);
    const userKey = username.toLowerCase();
    const resolvedRank: ResidentRankId =
      rankOverride || (this.vipUsernames.has(userKey) ? 'sultan' : this.rankMap.get(userKey) || 'baru');
    rig.umbrella.visible = this.weatherMode === 'rain';
    rig.vipCrown.visible = resolvedRank === 'sultan' || this.vipUsernames.has(userKey);
    rig.rankSling.visible = resolvedRank === 'kos';
    rig.rankPeci.visible = resolvedRank === 'rt';
    rig.rankAura.visible = resolvedRank === 'sultan' || this.vipUsernames.has(userKey);
    const startX = overrideX ?? 4.35 + (this.residentSeq % 3) * 0.4;
    const laneZ = 1.35 + (this.residentSeq % 3) * 0.48;
    rig.group.position.set(startX, 0.04, laneZ);
    rig.group.rotation.y = -Math.PI / 2;
    this.scene.add(rig.group);

    const labelEl = document.createElement('div');
    labelEl.className =
      'pointer-events-none absolute top-0 left-0 flex flex-col items-center will-change-transform';
    const nameRow = document.createElement('div');
    nameRow.className =
      'flex items-center gap-1 rounded bg-slate-950/82 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow';
    const avatarUrl = this.avatarMap.get(userKey);
    if (avatarUrl) {
      const av = document.createElement('img');
      av.src = avatarUrl;
      av.alt = '';
      av.className = 'h-3.5 w-3.5 shrink-0 rounded-full object-cover ring-1 ring-amber-300/60';
      av.referrerPolicy = 'no-referrer';
      av.onerror = () => av.remove();
      nameRow.appendChild(av);
    } else {
      const initials = (nickname || username || 'W')
        .replace(/^@/, '')
        .slice(0, 1)
        .toUpperCase();
      const hueColors = ['bg-amber-500', 'bg-sky-500', 'bg-emerald-500', 'bg-rose-500', 'bg-violet-500'];
      const badge = document.createElement('span');
      badge.className = `flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[8px] font-bold text-slate-950 ${
        hueColors[this.residentSeq % hueColors.length]
      }`;
      badge.textContent = initials;
      nameRow.appendChild(badge);
    }
    const nameEl = document.createElement('span');
    nameEl.className = 'max-w-[100px] truncate';
    nameEl.textContent = this.vipUsernames.has(userKey) ? `👑 @${username}` : `@${username}`;
    nameRow.appendChild(nameEl);
    labelEl.appendChild(nameRow);

    const bubbleEl = document.createElement('div');
    bubbleEl.className =
      'pointer-events-none absolute top-0 left-0 max-w-[155px] truncate rounded-lg border border-slate-900 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-900 shadow-md will-change-transform';
    bubbleEl.textContent = comment;

    const ktpEl = document.createElement('div');
    ktpEl.className = `pointer-events-none absolute top-0 left-0 hidden whitespace-nowrap rounded border px-1.5 py-0.5 text-[9.5px] font-bold shadow will-change-transform ${
      ktp.isWarning
        ? 'border-amber-300 bg-amber-950/90 text-amber-200'
        : 'border-emerald-300/70 bg-emerald-950/90 text-emerald-200'
    }`;
    ktpEl.textContent = ktp.label;

    this.overlayContainer?.appendChild(labelEl);
    this.overlayContainer?.appendChild(bubbleEl);
    this.overlayContainer?.appendChild(ktpEl);

    this.residents.push({
      id: `res3d-${this.residentSeq}-${Date.now()}`,
      username,
      nickname,
      rig,
      x: startX,
      z: laneZ,
      speed: 1.5 + (this.residentSeq % 3) * 0.25,
      phase: 'approaching',
      waitTimer: 0,
      walkDist: 0,
      speech: comment,
      speechTimer: 3.8,
      facing: -1,
      sneaking: false,
      rank: resolvedRank,
      ktp,
      ktpChecked: false,
      labelEl,
      bubbleEl,
      ktpEl,
      nameEl,
    });
  }

  public setGuardSpeech(text: string, duration: number): void {
    this.guardSpeech = text;
    this.guardSpeechTimer = duration;
  }

  public setHansipSpeech(text: string, duration: number): void {
    this.hansipSpeech = text;
    this.hansipSpeechTimer = duration;
  }

  public triggerBossHitEffect(): void {
    this.bossHitFlash = 1.0;
    this.trauma = Math.min(1, this.trauma + 0.22);
    const bx = this.bossRig ? this.bossRig.group.position.x : 0.45;
    const bz = this.bossRig ? this.bossRig.group.position.z : 2.68;
    this.burstParticles(bx, 1.5, bz, 12, 0xfef08a, 0xf43f5e);
    soundEngine.playBossHit();
  }

  public syncBoss(boss: BossBattleState | null): void {
    if (!boss) {
      if (this.bossRig) {
        this.scene.remove(this.bossRig.group);
        this.bossRig = null;
      }
      this.bossKind = null;
      this.bossActive = false;
      this.bossLastHitSeen = 0;
      this.bossDefeatTimer = 0;
      return;
    }

    if (!this.bossRig || this.bossKind !== boss.kind) {
      if (this.bossRig) this.scene.remove(this.bossRig.group);
      this.bossRig = buildBoss3D(boss.kind, this.textures, !this.isSoftwareGl);
      this.bossRig.group.position.set(0.45, 0.04, 2.68);
      this.bossRig.group.rotation.y = -0.68;
      this.scene.add(this.bossRig.group);
      this.bossKind = boss.kind;
      this.bossLastHitSeen = boss.lastHitAt;
      this.bossDefeatTimer = 0;
      if (!boss.resolved) {
        this.bossActive = true;
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.dogBarkTimer = 4.0;
        this.setGuardSpeech(`SIAGA! ${boss.name}!`, 3.4);
        soundEngine.playBossRoar();
      }
    }

    if (boss.lastHitAt > this.bossLastHitSeen) {
      this.bossLastHitSeen = boss.lastHitAt;
      this.triggerBossHitEffect();
    }

    if (boss.resolved) {
      if (this.bossActive && boss.won) {
        this.bossDefeatTimer = 1.6;
        this.burstParticles(0.45, 1.6, 2.68, 24, 0xfef08a, 0x34d399);
        this.triggerFireworks();
        this.triggerHighlightCamera(0.4, 2.1, -2.2, 3.8);
        soundEngine.playApplause();
        this.setGuardSpeech(`MENANG! ${boss.name} tumbang!`, 3.6);
      }
      this.bossActive = false;
    } else {
      this.bossActive = true;
    }
  }

  private burstParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorA: number,
    colorB: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.7 + Math.random() * 0.5;
      p.mesh.position.set(
        x + (Math.random() - 0.5) * 1.2,
        y + (Math.random() - 0.5) * 0.6,
        z + (Math.random() - 0.5) * 0.8
      );
      p.vx = (Math.random() - 0.5) * 3.8;
      p.vy = 1.6 + Math.random() * 2.8;
      p.vz = (Math.random() - 0.5) * 2.5;
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(i % 2 === 0 ? colorA : colorB);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
      p.mesh.visible = true;
    }
  }

  private spawnSmoke(x: number, y: number, z: number, colorHex = 0xe2e8f0, startScale = 0.7): void {
    const s = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    s.active = true;
    s.life = 0;
    s.maxLife = 1.2 + Math.random() * 0.6;
    s.startScale = startScale;
    s.mesh.position.set(x, y, z);
    s.vx = (Math.random() - 0.5) * 0.35;
    s.vy = 0.65 + Math.random() * 0.4;
    s.vz = (Math.random() - 0.5) * 0.2;
    (s.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    s.mesh.scale.setScalar(startScale);
    s.mesh.visible = true;
  }

  private update(dt: number, now: number): void {
    this.elapsed += dt;
    this.skyUniforms.uTime.value = this.elapsed;
    this.trauma = Math.max(0, this.trauma - dt * 1.15);
    this.kentonganSwing = Math.max(0, this.kentonganSwing - dt * 0.6);
    this.guardAlertJump = Math.max(0, this.guardAlertJump - dt * 2.6);

    if (this.guardSpeechTimer > 0) {
      this.guardSpeechTimer -= dt;
      if (this.guardSpeechTimer <= 0) this.guardSpeech = '';
    }

    const isRaid = now < this.raidEndsAt;
    const isSleeping = now < this.guardSleepEndsAt && !isRaid;
    const isCoffee = now < this.guardCoffeeEndsAt && !isRaid && !isSleeping;
    const isSpotlight = now < this.spotlightEndsAt;
    const isRaining = this.weatherMode === 'rain';
    const anyoneWaiting = this.residents.some((r) => r.phase === 'waiting');

    // Dynamic Time-of-Day atmosphere interpolation + blackout dimming + lightning flash
    const pal = computeTimeOfDayPalette(this.nightMinutes);
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    if (isRaining) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 10 + Math.random() * 8;
        window.setTimeout(() => {
          if (!this.disposed) soundEngine.playThunder();
        }, 420);
      }
    }
    const flashBoost = this.lightningFlash > 0.72 || (this.lightningFlash > 0.3 && this.lightningFlash < 0.44)
      ? this.lightningFlash
      : this.lightningFlash * 0.35;
    if (this.lightningBolt) {
      this.lightningBolt.visible = this.lightningFlash > 0.62;
      if (this.lightningBolt.visible) {
        this.lightningBolt.rotation.z = Math.sin(this.elapsed * 40) * 0.08;
      }
    }
    const dimFactor = this.blackoutActive ? 0.16 : 1.0;

    this.skyUniforms.uZenith.value.setRGB(
      Math.min(1, pal.zenith[0] * (this.blackoutActive ? 0.45 : 1) + flashBoost * 0.52),
      Math.min(1, pal.zenith[1] * (this.blackoutActive ? 0.45 : 1) + flashBoost * 0.58),
      Math.min(1, pal.zenith[2] * (this.blackoutActive ? 0.5 : 1) + flashBoost * 0.7)
    );
    this.skyUniforms.uMid.value.setRGB(
      Math.min(1, pal.mid[0] * (this.blackoutActive ? 0.4 : 1) + flashBoost * 0.45),
      Math.min(1, pal.mid[1] * (this.blackoutActive ? 0.4 : 1) + flashBoost * 0.5),
      Math.min(1, pal.mid[2] * (this.blackoutActive ? 0.45 : 1) + flashBoost * 0.65)
    );
    this.skyUniforms.uHorizon.value.setRGB(
      Math.min(1, pal.horizon[0] * (this.blackoutActive ? 0.32 : 1) + flashBoost * 0.35),
      Math.min(1, pal.horizon[1] * (this.blackoutActive ? 0.32 : 1) + flashBoost * 0.42),
      Math.min(1, pal.horizon[2] * (this.blackoutActive ? 0.38 : 1) + flashBoost * 0.55)
    );
    this.skyUniforms.uStarAlpha.value = isRaining ? pal.starAlpha * 0.25 : pal.starAlpha;
    (this.moonSprite.material as THREE.SpriteMaterial).opacity =
      (isRaining ? pal.moonOpacity * 0.35 : pal.moonOpacity) * (this.blackoutActive ? 0.5 : 1);
    const isKliwon = this.currentTheme === 'kliwon';
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(
        this.blackoutActive ? 0x050811 : isKliwon ? 0x0d211d : pal.fogHex
      );
      this.scene.fog.density =
        (isRaining ? pal.fogDensity + 0.012 : pal.fogDensity) + (isKliwon ? 0.022 : 0);
    }
    this.hemiLight.color.setHex(isKliwon ? 0x4b7b70 : pal.hemiSkyHex);
    this.hemiLight.intensity =
      (isRaining ? pal.hemiIntensity * 0.88 : pal.hemiIntensity) * dimFactor + flashBoost * 1.4;
    this.moonKeyLight.color.setHex(isKliwon ? 0x86efac : pal.moonKeyHex);
    this.moonKeyLight.intensity =
      (isRaining ? pal.moonKeyIntensity * 0.65 : pal.moonKeyIntensity) * dimFactor + flashBoost * 1.65;
    this.alleyLight.intensity = this.blackoutActive ? 0 : 22;
    this.streetLight.intensity = this.blackoutActive ? 0 : 14;

    // Rain weather system, wet road reflections & puddle ripples
    this.rainLines.visible = isRaining;
    this.roadMat.roughness = isRaining ? 0.58 : 1.0;
    this.roadMat.metalness = isRaining ? 0.32 : 0.08;
    if (isRaining) {
      const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const speedY = 14.5 * dt;
      const driftX = -2.2 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i] += driftX;
        arr[i + 1] -= speedY;
        arr[i + 3] += driftX;
        arr[i + 4] -= speedY;
        if (arr[i + 1] < 0) {
          const rx = (Math.random() - 0.5) * 18;
          const ry = 9.5 + Math.random() * 2.5;
          arr[i] = rx;
          arr[i + 1] = ry;
          arr[i + 3] = rx - 0.08;
          arr[i + 4] = ry - 0.58;
        }
      }
      posAttr.needsUpdate = true;

      this.rippleAccum += dt;
      if (this.rippleAccum > 0.14) {
        this.rippleAccum = 0;
        const rp = this.ripples[this.rippleCursor];
        this.rippleCursor = (this.rippleCursor + 1) % this.ripples.length;
        rp.active = true;
        rp.life = 0;
        rp.mesh.position.set((Math.random() - 0.5) * 7.2, 0.039, 1.05 + Math.random() * 2.3);
        rp.mesh.scale.setScalar(0.5);
        rp.mesh.visible = true;
      }
    }
    for (const rp of this.ripples) {
      if (!rp.active) continue;
      rp.life += dt;
      if (rp.life >= rp.maxLife) {
        rp.active = false;
        rp.mesh.visible = false;
        continue;
      }
      const prog = rp.life / rp.maxLife;
      rp.mesh.scale.setScalar(0.5 + prog * 2.4);
      (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.42;
    }

    // Milestone sweeping golden spotlight
    if (isSpotlight) {
      this.milestoneSpot.intensity = 55;
      this.milestoneSpot.target.position.set(
        Math.sin(this.elapsed * 2.4) * 2.4,
        0,
        0.5 + Math.cos(this.elapsed * 1.8) * 0.6
      );
      this.milestoneSpotBeam.visible = true;
      this.milestoneSpotBeam.rotation.z = Math.sin(this.elapsed * 2.4) * 0.28;
    } else {
      this.milestoneSpot.intensity = THREE.MathUtils.damp(this.milestoneSpot.intensity, 0, 5, dt);
      this.milestoneSpotBeam.visible = false;
    }

    // Periodic passing Motor Ojol cruising foreground road
    if (!this.ojolActive) {
      this.ojolTimer -= dt;
      if (this.ojolTimer <= 0 && !this.disturbance) {
        this.ojolActive = true;
        this.ojolX = 8.2;
        this.passingOjol.group.visible = true;
      }
    } else {
      this.ojolX -= dt * 3.8;
      this.passingOjol.group.position.set(
        this.ojolX,
        0.04 + Math.abs(Math.sin(this.elapsed * 16)) * 0.025,
        2.85
      );
      this.passingOjol.wheelF.rotation.z += dt * 13;
      this.passingOjol.wheelR.rotation.z += dt * 13;
      if (this.ojolX < -8.6) {
        this.ojolActive = false;
        this.passingOjol.group.visible = false;
        this.ojolTimer = 14 + Math.random() * 8;
      }
    }

    // Steam & smoke emissions (coffee mugs + nasgor cart + motor brong exhaust)
    this.smokeAccum += dt;
    if (this.smokeAccum > 0.16) {
      this.smokeAccum = 0;
      if (isCoffee) {
        this.spawnSmoke(this.guardX + 0.34, 1.48, this.guardZ + 0.22, 0xf8fafc, 0.48);
      }
      if (this.disturbance?.kind === 'nasgor') {
        this.spawnSmoke(this.disturbance.x - 0.1, 1.65, this.disturbance.z, 0xf1f5f9, 0.85);
      }
      if (this.disturbance?.kind === 'brong') {
        this.spawnSmoke(this.disturbance.x + 0.85, 0.48, this.disturbance.z + 0.2, 0x94a3b8, 0.9);
      }
    }
    // Gentle continuous rising coffee steam curls from Pos window sill & Bang Hansip's mug
    this.steamAccum += dt;
    if (this.steamAccum > 0.34) {
      this.steamAccum = 0;
      this.spawnSmoke(-1.9, 1.56, -0.28, 0xf8fafc, 0.28);
      this.spawnSmoke(-3.14, 1.16, 0.34, 0xf8fafc, 0.26);
    }

    // Drifting clouds
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += dt * (0.28 + i * 0.08);
      if (c.position.x > 11) c.position.x = -11;
    }

    // Swinging hanging bulb & kentongan
    this.posRig.bulbPivot.rotation.z = Math.sin(this.elapsed * 1.6) * 0.09;
    this.posRig.kentonganPivot.rotation.z =
      Math.sin(this.elapsed * 22) * this.kentonganSwing * 0.45;
    this.posLampLight.intensity = this.blackoutActive ? 0.4 : 15 + Math.sin(this.elapsed * 5.2) * 1.2;

    // Blackout or !senter flashlight sweep from Pak Satpam
    if (this.flashlightSweepTimer > 0) this.flashlightSweepTimer -= dt;
    if (this.blackoutActive || this.flashlightSweepTimer > 0) {
      const waitRes = this.residents.find((r) => r.phase === 'waiting' || r.phase === 'approaching');
      const sweepTargetX = waitRes ? waitRes.x : 1.6 + Math.sin(this.elapsed * 1.45) * 2.2;
      const sweepTargetZ = waitRes ? waitRes.z : 1.9 + Math.cos(this.elapsed * 1.1) * 0.7;
      this.flashlightSpot.position.set(this.guardX + 0.25, 1.22, this.guardZ + 0.25);
      this.flashlightSpot.target.position.set(sweepTargetX, 0.55, sweepTargetZ);
      this.flashlightSpot.intensity = 58;
      this.flashlightBeam.visible = true;
      const dx = sweepTargetX - (this.guardX + 0.25);
      const dz = sweepTargetZ - (this.guardZ + 0.25);
      const yaw = Math.atan2(dz, dx);
      this.flashlightBeam.position.set(
        this.guardX + 0.25 + Math.cos(yaw) * 2.95,
        1.0,
        this.guardZ + 0.25 + Math.sin(yaw) * 2.95
      );
      this.flashlightBeam.rotation.set(0, -yaw, Math.PI / 2);
    } else {
      this.flashlightSpot.intensity = THREE.MathUtils.damp(this.flashlightSpot.intensity, 0, 8, dt);
      this.flashlightBeam.visible = false;
    }

    // Pos Ronda upgrade animations (spinning fan L1, cycling disco lights L2)
    if (this.posUpgradeL1.visible) {
      this.posFanBlade.rotation.z += dt * 11;
    }
    if (this.posUpgradeL2.visible && this.discoBulbs.length > 0) {
      const hueBase = (this.elapsed * 0.45) % 1;
      for (let i = 0; i < this.discoBulbs.length; i++) {
        this.discoBulbs[i].color.setHSL((hueBase + i * 0.18) % 1, 0.92, 0.62);
      }
    }

    // Co-host Bang Hansip idle / speaking gesture animation
    if (this.hansipSpeechTimer > 0) {
      this.hansipSpeechTimer -= dt;
      if (this.hansipSpeechTimer <= 0) this.hansipSpeech = '';
      this.hansipRig.armR.rotation.x = -0.35 + Math.sin(this.elapsed * 7.5) * 0.26;
      this.hansipRig.forearmR.rotation.x = -0.45 + Math.sin(this.elapsed * 8.5) * 0.22;
      this.hansipRig.head.rotation.y = Math.sin(this.elapsed * 3.8) * 0.28 + 0.18;
      this.hansipRig.head.rotation.x = Math.sin(this.elapsed * 6.0) * 0.1;
    } else {
      this.hansipRig.armR.rotation.x = Math.sin(this.elapsed * 1.4) * 0.14;
      this.hansipRig.forearmR.rotation.x = -0.18 + Math.sin(this.elapsed * 1.4) * 0.18;
      this.hansipRig.head.rotation.y = Math.sin(this.elapsed * 0.75) * 0.22;
      this.hansipRig.head.rotation.x = Math.sin(this.elapsed * 1.4) * 0.08;
    }

    // Anjing Kampung guard dog barking on maling / pocong / razia / boss / soundboard
    const threatActive =
      isRaid ||
      this.bossActive ||
      this.disturbance?.kind === 'maling' ||
      this.disturbance?.kind === 'pocong' ||
      this.dogBarkTimer > 0;
    if (this.dogBarkTimer > 0) this.dogBarkTimer -= dt;
    if (threatActive) {
      this.dogRig.group.position.y = 0.04 + Math.abs(Math.sin(this.elapsed * 16)) * 0.14;
      this.dogRig.tail.rotation.x = Math.sin(this.elapsed * 26) * 0.55;
      this.dogRig.head.rotation.z = Math.sin(this.elapsed * 16) * 0.16;
      this.dogRig.group.rotation.y = this.disturbance ? 0.1 : -0.1;
    } else {
      this.dogRig.group.position.y = 0.04;
      this.dogRig.tail.rotation.x = Math.sin(this.elapsed * 4.5) * 0.28;
      this.dogRig.head.rotation.z = 0;
      this.dogRig.group.rotation.y = -0.35;
    }

    // Siren Lights during Razia Gabungan
    if (isRaid) {
      const flash = Math.floor(this.elapsed * 8) % 2 === 0;
      this.sirenRed.intensity = flash ? 65 : 6;
      this.sirenBlue.intensity = !flash ? 65 : 6;
      if (Math.random() < dt * 4) this.kentonganSwing = 1.0;
    } else {
      this.sirenRed.intensity = THREE.MathUtils.damp(this.sirenRed.intensity, 0, 8, dt);
      this.sirenBlue.intensity = THREE.MathUtils.damp(this.sirenBlue.intensity, 0, 8, dt);
    }

    // Pak Satpam mood & articulation
    if (isRaid) {
      this.guardMood = 'alert';
      const tx = -0.7 + Math.sin(this.elapsed * 5.5) * 1.6;
      const dx = tx - this.guardX;
      this.guardX += dx * Math.min(1, dt * 8);
      this.guardWalkDist += Math.abs(dx) * 4;
      this.guardRig.group.rotation.y = dx >= 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
    } else if (isSleeping) {
      this.guardMood = 'sleep';
      this.guardX = THREE.MathUtils.damp(this.guardX, -1.9, 4, dt);
      this.guardRig.group.rotation.y = THREE.MathUtils.damp(this.guardRig.group.rotation.y, 0.25, 4, dt);
    } else if (isCoffee) {
      this.guardMood = 'coffee';
      this.guardX = THREE.MathUtils.damp(this.guardX, -1.35, 4, dt);
      this.guardRig.group.rotation.y = THREE.MathUtils.damp(this.guardRig.group.rotation.y, 0.2, 4, dt);
    } else if (anyoneWaiting) {
      this.guardMood = 'checking';
      this.guardX = THREE.MathUtils.damp(this.guardX, -0.95, 4, dt);
      this.guardRig.group.rotation.y = THREE.MathUtils.damp(this.guardRig.group.rotation.y, 0.6, 5, dt);
    } else {
      this.guardMood = 'stand';
      this.guardX = THREE.MathUtils.damp(this.guardX, -1.35, 4, dt);
      this.guardRig.group.rotation.y = THREE.MathUtils.damp(this.guardRig.group.rotation.y, 0.14, 4, dt);
    }

    const jumpY = Math.sin(this.guardAlertJump * Math.PI) * 0.65;
    const walkBob =
      this.guardMood === 'alert' ? Math.abs(Math.sin(this.elapsed * 18)) * 0.16 : 0;
    this.guardRig.group.position.set(this.guardX, 0.02 + jumpY + walkBob, this.guardZ);
    this.guardRig.body.rotation.x = this.guardMood === 'sleep' ? 0.24 : 0;
    this.guardRig.body.rotation.z =
      this.guardMood === 'sleep' ? 0.14 : Math.sin(this.elapsed * 1.9) * 0.025;
    this.guardRig.head.rotation.x = this.guardMood === 'sleep' ? 0.22 : 0;
    this.guardRig.baton.visible = this.guardMood !== 'coffee';
    this.guardRig.coffeeMug.visible = this.guardMood === 'coffee';
    this.guardRig.snotBubble.visible = this.guardMood === 'sleep';
    if (this.guardMood === 'sleep') {
      const bs = 0.75 + Math.sin(this.elapsed * 2.8) * 0.45;
      this.guardRig.snotBubble.scale.setScalar(bs);
    }
    // Auto-blink every 2.6-4.8s (overridden when asleep)
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.6 + Math.random() * 2.2;
      this.blinkAmount = 0.13;
    }
    if (this.blinkAmount > 0) this.blinkAmount = Math.max(0, this.blinkAmount - dt);
    const eyeOpenY =
      this.guardMood === 'sleep'
        ? 0.16
        : this.blinkAmount > 0
          ? 0.12 + Math.abs(this.blinkAmount - 0.065) * 13.5
          : 1.0;
    this.guardRig.eyeL.scale.y = Math.min(1.04, eyeOpenY);
    this.guardRig.eyeR.scale.y = Math.min(1.04, eyeOpenY);

    // Dynamic eyebrow poses based on mood / blackout / !senter / !joget
    const isAlertLike =
      this.guardMood === 'alert' ||
      this.blackoutActive ||
      this.flashlightSweepTimer > 0 ||
      this.disturbanceEndsAt > now;
    const targetBrowTilt = isAlertLike
      ? -0.26
      : this.guardMood === 'sleep'
        ? 0.22
        : this.guardMood === 'coffee' || this.guardDanceTimer > 0
          ? 0.16
          : 0.07;
    const targetBrowY = isAlertLike
      ? 0.338
      : this.guardMood === 'coffee' || this.guardDanceTimer > 0
        ? 0.364
        : this.guardMood === 'sleep'
          ? 0.342
          : 0.352;
    this.guardRig.browL.rotation.z = THREE.MathUtils.damp(this.guardRig.browL.rotation.z, targetBrowTilt, 10, dt);
    this.guardRig.browR.rotation.z = THREE.MathUtils.damp(this.guardRig.browR.rotation.z, -targetBrowTilt, 10, dt);
    this.guardRig.browL.position.y = THREE.MathUtils.damp(this.guardRig.browL.position.y, targetBrowY, 10, dt);
    this.guardRig.browR.position.y = THREE.MathUtils.damp(this.guardRig.browR.position.y, targetBrowY, 10, dt);

    // Lip-sync mouth animation during TTS speech
    const mouthScaleY = this.ttsSpeaking
      ? 0.65 + Math.abs(Math.sin(this.elapsed * 22)) * 1.45
      : this.guardMood === 'sleep'
        ? 1.15
        : 0.55;
    this.guardRig.mouth.scale.x = THREE.MathUtils.damp(this.guardRig.mouth.scale.x, mouthScaleY, 18, dt);

    // Subtle idle head nod while speaking
    if (this.ttsSpeaking && this.guardMood !== 'sleep') {
      this.guardRig.head.rotation.x += Math.sin(this.elapsed * 9) * 0.04;
      this.guardRig.head.rotation.y = Math.sin(this.elapsed * 3.1) * 0.08;
    } else if (this.guardMood !== 'sleep') {
      this.guardRig.head.rotation.y = Math.sin(this.elapsed * 0.85) * 0.09;
    }

    if (this.guardDanceTimer > 0) this.guardDanceTimer -= dt;
    if (this.guardDanceTimer > 0) {
      const s = Math.sin(this.elapsed * 11);
      this.guardRig.body.rotation.z = s * 0.14;
      this.guardRig.group.position.y = 0.02 + Math.abs(s) * 0.22;
      this.guardRig.legL.rotation.x = s * 0.36;
      this.guardRig.legR.rotation.x = -s * 0.36;
      this.guardRig.shinL.rotation.x = Math.max(0, -s) * 0.45;
      this.guardRig.shinR.rotation.x = Math.max(0, s) * 0.45;
      this.guardRig.armR.rotation.x = -1.65 + s * 0.55;
      this.guardRig.armL.rotation.x = -1.65 - s * 0.55;
      this.guardRig.armR.rotation.z = 0.16;
      this.guardRig.armL.rotation.z = -0.16;
      this.guardRig.forearmR.rotation.x = -0.75 + Math.cos(this.elapsed * 11) * 0.35;
      this.guardRig.forearmL.rotation.x = -0.75 - Math.cos(this.elapsed * 11) * 0.35;
    } else if (this.guardMood === 'alert') {
      const s = Math.sin(this.elapsed * 18);
      this.guardRig.legL.rotation.x = s * 0.58;
      this.guardRig.legR.rotation.x = -s * 0.58;
      this.guardRig.shinL.rotation.x = Math.max(0, -s) * 0.72;
      this.guardRig.shinR.rotation.x = Math.max(0, s) * 0.72;
      this.guardRig.armR.rotation.x = -1.55 + s * 0.45;
      this.guardRig.armL.rotation.x = -1.1 - s * 0.45;
      this.guardRig.armR.rotation.z = 0.12;
      this.guardRig.armL.rotation.z = -0.12;
      this.guardRig.forearmR.rotation.x = -0.85;
      this.guardRig.forearmL.rotation.x = -0.9;
    } else if (this.guardMood === 'coffee') {
      this.guardRig.legL.rotation.x = 0;
      this.guardRig.legR.rotation.x = 0;
      this.guardRig.shinL.rotation.x = 0;
      this.guardRig.shinR.rotation.x = 0;
      this.guardRig.armR.rotation.x = -0.58 + Math.sin(this.elapsed * 2.2) * 0.14;
      this.guardRig.armR.rotation.z = 0.08;
      this.guardRig.forearmR.rotation.x = -1.05 + Math.sin(this.elapsed * 2.2) * 0.18;
      this.guardRig.armL.rotation.x = -0.12;
      this.guardRig.armL.rotation.z = -0.09;
      this.guardRig.forearmL.rotation.x = -0.25;
    } else if (this.guardMood === 'sleep') {
      this.guardRig.legL.rotation.x = 0;
      this.guardRig.legR.rotation.x = 0;
      this.guardRig.shinL.rotation.x = 0.08;
      this.guardRig.shinR.rotation.x = 0.08;
      this.guardRig.armR.rotation.x = 0.18;
      this.guardRig.armR.rotation.z = 0.06;
      this.guardRig.forearmR.rotation.x = -0.35;
      this.guardRig.armL.rotation.x = 0.16;
      this.guardRig.armL.rotation.z = -0.06;
      this.guardRig.forearmL.rotation.x = -0.35;
    } else {
      const breath = Math.sin(this.elapsed * 1.9);
      this.guardRig.legL.rotation.x = 0;
      this.guardRig.legR.rotation.x = 0;
      this.guardRig.shinL.rotation.x = 0.02;
      this.guardRig.shinR.rotation.x = 0.02;
      this.guardRig.armR.rotation.x = this.guardMood === 'checking' ? -0.55 : 0.08 + breath * 0.03;
      this.guardRig.armR.rotation.z = 0.09;
      this.guardRig.forearmR.rotation.x = this.guardMood === 'checking' ? -0.78 : -0.32 + breath * 0.03;
      this.guardRig.armL.rotation.x = this.ttsSpeaking ? -0.32 + Math.sin(this.elapsed * 5.2) * 0.16 : -0.04;
      this.guardRig.armL.rotation.z = -0.09;
      this.guardRig.forearmL.rotation.x = this.ttsSpeaking ? -0.68 + Math.cos(this.elapsed * 5.2) * 0.18 : -0.26;
    }

    // Flying coffee cup arc
    if (this.flyingCupActive) {
      this.flyingCupT += dt * 1.5;
      if (this.flyingCupT >= 1) {
        this.flyingCupActive = false;
        this.flyingCup.visible = false;
        this.burstParticles(this.guardX, 1.8, this.guardZ, 8, 0xfbbf24, 0xfef3c7);
      } else {
        const t = this.flyingCupT;
        this.flyingCup.position.set(
          THREE.MathUtils.lerp(5.2, this.guardX + 0.35, t),
          1.2 + Math.sin(t * Math.PI) * 3.1,
          THREE.MathUtils.lerp(2.2, this.guardZ + 0.3, t)
        );
        this.flyingCup.rotation.x += dt * 9;
        this.flyingCup.rotation.z += dt * 7;
      }
    }

    // Gate barrier rotation & diegetic energy tube
    const nearGate = this.residents.some(
      (r) => (r.phase === 'passing' || r.phase === 'waiting') && r.x > -1.2 && r.x < 3.6
    );
    this.gateTarget = isRaid
      ? 1.0
      : isSleeping
        ? 0.94
        : nearGate && this.portalEnergy > 12
          ? 0.95
          : this.portalEnergy > 60
            ? 0.28
            : 0;
    this.gateAngle = THREE.MathUtils.damp(this.gateAngle, this.gateTarget, 5.2, dt);
    this.portalRig.armPivot.rotation.z = this.gateAngle * (Math.PI * 0.42);
    const eFrac = Math.max(0.06, this.portalEnergy / 100);
    this.portalRig.energyMat.emissiveIntensity = 0.5 + eFrac * 1.7;
    _colorTmp.setHex(
      this.portalEnergy < 28 ? 0xef4444 : this.portalEnergy < 55 ? 0xf59e0b : 0x22c55e
    );
    this.portalRig.energyMat.color.copy(_colorTmp);
    this.portalRig.energyMat.emissive.copy(_colorTmp);

    // Update Residents
    const alive: ResidentActor[] = [];
    for (const r of this.residents) {
      if (r.speechTimer > 0) r.speechTimer -= dt;

      if (r.phase === 'panic') {
        r.x += r.facing * r.speed * dt;
        r.walkDist += r.speed * dt;
        r.rig.group.rotation.y = r.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
        const pSwing = Math.sin(this.elapsed * 22) * 0.78;
        r.rig.legL.rotation.x = pSwing;
        r.rig.legR.rotation.x = -pSwing;
        r.rig.shinL.rotation.x = Math.max(0, -pSwing) * 0.85;
        r.rig.shinR.rotation.x = Math.max(0, pSwing) * 0.85;
        r.rig.armL.rotation.x = -2.4 + pSwing * 0.4;
        r.rig.armR.rotation.x = -2.4 - pSwing * 0.4;
        r.rig.group.position.set(r.x, 0.04 + Math.abs(Math.sin(this.elapsed * 22)) * 0.14, r.z);
        if (Math.abs(r.x) < 7.8) {
          alive.push(r);
        } else {
          this.scene.remove(r.rig.group);
          r.labelEl.remove();
          r.bubbleEl.remove();
          r.ktpEl.remove();
        }
        continue;
      }

      if (r.phase === 'approaching') {
        r.x -= r.speed * dt;
        r.walkDist += r.speed * dt;
        if (r.x <= 1.45) {
          if (isSleeping) {
            r.phase = 'passing';
            r.sneaking = true;
            r.speech = 'Hehe lolos!';
            r.speechTimer = 2.4;
          } else {
            r.phase = 'waiting';
            r.waitTimer = this.portalEnergy < 22 ? 2.4 : r.ktp.extraWaitSec;
            if (!r.ktpChecked) {
              r.ktpChecked = true;
              soundEngine.playKtpStamp();
              this.setGuardSpeech(r.ktp.guardReply, 2.2);
            }
          }
        }
      } else if (r.phase === 'waiting') {
        r.waitTimer -= dt;
        if (isSleeping || r.waitTimer <= 0) {
          r.phase = 'passing';
          r.sneaking = isSleeping;
          if (!isSleeping) {
            soundEngine.playGatePass();
            r.speech = 'Makasih pak!';
            r.speechTimer = 2.1;
          }
        }
      } else if (r.phase === 'passing') {
        // Turn and walk straight INTO the glowing complex alley behind the portal!
        r.x = THREE.MathUtils.damp(r.x, 1.05, 3.2, dt);
        r.z -= r.speed * (r.sneaking ? 1.35 : 1.05) * dt;
        r.walkDist += r.speed * dt;
        r.rig.group.rotation.y = Math.PI;
        if (r.z < -8.2) {
          this.scene.remove(r.rig.group);
          r.labelEl.remove();
          r.bubbleEl.remove();
          r.ktpEl.remove();
          continue;
        }
      }

      const wSwing = r.phase === 'waiting' ? 0 : Math.sin(r.walkDist * 4.2) * 0.48;
      const isPushup = (r.pushupTimer ?? 0) > 0;
      if (isPushup) {
        r.pushupTimer = Math.max(0, (r.pushupTimer ?? 0) - dt);
        const bob = Math.abs(Math.sin(this.elapsed * 11));
        r.rig.body.position.y = 0.55 - bob * 0.24;
        r.rig.armL.rotation.x = -1.6 + bob * 0.45;
        r.rig.armR.rotation.x = -1.6 + bob * 0.45;
        r.rig.legL.rotation.x = 0.35;
        r.rig.legR.rotation.x = 0.35;
        r.rig.shinL.rotation.x = -0.35;
        r.rig.shinR.rotation.x = -0.35;
      } else {
        r.rig.body.position.y = 0.55;
        r.rig.legL.rotation.x = wSwing;
        r.rig.legR.rotation.x = -wSwing;
        r.rig.shinL.rotation.x = r.phase === 'waiting' ? 0 : Math.max(0, -wSwing) * 0.68;
        r.rig.shinR.rotation.x = r.phase === 'waiting' ? 0 : Math.max(0, wSwing) * 0.68;
        r.rig.armL.rotation.x = -wSwing * 0.65;
        r.rig.armR.rotation.x = wSwing * 0.65;
      }
      const isSultan = r.rank === 'sultan' || this.vipUsernames.has(r.username.toLowerCase());
      r.rig.umbrella.visible = isRaining;
      r.rig.vipCrown.visible = isSultan;
      r.rig.rankAura.visible = isSultan;
      r.rig.rankPeci.visible = r.rank === 'rt' && !isSultan;
      r.rig.rankSling.visible = r.rank === 'kos' && !isSultan;
      if (isSultan) {
        r.rig.rankAura.rotation.z += dt * 1.4;
      }
      r.rig.group.position.set(
        r.x,
        0.04 + (r.phase === 'waiting' ? 0 : Math.abs(Math.sin(r.walkDist * 4.2)) * 0.08),
        r.z
      );
      alive.push(r);
    }
    this.residents = alive;

    // Update Disturbance
    if (this.disturbance) {
      const d = this.disturbance;
      d.elapsed += dt;
      d.subTimer += dt;
      if (d.kind === 'cats') {
        d.x += dt * 4.4;
        d.group.position.x = d.x;
        if (d.catsSpin) {
          d.catsSpin.rotation.z += dt * 11;
          d.catsSpin.rotation.y += dt * 8;
        }
        if (d.x > 7.8) {
          this.scene.remove(d.group);
          d.bubbleEl.remove();
          this.disturbance = null;
        }
      } else if (d.kind === 'nasgor') {
        d.x -= dt * 1.95;
        d.group.position.x = d.x;
        d.group.position.y = 0.04 + Math.abs(Math.sin(this.elapsed * 9)) * 0.04;
        if (d.nasgorRig) {
          for (const w of d.nasgorRig.wheels) w.rotation.z += dt * 5;
        }
        if (d.x < -7.8) {
          this.scene.remove(d.group);
          d.bubbleEl.remove();
          this.disturbance = null;
        }
      } else if (d.kind === 'maling') {
        d.x -= dt * 3.85;
        d.group.position.set(d.x, 0.04 + Math.abs(Math.sin(this.elapsed * 18)) * 0.14, d.z);
        if (d.malingRig) {
          const swing = Math.sin(this.elapsed * 18) * 0.72;
          d.malingRig.legL.rotation.x = swing;
          d.malingRig.legR.rotation.x = -swing;
          d.malingRig.sack.rotation.z = Math.sin(this.elapsed * 14) * 0.18;
        }
        if (d.x < -7.8) {
          this.scene.remove(d.group);
          d.bubbleEl.remove();
          this.disturbance = null;
        }
      } else if (d.kind === 'brong') {
        d.x -= dt * 6.4;
        d.group.position.set(d.x, 0.04 + Math.abs(Math.sin(this.elapsed * 24)) * 0.05, d.z);
        if (d.bikeRig) {
          d.bikeRig.wheelF.rotation.z += dt * 22;
          d.bikeRig.wheelR.rotation.z += dt * 22;
        }
        if (d.x < -8.6) {
          this.scene.remove(d.group);
          d.bubbleEl.remove();
          this.disturbance = null;
        }
      } else if (d.kind === 'pocong') {
        if (d.state === 'enter') {
          d.x -= dt * 2.2;
          if (d.x <= 1.25) {
            d.state = 'peek';
            d.subTimer = 0;
            d.bubbleEl.textContent = 'Nyasar pak…';
          }
        } else if (d.state === 'peek') {
          d.group.rotation.y = Math.sin(this.elapsed * 4.5) * 0.55;
          if (d.subTimer > 2.4) {
            d.state = 'flee';
            d.bubbleEl.textContent = 'MAAF SALAH GANG!';
          }
        } else {
          d.x += dt * 5.2;
        }
        const hop = Math.abs(Math.sin(this.elapsed * 7.2)) * (d.state === 'peek' ? 0.16 : 0.95);
        d.group.position.set(d.x, 0.14 + hop, d.z);
        if (d.x > 8.2) {
          this.scene.remove(d.group);
          d.bubbleEl.remove();
          this.disturbance = null;
        }
      }
    }

    // Update Fireflies
    for (const f of this.fireflies) {
      f.mesh.position.set(
        f.baseX + Math.sin(this.elapsed * f.speed + f.phase) * 0.35,
        f.baseY + Math.cos(this.elapsed * f.speed * 0.8 + f.phase) * 0.25,
        f.baseZ
      );
      const s = 0.65 + 0.55 * Math.sin(this.elapsed * 3.5 + f.phase);
      f.mesh.scale.setScalar(s);
    }

    // Gently swaying tropical trees in night breeze
    const windAmp = isRaining ? 0.048 : 0.022;
    for (let i = 0; i < this.trees.length; i++) {
      const tr = this.trees[i];
      tr.rotation.z = Math.sin(this.elapsed * (isRaining ? 1.8 : 0.85) + i * 1.45) * windAmp;
      tr.rotation.x = Math.cos(this.elapsed * 0.62 + i * 1.1) * (windAmp * 0.45);
    }

    // Fluttering moths / laron around porch bulb & streetlamp
    for (const m of this.moths) {
      m.mesh.visible = !this.blackoutActive;
      if (!m.mesh.visible) continue;
      const ang = this.elapsed * m.speed + m.phase;
      m.mesh.position.set(
        m.centerX + Math.cos(ang) * m.radius,
        m.centerY + Math.sin(ang * 1.7 + m.phase) * 0.14,
        m.centerZ + Math.sin(ang) * m.radius * 0.85
      );
      m.mesh.rotation.y = -ang + Math.PI / 2;
      const flap = Math.sin(this.elapsed * 34 + m.phase) * 0.85;
      m.wingL.rotation.y = flap;
      m.wingR.rotation.y = -flap;
    }

    // Animate active 3D Boss Battle character
    if (this.bossRig) {
      const b = this.bossRig;
      if (this.bossHitFlash > 0) {
        this.bossHitFlash = Math.max(0, this.bossHitFlash - dt * 5.0);
        for (const hm of b.hitMats) {
          hm.emissive.setHex(0xffffff);
          hm.emissiveIntensity = this.bossHitFlash * 0.85;
        }
        b.body.rotation.x = -this.bossHitFlash * 0.25;
      } else {
        for (const hm of b.hitMats) {
          hm.emissiveIntensity = 0;
        }
        b.body.rotation.x = 0;
      }

      if (this.bossDefeatTimer > 0) {
        this.bossDefeatTimer -= dt;
        const p = Math.max(0, this.bossDefeatTimer / 1.6);
        b.group.scale.setScalar(0.2 + p * 0.8);
        b.group.rotation.y += dt * 7.5;
        b.group.position.y = 0.04 - (1 - p) * 0.5;
        if (this.bossDefeatTimer <= 0) {
          b.group.visible = false;
        }
      } else {
        b.group.visible = true;
        b.group.scale.setScalar(1.0);
        const bob =
          b.kind === 'penunggu_pohon'
            ? 0.14 + Math.sin(this.elapsed * 2.4) * 0.12
            : 0.04 + Math.abs(Math.sin(this.elapsed * 4.2)) * 0.08;
        b.group.position.y = bob;
        b.head.rotation.y = Math.sin(this.elapsed * 1.9) * 0.22;
        b.armL.rotation.x = Math.sin(this.elapsed * 3.1) * 0.35 - 0.18;
        b.armR.rotation.x = -Math.sin(this.elapsed * 3.1) * 0.42 - 0.22;
        for (let i = 0; i < b.auraMeshes.length; i++) {
          const am = b.auraMeshes[i];
          if (i < b.auraMeshes.length - 1) {
            am.rotation.y += dt * 2.0;
          } else {
            const rs = 0.96 + Math.sin(this.elapsed * 4.5) * 0.08;
            am.scale.setScalar(rs);
          }
        }
      }
    }

    // Update Smoke & Steam Puff Pool
    for (const s of this.smokePool) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const prog = s.life / s.maxLife;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(s.startScale * (1 + prog * 1.4));
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.34;
    }

    // Update 3D Particle Pool
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 4.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.05, 1 - p.life / p.maxLife));
    }

    // Update 3D Sky Fireworks pool
    for (const fw of this.fireworkPool) {
      if (!fw.active) continue;
      fw.life += dt;
      if (fw.life >= fw.maxLife) {
        fw.active = false;
        fw.mesh.visible = false;
        continue;
      }
      const prog = fw.life / fw.maxLife;
      fw.vy -= 2.4 * dt;
      fw.vx *= 1 - dt * 0.9;
      fw.vz *= 1 - dt * 0.9;
      fw.mesh.position.x += fw.vx * dt;
      fw.mesh.position.y += fw.vy * dt;
      fw.mesh.position.z += fw.vz * dt;
      const mat = fw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - prog);
      fw.mesh.scale.setScalar(Math.max(0.15, (1 - prog * 0.7) * 1.35));
    }

    // Update 3D Patrol Car driving across foreground road with red/blue rotator
    if (this.patrolActive) {
      this.patrolX -= dt * 3.4;
      this.patrolCar.group.position.x = this.patrolX;
      for (const w of this.patrolCar.wheels) {
        w.rotation.z += dt * 10.5;
      }
      const flashA = Math.sin(this.elapsed * 18) > 0;
      this.patrolCar.rotatorLightRed.intensity = flashA ? 18 : 2;
      this.patrolCar.rotatorLightBlue.intensity = flashA ? 2 : 18;
      (this.patrolCar.rotatorRed.material as THREE.MeshBasicMaterial).color.setHex(
        flashA ? 0xff4444 : 0x450a0a
      );
      (this.patrolCar.rotatorBlue.material as THREE.MeshBasicMaterial).color.setHex(
        flashA ? 0x172554 : 0x60a5fa
      );
      if (this.patrolX < -10.5) {
        this.patrolActive = false;
        this.patrolCar.group.visible = false;
      }
    }

    // Subtle Ramadan lantern sway
    if (this.ramadanGroup.visible) {
      this.ramadanGroup.children.forEach((child, idx) => {
        if (idx % 3 === 1) {
          child.rotation.y += dt * 0.9;
        }
      });
    }

    // Floating Malam Jumat Kliwon spirit wisps
    if (this.kliwonGroup.visible) {
      for (let i = 0; i < this.kliwonWisps.length; i++) {
        const w = this.kliwonWisps[i];
        w.position.y += Math.sin(this.elapsed * 1.8 + i * 1.4) * dt * 0.35;
        w.position.x += Math.cos(this.elapsed * 1.1 + i * 2.1) * dt * 0.22;
      }
    }

    // Periodic dawn rooster & morning birds between 04:30 and 05:05
    if (isDawnRoosterWindow(this.nightMinutes)) {
      this.dawnRoosterTimer -= dt;
      if (this.dawnRoosterTimer <= 0) {
        this.dawnRoosterTimer = 9.5 + Math.random() * 4;
        soundEngine.playRoosterCrow();
        window.setTimeout(() => {
          if (!this.disposed) soundEngine.playMorningBirds();
        }, 1250);
      }
    }

    // Gentle living camera sway + Director Mode auto-focus + interactive drag peek + trauma shake
    this.camPeekX = THREE.MathUtils.damp(this.camPeekX, this.targetPeekX, 5, dt);
    this.camPeekY = THREE.MathUtils.damp(this.camPeekY, this.targetPeekY, 5, dt);

    let goalTargetX = this.baseCamTarget.x;
    let goalTargetY = this.baseCamTarget.y;
    let goalZoom = 0;
    let goalCamYOffset = 0;
    if (this.highlightTimer > 0) {
      this.highlightTimer = Math.max(0, this.highlightTimer - dt);
    }
    if (this.cameraPreset === 'guard') {
      goalTargetX = -1.15;
      goalTargetY = 1.65;
      goalZoom = -5.6;
      goalCamYOffset = -0.6;
    } else if (this.cameraPreset === 'gate') {
      goalTargetX = 0.95;
      goalTargetY = 2.15;
      goalZoom = -3.8;
      goalCamYOffset = -0.25;
    } else if (this.cameraPreset === 'aerial') {
      goalTargetX = 0.1;
      goalTargetY = 2.0;
      goalZoom = 2.6;
      goalCamYOffset = 3.1;
    } else if (this.directorMode && !this.isDragging) {
      if (this.highlightTimer > 0) {
        goalTargetX = this.highlightTarget.x;
        goalTargetY = this.highlightTarget.y;
        goalZoom = this.highlightTarget.zoom;
      } else if (isRaid) {
        goalTargetX = 0.0;
        goalTargetY = 2.65;
        goalZoom = -0.9;
      } else if (this.disturbance) {
        goalTargetX = THREE.MathUtils.clamp(this.disturbance.x * 0.28, -1.2, 1.2);
        goalTargetY = 2.55;
        goalZoom = -0.65;
      } else if (isSpotlight) {
        goalTargetX = -0.15;
        goalTargetY = 2.6;
        goalZoom = -0.75;
      } else {
        const waiting = this.residents.find((r) => r.phase === 'waiting');
        if (waiting) {
          goalTargetX = THREE.MathUtils.clamp((waiting.x + this.guardX) * 0.18, -0.8, 0.8);
          goalTargetY = 2.62;
          goalZoom = -0.5;
        }
      }
    }
    this.camFocusX = THREE.MathUtils.damp(this.camFocusX, goalTargetX, 2.2, dt);
    this.camFocusY = THREE.MathUtils.damp(this.camFocusY, goalTargetY, 2.2, dt);
    this.camFocusZoom = THREE.MathUtils.damp(this.camFocusZoom, goalZoom, 2.2, dt);

    const swayX = Math.sin(this.elapsed * 0.42) * 0.28;
    const swayY = Math.cos(this.elapsed * 0.32) * 0.1;
    const shakeAmt = this.trauma * this.trauma * 0.26;
    const shakeX = (Math.random() - 0.5) * shakeAmt;
    const shakeY = (Math.random() - 0.5) * shakeAmt;

    this.camera.position.set(
      this.baseCamPos.x + swayX + this.camPeekX + shakeX + (this.camFocusX - this.baseCamTarget.x) * 0.55,
      this.baseCamPos.y + goalCamYOffset + swayY + this.camPeekY + shakeY,
      this.baseCamPos.z + this.camFocusZoom
    );
    this.camera.lookAt(this.camFocusX + this.camPeekX * 0.18, this.camFocusY, this.camFocusZ);
  }

  private projectToScreen(x: number, y: number, z: number, out: { sx: number; sy: number; ok: boolean }): void {
    _projVec.set(x, y, z).project(this.camera);
    if (_projVec.z < -1 || _projVec.z > 1) {
      out.ok = false;
      return;
    }
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    out.sx = (_projVec.x * 0.5 + 0.5) * w;
    out.sy = (-_projVec.y * 0.5 + 0.5) * h;
    out.ok = true;
  }

  private estimateBubbleWidth(text: string): number {
    return Math.min(180, Math.max(76, Math.round(text.length * 6.4 + 22)));
  }

  private updateProjectedLabels(): void {
    if (!this.overlayContainer) return;
    const pt = { sx: 0, sy: 0, ok: false };
    const containerW = this.container.clientWidth || 400;
    const stackItems: BubbleStackItem[] = [];

    // Pak Satpam name label + Zzz
    this.projectToScreen(this.guardX, -0.02, this.guardZ + 0.1, pt);
    if (this.guardLabelEl) {
      this.guardLabelEl.style.transform = pt.ok
        ? `translate3d(${pt.sx.toFixed(1)}px, ${pt.sy.toFixed(1)}px, 0) translate(-50%, 4px)`
        : 'translate3d(-999px,-999px,0)';
    }

    this.projectToScreen(this.guardX, 2.58, this.guardZ, pt);
    const guardAnchor = { ...pt };
    if (this.guardBubbleEl) {
      if (this.guardSpeech && pt.ok) {
        const displaySpeech =
          this.guardSpeech.length > 72
            ? `${this.guardSpeech.slice(0, 69).trimEnd()}…`
            : this.guardSpeech;
        const bx = Math.max(106, Math.min(containerW - 106, pt.sx));
        const estW = Math.min(186, this.estimateBubbleWidth(displaySpeech));
        const estH = displaySpeech.length > 30 ? 38 : 26;
        stackItems.push({
          id: 'guard',
          x: bx,
          y: pt.sy,
          width: estW,
          height: estH,
          priority: 3,
        });
        this.guardBubbleEl.classList.remove('hidden');
        this.guardBubbleEl.textContent = displaySpeech;
        this.guardBubbleEl.dataset.bx = String(bx);
      } else {
        this.guardBubbleEl.classList.add('hidden');
      }
    }

    if (this.guardZzzEl) {
      if (this.guardMood === 'sleep' && guardAnchor.ok) {
        const floatY = Math.sin(this.elapsed * 3.2) * 8;
        this.guardZzzEl.classList.remove('hidden');
        this.guardZzzEl.style.transform = `translate3d(${(guardAnchor.sx + 20).toFixed(1)}px, ${(guardAnchor.sy - 14 + floatY).toFixed(1)}px, 0)`;
      } else {
        this.guardZzzEl.classList.add('hidden');
      }
    }

    // Bang Hansip projected speech bubble (for Duet banter)
    if (this.hansipBubbleEl) {
      this.projectToScreen(-3.32, 2.18, 0.08, pt);
      if (this.hansipSpeech && pt.ok) {
        const displayHansip =
          this.hansipSpeech.length > 72
            ? `${this.hansipSpeech.slice(0, 69).trimEnd()}…`
            : this.hansipSpeech;
        const bx = Math.max(96, Math.min(containerW - 96, pt.sx));
        const estW = Math.min(172, this.estimateBubbleWidth(displayHansip));
        const estH = displayHansip.length > 28 ? 38 : 26;
        stackItems.push({
          id: 'hansip',
          x: bx,
          y: pt.sy,
          width: estW,
          height: estH,
          priority: 3,
        });
        this.hansipBubbleEl.classList.remove('hidden');
        this.hansipBubbleEl.textContent = displayHansip;
        this.hansipBubbleEl.dataset.bx = String(bx);
      } else {
        this.hansipBubbleEl.classList.add('hidden');
      }
    }

    // Anjing Kampung bark bubble
    const dogThreat =
      Date.now() < this.raidEndsAt ||
      this.bossActive ||
      this.disturbance?.kind === 'maling' ||
      this.disturbance?.kind === 'pocong' ||
      this.dogBarkTimer > 0;
    if (this.dogBubbleEl) {
      this.projectToScreen(-2.85, 1.08, 1.48, pt);
      if (dogThreat && pt.ok) {
        const bx = Math.max(66, Math.min(containerW - 66, pt.sx));
        stackItems.push({
          id: 'dog',
          x: bx,
          y: pt.sy,
          width: 78,
          height: 22,
          priority: 1,
        });
        this.dogBubbleEl.classList.remove('hidden');
        this.dogBubbleEl.dataset.bx = String(bx);
      } else {
        this.dogBubbleEl.classList.add('hidden');
      }
    }

    // Resident labels & queued speech bubbles
    const residentBubblePos = new Map<string, number>();
    for (const r of this.residents) {
      this.projectToScreen(r.x, r.rig.vipCrown.visible ? 2.15 : 1.85, r.z, pt);
      if (pt.ok) {
        const clampedX = Math.max(54, Math.min(containerW - 54, pt.sx));
        const clampedBubbleX = Math.max(84, Math.min(containerW - 84, pt.sx));
        r.labelEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${pt.sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        if (r.speechTimer > 0 && r.speech) {
          r.bubbleEl.classList.remove('hidden');
          r.bubbleEl.textContent = r.speech;
          r.bubbleEl.className = `pointer-events-none absolute top-0 left-0 max-w-[155px] truncate rounded-lg border border-slate-900 px-2 py-0.5 text-[10.5px] font-bold shadow-md will-change-transform ${
            r.phase === 'panic'
              ? 'bg-rose-100 text-rose-900'
              : r.sneaking
                ? 'bg-amber-100 text-amber-900'
                : 'bg-white text-slate-900'
          }`;
          residentBubblePos.set(r.id, clampedBubbleX);
          stackItems.push({
            id: r.id,
            x: clampedBubbleX,
            y: pt.sy - 24,
            width: this.estimateBubbleWidth(r.speech),
            height: 24,
            priority: r.phase === 'waiting' ? 2 : 1,
          });
        } else {
          r.bubbleEl.classList.add('hidden');
        }
        if (r.phase === 'waiting' && !r.sneaking) {
          r.ktpEl.classList.remove('hidden');
          r.ktpEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${(pt.sy + 4).toFixed(1)}px, 0) translate(-50%, 0)`;
        } else {
          r.ktpEl.classList.add('hidden');
        }
      } else {
        r.labelEl.style.transform = 'translate3d(-999px,-999px,0)';
        r.bubbleEl.classList.add('hidden');
        r.ktpEl.classList.add('hidden');
      }
    }

    // Disturbance floating bubble (highest priority so jokes stay crisp)
    let distBx = 0;
    if (this.disturbance) {
      const d = this.disturbance;
      this.projectToScreen(d.x, d.kind === 'nasgor' ? 2.65 : d.kind === 'brong' ? 2.25 : 2.15, d.z, pt);
      if (pt.ok) {
        distBx = Math.max(78, Math.min(containerW - 78, pt.sx));
        stackItems.push({
          id: 'disturbance',
          x: distBx,
          y: pt.sy,
          width: this.estimateBubbleWidth(d.bubbleEl.textContent || d.text),
          height: 26,
          priority: 4,
        });
      } else {
        d.bubbleEl.style.transform = 'translate3d(-999px,-999px,0)';
      }
    }

    // Apply non-overlapping Y offsets from pure layout helper
    const resolvedY = resolveBubbleStacks(stackItems, 6, 128);

    if (this.guardBubbleEl && resolvedY.has('guard')) {
      const bx = Number(this.guardBubbleEl.dataset.bx || 0);
      this.guardBubbleEl.style.transform = `translate3d(${bx.toFixed(1)}px, ${resolvedY.get('guard')!.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    if (this.hansipBubbleEl && resolvedY.has('hansip')) {
      const bx = Number(this.hansipBubbleEl.dataset.bx || 0);
      this.hansipBubbleEl.style.transform = `translate3d(${bx.toFixed(1)}px, ${resolvedY.get('hansip')!.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    if (this.dogBubbleEl && resolvedY.has('dog')) {
      const bx = Number(this.dogBubbleEl.dataset.bx || 0);
      this.dogBubbleEl.style.transform = `translate3d(${bx.toFixed(1)}px, ${resolvedY.get('dog')!.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    for (const r of this.residents) {
      if (resolvedY.has(r.id)) {
        const bx = residentBubblePos.get(r.id) ?? 0;
        r.bubbleEl.style.transform = `translate3d(${bx.toFixed(1)}px, ${resolvedY.get(r.id)!.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }
    if (this.disturbance && resolvedY.has('disturbance')) {
      this.disturbance.bubbleEl.style.transform = `translate3d(${distBx.toFixed(1)}px, ${resolvedY.get('disturbance')!.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }
}
