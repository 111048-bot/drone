/**
 * Official FIDA / FAI F9A-A (Class 40) Drone Soccer Arena Constants
 * Units: meters, kilograms, seconds
 */
export const ARENA = {
  length: 16.0, // Z axis: -8.0 (Attack Goal) to +8.0 (Home Goal)
  width: 7.0, // X axis: -3.5 to +3.5
  height: 4.5, // Y axis: 0.0 to 4.5
  halfLength: 8.0,
  halfWidth: 3.5,
  ballRadius: 0.2, // 40cm diameter protective spherical cage
  goalZ: 6.2, // Goal hoop planes placed 1.8m from back netting
  goalHeight: 3.15, // Center of hoop above floor (official 3.0–3.5m)
  goalInnerRadius: 0.3, // 60cm inner diameter
  goalOuterRadius: 0.5, // 100cm outer diameter
  goalTubeRadius: 0.1, // Ring thickness 20cm (major radius = 0.40m)
  goalMajorRadius: 0.4,
  spawnZ: 2.4, // Starting striker position facing target goal at -Z
  spawnY: 1.85,
} as const;

export type MotorProfileId = '4s-2600kv' | '6s-1950kv' | '6s-2150kv';
export type FlightMode = 'angle' | 'acro';
export type CameraMode = 'fpv' | 'chase' | 'stand';
export type PracticeMode = 'free' | 'keeper' | 'dual';
export type AiDifficulty = 'cruise' | 'intercept' | 'competitive';

export interface MotorProfile {
  id: MotorProfileId;
  label: string;
  motorCode: string;
  cells: number; // 4S or 6S
  nominalVoltage: number; // 14.8V or 22.2V
  fullVoltage: number; // 16.8V or 25.2V
  emptyVoltage: number; // 13.6V or 20.4V
  capacityMah: number;
  internalResistanceOhm: number;
  kv: number;
  maxRpm: number;
  massKg: number; // Class 40 drone soccer ball (~1.05 - 1.15 kg)
  maxThrustPerMotorN: number; // At full voltage
  motorTauSec: number; // First-order rotor inertia lag
  maxCurrentPerMotorA: number;
  stallCurrentA: number;
}

export const MOTOR_PROFILES: Record<MotorProfileId, MotorProfile> = {
  '4s-2600kv': {
    id: '4s-2600kv',
    label: '4S 2600KV 練習組',
    motorCode: '2204 · 2600KV',
    cells: 4,
    nominalVoltage: 14.8,
    fullVoltage: 16.8,
    emptyVoltage: 13.6,
    capacityMah: 1500,
    internalResistanceOhm: 0.038,
    kv: 2600,
    maxRpm: 38500,
    massKg: 1.05,
    maxThrustPerMotorN: 6.4, // TWR ~2.49
    motorTauSec: 0.055,
    maxCurrentPerMotorA: 22,
    stallCurrentA: 34,
  },
  '6s-1950kv': {
    id: '6s-1950kv',
    label: '6S 1950KV 標準賽用',
    motorCode: '2306 · 1950KV',
    cells: 6,
    nominalVoltage: 22.2,
    fullVoltage: 25.2,
    emptyVoltage: 20.4,
    capacityMah: 1300,
    internalResistanceOhm: 0.044,
    kv: 1950,
    maxRpm: 42500,
    massKg: 1.12,
    maxThrustPerMotorN: 8.1, // TWR ~2.95
    motorTauSec: 0.042,
    maxCurrentPerMotorA: 28,
    stallCurrentA: 42,
  },
  '6s-2150kv': {
    id: '6s-2150kv',
    label: '6S 2150KV 競技衝刺',
    motorCode: '2306.5 · 2150KV',
    cells: 6,
    nominalVoltage: 22.2,
    fullVoltage: 25.2,
    emptyVoltage: 20.4,
    capacityMah: 1250,
    internalResistanceOhm: 0.039,
    kv: 2150,
    maxRpm: 47200,
    massKg: 1.15,
    maxThrustPerMotorN: 9.8, // TWR ~3.48
    motorTauSec: 0.034,
    maxCurrentPerMotorA: 34,
    stallCurrentA: 50,
  },
};

export interface SpeedGear {
  gear: 1 | 2 | 3 | 4 | 5;
  label: string;
  shortLabel: string;
  throttleScale: number; // Scales vertical/thrust response
  maxTiltDeg: number; // Max angle in Angle mode
  acroRateDegSec: number; // Max angular rate in Acro mode
  yawRateDegSec: number; // Max yaw rotation rate
  horizontalSpeedLimit: number; // Reference max horizontal speed
}

export const SPEED_GEARS: readonly SpeedGear[] = [
  {
    gear: 1,
    label: '慢速懸停',
    shortLabel: 'G1',
    throttleScale: 0.55,
    maxTiltDeg: 18,
    acroRateDegSec: 180,
    yawRateDegSec: 110,
    horizontalSpeedLimit: 4.5,
  },
  {
    gear: 2,
    label: '精細控球',
    shortLabel: 'G2',
    throttleScale: 0.72,
    maxTiltDeg: 28,
    acroRateDegSec: 250,
    yawRateDegSec: 155,
    horizontalSpeedLimit: 7.0,
  },
  {
    gear: 3,
    label: '標準訓練',
    shortLabel: 'G3',
    throttleScale: 0.85,
    maxTiltDeg: 38,
    acroRateDegSec: 340,
    yawRateDegSec: 205,
    horizontalSpeedLimit: 10.5,
  },
  {
    gear: 4,
    label: '競賽突破',
    shortLabel: 'G4',
    throttleScale: 0.94,
    maxTiltDeg: 48,
    acroRateDegSec: 440,
    yawRateDegSec: 260,
    horizontalSpeedLimit: 14.0,
  },
  {
    gear: 5,
    label: '全馬力極速',
    shortLabel: 'G5',
    throttleScale: 1.0,
    maxTiltDeg: 58,
    acroRateDegSec: 560,
    yawRateDegSec: 320,
    horizontalSpeedLimit: 18.0,
  },
] as const;

export interface FlightTuning {
  motorProfile: MotorProfileId;
  gear: 1 | 2 | 3 | 4 | 5;
  flightMode: FlightMode;
  altHold: boolean;
  throttleExpo: number; // 0.0 to 0.7
  attitudeP: number; // 0.6 to 1.6 multiplier
  attitudeD: number; // 0.6 to 1.6 multiplier
  fpvUptiltDeg: number; // 0 to 35 deg
  stallProtection: boolean;
  cameraMode: CameraMode;
  practiceMode: PracticeMode;
  aiDifficulty: AiDifficulty;
  audioMuted: boolean;
  showCageFrameInFpv: boolean;
}

export const DEFAULT_TUNING: FlightTuning = {
  motorProfile: '6s-1950kv',
  gear: 3,
  flightMode: 'angle',
  altHold: true,
  throttleExpo: 0.28,
  attitudeP: 1.05,
  attitudeD: 1.0,
  fpvUptiltDeg: 14,
  stallProtection: true,
  cameraMode: 'fpv',
  practiceMode: 'keeper',
  aiDifficulty: 'intercept',
  audioMuted: false,
  showCageFrameInFpv: true,
};

export interface MotorStatus {
  rpm: number;
  rpmPct: number; // 0..100
  currentA: number;
  tempC: number;
  stalled: boolean;
  overheat: boolean;
}

export interface ScoreStats {
  goals: number;
  shotsAttempted: number;
  bestShotSec: number | null;
  lastShotSec: number | null;
  blocksByAi: number;
  rimHits: number;
}

export interface SimEvent {
  id: number;
  kind: 'goal' | 'stall' | 'recover' | 'rim' | 'block' | 'lowbat' | 'gear' | 'mode';
  message: string;
  detail?: string;
}

export interface ActiveKeys {
  w: boolean;
  s: boolean;
  a: boolean;
  d: boolean;
  ArrowUp: boolean;
  ArrowDown: boolean;
  ArrowLeft: boolean;
  ArrowRight: boolean;
}

export interface TelemetrySnapshot {
  altitudeM: number;
  speedMs: number;
  verticalSpeedMs: number;
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  voltageV: number;
  voltageSagV: number;
  batteryPct: number;
  totalCurrentA: number;
  usedMah: number;
  capacityMah: number;
  throttleCmdPct: number;
  gear: 1 | 2 | 3 | 4 | 5;
  flightMode: FlightMode;
  altHold: boolean;
  stallLocked: boolean;
  stallCooldownSec: number;
  lowVoltageWarning: boolean;
  motors: [MotorStatus, MotorStatus, MotorStatus, MotorStatus];
  shotTimerSec: number;
  distanceToGoalM: number;
  goalBearingDeg: number; // Horizontal angle to target goal in drone's local frame
  goalElevationDeg: number;
  goalInFront: boolean;
  score: ScoreStats;
  keys: ActiveKeys;
}

const STORAGE_KEY_TUNING = 'f9a_drone_soccer_tuning_v1';
const STORAGE_KEY_BEST = 'f9a_drone_soccer_best_v1';

export function loadSavedTuning(): FlightTuning {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_TUNING);
    if (!raw) return {...DEFAULT_TUNING};
    const parsed = JSON.parse(raw) as Partial<FlightTuning>;
    return {
      ...DEFAULT_TUNING,
      ...parsed,
      gear: Math.min(5, Math.max(1, Number(parsed.gear ?? DEFAULT_TUNING.gear))) as 1 | 2 | 3 | 4 | 5,
      throttleExpo: Math.min(0.7, Math.max(0, Number(parsed.throttleExpo ?? DEFAULT_TUNING.throttleExpo))),
      attitudeP: Math.min(1.6, Math.max(0.6, Number(parsed.attitudeP ?? DEFAULT_TUNING.attitudeP))),
      attitudeD: Math.min(1.6, Math.max(0.6, Number(parsed.attitudeD ?? DEFAULT_TUNING.attitudeD))),
      fpvUptiltDeg: Math.min(35, Math.max(0, Number(parsed.fpvUptiltDeg ?? DEFAULT_TUNING.fpvUptiltDeg))),
    };
  } catch {
    return {...DEFAULT_TUNING};
  }
}

export function saveTuning(tuning: FlightTuning): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_TUNING, JSON.stringify(tuning));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBestShotSec(): number | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_BEST);
    if (!raw) return null;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export function saveBestShotSec(sec: number | null): void {
  try {
    if (sec === null) {
      window.localStorage.removeItem(STORAGE_KEY_BEST);
    } else {
      window.localStorage.setItem(STORAGE_KEY_BEST, String(sec));
    }
  } catch {
    // Ignore storage quota errors
  }
}
