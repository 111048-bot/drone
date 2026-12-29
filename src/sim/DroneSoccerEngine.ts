import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA,
  SPEED_GEARS,
  type ActiveKeys,
  type FlightTuning,
  type SimEvent,
  type TelemetrySnapshot,
} from '../types/drone';
import {DroneAudioEngine} from './audio';
import {createArenaModel, createDroneBallModel, type ArenaRig, type DroneBallRig} from './models';
import {DronePhysicsWorld} from './physics';
import {createProceduralTextures, type ProceduralTextureSet} from './textures';

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onEvent: (event: SimEvent) => void;
  onTuningChange: (patch: Partial<FlightTuning>) => void;
  onToggleDock: () => void;
  onContextLost: (lost: boolean) => void;
}

const DEG2RAD = Math.PI / 180;

// Pre-allocated scratch math helpers (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _quatUptilt = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _quatYaw = new THREE.Quaternion();
const _camDesiredQuat = new THREE.Quaternion();
const _localFwd = new THREE.Vector3(0, 0, -1);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class DroneSoccerEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private tuning: FlightTuning;
  private physics: DronePhysicsWorld;
  private audio = new DroneAudioEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private arena: ArenaRig;
  private playerRig: DroneBallRig;
  private defenderRigs: [DroneBallRig, DroneBallRig];
  private isSoftwareGl: boolean;

  private keys: ActiveKeys = {
    w: false,
    s: false,
    a: false,
    d: false,
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  };

  private frameId = 0;
  private lastTimeMs = 0;
  private telemetryAccum = 0;
  private eventSeq = 1;
  private disposed = false;
  private contextLost = false;
  private paused = false;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private lastGoalResetTimer = 0;

  // Smoothed camera state
  private chaseCamPos = new THREE.Vector3(0, 2.35, 4.1);
  private standCamPos = new THREE.Vector3(5.3, 2.3, 4.0);
  private currentLookAt = new THREE.Vector3(0, ARENA.goalHeight, -ARENA.goalZ);

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundResize: () => void;
  private boundPointerDown: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialTuning: FlightTuning,
    initialBestShotSec: number | null,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.tuning = {...initialTuning};
    this.callbacks = callbacks;
    this.physics = new DronePhysicsWorld(initialBestShotSec);
    this.physics.resetBattery(initialTuning.motorProfile);
    this.audio.setMuted(initialTuning.audioMuted);

    // 1. Software WebGL detection (used strictly for rendering cost/pacing)
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon Fog & Studio IBL Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090c12);
    this.scene.fog = new THREE.FogExp2(0x090c12, 0.026);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Camera
    this.camera = new THREE.PerspectiveCamera(78, width / height, 0.04, 80);

    // 4. Balanced 3-Point Warm/Cool Arena Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.55);
    keyLight.position.set(5.5, 11, 4.5);
    keyLight.castShadow = !this.isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 11;
      keyLight.shadow.camera.bottom = -11;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-5, 6, -10);
    this.scene.add(rimLight);

    // Focused overhead target-goal accent pool light
    const goalLight = new THREE.PointLight(0x06b6d4, 5.5, 12, 1.6);
    goalLight.position.set(0, ARENA.goalHeight + 0.6, -ARENA.goalZ + 1.2);
    this.scene.add(goalLight);

    // 5. Procedural Textures & Composite 3D Models
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.arena = createArenaModel(this.textures);
    this.scene.add(this.arena.group);

    this.playerRig = createDroneBallModel(this.textures, {
      ledColor: 0x06b6d4,
      isPlayer: true,
    });
    this.scene.add(this.playerRig.root);
    this.scene.add(this.playerRig.contactShadow);

    const keeperRig = createDroneBallModel(this.textures, {ledColor: 0xf59e0b});
    const sweeperRig = createDroneBallModel(this.textures, {ledColor: 0xef4444});
    this.defenderRigs = [keeperRig, sweeperRig];
    this.defenderRigs.forEach((rig) => {
      this.scene.add(rig.root);
      this.scene.add(rig.contactShadow);
    });

    // Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Place meshes & camera immediately on frame 0
    this.syncVisuals(0.016, true);

    // 6. Event Listeners
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.handleBlur.bind(this);
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerDown = () => this.audio.unlock();
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.callbacks.onContextLost(true);
    };
    this.boundContextRestored = () => {
      this.contextLost = false;
      this.callbacks.onContextLost(false);
    };

    window.addEventListener('keydown', this.boundKeyDown, {passive: false});
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    // Emit initial telemetry immediately
    this.emitTelemetry();

    // Start loop
    this.lastTimeMs = performance.now();
    this.tick();
  }

  public updateTuning(next: FlightTuning): void {
    const prevProfile = this.tuning.motorProfile;
    this.tuning = {...next};
    this.audio.setMuted(next.audioMuted);
    if (prevProfile !== next.motorProfile) {
      this.physics.resetBattery(next.motorProfile);
    }
  }

  public resetDrone(): void {
    this.physics.resetDrone(true);
    this.audio.playClick(520);
    this.lastGoalResetTimer = 0;
    this.syncVisuals(0.016, true);
    this.emitTelemetry();
  }

  public swapBattery(): void {
    this.physics.resetBattery(this.tuning.motorProfile);
    this.physics.clearStallLock();
    this.audio.playClick(760);
    this.pushEvent('recover', '已更換滿電 LiPo 電池', '電壓與馬達溫度已重置');
    this.emitTelemetry();
  }

  public clearStall(): void {
    if (this.physics.clearStallLock()) {
      this.audio.playClick(820);
      this.pushEvent('recover', '已手動解除堵轉保護', 'M1–M4 電調重新啟動');
      this.emitTelemetry();
    }
  }

  public resetScore(): void {
    this.physics.resetScore();
    this.audio.playClick(480);
    this.emitTelemetry();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.handleBlur();
      this.audio.updateMotors([0, 0, 0, 0], 0, true);
    }
    this.lastTimeMs = performance.now();
  }

  public startPenaltyKick(): void {
    this.physics.resetDrone(true);
    this.physics.clearStallLock();
    this.lastGoalResetTimer = 0;
    this.audio.playClick(760);
    this.pushEvent('mode', '1 對 1 罰球模擬開始', '限時 10 秒內突破守門員進球');
    this.syncVisuals(0.016, true);
    this.emitTelemetry();
  }

  private pushEvent(kind: SimEvent['kind'], message: string, detail?: string): void {
    this.callbacks.onEvent({
      id: this.eventSeq++,
      kind,
      message,
      detail,
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.paused) return;
    // Allow normal typing or slider nudging when an input control is focused
    const target = e.target as HTMLElement | null;
    const isFormEl =
      target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA');

    const code = e.code;
    const k = e.key.toLowerCase();

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      if (!isFormEl) e.preventDefault();
    }

    this.audio.unlock();

    if (!isFormEl) {
      if (k === 'w') this.keys.w = true;
      if (k === 's') this.keys.s = true;
      if (k === 'a') this.keys.a = true;
      if (k === 'd') this.keys.d = true;
      if (code === 'ArrowUp') this.keys.ArrowUp = true;
      if (code === 'ArrowDown') this.keys.ArrowDown = true;
      if (code === 'ArrowLeft') this.keys.ArrowLeft = true;
      if (code === 'ArrowRight') this.keys.ArrowRight = true;
    }

    if (e.repeat || isFormEl) return;

    // Speed gear shortcuts: 1-5 or Shift cycle
    if (k === '1' || k === '2' || k === '3' || k === '4' || k === '5') {
      const nextGear = Number(k) as 1 | 2 | 3 | 4 | 5;
      this.callbacks.onTuningChange({gear: nextGear});
      this.audio.playClick(500 + nextGear * 80);
      this.pushEvent('gear', `速度檔位 G${nextGear} · ${SPEED_GEARS[nextGear - 1].label}`);
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      const nextGear = ((this.tuning.gear % 5) + 1) as 1 | 2 | 3 | 4 | 5;
      this.callbacks.onTuningChange({gear: nextGear});
      this.audio.playClick(500 + nextGear * 80);
      this.pushEvent('gear', `速度檔位 G${nextGear} · ${SPEED_GEARS[nextGear - 1].label}`);
    } else if (k === 'g') {
      const nextAlt = !this.tuning.altHold;
      this.callbacks.onTuningChange({altHold: nextAlt});
      this.audio.playClick(nextAlt ? 720 : 440);
      this.pushEvent('mode', nextAlt ? '定高輔助已開啟' : '手動油門模式');
    } else if (k === 'm') {
      const nextMode = this.tuning.flightMode === 'angle' ? 'acro' : 'angle';
      this.callbacks.onTuningChange({flightMode: nextMode});
      this.audio.playClick(nextMode === 'angle' ? 660 : 520);
      this.pushEvent('mode', nextMode === 'angle' ? 'Angle 角度自穩模式' : 'Acro 手動特技模式');
    } else if (k === 'c') {
      const order: Array<FlightTuning['cameraMode']> = ['fpv', 'chase', 'stand'];
      const nextCam = order[(order.indexOf(this.tuning.cameraMode) + 1) % order.length];
      this.callbacks.onTuningChange({cameraMode: nextCam});
      this.audio.playClick(620);
    } else if (k === 'r') {
      this.resetDrone();
    } else if (k === 'e') {
      this.clearStall();
    } else if (k === 'h') {
      this.callbacks.onToggleDock();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    const k = e.key.toLowerCase();
    if (k === 'w') this.keys.w = false;
    if (k === 's') this.keys.s = false;
    if (k === 'a') this.keys.a = false;
    if (k === 'd') this.keys.d = false;
    if (code === 'ArrowUp') this.keys.ArrowUp = false;
    if (code === 'ArrowDown') this.keys.ArrowDown = false;
    if (code === 'ArrowLeft') this.keys.ArrowLeft = false;
    if (code === 'ArrowRight') this.keys.ArrowRight = false;
  }

  private handleBlur(): void {
    this.keys.w = false;
    this.keys.s = false;
    this.keys.a = false;
    this.keys.d = false;
    this.keys.ArrowUp = false;
    this.keys.ArrowDown = false;
    this.keys.ArrowLeft = false;
    this.keys.ArrowRight = false;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private syncVisuals(dt: number, snapCamera = false): void {
    const p = this.physics;

    // 1. Update player drone ball transform & spinning props
    this.playerRig.root.position.copy(p.position);
    this.playerRig.root.quaternion.copy(p.quaternion);
    this.playerRig.root.visible = this.tuning.cameraMode !== 'fpv';

    for (let i = 0; i < 4; i++) {
      this.playerRig.propRotors[i].rotation.y = p.rotorAngles[i];
    }

    // Player LED shifts crimson when stalled, cyan normally
    const ledHex = p.stallLocked ? 0xef4444 : 0x06b6d4;
    this.playerRig.ledMaterial.color.setHex(ledHex);
    this.playerRig.ledMaterial.emissive.setHex(ledHex);

    // Dynamic floor contact shadow scaled by height
    this.playerRig.contactShadow.position.set(p.position.x, 0.015, p.position.z);
    const pScale = 1 + p.position.y * 0.25;
    this.playerRig.contactShadow.scale.set(pScale, pScale, 1);
    const pShMat = this.playerRig.contactShadow.material as THREE.MeshBasicMaterial;
    pShMat.opacity = Math.max(0.08, 0.48 - p.position.y * 0.08);
    this.playerRig.contactShadow.visible = true;

    // 2. Update AI Defenders
    for (let dIdx = 0; dIdx < 2; dIdx++) {
      const def = p.defenders[dIdx];
      const rig = this.defenderRigs[dIdx];
      rig.root.visible = def.active;
      rig.contactShadow.visible = def.active;
      if (!def.active) continue;

      rig.root.position.copy(def.position);
      rig.root.quaternion.copy(def.quaternion);
      for (let i = 0; i < 4; i++) {
        const dir = i === 0 || i === 2 ? 1 : -1;
        rig.propRotors[i].rotation.y = def.rotorAngle * dir;
      }

      rig.contactShadow.position.set(def.position.x, 0.015, def.position.z);
      const dScale = 1 + def.position.y * 0.25;
      rig.contactShadow.scale.set(dScale, dScale, 1);
      (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.08,
        0.46 - def.position.y * 0.08
      );
    }

    // 3. Camera Rig (FPV / Chase / Pilot Stand)
    const speed = p.velocity.length();
    const targetFov =
      this.tuning.cameraMode === 'fpv'
        ? 78 + Math.min(18, speed * 1.35)
        : this.tuning.cameraMode === 'chase'
          ? 64 + Math.min(10, speed * 0.7)
          : 54;

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.tuning.cameraMode === 'fpv') {
      // FPV mounted inside nose of drone with adjustable camera uptilt
      _vec3A.set(0, 0.02, -0.06).applyQuaternion(p.quaternion);
      this.camera.position.copy(p.position).add(_vec3A);

      _quatUptilt.setFromAxisAngle(_xAxis, this.tuning.fpvUptiltDeg * DEG2RAD);
      _camDesiredQuat.copy(p.quaternion).multiply(_quatUptilt);

      if (snapCamera) {
        this.camera.quaternion.copy(_camDesiredQuat);
      } else {
        this.camera.quaternion.slerp(_camDesiredQuat, 1 - Math.exp(-26 * dt));
      }
    } else if (this.tuning.cameraMode === 'chase') {
      // Smooth third-person trailing view aligned to drone yaw
      _quatYaw.setFromAxisAngle(_yAxis, p.yaw);
      _vec3A.copy(_localFwd).applyQuaternion(_quatYaw);
      _camTargetPos
        .copy(p.position)
        .addScaledVector(_vec3A, -1.65)
        .add(_vec3B.set(0, 0.58, 0));

      // Keep chase cam inside Skyfence ceiling & floor
      _camTargetPos.x = THREE.MathUtils.clamp(_camTargetPos.x, -ARENA.halfWidth + 0.25, ARENA.halfWidth - 0.25);
      _camTargetPos.y = THREE.MathUtils.clamp(_camTargetPos.y, 0.35, ARENA.height - 0.2);
      _camTargetPos.z = THREE.MathUtils.clamp(_camTargetPos.z, -ARENA.halfLength + 0.25, ARENA.halfLength - 0.25);

      _camLookTarget.copy(p.position).addScaledVector(_vec3A, 1.8);

      if (snapCamera) {
        this.chaseCamPos.copy(_camTargetPos);
        this.currentLookAt.copy(_camLookTarget);
      } else {
        const k = 1 - Math.exp(-8.5 * dt);
        this.chaseCamPos.lerp(_camTargetPos, k);
        this.currentLookAt.lerp(_camLookTarget, k);
      }
      this.camera.position.copy(this.chaseCamPos);
      this.camera.lookAt(this.currentLookAt);
    } else {
      // Sideline Pilot Stand camera overlooking entire 16m arena
      _camTargetPos.set(5.6, 2.35, 3.8);
      _camLookTarget.set(
        THREE.MathUtils.clamp(p.position.x * 0.4, -1.5, 1.5),
        THREE.MathUtils.clamp(p.position.y * 0.5 + 1.0, 1.4, 3.2),
        THREE.MathUtils.clamp(p.position.z * 0.65 - 1.2, -5.5, 3.5)
      );

      if (snapCamera) {
        this.standCamPos.copy(_camTargetPos);
        this.currentLookAt.copy(_camLookTarget);
      } else {
        const k = 1 - Math.exp(-4.5 * dt);
        this.standCamPos.lerp(_camTargetPos, k);
        this.currentLookAt.lerp(_camLookTarget, k);
      }
      this.camera.position.copy(this.standCamPos);
      this.camera.lookAt(this.currentLookAt);
    }

    // Apply micro impact shake
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const mag = this.shakeStrength * (this.shakeTimer / 0.18);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    }

    this.arena.update(dt);
  }

  private emitTelemetry(): void {
    const snap = this.physics.getTelemetry(this.tuning);
    snap.keys = {...this.keys};
    this.callbacks.onTelemetry(snap);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl && gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    if (!this.contextLost && !this.paused) {
      const events = this.physics.step(dt, this.keys, this.tuning);

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.kind === 'goal') {
          this.arena.attackGoal.triggerFlash('goal');
          this.audio.playGoalHorn();
          this.pushEvent('goal', '進球得分！', `耗時 ${ev.detail ?? ''}`);
          this.lastGoalResetTimer = 1.6;
        } else if (ev.kind === 'rim') {
          this.arena.attackGoal.triggerFlash('rim');
          this.audio.playImpact('rim', ev.intensity);
          this.shakeTimer = 0.14;
          this.shakeStrength = 0.04 * ev.intensity;
        } else if (ev.kind === 'net') {
          this.audio.playImpact('net', ev.intensity);
          this.shakeTimer = 0.1;
          this.shakeStrength = 0.025 * ev.intensity;
        } else if (ev.kind === 'drone') {
          this.audio.playImpact('drone', ev.intensity);
          this.shakeTimer = 0.18;
          this.shakeStrength = 0.06 * ev.intensity;
          this.pushEvent('block', '與防守球機發生碰撞反彈');
        } else if (ev.kind === 'stall') {
          this.audio.playStallAlert();
          this.pushEvent('stall', '觸發堵轉過載保護', `${ev.detail ?? ''} · 按 E 可立即復位`);
        } else if (ev.kind === 'recover') {
          this.pushEvent('recover', '馬達過載保護已恢復正常');
        } else if (ev.kind === 'lowbat') {
          this.pushEvent('lowbat', 'LiPo 電壓偏低警告', '推力可能衰減，建議更換電池');
        }
      }

      // Auto-stage player nicely back at attack spawn after scoring celebration flash
      if (this.lastGoalResetTimer > 0) {
        this.lastGoalResetTimer -= dt;
        if (this.lastGoalResetTimer <= 0) {
          this.physics.resetDrone(true);
        }
      }

      this.audio.updateMotors(
        this.physics.motorOmega,
        this.physics.velocity.length(),
        this.physics.stallLocked
      );

      this.syncVisuals(dt, false);
      this.renderer.render(this.scene, this.camera);

      this.telemetryAccum += dt;
      if (this.telemetryAccum >= 0.05) {
        this.telemetryAccum = 0;
        this.emitTelemetry();
      }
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
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.audio.dispose();
    this.arena.dispose();
    this.playerRig.dispose();
    this.defenderRigs[0].dispose();
    this.defenderRigs[1].dispose();
    this.textures.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
