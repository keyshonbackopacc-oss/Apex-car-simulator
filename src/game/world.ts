import * as THREE from 'three';
import {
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
      const peakH = (28 + noise1 * 48 + noise2 * 22 + noise3 * 12) * ridgeEnv * Math.pow(endFade, 0.45);
      const rad = radiusBase + (noise2 - 0.5) * 32;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      positions.push(x, peakH - 2, z);

      // Warm golden-hour sage/terracotta/slate mountain shading
      const hNorm = Math.min(1, peakH / 76);
      col.setRGB(
        0.26 + hNorm * 0.28,
        0.28 + hNorm * 0.16,
        0.24 + hNorm * 0.18,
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

/**
 * Creates a realistic arched palm frond blade geometry for InstancedMesh crowns.
 */
function buildPalmFrondGeometry(): THREE.BufferGeometry {
  const segs = 7;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * 4.4;
    const y = Math.sin(t * Math.PI * 0.85) * 0.95 - t * t * 1.65;
    const halfW = Math.sin(t * Math.PI) * 0.52 * (1 - t * 0.35);
    positions.push(-halfW, y, z);
    positions.push(0, y + 0.14 * (1 - t * 0.5), z);
    positions.push(halfW, y, z);
  }
  for (let i = 0; i < segs; i++) {
    const row = i * 3;
    indices.push(row, row + 3, row + 1);
    indices.push(row + 1, row + 3, row + 4);
    indices.push(row + 1, row + 4, row + 2);
    indices.push(row + 2, row + 4, row + 5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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

  // 2. Coastal Ground Plane
  const groundGeo = new THREE.PlaneGeometry(1100, 1100);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({
      map: textures.grassMap,
      roughness: 0.95,
      metalness: 0.02,
      color: 0xbda98d, // slightly warm golden-hour tint
    }),
  );
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  // 3. Glossy Reflective Sunset Ocean (East horizon)
  const oceanGeo = new THREE.PlaneGeometry(760, 1200, 20, 20);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    roughness: 0.1,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.8,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(550, -0.35, 0);
  scene.add(oceanMesh);

  // Golden coastal beach seawall & promenade curb
  const beach = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.4, 780),
    new THREE.MeshStandardMaterial({ color: 0xcab494, roughness: 0.92 }),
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
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.85 });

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
          : new THREE.MeshPhysicalMaterial({
              map: textures.createTiledAsphalt(seg.width, seg.length),
              roughness: 0.36, // Sleek glossy sunset sheen
              metalness: 0.18,
              clearcoat: 0.35,
              clearcoatRoughness: 0.38,
              envMapIntensity: 1.25,
            });

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.width, thickness, seg.length), roadMat);
    mesh.position.set(seg.x, thickness / 2, seg.z);
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Subtle concrete raised edge curbs on main boulevards
    if (seg.kind === 'road' && segIdx < 6) {
      if (isHoriz) {
        for (const side of [-1, 1]) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(seg.width, 0.12, 0.6), curbMat);
          c.position.set(seg.x, 0.06, seg.z + side * (seg.length / 2 + 0.3));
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
    new THREE.TorusKnotGeometry(1.85, 0.34, 72, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.12, clearcoat: 1.0 }),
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
    new THREE.MeshPhysicalMaterial({
      map: textures.garageFloorMap,
      roughness: 0.14,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    }),
  );
  garageFloor.position.y = 0.06;
  garageFloor.receiveShadow = true;
  garageGroup.add(garageFloor);

  // Glowing amber showroom bay outline pads
  const bayGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  for (const bayPos of [GARAGE_BAYS.jesko, GARAGE_BAYS.rx8]) {
    const localX = bayPos.x - GARAGE_CENTER.x;
    const localZ = bayPos.z - GARAGE_CENTER.z;
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 0.04, 6.2),
      new THREE.MeshPhysicalMaterial({ color: 0x141923, roughness: 0.2, metalness: 0.45, clearcoat: 0.8 }),
    );
    pad.position.set(localX, 0.12, localZ);
    pad.receiveShadow = true;
    garageGroup.add(pad);
    for (const sx of [-2.0, 2.0]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 6.4), bayGlowMat);
      strip.position.set(localX + sx, 0.13, localZ);
      garageGroup.add(strip);
    }
  }

  const wallConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.6, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x0b111b, roughness: 0.32, metalness: 0.85 });
  const glassCurtainMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec9ed,
    roughness: 0.06,
    metalness: 0.2,
    transparent: true,
    opacity: 0.36,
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

  // Bright showroom lighting so parked TrizenR gleams visibly from outside!
  const showroomLight = new THREE.PointLight(0xfff4e0, 110, 42, 1.25);
  showroomLight.position.set(0, gH - 0.8, 1);
  garageGroup.add(showroomLight);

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
    new THREE.MeshPhysicalMaterial({ map: textures.buildingGlassMap, roughness: 0.16, metalness: 0.72, clearcoat: 0.8 }),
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

  // 10. REALISTIC ARCHED PALM TREES (Instanced trunks + 8 arched fronds per palm!)
  const treePositions: [number, number][] = [];
  for (let z = -120; z <= 120; z += 26) {
    if (Math.abs(z) < 18) continue;
    treePositions.push([-12.5, z], [12.5, z]);
    treePositions.push([156, z]);
  }
  for (let x = -120; x <= 120; x += 28) {
    if (Math.abs(x) < 18) continue;
    treePositions.push([x, -12.5], [x, 12.5]);
  }
  const filteredTrees = treePositions.filter(([tx, tz]) => {
    const inGaragePlaza = tx > -74 && tx < -22 && tz > -42 && tz < 6;
    const inParking = tx > 28 && tx < 100 && tz > 2 && tz < 66;
    return !inGaragePlaza && !inParking;
  });

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 8.8, 9);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5139, roughness: 0.94 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, filteredTrees.length);
  trunks.castShadow = true;

  const frondsPerPalm = 8;
  const frondGeo = buildPalmFrondGeometry();
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x2f6829,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, filteredTrees.length * frondsPerPalm);
  fronds.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let fIdx = 0;
  filteredTrees.forEach(([tx, tz], i) => {
    const scale = 0.85 + ((i * 37) % 30) / 100;
    const leanX = (((i * 19) % 10) - 5) * 0.015;
    const leanZ = (((i * 13) % 10) - 5) * 0.015;
    dummy.position.set(tx, 4.4 * scale, tz);
    dummy.rotation.set(leanX, i * 1.1, leanZ);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const topX = tx + Math.sin(leanZ) * -4.2 * scale;
    const topZ = tz + Math.sin(leanX) * 4.2 * scale;
    const topY = 8.6 * scale;
    for (let f = 0; f < frondsPerPalm; f++) {
      const yaw = (f / frondsPerPalm) * Math.PI * 2 + i * 0.35;
      const pitch = -0.14 + (f % 2) * 0.22;
      dummy.position.set(topX, topY, topZ);
      dummy.rotation.set(pitch, yaw, 0);
      const fs = scale * (0.9 + (f % 3) * 0.09);
      dummy.scale.set(fs, fs, fs);
      dummy.updateMatrix();
      fronds.setMatrixAt(fIdx, dummy.matrix);
      tint.setHSL(0.27 + ((f * 7 + i * 3) % 6) * 0.008, 0.42, 0.3 + ((f % 3) * 0.04));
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

  // 11. Sleek Glowing Streetlamps lining boulevards & parking lot
  const lampCoords: [number, number][] = [];
  for (let i = -120; i <= 120; i += 40) {
    lampCoords.push([-147, i], [147, i], [i, -147], [i, 147]);
  }
  lampCoords.push(
    [PARKING_LOT_CENTER.x - 30, PARKING_LOT_CENTER.z - 26],
    [PARKING_LOT_CENTER.x + 30, PARKING_LOT_CENTER.z - 26],
    [PARKING_LOT_CENTER.x - 30, PARKING_LOT_CENTER.z + 26],
    [PARKING_LOT_CENTER.x + 30, PARKING_LOT_CENTER.z + 26],
  );
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 8.2, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.3 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const bulbGeo = new THREE.BoxGeometry(0.75, 0.16, 0.36);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 4.1, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, 8.2, lz);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  scene.add(poles, bulbs);

  return {
    colliders,
    ramps,
    oceanMesh,
    parkingGuideGroup,
    parkingCornerMat,
    setActiveParkingBay,
    update: (elapsed: number) => {
      oceanMesh.position.y = -0.35 + Math.sin(elapsed * 1.1) * 0.08;
      parkingCornerMat.opacity = 0.65 + Math.sin(elapsed * 3.8) * 0.28;
    },
  };
}
