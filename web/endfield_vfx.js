import * as THREE from 'three';

const VFX_VERT = /* glsl */ `
  attribute vec4 color;
  uniform float uHasVertexColor;
  varying vec2 vUv;
  varying vec4 vVertColor;
  void main() {
    vUv = uv;
    vVertColor = uHasVertexColor > 0.5 ? color : vec4(1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VFX_FRAG = /* glsl */ `
  uniform sampler2D uMainMap;
  uniform sampler2D uMaskMap;
  uniform sampler2D uFlowMap;
  uniform sampler2D uDissolveMap;
  uniform sampler2D uBlendMap;

  uniform vec4 uMainST;
  uniform vec4 uMaskST;
  uniform vec4 uFlowST;
  uniform vec4 uDissolveST;

  uniform float uMaskOn;
  uniform float uFlowOn;
  uniform float uDissolveOn;
  uniform float uBlendOn;
  uniform float uLumaAlpha;
  uniform float uUseMainAlpha;
  uniform float uMainHasAlpha;
  uniform float uMaskHasAlpha;
  uniform float uMainInvert;
  uniform float uMultiplyMode;
  uniform float uAddMode;
  uniform float uBillboardRadial;
  uniform float uScrollFeather;
  uniform vec2 uClampMain;
  uniform vec2 uClampMask;

  uniform vec2 uUvSpeed;
  uniform vec2 uFlowSpeed;
  uniform vec2 uDissolveSpeed;
  uniform vec2 uAtlas;
  uniform vec2 uCell;

  uniform vec2 uDisturbVec;
  uniform float uMainUseDisturb;
  uniform float uMaskUseDisturb;
  uniform float uAge;
  uniform float uClip;
  uniform vec4 uTint;
  uniform vec4 uPartColor;

  varying vec2 vUv;
  varying vec4 vVertColor;

  void main() {
    vec2 baseUv = vUv;
    vec2 cellUv = baseUv;
    bool isAtlas = (uAtlas.x > 1.0 || uAtlas.y > 1.0);
    if (isAtlas) {
      vec2 pad = vec2(0.002);
      cellUv = (mix(pad, vec2(1.0) - pad, baseUv) + uCell) / uAtlas;
    }

    vec2 disturbOffset = vec2(0.0);
    if (uFlowOn > 0.5) {
      vec2 fUv = baseUv * uFlowST.xy + uFlowST.zw + uFlowSpeed * uAge;
      vec2 flowSample = texture2D(uFlowMap, fUv).rg * 2.0 - 1.0;
      disturbOffset = flowSample * clamp(uDisturbVec * 0.15, vec2(-0.18), vec2(0.18));
    }

    vec2 mUv = cellUv * uMainST.xy + uMainST.zw + uUvSpeed * uAge + disturbOffset * uMainUseDisturb;
    vec4 mainTex = texture2D(uMainMap, mUv);

    float luma = max(max(mainTex.r, mainTex.g), mainTex.b);
    float lumaMask = uMainInvert > 0.5 ? (1.0 - luma) : luma;
    float rawAlpha;
    if (uMainHasAlpha > 0.5) {
      rawAlpha = uLumaAlpha > 0.5 ? lumaMask : mainTex.a;
      if (uBillboardRadial > 0.5 && uLumaAlpha < 0.5) {
        // Strip low alpha border haze (e.g. 20/255 corner tint in dark smoke sheets)
        rawAlpha = max(0.0, (rawAlpha - 0.08) / 0.92);
      }
    } else if (uUseMainAlpha < 0.5 && uMaskOn > 0.5) {
      // Color-only RGB texture (e.g. ultskill_scroll) driven by _MaskTex
      rawAlpha = 1.0;
    } else {
      rawAlpha = uMainInvert > 0.5 ? max(0.0, (lumaMask - 0.36) / 0.64) : lumaMask;
    }
    if (!isAtlas) {
      if (uClampMain.x > 0.5) {
        rawAlpha *= smoothstep(0.002, 0.008, mUv.x) * (1.0 - smoothstep(0.992, 0.998, mUv.x));
      }
      if (uClampMain.y > 0.5) {
        rawAlpha *= smoothstep(0.002, 0.008, mUv.y) * (1.0 - smoothstep(0.992, 0.998, mUv.y));
      }
    } else {
      if (uClampMain.x > 0.5 && (mUv.x < 0.0 || mUv.x > 1.0)) rawAlpha = 0.0;
      if (uClampMain.y > 0.5 && (mUv.y < 0.0 || mUv.y > 1.0)) rawAlpha = 0.0;
    }

    float maskVal = 1.0;
    if (uMaskOn > 0.5) {
      vec2 effMaskST = (isAtlas && abs(uMaskST.x - uAtlas.x) < 0.25 && abs(uMaskST.y - uAtlas.y) < 0.25) ? vec2(1.0) : uMaskST.xy;
      vec2 kUv = baseUv * effMaskST + uMaskST.zw + disturbOffset * uMaskUseDisturb;
      vec4 msk = texture2D(uMaskMap, kUv);
      float mLuma = max(max(msk.r, msk.g), msk.b);
      maskVal = clamp(uMaskHasAlpha > 0.5 ? msk.a : mLuma, 0.0, 1.0);
      if (uClampMask.x > 0.5) {
        maskVal *= smoothstep(0.002, 0.008, kUv.x) * (1.0 - smoothstep(0.992, 0.998, kUv.x));
      }
      if (uClampMask.y > 0.5) {
        maskVal *= smoothstep(0.002, 0.008, kUv.y) * (1.0 - smoothstep(0.992, 0.998, kUv.y));
      }
    }

    if (uBillboardRadial > 0.5) {
      maskVal *= smoothstep(0.50, 0.35, length(baseUv - vec2(0.5)));
    }
    if (uScrollFeather > 0.5) {
      maskVal *= smoothstep(0.0, 0.14, baseUv.x) * (1.0 - smoothstep(0.86, 1.0, baseUv.x))
               * smoothstep(0.0, 0.12, baseUv.y) * (1.0 - smoothstep(0.88, 1.0, baseUv.y));
    }

    float dissolveEdge = 1.0;
    if (uDissolveOn > 0.5 && uClip > 0.005) {
      vec2 dUv = baseUv * uDissolveST.xy + uDissolveST.zw + uDissolveSpeed * uAge;
      float grain = texture2D(uDissolveMap, dUv).r;
      float soft = 0.14;
      float thresh = clamp(uClip, 0.0, 1.0) * (1.0 + soft * 2.0) - soft;
      dissolveEdge = smoothstep(thresh - soft, thresh + soft, grain);
    }

    vec3 texRgb = mainTex.rgb;
    if (uBlendOn > 0.5) {
      vec4 sec = texture2D(uBlendMap, mUv);
      texRgb = mix(texRgb, max(texRgb, sec.rgb * 0.65), 0.45);
    }

    vec4 tint = uTint * uPartColor * vVertColor;
    float alpha = clamp(rawAlpha * maskVal * dissolveEdge * tint.a, 0.0, 1.0);
    if (alpha < 0.006) discard;

    // Tone-compress HDR Endfield tints smoothly with warm core roll-off on bright floors
    vec3 hdrRgb = texRgb * tint.rgb;
    float hdrPeak = max(max(hdrRgb.r, hdrRgb.g), hdrRgb.b);
    vec3 ldrRgb = hdrRgb / (1.0 + max(hdrPeak - 1.0, 0.0) * 0.55);
    ldrRgb = mix(ldrRgb, vec3(1.0, 0.96, 0.85), smoothstep(2.0, 14.0, hdrPeak) * 0.35);
    ldrRgb = clamp(ldrRgb, 0.0, 1.0);

    if (uMultiplyMode > 0.5) {
      // Multiply blend: dst * gl_FragColor.rgb — ink strokes darken courtyard, empty areas pass 1.0
      vec3 inkColor = clamp(ldrRgb * 0.85, 0.02, 0.98);
      gl_FragColor = vec4(mix(vec3(1.0), inkColor, alpha), 1.0);
    } else if (uAddMode > 0.5) {
      // Additive glow/highlight blend: One / One — black (0,0,0) corners add exact zero without grey halo
      gl_FragColor = vec4(ldrRgb * alpha * 0.68, alpha);
    } else {
      // Endfield standard One / OneMinusSrcAlpha premultiplied layer
      gl_FragColor = vec4(ldrRgb * alpha, alpha);
    }
  }
`;

function evalCurve(curve, u, seed = 0.5) {
  if (!curve) return 1.0;
  if (curve.mode === 1 && Array.isArray(curve.samples) && curve.samples.length > 0) {
    const arr = curve.samples;
    const t = Math.max(0, Math.min(1, u)) * (arr.length - 1);
    const i0 = Math.floor(t);
    const i1 = Math.min(arr.length - 1, i0 + 1);
    const f = t - i0;
    return arr[i0] * (1 - f) + arr[i1] * f;
  }
  if (curve.mode === 3) {
    return (curve.v0 ?? 1) + ((curve.v1 ?? 1) - (curve.v0 ?? 1)) * seed;
  }
  return curve.v0 ?? 1.0;
}

function evalGradient(grad, u) {
  if (!grad) return [1, 1, 1, 1];
  const t = Math.max(0, Math.min(1, u));
  const cks = grad.colorKeys || [[0, 1, 1, 1]];
  const aks = grad.alphaKeys || [[0, 1]];
  let r = cks[0][1], g = cks[0][2], b = cks[0][3];
  for (let i = 1; i < cks.length; i++) {
    if (t <= cks[i][0] || i === cks.length - 1) {
      const t0 = cks[i - 1][0], t1 = cks[i][0];
      const f = t1 > t0 ? Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) : 1;
      r = cks[i - 1][1] + (cks[i][1] - cks[i - 1][1]) * f;
      g = cks[i - 1][2] + (cks[i][2] - cks[i - 1][2]) * f;
      b = cks[i - 1][3] + (cks[i][3] - cks[i - 1][3]) * f;
      break;
    }
  }
  let a = aks[0][1];
  for (let i = 1; i < aks.length; i++) {
    if (t <= aks[i][0] || i === aks.length - 1) {
      const t0 = aks[i - 1][0], t1 = aks[i][0];
      const f = t1 > t0 ? Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) : 1;
      a = aks[i - 1][1] + (aks[i][1] - aks[i - 1][1]) * f;
      break;
    }
  }
  return [r, g, b, a];
}

function prng(seed) {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function flipGeoUvY(geo) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, 1.0 - uv.getY(i));
  }
  uv.needsUpdate = true;
  return geo;
}

function sampleEmissionDir(shape, seed) {
  if (!shape || !shape.enabled) {
    return new THREE.Vector3(0, 0, 1);
  }
  const t = shape.type ?? 4;
  const ang = prng(seed + 3) * Math.PI * 2;
  if (t === 0) {
    // Sphere
    const z = prng(seed + 4) * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    return new THREE.Vector3(r * Math.cos(ang), r * Math.sin(ang), z);
  }
  if (t === 8) {
    // Circle in local XY
    return new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
  }
  // Cone (type 4), Hemisphere (type 2), Box (type 5): emit around local +Z
  const maxCone = Math.min(88, Math.max(0, shape.angle ?? 25)) * Math.PI / 180;
  const coneA = prng(seed + 4) * maxCone;
  const sinC = Math.sin(coneA);
  return new THREE.Vector3(sinC * Math.cos(ang), sinC * Math.sin(ang), Math.cos(coneA));
}

function sampleAnimVec(tGrid, vals, t, isQuat = false) {
  const n = tGrid.length;
  if (!n || !vals || !vals.length) return null;
  if (t <= tGrid[0]) return vals[0];
  if (t >= tGrid[n - 1]) return vals[n - 1];
  let lo = 0;
  for (let i = 0; i < n - 1; i++) {
    if (t >= tGrid[i] && t <= tGrid[i + 1]) { lo = i; break; }
  }
  const hi = Math.min(n - 1, lo + 1);
  const dt = tGrid[hi] - tGrid[lo];
  const f = dt > 1e-6 ? (t - tGrid[lo]) / dt : 0;
  const a = vals[lo], b = vals[hi];
  if (isQuat) {
    const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const s = dot < 0 ? -1 : 1;
    const x = a[0] + (b[0] * s - a[0]) * f;
    const y = a[1] + (b[1] * s - a[1]) * f;
    const z = a[2] + (b[2] * s - a[2]) * f;
    const w = a[3] + (b[3] * s - a[3]) * f;
    const len = Math.hypot(x, y, z, w) || 1;
    return [x / len, y / len, z / len, w / len];
  }
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export class EndfieldVfxEngine {
  constructor(parentGroup, baseUrl = '/textures/vfx_jsspsi') {
    this.parentGroup = parentGroup;
    this.baseUrl = String(baseUrl || '/textures/vfx_jsspsi').replace(/\/+$/, '');
    this.pack = null;
    this.ready = false;
    this.loadingPromise = null;
    this._loadSeq = 0;
    this.loadedAssets = 0;
    this.totalAssets = 0;
    this.lastError = null;
    this.onProgress = null;
    this.textures = new Map();
    this.geometries = new Map();
    this.activeInstances = [];
    this.scheduledEvents = [];
    this.whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.whiteTex.needsUpdate = true;

    this._tmpQuatHostInv = new THREE.Quaternion();
    this._tmpQuatWorld = new THREE.Quaternion();
    this._tmpMat = new THREE.Matrix4();
    this._tmpVecY = new THREE.Vector3();
    this._tmpVecX = new THREE.Vector3();
    this._tmpVecZ = new THREE.Vector3();
    this._tmpCamDir = new THREE.Vector3();
    this._tmpCamUp = new THREE.Vector3();

    this.geometries.set('__billboard__', flipGeoUvY(new THREE.PlaneGeometry(1, 1)));
    const hPlane = flipGeoUvY(new THREE.PlaneGeometry(1, 1));
    hPlane.rotateX(-Math.PI / 2);
    this.geometries.set('__horiz__', hPlane);
  }

  getProgress() {
    return {
      ready: this.ready,
      loading: Boolean(this.loadingPromise && !this.ready),
      baseUrl: this.baseUrl,
      loaded: this.loadedAssets,
      total: this.totalAssets,
      error: this.lastError ? String(this.lastError.message || this.lastError) : null,
    };
  }

  _emitProgress() {
    if (typeof this.onProgress === 'function') {
      try {
        this.onProgress(this.getProgress());
      } catch (_) {
        // ignore observer errors
      }
    }
  }

  async setBaseUrl(nextBaseUrl) {
    const clean = String(nextBaseUrl || '/textures/vfx_jsspsi').replace(/\/+$/, '');
    if (clean === this.baseUrl && this.ready) return this.pack;
    if (clean === this.baseUrl && this.loadingPromise) return this.loadingPromise;
    this._loadSeq++;
    this.clear();
    for (const tex of this.textures.values()) tex.dispose?.();
    this.textures.clear();
    for (const [k, geo] of this.geometries.entries()) {
      if (k !== '__billboard__' && k !== '__horiz__') geo.dispose?.();
    }
    for (const k of [...this.geometries.keys()]) {
      if (k !== '__billboard__' && k !== '__horiz__') this.geometries.delete(k);
    }
    this.baseUrl = clean;
    this.pack = null;
    this.ready = false;
    this.loadingPromise = null;
    this.loadedAssets = 0;
    this.totalAssets = 0;
    this.lastError = null;
    this._emitProgress();
    return this.load();
  }

  async load() {
    if (this.ready && this.pack) return this.pack;
    if (this.loadingPromise) return this.loadingPromise;
    const mySeq = this._loadSeq;
    const baseUrl = this.baseUrl;
    this.lastError = null;
    this.loadedAssets = 0;
    this.totalAssets = 0;
    this._emitProgress();

    this.loadingPromise = (async () => {
      try {
        const res = await fetch(`${baseUrl}/pack.json?v=58`);
        if (mySeq !== this._loadSeq) return null;
        if (!res.ok) throw new Error(`VFX pack HTTP ${res.status}`);
        const pack = await res.json();
        if (mySeq !== this._loadSeq) return null;
        this.pack = pack;

        const texFiles = new Map();
        const meshFiles = new Set();
        for (const prefab of Object.values(pack.prefabs || {})) {
          for (const em of prefab.emitters || []) {
            if (em.mesh) meshFiles.add(em.mesh);
            const tex = em.mat?.tex || {};
            for (const [slot, fn] of Object.entries(tex)) {
              if (!texFiles.has(fn)) {
                texFiles.set(fn, slot === '_MainTex' || slot === '_BlendTex');
              }
            }
          }
        }

        const tm = pack?.texMeta || {};
        const toWrap = (w) => (w === 1 ? THREE.ClampToEdgeWrapping : (w === 2 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping));
        const loader = new THREE.TextureLoader();

        const tasks = [
          ...Array.from(texFiles.entries()).map(([fn, isSrgb]) => async () => {
            if (mySeq !== this._loadSeq) return;
            try {
              const tex = await loader.loadAsync(`${baseUrl}/tex/${fn}?v=58`);
              if (mySeq !== this._loadSeq) {
                tex.dispose?.();
                return;
              }
              const wrap = tm[fn]?.wrap || [0, 0];
              tex.flipY = false;
              tex.wrapS = toWrap(wrap[0]);
              tex.wrapT = toWrap(wrap[1]);
              tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
              tex.needsUpdate = true;
              this.textures.set(fn, tex);
            } catch (_) {
              // ignore individual missing tex
            }
          }),
          ...Array.from(meshFiles).map((fn) => async () => {
            if (mySeq !== this._loadSeq) return;
            try {
              const mr = await fetch(`${baseUrl}/meshes/${fn}?v=58`);
              if (mySeq !== this._loadSeq || !mr.ok) return;
              const md = await mr.json();
              if (mySeq !== this._loadSeq) return;
              const geo = new THREE.BufferGeometry();
              geo.setAttribute('position', new THREE.Float32BufferAttribute(md.p, 3));
              geo.setAttribute('uv', new THREE.Float32BufferAttribute(md.u, 2));
              if (Array.isArray(md.c) && md.c.length === (md.p.length / 3) * 4) {
                geo.setAttribute('color', new THREE.Float32BufferAttribute(md.c, 4));
                geo.userData.hasVertexColor = true;
              }
              geo.setIndex(md.i);
              geo.computeVertexNormals();
              geo.computeBoundingSphere();
              this.geometries.set(fn, geo);
            } catch (_) {
              // ignore individual missing mesh
            }
          }),
        ];

        this.totalAssets = tasks.length;
        this.loadedAssets = 0;
        this._emitProgress();

        // Bounded concurrency avoids choking HTTP/1.1 with 250+ simultaneous requests
        let cursor = 0;
        const workerCount = Math.min(12, Math.max(1, tasks.length));
        await Promise.all(
          Array.from({ length: workerCount }, async () => {
            while (cursor < tasks.length && mySeq === this._loadSeq) {
              const idx = cursor++;
              await tasks[idx]();
              if (mySeq !== this._loadSeq) return;
              this.loadedAssets++;
              if (this.loadedAssets === this.totalAssets || this.loadedAssets % 12 === 0) {
                this._emitProgress();
              }
            }
          })
        );

        if (mySeq !== this._loadSeq) return null;
        this.ready = true;
        this._emitProgress();
        return this.pack;
      } catch (err) {
        if (mySeq === this._loadSeq) {
          console.warn('EndfieldVfxEngine load error:', err);
          this.lastError = err;
          this.loadingPromise = null;
          this._emitProgress();
        }
        return null;
      }
    })();
    return this.loadingPromise;
  }

  getEngineSpec() {
    return this.pack?.engine || null;
  }

  _tex(fn) {
    return (fn && this.textures.get(fn)) || this.whiteTex;
  }

  _buildMaterial(em, hasVertexColor, isScroll = false) {
    const m = em.mat || {};
    const tex = m.tex || {};
    const uvx = m.uvXform || {};
    const st = (slot) => uvx[slot] || [1, 1, 0, 0];
    const mc = m.mainColor || [1, 1, 1, 1];
    const sc = em.startColor || [1, 1, 1, 1];
    const rawMultiply = m.blendMode === 2 || (m.srcBlend === 2 && m.dstBlend === 0);
    const tm = this.pack?.texMeta || {};
    const mainMeta = tex._MainTex ? tm[tex._MainTex] : null;
    const maskMeta = tex._MaskTex ? tm[tex._MaskTex] : null;
    const mainWrap = mainMeta?.wrap || [0, 0];
    const maskWrap = maskMeta?.wrap || [0, 0];
    const mainHasAlpha = mainMeta ? (mainMeta.hasAlpha ? 1.0 : 0.0) : 1.0;
    const maskHasAlpha = maskMeta ? (maskMeta.hasAlpha ? 1.0 : 0.0) : 1.0;
    const mainInvert = mainMeta && !mainMeta.hasAlpha && mainMeta.whiteBg ? 1.0 : 0.0;
    // Glow/white-core highlight layers tagged Multiply or AlphaBlend-without-alpha darken bright #eaf0f7 floors into mud
    const isSoftGlowOverride = (
      (rawMultiply && (
        /glow|baod|zaod|shu_002|hit_light/i.test(em.name || '') ||
        ((mc[0] + mc[1] + mc[2]) * (sc[0] + sc[1] + sc[2]) >= 1.5)
      )) ||
      (m.blendMode === 0 && !rawMultiply && mainHasAlpha < 0.5 && mainInvert < 0.5 && em.renderMode !== 4 &&
        (/glow|baod|zaod|shu_002|hit_light|flare|star/i.test(em.name || '') || /glow|star|hit_126/i.test(tex._MainTex || '')))
    );
    const isMultiply = rawMultiply && !isSoftGlowOverride;
    const useBlend = (m.useBlend ?? 0) > 0;
    const bt = useBlend ? (m.blendTint || [1, 1, 1, 1]) : [1, 1, 1, 1];
    const tintAlphaMul = Math.min(1.15, Math.max(0.45, m.tintColorAlpha ?? 1.0));
    const maskST = st('_MaskTex');
    const skipTiledBillboardMask = Boolean(tex._MaskTex && em.renderMode === 0 && maskST[0] >= 4 && maskST[1] >= 4);
    const isNoiseOrFlowMask = Boolean(tex._MaskTex && maskHasAlpha < 0.5 && /flow|noise/i.test(tex._MaskTex));
    const isAdditive = !isMultiply && ((m.blendMode === 1) || (isSoftGlowOverride && mainInvert < 0.5));
    // Feather all camera/ground billboards (renderMode 0 and 2) before quad edges to prevent tiled/disturbed square crops
    const billboardRadial = (em.renderMode === 0 || em.renderMode === 2) ? 1.0 : 0.0;
    // Combine base shader tint * mainColor * initial startColor cleanly
    const tintVec = new THREE.Vector4(
      (bt[0] ?? 1) * (mc[0] ?? 1) * (sc[0] ?? 1),
      (bt[1] ?? 1) * (mc[1] ?? 1) * (sc[1] ?? 1),
      (bt[2] ?? 1) * (mc[2] ?? 1) * (sc[2] ?? 1),
      (bt[3] ?? 1) * (mc[3] ?? 1) * (sc[3] ?? 1) * tintAlphaMul * ((isSoftGlowOverride && !isAdditive) ? 0.45 : 1.0),
    );

    const uniforms = {
      uMainMap: { value: this._tex(tex._MainTex) },
      uMaskMap: { value: this._tex(tex._MaskTex) },
      uFlowMap: { value: this._tex(tex._DisturbTex1) },
      uDissolveMap: { value: this._tex(tex._DissolveTex) },
      uBlendMap: { value: this._tex(tex._BlendTex) },
      uMainST: { value: new THREE.Vector4(...st('_MainTex')) },
      uMaskST: { value: new THREE.Vector4(...maskST) },
      uFlowST: { value: new THREE.Vector4(...st('_DisturbTex1')) },
      uDissolveST: { value: new THREE.Vector4(...st('_DissolveTex')) },
      uMaskOn: { value: (tex._MaskTex && !skipTiledBillboardMask && !isNoiseOrFlowMask) ? 1.0 : 0.0 },
      uFlowOn: { value: (tex._DisturbTex1 && (m.useDisturb ?? 0) > 0.1) ? 1.0 : 0.0 },
      uDissolveOn: { value: tex._DissolveTex ? 1.0 : 0.0 },
      uBlendOn: { value: (tex._BlendTex && useBlend) ? 1.0 : 0.0 },
      uLumaAlpha: { value: m.lumaAlpha ? 1.0 : 0.0 },
      uUseMainAlpha: { value: m.useMainTexAsAlpha ?? 1.0 },
      uMainHasAlpha: { value: mainHasAlpha },
      uMaskHasAlpha: { value: maskHasAlpha },
      uMainInvert: { value: mainInvert },
      uMultiplyMode: { value: isMultiply ? 1.0 : 0.0 },
      uAddMode: { value: isAdditive ? 1.0 : 0.0 },
      uBillboardRadial: { value: billboardRadial },
      uScrollFeather: { value: isScroll ? 1.0 : 0.0 },
      uClampMain: { value: new THREE.Vector2(mainWrap[0] === 1 ? 1.0 : 0.0, mainWrap[1] === 1 ? 1.0 : 0.0) },
      uClampMask: { value: new THREE.Vector2(maskWrap[0] === 1 ? 1.0 : 0.0, maskWrap[1] === 1 ? 1.0 : 0.0) },
      uHasVertexColor: { value: hasVertexColor ? 1.0 : 0.0 },
      uUvSpeed: { value: new THREE.Vector2(...(m.uvSpeed || [0, 0])) },
      uFlowSpeed: { value: new THREE.Vector2(...(m.disturbSpeed || [0.3, 0.1])) },
      uDissolveSpeed: { value: new THREE.Vector2(...(m.dissolveSpeed || [-0.2, 0.0])) },
      uAtlas: { value: new THREE.Vector2(...(em.tiles || [1, 1])) },
      uCell: { value: new THREE.Vector2(0, 0) },
      uDisturbVec: { value: new THREE.Vector2(m.disturbU ?? (m.disturbScale ?? 0), m.disturbV ?? (m.disturbScale ?? 0)) },
      uMainUseDisturb: { value: m.mainUseDisturb ?? 1.0 },
      uMaskUseDisturb: { value: m.maskUseDisturb ?? 1.0 },
      uAge: { value: 0 },
      uClip: { value: m.dissolve || 0 },
      uTint: { value: tintVec },
      uPartColor: { value: new THREE.Vector4(1, 1, 1, 1) },
    };

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VFX_VERT,
      fragmentShader: VFX_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: isMultiply ? THREE.DstColorFactor : THREE.OneFactor,
      blendDst: isMultiply ? THREE.ZeroFactor : (isAdditive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor),
    });
  }

  spawnPrefab(prefabKey, { x = 0, y = 0, z = 0, yaw = 0, scale = 1.0, attachBone = null, followBone = null, maxDuration = 2.8 } = {}) {
    const key = String(prefabKey || '').toLowerCase();
    if (
      key === 'p_fxbat_jsspsi_combo_skill_line_01' ||
      key === 'p_fxbat_jsspsi_combo_skill_line_02_hit' ||
      key === 'p_fxbat_tangtang_skill_ult_background' ||
      key === 'p_fxbat_tangtang_skill_ult_background_1'
    ) return null;
    const def = this.pack?.prefabs?.[key];
    if (!def || !this.ready || !this.parentGroup) return null;

    const PREFAB_ARENA_SCALE = {
      p_fxbat_jsspsi_attack_01_hit: 0.55,
      p_fxbat_jsspsi_attack_02_hit: 0.65,
      p_fxbat_jsspsi_attack_03_start_01_trail: 0.65,
      p_fxbat_jsspsi_attack_03_start_01_hit: 0.60,
      p_fxbat_jsspsi_attack_04_start_07_crack: 0.65,
      p_fxbat_jsspsi_attack_05_start_01_wpn: 0.65,
      p_fxbat_jsspsi_attack_05_start_02: 0.36,
      p_fxbat_jsspsi_attack_05_start_01_crack: 0.60,
      p_fxbat_jsspsi_attack_05_dash_01_wep_r: 0.45,
      p_fxbat_jsspsi_normal_skill_01_player_trail_wep_r: 0.35,
      p_fxbat_jsspsi_normal_skill_01_hit_01: 0.48,
      p_fxbat_jsspsi_normal_skill_01_buff_loop: 1.25,
      p_fxbat_jsspsi_normal_skill_02_monster_start_02: 0.55,
      p_fxbat_jsspsi_combo_skill_lingti_start_01: 0.72,
      p_fxbat_jsspsi_combo_skill_lingti_start_02_monster: 0.65,
      p_fxbat_jsspsi_combo_skill_lingti_hit: 0.55,
      p_fxbat_jsspsi_combo_skill_lingti_hit_02: 0.75,
      p_fxbat_jsspsi_combo_skill_start_01_qipan: 0.35,
      p_fxbat_jsspsi_combo_skill_new_inklong: 0.28,
      p_fxbat_jsspsi_combo_skill_new_inklong_start_01: 0.28,
      p_fxbat_jsspsi_combo_skill_new_inklong_start_01_crack: 0.55,
      p_fxbat_jsspsi_combo_skill_new_inklong_start_02_crack: 0.55,
      p_fxbat_jsspsi_combo_skill_inkkirin_01_vat: 0.55,
      p_fxbat_jsspsi_dash_trail_02: 0.28,
      p_fxbat_jsspsi_ult_scence: 0.35,
      p_fxbat_jsspsi_ult_start: 2.6,
      p_fxbat_jsspsi_ult_start_02: 3.6,
      p_fxbat_jsspsi_ultskill_start_01: 0.44,
      p_fxbat_jsspsi_ultskill_water: 0.16,
      p_fxbat_jsspsi_ultskill_end: 0.24,
      p_fxbat_jsspsi_ultskill_flowers: 0.38,
      p_fxbat_jsspsi_ultskill_flower: 0.50,
      p_fxbat_jsspsi_ultskill_scroll: 0.08,
      p_fxbat_jsspsi_ultskill_mountain: 0.012,
      p_fxbat_jsspsi_ultskill_trail_b: 0.55,
      p_fxbat_jsspsi_ultskill_trail_w: 0.55,
      // Tangtang (chr_0027_tangtang) arena scales
      p_fxbat_tangtang_attack_01_hit_01: 0.55,
      p_fxbat_tangtang_attack_03_hit_01: 0.55,
      p_fxbat_tangtang_attack_05_hit_01: 0.65,
      p_fxbat_tangtang_attack_03_start_02: 0.55,
      p_fxbat_tangtang_attack_03_wind: 0.50,
      p_fxbat_tangtang_attack_05_absorb: 0.52,
      p_fxbat_tangtang_skill_dimian: 0.45,
      p_fxbat_tangtang_skill_water_02: 0.42,
      p_fxbat_tangtang_skill_tornado_loop: 0.72,
      p_fxbat_tangtang_skill_tornado_out: 0.48,
      p_fxbat_tangtang_combo_skill_trail_01: 0.55,
      p_fxbat_tangtang_battle_combo_skill_start_01: 0.35,
      p_fxbat_tangtang_battle_combo_skill_start_01_hand_03: 0.24,
      p_fxbat_tangtang_combo_skill_water_03_start_hit: 0.48,
      p_fxbat_tangtang_combo_skill_water_05: 0.14,
      p_fxbat_tangtang_skill_ult_fazhen_kuo: 0.45,
      p_fxbat_tangtang_ultskill_live_start: 0.35,
      p_fxbat_tangtang_ultskill_live_loop: 0.26,
      p_fxbat_tangtang_ultskill_live_loop_1: 0.35,
      p_fxbat_tangtang_ultskill_live_loop_2: 0.55,
      p_fxbat_tangtang_ultskill_live_loop_countdown: 0.28,
      p_fxbat_tangtang_ultskill_live_loop_countdown_end: 0.28,
      p_fxbat_tangtang_ultskill_live_end_high: 0.28,
      p_fxbat_tangtang_ultskill_live_end_new: 0.28,
    };
    const rootScale = scale * (PREFAB_ARENA_SCALE[key] || 1.0);
    const isWaterVortex = key === 'p_fxbat_jsspsi_ultskill_water';
    const isScroll = key.includes('ultskill_scroll');
    const isMountain = key.includes('ultskill_mountain');
    const isQipan = key.includes('start_01_qipan');

    const root = new THREE.Group();
    root.name = `efvfx_${key}`;
    if (!attachBone && !followBone) {
      const yOff = isWaterVortex ? -5.1 * rootScale : 0.0;
      root.position.set(x, y + yOff, z);
      root.rotation.y = yaw;
    }
    root.scale.setScalar(rootScale);

    // Build authentic Unity child Transform hierarchy
    const nodeObjs = [];
    const nodeCumScale = [];
    const safeScl = (s) => (Math.abs(s) < 1e-3 ? (s < 0 ? -1e-3 : 1e-3) : s);
    for (let ni = 0; ni < (def.nodes || []).length; ni++) {
      const n = def.nodes[ni];
      const obj = new THREE.Group();
      obj.name = n.name;
      let px = n.pos[0], py = n.pos[1], pz = n.pos[2];
      let sx = n.scl[0], sy = n.scl[1], sz = n.scl[2];
      if (isScroll && ni > 0) {
        px *= 0.65;
        pz *= 0.65;
        py *= 0.50;
      } else if (isMountain && ni > 0) {
        px = Math.max(-220, Math.min(220, px));
        pz = Math.max(-220, Math.min(220, pz));
        py = Math.max(0, Math.min(65, py));
        sx = Math.sign(sx || 1) * Math.min(Math.abs(sx), 650);
        sy = Math.sign(sy || 1) * Math.min(Math.abs(sy), 650);
        sz = Math.sign(sz || 1) * Math.min(Math.abs(sz), 650);
      }
      obj.position.set(px, py, pz);
      obj.quaternion.set(n.rot[0], n.rot[1], n.rot[2], n.rot[3]);
      obj.scale.set(safeScl(sx), safeScl(sy), safeScl(sz));
      const pCum = (n.parent >= 0 && nodeCumScale[n.parent]) ? nodeCumScale[n.parent] : [1, 1, 1];
      nodeCumScale.push([
        pCum[0] * Math.abs(safeScl(sx)),
        pCum[1] * Math.abs(safeScl(sy)),
        pCum[2] * Math.abs(safeScl(sz)),
      ]);
      if (n.parent >= 0 && nodeObjs[n.parent]) {
        nodeObjs[n.parent].add(obj);
      } else {
        root.add(obj);
      }
      nodeObjs.push(obj);
    }

    const particles = [];
    let longestEnd = 0.6;

    for (let ei = 0; ei < (def.emitters || []).length; ei++) {
      const em = def.emitters[ei];
      // Skip screen-space refraction/distortion passes, volume cubes (diban_*), opaque black dash domes (ring_b2), or backdrop planes
      if (/niuqu|refract|distort|heidi|^bei_|^diban_|^ring_b2/i.test(em.name || '') || !em.mat?.tex?._MainTex) continue;
      if (isQipan && /glow001/i.test(em.name || '')) continue;
      if (isScroll && /\((11|22|33|44|55|66|77|88)\)$/.test((em.name || '').trim())) continue;
      // combo_skill_new_inklong is a static rest-pose dragon rig; dragon-body tuxi cones & spikes already spawn on dragon_body via new_inklong_start_01
      if (key === 'p_fxbat_jsspsi_combo_skill_new_inklong' && /tuxi|shou_001|qiu_00|trail_001|trail_002|guangci_001_mo/i.test(em.name || '')) continue;

      const sxPeak = em.sizeX?.mode === 1 && em.sizeX.samples?.length
        ? Math.max(...em.sizeX.samples)
        : Math.max(em.sizeX?.v0 || 1, em.sizeX?.v1 || 1);
      const syPeak = em.size3D && em.sizeY
        ? (em.sizeY.mode === 1 && em.sizeY.samples?.length ? Math.max(...em.sizeY.samples) : Math.max(em.sizeY.v0 || 1, em.sizeY.v1 || 1))
        : sxPeak;
      const host = nodeObjs[em.nodeIdx] || root;
      // Unity scalingMode: 0=Hierarchy (full ancestor chain), 1=Local (own node.scl only), 2=Shape (unscaled)
      const cScl = nodeCumScale[em.nodeIdx] || [1, 1, 1];
      const sMode = em.scalingMode ?? 0;
      const nScl = (em.nodeIdx >= 0 && nodeObjs[em.nodeIdx])
        ? [Math.abs(host.scale.x), Math.abs(host.scale.y), Math.abs(host.scale.z)]
        : [1, 1, 1];
      const effScl = sMode === 1 ? nScl : (sMode === 2 ? [1, 1, 1] : cScl);
      const compScl = sMode === 1
        ? [
            nScl[0] / Math.max(cScl[0], 1e-4),
            nScl[1] / Math.max(cScl[1], 1e-4),
            nScl[2] / Math.max(cScl[2], 1e-4),
          ]
        : (sMode === 2
          ? [1 / Math.max(cScl[0], 1e-4), 1 / Math.max(cScl[1], 1e-4), 1 / Math.max(cScl[2], 1e-4)]
          : [1, 1, 1]);
      // Filter cutscene sky/backdrop mega-planes and towering pillars by effective world extent
      const maxNodeScl = Math.max(effScl[0], effScl[1], effScl[2]);
      const estQuadDiam = Math.max(sxPeak, syPeak) * maxNodeScl * rootScale;
      const nodePosY = Math.abs(host.position?.y || 0);
      // Lay large ground-level camera billboards flat on the floor so they never bisect y=0 with a straight bottom edge
      const flattenWaterBillboard = em.renderMode === 0 && !attachBone && (
        (isWaterVortex && sxPeak >= 10.0) ||
        (nodePosY < 1.2 && estQuadDiam >= 3.5 && /glow|baod|kuo/i.test(em.name || ''))
      );
      const effRenderMode = flattenWaterBillboard ? 2 : em.renderMode;

      const geo = effRenderMode === 4
        ? this.geometries.get(em.mesh)
        : (effRenderMode === 2 ? this.geometries.get('__horiz__') : this.geometries.get('__billboard__'));
      if (!geo) continue;

      if (effRenderMode !== 4) {
        const quadMax = isWaterVortex ? 110.0 : 16.0;
        if (estQuadDiam > quadMax) continue;
        // Skip ultra-thin high-stretch needles and huge ground-clipping billboard clouds
        if (effRenderMode === 1 && sxPeak < 0.05 && Math.abs(em.lengthScale ?? 2) > 10.0) continue;
        if (effRenderMode === 0 && /yun/i.test(em.name || '') && sxPeak * maxNodeScl * rootScale > 5.0) continue;
      } else {
        const meshDiam = (geo.boundingSphere?.radius || 1.0) * 2.0;
        const meshMax = (isWaterVortex || isScroll || isMountain || isQipan) ? 60.0 : 22.0;
        if (meshDiam * sxPeak * maxNodeScl * rootScale > meshMax) continue;
        if (/yun/i.test(em.name || '') && sxPeak * maxNodeScl > 50.0) continue;
      }

      const emEff = flattenWaterBillboard ? { ...em, renderMode: 2 } : em;
      const hasVC = Boolean(geo.userData?.hasVertexColor);
      const spdPeak = em.speed?.mode === 1 && em.speed.samples?.length
        ? Math.max(...em.speed.samples.map(Math.abs))
        : Math.max(Math.abs(em.speed?.v0 || 0), Math.abs(em.speed?.v1 || 0));
      const maxP = Math.max(1, em.maxParticles ?? 1000);
      const isStaticMesh = effRenderMode === 4 && spdPeak < 0.15 && !em.shape?.enabled;
      const burstTimes = (em.bursts || []).map((b) => b[0]);
      const hasDistinctStagger = burstTimes.length > 1 && (Math.max(...burstTimes) - Math.min(...burstTimes)) >= 0.08;
      const spawnCap = isStaticMesh
        ? (hasDistinctStagger ? Math.min(maxP, burstTimes.length) : Math.min(maxP, 1))
        : Math.min(18, maxP);
      const births = [];
      const delay = em.delay || 0;
      for (const [bt, count] of em.bursts || []) {
        const cap = isStaticMesh ? 1 : Math.min(count, spawnCap);
        for (let k = 0; k < cap && births.length < spawnCap; k++) births.push(delay + bt);
      }
      if (!isStaticMesh && (em.rate || 0) > 0 && births.length < spawnCap) {
        const emitDur = Math.min(em.duration || 0.8, 1.4);
        const step = Math.max(1 / Math.min(em.rate, 24), 0.045);
        for (let t = 0; t < emitDur && births.length < spawnCap; t += step) {
          births.push(delay + t);
        }
      }
      if (!births.length) births.push(delay);

      for (let pi = 0; pi < births.length; pi++) {
        const seed = (ei + 1) * 97 + (pi + 1) * 31;
        const life = Math.max(0.08, Math.min(4.2, evalCurve(em.life, 0, prng(seed + 1))));
        longestEnd = Math.max(longestEnd, births[pi] + life);
        const mat = this._buildMaterial(emEff, hasVC, isScroll);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = mat.uniforms.uMultiplyMode.value > 0.5 ? 22 : (mat.uniforms.uAddMode.value > 0.5 ? 25 : 24);
        host.add(mesh);

        const spd = evalCurve(em.speed, 0, prng(seed + 2));
        const rad0 = (em.shape?.enabled ? (em.shape?.radius || 0.15) : 0) * prng(seed + 5);
        const dir = sampleEmissionDir(em.shape, seed);

        const sx = evalCurve(em.sizeX, 0, prng(seed + 6));
        const sy = em.size3D && em.sizeY ? evalCurve(em.sizeY, 0, prng(seed + 7)) : sx;
        const sz = em.size3D && em.sizeZ ? evalCurve(em.sizeZ, 0, prng(seed + 8)) : sx;

        const rx0 = em.rot3D ? evalCurve(em.rotX, 0, prng(seed + 9)) : 0;
        const ry0 = em.rot3D ? -evalCurve(em.rotY, 0, prng(seed + 10)) : 0;
        const rz0 = -evalCurve(em.rotZ, 0, prng(seed + 11));

        particles.push({
          em: emEff,
          host,
          mesh,
          mat,
          birth: births[pi],
          life,
          seed,
          dir,
          spd,
          rad0,
          compScl,
          baseScale: [sx * compScl[0], sy * compScl[1], sz * compScl[2]],
          baseRot: [rx0, ry0, rz0],
        });
      }
    }

    if (!particles.length) return null;

    if (attachBone) {
      // Attach directly or follow world transform of bone in update()
      attachBone.add(root);
    } else {
      this.parentGroup.add(root);
    }

    const inst = {
      root,
      nodeObjs,
      followBone: followBone || null,
      anim: def.anim || null,
      particles,
      age: 0,
      maxLife: Math.min(maxDuration, longestEnd + 0.08),
    };
    this.activeInstances.push(inst);
    return inst;
  }

  scheduleSkillEvents(skillKey, { x, y, z, targetX = null, targetZ = null, yaw, getBone = null, getDragonBone = null, getRootPos = null } = {}) {
    const spec = this.pack?.engine?.skills?.[skillKey];
    if (!spec || !this.ready) return 0;
    let count = 0;
    for (const ev of spec.vfxEvents || []) {
      if (ev.prefab === 'p_fxbat_jsspsi_combo_skill_line_01' || ev.prefab === 'p_fxbat_jsspsi_combo_skill_line_02_hit') continue;
      if (!this.pack?.prefabs?.[ev.prefab]) continue;
      this.scheduledEvents.push({
        prefab: ev.prefab,
        triggerAt: ev.startSec || 0,
        dur: Math.max(0.4, (ev.endSec || 0) - (ev.startSec || 0)),
        elapsed: 0,
        fired: false,
        mount: ev.mount,
        x,
        y,
        z,
        targetX: targetX ?? x,
        targetZ: targetZ ?? z,
        yaw,
        offsetPos: ev.offsetPos || [0, 0, 0],
        scale: ev.scale?.[0] || 1.0,
        getBone,
        getDragonBone,
        getRootPos,
      });
      count++;
    }
    return count;
  }

  cancelScheduled() {
    this.scheduledEvents.length = 0;
  }

  clear() {
    this.scheduledEvents.length = 0;
    for (const inst of this.activeInstances) {
      inst.root.removeFromParent();
      for (const p of inst.particles) p.mat.dispose();
    }
    this.activeInstances.length = 0;
  }

  update(dtSec, camera = null) {
    if (!this.ready) return;

    // 1. Fire timeline-scheduled Endfield VFX prefabs
    for (let i = this.scheduledEvents.length - 1; i >= 0; i--) {
      const ev = this.scheduledEvents[i];
      ev.elapsed += dtSec;
      if (ev.elapsed >= ev.triggerAt) {
        const bone = (ev.mount === 'wep_R' || ev.mount === 'wep_L') ? ev.getBone?.(ev.mount) : null;
        const dragonBone = (ev.mount === 'dragon_head' || ev.mount === 'dragon_body')
          ? (ev.getDragonBone?.(ev.mount === 'dragon_head' ? 'head_base_F_a_01_jnt' : 'body_F_basert_a_01_jnt') || null)
          : null;
        const curRoot = (ev.mount === 'root' && ev.triggerAt > 0 && ev.getRootPos) ? ev.getRootPos() : null;
        const rootX = Number.isFinite(curRoot?.x) ? curRoot.x : ev.x;
        const rootY = Number.isFinite(curRoot?.y) ? curRoot.y : ev.y;
        const rootZ = Number.isFinite(curRoot?.z) ? curRoot.z : ev.z;
        const ox = ev.offsetPos[0] || 0;
        const oy = ev.offsetPos[1] || 0;
        const oz = ev.offsetPos[2] || 0;
        const cosY = Math.cos(ev.yaw), sinY = Math.sin(ev.yaw);
        const isTargetMount = (ev.mount === 'target' || ev.mount === 'forward' || ev.mount === 'dragon_head' || ev.mount === 'dragon_body');
        const baseX = isTargetMount ? ev.targetX : rootX;
        const baseY = isTargetMount ? ev.y : rootY;
        const baseZ = isTargetMount ? ev.targetZ : rootZ;
        const wx = baseX + ox * cosY + oz * sinY;
        const wz = baseZ - ox * sinY + oz * cosY;
        this.spawnPrefab(ev.prefab, {
          x: wx,
          y: baseY + oy,
          z: wz,
          yaw: ev.yaw,
          scale: ev.scale,
          attachBone: bone,
          followBone: dragonBone,
          maxDuration: Math.max(2.8, (ev.dur || 2.8) + 1.0),
        });
        this.scheduledEvents.splice(i, 1);
      }
    }

    // 2. Step active Unity ParticleSystems & custom shaders
    for (let i = this.activeInstances.length - 1; i >= 0; i--) {
      const inst = this.activeInstances[i];
      inst.age += dtSec;
      if (inst.age >= inst.maxLife) {
        inst.root.removeFromParent();
        for (const p of inst.particles) p.mat.dispose();
        this.activeInstances.splice(i, 1);
        continue;
      }

      if (inst.followBone) {
        inst.followBone.getWorldPosition(inst.root.position);
        inst.followBone.getWorldQuaternion(inst.root.quaternion);
      }

      if (camera) {
        camera.getWorldDirection(this._tmpCamDir).negate();
        this._tmpCamUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      }
      if (inst.anim && inst.anim.tracks && inst.nodeObjs) {
        const at = Math.min(inst.anim.dur || 1, inst.age);
        const tGrid = inst.anim.t || [];
        for (const [nKey, trk] of Object.entries(inst.anim.tracks)) {
          const obj = inst.nodeObjs[Number(nKey)];
          if (!obj) continue;
          if (trk.pos) {
            const p = sampleAnimVec(tGrid, trk.pos, at, false);
            if (p) obj.position.set(p[0], p[1], p[2]);
          }
          if (trk.rot) {
            const q = sampleAnimVec(tGrid, trk.rot, at, true);
            if (q) obj.quaternion.set(q[0], q[1], q[2], q[3]);
          } else if (trk.euler) {
            const e = sampleAnimVec(tGrid, trk.euler, at, false);
            if (e) {
              const d2r = Math.PI / 180;
              obj.rotation.set(e[0] * d2r, e[1] * d2r, e[2] * d2r, 'YXZ');
            }
          }
          if (trk.scl) {
            const s = sampleAnimVec(tGrid, trk.scl, at, false);
            if (s) obj.scale.set(
              Math.abs(s[0]) < 1e-3 ? 1e-3 : s[0],
              Math.abs(s[1]) < 1e-3 ? 1e-3 : s[1],
              Math.abs(s[2]) < 1e-3 ? 1e-3 : s[2],
            );
          }
        }
      }
      inst.root.updateMatrixWorld(true);

      for (const p of inst.particles) {
        const pAge = inst.age - p.birth;
        if (pAge < 0 || pAge >= p.life) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.visible = true;
        const u = pAge / p.life;
        const em = p.em;

        const d = p.rad0 + p.spd * pAge;
        const cs = p.compScl;
        p.mesh.position.set(p.dir.x * d * cs[0], p.dir.y * d * cs[1], p.dir.z * d * cs[2]);

        const sMul = em.sizeCurve ? evalCurve(em.sizeCurve, u, 0.5) : 1.0;
        if (em.renderMode === 1) {
          // Stretched billboard streak: size3D already carries streak length in baseScale[1]
          const lenFactor = Math.abs(em.lengthScale ?? 2.0);
          const w = em.size3D ? p.baseScale[0] * sMul * 0.65 : p.baseScale[0] * sMul;
          const l = em.size3D
            ? p.baseScale[1] * sMul * Math.min(1.5, Math.max(1.0, lenFactor * 0.25))
            : p.baseScale[0] * sMul * Math.min(8.0, Math.max(1.0, lenFactor));
          p.mesh.scale.set(w, l, p.baseScale[2] * sMul);
        } else {
          p.mesh.scale.set(p.baseScale[0] * sMul, p.baseScale[1] * sMul, p.baseScale[2] * sMul);
        }

        if (em.renderMode === 0 && camera) {
          p.host.getWorldQuaternion(this._tmpQuatHostInv).invert();
          p.mesh.quaternion.copy(this._tmpQuatHostInv).multiply(camera.quaternion);
          p.mesh.rotateZ(p.baseRot[2] - (em.rotOverLife || 0) * pAge);
        } else if (em.renderMode === 1 && camera) {
          p.host.getWorldQuaternion(this._tmpQuatWorld);
          this._tmpVecY.copy(p.dir).applyQuaternion(this._tmpQuatWorld).normalize();
          if ((em.lengthScale ?? 1) < 0) this._tmpVecY.negate();
          this._tmpVecX.crossVectors(this._tmpVecY, this._tmpCamDir);
          if (this._tmpVecX.lengthSq() < 1e-5) {
            this._tmpVecX.crossVectors(this._tmpVecY, this._tmpCamUp);
          }
          if (this._tmpVecX.lengthSq() < 1e-5) this._tmpVecX.set(1, 0, 0);
          this._tmpVecX.normalize();
          this._tmpVecZ.crossVectors(this._tmpVecX, this._tmpVecY).normalize();
          this._tmpMat.makeBasis(this._tmpVecX, this._tmpVecY, this._tmpVecZ);
          p.mesh.quaternion.setFromRotationMatrix(this._tmpMat);
          p.mesh.quaternion.premultiply(this._tmpQuatWorld.invert());
        } else if (em.renderMode !== 2) {
          p.mesh.rotation.set(p.baseRot[0], p.baseRot[1], p.baseRot[2] - (em.rotOverLife || 0) * pAge, 'YXZ');
        }

        const c = em.colorOverLife ? evalGradient(em.colorOverLife, u) : [1, 1, 1, 1];
        const fadeIn = Math.min(1, pAge / 0.032);
        const tailOut = u > 0.72 ? (1.0 - Math.pow((u - 0.72) / 0.28, 1.8)) : 1.0;
        const autoEnv = fadeIn * tailOut;
        p.mat.uniforms.uAge.value = pAge;
        p.mat.uniforms.uPartColor.value.set(c[0], c[1], c[2], c[3] * autoEnv);

        if (em.customDissolve && em.customDissolve.length > 0) {
          const arr = em.customDissolve;
          const ft = Math.max(0, Math.min(1, u)) * (arr.length - 1);
          const i0 = Math.floor(ft);
          const i1 = Math.min(arr.length - 1, i0 + 1);
          const frac = ft - i0;
          p.mat.uniforms.uClip.value = arr[i0] * (1 - frac) + arr[i1] * frac;
        } else {
          p.mat.uniforms.uClip.value = Math.max(em.mat?.dissolve || 0, u > 0.65 ? (u - 0.65) / 0.35 * 0.75 : 0);
        }

        const [tx, ty] = em.tiles || [1, 1];
        if (tx > 1 || ty > 1) {
          const frame = Math.min(tx * ty - 1, Math.floor(u * tx * ty));
          p.mat.uniforms.uCell.value.set(frame % tx, Math.floor(frame / tx));
        }
      }
    }
  }
}
