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
 * Generates a smoothly curved, closed, bilateral automotive body shell from
 * longitudinal cross-section stations, with outward-facing normals.
 */
function buildLoftedShell(stations: BodyStation[]): THREE.BufferGeometry {
  // 10-point cross-section profile around the car (left side up -> crown -> right side down -> underbody)
  const ringCount = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sampleRing = (s: BodyStation): [number, number, number][] => {
    const z = s.z;
    const midY2 = s.yBot + (s.yMid - s.yBot) * 0.55;
    const midW2 = s.wBot + (s.wMid - s.wBot) * 0.7;
    return [
      [-s.wBot, s.yBot, z],           // 0: right rocker bottom
      [-midW2, midY2, z],             // 1: right lower flank
      [-s.wMid, s.yMid, z],           // 2: right widest flare
      [-s.wTop, s.yTop, z],           // 3: right shoulder crest
      [-s.wTop * 0.45, s.yCenter, z], // 4: right crown
      [s.wTop * 0.45, s.yCenter, z],  // 5: left crown
      [s.wTop, s.yTop, z],            // 6: left shoulder crest
      [s.wMid, s.yMid, z],            // 7: left widest flare
      [midW2, midY2, z],              // 8: left lower flank
      [s.wBot, s.yBot, z],            // 9: left rocker bottom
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
  isJesko: boolean,
  sideSign: number,
  carbonMap: THREE.CanvasTexture,
): { steerPivot: THREE.Group; spinGroup: THREE.Group } {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();

  // Contoured tire profile using LatheGeometry for realistic rounded shoulders
  const hw = width * 0.5;
  const innerR = radius * 0.72;
  const tirePts = [
    new THREE.Vector2(innerR, -hw + 0.015),
    new THREE.Vector2(radius * 0.91, -hw),
    new THREE.Vector2(radius, -hw + 0.032),
    new THREE.Vector2(radius, hw - 0.032),
    new THREE.Vector2(radius * 0.91, hw),
    new THREE.Vector2(innerR, hw - 0.015),
    new THREE.Vector2(innerR, -hw + 0.015),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15171b,
    roughness: 0.86,
    metalness: 0.04,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // Gloss dark recessed barrel
  const barrelGeo = new THREE.CylinderGeometry(innerR, innerR, width * 0.92, 28);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(
    barrelGeo,
    new THREE.MeshStandardMaterial({ color: 0x0b0d12, metalness: 0.8, roughness: 0.28 }),
  );
  spinGroup.add(barrel);

  // Outer machined alloy/carbon rim flange
  const lipGeo = new THREE.TorusGeometry(innerR * 0.99, radius * 0.04, 12, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: isJesko ? 0x222731 : 0xb8c2ce,
    metalness: 0.92,
    roughness: 0.16,
    clearcoat: 0.9,
    map: isJesko ? carbonMap : null,
  });
  const lip = new THREE.Mesh(lipGeo, lipMat);
  lip.position.x = sideSign * (hw - 0.02);
  spinGroup.add(lip);

  // Concave spokes
  const spokeMat = new THREE.MeshPhysicalMaterial({
    color: isJesko ? 0x1e232c : 0x7a8594,
    metalness: 0.92,
    roughness: isJesko ? 0.22 : 0.16,
    clearcoat: 0.8,
  });
  const numSpokes = 5;
  for (let i = 0; i < numSpokes; i++) {
    const a = (i / numSpokes) * Math.PI * 2;
    if (isJesko) {
      for (const off of [-0.16, 0.16]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, innerR * 0.9, 0.038), spokeMat);
        s.position.set(
          sideSign * (hw - 0.055),
          Math.cos(a + off) * innerR * 0.49,
          Math.sin(a + off) * innerR * 0.49,
        );
        s.rotation.x = -(a + off);
        spinGroup.add(s);
      }
    } else {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.036, innerR * 0.94, 0.062), spokeMat);
      s.position.set(
        sideSign * (hw - 0.05),
        Math.cos(a) * innerR * 0.48,
        Math.sin(a) * innerR * 0.48,
      );
      s.rotation.x = -a;
      spinGroup.add(s);
    }
  }

  // Center lock / hub cap
  const capMat = new THREE.MeshPhysicalMaterial({
    color: isJesko ? 0xf59e0b : 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.14,
  });
  const capGeo = new THREE.CylinderGeometry(radius * 0.13, radius * 0.15, 0.06, 18);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.x = sideSign * (hw - 0.02);
  spinGroup.add(cap);

  // Slotted brake disc rotor
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.032, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(
    rotorGeo,
    new THREE.MeshStandardMaterial({ color: 0x626973, metalness: 0.88, roughness: 0.3 }),
  );
  rotor.position.x = sideSign * (hw - 0.1);
  spinGroup.add(rotor);

  // Painted fixed 6-piston brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, radius * 0.36, radius * 0.21),
    new THREE.MeshPhysicalMaterial({
      color: isJesko ? 0xf59e0b : 0xdc2626,
      metalness: 0.5,
      roughness: 0.22,
      clearcoat: 1.0,
    }),
  );
  caliper.position.set(sideSign * (hw - 0.08), radius * 0.08, -radius * 0.38);
  steerPivot.add(caliper);

  steerPivot.add(spinGroup);
  return { steerPivot, spinGroup };
}

function addWheelWellArch(parent: THREE.Group, x: number, y: number, z: number, r: number, w: number): void {
  const wellGeo = new THREE.CylinderGeometry(r * 1.12, r * 1.12, w * 1.05, 18, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  const well = new THREE.Mesh(
    wellGeo,
    new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.95, side: THREE.DoubleSide }),
  );
  well.position.set(x, y, z);
  parent.add(well);
}

function addContactShadow(root: THREE.Group, w: number, l: number, tex: THREE.CanvasTexture): void {
  const geo = new THREE.PlaneGeometry(w * 1.44, l * 1.28);
  geo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 }),
  );
  shadow.position.y = 0.03;
  root.add(shadow);
}

export function buildJesko(textures: ProceduralTexturePack): CarRig {
  const spec = CAR_SPECS.jesko;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  addContactShadow(root, spec.width, spec.length, textures.contactShadowMap);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.defaultPaint),
    metalness: 0.72,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.016,
    reflectivity: 1.0,
    envMapIntensity: 2.35,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0xffffff,
    metalness: 0.42,
    roughness: 0.2,
    clearcoat: 0.96,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070e18,
    metalness: 0.28,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 2.15,
    depthWrite: false,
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

  // Signature swept LED headlights
  for (const s of [-1, 1]) {
    const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.26), carbonMat);
    hBase.position.set(s * 0.62, 0.54, 1.98);
    hBase.rotation.y = s * -0.32;
    hBase.rotation.x = 0.28;
    bodyTilt.add(hBase);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.06), headlightMat);
    drl.position.set(s * 0.62, 0.54, 2.09);
    drl.rotation.y = s * -0.32;
    drl.rotation.x = 0.28;
    bodyTilt.add(drl);
  }

  // Signature rear halo-ring + Y-bar taillights, brushed silver deck accent & yellow plate
  const rearSilverMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, metalness: 0.92, roughness: 0.16, envMapIntensity: 1.9 });
  const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 0.42), rearSilverMat);
  deckTrim.position.set(0, 0.91, -1.94);
  bodyTilt.add(deckTrim);

  for (const s of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.055), brakeLightMat);
    tl.position.set(s * 0.56, 0.72, -2.29);
    bodyTilt.add(tl);
    const tlY = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.055), brakeLightMat);
    tlY.position.set(s * 0.34, 0.78, -2.29);
    tlY.rotation.z = s * 0.45;
    bodyTilt.add(tlY);
    // Crisp glowing twin rear brake ring halos
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 18), brakeLightMat);
    ring.position.set(s * 0.62, 0.68, -2.305);
    bodyTilt.add(ring);
  }
  const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.04), reverseLightMat);
  revStrip.position.set(0, 0.65, -2.3);
  bodyTilt.add(revStrip);

  const jeskoPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.14),
    new THREE.MeshBasicMaterial({ map: textures.jeskoPlateMap }),
  );
  jeskoPlate.position.set(0, 0.59, -2.315);
  jeskoPlate.rotation.y = Math.PI;
  bodyTilt.add(jeskoPlate);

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

  // Detailed Cockpit Interior
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 0.46), carbonMat);
  dash.position.set(0, 0.72, 0.66);
  bodyTilt.add(dash);
  for (const s of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.54, 0.12), interiorMat);
    seat.position.set(s * 0.34, 0.64, -0.28);
    seat.rotation.x = -0.22;
    bodyTilt.add(seat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.13), accentMat);
    stripe.position.set(s * 0.34, 0.65, -0.27);
    stripe.rotation.x = -0.22;
    bodyTilt.add(stripe);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.34, 0.78, 0.36);
  steeringWheel.rotation.x = -0.32;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 24), interiorMat));
  const swMark = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.045, 0.045), accentMat);
  swMark.position.y = 0.155;
  steeringWheel.add(swMark);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.025), carbonMat));
  bodyTilt.add(steeringWheel);

  const cluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.1),
    new THREE.MeshBasicMaterial({ map: textures.jeskoGaugeMap }),
  );
  cluster.position.set(0.34, 0.86, 0.49);
  cluster.rotation.y = Math.PI;
  bodyTilt.add(cluster);

  // 4 Articulated Wheels tucked flush inside sculpted wheel arches
  const wheelCoords = [
    { x: 0.89, z: fz, front: true, side: 1 },
    { x: -0.89, z: fz, front: true, side: -1 },
    { x: 0.91, z: rz, front: false, side: 1 },
    { x: -0.91, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, wp.front ? 0.27 : 0.32, true, wp.side, textures.carbonMap);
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
    brakeLightMats: [brakeLightMat],
    reverseLightMats: [reverseLightMat],
    headlightMats: [headlightMat],
    headlightSpots,
    exhaustWorldOffsets: [new THREE.Vector3(0, 0.5, -2.36)],
    cockpitEyeLocal: new THREE.Vector3(0.34, 0.97, 0.06),
    hoodEyeLocal: new THREE.Vector3(0, 0.9, 1.05),
    driverExitLocal: new THREE.Vector3(1.65, 0, 0.05),
    applyPaint: (preset: PaintPreset) => {
      paintMat.color.set(preset.hex);
      paintMat.metalness = Math.max(preset.metalness, 0.52);
      paintMat.roughness = Math.min(preset.roughness, 0.1);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.016;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.6 : 0.65;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 115 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 3.1 : headlights ? 1.05 : 0.45;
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

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.defaultPaint),
    metalness: 0.74,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.018,
    envMapIntensity: 2.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.58, metalness: 0.32 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.14 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1626,
    metalness: 0.26,
    roughness: 0.03,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.76,
    envMapIntensity: 2.0,
    depthWrite: false,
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

  const rearValance = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.14), trimMat);
  rearValance.position.set(0, 0.3, -2.12);
  bodyTilt.add(rearValance);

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

  // Detailed Cockpit Interior
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.26, 0.46), interiorMat);
  dash.position.set(0, 0.8, 0.56);
  bodyTilt.add(dash);
  for (const s of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.58, 0.13), interiorMat);
    seat.position.set(s * 0.34, 0.68, -0.34);
    seat.rotation.x = -0.2;
    bodyTilt.add(seat);
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.14), redMat);
    bolster.position.set(s * 0.34, 0.68, -0.33);
    bolster.rotation.x = -0.2;
    bodyTilt.add(bolster);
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

  // 4 Articulated 5-spoke gunmetal alloy wheels
  const wheelCoords = [
    { x: 0.79, z: fz, front: true, side: 1 },
    { x: -0.79, z: fz, front: true, side: -1 },
    { x: 0.8, z: rz, front: false, side: 1 },
    { x: -0.8, z: rz, front: false, side: -1 },
  ];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  for (const wp of wheelCoords) {
    const { steerPivot, spinGroup } = createWheelUnit(spec.wheelRadius, 0.24, false, wp.side, textures.carbonMap);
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
    brakeLightMats: [brakeLightMat],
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
      paintMat.metalness = Math.max(preset.metalness, 0.52);
      paintMat.roughness = Math.min(preset.roughness, 0.11);
      paintMat.clearcoat = preset.clearcoat;
      paintMat.clearcoatRoughness = 0.018;
    },
    setLights: (headlights: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlights ? 2.4 : 0.5;
      headlightSpots.forEach((s) => {
        s.intensity = headlights ? 98 : 0;
      });
      brakeLightMat.emissiveIntensity = braking ? 2.9 : headlights ? 0.95 : 0.4;
      reverseLightMat.emissiveIntensity = reversing ? 2.4 : 0;
    },
  };
}
