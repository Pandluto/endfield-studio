import { JsspsiStudioRenderer, CAMERA_PRESETS, EXPRESSION_PRESETS } from './renderer.js?v=58';

/* ==========================================================================
   i18n Dictionary (简体中文 default / English toggleable live)
   ========================================================================== */
const I18N = {
  zh: {
    brandTitle: 'Endfield Studio',
    homeTooltip: 'Endfield Studio（重置视角）',
    hideUiTooltip: '隐藏界面 (H)',
    showUiTooltip: '显示界面 (H)',
    screenshotTooltip: '快速截图 (T)',
    screenshotOptionsTooltip: '截图选项',
    screenshotOptions: '截图选项',
    ssBackground: '背景',
    ssDefault: '默认',
    ssTransparent: '透明',
    ssSize: '尺寸倍率',
    ssAspect: '画幅比例',
    ssOriginal: '原始',
    ssCaptureNow: '立即截图 (T)',
    fullscreenTooltip: '全屏',
    themeTooltip: '切换深浅色',
    langTooltip: '切换语言 / Switch Language',
    langLabel: '简体中文',
    settings: '设置',

    // Settings sections
    secShading: '着色',
    secLighting: '光照',
    secPhysics: '物理',
    secCamera: '相机',
    secBackdrop: '背景',
    secPlayback: '播放',
    secQuality: '抗锯齿与画质',
    secOther: '其他',

    // Settings options
    optShading: '着色',
    optOutlines: '描边',
    optLitOutlines: '受光描边',
    optSurfaceDetail: '表面细节 / 法线',
    optHairShine: '头发高光',
    optEyesThroughHair: '透发眼神',
    optVividHighlights: '鲜明高光',
    optGlow: '自发光 / 高光',
    optClothIridescence: '衣料虹彩',
    optVisualEffects: '视觉特效',
    optSkinLift: '肤色提亮',
    optShadows: '阴影',
    optHairEyeShadows: '头发和眼睛阴影',
    optStationaryLight: '固定光源',
    optRimLights: '轮廓光',
    optFloorShadows: '地面阴影',
    optBrightness: '亮度',
    optLightAngle: '光照角度',
    optClothPhysics: '衣发物理 (MagicaCloth)',
    optWindStrength: '微风强度',
    optShowOrbitPoint: '显示旋转中心',
    optShowGizmo: '视角坐标轴',
    optShowRightSliders: '相机与光照滑杆',
    optOrthographic: '正交视图',
    optFov: '视野 FOV',
    optBackgroundGrid: '背景网格',
    optShowPlaybackBar: '显示播放条',
    optAutoplay: '载入自动播放',
    optAaMode: '抗锯齿',
    aaOff: '关闭',
    optAnisotropy: '纹理过滤',
    optRenderMode: '渲染模式',
    modeShaded: '着色',
    modeClay: '白模',
    modeWireframe: '线框',
    optSkeleton: '骨骼',
    optShowStats: '性能统计',
    resetSettings: '重置设置',

    // Backgrounds
    backgrounds: '背景',
    bgMenuLight: '浅色菜单',
    bgMenuDark: '深色菜单',
    bgGrid: '网格',
    bgBlack: '纯黑',
    bgWhite: '纯白',
    bgGray: '中灰',
    bgCustomColor: '自定义颜色',

    // Drawers
    animations: '动画',
    tabFeatured: '精选',
    tabAllMotions: '全部动画',
    searchMotions: '搜索动画...',
    loadingMotions: '正在加载动画列表...',
    noMotionsFound: '未找到匹配的动画',
    expressions: '表情',
    reset: '重置',
    tabFeaturedExpressions: '精选表情',
    tabAllExpressions: (n) => `全部表情 (${n})`,
    searchExpressions: '搜索表情...',
    noExpressionsFound: '未找到匹配的表情',
    tabAllMorphs: (n) => `全部形态键 (${n})`,
    searchMorphs: '搜索形态键...',
    noMorphsFound: '未找到匹配的形态键',

    // Camera Presets
    cameraPresets: '机位预设',
    quickViewMode: '渲染模式',
    camOverview: '总览',
    camFull: '全身',
    camClose: '近景',
    camGear: '装备',
    camSkill: '技能',
    camWeapon: '武器',

    // Playback
    togglePlaybackBar: '折叠 / 展开播放条',
    prevFrame: '上一帧 (←)',
    playPause: '播放 / 暂停 (Space)',
    nextFrame: '下一帧 (→)',
    playbackSpeed: '播放速度',
    loopToggle: '循环播放',

    // Dock (13 buttons)
    dockAnimations: '动画',
    dockModels: '模型',
    models: '资产目录',
    tabCatalog: '目录浏览',
    tabResourceTree: '当前资源树',
    searchModels: '搜索 9 大类资产 (名称 / ID)...',
    noModelsFound: '未找到匹配的资产',
    loadingModels: '正在加载资产目录...',
    toastModelSwitched: (name) => `已切换至 ${name}`,
    toastModelFailed: '切换干员失败',
    switchingModel: (name) => `正在载入 ${name}...`,
    dockCamera: '机位',
    dockBackgrounds: '背景',
    dockRenderMode: '白模/线框',
    dockExpressions: '表情',
    dockShading: '着色',
    dockRimLights: '轮廓光',
    dockShadows: '阴影',
    dockVisualEffects: '视觉特效',
    dockOutlines: '描边',
    dockGlow: '发光',
    dockLockCamera: '锁定镜头',
    dockResetView: '重置视角',
    dockMapWalk: '地图漫步',
    mapWalkTitle: '3D 俯视角漫步',
    mapWalkHint: '左键点地/按住跟随鼠标走位 · 方向键移动 · 右键/Shift疾跑 · A/Q/W/E/R 朝鼠标施法 · S 取消',
    walkStamina: '体力',
    walkExit: '退出 (M)',
    scMapWalk: '3D 俯视角战斗漫步',
    skillAutoName: '普攻',
    skillQName: '战技',
    skillWName: '连携',
    skillEName: '突进',
    skillRName: '终结技',
    brawlCancelAim: '鼠标瞄准 · 松手/左键释放 · S / 右键取消',
    brawlCancelRelease: '已取消施法',
    toastMapWalkOn: '已进入战斗漫步：左键点地/跟随鼠标走位，A/Q/W/E/R 朝鼠标释放技能',
    toastMapWalkOff: '已退出地图漫步模式',

    // Sliders
    clickResetLight: '点击重置光照角度',
    clickResetFov: '点击重置视野为 20°',

    // Modals
    shortcutsTitle: '快捷键说明',
    scOrbit: '旋转视角',
    scLeftDrag: '左键拖拽',
    scPan: '平移视角',
    scRightDrag: '右键 / Shift+拖拽',
    scZoom: '缩放视角',
    scWheel: '滚轮',
    scPlayPause: '播放 / 暂停',
    scStepFrames: '上一帧 / 下一帧',
    scHideUi: '隐藏 / 显示界面',
    scScreenshot: '快速截图',
    scResetView: '重置视角',
    scWireframe: '切换着色 / 白模 / 线框',
    scClose: '关闭面板 / 弹窗',

    aboutTitle: '关于 / 管线信息',
    aboutSubtitle: 'Endfield 本地离线 3D 展示台',
    statVertices: '顶点数',
    statTriangles: '三角面',
    statMotions: '原生动画',
    statMorphs: '原生表情',
    metaAsset: '角色资产',
    metaMaps: '原生贴图通道',
    metaMapsDefault: 'Diffuse / Normal / PBR-M / _RD / _RS / Hair / Face / VFX',
    metaPipeline: '渲染管线',
    metaPipelineDesc: 'Three.js 原生管线 · HGRP/CharacterNPR · MagicaBoneCloth 12 组物理 · 原生骨骼表情',

    // Loading & Toasts
    loadingInit: '正在初始化渲染器与模型资源...',
    loadingModel: '正在载入原生模型...',
    loadingMotionsStage: '正在加载动作库...',
    toastViewReset: '视角已重置',
    toastSettingsReset: '已重置全部设置',
    toastMorphsReset: '表情已重置',
    toastScreenshotSaved: '已保存截图',
    toastScreenshotFailed: '截图失败，请重试',
    toastModeShaded: '渲染模式：着色',
    toastModeClay: '渲染模式：白模',
    toastModeWireframe: '渲染模式：线框',
    toastMotionFailed: '动画载入失败',
    toastUiHiddenHint: '界面已隐藏，按 H 恢复',
    catUncategorized: '其他动画',
  },

  en: {
    brandTitle: 'Endfield Studio',
    homeTooltip: 'Endfield Studio (Reset View)',
    hideUiTooltip: 'Hide UI (H)',
    showUiTooltip: 'Show UI (H)',
    screenshotTooltip: 'Quick Screenshot (T)',
    screenshotOptionsTooltip: 'Screenshot Options',
    screenshotOptions: 'Screenshot Options',
    ssBackground: 'Background',
    ssDefault: 'Default',
    ssTransparent: 'Transparent',
    ssSize: 'Scale',
    ssAspect: 'Aspect Ratio',
    ssOriginal: 'Original',
    ssCaptureNow: 'Capture PNG (T)',
    fullscreenTooltip: 'Fullscreen',
    themeTooltip: 'Toggle Light / Dark',
    langTooltip: 'Switch Language / 切换语言',
    langLabel: 'English',
    settings: 'Settings',

    secShading: 'Shading',
    secLighting: 'Lighting',
    secPhysics: 'Physics',
    secCamera: 'Camera',
    secBackdrop: 'Backdrop',
    secPlayback: 'Playback',
    secQuality: 'Antialiasing & Quality',
    secOther: 'Other',

    optShading: 'Shading',
    optOutlines: 'Outlines',
    optLitOutlines: 'Lit Outlines',
    optSurfaceDetail: 'Surface Detail / Normal',
    optHairShine: 'Hair Shine',
    optEyesThroughHair: 'Eyes Through Hair',
    optVividHighlights: 'Vivid Highlights',
    optGlow: 'Emissive / Highlights',
    optClothIridescence: 'Cloth Iridescence',
    optVisualEffects: 'Visual Effects',
    optSkinLift: 'Skin Lift',
    optShadows: 'Shadows',
    optHairEyeShadows: 'Hair & Eye Shadows',
    optStationaryLight: 'Stationary Light',
    optRimLights: 'Rim Lights',
    optFloorShadows: 'Floor Shadows',
    optBrightness: 'Brightness',
    optLightAngle: 'Light Angle',
    optClothPhysics: 'Cloth & Hair Physics',
    optWindStrength: 'Wind Strength',
    optShowOrbitPoint: 'Show Orbit Point',
    optShowGizmo: 'Orientation Gizmo',
    optShowRightSliders: 'Camera & Light Sliders',
    optOrthographic: 'Orthographic View',
    optFov: 'Field of View',
    optBackgroundGrid: 'Background Grid',
    optShowPlaybackBar: 'Show Playback Bar',
    optAutoplay: 'Autoplay on Load',
    optAaMode: 'Antialiasing',
    aaOff: 'Off',
    optAnisotropy: 'Texture Filtering',
    optRenderMode: 'Render Mode',
    modeShaded: 'Shaded',
    modeClay: 'Clay',
    modeWireframe: 'Wireframe',
    optSkeleton: 'Skeleton',
    optShowStats: 'Performance Stats',
    resetSettings: 'Reset Settings',

    backgrounds: 'Backgrounds',
    bgMenuLight: 'Light Menu',
    bgMenuDark: 'Dark Menu',
    bgGrid: 'Grid',
    bgBlack: 'Black',
    bgWhite: 'White',
    bgGray: 'Mid Gray',
    bgCustomColor: 'Custom',

    animations: 'Animations',
    tabFeatured: 'Featured',
    tabAllMotions: 'All Animations',
    searchMotions: 'Search animations...',
    loadingMotions: 'Loading animation library...',
    noMotionsFound: 'No matching animations',
    expressions: 'Expressions',
    reset: 'Reset',
    tabFeaturedExpressions: 'Presets',
    tabAllExpressions: (n) => `All Expressions (${n})`,
    searchExpressions: 'Search expressions...',
    noExpressionsFound: 'No matching expressions',
    tabAllMorphs: (n) => `All Morphs (${n})`,
    searchMorphs: 'Search morph targets...',
    noMorphsFound: 'No matching morph targets',

    cameraPresets: 'Camera Presets',
    quickViewMode: 'Render Mode',
    camOverview: 'Overview',
    camFull: 'Full Body',
    camClose: 'Close-Up',
    camGear: 'Gear',
    camSkill: 'Skill',
    camWeapon: 'Weapon',

    togglePlaybackBar: 'Collapse / Expand Playback Bar',
    prevFrame: 'Previous Frame (←)',
    playPause: 'Play / Pause (Space)',
    nextFrame: 'Next Frame (→)',
    playbackSpeed: 'Playback Speed',
    loopToggle: 'Loop Playback',

    dockAnimations: 'Animations',
    dockModels: 'Models',
    models: 'Asset Catalog',
    tabCatalog: 'Catalog',
    tabResourceTree: 'Resource Tree',
    searchModels: 'Search 9 categories (name / ID)...',
    noModelsFound: 'No matching assets',
    loadingModels: 'Loading catalog...',
    toastModelSwitched: (name) => `Switched to ${name}`,
    toastModelFailed: 'Failed to switch operator',
    switchingModel: (name) => `Loading ${name}...`,
    dockCamera: 'Cameras',
    dockBackgrounds: 'Backdrops',
    dockRenderMode: 'Clay/Wire',
    dockExpressions: 'Expressions',
    dockShading: 'Shading',
    dockRimLights: 'Rim Lights',
    dockShadows: 'Shadows',
    dockVisualEffects: 'VFX',
    dockOutlines: 'Outlines',
    dockGlow: 'Glow',
    dockLockCamera: 'Lock Cam',
    dockResetView: 'Reset View',
    dockMapWalk: 'Map Walk',
    mapWalkTitle: 'Top-Down Walk',
    mapWalkHint: 'Left-Click/Hold to Follow Cursor · Arrows Move · Right-Hold/Shift Sprint · A/Q/W/E/R Cursor Aim · S Cancel',
    walkStamina: 'Stamina',
    walkExit: 'Exit (M)',
    scMapWalk: 'Top-Down Combat Walk Mode',
    skillAutoName: 'Attack',
    skillQName: 'Skill Q',
    skillWName: 'Combo',
    skillEName: 'Dash',
    skillRName: 'Ultimate',
    brawlCancelAim: 'Cursor Aim · Release/Left-Click Cast · S / Right-Click Cancel',
    brawlCancelRelease: 'Cast Canceled',
    toastMapWalkOn: 'Combat Walk active: Click/Hold to follow cursor, A/Q/W/E/R cast toward mouse',
    toastMapWalkOff: 'Exited Map Walk mode',

    clickResetLight: 'Click to reset light angle',
    clickResetFov: 'Click to reset FOV to 20°',

    shortcutsTitle: 'Keyboard Shortcuts',
    scOrbit: 'Orbit Camera',
    scLeftDrag: 'Left Drag',
    scPan: 'Pan Camera',
    scRightDrag: 'Right / Shift+Drag',
    scZoom: 'Zoom Camera',
    scWheel: 'Mouse Wheel',
    scPlayPause: 'Play / Pause',
    scStepFrames: 'Prev / Next Frame',
    scHideUi: 'Hide / Show UI',
    scScreenshot: 'Quick Screenshot',
    scResetView: 'Reset View',
    scWireframe: 'Cycle Shaded / Clay / Wireframe',
    scClose: 'Close Popovers & Modals',

    aboutTitle: 'About / Pipeline Info',
    aboutSubtitle: 'Endfield Local Offline 3D Showcase',
    statVertices: 'Vertices',
    statTriangles: 'Triangles',
    statMotions: 'Native Motions',
    statMorphs: 'Native Expressions',
    metaAsset: 'Character Asset',
    metaMaps: 'Native Endfield Maps',
    metaMapsDefault: 'Diffuse / Normal / PBR-M / _RD / _RS / Hair / Face / VFX',
    metaPipeline: 'Render Pipeline',
    metaPipelineDesc: 'Native Three.js Pipeline · HGRP/CharacterNPR · MagicaBoneCloth (12 Chains) · Bone Expressions',

    loadingInit: 'Initializing renderer and character assets...',
    loadingModel: 'Loading native operator model...',
    loadingMotionsStage: 'Loading animation library...',
    toastViewReset: 'View reset',
    toastSettingsReset: 'All settings reset',
    toastMorphsReset: 'Expressions reset',
    toastScreenshotSaved: 'Screenshot saved',
    toastScreenshotFailed: 'Screenshot failed',
    toastModeShaded: 'Render Mode: Shaded',
    toastModeClay: 'Render Mode: Clay',
    toastModeWireframe: 'Render Mode: Wireframe',
    toastMotionFailed: 'Failed to load animation',
    toastUiHiddenHint: 'UI hidden — press H to restore',
    catUncategorized: 'Other',
  },
};

/* ==========================================================================
   Default Configuration & Catalogs
   ========================================================================== */
const SPEED_STEPS = [0.25, 0.5, 1, 1.5, 2];
const RENDER_MODE_CYCLE = ['shaded', 'clay', 'wireframe'];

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
  skinLift: 0, // 0..100 in UI; mapped to 0..1 in renderer
  // Lighting
  shadows: true,
  hairEyeShadows: true,
  stationaryLight: false,
  rimLights: false,
  floorShadows: true,
  brightness: 2.0,
  lightAngle: 0,
  // Physics
  clothPhysics: true,
  windStrength: 12, // 0..100 in UI; mapped to 0..1 in renderer
  // Camera
  showOrbitPoint: false,
  showGizmo: true,
  showRightSliders: true,
  orthographic: false,
  fov: 20,
  lockCamera: false,
  // Backdrop
  background: 'menu-light',
  backgroundColor: '#242936',
  backgroundGrid: false,
  // Playback
  showPlaybackBar: true,
  autoplay: true,
  // Quality
  aaMode: 'msaa',
  anisotropy: 8,
  // Other
  renderMode: 'shaded',
  skeleton: false,
  showStats: false,
};

const BG_PRESETS = [
  { id: 'menu-light', i18nKey: 'bgMenuLight', swatchClass: 'swatch-menu-light' },
  { id: 'menu-dark', i18nKey: 'bgMenuDark', swatchClass: 'swatch-menu-dark' },
  { id: 'grid', i18nKey: 'bgGrid', swatchClass: 'swatch-grid' },
  { id: 'black', i18nKey: 'bgBlack', swatchClass: 'swatch-black' },
  { id: 'white', i18nKey: 'bgWhite', swatchClass: 'swatch-white' },
  { id: 'gray', i18nKey: 'bgGray', swatchClass: 'swatch-gray' },
  { id: 'custom', i18nKey: 'bgCustomColor', swatchClass: 'swatch-custom', isCustom: true },
];

const FALLBACK_CAMERA_PRESETS = [
  { id: 'overview', labelZh: '总览', labelEn: 'Overview', fov: 20 },
  { id: 'fullbody', labelZh: '全身', labelEn: 'Full Body', fov: 20 },
  { id: 'portrait', labelZh: '近景', labelEn: 'Close-Up', fov: 20 },
  { id: 'equip', labelZh: '装备', labelEn: 'Gear', fov: 25 },
  { id: 'skill', labelZh: '技能', labelEn: 'Skill', fov: 25 },
  { id: 'weapon', labelZh: '武器', labelEn: 'Weapon', fov: 45 },
  { id: 'moba', labelZh: '俯瞰 · LOL', labelEn: 'MOBA Top-Down', fov: 30 },
];

const CATEGORY_LABELS_ZH = {
  featured: '菜单 / 精选',
  featured_menu: '菜单 / 精选',
  menu: '菜单动画',
  movement: '移动',
  poses: '姿势 / 互动',
  battle: '战斗',
  dialog: '剧情 / 对话',
  idle: '待机 / 展示',
  stand: '待机 / 展示',
  lobby: '展示 / 大厅',
  move: '移动 / 奔跑',
  locomotion: '移动 / 奔跑',
  combat: '战斗 / 攻击',
  attack: '攻击',
  skill: '技能 / 终结技',
  ultimate: '终结技',
  emote: '交互 / 表情',
  interact: '姿势 / 互动',
  interaction: '交互动作',
  hit: '受击 / 防御',
  other: '其他动作',
};

/* ==========================================================================
   Application State
   ========================================================================== */
const state = {
  lang: 'zh',
  dark: false,
  uiHidden: false,
  playbackCollapsed: false,
  options: { ...DEFAULT_OPTIONS },
  skinLiftNormalized: false, // true if renderer stores skinLift in 0..1
  windNormalized: false, // true if renderer stores windStrength in 0..1
  bgKeyMap: {
    'menu-light': 'menu-light',
    'menu-dark': 'menu-dark',
    grid: 'grid',
    black: 'black',
    white: 'white',
    gray: 'gray',
    custom: 'custom',
  },
  defaultLightAngle: 0,
  defaultFov: 20,

  // Screenshot options
  screenshot: {
    background: 'default',
    scale: 1,
    aspect: 'original',
  },

  // Active popovers / drawers / modals
  activePopover: null, // 'screenshot' | 'settings' | 'camera' | 'backgrounds' | null
  activeModal: null, // 'shortcuts' | 'about' | null
  leftDrawerOpen: false,
  modelsDrawerOpen: false,
  rightDrawerOpen: false,

  // Models & Warfarin 9-Category Catalog
  models: [],
  activeModelId: 'chr_0036_jsspsi',
  modelSearch: '',
  modelSwitchSeq: 0,
  mapWalkMode: false,
  mapWalkFollow: true,
  mapWalkSpeed: 1.0,
  mapWalkStamina: 100,
  mapWalkSprinting: false,
  mapWalkExhausted: false,
  walkClipCache: new Map(),
  catalogCategories: [],
  catalogCounts: {},
  catalogTotal: 0,
  catalogItems: [],
  activeCatalogKind: 'operator',
  modelDrawerTab: 'catalog', // 'catalog' | 'tree'
  catalogLimit: 120,
  inspectedItemId: 'chr_0036_jsspsi',
  inspectedItem: null,

  // Camera
  activeCameraPreset: null,

  // Motions
  motions: [],
  motionCategories: [],
  activeMotionCategory: 'all',
  motionTab: 'featured', // 'featured' | 'all'
  motionSearch: '',
  collapsedGroups: new Set(),
  activeMotionId: null,
  motionLoadSeq: 0,
  loadingMotionId: null,

  // Playback
  playing: true,
  loop: true,
  speedIndex: 2, // 1x
  time: 0,
  duration: 0,
  frame: 0,
  totalFrames: 0,
  fps: 30,
  isScrubbing: false,

  // Expressions & Morphs
  expressionTab: 'presets', // 'presets' | 'morphs'
  activeExpressionId: null,
  expressions: [],
  featuredExpressions: [],
  expressionLoadSeq: 0,
  expressionCache: new Map(),
  morphNames: [],
  morphValues: new Map(),
  morphSearch: '',

  // Model Info
  modelInfo: null,
};

let studio = null;

/* ==========================================================================
   DOM References
   ========================================================================== */
const $ = (id) => document.getElementById(id);

const dom = {
  canvasHost: $('canvas-host'),
  gizmoCanvas: $('gizmo-canvas'),
  gizmoWrap: $('gizmo-wrap'),
  loadingOverlay: $('loading-overlay'),
  loadingGlyph: $('loading-glyph'),
  loadingTitle: $('loading-title'),
  loadingStatus: $('loading-status'),
  loadingBarFill: $('loading-bar-fill'),
  loadingError: $('loading-error'),
  toastContainer: $('toast-container'),

  // Top bar
  btnHome: $('btn-home'),
  brandTooltip: $('brand-tooltip'),
  btnHideUi: $('btn-hide-ui'),
  btnRestoreUi: $('btn-restore-ui'),
  btnScreenshot: $('btn-screenshot'),
  btnScreenshotMenu: $('btn-screenshot-menu'),
  btnScreenshotGo: $('btn-screenshot-go'),
  btnFullscreen: $('btn-fullscreen'),
  btnTheme: $('btn-theme'),
  btnLang: $('btn-lang'),
  langLabel: $('lang-label'),
  btnSettings: $('btn-settings'),

  // Stats
  statsPill: $('stats-pill'),
  statFps: $('stat-fps'),
  statDraw: $('stat-draw'),
  statTris: $('stat-tris'),
  statTex: $('stat-tex'),

  // Popovers
  popoverScreenshot: $('popover-screenshot'),
  popoverSettings: $('popover-settings'),
  popoverCamera: $('popover-camera'),
  popoverBackgrounds: $('popover-backgrounds'),
  btnResetSettings: $('btn-reset-settings'),
  settingsBgSwatches: $('settings-bg-swatches'),
  settingsBgColor: $('settings-bg-color'),
  settingsBgHex: $('settings-bg-hex'),
  cameraPresetGrid: $('camera-preset-grid'),
  bgSwatchGrid: $('bg-swatch-grid'),

  // Drawers
  drawerAnimations: $('drawer-animations'),
  drawerModels: $('drawer-models'),
  drawerExpressions: $('drawer-expressions'),
  motionCountBadge: $('motion-count-badge'),
  motionOperatorBar: $('motion-operator-bar'),
  motionTabs: $('motion-tabs'),
  motionCategoryPills: $('motion-category-pills'),
  motionSearch: $('motion-search'),
  motionSearchClear: $('motion-search-clear'),
  motionList: $('motion-list'),
  modelCountBadge: $('model-count-badge'),
  modelDrawerTabs: $('model-drawer-tabs'),
  catalogCategoryPills: $('catalog-category-pills'),
  modelSearchWrap: $('model-search-wrap'),
  modelSearch: $('model-search'),
  modelSearchClear: $('model-search-clear'),
  modelList: $('model-list'),
  modelResourceTree: $('model-resource-tree'),

  btnResetMorphs: $('btn-reset-morphs'),
  expressionTabs: $('expression-tabs'),
  tabAllMorphsBtn: $('tab-all-morphs-btn'),
  morphSearchWrap: $('morph-search-wrap'),
  morphSearch: $('morph-search'),
  morphSearchClear: $('morph-search-clear'),
  expressionPresetsList: $('expression-presets-list'),
  morphSlidersList: $('morph-sliders-list'),

  // Playback
  btnTogglePlaybackBar: $('btn-toggle-playback-bar'),
  btnPrevFrame: $('btn-prev-frame'),
  btnPlayPause: $('btn-play-pause'),
  btnNextFrame: $('btn-next-frame'),
  btnSpeed: $('btn-speed'),
  btnLoop: $('btn-loop'),
  playbackSlider: $('playback-slider'),
  pbTimecode: $('pb-timecode'),
  pbFrame: $('pb-frame'),

  // Dock
  dockAnimations: $('dock-animations'),
  dockModels: $('dock-models'),
  dockCamera: $('dock-camera'),
  dockMapWalk: $('dock-mapWalk'),
  dockBackgrounds: $('dock-backgrounds'),
  mapWalkHud: $('map-walk-hud'),
  walkStaminaWrap: $('walk-stamina-wrap'),
  walkStaminaLabel: $('walk-stamina-label'),
  walkStaminaFill: $('walk-stamina-fill'),
  walkStaminaVal: $('walk-stamina-val'),
  vfxLoadingPill: $('vfx-loading-pill'),
  vfxLoadingText: $('vfx-loading-text'),
  walkSkillDock: $('walk-skill-dock'),
  brawlCancelHint: $('brawl-cancel-hint'),
  brawlCancelLabel: $('brawl-cancel-label'),
  skillBtns: {
    attack: $('skill-btn-attack'),
    q: $('skill-btn-q'),
    w: $('skill-btn-w'),
    e: $('skill-btn-e'),
    r: $('skill-btn-r'),
  },
  btnWalkExit: $('btn-walk-exit'),
  dockRendermode: $('dock-rendermode'),
  dockRendermodeLabel: $('dock-rendermode-label'),
  dockExpressions: $('dock-expressions'),
  dockLockCamera: $('dock-lockCamera'),
  dockResetView: $('dock-resetView'),

  // Utility & Right Sliders
  btnShortcuts: $('btn-shortcuts'),
  btnAbout: $('btn-about'),
  rightSliders: $('right-sliders'),
  btnStationaryLight: $('btn-stationary-light'),
  btnOrthographic: $('btn-orthographic'),
  vtrackLight: $('vtrack-light'),
  vfillLight: $('vfill-light'),
  vthumbLight: $('vthumb-light'),
  vreadoutLight: $('vreadout-light'),
  vpillFov: $('vpill-fov'),
  vtrackFov: $('vtrack-fov'),
  vfillFov: $('vfill-fov'),
  vthumbFov: $('vthumb-fov'),
  vreadoutFov: $('vreadout-fov'),

  // Modals
  modalBackdrop: $('modal-backdrop'),
  modalShortcuts: $('modal-shortcuts'),
  modalAbout: $('modal-about'),
  aboutModalTitle: $('about-modal-title'),
  aboutVertices: $('about-vertices'),
  aboutTriangles: $('about-triangles'),
  aboutMotions: $('about-motions'),
  aboutMorphs: $('about-morphs'),
  aboutMaps: $('about-maps'),
  aboutSubtitle: $('about-subtitle'),
  aboutAssetName: $('about-asset-name'),
};

/* ==========================================================================
   Helpers
   ========================================================================== */
function t(key, ...args) {
  const dict = I18N[state.lang] || I18N.zh;
  const val = dict[key] ?? I18N.zh[key] ?? key;
  return typeof val === 'function' ? val(...args) : val;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function formatTime(sec) {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function formatDurationShort(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0.0s';
  if (sec < 60) return `${sec.toFixed(1)}s`;
  return formatTime(sec);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatNumber(n) {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US');
}

function isEditableTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

let toastTimer = null;
function showToast(message) {
  if (!message) return;
  dom.toastContainer.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 220);
  }, 1900);
}

function setLoading(percent, message) {
  if (Number.isFinite(percent)) {
    dom.loadingBarFill.style.width = `${clamp(percent, 2, 100)}%`;
  }
  if (message) {
    dom.loadingStatus.textContent = message;
  }
}

function hideLoading() {
  dom.loadingOverlay.classList.add('fade-out');
}

function showLoadingError(msg) {
  dom.loadingError.textContent = msg;
  dom.loadingError.classList.remove('hidden');
}

/* ==========================================================================
   i18n Live Translation
   ========================================================================== */
function applyTranslations() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  dom.langLabel.textContent = t('langLabel');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    el.setAttribute('title', t(key));
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    el.setAttribute('placeholder', t(key));
  });

  dom.btnRestoreUi.setAttribute('title', t('showUiTooltip'));
  updateExpressionTabHeader();

  updateRenderModeDockLabel();
  renderCameraPresets();
  renderBackgroundSwatches();
  renderMotionCategoryPills();
  renderMotionList();
  renderCatalogCategoryPills();
  renderModelList();
  renderResourceTree();
  renderExpressionPresets();
  updateBrandForActiveModel();
}

/* ==========================================================================
   Renderer Option Synchronization
   ========================================================================== */
function detectRendererConventions() {
  if (!studio) return;
  const rawOpts = typeof studio.getOptions === 'function'
    ? studio.getOptions()
    : (studio.options || null);

  if (!rawOpts || typeof rawOpts !== 'object') return;

  // Detect whether skinLift & windStrength are stored in 0..1 or 0..100
  if (typeof rawOpts.skinLift === 'number') {
    state.skinLiftNormalized = rawOpts.skinLift <= 1.0 && rawOpts.skinLift >= 0;
  } else {
    state.skinLiftNormalized = true;
  }
  if (typeof rawOpts.windStrength === 'number') {
    state.windNormalized = rawOpts.windStrength <= 1.0 && rawOpts.windStrength >= 0;
  } else {
    state.windNormalized = true;
  }

  // Detect menu-light / light-menu background naming convention if renderer exposes it
  const rawBg = rawOpts.backdrop ?? rawOpts.background;
  if (typeof rawBg === 'string') {
    if (rawBg === 'light-menu' || rawBg === 'dark-menu') {
      state.bgKeyMap['menu-light'] = 'light-menu';
      state.bgKeyMap['menu-dark'] = 'dark-menu';
    } else if (rawBg === 'light' || rawBg === 'dark') {
      state.bgKeyMap['menu-light'] = 'light';
      state.bgKeyMap['menu-dark'] = 'dark';
    }
  }

  if (typeof rawOpts.lightAngle === 'number') {
    state.defaultLightAngle = Math.round(rawOpts.lightAngle);
  }
  if (typeof rawOpts.fov === 'number') {
    state.defaultFov = Math.round(rawOpts.fov);
  }

  syncStateFromRendererOptions(rawOpts);
}

function normalizeBgFromRenderer(bgKey) {
  if (!bgKey) return 'menu-light';
  for (const [canonical, mapped] of Object.entries(state.bgKeyMap)) {
    if (mapped === bgKey) return canonical;
  }
  return bgKey;
}

function syncStateFromRendererOptions(rawOpts) {
  if (!rawOpts || typeof rawOpts !== 'object') return;
  for (const key of Object.keys(DEFAULT_OPTIONS)) {
    let val;
    if (key === 'background') {
      val = rawOpts.backdrop ?? rawOpts.background;
      if (val === undefined) continue;
      val = normalizeBgFromRenderer(val);
    } else if (key === 'backgroundColor') {
      val = rawOpts.customBgColor ?? rawOpts.backgroundColor;
      if (val === undefined) continue;
    } else if (key in rawOpts) {
      val = rawOpts[key];
      if (key === 'skinLift' && typeof val === 'number') {
        val = state.skinLiftNormalized ? Math.round(val * 100) : Math.round(val);
      } else if (key === 'windStrength' && typeof val === 'number') {
        val = state.windNormalized ? Math.round(val * 100) : Math.round(val);
      }
    } else {
      continue;
    }
    state.options[key] = val;
  }
  syncAllOptionControls();
}

function pushOptionToRenderer(key, val) {
  if (!studio || typeof studio.setOption !== 'function') return;
  let outVal = val;
  if (key === 'skinLift') {
    outVal = state.skinLiftNormalized ? val / 100 : val;
  } else if (key === 'windStrength') {
    outVal = state.windNormalized ? val / 100 : val;
  } else if (key === 'background') {
    outVal = state.bgKeyMap[val] || val;
  } else if (key === 'anisotropy') {
    outVal = Number(val);
  }
  try {
    studio.setOption(key, outVal);
  } catch (err) {
    console.warn(`[JsspsiStudio] setOption(${key}) error:`, err);
  }
}

function setOption(key, val, { skipRenderer = false } = {}) {
  state.options[key] = val;
  if (!skipRenderer) {
    pushOptionToRenderer(key, val);
  }
  applyOptionToUI(key, val);
}

function applyOptionToUI(key, val) {
  // Checkboxes in Settings
  const cb = document.querySelector(`input.switch[data-opt="${key}"]`);
  if (cb) cb.checked = Boolean(val);

  // Sliders in Settings
  const slider = document.querySelector(`input.h-slider[data-opt-range="${key}"]`);
  if (slider && Number(slider.value) !== Number(val)) {
    slider.value = String(val);
  }

  // Segmented controls in Settings & Camera popover
  document.querySelectorAll(`[data-opt-seg="${key}"] .seg-btn`).forEach((btn) => {
    btn.classList.toggle('active', String(btn.dataset.value) === String(val));
  });

  // Dock toggle buttons
  const dockOptBtn = document.querySelector(`.dock-btn[data-dock-opt="${key}"]`);
  if (dockOptBtn) {
    dockOptBtn.classList.toggle('active', Boolean(val));
  }

  // Specific side-effects
  switch (key) {
    case 'skinLift': {
      const lbl = $('val-skinLift');
      if (lbl) lbl.textContent = `${Math.round(Number(val))}%`;
      break;
    }
    case 'windStrength': {
      const lbl = $('val-windStrength');
      if (lbl) lbl.textContent = `${Math.round(Number(val))}%`;
      break;
    }
    case 'brightness': {
      const lbl = $('val-brightness');
      if (lbl) lbl.textContent = Number(val).toFixed(2);
      break;
    }
    case 'lightAngle': {
      const deg = Math.round(Number(val));
      const lbl = $('val-lightAngle');
      if (lbl) lbl.textContent = `${deg}°`;
      updateVerticalSliderUI('light', deg, 0, 360, `${deg}°`);
      break;
    }
    case 'fov': {
      const deg = Math.round(Number(val));
      const lbl = $('val-fov');
      if (lbl) lbl.textContent = `${deg}°`;
      updateVerticalSliderUI('fov', deg, 10, 75, `${deg}°`);
      break;
    }
    case 'stationaryLight':
      dom.btnStationaryLight.classList.toggle('active', Boolean(val));
      break;
    case 'orthographic':
      dom.btnOrthographic.classList.toggle('active', Boolean(val));
      dom.vpillFov.classList.toggle('dimmed', Boolean(val));
      break;
    case 'showGizmo':
      dom.gizmoWrap.classList.toggle('hidden', !val);
      break;
    case 'showRightSliders':
      dom.rightSliders.classList.toggle('hidden', !val);
      break;
    case 'showPlaybackBar':
      document.body.classList.toggle('playback-hidden', !val);
      break;
    case 'showStats':
      dom.statsPill.classList.toggle('hidden', !val);
      break;
    case 'lockCamera': {
      const unlocked = dom.dockLockCamera.querySelector('.icon-unlocked');
      const locked = dom.dockLockCamera.querySelector('.icon-locked');
      if (unlocked && locked) {
        unlocked.classList.toggle('hidden', Boolean(val));
        locked.classList.toggle('hidden', !val);
      }
      break;
    }
    case 'renderMode':
      updateRenderModeDockLabel();
      break;
    case 'background':
      syncBackgroundSelectionUI();
      break;
    case 'backgroundColor':
      dom.settingsBgColor.value = val;
      dom.settingsBgHex.textContent = String(val).toUpperCase();
      syncBackgroundSelectionUI();
      break;
    default:
      break;
  }
}

function syncAllOptionControls() {
  for (const [k, v] of Object.entries(state.options)) {
    applyOptionToUI(k, v);
  }
}

function updateRenderModeDockLabel() {
  const mode = state.options.renderMode || 'shaded';
  dom.dockRendermode.classList.toggle('active', mode !== 'shaded');
  const shadingBtn = $('dock-shading') || document.querySelector('.dock-btn[data-option="shading"]');
  if (shadingBtn) {
    shadingBtn.classList.toggle('active', mode === 'shaded' && Boolean(state.options.shading));
  }
  if (mode === 'clay') {
    dom.dockRendermodeLabel.textContent = t('modeClay');
  } else if (mode === 'wireframe') {
    dom.dockRendermodeLabel.textContent = t('modeWireframe');
  } else {
    dom.dockRendermodeLabel.textContent = t('dockRenderMode');
  }
}

/* ==========================================================================
   Popovers, Drawers & Modals Management
   ========================================================================== */
const POPOVER_MAP = {
  screenshot: () => dom.popoverScreenshot,
  settings: () => dom.popoverSettings,
  camera: () => dom.popoverCamera,
  backgrounds: () => dom.popoverBackgrounds,
};

function setActivePopover(name) {
  state.activePopover = state.activePopover === name ? null : name;
  for (const [key, getter] of Object.entries(POPOVER_MAP)) {
    const el = getter();
    el.classList.toggle('hidden', state.activePopover !== key);
  }
  dom.btnScreenshotMenu.classList.toggle('active', state.activePopover === 'screenshot');
  dom.btnScreenshotMenu.setAttribute('aria-expanded', String(state.activePopover === 'screenshot'));
  dom.btnSettings.classList.toggle('active', state.activePopover === 'settings');
  dom.btnSettings.setAttribute('aria-expanded', String(state.activePopover === 'settings'));
  dom.dockCamera.classList.toggle('active', state.activePopover === 'camera');
  dom.dockBackgrounds.classList.toggle('active', state.activePopover === 'backgrounds');
}

function closeAllPopovers() {
  if (!state.activePopover) return;
  setActivePopover(null);
}

function setLeftDrawer(open) {
  state.leftDrawerOpen = Boolean(open);
  if (state.leftDrawerOpen && state.modelsDrawerOpen) {
    state.modelsDrawerOpen = false;
    dom.drawerModels?.classList.add('hidden');
    dom.dockModels?.classList.remove('active');
  }
  dom.drawerAnimations.classList.toggle('hidden', !state.leftDrawerOpen);
  dom.dockAnimations.classList.toggle('active', state.leftDrawerOpen);
}

function setModelsDrawer(open) {
  state.modelsDrawerOpen = Boolean(open);
  if (state.modelsDrawerOpen && state.leftDrawerOpen) {
    state.leftDrawerOpen = false;
    dom.drawerAnimations?.classList.add('hidden');
    dom.dockAnimations?.classList.remove('active');
  }
  dom.drawerModels?.classList.toggle('hidden', !state.modelsDrawerOpen);
  dom.dockModels?.classList.toggle('active', state.modelsDrawerOpen);
}

function setRightDrawer(open) {
  state.rightDrawerOpen = Boolean(open);
  dom.drawerExpressions.classList.toggle('hidden', !state.rightDrawerOpen);
  dom.dockExpressions.classList.toggle('active', state.rightDrawerOpen);
  document.body.classList.toggle('right-drawer-open', state.rightDrawerOpen);
}

function openModal(name) {
  closeAllPopovers();
  state.activeModal = name;
  dom.modalBackdrop.classList.remove('hidden');
  dom.modalShortcuts.classList.toggle('hidden', name !== 'shortcuts');
  dom.modalAbout.classList.toggle('hidden', name !== 'about');
  if (name === 'about') {
    refreshAboutModalStats();
  }
}

function closeModals() {
  state.activeModal = null;
  dom.modalBackdrop.classList.add('hidden');
  dom.modalShortcuts.classList.add('hidden');
  dom.modalAbout.classList.add('hidden');
}

const JSSPSI_BUILTIN_SKILL_CLIP_IDS = ['si_005', 'si_006', 'si_007', 'si_008', 'si_011', 'si_012', 'si_014', 'si_015', 'si_017', '3c_dash'];
const combatProfileCache = new Map();
const skillClipPackCache = new Map();
const retryingSkillClips = new Set();
let activeCombatProfile = null;
let loadedWeaponSignature = '';
let summonsLoadedForRenderer = null;
let activeSkillPackPromise = null;
let lastVfxPendingToastMs = 0;

function updateVfxLoadingUI(status = null) {
  const pill = dom.vfxLoadingPill;
  const txt = dom.vfxLoadingText;
  if (!pill || !txt) return;
  const st = status || studio?.getVfxStatus?.() || null;
  if (!state.mapWalkMode || !st || st.ready) {
    pill.classList.add('hidden');
    pill.classList.remove('is-error');
    return;
  }
  if (st.error) {
    pill.classList.remove('hidden');
    pill.classList.add('is-error');
    txt.textContent = state.lang === 'zh' ? '特效加载异常 (重试中)' : 'VFX load error';
    return;
  }
  pill.classList.remove('hidden');
  pill.classList.remove('is-error');
  if (st.total > 0) {
    const pct = Math.min(99, Math.round((st.loaded / st.total) * 100));
    txt.textContent = state.lang === 'zh'
      ? `特效下载中 ${st.loaded}/${st.total} (${pct}%)`
      : `VFX ${st.loaded}/${st.total} (${pct}%)`;
  } else {
    txt.textContent = state.lang === 'zh' ? '特效清单加载中...' : 'Loading VFX pack...';
  }
}

async function preloadCombatProfile(modelId = state.activeModelId) {
  if (!studio) return null;
  const mid = modelId || 'chr_0036_jsspsi';
  const profile = await fetchCombatProfile(mid);
  if (mid !== state.activeModelId) return null;
  activeCombatProfile = profile;
  applySkillDockProfileUI(profile);
  await studio.setCombatProfile?.(profile, { waitForVfx: false });
  updateVfxLoadingUI();
  return profile;
}

async function fetchPackedMotionRaw(id, modelId = state.activeModelId) {
  const q = modelId ? `&model=${encodeURIComponent(modelId)}` : '';
  const res = await fetch(`/api/motion/${encodeURIComponent(id)}?format=packed${q}`);
  if (!res.ok) return null;
  const meta = await res.json();
  if (!meta?.binaryUrl) return null;
  const binRes = await fetch(meta.binaryUrl);
  if (!binRes.ok) return null;
  const buf = await binRes.arrayBuffer();
  return { meta, buf };
}

async function fetchCombatProfile(modelId) {
  const mid = modelId || 'chr_0036_jsspsi';
  if (combatProfileCache.has(mid)) return combatProfileCache.get(mid);
  try {
    const res = await fetch(`/api/combat/${encodeURIComponent(mid)}`);
    if (!res.ok) {
      combatProfileCache.set(mid, null);
      return null;
    }
    const json = await res.json();
    const prof = json?.available ? json : null;
    combatProfileCache.set(mid, prof);
    return prof;
  } catch {
    combatProfileCache.set(mid, null);
    return null;
  }
}

function applySkillDockProfileUI(profile) {
  const isDefaultJsspsi = !profile || profile.id === 'chr_0036_jsspsi';
  const icons = profile?.icons || {};
  const wantQ = icons.q || '/textures/vfx_jsspsi/icons/icon_skill_jsspsi_01.png';
  const wantW = icons.w || '/textures/vfx_jsspsi/icons/icon_combo_skill_jsspsi_01.png';
  const wantR = icons.r || '/textures/vfx_jsspsi/icons/icon_ultimate_skill_jsspsi_01.png';
  const elQ = $('skill-icon-q');
  const elW = $('skill-icon-w');
  const elR = $('skill-icon-r');
  if (elQ && elQ.getAttribute('src') !== wantQ) elQ.setAttribute('src', wantQ);
  if (elW && elW.getAttribute('src') !== wantW) elW.setAttribute('src', wantW);
  if (elR && elR.getAttribute('src') !== wantR) elR.setAttribute('src', wantR);

  const labelMap = {
    attack: profile?.skills?.attack?.labelZh || t('skillAutoName'),
    q: profile?.skills?.q?.labelZh || (isDefaultJsspsi ? '断锋' : t('skillQName')),
    w: profile?.skills?.w?.labelZh || t('skillWName'),
    e: profile?.skills?.e?.labelZh || t('skillEName'),
    r: profile?.skills?.r?.labelZh || t('skillRName'),
  };
  const keyMap = { attack: 'A / J', q: 'Q', w: 'W', e: 'E / Space', r: 'R' };
  const opName = state.lang === 'zh'
    ? (profile?.nameZh || getActiveModelDisplay().name)
    : (profile?.nameEn || getActiveModelDisplay().name);

  if (elQ) elQ.setAttribute('alt', labelMap.q);
  if (elW) elW.setAttribute('alt', labelMap.w);
  if (elR) elR.setAttribute('alt', labelMap.r);

  for (const [sid, btn] of Object.entries(dom.skillBtns || {})) {
    const nm = btn?.querySelector('.skill-name');
    const dispLabel = state.lang === 'zh'
      ? (profile?.skills?.[sid]?.labelZh || labelMap[sid])
      : (profile?.skills?.[sid]?.labelEn || labelMap[sid]);
    if (nm && dispLabel) nm.textContent = dispLabel;
    if (btn && dispLabel) {
      btn.setAttribute('title', `${opName} · ${dispLabel} (${keyMap[sid] || sid.toUpperCase()})`);
    }
  }
}

async function loadMapWalkSkillPack(renderer, modelId = state.activeModelId) {
  if (!renderer) return;
  const mid = modelId || 'chr_0036_jsspsi';
  const task = (async () => {
    const profile = await fetchCombatProfile(mid);
    if (mid !== state.activeModelId) return;
    activeCombatProfile = profile;
    applySkillDockProfileUI(profile);

    // Non-blocking: start VFX pack download immediately without stalling skill clips or weapons
    await renderer.setCombatProfile?.(profile, { waitForVfx: false });
    updateVfxLoadingUI();

    const s = new Set(['3c_dash']);
    if (profile?.skills) {
      for (const sk of Object.values(profile.skills)) {
        for (const st of sk.stages || []) {
          if (st.clipId) s.add(st.clipId);
        }
      }
    } else if (mid === 'chr_0036_jsspsi') {
      for (const cid of JSSPSI_BUILTIN_SKILL_CLIP_IDS) s.add(cid);
    }
    const clipIds = [...s];

    const clipKey = `${mid}:${clipIds.join(',')}`;
    const loadClipsPromise = (async () => {
      let clipMap = skillClipPackCache.get(clipKey);
      if (!clipMap) {
        const entries = await Promise.all(clipIds.map(async (cid) => [cid, await fetchPackedMotionRaw(cid, mid)]));
        clipMap = {};
        for (const [cid, val] of entries) {
          if (val) clipMap[cid] = val;
        }
        skillClipPackCache.set(clipKey, clipMap);
      }
      if (mid === state.activeModelId) {
        renderer.setSkillClips?.(clipMap, { replace: true });
      }
    })();

    const mainUrl = profile
      ? (profile.weapons?.main?.url || null)
      : '/models/wpn_claym_0018_refined.glb';
    const offhandUrl = profile
      ? (profile.weapons?.offhand?.url || null)
      : '/models/jsspsi_inkbrush.glb';
    const wSig = `${mid}|${mainUrl || ''}|${offhandUrl || ''}`;
    const hasLoadedWeapons = Boolean(renderer.weaponMount || renderer.brushMount);
    const loadWeaponsPromise = (async () => {
      if (loadedWeaponSignature !== wSig || (!hasLoadedWeapons && (mainUrl || offhandUrl))) {
        loadedWeaponSignature = wSig;
        if (mainUrl || offhandUrl) {
          await renderer.loadWeaponModel?.(mainUrl, offhandUrl);
        } else {
          renderer.clearWeaponModels?.();
        }
      }
    })();

    const needsJsspsiSummons = profile?.id === 'chr_0036_jsspsi' || Boolean(profile?.summons) || (!profile && mid === 'chr_0036_jsspsi');
    const loadSummonsPromise = (needsJsspsiSummons && summonsLoadedForRenderer !== renderer)
      ? (async () => {
          summonsLoadedForRenderer = renderer;
          await renderer.loadSummonModels?.('/models/jsspsi_inkphantom.glb', '/models/jsspsi_inklong.glb', '/models/jsspsi_ayao.glb');
        })()
      : Promise.resolve();

    await Promise.all([loadClipsPromise, loadWeaponsPromise, loadSummonsPromise]);
  })();

  activeSkillPackPromise = task;
  try {
    await task;
  } finally {
    if (activeSkillPackPromise === task) activeSkillPackPromise = null;
  }
}

const CODE_TO_KEY = {
  KeyA: 'a',
  KeyJ: 'j',
  KeyQ: 'q',
  KeyW: 'w',
  KeyE: 'e',
  KeyR: 'r',
  KeyS: 's',
  KeyH: 'h',
  KeyT: 't',
  KeyM: 'm',
  Space: ' ',
  Escape: 'escape',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
};

function resolvePhysicalKey(e) {
  if (e?.code && CODE_TO_KEY[e.code]) return CODE_TO_KEY[e.code];
  return (e?.key || '').toLowerCase();
}

const heldSkillKeys = new Map();
const KEY_TO_SKILL_ID = {
  a: 'attack',
  j: 'attack',
  q: 'q',
  w: 'w',
  e: 'e',
  ' ': 'e',
  r: 'r',
};

let skillDockControlsBound = false;
function initMapWalkSkillControls() {
  if (skillDockControlsBound || !dom.walkSkillDock) return;
  skillDockControlsBound = true;

  for (const [skillId, btn] of Object.entries(dom.skillBtns || {})) {
    if (!btn) continue;
    btn.addEventListener('pointerdown', (e) => {
      if (!state.mapWalkMode || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (activeSkillPackPromise) {
        showToast(state.lang === 'zh' ? '战斗动作下载中，请稍候...' : 'Downloading combat motions...');
        activeSkillPackPromise.then(() => {
          if (state.mapWalkMode) studio?.triggerSkill?.(skillId, { autoAim: true });
        });
        return;
      }
      studio?.triggerSkill?.(skillId, { autoAim: true });
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

function updateMapWalkHudUI(walkState = null) {
  if (walkState && typeof walkState === 'object') {
    if (Number.isFinite(walkState.stamina)) state.mapWalkStamina = walkState.stamina;
    if (typeof walkState.sprinting === 'boolean') state.mapWalkSprinting = walkState.sprinting;
    if (typeof walkState.exhausted === 'boolean') state.mapWalkExhausted = walkState.exhausted;
    if (walkState.combat) state.mapWalkCombat = walkState.combat;
  }
  document.body.classList.toggle('map-walk-active', state.mapWalkMode);
  dom.dockMapWalk?.classList.toggle('active', state.mapWalkMode);
  dom.mapWalkHud?.classList.toggle('hidden', !state.mapWalkMode);
  dom.walkSkillDock?.classList.toggle('hidden', !state.mapWalkMode);

  const stam = Math.max(0, Math.min(100, Math.round(state.mapWalkStamina)));
  if (dom.walkStaminaFill) {
    dom.walkStaminaFill.style.width = `${stam}%`;
  }
  if (dom.walkStaminaVal) {
    dom.walkStaminaVal.textContent = `${stam}%`;
  }
  if (dom.walkStaminaWrap) {
    dom.walkStaminaWrap.classList.toggle('sprinting', Boolean(state.mapWalkSprinting));
    dom.walkStaminaWrap.classList.toggle('exhausted', Boolean(state.mapWalkExhausted));
  }

  const combat = state.mapWalkCombat || walkState?.combat || null;
  const aim = state.mapWalkMode ? combat?.aim : null;
  dom.brawlCancelHint?.classList.toggle('hidden', !aim);
  if (aim && dom.brawlCancelHint) {
    dom.brawlCancelHint.classList.toggle('is-cancel', Boolean(aim.canceled));
    if (dom.brawlCancelLabel) {
      dom.brawlCancelLabel.textContent = aim.canceled ? t('brawlCancelRelease') : t('brawlCancelAim');
    }
  }

  for (const id of ['attack', 'q', 'w', 'e', 'r']) {
    const btn = dom.skillBtns?.[id];
    if (!btn) continue;
    const cd = Math.max(0, combat?.cooldowns?.[id] || 0);
    const maxCd = Math.max(0.1, combat?.maxCooldowns?.[id] || 1);
    const onCd = cd > 0.04;
    btn.classList.toggle('on-cooldown', onCd);
    btn.classList.toggle('is-aiming', Boolean(aim && aim.skillId === id));
    btn.classList.toggle('is-casting', combat?.activeSkill === id);
    btn.classList.toggle('is-recast', id === 'q' && Boolean(combat?.qRecast));
    btn.style.setProperty('--cd-frac', onCd ? Math.min(cd / maxCd, 1).toFixed(3) : '0');

    const cdTextEl = $(`skill-cd-${id}`);
    if (cdTextEl) {
      cdTextEl.textContent = onCd ? (cd >= 1 ? `${Math.ceil(cd)}` : cd.toFixed(1)) : '';
    }
    if (id === 'attack') {
      const bEl = $('skill-badge-attack');
      const maxAtk = combat?.comboMax || 5;
      if (bEl) bEl.textContent = `${((combat?.comboStep ?? 0) % maxAtk) + 1}/${maxAtk}`;
    } else if (id === 'q') {
      const bEl = $('skill-badge-q');
      const qMax = combat?.qMaxStages ?? (activeCombatProfile?.skills?.q?.stages?.length || 3);
      if (bEl) {
        if (qMax > 1) {
          const qStage = ((combat?.qStage ?? 1) - 1) % qMax + 1;
          bEl.textContent = `${qStage}/${qMax}`;
          bEl.classList.remove('hidden');
        } else {
          bEl.classList.add('hidden');
        }
      }
      const qIconEl = $('skill-icon-q');
      if (qIconEl) {
        const wantSrc = activeCombatProfile?.icons?.q
          || (combat?.qRecast
            ? '/textures/vfx_jsspsi/icons/icon_skill_jsspsi_02.png'
            : '/textures/vfx_jsspsi/icons/icon_skill_jsspsi_01.png');
        if (qIconEl.getAttribute('src') !== wantSrc) qIconEl.setAttribute('src', wantSrc);
      }
    }
  }
}

async function loadMapWalkClips(modelId = state.activeModelId) {
  const mid = modelId || 'chr_0036_jsspsi';
  if (state.walkClipCache.has(mid)) {
    return state.walkClipCache.get(mid);
  }
  const [walk, idle, run, sprint] = await Promise.all([
    fetchPackedMotionRaw('3c_walk', mid),
    fetchPackedMotionRaw('3c_idle', mid),
    fetchPackedMotionRaw('3c_run', mid),
    fetchPackedMotionRaw('3c_sprint', mid),
  ]);
  if (!walk) {
    throw new Error('Walk clip unavailable (3c_walk)');
  }
  const bundle = {
    walkMeta: walk.meta,
    walkBuf: walk.buf,
    idleMeta: idle?.meta || null,
    idleBuf: idle?.buf || null,
    runMeta: run?.meta || null,
    runBuf: run?.buf || null,
    sprintMeta: sprint?.meta || null,
    sprintBuf: sprint?.buf || null,
  };
  state.walkClipCache.set(mid, bundle);
  return bundle;
}

async function toggleMapWalkMode(force) {
  const next = typeof force === 'boolean' ? force : !state.mapWalkMode;
  if (next === state.mapWalkMode) return;

  if (next) {
    closeAllPopovers();
    setLeftDrawer(false);
    setModelsDrawer(false);
    setRightDrawer(false);
    showToast(state.lang === 'zh' ? '正在载入战斗动作与武器资源...' : 'Loading combat motions & weapons...');
    try {
      const [bundle] = await Promise.all([
        loadMapWalkClips(state.activeModelId),
        loadMapWalkSkillPack(studio, state.activeModelId),
      ]);
      if (studio && typeof studio.setWalkClips === 'function') {
        studio.setWalkClips(
          bundle.walkMeta,
          bundle.walkBuf,
          bundle.idleMeta,
          bundle.idleBuf,
          bundle.runMeta,
          bundle.runBuf,
          bundle.sprintMeta,
          bundle.sprintBuf
        );
      }
    } catch (err) {
      console.warn('[EndfieldStudio] Failed to load combat walk assets:', err);
      showToast(t('toastMotionFailed'));
      return;
    }
    state.mapWalkMode = true;
    state.mapWalkStamina = 100;
    state.mapWalkSprinting = false;
    state.mapWalkExhausted = false;
    state.playing = true;
    state.activeCameraPreset = 'moba';
    studio?.setMapWalkFollow?.(state.mapWalkFollow);
    studio?.setMapWalkSpeed?.(state.mapWalkSpeed);
    initMapWalkSkillControls();
    studio?.setMapWalkMode?.(true);
    state.mapWalkCombat = null;
    setOption('backgroundGrid', true, { skipRenderer: true });
    renderCameraPresets();
    updatePlaybackUI();
    updateMapWalkHudUI();
    updateVfxLoadingUI();
    showToast(t('toastMapWalkOn'));
  } else {
    state.mapWalkMode = false;
    state.mapWalkStamina = 100;
    state.mapWalkSprinting = false;
    state.mapWalkExhausted = false;
    studio?.setMapWalkMode?.(false);
    studio?.resetMapWalkCombat?.();
    heldSkillKeys.clear();
    state.mapWalkCombat = null;
    state.activeCameraPreset = studio?.options?.cameraPreset || 'overview';
    setOption('backgroundGrid', Boolean(studio?.options?.backgroundGrid), { skipRenderer: true });
    renderCameraPresets();
    updateMapWalkHudUI();
    updateVfxLoadingUI();
    showToast(t('toastMapWalkOff'));
  }
}

function toggleUiHidden(force) {
  const next = typeof force === 'boolean' ? force : !state.uiHidden;
  state.uiHidden = next;
  document.body.classList.toggle('ui-hidden', next);
  if (next) {
    closeAllPopovers();
    closeModals();
    showToast(t('toastUiHiddenHint'));
  }
}

/* ==========================================================================
   Theme & Fullscreen
   ========================================================================== */
function setDarkTheme(isDark, { syncBackdrop = true } = {}) {
  state.dark = Boolean(isDark);
  document.body.classList.toggle('dark', state.dark);
  const moon = dom.btnTheme.querySelector('.icon-moon');
  const sun = dom.btnTheme.querySelector('.icon-sun');
  if (moon && sun) {
    moon.classList.toggle('hidden', state.dark);
    sun.classList.toggle('hidden', !state.dark);
  }
  if (syncBackdrop) {
    if (state.dark && state.options.background === 'menu-light') {
      setOption('background', 'menu-dark');
    } else if (!state.dark && state.options.background === 'menu-dark') {
      setOption('background', 'menu-light');
    }
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function updateFullscreenIcon() {
  const isFs = Boolean(document.fullscreenElement);
  const expand = dom.btnFullscreen.querySelector('.icon-expand');
  const compress = dom.btnFullscreen.querySelector('.icon-compress');
  if (expand && compress) {
    expand.classList.toggle('hidden', isFs);
    compress.classList.toggle('hidden', !isFs);
  }
}

/* ==========================================================================
   Camera Presets & Backgrounds Renderers
   ========================================================================== */
function getNormalizedCameraPresets() {
  const raw = CAMERA_PRESETS;
  if (!raw) return FALLBACK_CAMERA_PRESETS;

  const list = Array.isArray(raw)
    ? raw
    : Object.entries(raw).map(([id, item]) => ({ id, ...(item || {}) }));

  if (!list.length) return FALLBACK_CAMERA_PRESETS;

  const zhFallbackByIndex = ['总览', '全身', '近景', '装备', '技能', '武器', '俯瞰 · LOL'];
  const enFallbackByIndex = ['Overview', 'Full Body', 'Close-Up', 'Gear', 'Skill', 'Weapon', 'MOBA Top-Down'];

  return list.map((item, idx) => {
    const id = item.id ?? item.key ?? item.name ?? `preset_${idx}`;
    const fov = Math.round(Number(item.fov ?? 20));
    const labelZh = item.labelZh || item.zh || item.titleZh || item.label || zhFallbackByIndex[idx] || id;
    const labelEn = item.labelEn || item.en || item.titleEn || enFallbackByIndex[idx] || item.name || id;
    return { id, labelZh, labelEn, fov };
  });
}

function renderCameraPresets() {
  const presets = getNormalizedCameraPresets();
  dom.cameraPresetGrid.innerHTML = '';
  for (const p of presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'camera-card' + (state.activeCameraPreset === p.id ? ' active' : '');
    btn.dataset.presetId = p.id;
    const title = state.lang === 'zh' ? p.labelZh : p.labelEn;
    btn.innerHTML = `
      <span class="camera-card-title">${escapeHtml(title)}</span>
      <span class="camera-card-fov">${p.fov}°</span>
    `;
    btn.addEventListener('click', () => {
      state.activeCameraPreset = p.id;
      if (studio && typeof studio.setCameraPreset === 'function') {
        studio.setCameraPreset(p.id);
      }
      if (Number.isFinite(p.fov)) {
        state.options.fov = p.fov;
        applyOptionToUI('fov', p.fov);
      }
      renderCameraPresets();
    });
    dom.cameraPresetGrid.appendChild(btn);
  }
}

function renderBackgroundSwatches() {
  // Bottom Popover: 7 visual swatch cards
  dom.bgSwatchGrid.innerHTML = '';
  for (const bg of BG_PRESETS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'bg-card' + (state.options.background === bg.id ? ' active' : '');
    card.dataset.bgId = bg.id;

    const preview = document.createElement('div');
    preview.className = `bg-preview ${bg.swatchClass}`;

    if (bg.isCustom) {
      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.className = 'bg-custom-input';
      colorInput.value = state.options.backgroundColor;
      colorInput.setAttribute('aria-label', t('bgCustomColor'));
      colorInput.addEventListener('input', (e) => {
        setOption('backgroundColor', e.target.value);
        if (state.options.background !== 'custom') {
          setOption('background', 'custom');
        }
      });
      colorInput.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.options.background !== 'custom') {
          setOption('background', 'custom');
        }
      });
      preview.appendChild(colorInput);
    }

    const label = document.createElement('span');
    label.className = 'bg-card-label';
    label.textContent = t(bg.i18nKey);

    card.appendChild(preview);
    card.appendChild(label);

    if (!bg.isCustom) {
      card.addEventListener('click', () => {
        setOption('background', bg.id);
      });
    } else {
      card.addEventListener('click', () => {
        setOption('background', 'custom');
        card.querySelector('input[type="color"]')?.click();
      });
    }
    dom.bgSwatchGrid.appendChild(card);
  }

  // Settings Popover: compact 7 radio swatches
  dom.settingsBgSwatches.innerHTML = '';
  for (const bg of BG_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mini-swatch ${bg.swatchClass}` + (state.options.background === bg.id ? ' active' : '');
    btn.dataset.bgId = bg.id;
    btn.title = t(bg.i18nKey);
    btn.setAttribute('aria-label', t(bg.i18nKey));
    btn.addEventListener('click', () => {
      setOption('background', bg.id);
      if (bg.isCustom) {
        dom.settingsBgColor.click();
      }
    });
    dom.settingsBgSwatches.appendChild(btn);
  }
}

function syncBackgroundSelectionUI() {
  const cur = state.options.background;
  dom.bgSwatchGrid.querySelectorAll('.bg-card').forEach((el) => {
    el.classList.toggle('active', el.dataset.bgId === cur);
  });
  dom.settingsBgSwatches.querySelectorAll('.mini-swatch').forEach((el) => {
    el.classList.toggle('active', el.dataset.bgId === cur);
  });
}

/* ==========================================================================
   Vertical Dual Sliders (Light Angle 0-360° & FOV 10-75°)
   ========================================================================== */
function updateVerticalSliderUI(kind, value, min, max, labelText) {
  const pct = clamp(((value - min) / (max - min)) * 100, 0, 100);
  if (kind === 'light') {
    dom.vfillLight.style.height = `${pct}%`;
    dom.vthumbLight.style.bottom = `${pct}%`;
    dom.vreadoutLight.textContent = labelText;
    dom.vtrackLight.setAttribute('aria-valuenow', String(value));
  } else {
    dom.vfillFov.style.height = `${pct}%`;
    dom.vthumbFov.style.bottom = `${pct}%`;
    dom.vreadoutFov.textContent = labelText;
    dom.vtrackFov.setAttribute('aria-valuenow', String(value));
  }
}

function bindVerticalSlider(trackEl, min, max, onValue) {
  const computeFromClientY = (clientY) => {
    const rect = trackEl.getBoundingClientRect();
    if (rect.height <= 0) return min;
    const ratio = clamp((rect.bottom - clientY) / rect.height, 0, 1);
    return Math.round(min + ratio * (max - min));
  };

  let activePointerId = null;

  trackEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activePointerId = e.pointerId;
    trackEl.setPointerCapture(e.pointerId);
    trackEl.classList.add('dragging');
    onValue(computeFromClientY(e.clientY));
  });

  trackEl.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    onValue(computeFromClientY(e.clientY));
  });

  const endDrag = (e) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    trackEl.classList.remove('dragging');
    try { trackEl.releasePointerCapture(e.pointerId); } catch {}
  };
  trackEl.addEventListener('pointerup', endDrag);
  trackEl.addEventListener('pointercancel', endDrag);

  trackEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const cur = Number(trackEl.getAttribute('aria-valuenow')) || min;
    const step = (max - min) > 100 ? 5 : 1;
    const delta = e.deltaY < 0 ? step : -step;
    onValue(clamp(cur + delta, min, max));
  }, { passive: false });

  trackEl.addEventListener('keydown', (e) => {
    const cur = Number(trackEl.getAttribute('aria-valuenow')) || min;
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onValue(clamp(cur + step, min, max));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onValue(clamp(cur - step, min, max));
    }
  });
}

/* ==========================================================================
   Motions Library & Playback
   ========================================================================== */
function inferCategoryLabel(rawCat) {
  if (!rawCat) return t('catUncategorized');
  const key = String(rawCat).trim().toLowerCase();
  if (state.lang === 'zh' && CATEGORY_LABELS_ZH[key]) {
    return CATEGORY_LABELS_ZH[key];
  }
  return String(rawCat);
}

function normalizeMotionsPayload(payload, modelId = state.activeModelId) {
  let rawList = [];
  let defaultId = null;
  const catOrder = [];
  const catMetaMap = new Map();
  const isNonJsspsi = Boolean(modelId && modelId !== 'chr_0036_jsspsi');

  const registerCat = (cid, labelZh, labelEn) => {
    if (!cid || catMetaMap.has(cid)) return;
    catOrder.push(cid);
    catMetaMap.set(cid, {
      id: cid,
      labelZh: labelZh || inferCategoryLabel(cid),
      labelEn: labelEn || cid,
    });
  };

  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (payload && typeof payload === 'object') {
    defaultId = payload.defaultId ?? payload.default ?? payload.initialId ?? null;
    rawList = payload.motions || payload.items || payload.list || payload.all || [];
    if ((!Array.isArray(rawList) || rawList.length === 0) && Array.isArray(payload.categories)) {
      const seen = new Set();
      rawList = [];
      for (const cat of payload.categories) {
        const catId = cat.id || cat.category || 'other';
        const catLabelZh = cat.labelZh || cat.titleZh || cat.label || catId;
        const catLabelEn = cat.labelEn || cat.titleEn || cat.label || catId;
        registerCat(catId, catLabelZh, catLabelEn);
        for (const item of (cat.items || [])) {
          const itemId = String(item.id ?? item.key ?? item.name ?? '');
          if (!itemId || seen.has(itemId)) continue;
          if (isNonJsspsi && /^si_\d+/i.test(itemId)) continue;
          seen.add(itemId);
          rawList.push({
            ...item,
            category: item.category || catId,
            categoryLabelZh: catLabelZh,
            categoryLabelEn: catLabelEn,
          });
        }
      }
      if (Array.isArray(payload.featured)) {
        for (const item of payload.featured) {
          const itemId = String(item.id ?? item.key ?? item.name ?? '');
          if (!itemId || seen.has(itemId)) continue;
          if (isNonJsspsi && /^si_\d+/i.test(itemId)) continue;
          seen.add(itemId);
          rawList.unshift({ ...item, featured: true });
        }
      }
    }
  }

  const featuredIds = new Set(Array.isArray(payload?.featuredIds) ? payload.featuredIds : []);
  if (Array.isArray(payload?.featured)) {
    for (const item of payload.featured) {
      featuredIds.add(typeof item === 'string' ? item : item?.id);
    }
  }

  const normalized = [];
  for (let idx = 0; idx < rawList.length; idx++) {
    const m = rawList[idx];
    const id = String(m.id ?? m.key ?? m.name ?? `motion_${idx}`);
    if (isNonJsspsi && /^si_\d+/i.test(id)) continue;
    const titleZh = m.titleZh || m.nameZh || m.labelZh || m.title || m.displayName || m.label || m.name || id;
    const titleEn = m.titleEn || m.nameEn || m.labelEn || m.title || m.displayName || m.label || m.name || id;
    const category = m.category || m.group || m.cat || 'other';
    const categoryLabelZh = m.categoryLabelZh || null;
    const categoryLabelEn = m.categoryLabelEn || null;
    registerCat(category, categoryLabelZh, categoryLabelEn);
    const duration = Number(m.duration ?? m.durationSec ?? m.length ?? (m.frames && m.fps ? m.frames / m.fps : 0));
    const sizeBytes = Number(m.sizeBytes ?? m.size ?? m.binSize ?? m.bytes ?? 0);
    const frames = Number(m.frames ?? m.frameCount ?? 0);
    const fps = Number(m.fps ?? 60);
    const playable = m.playable !== false;
    const source = m.source || '';
    const featured = Boolean(m.featured || m.curated || m.recommended || featuredIds.has(id) || id === defaultId);
    normalized.push({ id, titleZh, titleEn, category, categoryLabelZh, categoryLabelEn, duration, sizeBytes, frames, fps, playable, source, featured });
  }

  if (isNonJsspsi && defaultId && /^si_\d+/i.test(defaultId)) {
    defaultId = null;
  }

  // Ensure curated tab always has meaningful picks even if server didn't tag featured
  if (normalized.length > 0 && !normalized.some((m) => m.featured)) {
    const curatedRx = /(relax|idle|stand|lobby|show|walk|run|skill|ult|emote|pose|wait|atk)/i;
    let count = 0;
    for (const m of normalized) {
      if (m.id === defaultId || curatedRx.test(m.id) || curatedRx.test(m.titleEn)) {
        m.featured = true;
        count++;
        if (count >= 24) break;
      }
    }
    if (count === 0) {
      normalized.slice(0, 16).forEach((m) => { m.featured = true; });
    }
  }

  if (!defaultId && normalized.length > 0) {
    defaultId = normalized.find((m) => m.featured && m.playable)?.id
      || normalized.find((m) => m.playable)?.id
      || normalized[0].id;
  }

  const categories = catOrder.map((cid) => {
    const meta = catMetaMap.get(cid);
    const count = normalized.filter((m) => m.category === cid).length;
    return { ...meta, count };
  }).filter((c) => c.count > 0);

  return { motions: normalized, defaultId, categories };
}

function modelQueryParam() {
  return `model=${encodeURIComponent(state.activeModelId || 'chr_0036_jsspsi')}`;
}

function getActiveModelDisplay() {
  const m = state.models.find((x) => x.id === state.activeModelId)
    || state.catalogItems.find((x) => x.id === state.activeModelId)
    || null;
  const id = m?.id || state.activeModelId || 'chr_0036_jsspsi';
  const name = m ? (state.lang === 'zh' ? (m.nameZh || m.id) : (m.nameEn || m.id)) : id;
  return { m, id, name };
}

function updateBrandForActiveModel() {
  const { id, name } = getActiveModelDisplay();
  const studioName = `${name} · Endfield Studio`;
  document.title = studioName;
  if (dom.loadingTitle) dom.loadingTitle.textContent = studioName;
  if (dom.loadingGlyph) dom.loadingGlyph.textContent = (name && name.length > 0) ? name[0] : 'E';
  if (dom.brandTooltip) dom.brandTooltip.textContent = studioName;
  if (dom.btnHome) {
    const tip = state.lang === 'zh' ? `${studioName}（重置视角）` : `${studioName} (Reset View)`;
    dom.btnHome.setAttribute('title', tip);
    dom.btnHome.setAttribute('aria-label', studioName);
  }
  if (dom.aboutModalTitle) dom.aboutModalTitle.textContent = studioName;
  if (dom.motionOperatorBar) {
    const sub = state.lang === 'zh' ? `${name} · 动作资产目录` : `${name} · Animation Catalog`;
    dom.motionOperatorBar.innerHTML = `<strong>${escapeHtml(sub)}</strong><span class="motion-operator-id">${escapeHtml(id)}</span>`;
    dom.motionOperatorBar.classList.remove('hidden');
  }
  updateAboutModelMeta();
}

function updateAboutModelMeta() {
  const m = state.models.find((x) => x.id === state.activeModelId);
  if (!m) return;
  const title = state.lang === 'zh' ? m.nameZh : m.nameEn;
  if (dom.aboutSubtitle) {
    dom.aboutSubtitle.textContent = state.lang === 'zh'
      ? `${m.id} (${title}) 本地离线 3D 展示台`
      : `${m.id} (${title}) Local Offline 3D Showcase`;
  }
  if (dom.aboutAssetName && m.glbUrl) {
    const file = m.glbUrl.split('/').pop();
    dom.aboutAssetName.textContent = `${file} (Game Native)`;
  }
}

function setModelDrawerTab(tab) {
  const mode = tab === 'tree' ? 'tree' : 'catalog';
  state.modelDrawerTab = mode;
  dom.modelDrawerTabs?.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === mode);
  });
  const isTree = mode === 'tree';
  dom.catalogCategoryPills?.classList.toggle('hidden', isTree);
  dom.modelSearchWrap?.classList.toggle('hidden', isTree);
  dom.modelList?.classList.toggle('hidden', isTree);
  dom.modelResourceTree?.classList.toggle('hidden', !isTree);
  if (isTree && !state.inspectedItem) {
    inspectCatalogItem(state.inspectedItemId || state.activeModelId, true);
  }
}

function renderCatalogCategoryPills() {
  const host = dom.catalogCategoryPills;
  if (!host) return;
  const cats = Array.isArray(state.catalogCategories) && state.catalogCategories.length
    ? state.catalogCategories
    : [{ id: 'operator', labelZh: '干员', labelEn: 'Operators', count: state.models.length }];

  const total = state.catalogTotal || state.catalogItems.length || state.models.length;
  const chips = [
    { id: 'all', labelZh: '全部', labelEn: 'All', count: total },
    ...cats.map((c) => ({
      id: c.id,
      labelZh: c.labelZh || c.id,
      labelEn: c.labelEn || c.id,
      count: Number(c.count ?? state.catalogCounts?.[c.id] ?? 0),
    })),
  ];

  host.innerHTML = '';
  for (const ch of chips) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pill' + (state.activeCatalogKind === ch.id ? ' active' : '');
    btn.dataset.kind = ch.id;
    const lbl = state.lang === 'zh' ? ch.labelZh : ch.labelEn;
    btn.innerHTML = `<span>${escapeHtml(lbl)}</span><span class="cat-pill-num">${ch.count}</span>`;
    btn.addEventListener('click', () => {
      state.activeCatalogKind = ch.id;
      state.catalogLimit = 120;
      renderCatalogCategoryPills();
      renderModelList();
    });
    host.appendChild(btn);
  }
}

async function inspectCatalogItem(itemId, switchToTree = true) {
  if (!itemId) return;
  state.inspectedItemId = itemId;
  if (switchToTree) {
    setModelDrawerTab('tree');
  }
  const host = dom.modelResourceTree;
  if (host && switchToTree) {
    host.innerHTML = `<div class="empty-state">${state.lang === 'zh' ? '正在读取资源树...' : 'Loading resource tree...'}</div>`;
  }
  try {
    const res = await fetch(`/api/catalog/item/${encodeURIComponent(itemId)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const node = await res.json();
    state.inspectedItem = node;
    renderResourceTree();
  } catch (err) {
    if (host && switchToTree) {
      host.innerHTML = `<div class="empty-state">${escapeHtml(String(err))}</div>`;
    }
  }
}

function renderResourceTree() {
  const host = dom.modelResourceTree;
  if (!host) return;
  const item = state.inspectedItem;
  if (!item) {
    host.innerHTML = `<div class="empty-state">${state.lang === 'zh' ? '点击目录中的任意模型或资产，查看挂在其下的动画、武器、道具与管线归属。' : 'Select any catalog item to inspect its child animations, weapons, props, and VFS routes.'}</div>`;
    return;
  }

  const ch = item.children || {};
  const anims = ch.animations || {};
  const vars = ch.variants || {};
  const exprs = ch.expressions || {};
  const weapons = Array.isArray(ch.weapons) ? ch.weapons : [];
  const props = Array.isArray(ch.props) ? ch.props : [];
  const cam = ch.camerasAndLights || {};
  const route = item.warfarinRoute || {};
  const title = state.lang === 'zh' ? (item.nameZh || item.id) : (item.nameEn || item.id);
  const tag = state.lang === 'zh' ? (item.tagZh || item.kind) : (item.tagEn || item.kind);
  const bucketLabels = state.lang === 'zh'
    ? { menu: '菜单展示', movement: '移动待机', poses: '姿势互动', battle: '战斗技能', states: '设备状态', skills: '敌人技能', dialog: '剧情对话' }
    : { menu: 'Menu', movement: 'Movement', poses: 'Poses', battle: 'Battle', states: 'States', skills: 'Skills', dialog: 'Dialogue' };

  const bucketCounts = anims.counts || {};
  const featuredBuckets = anims.featured || {};
  let animHtml = '';
  for (const [bkey, arr] of Object.entries(featuredBuckets)) {
    if (!Array.isArray(arr) || !arr.length) continue;
    const blabel = bucketLabels[bkey] || bkey;
    const totalB = bucketCounts[bkey] || arr.length;
    const chips = arr.slice(0, 10).map((clip) => {
      const label = clip.actionZh ? `${clip.actionZh}` : clip.name;
      if (clip.playableMotionId && item.playable3d) {
        return `<button type="button" class="tree-chip playable" data-play-motion="${escapeHtml(clip.playableMotionId)}" title="${escapeHtml(clip.name)}">${escapeHtml(label)}</button>`;
      }
      return `<span class="tree-chip" title="${escapeHtml(clip.path || clip.name)}">${escapeHtml(clip.name)}</span>`;
    }).join('');
    animHtml += `<div class="tree-kv-row"><span><strong>${escapeHtml(blabel)}</strong> (${totalB})</span><div class="tree-chip-list">${chips}</div></div>`;
  }
  if (!animHtml && bucketCounts.dialog) {
    animHtml = `<div class="tree-kv-row"><span>${state.lang === 'zh' ? '剧情对话轨' : 'Dialogue'}: ${bucketCounts.dialog}</span></div>`;
  }
  if (!animHtml) {
    animHtml = `<div class="tree-mono">${state.lang === 'zh' ? '此类型资产无独立骨骼动作序列' : 'No dedicated animation clips'}</div>`;
  }

  const weaponChips = weapons.length
    ? weapons.map((w) => `<span class="tree-chip" title="${escapeHtml(w.prefabPath || w.id)}">${escapeHtml((state.lang === 'zh' ? w.nameZh : w.nameEn) || w.id)} (${escapeHtml(w.id)})</span>`).join('')
    : `<span class="tree-mono">${state.lang === 'zh' ? '无绑定默认武器' : 'None'}</span>`;

  const propChips = props.length
    ? props.map((p) => `<span class="tree-chip" title="${escapeHtml(p.prefabPath || p.id)}">${escapeHtml((state.lang === 'zh' ? p.nameZh : p.nameEn) || p.id)}</span>`).join('')
    : `<span class="tree-mono">${state.lang === 'zh' ? '无专属挂件道具' : 'None'}</span>`;

  const potCount = Array.isArray(vars.potential) ? vars.potential.length : 0;
  const wrap = document.createElement('div');
  wrap.className = 'resource-tree-wrap';
  wrap.innerHTML = `
    <div class="tree-top-bar">
      <button type="button" class="tree-back-btn" id="btn-tree-back">${state.lang === 'zh' ? '← 返回目录列表' : '← Back to Catalog'}</button>
      ${item.playable3d && item.id !== state.activeModelId ? `<button type="button" class="tree-back-btn" id="btn-tree-load3d">${state.lang === 'zh' ? '在 3D 视口加载' : 'Load in 3D'}</button>` : ''}
    </div>
    <div class="tree-hero">
      <div class="tree-hero-title">
        <span>${escapeHtml(title)}</span>
        <span class="model-tag-pill${item.playable3d ? '' : ' is-index'}">${escapeHtml(tag)}</span>
      </div>
      <div class="tree-hero-sub">${escapeHtml(item.id)} · bundle=${item.prefabBundleId ?? -1}</div>
      <div class="tree-mono">${escapeHtml(item.prefabPath || '')}</div>
    </div>
    <div class="tree-banner">
      ${item.playable3d
        ? (state.lang === 'zh'
            ? '与 Warfarin (ff0) 同源 Endfield UIModel/Bip001 绑骨 · 主源: 本地 VFS 按需提取 (避开上游 403/split-bin)'
            : 'Identical Endfield UIModel/Bip001 rig to Warfarin (ff0) · Primary source: Local VFS on-demand')
        : (state.lang === 'zh'
            ? '轻量目录索引：仅记录 VFS Prefab / TableCfg 归属与子资源层级，不预先导出重型二进制。'
            : 'Lightweight index node: tracks VFS Prefab/TableCfg ownership & children without bulk extraction.')}
    </div>
    <div class="tree-section">
      <div class="tree-section-head">
        <span>${state.lang === 'zh' ? '模型变体与潜能特效 (Variants)' : 'Variants & Potential'}</span>
        <span>${potCount}</span>
      </div>
      <div class="tree-chip-list">
        <span class="tree-chip">${vars.unmasked ? (state.lang === 'zh' ? '含露脸变体 (unmasked)' : 'Unmasked variant') : (state.lang === 'zh' ? '标准模型' : 'Standard')}</span>
        ${vars.staticVariant ? '<span class="tree-chip">Static Variant</span>' : ''}
        ${potCount ? `<span class="tree-chip">${state.lang === 'zh' ? `满潜能特效 ×${potCount}` : `Potential VFX ×${potCount}`}</span>` : ''}
      </div>
      ${vars.unmaskedPrefabPath ? `<div class="tree-mono">${escapeHtml(vars.unmaskedPrefabPath)}</div>` : ''}
    </div>
    <div class="tree-section">
      <div class="tree-section-head">
        <span>${state.lang === 'zh' ? '专属动画管线 (Animations)' : 'Animations'}</span>
        <span>${anims.totalCount || 0}</span>
      </div>
      ${animHtml}
    </div>
    <div class="tree-section">
      <div class="tree-section-head">
        <span>${state.lang === 'zh' ? '武器 / 道具与技能实体 (Weapons & Props)' : 'Weapons & Props'}</span>
        <span>${weapons.length + props.length}</span>
      </div>
      <div class="tree-kv-row"><span><strong>${state.lang === 'zh' ? '武器' : 'Weapons'}</strong></span><div class="tree-chip-list">${weaponChips}</div></div>
      <div class="tree-kv-row"><span><strong>${state.lang === 'zh' ? '道具 / 挂件' : 'Props / Attachments'}</strong></span><div class="tree-chip-list">${propChips}</div></div>
    </div>
    <div class="tree-section">
      <div class="tree-section-head">
        <span>${state.lang === 'zh' ? '表情 / 机位与路由 (Meta & Route)' : 'Expressions / Camera & Route'}</span>
      </div>
      <div class="tree-kv-row">
        <span>${state.lang === 'zh' ? '原生表情通道' : 'Expressions'}: ${exprs.supported ? `${exprs.featuredCount || 0} featured / ${exprs.totalCount || 0} total` : 'N/A'}</span>
        <span>${state.lang === 'zh' ? '镜头轨' : 'Camera Track'}: ${cam.hasTrack ? cam.trackPath : (state.lang === 'zh' ? '无' : 'None')}</span>
        <span class="tree-mono">Warfarin Route: ${escapeHtml(route.modelGlb || '')} (src=${escapeHtml(route.primarySource || 'local_vfs')})</span>
      </div>
    </div>
  `;

  wrap.querySelector('#btn-tree-back')?.addEventListener('click', () => setModelDrawerTab('catalog'));
  wrap.querySelector('#btn-tree-load3d')?.addEventListener('click', () => selectModelById(item.id));
  wrap.querySelectorAll('[data-play-motion]').forEach((el) => {
    el.addEventListener('click', () => {
      const midPlay = el.getAttribute('data-play-motion');
      if (midPlay && item.id === state.activeModelId) {
        loadAndPlayMotion(midPlay);
      } else if (midPlay && item.playable3d) {
        selectModelById(item.id).then(() => loadAndPlayMotion(midPlay));
      }
    });
  });

  host.innerHTML = '';
  host.appendChild(wrap);
}

function renderModelList() {
  const container = dom.modelList;
  if (!container) return;

  const opMap = new Map(state.models.map((m) => [m.id, m]));
  const sourceList = state.catalogItems.length
    ? state.catalogItems
    : state.models.map((m) => ({ ...m, kind: 'operator', playable3d: true, ready: m.cached }));

  if (!sourceList.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('loadingModels'))}</div>`;
    return;
  }

  const q = state.modelSearch.trim().toLowerCase();
  const kindFilter = state.activeCatalogKind || 'operator';
  const filtered = sourceList.filter((m) => {
    if (kindFilter !== 'all' && m.kind !== kindFilter) return false;
    if (!q) return true;
    return (
      m.id.toLowerCase().includes(q) ||
      (m.nameZh || '').toLowerCase().includes(q) ||
      (m.nameEn || '').toLowerCase().includes(q) ||
      (m.tagZh || '').toLowerCase().includes(q) ||
      (m.tagEn || '').toLowerCase().includes(q)
    );
  });

  if (dom.modelCountBadge) {
    dom.modelCountBadge.textContent = String(filtered.length);
  }

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('noModelsFound'))}</div>`;
    return;
  }

  const limit = Math.max(120, state.catalogLimit || 120);
  const visible = filtered.slice(0, limit);
  const wrap = document.createElement('div');
  wrap.className = 'model-list-wrap';
  for (const raw of visible) {
    const op = opMap.get(raw.id);
    const m = op ? { ...raw, ...op, playable3d: true, ready: Boolean(op.cached || raw.ready) } : raw;
    const isActive = m.id === (state.modelDrawerTab === 'tree' ? state.inspectedItemId : state.activeModelId);
    const btn = document.createElement('div');
    btn.className = 'motion-item' + (isActive ? ' active' : '');
    btn.setAttribute('role', 'button');
    btn.tabIndex = 0;
    btn.dataset.modelId = m.id;
    const title = state.lang === 'zh' ? (m.nameZh || m.id) : (m.nameEn || m.id);
    const subTag = state.lang === 'zh' ? (m.tagZh || m.bodyType || m.kind) : (m.tagEn || m.bodyType || m.kind);
    const cc = m.childCounts || {};
    const miniParts = [];
    if (cc.animations > 0) miniParts.push(`${state.lang === 'zh' ? '动' : 'A'}·${cc.animations}`);
    if (cc.weapons > 0) miniParts.push(`${state.lang === 'zh' ? '武' : 'W'}·${cc.weapons}`);
    if (cc.props > 0) miniParts.push(`${state.lang === 'zh' ? '具' : 'P'}·${cc.props}`);
    if (cc.potential > 0) miniParts.push(`${state.lang === 'zh' ? '潜' : 'V'}·${cc.potential}`);

    let pillLabel;
    if (m.playable3d) {
      pillLabel = m.cached
        ? (Number.isFinite(Number(m.volume?.yaw)) ? `${Math.round(m.volume.yaw)}°` : (state.lang === 'zh' ? '已就绪' : 'Ready'))
        : (state.lang === 'zh' ? 'VFS 按需' : 'VFS');
    } else {
      pillLabel = m.source === 'tablecfg'
        ? 'TableCfg'
        : (state.lang === 'zh' ? '目录索引' : 'Index');
    }

    btn.innerHTML = `
      <span class="motion-item-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        </svg>
      </span>
      <span class="motion-item-body">
        <span class="motion-item-title">${escapeHtml(title)}</span>
        <span class="motion-item-sub">
          <span class="motion-item-id">${escapeHtml(m.id)}</span>
          <span class="motion-item-meta">${escapeHtml(subTag)}</span>
          ${miniParts.length ? `<span class="model-sub-chips">${miniParts.map((x) => `<span class="model-mini-badge">${escapeHtml(x)}</span>`).join('')}</span>` : ''}
        </span>
      </span>
      <span class="model-row-actions">
        <button type="button" class="model-tree-btn" data-inspect-id="${escapeHtml(m.id)}" title="${state.lang === 'zh' ? '查看管线资源树' : 'Inspect resource tree'}">${state.lang === 'zh' ? '树' : 'Tree'}</button>
        <span class="model-tag-pill${m.playable3d ? '' : ' is-index'}">${escapeHtml(pillLabel)}</span>
      </span>
    `;
    btn.querySelector('[data-inspect-id]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      inspectCatalogItem(m.id, true);
    });
    btn.addEventListener('click', () => {
      if (m.playable3d) {
        selectModelById(m.id);
        inspectCatalogItem(m.id, false);
      } else {
        inspectCatalogItem(m.id, true);
      }
    });
    btn.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        btn.click();
      }
    });
    wrap.appendChild(btn);
  }
  if (filtered.length > visible.length) {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'catalog-load-more';
    const rem = filtered.length - visible.length;
    moreBtn.textContent = state.lang === 'zh' ? `展开更多 (+${rem} 项)` : `Show more (+${rem})`;
    moreBtn.addEventListener('click', () => {
      state.catalogLimit += 200;
      renderModelList();
    });
    wrap.appendChild(moreBtn);
  }
  container.innerHTML = '';
  container.appendChild(wrap);
}

async function ensureModelPrepared(target, seq = state.modelSwitchSeq) {
  if (!target) return target;
  if (target.cached && target.volume && Object.keys(target.volume).length > 0) return target;
  const displayName = state.lang === 'zh' ? target.nameZh : target.nameEn;
  setLoading(16, state.lang === 'zh' ? `正从游戏 VFS 按需提取 ${displayName}...` : `Extracting ${displayName} from VFS...`);
  const prepRes = await fetch(`/api/models/${encodeURIComponent(target.id)}/prepare`, { method: 'POST' });
  if (seq !== state.modelSwitchSeq) return null;
  if (!prepRes.ok) {
    throw new Error(`VFS extract failed (${prepRes.status})`);
  }
  const prepJson = await prepRes.json();
  if (seq !== state.modelSwitchSeq) return null;
  if (prepJson?.model) {
    Object.assign(target, prepJson.model);
    renderModelList();
    updateAboutModelMeta();
  }
  return target;
}

async function selectModelById(id) {
  const target = state.models.find((m) => m.id === id);
  if (!target || id === state.activeModelId) return;
  const seq = ++state.modelSwitchSeq;
  const displayName = state.lang === 'zh' ? target.nameZh : target.nameEn;

  state.activeModelId = id;
  state.activeMotionId = null;
  state.activeExpressionId = null;
  state.activeMotionCategory = 'all';
  loadedWeaponSignature = '';
  renderModelList();
  updateBrandForActiveModel();

  dom.loadingOverlay.classList.remove('fade-out');
  dom.loadingError.classList.add('hidden');
  setLoading(12, t('switchingModel', displayName));

  try {
    const readyModel = await ensureModelPrepared(target, seq);
    if (!readyModel || seq !== state.modelSwitchSeq) return;
    if (studio && typeof studio.switchModel === 'function') {
      await studio.switchModel(readyModel);
    }
    if (seq !== state.modelSwitchSeq) return;

    detectRendererConventions();
    await Promise.all([
      fetchAndInitMotions(),
      fetchAndInitExpressions(),
    ]);
    if (seq !== state.modelSwitchSeq) return;

    if (state.mapWalkMode) {
      try {
        const [bundle] = await Promise.all([
          loadMapWalkClips(id),
          loadMapWalkSkillPack(studio, id),
        ]);
        if (seq !== state.modelSwitchSeq) return;
        studio?.setWalkClips?.(bundle.walkMeta, bundle.walkBuf, bundle.idleMeta, bundle.idleBuf, bundle.runMeta, bundle.runBuf, bundle.sprintMeta, bundle.sprintBuf);
      } catch (err) {
        console.warn('[EndfieldStudio] Walk clip reload skipped:', err);
      }
    } else {
      preloadCombatProfile(id).catch(() => {});
    }

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('id', id);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {}

    refreshAboutModalStats();
    setLoading(100, displayName);
    setTimeout(hideLoading, 160);
    showToast(t('toastModelSwitched', displayName));
  } catch (err) {
    if (seq !== state.modelSwitchSeq) return;
    console.error('[EndfieldStudio] Failed to switch model:', id, err);
    setTimeout(hideLoading, 200);
    showToast(t('toastModelFailed'));
  }
}

async function fetchAndInitMotions() {
  try {
    const res = await fetch(`/api/motions?${modelQueryParam()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const { motions, defaultId, categories } = normalizeMotionsPayload(data, state.activeModelId);
    state.motions = motions;
    state.motionCategories = categories;
    state.activeMotionCategory = 'all';
    dom.motionCountBadge.textContent = String(motions.length);
    dom.aboutMotions.textContent = formatNumber(motions.length);
    updateBrandForActiveModel();
    renderMotionCategoryPills();
    renderMotionList();

    if (defaultId) {
      await selectMotionById(defaultId, { isInitial: true });
    }
  } catch (err) {
    console.warn('[EndfieldStudio] Failed to load /api/motions:', err);
    dom.motionList.innerHTML = `<div class="empty-state">${escapeHtml(t('noMotionsFound'))}</div>`;
  }
}

function loadAndPlayMotion(id) {
  if (!id) return Promise.resolve();
  return selectMotionById(id, { isInitial: false, forcePlay: true });
}

async function selectMotionById(id, { isInitial = false, forcePlay = !isInitial } = {}) {
  const seq = ++state.motionLoadSeq;
  state.activeMotionId = id;
  state.loadingMotionId = id;
  renderMotionList();

  try {
    const metaRes = await fetch(`/api/motion/${encodeURIComponent(id)}?${modelQueryParam()}`);
    if (!metaRes.ok) {
      throw new Error(`HTTP ${metaRes.status}`);
    }
    const meta = await metaRes.json();
    if (seq !== state.motionLoadSeq) return;

    const binUrl = meta?.binaryUrl || `/api/motion-bin/${encodeURIComponent(id)}?${modelQueryParam()}`;
    const binRes = await fetch(binUrl);
    if (!binRes.ok) {
      throw new Error(`HTTP ${binRes.status}`);
    }
    const buf = await binRes.arrayBuffer();
    if (seq !== state.motionLoadSeq) return; // Superseded by newer click

    if (studio && typeof studio.loadMotion === 'function') {
      await studio.loadMotion(meta, buf);
    }

    // Update playback metadata immediately
    const motionItem = state.motions.find((m) => m.id === id);
    const dur = Number(meta?.duration ?? meta?.durationSec ?? motionItem?.duration ?? 0);
    const fps = Number(meta?.fps ?? motionItem?.fps ?? 30);
    const totalFrames = Number(meta?.frames ?? meta?.frameCount ?? (dur > 0 ? Math.round(dur * fps) : 0));
    state.duration = dur;
    state.fps = fps > 0 ? fps : 30;
    state.totalFrames = totalFrames;
    state.time = 0;
    state.frame = 0;

    const shouldPlay = forcePlay || Boolean(state.options.autoplay);
    state.playing = shouldPlay;
    if (studio && typeof studio.setPlaying === 'function') {
      studio.setPlaying(shouldPlay);
    }
    state.loadingMotionId = null;
    renderMotionList();
    updatePlaybackUI();
  } catch (err) {
    if (seq !== state.motionLoadSeq) return;
    state.loadingMotionId = null;
    renderMotionList();
    console.error('[EndfieldStudio] Failed to load motion:', id, err);
    showToast(`${t('toastMotionFailed')}: ${id}`);
  }
}

function renderMotionCategoryPills() {
  const host = dom.motionCategoryPills;
  if (!host) return;
  const cats = state.motionCategories || [];
  if (!cats.length) {
    host.innerHTML = '';
    host.classList.add('hidden');
    return;
  }
  host.classList.remove('hidden');
  const total = state.motions.length;
  const chips = [
    { id: 'all', labelZh: '全部', labelEn: 'All', count: total },
    ...cats,
  ];
  host.innerHTML = '';
  for (const ch of chips) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pill' + (state.activeMotionCategory === ch.id ? ' active' : '');
    btn.dataset.motionCat = ch.id;
    const lbl = state.lang === 'zh' ? (ch.labelZh || inferCategoryLabel(ch.id)) : (ch.labelEn || ch.id);
    btn.innerHTML = `<span>${escapeHtml(lbl)}</span><span class="cat-pill-num">${ch.count}</span>`;
    btn.addEventListener('click', () => {
      state.activeMotionCategory = ch.id;
      if (ch.id !== 'all' && state.motionTab === 'featured') {
        state.motionTab = 'all';
        dom.motionTabs?.querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tab === 'all');
        });
      }
      renderMotionCategoryPills();
      renderMotionList();
    });
    host.appendChild(btn);
  }
}

function renderMotionList() {
  const container = dom.motionList;
  if (!state.motions.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('loadingMotions'))}</div>`;
    return;
  }

  const q = state.motionSearch.trim().toLowerCase();
  const catFilter = state.activeMotionCategory || 'all';
  const filtered = state.motions.filter((m) => {
    if (catFilter !== 'all' && m.category !== catFilter) return false;
    if (state.motionTab === 'featured' && catFilter === 'all' && !m.featured && !q) return false;
    if (!q) return true;
    return (
      m.id.toLowerCase().includes(q) ||
      m.titleZh.toLowerCase().includes(q) ||
      m.titleEn.toLowerCase().includes(q) ||
      String(m.category).toLowerCase().includes(q)
    );
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('noMotionsFound'))}</div>`;
    return;
  }

  // Group by category preserving order
  const groups = new Map();
  for (const m of filtered) {
    const cat = m.category || 'other';
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(m);
  }

  const frag = document.createDocumentFragment();
  for (const [cat, items] of groups.entries()) {
    const groupEl = document.createElement('div');
    const isCollapsed = !q && state.collapsedGroups.has(cat);
    groupEl.className = 'motion-group' + (isCollapsed ? ' collapsed' : '');

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = 'motion-group-header';
    const headerTitle = (state.lang === 'zh' ? items[0]?.categoryLabelZh : items[0]?.categoryLabelEn) || inferCategoryLabel(cat);
    headerBtn.innerHTML = `
      <span class="motion-group-left">
        <svg class="group-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
        <span>${escapeHtml(headerTitle)}</span>
      </span>
      <span class="count-badge">${items.length}</span>
    `;
    headerBtn.addEventListener('click', () => {
      if (state.collapsedGroups.has(cat)) {
        state.collapsedGroups.delete(cat);
        groupEl.classList.remove('collapsed');
      } else {
        state.collapsedGroups.add(cat);
        groupEl.classList.add('collapsed');
      }
    });

    const itemsWrap = document.createElement('div');
    itemsWrap.className = 'motion-group-items';

    for (const m of items) {
      const isActive = m.id === state.activeMotionId;
      const isLoading = m.id === state.loadingMotionId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'motion-item' + (isActive ? ' active' : '') + (isLoading ? ' is-loading' : '');
      btn.dataset.motionId = m.id;

      const title = state.lang === 'zh' ? m.titleZh : m.titleEn;
      const metaParts = [];
      if (m.duration > 0) metaParts.push(formatDurationShort(m.duration));
      if (m.sizeBytes > 0) metaParts.push(formatBytes(m.sizeBytes));
      const metaStr = metaParts.join(' · ');

      const pct = isActive && state.duration > 0
        ? clamp((state.time / state.duration) * 100, 0, 100)
        : 0;

      btn.innerHTML = `
        <span class="motion-item-icon">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 5.5a1 1 0 0 1 1.52-.85l10 6.5a1 1 0 0 1 0 1.7l-10 6.5A1 1 0 0 1 7 18.5v-13Z" />
          </svg>
        </span>
        <span class="motion-item-body">
          <span class="motion-item-title">${escapeHtml(title)}</span>
          <span class="motion-item-sub">
            <span class="motion-item-id">${escapeHtml(m.id)}</span>
            <span class="motion-item-meta">${escapeHtml(metaStr)}</span>
          </span>
        </span>
        <span class="motion-item-progress">
          <span class="motion-item-progress-fill" style="width:${pct.toFixed(1)}%;"></span>
        </span>
      `;
      btn.addEventListener('click', () => {
        if (m.playable === false) {
          showToast(state.lang === 'zh' ? '该动作尚未导出二进制序列' : 'Motion binary not exported yet');
          return;
        }
        selectMotionById(m.id, { forcePlay: true });
      });
      itemsWrap.appendChild(btn);
    }

    groupEl.appendChild(headerBtn);
    groupEl.appendChild(itemsWrap);
    frag.appendChild(groupEl);
  }

  container.innerHTML = '';
  container.appendChild(frag);
}

function updateActiveMotionProgressBar() {
  if (!state.activeMotionId) return;
  const activeEl = dom.motionList.querySelector(`.motion-item.active .motion-item-progress-fill`);
  if (!activeEl) return;
  const pct = state.duration > 0 ? clamp((state.time / state.duration) * 100, 0, 100) : 0;
  activeEl.style.width = `${pct.toFixed(1)}%`;
}

function updatePlaybackUI() {
  // Play/Pause icon
  const pauseIcon = dom.btnPlayPause.querySelector('.icon-pause');
  const playIcon = dom.btnPlayPause.querySelector('.icon-play');
  if (pauseIcon && playIcon) {
    pauseIcon.classList.toggle('hidden', !state.playing);
    playIcon.classList.toggle('hidden', state.playing);
  }

  // Loop
  dom.btnLoop.classList.toggle('active', state.loop);

  // Speed
  const spd = SPEED_STEPS[state.speedIndex] ?? 1;
  dom.btnSpeed.textContent = `${spd}x`;
  dom.btnSpeed.classList.toggle('modified', spd !== 1);

  // Slider & Timecode
  const pct = state.duration > 0 ? clamp((state.time / state.duration) * 100, 0, 100) : 0;
  if (!state.isScrubbing) {
    dom.playbackSlider.value = String(Math.round(pct * 10));
  }
  dom.playbackSlider.style.setProperty('--pb-pct', `${pct.toFixed(2)}%`);
  dom.pbTimecode.textContent = `${formatTime(state.time)} / ${formatTime(state.duration)}`;

  const frameDisplay = state.totalFrames > 0
    ? `${state.frame}/${state.totalFrames}f`
    : `${state.frame}f`;
  dom.pbFrame.textContent = frameDisplay;

  updateActiveMotionProgressBar();
}

/* ==========================================================================
   Expressions & Native Bone Expressions / Morphs
   ========================================================================== */
function updateExpressionTabHeader() {
  if (state.morphNames.length > 0) {
    dom.tabAllMorphsBtn.textContent = t('tabAllMorphs', state.morphNames.length);
    dom.morphSearch.setAttribute('placeholder', t('searchMorphs'));
  } else {
    dom.tabAllMorphsBtn.textContent = t('tabAllExpressions', state.expressions.length || 103);
    dom.morphSearch.setAttribute('placeholder', t('searchExpressions'));
  }
}

async function fetchAndInitExpressions() {
  try {
    const res = await fetch(`/api/expressions?${modelQueryParam()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    const featured = Array.isArray(data?.featured) && data.featured.length
      ? data.featured
      : items.filter((e) => e.featured);
    state.expressions = items;
    state.featuredExpressions = featured;
    updateExpressionTabHeader();
    refreshAboutModalStats();
    renderExpressionPresets();
    renderMorphSliders();
  } catch (err) {
    console.warn('[JsspsiStudio] Failed to load /api/expressions, falling back to EXPRESSION_PRESETS:', err);
    renderExpressionPresets();
  }
}

async function selectExpressionById(id) {
  const seq = ++state.expressionLoadSeq;
  state.activeExpressionId = id;
  renderExpressionPresets();
  if (state.morphNames.length === 0) {
    renderMorphSliders();
  }

  try {
    const cacheKey = `${state.activeModelId}:${id}`;
    let cached = state.expressionCache.get(cacheKey);
    if (!cached) {
      const metaRes = await fetch(`/api/expression/${encodeURIComponent(id)}?${modelQueryParam()}`);
      if (!metaRes.ok) {
        throw new Error(`HTTP ${metaRes.status}`);
      }
      const meta = await metaRes.json();
      if (seq !== state.expressionLoadSeq) return;
      const binUrl = meta?.binaryUrl || `/api/expression-bin/${encodeURIComponent(id)}?${modelQueryParam()}`;
      const binRes = await fetch(binUrl);
      if (!binRes.ok) {
        throw new Error(`HTTP ${binRes.status}`);
      }
      const buf = await binRes.arrayBuffer();
      cached = { meta, buf };
      state.expressionCache.set(cacheKey, cached);
    }
    if (seq !== state.expressionLoadSeq) return;

    if (studio && typeof studio.loadExpression === 'function') {
      studio.loadExpression(cached.meta, cached.buf);
    } else if (studio && typeof studio.applyExpressionPreset === 'function') {
      studio.applyExpressionPreset(id);
    }
  } catch (err) {
    if (seq !== state.expressionLoadSeq) return;
    console.warn('[JsspsiStudio] Native expression load failed, trying preset fallback:', id, err);
    if (studio && typeof studio.applyExpressionPreset === 'function') {
      studio.applyExpressionPreset(id);
    }
  }
}

function getNormalizedExpressionPresets() {
  const raw = state.featuredExpressions.length ? state.featuredExpressions : EXPRESSION_PRESETS;
  if (!raw) return [];
  const list = Array.isArray(raw)
    ? raw
    : Object.entries(raw).map(([id, item]) => ({ id, ...(item || {}) }));
  return list.map((item, idx) => {
    const id = String(item.id ?? item.key ?? item.code ?? item.name ?? `expr_${idx}`);
    const labelZh = item.labelZh || item.zh || item.label || item.title || item.name || id;
    const labelEn = item.labelEn || item.en || item.name || item.code || id;
    const code = item.code || id;
    const weights = item.morphs || item.weights || item.values || null;
    return { id, labelZh, labelEn, code, weights };
  });
}

function renderExpressionPresets() {
  const presets = getNormalizedExpressionPresets();
  const container = dom.expressionPresetsList;
  if (!presets.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('noExpressionsFound'))}</div>`;
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'expr-preset-list';

  for (const p of presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'expr-item' + (state.activeExpressionId === p.id ? ' active' : '');
    const title = state.lang === 'zh' ? p.labelZh : p.labelEn;
    btn.innerHTML = `
      <span class="expr-item-name">${escapeHtml(title)}</span>
      <span class="expr-item-code">${escapeHtml(p.code)}</span>
    `;
    btn.addEventListener('click', () => {
      if (state.morphNames.length > 0 && typeof studio?.applyExpressionPreset === 'function') {
        state.activeExpressionId = p.id;
        studio.applyExpressionPreset(p.id);
        syncMorphValuesFromStudio(p.weights);
        renderExpressionPresets();
      } else {
        selectExpressionById(p.id);
      }
    });
    wrap.appendChild(btn);
  }

  container.innerHTML = '';
  container.appendChild(wrap);
}

function initMorphNamesFromStudio() {
  let names = [];
  if (studio && typeof studio.getMorphNames === 'function') {
    const raw = studio.getMorphNames();
    if (Array.isArray(raw)) {
      names = raw.map((item) => (typeof item === 'string' ? item : item?.name || String(item)));
    }
  }
  state.morphNames = names;
  for (const n of names) {
    if (!state.morphValues.has(n)) state.morphValues.set(n, 0);
  }
  updateExpressionTabHeader();
  refreshAboutModalStats();
  renderMorphSliders();
}

function syncMorphValuesFromStudio(presetWeights = null) {
  if (studio && typeof studio.getMorphValues === 'function') {
    const map = studio.getMorphValues();
    if (map && typeof map === 'object') {
      for (const n of state.morphNames) {
        const val = map instanceof Map ? map.get(n) : map[n];
        state.morphValues.set(n, Number.isFinite(val) ? val : 0);
      }
      renderMorphSliders();
      return;
    }
  }
  if (presetWeights && typeof presetWeights === 'object') {
    for (const n of state.morphNames) {
      const val = presetWeights[n];
      state.morphValues.set(n, Number.isFinite(val) ? val : 0);
    }
    renderMorphSliders();
  }
}

function renderMorphSliders() {
  const container = dom.morphSlidersList;
  const q = state.morphSearch.trim().toLowerCase();

  // Native Game Model path: render all 103 native bone expressions searchable list
  if (state.morphNames.length === 0) {
    const pool = state.expressions.length ? state.expressions : getNormalizedExpressionPresets();
    const filteredExprs = pool.filter((item) => {
      if (!q) return true;
      return (
        String(item.id || '').toLowerCase().includes(q) ||
        String(item.code || '').toLowerCase().includes(q) ||
        String(item.labelZh || '').toLowerCase().includes(q) ||
        String(item.labelEn || '').toLowerCase().includes(q)
      );
    });
    if (!filteredExprs.length) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(t('noExpressionsFound'))}</div>`;
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'expr-preset-list';
    for (const item of filteredExprs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'expr-item' + (state.activeExpressionId === item.id ? ' active' : '');
      const title = state.lang === 'zh' ? (item.labelZh || item.code || item.id) : (item.labelEn || item.code || item.id);
      btn.innerHTML = `
        <span class="expr-item-name">${escapeHtml(title)}</span>
        <span class="expr-item-code">${escapeHtml(item.code || item.id)}</span>
      `;
      btn.addEventListener('click', () => selectExpressionById(item.id));
      wrap.appendChild(btn);
    }
    container.innerHTML = '';
    container.appendChild(wrap);
    return;
  }

  const filtered = state.morphNames.filter((name) => !q || name.toLowerCase().includes(q));

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('noMorphsFound'))}</div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const name of filtered) {
    const val = Number(state.morphValues.get(name) ?? 0);
    const row = document.createElement('div');
    row.className = 'morph-row' + (val > 0.001 ? ' nonzero' : '');

    const head = document.createElement('div');
    head.className = 'morph-row-head';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'morph-name';
    nameSpan.textContent = name;
    nameSpan.title = name;
    const valSpan = document.createElement('span');
    valSpan.className = 'morph-val';
    valSpan.textContent = `${Math.round(val * 100)}%`;
    head.appendChild(nameSpan);
    head.appendChild(valSpan);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'h-slider';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.01';
    slider.value = String(val);
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      state.morphValues.set(name, v);
      state.activeExpressionId = null;
      valSpan.textContent = `${Math.round(v * 100)}%`;
      row.classList.toggle('nonzero', v > 0.001);
      if (studio && typeof studio.setMorph === 'function') {
        studio.setMorph(name, v);
      }
      dom.expressionPresetsList.querySelectorAll('.expr-item.active').forEach((el) => el.classList.remove('active'));
    });

    row.appendChild(head);
    row.appendChild(slider);
    frag.appendChild(row);
  }

  container.innerHTML = '';
  container.appendChild(frag);
}

/* ==========================================================================
   Screenshot Capture
   ========================================================================== */
async function triggerScreenshot() {
  if (!studio || typeof studio.captureScreenshot !== 'function') {
    showToast(t('toastScreenshotFailed'));
    return;
  }
  const opts = {
    background: state.screenshot.background,
    transparent: state.screenshot.background === 'transparent',
    scale: Number(state.screenshot.scale) || 1,
    aspect: state.screenshot.aspect,
    aspectRatio: state.screenshot.aspect,
  };

  try {
    const result = await studio.captureScreenshot(opts);
    if (typeof result === 'string' && (result.startsWith('data:') || result.startsWith('blob:'))) {
      downloadUrl(result, buildScreenshotFilename());
    } else if (result instanceof Blob) {
      const url = URL.createObjectURL(result);
      downloadUrl(url, buildScreenshotFilename());
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    showToast(t('toastScreenshotSaved'));
  } catch (err) {
    console.error('[JsspsiStudio] captureScreenshot failed:', err);
    showToast(t('toastScreenshotFailed'));
  }
}

function buildScreenshotFilename() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${state.activeModelId || 'endfield'}-studio-${stamp}.png`;
}

function downloadUrl(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ==========================================================================
   About Modal Stats
   ========================================================================== */
function refreshAboutModalStats() {
  const info = state.modelInfo || (studio && typeof studio.getModelInfo === 'function' ? studio.getModelInfo() : null);
  if (info && typeof info === 'object') {
    if (Number.isFinite(info.vertices)) dom.aboutVertices.textContent = formatNumber(info.vertices);
    if (Number.isFinite(info.triangles)) dom.aboutTriangles.textContent = formatNumber(info.triangles);
    if (Array.isArray(info.maps) && info.maps.length) {
      dom.aboutMaps.textContent = info.maps.join(' / ');
    } else if (typeof info.maps === 'string' && info.maps) {
      dom.aboutMaps.textContent = info.maps;
    }
  }
  if (state.motions.length) {
    dom.aboutMotions.textContent = formatNumber(state.motions.length);
  }
  if (state.morphNames.length) {
    dom.aboutMorphs.textContent = formatNumber(state.morphNames.length);
  } else if (state.expressions.length) {
    dom.aboutMorphs.textContent = formatNumber(state.expressions.length);
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */
function wireEvents() {
  // 1. Top-Left Home button
  dom.btnHome.addEventListener('click', () => {
    closeAllPopovers();
    closeModals();
    if (studio && typeof studio.resetView === 'function') {
      studio.resetView();
    }
    state.activeCameraPreset = null;
    renderCameraPresets();
    showToast(t('toastViewReset'));
  });

  // 2. Top-Right Toolbar
  dom.btnHideUi.addEventListener('click', () => toggleUiHidden(true));
  dom.btnRestoreUi.addEventListener('click', () => toggleUiHidden(false));

  dom.btnScreenshot.addEventListener('click', () => triggerScreenshot());
  dom.btnScreenshotMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    setActivePopover('screenshot');
  });
  dom.btnScreenshotGo.addEventListener('click', () => {
    closeAllPopovers();
    triggerScreenshot();
  });

  // Screenshot options segmented buttons
  document.querySelectorAll('[data-ss-group]').forEach((group) => {
    const prop = group.dataset.ssGroup;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const val = btn.dataset.value;
      state.screenshot[prop] = prop === 'scale' ? Number(val) : val;
      group.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  dom.btnFullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', updateFullscreenIcon);

  dom.btnTheme.addEventListener('click', () => setDarkTheme(!state.dark));

  dom.btnLang.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    applyTranslations();
  });

  dom.btnSettings.addEventListener('click', (e) => {
    e.stopPropagation();
    setActivePopover('settings');
  });

  // Popover close buttons
  document.querySelectorAll('[data-close-popover]').forEach((btn) => {
    btn.addEventListener('click', () => closeAllPopovers());
  });

  // Drawer close buttons
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.closeDrawer === 'animations') setLeftDrawer(false);
      if (btn.dataset.closeDrawer === 'models') setModelsDrawer(false);
      if (btn.dataset.closeDrawer === 'expressions') setRightDrawer(false);
    });
  });

  // Settings: Switches
  document.querySelectorAll('input.switch[data-opt]').forEach((cb) => {
    cb.addEventListener('change', () => {
      setOption(cb.dataset.opt, cb.checked);
    });
  });

  // Settings: Range sliders
  document.querySelectorAll('input.h-slider[data-opt-range]').forEach((slider) => {
    slider.addEventListener('input', () => {
      setOption(slider.dataset.optRange, Number(slider.value));
    });
  });

  // Settings & Camera Popover: Segmented controls
  document.querySelectorAll('[data-opt-seg]').forEach((group) => {
    const key = group.dataset.optSeg;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const raw = btn.dataset.value;
      const val = key === 'anisotropy' ? Number(raw) : raw;
      setOption(key, val);
    });
  });

  // Settings: Custom background color input
  dom.settingsBgColor.addEventListener('input', (e) => {
    setOption('backgroundColor', e.target.value);
    if (state.options.background !== 'custom') {
      setOption('background', 'custom');
    }
  });

  // Settings: Reset all
  dom.btnResetSettings.addEventListener('click', () => {
    if (studio && typeof studio.resetSettings === 'function') {
      studio.resetSettings();
      const rawOpts = typeof studio.getOptions === 'function' ? studio.getOptions() : studio.options;
      if (rawOpts) {
        syncStateFromRendererOptions(rawOpts);
      } else {
        state.options = { ...DEFAULT_OPTIONS };
        syncAllOptionControls();
      }
    } else {
      state.options = { ...DEFAULT_OPTIONS };
      syncAllOptionControls();
    }
    showToast(t('toastSettingsReset'));
  });

  // 4. Left Drawer: Animations
  dom.motionTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.motionTab = btn.dataset.tab;
    if (state.motionTab === 'featured') {
      state.activeMotionCategory = 'all';
      renderMotionCategoryPills();
    }
    dom.motionTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderMotionList();
  });

  dom.motionSearch.addEventListener('input', () => {
    state.motionSearch = dom.motionSearch.value;
    dom.motionSearchClear.classList.toggle('hidden', !state.motionSearch);
    renderMotionList();
  });

  dom.motionSearchClear.addEventListener('click', () => {
    dom.motionSearch.value = '';
    state.motionSearch = '';
    dom.motionSearchClear.classList.add('hidden');
    renderMotionList();
    dom.motionSearch.focus();
  });

  // 4.5 Left Drawer: Models & Warfarin 9-Category Catalog
  dom.modelDrawerTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    setModelDrawerTab(btn.dataset.tab);
  });

  dom.modelSearch?.addEventListener('input', () => {
    state.modelSearch = dom.modelSearch.value;
    state.catalogLimit = 120;
    dom.modelSearchClear?.classList.toggle('hidden', !state.modelSearch);
    renderModelList();
  });

  dom.modelSearchClear?.addEventListener('click', () => {
    dom.modelSearch.value = '';
    state.modelSearch = '';
    state.catalogLimit = 120;
    dom.modelSearchClear.classList.add('hidden');
    renderModelList();
    dom.modelSearch.focus();
  });

  // 5. Right Drawer: Expressions
  dom.expressionTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.expressionTab = btn.dataset.tab;
    dom.expressionTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const isMorphs = state.expressionTab === 'morphs';
    dom.expressionPresetsList.classList.toggle('hidden', isMorphs);
    dom.morphSlidersList.classList.toggle('hidden', !isMorphs);
    dom.morphSearchWrap.classList.toggle('hidden', !isMorphs);
  });

  dom.morphSearch.addEventListener('input', () => {
    state.morphSearch = dom.morphSearch.value;
    dom.morphSearchClear.classList.toggle('hidden', !state.morphSearch);
    renderMorphSliders();
  });

  dom.morphSearchClear.addEventListener('click', () => {
    dom.morphSearch.value = '';
    state.morphSearch = '';
    dom.morphSearchClear.classList.add('hidden');
    renderMorphSliders();
    dom.morphSearch.focus();
  });

  dom.btnResetMorphs.addEventListener('click', () => {
    state.activeExpressionId = null;
    for (const n of state.morphNames) state.morphValues.set(n, 0);
    if (studio && typeof studio.clearExpression === 'function') {
      studio.clearExpression();
    }
    if (studio && typeof studio.resetMorphs === 'function') {
      studio.resetMorphs();
    }
    renderExpressionPresets();
    renderMorphSliders();
    showToast(t('toastMorphsReset'));
  });

  // 7A. Playback Bar Controls
  dom.btnTogglePlaybackBar.addEventListener('click', () => {
    state.playbackCollapsed = !state.playbackCollapsed;
    document.body.classList.toggle('playback-collapsed', state.playbackCollapsed);
  });

  dom.btnPrevFrame.addEventListener('click', () => {
    if (studio && typeof studio.stepFrame === 'function') {
      studio.stepFrame(-1);
    }
  });

  dom.btnNextFrame.addEventListener('click', () => {
    if (studio && typeof studio.stepFrame === 'function') {
      studio.stepFrame(1);
    }
  });

  dom.btnPlayPause.addEventListener('click', () => {
    togglePlayback();
  });

  dom.btnSpeed.addEventListener('click', () => {
    state.speedIndex = (state.speedIndex + 1) % SPEED_STEPS.length;
    const spd = SPEED_STEPS[state.speedIndex];
    if (studio && typeof studio.setSpeed === 'function') {
      studio.setSpeed(spd);
    }
    updatePlaybackUI();
  });

  dom.btnLoop.addEventListener('click', () => {
    state.loop = !state.loop;
    if (studio && typeof studio.setLoop === 'function') {
      studio.setLoop(state.loop);
    }
    updatePlaybackUI();
  });

  dom.playbackSlider.addEventListener('pointerdown', () => {
    state.isScrubbing = true;
  });

  const finishScrub = () => {
    state.isScrubbing = false;
  };
  dom.playbackSlider.addEventListener('pointerup', finishScrub);
  dom.playbackSlider.addEventListener('change', finishScrub);

  dom.playbackSlider.addEventListener('input', () => {
    const ratio = Number(dom.playbackSlider.value) / 1000;
    const targetSec = state.duration * ratio;
    state.time = targetSec;
    state.frame = Math.round(targetSec * state.fps);
    if (studio && typeof studio.setTime === 'function') {
      studio.setTime(targetSec);
    }
    updatePlaybackUI();
  });

  // 7B. 13-Button Studio Dock
  dom.dockAnimations.addEventListener('click', () => setLeftDrawer(!state.leftDrawerOpen));
  dom.dockModels?.addEventListener('click', () => setModelsDrawer(!state.modelsDrawerOpen));
  dom.dockExpressions.addEventListener('click', () => setRightDrawer(!state.rightDrawerOpen));

  dom.dockCamera.addEventListener('click', (e) => {
    e.stopPropagation();
    setActivePopover('camera');
  });

  dom.dockMapWalk?.addEventListener('click', () => {
    toggleMapWalkMode();
  });

  dom.btnWalkExit?.addEventListener('click', () => {
    toggleMapWalkMode(false);
  });

  dom.dockBackgrounds.addEventListener('click', (e) => {
    e.stopPropagation();
    setActivePopover('backgrounds');
  });

  dom.dockRendermode.addEventListener('click', () => cycleRenderMode());

  document.querySelectorAll('.dock-btn[data-dock-opt]').forEach((btn) => {
    const optKey = btn.dataset.dockOpt;
    btn.addEventListener('click', () => {
      setOption(optKey, !state.options[optKey]);
    });
  });

  dom.dockResetView.addEventListener('click', () => {
    if (studio && typeof studio.resetView === 'function') {
      studio.resetView();
    }
    state.activeCameraPreset = null;
    renderCameraPresets();
    showToast(t('toastViewReset'));
  });

  // 8. Bottom-Left Utility Pill
  dom.btnShortcuts.addEventListener('click', () => openModal('shortcuts'));
  dom.btnAbout.addEventListener('click', () => openModal('about'));

  // Modals close
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModals());
  });
  dom.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.modalBackdrop) closeModals();
  });

  // 9. Bottom-Right Dual Vertical Pill Sliders
  dom.btnStationaryLight.addEventListener('click', () => {
    setOption('stationaryLight', !state.options.stationaryLight);
  });
  dom.btnOrthographic.addEventListener('click', () => {
    setOption('orthographic', !state.options.orthographic);
  });

  bindVerticalSlider(dom.vtrackLight, 0, 360, (deg) => {
    setOption('lightAngle', deg);
  });
  bindVerticalSlider(dom.vtrackFov, 10, 75, (deg) => {
    setOption('fov', deg);
  });

  dom.vreadoutLight.addEventListener('click', () => {
    setOption('lightAngle', state.defaultLightAngle);
  });
  dom.vreadoutFov.addEventListener('click', () => {
    setOption('fov', state.defaultFov);
  });

  // Click outside popovers to dismiss
  document.addEventListener('pointerdown', (e) => {
    if (!state.activePopover) return;
    const popEl = POPOVER_MAP[state.activePopover]?.();
    if (!popEl) return;
    if (popEl.contains(e.target)) return;
    if (
      dom.btnScreenshotMenu.contains(e.target) ||
      dom.btnSettings.contains(e.target) ||
      dom.dockCamera.contains(e.target) ||
      dom.dockBackgrounds.contains(e.target)
    ) {
      return;
    }
    closeAllPopovers();
  });

  // Global Keyboard Shortcuts
  // Map Walk Brawl Stars + LoL Skill Keyboard Handler (capture phase suppresses Overview Space/W/R shortcuts)
  document.addEventListener('keydown', (e) => {
    if (!state.mapWalkMode || state.activeModal) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape' || e.code === 'Escape') {
      if (studio?.cancelSkillAim?.()) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        heldSkillKeys.clear();
      }
      return;
    }

    const k = resolvePhysicalKey(e);
    if (k === 's') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      const didCancel = studio?.cancelSkillAim?.();
      if (!didCancel) studio?.stopMapWalk?.();
      heldSkillKeys.clear();
      return;
    }

    const skillId = KEY_TO_SKILL_ID[k];
    if (!skillId) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    if (e.repeat || heldSkillKeys.has(skillId)) return;
    if (activeSkillPackPromise) {
      showToast(state.lang === 'zh' ? '战斗动作下载中，请稍候...' : 'Downloading combat motions...');
      activeSkillPackPromise.then(() => {
        if (state.mapWalkMode) studio?.triggerSkill?.(skillId, { autoAim: true });
      });
      return;
    }
    heldSkillKeys.set(skillId, { key: k, downMs: performance.now() });
    studio?.startSkillAim?.(skillId, 'key');
  }, { capture: true });

  document.addEventListener('keyup', (e) => {
    const k = resolvePhysicalKey(e);
    const skillId = KEY_TO_SKILL_ID[k];
    if (!skillId) return;
    const held = heldSkillKeys.get(skillId);
    if (!held) return;
    heldSkillKeys.delete(skillId);
    if (!state.mapWalkMode) return;
    const isQuickTap = (performance.now() - held.downMs) < 190;
    studio?.commitSkillAim?.(null, null, { autoAim: isQuickTap });
  });

  window.addEventListener('blur', () => {
    heldSkillKeys.clear();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.code === 'Escape') {
      if (state.activeModal) {
        closeModals();
        return;
      }
      if (state.activePopover) {
        closeAllPopovers();
        return;
      }
      if (state.mapWalkMode) {
        toggleMapWalkMode(false);
        return;
      }
      if (isEditableTarget(e.target)) {
        e.target.blur();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;

    const key = resolvePhysicalKey(e);
    if (state.mapWalkMode && (key === ' ' || key === 'w' || key === 'r' || key === 's')) return;
    if (key === ' ') {
      e.preventDefault();
      togglePlayback();
    } else if (key === 'arrowleft') {
      e.preventDefault();
      if (studio && typeof studio.stepFrame === 'function') studio.stepFrame(-1);
    } else if (key === 'arrowright') {
      e.preventDefault();
      if (studio && typeof studio.stepFrame === 'function') studio.stepFrame(1);
    } else if (key === 'h') {
      e.preventDefault();
      toggleUiHidden();
    } else if (key === 't') {
      e.preventDefault();
      triggerScreenshot();
    } else if (key === 'r') {
      e.preventDefault();
      if (studio && typeof studio.resetView === 'function') studio.resetView();
      state.activeCameraPreset = null;
      renderCameraPresets();
      showToast(t('toastViewReset'));
    } else if (key === 'w') {
      e.preventDefault();
      cycleRenderMode();
    } else if (key === 'm') {
      e.preventDefault();
      toggleMapWalkMode();
    }
  });
}

function togglePlayback() {
  if (studio && typeof studio.togglePlay === 'function') {
    const res = studio.togglePlay();
    state.playing = typeof res === 'boolean' ? res : !state.playing;
  } else {
    state.playing = !state.playing;
    if (studio && typeof studio.setPlaying === 'function') {
      studio.setPlaying(state.playing);
    }
  }
  updatePlaybackUI();
}

function cycleRenderMode() {
  const idx = RENDER_MODE_CYCLE.indexOf(state.options.renderMode || 'shaded');
  const next = RENDER_MODE_CYCLE[(idx + 1) % RENDER_MODE_CYCLE.length];
  setOption('renderMode', next);
  if (next === 'shaded') showToast(t('toastModeShaded'));
  else if (next === 'clay') showToast(t('toastModeClay'));
  else showToast(t('toastModeWireframe'));
}

/* ==========================================================================
   Renderer Callbacks & Bootstrap
   ========================================================================== */
function createRendererCallbacks() {
  return {
    onProgress(progressOrObj, maybeText) {
      if (typeof progressOrObj === 'object' && progressOrObj !== null) {
        const pct = progressOrObj.percent ?? (progressOrObj.progress != null ? progressOrObj.progress * 100 : undefined);
        const msg = progressOrObj.message || progressOrObj.stage || progressOrObj.text;
        setLoading(pct, msg);
      } else {
        const pct = progressOrObj <= 1 ? progressOrObj * 100 : progressOrObj;
        setLoading(pct, maybeText);
      }
    },

    onLoadProgress(info) {
      this.onProgress(info);
    },

    onModelLoaded(info) {
      state.modelInfo = info || state.modelInfo;
      refreshAboutModalStats();
    },

    onTimeUpdate(a, b, c, d, e) {
      if (typeof a === 'object' && a !== null) {
        if (Number.isFinite(a.time)) state.time = a.time;
        if (Number.isFinite(a.duration)) state.duration = a.duration;
        if (Number.isFinite(a.frame)) state.frame = Math.round(a.frame);
        else if (Number.isFinite(state.time)) state.frame = Math.round(state.time * state.fps);
        if (Number.isFinite(a.totalFrames)) state.totalFrames = Math.round(a.totalFrames);
        if (typeof a.playing === 'boolean') state.playing = a.playing;
      } else {
        if (Number.isFinite(a)) state.time = a;
        if (Number.isFinite(b)) state.duration = b;
        if (Number.isFinite(c)) state.frame = Math.round(c);
        else state.frame = Math.round(state.time * state.fps);
        if (Number.isFinite(d)) state.totalFrames = Math.round(d);
        if (typeof e === 'boolean') state.playing = e;
      }
      updatePlaybackUI();
    },

    onPlaybackChange(playing) {
      if (typeof playing === 'boolean') {
        state.playing = playing;
        updatePlaybackUI();
      }
    },

    onStats(stats) {
      if (!state.options.showStats || !stats) return;
      if (Number.isFinite(stats.fps)) dom.statFps.textContent = String(Math.round(stats.fps));
      if (Number.isFinite(stats.drawCalls ?? stats.calls)) {
        dom.statDraw.textContent = String(stats.drawCalls ?? stats.calls);
      }
      if (Number.isFinite(stats.triangles ?? stats.tris)) {
        const tris = stats.triangles ?? stats.tris;
        dom.statTris.textContent = tris >= 1000 ? `${(tris / 1000).toFixed(1)}k` : String(tris);
      }
      if (Number.isFinite(stats.textures)) {
        dom.statTex.textContent = String(stats.textures);
      }
    },

    onOptionChange(key, value) {
      let uiKey = key;
      if (key === 'backdrop') uiKey = 'background';
      if (key === 'customBgColor') uiKey = 'backgroundColor';
      if (!(uiKey in state.options)) return;
      let uiVal = value;
      if (uiKey === 'skinLift' && typeof value === 'number' && state.skinLiftNormalized) {
        uiVal = Math.round(value * 100);
      } else if (uiKey === 'windStrength' && typeof value === 'number' && state.windNormalized) {
        uiVal = Math.round(value * 100);
      } else if (uiKey === 'background' && typeof value === 'string') {
        uiVal = normalizeBgFromRenderer(value);
      }
      setOption(uiKey, uiVal, { skipRenderer: true });
    },

    onCameraChange(info) {
      if (!info || typeof info !== 'object') return;
      if (Number.isFinite(info.fov)) {
        setOption('fov', Math.round(info.fov), { skipRenderer: true });
      }
      if (Number.isFinite(info.lightAngle)) {
        setOption('lightAngle', Math.round(info.lightAngle), { skipRenderer: true });
      }
      if (typeof info.orthographic === 'boolean') {
        setOption('orthographic', info.orthographic, { skipRenderer: true });
      }
    },

    onMapWalkChange(walkState) {
      updateMapWalkHudUI(walkState);
    },

    onVfxProgress(status) {
      updateVfxLoadingUI(status);
    },

    onVfxPending(status) {
      updateVfxLoadingUI(status);
      const now = performance.now();
      if (now - lastVfxPendingToastMs > 2200) {
        lastVfxPendingToastMs = now;
        const pct = status?.total > 0 ? ` (${status.loaded}/${status.total})` : '';
        showToast(state.lang === 'zh' ? `技能特效资源下载中${pct}，已启用基础特效` : `Downloading VFX${pct}...`);
      }
    },

    onSkillClipMissing(skillId, clipId) {
      const retryKey = `${state.activeModelId}:${clipId || skillId}`;
      if (retryingSkillClips.has(retryKey)) {
        showToast(state.lang === 'zh' ? `该干员暂无此技能动作 (${clipId || skillId})` : `Skill clip unavailable (${clipId || skillId})`);
        return;
      }
      retryingSkillClips.add(retryKey);
      const pending = activeSkillPackPromise || loadMapWalkSkillPack(studio, state.activeModelId);
      showToast(state.lang === 'zh' ? `战斗动作加载中 (${clipId || skillId})...` : `Loading combat clip (${clipId || skillId})...`);
      pending.then(() => {
        if (!state.mapWalkMode) return;
        if (clipId && studio?.mapWalk?.skillClips?.[clipId]) {
          retryingSkillClips.delete(retryKey);
          studio.triggerSkill?.(skillId, { autoAim: true });
        }
      }).catch(() => {});
    },

    onError(err) {
      const msg = err instanceof Error ? err.message : String(err);
      showLoadingError(msg);
    },
  };
}

async function bootstrap() {
  const initialUrlId = new URLSearchParams(window.location.search).get('id');
  if (initialUrlId) {
    state.activeModelId = initialUrlId;
    state.inspectedItemId = initialUrlId;
  }

  wireEvents();
  syncAllOptionControls();
  applyTranslations();
  updatePlaybackUI();

  setLoading(8, t('loadingModels'));

  let initialModel = null;
  try {
    const [res, catRes] = await Promise.all([fetch('/api/models'), fetch('/api/catalog')]);
    if (catRes.ok) {
      const cdata = await catRes.json();
      state.catalogCategories = Array.isArray(cdata?.categories) ? cdata.categories : [];
      state.catalogCounts = cdata?.counts || {};
      state.catalogTotal = Number(cdata?.totalCount || 0);
      state.catalogItems = Array.isArray(cdata?.items) ? cdata.items : [];
    }
    if (res.ok) {
      const mdata = await res.json();
      state.models = Array.isArray(mdata?.models) ? mdata.models : [];
      if (dom.modelCountBadge) dom.modelCountBadge.textContent = String(state.catalogTotal || state.models.length);
      const urlId = new URLSearchParams(window.location.search).get('id');
      initialModel = state.models.find((m) => m.id === urlId)
        || state.models.find((m) => m.id === mdata?.defaultId)
        || state.models[0]
        || null;
      if (initialModel) {
        state.activeModelId = initialModel.id;
        state.inspectedItemId = initialModel.id;
      }
      renderCatalogCategoryPills();
      renderModelList();
      updateBrandForActiveModel();
      inspectCatalogItem(state.inspectedItemId, false);
    }
  } catch (err) {
    console.warn('[EndfieldStudio] Failed to load /api/models or /api/catalog:', err);
  }

  const startLabel = initialModel
    ? (state.lang === 'zh' ? initialModel.nameZh : initialModel.nameEn)
    : getActiveModelDisplay().name;
  setLoading(12, initialModel ? t('switchingModel', startLabel) : t('loadingModel'));

  try {
    const readyInitial = initialModel ? await ensureModelPrepared(initialModel) : null;
    const callbacks = createRendererCallbacks();
    if (readyInitial) callbacks.modelConfig = readyInitial;
    studio = new JsspsiStudioRenderer(dom.canvasHost, dom.gizmoCanvas, callbacks);
    window.__studio = studio;
    await studio.init();

    detectRendererConventions();
    initMorphNamesFromStudio();
    renderCameraPresets();
    renderExpressionPresets();
    refreshAboutModalStats();
    updateBrandForActiveModel();

    setLoading(86, t('loadingMotionsStage'));
    await Promise.all([
      fetchAndInitMotions(),
      fetchAndInitExpressions(),
    ]);

    preloadCombatProfile(state.activeModelId).catch(() => {});

    setLoading(100, getActiveModelDisplay().name);
    setTimeout(hideLoading, 180);
  } catch (err) {
    console.error('[EndfieldStudio] Initialization failed:', err);
    showLoadingError(err instanceof Error ? err.message : String(err));
  }
}

bootstrap();
