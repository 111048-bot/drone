import * as THREE from 'three';
import {
  ARENA,
  MOTOR_PROFILES,
  SPEED_GEARS,
  type ActiveKeys,
  type AiDifficulty,
  type FlightTuning,
  type MotorStatus,
  type ScoreStats,
  type TelemetrySnapshot,
} from '../types/drone';

export interface ImpactEvent {
  kind: 'net' | 'rim' | 'drone' | 'goal' | 'stall' | 'recover' | 'lowbat';
  intensity: number;
  detail?: string;
}

export interface DefenderState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  quaternion: THREE.Quaternion;
  rotorAngle: number;
  active: boolean;
  role: 'keeper' | 'sweeper';
  patrolPhase: number;
}

const GRAVITY = 9.81;
const AIR_DRAG_LINEAR = 0.58;
const AIR_DRAG_QUAD = 0.095;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// Pre-allocated math helpers (Zero GC inside physics loop)
const _up = new THREE.Vector3(0, 1, 0);
const _thrustDir = new THREE.Vector3();
const _velDiff = new THREE.Vector3();
const _toCenter = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _forward = new THREE.Vector3(0, 0, -1);
const _invQuat = new THREE.Quaternion();
const _localGoal = new THREE.Vector3();
const _goalPos = new THREE.Vector3(0, ARENA.goalHeight, -ARENA.goalZ);

function applyExpo(x: number, expo: number): number {
  const s = Math.sign(x);
  const a = Math.abs(x);
  return s * (a * (1 - expo) + Math.pow(a, 3) * expo);
}

export class DronePhysicsWorld {
  public position = new THREE.Vector3(0, ARENA.spawnY, ARENA.spawnZ);
  public velocity = new THREE.Vector3(0, 0, 0);
  public quaternion = new THREE.Quaternion();

  // Attitude state in radians (YXZ convention)
  public yaw = 0; // 0 faces -Z (Target Goal)
  public pitch = 0; // negative pitches nose down (-Z forward)
  public roll = 0; // negative banks right (+X)
  public pitchRate = 0;
  public rollRate = 0;
  public yawRate = 0;

  // Altitude hold target
  private targetAlt: number = ARENA.spawnY;

  // 4 independent brushless motor states (0..1 normalized angular velocity omega)
  public motorOmega: [number, number, number, number] = [0.45, 0.45, 0.45, 0.45];
  public motorCurrent: [number, number, number, number] = [1.5, 1.5, 1.5, 1.5];
  public motorTempC: [number, number, number, number] = [34, 34, 34, 34];
  public motorStalled: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  public rotorAngles: [number, number, number, number] = [0, 0, 0, 0];

  // Battery state
  public usedMah = 0;
  public voltageV = 25.2;
  public voltageSagV = 0;
  public totalCurrentA = 0;
  public batteryPct = 100;
  private lowBatWarned = false;

  // Stall / overload protection state
  public stallLocked = false;
  public stallCooldownSec = 0;
  private throttleCmdNorm = 0;

  // Scoring & Drill state
  public shotTimerSec = 0;
  public score: ScoreStats = {
    goals: 0,
    shotsAttempted: 0,
    bestShotSec: null,
    lastShotSec: null,
    blocksByAi: 0,
    rimHits: 0,
  };
  private goalArmed = true; // Prevent double counting while hovering inside hoop
  private prevZ: number = ARENA.spawnZ;
  private lastImpactCooldown = 0;

  // AI Defenders
  public defenders: [DefenderState, DefenderState] = [
    {
      position: new THREE.Vector3(0, ARENA.goalHeight, -ARENA.goalZ + 0.85),
      velocity: new THREE.Vector3(),
      yaw: Math.PI, // Facing player (+Z)
      pitch: 0,
      roll: 0,
      quaternion: new THREE.Quaternion(),
      rotorAngle: 0,
      active: true,
      role: 'keeper',
      patrolPhase: 0,
    },
    {
      position: new THREE.Vector3(1.2, 2.3, -2.6),
      velocity: new THREE.Vector3(),
      yaw: Math.PI,
      pitch: 0,
      roll: 0,
      quaternion: new THREE.Quaternion(),
      rotorAngle: 0,
      active: false,
      role: 'sweeper',
      patrolPhase: 1.7,
    },
  ];

  private accumulator = 0;
  private readonly fixedDt = 1 / 120;
  private simTime = 0;

  constructor(initialBestShot: number | null = null) {
    this.score.bestShotSec = initialBestShot;
    this.resetBattery('6s-1950kv');
    this.updateQuaternion();
  }

  public resetDrone(resetShotTimer = true): void {
    this.position.set(0, ARENA.spawnY, ARENA.spawnZ);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.yawRate = 0;
    this.targetAlt = ARENA.spawnY;
    this.stallLocked = false;
    this.stallCooldownSec = 0;
    this.motorStalled = [false, false, false, false];
    this.motorOmega = [0.45, 0.45, 0.45, 0.45];
    this.motorTempC = [34, 34, 34, 34];
    this.prevZ = ARENA.spawnZ;
    this.goalArmed = true;
    if (resetShotTimer) {
      this.shotTimerSec = 0;
    }
    this.updateQuaternion();
  }

  public resetBattery(profileId: FlightTuning['motorProfile']): void {
    const profile = MOTOR_PROFILES[profileId];
    this.usedMah = 0;
    this.voltageV = profile.fullVoltage;
    this.voltageSagV = 0;
    this.batteryPct = 100;
    this.lowBatWarned = false;
    this.motorTempC = [32, 32, 32, 32];
  }

  public clearStallLock(): boolean {
    if (!this.stallLocked) return false;
    this.stallLocked = false;
    this.stallCooldownSec = 0;
    this.motorStalled = [false, false, false, false];
    this.motorTempC = [
      Math.min(this.motorTempC[0], 55),
      Math.min(this.motorTempC[1], 55),
      Math.min(this.motorTempC[2], 55),
      Math.min(this.motorTempC[3], 55),
    ];
    return true;
  }

  public resetScore(): void {
    this.score = {
      goals: 0,
      shotsAttempted: 0,
      bestShotSec: null,
      lastShotSec: null,
      blocksByAi: 0,
      rimHits: 0,
    };
    this.shotTimerSec = 0;
  }

  public step(frameDt: number, keys: ActiveKeys, tuning: FlightTuning): ImpactEvent[] {
    const events: ImpactEvent[] = [];
    const clampedDt = Math.min(0.05, Math.max(0, frameDt));
    this.accumulator += clampedDt;

    // Sync active AI defender flags
    this.defenders[0].active = tuning.practiceMode === 'keeper' || tuning.practiceMode === 'dual';
    this.defenders[1].active = tuning.practiceMode === 'dual';

    while (this.accumulator >= this.fixedDt) {
      this.stepFixed(this.fixedDt, keys, tuning, events);
      this.accumulator -= this.fixedDt;
    }

    return events;
  }

  private stepFixed(
    dt: number,
    keys: ActiveKeys,
    tuning: FlightTuning,
    events: ImpactEvent[]
  ): void {
    this.simTime += dt;
    this.shotTimerSec += dt;
    if (this.lastImpactCooldown > 0) this.lastImpactCooldown -= dt;

    const profile = MOTOR_PROFILES[tuning.motorProfile];
    const gear = SPEED_GEARS[tuning.gear - 1];

    // 1. Stall / Overload Protection cooldown
    if (this.stallLocked) {
      this.stallCooldownSec -= dt;
      if (this.stallCooldownSec <= 0) {
        this.stallLocked = false;
        this.stallCooldownSec = 0;
        this.motorStalled = [false, false, false, false];
        events.push({kind: 'recover', intensity: 0.4});
      }
    }

    // 2. Parse Mode 2 inputs (WSAD = Throttle/Yaw, Arrows = Pitch/Roll)
    const rawThrottle = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    const rawYaw = (keys.a ? 1 : 0) - (keys.d ? 1 : 0); // A = left (+yaw), D = right (-yaw)
    const rawPitch = (keys.ArrowUp ? -1 : 0) + (keys.ArrowDown ? 1 : 0); // Up = nose down (-pitch)
    const rawRoll = (keys.ArrowRight ? -1 : 0) + (keys.ArrowLeft ? 1 : 0); // Right = bank right (-roll)

    const expPitch = applyExpo(rawPitch, tuning.throttleExpo * 0.75);
    const expRoll = applyExpo(rawRoll, tuning.throttleExpo * 0.75);
    const expYaw = applyExpo(rawYaw, tuning.throttleExpo * 0.65);
    const expThr = applyExpo(rawThrottle, tuning.throttleExpo);

    // 3. Attitude Dynamics (Angle Self-Level vs Acro Manual Rate)
    const pGain = tuning.attitudeP;
    const dGain = tuning.attitudeD;

    if (tuning.flightMode === 'angle') {
      const maxTilt = gear.maxTiltDeg * DEG2RAD;
      const targetPitch = expPitch * maxTilt;
      const targetRoll = expRoll * maxTilt;

      const stiffness = 62 * pGain;
      const damping = 12.2 * dGain;

      const pitchAcc = (targetPitch - this.pitch) * stiffness - this.pitchRate * damping;
      const rollAcc = (targetRoll - this.roll) * stiffness - this.rollRate * damping;

      this.pitchRate += pitchAcc * dt;
      this.rollRate += rollAcc * dt;
    } else {
      // Acro manual angular rate mode (with subtle ceiling clamp so drone stays recoverable)
      const maxRate = gear.acroRateDegSec * DEG2RAD;
      const targetPitchRate = expPitch * maxRate;
      const targetRollRate = expRoll * maxRate;
      const rateResp = 13 * pGain;
      this.pitchRate += (targetPitchRate - this.pitchRate) * Math.min(1, rateResp * dt);
      this.rollRate += (targetRollRate - this.rollRate) * Math.min(1, rateResp * dt);
    }

    const targetYawRate = expYaw * gear.yawRateDegSec * DEG2RAD;
    this.yawRate += (targetYawRate - this.yawRate) * Math.min(1, 14 * pGain * dt);

    this.pitch += this.pitchRate * dt;
    this.roll += this.rollRate * dt;
    this.yaw += this.yawRate * dt;

    // Normalize yaw & guard pitch/roll gimbal extremes
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
    const maxAngleLimit = tuning.flightMode === 'angle' ? Math.PI * 0.44 : Math.PI * 0.48;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -maxAngleLimit, maxAngleLimit);
    this.roll = THREE.MathUtils.clamp(this.roll, -maxAngleLimit, maxAngleLimit);

    this.updateQuaternion();

    // 4. Thrust / Throttle Controller + Altitude Hold PID
    const totalMaxThrustN = profile.maxThrustPerMotorN * 4;
    const voltageRatio = THREE.MathUtils.clamp(this.voltageV / profile.nominalVoltage, 0.72, 1.18);
    const hoverThrustNorm = Math.sqrt(
      THREE.MathUtils.clamp(
        (profile.massKg * GRAVITY) / (totalMaxThrustN * voltageRatio),
        0.08,
        0.85
      )
    );

    let desiredThrottleNorm = hoverThrustNorm;

    if (this.stallLocked) {
      desiredThrottleNorm = 0.0;
    } else if (tuning.altHold) {
      const climbMaxMs = 2.6 + gear.throttleScale * 3.8;
      if (rawThrottle !== 0) {
        const desiredVy = expThr * climbMaxMs;
        this.targetAlt = THREE.MathUtils.clamp(
          this.position.y + desiredVy * 0.16,
          ARENA.ballRadius + 0.08,
          ARENA.height - ARENA.ballRadius - 0.12
        );
        const vyErr = desiredVy - this.velocity.y;
        desiredThrottleNorm = hoverThrustNorm + vyErr * 0.135;
      } else {
        const altErr = this.targetAlt - this.position.y;
        const altPid = altErr * 0.36 - this.velocity.y * 0.24;
        desiredThrottleNorm = hoverThrustNorm + altPid;
      }

      // Tilt lift compensation so forward dashes hold altitude accurately
      const cosTilt = Math.max(0.45, Math.cos(this.pitch) * Math.cos(this.roll));
      desiredThrottleNorm /= Math.sqrt(cosTilt);
    } else {
      // Manual throttle bias relative to hover (spring-assisted for keyboard control)
      const manualRange = 0.42 * gear.throttleScale;
      desiredThrottleNorm = hoverThrustNorm + expThr * manualRange;
      this.targetAlt = this.position.y;
    }

    // Clamp by gear ceiling (always permit enough thrust to hover at low battery)
    const maxAllowed = Math.max(hoverThrustNorm + 0.12, gear.throttleScale);
    desiredThrottleNorm = THREE.MathUtils.clamp(desiredThrottleNorm, 0.04, maxAllowed);
    if (this.stallLocked) desiredThrottleNorm = 0;

    this.throttleCmdNorm = desiredThrottleNorm;

    // 5. 4-Motor Brushless Mixing, Rotor Inertia & Quadratic Thrust
    // M1 FR, M2 RR, M3 RL, M4 FL
    const rollMix = THREE.MathUtils.clamp(this.rollRate * 0.032, -0.22, 0.22);
    const pitchMix = THREE.MathUtils.clamp(this.pitchRate * 0.032, -0.22, 0.22);
    const yawMix = THREE.MathUtils.clamp(this.yawRate * 0.038, -0.18, 0.18);

    const motorTargets: [number, number, number, number] = [
      desiredThrottleNorm + rollMix + pitchMix - yawMix, // M1 FR
      desiredThrottleNorm + rollMix - pitchMix + yawMix, // M2 RR
      desiredThrottleNorm - rollMix - pitchMix - yawMix, // M3 RL
      desiredThrottleNorm - rollMix + pitchMix + yawMix, // M4 FL
    ];

    let totalThrustN = 0;
    let sumCurrentA = 0;

    // Thermal derating check
    const motorAlpha = 1 - Math.exp(-dt / profile.motorTauSec);

    for (let i = 0; i < 4; i++) {
      let target = this.motorStalled[i] ? 0 : THREE.MathUtils.clamp(motorTargets[i], 0.03, 1.0);
      if (this.stallLocked) target = 0;

      // Subtle thermal derating if coil temp > 85C
      if (tuning.stallProtection && this.motorTempC[i] > 85) {
        const derate = THREE.MathUtils.clamp(1 - (this.motorTempC[i] - 85) / 60, 0.55, 1.0);
        target *= derate;
      }

      this.motorOmega[i] += (target - this.motorOmega[i]) * motorAlpha;
      const w = this.motorOmega[i];

      // Quadratic thrust curve scaled by live battery voltage ratio
      const thrust = w * w * profile.maxThrustPerMotorN * voltageRatio;
      totalThrustN += thrust;

      // Motor current draw (scales super-linearly with angular velocity + base idle ESC draw)
      const normalCurr = 0.45 + Math.pow(w, 2.35) * profile.maxCurrentPerMotorA;
      this.motorCurrent[i] = this.motorStalled[i] ? 0 : normalCurr;
      sumCurrentA += this.motorCurrent[i];

      // Coil temperature model (heat from I²R vs airflow cooling)
      const heatRate = (normalCurr * normalCurr) * 0.0085;
      const coolRate = (this.motorTempC[i] - 28) * (0.08 + w * 0.14);
      this.motorTempC[i] = THREE.MathUtils.clamp(
        this.motorTempC[i] + (heatRate - coolRate) * dt,
        26,
        130
      );

      // Update propeller spin angles (alternating CW/CCW)
      const dir = i === 0 || i === 2 ? 1 : -1;
      this.rotorAngles[i] += dir * (8 + w * 135) * dt;
    }

    // 6. LiPo Battery Discharge & Internal Resistance Voltage Sag
    this.totalCurrentA = sumCurrentA + 1.2; // FC + VTX + LEDs
    const deltaMah = (this.totalCurrentA / 3600) * 1000 * dt;
    this.usedMah = Math.min(profile.capacityMah, this.usedMah + deltaMah);

    const soc = THREE.MathUtils.clamp(1 - this.usedMah / profile.capacityMah, 0, 1);
    this.batteryPct = soc * 100;

    // Realistic non-linear LiPo OCV curve (drops fast below 15%)
    const ocv =
      profile.emptyVoltage +
      (profile.fullVoltage - profile.emptyVoltage) *
        (0.18 * soc + 0.82 * Math.pow(soc, 0.55));
    const sag = this.totalCurrentA * profile.internalResistanceOhm;
    this.voltageSagV = sag;
    this.voltageV = Math.max(profile.emptyVoltage - 1.4, ocv - sag);

    if (!this.lowBatWarned && this.voltageV < profile.nominalVoltage * 0.92) {
      this.lowBatWarned = true;
      events.push({kind: 'lowbat', intensity: 0.7});
    }

    // 7. Linear Kinematics (Thrust vector + Gravity + Air Drag + Soft speed ceiling)
    _thrustDir.copy(_up).applyQuaternion(this.quaternion);
    const ax = (_thrustDir.x * totalThrustN) / profile.massKg;
    const ay = (_thrustDir.y * totalThrustN) / profile.massKg - GRAVITY;
    const az = (_thrustDir.z * totalThrustN) / profile.massKg;

    const speed = this.velocity.length();
    const dragFactor = AIR_DRAG_LINEAR + AIR_DRAG_QUAD * speed;

    this.velocity.x += (ax - this.velocity.x * dragFactor) * dt;
    this.velocity.y += (ay - this.velocity.y * dragFactor) * dt;
    this.velocity.z += (az - this.velocity.z * dragFactor) * dt;

    // Soft aerodynamic cap matching selected gear horizontal speed profile
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > gear.horizontalSpeedLimit) {
      const ratio =
        (gear.horizontalSpeedLimit + (hSpeed - gear.horizontalSpeedLimit) * 0.94) / hSpeed;
      this.velocity.x *= ratio;
      this.velocity.z *= ratio;
    }

    this.prevZ = this.position.z;
    this.position.addScaledVector(this.velocity, dt);

    // 8. Step AI Goalkeeper / Defender drones
    this.stepDefenders(dt, tuning.aiDifficulty);

    // 9. Analytical Collisions (Skyfence Net, Floor/Ceiling, Goal Hoops, AI Defenders)
    this.resolveArenaCollisions(tuning, events);
    this.resolveGoalCollisions(tuning, events);
    this.resolveDefenderCollisions(tuning, events);

    // 10. Directional Goal Scoring Check (Target Cyan Goal at z = -ARENA.goalZ)
    this.checkGoalScore(events);
  }

  private stepDefenders(dt: number, difficulty: AiDifficulty): void {
    const speedCfg =
      difficulty === 'cruise'
        ? {keeperSpeed: 1.55, reaction: 2.2, lead: 0.08, sweeperSpeed: 2.0}
        : difficulty === 'intercept'
          ? {keeperSpeed: 2.85, reaction: 4.4, lead: 0.22, sweeperSpeed: 3.1}
          : {keeperSpeed: 4.1, reaction: 6.8, lead: 0.36, sweeperSpeed: 4.2};

    for (let i = 0; i < this.defenders.length; i++) {
      const d = this.defenders[i];
      if (!d.active) continue;
      d.patrolPhase += dt;

      let targetX: number = 0;
      let targetY: number = ARENA.goalHeight;
      let targetZ: number = -ARENA.goalZ + 0.85;
      let maxSpeed = speedCfg.keeperSpeed;

      if (d.role === 'keeper') {
        // Patrol goal crease and predict player striker intercept vector
        const predictedX = this.position.x + this.velocity.x * speedCfg.lead;
        const predictedY = this.position.y + this.velocity.y * speedCfg.lead;

        const patrolOffsetX = Math.sin(d.patrolPhase * 1.4) * 0.42;
        const patrolOffsetY = Math.cos(d.patrolPhase * 1.9) * 0.22;

        // Track tightly when striker enters attacking half
        const trackWeight = this.position.z < 1.8 ? 0.88 : 0.35;
        targetX = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(patrolOffsetX, predictedX, trackWeight),
          -0.88,
          0.88
        );
        targetY = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(ARENA.goalHeight + patrolOffsetY, predictedY, trackWeight),
          ARENA.goalHeight - 0.72,
          ARENA.goalHeight + 0.72
        );
        targetZ = -ARENA.goalZ + 0.88 + Math.sin(d.patrolPhase * 0.9) * 0.12;
      } else {
        // Sweeper defender patrolling mid-attacking zone
        maxSpeed = speedCfg.sweeperSpeed;
        const interceptX = this.position.x + this.velocity.x * (speedCfg.lead * 1.15);
        const interceptY = this.position.y + this.velocity.y * (speedCfg.lead * 0.9);
        const sweepX = Math.sin(d.patrolPhase * 1.05) * 1.8;
        const sweepY = 2.45 + Math.cos(d.patrolPhase * 1.35) * 0.65;
        const engage = this.position.z < 2.2 ? 0.72 : 0.25;

        targetX = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(sweepX, interceptX, engage),
          -ARENA.halfWidth + 0.55,
          ARENA.halfWidth - 0.55
        );
        targetY = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(sweepY, interceptY, engage),
          0.8,
          ARENA.height - 0.65
        );
        targetZ = THREE.MathUtils.clamp(-2.8 + Math.sin(d.patrolPhase * 0.6) * 0.9, -4.6, -1.2);
      }

      const dx = targetX - d.position.x;
      const dy = targetY - d.position.y;
      const dz = targetZ - d.position.z;
      const desiredVx = THREE.MathUtils.clamp(dx * speedCfg.reaction, -maxSpeed, maxSpeed);
      const desiredVy = THREE.MathUtils.clamp(dy * speedCfg.reaction, -maxSpeed, maxSpeed);
      const desiredVz = THREE.MathUtils.clamp(dz * speedCfg.reaction, -maxSpeed, maxSpeed);

      const alpha = 1 - Math.exp(-5.2 * dt);
      d.velocity.x += (desiredVx - d.velocity.x) * alpha;
      d.velocity.y += (desiredVy - d.velocity.y) * alpha;
      d.velocity.z += (desiredVz - d.velocity.z) * alpha;

      d.position.addScaledVector(d.velocity, dt);

      // Keep AI defender inside cage
      const r = ARENA.ballRadius;
      d.position.x = THREE.MathUtils.clamp(d.position.x, -ARENA.halfWidth + r, ARENA.halfWidth - r);
      d.position.y = THREE.MathUtils.clamp(d.position.y, r, ARENA.height - r);
      d.position.z = THREE.MathUtils.clamp(d.position.z, -ARENA.halfLength + r, ARENA.halfLength - r);

      // Visually bank toward acceleration direction & face player
      const targetPitch = THREE.MathUtils.clamp(d.velocity.z * 0.09, -0.45, 0.45);
      const targetRoll = THREE.MathUtils.clamp(-d.velocity.x * 0.09, -0.45, 0.45);
      d.pitch += (targetPitch - d.pitch) * Math.min(1, 8 * dt);
      d.roll += (targetRoll - d.roll) * Math.min(1, 8 * dt);
      d.yaw = Math.PI;
      _euler.set(d.pitch, d.yaw, d.roll, 'YXZ');
      d.quaternion.setFromEuler(_euler);
      d.rotorAngle += (28 + d.velocity.length() * 14) * dt;
    }
  }

  private resolveArenaCollisions(tuning: FlightTuning, events: ImpactEvent[]): void {
    const r = ARENA.ballRadius;
    let maxImpact = 0;

    // X walls (elastic Skyfence net)
    if (this.position.x < -ARENA.halfWidth + r) {
      this.position.x = -ARENA.halfWidth + r;
      if (this.velocity.x < 0) {
        maxImpact = Math.max(maxImpact, -this.velocity.x);
        this.velocity.x = -this.velocity.x * 0.56;
      }
    } else if (this.position.x > ARENA.halfWidth - r) {
      this.position.x = ARENA.halfWidth - r;
      if (this.velocity.x > 0) {
        maxImpact = Math.max(maxImpact, this.velocity.x);
        this.velocity.x = -this.velocity.x * 0.56;
      }
    }

    // Z end walls (elastic Skyfence net)
    if (this.position.z < -ARENA.halfLength + r) {
      this.position.z = -ARENA.halfLength + r;
      if (this.velocity.z < 0) {
        maxImpact = Math.max(maxImpact, -this.velocity.z);
        this.velocity.z = -this.velocity.z * 0.56;
      }
    } else if (this.position.z > ARENA.halfLength - r) {
      this.position.z = ARENA.halfLength - r;
      if (this.velocity.z > 0) {
        maxImpact = Math.max(maxImpact, this.velocity.z);
        this.velocity.z = -this.velocity.z * 0.56;
      }
    }

    // Floor & Ceiling
    if (this.position.y < r) {
      this.position.y = r;
      if (this.velocity.y < 0) {
        if (this.velocity.y < -2.2) {
          maxImpact = Math.max(maxImpact, -this.velocity.y * 0.8);
        }
        this.velocity.y = -this.velocity.y * 0.35;
      }
      this.velocity.x *= 0.92;
      this.velocity.z *= 0.92;
    } else if (this.position.y > ARENA.height - r) {
      this.position.y = ARENA.height - r;
      if (this.velocity.y > 0) {
        maxImpact = Math.max(maxImpact, this.velocity.y);
        this.velocity.y = -this.velocity.y * 0.52;
      }
    }

    if (maxImpact > 1.2 && this.lastImpactCooldown <= 0) {
      this.lastImpactCooldown = 0.08;
      events.push({kind: 'net', intensity: Math.min(1, maxImpact / 9)});
      this.handleStallSpike(maxImpact, false, tuning, events);
    }
  }

  private resolveGoalCollisions(tuning: FlightTuning, events: ImpactEvent[]): void {
    const goalZs = [-ARENA.goalZ, ARENA.goalZ];
    const majorR = ARENA.goalMajorRadius;
    // Slight forgiveness on ring thickness (0.082 vs 0.10) so centered shots feel great
    const minDist = ARENA.ballRadius + 0.072;

    for (let g = 0; g < goalZs.length; g++) {
      const gz = goalZs[g];
      const dx = this.position.x;
      const dy = this.position.y - ARENA.goalHeight;
      const dz = this.position.z - gz;

      const radialLen = Math.hypot(dx, dy);
      if (radialLen < 0.0001) continue;

      const closestX = (dx / radialLen) * majorR;
      const closestY = (dy / radialLen) * majorR;

      _toCenter.set(dx - closestX, dy - closestY, dz);
      const dist = _toCenter.length();

      if (dist < minDist && dist > 0.00001) {
        _normal.copy(_toCenter).divideScalar(dist);
        const penetration = minDist - dist;
        this.position.addScaledVector(_normal, penetration);

        const vn = this.velocity.dot(_normal);
        if (vn < 0) {
          const impact = -vn;
          this.velocity.addScaledVector(_normal, -1.68 * vn);
          if (impact > 0.9 && this.lastImpactCooldown <= 0) {
            this.lastImpactCooldown = 0.12;
            if (g === 0) this.score.rimHits += 1;
            events.push({kind: 'rim', intensity: Math.min(1, impact / 8)});
            this.handleStallSpike(impact, true, tuning, events);
          }
        }
      }
    }
  }

  private resolveDefenderCollisions(tuning: FlightTuning, events: ImpactEvent[]): void {
    const minSep = ARENA.ballRadius * 2;
    for (let i = 0; i < this.defenders.length; i++) {
      const d = this.defenders[i];
      if (!d.active) continue;

      _toCenter.subVectors(this.position, d.position);
      const dist = _toCenter.length();
      if (dist < minSep && dist > 0.0001) {
        _normal.copy(_toCenter).divideScalar(dist);
        const pen = minSep - dist;
        this.position.addScaledVector(_normal, pen * 0.65);
        d.position.addScaledVector(_normal, -pen * 0.35);

        _velDiff.subVectors(this.velocity, d.velocity);
        const relVelN = _velDiff.dot(_normal);
        if (relVelN < 0) {
          const restitution = 0.78;
          const j = (-(1 + restitution) * relVelN) / 2;
          this.velocity.addScaledVector(_normal, j * 1.15);
          d.velocity.addScaledVector(_normal, -j * 0.85);

          const impact = -relVelN;
          if (impact > 0.9 && this.lastImpactCooldown <= 0) {
            this.lastImpactCooldown = 0.12;
            if (this.position.z < -2.5) this.score.blocksByAi += 1;
            events.push({kind: 'drone', intensity: Math.min(1, impact / 7)});
            this.handleStallSpike(impact, true, tuning, events);
          }
        }
      }
    }
  }

  private handleStallSpike(
    impactSpeed: number,
    isHardObject: boolean,
    tuning: FlightTuning,
    events: ImpactEvent[]
  ): void {
    // Bump motor heat proportional to impact
    const heatBump = impactSpeed * (isHardObject ? 3.2 : 1.5);
    for (let i = 0; i < 4; i++) {
      this.motorTempC[i] = Math.min(128, this.motorTempC[i] + heatBump);
    }

    if (!tuning.stallProtection) return;

    // Trigger momentary ESC stall/overload lock on very hard impact (>7.4 m/s into rim/drone or >9.5 m/s into net)
    const threshold = isHardObject ? 7.4 : 9.6;
    if (impactSpeed >= threshold && !this.stallLocked) {
      this.stallLocked = true;
      this.stallCooldownSec = 1.45;
      this.motorStalled = [true, true, true, true];
      events.push({
        kind: 'stall',
        intensity: 1,
        detail: `${impactSpeed.toFixed(1)} m/s 撞擊過載`,
      });
    }
  }

  private checkGoalScore(events: ImpactEvent[]): void {
    const goalZ = -ARENA.goalZ;

    // Re-arm once player backs well out of the hoop plane
    if (!this.goalArmed && this.position.z > goalZ + 0.95) {
      this.goalArmed = true;
    }

    // Score only on forward pass through Cyan Target Goal (-Z)
    if (this.goalArmed && this.prevZ > goalZ && this.position.z <= goalZ) {
      const radialDist = Math.hypot(this.position.x, this.position.y - ARENA.goalHeight);
      if (radialDist <= ARENA.goalInnerRadius) {
        this.goalArmed = false;
        this.score.goals += 1;
        this.score.shotsAttempted += 1;
        this.score.lastShotSec = this.shotTimerSec;
        if (this.score.bestShotSec === null || this.shotTimerSec < this.score.bestShotSec) {
          this.score.bestShotSec = this.shotTimerSec;
        }
        events.push({
          kind: 'goal',
          intensity: 1,
          detail: `${this.shotTimerSec.toFixed(2)}s`,
        });
        this.shotTimerSec = 0;
      }
    }
  }

  private updateQuaternion(): void {
    _euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.quaternion.setFromEuler(_euler);
  }

  public getTelemetry(tuning: FlightTuning): TelemetrySnapshot {
    const profile = MOTOR_PROFILES[tuning.motorProfile];
    const motors: [MotorStatus, MotorStatus, MotorStatus, MotorStatus] = [0, 1, 2, 3].map((i) => ({
      rpm: Math.round(this.motorOmega[i] * profile.maxRpm),
      rpmPct: Math.round(this.motorOmega[i] * 100),
      currentA: Number(this.motorCurrent[i].toFixed(1)),
      tempC: Math.round(this.motorTempC[i]),
      stalled: this.motorStalled[i],
      overheat: this.motorTempC[i] > 85,
    })) as [MotorStatus, MotorStatus, MotorStatus, MotorStatus];

    // Goal bearing & elevation in drone local frame for FPV reticle pointer
    _localGoal.subVectors(_goalPos, this.position);
    const distToGoalM = _localGoal.length();
    _invQuat.copy(this.quaternion).invert();
    _localGoal.applyQuaternion(_invQuat);

    const goalInFront = _localGoal.z < 0;
    const goalBearingDeg = Math.atan2(_localGoal.x, -_localGoal.z) * RAD2DEG;
    const horizDist = Math.hypot(_localGoal.x, _localGoal.z);
    const goalElevationDeg = Math.atan2(_localGoal.y, Math.max(0.001, horizDist)) * RAD2DEG;

    return {
      altitudeM: this.position.y,
      speedMs: this.velocity.length(),
      verticalSpeedMs: this.velocity.y,
      pitchDeg: this.pitch * RAD2DEG,
      rollDeg: this.roll * RAD2DEG,
      yawDeg: (this.yaw * RAD2DEG + 360) % 360,
      voltageV: this.voltageV,
      voltageSagV: this.voltageSagV,
      batteryPct: this.batteryPct,
      totalCurrentA: this.totalCurrentA,
      usedMah: Math.round(this.usedMah),
      capacityMah: profile.capacityMah,
      throttleCmdPct: Math.round(this.throttleCmdNorm * 100),
      gear: tuning.gear,
      flightMode: tuning.flightMode,
      altHold: tuning.altHold,
      stallLocked: this.stallLocked,
      stallCooldownSec: Math.max(0, this.stallCooldownSec),
      lowVoltageWarning: this.voltageV < profile.nominalVoltage * 0.92,
      motors,
      shotTimerSec: this.shotTimerSec,
      distanceToGoalM: distToGoalM,
      goalBearingDeg,
      goalElevationDeg,
      goalInFront,
      score: {...this.score},
      keys: {
        w: false,
        s: false,
        a: false,
        d: false,
        ArrowUp: false,
        ArrowDown: false,
        ArrowLeft: false,
        ArrowRight: false,
      },
    };
  }

  public getDebugForward(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(_forward).applyQuaternion(this.quaternion);
  }
}
