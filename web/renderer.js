import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MagicaClothSolver } from './magicacloth.js';
import { TopDown3CController, dampScalar } from './controller_3c.js?v=58';
import { EndfieldVfxEngine } from './endfield_vfx.js?v=58';
import {
  WarfarinShadowRig,
  WarfarinSceneDepthRig,
  createWarfarinFloorShadowMesh,
  createWarfarinFxaaMaterial,
  computeFaceLocalBasis,
  computeWeldedOutlineNormals,
  buildWarfarinCharacterMaterial,
  buildWarfarinOutlineMaterial,
  buildWarfarinEyeThroughHairMaterial,
  buildWarfarinDecalShadowMaterial,
  buildWarfarinVfxMaterial,
} from './warfarin_pipeline.js?v=21';

// ---------------------------------------------------------------------------
// Public Presets & Option Defaults (calibrated from chr_0036_jsspsi assets)
// ---------------------------------------------------------------------------

export const CAMERA_PRESETS = [
  { id: 'overview', labelZh: '总览 (20°)', labelEn: 'Overview (20°)', fov: 20 },
  { id: 'fullbody', labelZh: '全身 (20°)', labelEn: 'Full Body (20°)', fov: 20 },
  { id: 'portrait', labelZh: '特写 (20°)', labelEn: 'Portrait (20°)', fov: 20 },
  { id: 'equip', labelZh: '装备 (25°)', labelEn: 'Equip (25°)', fov: 25 },
  { id: 'skill', labelZh: '技能 (25°)', labelEn: 'Skill (25°)', fov: 25 },
  { id: 'weapon', labelZh: '武器 (45°)', labelEn: 'Weapon (45°)', fov: 45 },
  { id: 'moba', labelZh: '俯瞰 · LOL (34°)', labelEn: 'MOBA Top-Down (34°)', fov: 34 },
];

export const EXPRESSION_PRESETS = [
  { id: 'normala', code: 'normala', labelZh: '平静', labelEn: 'Neutral' },
  { id: 'smile01', code: 'smile01', labelZh: '微笑', labelEn: 'Smile' },
  { id: 'happym', code: 'happym', labelZh: '开心 (M)', labelEn: 'Happy (M)' },
  { id: 'happysquinta', code: 'happysquinta', labelZh: '眯眼笑', labelEn: 'Happy Squint' },
  { id: 'laugh01', code: 'laugh01', labelZh: '大笑', labelEn: 'Laugh' },
  { id: 'shya', code: 'shya', labelZh: '害羞', labelEn: 'Shy' },
  { id: 'tsundere01', code: 'tsundere01', labelZh: '傲娇', labelEn: 'Tsundere' },
  { id: 'deyi01', code: 'deyi01', labelZh: '得意', labelEn: 'Smug' },
  { id: 'badsmile01', code: 'badsmile01', labelZh: '坏笑', labelEn: 'Playful' },
  { id: 'komari01', code: 'komari01', labelZh: '困扰', labelEn: 'Troubled' },
  { id: 'worrieda', code: 'worrieda', labelZh: '担忧', labelEn: 'Worried' },
  { id: 'surprise01', code: 'surprise01', labelZh: '惊讶', labelEn: 'Surprised' },
  { id: 'angryl', code: 'angryl', labelZh: '生气 (L)', labelEn: 'Angry (L)' },
  { id: 'sad01', code: 'sad01', labelZh: '悲伤', labelEn: 'Sad' },
  { id: 'cool01', code: 'cool01', labelZh: '冷峻', labelEn: 'Cool' },
  { id: 'thinkcloseeyes01', code: 'thinkcloseeyes01', labelZh: '闭眼思考', labelEn: 'Thinking' },
];

const DEFAULT_OPTIONS = {
  // Shading
  shading: true,
  outlines: true,
  litOutlines: true,
  surfaceDetail: true,
  hairShine: true,
  eyesThroughHair: true,
  vividHighlights: true,
  glow: true,
  clothIridescence: true,
  visualEffects: true,
  skinLift: 0.0,

  // Lighting
  shadows: true,
  hairEyeShadows: true,
  stationaryLight: false,
  rimLights: false,
  floorShadows: true,
  brightness: 2.0,
  lightAngle: 0,
  lightElevation: 32,

  // Physics
  clothPhysics: true,
  windStrength: 0.12,

  // Camera
  fov: 20,
  orthographic: false,
  lockCamera: false,
  showOrbitPoint: false,
  showGizmo: true,
  autoRotate: false,
  cameraPreset: 'overview',

  // Backdrop
  backdrop: 'light-menu',
  background: 'light-menu',
  customBgColor: '#242936',
  backgroundColor: '#242936',
  backgroundGrid: false,

  // Quality & Inspection
  aaMode: 'msaa',
  anisotropy: 8,
  renderMode: 'shaded', // 'shaded' | 'clay' | 'wireframe'
  skeleton: false,
  showStats: false,
};

const BACKDROP_CONFIGS = {
  'light-menu': {
    topColor: '#b9bcbf',
    midColor: '#ccced0',
    horizonColor: '#dfe0e2',
    floorColor: '#9ea2a7',
    contourColor: '#ffffff',
    contourAlpha: 0.24,
    showContours: true,
    showFloor: true,
    gridColor: '#7a7e86',
    gridAlpha: 0.16,
    shadowOpacity: 0.20,
    vignette: 0.14,
  },
  'dark-menu': {
    topColor: '#12151c',
    midColor: '#1a1e28',
    horizonColor: '#252b38',
    floorColor: '#181c24',
    contourColor: '#9db4d8',
    contourAlpha: 0.15,
    showContours: true,
    showFloor: true,
    gridColor: '#5a6b88',
    gridAlpha: 0.18,
    shadowOpacity: 0.42,
    vignette: 0.22,
  },
  grid: {
    topColor: '#242933',
    midColor: '#282e39',
    horizonColor: '#313845',
    floorColor: '#292f3a',
    contourColor: '#8ba4cc',
    contourAlpha: 0.0,
    showContours: false,
    showFloor: true,
    gridColor: '#88a0c4',
    gridAlpha: 0.34,
    forceGrid: true,
    shadowOpacity: 0.32,
    vignette: 0.12,
  },
  black: {
    topColor: '#050507',
    midColor: '#060608',
    horizonColor: '#070709',
    floorColor: '#060608',
    contourColor: '#ffffff',
    contourAlpha: 0.0,
    showContours: false,
    showFloor: false,
    gridColor: '#444854',
    gridAlpha: 0.22,
    shadowOpacity: 0.0,
    vignette: 0.0,
  },
  white: {
    topColor: '#f6f7f9',
    midColor: '#fafbfc',
    horizonColor: '#ffffff',
    floorColor: '#f4f5f7',
    contourColor: '#d0d5dd',
    contourAlpha: 0.0,
    showContours: false,
    showFloor: false,
    gridColor: '#9ca3af',
    gridAlpha: 0.2,
    shadowOpacity: 0.14,
    vignette: 0.0,
  },
  gray: {
    topColor: '#7a7f86',
    midColor: '#82878e',
    horizonColor: '#8a8f96',
    floorColor: '#80858c',
    contourColor: '#cfd5dd',
    contourAlpha: 0.0,
    showContours: false,
    showFloor: false,
    gridColor: '#c4cad4',
    gridAlpha: 0.22,
    shadowOpacity: 0.2,
    vignette: 0.04,
  },
  custom: {
    topColor: '#242936',
    midColor: '#242936',
    horizonColor: '#242936',
    floorColor: '#242936',
    contourColor: '#ffffff',
    contourAlpha: 0.0,
    showContours: false,
    showFloor: false,
    gridColor: '#8a95aa',
    gridAlpha: 0.22,
    shadowOpacity: 0.22,
    vignette: 0.05,
  },
};

// ---------------------------------------------------------------------------
// Helpers & GLSL Utilities
// ---------------------------------------------------------------------------

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-.]/g, '');
}

function createDummyTexture(r = 255, g = 255, b = 255, a = 255) {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStudioSkyMaterial() {
  return new THREE.ShaderMaterial({
    name: 'StudioSkyDome',
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#c9cccf') },
      uMidColor: { value: new THREE.Color('#dbdddf') },
      uHorizonColor: { value: new THREE.Color('#ebedef') },
      uVignette: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uVignette;

      void main() {
        float h = clamp(vWorldDir.y, -0.35, 1.0);
        float tLow = smoothstep(-0.04, 0.16, h);
        float tHigh = smoothstep(0.14, 0.72, h);
        vec3 col = mix(uHorizonColor, uMidColor, tLow);
        col = mix(col, uTopColor, tHigh);
        float radial = length(vWorldDir.xz);
        col *= 1.0 - uVignette * smoothstep(0.55, 1.0, radial) * 0.12;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function createStudioFloorMaterial() {
  return new THREE.ShaderMaterial({
    name: 'StudioTopoFloor',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uFloorColor: { value: new THREE.Color('#9c9fa4') },
      uHorizonColor: { value: new THREE.Color('#ebedef') },
      uContourColor: { value: new THREE.Color('#ffffff') },
      uContourAlpha: { value: 0.24 },
      uShowContours: { value: 1.0 },
      uGridColor: { value: new THREE.Color('#7a7e86') },
      uGridAlpha: { value: 0.16 },
      uShowGrid: { value: 0.0 },
      uShowFloorFill: { value: 1.0 },
      uFloorCenter: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform vec3 uFloorColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uContourColor;
      uniform float uContourAlpha;
      uniform float uShowContours;
      uniform vec3 uGridColor;
      uniform float uGridAlpha;
      uniform float uShowGrid;
      uniform float uShowFloorFill;
      uniform vec2 uFloorCenter;

      float aaLine(float coord, float widthPx) {
        float fw = max(fwidth(coord), 1e-4);
        float dist = abs(fract(coord - 0.5) - 0.5) / fw;
        return 1.0 - smoothstep(0.0, widthPx, dist);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p - uFloorCenter);
        float radialFade = 1.0 - smoothstep(10.0, 56.0, dist);
        if (radialFade <= 0.002) discard;

        vec3 baseCol = mix(uHorizonColor, uFloorColor, 1.0 - smoothstep(1.2, 22.0, dist));
        float alpha = uShowFloorFill * radialFade;

        if (uShowContours > 0.5 && uContourAlpha > 0.001) {
          float field =
            length(p * vec2(0.46, 0.58) + vec2(0.35, -0.25)) +
            0.34 * sin(p.x * 0.42 + p.y * 0.28) +
            0.22 * cos(p.y * 0.52 - p.x * 0.19);
          float contour = aaLine(field * 0.52, 1.35);
          float cAlpha = contour * uContourAlpha * (1.0 - smoothstep(6.0, 32.0, dist));
          baseCol = mix(baseCol, uContourColor, clamp(cAlpha * 1.4, 0.0, 1.0));
          alpha = max(alpha, cAlpha);
        }

        if (uShowGrid > 0.5 && uGridAlpha > 0.001) {
          float minorX = aaLine(p.x * 2.0, 1.0);
          float minorZ = aaLine(p.y * 2.0, 1.0);
          float majorX = aaLine(p.x * 0.5, 1.4);
          float majorZ = aaLine(p.y * 0.5, 1.4);
          float g = max(max(minorX, minorZ) * 0.48, max(majorX, majorZ));
          float gAlpha = g * uGridAlpha * (1.0 - smoothstep(8.0, 38.0, dist));
          baseCol = mix(baseCol, uGridColor, clamp(gAlpha * 1.35, 0.0, 1.0));
          alpha = max(alpha, gAlpha);
        }

        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(baseCol, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// Main Studio Renderer Class
// ---------------------------------------------------------------------------

export class JsspsiStudioRenderer {
  constructor(canvasHost, gizmoCanvas, callbacks = {}) {
    this.canvasHost = canvasHost;
    this.gizmoCanvas = gizmoCanvas;
    this.callbacks = callbacks;
    this.modelConfig = callbacks.modelConfig || {
      id: 'chr_0036_jsspsi',
      glbUrl: '/models/chr_0036_jsspsi_uimodel.glb',
      manifestUrl: '/textures/native_manifest.json',
      physicsUrl: '/physics/jsspsi_magicacloth.json',
      volume: { yaw: -20.0, pitch: 25.0, mult: 1.1, envMult: 0.5, rangeBias: -0.1 },
    };

    this.options = { ...DEFAULT_OPTIONS };
    this.disposed = false;
    this._rafId = null;
    this._lastFrameMs = 0;
    this._fpsFrames = 0;
    this._fpsAccumMs = 0;
    this._lastStatsEmitMs = 0;
    this._fpsValue = 60;

    this.renderer = null;
    this.scene = null;
    this.perspCamera = null;
    this.orthoCamera = null;
    this.camera = null;
    this.controls = null;
    this.pmrem = null;
    this.envRT = null;

    this.keyLight = null;
    this.hemiLight = null;
    this.ambientLight = null;

    this.skyMesh = null;
    this.skyMat = null;
    this.floorMesh = null;
    this.floorMat = null;
    this.shadowCatcher = null;
    this.orbitPivotGroup = null;
    this.skeletonHelper = null;

    this.sceneRT = null;
    this.postScene = null;
    this.postCamera = null;
    this.postQuad = null;
    this._switchSeq = 0;

    this.modelRoot = null;
    this.bounds = {
      box: new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.35), new THREE.Vector3(0.35, 1.7, 0.35)),
      center: new THREE.Vector3(0, 0.85, 0),
      size: new THREE.Vector3(0.7, 1.7, 0.7),
      minY: 0,
      maxY: 1.7,
      height: 1.7,
    };

    this.characterMeshes = [];
    this.outlineMeshes = [];
    this.eyeThroughMeshes = [];
    this.shadowDecalMeshes = [];
    this.vfxMeshes = [];
    this.clayMaterials = new Map();
    this.allTextures = new Set();
    this.nativeTexCache = new Map();
    this.loadedMapNames = [];

    this.bonesByName = new Map();
    this.boneRestPoses = new Map();
    this.headBone = null;
    this.headRestInvQuat = new THREE.Quaternion();
    this.headForwardWorld = new THREE.Vector3(0, 0, 1);
    this.headRightWorld = new THREE.Vector3(1, 0, 0);
    this.headUpWorld = new THREE.Vector3(0, 1, 0);
    this.headPosWorld = new THREE.Vector3(0, 1.48, 0);

    this.clothSolver = null;

    // Motion & Expression Playback State
    this.packedMotion = null;
    this.packedExpression = null;
    this.currentTime = 0;
    this.duration = 0;
    this.motionFps = 60;
    this.playing = true;
    this.speed = 1.0;
    this.loop = true;

    this.morphNames = [];
    this.morphTargetsByName = new Map();
    this.userMorphWeights = new Map();

    // Camera tween & gizmo state
    this.camTween = null;
    this.gizmoHandles = [];
    this.gizmoHoveredAxis = null;

    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
    this._tmpQuatA = new THREE.Quaternion();
    this._tmpQuatB = new THREE.Quaternion();
    this._tmpQuatC = new THREE.Quaternion();
    this._raycaster = new THREE.Raycaster();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._walkNdc = new THREE.Vector2();
    this._walkHit = new THREE.Vector3();

    this.mapArenaGroup = null;
    this.walkTargetGroup = null;
    this.walkRingInner = null;
    this.walkRingOuter = null;
    this.walkPathLine = null;
    this.aimTelegraphGroup = null;
    this.aimTelegraphMats = [];
    this.combatVfxGroup = null;
    this.combatVfxList = [];
    this.vfxTextures = {};
    this._bladeTrail = null;
    this._brushTrail = null;
    this._camShake = { timer: 0, dur: 0, amp: 0, prevX: 0, prevY: 0, prevZ: 0 };
    this.summonAssets = { phantom: null, inklong: null, ayao: null, promise: null };
    this.qSummon = null;
    this.wSummon = null;
    this.rSummon = null;
    this.ayaoCompanion = null;
    this._qLinkBeam = null;
    this._qInkSeal = null;
    this._dragonHalo = null;
    this._wBreathFx = null;
    this.weaponMount = null;
    this.brushMount = null;
    this.weaponFloatPivot = null;
    this.weaponOrbitPivot = null;
    this.weaponCurrentParent = null;
    this.controller3c = new TopDown3CController();
    this.mapWalk = {
      enabled: false,
      followCamera: true,
      speedMult: 1.0,
      walkMotion: null,
      runMotion: null,
      sprintMotion: null,
      idleMotion: null,
      gaitPhase: 0,
      walkTime: 0,
      runTime: 0,
      sprintTime: 0,
      idleTime: 0,
      blend: 0,
      gaitBlend: 0,
      sprintBlend: 0,
      currentSpeed: 0,
      stamina: 100,
      maxStamina: 100,
      exhausted: false,
      regenDelay: 0,
      sprinting: false,
      sprintHeld: false,
      sprintKeyHeld: false,
      sprintLatch: false,
      lastHudEmitMs: 0,
      steering: false,
      steerTickFn: null,
      moving: false,
      targetPos: new THREE.Vector3(),
      waypoints: [],
      obstacles: [],
      obstacleMeshes: [],
      floorCollider: null,
      navGrid: null,
      yaw: 0,
      pulseSec: 99,
      snapSlots: [],
      prevPreset: 'overview',
      prevGridOpt: false,
      prevMaxDistance: 16.0,
      prevMinDistance: 0.35,
      skillClips: {},
      skillState: null,
      aimState: null,
      cooldowns: { attack: 0, q: 0, w: 0, e: 0, r: 0 },
      comboStep: 0,
      comboResetTimer: 0,
      qComboStep: 0,
      qRecastTimer: 0,
      qPendingSpawn: null,
      wPendingSpawn: null,
      rPendingSpawn: null,
      weaponHoldTimer: 0,
      cursorSteer: { active: false, x: 0, z: 0 },
      moveVec: { active: false, dx: 0, dz: 0 },
      arrowKeys: { up: false, down: false, left: false, right: false },
      arrowSteering: false,
      lastCursorX: null,
      lastCursorY: null,
      cursorValid: false,
      lastHudNotifyMs: 0,
    };
    this.combatProfile = null;
    this.weaponSpec = {
      mode: 'telekinetic',
      showOnlyInCombat: false,
      mainBone: 'wep_R',
      offhandBone: 'wep_L',
      mainScale: 1.0,
      offhandScale: 1.15,
      mainPos: [0, 0, 0],
      offhandPos: [0, -0.09, 0],
      mainRot: [0, 0, 0],
      offhandRot: [-Math.PI / 2, 0, 0],
    };

    this.dummyTex = createDummyTexture(255, 255, 255, 255);
    this.faceBasisLocal = null;
    this.sharedUniforms = {
      uTime: { value: 0.0 },
      uKeyLightDir: { value: new THREE.Vector3(0.35, 0.53, 0.77).normalize() },
      uKeyLightColor: { value: new THREE.Color().setRGB(0.98, 0.98, 0.98) },
      uSpecLightColor: { value: new THREE.Color().setRGB(0.98, 0.98, 0.98) },
      uBrightness: { value: this.options.brightness },
      uLightShadowBias: { value: -0.10 },
      uShadowBrightMult: { value: 0.8 },
      uReflectionGain: { value: 0.8 },
      uShading: { value: 1.0 },
      uRimEnabled: { value: 0.0 },
      uHairShine: { value: 1.0 },
      uClothIridescence: { value: 1.0 },
      uVividHighlights: { value: 1.0 },
      uGlowEnabled: { value: 1.0 },
      uIsOrtho: { value: 0.0 },
      uProjZ: { value: new THREE.Vector2(-1, -0.1) },
      uUseNormalMap: { value: 1.0 },
      uShadowsEnabled: { value: 1.0 },
      uSkinLift: { value: this.options.skinLift },
      uLitOutlines: { value: 1.0 },
      uHeadForward: { value: new THREE.Vector3(0, 0, 1) },
      uHeadRight: { value: new THREE.Vector3(1, 0, 0) },
      uHeadUp: { value: new THREE.Vector3(0, 1, 0) },
      uHeadPos: { value: this.headPosWorld },
      uHeadBasis: { value: new THREE.Matrix3() },
      uCoolShadowTint: { value: new THREE.Color().setRGB(0.878, 0.930, 1.122) },
      uSkinShadowTint: { value: new THREE.Color().setRGB(1.187, 0.927, 0.813) },
      uEnvGainScale: { value: 1.0 },
      uWarmShadowTint: { value: new THREE.Color('#FF9696') },
      uFaceKeyLift: { value: new THREE.Color('#FFE4E3') },
      uRimLeftColor: { value: new THREE.Color('#ECFDFF') },
      uRimTopColor: { value: new THREE.Color('#FFEBC4') },
      uShadowMap: { value: null },
      uShadowMatrix: { value: new THREE.Matrix4() },
      uShadowLightDir: { value: new THREE.Vector3(0, 1, 0) },
      uShadowBiasTexel: { value: new THREE.Vector2(0.002, 0.004) },
      uShadowTexelSize: { value: new THREE.Vector4(1 / 1024, 1 / 1024, 1024, 1024) },
    };
  }

  _emitProgress(pct, label) {
    this.callbacks?.onProgress?.(pct, label);
  }

  async init() {
    this._emitProgress(6, '初始化 WebGL2 渲染管线...');
    this._initRendererAndScene();
    this._initPostProcessing();
    this._setupGizmoEvents();
    this._setupResizeListeners();

    this._emitProgress(16, '加载终末地原版贴图与物理配置...');
    this._applyModelVolume(this.modelConfig?.volume);
    const [_, physicsCfg, gltf] = await Promise.all([
      this._loadNativeTextures(),
      this._loadPhysicsConfig(),
      this._loadCharacterModel(),
    ]);

    this._emitProgress(85, '构建 HGRP 着色器、墨痕特效与衣发物理...');
    this._installCharacterModel(gltf, physicsCfg);
    this._computeWorldBounds();
    this._updateFloorPlacement();
    this._applyBackdrop();
    this._syncAllOptionsToScene();
    this.setCameraPreset('overview', { instant: true });
    this._updateLighting();
    this.resize();
    this._startLoop();

    this._emitProgress(100, '准备就绪');
    const modelInfo = this.getModelInfo();
    this.callbacks?.onModelLoaded?.(modelInfo);
    this.callbacks?.onReady?.(modelInfo);
  }

  _initRendererAndScene() {
    const width = Math.max(this.canvasHost.clientWidth || window.innerWidth || 1280, 1);
    const height = Math.max(this.canvasHost.clientHeight || window.innerHeight || 720, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      stencil: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.shadowRig = new WarfarinShadowRig(this.renderer, 1024);
    this.sharedUniforms.uShadowMap = this.shadowRig.uniforms.uShadowMap;
    this.sharedUniforms.uShadowMatrix = this.shadowRig.uniforms.uShadowMatrix;
    this.sharedUniforms.uShadowLightDir = this.shadowRig.uniforms.uShadowLightDir;
    this.sharedUniforms.uShadowBiasTexel = this.shadowRig.uniforms.uShadowBiasTexel;
    this.sharedUniforms.uShadowTexelSize = this.shadowRig.uniforms.uShadowTexelSize;

    this.depthRig = new WarfarinSceneDepthRig(this.renderer);
    this.sharedUniforms.uSceneDepthTex = this.depthRig.uniforms.uSceneDepthTex;
    this.sharedUniforms.uUseSceneDepth = this.depthRig.uniforms.uUseSceneDepth;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    this.canvasHost.appendChild(canvas);

    this.scene = new THREE.Scene();

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    const aspect = width / height;
    this.perspCamera = new THREE.PerspectiveCamera(this.options.fov, aspect, 0.05, 120);
    this.orthoCamera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1, 0.05, 120);
    this.camera = this.perspCamera;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.92;
    this.controls.panSpeed = 0.75;
    this.controls.minDistance = 0.35;
    this.controls.maxDistance = 16.0;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.addEventListener('change', () => {
      this._syncOrthoToPerspective();
      this.callbacks?.onCameraChange?.({ fov: this.options.fov, orthographic: this.options.orthographic });
    });

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.32);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0x8e95a4, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.castShadow = false;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 16;
    const d = 1.65;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.015;
    this.keyLight.shadow.radius = 2.4;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.skyMat = createStudioSkyMaterial();
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 20), this.skyMat);
    this.skyMesh.renderOrder = -100;
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);

    this.floorMat = createStudioFloorMaterial();
    this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(65, 96), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI * 0.5;
    this.floorMesh.renderOrder = -50;
    this.floorMesh.frustumCulled = false;
    this.scene.add(this.floorMesh);

    this.shadowCatcher = createWarfarinFloorShadowMesh(this.sharedUniforms);
    this.scene.add(this.shadowCatcher);

    this._initMapWalkMarkers(canvas);
    this._initMapWalkCombat(canvas);

    this.orbitPivotGroup = new THREE.Group();
    const pivSph = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, depthTest: false })
    );
    const pivRing = new THREE.Mesh(
      new THREE.RingGeometry(0.022, 0.028, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false })
    );
    this.orbitPivotGroup.add(pivSph, pivRing);
    this.orbitPivotGroup.renderOrder = 900;
    this.orbitPivotGroup.visible = false;
    this.scene.add(this.orbitPivotGroup);
  }

  _initMapWalkMarkers(canvas) {
    // 1. Fixed 3D stereoscopic courtyard arena (24m x 24m) + obstacles + A* nav grid
    this.mapArenaGroup = new THREE.Group();
    this.mapArenaGroup.visible = false;
    // Keep Group.renderOrder = 0 so groupOrder matches skyMesh (0); child meshes use renderOrder = -20 > skyMesh (-100)
    this.mapArenaGroup.renderOrder = 0;
    this._buildMapWalkArena();
    this._buildMapWalkNavGrid();
    this.scene.add(this.mapArenaGroup);

    // 2. Click-to-walk target waypoint beacon & multi-segment A* path line
    this.walkTargetGroup = new THREE.Group();
    this.walkTargetGroup.visible = false;
    this.walkTargetGroup.renderOrder = 25;

    this.walkRingInner = new THREE.Mesh(
      new THREE.RingGeometry(0.13, 0.19, 36),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false })
    );
    this.walkRingInner.rotation.x = -Math.PI * 0.5;

    this.walkRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.34, 36),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
    );
    this.walkRingOuter.rotation.x = -Math.PI * 0.5;

    const beaconCenter = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 24),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })
    );
    beaconCenter.rotation.x = -Math.PI * 0.5;
    this.walkRingCenter = beaconCenter;
    this.walkTargetGroup.add(this.walkRingInner, this.walkRingOuter, beaconCenter);
    this.scene.add(this.walkTargetGroup);

    const maxPathPts = 64;
    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPathPts * 3), 3));
    pathGeo.setDrawRange(0, 0);
    this.walkPathLine = new THREE.Line(
      pathGeo,
      new THREE.LineBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.78, depthWrite: false })
    );
    this.walkPathLine.visible = false;
    this.walkPathLine.frustumCulled = false;
    this.walkPathLine.renderOrder = 24;
    this.scene.add(this.walkPathLine);

    // 3. Desktop PC Top-Down ARPG / MOBA Controls (Zero Virtual Joystick):
    //    - Left-Click (tap): A* click-to-move with ground beacon
    //    - Left-Hold + Move Mouse: continuously follow mouse cursor on the floor (stops cleanly on release)
    //    - Right-Hold / Tap (or Shift): Stamina-gated Sprint (Walk <-> Run <-> Sprint)
    let leftDown = false;
    let leftDownMs = 0;
    let leftStartX = 0;
    let leftStartY = 0;
    let leftCurX = 0;
    let leftCurY = 0;
    let leftSteered = false;
    let rightDownMs = 0;

    const raycastArenaFloor = (clientX, clientY) => {
      if (!this.mapWalk.enabled || !this.camera) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      this._walkNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(this._walkNdc, this.camera);
      const pickables = [];
      if (this.mapWalk.floorCollider) pickables.push(this.mapWalk.floorCollider);
      if (this.mapWalk.obstacleMeshes.length) pickables.push(...this.mapWalk.obstacleMeshes);
      const hits = pickables.length ? this._raycaster.intersectObjects(pickables, false) : [];
      if (hits.length) return hits[0].point;
      const floorY = this.bounds.minY - 0.002;
      this._groundPlane.constant = -floorY;
      return this._raycaster.ray.intersectPlane(this._groundPlane, this._walkHit) ? this._walkHit : null;
    };

    const issueWalkFromClient = (clientX, clientY, { showBeacon = true } = {}) => {
      const hitPt = raycastArenaFloor(clientX, clientY);
      if (!hitPt) return;
      const resolved = this.walkTo(hitPt.x, hitPt.z, { showBeacon });
      if (resolved && showBeacon) {
        this.callbacks?.onMapWalkCommand?.(resolved);
      }
    };

    const updateFollowCursor = (cx, cy) => {
      const hitPt = raycastArenaFloor(cx, cy);
      if (!hitPt) return;
      this.mapWalk.steering = true;
      this.mapWalk.moving = false;
      this.mapWalk.waypoints.length = 0;
      this.mapWalk.cursorSteer = { active: true, x: hitPt.x, z: hitPt.z };
      this.mapWalk.targetPos.set(hitPt.x, 0, hitPt.z);
      if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
      if (this.walkPathLine) this.walkPathLine.visible = false;
    };

    this.mapWalk.steerTickFn = (nowMs) => {
      if (!this.mapWalk.enabled || !leftDown) return;
      const dist = Math.hypot(leftCurX - leftStartX, leftCurY - leftStartY);
      if (!leftSteered && (dist > 6 || nowMs - leftDownMs >= 135)) {
        leftSteered = true;
      }
      if (leftSteered) {
        // Re-project every frame so holding mouse ahead keeps steering smoothly as camera follows
        updateFollowCursor(leftCurX, leftCurY);
      }
    };

    this._boundCanvasPointerDown = (e) => {
      if (!this.mapWalk.enabled) return;
      if (e.button === 0) {
        leftDown = true;
        leftDownMs = performance.now();
        leftStartX = leftCurX = e.clientX;
        leftStartY = leftCurY = e.clientY;
        leftSteered = false;
        this.mapWalk.steering = false;
      } else if (e.button === 2) {
        e.preventDefault();
        this.mapWalk.sprintHeld = true;
        rightDownMs = performance.now();
      }
    };

    this._boundCanvasPointerMove = (e) => {
      if (!this.mapWalk.enabled || !leftDown) return;
      if ((e.buttons & 1) === 0) {
        leftDown = false;
        this.mapWalk.steering = false;
        this.mapWalk.cursorSteer.active = false;
        return;
      }
      leftCurX = e.clientX;
      leftCurY = e.clientY;
      const dist = Math.hypot(leftCurX - leftStartX, leftCurY - leftStartY);
      if (!leftSteered && dist > 6) {
        leftSteered = true;
      }
      if (leftSteered) {
        updateFollowCursor(leftCurX, leftCurY);
      }
    };

    this._boundCanvasContextMenu = (e) => {
      if (this.mapWalk.enabled) {
        e.preventDefault();
      }
    };

    this._boundCanvasPointerUp = (e) => {
      if (e.button === 2) {
        const holdMs = performance.now() - rightDownMs;
        this.mapWalk.sprintHeld = false;
        if (this.mapWalk.enabled && holdMs < 200 && (this.mapWalk.moving || this.mapWalk.steering) && !this.mapWalk.exhausted && this.mapWalk.stamina > 0) {
          this.mapWalk.sprintLatch = !this.mapWalk.sprintLatch;
        }
        return;
      }
      if (!this.mapWalk.enabled || e.button !== 0 || !leftDown) return;
      const holdMs = performance.now() - leftDownMs;
      const movePx = Math.hypot(e.clientX - leftStartX, e.clientY - leftStartY);
      leftDown = false;
      this.mapWalk.steering = false;
      this.mapWalk.cursorSteer = { active: false, x: 0, z: 0 };
      if (!leftSteered && holdMs < 200 && movePx <= 10) {
        // Quick left click: crisp A* Click-to-Move with ground beacon
        issueWalkFromClient(e.clientX, e.clientY, { showBeacon: true });
      }
      leftSteered = false;
      this._notifyMapWalkHudNow();
    };

    const resetInputHolds = () => {
      leftDown = false;
      leftSteered = false;
      this.mapWalk.steering = false;
      this.mapWalk.sprintHeld = false;
      this.mapWalk.sprintKeyHeld = false;
      this.mapWalk.arrowSteering = false;
      this.mapWalk.arrowKeys = { up: false, down: false, left: false, right: false };
      this.mapWalk.cursorSteer = { active: false, x: 0, z: 0 };
      this.mapWalk.moveVec = { active: false, dx: 0, dz: 0 };
      if (this.mapWalk.aimState) this.cancelSkillAim();
    };
    this._resetMapWalkInputs = resetInputHolds;

    this._boundWindowKeyDown = (e) => {
      if (!this.mapWalk.enabled) return;
      if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.mapWalk.sprintKeyHeld = true;
      const k = (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') ? e.code : e.key;
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault();
        if (k === 'ArrowUp') this.mapWalk.arrowKeys.up = true;
        if (k === 'ArrowDown') this.mapWalk.arrowKeys.down = true;
        if (k === 'ArrowLeft') this.mapWalk.arrowKeys.left = true;
        if (k === 'ArrowRight') this.mapWalk.arrowKeys.right = true;
      }
    };
    this._boundWindowKeyUp = (e) => {
      if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.mapWalk.sprintKeyHeld = false;
      const k = (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') ? e.code : e.key;
      if (k === 'ArrowUp') this.mapWalk.arrowKeys.up = false;
      if (k === 'ArrowDown') this.mapWalk.arrowKeys.down = false;
      if (k === 'ArrowLeft') this.mapWalk.arrowKeys.left = false;
      if (k === 'ArrowRight') this.mapWalk.arrowKeys.right = false;
    };
    this._boundWindowBlur = resetInputHolds;

    canvas.addEventListener('pointerdown', this._boundCanvasPointerDown);
    window.addEventListener('pointermove', this._boundCanvasPointerMove);
    window.addEventListener('pointerup', this._boundCanvasPointerUp);
    window.addEventListener('pointercancel', resetInputHolds);
    window.addEventListener('keydown', this._boundWindowKeyDown);
    window.addEventListener('keyup', this._boundWindowKeyUp);
    window.addEventListener('blur', this._boundWindowBlur);
    canvas.addEventListener('contextmenu', this._boundCanvasContextMenu);
  }

  _buildMapWalkArena() {
    const g = this.mapArenaGroup;
    this.mapWalk.obstacles = [];
    this.mapWalk.obstacleMeshes = [];

    const matApron = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.86, metalness: 0.10 });
    const matCourt = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.06 });
    const matLane = new THREE.MeshStandardMaterial({ color: 0xeaf0f7, roughness: 0.76, metalness: 0.08 });
    const matTrim = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.28 });
    const matPillar = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.34 });
    const matWall = new THREE.MeshStandardMaterial({ color: 0x526277, roughness: 0.62, metalness: 0.24 });
    const matCrate = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.56, metalness: 0.26 });
    const matAccentCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95, roughness: 0.28, metalness: 0.15 });
    const matAccentAmber = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.85, roughness: 0.32, metalness: 0.18 });
    const matShadowAo = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.24, depthWrite: false });

    const addBox = (w, h, d, x, y, z, mat, { cast = true, receive = true, pickable = false } = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = receive;
      m.renderOrder = -20;
      g.add(m);
      if (pickable) this.mapWalk.obstacleMeshes.push(m);
      return m;
    };

    const agentPad = 0.44;
    const registerObstacle = (cx, cz, w, d, h, bodyMat, trimMat, { beaconMat = null, isCrate = false } = {}) => {
      // Ground contact shadow (above lane surface y=0.013) + plinth + main 3D block + accent trim band
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.52, d + 0.52), matShadowAo);
      ao.rotation.x = -Math.PI * 0.5;
      ao.position.set(cx, 0.014, cz);
      ao.renderOrder = -12;
      g.add(ao);

      const plinthH = Math.min(0.22, h * 0.22);
      addBox(w + 0.16, plinthH, d + 0.16, cx, plinthH * 0.5, cz, trimMat, { cast: true, receive: true, pickable: true });
      addBox(w, h - plinthH, d, cx, plinthH + (h - plinthH) * 0.5, cz, bodyMat, { cast: true, receive: true, pickable: true });
      if (beaconMat) {
        const bandY = isCrate ? h * 0.72 : Math.min(h - 0.18, 2.35);
        addBox(w + 0.03, 0.10, d + 0.03, cx, bandY, cz, beaconMat, { cast: false, receive: false });
      }
      if (!isCrate) {
        addBox(w + 0.10, 0.12, d + 0.10, cx, h + 0.06, cz, trimMat, { cast: true, receive: true });
      }

      this.mapWalk.obstacles.push({
        x0: cx - w * 0.5,
        x1: cx + w * 0.5,
        z0: cz - d * 0.5,
        z1: cz + d * 0.5,
        minX: cx - w * 0.5 - agentPad,
        maxX: cx + w * 0.5 + agentPad,
        minZ: cz - d * 0.5 - agentPad,
        maxZ: cz + d * 0.5 + agentPad,
      });
    };

    // Base stepped courtyard floor (top surface at y = 0.0)
    const outerSlab = addBox(24.0, 0.28, 24.0, 0, -0.14, 0, matApron, { cast: false, receive: true });
    this.mapWalk.floorCollider = outerSlab;
    addBox(21.6, 0.02, 21.6, 0, 0.002, 0, matCourt, { cast: false, receive: true });
    // Cross-axis stone promenade walkways
    addBox(20.8, 0.01, 2.6, 0, 0.008, 0, matLane, { cast: false, receive: true });
    addBox(2.6, 0.01, 20.8, 0, 0.008, 0, matLane, { cast: false, receive: true });

    // Central spawn octagonal platform medallion (raised 4mm cleanly above lane y=0.013 to prevent z-fighting)
    const medBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.56, 0.012, 8), matTrim);
    medBase.position.set(0, 0.011, 0);
    medBase.receiveShadow = true;
    medBase.renderOrder = -18;
    g.add(medBase);
    const medRing = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.24, 48), matAccentCyan);
    medRing.rotation.x = -Math.PI * 0.5;
    medRing.position.set(0, 0.0185, 0);
    medRing.renderOrder = -16;
    g.add(medRing);

    // Architectural 2m courtyard tile grid lines
    const gridPts = [];
    for (let v = -10; v <= 10; v += 2) {
      gridPts.push(new THREE.Vector3(v, 0.0145, -10.8), new THREE.Vector3(v, 0.0145, 10.8));
      gridPts.push(new THREE.Vector3(-10.8, 0.0145, v), new THREE.Vector3(10.8, 0.0145, v));
    }
    const gridLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(gridPts),
      new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.28, depthWrite: false })
    );
    gridLines.renderOrder = -14;
    g.add(gridLines);

    // Perimeter parapet curb walls framing the 24m x 24m courtyard
    addBox(24.0, 0.34, 0.55, 0, 0.17, -11.72, matTrim);
    addBox(24.0, 0.34, 0.55, 0, 0.17, 11.72, matTrim);
    addBox(0.55, 0.34, 23.0, -11.72, 0.17, 0, matTrim);
    addBox(0.55, 0.34, 23.0, 11.72, 0.17, 0, matTrim);

    // 4 inner courtyard 3D tech pillars (tall landmarks around center lanes)
    for (const [px, pz] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]]) {
      registerObstacle(px, pz, 1.35, 1.35, 3.1, matPillar, matTrim, { beaconMat: matAccentCyan });
    }

    // North tactical barrier + West/East flanking low walls (trigger clean A* detours)
    registerObstacle(0.0, -5.0, 3.0, 0.90, 1.15, matWall, matTrim, { beaconMat: matAccentAmber });
    registerObstacle(-4.8, 0.0, 0.90, 3.0, 1.15, matWall, matTrim, { beaconMat: matAccentAmber });
    registerObstacle(4.8, 0.0, 0.90, 3.0, 1.15, matWall, matTrim, { beaconMat: matAccentAmber });

    // South & East tactical supply crate clusters (asymmetric silhouettes)
    registerObstacle(-2.1, 4.8, 1.55, 1.15, 0.95, matCrate, matTrim, { beaconMat: matAccentAmber, isCrate: true });
    registerObstacle(7.6, 3.8, 1.45, 1.45, 1.15, matCrate, matTrim, { beaconMat: matAccentCyan, isCrate: true });
    registerObstacle(-7.6, -3.8, 1.45, 1.45, 1.15, matCrate, matTrim, { beaconMat: matAccentCyan, isCrate: true });

    // 4 outer corner beacon pylons for strong depth parallax across the entire plaza
    for (const [bx, bz] of [[-9.2, -9.2], [9.2, -9.2], [-9.2, 9.2], [9.2, 9.2]]) {
      registerObstacle(bx, bz, 0.85, 0.85, 4.0, matPillar, matTrim, { beaconMat: matAccentAmber });
    }
  }

  _buildMapWalkNavGrid() {
    const halfSpan = 11.0;
    const cellSize = 0.44;
    const cols = Math.floor((halfSpan * 2) / cellSize) + 1;
    const blocked = new Uint8Array(cols * cols);
    for (let gz = 0; gz < cols; gz++) {
      const wz = -halfSpan + gz * cellSize;
      for (let gx = 0; gx < cols; gx++) {
        const wx = -halfSpan + gx * cellSize;
        if (!this._isWalkablePoint(wx, wz)) {
          blocked[gz * cols + gx] = 1;
        }
      }
    }
    this.mapWalk.navGrid = { halfSpan, cellSize, cols, blocked };
  }

  _isWalkablePoint(x, z) {
    const limit = 10.9;
    if (x < -limit || x > limit || z < -limit || z > limit) return false;
    const obstacles = this.mapWalk.obstacles;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ) return false;
    }
    return true;
  }

  _snapToWalkable(rawX, rawZ) {
    let x = THREE.MathUtils.clamp(Number(rawX) || 0, -10.85, 10.85);
    let z = THREE.MathUtils.clamp(Number(rawZ) || 0, -10.85, 10.85);
    if (this._isWalkablePoint(x, z)) return { x, z };

    // First try projecting slightly outside whichever obstacle encloses (x, z)
    let bestX = x;
    let bestZ = z;
    let bestDistSq = Infinity;
    for (const o of this.mapWalk.obstacles) {
      if (x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ) {
        const candidates = [
          [o.minX - 0.04, z],
          [o.maxX + 0.04, z],
          [x, o.minZ - 0.04],
          [x, o.maxZ + 0.04],
        ];
        for (const [cx, cz] of candidates) {
          if (!this._isWalkablePoint(cx, cz)) continue;
          const d2 = (cx - x) * (cx - x) + (cz - z) * (cz - z);
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestX = cx;
            bestZ = cz;
          }
        }
      }
    }
    if (bestDistSq < Infinity) return { x: bestX, z: bestZ };

    // Fallback: spiral search nearest walkable navGrid cell
    const ng = this.mapWalk.navGrid;
    if (!ng) return { x: 0, z: 0 };
    const sx = THREE.MathUtils.clamp(Math.round((x + ng.halfSpan) / ng.cellSize), 0, ng.cols - 1);
    const sz = THREE.MathUtils.clamp(Math.round((z + ng.halfSpan) / ng.cellSize), 0, ng.cols - 1);
    for (let r = 1; r < ng.cols; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = sx + dx;
          const nz = sz + dz;
          if (nx < 0 || nx >= ng.cols || nz < 0 || nz >= ng.cols) continue;
          if (!ng.blocked[nz * ng.cols + nx]) {
            const wx = -ng.halfSpan + nx * ng.cellSize;
            const wz = -ng.halfSpan + nz * ng.cellSize;
            if (this._isWalkablePoint(wx, wz)) return { x: wx, z: wz };
          }
        }
      }
    }
    return { x: 0, z: 0 };
  }

  _hasLineOfSight(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / 0.16));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this._isWalkablePoint(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return this._isWalkablePoint(x1, z1);
  }

  _findPathAStar(startX, startZ, goalX, goalZ) {
    const start = this._snapToWalkable(startX, startZ);
    const goal = this._snapToWalkable(goalX, goalZ);
    if (Math.hypot(goal.x - start.x, goal.z - start.z) < 0.08) {
      return [goal];
    }
    if (this._hasLineOfSight(start.x, start.z, goal.x, goal.z)) {
      return [goal];
    }

    const ng = this.mapWalk.navGrid;
    if (!ng) return [goal];
    const { halfSpan, cellSize, cols, blocked } = ng;
    const toCell = (v) => THREE.MathUtils.clamp(Math.round((v + halfSpan) / cellSize), 0, cols - 1);
    const toWorld = (c) => -halfSpan + c * cellSize;

    const sx = toCell(start.x);
    const sz = toCell(start.z);
    const gx = toCell(goal.x);
    const gz = toCell(goal.z);
    const startIdx = sz * cols + sx;
    const goalIdx = gz * cols + gx;

    const total = cols * cols;
    const gScore = new Float32Array(total).fill(1e9);
    const fScore = new Float32Array(total).fill(1e9);
    const parent = new Int32Array(total).fill(-1);
    const state = new Uint8Array(total); // 0=unseen, 1=open, 2=closed

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(gx - sx, gz - sz);
    state[startIdx] = 1;
    const heap = [startIdx];

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ];

    let found = false;
    while (heap.length > 0) {
      let bestPos = 0;
      let bestF = fScore[heap[0]];
      for (let i = 1; i < heap.length; i++) {
        const f = fScore[heap[i]];
        if (f < bestF) {
          bestF = f;
          bestPos = i;
        }
      }
      const curr = heap[bestPos];
      heap[bestPos] = heap[heap.length - 1];
      heap.pop();

      if (curr === goalIdx) {
        found = true;
        break;
      }
      if (state[curr] === 2) continue;
      state[curr] = 2;

      const cx = curr % cols;
      const cz = (curr - cx) / cols;
      for (let d = 0; d < dirs.length; d++) {
        const [dx, dz, cost] = dirs[d];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= cols || nz < 0 || nz >= cols) continue;
        const nIdx = nz * cols + nx;
        if (blocked[nIdx] || state[nIdx] === 2) continue;
        // Prevent corner clipping when moving diagonally around pillars/walls
        if (dx !== 0 && dz !== 0) {
          if (blocked[cz * cols + nx] || blocked[nz * cols + cx]) continue;
        }
        const candG = gScore[curr] + cost;
        if (candG < gScore[nIdx]) {
          parent[nIdx] = curr;
          gScore[nIdx] = candG;
          fScore[nIdx] = candG + Math.hypot(gx - nx, gz - nz);
          if (state[nIdx] !== 1) {
            state[nIdx] = 1;
            heap.push(nIdx);
          }
        }
      }
    }

    if (!found) return [goal];

    const rawPts = [];
    for (let cur = goalIdx; cur !== -1 && cur !== startIdx; cur = parent[cur]) {
      const cx = cur % cols;
      const cz = (cur - cx) / cols;
      rawPts.push({ x: toWorld(cx), z: toWorld(cz) });
    }
    rawPts.reverse();
    if (rawPts.length > 0) {
      rawPts[rawPts.length - 1] = goal;
    } else {
      rawPts.push(goal);
    }

    // String-pull optimization: keep only essential turning corners around 3D obstacles
    const smoothed = [];
    let anchorX = start.x;
    let anchorZ = start.z;
    let cursor = 0;
    while (cursor < rawPts.length) {
      let farthest = cursor;
      for (let j = rawPts.length - 1; j > cursor; j--) {
        if (this._hasLineOfSight(anchorX, anchorZ, rawPts[j].x, rawPts[j].z)) {
          farthest = j;
          break;
        }
      }
      smoothed.push(rawPts[farthest]);
      anchorX = rawPts[farthest].x;
      anchorZ = rawPts[farthest].z;
      cursor = farthest + 1;
    }
    return smoothed.length ? smoothed : [goal];
  }

  _initPostProcessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fxaaMat = createWarfarinFxaaMaterial();
    this.postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fxaaMat);
    this.postQuad.frustumCulled = false;
    this.postScene.add(this.postQuad);
    this._rebuildSceneRT();
  }

  _rebuildSceneRT() {
    if (!this.renderer) return;
    const width = Math.max(this.canvasHost.clientWidth || window.innerWidth || 1280, 1);
    const height = Math.max(this.canvasHost.clientHeight || window.innerHeight || 720, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(Math.round(width * dpr), 1);
    const h = Math.max(Math.round(height * dpr), 1);

    if (this.sceneRT) this.sceneRT.dispose();
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: true,
      samples: 0,
    });
  }

  _resizePostTargets(width, height, dpr) {
    const w = Math.max(Math.round(width * dpr), 1);
    const h = Math.max(Math.round(height * dpr), 1);
    if (this.sceneRT && (this.sceneRT.width !== w || this.sceneRT.height !== h)) {
      this.sceneRT.setSize(w, h);
    }
  }

  _renderPipeline(targetOutputRT, sceneRT, _unusedA, _unusedB, transparentMode = false) {
    const r = this.renderer;
    // Update tight 1024x1024 texel-snapped PCF shadow map
    if (this.shadowRig && (this.options.shadows || this.options.floorShadows)) {
      this.shadowRig.render(this.sharedUniforms.uKeyLightDir.value);
    }

    if (this.sharedUniforms.uIsOrtho) {
      this.sharedUniforms.uIsOrtho.value = this.options.orthographic ? 1.0 : 0.0;
    }
    if (this.sharedUniforms.uProjZ && this.camera) {
      const pe = this.camera.projectionMatrix.elements;
      this.sharedUniforms.uProjZ.value.set(pe[10], pe[14]);
    }
    if (this.depthRig && this.vfxMeshes.length > 0 && this.options.visualEffects) {
      const sz = r.getDrawingBufferSize(new THREE.Vector2());
      const dw = targetOutputRT ? targetOutputRT.width : Math.max(sz.x, 1);
      const dh = targetOutputRT ? targetOutputRT.height : Math.max(sz.y, 1);
      this.depthRig.render(this.scene, this.camera, dw, dh);
    } else if (this.sharedUniforms.uUseSceneDepth) {
      this.sharedUniforms.uUseSceneDepth.value = 0.0;
    }

    const useFxaa = this.options.aaMode === 'fxaa' && !transparentMode && sceneRT;
    if (this.shadowCatcher?.userData?.setWritesAlpha) {
      this.shadowCatcher.userData.setWritesAlpha(Boolean(transparentMode));
    } else if (this.shadowCatcher?.material?.uniforms?.uWriteAlpha) {
      this.shadowCatcher.material.uniforms.uWriteAlpha.value = transparentMode ? 1.0 : 0.0;
    }

    if (useFxaa) {
      r.setRenderTarget(sceneRT);
      r.setClearColor(0x000000, transparentMode ? 0 : 1);
      r.clear(true, true, true);
      r.render(this.scene, this.camera);

      this.fxaaMat.uniforms.tDiffuse.value = sceneRT.texture;
      this.fxaaMat.uniforms.uInvResolution.value.set(1 / Math.max(sceneRT.width, 1), 1 / Math.max(sceneRT.height, 1));
      this.postQuad.material = this.fxaaMat;
      r.setRenderTarget(targetOutputRT);
      r.setClearColor(0x000000, 0);
      r.clear(true, false, false);
      r.render(this.postScene, this.postCamera);
    } else {
      // Warfarin default: direct MSAA forward render straight to canvas (or screenshot RT)
      r.setRenderTarget(targetOutputRT);
      r.setClearColor(0x000000, transparentMode ? 0 : 1);
      r.clear(true, true, true);
      r.render(this.scene, this.camera);
    }
  }

  async _loadNativeTextures(expectedSeq = this._switchSeq) {
    let manifest;
    try {
      const url = this.modelConfig?.manifestUrl || '/textures/native_manifest.json';
      const res = await fetch(url);
      if (!res.ok || expectedSeq !== this._switchSeq || this.disposed) return;
      manifest = await res.json();
    } catch {
      return;
    }
    if (expectedSeq !== this._switchSeq || this.disposed) return;

    const entries = Object.entries(manifest.maps || {});
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(this.options.anisotropy, this.renderer.capabilities.getMaxAnisotropy() || 1);

    await Promise.all(
      entries.map(async ([name, url]) => {
        if (!url || expectedSeq !== this._switchSeq || this.disposed) return;
        try {
          const tex = await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
          if (expectedSeq !== this._switchSeq || this.disposed) {
            tex.dispose();
            return;
          }
          tex.flipY = false;
          const lname = name.toLowerCase();
          const isLut = lname.includes('_lut_');
          const isRampOrLut = lname.endsWith('_rd') || lname.endsWith('_rs') || isLut;
          const isVfxColorMap = (lname.startsWith('t_fx_') || lname.includes('_fx_')) && !lname.endsWith('_n');
          const isMatcap = lname.includes('matcap');
          // Unity native m_ColorSpace: _RD/_RS/_P/_N/_HN/_SDF/_ST/_M(actor) are Linear; _D(non-lut)/_E/matcap/T_fx_*(non-_N) are sRGB
          const isSrgb = Boolean(manifest.srgb?.[name] !== undefined
            ? (manifest.srgb[name] && !isLut)
            : ((lname.endsWith('_d') && !isLut) || lname.endsWith('_e') || isMatcap || isVfxColorMap));
          tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          const wrapMode = (w, fallback) => (
            w === 1 ? THREE.ClampToEdgeWrapping
              : (w === 2 || w === 3 ? THREE.MirroredRepeatWrapping
                : (w === 0 ? THREE.RepeatWrapping : fallback))
          );
          const wrapPair = manifest.wraps?.[name] ?? manifest.wrap?.[name];
          const defaultWrap = (isRampOrLut || lname.includes('_sdf') || lname.includes('eyeshadow'))
            ? THREE.ClampToEdgeWrapping
            : THREE.RepeatWrapping;
          tex.wrapS = Array.isArray(wrapPair) ? wrapMode(wrapPair[0], defaultWrap) : defaultWrap;
          tex.wrapT = Array.isArray(wrapPair) ? wrapMode(wrapPair[1], defaultWrap) : defaultWrap;
          tex.anisotropy = isRampOrLut ? 1 : maxAniso;
          if (isRampOrLut) {
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
          }
          tex.needsUpdate = true;
          this.nativeTexCache.set(name, tex);
          this.allTextures.add(tex);
          this.loadedMapNames.push(name);
        } catch {
          // Graceful skip
        }
      })
    );
  }

  async _loadPhysicsConfig() {
    try {
      const url = this.modelConfig?.physicsUrl || '/physics/jsspsi_magicacloth.json';
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async _loadCharacterModel() {
    const loader = new GLTFLoader();
    const glbUrl = this.modelConfig?.glbUrl || '/models/chr_0036_jsspsi_uimodel.glb';
    return new Promise((resolve, reject) => {
      loader.load(
        glbUrl,
        (gltf) => resolve(gltf),
        (evt) => {
          if (evt && evt.total > 0) {
            const pct = 20 + Math.round((evt.loaded / evt.total) * 62);
            this._emitProgress(Math.min(pct, 84), `载入原版解包模型 (${Math.round((evt.loaded / evt.total) * 100)}%)...`);
          }
        },
        (err) => {
          this.callbacks?.onError?.(err);
          reject(err);
        }
      );
    });
  }

  _installCharacterModel(gltf, physicsCfg) {
    this.modelRoot = gltf.scene;
    this.scene.add(this.modelRoot);
    this.modelRoot.updateMatrixWorld(true);

    // 1. Index all bones & skeleton transforms (skip modelRoot itself so locomotion transform is never reset!)
    this.modelRoot.traverse((obj) => {
      if (obj === this.modelRoot) return;
      if (obj.name && !this.bonesByName.has(obj.name)) {
        this.bonesByName.set(obj.name, obj);
        this.boneRestPoses.set(obj, {
          pos: obj.position.clone(),
          quat: obj.quaternion.clone(),
          scale: obj.scale.clone(),
        });
      }
      if (!this.headBone && (obj.name === 'Bip001_Head' || obj.name === '頭')) {
        this.headBone = obj;
      }
    });

    if (this.headBone) {
      this.headBone.updateWorldMatrix(true, false);
      this.headBone.getWorldQuaternion(this.headRestInvQuat).invert();
    }
    this._attachWeaponToRig();

    // 2. Collect meshes & build native HGRP materials
    const rawMeshes = [];
    this.modelRoot.traverse((obj) => {
      if (obj.isMesh) rawMeshes.push(obj);
    });

    const shadowCasters = [];
    let faceMeshForBasis = null;

    for (const mesh of rawMeshes) {
      const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const extras = origMat.userData || {};
      const shaderType = extras.shaderType || 'HGRP/CharacterNPR';
      const mname = (origMat.name || '').toLowerCase();

      if (mesh.geometry && mesh.geometry.attributes?.normal && mesh.geometry.attributes?.uv && mesh.geometry.index && !mesh.geometry.attributes?.tangent) {
        mesh.geometry.computeTangents();
      }

      let newMat;
      if (shaderType === 'HGRP/CharacterNPR_VFX') {
        const cm = origMat.userData?.floats?._ColorMask;
        if (cm === 0 || mname.endsWith('_depthonly')) {
          mesh.visible = false;
          continue;
        }
        newMat = buildWarfarinVfxMaterial(origMat, this.nativeTexCache, this.sharedUniforms, this.dummyTex, mesh.geometry);
        mesh.material = newMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 25 + (origMat.userData?.floats?._TransparentSortPriority ?? 0);
        mesh.frustumCulled = false;
        this.vfxMeshes.push(mesh);
        this.characterMeshes.push({ mesh, nprMaterial: newMat, isVfx: true, isDecal: false, role: mname });
        continue;
      }

      if (shaderType === 'HGRP/DecalShadow') {
        newMat = buildWarfarinDecalShadowMaterial(origMat, this.nativeTexCache, this.dummyTex);
        mesh.material = newMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 8;
        mesh.frustumCulled = false;
        this.shadowDecalMeshes.push(mesh);
        this.characterMeshes.push({ mesh, nprMaterial: newMat, isVfx: false, isDecal: true, role: mname });
        continue;
      }

      newMat = buildWarfarinCharacterMaterial(origMat, this.nativeTexCache, this.sharedUniforms, this.dummyTex, mesh.geometry);
      mesh.material = newMat;
      origMat?.dispose?.();
      mesh.frustumCulled = false;
      const isTransMat = Boolean(newMat.transparent);
      mesh.castShadow = !mname.includes('iris') && !isTransMat && !mname.includes('hairt');
      mesh.receiveShadow = true;
      if (mname.includes('iris')) mesh.renderOrder = 1;
      else if (mname.includes('hairt')) mesh.renderOrder = 12;
      else if (mname.includes('hair')) mesh.renderOrder = 4;
      else if (isTransMat) mesh.renderOrder = 15;
      else if (mname.includes('body') || mname.includes('face') || mname.includes('brow')) mesh.renderOrder = 0;
      else mesh.renderOrder = 2; // opaque cloth draws after eyes(1) & before hair(4) so visors clear eye bit 8

      if (mesh.castShadow) shadowCasters.push(mesh);
      if (!newMat.transparent && newMat.depthWrite !== false) {
        mesh.layers.enable(29);
      }
      if (mname.includes('face') && !mesh.name.toLowerCase().includes('brow') && !faceMeshForBasis) {
        faceMeshForBasis = mesh;
      }

      // Clay material counterpart
      const clayAlphaMap = newMat.uniforms?.uBaseMap?.value || null;
      const clayAlphaTest = newMat.uniforms?.uAlphaCutoff?.value || 0;
      const clayMat = new THREE.MeshStandardMaterial({
        name: `StudioClay_${origMat.name || mname}`,
        color: new THREE.Color(0xb4bac4),
        roughness: 0.78,
        metalness: 0.0,
        side: newMat.side,
        map: clayAlphaTest > 0 ? clayAlphaMap : null,
        alphaTest: clayAlphaTest,
      });
      if (clayAlphaTest > 0 && clayAlphaMap) {
        clayMat.customProgramCacheKey = () => 'studio-clay-alphacut';
        clayMat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>\ndiffuseColor.rgb = diffuse;`
          );
        };
      }
      this.clayMaterials.set(mesh, clayMat);
      this.characterMeshes.push({ mesh, nprMaterial: newMat, isVfx: false, isDecal: false, role: mname });

      // Inverted-hull outline mesh on body, face, hair, opaque cloth, and _OutlineTransparent hairt parts with _EnableOutline=1
      const floats = extras.floats || {};
      const isHairT = mname.includes('hairt');
      const enableOutline = (floats._EnableOutline ?? 0.0) > 0.5
        && !mname.includes('iris')
        && !mname.includes('brow')
        && (!isTransMat || (isHairT && (floats._OutlineTransparent ?? 0.0) > 0.5));
      if (enableOutline && Number(floats._OutlineWidth ?? 0.45) > 0.01) {
        if ((floats._OutlineAverageNormal ?? 1.0) > 0.5) {
          computeWeldedOutlineNormals(mesh.geometry);
        }
        const outlineMat = buildWarfarinOutlineMaterial(newMat, this.dummyTex, this.sharedUniforms, Boolean(mesh.geometry?.attributes?.outlineNormal));
        const outlineMesh = this._cloneLinkedMesh(mesh, outlineMat, `${mesh.name}_Outline`);
        outlineMesh.castShadow = false;
        outlineMesh.receiveShadow = false;
        outlineMesh.renderOrder = isHairT
          ? mesh.renderOrder + 1
          : newMat.userData?.family === 'hair'
            ? mesh.renderOrder + 1
            : (newMat.transparent ? mesh.renderOrder - 0.001 : mesh.renderOrder);
        this.outlineMeshes.push({ outlineMesh, sourceMesh: mesh });
      }

      // Eyes & brows-through-hair overlay pass (stencil-gated where hair drew bit 16 over iris=8 / brow(preZ=52)=12)
      const enableEyeThroughBrow = mname.includes('brow') && Math.round(floats._PreZStencilRefOption ?? 0) === 52;
      if (mname.includes('iris') || enableEyeThroughBrow) {
        const etMat = buildWarfarinEyeThroughHairMaterial(newMat);
        if (enableEyeThroughBrow) etMat.uniforms.uOpacity.value = 0.34;
        const etMesh = this._cloneLinkedMesh(mesh, etMat, `${mesh.name}_EyeThrough`);
        etMesh.castShadow = false;
        etMesh.receiveShadow = false;
        etMesh.renderOrder = 30;
        this.eyeThroughMeshes.push({ etMesh, sourceMesh: mesh });
      }
    }

    if (this.shadowRig && shadowCasters.length > 0) {
      this.shadowRig.setCasters(this.modelRoot, shadowCasters);
    }
    if (faceMeshForBasis && this.headBone) {
      this.faceBasisLocal = computeFaceLocalBasis(faceMeshForBasis, this.headBone);
    }
    this._updateHeadBasis();

    // 3. Initialize real-time MagicaBoneCloth physics solver
    if (physicsCfg) {
      this.clothSolver = new MagicaClothSolver(physicsCfg, this.bonesByName);
      this.clothSolver.enabled = this.options.clothPhysics;
      this.clothSolver.windStrength = this.options.windStrength;
    }

    // 4. Skeleton helper
    this.skeletonHelper = new THREE.SkeletonHelper(this.modelRoot);
    this.skeletonHelper.material.depthTest = false;
    this.skeletonHelper.material.transparent = true;
    this.skeletonHelper.material.opacity = 0.65;
    this.skeletonHelper.visible = this.options.skeleton;
    this.scene.add(this.skeletonHelper);
  }

  _cloneLinkedMesh(sourceMesh, material, name) {
    let clone;
    if (sourceMesh.isSkinnedMesh) {
      clone = new THREE.SkinnedMesh(sourceMesh.geometry, material);
      clone.bind(sourceMesh.skeleton, sourceMesh.bindMatrix);
    } else {
      clone = new THREE.Mesh(sourceMesh.geometry, material);
    }
    clone.name = name;
    clone.position.copy(sourceMesh.position);
    clone.quaternion.copy(sourceMesh.quaternion);
    clone.scale.copy(sourceMesh.scale);
    clone.frustumCulled = false;
    if (sourceMesh.parent) sourceMesh.parent.add(clone);
    else this.modelRoot.add(clone);
    return clone;
  }

  _applyModelVolume(volume) {
    const v = volume || {};
    const isJsspsi = this.modelConfig?.id === 'chr_0036_jsspsi';
    this.lightAzimuthBias = Number.isFinite(Number(v.yaw)) ? Number(v.yaw) : -20.0;
    const rawPitch = Number.isFinite(Number(v.pitch)) ? Number(v.pitch) : 32.0;
    // Preserve verified 32° elevation for chr_0036_jsspsi while honoring per-operator volume pitch
    this.options.lightElevation = isJsspsi ? 32.0 : rawPitch;
    // Balance global shadow bias (-0.04 + rangeBias) + -0.02 bare body offset (= -0.16 on jsspsi/pelica) for luminous warm limbs
    const rawBias = Number.isFinite(Number(v.rangeBias)) ? Number(v.rangeBias) : -0.10;
    this.sharedUniforms.uLightShadowBias.value = THREE.MathUtils.clamp(-0.04 + rawBias, -0.35, 0.12);
    const multRatio = Number.isFinite(Number(v.mult)) && v.mult > 0 ? Number(v.mult) / 1.1 : 1.0;
    const kc = THREE.MathUtils.clamp(0.98 * multRatio, 0.65, 1.35);
    this.sharedUniforms.uKeyLightColor.value.setRGB(kc, kc, kc);

    const envMult = Number.isFinite(Number(v.envMult)) ? Number(v.envMult) : 0.5;
    this.sharedUniforms.uEnvGainScale.value = isJsspsi
      ? 1.0
      : THREE.MathUtils.clamp(1.0 + (envMult / 0.5 - 1.0) * 0.6, 0.85, 1.2);

    // Apply per-operator warm skinColor (#FFE4E3 etc.) smoothly to skin light color (uSpecLightColor) for all operators
    const sc = v.skinColor;
    if (sc && Number.isFinite(sc.r)) {
      const scExplicit = v.skinColorOverride !== undefined
        ? Number(v.skinColorOverride) > 0
        : Math.min(sc.r ?? 1, sc.g ?? 1, sc.b ?? 1) < 0.995;
      const tintStrength = scExplicit ? 0.36 : 0.24;
      const sr = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(sc.r ?? 1.0, 0.84, 1.06), tintStrength) * kc;
      const sg = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(sc.g ?? 1.0, 0.84, 1.06), tintStrength) * kc;
      const sb = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(sc.b ?? 1.0, 0.84, 1.06), tintStrength) * kc;
      this.sharedUniforms.uSpecLightColor.value.setRGB(sr, sg, sb);
    } else if (isJsspsi) {
      this.sharedUniforms.uSpecLightColor.value.setRGB(kc, kc * 0.961, kc * 0.960);
    } else {
      this.sharedUniforms.uSpecLightColor.value.setRGB(kc, kc, kc);
    }

    if (isJsspsi) {
      this.sharedUniforms.uCoolShadowTint.value.setRGB(0.878, 0.930, 1.122);
      this.sharedUniforms.uSkinShadowTint.value.setRGB(1.187, 0.927, 0.813);
      return;
    }

    // Apply per-operator shadowTint / skinShadowTint when explicitly overridden; unoverridden [1,1,1] keeps Warfarin base
    const st = v.shadowTint;
    const stExplicit = v.shadowTintOverride !== undefined
      ? Number(v.shadowTintOverride) > 0
      : Boolean(st && Math.min(st.r ?? 1, st.g ?? 1, st.b ?? 1) < 0.99);
    if (st && stExplicit) {
      const cr = 0.878 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((st.r ?? 0.7377) / 0.7377, 0.65, 1.25), 0.65);
      const cg = 0.930 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((st.g ?? 0.7783) / 0.7783, 0.65, 1.25), 0.65);
      const cb = 1.122 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((st.b ?? 1.0) / 1.0, 0.8, 1.2), 0.65);
      this.sharedUniforms.uCoolShadowTint.value.setRGB(cr, cg, cb);
    } else {
      this.sharedUniforms.uCoolShadowTint.value.setRGB(0.878, 0.930, 1.122);
    }

    const sst = v.skinShadowTint;
    const sstExplicit = v.skinShadowTintOverride !== undefined
      ? Number(v.skinShadowTintOverride) > 0
      : Boolean(sst && Math.min(sst.r ?? 1, sst.g ?? 1, sst.b ?? 1) < 0.99);
    if (sst && sstExplicit) {
      const skr = 1.187 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((sst.r ?? 1.0) / 1.0, 0.8, 1.2), 0.55);
      const skg = 0.927 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((sst.g ?? 0.5868) / 0.5868, 0.6, 1.35), 0.55);
      const skb = 0.813 * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((sst.b ?? 0.5868) / 0.5868, 0.6, 1.35), 0.55);
      this.sharedUniforms.uSkinShadowTint.value.setRGB(skr, skg, skb);
    } else {
      this.sharedUniforms.uSkinShadowTint.value.setRGB(1.187, 0.927, 0.813);
    }
  }

  _clearCharacterModel() {
    this.shadowRig?.clear();
    this.clearWeaponModels?.();
    if (this.weaponFloatPivot?.parent) this.weaponFloatPivot.parent.remove(this.weaponFloatPivot);
    if (this.weaponOrbitPivot?.parent) this.weaponOrbitPivot.parent.remove(this.weaponOrbitPivot);
    this.packedMotion = null;
    this.packedExpression = null;
    this.currentTime = 0;
    this.duration = 0;
    this.clothSolver = null;
    if (this.mapWalk) {
      this.resetMapWalkCombat?.();
      this.mapWalk.walkMotion = null;
      this.mapWalk.runMotion = null;
      this.mapWalk.sprintMotion = null;
      this.mapWalk.idleMotion = null;
      this.mapWalk.skillClips = {};
      this.mapWalk.snapSlots = [];
      this.mapWalk.moving = false;
      this.mapWalk.waypoints = [];
      this.mapWalk.blend = 0;
      this.mapWalk.gaitBlend = 0;
      this.mapWalk.gaitPhase = 0;
      this.mapWalk.currentSpeed = 0;
      this.mapWalk.stamina = 100;
      this.mapWalk.exhausted = false;
      this.mapWalk.sprinting = false;
      this.mapWalk.sprintLatch = false;
      this.mapWalk.yaw = 0;
      this.mapWalk.targetPos.set(0, 0, 0);
    }
    if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
    if (this.walkPathLine) this.walkPathLine.visible = false;

    if (this.skeletonHelper) {
      this.scene.remove(this.skeletonHelper);
      this.skeletonHelper.geometry?.dispose();
      this.skeletonHelper.material?.dispose();
      this.skeletonHelper = null;
    }

    if (this.modelRoot) {
      this.scene.remove(this.modelRoot);
      const geos = new Set();
      const mats = new Set();
      this.modelRoot.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) mats.add(m);
        }
        if (o.skeleton) o.skeleton.dispose();
      });
      for (const m of this.clayMaterials.values()) mats.add(m);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      this.modelRoot = null;
    }

    this.characterMeshes = [];
    this.outlineMeshes = [];
    this.eyeThroughMeshes = [];
    this.shadowDecalMeshes = [];
    this.vfxMeshes = [];
    this.clayMaterials.clear();

    for (const t of this.allTextures) t.dispose();
    this.allTextures.clear();
    this.nativeTexCache.clear();
    this.loadedMapNames = [];

    this.bonesByName.clear();
    this.boneRestPoses.clear();
    this.headBone = null;
    this.faceBasisLocal = null;
  }

  async switchModel(modelConfig) {
    if (!modelConfig) return null;
    const seq = ++this._switchSeq;
    this._emitProgress(10, `正在切换至 ${modelConfig.nameZh || modelConfig.id}...`);
    this._clearCharacterModel();
    this.modelConfig = { ...modelConfig };
    this._applyModelVolume(this.modelConfig.volume);

    const [_, physicsCfg, gltf] = await Promise.all([
      this._loadNativeTextures(seq),
      this._loadPhysicsConfig(),
      this._loadCharacterModel(),
    ]);
    if (this.disposed || seq !== this._switchSeq) {
      return null;
    }

    this._emitProgress(85, '构建着色器、轮廓线与衣发物理...');
    this._installCharacterModel(gltf, physicsCfg);
    this._computeWorldBounds();
    this._updateFloorPlacement();
    this._syncAllOptionsToScene();
    this.setCameraPreset(this.mapWalk.enabled ? 'moba' : 'overview', { instant: true });
    this._updateLighting();
    this._emitProgress(100, '准备就绪');

    const modelInfo = this.getModelInfo();
    this.callbacks?.onModelLoaded?.(modelInfo);
    return modelInfo;
  }

  _computeWorldBounds() {
    if (!this.modelRoot) return;
    this.modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmp = new THREE.Vector3();
    for (const entry of this.characterMeshes) {
      if (entry.isVfx || entry.isDecal) continue;
      const mesh = entry.mesh;
      if (mesh.isSkinnedMesh && mesh.skeleton) {
        mesh.skeleton.update();
        if (typeof mesh.computeBoundingBox === 'function') {
          mesh.computeBoundingBox();
          if (mesh.boundingBox && !mesh.boundingBox.isEmpty()) {
            const b = mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
            box.union(b);
            continue;
          }
        }
        const posAttr = mesh.geometry?.attributes?.position;
        if (posAttr && typeof mesh.getVertexPosition === 'function') {
          for (let i = 0; i < posAttr.count; i += 4) {
            mesh.getVertexPosition(i, tmp);
            tmp.applyMatrix4(mesh.matrixWorld);
            box.expandByPoint(tmp);
          }
          continue;
        }
      }
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        const b = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
        box.union(b);
      }
    }
    if (!box.isEmpty()) {
      const px = this.modelRoot.position.x || 0;
      const pz = this.modelRoot.position.z || 0;
      box.min.x -= px;
      box.max.x -= px;
      box.min.z -= pz;
      box.max.z -= pz;
      this.bounds.box.copy(box);
      box.getCenter(this.bounds.center);
      box.getSize(this.bounds.size);
      this.bounds.minY = box.min.y;
      this.bounds.maxY = box.max.y;
      this.bounds.height = Math.max(this.bounds.size.y, 0.5);
    }
  }

  _updateFloorPlacement() {
    const y = this.bounds.minY - 0.002;
    const px = this.modelRoot?.position.x || 0;
    const pz = this.modelRoot?.position.z || 0;
    if (this.floorMesh) {
      if (this.mapWalk?.enabled) {
        this.floorMesh.position.set(0, y - 0.29, 0);
        if (this.floorMat?.uniforms?.uFloorCenter) {
          this.floorMat.uniforms.uFloorCenter.value.set(0, 0);
        }
      } else {
        this.floorMesh.position.set(px, y, pz);
        if (this.floorMat?.uniforms?.uFloorCenter) {
          this.floorMat.uniforms.uFloorCenter.value.set(px, pz);
        }
      }
    }
    if (this.mapArenaGroup) {
      this.mapArenaGroup.position.set(0, y + 0.002, 0);
    }
    if (this.shadowCatcher) {
      this.shadowCatcher.position.set(px + this.bounds.center.x, y + 0.032, pz + this.bounds.center.z);
      if (this.shadowCatcher.material?.uniforms?.uCentre) {
        this.shadowCatcher.material.uniforms.uCentre.value.set(px + this.bounds.center.x, y + 0.032, pz + this.bounds.center.z);
      }
    }
  }

  _updateHeadBasis() {
    if (this.headBone) {
      this.headBone.updateWorldMatrix(true, false);
      this.headPosWorld.setFromMatrixPosition(this.headBone.matrixWorld);
      const qCurr = this._tmpQuatA;
      this.headBone.getWorldQuaternion(qCurr);
      const rotMat = new THREE.Matrix4().extractRotation(this.headBone.matrixWorld);
      this.sharedUniforms.uHeadBasis.value.setFromMatrix4(rotMat);
      if (this.faceBasisLocal) {
        this.headForwardWorld.copy(this.faceBasisLocal.localForward).applyMatrix4(rotMat).normalize();
        this.headRightWorld.copy(this.faceBasisLocal.localRight).applyMatrix4(rotMat).normalize();
        this.headUpWorld.crossVectors(this.headForwardWorld, this.headRightWorld).normalize();
      } else {
        if (this.headRestInvQuat) qCurr.multiply(this.headRestInvQuat);
        this.headRightWorld.set(1, 0, 0).applyQuaternion(qCurr).normalize();
        this.headUpWorld.set(0, 1, 0).applyQuaternion(qCurr).normalize();
        this.headForwardWorld.set(0, 0, 1).applyQuaternion(qCurr).normalize();
      }
    }
    this.sharedUniforms.uHeadForward.value.copy(this.headForwardWorld);
    this.sharedUniforms.uHeadRight.value.copy(this.headRightWorld);
    this.sharedUniforms.uHeadUp.value.copy(this.headUpWorld);
    this.sharedUniforms.uHeadPos.value.copy(this.headPosWorld);
  }

  // -------------------------------------------------------------------------
  // Camera Presets, Ortho Sync & Transitions
  // -------------------------------------------------------------------------

  _computePresetPose(presetId) {
    const h = this.bounds.height;
    const minY = this.bounds.minY;
    const px = this.modelRoot?.position.x || 0;
    const pz = this.modelRoot?.position.z || 0;
    const isFixedMap = presetId === 'moba' && this.mapWalk.enabled && !this.mapWalk.followCamera;
    const cx = isFixedMap ? 0 : (presetId === 'moba' ? px : (px + this.bounds.center.x));
    const cz = isFixedMap ? 0 : (presetId === 'moba' ? pz : (pz + this.bounds.center.z));

    const presetMeta = CAMERA_PRESETS.find((p) => p.id === presetId) || CAMERA_PRESETS[0];
    const fov = presetMeta.fov;
    const fovRad = THREE.MathUtils.degToRad(fov);

    let targetY = minY + h * 0.62;
    let visibleHeight = h * 0.78;
    let azimuthDeg = 8;
    let elevationDeg = 3.5;

    switch (presetId) {
      case 'fullbody':
        targetY = minY + h * 0.43;
        visibleHeight = h * 1.38;
        azimuthDeg = 8;
        elevationDeg = 5;
        break;
      case 'portrait':
        targetY = minY + h * 0.83;
        visibleHeight = h * 0.36;
        azimuthDeg = 6;
        elevationDeg = 2;
        break;
      case 'equip':
        targetY = minY + h * 0.56;
        visibleHeight = h * 1.05;
        azimuthDeg = -142;
        elevationDeg = 8;
        break;
      case 'skill':
        targetY = minY + h * 0.48;
        visibleHeight = h * 1.42;
        azimuthDeg = 34;
        elevationDeg = 22;
        break;
      case 'weapon':
        targetY = minY + h * 0.50;
        visibleHeight = h * 1.28;
        azimuthDeg = -28;
        elevationDeg = -4;
        break;
      case 'moba':
        targetY = minY + h * 0.48;
        visibleHeight = h * 5.0;
        azimuthDeg = 18;
        elevationDeg = 35;
        break;
      case 'overview':
      default:
        targetY = minY + h * 0.43;
        visibleHeight = h * 1.44;
        azimuthDeg = 4;
        elevationDeg = 3.5;
        break;
    }

    const dist = (visibleHeight * 0.5) / Math.tan(fovRad * 0.5);
    const az = THREE.MathUtils.degToRad(azimuthDeg);
    const el = THREE.MathUtils.degToRad(elevationDeg);
    const dx = Math.cos(el) * Math.sin(az) * dist;
    const dy = Math.sin(el) * dist;
    const dz = Math.cos(el) * Math.cos(az) * dist;

    return {
      target: new THREE.Vector3(cx, targetY, cz),
      position: new THREE.Vector3(cx + dx, targetY + dy, cz + dz),
      fov,
    };
  }

  _syncOrthoToPerspective() {
    if (!this.perspCamera || !this.orthoCamera || !this.controls) return;
    const dist = Math.max(this.perspCamera.position.distanceTo(this.controls.target), 0.1);
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov) * 0.5);
    const aspect = this.perspCamera.aspect || 1;
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.position.copy(this.perspCamera.position);
    this.orthoCamera.quaternion.copy(this.perspCamera.quaternion);
    this.orthoCamera.updateProjectionMatrix();
  }

  _setOrthographic(enabled) {
    this.options.orthographic = Boolean(enabled);
    if (!this.perspCamera || !this.orthoCamera || !this.controls) return;
    if (this.options.orthographic) {
      this._syncOrthoToPerspective();
      this.camera = this.orthoCamera;
    } else {
      this.perspCamera.position.copy(this.orthoCamera.position);
      this.perspCamera.quaternion.copy(this.orthoCamera.quaternion);
      this.camera = this.perspCamera;
    }
    this.controls.object = this.camera;
    this.controls.update();
  }

  _startCameraTween(toPos, toTarget, toFov, durationMs = 420) {
    this.camTween = {
      startMs: performance.now(),
      durationMs,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      fromFov: this.options.fov,
      toFov,
    };
  }

  setCameraPreset(presetId, { instant = false } = {}) {
    const pose = this._computePresetPose(presetId);
    this.options.cameraPreset = presetId;
    if (instant) {
      this.camTween = null;
      this.options.fov = pose.fov;
      this.perspCamera.fov = pose.fov;
      this.perspCamera.updateProjectionMatrix();
      this.perspCamera.position.copy(pose.position);
      this.orthoCamera.position.copy(pose.position);
      this.controls.target.copy(pose.target);
      this._syncOrthoToPerspective();
      this.controls.update();
    } else {
      this._startCameraTween(pose.position, pose.target, pose.fov);
    }
    this.callbacks?.onOptionsChange?.(this.getOptions());
    this.callbacks?.onCameraChange?.({ fov: pose.fov, orthographic: this.options.orthographic });
  }

  resetView() {
    this.setCameraPreset(this.options.cameraPreset || 'overview', { instant: false });
  }

  snapView(axis) {
    if (!this.controls || !this.camera) return;
    const target = this.controls.target.clone();
    const dist = Math.max(this.camera.position.distanceTo(target), 0.6);
    const dir = new THREE.Vector3(0, 0, 1);
    switch (axis) {
      case 'front': dir.set(0, 0.04, 1); break;
      case 'back': dir.set(0, 0.04, -1); break;
      case 'right': dir.set(1, 0.04, 0); break;
      case 'left': dir.set(-1, 0.04, 0); break;
      case 'top': dir.set(0, 1, 0.02); break;
      case 'bottom': dir.set(0, -1, 0.02); break;
      default: dir.set(0, 0.04, 1); break;
    }
    dir.normalize();
    this._startCameraTween(target.clone().addScaledVector(dir, dist), target, this.options.fov, 340);
  }

  // -------------------------------------------------------------------------
  // Lighting, Options & Render Mode
  // -------------------------------------------------------------------------

  _updateLighting() {
    if (!this.keyLight || !this.camera || !this.controls) return;
    // Exact Warfarin Yr() menuLight formula: +10 deg default azimuth, min 32 deg elevation
    const fwd = this._tmpVecA;
    if (this.options.stationaryLight) {
      fwd.set(0, -0.35, -1).normalize();
    } else {
      this.camera.getWorldDirection(fwd);
    }
    const baseAzDeg = THREE.MathUtils.radToDeg(Math.atan2(-fwd.x, fwd.z));
    const camElDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(-fwd.y, -1, 1)));
    const azBias = this.lightAzimuthBias ?? -20.0;
    const totalAz = THREE.MathUtils.degToRad(baseAzDeg + azBias + Number(this.options.lightAngle || 0));
    const totalEl = THREE.MathUtils.degToRad(Math.max(Number(this.options.lightElevation ?? 32), camElDeg));

    this.sharedUniforms.uKeyLightDir.value.set(
      Math.sin(totalAz) * Math.cos(totalEl),
      Math.sin(totalEl),
      -Math.cos(totalAz) * Math.cos(totalEl),
    ).normalize();

    const px = this.modelRoot?.position.x || 0;
    const pz = this.modelRoot?.position.z || 0;
    const fixedArenaLight = Boolean(this.mapWalk?.enabled);
    const targetCenter = this._tmpVecB.set(
      fixedArenaLight ? 0 : (px + this.bounds.center.x),
      this.bounds.minY + this.bounds.height * (fixedArenaLight ? 0.65 : 0.5),
      fixedArenaLight ? 0 : (pz + this.bounds.center.z)
    );
    this.keyLight.target.position.copy(targetCenter);
    this.keyLight.position.copy(targetCenter).addScaledVector(
      this.sharedUniforms.uKeyLightDir.value,
      fixedArenaLight ? 14.0 : 5.5
    );
    this.keyLight.target.updateMatrixWorld();

    const exp = Math.pow(Math.max(this.options.brightness * 0.5, 0.05), 0.72);
    const isClay = this.options.renderMode === 'clay';
    this.keyLight.intensity = (isClay ? 1.35 : 2.15) * exp;
    this.hemiLight.intensity = (isClay ? 0.45 : 0.72) * exp;
    this.ambientLight.intensity = (isClay ? 0.18 : 0.30) * exp;
  }

  getOptions() {
    return {
      ...this.options,
      background: this.options.backdrop,
      backgroundColor: this.options.customBgColor,
    };
  }

  setOption(rawKey, value) {
    let key = rawKey;
    if (key === 'bgPreset' || key === 'background') key = 'backdrop';
    else if (key === 'customBackground' || key === 'backgroundColor') key = 'customBgColor';
    else if (key === 'normalMaps') key = 'surfaceDetail';
    else if (key === 'bloom') key = 'glow';
    else if (key === 'antialiasing') key = 'aaMode';
    else if (key === 'grid') key = 'backgroundGrid';
    else if (key === 'props') key = 'visualEffects';
    else if (key === 'wireframe') {
      key = 'renderMode';
      value = value ? 'wireframe' : 'shaded';
    }

    if (key === 'backdrop' && typeof value === 'string') {
      const mapBg = { 'menu-light': 'light-menu', 'menu-dark': 'dark-menu' };
      value = mapBg[value] || value;
    }

    if (!(key in this.options)) return;
    this.options[key] = value;

    if (key === 'fov') {
      const fov = THREE.MathUtils.clamp(Number(value) || 20, 8, 90);
      this.options.fov = fov;
      if (this.perspCamera) {
        this.perspCamera.fov = fov;
        this.perspCamera.updateProjectionMatrix();
        this._syncOrthoToPerspective();
      }
      this.callbacks?.onCameraChange?.({ fov, orthographic: this.options.orthographic });
    } else if (key === 'orthographic') {
      this._setOrthographic(Boolean(value));
      this.callbacks?.onCameraChange?.({ fov: this.options.fov, orthographic: this.options.orthographic });
    } else if (key === 'lockCamera') {
      if (this.controls) this.controls.enabled = !Boolean(value);
    } else if (key === 'autoRotate') {
      if (this.controls) this.controls.autoRotate = Boolean(value);
    } else if (key === 'showOrbitPoint') {
      if (this.orbitPivotGroup) this.orbitPivotGroup.visible = Boolean(value);
    } else if (key === 'skeleton') {
      if (this.skeletonHelper) this.skeletonHelper.visible = Boolean(value);
    } else if (key === 'backdrop' || key === 'customBgColor' || key === 'backgroundGrid') {
      this._applyBackdrop();
    } else if (key === 'aaMode') {
      this._rebuildSceneRT();
    } else if (key === 'anisotropy') {
      this._applyAnisotropy();
    } else if (key === 'renderMode') {
      this._applyRenderMode();
    } else if (key === 'clothPhysics') {
      if (this.clothSolver) {
        this.clothSolver.enabled = Boolean(value);
        if (this.clothSolver.enabled) this.clothSolver.reset(this.modelRoot);
      }
    } else if (key === 'windStrength') {
      if (this.clothSolver) this.clothSolver.windStrength = Number(value) || 0;
    }

    this._syncAllOptionsToScene();
    this.callbacks?.onOptionsChange?.(this.getOptions());
  }

  resetSettings() {
    const prevPreset = this.options.cameraPreset;
    Object.assign(this.options, DEFAULT_OPTIONS);
    this.options.cameraPreset = prevPreset;
    this._applyModelVolume(this.modelConfig?.volume);

    this._setOrthographic(false);
    this.perspCamera.fov = this.options.fov;
    this.perspCamera.updateProjectionMatrix();
    if (this.controls) {
      this.controls.enabled = !this.options.lockCamera;
      this.controls.autoRotate = Boolean(this.options.autoRotate);
    }
    if (this.skeletonHelper) this.skeletonHelper.visible = false;
    if (this.orbitPivotGroup) this.orbitPivotGroup.visible = false;
    if (this.clothSolver) {
      this.clothSolver.enabled = this.options.clothPhysics;
      this.clothSolver.windStrength = this.options.windStrength;
    }

    this._rebuildSceneRT();
    this._applyAnisotropy();
    this._applyBackdrop();
    this._applyRenderMode();
    this._syncAllOptionsToScene();
    this.callbacks?.onOptionsChange?.(this.getOptions());
  }

  _syncAllOptionsToScene() {
    const o = this.options;
    const u = this.sharedUniforms;

    u.uBrightness.value = o.brightness;
    u.uShading.value = o.shading ? 1.0 : 0.0;
    u.uRimEnabled.value = o.rimLights ? 1.0 : 0.0;
    u.uHairShine.value = o.hairShine ? 1.0 : 0.0;
    u.uClothIridescence.value = o.clothIridescence ? 1.0 : 0.0;
    u.uVividHighlights.value = o.vividHighlights ? 1.0 : 0.0;
    u.uGlowEnabled.value = o.glow ? 1.0 : 0.0;
    u.uUseNormalMap.value = o.surfaceDetail ? 1.0 : 0.0;
    u.uShadowsEnabled.value = o.shadows ? 1.0 : 0.0;
    const liftVal = o.skinLift > 1.0 ? o.skinLift / 100 : o.skinLift;
    u.uSkinLift.value = THREE.MathUtils.clamp(liftVal, 0, 1);
    u.uLitOutlines.value = o.litOutlines ? 1.0 : 0.0;

    const isShaded = o.renderMode === 'shaded';
    for (const item of this.outlineMeshes) {
      item.outlineMesh.visible = Boolean(o.outlines && isShaded);
    }
    for (const item of this.eyeThroughMeshes) {
      item.etMesh.visible = Boolean(o.eyesThroughHair && isShaded);
    }
    for (const m of this.shadowDecalMeshes) {
      m.visible = Boolean(o.hairEyeShadows && isShaded);
    }
    for (const m of this.vfxMeshes) {
      m.visible = Boolean(o.visualEffects && isShaded);
    }
    if (this.shadowCatcher) {
      this.shadowCatcher.visible = Boolean(o.floorShadows);
    }
    if (this.keyLight) {
      this.keyLight.castShadow = Boolean(this.mapWalk?.enabled && (o.shadows || o.floorShadows));
    }
  }

  _applyBackdrop() {
    if (!this.skyMat || !this.floorMat || !this.shadowCatcher) return;
    const key = this.options.backdrop in BACKDROP_CONFIGS ? this.options.backdrop : 'light-menu';
    const cfg = BACKDROP_CONFIGS[key];

    if (key === 'custom') {
      const customCol = new THREE.Color(this.options.customBgColor || '#242936');
      this.skyMat.uniforms.uTopColor.value.copy(customCol).multiplyScalar(0.92);
      this.skyMat.uniforms.uMidColor.value.copy(customCol);
      this.skyMat.uniforms.uHorizonColor.value.copy(customCol).offsetHSL(0, 0, 0.03);
      this.skyMat.uniforms.uVignette.value = 0.04;
      this.floorMat.uniforms.uFloorColor.value.copy(customCol);
      this.floorMat.uniforms.uShowFloorFill.value = 0.0;
      this.floorMat.uniforms.uShowContours.value = 0.0;
      this.floorMat.uniforms.uContourAlpha.value = 0.0;
    } else {
      this.skyMat.uniforms.uTopColor.value.set(cfg.topColor);
      this.skyMat.uniforms.uMidColor.value.set(cfg.midColor);
      this.skyMat.uniforms.uHorizonColor.value.set(cfg.horizonColor);
      this.skyMat.uniforms.uVignette.value = cfg.vignette;
      this.floorMat.uniforms.uFloorColor.value.set(cfg.floorColor);
      this.floorMat.uniforms.uHorizonColor.value.set(cfg.horizonColor);
      this.floorMat.uniforms.uContourColor.value.set(cfg.contourColor);
      this.floorMat.uniforms.uContourAlpha.value = cfg.contourAlpha;
      this.floorMat.uniforms.uShowContours.value = cfg.showContours ? 1.0 : 0.0;
      this.floorMat.uniforms.uShowFloorFill.value = cfg.showFloor ? 1.0 : 0.0;
    }

    this.floorMat.uniforms.uGridColor.value.set(cfg.gridColor);
    this.floorMat.uniforms.uGridAlpha.value = cfg.gridAlpha;
    this.floorMat.uniforms.uShowGrid.value = (this.options.backgroundGrid || cfg.forceGrid) ? 1.0 : 0.0;
    if (this.shadowCatcher.material?.uniforms?.uFloorShadowColor) {
      this.shadowCatcher.material.uniforms.uFloorShadowColor.value.w = Math.min((cfg.shadowOpacity ?? 0.25) * 3.8, 1.0);
    } else {
      this.shadowCatcher.material.opacity = cfg.shadowOpacity;
    }
  }

  _applyAnisotropy() {
    if (!this.renderer) return;
    const maxCap = this.renderer.capabilities.getMaxAnisotropy() || 1;
    const val = Math.min(Math.max(1, Number(this.options.anisotropy) || 8), maxCap);
    for (const tex of this.allTextures) {
      if (!tex.generateMipmaps) continue;
      tex.anisotropy = val;
      tex.needsUpdate = true;
    }
  }

  _applyRenderMode() {
    const mode = this.options.renderMode;
    for (const entry of this.characterMeshes) {
      if (entry.isDecal || entry.isVfx) continue;
      if (mode === 'clay') {
        const clayMat = this.clayMaterials.get(entry.mesh);
        if (clayMat) {
          clayMat.wireframe = false;
          entry.mesh.material = clayMat;
        }
      } else {
        entry.mesh.material = entry.nprMaterial;
        entry.nprMaterial.wireframe = mode === 'wireframe';
      }
    }
    this._syncAllOptionsToScene();
  }

  // -------------------------------------------------------------------------
  // Native Motion & Facial Expression Playback
  // -------------------------------------------------------------------------

  _restoreAllBonesToRest() {
    for (const [bone, rest] of this.boneRestPoses.entries()) {
      if (bone === this.modelRoot) continue;
      bone.position.copy(rest.pos);
      bone.quaternion.copy(rest.quat);
      bone.scale.copy(rest.scale);
    }
  }

  _parsePackedTracks(meta, arrayBuffer) {
    if (!meta || !arrayBuffer) return null;
    const f32Offset = (bOff, len) => new Float32Array(arrayBuffer, bOff, len);
    const times = f32Offset(meta.times.offset, meta.times.length);
    const bindings = [];
    for (const t of meta.tracks || []) {
      const bone = this.bonesByName.get(t.node);
      if (!bone) continue;
      bindings.push({
        bone,
        prop: t.prop,
        values: f32Offset(t.offset, t.length),
      });
    }
    return {
      id: meta.id,
      times,
      frames: times.length,
      duration: Number(meta.duration || (times.length ? times[times.length - 1] : 0)),
      fps: Number(meta.fps || 60),
      bindings,
    };
  }

  async loadMotion(meta, arrayBuffer) {
    this._restoreAllBonesToRest();
    this.packedMotion = this._parsePackedTracks(meta, arrayBuffer);
    this.duration = this.packedMotion ? Math.max(this.packedMotion.duration, 0.001) : 1.0;
    this.motionFps = this.packedMotion?.fps || 60;
    this.currentTime = 0;
    if (this.mapWalk.enabled) {
      this.mapWalk.idleMotion = this.packedMotion;
      this.mapWalk.idleTime = 0;
      this.mapWalk.snapSlots = this._buildCrossfadeSlots(this.mapWalk.idleMotion, this.mapWalk.walkMotion);
    }

    this._evaluatePoseAtTime(0);
    if (this.clothSolver) this.clothSolver.reset(this.modelRoot);
    this._computeWorldBounds();
    this._updateFloorPlacement();
    this.callbacks?.onTimeUpdate?.(0, this.duration, 0, this.packedMotion?.frames || 0);
  }

  async loadExpression(meta, arrayBuffer) {
    // Clear previous expression back to body motion first
    this.packedExpression = meta && arrayBuffer ? this._parsePackedTracks(meta, arrayBuffer) : null;
    this._evaluatePoseAtTime(this.currentTime);
  }

  clearExpression() {
    this.packedExpression = null;
    this._evaluatePoseAtTime(this.currentTime);
  }

  _evaluatePacked(pm, timeSec) {
    if (!pm || pm.frames === 0) return;
    const { times, frames, bindings } = pm;
    let i0 = 0;
    let i1 = 0;
    let alpha = 0;

    if (frames > 1) {
      if (timeSec <= times[0]) {
        i0 = i1 = 0;
      } else if (timeSec >= times[frames - 1]) {
        i0 = i1 = frames - 1;
      } else {
        let lo = 0;
        let hi = frames - 1;
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1;
          if (times[mid] <= timeSec) lo = mid;
          else hi = mid;
        }
        i0 = lo;
        i1 = hi;
        const dt = times[i1] - times[i0];
        alpha = dt > 1e-6 ? (timeSec - times[i0]) / dt : 0;
      }
    }

    const qA = this._tmpQuatA;
    const qB = this._tmpQuatB;

    for (let k = 0; k < bindings.length; k++) {
      const { bone, prop, values } = bindings[k];
      if (prop === 'quaternion') {
        const o0 = i0 * 4;
        if (i0 === i1 || alpha <= 0) {
          bone.quaternion.set(values[o0], values[o0 + 1], values[o0 + 2], values[o0 + 3]);
        } else {
          const o1 = i1 * 4;
          qA.set(values[o0], values[o0 + 1], values[o0 + 2], values[o0 + 3]);
          qB.set(values[o1], values[o1 + 1], values[o1 + 2], values[o1 + 3]);
          bone.quaternion.slerpQuaternions(qA, qB, alpha);
        }
      } else if (prop === 'position') {
        const o0 = i0 * 3;
        if (i0 === i1 || alpha <= 0) {
          bone.position.set(values[o0], values[o0 + 1], values[o0 + 2]);
        } else {
          const o1 = i1 * 3;
          bone.position.set(
            values[o0] + (values[o1] - values[o0]) * alpha,
            values[o0 + 1] + (values[o1 + 1] - values[o0 + 1]) * alpha,
            values[o0 + 2] + (values[o1 + 2] - values[o0 + 2]) * alpha
          );
        }
      } else if (prop === 'scale') {
        const o0 = i0 * 3;
        if (i0 === i1 || alpha <= 0) {
          bone.scale.set(values[o0], values[o0 + 1], values[o0 + 2]);
        } else {
          const o1 = i1 * 3;
          bone.scale.set(
            values[o0] + (values[o1] - values[o0]) * alpha,
            values[o0 + 1] + (values[o1 + 1] - values[o0 + 1]) * alpha,
            values[o0 + 2] + (values[o1 + 2] - values[o0 + 2]) * alpha
          );
        }
      }
    }
  }

  _measureClipStrideProfile(pm, { isRun = false } = {}) {
    const fallbackV = isRun ? 4.05 : 1.25;
    if (!pm || pm.frames < 2 || !this.modelRoot) {
      const n = Math.max(pm?.frames || 2, 2);
      const vels = new Float32Array(n).fill(fallbackV);
      const dur = Math.max(pm?.duration || 1.0, 0.01);
      return { vels, avgVel: fallbackV, totalDisp: fallbackV * dur };
    }
    const lFoot = this.bonesByName.get('Bip001_L_Foot');
    const rFoot = this.bonesByName.get('Bip001_R_Foot');
    const lToe = this.bonesByName.get('Bip001_L_Toe0') || lFoot;
    const rToe = this.bonesByName.get('Bip001_R_Toe0') || rFoot;
    if (!lFoot || !rFoot) {
      const vels = new Float32Array(pm.frames).fill(fallbackV);
      return { vels, avgVel: fallbackV, totalDisp: fallbackV * pm.duration };
    }

    const savedPos = this.modelRoot.position.clone();
    const savedYaw = this.modelRoot.rotation.y;
    this.modelRoot.position.set(0, 0, 0);
    this.modelRoot.rotation.y = 0;

    const n = pm.frames;
    const lZ = new Float32Array(n);
    const lY = new Float32Array(n);
    const rZ = new Float32Array(n);
    const rY = new Float32Array(n);
    const vFoot = new THREE.Vector3();
    const vToe = new THREE.Vector3();

    let groundY = Infinity;
    for (let i = 0; i < n; i++) {
      this._restoreAllBonesToRest();
      this._evaluatePacked(pm, pm.times[i]);
      this.modelRoot.updateMatrixWorld(true);
      lFoot.getWorldPosition(vFoot);
      lToe.getWorldPosition(vToe);
      lZ[i] = vFoot.z;
      lY[i] = Math.min(vFoot.y, vToe.y);
      rFoot.getWorldPosition(vFoot);
      rToe.getWorldPosition(vToe);
      rZ[i] = vFoot.z;
      rY[i] = Math.min(vFoot.y, vToe.y);
      if (lY[i] < groundY) groundY = lY[i];
      if (rY[i] < groundY) groundY = rY[i];
    }

    // Restore live pose immediately after sampling FK stride table
    this.modelRoot.position.copy(savedPos);
    this.modelRoot.rotation.y = savedYaw;
    this._restoreAllBonesToRest();
    if (this.packedMotion) this._evaluatePacked(this.packedMotion, this.currentTime);
    this.modelRoot.updateMatrixWorld(true);

    // Collect median grounded stance velocity so run/sprint flight phases maintain smooth forward speed
    const groundedSamples = [];
    const footPairV = new Float32Array(n);
    const pairMinY = new Float32Array(n);
    for (let i = 0; i < n - 1; i++) {
      const dt = Math.max(pm.times[i + 1] - pm.times[i], 1e-4);
      const vzL = -(lZ[i + 1] - lZ[i]) / dt;
      const vzR = -(rZ[i + 1] - rZ[i]) / dt;
      const meanLY = 0.5 * (lY[i] + lY[i + 1]);
      const meanRY = 0.5 * (rY[i] + rY[i + 1]);
      const wL = 1.0 / (1.0 + Math.exp((meanLY - meanRY) / 0.008));
      const v = wL * vzL + (1.0 - wL) * vzR;
      const minY = Math.min(meanLY, meanRY);
      footPairV[i] = v;
      pairMinY[i] = minY;
      if (minY <= groundY + 0.032 && v > 0.25) {
        groundedSamples.push(v);
      }
    }
    groundedSamples.sort((a, b) => a - b);
    const medianStanceV = groundedSamples.length
      ? groundedSamples[Math.floor(groundedSamples.length * 0.5)]
      : fallbackV;

    const minV = isRun ? 1.5 : 0.25;
    const maxV = isRun ? 7.5 : 2.6;
    const rawV = new Float32Array(n);
    for (let i = 0; i < n - 1; i++) {
      const v = footPairV[i];
      const gContact = THREE.MathUtils.clamp(1.0 - (pairMinY[i] - (groundY + 0.015)) / 0.030, 0, 1);
      const blendedV = v > 0.2 ? THREE.MathUtils.lerp(medianStanceV, v, gContact) : medianStanceV;
      rawV[i] = THREE.MathUtils.clamp(blendedV, minV, maxV);
    }
    rawV[n - 1] = rawV[0];

    const vels = new Float32Array(n);
    let totalDisp = 0;
    for (let i = 0; i < n; i++) {
      const prev = rawV[(i - 1 + n) % n];
      const curr = rawV[i];
      const next = rawV[(i + 1) % n];
      vels[i] = 0.25 * prev + 0.5 * curr + 0.25 * next;
      if (i < n - 1) {
        totalDisp += vels[i] * Math.max(pm.times[i + 1] - pm.times[i], 1e-4);
      }
    }
    const avgVel = Math.max(totalDisp / Math.max(pm.duration, 1e-3), isRun ? 2.2 : 0.45);
    return { vels, avgVel, totalDisp };
  }

  _buildInPlaceRunClip(runMeta, runBuf, walkMotion) {
    const raw = (runMeta && runBuf) ? this._parsePackedTracks(runMeta, runBuf) : null;
    if (!raw || raw.frames < 130) return null;

    // Extract clean 2-stride cyclic sprint segment [94..123] matching common_297 L/R leg phase
    const f0 = Math.min(94, raw.frames - 30);
    const f1 = Math.min(f0 + 29, raw.frames - 1);
    const n = f1 - f0 + 1;
    if (n < 16) return null;

    const times = new Float32Array(n);
    const tBase = raw.times[f0];
    for (let k = 0; k < n; k++) times[k] = raw.times[f0 + k] - tBase;
    const duration = Math.max(times[n - 1], 0.05);

    const findTrack = (pm, boneName, prop) => pm?.bindings?.find((b) => b.bone?.name === boneName && b.prop === prop) || null;
    const rawBipPos = findTrack(raw, 'Bip001', 'position');
    const rawV = new Float32Array(n).fill(4.65);
    if (rawBipPos) {
      const vals = rawBipPos.values;
      for (let k = 0; k < n - 1; k++) {
        const dt = Math.max(times[k + 1] - times[k], 1e-4);
        const o0 = (f0 + k) * 3;
        const o1 = (f0 + k + 1) * 3;
        const dx = vals[o1] - vals[o0];
        const dz = vals[o1 + 2] - vals[o0 + 2];
        rawV[k] = THREE.MathUtils.clamp(Math.hypot(dx, dz) / dt, 1.8, 7.8);
      }
      rawV[n - 1] = rawV[0];
    }
    const vels = new Float32Array(n);
    let totalDisp = 0;
    for (let k = 0; k < n; k++) {
      vels[k] = 0.25 * rawV[(k - 1 + n) % n] + 0.5 * rawV[k] + 0.25 * rawV[(k + 1) % n];
      if (k < n - 1) totalDisp += vels[k] * Math.max(times[k + 1] - times[k], 1e-4);
    }
    const avgVel = Math.max(totalDisp / duration, 2.2);

    const neutralHead = findTrack(walkMotion, 'Bip001_Head', 'quaternion');
    const neutralNeck = findTrack(walkMotion, 'Bip001_Neck', 'quaternion');
    const qHeadCalm = neutralHead ? new THREE.Quaternion(neutralHead.values[0], neutralHead.values[1], neutralHead.values[2], neutralHead.values[3]) : null;
    const qNeckCalm = neutralNeck ? new THREE.Quaternion(neutralNeck.values[0], neutralNeck.values[1], neutralNeck.values[2], neutralNeck.values[3]) : null;

    const blendN = Math.min(5, Math.floor(n / 4));
    const bindings = [];
    const qTmp = new THREE.Quaternion();
    const qZero = new THREE.Quaternion();

    for (const tr of raw.bindings) {
      const bName = tr.bone?.name || '';
      const stride = tr.prop === 'quaternion' ? 4 : 3;
      const out = new Float32Array(n * stride);
      for (let k = 0; k < n; k++) {
        const src = (f0 + k) * stride;
        const dst = k * stride;
        for (let c = 0; c < stride; c++) out[dst + c] = tr.values[src + c];
      }

      if (tr.prop === 'position' && bName === 'Bip001') {
        // Remove forward horizontal travel while keeping cyclic vertical hip bounce
        const y0 = out[1];
        const yEnd = out[(n - 1) * 3 + 1];
        for (let k = 0; k < n; k++) {
          const frac = n > 1 ? k / (n - 1) : 0;
          out[k * 3] = 0;
          out[k * 3 + 1] -= (yEnd - y0) * frac;
          out[k * 3 + 2] = 0;
        }
      } else if (tr.prop === 'quaternion' && (bName === 'Bip001_Head' || bName === 'Bip001_Neck')) {
        // Calm panicked look-back head whip while keeping subtle running forward bob
        const qGoal = bName === 'Bip001_Head' ? qHeadCalm : qNeckCalm;
        if (qGoal) {
          for (let k = 0; k < n; k++) {
            const o = k * 4;
            qTmp.set(out[o], out[o + 1], out[o + 2], out[o + 3]);
            if (qTmp.dot(qGoal) < 0) qTmp.set(-qTmp.x, -qTmp.y, -qTmp.z, -qTmp.w);
            qTmp.slerp(qGoal, 0.88);
            out[o] = qTmp.x;
            out[o + 1] = qTmp.y;
            out[o + 2] = qTmp.z;
            out[o + 3] = qTmp.w;
          }
        }
      }

      // Smooth cosine wrap across loop seam
      if (tr.prop === 'quaternion') {
        qZero.set(out[0], out[1], out[2], out[3]);
        for (let b = 0; b < blendN; b++) {
          const k = n - blendN + b;
          const t = (b + 1) / blendN;
          const w = 0.5 - 0.5 * Math.cos(Math.PI * t);
          const o = k * 4;
          qTmp.set(out[o], out[o + 1], out[o + 2], out[o + 3]);
          if (qTmp.dot(qZero) < 0) qTmp.set(-qTmp.x, -qTmp.y, -qTmp.z, -qTmp.w);
          qTmp.slerp(qZero, w);
          out[o] = qTmp.x;
          out[o + 1] = qTmp.y;
          out[o + 2] = qTmp.z;
          out[o + 3] = qTmp.w;
        }
        for (let k = 1; k < n; k++) {
          const p = (k - 1) * 4;
          const o = k * 4;
          const dot = out[p] * out[o] + out[p + 1] * out[o + 1] + out[p + 2] * out[o + 2] + out[p + 3] * out[o + 3];
          if (dot < 0) {
            out[o] = -out[o];
            out[o + 1] = -out[o + 1];
            out[o + 2] = -out[o + 2];
            out[o + 3] = -out[o + 3];
          }
        }
      } else {
        for (let b = 0; b < blendN; b++) {
          const k = n - blendN + b;
          const w = 0.5 - 0.5 * Math.cos(Math.PI * ((b + 1) / blendN));
          const o = k * 3;
          for (let c = 0; c < 3; c++) out[o + c] += (out[c] - out[o + c]) * w;
        }
      }

      bindings.push({ bone: tr.bone, prop: tr.prop, values: out });
    }

    return {
      id: `${raw.id}_run_loop`,
      times,
      frames: n,
      duration,
      fps: raw.fps,
      bindings,
      strideProfile: { vels, avgVel, totalDisp },
    };
  }

  _sampleStrideSpeed(pm, phaseU) {
    const prof = pm?.strideProfile;
    if (!prof || !prof.vels?.length) return 0.47;
    const vels = prof.vels;
    const n = vels.length;
    const u = ((phaseU % 1) + 1) % 1;
    const f = u * (n - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(i0 + 1, n - 1);
    const t = f - i0;
    return vels[i0] + (vels[i1] - vels[i0]) * t;
  }

  _evaluateLocomotionPose() {
    const mw = this.mapWalk;
    if (mw.skillState) {
      this._evaluateSkillPose();
      return;
    }
    const idleClip = mw.idleMotion || this.packedMotion;
    const walkClip = mw.walkMotion;
    const runClip = mw.runMotion;
    const sprintClip = mw.sprintMotion || runClip;
    const slots = mw.snapSlots;

    if (!walkClip || mw.blend <= 0.001) {
      this._restoreAllBonesToRest();
      this._evaluatePacked(idleClip || walkClip, idleClip ? mw.idleTime : mw.walkTime);
      return;
    }

    // 1. Evaluate 3-tier locomotion pose (Walk <-> Run <-> Sprint phase-locked at normalized gaitPhase)
    const u = ((mw.gaitPhase % 1) + 1) % 1;
    const tWalk = u * walkClip.duration;
    this._restoreAllBonesToRest();
    if (sprintClip && sprintClip !== runClip && (mw.sprintBlend || 0) > 0.001) {
      if (mw.sprintBlend >= 0.999 || !runClip) {
        this._evaluatePacked(sprintClip, u * sprintClip.duration);
      } else {
        this._evaluatePacked(runClip, u * runClip.duration);
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          s.p1.copy(s.bone.position);
          s.q1.copy(s.bone.quaternion);
          s.s1.copy(s.bone.scale);
        }
        this._restoreAllBonesToRest();
        this._evaluatePacked(sprintClip, u * sprintClip.duration);
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          s.bone.position.lerpVectors(s.p1, s.bone.position, mw.sprintBlend);
          this._tmpQuatC.slerpQuaternions(s.q1, s.bone.quaternion, mw.sprintBlend);
          s.bone.quaternion.copy(this._tmpQuatC);
          s.bone.scale.lerpVectors(s.s1, s.bone.scale, mw.sprintBlend);
        }
      }
    } else if (!runClip || mw.gaitBlend <= 0.001) {
      this._evaluatePacked(walkClip, tWalk);
    } else if (mw.gaitBlend >= 0.999) {
      this._evaluatePacked(runClip, u * runClip.duration);
    } else {
      this._evaluatePacked(walkClip, tWalk);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        s.p1.copy(s.bone.position);
        s.q1.copy(s.bone.quaternion);
        s.s1.copy(s.bone.scale);
      }
      this._restoreAllBonesToRest();
      this._evaluatePacked(runClip, u * runClip.duration);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        s.bone.position.lerpVectors(s.p1, s.bone.position, mw.gaitBlend);
        this._tmpQuatC.slerpQuaternions(s.q1, s.bone.quaternion, mw.gaitBlend);
        s.bone.quaternion.copy(this._tmpQuatC);
        s.bone.scale.lerpVectors(s.s1, s.bone.scale, mw.gaitBlend);
      }
    }

    if (mw.blend >= 0.999 || !idleClip) return;

    // 2. Blend smoothly between Idle pose and Walk/Run locomotion pose
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.p0.copy(s.bone.position);
      s.q0.copy(s.bone.quaternion);
      s.s0.copy(s.bone.scale);
    }
    this._restoreAllBonesToRest();
    this._evaluatePacked(idleClip, mw.idleTime);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.bone.position.lerpVectors(s.bone.position, s.p0, mw.blend);
      this._tmpQuatC.slerpQuaternions(s.bone.quaternion, s.q0, mw.blend);
      s.bone.quaternion.copy(this._tmpQuatC);
      s.bone.scale.lerpVectors(s.bone.scale, s.s0, mw.blend);
    }
  }

  _buildCrossfadeSlots(...clips) {
    const bones = new Set();
    for (const pm of clips) {
      if (!pm) continue;
      for (const b of pm.bindings) bones.add(b.bone);
    }
    return Array.from(bones).map((bone) => ({
      bone,
      p0: new THREE.Vector3(),
      q0: new THREE.Quaternion(),
      s0: new THREE.Vector3(1, 1, 1),
      p1: new THREE.Vector3(),
      q1: new THREE.Quaternion(),
      s1: new THREE.Vector3(1, 1, 1),
    }));
  }

  setWalkClips(walkMeta, walkBuf, idleMeta, idleBuf, runMeta = null, runBuf = null, sprintMeta = null, sprintBuf = null) {
    this.mapWalk.walkMotion = (walkMeta && walkBuf) ? this._parsePackedTracks(walkMeta, walkBuf) : null;
    if (this.mapWalk.walkMotion) {
      this.mapWalk.walkMotion.strideProfile = this._measureClipStrideProfile(this.mapWalk.walkMotion, { isRun: false });
    }
    this.mapWalk.idleMotion = (idleMeta && idleBuf) ? this._parsePackedTracks(idleMeta, idleBuf) : this.packedMotion;
    const parseLoopClip = (meta, buf) => {
      if (!meta || !buf) return null;
      const isNativeCyclic = Boolean(
        meta.loop
        || String(meta.id || '').startsWith('3c_')
        || /_run_loop|_sprint_loop/i.test(meta.name || '')
      );
      if (isNativeCyclic) {
        const c = this._parsePackedTracks(meta, buf);
        c.strideProfile = this._measureClipStrideProfile(c, { isRun: true });
        return c;
      }
      return this._buildInPlaceRunClip(meta, buf, this.mapWalk.walkMotion);
    };
    this.mapWalk.runMotion = parseLoopClip(runMeta, runBuf);
    this.mapWalk.sprintMotion = parseLoopClip(sprintMeta, sprintBuf) || this.mapWalk.runMotion;
    this.mapWalk.snapSlots = this._buildCrossfadeSlots(
      this.mapWalk.idleMotion,
      this.mapWalk.walkMotion,
      this.mapWalk.runMotion,
      this.mapWalk.sprintMotion
    );
  }

  setMapWalkMode(enabled, { resetPosition = true, instant = false } = {}) {
    const next = Boolean(enabled);
    if (this.mapWalk.enabled === next) return;
    this.mapWalk.enabled = next;
    if (!next) {
      this._resetMapWalkInputs?.();
      this.resetMapWalkCombat();
    }

    const applyShadowSpan = (span, far) => {
      if (!this.keyLight?.shadow?.camera) return;
      const sc = this.keyLight.shadow.camera;
      sc.left = -span;
      sc.right = span;
      sc.top = span;
      sc.bottom = -span;
      sc.far = far;
      sc.updateProjectionMatrix();
    };

    if (next) {
      this.mapWalk.prevPreset = this.options.cameraPreset || 'overview';
      this.mapWalk.prevGridOpt = Boolean(this.options.backgroundGrid);
      this.mapWalk.prevMaxDistance = this.controls?.maxDistance ?? 16.0;
      this.mapWalk.prevMinDistance = this.controls?.minDistance ?? 0.35;
      this.mapWalk.followCamera = true;
      this.mapWalk.moving = false;
      this.mapWalk.waypoints = [];
      this.mapWalk.blend = 0;
      this.mapWalk.gaitBlend = 0;
      this.mapWalk.gaitPhase = 0;
      this.mapWalk.currentSpeed = 0;
      this.mapWalk.stamina = 100;
      this.mapWalk.exhausted = false;
      this.mapWalk.regenDelay = 0;
      this.mapWalk.sprinting = false;
      this.mapWalk.sprintHeld = false;
      this.mapWalk.sprintKeyHeld = false;
      this.mapWalk.sprintLatch = false;
      this.mapWalk.walkTime = 0;
      this.mapWalk.runTime = 0;
      this.mapWalk.idleTime = this.currentTime || 0;
      this.mapWalk.pulseSec = 99;
      if (!this.mapWalk.idleMotion && this.packedMotion) {
        this.mapWalk.idleMotion = this.packedMotion;
        this.mapWalk.snapSlots = this._buildCrossfadeSlots(this.mapWalk.idleMotion, this.mapWalk.walkMotion, this.mapWalk.runMotion);
      }
      if (resetPosition && this.modelRoot) {
        this.modelRoot.position.set(0, 0, 0);
        this.modelRoot.rotation.y = 0;
        this.mapWalk.yaw = 0;
        this.mapWalk.targetPos.set(0, 0, 0);
      }
      if (this.controller3c) {
        this.controller3c.vx = 0;
        this.controller3c.vz = 0;
        this.controller3c.camLeadX = 0;
        this.controller3c.camLeadZ = 0;
      }
      this._restoreAllBonesToRest();
      if (this.mapWalk.idleMotion) {
        this._evaluatePacked(this.mapWalk.idleMotion, 0);
      }
      if (this.modelRoot) this.modelRoot.updateMatrixWorld(true);
      this._computeWorldBounds();
      this.clothSolver?.reset(this.modelRoot);
      if (this.controls) {
        this.controls.minDistance = 4.2;
        this.controls.maxDistance = 22.0;
        this.controls.enablePan = false;
        this.controls.mouseButtons.LEFT = null;
        this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
        this.controls.mouseButtons.RIGHT = null;
      }
      applyShadowSpan(11.0, 32.0);
      if (this.keyLight) {
        this.keyLight.castShadow = Boolean(this.options.shadows || this.options.floorShadows);
      }
      this.options.backgroundGrid = true;
      this._applyBackdrop();
      if (this.mapArenaGroup) this.mapArenaGroup.visible = true;
      this._updateFloorPlacement();
      this._attachWeaponToRig();
      const isJsspsiKit = !this.combatProfile || this.combatProfile.id === 'chr_0036_jsspsi' || Boolean(this.combatProfile.summons);
      if (isJsspsiKit) this._ensureAyaoCompanion();
      this._updateLighting();
      if (!this.playing) this.setPlaying(true);
      this.setCameraPreset('moba', { instant: true });
    } else {
      this.mapWalk.moving = false;
      this.mapWalk.waypoints = [];
      this.mapWalk.blend = 0;
      this.mapWalk.gaitBlend = 0;
      this.mapWalk.currentSpeed = 0;
      this.mapWalk.sprinting = false;
      this.mapWalk.sprintHeld = false;
      this.mapWalk.sprintKeyHeld = false;
      this.mapWalk.sprintLatch = false;
      if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
      if (this.walkPathLine) this.walkPathLine.visible = false;
      if (this.mapArenaGroup) this.mapArenaGroup.visible = false;
      if (resetPosition && this.modelRoot) {
        this.modelRoot.position.set(0, 0, 0);
        this.modelRoot.rotation.y = 0;
        this.mapWalk.yaw = 0;
        this.mapWalk.targetPos.set(0, 0, 0);
        this.clothSolver?.reset(this.modelRoot);
      }
      if (this.controls) {
        this.controls.minDistance = this.mapWalk.prevMinDistance ?? 0.35;
        this.controls.maxDistance = this.mapWalk.prevMaxDistance || 16.0;
        this.controls.enablePan = true;
        this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        this.controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        this.controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
      }
      applyShadowSpan(1.65, 16.0);
      if (this.keyLight) {
        this.keyLight.castShadow = false;
      }
      this.options.backgroundGrid = this.mapWalk.prevGridOpt;
      this._applyBackdrop();
      this._updateFloorPlacement();
      this._updateLighting();
      this._evaluatePoseAtTime(this.currentTime);
      const exitPreset = (this.mapWalk.prevPreset && this.mapWalk.prevPreset !== 'moba') ? this.mapWalk.prevPreset : 'overview';
      this.setCameraPreset(exitPreset, { instant });
    }
    this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
  }

  setMapWalkFollow(follow) {
    this.mapWalk.followCamera = Boolean(follow);
    if (this.controls) {
      this.controls.enablePan = !(this.mapWalk.enabled && this.mapWalk.followCamera);
    }
    if (this.mapWalk.enabled) {
      this._updateLighting();
      this.setCameraPreset('moba', { instant: false });
    }
    this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
  }

  setMapWalkSpeed(mult) {
    this.mapWalk.speedMult = THREE.MathUtils.clamp(Number(mult) || 1.0, 0.5, 2.5);
    this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
  }

  centerMapWalkCamera() {
    if (!this.mapWalk.enabled) return;
    this.setCameraPreset('moba', { instant: false });
  }

  resetMapWalkPosition() {
    if (!this.modelRoot) return;
    this.modelRoot.position.set(0, 0, 0);
    this.modelRoot.rotation.y = 0;
    this.mapWalk.yaw = 0;
    this.mapWalk.moving = false;
    this.mapWalk.waypoints = [];
    this.mapWalk.blend = 0;
    this.mapWalk.gaitBlend = 0;
    this.mapWalk.currentSpeed = 0;
    this.mapWalk.sprinting = false;
    this.mapWalk.sprintLatch = false;
    this.mapWalk.targetPos.set(0, 0, 0);
    if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
    if (this.walkPathLine) this.walkPathLine.visible = false;
    this.resetMapWalkCombat();
    this.clothSolver?.reset(this.modelRoot);
    this._updateFloorPlacement();
    this._updateLighting();
    this.setCameraPreset('moba', { instant: true });
    this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
  }

  walkTo(x, z, { showBeacon = true } = {}) {
    if (!this.modelRoot) return null;
    const curX = this.modelRoot.position.x || 0;
    const curZ = this.modelRoot.position.z || 0;
    const waypoints = this._findPathAStar(curX, curZ, x, z);
    const finalGoal = waypoints[waypoints.length - 1] || this._snapToWalkable(x, z);

    this.mapWalk.waypoints = waypoints;
    this.mapWalk.targetPos.set(finalGoal.x, 0, finalGoal.z);
    this.mapWalk.moving = true;
    this.mapWalk.pulseSec = showBeacon ? 0 : 99;
    if (this.camTween && this.mapWalk.followCamera) {
      this.perspCamera.position.copy(this.camTween.toPos);
      this.controls.target.copy(this.camTween.toTarget);
      this.options.fov = this.camTween.toFov;
      this.perspCamera.fov = this.camTween.toFov;
      this.perspCamera.updateProjectionMatrix();
      this._syncOrthoToPerspective();
      this.camTween = null;
    }
    const y = this.bounds.minY + 0.021;
    if (this.walkTargetGroup) {
      if (showBeacon) {
        this.walkTargetGroup.position.set(finalGoal.x, y, finalGoal.z);
        this.walkTargetGroup.visible = true;
      } else {
        this.walkTargetGroup.visible = false;
      }
    }
    if (!this.playing) this.setPlaying(true);
    return finalGoal;
  }

  getMapWalkState() {
    const mw = this.mapWalk;
    return {
      enabled: mw.enabled,
      followCamera: mw.followCamera,
      speedMult: mw.speedMult,
      moving: mw.moving,
      sprinting: mw.sprinting,
      stamina: Math.round(mw.stamina),
      exhausted: mw.exhausted,
      speedMps: Number((mw.currentSpeed || 0).toFixed(2)),
      gaitBlend: Number((mw.gaitBlend || 0).toFixed(2)),
      hasRunClip: Boolean(mw.runMotion),
      walkAvgVel: Number((mw.walkMotion?.strideProfile?.avgVel || 0).toFixed(2)),
      runAvgVel: Number((mw.runMotion?.strideProfile?.avgVel || 0).toFixed(2)),
      x: this.modelRoot?.position.x || 0,
      z: this.modelRoot?.position.z || 0,
      yawDeg: Math.round(THREE.MathUtils.radToDeg(mw.yaw || 0)),
      waypointsCount: mw.waypoints?.length || 0,
      waypoints: (mw.waypoints || []).map((p) => ({ x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)) })),
      combat: {
        activeSkill: mw.skillState ? mw.skillState.skillId : null,
        activeStage: mw.skillState ? mw.skillState.stageIndex : 0,
        comboStep: mw.comboStep || 0,
        comboMax: this.combatProfile?.skills?.attack?.stages?.length || 5,
        qComboStep: mw.qComboStep || 0,
        qMaxStages: this.combatProfile?.skills?.q?.stages?.length || 3,
        qStage: ((mw.qRecastTimer || 0) > 0 ? (mw.qComboStep || 0) : 0) + 1,
        qRecast: (mw.qRecastTimer || 0) > 0 && (mw.qComboStep || 0) > 0,
        qRecastLeft: Number((mw.qRecastTimer || 0).toFixed(2)),
        cooldowns: {
          attack: Number((mw.cooldowns.attack || 0).toFixed(2)),
          q: Number((mw.cooldowns.q || 0).toFixed(2)),
          w: Number((mw.cooldowns.w || 0).toFixed(2)),
          e: Number((mw.cooldowns.e || 0).toFixed(2)),
          r: Number((mw.cooldowns.r || 0).toFixed(2)),
        },
        maxCooldowns: {
          attack: this.combatProfile?.skills?.attack?.stages?.[0]?.cd || 0.35,
          q: this.combatProfile?.skills?.q?.cd || 5.5,
          w: this.combatProfile?.skills?.w?.cd || 8.5,
          e: this.combatProfile?.skills?.e?.cd || 4.0,
          r: this.combatProfile?.skills?.r?.cd || 16.0,
        },
        aim: mw.aimState ? {
          skillId: mw.aimState.skillId,
          aimType: mw.aimState.aimType,
          canceled: Boolean(mw.aimState.canceled),
          source: mw.aimState.source,
        } : null,
      },
      targetX: this.controls?.target.x || 0,
      targetZ: this.controls?.target.z || 0,
      camX: this.perspCamera?.position.x || 0,
      camZ: this.perspCamera?.position.z || 0,
      walkTargetX: mw.targetPos.x,
      walkTargetZ: mw.targetPos.z,
    };
  }

  _evaluatePoseAtTime(timeSec) {
    if (this.mapWalk.enabled && this.mapWalk.walkMotion) {
      this._evaluateLocomotionPose();
      if (this.packedExpression) this._evaluatePacked(this.packedExpression, 0);
      if (this.modelRoot) this.modelRoot.updateMatrixWorld(true);
      this._updateHeadBasis();
      return;
    }
    this._restoreAllBonesToRest();
    if (this.packedMotion) {
      this._evaluatePacked(this.packedMotion, timeSec);
      // Keep Showcase clips centered in XZ so dash/skill animations (e.g. tt_q) stay framed on stage
      const bip = this.bonesByName.get('Bip001');
      const rest = bip ? this.boneRestPoses.get(bip) : null;
      if (bip && rest) {
        bip.position.x = rest.pos.x + THREE.MathUtils.clamp(bip.position.x - rest.pos.x, -0.35, 0.35);
        bip.position.z = rest.pos.z + THREE.MathUtils.clamp(bip.position.z - rest.pos.z, -0.35, 0.35);
        if (bip.position.y < 0.35) bip.position.y = 0.35;
      }
    }
    if (this.packedExpression) {
      this._evaluatePacked(this.packedExpression, 0);
    }
    if (this.modelRoot) this.modelRoot.updateMatrixWorld(true);
    this._updateHeadBasis();
  }

  setPlaying(bool) {
    this.playing = Boolean(bool);
    if (this.playing && this.currentTime >= this.duration - 1e-4) {
      this.setTime(0);
    }
    this.callbacks?.onPlaybackChange?.(this.playing);
  }

  togglePlay() {
    this.setPlaying(!this.playing);
  }

  setTime(sec) {
    this.currentTime = THREE.MathUtils.clamp(Number(sec) || 0, 0, Math.max(this.duration, 0));
    this._evaluatePoseAtTime(this.currentTime);
    if (this.clothSolver) this.clothSolver.reset(this.modelRoot);
    const frameIdx = Math.round(this.currentTime * this.motionFps);
    this.callbacks?.onTimeUpdate?.(this.currentTime, this.duration, frameIdx, this.packedMotion?.frames || 0);
  }

  stepFrame(delta) {
    this.setPlaying(false);
    const frameDur = 1 / Math.max(this.motionFps, 1);
    let next = this.currentTime + delta * frameDur;
    if (this.duration > 0) {
      if (next < 0) next = this.loop ? this.duration + next : 0;
      else if (next > this.duration) next = this.loop ? next % this.duration : this.duration;
    }
    this.setTime(next);
  }

  setSpeed(mult) {
    this.speed = THREE.MathUtils.clamp(Number(mult) || 1, 0.1, 4.0);
  }

  setLoop(bool) {
    this.loop = Boolean(bool);
  }

  // Morph APIs (preserved cleanly; native model uses bone expressions)
  getMorphNames() {
    return this.morphNames.slice();
  }

  getMorphValues() {
    return {};
  }

  setMorph() {
    return 0;
  }

  applyExpressionPreset() {
    // Handled via app.js -> loadExpression('/api/expression/<code>')
  }

  resetMorphs() {
    this.clearExpression();
  }

  // -------------------------------------------------------------------------
  // 3D Orientation Gizmo
  // -------------------------------------------------------------------------

  _setupGizmoEvents() {
    if (!this.gizmoCanvas) return;
    const hitTest = (e) => {
      const rect = this.gizmoCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (let i = this.gizmoHandles.length - 1; i >= 0; i--) {
        const h = this.gizmoHandles[i];
        if (Math.hypot(x - h.x, y - h.y) <= h.r + 5) return h;
      }
      return null;
    };

    this.gizmoCanvas.addEventListener('pointermove', (e) => {
      const hit = hitTest(e);
      this.gizmoHoveredAxis = hit ? hit.axis : null;
      this.gizmoCanvas.style.cursor = hit ? 'pointer' : 'default';
    });
    this.gizmoCanvas.addEventListener('pointerleave', () => {
      this.gizmoHoveredAxis = null;
    });
    this.gizmoCanvas.addEventListener('click', (e) => {
      const hit = hitTest(e);
      if (hit) this.snapView(hit.axis);
    });
  }

  _drawGizmo() {
    if (!this.gizmoCanvas || !this.camera) return;
    if (!this.options.showGizmo) {
      this.gizmoCanvas.style.display = 'none';
      return;
    }
    this.gizmoCanvas.style.display = 'block';

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = this.gizmoCanvas.clientWidth || 96;
    const cssH = this.gizmoCanvas.clientHeight || 96;
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (this.gizmoCanvas.width !== pw || this.gizmoCanvas.height !== ph) {
      this.gizmoCanvas.width = pw;
      this.gizmoCanvas.height = ph;
    }

    const ctx = this.gizmoCanvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const cx = cssW * 0.5;
    const cy = cssH * 0.5;
    const radius = Math.min(cssW, cssH) * 0.34;
    this._tmpQuatA.copy(this.camera.quaternion).invert();

    const dirs = [
      { axis: 'right', label: 'X', vec: [1, 0, 0], color: '#ef4444', pos: true },
      { axis: 'left', label: '-X', vec: [-1, 0, 0], color: '#ef4444', pos: false },
      { axis: 'top', label: 'Y', vec: [0, 1, 0], color: '#22c55e', pos: true },
      { axis: 'bottom', label: '-Y', vec: [0, -1, 0], color: '#22c55e', pos: false },
      { axis: 'front', label: 'Z', vec: [0, 0, 1], color: '#3b82f6', pos: true },
      { axis: 'back', label: '-Z', vec: [0, 0, -1], color: '#3b82f6', pos: false },
    ];

    const projected = dirs.map((d) => {
      this._tmpVecA.set(d.vec[0], d.vec[1], d.vec[2]).applyQuaternion(this._tmpQuatA);
      return {
        ...d,
        x: cx + this._tmpVecA.x * radius,
        y: cy - this._tmpVecA.y * radius,
        z: this._tmpVecA.z,
        r: d.pos ? 8.5 : 6.2,
      };
    });
    projected.sort((a, b) => a.z - b.z);
    this.gizmoHandles = projected;

    for (const h of projected) {
      if (!h.pos) continue;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(h.x, h.y);
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = h.z < -0.1 ? 0.55 : 0.92;
      ctx.stroke();
    }

    for (const h of projected) {
      const isHover = this.gizmoHoveredAxis === h.axis;
      const r = isHover ? h.r + 1.5 : h.r;
      ctx.globalAlpha = h.z < -0.25 && !isHover ? 0.52 : 1.0;
      ctx.beginPath();
      ctx.arc(h.x, h.y, r, 0, Math.PI * 2);
      if (h.pos) {
        ctx.fillStyle = h.color;
        ctx.fill();
        if (isHover) {
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.label, h.x, h.y + 0.5);
      } else {
        ctx.fillStyle = isHover ? h.color : 'rgba(255, 255, 255, 0.28)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = isHover ? '#ffffff' : h.color;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // High-Resolution & Transparent PNG Screenshot Capture
  // -------------------------------------------------------------------------

  async captureScreenshot({ transparent = false, scale = 1, aspect = 'original' } = {}) {
    const baseW = Math.max(this.canvasHost.clientWidth || 1280, 1);
    const baseH = Math.max(this.canvasHost.clientHeight || 720, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let cropW = baseW;
    let cropH = baseH;
    const ratioMap = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:4': 3 / 4, '9:16': 9 / 16 };
    if (aspect && aspect !== 'original' && ratioMap[aspect]) {
      const targetRatio = ratioMap[aspect];
      const currRatio = baseW / baseH;
      if (currRatio > targetRatio) { cropH = baseH; cropW = Math.round(baseH * targetRatio); }
      else { cropW = baseW; cropH = Math.round(baseW / targetRatio); }
    }

    const mult = THREE.MathUtils.clamp(Number(scale) || 1, 1, 4);
    const maxTex = Math.min(this.renderer.capabilities.maxTextureSize || 4096, 4096);
    let outW = Math.max(Math.round(cropW * dpr * mult), 1);
    let outH = Math.max(Math.round(cropH * dpr * mult), 1);
    if (outW > maxTex || outH > maxTex) {
      const clampScale = maxTex / Math.max(outW, outH);
      outW = Math.max(Math.floor(outW * clampScale), 1);
      outH = Math.max(Math.floor(outH * clampScale), 1);
    }

    const prevSkyVis = this.skyMesh.visible;
    const prevFloorVis = this.floorMesh.visible;
    const prevShadowVis = this.shadowCatcher.visible;
    const prevPivotVis = this.orbitPivotGroup.visible;
    const prevPerspAspect = this.perspCamera.aspect;
    const prevOrtho = {
      left: this.orthoCamera.left, right: this.orthoCamera.right,
      top: this.orthoCamera.top, bottom: this.orthoCamera.bottom,
    };

    let tempSceneRT = null;
    let tempOutRT = null;

    try {
      if (transparent) {
        this.skyMesh.visible = false;
        this.floorMesh.visible = false;
      }
      this.orbitPivotGroup.visible = false;

      const outAspect = outW / outH;
      this.perspCamera.aspect = outAspect;
      this.perspCamera.updateProjectionMatrix();
      this._syncOrthoToPerspective();

      tempSceneRT = new THREE.WebGLRenderTarget(outW, outH, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        colorSpace: THREE.SRGBColorSpace,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: true,
        samples: 0,
      });
      tempOutRT = new THREE.WebGLRenderTarget(outW, outH, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        colorSpace: THREE.SRGBColorSpace,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: true,
        samples: 0,
      });

      this._updateLighting();
      this._renderPipeline(tempOutRT, tempSceneRT, null, null, Boolean(transparent));

      const pixels = new Uint8Array(outW * outH * 4);
      this.renderer.readRenderTargetPixels(tempOutRT, 0, 0, outW, outH, pixels);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext('2d');
      const imgData = ctx.createImageData(outW, outH);
      const rowStride = outW * 4;
      for (let y = 0; y < outH; y++) {
        imgData.data.set(pixels.subarray((outH - 1 - y) * rowStride, (outH - y) * rowStride), y * rowStride);
      }
      ctx.putImageData(imgData, 0, 0);

      return await new Promise((resolve, reject) => {
        outCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
      });
    } finally {
      this.skyMesh.visible = prevSkyVis;
      this.floorMesh.visible = prevFloorVis;
      this.shadowCatcher.visible = prevShadowVis;
      this.orbitPivotGroup.visible = prevPivotVis;
      this.perspCamera.aspect = prevPerspAspect;
      this.perspCamera.updateProjectionMatrix();
      this.orthoCamera.left = prevOrtho.left;
      this.orthoCamera.right = prevOrtho.right;
      this.orthoCamera.top = prevOrtho.top;
      this.orthoCamera.bottom = prevOrtho.bottom;
      this.orthoCamera.updateProjectionMatrix();
      this.renderer.setRenderTarget(null);
      tempSceneRT?.dispose();
      tempOutRT?.dispose();
    }
  }

  // -------------------------------------------------------------------------
  // Resize & Animation Loop
  // -------------------------------------------------------------------------

  _setupResizeListeners() {
    this._boundWindowResize = () => this.resize();
    window.addEventListener('resize', this._boundWindowResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.canvasHost);
    }
  }

  resize() {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(this.canvasHost.clientWidth || window.innerWidth || 1, 1);
    const height = Math.max(this.canvasHost.clientHeight || window.innerHeight || 1, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.perspCamera.aspect = width / height;
    this.perspCamera.updateProjectionMatrix();
    this._syncOrthoToPerspective();
    this._resizePostTargets(width, height, dpr);
  }

  _startLoop() {
    this._lastFrameMs = performance.now();
    const tick = (nowMs) => {
      if (this.disposed) return;
      this._rafId = requestAnimationFrame(tick);
      const dtSec = Math.min(Math.max((nowMs - this._lastFrameMs) * 0.001, 0), 0.1);
      this._lastFrameMs = nowMs;
      this._stepFrame(nowMs, dtSec);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _initMapWalkCombat(canvas) {
    this._combatRaycaster = new THREE.Raycaster();
    this._combatPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._combatVec = new THREE.Vector3();
    this._combatDirFwd = new THREE.Vector3();
    this._combatDirRight = new THREE.Vector3();

    this.aimTelegraphGroup = new THREE.Group();
    this.aimTelegraphGroup.visible = false;
    this.aimTelegraphGroup.renderOrder = 16;
    this._buildAimTelegraphVisuals();
    this.scene.add(this.aimTelegraphGroup);

    this.combatVfxGroup = new THREE.Group();
    this.combatVfxGroup.renderOrder = 22;
    this.scene.add(this.combatVfxGroup);

    const initVfxBase = this.modelConfig?.vfxBaseUrl
      || (this.modelConfig?.id && this.modelConfig.id !== 'chr_0036_jsspsi'
        ? `/combat/${encodeURIComponent(this.modelConfig.id)}/vfx`
        : '/textures/vfx_jsspsi');
    this.endfieldVfx = new EndfieldVfxEngine(this.combatVfxGroup, initVfxBase);
    this.endfieldVfx.onProgress = (info) => {
      this.callbacks?.onVfxProgress?.(info);
    };
    if (!this.modelConfig?.id || this.modelConfig.id === 'chr_0036_jsspsi') {
      this.endfieldVfx.load().then((pack) => {
        if (pack?.engine?.controller) {
          this.controller3c?.configureEngine?.(pack.engine.controller);
        }
      });
    }

    this._boundCombatPointerMove = (e) => {
      if (!this.mapWalk.enabled) return;
      const mw = this.mapWalk;
      mw.lastCursorX = e.clientX;
      mw.lastCursorY = e.clientY;
      mw.cursorValid = true;
      if (mw.aimState && mw.aimState.source === 'key') {
        this.updateSkillAimFromClient(e.clientX, e.clientY);
      }
    };

    this._boundCombatPointerDown = (e) => {
      if (!this.mapWalk.enabled) return;
      const mw = this.mapWalk;
      mw.lastCursorX = e.clientX;
      mw.lastCursorY = e.clientY;
      mw.cursorValid = true;
      if (e.button === 2 && mw.aimState) {
        e.preventDefault();
        e.stopPropagation();
        this.cancelSkillAim();
        return;
      }
      if (e.button === 0 && mw.aimState) {
        e.preventDefault();
        e.stopPropagation();
        this.commitSkillAim(e.clientX, e.clientY, { autoAim: false });
        return;
      }
    };

    this._boundCombatPointerUp = () => {};

    canvas.addEventListener('pointermove', this._boundCombatPointerMove, { capture: true });
    canvas.addEventListener('pointerdown', this._boundCombatPointerDown, { capture: true });
  }

  _buildAimTelegraphVisuals() {
    this.aimTelegraphMats = [];
    const mkMat = (color, opacity) => {
      const m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.aimTelegraphMats.push(m);
      return m;
    };

    // 1. Line aim (Q Sword Wave / E Dash)
    const lineGroup = new THREE.Group();
    const fillGeo = new THREE.PlaneGeometry(1, 1);
    fillGeo.rotateX(-Math.PI / 2);
    fillGeo.translate(0, 0, 0.5);
    const lineFillMat = mkMat(0x38bdf8, 0.24);
    const lineFill = new THREE.Mesh(fillGeo, lineFillMat);

    const borderPts = [
      new THREE.Vector3(-0.5, 0.004, 0),
      new THREE.Vector3(-0.5, 0.004, 1),
      new THREE.Vector3(0.5, 0.004, 1),
      new THREE.Vector3(0.5, 0.004, 0),
    ];
    const lineBorderMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88, depthWrite: false });
    this.aimTelegraphMats.push(lineBorderMat);
    const lineBorder = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borderPts), lineBorderMat);

    const tipShape = new THREE.BufferGeometry();
    tipShape.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -0.65, 0.006, 0.96,
      0.65, 0.006, 0.96,
      0.0, 0.006, 1.14,
    ]), 3));
    const lineTipMat = mkMat(0x38bdf8, 0.72);
    const lineTip = new THREE.Mesh(tipShape, lineTipMat);
    lineGroup.add(lineFill, lineBorder, lineTip);

    // 2. Cone aim (A Basic Attack / W Combo Skill)
    const coneGroup = new THREE.Group();
    const coneFillMat = mkMat(0xfbbf24, 0.22);
    const coneFill = new THREE.Mesh(new THREE.RingGeometry(0.16, 1.0, 36, 1, Math.PI / 2 - 1.05, 2.1), coneFillMat);
    coneFill.rotation.x = Math.PI / 2;
    const coneEdgeMat = mkMat(0xfbbf24, 0.85);
    const coneEdge = new THREE.Mesh(new THREE.RingGeometry(0.955, 1.0, 36, 1, Math.PI / 2 - 1.05, 2.1), coneEdgeMat);
    coneEdge.rotation.x = Math.PI / 2;
    coneEdge.position.y = 0.004;
    coneGroup.add(coneFill, coneEdge);

    // 3. AOE Ground Ring (R Ultimate Sky-Shatter)
    const aoeGroup = new THREE.Group();
    const outerRingMat = mkMat(0xef4444, 0.42);
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.0, 72), outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    const hitGroup = new THREE.Group();
    const hitFillMat = mkMat(0xef4444, 0.24);
    const hitFill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), hitFillMat);
    hitFill.rotation.x = -Math.PI / 2;
    const hitBorderMat = mkMat(0xef4444, 0.88);
    const hitBorder = new THREE.Mesh(new THREE.RingGeometry(0.935, 1.0, 48), hitBorderMat);
    hitBorder.rotation.x = Math.PI / 2;
    hitBorder.position.y = 0.005;
    const hitInnerMat = mkMat(0xfca5a5, 0.75);
    const hitInner = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.50, 32), hitInnerMat);
    hitInner.rotation.x = Math.PI / 2;
    hitInner.position.y = 0.006;
    hitGroup.add(hitFill, hitBorder, hitInner);
    aoeGroup.add(outerRing, hitGroup);

    // 4. Target impact lock-on crosshair for line / cone cursor aiming
    const spotGroup = new THREE.Group();
    const spotRingMat = mkMat(0x38bdf8, 0.90);
    const spotRing = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.39, 32), spotRingMat);
    spotRing.rotation.x = Math.PI / 2;
    const spotDotMat = mkMat(0xfef08a, 0.92);
    const spotDot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), spotDotMat);
    spotDot.rotation.x = -Math.PI / 2;
    spotDot.position.y = 0.004;
    spotGroup.add(spotRing, spotDot);
    spotGroup.position.y = 0.008;

    this.aimTelegraphGroup.add(lineGroup, coneGroup, aoeGroup, spotGroup);
    this._aimNodes = {
      lineGroup, lineFill, lineBorder, lineTip, lineFillMat, lineBorderMat, lineTipMat,
      coneGroup, coneFill, coneEdge, coneFillMat, coneEdgeMat, lastArcDeg: 120,
      aoeGroup, outerRing, outerRingMat, hitGroup, hitFillMat, hitBorderMat, hitInnerMat,
      spotGroup, spotRingMat, spotDotMat,
    };
  }

  _loadCombatVfxTextures() {
    if (this._vfxTexPromise) return this._vfxTexPromise;
    const texLoader = new THREE.TextureLoader();
    const files = {
      shuimo: '/textures/vfx/shuimo_504.png',
      daoguang: '/textures/vfx/daoguang_505.png',
      mask: '/textures/vfx/shuimo_mask_08.png',
      trail: '/textures/vfx/trail_024.png',
      wave: '/textures/vfx/trail_541.png',
    };
    this._vfxTexPromise = Promise.all(
      Object.entries(files).map(async ([k, url]) => {
        try {
          const tex = await texLoader.loadAsync(url);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          this.vfxTextures[k] = tex;
        } catch (err) {
          console.warn('VFX texture load failed:', url, err);
        }
      })
    );
    return this._vfxTexPromise;
  }

  _createInkRibbonTrail(segs, { isBrush = false } = {}) {
    const vCount = (segs + 1) * 2;
    const posArr = new Float32Array(vCount * 3);
    const uvArr = new Float32Array(vCount * 2);
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      uvArr[i * 4 + 0] = u;
      uvArr[i * 4 + 1] = 0;
      uvArr[i * 4 + 2] = u;
      uvArr[i * 4 + 3] = 1;
      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geo.setIndex(indices);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(isBrush ? 0x0f172a : 0x0d9488) },
        uCoreColor: { value: new THREE.Color(isBrush ? 0x2dd4bf : 0x5eead4) },
        uOpacity: { value: 1.0 },
        uIsBrush: { value: isBrush ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uCoreColor;
        uniform float uOpacity;
        uniform float uIsBrush;
        varying vec2 vUv;
        void main() {
          float u = vUv.x;
          float v = vUv.y;
          float headFade = smoothstep(0.0, 0.06, u);
          float tailFade = pow(max(0.0, 1.0 - u), uIsBrush > 0.5 ? 1.35 : 1.55);
          float streak = 0.85 + 0.15 * sin(u * 28.0 - v * 12.0);
          float innerMask = smoothstep(0.05, 0.25, v) * (1.0 - smoothstep(0.86, 1.0, v));
          float inkEdge = smoothstep(0.76, 0.94, v) * (1.0 - smoothstep(0.96, 1.0, v));
          float coreGlow = smoothstep(0.45, 0.82, v) * (1.0 - smoothstep(0.84, 0.94, v));
          vec3 inkRgb = vec3(0.04, 0.06, 0.09);
          vec3 col;
          float alpha;
          if (uIsBrush > 0.5) {
            col = mix(inkRgb, uCoreColor, coreGlow * 0.55);
            alpha = (innerMask * 0.88 + inkEdge * 0.95) * headFade * tailFade * streak;
          } else {
            col = mix(uColor, uCoreColor, coreGlow * 0.85);
            col = mix(col, inkRgb, inkEdge * 0.92 + (1.0 - smoothstep(0.08, 0.35, v)) * 0.55);
            alpha = (innerMask * 0.78 + inkEdge * 0.92) * headFade * tailFade * streak;
          }
          alpha *= uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = isBrush ? 25 : 24;
    this.combatVfxGroup.add(mesh);
    return {
      mesh,
      geo,
      mat,
      segs,
      samples: [],
      fadeTimer: 0,
      tmpBase: new THREE.Vector3(),
      tmpTip: new THREE.Vector3(),
    };
  }

  _ensureBladeTrailMesh() {
    if (!this.combatVfxGroup) return;
    if (!this._bladeTrail) {
      this._bladeTrail = this._createInkRibbonTrail(24, { isBrush: false });
    }
    if (!this._brushTrail) {
      this._brushTrail = this._createInkRibbonTrail(20, { isBrush: true });
    }
  }

  getVfxStatus() {
    if (!this.endfieldVfx) return { ready: false, loading: false, baseUrl: '', loaded: 0, total: 0, error: null };
    return this.endfieldVfx.getProgress();
  }

  async setCombatProfile(profile = null, { waitForVfx = false } = {}) {
    this.combatProfile = profile || null;
    if (profile && profile.weaponMode === 'hand') {
      const mCfg = profile.weapons?.main || {};
      const oCfg = profile.weapons?.offhand || {};
      this.weaponSpec = {
        mode: 'hand',
        showOnlyInCombat: Boolean(profile.showOnlyInCombat),
        mainBone: mCfg.bone || 'wep_R',
        offhandBone: oCfg.bone || 'wep_L',
        mainScale: mCfg.scale ?? 1.0,
        offhandScale: oCfg.scale ?? 1.0,
        mainPos: mCfg.pos || [0, 0, 0],
        offhandPos: oCfg.pos || [0, 0, 0],
        mainRot: mCfg.rot || [0, 0, 0],
        offhandRot: oCfg.rot || [0, 0, 0],
      };
    } else {
      this.weaponSpec = {
        mode: 'telekinetic',
        showOnlyInCombat: false,
        mainBone: 'wep_R',
        offhandBone: 'wep_L',
        mainScale: 1.0,
        offhandScale: 1.15,
        mainPos: [0, 0, 0],
        offhandPos: [0, -0.09, 0],
        mainRot: [0, 0, 0],
        offhandRot: [-Math.PI / 2, 0, 0],
      };
    }
    if (!profile?.summons && profile?.id && profile.id !== 'chr_0036_jsspsi') {
      this._despawnQPhantom();
      this._despawnInklongSlot('wSummon');
      this._despawnInklongSlot('rSummon');
      this._despawnAyaoCompanion();
    }
    const wantVfxUrl = profile?.vfxBaseUrl || '/textures/vfx_jsspsi';
    let vfxPromise = null;
    if (this.endfieldVfx) {
      const needSwitch = this.endfieldVfx.baseUrl !== wantVfxUrl;
      const needStart = !this.endfieldVfx.ready && !this.endfieldVfx.loadingPromise;
      if (needSwitch || needStart) {
        vfxPromise = (needSwitch ? this.endfieldVfx.setBaseUrl(wantVfxUrl) : this.endfieldVfx.load()).then((pack) => {
          if (pack?.engine?.controller) {
            this.controller3c?.configureEngine?.(pack.engine.controller);
          }
          return pack;
        });
      } else if (this.endfieldVfx.loadingPromise) {
        vfxPromise = this.endfieldVfx.loadingPromise;
      }
    }
    this._attachWeaponToRig();
    if (waitForVfx && vfxPromise) {
      return await vfxPromise;
    }
    return this.endfieldVfx?.pack || null;
  }

  clearWeaponModels() {
    if (this.weaponMount?.parent) this.weaponMount.parent.remove(this.weaponMount);
    if (this.brushMount?.parent) this.brushMount.parent.remove(this.brushMount);
    this.weaponMount = null;
    this.brushMount = null;
    this.weaponCurrentParent = null;
  }

  async loadWeaponModel(swordUrl, brushUrl = '/models/jsspsi_inkbrush.glb') {
    try {
      this._loadCombatVfxTextures();
      const loader = new GLTFLoader();
      const [swordGltf, brushGltf] = await Promise.all([
        swordUrl ? loader.loadAsync(swordUrl).catch(() => null) : Promise.resolve(null),
        brushUrl ? loader.loadAsync(brushUrl).catch(() => null) : Promise.resolve(null),
      ]);
      if (this.disposed) return false;

      if (this.weaponMount?.parent) this.weaponMount.parent.remove(this.weaponMount);
      this.weaponMount = null;
      this.weaponCurrentParent = null;
      if (swordGltf?.scene) {
        const mount = new THREE.Group();
        mount.name = 'operator_main_weapon_mount';
        swordGltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = false;
            obj.frustumCulled = false;
          }
        });
        mount.add(swordGltf.scene);
        this.weaponMount = mount;
      }

      if (this.brushMount?.parent) this.brushMount.parent.remove(this.brushMount);
      this.brushMount = null;
      if (brushGltf?.scene) {
        const bMount = new THREE.Group();
        bMount.name = 'operator_offhand_weapon_mount';
        brushGltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = false;
            obj.frustumCulled = false;
          }
        });
        bMount.add(brushGltf.scene);
        this.brushMount = bMount;
      }

      this._attachWeaponToRig();
      this._ensureBladeTrailMesh();
      return true;
    } catch (err) {
      console.warn('Weapon load failed:', swordUrl, err);
      return false;
    }
  }

  async loadSummonModels(
    phantomUrl = '/models/jsspsi_inkphantom.glb',
    inklongUrl = '/models/jsspsi_inklong.glb',
    ayaoUrl = '/models/jsspsi_ayao.glb'
  ) {
    if (this.summonAssets.promise) return this.summonAssets.promise;
    this.summonAssets.promise = (async () => {
      try {
        const loader = new GLTFLoader();
        const [phantomGltf, inklongGltf, ayaoGltf] = await Promise.all([
          loader.loadAsync(phantomUrl).catch((e) => { console.warn('Q phantom load failed:', e); return null; }),
          loader.loadAsync(inklongUrl).catch((e) => { console.warn('W/R inklong load failed:', e); return null; }),
          loader.loadAsync(ayaoUrl).catch((e) => { console.warn('Ayao load failed:', e); return null; }),
        ]);
        if (this.disposed) return false;
        const prepGltf = (gltf) => {
          if (!gltf?.scene) return null;
          gltf.scene.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.frustumCulled = false;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const hasAlpha = mats.some((m) => m?.transparent);
            obj.castShadow = !hasAlpha;
            obj.receiveShadow = false;
            for (const m of mats) {
              if (m?.transparent) m.depthWrite = false;
            }
          });
          return { scene: gltf.scene, animations: gltf.animations || [] };
        };
        this.summonAssets.phantom = prepGltf(phantomGltf);
        this.summonAssets.inklong = prepGltf(inklongGltf);
        this.summonAssets.ayao = prepGltf(ayaoGltf);
        const isJsspsiKit = !this.combatProfile || this.combatProfile.id === 'chr_0036_jsspsi' || Boolean(this.combatProfile.summons);
        if (this.mapWalk.enabled && this.summonAssets.ayao && isJsspsiKit) {
          this._ensureAyaoCompanion();
        }
        return Boolean(this.summonAssets.phantom || this.summonAssets.inklong || this.summonAssets.ayao);
      } catch (err) {
        console.warn('Summon models load failed:', err);
        return false;
      }
    })();
    return this.summonAssets.promise;
  }

  _despawnQPhantom() {
    if (this._qLinkBeam) this._qLinkBeam.mesh.visible = false;
    if (this._qInkSeal && !this._qInkSeal.bursting) {
      this._qInkSeal.mesh.visible = false;
    }
    if (!this.qSummon) return;
    this.qSummon.mixer?.stopAllAction?.();
    this.qSummon.group?.removeFromParent?.();
    this.qSummon = null;
  }

  _ensureQLinkAndSeal() {
    if (!this.combatVfxGroup) return;
    if (!this._qLinkBeam) {
      const segs = 16;
      const vCount = (segs + 1) * 2;
      const posArr = new Float32Array(vCount * 3);
      const uvArr = new Float32Array(vCount * 2);
      const indices = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        uvArr[i * 4 + 0] = u; uvArr[i * 4 + 1] = 0;
        uvArr[i * 4 + 2] = u; uvArr[i * 4 + 3] = 1;
        if (i < segs) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setIndex(indices);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1.0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float u = vUv.x;
            float v = abs(vUv.y - 0.5) * 2.0;
            float core = exp(-v * v * 4.5);
            float pulse = 0.65 + 0.35 * sin(u * 18.0 - uTime * 11.0);
            float endFade = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
            vec3 cyan = vec3(0.18, 0.88, 0.82);
            vec3 gold = vec3(0.98, 0.80, 0.24);
            vec3 col = mix(cyan, gold, smoothstep(0.25, 0.85, pulse) * 0.65 + (1.0 - v) * 0.25);
            float alpha = core * pulse * endFade * uOpacity * 0.92;
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 26;
      this.combatVfxGroup.add(mesh);
      this._qLinkBeam = { mesh, geo, mat, segs };
    }

    if (!this._qInkSeal) {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);
      const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
      grad.addColorStop(0.0, 'rgba(250, 204, 21, 0.30)');
      grad.addColorStop(0.55, 'rgba(45, 212, 191, 0.22)');
      grad.addColorStop(0.85, 'rgba(13, 148, 136, 0.50)');
      grad.addColorStop(1.0, 'rgba(13, 148, 136, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 122, 0, Math.PI * 2);
      ctx.fill();

      // Weiqi circle rings (gold outer -> cyan inner)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(45, 212, 191, 0.88)';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 8]);
      ctx.beginPath();
      ctx.arc(128, 128, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cardinal ticks
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
        ctx.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114);
        ctx.stroke();
      }

      // Calligraphy 「止」 seal glyph in center
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
      ctx.lineWidth = 5;
      ctx.font = 'bold 88px "Microsoft YaHei", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('止', 128, 132);
      ctx.fillText('止', 128, 132);

      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      const geo = new THREE.PlaneGeometry(2.3, 2.3);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 23;
      this.combatVfxGroup.add(mesh);
      this._qInkSeal = { mesh, mat, bursting: false, burstAge: 0, age: 0 };
    }
  }

  _burstQInkSeal() {
    if (!this._qInkSeal || !this._qInkSeal.mesh.visible) return;
    this._qInkSeal.bursting = true;
    this._qInkSeal.burstAge = 0;
    const px = this._qInkSeal.mesh.position.x;
    const py = this._qInkSeal.mesh.position.y;
    const pz = this._qInkSeal.mesh.position.z;
    const geo = new THREE.PlaneGeometry(5.2, 5.2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uOpacity: { value: 1.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ang = atan(p.y, p.x);
          float rays = pow(max(0.0, 0.5 + 0.5 * sin(ang * 9.0 + r * 4.5)), 2.2);
          float wave = smoothstep(0.12, 0.0, abs(r - (0.18 + uProgress * 0.72)));
          float tendril = rays * smoothstep(0.95, 0.25, r) * smoothstep(0.08, 0.24, r);
          vec3 col = mix(vec3(0.04, 0.07, 0.11), vec3(0.18, 0.85, 0.75), wave * 0.85 + rays * 0.35);
          float a = clamp((wave * 0.85 + tendril * 0.65) * uOpacity, 0.0, 0.92);
          if (a < 0.01) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py + 0.04, pz);
    m.renderOrder = 25;
    this.combatVfxGroup.add(m);
    this.combatVfxList.push({
      mesh: m,
      age: 0,
      life: 0.48,
      updateFn: (p) => {
        mat.uniforms.uProgress.value = p;
        mat.uniforms.uOpacity.value = 1.0 - p;
      },
    });
  }

  _ensureDragonHaloAndBreath() {
    if (!this.combatVfxGroup) return;
    if (!this._dragonHalo) {
      const grp = new THREE.Group();
      grp.visible = false;
      grp.renderOrder = 25;
      const matOuter = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 1.0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vPos;
          void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vPos;
          void main() {
            float r = length(vPos.xy);
            float ang = atan(vPos.y, vPos.x);
            float fret = 0.55 + 0.45 * step(0.15, sin(ang * 12.0 + uTime * 2.5));
            float ring1 = smoothstep(0.08, 0.02, abs(r - 1.15));
            float ring2 = smoothstep(0.06, 0.015, abs(r - 0.86));
            float band = smoothstep(0.82, 0.92, r) * (1.0 - smoothstep(1.12, 1.24, r)) * fret;
            vec3 gold = vec3(1.0, 0.84, 0.30);
            vec3 jade = vec3(0.25, 0.92, 0.80);
            vec3 col = mix(gold, jade, ring2 * 0.45);
            float a = clamp((ring1 + ring2 * 0.8 + band * 0.65) * uOpacity, 0.0, 0.96);
            if (a < 0.01) discard;
            gl_FragColor = vec4(col, a);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.74, 1.28, 56), matOuter);
      grp.add(disc);
      this.combatVfxGroup.add(grp);
      this._dragonHalo = { group: grp, mat: matOuter };
    }

    if (!this._wBreathFx) {
      const grp = new THREE.Group();
      grp.visible = false;
      grp.renderOrder = 26;

      // 1. Soft Fresnel-feathered translucent golden-amber spirit breath beam
      const beamGeo = new THREE.CylinderGeometry(0.14, 0.34, 1.0, 24, 1, true);
      beamGeo.translate(0, 0.5, 0);
      beamGeo.rotateX(Math.PI / 2); // +Z points from origin to target
      const beamMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.72 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNrm = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            float fresnel = pow(abs(dot(normalize(vNrm), normalize(vView))), 1.85);
            float endFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
            float flow = 0.78 + 0.22 * sin(vUv.y * 20.0 - uTime * 16.0 + vUv.x * 6.28);
            vec3 amber = vec3(0.92, 0.58, 0.08);
            vec3 gold = vec3(1.0, 0.88, 0.42);
            vec3 col = mix(amber, gold, fresnel * 0.85) * flow;
            float a = fresnel * endFade * flow * uOpacity;
            if (a < 0.01) discard;
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);

      // 2. Soft feathered golden spirit impact cone + ground aura ring
      const coneGeo = new THREE.CylinderGeometry(0.35, 1.55, 3.6, 32, 1, true);
      coneGeo.translate(0, 1.8, 0);
      const coneMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.52 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNrm = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            float fresnel = pow(abs(dot(normalize(vNrm), normalize(vView))), 1.5);
            float vFade = smoothstep(0.0, 0.18, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.35);
            float streak = 0.75 + 0.25 * sin(vUv.x * 37.6 + uTime * 8.0);
            vec3 col = mix(vec3(0.95, 0.65, 0.12), vec3(1.0, 0.94, 0.65), fresnel * (1.0 - vUv.y));
            float a = fresnel * vFade * streak * uOpacity;
            if (a < 0.01) discard;
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.62));
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);

      const ringGeo = new THREE.PlaneGeometry(3.4, 3.4);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.75 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float r = length(vUv * 2.0 - 1.0);
            float ring = smoothstep(0.16, 0.02, abs(r - 0.66));
            float core = smoothstep(0.65, 0.0, r) * 0.45;
            vec3 col = mix(vec3(0.96, 0.64, 0.10), vec3(1.0, 0.92, 0.55), core + ring * 0.5);
            float a = (ring * 0.85 + core) * smoothstep(1.0, 0.82, r) * uOpacity;
            if (a < 0.01) discard;
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.82));
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.04;

      const targetGrp = new THREE.Group();
      targetGrp.add(coneMesh, ringMesh);
      grp.add(beamMesh, targetGrp);
      this.combatVfxGroup.add(grp);
      this._wBreathFx = {
        group: grp,
        beamMesh,
        beamMat,
        targetGrp,
        coneMat,
        ringMesh,
        ringMat,
        sparkAccum: 0,
        tmpHead: new THREE.Vector3(),
        tmpTarget: new THREE.Vector3(),
      };
    }
  }

  _spawnWInkPoolBurst(tx, tz) {
    if (!this.combatVfxGroup) return;
    const groundY = (this.bounds?.minY || 0) + 0.032;
    const poolGeo = new THREE.PlaneGeometry(7.2, 7.2);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uOpacity: { value: 1.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ang = atan(p.y, p.x);
          float splat = 0.10 * sin(ang * 7.0 + 1.2) + 0.06 * cos(ang * 13.0 - 0.8) + 0.04 * sin(ang * 19.0 + r * 6.0);
          float maxR = 0.22 + 0.68 * min(1.0, uProgress * 2.1);
          float pool = smoothstep(maxR, maxR - 0.18, r + splat * min(1.0, r * 2.2));
          float tendrils = pow(max(0.0, 0.5 + 0.5 * sin(ang * 11.0 + 0.5)), 3.0)
            * smoothstep(0.95, 0.35, r) * smoothstep(0.15, 0.42, r) * (1.0 - smoothstep(0.55, 1.0, uProgress));
          float goldRim = smoothstep(maxR - 0.01, maxR - 0.09, r + splat)
            * (1.0 - smoothstep(maxR - 0.13, maxR - 0.22, r + splat));
          vec3 inkCol = vec3(0.03, 0.05, 0.08);
          vec3 goldCol = vec3(0.96, 0.76, 0.22);
          vec3 col = mix(inkCol, goldCol, goldRim * 0.90 + tendrils * 0.35);
          float a = clamp((pool * 0.84 + tendrils * 0.68) * smoothstep(1.0, 0.86, r) * uOpacity, 0.0, 0.90);
          if (a < 0.01) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.position.set(tx, groundY, tz);
    poolMesh.renderOrder = 23;
    this.combatVfxGroup.add(poolMesh);
    this.combatVfxList.push({
      mesh: poolMesh,
      age: 0,
      life: 1.18,
      updateFn: (p) => {
        poolMat.uniforms.uProgress.value = p;
        poolMat.uniforms.uOpacity.value = p > 0.58 ? 1.0 - (p - 0.58) / 0.42 : 1.0;
      },
    });
    this._camShake.timer = 0.28;
    this._camShake.dur = 0.28;
    this._camShake.amp = 0.11;
  }

  _spawnDashAfterimage(cx, cz, yaw) {
    if (!this.combatVfxGroup) return;
    const y = (this.bounds?.minY || 0) + 0.08;
    const geo = new THREE.PlaneGeometry(1.5, 3.2);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, 1.5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uOpacity: { value: 1.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float u = abs(vUv.x - 0.5) * 2.0;
          float v = vUv.y;
          float width = mix(0.22, 0.85, sin(v * 3.14159));
          float streak = smoothstep(width, width * 0.25, u);
          float wisp = 0.72 + 0.28 * sin(v * 18.0 - uProgress * 10.0 + u * 5.0);
          float vFade = smoothstep(0.0, 0.18, v) * smoothstep(1.0, 0.75, v);
          float core = smoothstep(0.38, 0.0, u);
          vec3 col = mix(vec3(0.05, 0.09, 0.14), vec3(0.18, 0.88, 0.78), core * 0.90);
          float a = streak * vFade * wisp * uOpacity * 0.76;
          if (a < 0.01) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, y, cz);
    m.rotation.y = yaw;
    m.renderOrder = 24;
    this.combatVfxGroup.add(m);
    this.combatVfxList.push({
      mesh: m,
      age: 0,
      life: 0.36,
      updateFn: (p) => {
        mat.uniforms.uProgress.value = p;
        mat.uniforms.uOpacity.value = 1.0 - p;
        m.scale.set(1 - p * 0.3, 1, 0.9 + p * 0.35);
      },
    });
  }

  _spawnQPhantom(x, z, yaw) {
    const asset = this.summonAssets.phantom;
    if (!asset?.scene || !this.combatVfxGroup) return;
    this._despawnQPhantom();

    const group = new THREE.Group();
    group.name = 'jsspsi_q_inkphantom';
    const root = asset.scene;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1.0);
    group.add(root);

    const groundY = this.bounds?.minY || 0;
    group.position.set(x, groundY + 0.85, z);
    group.rotation.y = yaw;
    group.scale.setScalar(1.0);
    this.combatVfxGroup.add(group);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of asset.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    let state = 'idle';
    if (actions.born) {
      actions.born.reset();
      actions.born.setLoop(THREE.LoopOnce, 1);
      actions.born.clampWhenFinished = true;
      actions.born.play();
      state = 'born';
    } else if (actions.idle) {
      actions.idle.reset().setLoop(THREE.LoopRepeat).play();
    }

    this._ensureQLinkAndSeal();
    if (this._qInkSeal) {
      const hasQipan = Boolean(this.endfieldVfx?.ready);
      this._qInkSeal.mesh.position.set(x, groundY + 0.04, z);
      this._qInkSeal.mesh.scale.setScalar(hasQipan ? 0.78 : 1.0);
      this._qInkSeal.mat.color.setHex(0xffffff);
      this._qInkSeal.baseOpacity = hasQipan ? 0.44 : 0.90;
      this._qInkSeal.mat.opacity = this._qInkSeal.baseOpacity;
      this._qInkSeal.bursting = false;
      this._qInkSeal.burstAge = 0;
      this._qInkSeal.age = 0;
      this._qInkSeal.mesh.visible = true;
    }

    this.qSummon = {
      active: true,
      group,
      mixer,
      actions,
      state,
      age: 0,
      hurtAge: 0,
      hurtDur: 0.65,
      deadAge: 0,
      bornDur: (actions.born?.getClip?.().duration || 0.53) - 0.08,
      x,
      z,
      yaw,
    };
  }

  _pulseQPhantomHurt() {
    const qs = this.qSummon;
    if (!qs || qs.state === 'dead') return;
    if (this._qInkSeal) {
      this._qInkSeal.mat.color.setHex(0x5eead4);
      this._qInkSeal.mesh.scale.setScalar(1.18);
    }
    const hurtAct = qs.actions.hurt_f || qs.actions.hurt_l || qs.actions.hurt_r;
    if (hurtAct) {
      qs.state = 'hurt';
      qs.hurtAge = 0;
      qs.hurtDur = Math.max(0.45, (hurtAct.getClip?.().duration || 0.8) - 0.14);
      hurtAct.reset();
      hurtAct.setLoop(THREE.LoopOnce, 1);
      hurtAct.clampWhenFinished = true;
      hurtAct.play();
      if (qs.actions.idle?.isRunning?.()) qs.actions.idle.crossFadeTo(hurtAct, 0.08, false);
      if (qs.actions.born?.isRunning?.()) qs.actions.born.crossFadeTo(hurtAct, 0.08, false);
    }
  }

  _triggerQPhantomDead() {
    const qs = this.qSummon;
    if (!qs || qs.state === 'dead') return;
    qs.state = 'dead';
    qs.deadAge = 0;
    const deadAct = qs.actions.dead;
    if (deadAct) {
      deadAct.reset();
      deadAct.setLoop(THREE.LoopOnce, 1);
      deadAct.clampWhenFinished = true;
      deadAct.play();
      if (qs.actions.idle?.isRunning?.()) qs.actions.idle.crossFadeTo(deadAct, 0.1, false);
      if (qs.actions.born?.isRunning?.()) qs.actions.born.crossFadeTo(deadAct, 0.1, false);
    }
  }

  _despawnInklongSlot(slotName) {
    const inst = this[slotName];
    if (!inst) return;
    inst.mixer?.stopAllAction?.();
    inst.group?.removeFromParent?.();
    this[slotName] = null;
    if (!this.wSummon && !this.rSummon) {
      if (this._dragonHalo) this._dragonHalo.group.visible = false;
      if (this._wBreathFx) this._wBreathFx.group.visible = false;
    }
  }

  _spawnInklong(slotName, clipName, x, z, yaw, { scale = 1.0, life = 2.833, fadeOutDur = 0.25, targetX = null, targetZ = null } = {}) {
    const asset = this.summonAssets.inklong;
    if (!asset?.scene || !this.combatVfxGroup) return;
    // Only one dragon instance shares asset.scene at a time
    this._despawnInklongSlot('wSummon');
    this._despawnInklongSlot('rSummon');

    const group = new THREE.Group();
    group.name = `jsspsi_${slotName}_inklong`;
    const root = asset.scene;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1.0);
    group.add(root);

    const bonesByName = new Map();
    root.traverse((obj) => {
      if (obj.name) bonesByName.set(obj.name, obj);
    });

    const groundY = this.bounds?.minY || 0;
    group.position.set(x, groundY, z);
    group.rotation.y = yaw;
    group.scale.setScalar(scale);
    this.combatVfxGroup.add(group);

    const mixer = new THREE.AnimationMixer(root);
    const clip = asset.animations.find((c) => c.name === clipName) || asset.animations[0] || null;
    if (clip) {
      const act = mixer.clipAction(clip);
      act.reset();
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.play();
    }

    this._ensureDragonHaloAndBreath();

    this[slotName] = {
      active: true,
      group,
      root,
      bonesByName,
      mixer,
      age: 0,
      life,
      fadeOutDur,
      baseScale: scale,
      x,
      z,
      targetX: targetX ?? (x + Math.sin(yaw) * 3.0),
      targetZ: targetZ ?? (z + Math.cos(yaw) * 3.0),
      yaw,
      diveBurstFired: false,
    };
  }

  _despawnAyaoCompanion() {
    if (!this.ayaoCompanion) return;
    this.ayaoCompanion.mixer?.stopAllAction?.();
    this.ayaoCompanion.group?.removeFromParent?.();
    this.ayaoCompanion = null;
  }

  _ensureAyaoCompanion() {
    const isJsspsiKit = !this.combatProfile || this.combatProfile.id === 'chr_0036_jsspsi' || Boolean(this.combatProfile.summons);
    if (!isJsspsiKit) return;
    const asset = this.summonAssets.ayao;
    if (!this.mapWalk.enabled || !asset?.scene || !this.combatVfxGroup || !this.modelRoot) return;
    if (this.ayaoCompanion) return;

    const group = new THREE.Group();
    group.name = 'jsspsi_ayao_companion';
    const root = asset.scene;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1.0);
    group.add(root);

    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    const yaw = this.mapWalk.yaw || 0;
    const groundY = this.bounds?.minY || 0;
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const sx = cx + rx * 0.85 - fx * 0.35;
    const sz = cz + rz * 0.85 - fz * 0.35;

    group.position.set(sx, groundY + 1.05, sz);
    group.rotation.y = yaw;
    this.combatVfxGroup.add(group);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of asset.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }

    let state = 'idle';
    let stateTimer = 0;
    let stateDur = 0;
    if (actions.show) {
      actions.show.reset().setLoop(THREE.LoopOnce, 1);
      actions.show.clampWhenFinished = true;
      actions.show.play();
      state = 'show';
      stateDur = actions.show.getClip().duration || 1.833;
    } else if (actions.idle) {
      actions.idle.reset().setLoop(THREE.LoopRepeat).play();
    }

    this.ayaoCompanion = {
      group,
      mixer,
      actions,
      state,
      stateTimer,
      stateDur,
      activeAction: actions[state] || actions.idle || null,
      posX: sx,
      posY: groundY + 1.05,
      posZ: sz,
      yaw,
      age: 0,
      attackHold: 0,
    };
  }

  _playAyaoState(name, { loop = false, speed = 1.0, fade = 0.14 } = {}) {
    const ay = this.ayaoCompanion;
    if (!ay) return;
    const next = ay.actions[name];
    if (!next) return;
    if (ay.state === name && loop) return;
    const prev = ay.activeAction;
    next.reset();
    next.timeScale = speed;
    if (loop) {
      next.setLoop(THREE.LoopRepeat);
    } else {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, true);
    }
    ay.activeAction = next;
    ay.state = name;
    ay.stateTimer = 0;
    ay.stateDur = (next.getClip()?.duration || 1.2) / Math.max(speed, 0.1);
  }

  _triggerAyaoAttack(isHeavy = false) {
    if (!this.mapWalk.enabled) return;
    this._ensureAyaoCompanion();
    const ay = this.ayaoCompanion;
    if (!ay) return;
    if (isHeavy && ay.actions.attack_heavy) {
      this._playAyaoState('attack_heavy', { loop: false, speed: 1.35, fade: 0.08 });
      ay.attackHold = 1.65;
    } else if (ay.actions.attack_01) {
      this._playAyaoState('attack_01', { loop: false, speed: 1.25, fade: 0.08 });
      ay.attackHold = 0.92;
    }
  }

  _updateSummons(dtSec) {
    const mw = this.mapWalk;
    if (mw.qPendingSpawn) {
      mw.qPendingSpawn.delay -= dtSec;
      if (mw.qPendingSpawn.delay <= 0) {
        const sp = mw.qPendingSpawn;
        mw.qPendingSpawn = null;
        this._spawnQPhantom(sp.x, sp.z, sp.yaw);
      }
    }
    if (mw.wPendingSpawn) {
      mw.wPendingSpawn.delay -= dtSec;
      if (mw.wPendingSpawn.delay <= 0) {
        const sp = mw.wPendingSpawn;
        mw.wPendingSpawn = null;
        this._spawnInklong('wSummon', 'combo', sp.x, sp.z, sp.yaw, {
          scale: 1.0,
          life: 2.833,
          fadeOutDur: 0.25,
          targetX: sp.targetX,
          targetZ: sp.targetZ,
        });
      }
    }
    if (mw.rPendingSpawn) {
      mw.rPendingSpawn.delay -= dtSec;
      if (mw.rPendingSpawn.delay <= 0) {
        const sp = mw.rPendingSpawn;
        mw.rPendingSpawn = null;
        this._spawnInklong('rSummon', 'ult', sp.x, sp.z, sp.yaw, {
          scale: 0.56,
          life: 1.65,
          fadeOutDur: 0.25,
          targetX: sp.targetX,
          targetZ: sp.targetZ,
        });
      }
    }

    const qs = this.qSummon;
    if (qs) {
      qs.age += dtSec;
      qs.mixer?.update(dtSec);
      const groundY = this.bounds?.minY || 0;
      qs.group.position.y = groundY + 0.85 + Math.sin(qs.age * 3.1) * 0.06;

      if (qs.state === 'born' && qs.age >= qs.bornDur) {
        qs.state = 'idle';
        if (qs.actions.idle) {
          qs.actions.idle.reset().setLoop(THREE.LoopRepeat).play();
          qs.actions.born?.crossFadeTo(qs.actions.idle, 0.14, true);
        }
      } else if (qs.state === 'hurt') {
        qs.hurtAge += dtSec;
        if (qs.hurtAge >= qs.hurtDur) {
          qs.state = 'idle';
          if (qs.actions.idle) {
            qs.actions.idle.reset().setLoop(THREE.LoopRepeat).play();
            (qs.actions.hurt_f || qs.actions.hurt_l || qs.actions.hurt_r)?.crossFadeTo(qs.actions.idle, 0.14, true);
          }
        }
      }
      if (qs.state !== 'dead' && mw.qRecastTimer <= 0 && mw.skillState?.skillId !== 'q') {
        this._triggerQPhantomDead();
      }

      // Live Cyan-Gold Ink Link Beam connecting Jsspsi <-> Ink Phantom while active
      if (this._qLinkBeam && this.modelRoot) {
        if (qs.state !== 'dead') {
          const cx = this.modelRoot.position.x || 0;
          const cz = this.modelRoot.position.z || 0;
          const sx = cx, sy = groundY + 1.05, sz = cz;
          const ex = qs.x, ey = qs.group.position.y + 0.62, ez = qs.z;
          const dx = ex - sx, dz = ez - sz;
          const len = Math.max(Math.hypot(dx, dz), 0.1);
          const px = -dz / len * 0.09, pz = dx / len * 0.09;
          const posAttr = this._qLinkBeam.geo.attributes.position;
          const segs = this._qLinkBeam.segs;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const arcY = Math.sin(u * Math.PI) * 0.36;
            const mx = sx + (ex - sx) * u;
            const my = sy + (ey - sy) * u + arcY;
            const mz = sz + (ez - sz) * u;
            posAttr.setXYZ(i * 2 + 0, mx - px, my, mz - pz);
            posAttr.setXYZ(i * 2 + 1, mx + px, my, mz + pz);
          }
          posAttr.needsUpdate = true;
          this._qLinkBeam.mat.uniforms.uTime.value = qs.age;
          this._qLinkBeam.mat.uniforms.uOpacity.value = Math.min(1.0, qs.age / 0.15);
          this._qLinkBeam.mesh.visible = true;
        } else {
          this._qLinkBeam.mesh.visible = false;
        }
      }

      if (qs.state === 'dead') {
        qs.deadAge += dtSec;
        if (qs.deadAge > 0.38) {
          const s = Math.max(0.01, 1.0 - (qs.deadAge - 0.38) / 0.22);
          qs.group.scale.setScalar(s);
        }
        if (qs.deadAge >= 0.60) {
          this._despawnQPhantom();
        }
      }
    } else if (this._qLinkBeam) {
      this._qLinkBeam.mesh.visible = false;
    }

    if (this._qInkSeal && this._qInkSeal.mesh.visible) {
      const seal = this._qInkSeal;
      seal.age += dtSec;
      seal.mesh.rotation.y += dtSec * 0.65;
      if (seal.bursting) {
        seal.burstAge += dtSec;
        const p = Math.min(1, seal.burstAge / 0.42);
        seal.mesh.scale.setScalar(1.0 + p * 0.75);
        seal.mat.opacity = 0.92 * (1 - p);
        if (p >= 1) {
          seal.mesh.visible = false;
          seal.bursting = false;
        }
      } else if (!this.qSummon) {
        seal.mesh.visible = false;
      } else {
        const baseOp = seal.baseOpacity ?? 0.85;
        seal.mat.opacity = baseOp * (0.88 + 0.12 * Math.sin(seal.age * 4.5));
      }
    }

    for (const slotName of ['wSummon', 'rSummon']) {
      const ds = this[slotName];
      if (!ds) continue;
      ds.age += dtSec;
      ds.mixer?.update(dtSec);
      ds.group.updateMatrixWorld(true);
      if (ds.age > ds.life - ds.fadeOutDur) {
        const u = Math.min(1, (ds.age - (ds.life - ds.fadeOutDur)) / Math.max(ds.fadeOutDur, 0.05));
        ds.group.scale.setScalar(Math.max(0.01, ds.baseScale * (1 - u)));
      }
      if (ds.age >= ds.life) {
        this._despawnInklongSlot(slotName);
      }
    }

    // Active dragon ornamental halo & W golden breath pillar + dive ink pool
    const activeDragon = this.wSummon || this.rSummon;
    if (activeDragon && this._dragonHalo) {
      const headBone = activeDragon.bonesByName?.get('head_base_F_a_01_jnt') || activeDragon.bonesByName?.get('body_F_basert_a_01_jnt');
      if (headBone) {
        headBone.getWorldPosition(this._wBreathFx ? this._wBreathFx.tmpHead : new THREE.Vector3());
        const hp = this._wBreathFx ? this._wBreathFx.tmpHead : headBone.getWorldPosition(new THREE.Vector3());
        this._dragonHalo.group.position.set(hp.x, hp.y + 0.05, hp.z);
        this._dragonHalo.group.rotation.set(0.35, activeDragon.yaw + activeDragon.age * 1.4, 0);
        this._dragonHalo.group.scale.setScalar(activeDragon === this.rSummon ? 0.85 : 1.0);
        this._dragonHalo.mat.uniforms.uTime.value = activeDragon.age;
        const fade = activeDragon.age > activeDragon.life - activeDragon.fadeOutDur
          ? Math.max(0, (activeDragon.life - activeDragon.age) / Math.max(activeDragon.fadeOutDur, 0.05))
          : Math.min(1, activeDragon.age / 0.18);
        this._dragonHalo.mat.uniforms.uOpacity.value = fade;
        this._dragonHalo.group.visible = true;
      } else {
        this._dragonHalo.group.visible = false;
      }
    } else if (this._dragonHalo) {
      this._dragonHalo.group.visible = false;
    }

    if (this.wSummon && this._wBreathFx) {
      const ws = this.wSummon;
      const bf = this._wBreathFx;
      const groundY = this.bounds?.minY || 0;
      const headBone = ws.bonesByName?.get('head_base_F_a_01_jnt') || ws.bonesByName?.get('body_F_basert_a_01_jnt');
      if (ws.age >= 0.20 && ws.age <= 1.72 && headBone) {
        headBone.getWorldPosition(bf.tmpHead);
        bf.tmpTarget.set(ws.targetX, groundY + 0.06, ws.targetZ);
        const dist = Math.max(bf.tmpHead.distanceTo(bf.tmpTarget), 0.2);
        const rampIn = Math.min(1, (ws.age - 0.20) / 0.14);
        const climax = ws.age >= 1.38 ? (1.0 + ((ws.age - 1.38) / 0.34) * 0.75) : 1.0;

        bf.beamMesh.position.copy(bf.tmpHead);
        bf.beamMesh.lookAt(bf.tmpTarget);
        bf.beamMesh.scale.set(0.85 * climax, 0.85 * climax, dist);
        bf.beamMat.uniforms.uTime.value = ws.age;
        bf.beamMat.uniforms.uOpacity.value = 0.72 * rampIn;

        bf.targetGrp.position.set(ws.targetX, groundY, ws.targetZ);
        bf.targetGrp.scale.set(climax, 0.75 + 0.35 * climax, climax);
        bf.coneMat.uniforms.uTime.value = ws.age;
        bf.coneMat.uniforms.uOpacity.value = 0.52 * rampIn * Math.min(1.25, climax);
        bf.ringMat.uniforms.uTime.value = ws.age;
        bf.ringMat.uniforms.uOpacity.value = 0.75 * rampIn;
        bf.ringMesh.scale.setScalar((0.88 + 0.18 * Math.sin(ws.age * 16)) * climax);
        bf.group.visible = true;

        // Ground impact sparks (0.30s..1.68s)
        bf.sparkAccum += dtSec;
        if (ws.age >= 0.30 && bf.sparkAccum >= 0.065) {
          bf.sparkAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.35 + Math.random() * 1.1;
          const spMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.14, 0.45),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
          );
          const sx = ws.targetX + Math.cos(ang) * rad;
          const sz = ws.targetZ + Math.sin(ang) * rad;
          spMesh.position.set(sx, groundY + 0.12, sz);
          spMesh.rotation.y = Math.random() * Math.PI;
          spMesh.renderOrder = 26;
          this.combatVfxGroup.add(spMesh);
          this.combatVfxList.push({
            mesh: spMesh,
            age: 0,
            life: 0.35,
            updateFn: (p) => {
              spMesh.position.y = groundY + 0.12 + p * 1.35;
              spMesh.scale.setScalar(1 - p * 0.5);
              spMesh.material.opacity = 0.92 * (1 - p);
            },
          });
        }
      } else {
        bf.group.visible = false;
      }

      if (!ws.diveBurstFired && ws.age >= 1.70) {
        ws.diveBurstFired = true;
        this._spawnWInkPoolBurst(ws.targetX, ws.targetZ);
      }
    } else if (this._wBreathFx) {
      this._wBreathFx.group.visible = false;
    }

    // Update Ayao Ink-Biter floating shoulder companion
    if (mw.enabled && this.modelRoot) {
      const ay = this.ayaoCompanion;
      if (ay) {
        ay.age += dtSec;
        ay.stateTimer += dtSec;
        if (ay.attackHold > 0) ay.attackHold = Math.max(0, ay.attackHold - dtSec);
        ay.mixer?.update(dtSec);

        const cx = this.modelRoot.position.x || 0;
        const cz = this.modelRoot.position.z || 0;
        const yaw = mw.skillState ? mw.skillState.yaw : (mw.yaw || 0);
        const rx = -Math.cos(yaw);
        const rz = Math.sin(yaw);
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const groundY = this.bounds?.minY || 0;

        const lunging = ay.attackHold > 0.15;
        const sideDist = lunging ? 0.45 : 0.85;
        const fwdDist = lunging ? 0.72 : -0.35;
        const bob = Math.sin(ay.age * 2.9) * 0.055;
        const wantX = cx + rx * sideDist + fx * fwdDist;
        const wantZ = cz + rz * sideDist + fz * fwdDist;
        const wantY = groundY + (lunging ? 0.96 : 1.05) + bob;

        ay.posX = dampScalar(ay.posX, wantX, lunging ? 18.0 : 11.0, dtSec);
        ay.posY = dampScalar(ay.posY, wantY, 12.0, dtSec);
        ay.posZ = dampScalar(ay.posZ, wantZ, lunging ? 18.0 : 11.0, dtSec);
        ay.group.position.set(ay.posX, ay.posY, ay.posZ);
        const diffY = Math.atan2(Math.sin(yaw - ay.yaw), Math.cos(yaw - ay.yaw));
        ay.yaw += diffY * (1 - Math.exp(-14.0 * dtSec));
        ay.group.rotation.y = ay.yaw;

        // State transitions: attack -> walk -> walk_stop -> idle
        const isAttacking = ay.state === 'attack_01' || ay.state === 'attack_heavy';
        if (isAttacking) {
          if (ay.attackHold <= 0 || ay.stateTimer >= ay.stateDur - 0.12) {
            this._playAyaoState('idle', { loop: true, fade: 0.18 });
          }
        } else if (ay.state === 'show') {
          if (ay.stateTimer >= ay.stateDur - 0.15) {
            this._playAyaoState('idle', { loop: true, fade: 0.18 });
          }
        } else if (ay.state === 'walk_stop') {
          if (mw.currentSpeed > 0.35 && !mw.skillState) {
            this._playAyaoState('walk', { loop: true, fade: 0.14 });
          } else if (ay.stateTimer >= ay.stateDur - 0.12) {
            this._playAyaoState('idle', { loop: true, fade: 0.18 });
          }
        } else {
          const isMoving = !mw.skillState && mw.currentSpeed > 0.35;
          if (isMoving && ay.state !== 'walk') {
            this._playAyaoState('walk', { loop: true, fade: 0.14 });
          } else if (!isMoving && ay.state === 'walk') {
            if (ay.actions.walk_stop) {
              this._playAyaoState('walk_stop', { loop: false, fade: 0.12 });
            } else {
              this._playAyaoState('idle', { loop: true, fade: 0.16 });
            }
          }
        }
      }
    }
  }

  _clearWeaponTrailSamples() {
    for (const rb of [this._bladeTrail, this._brushTrail]) {
      if (!rb) continue;
      rb.samples.length = 0;
      rb.fadeTimer = 0;
      rb.mesh.visible = false;
    }
  }

  _attachWeaponToRig() {
    if (!this.modelRoot) return;
    const mw = this.mapWalk;

    if (!this.weaponFloatPivot) {
      this.weaponFloatPivot = new THREE.Group();
      this.weaponFloatPivot.name = 'jsspsi_weapon_float_pivot';
    }
    if (this.weaponFloatPivot.parent !== this.modelRoot) {
      this.modelRoot.add(this.weaponFloatPivot);
    }
    if (!this.weaponOrbitPivot) {
      this.weaponOrbitPivot = new THREE.Group();
      this.weaponOrbitPivot.name = 'jsspsi_weapon_orbit_pivot';
    }
    if (this.weaponOrbitPivot.parent !== this.modelRoot) {
      this.modelRoot.add(this.weaponOrbitPivot);
    }

    const ws = this.weaponSpec || {};
    const handMode = ws.mode === 'hand';
    const combatVisible = Boolean(mw.enabled && (!ws.showOnlyInCombat || mw.skillState || (mw.weaponHoldTimer || 0) > 0));

    if (handMode) {
      if (this.weaponMount) {
        const mBone = this.bonesByName.get(ws.mainBone || 'wep_R');
        if (mBone && this.weaponCurrentParent !== mBone) {
          mBone.add(this.weaponMount);
          this.weaponCurrentParent = mBone;
          this._clearWeaponTrailSamples();
        }
        const mp = ws.mainPos || [0, 0, 0];
        const mr = ws.mainRot || [0, 0, 0];
        this.weaponMount.position.set(mp[0], mp[1], mp[2]);
        this.weaponMount.rotation.set(mr[0], mr[1], mr[2]);
        this.weaponMount.scale.setScalar(ws.mainScale ?? 1.0);
        this.weaponMount.visible = Boolean(combatVisible && mBone);
      }
      if (this.brushMount) {
        const oBone = this.bonesByName.get(ws.offhandBone || 'wep_L');
        if (oBone && this.brushMount.parent !== oBone) {
          oBone.add(this.brushMount);
        }
        const op = ws.offhandPos || [0, 0, 0];
        const or = ws.offhandRot || [0, 0, 0];
        this.brushMount.position.set(op[0], op[1], op[2]);
        this.brushMount.rotation.set(or[0], or[1], or[2]);
        this.brushMount.scale.setScalar(ws.offhandScale ?? 1.0);
        this.brushMount.visible = Boolean(combatVisible && oBone);
      }
      return;
    }

    // 1. Mount Maobi calligraphy brush cleanly into wep_R (right hand)
    if (this.brushMount) {
      const wepR = this.bonesByName.get('wep_R');
      if (wepR && this.brushMount.parent !== wepR) {
        wepR.add(this.brushMount);
      }
      this.brushMount.position.set(0, -0.09, 0);
      this.brushMount.rotation.set(-Math.PI / 2, 0, 0);
      this.brushMount.scale.setScalar(1.15);
      this.brushMount.visible = Boolean(mw.enabled && wepR);
    }

    // 2. Signature Claymore (wpn_claym_0018_refined): telekinetically controlled, NEVER gripped in hand!
    if (!this.weaponMount) return;
    let targetParent = this.weaponFloatPivot;
    let localPos = [0, 0, 0];
    let localRot = [0, 0, 0];

    if (mw.skillState) {
      const wepL = this.bonesByName.get('wep_L');
      const wepDist = wepL ? wepL.position.length() : 0;
      if (mw.skillState.skillId !== 'r' && wepDist > 0.18 && wepDist < 3.5) {
        // Real Endfield telekinetic orbit path along animated wep_L bone
        targetParent = wepL;
      } else if (mw.skillState.skillId === 'attack') {
        targetParent = this.weaponOrbitPivot;
      }
    }

    if (this.weaponCurrentParent !== targetParent) {
      targetParent.add(this.weaponMount);
      this.weaponCurrentParent = targetParent;
      this._clearWeaponTrailSamples();
    }
    this.weaponMount.position.set(localPos[0], localPos[1], localPos[2]);
    this.weaponMount.rotation.set(localRot[0], localRot[1], localRot[2]);
    this.weaponMount.scale.setScalar(1.0);
    this.weaponMount.visible = Boolean(mw.enabled);
  }

  _updateWeaponFlightAndTrail(dtSec, nowMs) {
    if (!this.modelRoot) return;
    const mw = this.mapWalk;
    const ws = this.weaponSpec || {};

    if (ws.mode === 'hand') {
      const combatVisible = Boolean(mw.enabled && (!ws.showOnlyInCombat || mw.skillState || (mw.weaponHoldTimer || 0) > 0));
      if (this.weaponMount) {
        const mBone = this.bonesByName.get(ws.mainBone || 'wep_R');
        if (mBone && this.weaponCurrentParent !== mBone) {
          mBone.add(this.weaponMount);
          this.weaponCurrentParent = mBone;
          this._clearWeaponTrailSamples();
        }
        this.weaponMount.visible = Boolean(combatVisible && mBone);
      }
      if (this.brushMount) {
        const oBone = this.bonesByName.get(ws.offhandBone || 'wep_L');
        if (oBone && this.brushMount.parent !== oBone) {
          oBone.add(this.brushMount);
        }
        this.brushMount.visible = Boolean(combatVisible && oBone);
      }
      this._clearWeaponTrailSamples();
      return;
    }

    // 1. Floating idle levitation diagonally behind her back (tip angled cleanly downward-outward)
    if (this.weaponFloatPivot) {
      const bob = Math.sin(nowMs * 0.0026) * 0.045;
      this.weaponFloatPivot.position.set(-0.34, 1.44 + bob, -0.46);
      this.weaponFloatPivot.rotation.set(0.18, 0.22, -2.52 + Math.sin(nowMs * 0.0017) * 0.04);
    }

    // 2. Active skill attachment + orbital slash arc ONLY during Basic Attacks if wep_L isn't launched out
    let swordSwingActive = false;
    if (this.weaponMount) {
      if (mw.skillState) {
        const s = mw.skillState;
        const wepL = this.bonesByName.get('wep_L');
        const wepDist = wepL ? wepL.position.length() : 0;
        const usesWepL = Boolean(s.skillId !== 'r' && wepDist > 0.18 && wepDist < 3.5);
        const usesOrbit = !usesWepL && s.skillId === 'attack';
        swordSwingActive = usesWepL || usesOrbit;
        const wantParent = usesWepL ? wepL : (usesOrbit ? this.weaponOrbitPivot : this.weaponFloatPivot);
        if (this.weaponCurrentParent !== wantParent && wantParent) {
          wantParent.add(this.weaponMount);
          this.weaponCurrentParent = wantParent;
          this.weaponMount.position.set(0, 0, 0);
          this.weaponMount.rotation.set(0, 0, 0);
          this._clearWeaponTrailSamples();
        }
        if (usesOrbit && this.weaponOrbitPivot) {
          const p = THREE.MathUtils.clamp(s.t / Math.max(s.cancelAt + 0.12, 0.25), 0, 1);
          const sweep = -1.35 + p * 2.75;
          const r = 1.45;
          const dir = (s.stageIndex % 2 === 1) ? -sweep : sweep;
          this.weaponOrbitPivot.position.set(
            Math.sin(dir) * r,
            1.02 + Math.sin(p * Math.PI) * 0.28,
            Math.cos(dir) * r
          );
          this.weaponOrbitPivot.rotation.set(Math.PI / 2 - (s.tilt || 0) * 0.65, dir, (s.stageIndex % 2 === 1) ? -1.1 : 1.1);
        }
      } else if (this.weaponCurrentParent !== this.weaponFloatPivot && this.weaponFloatPivot) {
        this.weaponFloatPivot.add(this.weaponMount);
        this.weaponCurrentParent = this.weaponFloatPivot;
        this.weaponMount.position.set(0, 0, 0);
        this.weaponMount.rotation.set(0, 0, 0);
        this._clearWeaponTrailSamples();
      }
      this.weaponMount.visible = Boolean(mw.enabled);
    }
    if (this.brushMount) {
      this.brushMount.visible = Boolean(mw.enabled && this.bonesByName.get('wep_R'));
    }

    // 3. Fallback procedural blade/brush ribbon ONLY when Endfield VFX isn't driving real curved weapon trails
    this._ensureBladeTrailMesh();
    const trailActive = Boolean(
      mw.enabled
      && mw.skillState
      && !mw.skillState.efScheduled
      && mw.skillState.skillId !== 'e'
      && mw.skillState.t <= mw.skillState.cancelAt + 0.34
    );
    if (trailActive) {
      this.modelRoot.updateMatrixWorld(true);
    }

    const stepRibbon = (rb, active, objMount, baseLocal, tipLocal, fadeDur, mainHex, coreHex, baseOpacity) => {
      if (!rb) return;
      if (active && objMount?.visible) {
        rb.tmpBase.set(baseLocal[0], baseLocal[1], baseLocal[2]).applyMatrix4(objMount.matrixWorld);
        rb.tmpTip.set(tipLocal[0], tipLocal[1], tipLocal[2]).applyMatrix4(objMount.matrixWorld);
        rb.samples.unshift({ base: rb.tmpBase.clone(), tip: rb.tmpTip.clone() });
        if (rb.samples.length > rb.segs + 1) rb.samples.pop();
        rb.fadeTimer = fadeDur;
        rb.mat.uniforms.uColor.value.setHex(mainHex);
        rb.mat.uniforms.uCoreColor.value.setHex(coreHex);
      } else if (rb.fadeTimer > 0) {
        rb.fadeTimer = Math.max(0, rb.fadeTimer - dtSec);
        if (rb.fadeTimer <= 0) rb.samples.length = 0;
      }

      if (rb.samples.length >= 2 && rb.fadeTimer > 0) {
        const posAttr = rb.geo.attributes.position;
        const count = rb.samples.length;
        for (let i = 0; i <= rb.segs; i++) {
          const sIdx = Math.min(i, count - 1);
          const smp = rb.samples[sIdx];
          const taper = 1 - (i / rb.segs) * 0.88;
          const bx = smp.tip.x + (smp.base.x - smp.tip.x) * taper;
          const by = smp.tip.y + (smp.base.y - smp.tip.y) * taper;
          const bz = smp.tip.z + (smp.base.z - smp.tip.z) * taper;
          posAttr.setXYZ(i * 2 + 0, bx, by, bz);
          posAttr.setXYZ(i * 2 + 1, smp.tip.x, smp.tip.y, smp.tip.z);
        }
        posAttr.needsUpdate = true;
        rb.mat.uniforms.uOpacity.value = baseOpacity * Math.min(rb.fadeTimer / fadeDur, 1);
        rb.mesh.visible = true;
      } else {
        rb.mesh.visible = false;
      }
    };

    const sColor = mw.skillState?.color || 0x0d9488;
    const sCore = mw.skillState?.coreColor || 0x2dd4bf;
    stepRibbon(this._bladeTrail, trailActive && swordSwingActive, this.weaponMount, [0, 0.22, 0], [0, 1.56, 0], 0.36, sColor, sCore, 0.92);
    stepRibbon(this._brushTrail, trailActive, this.brushMount, [0, 0, 0.12], [0, 0, 0.32], 0.32, 0x0f172a, sCore, 0.88);
  }

  setSkillClips(skillEntries, { replace = false } = {}) {
    if (replace) this.mapWalk.skillClips = {};
    if (!skillEntries || typeof skillEntries !== 'object') return;
    for (const [clipId, entry] of Object.entries(skillEntries)) {
      if (!entry || !entry.meta || !entry.buf) continue;
      const pm = this._parsePackedTracks(entry.meta, entry.buf);
      if (!pm) continue;
      const bipPos = pm.bindings.find((b) => b.bone.name === 'Bip001' && b.prop === 'position') || null;
      pm.bipPosBinding = bipPos;
      pm.bipStartX = bipPos && bipPos.values.length >= 3 ? bipPos.values[0] : 0;
      pm.bipStartZ = bipPos && bipPos.values.length >= 3 ? bipPos.values[2] : 0;
      this.mapWalk.skillClips[clipId] = pm;
    }
  }

  resetMapWalkCombat() {
    const mw = this.mapWalk;
    mw.skillState = null;
    mw.aimState = null;
    mw.cooldowns = { attack: 0, q: 0, w: 0, e: 0, r: 0 };
    mw.comboStep = 0;
    mw.comboResetTimer = 0;
    mw.qComboStep = 0;
    mw.qRecastTimer = 0;
    mw.qPendingSpawn = null;
    mw.wPendingSpawn = null;
    mw.rPendingSpawn = null;
    mw.weaponHoldTimer = 0;
    this._despawnQPhantom();
    if (this._qInkSeal) {
      this._qInkSeal.mesh.visible = false;
      this._qInkSeal.bursting = false;
    }
    this._despawnInklongSlot('wSummon');
    this._despawnInklongSlot('rSummon');
    this._despawnAyaoCompanion();
    mw.cursorSteer = { active: false, x: 0, z: 0 };
    mw.moveVec = { active: false, dx: 0, dz: 0 };
    mw.arrowKeys = { up: false, down: false, left: false, right: false };
    mw.arrowSteering = false;
    if (this.aimTelegraphGroup) this.aimTelegraphGroup.visible = false;
    this._clearCombatVfx();
    this.endfieldVfx?.clear();
    if (this._bladeTrail) {
      this._bladeTrail.samples.length = 0;
      this._bladeTrail.fadeTimer = 0;
      this._bladeTrail.mesh.visible = false;
    }
    if (this._brushTrail) {
      this._brushTrail.samples.length = 0;
      this._brushTrail.fadeTimer = 0;
      this._brushTrail.mesh.visible = false;
    }
    this._camShake.timer = 0;
    this._camShake.amp = 0;
    this.controller3c?.reset?.();
    if (this.modelRoot) this.modelRoot.rotation.z = 0;
    this._attachWeaponToRig();
    if (this.weaponMount && !mw.enabled) this.weaponMount.visible = false;
    if (this.brushMount && !mw.enabled) this.brushMount.visible = false;
  }

  _getSkillReachCfg(skillId, stageIndex = 0) {
    const profSk = this.combatProfile?.skills?.[skillId];
    if (profSk) {
      const stages = profSk.stages || [];
      const st = stages[Math.min(stages.length - 1, Math.max(0, stageIndex))] || stages[0] || {};
      const minR = profSk.rangeMin ?? 1.0;
      const maxR = st.range ?? profSk.rangeMax ?? 6.0;
      const defaultDist = Number((minR + (maxR - minR) * 0.55).toFixed(2));
      return { minR, maxR, defaultDist };
    }
    if (skillId === 'attack') return { minR: 1.0, maxR: 4.0, defaultDist: 2.5 };
    if (skillId === 'q') return { minR: 1.4, maxR: 6.0, defaultDist: 3.6 };
    if (skillId === 'w') return { minR: 1.8, maxR: 8.0, defaultDist: 4.8 };
    if (skillId === 'e') return { minR: 1.8, maxR: 5.5, defaultDist: 4.0 };
    if (skillId === 'r') return { minR: 0.0, maxR: 10.0, defaultDist: 5.0 };
    return { minR: 1.4, maxR: 6.0, defaultDist: 3.6 };
  }

  _getSkillSpec(skillId) {
    const mw = this.mapWalk;
    const profSk = this.combatProfile?.skills?.[skillId];
    if (profSk && Array.isArray(profSk.stages) && profSk.stages.length > 0) {
      const stages = profSk.stages;
      let idx = 0;
      if (skillId === 'attack') {
        idx = Math.max(0, Math.min(stages.length - 1, mw.comboStep || 0));
      } else if (skillId === 'q' && stages.length > 1) {
        idx = (mw.qRecastTimer || 0) > 0 ? Math.max(0, Math.min(stages.length - 1, mw.qComboStep || 0)) : 0;
      }
      const st = stages[idx] || stages[0];
      const shape = profSk.aimShape || 'line';
      const aimType = shape === 'circle' ? 'aoe' : (shape === 'cone' ? 'cone' : 'line');
      return {
        skillId,
        stageIndex: idx,
        clipId: st.clipId,
        dur: st.dur || 1.0,
        cancelAt: st.cancelAt ?? Math.max(0.25, (st.dur || 1.0) * 0.6),
        hitAt: st.hitAt ?? 0.2,
        vfx: st.vfx || (shape === 'circle' ? 'burst' : (skillId === 'e' ? 'dash' : 'slash')),
        range: st.range ?? profSk.rangeMax ?? 6.0,
        width: st.width ?? 1.25,
        arcDeg: st.arcDeg ?? 120,
        radius: st.radius ?? profSk.radius ?? 3.4,
        outerRadius: st.range ?? profSk.rangeMax ?? 10.0,
        tilt: st.tilt || 0,
        dashDist: st.dashDist || 0,
        shakeAmp: st.shakeAmp || 0,
        shakeDur: st.shakeDur || 0,
        color: st.color ?? profSk.color ?? 0x0ea5e9,
        coreColor: st.coreColor ?? profSk.coreColor ?? 0x67e8f9,
        aimType,
        cd: st.cd ?? profSk.cd ?? 1.0,
        projectile: Boolean(st.projectile),
        muzzleBone: st.muzzleBone || 'wep_R',
        boltColor: st.boltColor ?? profSk.coreColor ?? 0x38bdf8,
      };
    }
    if (skillId === 'attack') {
      const stages = [
        { clipId: 'si_005', dur: 1.20, cancelAt: 0.34, hitAt: 0.08, vfx: 'slash', range: 4.0, arcDeg: 122, tilt: -0.34, color: 0x0d9488, coreColor: 0x2dd4bf, dashDist: 0 },
        { clipId: 'si_006', dur: 1.26, cancelAt: 0.38, hitAt: 0.08, vfx: 'slash', range: 4.0, arcDeg: 128, tilt: 0.36, color: 0x0284c7, coreColor: 0x38bdf8, dashDist: 0 },
        { clipId: 'si_007', dur: 1.32, cancelAt: 0.42, hitAt: 0.10, vfx: 'slash', range: 4.0, arcDeg: 138, tilt: -0.22, color: 0x0f766e, coreColor: 0x5eead4, dashDist: 0 },
        { clipId: 'si_008', dur: 1.75, cancelAt: 0.54, hitAt: 0.14, vfx: 'slash', range: 4.0, arcDeg: 145, tilt: 0.42, doubleCross: true, color: 0x0369a1, coreColor: 0x67e8f9, dashDist: 0 },
        { clipId: 'si_011', dur: 2.15, cancelAt: 0.76, hitAt: 0.66, vfx: 'slam',  range: 4.0, arcDeg: 160, tilt: 0.0, heavySlam: true, shakeAmp: 0.085, shakeDur: 0.22, color: 0xd97706, coreColor: 0xfacc15, dashDist: 0 },
      ];
      const idx = Math.max(0, Math.min(4, mw.comboStep || 0));
      return { ...stages[idx], skillId, stageIndex: idx, aimType: 'cone', cd: 0.34 };
    }
    if (skillId === 'q') {
      const st = (mw.qRecastTimer || 0) > 0 ? Math.max(0, Math.min(2, mw.qComboStep || 0)) : 0;
      if (st === 0) {
        return { skillId, stageIndex: 0, clipId: 'si_014', dur: 1.65, cancelAt: 0.68, hitAt: 0.28, vfx: 'cleave', range: 6.0, width: 1.25, tilt: -0.18, dashDist: 0, color: 0x0ea5e9, coreColor: 0x2dd4bf, aimType: 'line', cd: 0.35 };
      }
      if (st === 1) {
        return { skillId, stageIndex: 1, clipId: 'si_015', dur: 1.55, cancelAt: 0.62, hitAt: 0.16, vfx: 'burst', range: 6.0, width: 1.35, tilt: 0.18, dashDist: 0, shakeAmp: 0.05, shakeDur: 0.16, color: 0x0284c7, coreColor: 0x38bdf8, aimType: 'line', cd: 0.35 };
      }
      return { skillId, stageIndex: 2, clipId: 'si_014', dur: 1.75, cancelAt: 0.66, hitAt: 0.14, vfx: 'burst', range: 6.0, width: 1.55, tilt: -0.15, dashDist: 0, shakeAmp: 0.08, shakeDur: 0.22, color: 0x0d9488, coreColor: 0xfacc15, aimType: 'line', cd: 5.5 };
    }
    if (skillId === 'w') {
      return { skillId, stageIndex: 0, clipId: 'si_012', dur: 2.85, cancelAt: 1.25, hitAt: 0.25, vfx: 'shockwave', range: 8.0, arcDeg: 145, tilt: 0.1, dashDist: 0, shakeAmp: 0.10, shakeDur: 0.26, color: 0xd97706, coreColor: 0xfacc15, aimType: 'cone', cd: 8.5 };
    }
    if (skillId === 'e') {
      return { skillId, stageIndex: 0, clipId: '3c_dash', dur: 0.54, cancelAt: 0.32, hitAt: 0.03, vfx: 'dash', range: 5.5, width: 1.0, tilt: 0, dashDist: 4.0, color: 0x10b981, coreColor: 0x6ee7b7, aimType: 'line', cd: 4.0 };
    }
    if (skillId === 'r') {
      return { skillId, stageIndex: 0, clipId: 'si_017', dur: 4.55, cancelAt: 2.35, hitAt: 2.05, vfx: 'ult', outerRadius: 10.0, radius: 4.0, tilt: 0, dashDist: 0, shakeAmp: 0.14, shakeDur: 0.34, color: 0x0d9488, coreColor: 0xfacc15, aimType: 'aoe', cd: 16.0 };
    }
    return null;
  }

  _raycastGroundPoint(clientX, clientY) {
    const cvs = this.renderer?.domElement;
    if (!this.camera || !cvs) return null;
    const rect = cvs.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._combatRaycaster.setFromCamera(ndc, this.camera);
    this._combatPlane.constant = -(this.bounds?.minY || 0);
    const out = this._combatRaycaster.ray.intersectPlane(this._combatPlane, this._combatVec);
    return out ? { x: out.x, z: out.z } : null;
  }

  _stickToWorldDir(nx, ny) {
    const cam = this.perspCamera || this.camera;
    if (!cam) return { dx: nx, dz: ny };
    cam.getWorldDirection(this._combatDirFwd);
    this._combatDirFwd.y = 0;
    if (this._combatDirFwd.lengthSq() < 1e-6) this._combatDirFwd.set(0, 0, -1);
    else this._combatDirFwd.normalize();
    this._combatDirRight.set(-this._combatDirFwd.z, 0, this._combatDirFwd.x);
    const dx = this._combatDirRight.x * nx - this._combatDirFwd.x * ny;
    const dz = this._combatDirRight.z * nx - this._combatDirFwd.z * ny;
    const len = Math.hypot(dx, dz);
    return len > 1e-4 ? { dx: dx / len, dz: dz / len } : { dx: Math.sin(this.mapWalk.yaw), dz: Math.cos(this.mapWalk.yaw) };
  }

  startSkillAim(skillId, source = 'key', clientX = null, clientY = null) {
    const mw = this.mapWalk;
    if (!mw.enabled || !this.modelRoot) return false;
    if ((mw.cooldowns[skillId] || 0) > 0.02) return false;
    const spec = this._getSkillSpec(skillId);
    if (!spec) return false;

    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    const fy = mw.yaw || 0;
    const reach = this._getSkillReachCfg(skillId, spec.stageIndex || 0);
    const initPt = this._resolveSkillTargetPos(skillId, cx, cz, fy, null, spec.stageIndex || 0);
    mw.aimState = {
      skillId,
      stageIndex: spec.stageIndex || 0,
      source,
      aimType: spec.aimType,
      minRange: reach.minR,
      defaultDist: reach.defaultDist,
      maxRange: reach.maxR,
      range: spec.range || reach.maxR,
      width: spec.width || 1.2,
      arcDeg: spec.arcDeg || 120,
      outerRadius: spec.outerRadius || reach.maxR,
      aoeRadius: spec.radius || 3.4,
      color: spec.color,
      yaw: fy,
      targetX: initPt.x,
      targetZ: initPt.z,
      canceled: false,
      startMs: performance.now(),
    };
    if (clientX != null && clientY != null) {
      this.updateSkillAimFromClient(clientX, clientY);
    } else if (source === 'key' && mw.cursorValid && mw.lastCursorX != null) {
      this.updateSkillAimFromClient(mw.lastCursorX, mw.lastCursorY);
    }
    this._updateAimTelegraphVisual(performance.now());
    this._notifyMapWalkHudNow();
    return true;
  }

  updateSkillAimFromClient(clientX, clientY) {
    const mw = this.mapWalk;
    const aim = mw.aimState;
    if (!aim || !this.modelRoot) return;
    const hit = this._raycastGroundPoint(clientX, clientY);
    if (!hit) return;
    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    const vx = hit.x - cx;
    const vz = hit.z - cz;
    const dist = Math.hypot(vx, vz);
    if (dist > 0.08) {
      aim.yaw = Math.atan2(vx, vz);
    }
    const minR = aim.minRange ?? 0;
    const maxR = aim.maxRange ?? aim.outerRadius ?? aim.range ?? 3.4;
    if (aim.aimType === 'aoe') {
      const r = THREE.MathUtils.clamp(dist, minR, maxR);
      const nx = dist > 1e-4 ? vx / dist : Math.sin(aim.yaw);
      const nz = dist > 1e-4 ? vz / dist : Math.cos(aim.yaw);
      const snapped = this._snapToWalkable(cx + nx * r, cz + nz * r);
      aim.targetX = snapped.x;
      aim.targetZ = snapped.z;
    } else {
      const r = dist > 0.08 ? THREE.MathUtils.clamp(dist, minR, maxR) : (aim.defaultDist ?? minR);
      const snapped = this._snapToWalkable(cx + Math.sin(aim.yaw) * r, cz + Math.cos(aim.yaw) * r);
      aim.targetX = snapped.x;
      aim.targetZ = snapped.z;
    }
  }

  updateSkillAimFromStick(nx, ny, canceled = false) {
    const mw = this.mapWalk;
    const aim = mw.aimState;
    if (!aim || !this.modelRoot) return;
    aim.canceled = Boolean(canceled);
    const mag = Math.hypot(nx, ny);
    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    if (mag > 0.08) {
      const dir = this._stickToWorldDir(nx, ny);
      aim.yaw = Math.atan2(dir.dx, dir.dz);
      const minR = aim.minRange ?? 0;
      const maxR = aim.maxRange ?? aim.outerRadius ?? aim.range ?? 3.4;
      const dist = THREE.MathUtils.lerp(minR, maxR, THREE.MathUtils.clamp(mag, 0, 1));
      const snapped = this._snapToWalkable(cx + dir.dx * dist, cz + dir.dz * dist);
      aim.targetX = snapped.x;
      aim.targetZ = snapped.z;
    }
    this._notifyMapWalkHudThrottled(40);
  }

  cancelSkillAim() {
    if (!this.mapWalk.aimState) return false;
    this.mapWalk.aimState = null;
    if (this.aimTelegraphGroup) this.aimTelegraphGroup.visible = false;
    this._notifyMapWalkHudNow();
    return true;
  }

  stopMapWalk() {
    const mw = this.mapWalk;
    if (!mw.enabled) return false;
    mw.waypoints.length = 0;
    mw.moving = false;
    mw.steering = false;
    mw.arrowSteering = false;
    mw.sprintLatch = false;
    mw.currentSpeed = 0;
    mw.cursorSteer = { active: false, x: 0, z: 0 };
    mw.moveVec = { active: false, dx: 0, dz: 0 };
    if (this.modelRoot) {
      mw.targetPos.set(this.modelRoot.position.x || 0, 0, this.modelRoot.position.z || 0);
    }
    if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
    if (this.walkPathLine) this.walkPathLine.visible = false;
    this._notifyMapWalkHudNow();
    return true;
  }

  _resolveSkillTargetPos(skillId, cx, cz, yaw, rawDist = null, stageIndex = 0) {
    const { minR, maxR, defaultDist } = this._getSkillReachCfg(skillId, stageIndex);
    const r = rawDist == null
      ? defaultDist
      : THREE.MathUtils.clamp(rawDist, minR, maxR);
    return this._snapToWalkable(cx + Math.sin(yaw) * r, cz + Math.cos(yaw) * r);
  }

  commitSkillAim(optClientX = null, optClientY = null, { autoAim = false } = {}) {
    const mw = this.mapWalk;
    const aim = mw.aimState;
    if (!aim) return false;
    if (aim.canceled) {
      this.cancelSkillAim();
      return false;
    }
    if (optClientX != null && optClientY != null && !autoAim) {
      this.updateSkillAimFromClient(optClientX, optClientY);
    }
    const { skillId, stageIndex, source } = aim;
    let yaw = aim.yaw;
    let targetX = aim.targetX;
    let targetZ = aim.targetZ;
    const cx = this.modelRoot?.position.x || 0;
    const cz = this.modelRoot?.position.z || 0;
    if (autoAim) {
      if (source === 'button' || !mw.cursorValid) {
        yaw = mw.yaw || 0;
        const snapped = this._resolveSkillTargetPos(skillId, cx, cz, yaw, null, stageIndex || 0);
        targetX = snapped.x;
        targetZ = snapped.z;
      } else if (mw.lastCursorX != null) {
        this.updateSkillAimFromClient(mw.lastCursorX, mw.lastCursorY);
        yaw = aim.yaw;
        targetX = aim.targetX;
        targetZ = aim.targetZ;
      }
    } else {
      const d = Math.hypot(targetX - cx, targetZ - cz);
      const snapped = this._resolveSkillTargetPos(skillId, cx, cz, yaw, d, stageIndex || 0);
      targetX = snapped.x;
      targetZ = snapped.z;
    }
    mw.aimState = null;
    if (this.aimTelegraphGroup) this.aimTelegraphGroup.visible = false;
    return this._executeSkill(skillId, yaw, targetX, targetZ);
  }

  triggerSkill(skillId, { clientX = null, clientY = null, autoAim = true, stickNx = null, stickNy = null } = {}) {
    const mw = this.mapWalk;
    if (!mw.enabled || !this.modelRoot) return false;
    if ((mw.cooldowns[skillId] || 0) > 0.02) return false;
    const spec = this._getSkillSpec(skillId);
    const stageIdx = spec?.stageIndex || 0;
    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    let yaw = mw.yaw || 0;
    const defPt = this._resolveSkillTargetPos(skillId, cx, cz, yaw, null, stageIdx);
    let targetX = defPt.x;
    let targetZ = defPt.z;

    if (stickNx != null && stickNy != null && Math.hypot(stickNx, stickNy) > 0.08) {
      const dir = this._stickToWorldDir(stickNx, stickNy);
      yaw = Math.atan2(dir.dx, dir.dz);
      const { minR, maxR } = this._getSkillReachCfg(skillId, stageIdx);
      const dist = THREE.MathUtils.lerp(minR, maxR, THREE.MathUtils.clamp(Math.hypot(stickNx, stickNy), 0, 1));
      const snapped = this._resolveSkillTargetPos(skillId, cx, cz, yaw, dist, stageIdx);
      targetX = snapped.x;
      targetZ = snapped.z;
    } else if (!autoAim && clientX != null && clientY != null) {
      const hit = this._raycastGroundPoint(clientX, clientY);
      if (hit) {
        const vx = hit.x - cx;
        const vz = hit.z - cz;
        const d = Math.hypot(vx, vz);
        if (d > 0.08) yaw = Math.atan2(vx, vz);
        const snapped = this._resolveSkillTargetPos(skillId, cx, cz, yaw, d, stageIdx);
        targetX = snapped.x;
        targetZ = snapped.z;
      }
    } else if (mw.cursorValid && mw.lastCursorX != null && clientX == null) {
      const hit = this._raycastGroundPoint(mw.lastCursorX, mw.lastCursorY);
      if (hit) {
        const vx = hit.x - cx;
        const vz = hit.z - cz;
        const d = Math.hypot(vx, vz);
        if (d > 0.08) yaw = Math.atan2(vx, vz);
        const snapped = this._resolveSkillTargetPos(skillId, cx, cz, yaw, d, stageIdx);
        targetX = snapped.x;
        targetZ = snapped.z;
      }
    }
    return this._executeSkill(skillId, yaw, targetX, targetZ);
  }

  _executeSkill(skillId, yaw, targetX, targetZ) {
    const mw = this.mapWalk;
    const spec = this._getSkillSpec(skillId);
    if (!spec || !this.modelRoot) return false;
    const clip = mw.skillClips[spec.clipId] || null;
    if (!clip) {
      this.callbacks?.onSkillClipMissing?.(skillId, spec.clipId);
      return false;
    }

    mw.yaw = yaw;
    this.modelRoot.rotation.y = yaw;
    mw.waypoints.length = 0;
    mw.moving = false;
    mw.currentSpeed = 0;
    if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
    if (this.walkPathLine) this.walkPathLine.visible = false;

    const isJsspsiKit = !this.combatProfile || this.combatProfile.id === 'chr_0036_jsspsi' || Boolean(this.combatProfile.summons);
    const atkStages = this.combatProfile?.skills?.attack?.stages?.length || 5;
    const qStages = this.combatProfile?.skills?.q?.stages?.length || (isJsspsiKit ? 3 : 1);

    if (skillId === 'attack') {
      mw.cooldowns.attack = spec.cd;
      mw.comboStep = (spec.stageIndex + 1) % atkStages;
      mw.comboResetTimer = 2.6;
      if (isJsspsiKit) this._triggerAyaoAttack(spec.stageIndex === 4);
    } else if (skillId === 'q') {
      if (qStages > 1 && spec.stageIndex < qStages - 1) {
        mw.cooldowns.q = 0.35;
        mw.qComboStep = spec.stageIndex + 1;
        mw.qRecastTimer = 4.8;
      } else {
        mw.cooldowns.q = spec.cd;
        mw.qComboStep = 0;
        mw.qRecastTimer = 0;
      }
    } else {
      mw.cooldowns[skillId] = spec.cd;
    }

    mw.weaponHoldTimer = Math.max(mw.weaponHoldTimer || 0, spec.dur + 2.6);
    this._clearWeaponTrailSamples();
    this._attachWeaponToRig();

    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    const rawDist = Math.hypot(targetX - cx, targetZ - cz);
    const hitPos = this._resolveSkillTargetPos(skillId, cx, cz, yaw, rawDist, spec.stageIndex);
    const targetDist = Math.hypot(hitPos.x - cx, hitPos.z - cz);
    const actualDashDist = skillId === 'e' ? targetDist : (spec.dashDist || 0);
    let bipMinZ = -0.15;
    let bipMaxZ = 0.35;
    if (skillId === 'q') {
      if (spec.stageIndex === 1) { bipMinZ = -0.45; bipMaxZ = 0.25; }
      else { bipMinZ = 0.0; bipMaxZ = Math.min(0.55, targetDist * 0.35); }
    } else if (skillId === 'w') {
      bipMinZ = -0.25; bipMaxZ = 0.35;
    } else if (skillId === 'r') {
      bipMinZ = -0.25; bipMaxZ = 0.25;
    }
    mw.skillState = {
      skillId,
      stageIndex: spec.stageIndex,
      clip,
      dur: spec.dur,
      cancelAt: spec.cancelAt,
      hitAt: spec.hitAt,
      vfx: spec.vfx,
      range: spec.range || spec.radius || 3.4,
      arcDeg: spec.arcDeg || 125,
      tilt: spec.tilt || 0,
      doubleCross: Boolean(spec.doubleCross),
      heavySlam: Boolean(spec.heavySlam),
      dashDist: actualDashDist,
      dashApplied: 0,
      bipAppliedZ: 0,
      bipMinZ,
      bipMaxZ,
      startX: cx,
      startZ: cz,
      shakeAmp: spec.shakeAmp || 0,
      shakeDur: spec.shakeDur || 0,
      color: spec.color,
      coreColor: spec.coreColor || 0x5eead4,
      yaw,
      t: 0,
      prevT: 0,
      vfxTriggered: false,
      hitX: hitPos.x,
      hitZ: hitPos.z,
    };

    if (skillId === 'r' && !this.endfieldVfx?.ready) {
      this._spawnCombatVfx('ult_tele', hitPos.x, hitPos.z, yaw, spec.color, spec.radius || 4.0);
    }

    let forwardX = hitPos.x;
    let forwardZ = hitPos.z;
    if (isJsspsiKit) {
      if (skillId === 'q') {
        if (spec.stageIndex === 0) {
          forwardX = hitPos.x;
          forwardZ = hitPos.z;
          mw.qPendingSpawn = { x: hitPos.x, z: hitPos.z, yaw, delay: 0.26 };
        } else if (spec.stageIndex === 1) {
          const qx = this.qSummon?.x ?? mw.qPendingSpawn?.x ?? forwardX;
          const qz = this.qSummon?.z ?? mw.qPendingSpawn?.z ?? forwardZ;
          forwardX = qx;
          forwardZ = qz;
          mw.skillState.hitX = qx;
          mw.skillState.hitZ = qz;
          this._pulseQPhantomHurt();
        } else {
          const qx = this.qSummon?.x ?? mw.qPendingSpawn?.x ?? forwardX;
          const qz = this.qSummon?.z ?? mw.qPendingSpawn?.z ?? forwardZ;
          forwardX = qx;
          forwardZ = qz;
          mw.skillState.hitX = qx;
          mw.skillState.hitZ = qz;
          mw.qPendingSpawn = null;
          this._burstQInkSeal();
          this._triggerQPhantomDead();
        }
      } else if (skillId === 'w') {
        // combo_skill body_F_basert hovers at local (+1.45, +0.55) under rotation.y=yaw -> compensate so dragon arcs directly over hitPos
        mw.rPendingSpawn = null;
        mw.wPendingSpawn = {
          x: hitPos.x - Math.cos(yaw) * 1.45 - Math.sin(yaw) * 0.55,
          z: hitPos.z + Math.sin(yaw) * 1.45 - Math.cos(yaw) * 0.55,
          yaw,
          delay: 0.05,
          targetX: hitPos.x,
          targetZ: hitPos.z,
        };
      } else if (skillId === 'e') {
        this._spawnDashAfterimage(cx, cz, yaw);
      } else if (skillId === 'r') {
        mw.wPendingSpawn = null;
        // ult Root dives at local (+0.35, -12.7, +8.15) * 0.56 = (+0.20, -7.1, +4.56) -> align punch straight onto hitPos
        const rOffX = hitPos.x - (Math.cos(yaw) * 0.20 + Math.sin(yaw) * 4.56);
        const rOffZ = hitPos.z - (-Math.sin(yaw) * 0.20 + Math.cos(yaw) * 4.56);
        mw.rPendingSpawn = { x: rOffX, z: rOffZ, yaw, delay: 0.45, targetX: hitPos.x, targetZ: hitPos.z };
      }
    } else if (skillId === 'e') {
      this._spawnDashAfterimage(cx, cz, yaw);
    }

    if (spec.projectile) {
      const groundY = this.bounds?.minY || 0;
      const mBone = this.bonesByName?.get(spec.muzzleBone || 'wep_R');
      const startPos = new THREE.Vector3();
      if (mBone) {
        mBone.updateWorldMatrix(true, false);
        mBone.getWorldPosition(startPos);
        startPos.x += Math.sin(yaw) * 0.28;
        startPos.z += Math.cos(yaw) * 0.28;
      } else {
        startPos.set(cx + Math.sin(yaw) * 0.55, groundY + 1.05, cz + Math.cos(yaw) * 0.55);
      }
      this._spawnRangedProjectile(startPos, hitPos.x, hitPos.z, groundY, Math.max(0.14, spec.hitAt || 0.22), spec.boltColor || spec.coreColor, skillId === 'q');
    }

    const efSkillKey = (skillId === 'attack' || skillId === 'q' || skillId === 'w' || skillId === 'e' || skillId === 'r')
      ? `${skillId}_${spec.stageIndex || 0}`
      : null;
    if (efSkillKey && this.endfieldVfx?.ready) {
      this.endfieldVfx.cancelScheduled?.();
      const groundY = this.bounds?.minY || 0;
      mw.skillState.efScheduled = this.endfieldVfx.scheduleSkillEvents(efSkillKey, {
        x: cx,
        y: groundY,
        z: cz,
        targetX: forwardX,
        targetZ: forwardZ,
        yaw,
        getBone: (name) => this.bonesByName?.get(name) || null,
        getDragonBone: (name) => this.wSummon?.bonesByName?.get(name) || this.rSummon?.bonesByName?.get(name) || null,
        getRootPos: () => ({ x: this.modelRoot?.position.x ?? cx, z: this.modelRoot?.position.z ?? cz }),
      });
    } else if (efSkillKey && this.endfieldVfx && !this.endfieldVfx.ready) {
      this.callbacks?.onVfxPending?.(this.getVfxStatus());
    }
    if (!this.playing) this.setPlaying(true);
    this._notifyMapWalkHudNow();
    return true;
  }

  _sampleSkillBipXZ(clip, t) {
    const bp = clip?.bipPosBinding;
    if (!bp || !clip.frames) return { x: 0, z: 0 };
    const times = clip.times;
    const vals = bp.values;
    const frames = clip.frames;
    let i0 = 0;
    let i1 = 0;
    let a = 0;
    if (frames > 1) {
      if (t <= times[0]) {
        i0 = i1 = 0;
      } else if (t >= times[frames - 1]) {
        i0 = i1 = frames - 1;
      } else {
        let lo = 0;
        let hi = frames - 1;
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1;
          if (times[mid] <= t) lo = mid;
          else hi = mid;
        }
        i0 = lo;
        i1 = hi;
        const dt = times[i1] - times[i0];
        a = dt > 1e-6 ? (t - times[i0]) / dt : 0;
      }
    }
    const o0 = i0 * 3;
    const o1 = i1 * 3;
    const rx = vals[o0] + (vals[o1] - vals[o0]) * a;
    const rz = vals[o0 + 2] + (vals[o1 + 2] - vals[o0 + 2]) * a;
    return { x: rx - clip.bipStartX, z: rz - clip.bipStartZ };
  }

  _evaluateSkillPose() {
    const s = this.mapWalk.skillState;
    if (!s || !s.clip) return;
    this._restoreAllBonesToRest();
    this._evaluatePacked(s.clip, Math.min(s.t, s.clip.duration));
    if (s.clip.bipPosBinding) {
      s.clip.bipPosBinding.bone.position.x = 0;
      s.clip.bipPosBinding.bone.position.z = 0;
      if (s.clip.bipPosBinding.bone.position.y < 0.38) {
        s.clip.bipPosBinding.bone.position.y = 0.38;
      }
    }
    if (this.packedExpression) {
      this._evaluatePacked(this.packedExpression, 0);
    }
  }

  _createArcStripGeo(innerR, outerR, spanRad, segs = 32, taperEnds = true) {
    const geo = new THREE.RingGeometry(
      innerR,
      outerR,
      segs,
      1,
      Math.PI / 2 - spanRad * 0.5,
      spanRad
    );
    geo.rotateX(Math.PI / 2);
    if (taperEnds && spanRad < Math.PI * 1.99) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const r = Math.hypot(vx, vz);
        if (Math.abs(r - innerR) < 1e-4) {
          const ang = Math.atan2(vx, vz);
          const u = THREE.MathUtils.clamp((ang + spanRad * 0.5) / spanRad, 0, 1);
          const wCurve = Math.sin(u * Math.PI);
          const rIn = outerR - (outerR - innerR) * (0.28 + 0.72 * wCurve);
          pos.setX(i, Math.sin(ang) * rIn);
          pos.setZ(i, Math.cos(ang) * rIn);
        }
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  _spawnRangedProjectile(startPos, targetX, targetZ, groundY, flightDur = 0.22, colorHex = 0x38bdf8, isOrb = false) {
    if (!this.combatVfxGroup) return;
    const grp = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(
      isOrb ? new THREE.SphereGeometry(0.18, 12, 10) : new THREE.CylinderGeometry(0.035, 0.015, 0.72, 8),
      coreMat
    );
    const auraMesh = new THREE.Mesh(
      isOrb ? new THREE.SphereGeometry(0.32, 12, 10) : new THREE.CylinderGeometry(0.08, 0.03, 1.05, 8),
      auraMat
    );
    if (!isOrb) {
      coreMesh.rotation.x = Math.PI / 2;
      auraMesh.rotation.x = Math.PI / 2;
    }
    grp.add(auraMesh, coreMesh);

    const endPos = new THREE.Vector3(targetX, groundY + (isOrb ? 0.55 : 0.88), targetZ);
    const yaw = Math.atan2(endPos.x - startPos.x, endPos.z - startPos.z);
    grp.position.copy(startPos);
    grp.rotation.y = yaw;
    this.combatVfxGroup.add(grp);
    this.combatVfxList.push({
      mesh: grp,
      age: 0,
      life: Math.max(0.14, flightDur + 0.04),
      updateFn: (p) => {
        const u = Math.min(1, p / 0.86);
        grp.position.lerpVectors(startPos, endPos, u);
        if (isOrb) grp.position.y += Math.sin(u * Math.PI) * 1.15;
        const fade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
        coreMat.opacity = 0.95 * fade;
        auraMat.opacity = 0.85 * fade;
      },
    });
  }

  _spawnCombatVfx(kind, x, z, yaw, colorHex, range = 3.2, opts = {}) {
    if (!this.combatVfxGroup) return;
    const y = (this.bounds?.minY || 0) + 0.05;
    const addFx = (mesh, life, updateFn) => {
      this.combatVfxGroup.add(mesh);
      this.combatVfxList.push({ mesh, age: 0, life, updateFn });
    };
    const coreColor = opts.coreColor || 0x5eead4;
    const tilt = opts.tilt ?? 0;

    if (kind === 'slash' || kind === 'cleave' || kind === 'burst') {
      const texInk = this.vfxTextures?.shuimo || null;

      const spawnArc = (tiltAng, spanRad, dirSign = 1) => {
        const grp = new THREE.Group();
        // 1. Solid high-contrast obsidian/ink outer crescent blade (untextured tapered silhouette so NEVER washed out!)
        const solidInkMat = new THREE.MeshBasicMaterial({
          color: 0x0f172a,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const solidInkArc = new THREE.Mesh(this._createArcStripGeo(range * 0.42, range * 1.02, spanRad, 36, true), solidInkMat);

        // 2. Endfield real calligraphy brushstroke texture overlay
        const inkTexMat = new THREE.MeshBasicMaterial({
          color: 0x0f172a,
          map: texInk,
          transparent: true,
          opacity: 0.90,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const inkTexArc = new THREE.Mesh(this._createArcStripGeo(range * 0.34, range * 1.08, spanRad * 1.04, 36, false), inkTexMat);
        inkTexArc.position.y = 0.015;

        // 3. Vibrant jade/azure blade sweep arc + bright leading razor rim
        const edgeMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const edgeArc = new THREE.Mesh(this._createArcStripGeo(range * 0.62, range * 1.06, spanRad * 0.98, 36, true), edgeMat);
        edgeArc.position.y = 0.03;

        const coreMat = new THREE.MeshBasicMaterial({
          color: coreColor,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const coreArc = new THREE.Mesh(this._createArcStripGeo(range * 0.86, range * 1.08, spanRad * 0.92, 32, true), coreMat);
        coreArc.position.y = 0.045;

        grp.add(solidInkArc, inkTexArc, edgeArc, coreArc);
        grp.position.set(x, y + 0.92, z);
        const startYaw = yaw - dirSign * 0.58;
        grp.rotation.order = 'YXZ';
        grp.rotation.y = startYaw;
        grp.rotation.z = tiltAng;
        addFx(grp, 0.52, (p) => {
          grp.rotation.y = startYaw + dirSign * p * 1.25;
          grp.scale.setScalar(0.86 + p * 0.32);
          const fade = Math.pow(1 - p, 1.3);
          solidInkMat.opacity = 0.78 * fade;
          inkTexMat.opacity = 0.90 * fade;
          edgeMat.opacity = 0.92 * fade;
          coreMat.opacity = 0.95 * (1 - p);
        });
      };

      const span = kind === 'slash' ? 2.35 : 1.85;
      const sign = opts.stageIndex % 2 === 1 ? -1 : 1;
      spawnArc(tilt, span, sign);
      if (opts.doubleCross) {
        spawnArc(-tilt * 0.9, span * 0.94, -sign);
      }

      // Ground slash ripple / Q cleave wave (pure crisp procedural ring/cone + ink accent)
      const gW = kind === 'slash' ? 1.45 : (kind === 'burst' ? 1.70 : 1.30);
      const gL = kind === 'slash' ? range * 0.90 : range * 1.05;
      const wGeo = new THREE.PlaneGeometry(gW, gL);
      wGeo.rotateX(-Math.PI / 2);
      wGeo.translate(0, 0, gL * 0.52);
      const wMat = new THREE.MeshBasicMaterial({
        color: kind === 'slash' ? colorHex : 0x0284c7,
        map: texInk,
        transparent: true,
        opacity: kind === 'slash' ? 0.72 : 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const gWave = new THREE.Mesh(wGeo, wMat);
      gWave.position.set(x, y + 0.04, z);
      gWave.rotation.y = yaw;
      addFx(gWave, 0.52, (p) => {
        if (kind === 'slash') {
          gWave.scale.set(0.95 + p * 0.38, 1, 0.78 + p * 0.36);
        } else {
          gWave.scale.set(1.0 + p * 0.38, 1, 0.5 + p * 0.88);
          gWave.position.x = x + Math.sin(yaw) * (p * 1.5);
          gWave.position.z = z + Math.cos(yaw) * (p * 1.5);
        }
        wMat.opacity = (kind === 'slash' ? 0.72 : 0.85) * Math.pow(1 - p, 1.25);
      });

      // Radial ink & jade spark shards along slash direction
      const sparkCount = opts.doubleCross ? 14 : 10;
      for (let i = 0; i < sparkCount; i++) {
        const ang = yaw + (Math.random() - 0.5) * span;
        const dist0 = 0.75 + Math.random() * (range * 0.45);
        const speed = 2.8 + Math.random() * 2.8;
        const spGeo = new THREE.PlaneGeometry(0.16, 0.56);
        spGeo.rotateX(-Math.PI / 2);
        const spMat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0x0f172a : coreColor,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const sp = new THREE.Mesh(spGeo, spMat);
        const y0 = y + 0.65 + Math.random() * 0.55;
        sp.position.set(x + Math.sin(ang) * dist0, y0, z + Math.cos(ang) * dist0);
        sp.rotation.y = ang;
        const sx0 = sp.position.x;
        const sz0 = sp.position.z;
        addFx(sp, 0.44 + Math.random() * 0.14, (p) => {
          const d = speed * p * 0.48;
          sp.position.x = sx0 + Math.sin(ang) * d;
          sp.position.z = sz0 + Math.cos(ang) * d;
          sp.position.y = y0 + Math.sin(p * Math.PI) * 0.25;
          sp.scale.set(1 - p * 0.4, 1, 1.3 - p * 0.8);
          spMat.opacity = 0.96 * (1 - p);
        });
      }
      return;
    }

    if (kind === 'slam' || kind === 'shockwave') {
      const texInk = this.vfxTextures?.shuimo || null;
      const grp = new THREE.Group();
      const ringGeo = this._createArcStripGeo(0.58, 1.0, Math.PI * 2, 48, false);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerInkMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        map: texInk,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fillGeo = new THREE.CircleGeometry(0.95, 48);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: coreColor,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fillMesh = new THREE.Mesh(fillGeo, fillMat);
      fillMesh.position.y = 0.01;
      const inkRing = new THREE.Mesh(this._createArcStripGeo(0.32, 0.92, Math.PI * 2, 48, false), outerInkMat);
      inkRing.position.y = 0.02;
      grp.add(new THREE.Mesh(ringGeo, ringMat), inkRing, fillMesh);
      grp.position.set(x + Math.sin(yaw) * 1.15, y + 0.05, z + Math.cos(yaw) * 1.15);
      addFx(grp, 0.62, (p) => {
        grp.scale.setScalar(0.55 + p * range);
        ringMat.opacity = 0.92 * (1 - p);
        outerInkMat.opacity = 0.85 * Math.pow(1 - p, 1.2);
        fillMat.opacity = 0.34 * (1 - p);
      });

      if (opts.heavySlam) {
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
          const spGeo = new THREE.PlaneGeometry(0.18, 0.65);
          spGeo.rotateX(-Math.PI / 2);
          const spMat = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? coreColor : 0x0f172a,
            transparent: true,
            opacity: 0.96,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const sp = new THREE.Mesh(spGeo, spMat);
          const bx = grp.position.x;
          const bz = grp.position.z;
          sp.position.set(bx, y + 0.25, bz);
          sp.rotation.y = ang;
          addFx(sp, 0.50, (p) => {
            const d = p * range * 0.92;
            sp.position.x = bx + Math.sin(ang) * d;
            sp.position.z = bz + Math.cos(ang) * d;
            sp.position.y = y + 0.25 + Math.sin(p * Math.PI) * 0.72;
            spMat.opacity = 0.96 * (1 - p);
          });
        }
      }
      return;
    }

    if (kind === 'dash') {
      for (let i = 0; i < 3; i++) {
        const geo = new THREE.RingGeometry(0.30, 0.48, 28);
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(geo, mat);
        const offset = 0.35 + i * 0.85;
        halo.position.set(x + Math.sin(yaw) * offset, y + 0.85, z + Math.cos(yaw) * offset);
        halo.rotation.y = yaw;
        addFx(halo, 0.42 + i * 0.08, (p) => {
          halo.scale.setScalar(0.75 + p * 0.95);
          mat.opacity = 0.8 * (1 - p);
        });
      }
      return;
    }

    if (kind === 'ult_tele') {
      const grp = new THREE.Group();
      const ringGeo = new THREE.RingGeometry(range * 0.96, range, 64);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fillGeo = new THREE.CircleGeometry(1, 48);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const inner = new THREE.Mesh(fillGeo, fillMat);
      inner.scale.setScalar(0.1);
      grp.add(new THREE.Mesh(ringGeo, ringMat), inner);
      grp.position.set(x, y + 0.02, z);
      addFx(grp, 0.48, (p) => {
        const fade = 1 - p;
        inner.scale.setScalar(0.2 + p * range * 0.95);
        ringMat.opacity = 0.65 * fade;
        fillMat.opacity = 0.06 * fade;
      });
      return;
    }

    if (kind === 'ult') {
      const beamGeo = new THREE.CylinderGeometry(range * 0.36, range * 0.56, 13.0, 36, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coreGeo = new THREE.CylinderGeometry(range * 0.16, range * 0.26, 13.0, 28, 1, true);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfca5a5,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ultGrp = new THREE.Group();
      ultGrp.add(new THREE.Mesh(beamGeo, beamMat), new THREE.Mesh(coreGeo, coreMat));
      ultGrp.position.set(x, y + 6.4, z);
      addFx(ultGrp, 0.88, (p) => {
        const sxz = 0.75 + p * 0.55;
        ultGrp.scale.set(sxz, 1.0 - p * 0.18, sxz);
        beamMat.opacity = 0.62 * Math.pow(1 - p, 1.25);
        coreMat.opacity = 0.85 * Math.pow(1 - p, 1.45);
      });

      const shockGeo = new THREE.RingGeometry(0.45, 1.0, 56);
      shockGeo.rotateX(Math.PI / 2);
      const shockMat = new THREE.MeshBasicMaterial({
        color: 0xb91c1c,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shock = new THREE.Mesh(shockGeo, shockMat);
      shock.position.set(x, y + 0.05, z);
      addFx(shock, 0.76, (p) => {
        shock.scale.setScalar(0.8 + p * range * 1.12);
        shockMat.opacity = 0.88 * (1 - p);
      });
    }
  }

  _updateCombatVfx(dtSec) {
    if (!this.combatVfxList.length) return;
    for (let i = this.combatVfxList.length - 1; i >= 0; i--) {
      const fx = this.combatVfxList[i];
      fx.age += dtSec;
      const p = Math.min(fx.age / Math.max(fx.life, 0.001), 1);
      fx.updateFn(p);
      if (p >= 1) {
        this.combatVfxGroup?.remove(fx.mesh);
        fx.mesh.traverse((o) => {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        });
        this.combatVfxList.splice(i, 1);
      }
    }
  }

  _clearCombatVfx() {
    if (!this.combatVfxList) return;
    for (const fx of this.combatVfxList) {
      this.combatVfxGroup?.remove(fx.mesh);
      fx.mesh.traverse((o) => {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      });
    }
    this.combatVfxList.length = 0;
  }

  _updateAimTelegraphVisual(nowMs) {
    if (!this.aimTelegraphGroup || !this._aimNodes) return;
    const mw = this.mapWalk;
    const aim = mw.aimState;
    if (!mw.enabled || !aim || !this.modelRoot) {
      this.aimTelegraphGroup.visible = false;
      return;
    }
    const y = (this.bounds?.minY || 0) + 0.032;
    const cx = this.modelRoot.position.x || 0;
    const cz = this.modelRoot.position.z || 0;
    this.aimTelegraphGroup.position.set(cx, y, cz);
    this.aimTelegraphGroup.visible = true;

    const nodes = this._aimNodes;
    const activeColor = aim.canceled ? 0xff3b30 : (aim.color || 0x38bdf8);
    const pulse = aim.canceled ? (0.75 + 0.25 * Math.sin(nowMs * 0.018)) : 1.0;

    nodes.lineGroup.visible = aim.aimType === 'line';
    nodes.coneGroup.visible = aim.aimType === 'cone';
    nodes.aoeGroup.visible = aim.aimType === 'aoe';
    if (nodes.spotGroup) {
      nodes.spotGroup.visible = aim.aimType === 'line' || aim.aimType === 'cone';
      if (nodes.spotGroup.visible) {
        nodes.spotGroup.position.set(aim.targetX - cx, 0.008, aim.targetZ - cz);
        nodes.spotRingMat.color.setHex(activeColor);
        nodes.spotDotMat.color.setHex(aim.canceled ? 0xff948d : 0xfef08a);
        const sc = 0.92 + 0.10 * Math.sin(nowMs * 0.01);
        nodes.spotGroup.scale.setScalar(sc);
      }
    }

    if (aim.aimType === 'line') {
      nodes.lineGroup.rotation.y = aim.yaw;
      nodes.lineGroup.scale.set(aim.width || 1.25, 1, aim.range || 4.8);
      nodes.lineFillMat.color.setHex(activeColor);
      nodes.lineBorderMat.color.setHex(activeColor);
      nodes.lineTipMat.color.setHex(activeColor);
      nodes.lineFillMat.opacity = 0.25 * pulse;
    } else if (aim.aimType === 'cone') {
      nodes.coneGroup.rotation.y = aim.yaw;
      nodes.coneGroup.scale.setScalar(aim.range || 3.4);
      const deg = aim.arcDeg || 125;
      if (Math.abs(nodes.lastArcDeg - deg) > 1) {
        const half = THREE.MathUtils.degToRad(deg) * 0.5;
        nodes.coneFill.geometry.dispose();
        nodes.coneFill.geometry = new THREE.RingGeometry(0.16, 1.0, 36, 1, Math.PI / 2 - half, half * 2);
        nodes.coneEdge.geometry.dispose();
        nodes.coneEdge.geometry = new THREE.RingGeometry(0.955, 1.0, 36, 1, Math.PI / 2 - half, half * 2);
        nodes.lastArcDeg = deg;
      }
      nodes.coneFillMat.color.setHex(activeColor);
      nodes.coneEdgeMat.color.setHex(activeColor);
      nodes.coneFillMat.opacity = 0.22 * pulse;
    } else if (aim.aimType === 'aoe') {
      nodes.outerRing.scale.setScalar(aim.outerRadius || 10.0);
      nodes.hitGroup.position.set(aim.targetX - cx, 0, aim.targetZ - cz);
      nodes.hitGroup.scale.setScalar(aim.aoeRadius || 4.0);
      nodes.hitGroup.rotation.y = nowMs * 0.0014;
      nodes.outerRingMat.color.setHex(activeColor);
      nodes.hitFillMat.color.setHex(activeColor);
      nodes.hitBorderMat.color.setHex(activeColor);
      nodes.hitInnerMat.color.setHex(aim.canceled ? 0xff948d : 0xfca5a5);
      nodes.hitFillMat.opacity = 0.24 * pulse;
    }
  }

  _notifyMapWalkHudNow() {
    this.mapWalk.lastHudNotifyMs = performance.now();
    this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
  }

  _notifyMapWalkHudThrottled(minIntervalMs = 45) {
    const now = performance.now();
    if (now - (this.mapWalk.lastHudNotifyMs || 0) >= minIntervalMs) {
      this.mapWalk.lastHudNotifyMs = now;
      this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
    }
  }

  _stepMapWalkArrowKeys() {
    const mw = this.mapWalk;
    const ak = mw.arrowKeys;
    const ax = (ak.right ? 1 : 0) - (ak.left ? 1 : 0);
    const ay = (ak.down ? 1 : 0) - (ak.up ? 1 : 0);
    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      const nx = ax / len;
      const ny = ay / len;
      const dir = this._stickToWorldDir(nx, ny);
      const curX = this.modelRoot.position.x || 0;
      const curZ = this.modelRoot.position.z || 0;
      const snapped = this._snapToWalkable(curX + dir.dx * 1.15, curZ + dir.dz * 1.15);
      mw.arrowSteering = true;
      mw.steering = true;
      mw.moving = true;
      mw.waypoints.length = 0;
      mw.targetPos.set(snapped.x, 0, snapped.z);
      mw.moveVec = { active: true, dx: dir.dx, dz: dir.dz };
      if (this.walkTargetGroup) this.walkTargetGroup.visible = false;
      if (this.walkPathLine) this.walkPathLine.visible = false;
    } else if (mw.arrowSteering) {
      mw.arrowSteering = false;
      mw.steering = Boolean(mw.cursorSteer?.active);
      mw.moving = false;
      mw.waypoints.length = 0;
      mw.targetPos.set(this.modelRoot.position.x || 0, 0, this.modelRoot.position.z || 0);
      mw.moveVec = { active: false, dx: 0, dz: 0 };
      this._notifyMapWalkHudNow();
    }
  }

  _stepFrame(nowMs, dtSec) {
    if (this.packedMotion) {
      this.sharedUniforms.uTime.value = this.currentTime;
    } else {
      this.sharedUniforms.uTime.value += dtSec;
    }

    if (this.camTween) {
      const t = Math.min((nowMs - this.camTween.startMs) / this.camTween.durationMs, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.camTween.fromPos, this.camTween.toPos, ease);
      this.controls.target.lerpVectors(this.camTween.fromTarget, this.camTween.toTarget, ease);
      const nextFov = THREE.MathUtils.lerp(this.camTween.fromFov, this.camTween.toFov, ease);
      this.options.fov = nextFov;
      this.perspCamera.fov = nextFov;
      this.perspCamera.updateProjectionMatrix();
      this._syncOrthoToPerspective();
      if (t >= 1) this.camTween = null;
    }

    // Advance Top-Down Stride-Velocity Locomotion, Stamina Sprint & Fixed Follow-Cam BEFORE controls.update()
    if (this.mapWalk.enabled && this.modelRoot) {
      const mw = this.mapWalk;
      mw.steerTickFn?.(nowMs);
      this._stepMapWalkArrowKeys();

      // 0. Cooldowns, Combo/Recast timers, Weapon Hold & Active Skill Root-Motion / Dash
      const hadSkillHudActivity = Boolean(
        mw.skillState ||
        mw.aimState ||
        mw.cursorSteer?.active ||
        mw.moveVec?.active ||
        mw.qRecastTimer > 0 ||
        mw.cooldowns.attack > 0 ||
        mw.cooldowns.q > 0 ||
        mw.cooldowns.w > 0 ||
        mw.cooldowns.e > 0 ||
        mw.cooldowns.r > 0
      );
      for (const k of ['attack', 'q', 'w', 'e', 'r']) {
        if (mw.cooldowns[k] > 0) mw.cooldowns[k] = Math.max(0, mw.cooldowns[k] - dtSec);
      }
      if (mw.qRecastTimer > 0) {
        mw.qRecastTimer = Math.max(0, mw.qRecastTimer - dtSec);
        if (mw.qRecastTimer <= 0) {
          mw.qComboStep = 0;
          if (mw.cooldowns.q <= 0.4) {
            mw.cooldowns.q = 3.0;
          }
        }
      }
      if (mw.comboResetTimer > 0 && !mw.skillState) {
        mw.comboResetTimer = Math.max(0, mw.comboResetTimer - dtSec);
        if (mw.comboResetTimer <= 0) mw.comboStep = 0;
      }
      if (mw.weaponHoldTimer > 0 && !mw.skillState) {
        mw.weaponHoldTimer = Math.max(0, mw.weaponHoldTimer - dtSec);
        if (mw.weaponHoldTimer <= 0) this._attachWeaponToRig();
      }

      if (mw.skillState) {
        const s = mw.skillState;
        s.prevT = s.t;
        s.t += dtSec;
        let moveX = 0;
        let moveZ = 0;
        if (s.dashDist > 0) {
          // Suppress 3c_dash Bip001 drift completely so E stops dead-on (hitX, hitZ)
          const u = THREE.MathUtils.clamp((s.t - 0.02) / 0.34, 0, 1);
          const eased = 1 - Math.pow(1 - u, 2.4);
          const targetApplied = s.dashDist * eased;
          const dDash = targetApplied - (s.dashApplied || 0);
          s.dashApplied = targetApplied;
          const dxTarget = (s.hitX ?? s.startX) - (s.startX ?? 0);
          const dzTarget = (s.hitZ ?? s.startZ) - (s.startZ ?? 0);
          const dLen = Math.hypot(dxTarget, dzTarget);
          const dirX = dLen > 1e-4 ? dxTarget / dLen : Math.sin(s.yaw);
          const dirZ = dLen > 1e-4 ? dzTarget / dLen : Math.cos(s.yaw);
          moveX += dirX * dDash;
          moveZ += dirZ * dDash;
        } else {
          // Suppress lateral Bip001 drift and clamp forward displacement tightly per skill
          const p0 = this._sampleSkillBipXZ(s.clip, s.prevT);
          const p1 = this._sampleSkillBipXZ(s.clip, Math.min(s.t, s.clip.duration));
          const dLocalZ = p1.z - p0.z;
          if (Math.abs(dLocalZ) < 0.75) {
            const nextZ = THREE.MathUtils.clamp((s.bipAppliedZ || 0) + dLocalZ, s.bipMinZ ?? -0.2, s.bipMaxZ ?? 0.35);
            const dzStep = nextZ - (s.bipAppliedZ || 0);
            s.bipAppliedZ = nextZ;
            moveX += Math.sin(s.yaw) * dzStep;
            moveZ += Math.cos(s.yaw) * dzStep;
          }
        }
        if (Math.abs(moveX) + Math.abs(moveZ) > 1e-5) {
          let nx = this.modelRoot.position.x + moveX;
          let nz = this.modelRoot.position.z + moveZ;
          if (!this._isWalkablePoint(nx, nz)) {
            const safe = this._snapToWalkable(nx, nz);
            nx = safe.x;
            nz = safe.z;
          }
          this.modelRoot.position.x = nx;
          this.modelRoot.position.z = nz;
          this._updateFloorPlacement();
        }
        this.modelRoot.rotation.y = s.yaw;
        if (!s.vfxTriggered && s.t >= s.hitAt) {
          s.vfxTriggered = true;
          if (s.shakeAmp > 0) {
            this._camShake.timer = s.shakeDur || 0.22;
            this._camShake.dur = s.shakeDur || 0.22;
            this._camShake.amp = s.shakeAmp;
          }
          // Fire fallback procedural combat VFX only if Endfield VFX failed to load
          if (!s.efScheduled) {
            this._spawnCombatVfx(s.vfx, s.hitX, s.hitZ, s.yaw, s.color, s.range, {
              stageIndex: s.stageIndex,
              coreColor: s.coreColor,
              tilt: s.tilt,
              doubleCross: s.doubleCross,
              heavySlam: s.heavySlam,
            });
          }
        }
        const wantsMove = mw.steering || mw.moving || mw.arrowSteering;
        if (s.t >= s.cancelAt && wantsMove) {
          mw.skillState = null;
          mw.currentSpeed = Math.max(mw.currentSpeed, 1.4);
          this._attachWeaponToRig();
          this._notifyMapWalkHudNow();
        } else if (s.t >= s.dur) {
          mw.skillState = null;
          mw.currentSpeed = 0;
          this._attachWeaponToRig();
          this._notifyMapWalkHudNow();
        }
      }

      // 1. Mature 3C Locomotion Engine (Spring-Damped Velocity + Capsule Wall Slide + Walk/Run/Sprint Tiers)
      const prevStamina = mw.stamina;
      const prevSprinting = mw.sprinting;
      const prevExhausted = mw.exhausted;
      const wps = mw.waypoints;

      this.controller3c.step(mw, this.modelRoot, dtSec, {
        stickToWorldDir: (nx, ny) => this._stickToWorldDir(nx, ny),
        isWalkable: (x, z) => this._isWalkablePoint(x, z),
        snapWalkable: (x, z) => this._snapToWalkable(x, z),
        sampleStrideSpeed: (clip, phase) => this._sampleStrideSpeed(clip, phase),
      });
      this._updateFloorPlacement();

      const idleClip = mw.idleMotion || this.packedMotion;
      if (idleClip && idleClip.duration > 0) {
        mw.idleTime = (mw.idleTime + dtSec * this.speed) % idleClip.duration;
      }

      this._updateCombatVfx(dtSec);
      this._updateSummons(dtSec);
      this.endfieldVfx?.update(dtSec, this.camera);
      this._updateAimTelegraphVisual(nowMs);
      if (hadSkillHudActivity) {
        this._notifyMapWalkHudThrottled(45);
      }

      // 4. Critically-Damped Spring Follow Camera with gentle velocity lead
      if (mw.followCamera && !this.camTween && this.controls && this.perspCamera) {
        this.controller3c.camLeadX = dampScalar(this.controller3c.camLeadX, this.controller3c.vx * 0.055, 10.0, dtSec);
        this.controller3c.camLeadZ = dampScalar(this.controller3c.camLeadZ, this.controller3c.vz * 0.055, 10.0, dtSec);
        const lockX = this.modelRoot.position.x + this.controller3c.camLeadX;
        const lockZ = this.modelRoot.position.z + this.controller3c.camLeadZ;
        const newTargetX = dampScalar(this.controls.target.x, lockX, 18.0, dtSec);
        const newTargetZ = dampScalar(this.controls.target.z, lockZ, 18.0, dtSec);
        const dxFollow = newTargetX - this.controls.target.x;
        const dzFollow = newTargetZ - this.controls.target.z;
        if (Math.abs(dxFollow) > 1e-6 || Math.abs(dzFollow) > 1e-6) {
          this.controls.target.x = newTargetX;
          this.controls.target.z = newTargetZ;
          this.perspCamera.position.x += dxFollow;
          this.perspCamera.position.z += dzFollow;
          this.orthoCamera.position.x += dxFollow;
          this.orthoCamera.position.z += dzFollow;
        }
      }

      // 5. Beacon, path line tint (green walk / amber sprint), & throttled HUD stamina update
      mw.pulseSec += dtSec;
      const showBeacon = (!mw.steering && mw.moving) || mw.pulseSec < 0.60;
      const beaconTint = mw.sprinting ? 0xf59e0b : 0x10b981;
      if (this.walkTargetGroup) {
        this.walkTargetGroup.visible = showBeacon;
        if (showBeacon) {
          const cyc = (mw.pulseSec % 0.75) / 0.75;
          const sc = 1.35 - cyc * 0.85;
          this.walkRingOuter?.scale.setScalar(sc);
          if (this.walkRingInner?.material) {
            this.walkRingInner.material.color.setHex(beaconTint);
            this.walkRingInner.material.opacity = mw.moving ? 0.94 : Math.max(0, 1 - mw.pulseSec * 1.6);
          }
          if (this.walkRingOuter?.material) {
            this.walkRingOuter.material.color.setHex(mw.sprinting ? 0xfbbf24 : 0x34d399);
            this.walkRingOuter.material.opacity = (mw.moving ? 0.76 : Math.max(0, 1 - mw.pulseSec * 1.6)) * (1 - cyc * 0.55);
          }
          if (this.walkRingCenter?.material) {
            this.walkRingCenter.material.color.setHex(mw.sprinting ? 0xfde68a : 0x6ee7b7);
            this.walkRingCenter.material.opacity = mw.moving ? 0.95 : Math.max(0, 1 - mw.pulseSec * 1.6);
          }
        }
      }
      if (this.walkPathLine) {
        const totalRemaining = Math.hypot(mw.targetPos.x - this.modelRoot.position.x, mw.targetPos.z - this.modelRoot.position.z);
        this.walkPathLine.visible = !mw.steering && mw.moving && totalRemaining > 0.14 && wps.length > 0;
        if (this.walkPathLine.visible) {
          this.walkPathLine.material?.color?.setHex(mw.sprinting ? 0xf59e0b : 0x059669);
          const y = this.bounds.minY + 0.020;
          const attr = this.walkPathLine.geometry.attributes.position;
          let ptCount = 0;
          attr.setXYZ(ptCount++, this.modelRoot.position.x, y, this.modelRoot.position.z);
          for (let i = 0; i < wps.length && ptCount < 64; i++) {
            attr.setXYZ(ptCount++, wps[i].x, y, wps[i].z);
          }
          this.walkPathLine.geometry.setDrawRange(0, ptCount);
          attr.needsUpdate = true;
        }
      }

      if (
        prevSprinting !== mw.sprinting ||
        prevExhausted !== mw.exhausted ||
        (Math.abs(mw.stamina - prevStamina) > 0.01 && nowMs - mw.lastHudEmitMs >= 55) ||
        (nowMs - mw.lastHudEmitMs >= 90 && mw.currentSpeed > 0.05)
      ) {
        mw.lastHudEmitMs = nowMs;
        this.callbacks?.onMapWalkChange?.(this.getMapWalkState());
      }
    }

    if (this._camShake && (this._camShake.prevX || this._camShake.prevY || this._camShake.prevZ) && this.camera) {
      this.camera.position.x -= this._camShake.prevX;
      this.camera.position.y -= this._camShake.prevY;
      this.camera.position.z -= this._camShake.prevZ;
      this._camShake.prevX = this._camShake.prevY = this._camShake.prevZ = 0;
    }

    this.controls?.update();

    if (this._camShake && this._camShake.timer > 0 && this.camera) {
      this._camShake.timer = Math.max(0, this._camShake.timer - dtSec);
      const frac = this._camShake.timer / Math.max(this._camShake.dur, 1e-4);
      const mag = this._camShake.amp * frac * frac;
      const sx = Math.sin(nowMs * 0.085) * mag;
      const sy = Math.cos(nowMs * 0.115) * mag * 0.85;
      const sz = Math.sin(nowMs * 0.097 + 1.4) * mag;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this.camera.position.z += sz;
      this._camShake.prevX = sx;
      this._camShake.prevY = sy;
      this._camShake.prevZ = sz;
    }
    if (this.orbitPivotGroup?.visible && this.controls) {
      this.orbitPivotGroup.position.copy(this.controls.target);
      this.orbitPivotGroup.lookAt(this.camera.position);
    }

    // Advance motion timeline
    if (this.mapWalk.enabled && (this.mapWalk.walkMotion || this.mapWalk.idleMotion)) {
      this._evaluatePoseAtTime(this.currentTime);
      this._updateWeaponFlightAndTrail(dtSec, nowMs);
    } else if (this.playing && this.packedMotion && this.duration > 0) {
      let next = this.currentTime + dtSec * this.speed;
      let looped = false;
      if (next >= this.duration) {
        if (this.loop) {
          next = next % this.duration;
          looped = true;
        } else {
          next = this.duration;
          this.setPlaying(false);
        }
      }
      this.currentTime = next;
      this._evaluatePoseAtTime(this.currentTime);
      if (looped && this.clothSolver) {
        // Gentle velocity reset only if root jumped
      }
      const frameIdx = Math.round(this.currentTime * this.motionFps);
      this.callbacks?.onTimeUpdate?.(this.currentTime, this.duration, frameIdx, this.packedMotion.frames);
    } else if (this.packedMotion) {
      // Ensure animated pose is fresh before cloth physics step even when paused
      this._evaluatePoseAtTime(this.currentTime);
    }

    // Step real-time MagicaBoneCloth secondary hair/skirt/sleeve physics
    if (this.clothSolver && this.clothSolver.enabled && this.modelRoot) {
      this.clothSolver.step(this.modelRoot, dtSec);
      this._updateHeadBasis();
    }

    // Fade eyes-through-hair when viewing from behind
    if (this.eyeThroughMeshes.length > 0 && this.camera) {
      this._tmpVecA.subVectors(this.camera.position, this.headPosWorld).normalize();
      const frontFactor = THREE.MathUtils.smoothstep(this._tmpVecA.dot(this.headForwardWorld), -0.15, 0.35);
      const showEt = Boolean(this.options.eyesThroughHair && this.options.renderMode === 'shaded' && frontFactor > 0.02);
      for (const item of this.eyeThroughMeshes) {
        item.etMesh.visible = showEt;
        if (showEt && item.etMesh.material.userData.baseOpacity !== undefined) {
          item.etMesh.material.uniforms.uOpacity.value = item.etMesh.material.userData.baseOpacity * frontFactor;
        }
      }
    }

    this._updateLighting();
    this._renderPipeline(null, this.sceneRT, null, null, false);
    this._drawGizmo();

    this._fpsFrames++;
    this._fpsAccumMs += dtSec * 1000;
    if (nowMs - this._lastStatsEmitMs >= 300) {
      if (this._fpsAccumMs > 0) this._fpsValue = Math.round((this._fpsFrames * 1000) / this._fpsAccumMs);
      this._fpsFrames = 0;
      this._fpsAccumMs = 0;
      this._lastStatsEmitMs = nowMs;
      if (this.options.showStats) this.callbacks?.onStats?.(this.getStats());
    }
  }

  getStats() {
    const info = this.renderer?.info;
    return {
      fps: this._fpsValue,
      drawCalls: info?.render?.calls || 0,
      triangles: info?.render?.triangles || 0,
      textures: info?.memory?.textures || 0,
    };
  }

  getModelInfo() {
    let vertices = 0;
    let triangles = 0;
    const roles = new Set();
    for (const entry of this.characterMeshes) {
      const geo = entry.mesh.geometry;
      if (geo?.attributes?.position) vertices += geo.attributes.position.count;
      if (geo?.index) triangles += Math.floor(geo.index.count / 3);
      else if (geo?.attributes?.position) triangles += Math.floor(geo.attributes.position.count / 3);
      if (entry.role) roles.add(entry.role);
    }

    const lmaps = this.loadedMapNames.map((n) => n.toLowerCase());
    const mapCategories = [];
    if (lmaps.some((n) => n.endsWith('_d') && !n.includes('_lut_'))) mapCategories.push('Diffuse');
    if (lmaps.some((n) => n.endsWith('_n'))) mapCategories.push('Normal');
    if (lmaps.some((n) => n.endsWith('_p'))) mapCategories.push('PBR-P');
    if (lmaps.some((n) => n.endsWith('_rd') || n.endsWith('_rs'))) mapCategories.push('RD/RS Ramps');
    if (lmaps.some((n) => n.includes('_lut_'))) mapCategories.push('Shadow-LUT');
    if (lmaps.some((n) => n.includes('_sdf'))) mapCategories.push('Face-SDF');
    if (lmaps.some((n) => n.endsWith('_hn'))) mapCategories.push('Hair-Aniso');
    if (lmaps.some((n) => n.includes('matcap'))) mapCategories.push('Iris-Matcap');
    if (lmaps.some((n) => n.startsWith('t_fx_') || n.includes('_fx_'))) mapCategories.push('VFX');

    return {
      meshCount: this.characterMeshes.length,
      jointCount: this.bonesByName.size,
      vertices,
      triangles,
      clothCount: this.clothSolver?.chains?.length || 0,
      colliderCount: this.clothSolver?.colliders?.size || 0,
      morphCount: 0,
      morphNames: [],
      roles: Array.from(roles),
      maps: mapCategories,
      loadedMaps: this.loadedMapNames.slice(),
      bounds: { minY: this.bounds.minY, maxY: this.bounds.maxY, height: this.bounds.height },
      options: this.getOptions(),
    };
  }

  dispose() {
    this.disposed = true;
    if (this._rafId !== null) cancelAnimationFrame(this._rafId);
    this._resizeObserver?.disconnect();
    if (this._boundWindowResize) window.removeEventListener('resize', this._boundWindowResize);
    if (this._boundCanvasPointerMove) window.removeEventListener('pointermove', this._boundCanvasPointerMove);
    if (this._boundWindowKeyDown) window.removeEventListener('keydown', this._boundWindowKeyDown);
    if (this._boundWindowKeyUp) window.removeEventListener('keyup', this._boundWindowKeyUp);
    if (this._boundWindowBlur) window.removeEventListener('blur', this._boundWindowBlur);
    const cvs = this.renderer?.domElement;
    if (cvs) {
      if (this._boundCanvasPointerDown) cvs.removeEventListener('pointerdown', this._boundCanvasPointerDown);
      if (this._boundCanvasPointerUp) cvs.removeEventListener('pointerup', this._boundCanvasPointerUp);
      if (this._boundCanvasContextMenu) cvs.removeEventListener('contextmenu', this._boundCanvasContextMenu);
    }
    if (cvs) {
      if (this._boundCombatPointerMove) cvs.removeEventListener('pointermove', this._boundCombatPointerMove, { capture: true });
      if (this._boundCombatPointerDown) cvs.removeEventListener('pointerdown', this._boundCombatPointerDown, { capture: true });
    }
    if (this._boundCombatPointerUp) window.removeEventListener('pointerup', this._boundCombatPointerUp, { capture: true });
    this._clearCombatVfx();
    this.controls?.dispose();
    this.shadowRig?.dispose();
    this.depthRig?.dispose();
    this.sceneRT?.dispose();
    this.envRT?.dispose();
    this.pmrem?.dispose();
    this.dummyTex?.dispose();
    for (const t of this.allTextures) t.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
