import * as THREE from 'three';
import { RP_PLACE_MAP } from './economy';
import {
  ALL_CAR_IDS,
  GARAGE_BAYS,
  GARAGE_CENTER,
  GARAGE_SIZE,
  PARKING_BAYS,
  PARKING_LOT_CENTER,
  ROAD_SEGMENTS,
} from './specs';
import type { ProceduralTexturePack } from './textures';
import type { WorldBoxCollider, WorldRamp } from './types';

export interface WorldHandles {
  colliders: WorldBoxCollider[];
  ramps: WorldRamp[];
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  skyMat: THREE.MeshBasicMaterial;
  groundMat: THREE.MeshStandardMaterial;
  roadMats: THREE.MeshStandardMaterial[];
  pineMat: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshBasicMaterial;
  puddleMat: THREE.MeshStandardMaterial;
  mistMat: THREE.MeshBasicMaterial;
  parkingGuideGroup: THREE.Group;
  parkingCornerMat: THREE.MeshBasicMaterial;
  setActiveParkingBay: (bayIndex: number, status: 'approach' | 'aligning' | 'parked') => void;
  update: (elapsed: number) => void;
}

/**
 * Generates a natural curved coastal mountain ridge ring surrounding the
 * non-ocean horizon (eliminates pyramid ConeGeometry silhouettes).
 */
function buildMountainRidgeRing(): THREE.Mesh {
  const segs = 96;
  const rows = 5;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const col = new THREE.Color();

  for (let r = 0; r <= rows; r++) {
    const t = r / rows; // 0 = inner base, 1 = outer base
    const radiusBase = 240 + t * 185;
    for (let i = 0; i <= segs; i++) {
      // Sweep from south-east around south, west, north to north-east (leaving east ocean open!)
      const angle = (i / segs) * Math.PI * 1.48 + Math.PI * 0.26;
      const noise1 = Math.sin(angle * 7.0 + 1.1) * 0.5 + 0.5;
      const noise2 = Math.sin(angle * 15.0 + 0.4) * 0.5 + 0.5;
      const noise3 = Math.cos(angle * 23.0 - 0.8) * 0.5 + 0.5;
      const ridgeEnv = Math.sin(t * Math.PI); // 0 at edges, 1 at crest
      const endFade = Math.sin((i / segs) * Math.PI); // taper down cleanly into ocean coastline
      // Dramatic layered rocky cliff bluffs & coastal crags
      const cliffStep = Math.pow(noise1, 0.72);
      const peakH = (36 + cliffStep * 68 + noise2 * 26 + noise3 * 16) * ridgeEnv * Math.pow(endFade, 0.42);
      const rad = radiusBase + (noise2 - 0.5) * 34;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      positions.push(x, peakH - 2, z);

      // Cool damp slate granite cliff faces rising into pale misty upper crests
      const hNorm = Math.min(1, peakH / 98);
      const rockTone = 0.21 + hNorm * 0.34 + (noise3 - 0.5) * 0.06;
      const mossMix = Math.max(0, 1 - hNorm * 2.2) * 0.14;
      col.setRGB(
        rockTone * 0.92 + mossMix * 0.12,
        rockTone * 0.97 + mossMix * 0.18,
        rockTone * 1.04 + mossMix * 0.06,
      );
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < segs; i++) {
      const a = r * (segs + 1) + i;
      const b = a + 1;
      const c = (r + 1) * (segs + 1) + i;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.04,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildWorld(scene: THREE.Scene, textures: ProceduralTexturePack): WorldHandles {
  const colliders: WorldBoxCollider[] = [];
  const ramps: WorldRamp[] = [];

  // 1. Dramatic Asphalt 8 Sunset Sky Dome
  const skyGeo = new THREE.SphereGeometry(720, 36, 22);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyDomeMap,
    side: THREE.BackSide,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // 2. Damp Mossy Mountain Ground Plane
  const groundGeo = new THREE.PlaneGeometry(1100, 1100);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    roughness: 0.88,
    metalness: 0.08,
    color: 0xaab0a2, // cool damp misty moss tint
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  // 3. Misty Silver-Slate Reflective Lake / Coast Water (East horizon)
  const oceanGeo = new THREE.PlaneGeometry(760, 1200, 1, 1);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x3a4d5c,
    roughness: 0.08,
    metalness: 0.62,
    envMapIntensity: 1.75,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(550, -0.35, 0);
  scene.add(oceanMesh);

  // Damp slate gravel shoulder & seawall
  const beach = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.4, 780),
    new THREE.MeshStandardMaterial({ color: 0x6f7476, roughness: 0.82, metalness: 0.1 }),
  );
  beach.position.set(174, -0.1, 0);
  beach.receiveShadow = true;
  scene.add(beach);

  // 4. Sculpted Smooth Coastal Mountain Ridge Ring
  const ridge = buildMountainRidgeRing();
  scene.add(ridge);

  // 5. Asphalt 8 Glossy Sun-Sheen Road Network (world-scaled UVs + zero Z-fighting offsets!)
  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: 0xf1f5f9,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const yellowLineMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5c6062, roughness: 0.68, metalness: 0.16 });

  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalkMap,
    roughness: 0.65,
    metalness: 0.1,
  });
  const parkingMat = new THREE.MeshStandardMaterial({
    map: textures.parkingAsphaltMap,
    roughness: 0.56,
    metalness: 0.14,
  });

  const roadMats: THREE.MeshStandardMaterial[] = [];

  ROAD_SEGMENTS.forEach((seg, segIdx) => {
    if (seg.kind === 'garage') return;
    const isHoriz = seg.width > seg.length;
    // Slight deterministic Y offset between horizontal & vertical roads prevents ALL intersection Z-fighting!
    const topY =
      seg.kind === 'plaza'
        ? 0.032
        : seg.kind === 'parking'
          ? 0.044
          : isHoriz
            ? 0.068
            : 0.062;
    const thickness = topY;

    const roadMat =
      seg.kind === 'plaza'
        ? plazaMat
        : seg.kind === 'parking'
          ? parkingMat
          : new THREE.MeshStandardMaterial({
              map: textures.createTiledAsphalt(seg.width, seg.length),
              roughnessMap: textures.createTiledRoughness(seg.width, seg.length),
              roughness: 0.96, // scaled by puddle mask (0.02 mirror puddles vs 0.76 damp tarmac!)
              metalness: 0.5,
              envMapIntensity: 2.25,
            });
    if (seg.kind === 'road') {
      roadMats.push(roadMat);
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.width, thickness, seg.length), roadMat);
    mesh.position.set(seg.x, thickness / 2, seg.z);
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Wet gravel shoulder + concrete edge curb on main boulevards
    if (seg.kind === 'road' && segIdx < 6) {
      if (isHoriz) {
        for (const side of [-1, 1]) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(seg.width, 0.1, 1.45), curbMat);
          c.position.set(seg.x, 0.045, seg.z + side * (seg.length / 2 + 0.72));
          c.receiveShadow = true;
          scene.add(c);
        }
      } else {
        for (const side of [-1, 1]) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, seg.length), curbMat);
          c.position.set(seg.x + side * (seg.width / 2 + 0.72), 0.045, seg.z);
          c.receiveShadow = true;
          scene.add(c);
        }
      }
    }

    // Crisp lane dashes & edge lines (skip directly inside roundabout radius & intersections!)
    if (seg.kind === 'road') {
      const lineY = 0.078;
      if (isHoriz) {
        const dashCount = Math.floor(seg.width / 10);
        for (let i = 0; i < dashCount; i++) {
          const dx = seg.x - seg.width / 2 + 5 + i * 10;
          // Skip central roundabout and outer intersections
          if (seg.z === 0 && Math.abs(dx) < 12) continue;
          if (Math.abs(Math.abs(dx) - 135) < 12) continue;
          if (Math.abs(dx) < 11 && Math.abs(seg.z) === 135) continue;
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.24), yellowLineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(dx, lineY, seg.z);
          scene.add(dash);
        }
        for (const side of [-1, 1]) {
          const edge = new THREE.Mesh(new THREE.PlaneGeometry(seg.width - 2, 0.2), whiteLineMat);
          edge.rotation.x = -Math.PI / 2;
          edge.position.set(seg.x, lineY - 0.002, seg.z + side * (seg.length / 2 - 0.85));
          scene.add(edge);
        }
      } else {
        const dashCount = Math.floor(seg.length / 10);
        for (let i = 0; i < dashCount; i++) {
          const dz = seg.z - seg.length / 2 + 5 + i * 10;
          if (seg.x === 0 && Math.abs(dz) < 12) continue;
          if (Math.abs(Math.abs(dz) - 135) < 12) continue;
          if (Math.abs(dz) < 11 && Math.abs(seg.x) === 135) continue;
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 4.6), yellowLineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(seg.x, lineY, dz);
          scene.add(dash);
        }
        for (const side of [-1, 1]) {
          const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.2, seg.length - 2), whiteLineMat);
          edge.rotation.x = -Math.PI / 2;
          edge.position.set(seg.x + side * (seg.width / 2 - 0.85), lineY - 0.002, seg.z);
          scene.add(edge);
        }
      }
    }
  });

  // 5b. Dedicated Crisp Mirror-Like Roadside Rainwater Puddle Sheets
  //     Zero extra render passes — uses high-contrast misty sky dome PMREM for sharp glass-water reflections!
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0xc8d4de,
    roughness: 0.015,
    metalness: 0.92,
    envMapIntensity: 2.45,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const puddleDefs: [number, number, number, number, number][] = [
    // Right near Free World spawn boulevard so reflections shine immediately on frame 1!
    [-51.8, -1.5, 4.2, 11.5, 0.06],
    [-44.2, -9.8, 3.6, 8.8, -0.1],
    [-43.5, 2.5, 4.0, 9.6, 0.08],
    [-34, 6.2, 11.0, 3.8, 0.04],
    [-20, -6.5, 10.5, 3.6, -0.05],
    [18, 6.4, 12.0, 3.9, 0.03],
    [42, -6.3, 11.5, 3.8, -0.04],
    [-75, -6.4, 12.5, 4.0, 0.05],
    [-98, 6.1, 10.8, 3.6, -0.06],
    [6.3, 38, 3.8, 12.0, 0.05],
    [-6.2, -38, 3.9, 11.5, -0.04],
    [6.2, -74, 3.7, 10.5, 0.04],
    [129.5, -24, 4.2, 13.0, 0.05],
    [139.8, 28, 4.0, 11.0, -0.05],
    [-130, 32, 4.0, 12.5, 0.04],
    [-139.5, -44, 4.2, 11.8, -0.05],
    [-24, 139.5, 13.0, 4.2, 0.04],
    [32, 130.5, 11.5, 3.9, -0.04],
    [-34, -130.5, 12.5, 4.1, 0.05],
    [28, -139.5, 12.0, 4.0, -0.04],
  ];
  const puddleGeo = new THREE.CircleGeometry(1, 20);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleInst = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleDefs.length);
  const pDummy = new THREE.Object3D();
  puddleDefs.forEach(([px, pz, sx, sz, rot], idx) => {
    pDummy.position.set(px, 0.086, pz);
    pDummy.rotation.set(0, rot, 0);
    pDummy.scale.set(sx * 0.5, 1, sz * 0.5);
    pDummy.updateMatrix();
    puddleInst.setMatrixAt(idx, pDummy.matrix);
  });
  puddleInst.instanceMatrix.needsUpdate = true;
  puddleInst.computeBoundingSphere();
  scene.add(puddleInst);

  // Central Asphalt 8 Roundabout Sculpture & Illuminated Curb Ring
  const rbBase = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.45, 32),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.2 }),
  );
  rbBase.position.set(0, 0.22, 0);
  rbBase.receiveShadow = true;
  rbBase.castShadow = true;
  scene.add(rbBase);
  const rbRing = new THREE.Mesh(
    new THREE.TorusGeometry(7.15, 0.14, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  rbRing.rotation.x = Math.PI / 2;
  rbRing.position.set(0, 0.44, 0);
  scene.add(rbRing);
  const rbSculpt = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.85, 0.34, 42, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 }),
  );
  rbSculpt.position.set(0, 3.3, 0);
  rbSculpt.castShadow = true;
  scene.add(rbSculpt);
  const rbPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.8, 1.5, 20),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 }),
  );
  rbPlinth.position.set(0, 0.9, 0);
  scene.add(rbPlinth);
  colliders.push({ id: 'roundabout', minX: -6.8, maxX: 6.8, minZ: -6.8, maxZ: 6.8, height: 4, tag: 'curb' });

  // 6. HIGH-CONTRAST ASPHALT 8 APEX GARAGE SHOWROOM
  const garageGroup = new THREE.Group();
  garageGroup.position.set(GARAGE_CENTER.x, 0, GARAGE_CENTER.z);
  scene.add(garageGroup);

  const gW = GARAGE_SIZE.width;
  const gD = GARAGE_SIZE.depth;
  const gH = GARAGE_SIZE.height;

  const garageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(gW, 0.12, gD),
    new THREE.MeshStandardMaterial({
      map: textures.garageFloorMap,
      roughness: 0.18,
      metalness: 0.42,
      envMapIntensity: 1.25,
    }),
  );
  garageFloor.position.y = 0.06;
  garageFloor.receiveShadow = true;
  garageGroup.add(garageFloor);

  // Glowing amber showroom bay outline pads (4 bays side-by-side)
  const bayGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  for (const carId of ALL_CAR_IDS) {
    const bayPos = GARAGE_BAYS[carId];
    const localX = bayPos.x - GARAGE_CENTER.x;
    const localZ = bayPos.z - GARAGE_CENTER.z;
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.04, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x141923, roughness: 0.24, metalness: 0.5 }),
    );
    pad.position.set(localX, 0.12, localZ);
    pad.receiveShadow = true;
    garageGroup.add(pad);
    for (const sx of [-1.85, 1.85]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 6.4), bayGlowMat);
      strip.position.set(localX + sx, 0.13, localZ);
      garageGroup.add(strip);
    }
  }

  const wallConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.6, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x0b111b, roughness: 0.32, metalness: 0.85 });
  const glassCurtainMat = new THREE.MeshStandardMaterial({
    color: 0x9ec9ed,
    roughness: 0.1,
    metalness: 0.35,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.6), wallConcreteMat);
  backWall.position.set(0, gH / 2, -gD / 2 + 0.3);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  garageGroup.add(backWall);

  // Glowing horizontal amber architectural accent strip across back wall
  const backAccent = new THREE.Mesh(new THREE.BoxGeometry(gW - 1.6, 0.18, 0.12), bayGlowMat);
  backAccent.position.set(0, 3.6, -gD / 2 + 0.65);
  garageGroup.add(backAccent);

  for (const s of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.26, gH - 1.4, gD - 2.2), glassCurtainMat);
    sideGlass.position.set(s * (gW / 2 - 0.2), gH / 2, 0);
    garageGroup.add(sideGlass);
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, gD), wallConcreteMat);
    basePlinth.position.set(s * (gW / 2 - 0.28), 0.45, 0);
    basePlinth.castShadow = true;
    garageGroup.add(basePlinth);
    const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, gH, 1.1), steelMat);
    frontPillar.position.set(s * (gW / 2 - 0.48), gH / 2, gD / 2 - 0.55);
    frontPillar.castShadow = true;
    garageGroup.add(frontPillar);
    // Warm amber vertical showroom trim light on front pillars
    const pLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, gH - 1.2, 0.12), bayGlowMat);
    pLight.position.set(s * (gW / 2 - 0.48), gH / 2, gD / 2 + 0.04);
    garageGroup.add(pLight);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(gW + 2.0, 0.78, gD + 3.0), steelMat);
  roof.position.set(0, gH + 0.2, 0.8);
  roof.castShadow = true;
  garageGroup.add(roof);

  const ledStripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = -2; i <= 2; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, gD - 3.0), ledStripMat);
    led.position.set(i * 3.8, gH - 0.16, 0);
    garageGroup.add(led);
  }

  // Bright baked-style interior floor sheen (zero PointLight cost for smooth mobile FPS!)
  const garageGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(gW - 2, gD - 2),
    new THREE.MeshBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0.08, depthWrite: false }),
  );
  garageGlow.rotation.x = -Math.PI / 2;
  garageGlow.position.set(0, 0.145, 0);
  garageGroup.add(garageGlow);

  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 2.7),
    new THREE.MeshBasicMaterial({ map: textures.garageSignMap }),
  );
  signMesh.position.set(0, gH + 0.28, gD / 2 + 2.35);
  garageGroup.add(signMesh);

  colliders.push(
    { id: 'garage_back', minX: GARAGE_CENTER.x - gW / 2, maxX: GARAGE_CENTER.x + gW / 2, minZ: GARAGE_CENTER.z - gD / 2 - 0.4, maxZ: GARAGE_CENTER.z - gD / 2 + 0.8, height: gH, tag: 'garage' },
    { id: 'garage_left', minX: GARAGE_CENTER.x - gW / 2 - 0.4, maxX: GARAGE_CENTER.x - gW / 2 + 0.7, minZ: GARAGE_CENTER.z - gD / 2, maxZ: GARAGE_CENTER.z + gD / 2, height: gH, tag: 'garage' },
    { id: 'garage_right', minX: GARAGE_CENTER.x + gW / 2 - 0.7, maxX: GARAGE_CENTER.x + gW / 2 + 0.4, minZ: GARAGE_CENTER.z - gD / 2, maxZ: GARAGE_CENTER.z + gD / 2, height: gH, tag: 'garage' },
  );

  // 7. Architectural Downtown Skyline with Stepped Penthouses & Sunset Reflections
  const bldgMats = [
    new THREE.MeshStandardMaterial({ map: textures.buildingGlassMap, roughness: 0.18, metalness: 0.72, envMapIntensity: 1.25 }),
    new THREE.MeshStandardMaterial({ map: textures.buildingWarmMap, roughness: 0.72, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ map: textures.buildingModernMap, roughness: 0.5, metalness: 0.3 }),
  ];
  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const buildings: [number, number, number, number, number, number][] = [
    [45, -45, 22, 22, 48, 0],
    [82, -48, 26, 20, 34, 1],
    [48, -92, 24, 24, 62, 0],
    [88, -96, 22, 22, 28, 2],
    [114, -68, 18, 24, 42, 0],
    [-92, -102, 26, 22, 30, 1],
    [-50, -104, 24, 20, 38, 2],
    [-96, -34, 22, 24, 24, 1],
    [-96, 36, 24, 22, 28, 2],
    [-54, 46, 26, 24, 42, 0],
    [-92, 88, 24, 24, 32, 1],
    [-46, 94, 22, 20, 48, 0],
    [42, 98, 28, 22, 36, 1],
    [88, 96, 24, 22, 52, 0],
    [116, 42, 16, 26, 26, 2],
    [-168, -60, 26, 26, 30, 1],
    [-172, 40, 26, 26, 26, 2],
    [-60, -168, 28, 22, 24, 1],
    [55, -172, 28, 22, 36, 0],
    [0, 174, 34, 24, 28, 1],
  ];

  buildings.forEach(([bx, bz, bw, bd, bh, style], idx) => {
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bldgMats[style]);
    bMesh.position.set(bx, bh / 2, bz);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    scene.add(bMesh);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.65, 3.2, bd * 0.65), roofCapMat);
    crown.position.set(bx, bh + 1.6, bz);
    scene.add(crown);

    if (bh >= 42) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 10, 6), roofCapMat);
      spire.position.set(bx, bh + 8, bz);
      scene.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), beaconMat);
      beacon.position.set(bx, bh + 13.1, bz);
      scene.add(beacon);
    }

    colliders.push({
      id: `bldg_${idx}`,
      minX: bx - bw / 2,
      maxX: bx + bw / 2,
      minZ: bz - bd / 2,
      maxZ: bz + bd / 2,
      height: bh,
      tag: 'building',
    });
  });

  // 7b. Interactive RP Places: Supermarket, Car Dealership, Café & Fuel Station
  const rpPadMats: THREE.MeshBasicMaterial[] = [];
  const addRpEntryPad = (x: number, z: number, colorHex: number, radius = 3.2) => {
    const padMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    rpPadMats.push(padMat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.35, radius, 32), padMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.082, z);
    scene.add(ring);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.4, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.14, depthWrite: false }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.08, z);
    scene.add(disc);
  };

  // --- (A) APEX FRESH MARKET (Walk-In Supermarket) at (-26, 25), facing north toward boulevard z=0 ---
  {
    const mk = RP_PLACE_MAP.supermarket;
    const g = new THREE.Group();
    g.position.set(mk.x, 0, mk.z);

    // Concrete shopping apron & parking stripes connecting straight to z=0 boulevard
    const apron = new THREE.Mesh(new THREE.BoxGeometry(28, 0.05, 22), plazaMat);
    apron.position.set(0, 0.025, -4.5);
    apron.receiveShadow = true;
    g.add(apron);
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.6), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(i * 3.4, 0.06, -9.8);
      g.add(stripe);
    }

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe5e9ec, roughness: 0.72, metalness: 0.05 });
    const innerFloorMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ea, roughness: 0.42, metalness: 0.08 });
    const emMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4, metalness: 0.25 });
    const storeGlass = new THREE.MeshStandardMaterial({ color: 0xaedbc9, roughness: 0.14, metalness: 0.35, transparent: true, opacity: 0.45, depthWrite: false });
    const mH = 5.8;
    const doorW = 6.0;
    const wingW = (mk.width - doorW) / 2;

    // Bright interior tile floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(mk.width - 0.3, 0.08, mk.depth - 0.3), innerFloorMat);
    floor.position.set(0, 0.04, 0);
    floor.receiveShadow = true;
    g.add(floor);

    // Open-front hollow shell: Back wall, Left/Right walls, Roof, and Left/Right glass wings (center door OPEN!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(mk.width, mH, 0.5), wallMat);
    backWall.position.set(0, mH / 2, mk.depth / 2 - 0.25);
    backWall.receiveShadow = true;
    g.add(backWall);

    for (const s of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, mH, mk.depth), wallMat);
      sideWall.position.set(s * (mk.width / 2 - 0.25), mH / 2, 0);
      g.add(sideWall);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 4.1, 0.22), storeGlass);
      wing.position.set(s * (doorW / 2 + wingW / 2), 2.05, -mk.depth / 2 + 0.15);
      g.add(wing);

      const wingBase = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.65, 0.45), wallMat);
      wingBase.position.set(s * (doorW / 2 + wingW / 2), 0.325, -mk.depth / 2 + 0.2);
      g.add(wingBase);
    }

    // Header above open doorway + Roof + glowing interior ceiling strips
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.6, 1.5, 0.45), wallMat);
    lintel.position.set(0, mH - 0.75, -mk.depth / 2 + 0.2);
    g.add(lintel);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(mk.width + 0.6, 0.45, mk.depth + 0.8), wallMat);
    roof.position.set(0, mH + 0.15, -0.2);
    roof.castShadow = true;
    g.add(roof);
    const ceilingStripMat = new THREE.MeshBasicMaterial({ color: 0xecfdf5 });
    for (const cz of [-2.2, 1.8]) {
      const cStrip = new THREE.Mesh(new THREE.BoxGeometry(mk.width - 4, 0.08, 0.4), ceilingStripMat);
      cStrip.position.set(0, mH - 0.15, cz);
      g.add(cStrip);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(mk.width + 0.8, 0.42, 2.4), emMat);
    awning.position.set(0, 4.35, -mk.depth / 2 - 1.1);
    g.add(awning);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 2.5), new THREE.MeshBasicMaterial({ map: textures.supermarketSignMap }));
    sign.position.set(0, 5.7, -mk.depth / 2 - 0.15);
    sign.rotation.y = Math.PI;
    g.add(sign);

    // Interior Stocked Grocery Shelves (2 side aisles + colorful product blocks)
    const shelfFrameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
    const stockColors = [0x22c55e, 0xf59e0b, 0x38bdf8, 0xef4444];
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sx = sIdx === 0 ? -7.2 : 7.2;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.1, 1.0), shelfFrameMat);
      shelf.position.set(sx, 1.05, 1.2);
      g.add(shelf);
      const goods = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.4, 1.12),
        new THREE.MeshBasicMaterial({ color: stockColors[sIdx * 2] }),
      );
      goods.position.set(sx, 1.2, 1.2);
      g.add(goods);
    }

    // Interior Checkout Counter straight ahead when you walk in!
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 1.25), emMat);
    counter.position.set(0, 0.525, 3.2);
    g.add(counter);
    const registerTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.6), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    registerTop.position.set(0, 1.32, 3.2);
    g.add(registerTop);

    // Shopping cart corral beside storefront
    const corral = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.6), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.35, wireframe: true }));
    corral.position.set(-7.5, 0.45, -mk.depth / 2 - 2.2);
    g.add(corral);

    scene.add(g);
    addRpEntryPad(mk.entryX, mk.entryZ, 0x10b981, 3.0);
    // Interior checkout purchase pad!
    addRpEntryPad(mk.x, mk.z + 1.0, 0x34d399, 1.9);

    // Wall-only colliders (center front doorway stays COMPLETELY OPEN for walking in!)
    colliders.push(
      { id: 'rp_mk_back', minX: mk.x - mk.width / 2, maxX: mk.x + mk.width / 2, minZ: mk.z + mk.depth / 2 - 0.6, maxZ: mk.z + mk.depth / 2 + 0.4, height: mH, tag: 'building' },
      { id: 'rp_mk_left', minX: mk.x - mk.width / 2 - 0.4, maxX: mk.x - mk.width / 2 + 0.5, minZ: mk.z - mk.depth / 2, maxZ: mk.z + mk.depth / 2, height: mH, tag: 'building' },
      { id: 'rp_mk_right', minX: mk.x + mk.width / 2 - 0.5, maxX: mk.x + mk.width / 2 + 0.4, minZ: mk.z - mk.depth / 2, maxZ: mk.z + mk.depth / 2, height: mH, tag: 'building' },
      { id: 'rp_mk_fl', minX: mk.x - mk.width / 2, maxX: mk.x - doorW / 2, minZ: mk.z - mk.depth / 2 - 0.3, maxZ: mk.z - mk.depth / 2 + 0.5, height: 4.5, tag: 'building' },
      { id: 'rp_mk_fr', minX: mk.x + doorW / 2, maxX: mk.x + mk.width / 2, minZ: mk.z - mk.depth / 2 - 0.3, maxZ: mk.z - mk.depth / 2 + 0.5, height: 4.5, tag: 'building' },
      { id: 'rp_mk_counter', minX: mk.x - 2.8, maxX: mk.x + 2.8, minZ: mk.z + 2.55, maxZ: mk.z + 3.85, height: 1.2, tag: 'building' },
    );
  }

  // --- (B) APEX MOTORS DEALERSHIP (Walk-In Showroom) at (56, -24), facing south toward boulevard z=0 ---
  {
    const dl = RP_PLACE_MAP.dealership;
    const g = new THREE.Group();
    g.position.set(dl.x, 0, dl.z);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(34, 0.055, 22), new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.5, metalness: 0.25 }));
    apron.position.set(0, 0.028, 4.5);
    apron.receiveShadow = true;
    g.add(apron);

    const darkFrame = new THREE.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.36, metalness: 0.72 });
    const innerTile = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.3, metalness: 0.35 });
    const glassMatD = new THREE.MeshStandardMaterial({ color: 0x9ec5e6, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.36, depthWrite: false });
    const goldBand = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const doorW = 6.6;
    const wingW = (dl.width - doorW) / 2;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(dl.width - 0.3, 0.09, dl.depth - 0.3), innerTile);
    floor.position.set(0, 0.045, 0);
    floor.receiveShadow = true;
    g.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(dl.width, 7.2, 0.7), darkFrame);
    backWall.position.set(0, 3.6, -dl.depth / 2 + 0.35);
    g.add(backWall);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(dl.width + 1.8, 0.65, dl.depth + 2.8), darkFrame);
    roof.position.set(0, 7.2, 0.9);
    roof.castShadow = true;
    g.add(roof);

    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(dl.width + 1.8, 0.16, 0.18), goldBand);
    accentStrip.position.set(0, 6.8, dl.depth / 2 + 2.35);
    g.add(accentStrip);

    // Open center entrance with flanking glass wings
    for (const sx of [-1, 1]) {
      const frontWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 6.5, 0.24), glassMatD);
      frontWing.position.set(sx * (doorW / 2 + wingW / 2), 3.25, dl.depth / 2 - 0.2);
      g.add(frontWing);

      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.5, dl.depth), glassMatD);
      sideGlass.position.set(sx * (dl.width / 2 - 0.2), 3.25, 0);
      g.add(sideGlass);

      // Indoor display pedestal with gold ring
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.22, 22), darkFrame);
      pod.position.set(sx * 8.2, 0.16, -0.5);
      g.add(pod);
      const podRing = new THREE.Mesh(new THREE.RingGeometry(2.62, 2.82, 24), goldBand);
      podRing.rotation.x = -Math.PI / 2;
      podRing.position.set(sx * 8.2, 0.28, -0.5);
      g.add(podRing);
    }

    // Glowing ceiling LED bars
    const ledD = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
    for (const lx of [-8, 0, 8]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, dl.depth - 2.4), ledD);
      bar.position.set(lx, 6.82, 0);
      g.add(bar);
    }

    // Indoor Sales Desk
    const desk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.08, 1.35), darkFrame);
    desk.position.set(0, 0.54, -3.4);
    g.add(desk);
    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(5.26, 0.1, 0.12), goldBand);
    deskTrim.position.set(0, 0.92, -2.7);
    g.add(deskTrim);

    // Outdoor raised showcase turntable plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.45, 0.26, 24), innerTile);
    plinth.position.set(-7.5, 0.13, dl.depth / 2 + 4.4);
    plinth.receiveShadow = true;
    g.add(plinth);
    const plinthRing = new THREE.Mesh(new THREE.RingGeometry(3.25, 3.45, 24), goldBand);
    plinthRing.rotation.x = -Math.PI / 2;
    plinthRing.position.set(-7.5, 0.08, dl.depth / 2 + 4.4);
    g.add(plinthRing);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 2.8), new THREE.MeshBasicMaterial({ map: textures.dealershipSignMap }));
    sign.position.set(0, 8.15, dl.depth / 2 + 2.35);
    g.add(sign);

    scene.add(g);
    addRpEntryPad(dl.entryX, dl.entryZ, 0xf59e0b, 3.2);
    // Indoor sales desk purchase pad!
    addRpEntryPad(dl.x, dl.z - 1.0, 0xfbbf24, 2.1);

    // Wall-only colliders (center front doorway stays COMPLETELY OPEN!)
    colliders.push(
      { id: 'rp_dl_back', minX: dl.x - dl.width / 2, maxX: dl.x + dl.width / 2, minZ: dl.z - dl.depth / 2 - 0.4, maxZ: dl.z - dl.depth / 2 + 0.7, height: 7.2, tag: 'building' },
      { id: 'rp_dl_left', minX: dl.x - dl.width / 2 - 0.4, maxX: dl.x - dl.width / 2 + 0.5, minZ: dl.z - dl.depth / 2, maxZ: dl.z + dl.depth / 2, height: 7.2, tag: 'building' },
      { id: 'rp_dl_right', minX: dl.x + dl.width / 2 - 0.5, maxX: dl.x + dl.width / 2 + 0.4, minZ: dl.z - dl.depth / 2, maxZ: dl.z + dl.depth / 2, height: 7.2, tag: 'building' },
      { id: 'rp_dl_fl', minX: dl.x - dl.width / 2, maxX: dl.x - doorW / 2, minZ: dl.z + dl.depth / 2 - 0.4, maxZ: dl.z + dl.depth / 2 + 0.3, height: 6.5, tag: 'building' },
      { id: 'rp_dl_fr', minX: dl.x + doorW / 2, maxX: dl.x + dl.width / 2, minZ: dl.z + dl.depth / 2 - 0.4, maxZ: dl.z + dl.depth / 2 + 0.3, height: 6.5, tag: 'building' },
      { id: 'rp_dl_desk', minX: dl.x - 2.6, maxX: dl.x + 2.6, minZ: dl.z - 4.1, maxZ: dl.z - 2.7, height: 1.2, tag: 'building' },
    );
  }

  // --- (C) SUMMIT CAFÉ & FUEL (Walk-In Café + Fuel Island) at (100, -23), facing south toward boulevard z=0 ---
  {
    const cf = RP_PLACE_MAP.cafe;
    const g = new THREE.Group();
    g.position.set(cf.x, 0, cf.z);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(24, 0.05, 22), plazaMat);
    apron.position.set(0, 0.025, 4.5);
    apron.receiveShadow = true;
    g.add(apron);

    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.78 });
    const innerWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c402c, roughness: 0.6 });
    const steelMatC = new THREE.MeshStandardMaterial({ color: 0x16202c, roughness: 0.4, metalness: 0.72 });
    const skyGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const cafeGlass = new THREE.MeshStandardMaterial({ color: 0xbfe3f5, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.45, depthWrite: false });

    const kX = -3.2;
    const kZ = -1.6;
    const kW = 12.0;
    const kD = 7.6;
    const kH = 4.8;
    const doorW = 4.4;
    const wingW = (kW - doorW) / 2;

    const kFloor = new THREE.Mesh(new THREE.BoxGeometry(kW - 0.3, 0.08, kD - 0.3), innerWoodMat);
    kFloor.position.set(kX, 0.04, kZ);
    kFloor.receiveShadow = true;
    g.add(kFloor);

    const kBack = new THREE.Mesh(new THREE.BoxGeometry(kW, kH, 0.45), cedarMat);
    kBack.position.set(kX, kH / 2, kZ - kD / 2 + 0.22);
    g.add(kBack);
    for (const s of [-1, 1]) {
      const kSide = new THREE.Mesh(new THREE.BoxGeometry(0.45, kH, kD), cedarMat);
      kSide.position.set(kX + s * (kW / 2 - 0.22), kH / 2, kZ);
      g.add(kSide);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 3.2, 0.18), cafeGlass);
      wing.position.set(kX + s * (doorW / 2 + wingW / 2), 1.6, kZ + kD / 2 - 0.12);
      g.add(wing);
    }
    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(kW + 0.8, 0.42, kD + 1.0), steelMatC);
    kRoof.position.set(kX, kH + 0.15, kZ);
    kRoof.castShadow = true;
    g.add(kRoof);
    const kLed = new THREE.Mesh(new THREE.BoxGeometry(kW - 2.6, 0.08, 0.35), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
    kLed.position.set(kX, kH - 0.12, kZ);
    g.add(kLed);

    // Indoor Espresso Counter
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.05, 1.15), steelMatC);
    barCounter.position.set(kX, 0.525, kZ - 1.8);
    g.add(barCounter);
    const espressoBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.28 }));
    espressoBox.position.set(kX - 1.2, 1.38, kZ - 1.8);
    g.add(espressoBox);

    // Cantilevered fuel station canopy + 2 fuel pump islands
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.55, 8.5), steelMatC);
    canopyRoof.position.set(4.5, 4.9, 3.6);
    canopyRoof.castShadow = true;
    g.add(canopyRoof);
    const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.14, 0.16), skyGlow);
    canopyEdge.position.set(4.5, 4.9, 7.88);
    g.add(canopyEdge);

    for (const px of [1.4, 7.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.8, 8), steelMatC);
      col.position.set(px, 2.4, 3.6);
      g.add(col);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.7, 0.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 }));
      pump.position.set(px, 0.85, 4.7);
      g.add(pump);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.06), skyGlow);
      screen.position.set(px, 1.35, 4.99);
      g.add(screen);
    }

    // Two cozy patio tables & umbrellas outside
    for (const tx of [-6.8, -2.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), steelMatC);
      pole.position.set(tx, 1.2, 4.4);
      g.add(pole);
      const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.8 }));
      umbrella.position.set(tx, 2.45, 4.4);
      g.add(umbrella);
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 10), cedarMat);
      table.position.set(tx, 0.82, 4.4);
      g.add(table);
    }

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 2.6), new THREE.MeshBasicMaterial({ map: textures.cafeSignMap }));
    sign.position.set(0.4, 6.2, 2.25);
    g.add(sign);

    scene.add(g);
    addRpEntryPad(cf.entryX, cf.entryZ, 0x38bdf8, 3.0);
    // Indoor espresso bar order pad!
    addRpEntryPad(cf.x + kX, cf.z + kZ + 0.6, 0x7dd3fc, 1.8);

    // Wall-only colliders for walk-in café kiosk
    const cx = cf.x + kX;
    const cz = cf.z + kZ;
    colliders.push(
      { id: 'rp_cf_back', minX: cx - kW / 2, maxX: cx + kW / 2, minZ: cz - kD / 2 - 0.3, maxZ: cz - kD / 2 + 0.5, height: kH, tag: 'building' },
      { id: 'rp_cf_left', minX: cx - kW / 2 - 0.3, maxX: cx - kW / 2 + 0.5, minZ: cz - kD / 2, maxZ: cz + kD / 2, height: kH, tag: 'building' },
      { id: 'rp_cf_right', minX: cx + kW / 2 - 0.5, maxX: cx + kW / 2 + 0.3, minZ: cz - kD / 2, maxZ: cz + kD / 2, height: kH, tag: 'building' },
      { id: 'rp_cf_fl', minX: cx - kW / 2, maxX: cx - doorW / 2, minZ: cz + kD / 2 - 0.3, maxZ: cz + kD / 2 + 0.3, height: 3.4, tag: 'building' },
      { id: 'rp_cf_fr', minX: cx + doorW / 2, maxX: cx + kW / 2, minZ: cz + kD / 2 - 0.3, maxZ: cz + kD / 2 + 0.3, height: 3.4, tag: 'building' },
      { id: 'rp_cf_bar', minX: cx - 2.9, maxX: cx + 2.9, minZ: cz - 2.4, maxZ: cz - 1.2, height: 1.2, tag: 'building' },
    );
  }

  // 8. Asphalt 8 Stunt Launch Ramps with glowing amber chevron lips
  const rampDefs: WorldRamp[] = [
    { x: -16, z: 68, width: 8, length: 14, height: 3.1, heading: 0 },
    { x: 0, z: -90, width: 9, length: 15, height: 3.4, heading: -Math.PI / 2 },
  ];
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x3f4754, roughness: 0.55, metalness: 0.22 });
  rampDefs.forEach((r) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(r.length, 0);
    shape.lineTo(r.length, r.height);
    shape.closePath();
    const rg = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
    rg.translate(-r.length / 2, 0, -r.width / 2);
    rg.rotateY(-Math.PI / 2);
    rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, rampMat);
    rm.position.set(r.x, 0.068, r.z);
    rm.rotation.y = r.heading;
    rm.castShadow = true;
    rm.receiveShadow = true;
    scene.add(rm);

    const lip = new THREE.Mesh(new THREE.BoxGeometry(r.width, 0.22, 0.55), bayGlowMat);
    lip.position.set(r.x, r.height + 0.06, r.z);
    lip.rotation.y = r.heading;
    lip.translateZ(r.length / 2 - 0.3);
    scene.add(lip);
    ramps.push(r);
  });

  // 9. Precision Parking Lot Details
  const stopMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  PARKING_BAYS.forEach((bay) => {
    const bayG = new THREE.Group();
    bayG.position.set(bay.x, 0.055, bay.z);
    bayG.rotation.y = bay.heading;
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(0.16, bay.length), whiteLineMat);
    sideL.rotation.x = -Math.PI / 2;
    sideL.position.set(-bay.width / 2, 0.01, 0);
    bayG.add(sideL);
    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(0.16, bay.length), whiteLineMat);
    sideR.rotation.x = -Math.PI / 2;
    sideR.position.set(bay.width / 2, 0.01, 0);
    bayG.add(sideR);
    const backLine = new THREE.Mesh(new THREE.PlaneGeometry(bay.width + 0.16, 0.16), whiteLineMat);
    backLine.rotation.x = -Math.PI / 2;
    backLine.position.set(0, 0.01, -bay.length / 2);
    bayG.add(backLine);
    const wheelStop = new THREE.Mesh(new THREE.BoxGeometry(bay.width * 0.68, 0.15, 0.24), stopMat);
    wheelStop.position.set(0, 0.08, -bay.length / 2 + 0.65);
    wheelStop.castShadow = true;
    bayG.add(wheelStop);
    scene.add(bayG);
  });

  const coneCoords: [number, number][] = [
    [46, 28], [56, 28], [64, 28], [72, 28],
    [46, 40], [58, 40], [70, 40], [82, 40],
    [35, 14], [35, 24], [35, 34], [35, 44],
    [90, 18], [90, 32], [90, 46],
  ];
  coneCoords.forEach(([cx, cz]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0.044, cz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), coneBaseMat);
    base.position.y = 0.04;
    cg.add(base);
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 12), coneMat);
    body.position.y = 0.42;
    body.castShadow = true;
    cg.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.14, 12), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    band.position.y = 0.48;
    cg.add(band);
    scene.add(cg);
  });

  const parkingGuideGroup = new THREE.Group();
  const parkingCornerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 });
  const guideCorners: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 10), parkingCornerMat);
    post.position.y = 0.68;
    parkingGuideGroup.add(post);
    guideCorners.push(post);
  }
  const groundHighlight = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 5.9),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.2, depthWrite: false }),
  );
  groundHighlight.rotation.x = -Math.PI / 2;
  groundHighlight.position.y = 0.088;
  parkingGuideGroup.add(groundHighlight);
  scene.add(parkingGuideGroup);

  const setActiveParkingBay = (bayIndex: number, status: 'approach' | 'aligning' | 'parked') => {
    const bay = PARKING_BAYS[bayIndex] || PARKING_BAYS[0];
    parkingGuideGroup.position.set(bay.x, 0, bay.z);
    parkingGuideGroup.rotation.y = bay.heading;
    guideCorners[0].position.set(-bay.width / 2 + 0.15, 0.68, -bay.length / 2 + 0.15);
    guideCorners[1].position.set(bay.width / 2 - 0.15, 0.68, -bay.length / 2 + 0.15);
    guideCorners[2].position.set(-bay.width / 2 + 0.15, 0.68, bay.length / 2 - 0.15);
    guideCorners[3].position.set(bay.width / 2 - 0.15, 0.68, bay.length / 2 - 0.15);
    const col = status === 'parked' ? 0x10b981 : status === 'aligning' ? 0x38bdf8 : 0xf59e0b;
    parkingCornerMat.color.setHex(col);
    (groundHighlight.material as THREE.MeshBasicMaterial).color.setHex(col);
  };
  setActiveParkingBay(0, 'approach');

  // 10. REALISTIC PACIFIC-NORTHWEST CONIFER PINE TREES (layered instanced pines — even faster on phones than palm fronds!)
  const treePositions: [number, number][] = [];
  for (let z = -124; z <= 124; z += 24) {
    if (Math.abs(z) < 18) continue;
    treePositions.push([-12.8, z], [12.8, z]);
    treePositions.push([156, z]);
  }
  for (let x = -124; x <= 124; x += 26) {
    if (Math.abs(x) < 18) continue;
    treePositions.push([x, -12.8], [x, 12.8]);
  }
  const filteredTrees = treePositions.filter(([tx, tz]) => {
    const inGaragePlaza = tx > -74 && tx < -22 && tz > -42 && tz < 6;
    const inParking = tx > 28 && tx < 100 && tz > 2 && tz < 66;
    const inSupermarket = tx > -44 && tx < -8 && tz > 6 && tz < 34;
    const inDealership = tx > 36 && tx < 76 && tz > -34 && tz < -6;
    const inCafe = tx > 84 && tx < 118 && tz > -32 && tz < -6;
    return !inGaragePlaza && !inParking && !inSupermarket && !inDealership && !inCafe;
  });

  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.34, 13.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x38322c, roughness: 0.94 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, filteredTrees.length);
  trunks.castShadow = true;

  // 4 stacked slender Douglas-fir needle tiers per pine (matches tall Pacific-Northwest silhouette!)
  const tiersPerPine = 4;
  const pineTierGeo = new THREE.ConeGeometry(2.35, 3.8, 7);
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.04,
  });
  const fronds = new THREE.InstancedMesh(pineTierGeo, pineMat, filteredTrees.length * tiersPerPine);
  fronds.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let fIdx = 0;
  filteredTrees.forEach(([tx, tz], i) => {
    const scale = 0.88 + ((i * 37) % 44) / 100;
    const leanX = (((i * 19) % 10) - 5) * 0.008;
    const leanZ = (((i * 13) % 10) - 5) * 0.008;
    dummy.position.set(tx, 6.6 * scale, tz);
    dummy.rotation.set(leanX, i * 1.1, leanZ);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    for (let t = 0; t < tiersPerPine; t++) {
      const tierY = (6.2 + t * 2.25) * scale;
      const tierW = scale * (1.02 - t * 0.2);
      const tierH = scale * (0.94 + t * 0.08);
      dummy.position.set(tx, tierY, tz);
      dummy.rotation.set(leanX, i * 1.3 + t * 0.85, leanZ);
      dummy.scale.set(tierW, tierH, tierW);
      dummy.updateMatrix();
      fronds.setMatrixAt(fIdx, dummy.matrix);
      // Muted dusty sage/olive evergreen needles (matches misty mountain reference!)
      tint.setHSL(0.28 + ((i * 3 + t) % 5) * 0.012, 0.18, 0.18 + t * 0.032 + ((i * 7) % 4) * 0.01);
      fronds.setColorAt(fIdx, tint);
      fIdx++;
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  fronds.instanceMatrix.needsUpdate = true;
  if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  fronds.computeBoundingSphere();
  scene.add(trunks, fronds);

  // 10b. Low Roadside Scrub Bushes & Wild Sage Clusters (muted olive/straw tones)
  const bushCoords: [number, number, number][] = [];
  for (let i = 0; i < filteredTrees.length; i++) {
    const [tx, tz] = filteredTrees[i];
    bushCoords.push([tx + ((i % 2 === 0 ? 1 : -1) * 1.9), tz + (((i * 7) % 5) - 2) * 1.4, 0.75 + (i % 4) * 0.18]);
    bushCoords.push([tx + (((i * 5) % 5) - 2) * 1.5, tz + ((i % 3 === 0 ? 1 : -1) * 2.1), 0.58 + (i % 3) * 0.16]);
  }
  const bushGeo = new THREE.DodecahedronGeometry(0.95, 0);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.02 });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  bushCoords.forEach(([bx, bz, bs], i) => {
    dummy.position.set(bx, bs * 0.42, bz);
    dummy.rotation.set(0, i * 1.7, 0);
    dummy.scale.set(bs * 1.3, bs * 0.65, bs * 1.1);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
    // Blend muted olive shrubs & pale straw-sage grass clumps
    tint.setHSL(i % 3 === 0 ? 0.14 : 0.25, i % 3 === 0 ? 0.22 : 0.17, 0.24 + (i % 4) * 0.035);
    bushes.setColorAt(i, tint);
  });
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  bushes.computeBoundingSphere();
  scene.add(bushes);

  // 10c. Weathered Wooden Roadside Utility/Fence Posts fading into morning mist
  const postCoords: [number, number][] = [];
  for (let x = -118; x <= 118; x += 28) {
    if (Math.abs(x) < 16) continue;
    postCoords.push([x, 10.6], [x, -10.6]);
  }
  const fencePostGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.2, 6);
  const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.92 });
  const fencePosts = new THREE.InstancedMesh(fencePostGeo, fencePostMat, postCoords.length);
  postCoords.forEach(([fx, fz], i) => {
    dummy.position.set(fx, 1.05, fz);
    dummy.rotation.set(0, 0, ((i % 5) - 2) * 0.015);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fencePosts.setMatrixAt(i, dummy.matrix);
  });
  fencePosts.instanceMatrix.needsUpdate = true;
  fencePosts.computeBoundingSphere();
  scene.add(fencePosts);

  // 10d. Low-Lying Luminous Morning Mist Cards hovering near distant pines & cliff bases
  const mistMat = new THREE.MeshBasicMaterial({
    map: textures.mistCardMap,
    color: 0xeaf0f5,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistGeo = new THREE.PlaneGeometry(110, 26);
  const mistCoords: [number, number, number, number][] = [
    [-165, 11, -135, 0.72],
    [-120, 10, -185, 0.3],
    [0, 12, -205, 0.0],
    [130, 11, -175, -0.45],
    [-195, 11, 10, Math.PI / 2],
    [-180, 12, 130, 1.1],
    [-90, 10, 195, 0.25],
    [60, 11, 190, -0.32],
    [-55, 8.5, 68, 0.15],
    [72, 9.0, -52, -0.4],
  ];
  const mistGroup = new THREE.Group();
  mistCoords.forEach(([mx, my, mz, ry]) => {
    const m = new THREE.Mesh(mistGeo, mistMat);
    m.position.set(mx, my, mz);
    m.rotation.y = ry;
    mistGroup.add(m);
  });
  scene.add(mistGroup);

  // 11. Modern Overhanging Boulevard Street Lights lining avenues, intersections & parking lot
  const lampCoords: [number, number, number][] = [];
  for (let i = -120; i <= 120; i += 40) {
    lampCoords.push([-147, i, 0], [147, i, Math.PI], [i, -147, -Math.PI / 2], [i, 147, Math.PI / 2]);
  }
  for (let i = -108; i <= 108; i += 36) {
    if (Math.abs(i) < 16) continue;
    // Central N-S avenue
    lampCoords.push([-10.2, i, 0], [10.2, i, Math.PI]);
    // Central E-W avenue
    lampCoords.push([i, -10.2, -Math.PI / 2], [i, 10.2, Math.PI / 2]);
  }
  lampCoords.push(
    [PARKING_LOT_CENTER.x - 30, PARKING_LOT_CENTER.z - 26, 0],
    [PARKING_LOT_CENTER.x + 30, PARKING_LOT_CENTER.z - 26, Math.PI],
    [PARKING_LOT_CENTER.x - 30, PARKING_LOT_CENTER.z + 26, 0],
    [PARKING_LOT_CENTER.x + 30, PARKING_LOT_CENTER.z + 26, Math.PI],
  );
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 8.6, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const armGeo = new THREE.BoxGeometry(2.1, 0.11, 0.14);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, lampCoords.length);
  const bulbGeo = new THREE.BoxGeometry(0.85, 0.14, 0.36);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2 });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
  lampCoords.forEach(([lx, lz, yaw], i) => {
    dummy.position.set(lx, 4.3, lz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    const ax = lx + Math.cos(yaw) * 0.95;
    const az = lz - Math.sin(yaw) * 0.95;
    dummy.position.set(ax, 8.55, az);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    arms.setMatrixAt(i, dummy.matrix);

    const bx = lx + Math.cos(yaw) * 1.85;
    const bz = lz - Math.sin(yaw) * 1.85;
    dummy.position.set(bx, 8.46, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  scene.add(poles, arms, bulbs);

  // 12. MASSIVE MODERN CITY: Sidewalks, Crosswalk Stripes, Detailed Skyscrapers & Distant Skyline
  const sidewalkWalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalkMap,
    color: 0xd8dee6,
    roughness: 0.78,
    metalness: 0.06,
  });
  const plazaCurbMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.85 });

  // Raised concrete sidewalks lining both central boulevards (skip central intersection)
  const swSegments: [number, number, number, number][] = [
    [-70, -10.8, 108, 3.6], [70, -10.8, 108, 3.6],
    [-70, 10.8, 108, 3.6], [70, 10.8, 108, 3.6],
    [-10.8, -70, 3.6, 108], [-10.8, 70, 3.6, 108],
    [10.8, -70, 3.6, 108], [10.8, 70, 3.6, 108],
  ];
  swSegments.forEach(([sx, sz, sw, sd]) => {
    const swMesh = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.22, sd), sidewalkWalkMat);
    swMesh.position.set(sx, 0.11, sz);
    swMesh.receiveShadow = true;
    scene.add(swMesh);
  });

  // Crisp zebra crosswalk stripes at the central intersection
  const zebraGeo = new THREE.PlaneGeometry(0.75, 3.8);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraCoords: [number, number, number][] = [];
  for (let o = -6.5; o <= 6.5; o += 1.85) {
    zebraCoords.push([o, 11.4, 0], [o, -11.4, 0], [11.4, o, Math.PI / 2], [-11.4, o, Math.PI / 2]);
  }
  const zebras = new THREE.InstancedMesh(zebraGeo, whiteLineMat, zebraCoords.length);
  zebraCoords.forEach(([zx, zz, ry], i) => {
    dummy.position.set(zx, 0.068, zz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    zebras.setMatrixAt(i, dummy.matrix);
  });
  zebras.instanceMatrix.needsUpdate = true;
  scene.add(zebras);

  // Detailed multi-tier modern skyscraper materials (reflective glass, limestone, concrete office)
  const glassTowerMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlassMap,
    color: 0xdff0ff,
    roughness: 0.16,
    metalness: 0.72,
    envMapIntensity: 1.55,
  });
  const warmTowerMat = new THREE.MeshStandardMaterial({
    map: textures.buildingWarmMap,
    color: 0xeee5d6,
    roughness: 0.62,
    metalness: 0.12,
  });
  const modernTowerMat = new THREE.MeshStandardMaterial({
    map: textures.buildingModernMap,
    color: 0xd2dae2,
    roughness: 0.42,
    metalness: 0.36,
    envMapIntensity: 1.1,
  });
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.48, metalness: 0.42 });
  const roofTrimMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const amberTrimMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });

  // City blocks carefully clear of Garage, RP stores, Parking Lot, Ramps & Roads
  const rawCityTowers: { x: number; z: number; w: number; d: number; h: number; style: 'glass' | 'modern' | 'warm'; spire?: boolean }[] = [
    // NW Financial District (north of mid cross road z=-68)
    { x: -102, z: -102, w: 20, d: 18, h: 74, style: 'glass', spire: true },
    { x: -74, z: -104, w: 18, d: 16, h: 52, style: 'modern' },
    { x: -46, z: -104, w: 19, d: 17, h: 66, style: 'glass', spire: true },
    { x: -25, z: -102, w: 14, d: 16, h: 42, style: 'warm' },
    { x: -104, z: -36, w: 18, d: 22, h: 48, style: 'modern' },
    // NE Tech Plaza (north of Dealership & Café)
    { x: 32, z: -104, w: 18, d: 18, h: 82, style: 'glass', spire: true },
    { x: 60, z: -102, w: 22, d: 18, h: 60, style: 'modern' },
    { x: 92, z: -102, w: 20, d: 20, h: 92, style: 'glass', spire: true },
    { x: 112, z: -64, w: 16, d: 20, h: 54, style: 'modern' },
    { x: 36, z: -62, w: 20, d: 16, h: 44, style: 'warm' },
    { x: 74, z: -62, w: 18, d: 16, h: 68, style: 'glass' },
    // SW Downtown District (south of Apex Fresh Market)
    { x: -104, z: 38, w: 18, d: 20, h: 58, style: 'glass' },
    { x: -104, z: 72, w: 20, d: 22, h: 86, style: 'glass', spire: true },
    { x: -104, z: 106, w: 18, d: 18, h: 50, style: 'modern' },
    { x: -72, z: 54, w: 20, d: 18, h: 46, style: 'warm' },
    { x: -72, z: 98, w: 22, d: 20, h: 72, style: 'glass', spire: true },
    { x: -40, z: 98, w: 20, d: 18, h: 62, style: 'modern' },
    // SE Harborfront Towers (south of Precision Parking Lot)
    { x: 36, z: 98, w: 22, d: 20, h: 78, style: 'glass', spire: true },
    { x: 68, z: 100, w: 20, d: 18, h: 56, style: 'modern' },
    { x: 100, z: 98, w: 20, d: 20, h: 68, style: 'glass' },
    { x: 114, z: 42, w: 14, d: 24, h: 44, style: 'warm' },
  ];
  const cityTowers = rawCityTowers;

  cityTowers.forEach((tw, idx) => {
    const g = new THREE.Group();
    g.position.set(tw.x, 0, tw.z);

    // Concrete plaza pad under skyscraper
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(tw.w + 6, 0.2, tw.d + 6), sidewalkWalkMat);
    plaza.position.y = 0.1;
    plaza.receiveShadow = true;
    g.add(plaza);

    // Sleek lobby podium base
    const podH = 6.2;
    const pod = new THREE.Mesh(new THREE.BoxGeometry(tw.w + 1.8, podH, tw.d + 1.8), podiumMat);
    pod.position.y = podH / 2 + 0.1;
    pod.receiveShadow = true;
    g.add(pod);

    // Main shaft with reflective skyscraper facade
    const shaftMat = tw.style === 'glass' ? glassTowerMat : tw.style === 'modern' ? modernTowerMat : warmTowerMat;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(tw.w, tw.h, tw.d), shaftMat);
    shaft.position.y = podH + tw.h / 2;
    shaft.castShadow = false; // keep mobile 60 FPS buttery smooth while cars/props cast crisp shadows
    shaft.receiveShadow = true;
    g.add(shaft);

    // Recessed architectural penthouse crown
    const topH = Math.max(4.5, tw.h * 0.12);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(tw.w * 0.72, topH, tw.d * 0.72), tw.style === 'warm' ? plazaCurbMat : podiumMat);
    crown.position.y = podH + tw.h + topH / 2;
    g.add(crown);

    // Crisp illuminated roofline trim strip
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(tw.w + 0.4, 0.55, tw.d + 0.4),
      idx % 3 === 0 ? amberTrimMat : roofTrimMat,
    );
    trim.position.y = podH + tw.h - 0.1;
    g.add(trim);

    // Optional slender antenna spire on flagship skyscrapers
    if (tw.spire) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.45, 16, 8), spireMat);
      spire.position.y = podH + tw.h + topH + 8;
      g.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      beacon.position.y = podH + tw.h + topH + 16;
      g.add(beacon);
    }

    scene.add(g);
    colliders.push({
      id: `city_tw_${idx}`,
      minX: tw.x - (tw.w + 1.8) / 2,
      maxX: tw.x + (tw.w + 1.8) / 2,
      minZ: tw.z - (tw.d + 1.8) / 2,
      maxZ: tw.z + (tw.d + 1.8) / 2,
      height: podH + tw.h,
      tag: 'building',
    });
  });

  // Massive Distant City Skyline Ring (52 instanced skyscrapers framing the horizon!)
  const distSkylineData: { x: number; z: number; w: number; d: number; h: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    // Leave east coast open so the reflective ocean gleams clearly!
    if (Math.cos(ang) > 0.62 && Math.abs(Math.sin(ang)) < 0.72) continue;
    const rad = 180 + ((i * 37) % 86);
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    distSkylineData.push({
      x: sx,
      z: sz,
      w: 16 + ((i * 19) % 16),
      d: 16 + ((i * 23) % 16),
      h: 34 + ((i * 41) % 92),
    });
  }
  const distGeo = new THREE.BoxGeometry(1, 1, 1);
  const distMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlassMap,
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.58,
    envMapIntensity: 1.25,
  });
  const distTowers = new THREE.InstancedMesh(distGeo, distMat, distSkylineData.length);
  distSkylineData.forEach((dt, i) => {
    dummy.position.set(dt.x, dt.h / 2, dt.z);
    dummy.rotation.set(0, ((i * 17) % 4) * (Math.PI / 2), 0);
    dummy.scale.set(dt.w, dt.h, dt.d);
    dummy.updateMatrix();
    distTowers.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.57 + ((i * 3) % 5) * 0.015, 0.14, 0.58 + ((i * 7) % 5) * 0.07);
    distTowers.setColorAt(i, tint);
  });
  distTowers.instanceMatrix.needsUpdate = true;
  if (distTowers.instanceColor) distTowers.instanceColor.needsUpdate = true;
  distTowers.computeBoundingSphere();
  scene.add(distTowers);

  return {
    colliders,
    ramps,
    oceanMesh,
    oceanMat,
    skyMat,
    groundMat,
    roadMats,
    pineMat,
    bulbMat,
    puddleMat,
    mistMat,
    parkingGuideGroup,
    parkingCornerMat,
    setActiveParkingBay,
    update: (elapsed: number) => {
      oceanMesh.position.y = -0.35 + Math.sin(elapsed * 1.1) * 0.08;
      parkingCornerMat.opacity = 0.65 + Math.sin(elapsed * 3.8) * 0.28;
      const rpPulse = 0.34 + Math.sin(elapsed * 3.1) * 0.16;
      for (let i = 0; i < rpPadMats.length; i++) rpPadMats[i].opacity = rpPulse;
    },
  };
}
