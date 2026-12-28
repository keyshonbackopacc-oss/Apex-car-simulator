import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  parkingAsphaltMap: THREE.CanvasTexture;
  garageFloorMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  buildingGlassMap: THREE.CanvasTexture;
  buildingWarmMap: THREE.CanvasTexture;
  buildingModernMap: THREE.CanvasTexture;
  garageSignMap: THREE.CanvasTexture;
  skyDomeMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  smokePuffMap: THREE.CanvasTexture;
  jeskoGaugeMap: THREE.CanvasTexture;
  rx8GaugeMap: THREE.CanvasTexture;
  createTiledAsphalt: (worldW: number, worldL: number) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const extraTex: THREE.CanvasTexture[] = [];

  // 1. Crisp seamless asphalt base tile (world-space repeated per road!)
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#2d3138';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 48000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 34 + Math.floor(Math.random() * 48);
    asphCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    asphCtx.fillRect(x, y, Math.random() < 0.8 ? 2 : 3, Math.random() < 0.8 ? 2 : 3);
  }
  // Micro dark bitumen patches
  for (let i = 0; i < 90; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rr = 14 + Math.random() * 34;
    const g = asphCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, 'rgba(20, 22, 26, 0.2)');
    g.addColorStop(1, 'rgba(20, 22, 26, 0)');
    asphCtx.fillStyle = g;
    asphCtx.beginPath();
    asphCtx.arc(rx, ry, rr, 0, Math.PI * 2);
    asphCtx.fill();
  }
  const asphaltMap = configureTex(asphC, true, aniso, 1, 1);

  const createTiledAsphalt = (worldW: number, worldL: number): THREE.CanvasTexture => {
    const t = asphaltMap.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, worldW / 10), Math.max(1, worldL / 10));
    t.needsUpdate = true;
    extraTex.push(t);
    return t;
  };

  // 2. Asphalt roughness map
  const [asphRC, asphRCtx] = makeCanvas(256, 256);
  asphRCtx.fillStyle = '#cfcfcf';
  asphRCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    const v = 160 + Math.floor(Math.random() * 82);
    asphRCtx.fillStyle = `rgb(${v},${v},${v})`;
    asphRCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltRoughness = configureTex(asphRC, false, aniso, 4, 4);

  // 3. Parking lot slightly lighter weathered tarmac
  const [parkC, parkCtx] = makeCanvas(512, 512);
  parkCtx.fillStyle = '#383d45';
  parkCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 36000; i++) {
    const v = 46 + Math.floor(Math.random() * 44);
    parkCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    parkCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const parkingAsphaltMap = configureTex(parkC, true, aniso, 6, 5);

  // 4. Showroom Garage glossy epoxy floor with clean dark slate tile grid
  const [garC, garCtx] = makeCanvas(512, 512);
  garCtx.fillStyle = '#202630';
  garCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const v = 28 + Math.floor(Math.random() * 24);
    garCtx.fillStyle = `rgba(${v},${v + 6},${v + 14},0.28)`;
    garCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  garCtx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
  garCtx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    garCtx.beginPath();
    garCtx.moveTo(g, 0);
    garCtx.lineTo(g, 512);
    garCtx.stroke();
    garCtx.beginPath();
    garCtx.moveTo(0, g);
    garCtx.lineTo(512, g);
    garCtx.stroke();
  }
  const garageFloorMap = configureTex(garC, true, aniso, 4, 4);

  // 5. Sidewalk paving tiles (warm travertine stone)
  const [swC, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#cdc5b7';
  swCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 186 + Math.floor(Math.random() * 34);
    swCtx.fillStyle = `rgb(${v},${v - 5},${v - 13})`;
    swCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  swCtx.strokeStyle = 'rgba(98, 90, 78, 0.35)';
  swCtx.lineWidth = 2.5;
  for (let g = 0; g <= 512; g += 128) {
    swCtx.beginPath();
    swCtx.moveTo(g, 0);
    swCtx.lineTo(g, 512);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, g);
    swCtx.lineTo(512, g);
    swCtx.stroke();
  }
  const sidewalkMap = configureTex(swC, true, aniso, 6, 4);

  // 6. Rich sunlit Mediterranean lawn & dry coastal grass
  const [grC, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#4f7139';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 32000; i++) {
    const r = 64 + Math.floor(Math.random() * 44);
    const g = 96 + Math.floor(Math.random() * 46);
    const b = 42 + Math.floor(Math.random() * 26);
    grCtx.fillStyle = `rgb(${r},${g},${b})`;
    grCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 4);
  }
  const grassMap = configureTex(grC, true, aniso, 52, 52);

  // 7. Fine twill carbon fiber weave (Jesko splitter, hood vent, wing, diffuser, roof spine)
  const [cbC, cbCtx] = makeCanvas(128, 128);
  cbCtx.fillStyle = '#11141a';
  cbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const p = ((x + y) / 8) % 2;
      cbCtx.fillStyle = p === 0 ? '#272d38' : '#181c23';
      cbCtx.fillRect(x, y, 7, 3);
      cbCtx.fillStyle = p === 0 ? '#181c23' : '#303744';
      cbCtx.fillRect(x, y + 4, 7, 3);
    }
  }
  const carbonMap = configureTex(cbC, true, aniso, 10, 10);

  // 8. Realistic Glass Curtain Tower Facade
  const [bgC, bgCtx] = makeCanvas(512, 512);
  bgCtx.fillStyle = '#203244';
  bgCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 10; row++) {
    const y = row * 51 + 5;
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + 4;
      const lit = Math.random() < 0.16;
      const skyTint = 128 + Math.floor(Math.random() * 48);
      const grad = bgCtx.createLinearGradient(x, y, x, y + 42);
      if (lit) {
        grad.addColorStop(0, '#c6dae8');
        grad.addColorStop(0.55, '#a8c2d6');
        grad.addColorStop(1, '#e8cfa0');
      } else {
        grad.addColorStop(0, `rgb(${Math.floor(skyTint * 0.62)}, ${Math.floor(skyTint * 0.85)}, ${Math.min(255, skyTint + 42)})`);
        grad.addColorStop(1, `rgb(${Math.floor(skyTint * 0.25)}, ${Math.floor(skyTint * 0.42)}, ${Math.floor(skyTint * 0.6)})`);
      }
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(x, y, 56, 40);
      // subtle interior blind
      if (Math.random() < 0.4) {
        bgCtx.fillStyle = 'rgba(255,255,255,0.14)';
        bgCtx.fillRect(x, y, 56, 10 + Math.random() * 14);
      }
    }
    bgCtx.fillStyle = '#3b4c5e';
    bgCtx.fillRect(0, row * 51, 512, 6);
  }
  const buildingGlassMap = configureTex(bgC, true, aniso, 1, 2);

  // 9. Warm Mediterranean Limestone / Stucco Mid-Rise Facade
  const [bwC, bwCtx] = makeCanvas(512, 512);
  bwCtx.fillStyle = '#e0d3be';
  bwCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    const v = 200 + Math.floor(Math.random() * 34);
    bwCtx.fillStyle = `rgba(${v},${v - 14},${v - 32},0.22)`;
    bwCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  for (let row = 0; row < 5; row++) {
    const y = row * 102 + 18;
    bwCtx.fillStyle = '#c4b49a';
    bwCtx.fillRect(0, row * 102, 512, 7);
    for (let col = 0; col < 4; col++) {
      const x = col * 128 + 24;
      bwCtx.fillStyle = '#3a424d';
      bwCtx.fillRect(x - 3, y - 3, 84, 62);
      const wg = bwCtx.createLinearGradient(x, y, x, y + 56);
      wg.addColorStop(0, '#7896b0');
      wg.addColorStop(1, '#2a3d52');
      bwCtx.fillStyle = wg;
      bwCtx.fillRect(x, y, 78, 56);
      bwCtx.fillStyle = '#e2e8f0';
      bwCtx.fillRect(x + 38, y, 2, 56);
      // Balcony concrete ledge + railing
      bwCtx.fillStyle = '#d3c5ad';
      bwCtx.fillRect(x - 8, y + 52, 94, 8);
      bwCtx.fillStyle = '#475569';
      bwCtx.fillRect(x - 6, y + 40, 90, 2.5);
    }
  }
  const buildingWarmMap = configureTex(bwC, true, aniso, 1, 1);

  // 10. Modern Architectural Concrete & Ribbon Glass Office
  const [bmC, bmCtx] = makeCanvas(512, 512);
  bmCtx.fillStyle = '#c2c8cf';
  bmCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64 + 14;
    bmCtx.fillStyle = '#334155';
    bmCtx.fillRect(0, y, 512, 34);
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + 3;
      const g = bmCtx.createLinearGradient(x, y, x, y + 32);
      g.addColorStop(0, '#85a8c4');
      g.addColorStop(1, '#2e4a63');
      bmCtx.fillStyle = g;
      bmCtx.fillRect(x, y + 2, 58, 30);
    }
  }
  const buildingModernMap = configureTex(bmC, true, aniso, 1, 1);

  // 11. Crisp Garage Fascia Signage
  const [sgC, sgCtx] = makeCanvas(1024, 192);
  sgCtx.fillStyle = '#0d131d';
  sgCtx.fillRect(0, 0, 1024, 192);
  sgCtx.fillStyle = '#f59e0b';
  sgCtx.fillRect(0, 174, 1024, 18);
  sgCtx.fillStyle = '#f8fafc';
  sgCtx.font = 'bold 82px "Chakra Petch", sans-serif';
  sgCtx.textAlign = 'center';
  sgCtx.textBaseline = 'middle';
  sgCtx.fillText('APEX GARAGE', 512, 88);
  const garageSignMap = configureTex(sgC, true, aniso);
  garageSignMap.wrapS = THREE.ClampToEdgeWrapping;
  garageSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Dramatic Golden-Hour Sunset Coastal Sky Dome (also drives PMREM car reflections!)
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const sg = skyCtx.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0.0, '#0f2448');   // deep cobalt zenith
  sg.addColorStop(0.22, '#224c8a');  // rich azure upper sky
  sg.addColorStop(0.38, '#5a82b5');  // cool slate blue
  sg.addColorStop(0.455, '#d4947a'); // warm coral dusk
  sg.addColorStop(0.495, '#ffb978'); // blazing golden-amber horizon
  sg.addColorStop(0.515, '#ffd7a0'); // molten sunset core
  sg.addColorStop(0.545, '#9d7463'); // hazy distant coastal ridge tone
  sg.addColorStop(0.68, '#2c303a');  // dark asphalt bounce underside
  sg.addColorStop(1.0, '#181a20');
  skyCtx.fillStyle = sg;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Blazing golden-hour sun orb + wide atmospheric scattering flare
  const sunX = 720;
  const sunY = 236;
  const sunGrad = skyCtx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
  sunGrad.addColorStop(0.0, 'rgba(255, 253, 240, 1)');
  sunGrad.addColorStop(0.06, 'rgba(255, 232, 165, 0.98)');
  sunGrad.addColorStop(0.18, 'rgba(255, 168, 86, 0.56)');
  sunGrad.addColorStop(0.42, 'rgba(244, 114, 72, 0.18)');
  sunGrad.addColorStop(1.0, 'rgba(244, 114, 72, 0)');
  skyCtx.fillStyle = sunGrad;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Dramatic backlit sunset cirrus cloud streaks
  for (let i = 0; i < 58; i++) {
    const cx = Math.random() * 1024;
    const cy = 110 + Math.random() * 128;
    const cw = 65 + Math.random() * 165;
    const ch = 6 + Math.random() * 18;
    const nearSun = Math.abs(cx - sunX) < 220;
    const cg = skyCtx.createRadialGradient(cx, cy, 3, cx, cy, cw);
    cg.addColorStop(0, nearSun ? 'rgba(255, 218, 155, 0.65)' : 'rgba(240, 184, 158, 0.32)');
    cg.addColorStop(0.55, nearSun ? 'rgba(245, 130, 88, 0.25)' : 'rgba(130, 125, 160, 0.14)');
    cg.addColorStop(1, 'rgba(255, 160, 110, 0)');
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(1, ch / cw);
    skyCtx.beginPath();
    skyCtx.arc(0, 0, cw, 0, Math.PI * 2);
    skyCtx.fillStyle = cg;
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyDomeMap = configureTex(skyC, true, 2);
  skyDomeMap.mapping = THREE.EquirectangularReflectionMapping;
  skyDomeMap.wrapS = THREE.RepeatWrapping;
  skyDomeMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Soft radial contact shadow under vehicles
  const [csC, csCtx] = makeCanvas(256, 256);
  const csg = csCtx.createRadialGradient(128, 128, 18, 128, 128, 122);
  csg.addColorStop(0.0, 'rgba(0, 0, 0, 0.82)');
  csg.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  csg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  csCtx.fillStyle = csg;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = configureTex(csC, true, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Tire smoke puff
  const [smC, smCtx] = makeCanvas(128, 128);
  const smg = smCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  smg.addColorStop(0.0, 'rgba(235, 238, 242, 0.78)');
  smg.addColorStop(0.5, 'rgba(218, 222, 228, 0.32)');
  smg.addColorStop(1.0, 'rgba(200, 205, 212, 0)');
  smCtx.fillStyle = smg;
  smCtx.fillRect(0, 0, 128, 128);
  const smokePuffMap = configureTex(smC, true, 1);
  smokePuffMap.wrapS = THREE.ClampToEdgeWrapping;
  smokePuffMap.wrapT = THREE.ClampToEdgeWrapping;

  // 15. Farazo 910 digital cockpit cluster
  const [jgC, jgCtx] = makeCanvas(512, 160);
  jgCtx.fillStyle = '#070a10';
  jgCtx.fillRect(0, 0, 512, 160);
  jgCtx.strokeStyle = '#f59e0b';
  jgCtx.lineWidth = 4;
  jgCtx.strokeRect(6, 6, 500, 148);
  jgCtx.fillStyle = '#f8fafc';
  jgCtx.font = 'bold 48px monospace';
  jgCtx.textAlign = 'center';
  jgCtx.fillText('FARAZO 910', 256, 86);
  jgCtx.fillStyle = '#f59e0b';
  jgCtx.font = 'bold 22px monospace';
  jgCtx.fillText('1600 HP  ·  7-SPEED DCT', 256, 126);
  const jeskoGaugeMap = configureTex(jgC, true, aniso);
  jeskoGaugeMap.wrapS = THREE.ClampToEdgeWrapping;
  jeskoGaugeMap.wrapT = THREE.ClampToEdgeWrapping;

  // 16. TrizenR cockpit gauge cluster
  const [rgC, rgCtx] = makeCanvas(512, 160);
  rgCtx.fillStyle = '#0b0e14';
  rgCtx.fillRect(0, 0, 512, 160);
  rgCtx.strokeStyle = '#ef4444';
  rgCtx.lineWidth = 6;
  rgCtx.beginPath();
  rgCtx.arc(256, 88, 62, Math.PI * 0.85, Math.PI * 2.15);
  rgCtx.stroke();
  rgCtx.fillStyle = '#ffffff';
  rgCtx.font = 'bold 34px monospace';
  rgCtx.textAlign = 'center';
  rgCtx.fillText('9000', 256, 98);
  rgCtx.fillStyle = '#ef4444';
  rgCtx.font = 'bold 18px monospace';
  rgCtx.fillText('TRIZEN-R  ·  ROTARY', 256, 134);
  const rx8GaugeMap = configureTex(rgC, true, aniso);
  rx8GaugeMap.wrapS = THREE.ClampToEdgeWrapping;
  rx8GaugeMap.wrapT = THREE.ClampToEdgeWrapping;

  const all = [
    asphaltMap,
    asphaltRoughness,
    parkingAsphaltMap,
    garageFloorMap,
    sidewalkMap,
    grassMap,
    carbonMap,
    buildingGlassMap,
    buildingWarmMap,
    buildingModernMap,
    garageSignMap,
    skyDomeMap,
    contactShadowMap,
    smokePuffMap,
    jeskoGaugeMap,
    rx8GaugeMap,
  ];

  return {
    asphaltMap,
    asphaltRoughness,
    parkingAsphaltMap,
    garageFloorMap,
    sidewalkMap,
    grassMap,
    carbonMap,
    buildingGlassMap,
    buildingWarmMap,
    buildingModernMap,
    garageSignMap,
    skyDomeMap,
    contactShadowMap,
    smokePuffMap,
    jeskoGaugeMap,
    rx8GaugeMap,
    createTiledAsphalt,
    dispose: () => {
      all.forEach((t) => t.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
