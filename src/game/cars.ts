import * as THREE from 'three';
import { CAR_SPECS } from './specs';
import type { ProceduralTexturePack } from './textures';
import type { CarId, PaintPreset } from './types';

export interface CarRig {
  id: CarId;
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheelSpinMeshes: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  steeringWheel: THREE.Object3D;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  headlightMats: THREE.MeshStandardMaterial[];
  headlightSpots: THREE.SpotLight[];
  exhaustWorldOffsets: THREE.Vector3[];
  cockpitEyeLocal: THREE.Vector3;
  hoodEyeLocal: THREE.Vector3;
  driverExitLocal: THREE.Vector3;
  applyPaint: (preset: PaintPreset) => void;
  setLights: (headlights: boolean, braking: boolean, reversing: boolean) => void;
}

interface BodyStation {
  z: number;
  yBot: number;
  yMid: number;
  yTop: number;
  yCenter: number;
  wBot: number;
  wMid: number;
  wTop: number;
}

/**
 * Smooth Catmull-Rom scalar interpolation so automotive body profiles flow
 * seamlessly without boxy polygon creases or faceted reflections.
 */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function subdivideStations(stations: BodyStation[], subdivisions = 2): BodyStation[] {
  if (stations.length < 3 || subdivisions <= 1) return stations;
  const out: BodyStation[] = [];
  const n = stations.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = stations[Math.max(0, i - 1)];
    const p1 = stations[i];
    const p2 = stations[i + 1];
    const p3 = stations[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subdivisions; s++) {
      const t = s / subdivisions;
      out.push({
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        yBot: Math.max(0.14, catmullRom(p0.yBot, p1.yBot, p2.yBot, p3.yBot, t)),
        yMid: catmullRom(p0.yMid, p1.yMid, p2.yMid, p3.yMid, t),
        yTop: catmullRom(p0.yTop, p1.yTop, p2.yTop, p3.yTop, t),
        yCenter: catmullRom(p0.yCenter, p1.yCenter, p2.yCenter, p3.yCenter, t),
        wBot: Math.max(0.1, catmullRom(p0.wBot, p1.wBot, p2.wBot, p3.wBot, t)),
        wMid: Math.max(0.12, catmullRom(p0.wMid, p1.wMid, p2.wMid, p3.wMid, t)),
        wTop: Math.max(0.08, catmullRom(p0.wTop, p1.wTop, p2.wTop, p3.wTop, t)),
      });
    }
  }
  out.push(stations[n - 1]);
  return out;
}

/**
 * Generates a liquid-smooth, high-resolution curved bilateral automotive body
 * shell using Catmull-Rom longitudinal interpolation and an 18-point rounded
 * cross-section so clearcoat reflections wrap continuously like real metal.
 */
function buildLoftedShell(rawStations: BodyStation[], subdivisions = 2): THREE.BufferGeometry {
  const stations = subdivideStations(rawStations, subdivisions);
  const ringCount = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sampleRing = (s: BodyStation): [number, number, number][] => {
    const z = s.z;
    const h = s.yTop - s.yBot;
    const y1 = s.yBot + h * 0.24;
    const y2 = s.yBot + h * 0.52;
    const y3 = s.yMid;
    const y4 = s.yMid + (s.yTop - s.yMid) * 0.56;
    const w1 = s.wBot + (s.wMid - s.wBot) * 0.48;
    const w2 = s.wBot + (s.wMid - s.wBot) * 0.86;
    const w4 = s.wMid + (s.wTop - s.wMid) * 0.52;
    const yCrownMid = s.yTop + (s.yCenter - s.yTop) * 0.62;
    const yCrownIn = s.yTop + (s.yCenter - s.yTop) * 0.94;
    const yUnder = s.yBot - 0.01;
    return [
      [-s.wBot * 0.72, yUnder, z],       // 0: right underbody
      [-s.wBot, s.yBot, z],              // 1: right rocker sill
      [-w1, y1, z],                      // 2: right lower tuck
      [-w2, y2, z],                      // 3: right mid-lower bulge
      [-s.wMid, y3, z],                  // 4: right widest fender flare
      [-w4, y4, z],                      // 5: right upper haunch curve
      [-s.wTop, s.yTop, z],              // 6: right shoulder crest
      [-s.wTop * 0.68, yCrownMid, z],    // 7: right deck roll
      [-s.wTop * 0.3, yCrownIn, z],      // 8: right center crown
      [s.wTop * 0.3, yCrownIn, z],       // 9: left center crown
      [s.wTop * 0.68, yCrownMid, z],     // 10: left deck roll
      [s.wTop, s.yTop, z],               // 11: left shoulder crest
      [w4, y4, z],                       // 12: left upper haunch curve
      [s.wMid, y3, z],                   // 13: left widest fender flare
      [w2, y2, z],                       // 14: left mid-lower bulge
      [w1, y1, z],                       // 15: left lower tuck
      [s.wBot, s.yBot, z],               // 16: left rocker sill
      [s.wBot * 0.72, yUnder, z],        // 17: left underbody
    ];
  };

  for (let i = 0; i < stations.length; i++) {
    const ring = sampleRing(stations[i]);
    const vCoord = i / (stations.length - 1);
    for (let j = 0; j < ringCount; j++) {
      positions.push(ring[j][0], ring[j][1], ring[j][2]);
      uvs.push(j / (ringCount - 1), vCoord);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const rowA = i * ringCount;
    const rowB = (i + 1) * ringCount;
    for (let j = 0; j < ringCount; j++) {
      const next = (j + 1) % ringCount;
      const a = rowA + j;
      const b = rowA + next;
      const c = rowB + next;
      const d = rowB + j;
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  // Cap rear (station 0) and front (last station)
  const rearCenterIdx = positions.length / 3;
  const s0 = stations[0];
  positions.push(0, (s0.yBot + s0.yCenter) * 0.5, s0.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < ringCount; j++) {
    const next = (j + 1) % ringCount;
    indices.push(rearCenterIdx, j, next);
  }

  const frontCenterIdx = positions.length / 3;
  const sN = stations[stations.length - 1];
  const lastRow = (stations.length - 1) * ringCount;
  positions.push(0, (sN.yBot + sN.yCenter) * 0.5, sN.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < ringCount; j++) {
    const next = (j + 1) % ringCount;
    indices.push(frontCenterIdx, lastRow + next, lastRow + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an airfoil cross-section wing extruded smoothly along X.
 */
function buildAirfoilWing(span: number, chord: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-chord * 0.5, 0);
  shape.quadraticCurveTo(-chord * 0.12, thickness * 0.9, chord * 0.5, thickness * 0.18);
  shape.quadraticCurveTo(0, -thickness * 0.35, -chord * 0.5, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -span / 2);
  geo.rotateY(Math.PI / 2); // span along X, chord along Z
  geo.computeVertexNormals();
  return geo;
}

function createWheelUnit(
  radius: number,
  width: number,
  isMeshStyle: boolean,
  sideSign: number,
  textures: ProceduralTexturePack,
  caliperColor = 0xf59e0b,
): { steerPivot: THREE.Group; spinGroup: THREE.Group } {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();

  // Contoured low-profile tire with tread grooves & rounded shoulder bead
  const hw = width * 0.5;
  const innerR = radius * 0.725;
  const tirePts = [
    new THREE.Vector2(innerR, -hw + 0.014),
    new THREE.Vector2(radius * 0.88, -hw - 0.004),
    new THREE.Vector2(radius * 0.97, -hw + 0.012),
    new THREE.Vector2(radius, -hw + 0.038),
    new THREE.Vector2(radius, hw - 0.038),
    new THREE.Vector2(radius * 0.97, hw - 0.012),
    new THREE.Vector2(radius * 0.88, hw + 0.004),
    new THREE.Vector2(innerR, hw - 0.014),
    new THREE.Vector2(innerR, -hw + 0.014),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 36);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    map: textures.tireTreadMap,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.06,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // Dark anodized inner rim barrel
  const barrelGeo = new THREE.CylinderGeometry(innerR * 0.99, innerR * 0.99, width * 0.94, 30);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(
    barrelGeo,
    new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.85, roughness: 0.24 }),
  );
  spinGroup.add(barrel);

  // Outer machined diamond-cut alloy lip flange
  const lipGeo = new THREE.TorusGeometry(innerR * 0.985, radius * 0.036, 12, 36);
  lipGeo.rotateY(Math.PI / 2);
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: isMeshStyle ? 0x1e242c : 0xcbd5e1,
    metalness: 0.95,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.1,
  });
  const lip = new THREE.Mesh(lipGeo, lipMat);
  lip.position.x = sideSign * (hw - 0.016);
  spinGroup.add(lip);

  // Secondary thin inner polished pinstripe ring
  const innerRingGeo = new THREE.TorusGeometry(innerR * 0.92, radius * 0.014, 8, 32);
  innerRingGeo.rotateY(Math.PI / 2);
  const innerRing = new THREE.Mesh(
    innerRingGeo,
    new THREE.MeshStandardMaterial({ color: isMeshStyle ? 0x64748b : 0xe2e8f0, metalness: 0.95, roughness: 0.14 }),
  );
  innerRing.position.x = sideSign * (hw - 0.024);
  spinGroup.add(innerRing);

  // Deep concave multi-spoke forged wheel face (Y-split 10-spoke for hypercar/super-coupe!)
  const spokeMat = new THREE.MeshPhysicalMaterial({
    color: isMeshStyle ? 0x171b22 : 0x8b95a3,
    metalness: 0.94,
    roughness: isMeshStyle ? 0.18 : 0.14,
    clearcoat: 0.92,
    envMapIntensity: 2.0,
  });
  const numSpokes = isMeshStyle ? 5 : 6;
  for (let i = 0; i < numSpokes; i++) {
    const a = (i / numSpokes) * Math.PI * 2;
    if (isMeshStyle) {
      for (const off of [-0.17, 0.17]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.028, innerR * 0.92, 0.026), spokeMat);
        s.position.set(
          sideSign * (hw - 0.048),
          Math.cos(a + off) * innerR * 0.49,
          Math.sin(a + off) * innerR * 0.49,
        );
        s.rotation.x = -(a + off);
        s.rotation.z = sideSign * 0.1; // subtle aggressive concave dish!
        spinGroup.add(s);
      }
    } else {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.032, innerR * 0.94, 0.048), spokeMat);
      s.position.set(
        sideSign * (hw - 0.046),
        Math.cos(a) * innerR * 0.48,
        Math.sin(a) * innerR * 0.48,
      );
      s.rotation.x = -a;
      s.rotation.z = sideSign * 0.08;
      spinGroup.add(s);
    }
  }

  // Center lock / hub cap + chrome collar ring
  const capMat = new THREE.MeshPhysicalMaterial({
    color: isMeshStyle ? caliperColor : 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 1.0,
  });
  const capGeo = new THREE.CylinderGeometry(radius * 0.12, radius * 0.145, 0.056, 20);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.x = sideSign * (hw - 0.026);
  spinGroup.add(cap);

  // Cross-drilled slotted brushed steel brake disc rotor (textured face!)
  const rotorGeo = new THREE.CircleGeometry(radius * 0.59, 32);
  rotorGeo.rotateY(sideSign > 0 ? Math.PI / 2 : -Math.PI / 2);
  const rotorFace = new THREE.Mesh(
    rotorGeo,
    new THREE.MeshStandardMaterial({
      map: textures.brakeRotorMap,
      metalness: 0.9,
      roughness: 0.24,
      envMapIntensity: 1.7,
    }),
  );
  rotorFace.position.x = sideSign * (hw - 0.082);
  spinGroup.add(rotorFace);

  const rotorEdgeGeo = new THREE.CylinderGeometry(radius * 0.59, radius * 0.59, 0.032, 24);
  rotorEdgeGeo.rotateZ(Math.PI / 2);
  const rotorEdge = new THREE.Mesh(
    rotorEdgeGeo,
    new THREE.MeshStandardMaterial({ color: 0x5c6470, metalness: 0.88, roughness: 0.3 }),
  );
  rotorEdge.position.x = sideSign * (hw - 0.098);
  spinGroup.add(rotorEdge);

  // Painted fixed 6-piston Brembo-style brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, radius * 0.38, radius * 0.2),
    new THREE.MeshPhysicalMaterial({
      color: caliperColor,
      metalness: 0.58,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  caliper.position.set(sideSign * (hw - 0.074), radius * 0.06, -radius * 0.4);
  steerPivot.add(caliper);

  steerPivot.add(spinGroup);
  return { steerPivot, spinGroup };
}

function addWheelWellArch(parent: THREE.Group, x: number, y: number, z: number, r: number, w: number): void {
  const wellGeo = new THREE.CylinderGeometry(r * 1.13, r * 1.13, w * 1.06, 20, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  const well = new THREE.Mesh(
    wellGeo,
    new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.96, side: THREE.DoubleSide }),
  );
  well.position.set(x, y, z);
  parent.add(well);
}

function addContactShadow(root: THREE.Group, w: number, l: number, tex: THREE.CanvasTexture): void {
  const geo = new THREE.PlaneGeometry(w * 1.38, l * 1.24);
  geo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  shadow.position.y = 0.025;
  root.add(shadow);
}

/** Shared high-gloss clearcoat paint material tuned for liquid sky & tree reflections */
function makePaintMat(hex: string, metalness: number, roughness: number, clearcoat = 1.0): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    metalness,
    roughness,
    clearcoat,
    clearcoatRoughness: 0.012,
    ior: 1.54,
    reflectivity: 1.0,
    envMapIntensity: 2.6,
  });
}

/** Crystal-clear reflective laminated glasshouse letting sculpted seats show through */
function makeGlassMat(tintHex = 0x081320, opacity = 0.62): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tintHex,
    metalness: 0.34,
    roughness: 0.018,
    clearcoat: 1.0,
    clearcoatRoughness: 0.012,
    transparent: true,
    opacity,
    envMapIntensity: 2.5,
    depthWrite: false,
  });
}

/** Recessed dark-chrome halo circular taillight pod (matches hypercar inspiration photo) */
function addHaloTaillightPod(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  haloMat: THREE.MeshStandardMaterial,
  bezelMat: THREE.Material,
): void {
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.09, radius * 1.13, 0.075, 24), bezelMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(x, y, z);
  parent.add(bezel);

  const lensGeo = new THREE.CircleGeometry(radius, 24);
  lensGeo.rotateY(Math.PI);
  const lens = new THREE.Mesh(lensGeo, haloMat);
  lens.position.set(x, y, z - 0.04);
  parent.add(lens);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.8, radius * 0.095, 8, 22), haloMat);
  ring.position.set(x, y, z - 0.042);
  parent.add(ring);
}

/** Sculpted racing bucket seat with side bolsters, curved headrest & contrast stripe */
function addBucketSeat(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  baseMat: THREE.Material,
  bolsterMat: THREE.Material,
  accentMat: THREE.Material,
): void {
  const seatGroup = new THREE.Group();
  seatGroup.position.set(x, y, z);
  seatGroup.rotation.x = -0.2;

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.1), baseMat);
  seatGroup.add(back);
  for (const bs of [-1, 1]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.13), bolsterMat);
    bolster.position.set(bs * 0.18, -0.02, 0.03);
    bolster.rotation.y = bs * -0.25;
    seatGroup.add(bolster);
  }
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.095), baseMat);
  headrest.position.set(0, 0.34, -0.01);
  seatGroup.add(headrest);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.4, 0.11), accentMat);
  stripe.position.set(0, 0.02, 0.008);
  seatGroup.add(stripe);

  parent.add(seatGroup);
}

/** Compact shark-fin roof antenna & subtle door handle accents */
function addBodyMicroDetails(
  parent: THREE.Group,
  roofY: number,
  roofZ: number,
  doorX: number,
  doorY: number,
  doorZ: number,
  paintMat: THREE.Material,
  darkTrimMat: THREE.Material,
): void {
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, 0.16), darkTrimMat);
  fin.position.set(0, roofY + 0.025, roofZ);
  fin.rotation.x = -0.2;
  parent.add(fin);
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.18), darkTrimMat);
    handle.position.set(s * doorX, doorY, doorZ);
    parent.add(handle);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.46, 0.014), darkTrimMat);
    seam.position.set(s * (doorX - 0.004), doorY - 0.08, doorZ - 0.26);
    parent.add(seam);
  }
  void paintMat;
}

export function buildJesko(textures: ProceduralTexturePack): CarRig {
  const spec = CAR_SPECS.jesko;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  addContactShadow(root, spec.width, spec.length, textures.contactShadowMap);

  const paintMat = makePaintMat(spec.defaultPaint, 0.72, 0.055, 1.0);
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0xffffff,
    metalness: 0.44,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    envMapIntensity: 1.55,
  });
  const glassMat = makeGlassMat(0x07111e, 0.6);
  const honeycombMat = new THREE.MeshStandardMaterial({
    map: textures.honeycombMap,
    color: 0xffffff,
    metalness: 0.62,
    roughness: 0.34,
  });
  const brushedMat = new THREE.MeshPhysicalMaterial({
    map: textures.brushedMetalMap,
    color: 0xe6ecf2,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.7,
    envMapIntensity: 2.2,
  });
  const haloLensMat = new THREE.MeshStandardMaterial({
    map: textures.taillightHaloMap,
    color: 0xffffff,
    emissive: 0xef4444,
    emissiveMap: textures.taillightHaloMap,
    emissiveIntensity: 0.65,
    roughness: 0.1,
    metalness: 0.3,
  });
  const headProjMat = new THREE.MeshStandardMaterial({
    map: textures.headlightProjMap,
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveMap: textures.headlightProjMap,
    emissiveIntensity: 0.85,
    roughness: 0.08,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    metalness: 0.45,
    roughness: 0.2,
    clearcoat: 1.0,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.78 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.7,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.5,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.15,
  });

  // 1. SCULPTED FARAZO 910 MONOCOQUE (wide curved haunches, pinched waist, low wedge nose!)
  const jeskoStations: BodyStation[] = [
    { z: -2.28, yBot: 0.32, yMid: 0.62, yTop: 0.84, yCenter: 0.88, wBot: 0.82, wMid: 0.9,  wTop: 0.82 },
    { z: -1.96, yBot: 0.26, yMid: 0.68, yTop: 0.96, yCenter: 0.98, wBot: 0.94, wMid: 1.02, wTop: 0.92 },
    { z: -1.5,  yBot: 0.46, yMid: 0.76, yTop: 1.03, yCenter: 1.0,  wBot: 0.86, wMid: 1.04, wTop: 0.93 }, // rear arch cutout
    { z: -1.06, yBot: 0.26, yMid: 0.72, yTop: 0.99, yCenter: 0.97, wBot: 0.94, wMid: 1.02, wTop: 0.88 },
    { z: -0.45, yBot: 0.19, yMid: 0.58, yTop: 0.87, yCenter: 0.82, wBot: 0.88, wMid: 0.91, wTop: 0.78 }, // pinched waist intake
    { z: 0.35,  yBot: 0.19, yMid: 0.56, yTop: 0.84, yCenter: 0.78, wBot: 0.89, wMid: 0.94, wTop: 0.8 },
    { z: 0.92,  yBot: 0.22, yMid: 0.64, yTop: 0.87, yCenter: 0.74, wBot: 0.92, wMid: 1.0,  wTop: 0.88 },
    { z: 1.35,  yBot: 0.44, yMid: 0.69, yTop: 0.85, yCenter: 0.66, wBot: 0.82, wMid: 1.0,  wTop: 0.86 }, // front arch peak
    { z: 1.78,  yBot: 0.22, yMid: 0.54, yTop: 0.69, yCenter: 0.55, wBot: 0.88, wMid: 0.96, wTop: 0.78 },
    { z: 2.18,  yBot: 0.19, yMid: 0.36, yTop: 0.44, yCenter: 0.41, wBot: 0.72, wMid: 0.78, wTop: 0.6 },
    { z: 2.34,  yBot: 0.18, yMid: 0.28, yTop: 0.32, yCenter: 0.31, wBot: 0.56, wMid: 0.62, wTop: 0.44 },
  ];
  const bodyMesh = new THREE.Mesh(buildLoftedShell(jeskoStations), paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);

  // Inner dark wheel-well arch liners so wheels sit tucked in dark cavities
  const fz = spec.wheelBase / 2;
  const rz = -spec.wheelBase / 2;
  for (const s of [-1, 1]) {
    addWheelWellArch(bodyTilt, s * 0.82, spec.wheelRadius, fz, spec.wheelRadius, 0.34);
    addWheelWellArch(bodyTilt, s * 0.84, spec.wheelRadius, rz, spec.wheelRadius, 0.4);
  }

  // 2. WRAP-AROUND FIGHTER-JET TEARDROP CANOPY GLASS
  const canopyStations: BodyStation[] = [
    { z: -1.16, yBot: 0.88, yMid: 0.96, yTop: 1.03, yCenter: 1.06, wBot: 0.52, wMid: 0.46, wTop: 0.36 },
    { z: -0.68, yBot: 0.86, yMid: 1.04, yTop: 1.18, yCenter: 1.22, wBot: 0.68, wMid: 0.62, wTop: 0.46 },
    { z: -0.1,  yBot: 0.82, yMid: 1.04, yTop: 1.2,  yCenter: 1.24, wBot: 0.72, wMid: 0.66, wTop: 0.5 },
    { z: 0.52,  yBot: 0.78, yMid: 0.98, yTop: 1.12, yCenter: 1.15, wBot: 0.72, wMid: 0.64, wTop: 0.46 },
    { z: 1.12,  yBot: 0.71, yMid: 0.8,  yTop: 0.85, yCenter: 0.86, wBot: 0.6,  wMid: 0.52, wTop: 0.36 },
  ];
  const canopy = new THREE.Mesh(buildLoftedShell(canopyStations), glassMat);
  canopy.renderOrder = 2;
  bodyTilt.add(canopy);

  // Center carbon/painted roof spine snorkel sweeping to rear engine deck
  const spineStations: BodyStation[] = [
    { z: -2.02, yBot: 0.82, yMid: 0.88, yTop: 0.95, yCenter: 0.98, wBot: 0.24, wMid: 0.2,  wTop: 0.14 },
    { z: -1.35, yBot: 0.92, yMid: 1.02, yTop: 1.1,  yCenter: 1.13, wBot: 0.34, wMid: 0.3,  wTop: 0.22 },
    { z: -0.62, yBot: 1.1,  yMid: 1.17, yTop: 1.22, yCenter: 1.26, wBot: 0.38, wMid: 0.34, wTop: 0.24 },
    { z: 0.14,  yBot: 1.12, yMid: 1.18, yTop: 1.23, yCenter: 1.26, wBot: 0.38, wMid: 0.34, wTop: 0.24 },
    { z: 0.46,  yBot: 1.08, yMid: 1.12, yTop: 1.15, yCenter: 1.16, wBot: 0.32, wMid: 0.26, wTop: 0.18 },
  ];
  const spine = new THREE.Mesh(buildLoftedShell(spineStations), carbonMat);
  spine.castShadow = true;
  bodyTilt.add(spine);

  // Exposed carbon hood aero vent duct
  const hoodDuct = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.86), carbonMat);
  hoodDuct.position.set(0, 0.65, 1.56);
  hoodDuct.rotation.x = 0.29;
  bodyTilt.add(hoodDuct);

  // Aggressive carbon front splitter + Tang orange edge + dual dive-plane canards
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-1.02, -0.3);
  splitterShape.lineTo(1.02, -0.3);
  splitterShape.quadraticCurveTo(1.0, 0.35, 0.65, 0.48);
  splitterShape.lineTo(-0.65, 0.48);
  splitterShape.quadraticCurveTo(-1.0, 0.35, -1.02, -0.3);
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.175, 1.98);
  splitter.castShadow = true;
  bodyTilt.add(splitter);

  const lipAccent = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.022, 0.05), accentMat);
  lipAccent.position.set(0, 0.18, 2.45);
  bodyTilt.add(lipAccent);

  for (const s of [-1, 1]) {
    // Rocker side skirt carbon blade + orange pinstripe
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 1.9), carbonMat);
    skirt.position.set(s * 0.94, 0.19, -0.02);
    skirt.castShadow = true;
    bodyTilt.add(skirt);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 1.82), accentMat);
    pin.position.set(s * 1.03, 0.2, -0.02);
    bodyTilt.add(pin);

    // Side boomerang carbon air intake blade
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.68), carbonMat);
    blade.position.set(s * 0.9, 0.56, -0.58);
    blade.rotation.y = s * -0.1;
    blade.rotation.z = s * -0.14;
    bodyTilt.add(blade);

    // Front bumper dive-plane canard
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.34), carbonMat);
    canard.position.set(s * 0.96, 0.32, 1.94);
    canard.rotation.z = s * 0.16;
    canard.rotation.y = s * -0.18;
    bodyTilt.add(canard);

    // Slender carbon wing mirrors on curved stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.028, 0.045), carbonMat);
    stalk.position.set(s * 0.84, 0.86, 0.58);
    stalk.rotation.z = s * 0.22;
    bodyTilt.add(stalk);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.065, 0.12), carbonMat);
    mirror.position.set(s * 0.98, 0.9, 0.56);
    bodyTilt.add(mirror);
  }

  // 3. ICONIC SWAN-NECK AIRFOIL REAR WING
  const mainWing = new THREE.Mesh(buildAirfoilWing(2.08, 0.44, 0.07), carbonMat);
  mainWing.position.set(0, 1.38, -2.26);
  mainWing.rotation.x = -0.16;
  mainWing.castShadow = true;
  bodyTilt.add(mainWing);

  const upperFlap = new THREE.Mesh(buildAirfoilWing(2.06, 0.22, 0.045), carbonMat);
  upperFlap.position.set(0, 1.48, -2.44);
  upperFlap.rotation.x = -0.34;
  upperFlap.castShadow = true;
  bodyTilt.add(upperFlap);

  for (const s of [-1, 1]) {
    // Arched swan-neck mount hanging wing from ABOVE
    const pShape = new THREE.Shape();
    pShape.moveTo(-1.82, 0.88);
    pShape.quadraticCurveTo(-1.92, 1.56, -2.32, 1.54);
    pShape.lineTo(-2.36, 1.46);
    pShape.quadraticCurveTo(-2.02, 1.46, -1.96, 0.88);
    pShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.055, bevelEnabled: false });
    pGeo.translate(0, 0, -0.0275);
    pGeo.rotateY(-Math.PI / 2);
    const pylon = new THREE.Mesh(pGeo, carbonMat);
    pylon.position.x = s * 0.36;
    pylon.castShadow = true;
    bodyTilt.add(pylon);

    // Sculpted wing endplate
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.64), carbonMat);
    ep.position.set(s * 1.05, 1.32, -2.28);
    ep.castShadow = true;
    bodyTilt.add(ep);
    const epStripe = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.56), accentMat);
    epStripe.position.set(s * 1.05, 1.15, -2.28);
    bodyTilt.add(epStripe);
  }

  // Rear carbon diffuser with vertical aero fins + central titanium exhaust
  const diff = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.25, 0.3), carbonMat);
  diff.position.set(0, 0.3, -2.2);
  bodyTilt.add(diff);
  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.34), carbonMat);
    fin.position.set(i * 0.24, 0.27, -2.24);
    bodyTilt.add(fin);
  }
  const exRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.13, 0.22, 20),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.96, roughness: 0.18 }),
  );
  exRim.rotation.x = Math.PI / 2;
  exRim.position.set(0, 0.5, -2.28);
  bodyTilt.add(exRim);
  const exHole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.24, 16),
    new THREE.MeshBasicMaterial({ color: 0x050507 }),
  );
  exHole.rotation.x = Math.PI / 2;
  exHole.position.set(0, 0.5, -2.29);
  bodyTilt.add(exHole);

  // Signature swept vertical stacked LED projector headlights under clear lenses
  for (const s of [-1, 1]) {
    const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.26), carbonMat);
    hBase.position.set(s * 0.62, 0.54, 1.97);
    hBase.rotation.y = s * -0.32;
    hBase.rotation.x = 0.28;
    bodyTilt.add(hBase);

    const proj = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.05), headProjMat);
    proj.position.set(s * 0.62, 0.545, 2.09);
    proj.rotation.y = s * -0.32;
    proj.rotation.x = 0.28;
    bodyTilt.add(proj);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.032, 0.045), headlightMat);
    drl.position.set(s * 0.62, 0.505, 2.1);
    drl.rotation.y = s * -0.32;
    drl.rotation.x = 0.28;
    bodyTilt.add(drl);
  }

  // Signature center vertical windshield wiper (matches hypercar front inspiration!)
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.44, 0.022), carbonMat);
  wiper.position.set(0, 0.96, 0.93);
  wiper.rotation.x = -0.68;
  bodyTilt.add(wiper);

  // Subtle aero center splitter vane & intake honeycomb ducts
  const frontVane = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.24), accentMat);
  frontVane.position.set(0, 0.22, 2.28);
  bodyTilt.add(frontVane);
  for (const s of [-1, 1]) {
    const fIntake = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.06), honeycombMat);
    fIntake.position.set(s * 0.46, 0.28, 2.22);
    fIntake.rotation.y = s * -0.18;
    bodyTilt.add(fIntake);
  }

  // Signature rear deck brushed satin trim, exposed engine louver bay, honeycomb grilles & 4 recessed halo pods
  const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.048, 0.48), brushedMat);
  deckTrim.position.set(0, 0.92, -1.94);
  bodyTilt.add(deckTrim);

  // Dark exposed rear engine-bay cavity + twin metallic intake manifold rails + louvers
  const bayCavity = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.66), new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.72 }));
  bayCavity.position.set(0, 0.955, -1.42);
  bodyTilt.add(bayCavity);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 12), brushedMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(s * 0.2, 0.978, -1.42);
    bodyTilt.add(rail);
  }
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.016, 0.04), brushedMat);
    slat.position.set(0, 0.99, -1.2 - i * 0.14);
    bodyTilt.add(slat);
  }

  // Large hexagonal honeycomb rear mesh grilles flanking the yellow APEX 910 plate
  for (const s of [-1, 1]) {
    const rearGrille = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 0.06), honeycombMat);
    rearGrille.position.set(s * 0.58, 0.61, -2.275);
    bodyTilt.add(rearGrille);
  }

  // 4 recessed dark-chrome circular halo taillight pods (inspired by crimson rear reference photo!)
  const darkChrome = new THREE.MeshStandardMaterial({ color: 0x3b424c, metalness: 0.96, roughness: 0.18 });
  for (const s of [-1, 1]) {
    addHaloTaillightPod(bodyTilt, s * 0.69, 0.78, -2.275, 0.088, haloLensMat, darkChrome);
    addHaloTaillightPod(bodyTilt, s * 0.45, 0.78, -2.275, 0.076, haloLensMat, darkChrome);
  }
  const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.04), reverseLightMat);
  revStrip.position.set(0, 0.675, -2.3);
  bodyTilt.add(revStrip);

  const jeskoPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.145),
    new THREE.MeshBasicMaterial({ map: textures.jeskoPlateMap }),
  );
  jeskoPlate.position.set(0, 0.58, -2.315);
  jeskoPlate.rotation.y = Math.PI;
  bodyTilt.add(jeskoPlate);

  // Subtle shark-fin antenna, door handles & panel cutlines
  addBodyMicroDetails(bodyTilt, 1.24, -0.58, 0.955, 0.7, 0.05, paintMat, carbonMat);

  // Headlight beams
  const headlightSpots: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const spot = new THREE.SpotLight(0xfff7e6, 0, 56, Math.PI / 5.2, 0.55, 1.3);
    spot.position.set(s * 0.6, 0.58, 2.15);
    const tgt = new THREE.Object3D();
    tgt.position.set(s * 0.45, -0.25, 16);
    bodyTilt.add(tgt);
    spot.target = tgt;
    bodyTilt.add(spot);
    headlightSpots.push(spot);
  }

  // Detailed Cockpit Interior with sculpted light-silver racing bucket seats (visible through glass!)
  const whiteSeatMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68, metalness: 0.06 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 0.46), carbonMat);
  dash.position.set(0, 0.72, 0.66);
  bodyTilt.add(dash);
  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 1.0), carbonMat);
  consoleTunnel.position.set(0, 0.48, 0.1);
  bodyTilt.add(consoleTunnel);
  for (const s of [-1, 1]) {
    addBucketSeat(bodyTilt, s * 0.34, 0.64, -0.28, whiteSeatMat, interiorMat, accentMat);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.34, 0.78, 0.36);
  steeringWheel.rotation.x = -0.32;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 24), interiorMat));
  const swMark = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.045, 0.045), accentMat);
  swMark.position.y = 0.155;
  steeringWheel.add(swMark);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.025), brushedMat));
  bodyTilt.add(steeringWheel);

  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.1),
    new THREE.MeshBasicMaterial({ map: textures.jeskoGaugeMap }),
  );
  cluster.position.set(0.34, 0.86, 0.49);
  cluster.rotation.y = Math.PI;
  bodyTilt.add(cluster);

  // 4 Articulated Wheels with cross-drilled rotors & treaded tires tucked inside arches
  const wheelCoords = [
    { x: 0.89, z: fz, front: true, side: 1 },
    { x: -0.89, z: fz, front: true, side: -1 },
    { x: 0.91, z: rz, front: false, side: 1 },
    { x: -0.91, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, wp.front ? 0.27 : 0.32, true, wp.side, textures, 0xf59e0b);
    steerPivot.position.set(wp.x, spec.wheelRadius, wp.z);
    root.add(steerPivot);
    wheelSpinMeshes.push(spinGroup);
    if (wp.front) frontSteerPivots.push(steerPivot);
  }

  return {
    id: 'jesko',
    root,
    bodyTilt,
    wheelSpinMeshes,
    frontSteerPivots,
    steeringWheel,
    paintMaterials: [paintMat],
    brakeLightMats: [brakeLightMat, haloLensMat],
    reverseLightMats: [reverseLightMat],
    headlightMats: [headlightMat, headProjMat],
    headlightSpots,
    exhaustWorldOffsets: [new THREE.Vector3(0, 0.5, -2.36)],
    cockpitEyeLocal: new THREE.Vector3(0.34, 0.97, 0.06),
    hoodEyeLocal: new THREE.Vector3(0, 0.9, 1.05),
    driverExitLocal: new THREE.Vector3(1.65, 0, 0.05),
    applyPaint: (preset: PaintPreset) => {
      paintMat.color.set(preset.hex);
      paintMat.metalness = Math.max(preset.metalness, 0.54);
      paintMat.roughness = Math.min(preset.roughness, 0.085);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.012;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.6 : 0.65;
      headProjMat.emissiveIntensity = headlights ? 2.2 : 0.85;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 115 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 3.1 : headlights ? 1.05 : 0.45;
      haloLensMat.emissiveIntensity = braking ? 2.9 : headlights ? 1.2 : 0.65;
      reverseLightMat.emissiveIntensity = reversing ? 2.5 : 0;
    },
  };
}

export function buildRx8(textures: ProceduralTexturePack): CarRig {
  const spec = CAR_SPECS.rx8;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  addContactShadow(root, spec.width, spec.length, textures.contactShadowMap);

  const paintMat = makePaintMat(spec.defaultPaint, 0.74, 0.06, 1.0);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.56, metalness: 0.34 });
  const honeycombMat = new THREE.MeshStandardMaterial({ map: textures.honeycombMap, color: 0xffffff, metalness: 0.6, roughness: 0.36 });
  const chromeMat = new THREE.MeshStandardMaterial({ map: textures.brushedMetalMap, color: 0xe6edf4, metalness: 0.96, roughness: 0.14 });
  const glassMat = makeGlassMat(0x0a1626, 0.6);
  const haloLensMat = new THREE.MeshStandardMaterial({
    map: textures.taillightHaloMap,
    color: 0xffffff,
    emissive: 0xef4444,
    emissiveMap: textures.taillightHaloMap,
    emissiveIntensity: 0.58,
    roughness: 0.12,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.82 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.55,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.15,
  });

  // 1. SCULPTED TRIZEN-R COUPE SHELL (rounded flared fenders, athletic waist, sloping nose)
  const rxStations: BodyStation[] = [
    { z: -2.18, yBot: 0.29, yMid: 0.62, yTop: 0.92, yCenter: 0.96, wBot: 0.74, wMid: 0.82, wTop: 0.74 },
    { z: -1.86, yBot: 0.26, yMid: 0.68, yTop: 0.98, yCenter: 0.99, wBot: 0.82, wMid: 0.9,  wTop: 0.8 },
    { z: -1.36, yBot: 0.46, yMid: 0.74, yTop: 0.99, yCenter: 0.98, wBot: 0.76, wMid: 0.93, wTop: 0.82 }, // rear arch
    { z: -0.84, yBot: 0.24, yMid: 0.7,  yTop: 0.95, yCenter: 0.94, wBot: 0.81, wMid: 0.88, wTop: 0.79 },
    { z: 0.0,   yBot: 0.22, yMid: 0.65, yTop: 0.92, yCenter: 0.9,  wBot: 0.79, wMid: 0.86, wTop: 0.77 },
    { z: 0.82,  yBot: 0.23, yMid: 0.66, yTop: 0.9,  yCenter: 0.87, wBot: 0.8,  wMid: 0.88, wTop: 0.78 },
    { z: 1.35,  yBot: 0.46, yMid: 0.69, yTop: 0.87, yCenter: 0.82, wBot: 0.75, wMid: 0.92, wTop: 0.78 }, // signature flared front fender!
    { z: 1.78,  yBot: 0.26, yMid: 0.59, yTop: 0.74, yCenter: 0.71, wBot: 0.79, wMid: 0.86, wTop: 0.72 },
    { z: 2.1,   yBot: 0.24, yMid: 0.47, yTop: 0.56, yCenter: 0.55, wBot: 0.68, wMid: 0.74, wTop: 0.6 },
    { z: 2.22,  yBot: 0.24, yMid: 0.38, yTop: 0.44, yCenter: 0.44, wBot: 0.52, wMid: 0.58, wTop: 0.46 },
  ];
  const rxBody = new THREE.Mesh(buildLoftedShell(rxStations), paintMat);
  rxBody.castShadow = true;
  rxBody.receiveShadow = true;
  bodyTilt.add(rxBody);

  const fz = spec.wheelBase / 2;
  const rz = -spec.wheelBase / 2;
  for (const s of [-1, 1]) {
    addWheelWellArch(bodyTilt, s * 0.75, spec.wheelRadius, fz, spec.wheelRadius, 0.3);
    addWheelWellArch(bodyTilt, s * 0.75, spec.wheelRadius, rz, spec.wheelRadius, 0.3);
  }

  // 2. Smooth Fastback Coupe Glasshouse
  const rxGlassStations: BodyStation[] = [
    { z: -1.48, yBot: 0.92, yMid: 1.0,  yTop: 1.04, yCenter: 1.05, wBot: 0.6,  wMid: 0.54, wTop: 0.46 },
    { z: -0.92, yBot: 0.93, yMid: 1.14, yTop: 1.29, yCenter: 1.32, wBot: 0.69, wMid: 0.62, wTop: 0.5 },
    { z: -0.22, yBot: 0.91, yMid: 1.16, yTop: 1.32, yCenter: 1.35, wBot: 0.72, wMid: 0.65, wTop: 0.53 },
    { z: 0.34,  yBot: 0.89, yMid: 1.1,  yTop: 1.25, yCenter: 1.27, wBot: 0.71, wMid: 0.64, wTop: 0.51 },
    { z: 0.86,  yBot: 0.86, yMid: 0.92, yTop: 0.95, yCenter: 0.96, wBot: 0.66, wMid: 0.6,  wTop: 0.48 },
  ];
  const rxGlass = new THREE.Mesh(buildLoftedShell(rxGlassStations), glassMat);
  rxGlass.renderOrder = 2;
  bodyTilt.add(rxGlass);

  // Curved painted roof panel
  const roofStations: BodyStation[] = [
    { z: -0.94, yBot: 1.27, yMid: 1.31, yTop: 1.33, yCenter: 1.35, wBot: 0.52, wMid: 0.5, wTop: 0.44 },
    { z: -0.22, yBot: 1.31, yMid: 1.34, yTop: 1.36, yCenter: 1.38, wBot: 0.54, wMid: 0.52, wTop: 0.46 },
    { z: 0.3,   yBot: 1.25, yMid: 1.28, yTop: 1.3,  yCenter: 1.31, wBot: 0.51, wMid: 0.49, wTop: 0.42 },
  ];
  const roof = new THREE.Mesh(buildLoftedShell(roofStations), paintMat);
  roof.castShadow = true;
  bodyTilt.add(roof);

  // TrizenR front grille cavity + chrome bar + original angular diamond crest
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.21, 0.1), trimMat);
  grille.position.set(0, 0.37, 2.18);
  bodyTilt.add(grille);
  const gWing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.032, 0.05), chromeMat);
  gWing.position.set(0, 0.43, 2.23);
  bodyTilt.add(gWing);
  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.03), chromeMat);
  emblem.rotation.z = Math.PI / 4;
  emblem.position.set(0, 0.43, 2.24);
  bodyTilt.add(emblem);

  for (const s of [-1, 1]) {
    // Classic side fender gill strakes
    const gill = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.32), trimMat);
    gill.position.set(s * 0.87, 0.59, 0.66);
    bodyTilt.add(gill);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.26), chromeMat);
    fin.position.set(s * 0.875, 0.59, 0.66);
    bodyTilt.add(fin);

    // Suicide-door vertical seam
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.56, 0.018), trimMat);
    seam.position.set(s * 0.85, 0.62, -0.34);
    bodyTilt.add(seam);

    // Curved side mirror
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.13), paintMat);
    mirror.position.set(s * 0.88, 0.94, 0.42);
    bodyTilt.add(mirror);

    // Swept headlights
    const hlBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.24), trimMat);
    hlBack.position.set(s * 0.58, 0.61, 1.92);
    hlBack.rotation.y = s * -0.26;
    hlBack.rotation.x = 0.2;
    bodyTilt.add(hlBack);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.06), headlightMat);
    hl.position.set(s * 0.58, 0.61, 2.04);
    hl.rotation.y = s * -0.26;
    bodyTilt.add(hl);

    // Dual-ring sport taillights
    const tlHouse = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), trimMat);
    tlHouse.position.set(s * 0.54, 0.78, -2.14);
    bodyTilt.add(tlHouse);
    for (const off of [-0.1, 0.1]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.055, 16), brakeLightMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s * 0.54 + off, 0.78, -2.17);
      bodyTilt.add(ring);
    }
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.045), reverseLightMat);
    rev.position.set(s * 0.32, 0.73, -2.16);
    bodyTilt.add(rev);

    // Dual round chrome exhaust tips
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.22, 18), chromeMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(s * 0.46, 0.31, -2.16);
    bodyTilt.add(ex);
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.24, 14),
      new THREE.MeshBasicMaterial({ color: 0x050507 }),
    );
    bore.rotation.x = Math.PI / 2;
    bore.position.set(s * 0.46, 0.31, -2.17);
    bodyTilt.add(bore);
  }

  // Subtle curved trunk lip spoiler & rear valance
  const lipSpoiler = new THREE.Mesh(buildAirfoilWing(1.42, 0.18, 0.05), paintMat);
  lipSpoiler.position.set(0, 0.99, -2.08);
  lipSpoiler.castShadow = true;
  bodyTilt.add(lipSpoiler);

  const rearValance = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.14), honeycombMat);
  rearValance.position.set(0, 0.3, -2.12);
  bodyTilt.add(rearValance);

  addBodyMicroDetails(bodyTilt, 1.38, -0.5, 0.865, 0.72, 0.02, paintMat, trimMat);

  const rx8Plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.135),
    new THREE.MeshBasicMaterial({ map: textures.rx8PlateMap }),
  );
  rx8Plate.position.set(0, 0.56, -2.185);
  rx8Plate.rotation.y = Math.PI;
  bodyTilt.add(rx8Plate);

  // Headlight beams
  const headlightSpots: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const spot = new THREE.SpotLight(0xfff4d6, 0, 48, Math.PI / 5.4, 0.55, 1.35);
    spot.position.set(s * 0.58, 0.64, 2.08);
    const tgt = new THREE.Object3D();
    tgt.position.set(s * 0.4, -0.22, 15);
    bodyTilt.add(tgt);
    spot.target = tgt;
    bodyTilt.add(spot);
    headlightSpots.push(spot);
  }

  // Detailed Cockpit Interior with sculpted bucket seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.26, 0.46), interiorMat);
  dash.position.set(0, 0.8, 0.56);
  bodyTilt.add(dash);
  for (const s of [-1, 1]) {
    addBucketSeat(bodyTilt, s * 0.34, 0.68, -0.34, interiorMat, interiorMat, redMat);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.34, 0.86, 0.26);
  steeringWheel.rotation.x = -0.34;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 10, 24), interiorMat));
  const swTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), redMat);
  swTop.position.y = 0.16;
  steeringWheel.add(swTop);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.032, 0.024), chromeMat));
  bodyTilt.add(steeringWheel);

  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.11),
    new THREE.MeshBasicMaterial({ map: textures.rx8GaugeMap }),
  );
  cluster.position.set(0.34, 0.94, 0.39);
  cluster.rotation.y = Math.PI;
  bodyTilt.add(cluster);

  // 4 Articulated 6-spoke gunmetal alloy wheels with drilled rotors
  const wheelCoords = [
    { x: 0.79, z: fz, front: true, side: 1 },
    { x: -0.79, z: fz, front: true, side: -1 },
    { x: 0.8, z: rz, front: false, side: 1 },
    { x: -0.8, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, 0.24, false, wp.side, textures, 0xdc2626);
    steerPivot.position.set(wp.x, spec.wheelRadius, wp.z);
    root.add(steerPivot);
    wheelSpinMeshes.push(spinGroup);
    if (wp.front) frontSteerPivots.push(steerPivot);
  }

  return {
    id: 'rx8',
    root,
    bodyTilt,
    wheelSpinMeshes,
    frontSteerPivots,
    steeringWheel,
    paintMaterials: [paintMat],
    brakeLightMats: [brakeLightMat, haloLensMat],
    reverseLightMats: [reverseLightMat],
    headlightMats: [headlightMat],
    headlightSpots,
    exhaustWorldOffsets: [
      new THREE.Vector3(-0.46, 0.31, -2.24),
      new THREE.Vector3(0.46, 0.31, -2.24),
    ],
    cockpitEyeLocal: new THREE.Vector3(0.34, 1.07, -0.04),
    hoodEyeLocal: new THREE.Vector3(0, 1.0, 1.05),
    driverExitLocal: new THREE.Vector3(1.55, 0, 0.0),
    applyPaint: (preset: PaintPreset) => {
      paintMat.color.set(preset.hex);
      paintMat.metalness = Math.max(preset.metalness, 0.54);
      paintMat.roughness = Math.min(preset.roughness, 0.09);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.014;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.4 : 0.5;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 98 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 2.9 : headlights ? 0.95 : 0.4;
      haloLensMat.emissiveIntensity = braking ? 2.7 : headlights ? 1.0 : 0.55;
      reverseLightMat.emissiveIntensity = reversing ? 2.4 : 0;
    },
  };
}

export function buildFaroza912(textures: ProceduralTexturePack): CarRig {
  const spec = CAR_SPECS.faroza912;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  addContactShadow(root, spec.width, spec.length, textures.contactShadowMap);

  const paintMat = makePaintMat(spec.defaultPaint, 0.78, 0.055, 1.0);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.58, metalness: 0.34 });
  const honeycombMat = new THREE.MeshStandardMaterial({ map: textures.honeycombMap, color: 0xffffff, metalness: 0.62, roughness: 0.34 });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0xffffff,
    metalness: 0.42,
    roughness: 0.2,
    clearcoat: 0.96,
  });
  const alloyMat = new THREE.MeshStandardMaterial({ map: textures.brushedMetalMap, color: 0xd8dfe8, metalness: 0.95, roughness: 0.15 });
  const glassMat = makeGlassMat(0x0b1726, 0.6);
  const haloLensMat = new THREE.MeshStandardMaterial({
    map: textures.taillightHaloMap,
    color: 0xffffff,
    emissive: 0xef4444,
    emissiveMap: textures.taillightHaloMap,
    emissiveIntensity: 0.68,
    roughness: 0.1,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.6,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.5,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.15,
  });

  // 1. Classic athletic three-box street-tuner coupe body shell
  const stations: BodyStation[] = [
    { z: -2.28, yBot: 0.28, yMid: 0.66, yTop: 0.96, yCenter: 0.99, wBot: 0.78, wMid: 0.86, wTop: 0.79 },
    { z: -1.9,  yBot: 0.25, yMid: 0.7,  yTop: 1.0,  yCenter: 1.01, wBot: 0.85, wMid: 0.93, wTop: 0.84 },
    { z: -1.33, yBot: 0.46, yMid: 0.75, yTop: 1.0,  yCenter: 1.0,  wBot: 0.79, wMid: 0.95, wTop: 0.85 },
    { z: -0.78, yBot: 0.22, yMid: 0.7,  yTop: 0.96, yCenter: 0.95, wBot: 0.84, wMid: 0.9,  wTop: 0.82 },
    { z: 0.15,  yBot: 0.22, yMid: 0.69, yTop: 0.94, yCenter: 0.92, wBot: 0.84, wMid: 0.9,  wTop: 0.82 },
    { z: 0.88,  yBot: 0.23, yMid: 0.68, yTop: 0.91, yCenter: 0.89, wBot: 0.84, wMid: 0.92, wTop: 0.82 },
    { z: 1.33,  yBot: 0.46, yMid: 0.7,  yTop: 0.89, yCenter: 0.86, wBot: 0.78, wMid: 0.94, wTop: 0.82 },
    { z: 1.88,  yBot: 0.24, yMid: 0.6,  yTop: 0.79, yCenter: 0.77, wBot: 0.84, wMid: 0.9,  wTop: 0.79 },
    { z: 2.26,  yBot: 0.22, yMid: 0.48, yTop: 0.62, yCenter: 0.61, wBot: 0.74, wMid: 0.8,  wTop: 0.68 },
    { z: 2.32,  yBot: 0.21, yMid: 0.36, yTop: 0.46, yCenter: 0.46, wBot: 0.62, wMid: 0.68, wTop: 0.56 },
  ];
  const body = new THREE.Mesh(buildLoftedShell(stations), paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyTilt.add(body);

  const fz = spec.wheelBase / 2;
  const rz = -spec.wheelBase / 2;
  for (const s of [-1, 1]) {
    addWheelWellArch(bodyTilt, s * 0.78, spec.wheelRadius, fz, spec.wheelRadius, 0.31);
    addWheelWellArch(bodyTilt, s * 0.78, spec.wheelRadius, rz, spec.wheelRadius, 0.31);
  }

  // 2. Crisp upright sport-coupe glasshouse & painted roof
  const glassStations: BodyStation[] = [
    { z: -1.42, yBot: 0.95, yMid: 1.05, yTop: 1.12, yCenter: 1.14, wBot: 0.66, wMid: 0.6,  wTop: 0.52 },
    { z: -0.9,  yBot: 0.96, yMid: 1.18, yTop: 1.32, yCenter: 1.34, wBot: 0.73, wMid: 0.66, wTop: 0.54 },
    { z: -0.1,  yBot: 0.94, yMid: 1.19, yTop: 1.34, yCenter: 1.36, wBot: 0.74, wMid: 0.67, wTop: 0.55 },
    { z: 0.46,  yBot: 0.91, yMid: 1.12, yTop: 1.27, yCenter: 1.29, wBot: 0.73, wMid: 0.65, wTop: 0.53 },
    { z: 0.92,  yBot: 0.88, yMid: 0.93, yTop: 0.96, yCenter: 0.97, wBot: 0.68, wMid: 0.62, wTop: 0.5 },
  ];
  const glass = new THREE.Mesh(buildLoftedShell(glassStations), glassMat);
  glass.renderOrder = 2;
  bodyTilt.add(glass);

  const roofStations: BodyStation[] = [
    { z: -0.92, yBot: 1.29, yMid: 1.33, yTop: 1.35, yCenter: 1.37, wBot: 0.55, wMid: 0.53, wTop: 0.47 },
    { z: -0.1,  yBot: 1.32, yMid: 1.35, yTop: 1.37, yCenter: 1.39, wBot: 0.56, wMid: 0.54, wTop: 0.48 },
    { z: 0.42,  yBot: 1.26, yMid: 1.29, yTop: 1.31, yCenter: 1.32, wBot: 0.53, wMid: 0.51, wTop: 0.45 },
  ];
  const roof = new THREE.Mesh(buildLoftedShell(roofStations), paintMat);
  roof.castShadow = true;
  bodyTilt.add(roof);

  // Aggressive lower intercooler opening + twin aluminum core bars + front chin lip
  const icBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.12), trimMat);
  icBox.position.set(0, 0.34, 2.26);
  bodyTilt.add(icBox);
  const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.06), alloyMat);
  intercooler.position.set(0, 0.34, 2.29);
  bodyTilt.add(intercooler);
  const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.08), trimMat);
  upperGrille.position.set(0, 0.62, 2.22);
  bodyTilt.add(upperGrille);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.045, 0.28), carbonMat);
  lip.position.set(0, 0.2, 2.24);
  bodyTilt.add(lip);

  // Rear high-deck GT Wing on twin upright struts
  const wing = new THREE.Mesh(buildAirfoilWing(1.76, 0.28, 0.055), paintMat);
  wing.position.set(0, 1.29, -2.14);
  wing.castShadow = true;
  bodyTilt.add(wing);
  const wingFlap = new THREE.Mesh(buildAirfoilWing(1.74, 0.12, 0.025), carbonMat);
  wingFlap.position.set(0, 1.33, -2.26);
  bodyTilt.add(wingFlap);
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.32, 0.24), paintMat);
    strut.position.set(s * 0.62, 1.12, -2.1);
    strut.castShadow = true;
    bodyTilt.add(strut);
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.36), paintMat);
    ep.position.set(s * 0.89, 1.29, -2.14);
    bodyTilt.add(ep);

    // Side mirrors & crisp low side skirts
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.095, 0.13), paintMat);
    mirror.position.set(s * 0.9, 0.96, 0.44);
    bodyTilt.add(mirror);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.9), trimMat);
    skirt.position.set(s * 0.88, 0.21, 0);
    bodyTilt.add(skirt);

    // Squared aggressive headlights
    const hlBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.2), trimMat);
    hlBack.position.set(s * 0.62, 0.64, 2.02);
    hlBack.rotation.y = s * -0.18;
    bodyTilt.add(hlBack);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.072, 0.06), headlightMat);
    hl.position.set(s * 0.62, 0.64, 2.13);
    hl.rotation.y = s * -0.18;
    bodyTilt.add(hl);

    // Iconic quad recessed optical halo tail lamps (twin pods per side!)
    const tlBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.07), trimMat);
    tlBack.position.set(s * 0.56, 0.78, -2.26);
    bodyTilt.add(tlBack);
    addHaloTaillightPod(bodyTilt, s * 0.66, 0.78, -2.285, 0.074, haloLensMat, trimMat);
    addHaloTaillightPod(bodyTilt, s * 0.45, 0.78, -2.285, 0.06, haloLensMat, trimMat);
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.05), reverseLightMat);
    rev.position.set(s * 0.3, 0.74, -2.29);
    bodyTilt.add(rev);

    // Twin cannon chrome exhaust tips on rear left/right
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 16), alloyMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(s * 0.52, 0.29, -2.26);
    bodyTilt.add(ex);
  }

  // Rear diffuser + honeycomb grille bands + yellow plate FAR 912
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.22), honeycombMat);
  diffuser.position.set(0, 0.28, -2.24);
  bodyTilt.add(diffuser);
  addBodyMicroDetails(bodyTilt, 1.39, -0.5, 0.895, 0.73, 0.02, paintMat, trimMat);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.14),
    new THREE.MeshBasicMaterial({ map: textures.farozaPlateMap }),
  );
  plate.position.set(0, 0.56, -2.305);
  plate.rotation.y = Math.PI;
  bodyTilt.add(plate);

  // Headlight spots
  const headlightSpots: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const spot = new THREE.SpotLight(0xf0f9ff, 0, 52, Math.PI / 5.3, 0.55, 1.3);
    spot.position.set(s * 0.6, 0.64, 2.2);
    const tgt = new THREE.Object3D();
    tgt.position.set(s * 0.4, -0.22, 16);
    bodyTilt.add(tgt);
    spot.target = tgt;
    bodyTilt.add(spot);
    headlightSpots.push(spot);
  }

  // Cockpit interior with sculpted bucket seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.26, 0.48), interiorMat);
  dash.position.set(0, 0.81, 0.56);
  bodyTilt.add(dash);
  for (const s of [-1, 1]) {
    addBucketSeat(bodyTilt, s * 0.36, 0.68, -0.32, interiorMat, interiorMat, accentMat);
  }
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.36, 0.86, 0.26);
  steeringWheel.rotation.x = -0.34;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 10, 24), interiorMat));
  const swTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), accentMat);
  swTop.position.y = 0.16;
  steeringWheel.add(swTop);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.024), alloyMat));
  bodyTilt.add(steeringWheel);

  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.11),
    new THREE.MeshBasicMaterial({ map: textures.farozaGaugeMap }),
  );
  cluster.position.set(0.36, 0.94, 0.38);
  cluster.rotation.y = Math.PI;
  bodyTilt.add(cluster);

  const wheelCoords = [
    { x: 0.82, z: fz, front: true, side: 1 },
    { x: -0.82, z: fz, front: true, side: -1 },
    { x: 0.84, z: rz, front: false, side: 1 },
    { x: -0.84, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, wp.front ? 0.25 : 0.27, false, wp.side, textures, 0x38bdf8);
    steerPivot.position.set(wp.x, spec.wheelRadius, wp.z);
    root.add(steerPivot);
    wheelSpinMeshes.push(spinGroup);
    if (wp.front) frontSteerPivots.push(steerPivot);
  }

  return {
    id: 'faroza912',
    root,
    bodyTilt,
    wheelSpinMeshes,
    frontSteerPivots,
    steeringWheel,
    paintMaterials: [paintMat],
    brakeLightMats: [brakeLightMat, haloLensMat],
    reverseLightMats: [reverseLightMat],
    headlightMats: [headlightMat],
    headlightSpots,
    exhaustWorldOffsets: [
      new THREE.Vector3(-0.52, 0.29, -2.36),
      new THREE.Vector3(0.52, 0.29, -2.36),
    ],
    cockpitEyeLocal: new THREE.Vector3(0.36, 1.07, -0.02),
    hoodEyeLocal: new THREE.Vector3(0, 1.01, 1.06),
    driverExitLocal: new THREE.Vector3(1.58, 0, 0.0),
    applyPaint: (preset: PaintPreset) => {
      paintMat.color.set(preset.hex);
      paintMat.metalness = Math.max(preset.metalness, 0.56);
      paintMat.roughness = Math.min(preset.roughness, 0.085);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.012;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.5 : 0.55;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 105 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 3.0 : headlights ? 1.05 : 0.45;
      haloLensMat.emissiveIntensity = braking ? 2.9 : headlights ? 1.15 : 0.65;
      reverseLightMat.emissiveIntensity = reversing ? 2.4 : 0;
    },
  };
}

export function buildTrizenL(textures: ProceduralTexturePack): CarRig {
  const spec = CAR_SPECS.trizenl;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  addContactShadow(root, spec.width, spec.length, textures.contactShadowMap);

  const paintMat = makePaintMat(spec.defaultPaint, 0.9, 0.05, 1.0);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.54, metalness: 0.38 });
  const honeycombMat = new THREE.MeshStandardMaterial({ map: textures.honeycombMap, color: 0xffffff, metalness: 0.62, roughness: 0.34 });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0xffffff,
    metalness: 0.46,
    roughness: 0.18,
    clearcoat: 0.96,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({ map: textures.brushedMetalMap, color: 0xd0d8e2, metalness: 0.96, roughness: 0.15 });
  const glassMat = makeGlassMat(0x070f1b, 0.62);
  const haloLensMat = new THREE.MeshStandardMaterial({
    map: textures.taillightHaloMap,
    color: 0xffffff,
    emissive: 0xef4444,
    emissiveMap: textures.taillightHaloMap,
    emissiveIntensity: 0.7,
    roughness: 0.1,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff7ed,
    emissiveIntensity: 0.65,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.16,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.14,
  });

  // 1. Wide-body muscular AWD super-coupe wedge shell
  const stations: BodyStation[] = [
    { z: -2.33, yBot: 0.28, yMid: 0.68, yTop: 0.98, yCenter: 1.01, wBot: 0.86, wMid: 0.95, wTop: 0.85 },
    { z: -1.96, yBot: 0.24, yMid: 0.74, yTop: 1.03, yCenter: 1.03, wBot: 0.92, wMid: 1.0,  wTop: 0.89 },
    { z: -1.39, yBot: 0.46, yMid: 0.77, yTop: 1.03, yCenter: 1.02, wBot: 0.85, wMid: 1.02, wTop: 0.9 },
    { z: -0.82, yBot: 0.21, yMid: 0.72, yTop: 0.99, yCenter: 0.98, wBot: 0.89, wMid: 0.96, wTop: 0.86 },
    { z: 0.15,  yBot: 0.21, yMid: 0.7,  yTop: 0.96, yCenter: 0.93, wBot: 0.89, wMid: 0.95, wTop: 0.85 },
    { z: 0.9,   yBot: 0.22, yMid: 0.7,  yTop: 0.93, yCenter: 0.9,  wBot: 0.9,  wMid: 0.97, wTop: 0.86 },
    { z: 1.39,  yBot: 0.46, yMid: 0.71, yTop: 0.9,  yCenter: 0.86, wBot: 0.84, wMid: 0.99, wTop: 0.84 },
    { z: 1.92,  yBot: 0.22, yMid: 0.58, yTop: 0.77, yCenter: 0.74, wBot: 0.89, wMid: 0.94, wTop: 0.8 },
    { z: 2.28,  yBot: 0.2,  yMid: 0.44, yTop: 0.58, yCenter: 0.56, wBot: 0.78, wMid: 0.84, wTop: 0.68 },
    { z: 2.36,  yBot: 0.19, yMid: 0.34, yTop: 0.42, yCenter: 0.42, wBot: 0.64, wMid: 0.7,  wTop: 0.54 },
  ];
  const body = new THREE.Mesh(buildLoftedShell(stations), paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyTilt.add(body);

  const fz = spec.wheelBase / 2;
  const rz = -spec.wheelBase / 2;
  for (const s of [-1, 1]) {
    addWheelWellArch(bodyTilt, s * 0.82, spec.wheelRadius, fz, spec.wheelRadius, 0.34);
    addWheelWellArch(bodyTilt, s * 0.84, spec.wheelRadius, rz, spec.wheelRadius, 0.36);
  }

  // 2. Signature floating dark-pillar fastback glasshouse + painted roof
  const glassStations: BodyStation[] = [
    { z: -1.5, yBot: 0.96, yMid: 1.07, yTop: 1.16, yCenter: 1.18, wBot: 0.69, wMid: 0.62, wTop: 0.53 },
    { z: -0.9, yBot: 0.97, yMid: 1.19, yTop: 1.33, yCenter: 1.35, wBot: 0.75, wMid: 0.68, wTop: 0.55 },
    { z: -0.08, yBot: 0.95, yMid: 1.2, yTop: 1.34, yCenter: 1.36, wBot: 0.76, wMid: 0.69, wTop: 0.56 },
    { z: 0.48, yBot: 0.92, yMid: 1.13, yTop: 1.26, yCenter: 1.28, wBot: 0.75, wMid: 0.67, wTop: 0.54 },
    { z: 0.98, yBot: 0.88, yMid: 0.94, yTop: 0.97, yCenter: 0.98, wBot: 0.68, wMid: 0.62, wTop: 0.5 },
  ];
  const glass = new THREE.Mesh(buildLoftedShell(glassStations), glassMat);
  glass.renderOrder = 2;
  bodyTilt.add(glass);

  const roofStations: BodyStation[] = [
    { z: -0.9,  yBot: 1.3,  yMid: 1.34, yTop: 1.36, yCenter: 1.38, wBot: 0.56, wMid: 0.54, wTop: 0.48 },
    { z: -0.08, yBot: 1.32, yMid: 1.35, yTop: 1.37, yCenter: 1.39, wBot: 0.57, wMid: 0.55, wTop: 0.49 },
    { z: 0.42,  yBot: 1.25, yMid: 1.28, yTop: 1.3,  yCenter: 1.32, wBot: 0.54, wMid: 0.52, wTop: 0.46 },
  ];
  const roof = new THREE.Mesh(buildLoftedShell(roofStations), paintMat);
  roof.castShadow = true;
  bodyTilt.add(roof);

  // Iconic wide dark front fascia cavity + carbon chin splitter + twin hood NACA cooling ducts
  const frontMask = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.14), trimMat);
  frontMask.position.set(0, 0.4, 2.28);
  bodyTilt.add(frontMask);
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.16), paintMat);
  crossBar.position.set(0, 0.44, 2.29);
  bodyTilt.add(crossBar);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.045, 0.34), carbonMat);
  splitter.position.set(0, 0.185, 2.28);
  bodyTilt.add(splitter);

  for (const s of [-1, 1]) {
    // Hood NACA ducts
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.38), trimMat);
    duct.position.set(s * 0.36, 0.85, 1.48);
    duct.rotation.x = 0.15;
    bodyTilt.add(duct);

    // Side fender vent strake & carbon rocker skirt
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.28), trimMat);
    vent.position.set(s * 0.94, 0.62, 0.72);
    bodyTilt.add(vent);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 1.98), carbonMat);
    skirt.position.set(s * 0.93, 0.2, 0);
    bodyTilt.add(skirt);

    // Wing mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.14), paintMat);
    mirror.position.set(s * 0.95, 0.97, 0.44);
    bodyTilt.add(mirror);

    // Sharp swept boomerang LED headlights
    const hlBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.28), trimMat);
    hlBase.position.set(s * 0.68, 0.66, 2.02);
    hlBase.rotation.y = s * -0.28;
    hlBase.rotation.x = 0.2;
    bodyTilt.add(hlBase);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.065, 0.06), headlightMat);
    hl.position.set(s * 0.68, 0.66, 2.16);
    hl.rotation.y = s * -0.28;
    bodyTilt.add(hl);

    // Iconic oversized recessed twin-ring halo taillights per side
    const tlFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.07), trimMat);
    tlFrame.position.set(s * 0.62, 0.81, -2.31);
    bodyTilt.add(tlFrame);
    addHaloTaillightPod(bodyTilt, s * 0.73, 0.81, -2.335, 0.086, haloLensMat, titaniumMat);
    addHaloTaillightPod(bodyTilt, s * 0.5, 0.81, -2.335, 0.068, haloLensMat, titaniumMat);
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.05), reverseLightMat);
    rev.position.set(s * 0.34, 0.72, -2.34);
    bodyTilt.add(rev);

    // Quad large titanium exhaust tips (2 per side!)
    for (const exOff of [-0.09, 0.09]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 16), titaniumMat);
      ex.rotation.x = Math.PI / 2;
      ex.position.set(s * 0.56 + exOff, 0.3, -2.3);
      bodyTilt.add(ex);
    }
  }

  // Body-colored pedestal rear wing + rear honeycomb diffuser + yellow plate TRZ L99
  const wing = new THREE.Mesh(buildAirfoilWing(1.86, 0.3, 0.06), paintMat);
  wing.position.set(0, 1.24, -2.18);
  wing.castShadow = true;
  bodyTilt.add(wing);
  for (const s of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.26), paintMat);
    pylon.position.set(s * 0.52, 1.1, -2.16);
    bodyTilt.add(pylon);
  }
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.22, 0.26), honeycombMat);
  diffuser.position.set(0, 0.28, -2.26);
  bodyTilt.add(diffuser);
  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.28), carbonMat);
    fin.position.set(i * 0.14, 0.26, -2.29);
    bodyTilt.add(fin);
  }
  addBodyMicroDetails(bodyTilt, 1.38, -0.5, 0.945, 0.74, 0.02, paintMat, trimMat);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.14),
    new THREE.MeshBasicMaterial({ map: textures.trizenlPlateMap }),
  );
  plate.position.set(0, 0.58, -2.355);
  plate.rotation.y = Math.PI;
  bodyTilt.add(plate);

  // Headlight spots
  const headlightSpots: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const spot = new THREE.SpotLight(0xfff7e6, 0, 56, Math.PI / 5.2, 0.55, 1.3);
    spot.position.set(s * 0.65, 0.65, 2.25);
    const tgt = new THREE.Object3D();
    tgt.position.set(s * 0.42, -0.24, 16);
    bodyTilt.add(tgt);
    spot.target = tgt;
    bodyTilt.add(spot);
    headlightSpots.push(spot);
  }

  // Cockpit interior with sculpted bucket seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.25, 0.48), carbonMat);
  dash.position.set(0, 0.81, 0.58);
  bodyTilt.add(dash);
  for (const s of [-1, 1]) {
    addBucketSeat(bodyTilt, s * 0.37, 0.68, -0.32, interiorMat, interiorMat, accentMat);
  }
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.37, 0.86, 0.28);
  steeringWheel.rotation.x = -0.32;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 10, 24), interiorMat));
  const swTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), accentMat);
  swTop.position.y = 0.16;
  steeringWheel.add(swTop);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.024), carbonMat));
  bodyTilt.add(steeringWheel);

  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.11),
    new THREE.MeshBasicMaterial({ map: textures.trizenlGaugeMap }),
  );
  cluster.position.set(0.37, 0.94, 0.4);
  cluster.rotation.y = Math.PI;
  bodyTilt.add(cluster);

  const wheelCoords = [
    { x: 0.87, z: fz, front: true, side: 1 },
    { x: -0.87, z: fz, front: true, side: -1 },
    { x: 0.89, z: rz, front: false, side: 1 },
    { x: -0.89, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, wp.front ? 0.27 : 0.31, true, wp.side, textures, 0xf97316);
    steerPivot.position.set(wp.x, spec.wheelRadius, wp.z);
    root.add(steerPivot);
    wheelSpinMeshes.push(spinGroup);
    if (wp.front) frontSteerPivots.push(steerPivot);
  }

  return {
    id: 'trizenl',
    root,
    bodyTilt,
    wheelSpinMeshes,
    frontSteerPivots,
    steeringWheel,
    paintMaterials: [paintMat],
    brakeLightMats: [brakeLightMat, haloLensMat],
    reverseLightMats: [reverseLightMat],
    headlightMats: [headlightMat],
    headlightSpots,
    exhaustWorldOffsets: [
      new THREE.Vector3(-0.56, 0.3, -2.4),
      new THREE.Vector3(0.56, 0.3, -2.4),
    ],
    cockpitEyeLocal: new THREE.Vector3(0.37, 1.07, -0.02),
    hoodEyeLocal: new THREE.Vector3(0, 1.01, 1.08),
    driverExitLocal: new THREE.Vector3(1.62, 0, 0.0),
    applyPaint: (preset: PaintPreset) => {
      paintMat.color.set(preset.hex);
      paintMat.metalness = Math.max(preset.metalness, 0.58);
      paintMat.roughness = Math.min(preset.roughness, 0.08);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.012;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.6 : 0.6;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 115 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 3.1 : headlights ? 1.1 : 0.5;
      haloLensMat.emissiveIntensity = braking ? 3.0 : headlights ? 1.2 : 0.7;
      reverseLightMat.emissiveIntensity = reversing ? 2.5 : 0;
    },
  };
}

export function buildCarRig(carId: CarId, textures: ProceduralTexturePack): CarRig {
  switch (carId) {
    case 'rx8':
      return buildRx8(textures);
    case 'faroza912':
      return buildFaroza912(textures);
    case 'trizenl':
      return buildTrizenL(textures);
    case 'jesko':
    default:
      return buildJesko(textures);
  }
}

