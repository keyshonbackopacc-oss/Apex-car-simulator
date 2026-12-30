import * as THREE from 'three';
import { EngineAudio } from './audio';
import { buildCarRig, type CarRig } from './cars';
import { createNameplateSprite } from './nameplate';
import {
  ALL_CAR_IDS,
  FREE_WORLD_SPAWN,
  CAR_SPECS,
  GARAGE_BAYS,
  GARAGE_CENTER,
  GARAGE_SIZE,
  PARKING_BAYS,
  PARKING_SPAWN,
  RACE_CHECKPOINTS,
  RACE_GRID,
  RACE_TOTAL_LAPS,
  WORLD_HALF_SIZE,
} from './specs';
import { DELIVERY_PAYOUTS, RP_PLACE_MAP, RP_PLACES } from './economy';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import type { RemotePlayerState } from '../services/multiplayer';
import type {
  AutoGear,
  CameraSettings,
  CarId,
  ControlInputs,
  GameMode,
  HudState,
  ManualGear,
  MinimapEntity,
  PlayScope,
  RaceResultEntry,
  RpPlaceId,
  TimeOfDayPreset,
  TransmissionMode,
  WeatherType,
} from './types';
import { buildWorld, type WorldHandles } from './world';

interface BotRacer {
  id: string;
  name: string;
  carId: CarId;
  color: string;
  rig: CarRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  targetSpeed: number;
  lap: number;
  checkpoint: number;
  laneOffset: number;
  finishSec: number | null;
  wheelRot: number;
}

interface RemoteCarEntry {
  rig: CarRig;
  carId: CarId;
  paintHex: string;
  name: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetHeading: number;
  targetSteer: number;
  speedKmh: number;
  inCar: boolean;
  braking: boolean;
  lap: number;
  checkpoint: number;
  wheelRot: number;
}

interface CarPhysState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // radians, 0 = +Z
  angularVel: number;
  steerAngle: number;
  wheelRot: number;
  pitch: number;
  roll: number;
  rpm: number;
  currentAutoSubGear: number; // 1..N
  grounded: boolean;
  shiftCooldown: number;
  braking: boolean;
  reversing: boolean;
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

// Pre-allocated math helpers to keep render loop GC-free
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _cSky = new THREE.Color();
const _cFog = new THREE.Color();
const _cSun = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGnd = new THREE.Color();
const _cRim = new THREE.Color();
const _cGround = new THREE.Color();
const _cPine = new THREE.Color();
const _cOcean = new THREE.Color();
const _cBulb = new THREE.Color();
const WEATHER_ORDER: WeatherType[] = ['cloudy', 'rain', 'sun', 'snow'];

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

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export class DrivingEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private world: WorldHandles;
  private cars: Record<CarId, CarRig>;
  private carPhys: Record<CarId, CarPhysState>;
  private audio = new EngineAudio();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private onHudUpdate: (state: HudState) => void;

  // Smoke particle pool
  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeSpawnAccum = 0;

  // Exhaust flame flash mesh
  private flameMesh: THREE.Mesh;
  private flameTimer = 0;

  // Game & player state
  private started = false;
  private activeCarId: CarId = 'jesko';
  private activePaintHex: Record<CarId, string> = {
    jesko: CAR_SPECS.jesko.defaultPaint,
    rx8: CAR_SPECS.rx8.defaultPaint,
    faroza912: CAR_SPECS.faroza912.defaultPaint,
    trizenl: CAR_SPECS.trizenl.defaultPaint,
  };
  private gameMode: GameMode = 'free';
  private playScope: PlayScope = 'offline';
  private onlineRoomId = '';
  private onlinePlayerCount = 0;
  private transmission: TransmissionMode = 'auto';
  private autoGear: AutoGear = 'D';
  private manualGear: ManualGear = '1';
  private inCar = true;
  private lightsOn = false;
  private handbrakeOn = false;
  private audioEnabled = true;

  // Dynamic Weather & Day/Night Cycle (single-draw-call particles for 60 FPS on phones!)
  private weather: WeatherType = 'cloudy';
  private timeHours = 14.0; // 0..24 (starts bright misty afternoon matching reference look)
  private autoCycle = true;
  private weatherTimer = 0;
  private weatherBlend = { sun: 0, cloudy: 1, rain: 0, snow: 0 };
  private rainLines: THREE.LineSegments;
  private rainPos: Float32Array;
  private rainCount = 0;
  private snowPoints: THREE.Points;
  private snowPos: Float32Array;
  private snowCount = 0;
  private starPoints: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private rainMat: THREE.LineBasicMaterial;
  private snowMat: THREE.PointsMaterial;
  private sunHeightCurrent = 0.72;

  // Offline AI Bot Racers & Race state
  private bots: BotRacer[] = [];
  private remoteCars = new Map<string, RemoteCarEntry>();
  private checkpointRing: THREE.Group;
  private raceCountdown = 0;
  private raceRunning = false;
  private raceFinished = false;
  private raceWon = false;
  private raceLap = 1;
  private raceCheckpoint = 1;
  private raceElapsedSec = 0;
  private playerFinishSec: number | null = null;
  private raceResults: RaceResultEntry[] = [];

  // RP Places, Delivery & Earning Hooks
  private deliveryTarget: RpPlaceId | null = null;
  private deliveryBeacon: THREE.Group;
  private cruiseTimer = 0;
  private onReward?: (
    kind: 'race_win' | 'race_finish' | 'parking_bay' | 'delivery' | 'cruise',
    label: string,
    amount?: number,
  ) => void;

  // First-person on-foot state
  private footX = FREE_WORLD_SPAWN.x + 2.2;
  private footY = 0;
  private footZ = FREE_WORLD_SPAWN.z;
  private footYaw = 0;
  private footPitch = 0;
  private footBobPhase = 0;

  // Camera settings
  private camSettings: CameraSettings = {
    mode: 'chase',
    fixedCam: false,
    distance: 1.0,
    height: 0.0,
    fov: 68,
    yawOffset: 0,
    pitchOffset: 0.16,
  };
  private camCurrentPos = new THREE.Vector3(-48, 4.2, -16);
  private camCurrentLook = new THREE.Vector3(-48, 1.0, -6);

  // Parking mode progression
  private parkingIndex = 0;
  private parkingCompletedCount = 0;
  private parkingHoldTimer = 0;
  private parkingAdvanceCooldown = 0;
  private parkingStatus: 'approach' | 'aligning' | 'parked' = 'approach';
  private parkingProgress = 0;

  // Inputs
  public inputs: ControlInputs = {
    steer: 0,
    steerFromWheel: false,
    throttle: 0,
    brake: 0,
    handbrake: false,
    walkX: 0,
    walkY: 0,
    sprint: false,
  };
  private keys = new Set<string>();
  private draggingLook = false;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onHudUpdate: (state: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

    // Renderer (tuned for smooth 60 FPS on phones without sacrificing crispness)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    const maxDpr = this.isSoftwareGl ? 1 : this.isMobile ? 1.0 : Math.min(window.devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobile ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Scene & Crisp Luminous Misty Overcast Mountain Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbe2e8);
    this.scene.fog = new THREE.FogExp2(0xdbe2e8, 0.0036);

    // Procedural PBR textures FIRST so we can bake the high-contrast sky dome into PMREM car reflections!
    const rawAniso = this.renderer.capabilities.getMaxAnisotropy();
    const cappedAniso = this.isMobile ? Math.min(2, rawAniso) : Math.min(4, rawAniso);
    this.textures = createProceduralTextures(cappedAniso);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.scene.environment = pmrem.fromEquirectangular(this.textures.skyDomeMap).texture;
    this.scene.environmentIntensity = 1.18;
    pmrem.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.2, this.isMobile ? 650 : 950);

    // Overcast bright Pacific-Northwest lighting rig (dynamically modulated by weather & day/night)
    const hemi = new THREE.HemisphereLight(0xeef3f8, 0x3b423f, 1.38);
    hemi.position.set(0, 120, 0);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight(0xf6f9fc, 2.35);
    sun.position.set(82, 54, 48);
    sun.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isMobile ? 512 : 1024;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = this.isMobile ? 200 : 280;
    const d = this.isMobile ? 38 : 54;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Cool silver-blue backlight rim to carve wet clearcoat silhouettes!
    const rimLight = new THREE.DirectionalLight(0xc8dcf0, 1.15);
    rimLight.position.set(-75, 40, -85);
    this.scene.add(rimLight);
    this.rimLight = rimLight;

    this.world = buildWorld(this.scene, this.textures);

    // Build ALL 4 cars physically in the world
    this.cars = {
      jesko: buildCarRig('jesko', this.textures),
      faroza912: buildCarRig('faroza912', this.textures),
      trizenl: buildCarRig('trizenl', this.textures),
      rx8: buildCarRig('rx8', this.textures),
    };
    ALL_CAR_IDS.forEach((id) => {
      this.scene.add(this.cars[id].root);
    });

    this.carPhys = {
      jesko: this.makeFreshPhys(FREE_WORLD_SPAWN.x, FREE_WORLD_SPAWN.z, FREE_WORLD_SPAWN.heading, 'jesko'),
      faroza912: this.makeFreshPhys(GARAGE_BAYS.faroza912.x, GARAGE_BAYS.faroza912.z, GARAGE_BAYS.faroza912.heading, 'faroza912'),
      trizenl: this.makeFreshPhys(GARAGE_BAYS.trizenl.x, GARAGE_BAYS.trizenl.z, GARAGE_BAYS.trizenl.heading, 'trizenl'),
      rx8: this.makeFreshPhys(GARAGE_BAYS.rx8.x, GARAGE_BAYS.rx8.z, GARAGE_BAYS.rx8.heading, 'rx8'),
    };
    this.syncCarMeshes();

    // Smoke particle pool (48 soft puffs)
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.smokePuffMap,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const m = new THREE.Mesh(smokeGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.smokePool.push({ mesh: m, active: false, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0 });
    }

    // Exhaust backfire flame cone
    this.flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.65, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }),
    );
    this.flameMesh.rotation.x = -Math.PI / 2;
    this.flameMesh.visible = false;
    this.scene.add(this.flameMesh);

    // Glowing Race Checkpoint Beacon Ring
    this.checkpointRing = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(5.8, 0.24, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 }),
    );
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.35;
    this.checkpointRing.add(torus);
    const colMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.6, 12, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    colMesh.position.y = 6;
    this.checkpointRing.add(colMesh);
    this.checkpointRing.visible = false;
    this.scene.add(this.checkpointRing);

    // Glowing Emerald Delivery Drop-off Beacon
    this.deliveryBeacon = new THREE.Group();
    const dTorus = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.22, 12, 32),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9 }),
    );
    dTorus.rotation.x = Math.PI / 2;
    dTorus.position.y = 0.35;
    this.deliveryBeacon.add(dTorus);
    const dCol = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 14, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    dCol.position.y = 7;
    this.deliveryBeacon.add(dCol);
    this.deliveryBeacon.visible = false;
    this.scene.add(this.deliveryBeacon);

    // Rain streaks (single LineSegments draw call — crisp & blazingly fast on phones)
    this.rainCount = this.isMobile ? 260 : 520;
    this.rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 58;
      const ry = Math.random() * 26;
      const rz = (Math.random() - 0.5) * 58;
      this.rainPos[i * 6] = rx;
      this.rainPos[i * 6 + 1] = ry;
      this.rainPos[i * 6 + 2] = rz;
      this.rainPos[i * 6 + 3] = rx - 0.08;
      this.rainPos[i * 6 + 4] = ry - 1.15;
      this.rainPos[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // Snowflakes (single Points draw call using soft puff texture)
    this.snowCount = this.isMobile ? 280 : 560;
    this.snowPos = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPos[i * 3] = (Math.random() - 0.5) * 54;
      this.snowPos[i * 3 + 1] = Math.random() * 24;
      this.snowPos[i * 3 + 2] = (Math.random() - 0.5) * 54;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      map: this.textures.smokePuffMap,
      size: 0.34,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    // Night starfield (single Points dome fading smoothly in after dusk)
    const starCount = this.isMobile ? 220 : 380;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.14 + Math.random() * 0.86);
      const rad = 460;
      starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = rad * Math.cos(phi);
      starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 2.2,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.starPoints.visible = false;
    this.scene.add(this.starPoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.attachEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Emit initial HUD state immediately
    this.emitHud();

    // Start loop
    this.clock.start();
    this.tick();
  }

  private makeFreshPhys(x: number, z: number, heading: number, carId: CarId): CarPhysState {
    return {
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      angularVel: 0,
      steerAngle: 0,
      wheelRot: 0,
      pitch: 0,
      roll: 0,
      rpm: CAR_SPECS[carId].idleRpm,
      currentAutoSubGear: 1,
      grounded: true,
      shiftCooldown: 0,
      braking: false,
      reversing: false,
    };
  }

  private attachEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    this.draggingLook = true;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.draggingLook) return;
    const dx = e.clientX - this.lastPtrX;
    const dy = e.clientY - this.lastPtrY;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;

    if (!this.inCar) {
      this.footYaw -= dx * 0.0055;
      this.footPitch = THREE.MathUtils.clamp(this.footPitch - dy * 0.0045, -0.75, 0.72);
    } else if (!this.camSettings.fixedCam || this.camSettings.mode === 'orbit' || this.camSettings.mode === 'cockpit') {
      this.camSettings.yawOffset -= dx * 0.0055;
      this.camSettings.pitchOffset = THREE.MathUtils.clamp(this.camSettings.pitchOffset + dy * 0.004, -0.18, 0.72);
    }
  };

  private onPointerUp = (): void => {
    this.draggingLook = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const k = e.key.toLowerCase();
    this.keys.add(k);

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (!this.started) return;

    if (k === 'f') {
      this.toggleExitEnterCar();
    } else if (k === 'c') {
      this.cycleCameraMode();
    } else if (k === 'l') {
      this.toggleLights();
    } else if (k === 'e' && this.inCar && this.transmission === 'manual') {
      this.shiftManualStep(1);
    } else if (k === 'q' && this.inCar && this.transmission === 'manual') {
      this.shiftManualStep(-1);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // Public Controls called from React HUD
  public startGame(): void {
    this.started = true;
    this.audio.unlock();
    this.audio.setEnabled(this.audioEnabled);
    this.audio.setProfile(CAR_SPECS[this.activeCarId].audioProfile);
    this.emitHud();
  }

  public returnToMenu(): void {
    this.started = false;
    this.inputs.throttle = 0;
    this.inputs.brake = 0;
    this.inputs.steer = 0;
    this.inputs.steerFromWheel = false;
    this.inputs.walkX = 0;
    this.inputs.walkY = 0;
    this.inputs.sprint = false;
    this.keys.clear();
    this.audio.setEnabled(false);
    this.setGameMode('free');
  }

  public setTransmission(mode: TransmissionMode): void {
    this.transmission = mode;
    if (mode === 'auto') {
      this.autoGear = 'D';
    } else {
      const p = this.carPhys[this.activeCarId];
      const spd = Math.hypot(p.vx, p.vz);
      this.manualGear = spd < 2 ? '1' : (String(Math.min(CAR_SPECS[this.activeCarId].manualGears, p.currentAutoSubGear)) as ManualGear);
    }
    this.audio.playShiftClunk(true);
    this.emitHud();
  }

  public setAutoGear(gear: AutoGear): void {
    if (this.autoGear === gear) return;
    this.autoGear = gear;
    this.audio.playShiftClunk(gear === 'D');
    this.emitHud();
  }

  public setManualGear(gear: ManualGear): void {
    const maxG = CAR_SPECS[this.activeCarId].manualGears;
    if (gear !== 'R' && gear !== 'N' && Number(gear) > maxG) {
      return;
    }
    if (this.manualGear === gear) return;
    const prevNum = this.manualGear === 'R' ? -1 : this.manualGear === 'N' ? 0 : Number(this.manualGear);
    const nextNum = gear === 'R' ? -1 : gear === 'N' ? 0 : Number(gear);
    this.manualGear = gear;
    this.carPhys[this.activeCarId].shiftCooldown = 0.14;
    this.audio.playShiftClunk(nextNum > prevNum);
    if (this.activeCarId === 'jesko' && this.carPhys.jesko.rpm > 5400 && nextNum > prevNum) {
      this.flameTimer = 0.16;
    }
    this.emitHud();
  }

  private shiftManualStep(dir: 1 | -1): void {
    const maxG = CAR_SPECS[this.activeCarId].manualGears;
    const seq: ManualGear[] = ['R', 'N'];
    for (let i = 1; i <= maxG; i++) seq.push(String(i) as ManualGear);
    const idx = seq.indexOf(this.manualGear);
    const nextIdx = THREE.MathUtils.clamp(idx + dir, 0, seq.length - 1);
    this.setManualGear(seq[nextIdx]);
  }

  public setHandbrake(on: boolean): void {
    this.handbrakeOn = on;
    this.inputs.handbrake = on;
    this.emitHud();
  }

  public setLights(on: boolean): void {
    this.lightsOn = on;
    this.emitHud();
  }

  public toggleLights(): void {
    this.lightsOn = !this.lightsOn;
    this.emitHud();
  }

  public setAudioEnabled(on: boolean): void {
    this.audioEnabled = on;
    this.audio.setEnabled(on);
  }

  public setWeather(w: WeatherType, disableAuto = false): void {
    this.weather = w;
    this.weatherTimer = 0;
    if (disableAuto) this.autoCycle = false;
    this.emitHud();
  }

  public cycleWeather(): void {
    const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(this.weather) + 1) % WEATHER_ORDER.length];
    this.setWeather(next, false);
  }

  public setTimeOfDay(preset: TimeOfDayPreset, disableAuto = false): void {
    this.timeHours = preset === 'day' ? 13.5 : preset === 'sunset' ? 18.25 : 22.8;
    if (disableAuto) this.autoCycle = false;
    this.emitHud();
  }

  public setAutoCycle(on: boolean): void {
    this.autoCycle = on;
    this.weatherTimer = 0;
    this.emitHud();
  }

  private getTimePreset(): TimeOfDayPreset {
    if (this.timeHours >= 7.0 && this.timeHours < 16.75) return 'day';
    if ((this.timeHours >= 16.75 && this.timeHours < 19.6) || (this.timeHours >= 5.2 && this.timeHours < 7.0)) return 'sunset';
    return 'night';
  }

  private formatClock(): string {
    const hrs = Math.floor(this.timeHours) % 24;
    const mins = Math.floor((this.timeHours % 1) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  private updateAtmosphere(dt: number, elapsed: number, fx: number, fz: number): void {
    if (this.autoCycle && this.started) {
      // Smooth full 24h cycle roughly every ~3 minutes
      this.timeHours = (this.timeHours + dt * 0.14) % 24;
      this.weatherTimer += dt;
      if (this.weatherTimer >= 55) {
        this.weatherTimer = 0;
        const idx = WEATHER_ORDER.indexOf(this.weather);
        this.weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
      }
    }

    // Smoothly blend weather weights (eliminates harsh popping!)
    const blendRate = 1.6;
    this.weatherBlend.sun = THREE.MathUtils.damp(this.weatherBlend.sun, this.weather === 'sun' ? 1 : 0, blendRate, dt);
    this.weatherBlend.cloudy = THREE.MathUtils.damp(this.weatherBlend.cloudy, this.weather === 'cloudy' ? 1 : 0, blendRate, dt);
    this.weatherBlend.rain = THREE.MathUtils.damp(this.weatherBlend.rain, this.weather === 'rain' ? 1 : 0, blendRate, dt);
    this.weatherBlend.snow = THREE.MathUtils.damp(this.weatherBlend.snow, this.weather === 'snow' ? 1 : 0, blendRate, dt);

    const wSun = this.weatherBlend.sun;
    const wRain = this.weatherBlend.rain;
    const wSnow = this.weatherBlend.snow;
    const wOvercast = Math.min(1, this.weatherBlend.cloudy + wRain * 1.1 + wSnow * 0.9);

    // Sun angle arc: 06:00 sunrise -> 12:00 zenith -> 18:00 sunset -> 24:00 midnight
    const sunAngle = ((this.timeHours - 6) / 24) * Math.PI * 2;
    const sunSin = Math.sin(sunAngle); // -1 midnight, 0 horizon, +1 noon
    const sunCos = Math.cos(sunAngle);
    this.sunHeightCurrent = sunSin;

    const dayFactor = THREE.MathUtils.clamp((sunSin + 0.08) / 0.42, 0, 1);
    const nightFactor = 1 - dayFactor;
    const sunsetFactor = Math.max(0, 1 - Math.abs(sunSin - 0.08) / 0.28) * (1 - wRain * 0.55);

    // Position sun or moonlight high across sky around player
    const lightY = Math.max(24, Math.abs(sunSin) * 68 + 18);
    const lightX = (sunSin >= 0 ? sunCos : -sunCos) * 78;
    const lightZ = 42;
    this.sunLight.position.set(fx + lightX, lightY, fz + lightZ);
    this.sunLight.target.position.set(fx, 0, fz);

    // Compute sky, fog, and light colors smoothly across Day / Sunset / Night x Sun / Cloudy / Rain / Snow
    // Base Sky tint multiplied against our bright neutral-silver misty sky dome
    _cSky.setRGB(
      0.86 + wSun * 0.04 - wRain * 0.22 + wSnow * 0.1,
      0.92 + wSun * 0.05 - wRain * 0.2 + wSnow * 0.09,
      0.99 + wSun * 0.08 - wRain * 0.14 + wSnow * 0.11,
    );
    // Shift toward golden-coral at sunset, deep midnight blue at night
    if (sunsetFactor > 0.01) {
      _cSky.lerp(_cFog.setHex(0xf6b88f), sunsetFactor * 0.55);
    }
    if (nightFactor > 0.01) {
      _cSky.lerp(_cFog.setHex(0x101829), nightFactor * 0.92);
    }
    this.world.skyMat.color.copy(_cSky);

    // Atmospheric fog color & density
    _cFog.setHex(0xd2dbe3);
    if (wSun > 0.1) _cFog.lerp(_cGround.setHex(0xdcebf7), wSun * 0.65);
    if (wRain > 0.1) _cFog.lerp(_cGround.setHex(0x8c9aa8), wRain * 0.72);
    if (wSnow > 0.1) _cFog.lerp(_cGround.setHex(0xe5edf5), wSnow * 0.85);
    if (sunsetFactor > 0.01) _cFog.lerp(_cGround.setHex(0xdfa586), sunsetFactor * 0.58);
    if (nightFactor > 0.01) _cFog.lerp(_cGround.setHex(0x0b1220), nightFactor * 0.94);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_cFog);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_cFog);
      const baseDensity = 0.0022 + wOvercast * 0.0012 + wRain * 0.0022 + wSnow * 0.0026;
      this.scene.fog.density = baseDensity + nightFactor * 0.001;
    }

    // Hemisphere + directional sun/moon + rim lights
    _cHemiSky.setHex(0xeef3f8);
    if (wSun > 0.1) _cHemiSky.lerp(_cGround.setHex(0xd8ecff), wSun * 0.45);
    if (sunsetFactor > 0.01) _cHemiSky.lerp(_cGround.setHex(0xffd0ad), sunsetFactor * 0.5);
    if (nightFactor > 0.01) _cHemiSky.lerp(_cGround.setHex(0x283a5c), nightFactor * 0.85);
    _cHemiGnd.setHex(wSnow > 0.4 ? 0x9aa6b4 : 0x3b423f);
    if (nightFactor > 0.01) _cHemiGnd.lerp(_cGround.setHex(0x0f1520), nightFactor * 0.8);
    this.hemiLight.color.copy(_cHemiSky);
    this.hemiLight.groundColor.copy(_cHemiGnd);
    this.hemiLight.intensity = Math.max(0.32, (1.38 - wRain * 0.35 + wSnow * 0.12) * (0.28 + dayFactor * 0.72));

    _cSun.setHex(wSun > 0.5 ? 0xfff8eb : 0xf4f8fc);
    if (sunsetFactor > 0.01) _cSun.lerp(_cGround.setHex(0xffa76c), sunsetFactor * 0.75);
    if (nightFactor > 0.01) _cSun.lerp(_cGround.setHex(0x8bb4f5), nightFactor * 0.9);
    this.sunLight.color.copy(_cSun);
    const sunPowerDay = 2.15 + wSun * 1.15 - wRain * 0.95 - wSnow * 0.45;
    this.sunLight.intensity = Math.max(0.58, sunPowerDay * (0.26 + dayFactor * 0.74));

    _cRim.setHex(nightFactor > 0.45 ? 0x4f78b8 : sunsetFactor > 0.35 ? 0xffb88c : 0xc8dcf0);
    this.rimLight.color.copy(_cRim);
    this.rimLight.intensity = 0.72 + dayFactor * 0.42;

    this.renderer.toneMappingExposure = 1.04 + wSun * 0.08 + nightFactor * 0.14 - wRain * 0.06;

    // Ground, pines, ocean & streetlamps react smoothly to snow / rain / night
    _cGround.setHex(0xaab0a2).lerp(_cBulb.setHex(0xd6dee6), wSnow * 0.85);
    if (wRain > 0.1) _cGround.lerp(_cBulb.setHex(0x7c847b), wRain * 0.35);
    this.world.groundMat.color.copy(_cGround);
    this.world.groundMat.roughness = 0.88 - wRain * 0.25 + wSnow * 0.08;

    _cPine.setHex(0xffffff).lerp(_cBulb.setHex(0xcbd5e1), wSnow * 0.72);
    this.world.pineMat.color.copy(_cPine);

    _cOcean.setHex(0x3a4d5c);
    if (wSun > 0.2) _cOcean.lerp(_cBulb.setHex(0x1f628e), wSun * 0.65);
    if (nightFactor > 0.2) _cOcean.lerp(_cBulb.setHex(0x0f1a2c), nightFactor * 0.8);
    this.world.oceanMat.color.copy(_cOcean);

    const roadReflect = 1.65 + wRain * 1.15 + wOvercast * 0.55 - wSun * 0.45;
    const roadMetal = 0.28 + wRain * 0.34 + wOvercast * 0.16;
    for (let i = 0; i < this.world.roadMats.length; i++) {
      const rm = this.world.roadMats[i];
      rm.envMapIntensity = roadReflect;
      rm.metalness = roadMetal;
      rm.color.setHex(0xffffff).lerp(_cBulb.setHex(0xd8e2ec), wSnow * 0.32);
    }

    // Dedicated roadside mirror puddles gleam sharpest in Cloudy / Rain, dry back gently in clear Sun
    const puddleWet = THREE.MathUtils.clamp(0.45 + wOvercast * 0.5 + wRain * 0.4 - wSun * 0.65, 0.0, 0.92);
    this.world.puddleMat.opacity = puddleWet * (1 - wSnow * 0.45);
    this.world.puddleMat.envMapIntensity = 2.0 + wRain * 0.8 + wOvercast * 0.35;
    this.world.puddleMat.color.copy(_cFog).lerp(_cBulb.setHex(0xffffff), 0.32);

    // Low-lying morning mist banks swell in Cloudy/Rain/Snow & shift color with sunset/night
    const mistAlpha = THREE.MathUtils.clamp(0.18 + wOvercast * 0.28 + wRain * 0.18 + wSnow * 0.2 - wSun * 0.18, 0.04, 0.58);
    this.world.mistMat.opacity = mistAlpha * (0.35 + dayFactor * 0.65);
    this.world.mistMat.color.copy(_cFog).lerp(_cBulb.setHex(0xf8fbff), 0.25);

    // Streetlamps glow bright warm amber at dusk/night!
    if (nightFactor > 0.35 || sunsetFactor > 0.35 || wRain > 0.45) {
      this.world.bulbMat.color.setHex(0xffd27a);
    } else {
      this.world.bulbMat.color.setHex(0xcbd5e1);
    }

    // Stars visibility after dusk
    const starAlpha = THREE.MathUtils.clamp((nightFactor - 0.32) / 0.55, 0, 1) * (1 - wRain * 0.7 - wSnow * 0.5);
    this.starPoints.visible = starAlpha > 0.02;
    this.starMat.opacity = starAlpha;

    // Update falling Rain streaks centered around camera/player
    if (wRain > 0.03) {
      this.rainLines.visible = true;
      this.rainMat.opacity = wRain * 0.52;
      this.rainLines.position.set(fx, 0, fz);
      const speed = 34 * dt;
      const arr = this.rainPos;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let ry = arr[idx + 1] - speed;
        if (ry < 0) ry += 26;
        arr[idx + 1] = ry;
        arr[idx + 4] = ry - 1.25;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Update drifting Snowflakes centered around camera/player
    if (wSnow > 0.03) {
      this.snowPoints.visible = true;
      this.snowMat.opacity = wSnow * 0.88;
      this.snowPoints.position.set(fx, 0, fz);
      const arr = this.snowPos;
      const fall = 3.2 * dt;
      const drift = Math.sin(elapsed * 0.9) * 1.4 * dt;
      for (let i = 0; i < this.snowCount; i++) {
        const idx = i * 3;
        let x = arr[idx] + drift;
        let y = arr[idx + 1] - fall;
        if (y < 0) y += 24;
        if (x > 27) x -= 54;
        if (x < -27) x += 54;
        arr[idx] = x;
        arr[idx + 1] = y;
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    } else {
      this.snowPoints.visible = false;
    }
  }

  public setCameraSettings(partial: Partial<CameraSettings>): void {
    Object.assign(this.camSettings, partial);
    if (partial.mode === 'cockpit') {
      this.camSettings.yawOffset = 0;
      this.camSettings.pitchOffset = 0;
    } else if (partial.mode === 'chase' || partial.mode === 'far') {
      this.camSettings.yawOffset = 0;
      this.camSettings.pitchOffset = partial.mode === 'far' ? 0.2 : 0.14;
    }
    if (partial.fixedCam) {
      this.camSettings.yawOffset = 0;
    }
  }

  public cycleCameraMode(): void {
    const order: CameraSettings['mode'][] = ['chase', 'far', 'cockpit', 'hood', 'orbit'];
    const next = order[(order.indexOf(this.camSettings.mode) + 1) % order.length];
    this.setCameraSettings({ mode: next });
  }

  public selectCar(carId: CarId, spawnInPlaza = true): void {
    if (this.activeCarId === carId && this.inCar && !spawnInPlaza) return;
    const prevId = this.activeCarId;
    if (prevId !== carId) {
      // Park previous car neatly in its showroom bay inside APEX GARAGE
      const bay = GARAGE_BAYS[prevId];
      this.carPhys[prevId] = this.makeFreshPhys(bay.x, bay.z, bay.heading, prevId);
    }
    this.activeCarId = carId;
    if (spawnInPlaza) {
      const target = this.gameMode === 'parking' ? PARKING_SPAWN : FREE_WORLD_SPAWN;
      this.carPhys[carId] = this.makeFreshPhys(target.x, target.z, target.heading, carId);
    }
    this.inCar = true;
    this.autoGear = 'D';
    this.manualGear = '1';
    this.audio.setProfile(CAR_SPECS[carId].audioProfile);
    this.audio.playDoorToggle();
    this.syncCarMeshes();
    this.emitHud();
  }

  public applyCarPaint(carId: CarId, paintIndex: number): void {
    const spec = CAR_SPECS[carId];
    const preset = spec.paints[paintIndex] || spec.paints[0];
    this.activePaintHex[carId] = preset.hex;
    this.cars[carId].applyPaint(preset);
  }

  public setPlayScope(scope: PlayScope): void {
    this.playScope = scope;
    if (scope === 'online') {
      this.clearBots();
      this.checkpointRing.visible = false;
      this.raceRunning = false;
      this.raceCountdown = 0;
      this.raceFinished = false;
    } else {
      this.clearRemotePlayers();
      this.onlineRoomId = '';
      this.onlinePlayerCount = 0;
    }
    this.emitHud();
  }

  public setOnlineRoomInfo(roomId: string, count: number): void {
    this.onlineRoomId = roomId;
    this.onlinePlayerCount = count;
    this.emitHud();
  }

  public getPlayerNetState(): Omit<RemotePlayerState, 'id' | 'uid' | 'name'> {
    const p = this.carPhys[this.activeCarId];
    const spec = CAR_SPECS[this.activeCarId];
    return {
      carId: this.activeCarId,
      paintHex: this.activePaintHex[this.activeCarId],
      x: Number((this.inCar ? p.x : this.footX).toFixed(2)),
      y: Number((this.inCar ? p.y : this.footY).toFixed(2)),
      z: Number((this.inCar ? p.z : this.footZ).toFixed(2)),
      heading: Number((this.inCar ? p.heading : this.footYaw).toFixed(3)),
      speedKmh: Math.round(Math.hypot(p.vx, p.vz) * 3.6),
      steer: Number((-p.steerAngle / spec.maxSteerRad).toFixed(2)),
      inCar: this.inCar,
      braking: p.braking,
      lap: this.raceLap,
      checkpoint: this.raceCheckpoint,
    };
  }

  public getActivePaintHex(): string {
    return this.activePaintHex[this.activeCarId];
  }

  public syncRemotePlayers(players: RemotePlayerState[]): void {
    const aliveIds = new Set<string>();
    players.forEach((p) => {
      aliveIds.add(p.id);
      this.upsertRemotePlayer(p);
    });
    Array.from(this.remoteCars.keys()).forEach((id) => {
      if (!aliveIds.has(id)) this.removeRemotePlayer(id);
    });
    this.onlinePlayerCount = this.remoteCars.size + 1;
    this.emitHud();
  }

  public upsertRemotePlayer(player: RemotePlayerState): void {
    let entry = this.remoteCars.get(player.id);
    if (!entry || entry.carId !== player.carId) {
      if (entry) this.scene.remove(entry.rig.root);
      const rig = buildCarRig(player.carId, this.textures);
      rig.applyPaint({
        name: 'Remote',
        hex: player.paintHex || '#38bdf8',
        metalness: 0.65,
        roughness: 0.16,
        clearcoat: 1.0,
      });
      rig.root.add(createNameplateSprite(player.name, '#38bdf8'));
      rig.root.position.set(player.x, player.y, player.z);
      rig.root.rotation.y = player.heading;
      this.scene.add(rig.root);
      entry = {
        rig,
        carId: player.carId,
        paintHex: player.paintHex,
        name: player.name,
        targetX: player.x,
        targetY: player.y,
        targetZ: player.z,
        targetHeading: player.heading,
        targetSteer: player.steer,
        speedKmh: player.speedKmh,
        inCar: player.inCar,
        braking: player.braking,
        lap: player.lap,
        checkpoint: player.checkpoint,
        wheelRot: 0,
      };
      this.remoteCars.set(player.id, entry);
    } else {
      entry.targetX = player.x;
      entry.targetY = player.y;
      entry.targetZ = player.z;
      entry.targetHeading = player.heading;
      entry.targetSteer = player.steer;
      entry.speedKmh = player.speedKmh;
      entry.inCar = player.inCar;
      entry.braking = player.braking;
      entry.lap = player.lap;
      entry.checkpoint = player.checkpoint;
      if (entry.paintHex !== player.paintHex) {
        entry.paintHex = player.paintHex;
        entry.rig.applyPaint({
          name: 'Remote',
          hex: player.paintHex,
          metalness: 0.65,
          roughness: 0.16,
          clearcoat: 1.0,
        });
      }
    }
    this.onlinePlayerCount = this.remoteCars.size + 1;
  }

  public removeRemotePlayer(id: string): void {
    const entry = this.remoteCars.get(id);
    if (entry) {
      this.scene.remove(entry.rig.root);
      this.remoteCars.delete(id);
    }
    this.onlinePlayerCount = this.remoteCars.size + 1;
    this.emitHud();
  }

  public clearRemotePlayers(): void {
    this.remoteCars.forEach((entry) => this.scene.remove(entry.rig.root));
    this.remoteCars.clear();
  }

  private clearBots(): void {
    this.bots.forEach((b) => this.scene.remove(b.rig.root));
    this.bots = [];
  }

  private spawnOfflineBots(): void {
    this.clearBots();
    const botDefs: { name: string; carId: CarId; color: string; baseSpeed: number; lane: number }[] = [
      { name: 'Viper', carId: 'trizenl', color: '#9ca3af', baseSpeed: 42, lane: 2.8 },
      { name: 'Kaito', carId: 'faroza912', color: '#1d4ed8', baseSpeed: 39, lane: -2.6 },
      { name: 'Nova', carId: 'rx8', color: '#0f766e', baseSpeed: 37, lane: 0.2 },
    ];
    botDefs.forEach((def, idx) => {
      const slot = RACE_GRID[idx + 1] || RACE_GRID[0];
      const rig = buildCarRig(def.carId, this.textures);
      rig.applyPaint({ name: def.name, hex: def.color, metalness: 0.7, roughness: 0.16, clearcoat: 1.0 });
      rig.root.add(createNameplateSprite(def.name, def.color));
      rig.root.position.set(slot.x, 0, slot.z);
      rig.root.rotation.y = slot.heading;
      this.scene.add(rig.root);
      this.bots.push({
        id: `bot_${idx}`,
        name: def.name,
        carId: def.carId,
        color: def.color,
        rig,
        x: slot.x,
        z: slot.z,
        heading: slot.heading,
        speed: 0,
        targetSpeed: def.baseSpeed,
        lap: 1,
        checkpoint: 1,
        laneOffset: def.lane,
        finishSec: null,
        wheelRot: 0,
      });
    });
  }

  public triggerOnlineRaceStart(): void {
    this.gameMode = 'race';
    this.inCar = true;
    const slot = RACE_GRID[0];
    this.carPhys[this.activeCarId] = this.makeFreshPhys(slot.x, slot.z, slot.heading, this.activeCarId);
    this.raceCountdown = 3.2;
    this.raceRunning = false;
    this.raceFinished = false;
    this.raceWon = false;
    this.raceLap = 1;
    this.raceCheckpoint = 1;
    this.raceElapsedSec = 0;
    this.playerFinishSec = null;
    this.raceResults = [];
    this.updateCheckpointRing();
    this.syncCarMeshes();
    this.snapCameraBehindActiveCar();
    this.emitHud();
  }

  private updateCheckpointRing(): void {
    if (this.gameMode !== 'race') {
      this.checkpointRing.visible = false;
      return;
    }
    const cp = RACE_CHECKPOINTS[this.raceCheckpoint] || RACE_CHECKPOINTS[0];
    this.checkpointRing.position.set(cp.x, 0, cp.z);
    this.checkpointRing.visible = true;
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.inCar = true;
    this.autoGear = 'D';
    this.manualGear = '1';
    this.raceRunning = false;
    this.raceCountdown = 0;
    this.raceFinished = false;
    this.raceWon = false;
    this.raceResults = [];
    this.clearBots();

    if (mode === 'parking') {
      this.checkpointRing.visible = false;
      this.carPhys[this.activeCarId] = this.makeFreshPhys(
        PARKING_SPAWN.x,
        PARKING_SPAWN.z,
        PARKING_SPAWN.heading,
        this.activeCarId,
      );
      this.parkingIndex = 0;
      this.parkingHoldTimer = 0;
      this.parkingStatus = 'approach';
      this.world.setActiveParkingBay(0, 'approach');
    } else if (mode === 'race') {
      const slot = RACE_GRID[0];
      this.carPhys[this.activeCarId] = this.makeFreshPhys(slot.x, slot.z, slot.heading, this.activeCarId);
      this.raceLap = 1;
      this.raceCheckpoint = 1;
      this.raceElapsedSec = 0;
      this.playerFinishSec = null;
      this.raceCountdown = 3.2;
      if (this.playScope === 'offline') {
        this.spawnOfflineBots();
      }
      this.updateCheckpointRing();
    } else {
      this.checkpointRing.visible = false;
      this.carPhys[this.activeCarId] = this.makeFreshPhys(
        FREE_WORLD_SPAWN.x,
        FREE_WORLD_SPAWN.z,
        FREE_WORLD_SPAWN.heading,
        this.activeCarId,
      );
    }
    this.syncCarMeshes();
    this.snapCameraBehindActiveCar();
    this.emitHud();
  }

  public teleportToGarage(): void {
    const p = this.carPhys[this.activeCarId];
    p.x = FREE_WORLD_SPAWN.x;
    p.z = FREE_WORLD_SPAWN.z;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.heading = Math.PI; // facing directly into APEX GARAGE doors!
    this.inCar = true;
    this.syncCarMeshes();
    this.snapCameraBehindActiveCar();
    this.emitHud();
  }

  public setRewardCallback(
    cb: (
      kind: 'race_win' | 'race_finish' | 'parking_bay' | 'delivery' | 'cruise',
      label: string,
      amount?: number,
    ) => void,
  ): void {
    this.onReward = cb;
  }

  public teleportToRpPlace(id: RpPlaceId): void {
    const place = RP_PLACE_MAP[id];
    const p = this.carPhys[this.activeCarId];
    p.x = place.entryX;
    p.z = place.entryZ;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.heading = place.entryHeading;
    this.inCar = true;
    this.syncCarMeshes();
    this.snapCameraBehindActiveCar();
    this.emitHud();
  }

  public setDeliveryTarget(id: RpPlaceId | null): void {
    this.deliveryTarget = id;
    if (id) {
      const place = RP_PLACE_MAP[id];
      this.deliveryBeacon.position.set(place.entryX, 0, place.entryZ);
      this.deliveryBeacon.visible = true;
    } else {
      this.deliveryBeacon.visible = false;
    }
    this.emitHud();
  }

  public toggleExitEnterCar(): void {
    if (this.inCar) {
      // Step out beside driver's door into First-Person On-Foot Mode
      const rig = this.cars[this.activeCarId];
      const p = this.carPhys[this.activeCarId];
      const cos = Math.cos(p.heading);
      const sin = Math.sin(p.heading);
      const exitX = rig.driverExitLocal.x;
      const exitZ = rig.driverExitLocal.z;
      this.footX = p.x + exitX * cos + exitZ * sin;
      this.footZ = p.z - exitX * sin + exitZ * cos;
      this.footY = 0;
      this.footYaw = p.heading;
      this.footPitch = 0;
      this.inCar = false;
      this.audio.playDoorToggle();
      this.emitHud();
    } else {
      // Try to enter the nearest car within 4.4 meters
      const nearest = this.findNearestCar(4.4);
      if (nearest) {
        this.activeCarId = nearest;
        this.inCar = true;
        this.audio.setProfile(CAR_SPECS[nearest].audioProfile);
        this.audio.playDoorToggle();
        this.snapCameraBehindActiveCar();
        this.emitHud();
      }
    }
  }

  private findNearestCar(maxDist: number): CarId | null {
    let best: CarId | null = null;
    let bestD = maxDist;
    ALL_CAR_IDS.forEach((id) => {
      const p = this.carPhys[id];
      const d = Math.hypot(this.footX - p.x, this.footZ - p.z);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    });
    return best;
  }

  private snapCameraBehindActiveCar(): void {
    const p = this.carPhys[this.activeCarId];
    const dist = 6.8 * this.camSettings.distance;
    const h = 2.65 + this.camSettings.height;
    this.camCurrentPos.set(p.x - Math.sin(p.heading) * dist, p.y + h, p.z - Math.cos(p.heading) * dist);
    this.camCurrentLook.set(p.x, p.y + 1.0, p.z);
  }

  private spawnSmoke(x: number, y: number, z: number, intensity: number): void {
    const pt = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    pt.active = true;
    pt.life = 0;
    pt.maxLife = 0.5 + Math.random() * 0.35;
    pt.vx = (Math.random() - 0.5) * 1.1;
    pt.vy = 0.65 + Math.random() * 0.6;
    pt.vz = (Math.random() - 0.5) * 1.1;
    pt.mesh.position.set(x, y + 0.14, z);
    pt.mesh.scale.setScalar(0.55 + intensity * 0.5);
    pt.mesh.visible = true;
    (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, 0.25 + intensity * 0.35);
  }

  private stepCarPhysics(id: CarId, dt: number, isActive: boolean): number {
    const spec = CAR_SPECS[id];
    const p = this.carPhys[id];

    const keyThrottle = isActive && this.inCar && (this.keys.has('w') || this.keys.has('arrowup')) ? 1 : 0;
    const keyBrake = isActive && this.inCar && (this.keys.has('s') || this.keys.has('arrowdown')) ? 1 : 0;
    const keyLeft = isActive && this.inCar && (this.keys.has('a') || this.keys.has('arrowleft')) ? 1 : 0;
    const keyRight = isActive && this.inCar && (this.keys.has('d') || this.keys.has('arrowright')) ? 1 : 0;
    const keyHandbrake = isActive && this.inCar && this.keys.has(' ');

    const lockedByCountdown = this.gameMode === 'race' && this.raceCountdown > 0;
    const throttle = isActive && this.inCar && !lockedByCountdown ? Math.max(this.inputs.throttle, keyThrottle) : 0;
    const brakePedal = isActive && this.inCar ? Math.max(this.inputs.brake, keyBrake) : 0;
    const handbrake = isActive && this.inCar ? this.inputs.handbrake || keyHandbrake || lockedByCountdown : true;

    let rawSteer = 0;
    if (isActive && this.inCar) {
      if (this.inputs.steerFromWheel) {
        rawSteer = this.inputs.steer;
      } else {
        rawSteer = keyRight - keyLeft;
      }
    }

    // Smooth steering wheel response (left = positive heading yaw in +Z forward right-handed coords)
    const speedMag = Math.hypot(p.vx, p.vz);
    const speedSteerScale = 1 / (1 + speedMag * 0.038);
    const targetSteerAngle = -rawSteer * spec.maxSteerRad * Math.max(0.32, speedSteerScale);
    p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteerAngle, 12, dt);

    // Local forward & right vectors (+Z forward when heading = 0)
    const sinH = Math.sin(p.heading);
    const cosH = Math.cos(p.heading);
    _fwd.set(sinH, 0, cosH);
    _right.set(cosH, 0, -sinH);

    let vFwd = p.vx * _fwd.x + p.vz * _fwd.z;
    let vLat = p.vx * _right.x + p.vz * _right.z;

    if (p.shiftCooldown > 0) p.shiftCooldown = Math.max(0, p.shiftCooldown - dt);

    // Determine effective gear ratio
    let activeGearSign = 0; // -1 R, 0 N/P, +1 forward
    let gearRatio = 0;
    if (isActive && this.inCar) {
      if (this.transmission === 'auto') {
        if (this.autoGear === 'P') {
          activeGearSign = 0;
        } else if (this.autoGear === 'N') {
          activeGearSign = 0;
        } else if (this.autoGear === 'R') {
          activeGearSign = -1;
          gearRatio = spec.reverseRatio;
        } else {
          activeGearSign = 1;
          // Auto shift logic based on speed
          const maxSpeedMs = spec.topSpeedKmh / 3.6;
          const speedRatio = Math.max(0, vFwd) / maxSpeedMs;
          const idealGear = THREE.MathUtils.clamp(
            Math.floor(speedRatio * spec.manualGears) + 1,
            1,
            spec.manualGears,
          );
          if (idealGear !== p.currentAutoSubGear && p.shiftCooldown <= 0) {
            const upshift = idealGear > p.currentAutoSubGear;
            p.currentAutoSubGear = idealGear;
            p.shiftCooldown = 0.22;
            if (speedMag > 4) {
              this.audio.playShiftClunk(upshift);
              if (id === 'jesko' && upshift && throttle > 0.5) {
                this.flameTimer = 0.14;
              }
            }
          }
          gearRatio = spec.gearRatios[p.currentAutoSubGear - 1];
        }
      } else {
        if (this.manualGear === 'R') {
          activeGearSign = -1;
          gearRatio = spec.reverseRatio;
        } else if (this.manualGear === 'N') {
          activeGearSign = 0;
        } else {
          activeGearSign = 1;
          const gIdx = THREE.MathUtils.clamp(Number(this.manualGear) - 1, 0, spec.manualGears - 1);
          gearRatio = spec.gearRatios[gIdx];
        }
      }
    }

    // Engine RPM calculation
    const wheelRps = Math.abs(vFwd) / (Math.PI * 2 * spec.wheelRadius);
    let targetRpm = spec.idleRpm + throttle * (spec.redlineRpm * 0.65);
    if (activeGearSign !== 0 && gearRatio > 0) {
      const coupledRpm = wheelRps * 60 * gearRatio * spec.finalDrive;
      targetRpm = Math.max(spec.idleRpm + throttle * 550, Math.min(spec.redlineRpm, coupledRpm));
      if (handbrake && throttle > 0.1) {
        targetRpm = Math.max(targetRpm, spec.idleRpm + throttle * (spec.redlineRpm * 0.72));
      }
    }
    p.rpm = THREE.MathUtils.damp(p.rpm, targetRpm, 9, dt);

    // Longitudinal acceleration force
    const isParkedLock = isActive && this.inCar && this.transmission === 'auto' && this.autoGear === 'P';
    let accelFwd = 0;
    if (p.grounded && !isParkedLock && !handbrake) {
      if (activeGearSign === 1 && p.shiftCooldown <= 0.04) {
        const gearTopSpeedMs = (spec.redlineRpm / (60 * gearRatio * spec.finalDrive)) * (Math.PI * 2 * spec.wheelRadius);
        const revFactor = vFwd < gearTopSpeedMs ? 1 : 0.02;
        const torqueBoost = 0.62 + (gearRatio / spec.gearRatios[0]) * 0.75;
        accelFwd += throttle * spec.engineForce * torqueBoost * revFactor;
      } else if (activeGearSign === -1) {
        const revTopMs = 15.5;
        if (vFwd > -revTopMs) {
          accelFwd -= throttle * spec.engineForce * 0.62;
        }
      }
    }

    // Brake pedal & Park lock
    p.braking = false;
    p.reversing = activeGearSign === -1;
    if (brakePedal > 0.05) {
      p.braking = true;
      if (Math.abs(vFwd) > 0.4) {
        accelFwd -= Math.sign(vFwd) * brakePedal * spec.brakeForce;
      } else {
        vFwd = 0;
      }
    }
    if (handbrake || isParkedLock) {
      p.braking = p.braking || (isActive && this.inCar);
      if (Math.abs(vFwd) > 0.35) {
        accelFwd -= Math.sign(vFwd) * (isParkedLock ? 28 : 16);
      } else {
        vFwd = 0;
      }
    }

    // Subtle aerodynamic drag + rolling resistance
    const drag = 0.0022 * vFwd * Math.abs(vFwd) + 0.45 * vFwd;
    vFwd += (accelFwd - drag) * dt;

    // Gentle auto creep in D/R when off-brake and off-throttle (like real automatic car!)
    if (
      isActive &&
      this.inCar &&
      this.transmission === 'auto' &&
      !handbrake &&
      brakePedal < 0.05 &&
      throttle < 0.05
    ) {
      if (this.autoGear === 'D' && vFwd < 2.2) {
        vFwd += 2.6 * dt;
      } else if (this.autoGear === 'R' && vFwd > -1.8) {
        vFwd -= 2.2 * dt;
      }
    }

    // Clamp max forward speed
    const maxMs = spec.topSpeedKmh / 3.6;
    vFwd = THREE.MathUtils.clamp(vFwd, -18, maxMs);

    // Steering angular velocity & lateral tire grip (drift-capable on handbrake!)
    let tireSlip = 0;
    if (p.grounded) {
      const forwardSign = vFwd >= -0.2 ? 1 : -1;
      const turnStrength = Math.min(1, Math.abs(vFwd) / 4.2);
      const targetYawRate = (vFwd / spec.wheelBase) * Math.tan(p.steerAngle) * (handbrake ? 1.55 : 1.08);
      p.angularVel = THREE.MathUtils.damp(p.angularVel, targetYawRate * turnStrength * (Math.abs(vFwd) > 0.15 ? 1 : 0), 10, dt);
      p.heading = normalizeAngle(p.heading + p.angularVel * dt);

      const weatherGripMult =
        this.weather === 'snow' ? 0.68 : this.weather === 'rain' ? 0.8 : this.weather === 'cloudy' ? 0.95 : 1.0;
      const latGrip = (handbrake ? 2.4 : spec.gripLateral) * weatherGripMult;
      vLat = THREE.MathUtils.damp(vLat, 0, latGrip, dt);
      tireSlip = Math.min(1, Math.abs(vLat) / 7.5 + (handbrake && Math.abs(vFwd) > 5 ? 0.65 : 0));

      // Keep reverse direction intuitive in visual wheel roll
      if (forwardSign < 0 && Math.abs(vFwd) < 0.01) {
        p.angularVel = 0;
      }
    }

    // Recombine velocity in world space
    const newSin = Math.sin(p.heading);
    const newCos = Math.cos(p.heading);
    p.vx = newSin * vFwd + newCos * vLat;
    p.vz = newCos * vFwd - newSin * vLat;

    // Integrate horizontal position
    const nextX = p.x + p.vx * dt;
    const nextZ = p.z + p.vz * dt;

    // Check collisions against world buildings, garage walls, ocean edge
    let hit = false;
    const r = spec.width * 0.56;
    if (nextX < -WORLD_HALF_SIZE + 8 || nextX > 168 || Math.abs(nextZ) > WORLD_HALF_SIZE - 8) {
      hit = true;
    }
    if (!hit) {
      for (const c of this.world.colliders) {
        if (nextX + r > c.minX && nextX - r < c.maxX && nextZ + r > c.minZ && nextZ - r < c.maxZ) {
          hit = true;
          break;
        }
      }
    }
    // Soft car-to-car collision against all other player showroom cars
    if (!hit) {
      for (const otherId of ALL_CAR_IDS) {
        if (otherId === id) continue;
        const o = this.carPhys[otherId];
        const dx = nextX - o.x;
        const dz = nextZ - o.z;
        if (Math.hypot(dx, dz) < 3.4) {
          hit = true;
          break;
        }
      }
    }

    if (!hit) {
      p.x = nextX;
      p.z = nextZ;
    } else {
      // Bounce gently & scrub speed
      p.vx *= -0.25;
      p.vz *= -0.25;
    }

    // Ramp elevation & jump gravity
    let groundY = 0;
    for (const ramp of this.world.ramps) {
      const rx = p.x - ramp.x;
      const rz = p.z - ramp.z;
      const rc = Math.cos(-ramp.heading);
      const rs = Math.sin(-ramp.heading);
      const lx = rx * rc - rz * rs;
      const lz = rx * rs + rz * rc;
      if (Math.abs(lx) < ramp.width / 2 && Math.abs(lz) < ramp.length / 2) {
        const t = (lz + ramp.length / 2) / ramp.length;
        groundY = Math.max(groundY, t * ramp.height);
      }
    }

    if (p.y > groundY + 0.08 || p.vy > 0) {
      p.grounded = false;
      p.vy -= 21 * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) {
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
      }
    } else {
      const slopeVy = (groundY - p.y) / Math.max(0.008, dt);
      p.y = groundY;
      p.vy = Math.max(0, slopeVy > 1 ? slopeVy * 0.65 : 0);
      p.grounded = true;
    }

    // Wheel spin rotation
    p.wheelRot += (vFwd / spec.wheelRadius) * dt;

    // Suspension pitch & body roll weight transfer
    const targetPitch = THREE.MathUtils.clamp(-accelFwd * 0.0024, -0.055, 0.048);
    const targetRoll = THREE.MathUtils.clamp(p.angularVel * vFwd * 0.0045, -0.085, 0.085);
    p.pitch = THREE.MathUtils.damp(p.pitch, targetPitch, 8, dt);
    p.roll = THREE.MathUtils.damp(p.roll, targetRoll, 9, dt);

    // Emit rear tire drift smoke
    if (isActive && p.grounded && tireSlip > 0.28 && speedMag > 3) {
      this.smokeSpawnAccum += dt;
      if (this.smokeSpawnAccum > 0.045) {
        this.smokeSpawnAccum = 0;
        for (const side of [-1, 1]) {
          const wx = p.x + newCos * (side * spec.trackWidth * 0.5) - newSin * (spec.wheelBase * 0.48);
          const wz = p.z - newSin * (side * spec.trackWidth * 0.5) - newCos * (spec.wheelBase * 0.48);
          this.spawnSmoke(wx, p.y, wz, tireSlip);
        }
      }
    }

    return tireSlip;
  }

  private stepOnFoot(dt: number): void {
    const kFwd = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const kStrafe = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const moveY = THREE.MathUtils.clamp(this.inputs.walkY + kFwd, -1, 1);
    const moveX = THREE.MathUtils.clamp(this.inputs.walkX + kStrafe, -1, 1);
    const sprinting = this.inputs.sprint || this.keys.has('shift');

    const speed = sprinting ? 8.2 : 4.6;
    const len = Math.hypot(moveX, moveY);
    if (len > 0.05) {
      const nx = moveX / Math.max(1, len);
      const ny = moveY / Math.max(1, len);
      const sin = Math.sin(this.footYaw);
      const cos = Math.cos(this.footYaw);
      const vx = (sin * ny - cos * nx) * speed;
      const vz = (cos * ny + sin * nx) * speed;

      const candX = this.footX + vx * dt;
      const candZ = this.footZ + vz * dt;

      let blocked = candX < -WORLD_HALF_SIZE + 5 || candX > 168 || Math.abs(candZ) > WORLD_HALF_SIZE - 5;
      if (!blocked) {
        for (const c of this.world.colliders) {
          if (candX > c.minX - 0.45 && candX < c.maxX + 0.45 && candZ > c.minZ - 0.45 && candZ < c.maxZ + 0.45) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        // Gentle body check against cars
        for (const id of ALL_CAR_IDS) {
          const cp = this.carPhys[id];
          if (Math.hypot(candX - cp.x, candZ - cp.z) < 1.35) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        this.footX = candX;
        this.footZ = candZ;
      }
      this.footBobPhase += dt * (sprinting ? 13 : 9);
      this.audio.playFootstep(sprinting);
    } else {
      this.footBobPhase = THREE.MathUtils.damp(this.footBobPhase, 0, 6, dt);
    }
  }

  private syncCarMeshes(): void {
    ALL_CAR_IDS.forEach((id) => {
      const rig = this.cars[id];
      const p = this.carPhys[id];
      rig.root.position.set(p.x, p.y, p.z);
      rig.root.rotation.y = p.heading;
      rig.bodyTilt.rotation.x = p.pitch;
      rig.bodyTilt.rotation.z = p.roll;

      rig.frontSteerPivots.forEach((pv) => {
        pv.rotation.y = p.steerAngle;
      });
      rig.wheelSpinMeshes.forEach((wm) => {
        wm.rotation.x = p.wheelRot;
      });
      // Rotate physical cockpit steering wheel to match driver's input
      rig.steeringWheel.rotation.z = -p.steerAngle * 2.6;
      const autoLights = this.lightsOn || this.sunHeightCurrent < 0.16 || this.weather === 'rain' || this.weather === 'snow';
      rig.setLights(autoLights, p.braking, p.reversing);
    });
  }

  private updateCamera(dt: number): void {
    if (!this.inCar) {
      // First-Person On-Foot view
      const bob = Math.sin(this.footBobPhase) * 0.045;
      const eyeY = this.footY + 1.68 + bob;
      this.camera.position.set(this.footX, eyeY, this.footZ);
      const lookDist = 12;
      _lookAt.set(
        this.footX + Math.sin(this.footYaw) * Math.cos(this.footPitch) * lookDist,
        eyeY + Math.sin(this.footPitch) * lookDist,
        this.footZ + Math.cos(this.footYaw) * Math.cos(this.footPitch) * lookDist,
      );
      this.camera.lookAt(_lookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 7, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const rig = this.cars[this.activeCarId];
    const p = this.carPhys[this.activeCarId];
    const speedKmh = Math.hypot(p.vx, p.vz) * 3.6;

    // Auto-settle yaw offset slowly when fixedCam is ON and user is not dragging
    if (this.camSettings.fixedCam && !this.draggingLook && this.camSettings.mode !== 'orbit') {
      this.camSettings.yawOffset = THREE.MathUtils.damp(this.camSettings.yawOffset, 0, 8, dt);
    }

    const sinH = Math.sin(p.heading);
    const cosH = Math.cos(p.heading);

    if (this.camSettings.mode === 'cockpit') {
      // Exact driver eye position rotated with car heading
      const eye = rig.cockpitEyeLocal;
      _targetPos.set(
        p.x + eye.x * cosH + eye.z * sinH,
        p.y + eye.y + p.pitch * 0.2,
        p.z - eye.x * sinH + eye.z * cosH,
      );
      this.camera.position.copy(_targetPos);
      const lookYaw = p.heading + this.camSettings.yawOffset;
      _lookAt.set(
        _targetPos.x + Math.sin(lookYaw) * 20,
        _targetPos.y + Math.sin(this.camSettings.pitchOffset - 0.08) * 10 - 0.6,
        _targetPos.z + Math.cos(lookYaw) * 20,
      );
      this.camera.lookAt(_lookAt);
      const targetFov = this.camSettings.fov + Math.min(12, speedKmh * 0.045);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.04) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.camSettings.mode === 'hood') {
      const eye = rig.hoodEyeLocal;
      _targetPos.set(
        p.x + eye.x * cosH + eye.z * sinH,
        p.y + eye.y + this.camSettings.height * 0.25,
        p.z - eye.x * sinH + eye.z * cosH,
      );
      this.camera.position.copy(_targetPos);
      _lookAt.set(
        _targetPos.x + sinH * 25,
        _targetPos.y - 0.55,
        _targetPos.z + cosH * 25,
      );
      this.camera.lookAt(_lookAt);
      const targetFov = this.camSettings.fov + Math.min(14, speedKmh * 0.055);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.04) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Chase / Far / Orbit camera (pulled back slightly for clear road visibility)
    const baseDist = this.camSettings.mode === 'far' ? 10.8 : this.camSettings.mode === 'orbit' ? 8.4 : 8.4;
    const dist = baseDist * this.camSettings.distance;
    const baseHeight = this.camSettings.mode === 'far' ? 3.85 : 2.85;
    const height = Math.max(1.2, baseHeight + this.camSettings.height + Math.sin(this.camSettings.pitchOffset) * 2.4);
    const orbitYaw = p.heading + this.camSettings.yawOffset;

    _camGoal.set(
      p.x - Math.sin(orbitYaw) * dist,
      p.y + height,
      p.z - Math.cos(orbitYaw) * dist,
    );

    const dampLambda = this.camSettings.fixedCam ? 18 : 7.5;
    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _camGoal.x, dampLambda, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _camGoal.y, dampLambda, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _camGoal.z, dampLambda, dt);

    _lookAt.set(p.x + sinH * 3.4, p.y + 1.15, p.z + cosH * 3.4);
    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, _lookAt.x, 12, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, _lookAt.y, 12, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, _lookAt.z, 12, dt);

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    // Subtle speed FOV widening for exhilarating sense of speed
    const targetFov = this.camSettings.fov + Math.min(16, speedKmh * 0.055);
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.04) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateParkingChallenge(dt: number): void {
    if (this.gameMode !== 'parking') {
      this.parkingStatus = 'approach';
      this.parkingProgress = 0;
      return;
    }

    if (this.parkingAdvanceCooldown > 0) {
      this.parkingAdvanceCooldown -= dt;
      if (this.parkingAdvanceCooldown <= 0) {
        this.parkingIndex = (this.parkingIndex + 1) % PARKING_BAYS.length;
        this.parkingStatus = 'approach';
        this.parkingHoldTimer = 0;
        this.world.setActiveParkingBay(this.parkingIndex, 'approach');
      }
      return;
    }

    const bay = PARKING_BAYS[this.parkingIndex];
    const p = this.carPhys[this.activeCarId];
    const dist = Math.hypot(p.x - bay.x, p.z - bay.z);
    const speed = Math.hypot(p.vx, p.vz);
    // Accept either nose-in or reverse-in parking!
    const angleErr1 = Math.abs(normalizeAngle(p.heading - bay.heading));
    const angleErr2 = Math.abs(normalizeAngle(p.heading - (bay.heading + Math.PI)));
    const angleErr = Math.min(angleErr1, angleErr2);

    const aligned = dist < 1.35 && angleErr < 0.28;
    if (aligned) {
      this.parkingStatus = speed < 0.65 ? 'parked' : 'aligning';
      if (speed < 0.65) {
        this.parkingHoldTimer += dt;
        this.parkingProgress = Math.min(1, this.parkingHoldTimer / 1.15);
        if (this.parkingHoldTimer >= 1.15) {
          this.parkingCompletedCount += 1;
          this.parkingAdvanceCooldown = 1.6;
          this.audio.playParkingSuccess();
          this.world.setActiveParkingBay(this.parkingIndex, 'parked');
          this.onReward?.('parking_bay', `Bay ${bay.label} Cleared`);
        } else {
          this.world.setActiveParkingBay(this.parkingIndex, 'aligning');
        }
      } else {
        this.parkingHoldTimer = Math.max(0, this.parkingHoldTimer - dt * 0.8);
        this.parkingProgress = 0.25;
        this.world.setActiveParkingBay(this.parkingIndex, 'aligning');
      }
    } else if (dist < 4.5) {
      this.parkingStatus = 'aligning';
      this.parkingHoldTimer = 0;
      this.parkingProgress = Math.max(0, (1 - dist / 4.5) * 0.22);
      this.world.setActiveParkingBay(this.parkingIndex, 'approach');
    } else {
      this.parkingStatus = 'approach';
      this.parkingHoldTimer = 0;
      this.parkingProgress = 0;
      this.world.setActiveParkingBay(this.parkingIndex, 'approach');
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.smokePool) {
      if (!pt.active) continue;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      const k = pt.life / pt.maxLife;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.addScalar(dt * 1.6);
      pt.mesh.quaternion.copy(this.camera.quaternion);
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.45;
    }

    if (this.flameTimer > 0) {
      this.flameTimer -= dt;
      const rig = this.cars.jesko;
      const p = this.carPhys.jesko;
      const off = rig.exhaustWorldOffsets[0];
      const sin = Math.sin(p.heading);
      const cos = Math.cos(p.heading);
      _tmpVec.set(p.x + off.x * cos + off.z * sin, p.y + off.y, p.z - off.x * sin + off.z * cos);
      this.flameMesh.position.copy(_tmpVec);
      this.flameMesh.rotation.set(-Math.PI / 2, p.heading, 0);
      this.flameMesh.scale.setScalar(0.85 + Math.random() * 0.55);
      this.flameMesh.visible = true;
    } else {
      this.flameMesh.visible = false;
    }
  }

  private emitHud(): void {
    const p = this.carPhys[this.activeCarId];
    const spec = CAR_SPECS[this.activeCarId];
    const px = this.inCar ? p.x : this.footX;
    const pz = this.inCar ? p.z : this.footZ;
    const pHead = this.inCar ? p.heading : this.footYaw;

    const nearGarage =
      px > GARAGE_CENTER.x - GARAGE_SIZE.width / 2 - 4 &&
      px < GARAGE_CENTER.x + GARAGE_SIZE.width / 2 + 4 &&
      pz > GARAGE_CENTER.z - GARAGE_SIZE.depth / 2 - 4 &&
      pz < GARAGE_CENTER.z + GARAGE_SIZE.depth / 2 + 9;

    let nearRpPlace: RpPlaceId | null = null;
    for (const pl of RP_PLACES) {
      const atPad = Math.hypot(px - pl.entryX, pz - pl.entryZ) <= pl.entryRadius;
      const insideStore =
        Math.abs(px - pl.x) <= pl.width / 2 + 1.0 &&
        Math.abs(pz - pl.z) <= pl.depth / 2 + 1.0;
      if (atPad || insideStore) {
        nearRpPlace = pl.id;
        break;
      }
    }

    const gearDisplay =
      this.transmission === 'auto'
        ? this.autoGear === 'D'
          ? `D${p.currentAutoSubGear}`
          : this.autoGear
        : this.manualGear;

    const bay = PARKING_BAYS[this.parkingIndex];
    const parkingBadgeText =
      this.parkingAdvanceCooldown > 0
        ? `${bay.label} Complete`
        : this.parkingStatus === 'parked'
          ? `Holding ${bay.label}...`
          : this.parkingStatus === 'aligning'
            ? `Aligning in ${bay.label}`
            : `Park in ${bay.label}`;

    const opponentsMap: MinimapEntity[] = [];
    this.bots.forEach((b) => {
      opponentsMap.push({ x: b.x, z: b.z, heading: b.heading, label: b.name, kind: 'bot', color: b.color });
    });
    this.remoteCars.forEach((r) => {
      opponentsMap.push({ x: r.targetX, z: r.targetZ, heading: r.targetHeading, label: r.name, kind: 'remote', color: '#38bdf8' });
    });

    const standings = this.computeRaceStandings();
    const myRank = standings.find((s) => s.isPlayer)?.position || 1;

    this.onHudUpdate({
      started: this.started,
      speedKmh: Math.round(Math.hypot(p.vx, p.vz) * 3.6),
      rpm: Math.round(p.rpm),
      redlineRpm: spec.redlineRpm,
      activeCarId: this.activeCarId,
      gearDisplay,
      autoGear: this.autoGear,
      manualGear: this.manualGear,
      transmission: this.transmission,
      inCar: this.inCar,
      nearCarId: this.inCar ? null : this.findNearestCar(4.4),
      nearGarage,
      nearRpPlace,
      activeDeliveryTarget: this.deliveryTarget,
      gameMode: this.gameMode,
      playScope: this.playScope,
      onlineRoomId: this.onlineRoomId,
      onlinePlayerCount: this.playScope === 'online' ? Math.max(1, this.onlinePlayerCount) : 1,
      lightsOn: this.lightsOn,
      handbrakeOn: this.handbrakeOn,
      weather: this.weather,
      timeOfDay: this.getTimePreset(),
      autoCycle: this.autoCycle,
      clockLabel: this.formatClock(),
      steerVisual: -p.steerAngle / spec.maxSteerRad,
      throttle: Math.max(this.inputs.throttle, this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0),
      brake: Math.max(this.inputs.brake, this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0),
      parkingIndex: this.parkingIndex,
      parkingProgress: this.parkingProgress,
      parkingCompletedCount: this.parkingCompletedCount,
      parkingStatus: this.parkingStatus,
      parkingBadgeText,
      garageDistanceM: Math.round(Math.hypot(px - GARAGE_CENTER.x, pz - GARAGE_CENTER.z)),
      fpsModeLabel: this.inCar ? this.camSettings.mode : 'first-person',
      playerX: px,
      playerZ: pz,
      playerHeading: pHead,
      carsMap: {
        jesko: { x: this.carPhys.jesko.x, z: this.carPhys.jesko.z, heading: this.carPhys.jesko.heading, carId: 'jesko', active: this.activeCarId === 'jesko' },
        faroza912: { x: this.carPhys.faroza912.x, z: this.carPhys.faroza912.z, heading: this.carPhys.faroza912.heading, carId: 'faroza912', active: this.activeCarId === 'faroza912' },
        trizenl: { x: this.carPhys.trizenl.x, z: this.carPhys.trizenl.z, heading: this.carPhys.trizenl.heading, carId: 'trizenl', active: this.activeCarId === 'trizenl' },
        rx8: { x: this.carPhys.rx8.x, z: this.carPhys.rx8.z, heading: this.carPhys.rx8.heading, carId: 'rx8', active: this.activeCarId === 'rx8' },
      },
      opponentsMap,
      raceCountdown: this.raceCountdown,
      raceRunning: this.raceRunning,
      raceFinished: this.raceFinished,
      raceLap: this.raceLap,
      raceTotalLaps: RACE_TOTAL_LAPS,
      racePosition: myRank,
      raceTotalRacers: Math.max(1, standings.length),
      raceElapsedSec: this.raceElapsedSec,
      raceResults: this.raceFinished ? this.raceResults : standings,
      raceWon: this.raceWon,
    });
  }

  private racerProgressScore(lap: number, cp: number, x: number, z: number): number {
    const next = RACE_CHECKPOINTS[cp] || RACE_CHECKPOINTS[0];
    const dist = Math.hypot(next.x - x, next.z - z);
    // Normalize checkpoint order around loop (1..7, then 0 finish line)
    const cpOrd = cp === 0 ? RACE_CHECKPOINTS.length : cp;
    return lap * 10000 + cpOrd * 1000 - dist;
  }

  private computeRaceStandings(): RaceResultEntry[] {
    if (this.gameMode !== 'race') return [];
    const p = this.carPhys[this.activeCarId];
    const entries: { name: string; carLabel: string; isPlayer: boolean; score: number; finishSec: number | null }[] = [
      {
        name: 'You',
        carLabel: CAR_SPECS[this.activeCarId].name,
        isPlayer: true,
        score: this.playerFinishSec !== null ? 999999 - this.playerFinishSec : this.racerProgressScore(this.raceLap, this.raceCheckpoint, p.x, p.z),
        finishSec: this.playerFinishSec,
      },
    ];
    this.bots.forEach((b) => {
      entries.push({
        name: b.name,
        carLabel: CAR_SPECS[b.carId].name,
        isPlayer: false,
        score: b.finishSec !== null ? 999999 - b.finishSec : this.racerProgressScore(b.lap, b.checkpoint, b.x, b.z),
        finishSec: b.finishSec,
      });
    });
    this.remoteCars.forEach((r) => {
      entries.push({
        name: r.name,
        carLabel: CAR_SPECS[r.carId].name,
        isPlayer: false,
        score: this.racerProgressScore(r.lap, r.checkpoint, r.targetX, r.targetZ),
        finishSec: null,
      });
    });
    entries.sort((a, b) => b.score - a.score);
    return entries.map((e, i) => ({
      name: e.name,
      carLabel: e.carLabel,
      isPlayer: e.isPlayer,
      position: i + 1,
      finishSec: e.finishSec,
    }));
  }

  private updateRaceAndOpponents(dt: number, elapsed: number): void {
    // Smoothly interpolate all online remote cars
    this.remoteCars.forEach((entry) => {
      entry.rig.root.position.x = THREE.MathUtils.damp(entry.rig.root.position.x, entry.targetX, 11, dt);
      entry.rig.root.position.y = THREE.MathUtils.damp(entry.rig.root.position.y, entry.targetY, 11, dt);
      entry.rig.root.position.z = THREE.MathUtils.damp(entry.rig.root.position.z, entry.targetZ, 11, dt);
      const diff = normalizeAngle(entry.targetHeading - entry.rig.root.rotation.y);
      entry.rig.root.rotation.y += diff * Math.min(1, dt * 11);
      entry.wheelRot += ((entry.speedKmh / 3.6) / 0.35) * dt;
      entry.rig.wheelSpinMeshes.forEach((wm) => {
        wm.rotation.x = entry.wheelRot;
      });
      entry.rig.frontSteerPivots.forEach((pv) => {
        pv.rotation.y = -entry.targetSteer * 0.48;
      });
      const autoLights = this.lightsOn || this.sunHeightCurrent < 0.16 || this.weather === 'rain' || this.weather === 'snow';
      entry.rig.setLights(autoLights, entry.braking, false);
    });

    if (this.gameMode !== 'race') return;

    this.checkpointRing.rotation.y = elapsed * 0.9;

    if (this.raceCountdown > 0) {
      if (!this.started) return;
      this.raceCountdown = Math.max(0, this.raceCountdown - dt);
      if (this.raceCountdown === 0) {
        this.raceRunning = true;
        this.audio.playParkingSuccess();
      }
      return;
    }

    if (this.raceRunning && !this.raceFinished) {
      this.raceElapsedSec += dt;
      // Check player checkpoint progression
      const p = this.carPhys[this.activeCarId];
      const cp = RACE_CHECKPOINTS[this.raceCheckpoint];
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 16) {
        if (this.raceCheckpoint === 0) {
          if (this.raceLap >= RACE_TOTAL_LAPS) {
            this.playerFinishSec = this.raceElapsedSec;
            this.raceFinished = true;
            this.raceRunning = false;
            this.raceResults = this.computeRaceStandings();
            this.raceWon = (this.raceResults.find((r) => r.isPlayer)?.position || 2) === 1;
            this.audio.playParkingSuccess();
            this.onReward?.(
              this.raceWon ? 'race_win' : 'race_finish',
              this.raceWon ? '1st Place Race Win' : 'Race Finish Bonus',
            );
          } else {
            this.raceLap += 1;
            this.raceCheckpoint = 1;
            this.audio.playShiftClunk(true);
          }
        } else {
          this.raceCheckpoint = (this.raceCheckpoint + 1) % RACE_CHECKPOINTS.length;
          this.audio.playShiftClunk(true);
        }
        this.updateCheckpointRing();
      }
    }

    // Drive AI bots along circuit waypoints
    this.bots.forEach((bot) => {
      const autoLights = this.lightsOn || this.sunHeightCurrent < 0.16 || this.weather === 'rain' || this.weather === 'snow';
      if (bot.finishSec !== null) {
        bot.speed = THREE.MathUtils.damp(bot.speed, 0, 2.5, dt);
        bot.rig.setLights(autoLights, true, false);
      } else if (this.raceRunning || this.raceFinished) {
        const cp = RACE_CHECKPOINTS[bot.checkpoint];
        const tx = cp.x + (cp.z === 135 || cp.z === -135 ? 0 : bot.laneOffset);
        const tz = cp.z + (cp.z === 135 || cp.z === -135 ? bot.laneOffset : 0);
        const dx = tx - bot.x;
        const dz = tz - bot.z;
        const dist = Math.hypot(dx, dz);
        const desiredHeading = Math.atan2(dx, dz);
        const hDiff = normalizeAngle(desiredHeading - bot.heading);
        bot.heading = normalizeAngle(bot.heading + THREE.MathUtils.clamp(hDiff, -2.2 * dt, 2.2 * dt));
        const cornerBrake = Math.abs(hDiff) > 0.35 ? 0.58 : 1.0;
        const goalSpeed = bot.targetSpeed * cornerBrake;
        bot.speed = THREE.MathUtils.damp(bot.speed, goalSpeed, 1.8, dt);
        bot.x += Math.sin(bot.heading) * bot.speed * dt;
        bot.z += Math.cos(bot.heading) * bot.speed * dt;
        bot.wheelRot += (bot.speed / 0.35) * dt;
        bot.rig.frontSteerPivots.forEach((pv) => {
          pv.rotation.y = THREE.MathUtils.clamp(hDiff, -0.45, 0.45);
        });
        bot.rig.wheelSpinMeshes.forEach((wm) => {
          wm.rotation.x = bot.wheelRot;
        });
        bot.rig.setLights(autoLights, cornerBrake < 0.8, false);
        if (dist < 14) {
          if (bot.checkpoint === 0) {
            if (bot.lap >= RACE_TOTAL_LAPS) {
              bot.finishSec = this.raceElapsedSec;
            } else {
              bot.lap += 1;
              bot.checkpoint = 1;
            }
          } else {
            bot.checkpoint = (bot.checkpoint + 1) % RACE_CHECKPOINTS.length;
          }
        }
      }
      bot.rig.root.position.set(bot.x, 0, bot.z);
      bot.rig.root.rotation.y = bot.heading;
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.getElapsedTime();

    // Update active car physics (and keep inactive parked cars gently settled)
    const activeSlip = this.stepCarPhysics(this.activeCarId, dt, true);
    ALL_CAR_IDS.forEach((id) => {
      if (id !== this.activeCarId) this.stepCarPhysics(id, dt, false);
    });

    if (!this.inCar && this.started) {
      this.stepOnFoot(dt);
    }

    this.syncCarMeshes();
    this.updateParticles(dt);
    this.world.update(elapsed);
    this.updateParkingChallenge(dt);
    this.updateRaceAndOpponents(dt, elapsed);

    // RP delivery drop-off & high-speed cruise earning loop
    const activePhys = this.carPhys[this.activeCarId];
    const pxNow = this.inCar ? activePhys.x : this.footX;
    const pzNow = this.inCar ? activePhys.z : this.footZ;
    if (this.deliveryTarget) {
      this.deliveryBeacon.rotation.y = elapsed * 1.1;
      const targetPlace = RP_PLACE_MAP[this.deliveryTarget];
      if (Math.hypot(pxNow - targetPlace.entryX, pzNow - targetPlace.entryZ) <= targetPlace.entryRadius) {
        const payout = DELIVERY_PAYOUTS[this.deliveryTarget];
        const doneName = targetPlace.shortLabel;
        this.deliveryTarget = null;
        this.deliveryBeacon.visible = false;
        this.audio.playParkingSuccess();
        this.onReward?.('delivery', `Delivery to ${doneName}`, payout);
      }
    }
    if (this.started && this.inCar && !this.raceRunning) {
      const kmh = Math.hypot(activePhys.vx, activePhys.vz) * 3.6;
      if (kmh > 55) {
        this.cruiseTimer += dt;
        if (this.cruiseTimer >= 12) {
          this.cruiseTimer = 0;
          this.onReward?.('cruise', 'Cruise Bonus');
        }
      } else {
        this.cruiseTimer = Math.max(0, this.cruiseTimer - dt * 0.25);
      }
    }

    // Move sun/atmosphere/weather particles smoothly around player
    this.updateAtmosphere(dt, elapsed, pxNow, pzNow);

    if (!this.started) {
      // Low dramatic hero showroom orbit framing the selected car with APEX GARAGE behind it
      const p = activePhys;
      const a = Math.sin(elapsed * 0.28) * 0.55 + 0.58;
      this.camera.position.set(p.x + Math.sin(a) * 5.75, p.y + 1.38, p.z + Math.cos(a) * 5.75);
      this.camera.lookAt(p.x, p.y + 0.65, p.z);
    } else {
      this.updateCamera(dt);
      const spec = CAR_SPECS[this.activeCarId];
      const throttle = Math.max(this.inputs.throttle, this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0);
      this.audio.update(this.carPhys[this.activeCarId].rpm, spec.redlineRpm, throttle, activeSlip, this.inCar);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    const hudInterval = this.isMobile ? 0.12 : 0.066;
    if (this.hudEmitAccum >= hudInterval) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
