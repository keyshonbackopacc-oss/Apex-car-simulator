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
  farozaGaugeMap: THREE.CanvasTexture;
  trizenlGaugeMap: THREE.CanvasTexture;
  jeskoPlateMap: THREE.CanvasTexture;
  rx8PlateMap: THREE.CanvasTexture;
  farozaPlateMap: THREE.CanvasTexture;
  trizenlPlateMap: THREE.CanvasTexture;
  mistCardMap: THREE.CanvasTexture;
  honeycombMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  taillightHaloMap: THREE.CanvasTexture;
  headlightProjMap: THREE.CanvasTexture;
  brushedMetalMap: THREE.CanvasTexture;
  supermarketSignMap: THREE.CanvasTexture;
  dealershipSignMap: THREE.CanvasTexture;
  cafeSignMap: THREE.CanvasTexture;
  createTiledAsphalt: (worldW: number, worldL: number) => THREE.CanvasTexture;
  createTiledRoughness: (worldW: number, worldL: number) => THREE.CanvasTexture;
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

  // 1. Rain-soaked dark charcoal asphalt with subtle wheel ruts & aggregate grit
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#1b1e23';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 46000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 44);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, Math.random() < 0.8 ? 2 : 3, Math.random() < 0.8 ? 2 : 3);
  }
  // Longitudinal soaked tire tracks for authentic wet highway realism
  for (const tx of [125, 385]) {
    const tg = asphCtx.createLinearGradient(tx - 58, 0, tx + 58, 0);
    tg.addColorStop(0, 'rgba(8, 10, 14, 0)');
    tg.addColorStop(0.5, 'rgba(8, 10, 14, 0.36)');
    tg.addColorStop(1, 'rgba(8, 10, 14, 0)');
    asphCtx.fillStyle = tg;
    asphCtx.fillRect(tx - 58, 0, 116, 512);
  }
  // Darker soaked rain patches & mineral speckles
  for (let i = 0; i < 95; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rr = 18 + Math.random() * 62;
    const g = asphCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, 'rgba(6, 9, 13, 0.42)');
    g.addColorStop(1, 'rgba(6, 9, 13, 0)');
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

  // 2. High-contrast wet asphalt + LARGE standing-water MIRROR PUDDLE roughness map
  //    Bright values = damp gritty tarmac (~0.76 roughness)
  //    Near-black puddles = razor-sharp liquid rainwater mirror (~0.02 roughness reflecting overcast sky!)
  const [asphRC, asphRCtx] = makeCanvas(512, 512);
  asphRCtx.fillStyle = '#c8c8c8';
  asphRCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 160 + Math.floor(Math.random() * 68);
    asphRCtx.fillStyle = `rgb(${v},${v},${v})`;
    asphRCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Sculpt wide organic rainwater mirrors across lanes & road edges
  for (let i = 0; i < 22; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 44 + Math.random() * 98;
    const ry = 26 + Math.random() * 58;
    const ang = (Math.random() - 0.5) * 0.7;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (px + ox < -rx * 1.4 || px + ox > 512 + rx * 1.4 || py + oy < -ry * 1.4 || py + oy > 512 + ry * 1.4) continue;
        asphRCtx.save();
        asphRCtx.translate(px + ox, py + oy);
        asphRCtx.rotate(ang);
        asphRCtx.scale(1, ry / rx);
        const pg = asphRCtx.createRadialGradient(0, 0, rx * 0.14, 0, 0, rx);
        pg.addColorStop(0.0, 'rgba(3, 3, 3, 0.99)');
        pg.addColorStop(0.62, 'rgba(8, 8, 8, 0.95)');
        pg.addColorStop(0.84, 'rgba(62, 62, 62, 0.48)');
        pg.addColorStop(1.0, 'rgba(200, 200, 200, 0)');
        asphRCtx.fillStyle = pg;
        asphRCtx.beginPath();
        asphRCtx.arc(0, 0, rx, 0, Math.PI * 2);
        asphRCtx.fill();
        asphRCtx.restore();
      }
    }
  }
  const asphaltRoughness = configureTex(asphRC, false, aniso, 1, 1);

  const createTiledRoughness = (worldW: number, worldL: number): THREE.CanvasTexture => {
    const t = asphaltRoughness.clone();
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = aniso;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, worldW / 24), Math.max(1, worldL / 24));
    t.needsUpdate = true;
    extraTex.push(t);
    return t;
  };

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

  // 6. Moody damp Pacific-Northwest dry straw grass, olive moss & wet grey gravel pebbles
  const [grC, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#5e5f4b';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 36000; i++) {
    const pick = Math.random();
    let r: number;
    let g: number;
    let b: number;
    if (pick < 0.34) {
      // Muted straw / dry sage grass
      r = 128 + Math.floor(Math.random() * 40);
      g = 122 + Math.floor(Math.random() * 34);
      b = 88 + Math.floor(Math.random() * 24);
    } else if (pick < 0.68) {
      // Damp olive moss
      r = 68 + Math.floor(Math.random() * 34);
      g = 76 + Math.floor(Math.random() * 34);
      b = 54 + Math.floor(Math.random() * 24);
    } else {
      // Wet slate gravel soil
      const v = 58 + Math.floor(Math.random() * 46);
      r = v;
      g = v + 2;
      b = v + 3;
    }
    grCtx.fillStyle = `rgb(${r},${g},${b})`;
    grCtx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 2, 3 + Math.random() * 2);
  }
  for (let i = 0; i < 65; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rr = 14 + Math.random() * 52;
    const gg = grCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    const warm = i % 2 === 0;
    gg.addColorStop(0, warm ? 'rgba(136, 126, 92, 0.28)' : 'rgba(46, 52, 50, 0.38)');
    gg.addColorStop(1, 'rgba(70, 72, 66, 0)');
    grCtx.fillStyle = gg;
    grCtx.beginPath();
    grCtx.arc(rx, ry, rr, 0, Math.PI * 2);
    grCtx.fill();
  }
  const grassMap = configureTex(grC, true, aniso, 56, 56);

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

  // 8. Realistic Glass Curtain Tower Facade (vivid sky reflections + crisp aluminum mullions)
  const [bgC, bgCtx] = makeCanvas(512, 512);
  bgCtx.fillStyle = '#1b2b3d';
  bgCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 10; row++) {
    const y = row * 51 + 5;
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + 4;
      const lit = Math.random() < 0.14;
      const skyTint = 148 + Math.floor(Math.random() * 52);
      const grad = bgCtx.createLinearGradient(x, y, x, y + 42);
      if (lit) {
        grad.addColorStop(0, '#d8ecff');
        grad.addColorStop(0.55, '#b6d5f2');
        grad.addColorStop(1, '#f4dca6');
      } else {
        grad.addColorStop(0, `rgb(${Math.floor(skyTint * 0.56)}, ${Math.floor(skyTint * 0.84)}, ${Math.min(255, skyTint + 48)})`);
        grad.addColorStop(0.55, `rgb(${Math.floor(skyTint * 0.34)}, ${Math.floor(skyTint * 0.56)}, ${Math.min(255, skyTint + 18)})`);
        grad.addColorStop(1, `rgb(${Math.floor(skyTint * 0.19)}, ${Math.floor(skyTint * 0.34)}, ${Math.floor(skyTint * 0.56)})`);
      }
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(x, y, 56, 41);
      // subtle sunlit diagonal reflection streak
      if (Math.random() < 0.36) {
        bgCtx.fillStyle = 'rgba(255,255,255,0.18)';
        bgCtx.fillRect(x, y, 56, 9 + Math.random() * 12);
      }
      // interior curtain hint
      if (Math.random() < 0.25) {
        bgCtx.fillStyle = 'rgba(15,23,42,0.28)';
        bgCtx.fillRect(x, y + 28, 56, 13);
      }
    }
    bgCtx.fillStyle = '#475a6e';
    bgCtx.fillRect(0, row * 51, 512, 6);
    bgCtx.fillStyle = 'rgba(226, 232, 240, 0.25)';
    bgCtx.fillRect(0, row * 51, 512, 1.5);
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

  // 12. High-Contrast Automotive-Reflection Sky Dome (razor-sharp overcast softbox + pine horizon + wet road bounce)
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const sg = skyCtx.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0.0, '#144c9e');    // crisp deep azure zenith
  sg.addColorStop(0.22, '#2d75cf');   // clear daylight blue sky
  sg.addColorStop(0.39, '#7ab8f2');   // airy sunlit upper horizon
  sg.addColorStop(0.47, '#d8ecff');   // luminous horizon haze glow
  sg.addColorStop(0.498, '#f6fbff');  // radiant horizon specular wrap for car clearcoat!
  sg.addColorStop(0.525, '#3b4c5e');  // distant urban skyline band for liquid car reflections
  sg.addColorStop(0.57, '#222b36');   // asphalt / shadow ground band
  sg.addColorStop(0.7, '#181d24');    // rich lower reflection
  sg.addColorStop(1.0, '#0e1116');
  skyCtx.fillStyle = sg;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Radiant golden-white sun disc + soft atmospheric halo
  for (const [sx, sy, rw, rh, alpha] of [
    [680, 150, 260, 120, 1.0],
    [680, 150, 72, 72, 1.0],
    [250, 165, 210, 62, 0.45],
  ] as const) {
    skyCtx.save();
    skyCtx.translate(sx, sy);
    skyCtx.scale(1, rh / rw);
    const sunGrad = skyCtx.createRadialGradient(0, 0, rw * 0.05, 0, 0, rw);
    sunGrad.addColorStop(0.0, `rgba(255, 253, 245, ${alpha})`);
    sunGrad.addColorStop(0.28, `rgba(255, 245, 218, ${alpha * 0.72})`);
    sunGrad.addColorStop(0.68, `rgba(190, 224, 255, ${alpha * 0.2})`);
    sunGrad.addColorStop(1.0, 'rgba(190, 224, 255, 0)');
    skyCtx.fillStyle = sunGrad;
    skyCtx.beginPath();
    skyCtx.arc(0, 0, rw, 0, Math.PI * 2);
    skyCtx.fill();
    skyCtx.restore();
  }

  // Subtle distant city skyline silhouette band right on the reflection equator
  // so metallic supercar paint reflects authentic tall skyscrapers & blue sky!
  skyCtx.fillStyle = 'rgba(26, 40, 56, 0.72)';
  for (let x = 0; x < 1024; x += 14) {
    const h = 8 + Math.floor(Math.abs(Math.sin(x * 0.051)) * 28) + ((x * 7) % 18);
    const w = 8 + ((x * 3) % 7);
    skyCtx.fillRect(x, 270 - h, w, h + 4);
  }

  // Soft sunlit cumulus clouds drifting across the blue sky
  for (let i = 0; i < 64; i++) {
    const cx = Math.random() * 1024;
    const cy = 62 + Math.random() * 155;
    const cw = 55 + Math.random() * 165;
    const ch = 12 + Math.random() * 28;
    const bright = Math.random() > 0.22;
    const cg = skyCtx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    cg.addColorStop(0, bright ? 'rgba(255, 255, 255, 0.72)' : 'rgba(148, 178, 212, 0.32)');
    cg.addColorStop(1, 'rgba(218, 236, 255, 0)');
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(1, ch / cw);
    skyCtx.beginPath();
    skyCtx.arc(0, 0, cw, 0, Math.PI * 2);
    skyCtx.fillStyle = cg;
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyDomeMap = configureTex(skyC, true, 4);
  skyDomeMap.mapping = THREE.EquirectangularReflectionMapping;
  skyDomeMap.wrapS = THREE.RepeatWrapping;
  skyDomeMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Heavy Grounded Chassis + Four-Wheel Contact Shadow (prevents floating!)
  const [csC, csCtx] = makeCanvas(256, 256);
  csCtx.clearRect(0, 0, 256, 256);
  // Soft outer ambient shadow aura
  const outer = csCtx.createRadialGradient(128, 128, 30, 128, 128, 124);
  outer.addColorStop(0.0, 'rgba(0, 0, 0, 0.65)');
  outer.addColorStop(0.65, 'rgba(0, 0, 0, 0.32)');
  outer.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  csCtx.fillStyle = outer;
  csCtx.fillRect(0, 0, 256, 256);
  // Crisp dark underbody occlusion rectangle
  csCtx.save();
  csCtx.filter = 'blur(8px)';
  csCtx.fillStyle = 'rgba(0, 0, 0, 0.88)';
  csCtx.beginPath();
  csCtx.roundRect(54, 34, 148, 188, 34);
  csCtx.fill();
  csCtx.restore();
  // Four tight tire-to-asphalt contact pools
  for (const [wx, wy] of [
    [60, 62],
    [196, 62],
    [60, 194],
    [196, 194],
  ] as const) {
    const wg = csCtx.createRadialGradient(wx, wy, 4, wx, wy, 28);
    wg.addColorStop(0.0, 'rgba(0, 0, 0, 0.96)');
    wg.addColorStop(0.6, 'rgba(0, 0, 0, 0.55)');
    wg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    csCtx.fillStyle = wg;
    csCtx.beginPath();
    csCtx.arc(wx, wy, 28, 0, Math.PI * 2);
    csCtx.fill();
  }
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

  // 17. Yellow European-style rear license plates (original Apex Drive fictional tags!)
  const makePlate = (text: string): THREE.CanvasTexture => {
    const [pc, pctx] = makeCanvas(256, 64);
    pctx.fillStyle = '#eab308';
    pctx.fillRect(0, 0, 256, 64);
    pctx.fillStyle = '#1d4ed8';
    pctx.fillRect(0, 0, 30, 64);
    pctx.strokeStyle = '#111827';
    pctx.lineWidth = 5;
    pctx.strokeRect(2.5, 2.5, 251, 59);
    pctx.fillStyle = '#e2e8f0';
    pctx.font = 'bold 11px sans-serif';
    pctx.textAlign = 'center';
    pctx.fillText('APX', 15, 48);
    pctx.fillStyle = '#0f172a';
    pctx.font = 'bold 34px "Chakra Petch", monospace';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText(text, 143, 34);
    const t = configureTex(pc, true, aniso);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const jeskoPlateMap = makePlate('APEX 910');
  const rx8PlateMap = makePlate('TRIZEN R');
  const farozaPlateMap = makePlate('FAR 912');
  const trizenlPlateMap = makePlate('TRZ L99');

  const makeGauge = (title: string, sub: string, accent: string): THREE.CanvasTexture => {
    const [gc, gctx] = makeCanvas(512, 160);
    gctx.fillStyle = '#090d14';
    gctx.fillRect(0, 0, 512, 160);
    gctx.strokeStyle = accent;
    gctx.lineWidth = 4;
    gctx.strokeRect(6, 6, 500, 148);
    gctx.fillStyle = '#f8fafc';
    gctx.font = 'bold 44px monospace';
    gctx.textAlign = 'center';
    gctx.fillText(title, 256, 84);
    gctx.fillStyle = accent;
    gctx.font = 'bold 20px monospace';
    gctx.fillText(sub, 256, 126);
    const t = configureTex(gc, true, aniso);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const farozaGaugeMap = makeGauge('FAROZA 912', '420 HP  ·  TWIN-TURBO I6', '#38bdf8');
  const trizenlGaugeMap = makeGauge('TRIZEN-L', '600 HP  ·  AWD TWIN-TURBO', '#f97316');

  // 18. Soft feathered ground mist cloud card for atmospheric mountain fog
  const [mc, mctx] = makeCanvas(256, 128);
  const mg = mctx.createRadialGradient(128, 64, 12, 128, 64, 122);
  mg.addColorStop(0.0, 'rgba(244, 248, 252, 0.52)');
  mg.addColorStop(0.45, 'rgba(232, 240, 246, 0.24)');
  mg.addColorStop(1.0, 'rgba(220, 230, 238, 0.0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 256, 128);
  const mistCardMap = configureTex(mc, true, 1);
  mistCardMap.wrapS = THREE.ClampToEdgeWrapping;
  mistCardMap.wrapT = THREE.ClampToEdgeWrapping;

  // 19. Crisp Hexagonal Honeycomb Grille Mesh (rear engine vents & front intakes)
  const [hcC, hcCtx] = makeCanvas(256, 128);
  hcCtx.fillStyle = '#050608';
  hcCtx.fillRect(0, 0, 256, 128);
  const hexR = 9;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);
  hcCtx.strokeStyle = '#3b424c';
  hcCtx.lineWidth = 2.4;
  for (let col = -1; col < 256 / dx + 2; col++) {
    for (let row = -1; row < 128 / dy + 2; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      hcCtx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * (hexR - 1);
        const py = cy + Math.sin(a) * (hexR - 1);
        if (i === 0) hcCtx.moveTo(px, py);
        else hcCtx.lineTo(px, py);
      }
      hcCtx.closePath();
      hcCtx.stroke();
    }
  }
  const honeycombMap = configureTex(hcC, true, aniso, 2.2, 1.2);

  // 20. Contoured Tire Tread & Sidewall Texture (subtle performance sipes & deep grooves)
  const [ttC, ttCtx] = makeCanvas(256, 256);
  ttCtx.fillStyle = '#181a1f';
  ttCtx.fillRect(0, 0, 256, 256);
  // Subtle rubber grain
  for (let i = 0; i < 12000; i++) {
    const v = 18 + Math.floor(Math.random() * 20);
    ttCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ttCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Circumferential wet-grip drainage channels
  ttCtx.fillStyle = '#090a0c';
  for (const gx of [86, 114, 142, 170]) {
    ttCtx.fillRect(gx - 3, 0, 6, 256);
  }
  // Angled shoulder sipes
  ttCtx.strokeStyle = '#0b0d10';
  ttCtx.lineWidth = 4;
  for (let y = -16; y < 280; y += 18) {
    ttCtx.beginPath();
    ttCtx.moveTo(52, y);
    ttCtx.lineTo(84, y + 10);
    ttCtx.moveTo(204, y);
    ttCtx.lineTo(172, y + 10);
    ttCtx.moveTo(88, y + 8);
    ttCtx.lineTo(112, y);
    ttCtx.moveTo(168, y + 8);
    ttCtx.lineTo(144, y);
    ttCtx.stroke();
  }
  const tireTreadMap = configureTex(ttC, true, aniso, 4, 1);

  // 21. Cross-Drilled & Slotted Brushed Steel Brake Rotor
  const [brC, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#12151a';
  brCtx.fillRect(0, 0, 256, 256);
  const bg = brCtx.createRadialGradient(128, 128, 38, 128, 128, 124);
  bg.addColorStop(0.0, '#1e242c');
  bg.addColorStop(0.36, '#262d36');
  bg.addColorStop(0.4, '#8d96a1');
  bg.addColorStop(0.68, '#b6bec8');
  bg.addColorStop(0.95, '#7e8690');
  bg.addColorStop(1.0, '#363c44');
  brCtx.fillStyle = bg;
  brCtx.beginPath();
  brCtx.arc(128, 128, 124, 0, Math.PI * 2);
  brCtx.fill();
  // Fine radial brushed wear rings
  brCtx.strokeStyle = 'rgba(55, 62, 72, 0.25)';
  brCtx.lineWidth = 1.5;
  for (let r = 56; r < 118; r += 4) {
    brCtx.beginPath();
    brCtx.arc(128, 128, r, 0, Math.PI * 2);
    brCtx.stroke();
  }
  // Cross-drilled holes + diagonal slots
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let h = 0; h < 3; h++) {
      const hr = 64 + h * 19;
      const ha = a + h * 0.08;
      brCtx.fillStyle = '#111419';
      brCtx.beginPath();
      brCtx.arc(128 + Math.cos(ha) * hr, 128 + Math.sin(ha) * hr, 3.6, 0, Math.PI * 2);
      brCtx.fill();
    }
    brCtx.strokeStyle = '#262c34';
    brCtx.lineWidth = 3;
    const sa = a + Math.PI / 12;
    brCtx.beginPath();
    brCtx.moveTo(128 + Math.cos(sa) * 58, 128 + Math.sin(sa) * 58);
    brCtx.lineTo(128 + Math.cos(sa + 0.16) * 116, 128 + Math.sin(sa + 0.16) * 116);
    brCtx.stroke();
  }
  // Dark anodized aluminum hat & mounting bolts
  brCtx.fillStyle = '#1f252e';
  brCtx.beginPath();
  brCtx.arc(128, 128, 48, 0, Math.PI * 2);
  brCtx.fill();
  brCtx.fillStyle = '#cbd5e1';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    brCtx.beginPath();
    brCtx.arc(128 + Math.cos(a) * 40, 128 + Math.sin(a) * 40, 2.4, 0, Math.PI * 2);
    brCtx.fill();
  }
  const brakeRotorMap = configureTex(brC, true, aniso);
  brakeRotorMap.wrapS = THREE.ClampToEdgeWrapping;
  brakeRotorMap.wrapT = THREE.ClampToEdgeWrapping;

  // 22. Recessed Optical Halo Taillight Lens (dark chrome housing + white inner ring + glowing crimson halo!)
  const [tlC, tlCtx] = makeCanvas(256, 256);
  tlCtx.fillStyle = '#07080b';
  tlCtx.fillRect(0, 0, 256, 256);
  const tg = tlCtx.createRadialGradient(128, 128, 8, 128, 128, 122);
  tg.addColorStop(0.0, '#d8e4f0');
  tg.addColorStop(0.18, '#667585');
  tg.addColorStop(0.32, '#161b22');
  tg.addColorStop(0.58, '#28080b');
  tg.addColorStop(0.76, '#ff2626');
  tg.addColorStop(0.88, '#b91c1c');
  tg.addColorStop(0.95, '#6b7280');
  tg.addColorStop(1.0, '#0a0b0e');
  tlCtx.fillStyle = tg;
  tlCtx.beginPath();
  tlCtx.arc(128, 128, 122, 0, Math.PI * 2);
  tlCtx.fill();
  // Inner crisp white/silver reflector ring matching hypercar inspiration photo
  tlCtx.strokeStyle = 'rgba(232, 240, 250, 0.85)';
  tlCtx.lineWidth = 6;
  tlCtx.beginPath();
  tlCtx.arc(128, 128, 46, 0, Math.PI * 2);
  tlCtx.stroke();
  const taillightHaloMap = configureTex(tlC, true, aniso);
  taillightHaloMap.wrapS = THREE.ClampToEdgeWrapping;
  taillightHaloMap.wrapT = THREE.ClampToEdgeWrapping;

  // 23. Dual Vertical Stacked LED Projector Headlight Lens (matching silver hypercar inspiration photo)
  const [hlC, hlCtx] = makeCanvas(128, 256);
  hlCtx.fillStyle = '#181e28';
  hlCtx.fillRect(0, 0, 128, 256);
  hlCtx.strokeStyle = '#64748b';
  hlCtx.lineWidth = 8;
  hlCtx.strokeRect(4, 4, 120, 248);
  // Two crisp vertical optical projector pods
  for (const py of [76, 178]) {
    const pg = hlCtx.createRadialGradient(64, py, 6, 64, py, 44);
    pg.addColorStop(0.0, '#ffffff');
    pg.addColorStop(0.38, '#e0f2fe');
    pg.addColorStop(0.62, '#60a5fa');
    pg.addColorStop(0.8, '#1e293b');
    pg.addColorStop(1.0, '#0f172a');
    hlCtx.fillStyle = pg;
    hlCtx.beginPath();
    hlCtx.arc(64, py, 44, 0, Math.PI * 2);
    hlCtx.fill();
    hlCtx.strokeStyle = 'rgba(255,255,255,0.85)';
    hlCtx.lineWidth = 4;
    hlCtx.beginPath();
    hlCtx.arc(64, py, 34, 0, Math.PI * 2);
    hlCtx.stroke();
  }
  // Sharp vertical DRL accent bar
  hlCtx.fillStyle = '#f8fafc';
  hlCtx.fillRect(102, 24, 10, 208);
  const headlightProjMap = configureTex(hlC, true, aniso);
  headlightProjMap.wrapS = THREE.ClampToEdgeWrapping;
  headlightProjMap.wrapT = THREE.ClampToEdgeWrapping;

  // 24. Fine Brushed Satin Aluminum / Titanium Texture
  const [bm2C, bm2Ctx] = makeCanvas(256, 256);
  bm2Ctx.fillStyle = '#c5ccd4';
  bm2Ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 180 + Math.floor(Math.random() * 44);
    bm2Ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    bm2Ctx.fillRect(0, y, 256, 1);
  }
  const brushedMetalMap = configureTex(bm2C, true, aniso, 2, 2);

  // 25. Crisp RP Place Fascia Signs (Supermarket, Car Dealership, Café & Fuel)
  const makeRpSign = (title: string, subtitle: string, bgHex: string, accentHex: string): THREE.CanvasTexture => {
    const [sc, sctx] = makeCanvas(1024, 192);
    sctx.fillStyle = bgHex;
    sctx.fillRect(0, 0, 1024, 192);
    sctx.fillStyle = accentHex;
    sctx.fillRect(0, 172, 1024, 20);
    sctx.fillStyle = '#f8fafc';
    sctx.font = 'bold 68px "Chakra Petch", sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(title, 512, 76);
    sctx.fillStyle = accentHex;
    sctx.font = 'bold 28px sans-serif';
    sctx.fillText(subtitle, 512, 134);
    const t = configureTex(sc, true, aniso);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const supermarketSignMap = makeRpSign('APEX FRESH MARKET', 'GROCERIES  ·  SNACKS  ·  DELIVERY JOBS', '#0b1c17', '#10b981');
  const dealershipSignMap = makeRpSign('APEX MOTORS', 'EXOTIC & TUNER SHOWROOM', '#111318', '#f59e0b');
  const cafeSignMap = makeRpSign('SUMMIT CAFÉ & FUEL', 'ESPRESSO  ·  BAKERY  ·  24H FUEL', '#0c1824', '#38bdf8');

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
    farozaGaugeMap,
    trizenlGaugeMap,
    jeskoPlateMap,
    rx8PlateMap,
    farozaPlateMap,
    trizenlPlateMap,
    mistCardMap,
    honeycombMap,
    tireTreadMap,
    brakeRotorMap,
    taillightHaloMap,
    headlightProjMap,
    brushedMetalMap,
    supermarketSignMap,
    dealershipSignMap,
    cafeSignMap,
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
    farozaGaugeMap,
    trizenlGaugeMap,
    jeskoPlateMap,
    rx8PlateMap,
    farozaPlateMap,
    trizenlPlateMap,
    mistCardMap,
    honeycombMap,
    tireTreadMap,
    brakeRotorMap,
    taillightHaloMap,
    headlightProjMap,
    brushedMetalMap,
    supermarketSignMap,
    dealershipSignMap,
    cafeSignMap,
    createTiledAsphalt,
    createTiledRoughness,
    dispose: () => {
      all.forEach((t) => t.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
