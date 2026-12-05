import * as THREE from 'three';

/**
 * Real-time MagicaBoneCloth + MagicaCapsuleCollider secondary bone physics solver
 * driven directly by Endfield's serialized chr_0036_jsspsi_uimodel physics config.
 *
 * Pipeline per frame (matching Unity MagicaCloth2):
 *   Animation Mixer / Scrub -> snapshot animated local/world bone targets ->
 *   Verlet integration (drag + gravity + breeze) ->
 *   Pose restoration (restoreRotation / restoreRotation2) ->
 *   Segment length & angle clamp constraints ->
 *   Capsule collider pushout ->
 *   Write back local bone quaternions.
 */
export class MagicaClothSolver {
  constructor(physicsConfig, bonesByName) {
    this.config = physicsConfig || { colliders: {}, cloths: [] };
    this.bonesByName = bonesByName;
    this.enabled = true;
    this.windStrength = 0.12;
    this.time = 0;

    this.colliders = new Map(); // id -> collider runtime
    this.chains = [];           // flat list of chain systems

    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vC = new THREE.Vector3();
    this._vDir = new THREE.Vector3();
    this._vTargetDir = new THREE.Vector3();
    this._vRestDir = new THREE.Vector3();
    this._qA = new THREE.Quaternion();
    this._qB = new THREE.Quaternion();
    this._qParentInv = new THREE.Quaternion();
    this._m4 = new THREE.Matrix4();

    this._build();
  }

  _build() {
    // 1. Build 13 MagicaCapsuleColliders
    for (const [cid, c] of Object.entries(this.config.colliders || {})) {
      const bone = this.bonesByName.get(c.bone);
      if (!bone) continue;
      // Axis: 0 = X, 1 = Y, 2 = Z (half-length along local axis from center)
      const halfLen = Math.max(0, Number(c.length || 0));
      const axisVec = new THREE.Vector3(
        c.axis === 0 ? 1 : 0,
        c.axis === 1 ? 1 : 0,
        c.axis === 2 ? 1 : 0
      );
      const center = new THREE.Vector3(c.center[0], c.center[1], c.center[2]);
      const localA = center.clone().addScaledVector(axisVec, -halfLen);
      const localB = center.clone().addScaledVector(axisVec, halfLen);

      this.colliders.set(cid, {
        id: cid,
        name: c.name,
        bone,
        localA,
        localB,
        rA: Number(c.startRadius || 0.04),
        rB: Number(c.endRadius || 0.04),
        worldA: new THREE.Vector3(),
        worldB: new THREE.Vector3(),
        enabled: c.enabled !== false,
      });
    }

    // 2. Build 12 MagicaBoneCloth systems (each split into parent->child chains)
    for (const cloth of this.config.cloths || []) {
      if (!cloth.enabled || !Array.isArray(cloth.nodes) || cloth.nodes.length === 0) continue;

      const nodeMap = new Map();
      const particles = [];
      for (const n of cloth.nodes) {
        const bone = this.bonesByName.get(n.bone);
        if (!bone) continue;
        bone.updateWorldMatrix(true, false);
        const worldPos = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
        const p = {
          index: n.index,
          bone,
          parentIndex: n.parentIndex,
          parentParticle: null,
          depth: THREE.MathUtils.clamp(Number(n.depth || 0), 0, 1),
          isRoot: n.parentIndex < 0,
          restLocalPos: bone.position.clone(),
          restLocalQuat: bone.quaternion.clone(),
          restLength: 0.06,
          // Simulation state in world space
          pos: worldPos.clone(),
          prevPos: worldPos.clone(),
          targetPos: worldPos.clone(),
          targetLocalQuat: bone.quaternion.clone(),
          targetWorldPos: worldPos.clone(),
          parentRestChildDirLocal: new THREE.Vector3(0, -1, 0),
        };
        nodeMap.set(n.index, p);
        particles.push(p);
      }

      // Link parent particles & compute exact rest bone lengths and parent-space child direction
      for (const p of particles) {
        if (p.parentIndex >= 0 && nodeMap.has(p.parentIndex)) {
          p.parentParticle = nodeMap.get(p.parentIndex);
          const parentWorld = new THREE.Vector3().setFromMatrixPosition(p.parentParticle.bone.matrixWorld);
          const childWorld = new THREE.Vector3().setFromMatrixPosition(p.bone.matrixWorld);
          const dist = parentWorld.distanceTo(childWorld);
          p.restLength = Math.max(dist, 0.005);
          p.parentRestChildDirLocal.copy(p.bone.position).normalize();
          if (p.parentRestChildDirLocal.lengthSq() < 1e-6) {
            p.parentRestChildDirLocal.set(1, 0, 0);
          }
        }
      }

      // Topological sort (roots first -> children) so FK / parent constraints run cleanly
      particles.sort((a, b) => a.depth - b.depth || a.index - b.index);

      const cp = cloth.params || {};
      const clothColliders = (cloth.colliders || [])
        .map((id) => this.colliders.get(String(id)))
        .filter(Boolean);

      // Name classification for wind sensitivity & stability tuning
      const isHair = cloth.name.includes('Hair');
      const isSkirt = cloth.name.includes('Skirt');
      const isTail = cloth.name.includes('Tail');
      const isWing = cloth.name.includes('Wing');

      this.chains.push({
        name: cloth.name,
        particles,
        colliders: clothColliders,
        drag: Array.isArray(cp.drag) ? cp.drag : [0.03, 0.045],
        gravity: Number(cp.gravity || 0),
        gravityDir: new THREE.Vector3(
          cp.gravityDir?.[0] ?? 0,
          cp.gravityDir?.[1] ?? -1,
          cp.gravityDir?.[2] ?? 0
        ).normalize(),
        restoreRot: Array.isArray(cp.restoreRotation) ? cp.restoreRotation : [0.04, 0.015],
        restoreRot2: Array.isArray(cp.restoreRotation2) ? cp.restoreRotation2 : [0.3, 0.18],
        radius: Array.isArray(cp.radius) ? cp.radius : [0.005, 0.025],
        limitAngle: Array.isArray(cp.limitAngle) ? cp.limitAngle : [35, 60],
        useCollision: cp.useCollision !== false,
        windScale: isHair ? 1.0 : isSkirt ? 0.55 : isTail ? 0.75 : isWing ? 0.8 : 0.65,
        phaseSeed: (this.chains.length * 1.37) % (Math.PI * 2),
      });
    }
  }

  /** Snap all physics particles cleanly to the current animated pose (call after seek or clip load). */
  reset(rootObject) {
    if (rootObject) rootObject.updateMatrixWorld(true);
    for (const chain of this.chains) {
      for (const p of chain.particles) {
        p.bone.updateWorldMatrix(true, false);
        p.pos.setFromMatrixPosition(p.bone.matrixWorld);
        p.prevPos.copy(p.pos);
        p.targetPos.copy(p.pos);
        p.targetLocalQuat.copy(p.bone.quaternion);
      }
    }
  }

  /**
   * Step cloth & hair simulation after animation clip evaluation.
   * Note: `rootObject` should have already had animation mixer/tracks applied for this frame.
   */
  step(rootObject, dtSec) {
    if (!this.enabled || this.chains.length === 0 || !rootObject) return;

    const dt = THREE.MathUtils.clamp(dtSec, 0.001, 1 / 30);
    this.time += dt;

    // 1. Update world matrix from animation pose & snapshot animated bone targets
    rootObject.updateMatrixWorld(true);

    for (const col of this.colliders.values()) {
      if (!col.enabled) continue;
      col.bone.updateWorldMatrix(true, false);
      col.worldA.copy(col.localA).applyMatrix4(col.bone.matrixWorld);
      col.worldB.copy(col.localB).applyMatrix4(col.bone.matrixWorld);
    }

    for (const chain of this.chains) {
      for (const p of chain.particles) {
        p.targetLocalQuat.copy(p.bone.quaternion);
        p.targetPos.setFromMatrixPosition(p.bone.matrixWorld);
      }
    }

    // 2. Run 2 Verlet + constraint substeps for silky, jitter-free stability
    const substeps = 2;
    const subDt = dt / substeps;
    const subDtSq = subDt * subDt;

    for (let stepIdx = 0; stepIdx < substeps; stepIdx++) {
      for (const chain of this.chains) {
        const ps = chain.particles;
        const windAmp = this.windStrength * chain.windScale;

        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          if (p.isRoot || !p.parentParticle) {
            p.pos.copy(p.targetPos);
            p.prevPos.copy(p.targetPos);
            continue;
          }

          const d = p.depth;
          const drag = THREE.MathUtils.lerp(chain.drag[0], chain.drag[1], d);
          const damping = THREE.MathUtils.clamp(1.0 - drag * 2.2, 0.78, 0.96);

          // Verlet velocity
          this._vA.subVectors(p.pos, p.prevPos).multiplyScalar(damping);
          // Clamp max per-step displacement so fast cuts/teleports never explode
          const maxStep = 0.045;
          if (this._vA.lengthSq() > maxStep * maxStep) {
            this._vA.setLength(maxStep);
          }

          p.prevPos.copy(p.pos);
          p.pos.add(this._vA);

          // Gentle gravity + subtle studio breeze (multi-frequency organic flutter)
          if (chain.gravity > 0.001) {
            p.pos.addScaledVector(chain.gravityDir, chain.gravity * subDtSq);
          }
          if (windAmp > 0.001) {
            const ph = this.time * 2.15 + chain.phaseSeed + d * 2.4;
            const wx = (Math.sin(ph) * 0.65 + Math.cos(ph * 1.73 + 0.8) * 0.35) * windAmp * d;
            const wz = (Math.cos(ph * 0.88 + 1.2) * 0.6 + Math.sin(ph * 2.1) * 0.4) * windAmp * d;
            const wy = Math.sin(ph * 1.4) * windAmp * 0.18 * d;
            p.pos.x += wx * subDt;
            p.pos.y += wy * subDt;
            p.pos.z += wz * subDt;
          }

          // Pose restoration force toward animated targetPos (scales cleanly with MagicaCloth restoreRotation)
          const r1 = THREE.MathUtils.lerp(chain.restoreRot[0], chain.restoreRot[1], d);
          const r2 = THREE.MathUtils.lerp(chain.restoreRot2[0], chain.restoreRot2[1], d);
          const stiffness = THREE.MathUtils.clamp(0.16 + r1 * 1.8 + r2 * 0.55, 0.12, 0.78);
          p.pos.lerp(p.targetPos, stiffness * (subDt * 60.0) * 0.35);
        }

        // Constraint & collision relaxation iterations
        for (let iter = 0; iter < 2; iter++) {
          for (let i = 0; i < ps.length; i++) {
            const p = ps[i];
            if (p.isRoot || !p.parentParticle) continue;
            const parent = p.parentParticle;

            // Preserve exact segment length from parent particle
            this._vDir.subVectors(p.pos, parent.pos);
            const dist = this._vDir.length();
            if (dist > 1e-6) {
              this._vDir.multiplyScalar(p.restLength / dist);
              p.pos.copy(parent.pos).add(this._vDir);
            } else {
              p.pos.copy(p.targetPos);
            }

            // Angle clamp relative to animated target direction
            this._vTargetDir.subVectors(p.targetPos, parent.targetPos);
            if (this._vTargetDir.lengthSq() > 1e-7) {
              this._vTargetDir.normalize();
              this._vDir.subVectors(p.pos, parent.pos).normalize();
              const maxDeg = THREE.MathUtils.lerp(chain.limitAngle[0], chain.limitAngle[1], p.depth);
              const maxRad = THREE.MathUtils.degToRad(Math.min(maxDeg, 65));
              const dot = THREE.MathUtils.clamp(this._vDir.dot(this._vTargetDir), -1, 1);
              const angle = Math.acos(dot);
              if (angle > maxRad && angle > 1e-4) {
                const t = maxRad / angle;
                this._vDir.lerp(this._vTargetDir, 1.0 - t).normalize();
                p.pos.copy(parent.pos).addScaledVector(this._vDir, p.restLength);
              }
            }

            // MagicaCapsuleCollider pushout
            if (chain.useCollision && chain.colliders.length > 0) {
              const pRad = THREE.MathUtils.lerp(chain.radius[0], chain.radius[1], p.depth);
              for (let c = 0; c < chain.colliders.length; c++) {
                const col = chain.colliders[c];
                this._pushOutCapsule(p.pos, pRad, col);
              }
              // Re-enforce segment length after collider pushout
              this._vDir.subVectors(p.pos, parent.pos);
              const d2 = this._vDir.length();
              if (d2 > 1e-6) {
                p.pos.copy(parent.pos).addScaledVector(this._vDir, p.restLength / d2);
              }
            }
          }
        }
      }
    }

    // 3. Apply solved world bone directions back onto local bone quaternions (parent -> child order)
    const rotatedParents = new Set();
    for (const chain of this.chains) {
      const ps = chain.particles;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        if (p.isRoot || !p.parentParticle) continue;
        const parent = p.parentParticle;
        const parentBone = parent.bone;
        if (rotatedParents.has(parentBone)) continue;
        rotatedParents.add(parentBone);

        // Current world orientation of parent bone's parent
        if (parentBone.parent) {
          parentBone.parent.updateWorldMatrix(true, false);
          this._qParentInv.setFromRotationMatrix(parentBone.parent.matrixWorld).invert();
        } else {
          this._qParentInv.identity();
        }

        // Convert solved world direction (parent.pos -> p.pos) into parentBone's parent space
        this._vDir.subVectors(p.pos, parent.pos);
        if (this._vDir.lengthSq() < 1e-8) continue;
        this._vDir.normalize().applyQuaternion(this._qParentInv).normalize();

        // Expected local direction under targetLocalQuat
        this._vRestDir.copy(p.parentRestChildDirLocal).applyQuaternion(parent.targetLocalQuat).normalize();
        this._qA.setFromUnitVectors(this._vRestDir, this._vDir);
        parentBone.quaternion.copy(parent.targetLocalQuat).premultiply(this._qA).normalize();
        parentBone.updateMatrixWorld(true);
      }
    }

    rootObject.updateMatrixWorld(true);
  }

  _pushOutCapsule(pos, particleRadius, col) {
    // Closest point on capsule segment worldA -> worldB
    this._vB.subVectors(col.worldB, col.worldA);
    const lenSq = this._vB.lengthSq();
    let t = 0;
    if (lenSq > 1e-8) {
      this._vC.subVectors(pos, col.worldA);
      t = THREE.MathUtils.clamp(this._vC.dot(this._vB) / lenSq, 0, 1);
    }
    this._vA.copy(col.worldA).addScaledVector(this._vB, t);
    const colRad = THREE.MathUtils.lerp(col.rA, col.rB, t);
    const minDist = particleRadius + colRad;

    this._vC.subVectors(pos, this._vA);
    const dSq = this._vC.lengthSq();
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq);
      if (d > 1e-6) {
        pos.copy(this._vA).addScaledVector(this._vC, minDist / d);
      } else {
        pos.copy(this._vA);
        pos.y += minDist;
      }
    }
  }
}
