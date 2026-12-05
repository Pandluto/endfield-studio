import * as THREE from 'three';

/* ==========================================================================
   Warfarin Studio / Arknights: Endfield Pipeline Port for Jsspsi Studio
   Implements exact reverse-engineered HGRP/CharacterNPR, FaceSDF, Cornea
   Parallax + Matcap, Hair Anisotropy, Stylized GGX, Softbox Reflection,
   9-Tap B-Spline PCF ShadowRig, Multiply DecalShadows, Lit Outlines,
   Black-Ink Premultiplied VFX, Endfield Filmic Tone Mapper (1.08), and FXAA.
   ========================================================================== */

export function srgbToLinearChannel(n) {
  if (n <= 0.04045) return n / 12.92;
  if (n < 1.0) return Math.pow((n + 0.055) / 1.055, 2.4);
  return Math.pow(n, 2.2);
}

export function srgbColor3(arr, fallback = [1, 1, 1]) {
  const src = Array.isArray(arr) && arr.length >= 3 ? arr : fallback;
  return new THREE.Color(
    srgbToLinearChannel(src[0]),
    srgbToLinearChannel(src[1]),
    srgbToLinearChannel(src[2]),
  );
}

export function srgbColorVec4(arr, fallback = [1, 1, 1, 1]) {
  const src = Array.isArray(arr) && arr.length >= 4 ? arr : fallback;
  return new THREE.Vector4(
    srgbToLinearChannel(src[0]),
    srgbToLinearChannel(src[1]),
    srgbToLinearChannel(src[2]),
    src[3],
  );
}

function rawVec4(arr, fallback = [0, 0, 0, 0]) {
  const src = Array.isArray(arr) && arr.length >= 4 ? arr : fallback;
  return new THREE.Vector4(src[0], src[1], src[2], src[3]);
}

function getTexInfo(extras, slot) {
  return extras?.texs?.[slot] || null;
}

function resolveTex(extras, slot, texCache, fallback) {
  const info = getTexInfo(extras, slot);
  if (info?.tex && texCache.has(info.tex)) return texCache.get(info.tex);
  return fallback;
}

function texST(extras, slot, fallback = [1, 1, 0, 0]) {
  const info = getTexInfo(extras, slot);
  if (!info) return new THREE.Vector4(...fallback);
  const sc = info.scale || [1, 1];
  const of = info.offset || [0, 0];
  return new THREE.Vector4(sc[0] ?? 1, sc[1] ?? 1, of[0] ?? 0, of[1] ?? 0);
}

/**
 * Compute position-welded smoothed vertex normals for crack-free inverted-hull outlines.
 */
export function computeWeldedOutlineNormals(geometry) {
  if (!geometry || geometry.attributes?.outlineNormal) return;
  const pos = geometry.attributes?.position;
  const nrm = geometry.attributes?.normal;
  if (!pos || !nrm) return;

  const accum = new Map();
  const qScale = 1e4;
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * qScale)},${Math.round(pos.getY(i) * qScale)},${Math.round(pos.getZ(i) * qScale)}`;
    let acc = accum.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      accum.set(key, acc);
    }
    acc[0] += nrm.getX(i);
    acc[1] += nrm.getY(i);
    acc[2] += nrm.getZ(i);
  }

  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * qScale)},${Math.round(pos.getY(i) * qScale)},${Math.round(pos.getZ(i) * qScale)}`;
    const acc = accum.get(key);
    const len = acc ? Math.hypot(acc[0], acc[1], acc[2]) : 0;
    const o = i * 3;
    if (len > 1e-6) {
      out[o] = acc[0] / len;
      out[o + 1] = acc[1] / len;
      out[o + 2] = acc[2] / len;
    } else {
      out[o] = nrm.getX(i);
      out[o + 1] = nrm.getY(i);
      out[o + 2] = nrm.getZ(i);
    }
  }
  geometry.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
}

/* ==========================================================================
   Endfield Filmic Tone Mapper (Exact Warfarin A[33] + 1.08 + A[34])
   Applied before <colorspace_fragment> on character, outlines, VFX & decals.
   ========================================================================== */
export const ENDFIELD_TONEMAP_GLSL = /* glsl */ `
#ifndef SKIP_ENDFIELD_TONEMAP
{
  const vec3 Qbfc = vec3(0.272229, 0.674082, 0.053689);
  vec3 Qudd = gl_FragColor.rgb;
  vec3 Qc1c = max(vec3(
    dot(vec3(0.613192, 0.339512, 0.047366), Qudd),
    dot(vec3(0.070206, 0.916336, 0.013450), Qudd),
    dot(vec3(0.020619, 0.109568, 0.869606), Qudd)
  ), 0.0);
  float Qkle = clamp(dot(Qbfc, Qc1c) / 0.3, 0.0, 1.0);
  Qc1c *= 1.0 - 0.105 * (1.0 - Qkle * Qkle * (3.0 - 2.0 * Qkle));
  float Q8uz = dot(Qbfc, Qc1c);
  Qc1c = max(Q8uz + 1.08 * (Qc1c - Q8uz), 0.0);
  vec3 Q4yz = min(
    Qc1c * (2.785085 * Qc1c + 0.107772) / max(Qc1c * (2.936045 * Qc1c + 0.887122) + 0.806889, 1e-4),
    1.0
  );
  float Q62x = dot(Qbfc, Q4yz);
  Q4yz = Q62x + 0.93 * (Q4yz - Q62x);
  vec3 Qmmc = vec3(
    dot(vec3(1.705052, -0.621791, -0.083259), Q4yz),
    dot(vec3(-0.130257, 1.140803, -0.010548), Q4yz),
    dot(vec3(-0.024003, -0.128969, 1.152972), Q4yz)
  );
  float Qslr = clamp((dot(Qbfc, Qc1c) - 0.5) / 1.5, 0.0, 1.0);
  vec3 Q4t3 = clamp(Qmmc / max(max(Qmmc.r, max(Qmmc.g, Qmmc.b)), 1e-5), 0.0, 1.0);
  gl_FragColor.rgb = clamp(Qmmc + Qslr * (Q4t3 - Qmmc), 0.0, 1.0);
}
#endif
`;

/* ==========================================================================
   Warfarin 9-Tap B-Spline Hermite PCF Shadow Sampling (A[15])
   ========================================================================== */
export const WARFARIN_SHADOW_GLSL = /* glsl */ `
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform vec3 uShadowLightDir;
uniform vec2 uShadowBiasTexel;
uniform vec4 uShadowTexelSize;
uniform float uShadowsEnabled;

void wafBsplineWeights(float offset, out vec3 a, out vec3 b) {
  float x2 = (offset + 0.5) * (offset + 0.5) * 0.5;
  float neg = min(offset, 0.0);
  float pos = max(offset, 0.0);
  float om = 1.0 - offset;
  float op = 1.0 + offset;
  a = 0.16 * vec3(x2 - offset, om, om - neg * neg + 1.0);
  b = 0.16 * vec3(op - pos * pos + 1.0, op, x2);
}

float sampleWarfarinShadow(vec3 P, vec3 N) {
  if (uShadowsEnabled < 0.5) return 1.0;
  vec3 L = uShadowLightDir;
  float slope = 1.0 - clamp(-dot(N, L), 0.0, 0.9);
  vec3 biased = P + L * (uShadowBiasTexel.x * slope) + N * (uShadowBiasTexel.y * slope);
  vec3 c = (uShadowMatrix * vec4(biased, 1.0)).xyz;
  if (c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  float z = max(c.z, 0.0);
  vec2 t = c.xy * uShadowTexelSize.zw;
  vec2 center = floor(t + 0.5);
  vec2 frac = t - center;
  vec3 ax, bx, ay, by;
  wafBsplineWeights(frac.x, ax, bx);
  wafBsplineWeights(frac.y, ay, by);
  vec3 wx = vec3(ax.x + ax.y, ax.z + bx.x, bx.y + bx.z);
  vec3 wy = vec3(ay.x + ay.y, ay.z + by.x, by.y + by.z);
  vec3 ox = (vec3(ax.y, bx.x, bx.z) / wx + vec3(-2.5, -0.5, 1.5)) * uShadowTexelSize.x;
  vec3 oy = (vec3(ay.y, by.x, by.z) / wy + vec3(-2.5, -0.5, 1.5)) * uShadowTexelSize.y;
  vec2 base = center * uShadowTexelSize.xy;
  float s = 0.0;
  s += wx.x * wy.x * texture(uShadowMap, vec3(base + vec2(ox.x, oy.x), z));
  s += wx.y * wy.x * texture(uShadowMap, vec3(base + vec2(ox.y, oy.x), z));
  s += wx.z * wy.x * texture(uShadowMap, vec3(base + vec2(ox.z, oy.x), z));
  s += wx.x * wy.y * texture(uShadowMap, vec3(base + vec2(ox.x, oy.y), z));
  s += wx.y * wy.y * texture(uShadowMap, vec3(base + vec2(ox.y, oy.y), z));
  s += wx.z * wy.y * texture(uShadowMap, vec3(base + vec2(ox.z, oy.y), z));
  s += wx.x * wy.z * texture(uShadowMap, vec3(base + vec2(ox.x, oy.z), z));
  s += wx.y * wy.z * texture(uShadowMap, vec3(base + vec2(ox.y, oy.z), z));
  s += wx.z * wy.z * texture(uShadowMap, vec3(base + vec2(ox.z, oy.z), z));
  return s;
}
`;

/* ==========================================================================
   Warfarin ShadowRig (1024x1024 DepthTexture + Texel-Snapped Ortho Fit)
   ========================================================================== */
const _SHADOW_LAYER = 30;
const _BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0, 0, 0.5,
  0, 0.5, 0, 0.5,
  0, 0, 0.5, 0.5,
  0, 0, 0, 1,
);

export class WarfarinShadowRig {
  constructor(renderer, size = 1024) {
    this.renderer = renderer;
    this.size = size;
    const depthTex = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depthTex.compareFunction = THREE.LessEqualCompare;
    depthTex.minFilter = THREE.LinearFilter;
    depthTex.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture: depthTex,
      generateMipmaps: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 20);
    this.camera.layers.set(_SHADOW_LAYER);
    this.casters = [];
    this.root = null;
    this.heldCenter = new THREE.Vector3();
    this.heldSize = new THREE.Vector3();
    this.heldValid = false;

    this.uniforms = {
      uShadowMap: { value: depthTex },
      uShadowMatrix: { value: new THREE.Matrix4() },
      uShadowLightDir: { value: new THREE.Vector3(0, 1, 0) },
      uShadowBiasTexel: { value: new THREE.Vector2(0.002, 0.004) },
      uShadowTexelSize: { value: new THREE.Vector4(1 / size, 1 / size, size, size) },
    };

    this._tmpBox = new THREE.Box3();
    this._tmpMeshBox = new THREE.Box3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpSize = new THREE.Vector3();
    this._tmpCorner = new THREE.Vector3();
    this._tmpSnap = new THREE.Vector3();
    this._upY = new THREE.Vector3(0, 1, 0);
    this._upZ = new THREE.Vector3(0, 0, 1);
  }

  setCasters(root, meshes) {
    this.clear();
    this.root = root;
    this.heldValid = false;
    for (const mesh of meshes) {
      mesh.layers.enable(_SHADOW_LAYER);
      const srcMat = mesh.material;
      const depthMat = new THREE.MeshDepthMaterial({
        side: srcMat?.side ?? THREE.FrontSide,
        alphaMap: srcMat?.uniforms?.uBaseMap?.value ?? null,
        alphaTest: srcMat?.uniforms?.uAlphaCutoff?.value ?? 0,
      });
      this.casters.push({ mesh, depthMat });
    }
  }

  clear() {
    for (const item of this.casters) {
      item.mesh.layers.disable(_SHADOW_LAYER);
      item.depthMat.dispose();
    }
    this.casters = [];
    this.root = null;
    this.heldValid = false;
  }

  render(lightDir) {
    if (!this.root || this.casters.length === 0) return;
    this.root.updateMatrixWorld(true);
    this._tmpBox.makeEmpty();
    for (const item of this.casters) {
      const m = item.mesh;
      if (!m.visible) continue;
      if (m.isSkinnedMesh && m.skeleton) {
        m.skeleton.update();
      }
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      this._tmpMeshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
      this._tmpBox.union(this._tmpMeshBox);
    }
    if (this._tmpBox.isEmpty()) return;

    this._tmpBox.getCenter(this._tmpCenter);
    this._tmpBox.getSize(this._tmpSize);
    if (!this.heldValid) {
      this.heldCenter.copy(this._tmpCenter);
      this.heldSize.copy(this._tmpSize);
      this.heldValid = true;
    } else {
      if (this._tmpCenter.distanceTo(this.heldCenter) > 0.02) {
        this.heldCenter.copy(this._tmpCenter);
      }
      if (Math.max(
        this._tmpSize.x - this.heldSize.x,
        this._tmpSize.y - this.heldSize.y,
        this._tmpSize.z - this.heldSize.z,
      ) > 0.02) {
        this.heldSize.max(this._tmpSize);
      }
    }

    const radius = Math.max(this.heldSize.length() * 0.5, 0.35);
    const L = this.uniforms.uShadowLightDir.value.copy(lightDir).normalize();
    const cam = this.camera;
    cam.up.copy(Math.abs(L.y) > 0.99 ? this._upZ : this._upY);
    cam.position.copy(this.heldCenter).addScaledVector(L, radius + 0.1);
    cam.lookAt(this.heldCenter);
    cam.updateMatrixWorld();

    let hx = 0;
    let hy = 0;
    for (let o = 0; o < 8; o++) {
      this._tmpCorner.set(o & 1 ? 0.5 : -0.5, o & 2 ? 0.5 : -0.5, o & 4 ? 0.5 : -0.5)
        .multiply(this.heldSize)
        .add(this.heldCenter)
        .applyMatrix4(cam.matrixWorldInverse);
      hx = Math.max(hx, Math.abs(this._tmpCorner.x));
      hy = Math.max(hy, Math.abs(this._tmpCorner.y));
    }
    hx += 0.1;
    hy += 0.1;

    const tx = (2 * hx) / this.size;
    const ty = (2 * hy) / this.size;
    this._tmpCorner.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse);
    const sx = this._tmpCorner.x - Math.round(this._tmpCorner.x / tx) * tx;
    const sy = this._tmpCorner.y - Math.round(this._tmpCorner.y / ty) * ty;
    cam.position.add(this._tmpSnap.set(sx, sy, 0).applyQuaternion(cam.quaternion));
    cam.updateMatrixWorld();

    cam.left = -hx;
    cam.right = hx;
    cam.top = hy;
    cam.bottom = -hy;
    cam.near = 0;
    cam.far = 2 * radius + 4.1;
    cam.updateProjectionMatrix();

    this.uniforms.uShadowMatrix.value
      .copy(_BIAS_MATRIX)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);
    const u = 1.5 * tx;
    this.uniforms.uShadowBiasTexel.value.set(2 * u, 4 * u);

    const r = this.renderer;
    const prevRT = r.getRenderTarget();
    const prevAutoClear = r.autoClear;
    const swapped = [];
    for (const item of this.casters) {
      swapped.push([item.mesh, item.mesh.material]);
      item.mesh.material = item.depthMat;
    }
    r.setRenderTarget(this.target);
    r.state.buffers.depth.setMask(true);
    r.clear(false, true, false);
    r.autoClear = false;
    r.render(this.root, cam);
    r.autoClear = prevAutoClear;
    r.setRenderTarget(prevRT);
    for (const [m, orig] of swapped) {
      m.material = orig;
    }
  }

  dispose() {
    this.clear();
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }
}

const _SCENE_DEPTH_LAYER = 29;
const _TMP_CLEAR_COLOR = new THREE.Color();

export class WarfarinSceneDepthRig {
  constructor(renderer) {
    this.renderer = renderer;
    this.width = 0;
    this.height = 0;
    this.depthTex = null;
    this.target = null;
    this.uniforms = {
      uSceneDepthTex: { value: null },
      uUseSceneDepth: { value: 0.0 },
    };
  }

  _ensureTarget(w, h) {
    if (this.target && w === this.width && h === this.height) return;
    if (this.depthTex) this.depthTex.dispose();
    if (this.target) this.target.dispose();
    this.width = w;
    this.height = h;
    // Recreate DepthTexture with the exact render target dimensions (WebGLRenderTarget.setSize does not resize depthTexture)
    this.depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.depthTex.minFilter = THREE.NearestFilter;
    this.depthTex.magFilter = THREE.NearestFilter;
    this.depthTex.generateMipmaps = false;
    this.target = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture: this.depthTex,
      generateMipmaps: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.uniforms.uSceneDepthTex.value = this.depthTex;
  }

  render(scene, camera, width, height) {
    if (!scene || !camera) return;
    const w = Math.max(Math.round(width), 1);
    const h = Math.max(Math.round(height), 1);
    this._ensureTarget(w, h);

    const r = this.renderer;
    const prevMask = camera.layers.mask;
    const prevRT = r.getRenderTarget();
    const prevAutoClear = r.autoClear;
    const prevClearAlpha = r.getClearAlpha();
    r.getClearColor(_TMP_CLEAR_COLOR);

    // Disable depth sampling while capturing opaque character depth so no read-write hazard occurs
    this.uniforms.uUseSceneDepth.value = 0.0;
    camera.layers.set(_SCENE_DEPTH_LAYER);
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, true);
    r.render(scene, camera);

    camera.layers.mask = prevMask;
    r.setRenderTarget(prevRT);
    r.autoClear = prevAutoClear;
    r.setClearColor(_TMP_CLEAR_COLOR, prevClearAlpha);
    this.uniforms.uUseSceneDepth.value = 1.0;
  }

  dispose() {
    this.depthTex?.dispose();
    this.target?.dispose();
    this.depthTex = null;
    this.target = null;
  }
}

/* ==========================================================================
   Warfarin Uf Floor Contact Shadow Mesh (A[19] + A[20])
   ========================================================================== */
export function createWarfarinFloorShadowMesh(sharedUniforms) {
  const radius = 0.3;
  const fade = 2.5;
  const span = radius + fade;
  const geo = new THREE.PlaneGeometry(2 * span, 2 * span).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    name: 'WarfarinFloorShadow',
    uniforms: {
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uShadowLightDir: sharedUniforms.uShadowLightDir,
      uShadowBiasTexel: sharedUniforms.uShadowBiasTexel,
      uShadowTexelSize: sharedUniforms.uShadowTexelSize,
      uShadowsEnabled: sharedUniforms.uShadowsEnabled,
      uCentre: { value: new THREE.Vector3(0, 0.032, 0) },
      uRadiusFade: { value: new THREE.Vector2(radius, fade) },
      uFloorShadowColor: { value: new THREE.Vector4(0.4452, 0.4452, 0.4452, 1.0) },
      uWriteAlpha: { value: 0.0 },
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
      ${WARFARIN_SHADOW_GLSL}
      uniform vec3 uCentre;
      uniform vec2 uRadiusFade;
      uniform vec4 uFloorShadowColor;
      uniform float uWriteAlpha;
      varying vec3 vWorldPos;

      void main() {
        float t = clamp((uRadiusFade.x + uRadiusFade.y - distance(vWorldPos, uCentre)) / uRadiusFade.y, 0.0, 1.0);
        float w = t * t * (3.0 - 2.0 * t);
        if (w <= 0.0) discard;
        float s = sampleWarfarinShadow(vWorldPos, vec3(0.0, 1.0, 0.0));
        float v = clamp(0.95 - s, 0.0, 1.0) * uFloorShadowColor.a * w;
        gl_FragColor = vec4(mix(vec3(1.0), uFloorShadowColor.rgb, v), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.a = mix(1.0, 1.0 - gl_FragColor.r, uWriteAlpha);
      }
    `,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    depthTest: true,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'WarfarinFloorShadow';
  mesh.renderOrder = -6;
  mesh.frustumCulled = false;
  mesh.userData.setWritesAlpha = (enabled) => {
    mat.uniforms.uWriteAlpha.value = enabled ? 1.0 : 0.0;
  };
  return mesh;
}

/* ==========================================================================
   Warfarin FXAA Pass (A[1])
   ========================================================================== */
export function createWarfarinFxaaMaterial() {
  return new THREE.ShaderMaterial({
    name: 'WarfarinFXAA',
    uniforms: {
      tDiffuse: { value: null },
      uInvResolution: { value: new THREE.Vector2(1 / 1600, 1 / 900) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uInvResolution;
      varying vec2 vUv;
      float lumaAt(vec2 p) {
        return dot(textureLod(tDiffuse, p, 0.0).rgb, vec3(0.3, 0.59, 0.11));
      }
      float lumaOff(vec2 p, float x, float y) {
        return lumaAt(p + uInvResolution * vec2(x, y));
      }
      float stepLen(int i) {
        return i == 0 ? 1.0 : (i == 1 ? 1.5 : (i < 5 ? 2.0 : 4.0));
      }
      vec2 searchEdge(vec2 startUv, vec2 dir, float signStep, float midLuma, float thresh, bool horiz, vec2 origUv) {
        vec2 uv = startUv + signStep * dir * stepLen(0);
        float delta = lumaAt(uv) - midLuma;
        bool done = abs(delta) >= thresh;
        for (int i = 1; i < 6 && !done; i++) {
          uv += signStep * dir * stepLen(i);
          delta = lumaAt(uv) - midLuma;
          done = abs(delta) >= thresh;
        }
        if (!done) uv += signStep * dir * 8.0;
        float dist = signStep * (horiz ? uv.x - origUv.x : uv.y - origUv.y);
        return vec2(dist, delta);
      }
      void main() {
        vec2 uv = vUv;
        float m = lumaAt(uv);
        float n = lumaOff(uv, 0.0, 1.0);
        float e = lumaOff(uv, 1.0, 0.0);
        float s = lumaOff(uv, 0.0, -1.0);
        float w = lumaOff(uv, -1.0, 0.0);
        float ne = lumaOff(uv, 1.0, 1.0);
        float nw = lumaOff(uv, -1.0, 1.0);
        float se = lumaOff(uv, 1.0, -1.0);
        float sw = lumaOff(uv, -1.0, -1.0);
        float maxL = max(max(max(max(n, e), s), w), m);
        float minL = min(min(min(min(n, e), s), w), m);
        float contrast = maxL - minL;
        if (contrast < max(0.0312, 0.063 * maxL)) {
          gl_FragColor = texture2D(tDiffuse, uv);
          return;
        }
        float avg = (2.0 * (n + e + s + w) + ne + nw + se + sw) / 12.0;
        float blendF = smoothstep(0.0, 1.0, clamp(abs(avg - m) / contrast, 0.0, 1.0));
        float pixelBlend = blendF * blendF;
        float vEdge = abs(n + s - 2.0 * m) * 2.0 + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w);
        float hEdge = abs(e + w - 2.0 * m) * 2.0 + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
        bool horiz = vEdge >= hEdge;
        float pL = horiz ? n : e;
        float nL = horiz ? s : w;
        float pG = abs(pL - m);
        float nG = abs(nL - m);
        float stepPx = horiz ? uInvResolution.y : uInvResolution.x;
        float oppL = pL;
        float grad = pG;
        if (pG < nG) {
          stepPx = -stepPx;
          oppL = nL;
          grad = nG;
        }
        vec2 edgeUv = uv;
        vec2 edgeDir = horiz ? vec2(uInvResolution.x, 0.0) : vec2(0.0, uInvResolution.y);
        if (horiz) edgeUv.y += stepPx * 0.5;
        else edgeUv.x += stepPx * 0.5;
        float midLuma = (m + oppL) * 0.5;
        float thresh = grad * 0.25;
        vec2 pos = searchEdge(edgeUv, edgeDir, 1.0, midLuma, thresh, horiz, uv);
        vec2 neg = searchEdge(edgeUv, edgeDir, -1.0, midLuma, thresh, horiz, uv);
        bool posCloser = pos.x <= neg.x;
        float minD = posCloser ? pos.x : neg.x;
        bool endPos = (posCloser ? pos.y : neg.y) >= 0.0;
        float edgeBlend = endPos == (m - midLuma >= 0.0) ? 0.0 : 0.5 - minD / (pos.x + neg.x);
        float finalBlend = max(pixelBlend, edgeBlend);
        if (horiz) uv.y += stepPx * finalBlend;
        else uv.x += stepPx * finalBlend;
        gl_FragColor = texture2D(tDiffuse, uv);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

/* ==========================================================================
   Compute Face Local Basis (matches Warfarin Xs.faceFrame / Bif001 Head)
   ========================================================================== */
export function computeFaceLocalBasis(faceMesh, headBone) {
  if (!faceMesh || !faceMesh.isSkinnedMesh || !headBone) return null;
  const geo = faceMesh.geometry;
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const sw = geo.getAttribute('skinWeight');
  const si = geo.getAttribute('skinIndex');
  if (!pos || !norm || !uv || !sw || !si) return null;

  const forwardAcc = new THREE.Vector3();
  const leftPosAcc = new THREE.Vector3();
  const rightPosAcc = new THREE.Vector3();
  let leftCount = 0;
  let rightCount = 0;
  const weightSum = new Map();
  const tmpV = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    for (let k = 0; k < 4; k++) {
      const idx = si.getComponent(i, k);
      weightSum.set(idx, (weightSum.get(idx) ?? 0) + sw.getComponent(i, k));
    }
    if (u < 0.2 || u > 0.8 || v < 0.25 || v > 0.7) continue;
    tmpV.fromBufferAttribute(pos, i);
    if (u < 0.4) {
      leftPosAcc.add(tmpV);
      leftCount++;
    } else if (u > 0.6) {
      rightPosAcc.add(tmpV);
      rightCount++;
    } else {
      forwardAcc.add(tmpV.fromBufferAttribute(norm, i));
    }
  }

  if (leftCount === 0 || rightCount === 0 || forwardAcc.lengthSq() < 1e-6 || weightSum.size === 0) {
    return {
      localForward: new THREE.Vector3(0, 0, 1),
      localRight: new THREE.Vector3(1, 0, 0),
    };
  }

  // Dominant bone for the face mesh (exact Warfarin faceFrame convention)
  const [domIdx] = [...weightSum.entries()].sort((a, b) => b[1] - a[1])[0];
  const domBone = faceMesh.skeleton.bones[domIdx] || headBone;
  domBone.updateWorldMatrix(true, false);
  headBone.updateWorldMatrix(true, false);

  const meshToWorld = domBone.matrixWorld
    .clone()
    .multiply(faceMesh.skeleton.boneInverses[domIdx])
    .multiply(faceMesh.bindMatrix);
  const worldToHead = new THREE.Matrix4().copy(headBone.matrixWorld).invert();

  const localForward = forwardAcc
    .transformDirection(meshToWorld)
    .transformDirection(worldToHead)
    .normalize();
  const localRight = rightPosAcc
    .divideScalar(rightCount)
    .sub(leftPosAcc.divideScalar(leftCount))
    .transformDirection(meshToWorld)
    .transformDirection(worldToHead);
  localRight.addScaledVector(localForward, -localRight.dot(localForward));
  if (localRight.lengthSq() > 1e-6) localRight.normalize();
  else localRight.set(1, 0, 0);

  return {
    localForward,
    localRight,
  };
}

/* ==========================================================================
   Main Character NPR Material Builder (Warfarin A[37] + A[42..55])
   ========================================================================== */
export function buildWarfarinCharacterMaterial(origMat, texCache, sharedUniforms, dummyTex, geometry = null) {
  const mname = (origMat.name || '').toLowerCase();
  const extras = origMat.userData || {};
  const kw = new Set(extras.keywords || []);
  const floats = extras.floats || {};
  const colors = extras.colors || {};

  const isSkin = mname.includes('body') || mname.includes('face') || mname.includes('brow');
  const isBrow = mname.includes('brow');
  const isPreZ52 = Math.round(floats._PreZStencilRefOption ?? 0) === 52;
  const isFace = mname.includes('face') && (kw.has('_SDFLIGHTMAP') || Boolean(getTexInfo(extras, '_SDFLightmap')));
  const isHair = mname.includes('hair');
  const isEye = mname.includes('iris');
  const isCloth = !isSkin && !isHair && !isEye;
  const isTranslucentCloth = (floats._SurfaceType ?? 0) > 0.5 && isCloth;
  const isHairT = mname.includes('hairt');

  // Ensure tangents if geometry exists (caller also runs computeTangents)
  const baseTex = resolveTex(extras, '_BaseMap', texCache, origMat.map || dummyTex);
  const diffRamp = resolveTex(extras, '_DiffRampMap', texCache, dummyTex);
  const specRamp = resolveTex(extras, '_SpecRampMap', texCache, dummyTex);
  const pbrMap = resolveTex(extras, '_MetallicGlossMap', texCache, dummyTex);
  const bumpMap = resolveTex(extras, '_BumpMap', texCache, null);
  const splitNormalMap = resolveTex(extras, '_SplitNormalMap', texCache, null);
  const sdfTex = resolveTex(extras, '_SDFLightmap', texCache, dummyTex);
  const sdfMaskTex = resolveTex(extras, '_SDFMask', texCache, dummyTex);
  const hlTex = resolveTex(extras, '_HighlightMap', texCache, null);
  const lutTex = resolveTex(extras, '_ShadowLutTex', texCache, null);
  const lineTex = resolveTex(extras, '_LineMap', texCache, null);
  const outlineMaskTex = resolveTex(extras, '_OutlineMask', texCache, null);
  const emissionTex = resolveTex(extras, '_EmissionMap', texCache, null);
  const parallaxTex = resolveTex(extras, '_ParallaxTex', texCache, null);
  const matcapTex = resolveTex(extras, '_MatcapTex', texCache, null);
  const vfxSpecialTex = resolveTex(extras, '_VFXSpecialBlendTex', texCache, null);

  const hasDiffRamp = diffRamp !== dummyTex && (kw.has('_DIFF_RAMP_ON') || Boolean(getTexInfo(extras, '_DiffRampMap')));
  const hasSpecRamp = specRamp !== dummyTex && (kw.has('_SPEC_RAMP_ON') || Boolean(getTexInfo(extras, '_SpecRampMap')));
  const hasPbrMap = pbrMap !== dummyTex && (kw.has('_METALLICSPECGLOSSMAP') || Boolean(getTexInfo(extras, '_MetallicGlossMap')));
  const hasBump = Boolean(bumpMap) && !isHair;
  const hasSplitNormal = Boolean(splitNormalMap) && isHair;
  const hasLut = Boolean(lutTex) && (kw.has('_SHADOW_LUT_TEX') || isSkin) && Boolean(lutTex.image);
  const lutN = hasLut ? lutTex.image.height : 0;
  const hasHairLine = Boolean(lineTex) && isHair && (kw.has('_SPECULAR_LINE') || Boolean(getTexInfo(extras, '_LineMap')));
  const hasEmission = Boolean(emissionTex) && kw.has('_EMISSION') && (floats._EmissionBrightness ?? 0) > 0;
  const hasParallax = Boolean(parallaxTex) && isCloth && kw.has('_PARALLAX_MAP');
  const hasMatcap = Boolean(matcapTex) && isEye && (kw.has('_MATCAP_ON') || Boolean(getTexInfo(extras, '_MatcapTex')));
  const hasHighlightMap = Boolean(hlTex) && isFace && kw.has('_HIGHLIGHT_MAP');
  const hasHairAniso = isHair;
  const hasClothSpec = isCloth;
  const hasQped = isCloth && (floats._TransparentDepthWrite ?? 0) > 0.5;
  const hasUv1 = Boolean(geometry && typeof geometry.getAttribute === 'function' && geometry.getAttribute('uv1'));
  const hasVfxSpecial = isCloth && Boolean(vfxSpecialTex) && hasUv1 && ((floats._EnableCharacterVFX ?? 0) > 0.5 || kw.has('_CHARACTER_VFX_SPECIAL'));
  const hasSilkStockings = isCloth && ((floats._SilkStockings ?? 0) > 0.5 || kw.has('_SILK_STOCKINGS'));
  const hasColorAdj = (floats._EnableVFXColorAdjustment ?? 0) > 0.5;

  const alphaClipOn = kw.has('_ALPHATEST_ON')
    || (floats._EnableAlphaTest ?? 0) > 0.5
    || (floats._AlphaClip ?? 0) > 0.5
    || (origMat.alphaTest > 0);
  const alphaCutoff = alphaClipOn
    ? Math.max(floats._AlphaClipThreshold ?? floats._AlphaCutoff ?? 0.5, origMat.alphaTest || 0)
    : 0.0;
  const usePremul = isTranslucentCloth && (floats._BlendMode ?? 0) === 4;

  // PBR base vector: Qhxe = (metallic_linear, specular, 1, smoothness)
  const metLin = isHair ? 0.0 : srgbToLinearChannel(floats._Metallic ?? 0.0);
  const smoothVal = floats._Smoothness ?? (isCloth ? 0.5 : 0.25);
  const specVal = floats._Specular ?? (isCloth ? 0.5 : 0.45);
  const pbrFallback = new THREE.Vector4(metLin, specVal, 1.0, smoothVal);

  // Double-sided normal scale: _DoubleSideNormalScale -> Qt44 = (v * 2 - 1)
  const doubleSideNormFlip = (floats._DoubleSideNormalScale ?? 1.0) * 2.0 - 1.0;

  // Hair anisotropy params (exact mapping from Warfarin wa())
  const anisoPow = Math.trunc(200 * Math.max(1.0 - (floats._AnisotropyValue2 ?? 0.42), 0.0));
  const anisoSecColor = srgbColor3(colors._AnisotropyColor2, [0.225, 0.328, 0.324]);
  const lineRangePow = Math.trunc(200 * Math.max(1.0 - (floats._LineRange ?? 1.0), 0.0));

  const baseColor = srgbColor3(colors._BaseColor, [1, 1, 1]);
  const skinRimColor = srgbColor3(colors._SDFRimColor, [0.82, 0.65, 0.58]);
  const emColor = srgbColor3(colors._EmissionColor, [1, 1, 1]).multiplyScalar(floats._EmissionBrightness ?? 1.0);
  const parallaxColor = srgbColor3(colors._ParallaxColor, [0.64, 0.73, 0.75]);
  const eyeScatterColor = srgbColor3(colors._EyeScatteringColor, [0.88, 1.0, 1.0]);
  const eyeHighlightColor = srgbColor3(colors._EyeHighLightColor, [2.0, 2.0, 2.0]);
  const matcapColor = srgbColorVec4(colors._MatcapColor, [0.382, 1.034, 2.325, 0.498]);
  const stockingDryColor = srgbColor3(colors._SilkStockingsDryColor, [1, 1, 1]);
  const stockingColor = srgbColorVec4(colors._SilkStockingsColor || colors._PantyhoseColor, [0, 0, 0, 1]);
  const stockingAffect = new THREE.Vector2(floats._SilkStockingsMinAffect ?? 0.0, floats._SilkStockingsMaxAffect ?? 0.9);
  const vfxSpecialTintG = srgbColor3(colors._VFXSpecialColorG, [1, 1, 1]);
  const vfxSpecialTintB = srgbColor3(colors._VFXSpecialColorB, [1, 1, 1]);
  const colorAdjParams = new THREE.Vector3(
    floats._ColorAdjustmentSaturation ?? 1.0,
    floats._ColorAdjustmentContrast ?? 1.0,
    floats._ColorAdjustmentBrightness ?? 1.0
  );
  const colorAdjBlend = srgbColorVec4(colors._ColorAdjustmentColorBlend, [1, 1, 1, 0]);
  const colorAdjRim = srgbColor3(colors._ColorAdjustmentRimColor, [1, 1, 1])
    .multiplyScalar(floats._ColorAdjustmentRimIntensity ?? 4.0);
  const colorAdjRimWidth = floats._ColorAdjustmentRimWidth ?? 0.35;

  const defines = {
    IS_SKIN: isSkin ? 1 : 0,
    IS_FACE: isFace ? 1 : 0,
    IS_HAIR: isHair ? 1 : 0,
    IS_EYE: isEye ? 1 : 0,
    IS_CLOTH: isCloth ? 1 : 0,
    HAS_DIFF_RAMP: hasDiffRamp ? 1 : 0,
    HAS_SPEC_RAMP: hasSpecRamp ? 1 : 0,
    HAS_PBR_MAP: hasPbrMap ? 1 : 0,
    HAS_BUMP: hasBump ? 1 : 0,
    HAS_SPLIT_NORMAL: hasSplitNormal ? 1 : 0,
    HAS_LUT: hasLut ? 1 : 0,
    HAS_HAIR_ANISO: hasHairAniso ? 1 : 0,
    HAS_HAIR_LINE: hasHairLine ? 1 : 0,
    HAS_EMISSION: hasEmission ? 1 : 0,
    HAS_PARALLAX: hasParallax ? 1 : 0,
    HAS_MATCAP: hasMatcap ? 1 : 0,
    HAS_HIGHLIGHT_MAP: hasHighlightMap ? 1 : 0,
    HAS_CLOTH_SPEC: hasClothSpec ? 1 : 0,
    HAS_QPED: hasQped ? 1 : 0,
    HAS_VFX_SPECIAL: hasVfxSpecial ? 1 : 0,
    HAS_SILK_STOCKINGS: hasSilkStockings ? 1 : 0,
    HAS_COLOR_ADJ: hasColorAdj ? 1 : 0,
    HAS_IRIDESCENT: (floats._SpecRampIridescentMode ?? 0) > 0.5 ? 1 : 0,
    HAS_ALPHA_CUT: alphaCutoff > 0 ? 1 : 0,
    IS_TRANSPARENT: (isTranslucentCloth || isHairT) ? 1 : 0,
    USE_PREMUL: usePremul ? 1 : 0,
  };

  const uniforms = {
    uBaseMap: { value: baseTex },
    uBaseColor: { value: baseColor },
    uOpacity: { value: colors._BaseColor?.[3] ?? 1.0 },
    uAlphaCutoff: { value: alphaCutoff },
    uAlphaPremul: { value: floats._AlphaPremultiply ?? 0.0 },
    uDoubleSideNormFlip: { value: doubleSideNormFlip },
    uDiffRampMap: { value: diffRamp },
    uSpecRampMap: { value: specRamp },
    uPbrMap: { value: pbrMap },
    uPbrFallback: { value: pbrFallback },
    uBumpMap: { value: bumpMap || dummyTex },
    uNormalScale: { value: floats._NormalScale ?? floats._BumpScale ?? 1.0 },
    uSplitNormalMap: { value: splitNormalMap || dummyTex },
    uAnisoSplitNormalScale: { value: floats._AnisotropySplitNormalScale ?? 1.0 },
    uSdfMap: { value: sdfTex },
    uSdfMaskMap: { value: sdfMaskTex },
    uHighlightMap: { value: hlTex || dummyTex },
    uHighlightMapVec: { value: rawVec4(colors._HighlightMapVector, [0.03, 0, 0, 0]) },
    uShadowLutTex: { value: lutTex || dummyTex },
    uShadowLutSize: { value: lutN },
    uLineMap: { value: lineTex || dummyTex },
    uLineST: { value: texST(extras, '_LineMap', [8, 1, -0.45, 0]) },
    uLineParams: { value: new THREE.Vector4(floats._UseLineMap ?? 1.0, floats._LineAmount ?? 0.0, floats._LineValue ?? 0.254, floats._LineIntensity ?? 0.3) },
    uLinePow: { value: new THREE.Vector2(lineRangePow, floats._LineSaturation ?? 1.66) },
    uAnisoParams: { value: new THREE.Vector4(floats._AnisotropyValue ?? 0.5, floats._AnisotropyRange2 ?? 0.77, floats._AnisotropyIntensity ?? 1.85, floats._AnisotropyEdgeFade ?? 2.32) },
    uAnisoSecColor: { value: new THREE.Vector4(anisoSecColor.r, anisoSecColor.g, anisoSecColor.b, anisoPow) },
    uAnisoRot: { value: -(floats._AnisotropyRotation ?? 0.0) },
    uShadowColorBrightness: { value: floats._ShadowColorBrightness ?? 0.55 },
    uShadowColorSaturation: { value: floats._ShadowColorSaturation ?? 1.0 },
    uSkinRimColor: { value: skinRimColor },
    uRimRange: { value: floats._RimRange ?? 1.0 },
    uRimRangeMin: { value: floats._RimRangeMin ?? 0.0 },
    uSkinRimOffScale: { value: floats._SkinRimOffScale ?? 0.3 },
    uEmissionMap: { value: emissionTex || dummyTex },
    uEmissionColor: { value: emColor },
    uParallaxTex: { value: parallaxTex || dummyTex },
    uParallaxST: { value: texST(extras, '_ParallaxTex', [1, 1, 0, 0]) },
    uParallaxColor: { value: parallaxColor },
    uParallaxScale: { value: floats._ParallaxScale ?? 0.1 },
    uParallaxSteps: { value: floats._ParallaxMarchNum ?? 1.0 },
    uMatcapTex: { value: matcapTex || dummyTex },
    uMatcapColor: { value: matcapColor },
    uMatcapNormalScale: { value: floats._MatcapNormalScale ?? 1.47 },
    uEyeParallaxScale: { value: floats._ParallaxScale ?? 0.1 },
    uEyeScatterColor: { value: eyeScatterColor },
    uEyeHighlightColor: { value: eyeHighlightColor },
    uSpecularPower: { value: floats._Specular ?? 0.5 },
    uSmoothness: { value: floats._Smoothness ?? 0.35 },
    uStockingDryColor: { value: stockingDryColor },
    uStockingColor: { value: stockingColor },
    uStockingAffect: { value: stockingAffect },
    uVfxSpecialTex: { value: vfxSpecialTex || dummyTex },
    uVfxSpecialTintG: { value: vfxSpecialTintG },
    uVfxSpecialTintB: { value: vfxSpecialTintB },
    uColorAdjParams: { value: colorAdjParams },
    uColorAdjBlend: { value: colorAdjBlend },
    uColorAdjRim: { value: colorAdjRim },
    uColorAdjRimWidth: { value: colorAdjRimWidth },
    // Shared scene & rig uniforms
    uKeyLightDir: sharedUniforms.uKeyLightDir,
    uKeyLightColor: sharedUniforms.uKeyLightColor,
    uSpecLightColor: sharedUniforms.uSpecLightColor,
    uBrightness: sharedUniforms.uBrightness,
    uLightShadowBias: sharedUniforms.uLightShadowBias,
    uShadowBrightMult: sharedUniforms.uShadowBrightMult,
    uReflectionGain: sharedUniforms.uReflectionGain,
    uCoolShadowTint: sharedUniforms.uCoolShadowTint,
    uSkinShadowTint: sharedUniforms.uSkinShadowTint,
    uEnvGainScale: sharedUniforms.uEnvGainScale,
    uHeadForward: sharedUniforms.uHeadForward,
    uHeadRight: sharedUniforms.uHeadRight,
    uHeadPos: sharedUniforms.uHeadPos,
    uHeadBasis: sharedUniforms.uHeadBasis,
    uShading: sharedUniforms.uShading,
    uUseNormalMap: sharedUniforms.uUseNormalMap,
    uHairShine: sharedUniforms.uHairShine,
    uClothIridescence: sharedUniforms.uClothIridescence,
    uVividHighlights: sharedUniforms.uVividHighlights,
    uGlowEnabled: sharedUniforms.uGlowEnabled,
    uRimEnabled: sharedUniforms.uRimEnabled,
    uRimLeftColor: sharedUniforms.uRimLeftColor,
    uSkinLift: sharedUniforms.uSkinLift,
    uShadowMap: sharedUniforms.uShadowMap,
    uShadowMatrix: sharedUniforms.uShadowMatrix,
    uShadowLightDir: sharedUniforms.uShadowLightDir,
    uShadowBiasTexel: sharedUniforms.uShadowBiasTexel,
    uShadowTexelSize: sharedUniforms.uShadowTexelSize,
    uShadowsEnabled: sharedUniforms.uShadowsEnabled,
  };

  const vertexShader = /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec4 tangent;
    #if HAS_VFX_SPECIAL
      attribute vec2 uv1;
      varying vec2 vUv1;
    #endif
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    varying vec4 vWorldTangent;

    void main() {
      vUv = uv;
      #if HAS_VFX_SPECIAL
        vUv1 = uv1;
      #endif
      vec3 objectNormal = vec3(normal);
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      vec3 objTan = tangent.xyz;
      #ifdef USE_SKINNING
        objTan = (skinMatrix * vec4(objTan, 0.0)).xyz;
      #endif
      vec3 wt = mat3(modelMatrix) * objTan;
      wt = wt - vWorldNormal * dot(vWorldNormal, wt);
      float wLenSq = dot(wt, wt);
      vec3 wtNorm = wLenSq > 1e-12 ? wt * inversesqrt(wLenSq) : vec3(1.0, 0.0, 0.0);
      vWorldTangent = vec4(wtNorm, tangent.w == 0.0 ? 1.0 : tangent.w);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    #include <common>
    uniform sampler2D uBaseMap;
    uniform vec3 uBaseColor;
    uniform float uOpacity;
    uniform float uAlphaCutoff;
    uniform float uAlphaPremul;
    uniform float uDoubleSideNormFlip;
    uniform sampler2D uDiffRampMap;
    uniform sampler2D uSpecRampMap;
    uniform sampler2D uPbrMap;
    uniform vec4 uPbrFallback;
    uniform sampler2D uBumpMap;
    uniform float uNormalScale;
    uniform sampler2D uSplitNormalMap;
    uniform float uAnisoSplitNormalScale;
    uniform sampler2D uSdfMap;
    uniform sampler2D uSdfMaskMap;
    uniform sampler2D uHighlightMap;
    uniform vec4 uHighlightMapVec;
    uniform sampler2D uShadowLutTex;
    uniform float uShadowLutSize;
    uniform sampler2D uLineMap;
    uniform vec4 uLineST;
    uniform vec4 uLineParams;
    uniform vec2 uLinePow;
    uniform vec4 uAnisoParams;
    uniform vec4 uAnisoSecColor;
    uniform float uAnisoRot;
    uniform float uShadowColorBrightness;
    uniform float uShadowColorSaturation;
    uniform vec3 uSkinRimColor;
    uniform float uRimRange;
    uniform float uRimRangeMin;
    uniform float uSkinRimOffScale;
    uniform sampler2D uEmissionMap;
    uniform vec3 uEmissionColor;
    uniform sampler2D uParallaxTex;
    uniform vec4 uParallaxST;
    uniform vec3 uParallaxColor;
    uniform float uParallaxScale;
    uniform float uParallaxSteps;
    uniform sampler2D uMatcapTex;
    uniform vec4 uMatcapColor;
    uniform float uMatcapNormalScale;
    uniform float uEyeParallaxScale;
    uniform vec3 uEyeScatterColor;
    uniform vec3 uEyeHighlightColor;
    uniform float uSpecularPower;
    uniform float uSmoothness;
    uniform vec3 uStockingDryColor;
    uniform vec4 uStockingColor;
    uniform vec2 uStockingAffect;
    uniform sampler2D uVfxSpecialTex;
    uniform vec3 uVfxSpecialTintG;
    uniform vec3 uVfxSpecialTintB;
    uniform vec3 uColorAdjParams;
    uniform vec4 uColorAdjBlend;
    uniform vec3 uColorAdjRim;
    uniform float uColorAdjRimWidth;
    #if HAS_VFX_SPECIAL
      varying vec2 vUv1;
    #endif

    uniform vec3 uKeyLightDir;
    uniform vec3 uKeyLightColor;
    uniform vec3 uSpecLightColor;
    uniform float uBrightness;
    uniform float uLightShadowBias;
    uniform float uShadowBrightMult;
    uniform float uReflectionGain;
    uniform vec3 uCoolShadowTint;
    uniform vec3 uSkinShadowTint;
    uniform float uEnvGainScale;
    uniform vec3 uHeadForward;
    uniform vec3 uHeadRight;
    uniform vec3 uHeadPos;
    uniform mat3 uHeadBasis;
    uniform float uShading;
    uniform float uUseNormalMap;
    uniform float uHairShine;
    uniform float uClothIridescence;
    uniform float uVividHighlights;
    uniform float uGlowEnabled;
    uniform float uRimEnabled;
    uniform vec3 uRimLeftColor;
    uniform float uSkinLift;

    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    varying vec4 vWorldTangent;

    ${WARFARIN_SHADOW_GLSL}

    const float WAF_AMBIENT_SKIN = 0.725;
    const float WAF_DOME_GAIN = 0.2877;
    const float WAF_SDF_BIAS = 0.0;
    const vec4 WAF_STUDIO = vec4(0.5, 2.0, 6.0, 0.85);

    float luma709(vec3 c) {
      return dot(c, vec3(0.212673, 0.715152, 0.072175));
    }

    vec3 adjustSat(vec3 c, float s) {
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      return max(mix(vec3(l), c, s), 0.0);
    }

    vec3 lin2srgb(vec3 c) {
      c = clamp(c, 0.0, 1.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }

    vec3 srgb2lin(vec3 c) {
      return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    }

    vec3 sampleSkinShadowLut(vec3 linCol) {
      float n = uShadowLutSize;
      vec3 c = lin2srgb(linCol) * (n - 1.0);
      float z0 = floor(c.b);
      float z1 = min(z0 + 1.0, n - 1.0);
      float v = 1.0 - (c.g + 0.5) / n;
      vec3 s0 = texture2D(uShadowLutTex, vec2((z0 * n + c.r + 0.5) / (n * n), v)).rgb;
      vec3 s1 = texture2D(uShadowLutTex, vec2((z1 * n + c.r + 0.5) / (n * n), v)).rgb;
      return srgb2lin(mix(s0, s1, c.b - z0));
    }

    float specularAA(vec3 N, float a) {
      vec3 ddx = dFdx(N);
      vec3 ddy = dFdy(N);
      float variance = 0.15 * (dot(ddx, ddx) + dot(ddy, ddy));
      float kernel = min(2.0 * variance, 0.2);
      return sqrt(min(a * a + kernel, 1.0));
    }

    vec3 evalStudioSoftbox(vec3 R, float rough, vec3 L) {
      float w = 0.05 + 0.6 * rough * rough;
      float sky = mix(WAF_STUDIO.x, WAF_STUDIO.y, smoothstep(-0.5 - w, 0.5 + w, R.y));
      vec3 panelDir = normalize(vec3(L.x, max(L.y, 0.3), L.z));
      float panel = smoothstep(WAF_STUDIO.w - w, WAF_STUDIO.w + 0.5 * w, dot(R, panelDir))
                  * WAF_STUDIO.z / (1.0 + 6.0 * rough * rough);
      return vec3(sky + panel);
    }

    vec3 envBRDFMultiScatter(vec3 F0, float rough, float NoV) {
      float r2 = rough * rough;
      float r6 = r2 * r2 * r2;
      float v2 = NoV * NoV;
      float v3 = v2 * NoV;
      float x = (0.036546 + 3.32707 * NoV + (9.0632 - 9.04756 * NoV) * r2)
              / (1.0 + 3.59685 * v2 - 1.36772 * v3 + (9.04401 - 16.3174 * v2 + 9.22949 * v3) * r2 + (5.56589 + 19.7886 * v2 - 20.2123 * v3) * r6);
      float y = (0.99044 - 1.28514 * NoV + (1.29678 - 0.755907 * NoV) * r2)
              / (1.0 + 2.92338 * NoV + 59.4188 * v3 + (20.3225 - 27.0302 * NoV + 222.592 * v3) * r2 + (121.563 + 626.13 * NoV + 316.627 * v3) * r6);
      vec3 ab = F0 * x + y;
      float e = max(x + y, 1e-4);
      return ab * (1.0 + F0 * (1.0 - e) / e);
    }

    vec3 evalStylizedGGX(vec3 N, vec3 V, vec3 L, vec3 viewFwd, vec4 g, vec3 albedo, out vec3 outF0) {
      float rough = 1.0 - g.a;
      float a = specularAA(N, max(rough * rough, 0.007812));
      float a2 = a * a;
      vec3 H = normalize(L + 2.0 * normalize(vec3(viewFwd.x, L.y, viewFwd.z)) + 3.0 * V);
      float NoH = dot(N, H);
      float d = NoH * NoH * (a2 - 1.0) + 1.0;
      d *= d;
      float D = d != a2 ? a2 / max(d, 1e-6) : 1.0;
      float NoV = clamp(dot(N, V), 0.0, 1.0);
      float specTerm = clamp(D * 0.5 / (2.0 * NoV + a + 0.0001) - 0.000061, 0.0, 20.0);
      vec3 F0 = mix(vec3(0.04 * g.g), albedo, g.r);
      outF0 = F0;
      #if HAS_QPED
        outF0 *= g.b;
      #endif
      #if HAS_SPEC_RAMP && HAS_IRIDESCENT
        float uRamp = mix(D * (a2 + 0.0001), NoV * NoV, uClothIridescence);
        F0 *= texture2D(uSpecRampMap, vec2(clamp(uRamp, 0.002, 0.998), 1.0 - rough * (1.0 - g.r))).rgb;
        outF0 = mix(outF0, F0, uClothIridescence);
      #elif HAS_SPEC_RAMP
        float uRamp = D * (a2 + 0.0001);
        F0 *= texture2D(uSpecRampMap, vec2(clamp(uRamp, 0.002, 0.998), 1.0 - rough * (1.0 - g.r))).rgb;
      #endif
      return specTerm * F0;
    }

    float evalHeadFwdDot() {
      vec3 viewFwd = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      vec2 hProj = vec2(dot(viewFwd, uHeadRight), dot(viewFwd, uHeadForward));
      return hProj.y / max(length(hProj), 1e-4);
    }

    float evalSkinRimScale(vec4 maskTex) {
      float yaw = mix(clamp(evalHeadFwdDot() + 0.5, 0.0, 1.0), 1.0, maskTex.g);
      return mix(uRimRangeMin, uRimRange, maskTex.b) * maskTex.r * yaw;
    }

    float evalFaceSdf(vec3 L, out float outMaskAlpha) {
      float f = dot(L, uHeadForward);
      float s = dot(L, uHeadRight);
      vec2 l = vec2(s, f) / max(length(vec2(s, f)), 1e-4);
      float t = clamp(l.y + WAF_SDF_BIAS, -1.0, 1.0);
      vec2 uv = s < 0.0 ? vUv : vec2(1.0 - vUv.x, vUv.y);
      vec4 m = texture2D(uSdfMap, uv);
      outMaskAlpha = m.a;
      float sdfVal = 0.5 * (m.r + m.g);
      float e = clamp(0.5 - 0.5 * t, 0.001, 0.999);
      float stepSdf = smoothstep(max(2.0 * e - 1.0, 0.0), min(2.0 * e, 1.0), sdfVal);
      return 2.0 * stepSdf - 1.0 + max(t, 0.0);
    }

    #if IS_EYE
      vec2 evalCorneaParallaxUv(vec3 N, vec3 V, out float outIrisMask) {
        vec2 unityUv = vec2(vUv.x, 1.0 - vUv.y);
        vec2 f = fract(unityUv);
        outIrisMask = smoothstep(0.0, 0.25, 0.25 - dot(f - 0.5, f - 0.5));
        vec3 T = normalize(vWorldTangent.xyz);
        vec3 B = cross(N, T) * vWorldTangent.w;
        vec3 vTS = normalize(vec3(dot(T, V), dot(B, V), dot(N, V)));
        unityUv -= vTS.xy * uEyeParallaxScale * vec2(1.0, 0.25) * outIrisMask;
        return vec2(unityUv.x, 1.0 - unityUv.y);
      }
    #endif

    #if HAS_PARALLAX
      float evalClothParallax(vec3 N, vec3 V) {
        vec2 unityUv = vec2(vUv.x, 1.0 - vUv.y);
        vec3 dp1 = dFdx(vWorldPos);
        vec3 dp2 = dFdy(vWorldPos);
        vec2 duv1 = dFdx(unityUv);
        vec2 duv2 = dFdy(unityUv);
        vec3 dp2perp = cross(dp2, N);
        vec3 dp1perp = cross(N, dp1);
        vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
        vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
        float invMax = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
        vec3 vTS = normalize(vec3(dot(T * invMax, V), dot(B * invMax, V), dot(N, V)));
        vec2 uv0 = unityUv * uParallaxST.xy + uParallaxST.zw;
        vec2 dxv = dFdx(vUv);
        vec2 dyv = dFdy(vUv);
        float steps = clamp(uParallaxSteps, 1.0, 20.0);
        float stepH = 1.0 / steps;
        vec2 dUv = -(vTS.xy / max(vTS.z, 0.001)) * uParallaxScale * stepH;
        vec2 curUv = dUv;
        float curH = 1.0 - stepH;
        vec2 prevUv = vec2(0.0);
        float prevSample = 0.0;
        float prevH = 1.0;
        float sampleH = 0.0;
        bool hit = false;
        for (int i = 0; i < 21; i++) {
          if (float(i) >= steps + 1.0) break;
          vec2 uvp = uv0 + curUv;
          sampleH = textureGrad(uParallaxTex, vec2(uvp.x, 1.0 - uvp.y), dxv, dyv).r;
          if (curH < sampleH) {
            hit = true;
            break;
          }
          prevUv = curUv;
          prevSample = sampleH;
          prevH = curH;
          curUv += dUv;
          curH -= stepH;
        }
        if (!hit) sampleH = prevSample;
        float afterD = sampleH - curH;
        float beforeD = prevSample - prevH;
        float denom = beforeD - afterD;
        vec2 hitUv = uv0 + prevUv + dUv * (abs(denom) > 1e-6 ? beforeD / denom : 0.0);
        return texture2D(uParallaxTex, vec2(hitUv.x, 1.0 - hitUv.y)).r;
      }
    #endif

    void main() {
      vec3 geomN = normalize(vWorldNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec2 sampleUv = vUv;
      #if IS_EYE
        float corneaParallaxMask = 0.0;
        sampleUv = evalCorneaParallaxUv(geomN, V, corneaParallaxMask);
      #endif

      vec4 texSample = texture2D(uBaseMap, sampleUv);
      vec4 baseCol = vec4(uBaseColor, uOpacity) * texSample;

      #if HAS_VFX_SPECIAL
        vec4 vfxSpecSample = texture2D(uVfxSpecialTex, vUv1);
        float baseRawAlpha = texSample.a;
        baseCol.a = uOpacity * vfxSpecSample.a;
        baseCol.rgb *= mix(uVfxSpecialTintG, vec3(1.0), vfxSpecSample.g) * mix(uVfxSpecialTintB, vec3(1.0), vfxSpecSample.b);
      #endif

      #if HAS_ALPHA_CUT
        if (baseCol.a < uAlphaCutoff) discard;
      #endif

      // Flat unshaded mode toggle
      if (uShading < 0.5) {
        gl_FragColor = vec4(baseCol.rgb, 1.0);
        #if IS_TRANSPARENT
          gl_FragColor = vec4(baseCol.rgb, baseCol.a);
        #endif
        ${ENDFIELD_TONEMAP_GLSL}
        #include <colorspace_fragment>
        return;
      }

      float frontSign = 1.0;
      #ifdef DOUBLE_SIDED
        frontSign = gl_FrontFacing ? 1.0 : uDoubleSideNormFlip;
      #endif
      vec3 shadowGeoN = geomN * frontSign;
      vec3 N = geomN;
      vec3 N_aniso = geomN;

      #if HAS_SPLIT_NORMAL
        vec4 split = texture2D(uSplitNormalMap, vUv) * 2.0 - 1.0;
        if (uUseNormalMap > 0.5) {
          float nz = sqrt(max(1.0 - min(dot(split.xy, split.xy), 1.0), 0.0));
          float nza = sqrt(max(1.0 - min(dot(split.zw, split.zw), 1.0), 0.0));
          vec3 T = vWorldTangent.xyz;
          vec3 B = cross(N, T) * vWorldTangent.w;
          vec2 nxyA = split.zw * uAnisoSplitNormalScale;
          N_aniso = normalize(nxyA.x * T + nxyA.y * B + nza * N);
          vec2 nxy = split.xy * uNormalScale;
          N = normalize(nxy.x * T + nxy.y * B + nz * N);
        }
      #elif HAS_BUMP
        if (uUseNormalMap > 0.5) {
          vec4 nTex = texture2D(uBumpMap, vUv);
          vec2 nxy = vec2(nTex.r * nTex.a, nTex.g) * 2.0 - 1.0;
          float nz = sqrt(max(1.0 - min(dot(nxy, nxy), 1.0), 0.0));
          nxy *= uNormalScale;
          vec3 T = vWorldTangent.xyz;
          vec3 B = cross(N, T) * vWorldTangent.w;
          N = normalize(nxy.x * T + nxy.y * B + nz * N);
        }
      #endif
      N *= frontSign;
      N_aniso *= frontSign;

      vec3 L = normalize(uKeyLightDir);
      vec3 eyeVecL = L;
      #if IS_EYE
        vec2 unityUvEye = vec2(vUv.x, 1.0 - vUv.y);
        vec2 fEye = fract(unityUvEye);
        float irisDisk = dot(fEye - 0.5, fEye - 0.5) < 0.25 ? 1.0 : 0.0;
        #if HAS_MATCAP
          vec3 N0 = N;
          vec3 dp1 = dFdx(vWorldPos);
          vec3 dp2 = dFdy(vWorldPos);
          vec2 duv1 = dFdx(unityUvEye);
          vec2 duv2 = dFdy(unityUvEye);
          vec3 dp2perp = cross(dp2, N0);
          vec3 dp1perp = cross(N0, dp1);
          vec3 Te = dp2perp * duv1.x + dp1perp * duv2.x;
          vec3 Be = dp2perp * duv1.y + dp1perp * duv2.y;
          Te *= inversesqrt(max(dot(Te, Te), 1e-20));
          Be *= inversesqrt(max(dot(Be, Be), 1e-20));
          vec2 irisCircle = fEye * 2.0 - 1.0;
          vec3 domeLocal = vec3(-irisCircle * 0.72, sqrt(1.0 - min(dot(irisCircle, irisCircle), 1.0)));
          vec3 bendLocal = irisDisk > 0.5 ? vec3(-domeLocal.xy * 0.125, domeLocal.z) : vec3(0.0, 0.0, 1.0);
          N = normalize(Te * bendLocal.x + Be * bendLocal.y + N0 * bendLocal.z);
        #endif
        vec3 hUp = normalize(uHeadBasis[1]);
        vec3 flatL = eyeVecL - hUp * dot(eyeVecL, hUp);
        if (dot(flatL, flatL) > 1e-8) eyeVecL = normalize(flatL);
        L = eyeVecL;
        vec3 scleraEyeCol = mix(uEyeScatterColor, vec3(1.0), irisDisk) * mix(vec3(1.0), uEyeHighlightColor, baseCol.a);
      #endif

      vec3 H = normalize(L + V);
      float NoL = dot(N, L);
      float NoV = clamp(dot(N, V), 0.0, 1.0);
      float NoH = clamp(dot(N, H), 0.0, 1.0);

      vec4 pbr = uPbrFallback;
      #if HAS_PBR_MAP
        #if HAS_VFX_SPECIAL
          pbr = texture2D(uPbrMap, vUv1);
          pbr.b = min(pbr.b, baseRawAlpha);
        #else
          pbr = texture2D(uPbrMap, vUv);
        #endif
      #endif

      float shadowPCF = sampleWarfarinShadow(vWorldPos, shadowGeoN);
      vec3 shadowTint = IS_SKIN > 0 ? uSkinShadowTint : uCoolShadowTint;
      vec3 keyBright = uKeyLightColor * uBrightness;
      vec3 specBright = uSpecLightColor * uBrightness;

      vec3 color = vec3(0.0);
      vec3 viewFwd = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      float cel = 1.0;
      float occMask = 1.0;
      vec4 faceSdfMaskOut = vec4(1.0);

      #if IS_SKIN
        #if !IS_FACE
          // Neutralize olive/greenish base albedo deficit on bare body skin (shoulders/arms/legs/torso) while leaving dark fabrics/rosy skin untouched
          float bSkinW = smoothstep(0.25, 0.40, baseCol.r) * smoothstep(0.02, 0.10, baseCol.r - baseCol.b);
          float gDef = clamp((0.21 - (baseCol.r - baseCol.g)) / 0.12, 0.0, 1.0) * bSkinW;
          baseCol.rgb *= vec3(
            1.0 + 0.045 * gDef + 0.03 * bSkinW,
            1.0 - 0.045 * gDef + 0.02 * bSkinW,
            1.0 - 0.040 * gDef + 0.02 * bSkinW
          );
        #endif
        float skinBias = uLightShadowBias;
        #if !IS_FACE
          skinBias -= 0.02;
        #endif
        float x = clamp(NoL + skinBias, -1.0, 1.0);
        float rimScale = uRimRange;
        vec4 sdfMask = vec4(1.0);
        #if IS_FACE
          sdfMask = texture2D(uSdfMaskMap, vUv);
          faceSdfMaskOut = sdfMask;
          float sdfAlpha = 1.0;
          x = mix(evalFaceSdf(L, sdfAlpha), x, sdfMask.g);
          rimScale = evalSkinRimScale(sdfMask);
        #endif
        float skinRimF = clamp(0.85 * (1.0 - NoV) * rimScale, 0.0, 1.0);
        vec4 ramp = vec4(1.0);
        #if HAS_DIFF_RAMP
          ramp = texture2D(uDiffRampMap, vec2(clamp(x * 0.5 + 0.5, 0.002, 0.998), 0.5));
        #else
          float s = smoothstep(0.45, 0.55, x * 0.5 + 0.5);
          ramp = vec4(vec3(1.0), s);
        #endif
        float faceCastGate = 1.0;
        float faceLitGate = 1.0;
        #if IS_FACE
          float fTurn = clamp(1.5 - 2.0 * evalHeadFwdDot(), 0.0, 1.0);
          fTurn = fTurn * fTurn * (3.0 - 2.0 * fTurn);
          faceCastGate = max(sdfMask.b * fTurn, sdfMask.g);
          faceLitGate = sdfMask.g;
        #endif
        float gatedShadow = mix(1.0, shadowPCF, faceCastGate);
        cel = min(baseCol.a, min(gatedShadow, ramp.a));
        float fillWeight = baseCol.a * mix(1.0, gatedShadow, faceLitGate);

        vec3 shaBase = adjustSat(baseCol.rgb, uShadowColorSaturation) * uShadowColorBrightness;
        #if HAS_LUT
          shaBase = sampleSkinShadowLut(baseCol.rgb);
        #endif
        shaBase = mix(shaBase, baseCol.rgb, uSkinLift * 0.65);
        shaBase *= 0.96 * uShadowBrightMult;
        vec3 litBase = baseCol.rgb * mix(vec3(1.0), uSkinRimColor, skinRimF) * 0.96;
        float shaLum = luma709(0.65 * shaBase);
        vec3 midTone = mix(vec3(shaLum) + 1.2 * (0.65 * shaBase - vec3(shaLum)), shaBase, clamp(fillWeight + ramp.a, 0.0, 1.0));
        midTone = mix(midTone, litBase, cel);
        float chromaRamp = max(ramp.r, max(ramp.g, ramp.b)) - min(ramp.r, min(ramp.g, ramp.b));
        color = midTone * mix(vec3(1.0), ramp.rgb, chromaRamp);
        color *= clamp(luma709(midTone) / max(luma709(color), 0.001), 0.0, 1.5);
        vec3 lightEnv = mix(shadowTint, vec3(1.0), cel) * WAF_AMBIENT_SKIN * (WAF_DOME_GAIN * uEnvGainScale) * uSpecLightColor
                      + mix(vec3(luma709(specBright)), specBright, cel);
        color *= lightEnv;

        #if HAS_HIGHLIGHT_MAP
          vec2 hlUv = vUv + vec2(-dot(V, uHeadRight), 0.0) * uHighlightMapVec.x;
          color += texture2D(uHighlightMap, hlUv).rgb * lightEnv * mix(uShadowBrightMult, 1.0, cel) * (0.5 + 0.5 * cel);
        #endif

        // Subtle Warfarin skin specular (A[55] line 525) with gentle dermal tint on non-metallic body skin
        float skinSpecMask = pbr.g;
        #if IS_FACE
          skinSpecMask *= sdfMask.g;
        #endif
        vec3 dermalSpecTint = IS_FACE > 0
          ? vec3(1.0)
          : mix(vec3(1.0), clamp(baseCol.rgb / max(luma709(baseCol.rgb), 0.01), 0.72, 1.25), 0.22);
        vec3 skinF0 = mix(vec3(0.04 * skinSpecMask) * dermalSpecTint, baseCol.rgb, pbr.r);
        float skinRough = 1.0 - pbr.a;
        float skinA = specularAA(N, max(skinRough * skinRough, 0.007812));
        vec3 skinH = normalize(L + 2.0 * normalize(vec3(viewFwd.x, L.y, viewFwd.z)) + 3.0 * V);
        float skinNoH = dot(N, skinH);
        float skinA2 = skinA * skinA;
        float sd = skinNoH * skinNoH * (skinA2 - 1.0) + 1.0;
        sd *= sd;
        float sD = sd != skinA2 ? skinA2 / max(sd, 1e-6) : 1.0;
        float skinSpec = clamp(sD * 0.5 / (2.0 * NoV + skinA + 0.0001) - 0.000061, 0.0, 20.0);
        color += lightEnv * (0.5 + 0.5 * cel) * mix(uShadowBrightMult, 1.0, cel) * skinSpec * skinF0;

      #else
        float halfLambert = clamp(NoL + uLightShadowBias, -1.0, 1.0) * 0.5 + 0.5;
        vec3 shaBase = adjustSat(baseCol.rgb, uShadowColorSaturation) * uShadowColorBrightness;
        #if HAS_LUT
          shaBase = sampleSkinShadowLut(baseCol.rgb);
        #endif
        #if HAS_SILK_STOCKINGS
          float stExp = 2.0 * clamp(baseCol.a + 1.0 - uStockingColor.a, 0.0, 1.0);
          float stMix = mix(uStockingAffect.x, uStockingAffect.y, min(pow(max(1.05 - NoV, 0.0), stExp), 1.0));
          baseCol.rgb = mix(baseCol.rgb * uStockingDryColor, uStockingColor.rgb, stMix);
          shaBase = mix(shaBase * uStockingDryColor, uStockingColor.rgb, stMix);
        #endif
        shaBase *= 0.96 * uShadowBrightMult;
        float dome = clamp(N.y + 0.15, 0.0, 1.0) * 1.5 + 0.5;
        #if IS_EYE
          dome = clamp(normalize(vec3(N.x, 0.000061, N.z)).y + 0.15, 0.0, 1.0) * 1.5 + 0.5;
        #endif

        #if HAS_DIFF_RAMP
          float aoMask = (HAS_PBR_MAP > 0 && HAS_QPED == 0) ? pbr.b : 1.0;
          vec4 ramp = texture2D(uDiffRampMap, vec2(clamp(halfLambert, 0.002, 0.998), 0.5));
          float vFill = texture2D(uDiffRampMap, vec2(clamp(dot(N, viewFwd) * 0.5 + 0.5, 0.002, 0.998), 0.5)).a;
          cel = min(ramp.a, min(aoMask, shadowPCF));
          float ft = vFill * aoMask * shadowPCF;
          vec3 litBase = baseCol.rgb * 0.96;
          #if IS_EYE
            litBase *= scleraEyeCol * (1.0 - pbr.r);
            shaBase *= 1.0 - pbr.r;
          #endif
          float shaLum = luma709(0.65 * shaBase);
          vec3 midTone = mix(vec3(shaLum) + 1.2 * (0.65 * shaBase - vec3(shaLum)), shaBase, clamp(ramp.a + ft, 0.0, 1.0));
          midTone = mix(midTone, litBase, cel);
          float chromaRamp = max(ramp.r, max(ramp.g, ramp.b)) - min(ramp.r, min(ramp.g, ramp.b));
          color = midTone * mix(vec3(1.0), ramp.rgb, chromaRamp);
          color *= clamp(luma709(midTone) / max(luma709(color), 0.001), 0.0, 1.5);
        #else
          float nOff = max((clamp(NoL + uLightShadowBias, -1.0, 1.0) - 0.25) * 1.333333, 0.0);
          float s = nOff * nOff * (3.0 - 2.0 * nOff);
          float vOff = clamp((dot(N, viewFwd) - 0.25) * 1.333333, 0.0, 1.0);
          float fv = vOff * vOff * (3.0 - 2.0 * vOff);
          float aoMask = (HAS_PBR_MAP > 0 && HAS_QPED == 0) ? pbr.b : 1.0;
          cel = min(s, min(aoMask, shadowPCF));
          float ft = fv * aoMask * shadowPCF;
          vec3 litBase = baseCol.rgb * 0.96 * (1.0 - pbr.r);
          shaBase *= (1.0 - pbr.r);
          float shaLum = luma709(0.65 * shaBase);
          vec3 midTone = mix(vec3(shaLum) + 1.2 * (0.65 * shaBase - vec3(shaLum)), shaBase, clamp(s + ft, 0.0, 1.0));
          color = mix(midTone, litBase, cel);
        #endif

        vec3 lightEnv = mix(shadowTint, vec3(1.0), cel) * dome * (WAF_DOME_GAIN * uEnvGainScale) * uKeyLightColor
                      + mix(vec3(luma709(keyBright)), keyBright, cel);
        color *= lightEnv;

        #if HAS_HAIR_ANISO
          if (uHairShine > 0.5) {
            vec3 hX = normalize(uHeadBasis[0]);
            vec3 hY = normalize(uHeadBasis[1]);
            vec3 hZ = normalize(uHeadBasis[2]);
            vec3 rotVec = normalize(uHeadBasis * vec3(uAnisoRot, 1.0, 0.0));
            vec3 sideAxis = cross(N_aniso, rotVec);
            vec3 strandT = cross(N_aniso, sideAxis);
            #if HAS_SPLIT_NORMAL
              strandT = cross(N_aniso, mix(sideAxis, -vWorldTangent.xyz, pbr.r)) * mix(1.0, -vWorldTangent.w, pbr.r);
            #endif
            vec2 nXZ = normalize(vec2(dot(N_aniso, hX), dot(N_aniso, hZ)) + 1e-5);
            vec2 vXZ = normalize(vec2(dot(V, hX), dot(V, hZ)) + 1e-5);
            float anisoRing = pow(clamp(dot(nXZ, vXZ), 0.0, 1.0), uAnisoParams.w);
            vec3 anisoLight = hX * dot(V, hX) + hY * L.y + hZ * dot(V, hZ);
            vec3 Ha = normalize(normalize(2.0 * anisoLight + L) + V);
            vec3 T1 = normalize(N_aniso * (2.0 * uAnisoParams.x - 1.0) + strandT);
            float t1H = dot(T1, Ha);
            float sin1 = max(sqrt(max(1.0 - t1H * t1H, 0.0)), 1e-4);
            float specU = clamp(pbr.g * exp2(200.0 * log2(sin1)), 0.0, 1.0);
            float specV = t1H > 0.0 ? anisoRing * anisoRing : 0.0;
            vec3 rampAniso = HAS_SPEC_RAMP > 0
              ? texture2D(uSpecRampMap, clamp(vec2(specU, 1.0 - specV), 0.002, 0.998)).rgb
              : vec3(1.0);
            vec3 Q81z = rampAniso * specU * anisoRing;
            float specGain = 0.2 * pbr.g * uAnisoParams.z;

            #if HAS_HAIR_LINE
              vec2 uvL = vec2(vUv.x, 1.0 - vUv.y) * uLineST.xy + uLineST.zw;
              float lineTexVal = texture2D(uLineMap, vec2(uvL.x, 1.0 - uvL.y)).r;
              float lineComb = mix(ceil(max(fract(vUv.x * uLineParams.y) - 0.5, 0.0)), 1.0 - lineTexVal, uLineParams.x) * uLineParams.w + (1.0 - uLineParams.w);
              lineComb = mix(lineComb, 1.0, max(Q81z.r, max(Q81z.g, Q81z.b)));
              vec3 Tline = normalize(N_aniso * (2.0 * uLineParams.z - 1.0) + strandT);
              float tlH = dot(Tline, Ha);
              float lineSpec = exp2(uLinePow.x * log2(max(sqrt(max(1.0 - tlH * tlH, 0.0)), 1e-4)));
              float darkStrands = 1.0 + pbr.g * lineSpec * (lineComb - 1.0);
              vec3 lineColor = color * darkStrands;
              float lineL = luma709(lineColor);
              color = lineL + mix(uLinePow.y, 1.0, darkStrands) * (lineColor - lineL);
            #endif

            vec3 T2 = normalize(N_aniso * (2.0 * uAnisoParams.y - 1.0) + strandT);
            float t2H = dot(T2, Ha);
            float sin2 = max(sqrt(max(1.0 - t2H * t2H, 0.0)), 1e-4);
            vec3 secGlow = pbr.a * uAnisoSecColor.rgb * exp2(uAnisoSecColor.w * log2(sin2)) * anisoRing * (1.0 - max(Q81z.r, max(Q81z.g, Q81z.b)));
            color += (Q81z * specGain + secGlow) * lightEnv * mix(uShadowBrightMult, 1.0, cel) * (0.5 + 0.5 * cel);
          }
        #endif

        #if IS_EYE
          float eyePremul = mix(1.0, baseCol.a, uAlphaPremul);
          color *= eyePremul;
          #if HAS_MATCAP
            vec3 eyeNormView = normalize(mat3(viewMatrix) * (Te * domeLocal.x + Be * domeLocal.y + N0 * domeLocal.z));
            vec2 mcUv = eyeNormView.xy * 0.5 + 0.5;
            vec4 mcTex = texture2D(uMatcapTex, vec2(mcUv.x, 1.0 - mcUv.y));
            vec3 mcGlow = mcTex.rgb * uMatcapColor.a + mcTex.a * uMatcapColor.rgb;
            color += mcGlow * irisDisk * mix(uShadowBrightMult, 1.0, cel) * (0.5 + 0.5 * cel) * lightEnv * mix(0.35, 1.0, uGlowEnabled);
          #endif
          float eyL = luma709(color);
          float eyK = clamp(eyL - 0.5, 0.0, 0.5);
          color = eyL + (color - eyL) * (eyK * eyK + 1.0);
        #endif

        #if HAS_CLOTH_SPEC
          float clothAlphaPremul = mix(1.0, baseCol.a, uAlphaPremul);
          color *= clothAlphaPremul;
          float rough = 1.0 - pbr.a;
          vec3 F0 = vec3(0.04);
          vec3 clothSpec = evalStylizedGGX(N, V, L, viewFwd, pbr, baseCol.rgb, F0);
          float specVis = mix(uShadowBrightMult, 1.0, cel);
          color += lightEnv * (0.5 + 0.5 * cel) * specVis * clothSpec;
          float csL = luma709(color);
          float csK = clamp(csL - 0.5, 0.0, 0.5);
          color = csL + (color - csL) * (csK * csK + 1.0);

          #if HAS_EMISSION
            if (uGlowEnabled > 0.5) {
              color += texture2D(uEmissionMap, vUv).rgb * uEmissionColor * clothAlphaPremul;
            }
          #endif
          #if HAS_PARALLAX
            color += evalClothParallax(N, V) * uParallaxColor * baseCol.a * clothAlphaPremul;
          #endif

          // Warfarin Qr0s studio softbox reflection runs across all HAS_CLOTH_SPEC (A[55] line 1587)
          vec3 reflDir = reflect(-V, N);
          vec3 envSoftbox = evalStudioSoftbox(reflDir, rough, L);
          vec3 envTint = envBRDFMultiScatter(F0, rough, NoV);
          color += envSoftbox * envTint * clamp(WAF_DOME_GAIN, 0.5, 1.5) * uReflectionGain * specVis * shadowTint;
        #endif
      #endif

      #if HAS_COLOR_ADJ
        float adjMask = 1.0;
        #if IS_SKIN && HAS_DIFF_RAMP && IS_FACE
          adjMask = faceSdfMaskOut.r * mix(clamp(evalHeadFwdDot() + 0.5, 0.0, 1.0), 1.0, faceSdfMaskOut.g);
        #elif IS_SKIN && HAS_DIFF_RAMP
          adjMask = 0.0;
        #endif
        float caLum = luma709(color);
        color = (mix(vec3(caLum), color, uColorAdjParams.x) - 0.5) * uColorAdjParams.y + 0.5;
        color = mix(color * uColorAdjParams.z, uColorAdjBlend.rgb, uColorAdjBlend.a);
        float caW = max(uColorAdjRimWidth, 1e-4);
        float caT = clamp((caW - NoV) / caW, 0.0, 1.0);
        color += caT * caT * (3.0 - 2.0 * caT) * adjMask * uColorAdjRim;
      #endif

      // Vivid highlights boost across skin/cloth/hair (A[55] line 1600, skipped on IS_EYE)
      #if !IS_EYE
        if (uVividHighlights > 0.5) {
          float hl = luma709(color);
          float hk = clamp(hl - 0.5, 0.0, 0.5);
          color = hl + (color - hl) * (hk * hk + 1.0);
        }
      #endif

      // Optional View Rim toggle (Warfarin Qrga)
      if (uRimEnabled > 0.5) {
        vec3 camR = normalize(cross(vec3(uSkinRimOffScale, 1.0, 0.0), viewFwd));
        float rimBand = smoothstep(0.65, 0.88, 1.0 - abs(dot(N, V)));
        float sideDot = clamp(dot(camR, N), 0.0, 1.0);
        color += rimBand * sideDot * uRimLeftColor * 0.45 * mix(0.4, 1.0, cel);
      }

      #if IS_TRANSPARENT
        gl_FragColor = vec4(color, baseCol.a);
      #else
        gl_FragColor = vec4(color, 1.0);
      #endif

      ${ENDFIELD_TONEMAP_GLSL}
      #include <colorspace_fragment>
    }
  `;

  // Exact Three.js blend & stencil state matching Warfarin
  const isTwoSided = (floats._Cull ?? 2) < 0.5 || isHairT || isTranslucentCloth;
  const mat = new THREE.ShaderMaterial({
    name: `WafNPR_${origMat.name || 'mat'}`,
    defines,
    uniforms,
    vertexShader,
    fragmentShader,
    side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: isTranslucentCloth || isHairT,
    depthWrite: isTranslucentCloth ? (floats._ZWrite ?? 0) > 0.5 : true,
    depthTest: true,
    depthFunc: isHairT ? THREE.LessEqualDepth : THREE.LessEqualDepth,
    stencilWrite: true,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.KeepStencilOperation,
    stencilZFail: THREE.KeepStencilOperation,
    stencilZPass: THREE.ReplaceStencilOperation,
  });

  // Stencil Ref bits: cloth = 1, face/skin = 4, eye = 8, brow(preZ=52) = 12 (4|8), opaque hair = 16 (writeMask=16 preserves eye/brow/skin bits)
  if (isHair && isHairT) {
    mat.stencilWrite = false;
  } else if (isBrow && isPreZ52) {
    mat.stencilRef = 12;
    mat.stencilWriteMask = 0xff;
  } else if (isSkin) {
    mat.stencilRef = 4;
    mat.stencilWriteMask = 0xff;
  } else if (isHair) {
    mat.stencilRef = 16;
    mat.stencilWriteMask = 16;
  } else if (isEye) {
    mat.stencilRef = 8;
    mat.stencilWriteMask = 0xff;
  } else {
    mat.stencilRef = 1;
    mat.stencilWriteMask = 0xff;
  }

  if (usePremul) {
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.premultipliedAlpha = true;
  } else if (isHairT) {
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.SrcAlphaFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  }

  mat.userData = {
    ...extras,
    isWarfarinNPR: true,
    family: isSkin ? 'skin' : isHair ? 'hair' : isEye ? 'eye' : 'cloth',
    outlineMaskTex,
  };
  return mat;
}

/* ==========================================================================
   Warfarin Lit Outline Builder (A[56..60])
   ========================================================================== */
export function buildWarfarinOutlineMaterial(sourceMat, dummyTex, sharedUniforms, useSmoothOutlineNormal = false) {
  const u = sourceMat.uniforms;
  const extras = sourceMat.userData || {};
  const floats = extras.floats || {};
  const colors = extras.colors || {};
  const texs = extras.texs || {};

  const outlineMask = u?.uBaseMap?.value ? (sourceMat.userData?.outlineMaskTex || dummyTex) : dummyTex;
  const outlineTint = srgbColor3(colors._OutlineTintColor, [1, 1, 1]);
  const enableAvgNormal = Boolean(useSmoothOutlineNormal && (floats._OutlineAverageNormal ?? 1.0) > 0.5);

  const uniforms = {
    uBaseMap: u.uBaseMap,
    uBaseColor: u.uBaseColor,
    uOpacity: u.uOpacity,
    uAlphaCutoff: u.uAlphaCutoff,
    uAlphaPremul: u.uAlphaPremul,
    uIsTransparent: { value: sourceMat.transparent ? 1.0 : 0.0 },
    uOutlineMask: { value: outlineMask },
    uHasOutlineMask: { value: outlineMask !== dummyTex ? 1.0 : 0.0 },
    uOutlineWidth: { value: Math.max(floats._OutlineWidth ?? 0.45, 0.15) },
    uOutlineOffsetZ: { value: floats._OutlineOffsetZ ?? 0.01 },
    uOutlineColorBrightness: { value: floats._OutlineColorBrightness ?? 0.35 },
    uOutlineColorSaturation: { value: floats._OutlineColorSaturation ?? 1.4 },
    uOutlineTint: { value: outlineTint },
    uUseFixedOutlineColor: { value: (floats._UseFixedOutlineColor ?? 0.0) > 0.5 ? 1.0 : 0.0 },
    uResolution: { value: new THREE.Vector2(1600, 900) },
    uDiffRampMap: u.uDiffRampMap,
    uSdfMap: u.uSdfMap,
    uSdfMaskMap: u.uSdfMaskMap,
    uShadowLutTex: u.uShadowLutTex,
    uShadowLutSize: u.uShadowLutSize,
    uHasLut: { value: sourceMat.defines?.HAS_LUT ? 1.0 : 0.0 },
    uHasDiffRamp: { value: sourceMat.defines?.HAS_DIFF_RAMP ? 1.0 : 0.0 },
    uIsSkin: { value: sourceMat.defines?.IS_SKIN ? 1.0 : 0.0 },
    uIsFace: { value: sourceMat.defines?.IS_FACE ? 1.0 : 0.0 },
    uIsHair: { value: sourceMat.defines?.IS_HAIR ? 1.0 : 0.0 },
    uShadowColorBrightness: u.uShadowColorBrightness,
    uShadowColorSaturation: u.uShadowColorSaturation,
    uSkinRimColor: u.uSkinRimColor,
    uRimRange: u.uRimRange,
    uRimRangeMin: u.uRimRangeMin,
    uKeyLightDir: sharedUniforms.uKeyLightDir,
    uKeyLightColor: sharedUniforms.uKeyLightColor,
    uSpecLightColor: sharedUniforms.uSpecLightColor,
    uBrightness: sharedUniforms.uBrightness,
    uLightShadowBias: sharedUniforms.uLightShadowBias,
    uShadowBrightMult: sharedUniforms.uShadowBrightMult,
    uCoolShadowTint: sharedUniforms.uCoolShadowTint,
    uSkinShadowTint: sharedUniforms.uSkinShadowTint,
    uEnvGainScale: sharedUniforms.uEnvGainScale,
    uHeadForward: sharedUniforms.uHeadForward,
    uHeadRight: sharedUniforms.uHeadRight,
    uLitOutlines: sharedUniforms.uLitOutlines,
    uShading: sharedUniforms.uShading,
    uShadowMap: sharedUniforms.uShadowMap,
    uShadowMatrix: sharedUniforms.uShadowMatrix,
    uShadowLightDir: sharedUniforms.uShadowLightDir,
    uShadowBiasTexel: sharedUniforms.uShadowBiasTexel,
    uShadowTexelSize: sharedUniforms.uShadowTexelSize,
    uShadowsEnabled: sharedUniforms.uShadowsEnabled,
    uVividHighlights: sharedUniforms.uVividHighlights,
  };

  const mat = new THREE.ShaderMaterial({
    name: `WafOutline_${sourceMat.name}`,
    defines: {
      USE_AVG_OUTLINE_NORMAL: enableAvgNormal ? 1 : 0,
    },
    uniforms,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      #if USE_AVG_OUTLINE_NORMAL
        attribute vec3 outlineNormal;
      #endif
      uniform float uOutlineWidth;
      uniform float uOutlineOffsetZ;
      uniform vec2 uResolution;
      uniform sampler2D uOutlineMask;
      uniform float uHasOutlineMask;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        #if USE_AVG_OUTLINE_NORMAL
          vec3 objectNormal = normalize(outlineNormal);
        #else
          vec3 objectNormal = normalize(normal);
        #endif
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vec3 n = normalize(normalMatrix * objectNormal);
        vec2 clipN = (projectionMatrix * vec4(n, 0.0)).xy;
        clipN *= inversesqrt(max(dot(clipN, clipN), 1e-12));
        clipN.x *= uResolution.y / max(uResolution.x, 1.0);
        float halfFov = isOrthographic ? 1.0 / projectionMatrix[1][1] : atan(1.0 / projectionMatrix[1][1]);
        float w = gl_Position.w;
        vec2 offset = clipN * (0.392699 / max(halfFov, 1e-4) * uOutlineWidth * clamp(w * halfFov * 4.583663, 0.0, 1.0) * 0.005);
        vec2 maxOff = min(max(w, 0.0), 1.570796 / max(halfFov, 1e-4)) / max(uResolution, vec2(1.0));
        offset = mix(offset, sign(offset) * maxOff, vec2(lessThan(abs(offset), maxOff)));
        float zOff = uOutlineOffsetZ;
        if (uHasOutlineMask > 0.5) {
          vec2 st = texture2D(uOutlineMask, uv).rg;
          offset *= st.r;
          zOff *= st.g;
        }
        gl_Position.xy += offset;
        vec4 pOff = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - 0.1 * zOff, 1.0);
        gl_Position.z = pOff.z * w / pOff.w;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      uniform sampler2D uBaseMap;
      uniform vec3 uBaseColor;
      uniform float uOpacity;
      uniform float uAlphaCutoff;
      uniform float uAlphaPremul;
      uniform float uIsTransparent;
      uniform float uOutlineColorBrightness;
      uniform float uOutlineColorSaturation;
      uniform vec3 uOutlineTint;
      uniform float uUseFixedOutlineColor;
      uniform sampler2D uDiffRampMap;
      uniform sampler2D uSdfMaskMap;
      uniform sampler2D uShadowLutTex;
      uniform float uShadowLutSize;
      uniform float uHasLut;
      uniform float uHasDiffRamp;
      uniform float uIsSkin;
      uniform float uIsFace;
      uniform float uIsHair;
      uniform float uShadowColorBrightness;
      uniform float uShadowColorSaturation;
      uniform vec3 uSkinRimColor;
      uniform float uRimRange;
      uniform float uRimRangeMin;
      uniform vec3 uKeyLightDir;
      uniform vec3 uKeyLightColor;
      uniform vec3 uSpecLightColor;
      uniform float uBrightness;
      uniform float uLightShadowBias;
      uniform float uShadowBrightMult;
      uniform vec3 uCoolShadowTint;
      uniform vec3 uSkinShadowTint;
      uniform float uEnvGainScale;
      uniform vec3 uHeadForward;
      uniform vec3 uHeadRight;
      uniform float uLitOutlines;
      uniform float uShading;
      uniform float uVividHighlights;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      ${WARFARIN_SHADOW_GLSL}

      float luma709(vec3 c) { return dot(c, vec3(0.212673, 0.715152, 0.072175)); }
      vec3 adjustSat(vec3 c, float s) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        return max(mix(vec3(l), c, s), 0.0);
      }
      vec3 lin2srgb(vec3 c) {
        c = clamp(c, 0.0, 1.0);
        return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }
      vec3 srgb2lin(vec3 c) {
        return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
      }
      vec3 sampleSkinShadowLut(vec3 linCol) {
        float n = uShadowLutSize;
        vec3 c = lin2srgb(linCol) * (n - 1.0);
        float z0 = floor(c.b);
        float z1 = min(z0 + 1.0, n - 1.0);
        float v = 1.0 - (c.g + 0.5) / n;
        vec3 s0 = texture2D(uShadowLutTex, vec2((z0 * n + c.r + 0.5) / (n * n), v)).rgb;
        vec3 s1 = texture2D(uShadowLutTex, vec2((z1 * n + c.r + 0.5) / (n * n), v)).rgb;
        return srgb2lin(mix(s0, s1, c.b - z0));
      }

      void main() {
        vec4 baseTex = vec4(uBaseColor, uOpacity) * texture2D(uBaseMap, vUv);
        if (uAlphaCutoff > 0.0 && baseTex.a < uAlphaCutoff) discard;
        float outAlpha = uIsTransparent > 0.5 ? clamp(2.0 * baseTex.a, 0.0, 1.0) : 1.0;
        if (uIsTransparent > 0.5 && outAlpha < 0.02) discard;
        float premul = mix(1.0, outAlpha, uAlphaPremul);
        vec3 lineCol = uUseFixedOutlineColor > 0.5
          ? uOutlineTint
          : adjustSat(baseTex.rgb, uOutlineColorSaturation) * uOutlineColorBrightness * uOutlineTint;

        if (uLitOutlines > 0.5 && uShading > 0.5) {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uKeyLightDir);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float sh = sampleWarfarinShadow(vWorldPos, N);
          vec3 sa = uHasLut > 0.5 ? sampleSkinShadowLut(lineCol) : adjustSat(lineCol, uShadowColorSaturation) * uShadowColorBrightness;
          sa *= 0.96 * uShadowBrightMult;
          float x = clamp(dot(N, L) + uLightShadowBias, -1.0, 1.0);
          vec4 ramp = uHasDiffRamp > 0.5
            ? texture2D(uDiffRampMap, vec2(clamp(x * 0.5 + 0.5, 0.002, 0.998), 0.5))
            : vec4(vec3(1.0), smoothstep(0.25, 1.0, x));
          float cel = min(ramp.a, sh);
          vec3 sTint = uIsSkin > 0.5 ? uSkinShadowTint : uCoolShadowTint;
          vec3 viewFwd = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          float vOff = clamp((dot(N, viewFwd) - 0.25) * 1.333333, 0.0, 1.0);
          float fillMix = clamp(ramp.a + vOff * vOff * (3.0 - 2.0 * vOff) * sh, 0.0, 1.0);
          float sLum = luma709(0.65 * sa);
          vec3 mid = mix(vec3(sLum) + 1.2 * (0.65 * sa - vec3(sLum)), sa, fillMix);
          mid = mix(mid, lineCol * 0.96, cel);
          float cR = max(ramp.r, max(ramp.g, ramp.b)) - min(ramp.r, min(ramp.g, ramp.b));
          vec3 cOut = mid * mix(vec3(1.0), ramp.rgb, cR);
          cOut *= clamp(luma709(mid) / max(luma709(cOut), 0.001), 0.0, 1.5);
          if (uIsSkin > 0.5) {
            vec3 bright = uSpecLightColor * uBrightness;
            cOut *= mix(sTint, vec3(1.0), cel) * 0.725 * (0.2877 * uEnvGainScale) * uSpecLightColor + mix(vec3(luma709(bright)), bright, cel);
          } else {
            vec3 bright = uKeyLightColor * uBrightness;
            float dome = clamp(N.y + 0.15, 0.0, 1.0) * 1.5 + 0.5;
            cOut *= mix(sTint, vec3(1.0), cel) * dome * (0.2877 * uEnvGainScale) * uKeyLightColor + mix(vec3(luma709(bright)), bright, cel);
          }
          if (uVividHighlights > 0.5) {
            float l = luma709(cOut);
            float k = clamp(l - 0.5, 0.0, 0.5);
            cOut = l + (cOut - l) * (k * k + 1.0);
          }
          lineCol = cOut * premul;
        } else {
          lineCol *= premul;
        }
        gl_FragColor = vec4(lineCol, outAlpha);
        ${ENDFIELD_TONEMAP_GLSL}
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    transparent: sourceMat.transparent,
    blending: sourceMat.blending,
    blendSrc: sourceMat.blendSrc,
    blendDst: sourceMat.blendDst,
    blendEquation: sourceMat.blendEquation,
    premultipliedAlpha: sourceMat.premultipliedAlpha,
    depthWrite: sourceMat.transparent ? sourceMat.depthWrite : true,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
  });

  if (sourceMat.userData?.family === 'hair') {
    mat.stencilWrite = true;
    mat.stencilWriteMask = 0;
    mat.stencilRef = 16;
    mat.stencilFuncMask = 16;
    mat.stencilFunc = THREE.NotEqualStencilFunc;
  }

  mat.onBeforeRender = (renderer) => {
    const rt = renderer.getRenderTarget();
    if (rt) {
      uniforms.uResolution.value.set(rt.width, rt.height);
    } else {
      renderer.getDrawingBufferSize(uniforms.uResolution.value);
    }
  };
  mat.userData = { isOutline: true };
  return mat;
}

/* ==========================================================================
   Warfarin Eye-Through-Hair Pass (stencil-gated where hair wrote bit 16)
   ========================================================================== */
export function buildWarfarinEyeThroughHairMaterial(sourceMat) {
  const mat = new THREE.ShaderMaterial({
    name: `WafEyeThroughHair_${sourceMat.name}`,
    uniforms: {
      uBaseMap: sourceMat.uniforms.uBaseMap,
      uBrightness: sourceMat.uniforms.uBrightness,
      uOpacity: { value: 0.42 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
        gl_Position.z -= 0.0005 * gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBaseMap;
      uniform float uBrightness;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uBaseMap, vUv);
        vec3 col = tex.rgb * clamp(uBrightness * 0.65, 0.7, 1.45) * 1.15;
        gl_FragColor = vec4(col, uOpacity);
        ${ENDFIELD_TONEMAP_GLSL}
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.GreaterDepth,
    stencilWrite: false,
    stencilFunc: THREE.EqualStencilFunc,
    stencilRef: 24,
    stencilFuncMask: 24,
  });
  mat.userData = { isEyeThrough: true, baseOpacity: 0.42 };
  return mat;
}

/* ==========================================================================
   Warfarin Multiply DecalShadow Builder (hairshadow / eyeshadow / eyewhiteshadow)
   Exact match to Rl() in cp_part2 + A[23]/A[24]
   ========================================================================== */
export function buildWarfarinDecalShadowMaterial(origMat, texCache, dummyTex) {
  const extras = origMat.userData || {};
  const floats = extras.floats || {};
  const colors = extras.colors || {};
  const [r, g, b, a] = colors._BaseColor || [0.75, 0.70, 0.70, 1.0];
  const baseTex = resolveTex(extras, '_BaseMap', texCache, null);
  const useAlphaTex = (floats._UseHairShadowMap ?? (baseTex ? 1 : 0)) > 0.5 && Boolean(baseTex);
  const mname = (origMat.name || '').toLowerCase();

  // Bind decal shadow strictly to skin/face/eye stencil bits (not clothes/hair!)
  const stencilRef = mname.includes('eyewhite') ? 8 : 4;
  const stencilFuncMask = mname.includes('eyewhite') ? (4 | 8 | 16) : (4 | 16);

  const mat = new THREE.ShaderMaterial({
    name: `WafDecal_${origMat.name || 'decal'}`,
    uniforms: {
      uColor: { value: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace) },
      uOpacity: { value: a * a },
      uAlphaMap: { value: baseTex || dummyTex },
      uHasAlphaMap: { value: useAlphaTex ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform sampler2D uAlphaMap;
      uniform float uHasAlphaMap;
      varying vec2 vUv;
      void main() {
        float a = uOpacity;
        if (uHasAlphaMap > 0.5) {
          a *= texture2D(uAlphaMap, vUv).r;
        }
        gl_FragColor = vec4(mix(vec3(1.0), uColor, a), 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    stencilWrite: true,
    stencilFunc: THREE.EqualStencilFunc,
    stencilRef,
    stencilFuncMask,
    stencilWriteMask: 0,
  });
  mat.userData = { ...extras, isDecal: true };
  return mat;
}

/* ==========================================================================
   Warfarin VFX Calligraphy Ink & Glow Ribbon Builder (M_fx_* / A[9..13])
   ========================================================================== */
export function buildWarfarinVfxMaterial(origMat, texCache, sharedUniforms, dummyTex, geometry = null) {
  const extras = origMat.userData || {};
  const floats = extras.floats || {};
  const colors = extras.colors || {};
  const kw = new Set(extras.keywords || []);

  const mainTex = resolveTex(extras, '_MainTex', texCache, dummyTex);
  const maskTex = resolveTex(extras, '_MaskTex', texCache, dummyTex);
  const blendTex = resolveTex(extras, '_BlendTex', texCache, dummyTex);
  const distTex = resolveTex(extras, '_DisturbTex1', texCache, dummyTex);

  const hasMask = kw.has('_USE_MASK') && maskTex !== dummyTex;
  const hasBlend = kw.has('_USE_BLEND') && blendTex !== dummyTex;
  const hasDist = kw.has('_USE_DISTURB') && distTex !== dummyTex;
  const hasUv1 = Boolean(geometry?.attributes?.uv1);

  const tint = srgbColorVec4(colors._TintColor, [0, 0, 0, 1]);
  const tintIntensity = floats._TintColorIntensity ?? 1.0;
  const tintAlpha = floats._TintColorAlpha ?? 1.0;
  const blendTint = srgbColorVec4(colors._BlendTint, [1, 1, 1, 1]);
  const fresnelCol = srgbColorVec4(colors._FresnelColor, [0, 0, 0, 0]);
  const blendMode = floats._BlendMode ?? 0.0; // 0 = Premul Black Ink/Alpha, 1 = Additive

  const defines = {};
  if (hasUv1) defines.HAS_VFX_UV1 = 1;

  const mat = new THREE.ShaderMaterial({
    name: `WafVFX_${origMat.name || 'fx'}`,
    defines,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uMainTex: { value: mainTex },
      uMainST: { value: texST(extras, '_MainTex', [1, 1, 0, 0]) },
      uMainW: { value: rawVec4(colors._MainTexUVWeights, [1, 0, 0, 0]) },
      uMainRot: { value: rawVec4(colors._MainTexUVRotateMat, [1, 0, 0, 1]) },
      uMainSpeed: { value: rawVec4(colors._MainTexUVSpeed, [0, 0, 0, 0]) },
      uMainAsAlpha: { value: floats._UseMainTexAsAlpha ?? 1.0 },
      uMainUseDist: { value: floats._MainTexUseDisturb ?? 0.0 },

      uMaskTex: { value: maskTex },
      uMaskST: { value: texST(extras, '_MaskTex', [1, 1, 0, 0]) },
      uMaskW: { value: rawVec4(colors._MaskTexUVWeights, [1, 0, 0, 0]) },
      uMaskRot: { value: rawVec4(colors._MaskTexUVRotateMat, [1, 0, 0, 1]) },
      uMaskSpeed: { value: rawVec4(colors._MaskTexUVSpeed, [0, 0, 0, 0]) },
      uMaskAsAlpha: { value: floats._UseMaskTexAsAlpha ?? 1.0 },
      uHasMask: { value: hasMask ? 1.0 : 0.0 },

      uBlendTex: { value: blendTex },
      uBlendST: { value: texST(extras, '_BlendTex', [1, 1, 0, 0]) },
      uBlendW: { value: rawVec4(colors._BlendTexUVWeights, [1, 0, 0, 0]) },
      uBlendRot: { value: rawVec4(colors._BlendTexUVRotateMat, [1, 0, 0, 1]) },
      uBlendSpeed: { value: rawVec4(colors._BlendTexUVSpeed, [0, 0, 0, 0]) },
      uBlendUseDist: { value: floats._BlendTexUseDisturb ?? 0.0 },
      uHasBlend: { value: hasBlend ? 1.0 : 0.0 },
      uBlendTint: { value: blendTint },

      uDistTex: { value: distTex },
      uDistST: { value: texST(extras, '_DisturbTex1', [1, 1, 0, 0]) },
      uDistW: { value: rawVec4(colors._DisturbUVWeights1, [1, 0, 0, 0]) },
      uDistRot: { value: rawVec4(colors._DisturbUVRotateMat1, [1, 0, 0, 1]) },
      uDistSpeed: { value: rawVec4(colors._DisturbUVSpeed1, [0, 0, 0, 0]) },
      uDistInt: { value: new THREE.Vector2(floats._DisturbUIntensity1 ?? 0.0, floats._DisturbVIntensity1 ?? 0.0) },
      uDistIsNorm: { value: floats._DisturbTex1Normal ?? 1.0 },
      uBiDisturb: { value: floats._Bi_Disturb ?? 0.0 },
      uHasDist: { value: hasDist ? 1.0 : 0.0 },

      uTintColor: { value: tint },
      uTintParams: { value: new THREE.Vector2(tintIntensity, tintAlpha) },
      uVertCamOffset: { value: floats._VertCameraOffset ?? 0.0 },
      uBlendMode: { value: blendMode },
      uUseFresnel: { value: kw.has('_USE_FRESNEL') || (floats._UseFresnel ?? 0) > 0.5 ? 1.0 : 0.0 },
      uFresnelColor: { value: fresnelCol },
      uFresnelParams: { value: new THREE.Vector3(floats._FresnelBias ?? 0.0, Math.max(floats._FresnelPower ?? 1.0, 0.1), floats._FresnelFlip ?? 0.0) },
      uFresnelAffectOpacity: { value: floats._FresnelAffectOpacity ?? 1.0 },
      uIgnoreVColor: { value: floats._DisableParticleInstanceColor ?? 0.0 },
      uBlendIgnoreVColor: { value: floats._DisableBlendParticleInstanceColor ?? 1.0 },
      uGlowEnabled: sharedUniforms.uGlowEnabled,
      uSceneDepthTex: sharedUniforms.uSceneDepthTex || { value: dummyTex },
      uUseSceneDepth: sharedUniforms.uUseSceneDepth || { value: 0.0 },
      uIsOrtho: sharedUniforms.uIsOrtho || { value: 0.0 },
      uProjZ: sharedUniforms.uProjZ || { value: new THREE.Vector2(-1, -0.1) },
      uUseSoftBlend: { value: (kw.has('_USE_SOFTBLEND') || (floats._UseSoftBlend ?? 0) > 0.5) ? 1.0 : 0.0 },
      uSoftDistance: { value: Math.max(floats._SoftDistance ?? 1.0, 1e-4) },
      uSoftBias: { value: floats._SoftBias ?? 0.0 },
      uUsePolarUv: { value: (kw.has('_USE_POLAR_UV') || (floats._UsePolarUV ?? 0) > 0.5) ? 1.0 : 0.0 },
      uUseScreenUv: { value: (kw.has('_USE_SCREENUV') || (floats._UseScreenUV ?? 0) > 0.5) ? 1.0 : 0.0 },
      uUsePosYAsScreenV: { value: floats._UsePosYAsScreenV ?? 0.0 },
      uScreenUvUseDepth: { value: floats._ScreenUVUseDepth ?? 1.0 },
      uLocalPivotSpace: { value: floats._LocalPivortSpace ?? 0.0 },
      uUseAlphaTest: { value: (kw.has('_ALPHATEST_ON') || kw.has('_USE_CUTOFF') || (floats._UseCutOff ?? 0) > 0.5) ? 1.0 : 0.0 },
      uVfxAlphaCutoff: { value: floats._Cutoff ?? floats._AlphaCutoff ?? 0.5 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uVertCamOffset;
      uniform float uIsOrtho;
      varying vec2 vUv;
      varying vec2 vUv1;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec4 vVColor;
      varying vec4 vClipPos;
      varying float vViewZ;
      varying vec3 vOriginWorldPos;
      varying float vProjRatio;
      varying float vNearPlane;
      #ifdef HAS_VFX_UV1
        attribute vec2 uv1;
      #endif

      void main() {
        // Warfarin A[9] converts UV to Unity bottom-up before transform, then Q7z1 flips back!
        vUv = vec2(uv.x, 1.0 - uv.y);
        #ifdef HAS_VFX_UV1
          vUv1 = vec2(uv1.x, 1.0 - uv1.y);
        #else
          vUv1 = vUv;
        #endif
        #if defined(USE_COLOR_ALPHA)
          vVColor = color;
        #elif defined(USE_COLOR)
          vVColor = vec4(color, 1.0);
        #else
          vVColor = vec4(1.0);
        #endif
        vec3 objectNormal = vec3(normal);
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vec3 camDir = cameraPosition - wp.xyz;
        float distCam = length(camDir);
        if (distCam > 1e-4) {
          wp.xyz += (camDir / distCam) * (uVertCamOffset + 0.001);
        }
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vOriginWorldPos = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vProjRatio = projectionMatrix[1][1] / max(abs(projectionMatrix[0][0]), 1e-5);
        vNearPlane = uIsOrtho > 0.5
          ? (projectionMatrix[3][2] + 1.0) / projectionMatrix[2][2]
          : projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
        vec4 viewPos = viewMatrix * wp;
        vViewZ = viewPos.z;
        vClipPos = projectionMatrix * viewPos;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uMainTex;
      uniform vec4 uMainST;
      uniform vec4 uMainW;
      uniform vec4 uMainRot;
      uniform vec4 uMainSpeed;
      uniform float uMainAsAlpha;
      uniform float uMainUseDist;
      uniform sampler2D uMaskTex;
      uniform vec4 uMaskST;
      uniform vec4 uMaskW;
      uniform vec4 uMaskRot;
      uniform vec4 uMaskSpeed;
      uniform float uMaskAsAlpha;
      uniform float uHasMask;
      uniform sampler2D uBlendTex;
      uniform vec4 uBlendST;
      uniform vec4 uBlendW;
      uniform vec4 uBlendRot;
      uniform vec4 uBlendSpeed;
      uniform float uBlendUseDist;
      uniform float uHasBlend;
      uniform vec4 uBlendTint;
      uniform sampler2D uDistTex;
      uniform vec4 uDistST;
      uniform vec4 uDistW;
      uniform vec4 uDistRot;
      uniform vec4 uDistSpeed;
      uniform vec2 uDistInt;
      uniform float uDistIsNorm;
      uniform float uBiDisturb;
      uniform float uHasDist;
      uniform vec4 uTintColor;
      uniform vec2 uTintParams;
      uniform float uBlendMode;
      uniform float uUseFresnel;
      uniform vec4 uFresnelColor;
      uniform vec3 uFresnelParams;
      uniform float uFresnelAffectOpacity;
      uniform float uIgnoreVColor;
      uniform float uBlendIgnoreVColor;
      uniform float uGlowEnabled;
      uniform sampler2D uSceneDepthTex;
      uniform float uUseSceneDepth;
      uniform float uIsOrtho;
      uniform vec2 uProjZ;
      uniform float uUseSoftBlend;
      uniform float uSoftDistance;
      uniform float uSoftBias;
      uniform float uUsePolarUv;
      uniform float uUseScreenUv;
      uniform float uUsePosYAsScreenV;
      uniform float uScreenUvUseDepth;
      uniform float uLocalPivotSpace;
      uniform float uUseAlphaTest;
      uniform float uVfxAlphaCutoff;

      varying vec2 vUv;
      varying vec2 vUv1;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec4 vVColor;
      varying vec4 vClipPos;
      varying float vViewZ;
      varying vec3 vOriginWorldPos;
      varying float vProjRatio;
      varying float vNearPlane;

      vec2 evalPolarUv() {
        if (uUsePolarUv <= 0.5) return vec2(0.0);
        vec2 d = vUv - 0.5;
        float r = d.x / (abs(d.y) > 1e-5 ? d.y : 1e-5);
        float ar = abs(r);
        bool lt1 = ar < 1.0;
        float t = lt1 ? ar : 1.0 / ar;
        float t2 = t * t;
        float poly = (0.087293 * t2 - 0.301895) * t2 + 1.0;
        float ang = lt1 ? poly * t : 1.570796 - poly * t;
        ang = r < 0.0 ? -ang : ang;
        if (d.y < 0.0) ang += (d.x >= 0.0 ? 3.141593 : -3.141593);
        return vec2((ang + 3.141593) * 0.159155, 2.0 * sqrt(dot(d, d)));
      }

      vec2 evalScreenUv() {
        if (uUseScreenUv <= 0.5) return vec2(0.0);
        vec2 ndc = vClipPos.xy / max(abs(vClipPos.w), 1e-5);
        vec2 s = vec2(ndc.x, -ndc.y) - 0.5 * abs(vec2(dFdx(ndc.x), dFdy(ndc.y)));
        s.y /= max(vProjRatio, 1e-5);
        vec2 localScreen = (viewMatrix * vec4(vWorldPos - vOriginWorldPos, 0.0)).xy;
        s = mix(s, localScreen, uLocalPivotSpace);
        float v = uUsePosYAsScreenV != 0.0 ? vWorldPos.y : s.y;
        float depth = max(-(viewMatrix * vec4(vOriginWorldPos, 1.0)).z - vNearPlane, 1.0);
        return mix(1.0, depth, uScreenUvUseDepth) * vec2(s.x, v);
      }

      vec2 transformUv(vec4 w, vec4 rot, vec4 st, vec4 speed, vec2 polarUv, vec2 screenUv) {
        vec2 u = w.x * vUv + w.y * vUv1 + w.z * polarUv + w.w * screenUv + speed.xy * uTime - 0.5;
        u = vec2(u.x * rot.x + u.y * rot.z, u.x * rot.y + u.y * rot.w) + 0.5;
        return u * st.xy + st.zw;
      }

      vec4 sampleUnity2D(sampler2D t, vec2 uv) {
        return texture2D(t, vec2(uv.x, 1.0 - uv.y));
      }

      vec4 applyAsAlpha(vec4 c, float asAlpha) {
        return mix(c, vec4(1.0, 1.0, 1.0, c.r), asAlpha);
      }

      void main() {
        vec2 polarUv = evalPolarUv();
        vec2 screenUv = evalScreenUv();
        vec2 dist = vec2(0.0);
        if (uHasDist > 0.5) {
          vec2 dUv = transformUv(uDistW, uDistRot, uDistST, uDistSpeed, polarUv, screenUv);
          vec4 dS = sampleUnity2D(uDistTex, dUv);
          float ds = dS.x * (1.0 + uBiDisturb) - uBiDisturb;
          dist = uDistIsNorm > 0.5
            ? (vec2(ds * dS.a, dS.y) * 2.0 - 1.0) * uDistInt.x
            : ds * uDistInt;
        }

        vec4 baseTint = (uIgnoreVColor > 0.5 ? vec4(1.0) : vVColor) * uTintColor * vec4(vec3(uTintParams.x), uTintParams.y);
        vec2 mUv = transformUv(uMainW, uMainRot, uMainST, uMainSpeed, polarUv, screenUv) + dist * uMainUseDist;
        vec4 mS = applyAsAlpha(sampleUnity2D(uMainTex, mUv), uMainAsAlpha);
        vec4 col = baseTint * mS;

        if (uHasMask > 0.5) {
          vec2 kUv = transformUv(uMaskW, uMaskRot, uMaskST, uMaskSpeed, polarUv, screenUv);
          vec4 kS = applyAsAlpha(sampleUnity2D(uMaskTex, kUv), uMaskAsAlpha);
          col *= kS;
        }

        vec3 rgb = col.rgb;
        float a = col.a;

        // Exact Warfarin A[12] BlendTex overlay (provides feathery silver/white inner ink streaks even on black ink!)
        if (uHasBlend > 0.5) {
          vec2 bUv = transformUv(uBlendW, uBlendRot, uBlendST, uBlendSpeed, polarUv, screenUv) + dist * uBlendUseDist;
          vec4 bS = sampleUnity2D(uBlendTex, bUv);
          vec4 bMult = mix(vVColor, vec4(1.0), uBlendIgnoreVColor) * uBlendTint;
          float bMask = clamp(bMult.a * (col.a + bS.a), 0.0, 1.0);
          float glowGain = uBlendMode > 0.5 ? mix(0.35, 1.0, uGlowEnabled) : 1.0;
          rgb += bMask * bS.rgb * bMult.rgb * glowGain;
        }

        if (uUseFresnel > 0.5) {
          a = clamp(a, 0.0, 1.0);
          vec3 Nv = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fPow = pow(clamp(dot(V, Nv) + uFresnelParams.x, 0.0, 1.0), uFresnelParams.y);
          float F = mix(1.0 - fPow, fPow, uFresnelParams.z);
          rgb = mix(rgb, uFresnelColor.rgb, F * uFresnelColor.a);
          a *= mix(1.0, F, uFresnelAffectOpacity);
        }

        if (uUseSoftBlend > 0.5 && uUseSceneDepth > 0.5) {
          vec2 dUv = (vClipPos.xy / max(vClipPos.w, 1e-5)) * 0.5 + 0.5;
          if (dUv.x >= 0.0 && dUv.x <= 1.0 && dUv.y >= 0.0 && dUv.y <= 1.0) {
            float rawD = texture2D(uSceneDepthTex, dUv).x * 2.0 - 1.0;
            float sceneZ = uIsOrtho > 0.5
              ? (rawD - uProjZ.y) / uProjZ.x
              : uProjZ.y / (rawD + uProjZ.x);
            float softFade = clamp((abs(sceneZ) - abs(vViewZ) + uSoftBias) / max(uSoftDistance, 1e-4), 0.0, 1.0);
            a *= softFade;
          }
        }

        a = clamp(a, 0.0, 1.0);
        if (uUseAlphaTest > 0.5 && a < uVfxAlphaCutoff) discard;
        rgb = clamp(rgb, 0.0, 100.0);
        // Warfarin Q2et output: Mode 0 = Premul (rgb * a, a), Mode 1 = Additive (rgb * a, 0.0)
        gl_FragColor = vec4(rgb * a, 1.0);
        ${ENDFIELD_TONEMAP_GLSL}
        #include <colorspace_fragment>
        gl_FragColor.a = clamp(a * max(1.0 - uBlendMode, 0.0), 0.0, 1.0);
      }
    `,
    side: floats._CullMode === 2 ? THREE.FrontSide : (floats._CullMode === 1 ? THREE.BackSide : THREE.DoubleSide),
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    premultipliedAlpha: true,
  });

  mat.userData = { ...extras, isVfx: true };
  return mat;
}
