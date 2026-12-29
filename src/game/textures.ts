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
  jeskoPlateMap: THREE.CanvasTexture;
  rx8PlateMap: THREE.CanvasTexture;
  mistCardMap: THREE.CanvasTexture;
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

  // 12. High-Contrast Misty Overcast Mountain Sky Dome (drives razor-sharp tree & sky reflections on paint & puddles!)
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const sg = skyCtx.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0.0, '#8d9aa6');    // cool silver zenith
  sg.addColorStop(0.2, '#bcc7d1');    // pale overcast mid-sky
  sg.addColorStop(0.36, '#e2e9ef');   // bright cloudy diffuse glow
  sg.addColorStop(0.455, '#f6f9fb');  // crisp blown-out white mist band (creates liquid-gloss car highlights!)
  sg.addColorStop(0.505, '#fcfdfe');  // radiant fog core at horizon
  sg.addColorStop(0.53, '#727e82');   // crisp dark pine/cliff reflection line
  sg.addColorStop(0.585, '#2b3135');  // rich dark wet asphalt/foliage contrast for car flanks
  sg.addColorStop(0.72, '#1c2023');   // deep ground shadow underside
  sg.addColorStop(1.0, '#101214');
  skyCtx.fillStyle = sg;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Bright diffused misty sun break punching high specular reflections onto curved clearcoat
  const sunX = 680;
  const sunY = 198;
  const sunGrad = skyCtx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 290);
  sunGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  sunGrad.addColorStop(0.26, 'rgba(248, 251, 254, 0.72)');
  sunGrad.addColorStop(0.6, 'rgba(218, 228, 236, 0.25)');
  sunGrad.addColorStop(1.0, 'rgba(218, 228, 236, 0)');
  skyCtx.fillStyle = sunGrad;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Crisp subtle pine-tree silhouette band right on the horizon reflection line
  // so curved crimson clearcoat & standing water puddles catch realistic dark tree reflections!
  skyCtx.fillStyle = 'rgba(38, 46, 44, 0.58)';
  for (let x = 0; x < 1024; x += 9) {
    const h = 8 + Math.abs(Math.sin(x * 0.043)) * 18 + (x % 3 === 0 ? 12 : 0) + Math.random() * 14;
    skyCtx.beginPath();
    skyCtx.moveTo(x - 6, 266);
    skyCtx.lineTo(x, 266 - h);
    skyCtx.lineTo(x + 6, 266);
    skyCtx.closePath();
    skyCtx.fill();
  }

  // Layered misty overcast stratus cloud wisps
  for (let i = 0; i < 68; i++) {
    const cx = Math.random() * 1024;
    const cy = 60 + Math.random() * 170;
    const cw = 90 + Math.random() * 215;
    const ch = 12 + Math.random() * 34;
    const bright = Math.random() > 0.36;
    const cg = skyCtx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    cg.addColorStop(0, bright ? 'rgba(255, 255, 255, 0.58)' : 'rgba(104, 118, 130, 0.28)');
    cg.addColorStop(1, 'rgba(210, 220, 228, 0)');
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
    jeskoPlateMap,
    rx8PlateMap,
    mistCardMap,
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
    jeskoPlateMap,
    rx8PlateMap,
    mistCardMap,
    createTiledAsphalt,
    createTiledRoughness,
    dispose: () => {
      all.forEach((t) => t.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
