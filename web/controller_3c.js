/**
 * Arknights: Endfield Top-Down 3C & Locomotion Controller
 * Replicates AC_chr_0036_jsspsi.controller gait state thresholds [0.2, 0.8, 1.2, 1.8]
 * and CharacterAnimExtraData smoothing with pure Desktop PC follow-cursor / click-to-move / arrow keys.
 */

export function dampScalar(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(dt, 0)));
}

export function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function dampAngle(current, target, lambda, dt) {
  const diff = normalizeAngle(target - current);
  return current + diff * (1 - Math.exp(-lambda * Math.max(dt, 0)));
}

export class TopDown3CController {
  constructor() {
    this.vx = 0;
    this.vz = 0;
    this.roll = 0;
    this.gaitMag = 0;
    this.camLeadX = 0;
    this.camLeadZ = 0;
    this.engineCfg = {
      speedThresholds: [0.2, 0.8, 1.2, 1.8],
      strafeAngleSmoothSpeed: 0.25,
      strafeMagnitudeSmoothSpeed: 0.10,
      turnRate: 22.0,
    };
  }

  configureEngine(ctrlSpec) {
    if (!ctrlSpec || typeof ctrlSpec !== 'object') return;
    if (Array.isArray(ctrlSpec.speedThresholds) && ctrlSpec.speedThresholds.length >= 4) {
      this.engineCfg.speedThresholds = ctrlSpec.speedThresholds.slice();
    }
    if (Number.isFinite(ctrlSpec.strafeAngleSmoothSpeed)) {
      this.engineCfg.strafeAngleSmoothSpeed = ctrlSpec.strafeAngleSmoothSpeed;
    }
    if (Number.isFinite(ctrlSpec.strafeMagnitudeSmoothSpeed)) {
      this.engineCfg.strafeMagnitudeSmoothSpeed = ctrlSpec.strafeMagnitudeSmoothSpeed;
    }
  }

  reset() {
    this.vx = 0;
    this.vz = 0;
    this.roll = 0;
    this.gaitMag = 0;
    this.camLeadX = 0;
    this.camLeadZ = 0;
  }

  /**
   * Slide movement safely along non-walkable walls instead of halting or bouncing cleanly.
   */
  moveWithSlide(curX, curZ, dx, dz, isWalkable, snapWalkable) {
    if (Math.abs(dx) + Math.abs(dz) < 1e-7) {
      return { x: curX, z: curZ, step: 0 };
    }
    const tx = curX + dx;
    const tz = curZ + dz;
    if (isWalkable(tx, tz)) {
      return { x: tx, z: tz, step: Math.hypot(dx, dz) };
    }

    // Try independent X and Z axis slides (standard Unity CharacterController / Quake SlideMove)
    let bestX = curX;
    let bestZ = curZ;
    let bestGain = 0;

    if (Math.abs(dx) > 1e-6 && isWalkable(curX + dx, curZ)) {
      bestX = curX + dx;
      bestZ = curZ;
      bestGain = Math.abs(dx);
    }
    if (Math.abs(dz) > 1e-6 && isWalkable(curX, curZ + dz)) {
      const gainZ = Math.abs(dz);
      if (gainZ > bestGain) {
        bestX = curX;
        bestZ = curZ + dz;
        bestGain = gainZ;
      }
    }

    // Subtle 45-degree diagonal wall slide probe when pushing directly at slanted edges
    if (bestGain < 1e-5) {
      const stepLen = Math.hypot(dx, dz);
      const baseAng = Math.atan2(dx, dz);
      for (const offset of [0.55, -0.55, 1.05, -1.05]) {
        const ang = baseAng + offset;
        const px = curX + Math.sin(ang) * stepLen * 0.72;
        const pz = curZ + Math.cos(ang) * stepLen * 0.72;
        if (isWalkable(px, pz)) {
          bestX = px;
          bestZ = pz;
          bestGain = stepLen * 0.72;
          break;
        }
      }
    }

    if (bestGain > 1e-5) {
      return { x: bestX, z: bestZ, step: Math.hypot(bestX - curX, bestZ - curZ) };
    }

    const safe = snapWalkable(curX, curZ);
    return { x: safe.x, z: safe.z, step: 0 };
  }

  /**
   * Compute crisp arcade-grade desired velocity, yaw turn, gait weights (walk/run/sprint), and slide step.
   */
  step(mw, modelRoot, dtSec, { stickToWorldDir, isWalkable, snapWalkable, sampleStrideSpeed }) {
    const walkClip = mw.walkMotion;
    const runClip = mw.runMotion;
    const sprintClip = mw.sprintMotion || runClip;

    // 1. Speed Tiers: Run by default (~4.85 m/s), gentle analog pull walks (~1.8 m/s), Right-Hold/Shift sprints (~6.9 m/s)
    const walkBaseSpeed = Math.max((walkClip?.strideProfile?.avgVel || 1.35) * 1.25, 1.75) * mw.speedMult;
    const runBaseSpeed = Math.max((runClip?.strideProfile?.avgVel || 4.15) * 1.15, 4.85) * mw.speedMult;
    const sprintBaseSpeed = sprintClip
      ? Math.max((sprintClip.strideProfile?.avgVel || 6.1) * 1.12, 6.95) * mw.speedMult
      : runBaseSpeed * 1.42;

    // 2. Waypoint Lookahead String-Pulling for smooth Click-to-Move curves
    const wps = mw.waypoints;
    while (wps.length > 1) {
      const wd = Math.hypot(wps[0].x - modelRoot.position.x, wps[0].z - modelRoot.position.z);
      if (wd < 0.62) wps.shift();
      else break;
    }

    // Determine desired input vector (Arrow keys / Follow-Cursor hold / A* Click-to-Move)
    let hasInput = false;
    let dirX = Math.sin(mw.yaw || 0);
    let dirZ = Math.cos(mw.yaw || 0);
    let analogMag = 1.0;
    let arrivalStopDist = 0;

    if (mw.steering && mw.moveVec?.active && Math.hypot(mw.moveVec.dx || 0, mw.moveVec.dz || 0) > 0.01) {
      const len = Math.hypot(mw.moveVec.dx, mw.moveVec.dz);
      dirX = mw.moveVec.dx / len;
      dirZ = mw.moveVec.dz / len;
      analogMag = 1.0;
      hasInput = true;
    } else if (mw.steering && mw.cursorSteer?.active) {
      const dx = (mw.cursorSteer.x ?? modelRoot.position.x) - modelRoot.position.x;
      const dz = (mw.cursorSteer.z ?? modelRoot.position.z) - modelRoot.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= 0.16) {
        dirX = dx / dist;
        dirZ = dz / dist;
        // Smoothly decelerate from Run -> Walk -> Idle as cursor approaches character
        analogMag = dist < 0.90 ? Math.min(1.0, Math.max(0.18, (dist - 0.16) / 0.74)) : 1.0;
        hasInput = true;
      }
    } else if (mw.moving) {
      const activeTarget = wps.length ? wps[0] : mw.targetPos;
      const dx = activeTarget.x - modelRoot.position.x;
      const dz = activeTarget.z - modelRoot.position.z;
      const dist = Math.hypot(dx, dz);
      const isFinal = wps.length <= 1;
      if (isFinal && dist < 0.09) {
        wps.length = 0;
        mw.moving = false;
        mw.sprintLatch = false;
      } else if (dist >= 1e-4) {
        dirX = dx / dist;
        dirZ = dz / dist;
        hasInput = true;
        if (isFinal) {
          arrivalStopDist = dist;
          const brakeR = mw.sprinting ? 0.52 : 0.30;
          analogMag = dist < brakeR ? Math.max(0.32, dist / brakeR) : 1.0;
        }
      }
    }

    // 3. Stamina & Sprint
    const wantsSprint = !mw.skillState
      && (mw.sprintHeld || mw.sprintKeyHeld || mw.sprintLatch)
      && (hasInput || mw.currentSpeed > 0.4);
    mw.sprinting = Boolean(wantsSprint && !mw.exhausted && mw.stamina > 0);
    if (mw.sprinting) {
      mw.stamina = Math.max(0, mw.stamina - 18.0 * dtSec);
      mw.regenDelay = 0.42;
      if (mw.stamina <= 0.01) {
        mw.stamina = 0;
        mw.exhausted = true;
        mw.sprintLatch = false;
        mw.sprinting = false;
      }
    } else {
      if (mw.regenDelay > 0) {
        mw.regenDelay = Math.max(0, mw.regenDelay - dtSec);
      } else if (mw.stamina < mw.maxStamina) {
        mw.stamina = Math.min(mw.maxStamina, mw.stamina + (hasInput ? 18.0 : 32.0) * dtSec);
      }
      if (mw.exhausted && mw.stamina >= 18) {
        mw.exhausted = false;
      }
    }

    // If skill currently controls full pose (not movement-cancelled yet), taper residual velocity cleanly
    if (mw.skillState) {
      this.vx = dampScalar(this.vx, 0, 26, dtSec);
      this.vz = dampScalar(this.vz, 0, 26, dtSec);
      this.roll = dampScalar(this.roll, 0, 22, dtSec);
      this.gaitMag = dampScalar(this.gaitMag, 0, 22, dtSec);
      mw.currentSpeed = Math.hypot(this.vx, this.vz);
      return;
    }

    // 4. Target Velocity (Zero turn-stop penalty! Crisp acceleration & snappy release)
    let targetSpeed = 0;
    if (hasInput) {
      if (mw.sprinting) {
        targetSpeed = sprintBaseSpeed;
      } else if (analogMag < 0.45) {
        targetSpeed = walkBaseSpeed * (0.65 + (analogMag / 0.45) * 0.45);
      } else {
        targetSpeed = runBaseSpeed * analogMag;
      }
    }

    const targetVx = hasInput ? dirX * targetSpeed : 0;
    const targetVz = hasInput ? dirZ * targetSpeed : 0;
    const responseLambda = hasInput ? 24.0 : 21.0;

    this.vx = dampScalar(this.vx, targetVx, responseLambda, dtSec);
    this.vz = dampScalar(this.vz, targetVz, responseLambda, dtSec);
    mw.currentSpeed = Math.hypot(this.vx, this.vz);

    if (!hasInput && mw.currentSpeed < 0.03) {
      this.vx = 0;
      this.vz = 0;
      mw.currentSpeed = 0;
    }

    // Prevent overshooting final click-to-move point
    let stepDx = this.vx * dtSec;
    let stepDz = this.vz * dtSec;
    if (arrivalStopDist > 0) {
      const stepLen = Math.hypot(stepDx, stepDz);
      if (stepLen > arrivalStopDist) {
        const s = arrivalStopDist / stepLen;
        stepDx *= s;
        stepDz *= s;
      }
    }

    // 5. Capsule Wall-Sliding Displacement
    let actualStep = 0;
    if (Math.hypot(stepDx, stepDz) > 1e-6) {
      const moved = this.moveWithSlide(
        modelRoot.position.x,
        modelRoot.position.z,
        stepDx,
        stepDz,
        isWalkable,
        snapWalkable
      );
      modelRoot.position.x = moved.x;
      modelRoot.position.z = moved.z;
      actualStep = moved.step;
    }

    // 6. Fluid Angular Orientation (CharacterAnimExtraData strafeAngleSmoothSpeed) + Agile Banking Lean
    let angVel = 0;
    const turnLambda = Math.max(18.0, 5.2 / Math.max(this.engineCfg.strafeAngleSmoothSpeed || 0.25, 0.08));
    if (hasInput && Math.hypot(dirX, dirZ) > 1e-3) {
      const desiredYaw = Math.atan2(dirX, dirZ);
      const prevYaw = mw.yaw || 0;
      mw.yaw = dampAngle(prevYaw, desiredYaw, turnLambda, dtSec);
      const deltaYaw = normalizeAngle(mw.yaw - prevYaw);
      angVel = dtSec > 1e-4 ? deltaYaw / dtSec : 0;
    }
    const targetRoll = hasInput && mw.currentSpeed > 1.2
      ? Math.max(-0.095, Math.min(0.095, -angVel * 0.016))
      : 0;
    this.roll = dampScalar(this.roll, targetRoll, 16.0, dtSec);
    modelRoot.rotation.y = mw.yaw;
    modelRoot.rotation.z = this.roll;

    // 7. 4-State Stride-Locked Gait Phase using AC_chr_0036_jsspsi [0.2, 0.8, 1.2, 1.8] & strafeMagnitudeSmoothSpeed
    const [tIdle, tWalk, tRun, tSprint] = this.engineCfg.speedThresholds;
    let rawGaitNorm = 0;
    if (mw.currentSpeed > 0.01) {
      if (mw.currentSpeed <= walkBaseSpeed) {
        rawGaitNorm = (mw.currentSpeed / Math.max(walkBaseSpeed, 0.1)) * (tWalk * 0.85);
      } else if (mw.currentSpeed <= runBaseSpeed) {
        const frac = (mw.currentSpeed - walkBaseSpeed) / Math.max(runBaseSpeed - walkBaseSpeed, 0.1);
        rawGaitNorm = tWalk * 0.85 + frac * (tRun * 1.04 - tWalk * 0.85);
      } else {
        const frac = (mw.currentSpeed - runBaseSpeed) / Math.max(sprintBaseSpeed - runBaseSpeed, 0.1);
        rawGaitNorm = tRun * 1.04 + Math.min(Math.max(frac, 0), 1.1) * (tSprint * 1.07 - tRun * 1.04);
      }
    }
    const magLambda = hasInput
      ? Math.min(24.0, Math.max(12.0, 1.4 / Math.max(this.engineCfg.strafeMagnitudeSmoothSpeed || 0.10, 0.04)))
      : 18.0;
    this.gaitMag = dampScalar(this.gaitMag, rawGaitNorm, magLambda, dtSec);
    if (!hasInput && this.gaitMag < 0.015) this.gaitMag = 0;

    const smooth01 = (a, b, x) => {
      const u = Math.min(Math.max((x - a) / Math.max(b - a, 1e-4), 0), 1);
      return u * u * (3 - 2 * u);
    };
    mw.blend = smooth01(tIdle * 0.45, tIdle * 2.2, this.gaitMag);
    mw.gaitBlend = smooth01(tWalk, tRun, this.gaitMag);
    mw.sprintBlend = sprintClip && sprintClip !== runClip
      ? smooth01(tRun + (tSprint - tRun) * 0.35, tSprint, this.gaitMag)
      : 0;

    const dWalk = sampleStrideSpeed(walkClip, mw.gaitPhase) * (walkClip?.duration || 1.067);
    const dRun = runClip ? sampleStrideSpeed(runClip, mw.gaitPhase) * runClip.duration : dWalk;
    const dSprint = sprintClip ? sampleStrideSpeed(sprintClip, mw.gaitPhase) * sprintClip.duration : dRun;
    const disp1 = dWalk + (dRun - dWalk) * mw.gaitBlend;
    const dispPerCycle = Math.max(disp1 + (dSprint - disp1) * mw.sprintBlend, 0.35);

    if (actualStep > 1e-5) {
      mw.gaitPhase = (mw.gaitPhase + actualStep / dispPerCycle) % 1.0;
    } else if (hasInput && mw.currentSpeed < 0.25) {
      mw.gaitPhase = (mw.gaitPhase + dtSec * 0.7) % 1.0;
    }
    mw.walkTime = mw.gaitPhase * (walkClip?.duration || 1);
    mw.runTime = mw.gaitPhase * (runClip?.duration || 1);
    mw.sprintTime = mw.gaitPhase * (sprintClip?.duration || 1);
  }
}
