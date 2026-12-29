import * as THREE from 'three';
import {ARENA} from '../types/drone';
import type {ProceduralTextureSet} from './textures';

export interface DroneBallRig {
  root: THREE.Group;
  cageGroup: THREE.Group;
  propRotors: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  ledMaterial: THREE.MeshStandardMaterial;
  fpvMount: THREE.Object3D;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

export interface GoalHoopRig {
  group: THREE.Group;
  ringLedMat: THREE.MeshStandardMaterial;
  triggerFlash: (kind: 'goal' | 'rim') => void;
  update: (dt: number) => void;
}

export interface ArenaRig {
  group: THREE.Group;
  attackGoal: GoalHoopRig;
  homeGoal: GoalHoopRig;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Multi-part procedural Class 40 (40cm diameter) Drone Soccer Ball
 * Parts: geodesic ribbed carbon cage, central X-frame, 4 brushless motors w/ copper stators,
 * 4 spinning 3-blade propellers, LiPo battery pack, FC stack, LED team ring, FPV camera & antenna.
 */
export function createDroneBallModel(
  textures: ProceduralTextureSet,
  options: {
    ledColor: number;
    isPlayer?: boolean;
  }
): DroneBallRig {
  const root = new THREE.Group();
  const disposables: Array<{dispose: () => void}> = [];

  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials with distinct roughness/metalness variation (>= 0.25)
  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.carbonColor,
      bumpMap: textures.carbonBump,
      bumpScale: 0.004,
      roughness: 0.34,
      metalness: 0.28,
    })
  );

  const aluminumMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.22,
      clearcoat: 0.3,
    })
  );

  const darkPolymerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161b24,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const copperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc26c3a,
      metalness: 0.88,
      roughness: 0.28,
    })
  );

  const propMat = track(
    new THREE.MeshStandardMaterial({
      color: options.isPlayer ? 0x0ea5e9 : 0xf59e0b,
      roughness: 0.38,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
    })
  );

  const ledMaterial = track(
    new THREE.MeshStandardMaterial({
      color: options.ledColor,
      emissive: new THREE.Color(options.ledColor),
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.05,
    })
  );

  const lensMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x05080f,
      metalness: 0.2,
      roughness: 0.05,
      clearcoat: 1.0,
    })
  );

  // 1. Protective spherical carbon cage (radius = 0.20m)
  const cageGroup = new THREE.Group();
  const r = ARENA.ballRadius;

  // Primary meridian & equatorial guard rings (beveled ribbon tubes)
  const ringGeo = track(new THREE.TorusGeometry(r, 0.0085, 8, 36));
  const ringSpecs: Array<[number, number, number]> = [
    [Math.PI / 2, 0, 0], // Equator
    [0, 0, 0], // Front-back vertical
    [0, Math.PI / 2, 0], // Left-right vertical
    [0, Math.PI / 4, 0], // Diagonal 45
    [0, -Math.PI / 4, 0], // Diagonal -45
    [Math.PI / 4, 0, 0], // Pitched 45
    [-Math.PI / 4, 0, 0], // Pitched -45
  ];
  ringSpecs.forEach(([rx, ry, rz]) => {
    const m = new THREE.Mesh(ringGeo, carbonMat);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    cageGroup.add(m);
  });

  // Upper & lower reinforcement latitude rings
  const latGeo = track(new THREE.TorusGeometry(r * 0.78, 0.0065, 8, 28));
  const topLat = new THREE.Mesh(latGeo, carbonMat);
  topLat.rotation.x = Math.PI / 2;
  topLat.position.y = r * 0.62;
  cageGroup.add(topLat);
  const botLat = new THREE.Mesh(latGeo, carbonMat);
  botLat.rotation.x = Math.PI / 2;
  botLat.position.y = -r * 0.62;
  cageGroup.add(botLat);

  // Team identification LED strip ring slightly recessed inside equator
  const ledRingGeo = track(new THREE.TorusGeometry(r - 0.011, 0.0055, 6, 36));
  const ledEquator = new THREE.Mesh(ledRingGeo, ledMaterial);
  ledEquator.rotation.x = Math.PI / 2;
  cageGroup.add(ledEquator);

  // Rear vertical LED arc for unmistakable orientation
  const rearLedArc = new THREE.Mesh(
    track(new THREE.TorusGeometry(r - 0.011, 0.005, 6, 20, Math.PI * 0.7)),
    ledMaterial
  );
  rearLedArc.rotation.y = Math.PI / 2;
  rearLedArc.rotation.z = Math.PI * 0.15;
  cageGroup.add(rearLedArc);

  // Small protective node caps at poles
  const capGeo = track(new THREE.CylinderGeometry(0.022, 0.026, 0.01, 12));
  const topCap = new THREE.Mesh(capGeo, aluminumMat);
  topCap.position.y = r - 0.004;
  cageGroup.add(topCap);
  const botCap = new THREE.Mesh(capGeo, aluminumMat);
  botCap.position.y = -r + 0.004;
  cageGroup.add(botCap);

  root.add(cageGroup);

  // 2. Internal X-Frame Chassis (brushed aluminum + dark polymer deck)
  const armGeo = track(new THREE.BoxGeometry(0.24, 0.008, 0.018));
  const armA = new THREE.Mesh(armGeo, aluminumMat);
  armA.rotation.y = Math.PI / 4;
  armA.position.y = -0.012;
  root.add(armA);

  const armB = new THREE.Mesh(armGeo, aluminumMat);
  armB.rotation.y = -Math.PI / 4;
  armB.position.y = -0.012;
  root.add(armB);

  const fcPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.056, 0.024, 0.056)), darkPolymerMat);
  fcPlate.position.y = 0.004;
  root.add(fcPlate);

  // 6S LiPo battery pack strapped underneath
  const lipoPack = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.032, 0.088)), darkPolymerMat);
  lipoPack.position.y = -0.034;
  root.add(lipoPack);

  const lipoBand = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.046, 0.034, 0.018)),
    ledMaterial
  );
  lipoBand.position.y = -0.034;
  root.add(lipoBand);

  // 3. Four Brushless Motors (M1 FR, M2 RR, M3 RL, M4 FL) + 3-Blade Propellers
  // Drone faces -Z
  const motorPositions: Array<[number, number]> = [
    [0.085, -0.085], // M1 Front-Right (CCW)
    [0.085, 0.085], // M2 Rear-Right (CW)
    [-0.085, 0.085], // M3 Rear-Left (CCW)
    [-0.085, -0.085], // M4 Front-Left (CW)
  ];

  const bellGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 14));
  const statorGeo = track(new THREE.CylinderGeometry(0.013, 0.013, 0.009, 12));
  const hubGeo = track(new THREE.CylinderGeometry(0.006, 0.008, 0.01, 10));
  const bladeGeo = track(new THREE.BoxGeometry(0.052, 0.0022, 0.012));

  const propRotors: THREE.Group[] = [];

  motorPositions.forEach(([mx, mz]) => {
    const motorGroup = new THREE.Group();
    motorGroup.position.set(mx, 0.0, mz);

    const stator = new THREE.Mesh(statorGeo, copperMat);
    stator.position.y = 0.001;
    motorGroup.add(stator);

    const bell = new THREE.Mesh(bellGeo, aluminumMat);
    bell.position.y = 0.008;
    motorGroup.add(bell);

    const rotor = new THREE.Group();
    rotor.position.y = 0.02;

    const hub = new THREE.Mesh(hubGeo, darkPolymerMat);
    rotor.add(hub);

    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.y = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, propMat);
      blade.position.x = 0.029;
      blade.rotation.x = 0.22; // aerodynamic pitch
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }

    motorGroup.add(rotor);
    propRotors.push(rotor);
    root.add(motorGroup);
  });

  // 4. Nose FPV Camera Pod & Top Antenna (facing -Z)
  const camBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.024, 0.028)), darkPolymerMat);
  camBody.position.set(0, 0.024, -0.058);
  root.add(camBody);

  const camLens = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.009, 0.01, 0.016, 14)),
    lensMat
  );
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, 0.024, -0.075);
  root.add(camLens);

  const antennaStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.003, 0.004, 0.085, 8)),
    darkPolymerMat
  );
  antennaStem.position.set(0, 0.055, 0.048);
  antennaStem.rotation.x = -0.3;
  root.add(antennaStem);

  const fpvMount = new THREE.Object3D();
  fpvMount.position.set(0, 0.028, -0.105);
  root.add(fpvMount);

  // 5. Dynamic floor contact shadow (updated externally to stay at y = 0.015)
  const shadowGeo = track(new THREE.PlaneGeometry(0.95, 0.95));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.015;
  contactShadow.renderOrder = 1;

  return {
    root,
    cageGroup,
    propRotors: propRotors as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    ledMaterial,
    fpvMount,
    contactShadow,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Suspended official FIDA Class 40 Goal Hoop:
 * Inner diameter 60cm (r=0.30m), Outer diameter 100cm (r=0.50m), tube radius 0.10m.
 */
function createGoalHoop(
  zPos: number,
  colorHex: number,
  isTargetAttackGoal: boolean
): GoalHoopRig {
  const group = new THREE.Group();
  group.position.set(0, ARENA.goalHeight, zPos);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1e2532,
    roughness: 0.48,
    metalness: 0.55,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  });

  const baseColor = new THREE.Color(colorHex);
  const ringLedMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor.clone(),
    emissiveIntensity: isTargetAttackGoal ? 1.85 : 1.05,
    roughness: 0.22,
    metalness: 0.1,
  });

  // Main structural torus ring (official 60cm inner / 100cm outer)
  const mainTorus = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.goalMajorRadius, ARENA.goalTubeRadius * 0.92, 18, 48),
    housingMat
  );
  mainTorus.castShadow = true;
  mainTorus.receiveShadow = true;
  group.add(mainTorus);

  // Inner luminous scoring ring facing the arena
  const innerLedGeo = new THREE.TorusGeometry(ARENA.goalInnerRadius + 0.015, 0.016, 10, 48);
  const frontLed = new THREE.Mesh(innerLedGeo, ringLedMat);
  frontLed.position.z = isTargetAttackGoal ? 0.072 : -0.072;
  group.add(frontLed);

  const backLed = new THREE.Mesh(innerLedGeo, ringLedMat);
  backLed.position.z = isTargetAttackGoal ? -0.072 : 0.072;
  group.add(backLed);

  // Outer perimeter accent band
  const outerBand = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.goalOuterRadius - 0.01, 0.015, 10, 48),
    ringLedMat
  );
  group.add(outerBand);

  // Brushed steel suspension collar brackets & overhead cables up to y = ARENA.height (4.5m)
  const cableLen = ARENA.height - ARENA.goalHeight - ARENA.goalMajorRadius;
  const cableGeo = new THREE.CylinderGeometry(0.011, 0.011, cableLen, 8);
  const clampGeo = new THREE.BoxGeometry(0.07, 0.06, 0.08);
  [-0.24, 0.24].forEach((cx) => {
    const angleY = Math.sqrt(Math.max(0.01, ARENA.goalMajorRadius * ARENA.goalMajorRadius - cx * cx));
    const clamp = new THREE.Mesh(clampGeo, trimMat);
    clamp.position.set(cx, angleY + 0.06, 0);
    group.add(clamp);

    const cable = new THREE.Mesh(cableGeo, trimMat);
    cable.position.set(cx, angleY + 0.06 + cableLen * 0.5, 0);
    group.add(cable);
  });

  // Flash state machine
  let flashTimer = 0;
  let flashKind: 'goal' | 'rim' | null = null;
  const emeraldColor = new THREE.Color(0x10b981);
  const amberColor = new THREE.Color(0xf59e0b);

  return {
    group,
    ringLedMat,
    triggerFlash: (kind: 'goal' | 'rim') => {
      flashKind = kind;
      flashTimer = kind === 'goal' ? 1.1 : 0.35;
    },
    update: (dt: number) => {
      if (flashTimer > 0 && flashKind) {
        flashTimer = Math.max(0, flashTimer - dt);
        const t = flashTimer / (flashKind === 'goal' ? 1.1 : 0.35);
        const target = flashKind === 'goal' ? emeraldColor : amberColor;
        ringLedMat.color.copy(baseColor).lerp(target, t);
        ringLedMat.emissive.copy(baseColor).lerp(target, t);
        ringLedMat.emissiveIntensity = (isTargetAttackGoal ? 1.85 : 1.05) + t * (flashKind === 'goal' ? 2.4 : 1.2);
      } else {
        ringLedMat.color.copy(baseColor);
        ringLedMat.emissive.copy(baseColor);
        ringLedMat.emissiveIntensity = isTargetAttackGoal ? 1.85 : 1.05;
      }
    },
  };
}

/**
 * Official FIDA / FAI F9A-A 16m × 7m × 4.5m Indoor Netted Skyfence Arena
 */
export function createArenaModel(textures: ProceduralTextureSet): ArenaRig {
  const group = new THREE.Group();

  const W = ARENA.width; // 7m
  const L = ARENA.length; // 16m
  const H = ARENA.height; // 4.5m
  const hw = ARENA.halfWidth; // 3.5m
  const hl = ARENA.halfLength; // 8.0m

  // 1. Extended athletic hall outer floor apron (prevents floating cage in void)
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x0e131b,
    roughness: 0.88,
    metalness: 0.08,
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(46, 54), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.025;
  apron.receiveShadow = true;
  group.add(apron);

  // 2. Official 16m × 7m playable sport court floor
  const courtMat = new THREE.MeshStandardMaterial({
    map: textures.courtColor,
    roughnessMap: textures.courtRoughness,
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const courtFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), courtMat);
  courtFloor.rotation.x = -Math.PI / 2;
  courtFloor.position.y = 0;
  courtFloor.receiveShadow = true;
  group.add(courtFloor);

  // 3. Structural Skyfence Aluminum Truss Posts & Top/Bottom Perimeter Rails
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.82,
    roughness: 0.34,
  });
  const accentStripMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.65,
    roughness: 0.42,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.62,
    metalness: 0.15,
  });

  // Vertical modular posts every 4m along side walls
  const postGeo = new THREE.BoxGeometry(0.11, H + 0.1, 0.11);
  const zPosts = [-hl, -4, 0, 4, hl];
  zPosts.forEach((z) => {
    [-hw, hw].forEach((x) => {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(x, H * 0.5, z);
      post.castShadow = true;
      group.add(post);
    });
  });

  // Center end-wall posts
  [-hl, hl].forEach((z) => {
    [-1.75, 1.75].forEach((x) => {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(x, H * 0.5, z);
      group.add(post);
    });
  });

  // Top & Bottom perimeter beams + overhead roof rafters
  const sideBeamGeo = new THREE.BoxGeometry(0.1, 0.1, L + 0.12);
  const endBeamGeo = new THREE.BoxGeometry(W + 0.12, 0.1, 0.1);
  [-hw, hw].forEach((x) => {
    const topBeam = new THREE.Mesh(sideBeamGeo, frameMat);
    topBeam.position.set(x, H, 0);
    group.add(topBeam);

    const lowKick = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.34, L + 0.08),
      boardMat
    );
    lowKick.position.set(x, 0.17, 0);
    group.add(lowKick);
  });

  [-hl, hl].forEach((z) => {
    const topBeam = new THREE.Mesh(endBeamGeo, frameMat);
    topBeam.position.set(0, H, z);
    group.add(topBeam);

    const lowKick = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.08, 0.34, 0.08),
      boardMat
    );
    lowKick.position.set(0, 0.17, z);
    group.add(lowKick);
  });

  // Transverse roof rafters + hanging linear LED light fixtures
  const rafterGeo = new THREE.BoxGeometry(W + 0.12, 0.09, 0.09);
  const ledFixtureMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: new THREE.Color(0xdce8f8),
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const fixtureHousingGeo = new THREE.BoxGeometry(3.8, 0.06, 0.18);
  const fixtureLensGeo = new THREE.BoxGeometry(3.6, 0.025, 0.11);

  [-6.2, -3.1, 0, 3.1, 6.2].forEach((z) => {
    const rafter = new THREE.Mesh(rafterGeo, frameMat);
    rafter.position.set(0, H + 0.04, z);
    group.add(rafter);

    const housing = new THREE.Mesh(fixtureHousingGeo, accentStripMat);
    housing.position.set(0, H + 0.18, z);
    group.add(housing);

    const lens = new THREE.Mesh(fixtureLensGeo, ledFixtureMat);
    lens.position.set(0, H + 0.145, z);
    group.add(lens);
  });

  // 4. Braided Protective Skyfence Netting (sides, ends, ceiling)
  const makeNetMat = (repX: number, repY: number, opacity: number) => {
    const tex = textures.netAlpha.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = textures.netAlpha.anisotropy;
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      color: 0x94a3b8,
    });
  };

  const sideNetGeo = new THREE.PlaneGeometry(L, H - 0.32);
  const sideNetMat = makeNetMat(26, 7, 0.26);
  [-hw, hw].forEach((x, idx) => {
    const net = new THREE.Mesh(sideNetGeo, sideNetMat);
    net.position.set(x, (H + 0.32) * 0.5, 0);
    net.rotation.y = idx === 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(net);
  });

  const endNetGeo = new THREE.PlaneGeometry(W, H - 0.32);
  const endNetMat = makeNetMat(12, 7, 0.28);
  [-hl, hl].forEach((z) => {
    const net = new THREE.Mesh(endNetGeo, endNetMat);
    net.position.set(0, (H + 0.32) * 0.5, z);
    group.add(net);
  });

  const ceilNetGeo = new THREE.PlaneGeometry(W, L);
  const ceilNet = new THREE.Mesh(ceilNetGeo, makeNetMat(12, 26, 0.16));
  ceilNet.rotation.x = Math.PI / 2;
  ceilNet.position.set(0, H, 0);
  group.add(ceilNet);

  // Subtle colored edge accent strips along attack end (-Z) vs home end (+Z) for spatial clarity in FPV
  const cyanStripMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: new THREE.Color(0x06b6d4),
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  const amberStripMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });

  const endAccentGeo = new THREE.BoxGeometry(W, 0.045, 0.05);
  const attackTopAccent = new THREE.Mesh(endAccentGeo, cyanStripMat);
  attackTopAccent.position.set(0, H - 0.06, -hl + 0.03);
  group.add(attackTopAccent);

  const attackBotAccent = new THREE.Mesh(endAccentGeo, cyanStripMat);
  attackBotAccent.position.set(0, 0.35, -hl + 0.03);
  group.add(attackBotAccent);

  const homeBotAccent = new THREE.Mesh(endAccentGeo, amberStripMat);
  homeBotAccent.position.set(0, 0.35, hl - 0.03);
  group.add(homeBotAccent);

  // Subtle stadium backwall columns outside cage for environmental depth
  const pillarGeo = new THREE.BoxGeometry(0.65, 11, 0.65);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x131924,
    roughness: 0.78,
    metalness: 0.25,
  });
  [-11, -3.5, 3.5, 11].forEach((z) => {
    [-10.5, 10.5].forEach((x) => {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(x, 5.5, z);
      group.add(pillar);
    });
  });

  // Subtle Pilot Stand bench silhouette on right sideline (+X)
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.65,
    metalness: 0.35,
  });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.48, 4.2), benchMat);
  bench.position.set(hw + 1.35, 0.24, 3.2);
  group.add(bench);

  // 5. Dual Official Suspended Goal Hoops
  const attackGoal = createGoalHoop(-ARENA.goalZ, 0x06b6d4, true); // Cyan Target Goal (-Z)
  const homeGoal = createGoalHoop(ARENA.goalZ, 0xf59e0b, false); // Amber Home Goal (+Z)
  group.add(attackGoal.group);
  group.add(homeGoal.group);

  return {
    group,
    attackGoal,
    homeGoal,
    update: (dt: number) => {
      attackGoal.update(dt);
      homeGoal.update(dt);
    },
    dispose: () => {
      const disposedMats = new Set<THREE.Material>();
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedTex = new Set<THREE.Texture>();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            mesh.geometry.dispose();
            disposedGeos.add(mesh.geometry);
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && !disposedMats.has(m)) {
              const std = m as THREE.MeshBasicMaterial;
              if (std.map && std.map !== textures.courtColor && std.map !== textures.netAlpha && !disposedTex.has(std.map)) {
                std.map.dispose();
                disposedTex.add(std.map);
              }
              m.dispose();
              disposedMats.add(m);
            }
          });
        }
      });
    },
  };
}
