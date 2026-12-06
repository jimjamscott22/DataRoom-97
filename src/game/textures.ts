import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  ceilingColor: THREE.CanvasTexture;
  rackFrontColor: THREE.CanvasTexture;
  rackSideColor: THREE.CanvasTexture;
  crtScreenColor: THREE.CanvasTexture;
  exitSignColor: THREE.CanvasTexture;
  hazardStripeColor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  // 1. Raised Data-Center Floor Tile (perforated cold-aisle grid + scuffed laminate)
  const [floorC, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#25292f';
  fctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const tilePx = 512 / tiles;
  for (let tx = 0; tx < tiles; tx++) {
    for (let ty = 0; ty < tiles; ty++) {
      const x = tx * tilePx;
      const y = ty * tilePx;
      const shade = 34 + ((tx * 7 + ty * 13) % 9);
      fctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 6})`;
      fctx.fillRect(x + 2, y + 2, tilePx - 4, tilePx - 4);

      // Subtle bevel edge
      fctx.strokeStyle = 'rgba(255,255,255,0.06)';
      fctx.lineWidth = 1;
      fctx.strokeRect(x + 3, y + 3, tilePx - 6, tilePx - 6);

      // Perforated ventilation holes on alternating tiles
      if ((tx + ty) % 2 === 0) {
        fctx.fillStyle = '#0e1115';
        for (let hx = 14; hx < tilePx - 12; hx += 12) {
          for (let hy = 14; hy < tilePx - 12; hy += 12) {
            fctx.fillRect(x + hx, y + hy, 5, 5);
          }
        }
      } else {
        // Subtle floor speckles & wear
        for (let s = 0; s < 35; s++) {
          const sx = x + 6 + ((s * 37 + tx * 19) % (tilePx - 12));
          const sy = y + 6 + ((s * 53 + ty * 29) % (tilePx - 12));
          fctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
          fctx.fillRect(sx, sy, 3, 2);
        }
      }

      // Tile seam
      fctx.strokeStyle = '#111418';
      fctx.lineWidth = 3;
      fctx.strokeRect(x, y, tilePx, tilePx);
    }
  }
  const floorColor = finalizeTexture(floorC, maxAniso, true, 1, 1);

  // Floor roughness map
  const [floorRC, frctx] = makeCanvas(256, 256);
  frctx.fillStyle = '#9e9e9e';
  frctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131) % 256;
    const v = 120 + (i % 80);
    frctx.fillStyle = `rgb(${v},${v},${v})`;
    frctx.fillRect(x, y, 8, 8);
  }
  const floorRoughness = finalizeTexture(floorRC, maxAniso, false, 1, 1);

  // 2. Corridor Wall (aged beige-gray institutional drywall / painted cinderblock with damp streaks & conduit)
  const [wallC, wctx] = makeCanvas(512, 512);
  const wGrad = wctx.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0, '#3a3e3c');
  wGrad.addColorStop(0.14, '#4c514d');
  wGrad.addColorStop(0.75, '#464a45');
  wGrad.addColorStop(0.88, '#373a36');
  wGrad.addColorStop(1, '#232624');
  wctx.fillStyle = wGrad;
  wctx.fillRect(0, 0, 512, 512);

  // Subtle vertical panel seams
  wctx.strokeStyle = 'rgba(15, 18, 17, 0.45)';
  wctx.lineWidth = 2;
  for (let px = 128; px < 512; px += 128) {
    wctx.beginPath();
    wctx.moveTo(px, 0);
    wctx.lineTo(px, 512);
    wctx.stroke();
  }

  // Horizontal mid-wall cable chase / dado rail
  wctx.fillStyle = '#2d3235';
  wctx.fillRect(0, 318, 512, 22);
  wctx.fillStyle = 'rgba(255,255,255,0.06)';
  wctx.fillRect(0, 318, 512, 2);
  wctx.fillStyle = 'rgba(0,0,0,0.4)';
  wctx.fillRect(0, 338, 512, 4);

  // Baseboard trim
  wctx.fillStyle = '#1b1e21';
  wctx.fillRect(0, 474, 512, 38);

  // Grime, water streaks, and subtle plaster grain
  for (let i = 0; i < 650; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    const w = 2 + (i % 7);
    const h = 2 + ((i * 3) % 14);
    wctx.fillStyle = i % 3 === 0 ? 'rgba(20,24,20,0.12)' : 'rgba(210,215,195,0.03)';
    wctx.fillRect(x, y, w, h);
  }
  // Faint water stains near ceiling
  for (let s = 0; s < 14; s++) {
    const sx = (s * 43 + 17) % 500;
    const sh = 40 + (s * 29) % 110;
    const sg = wctx.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, 'rgba(26, 29, 20, 0.35)');
    sg.addColorStop(1, 'rgba(26, 29, 20, 0)');
    wctx.fillStyle = sg;
    wctx.fillRect(sx, 0, 12 + (s % 16), sh);
  }
  const wallColor = finalizeTexture(wallC, maxAniso, true, 1, 1);

  const [wallRC, wrctx] = makeCanvas(256, 256);
  wrctx.fillStyle = '#d4d4d4';
  wrctx.fillRect(0, 0, 256, 256);
  wrctx.fillStyle = '#707070';
  wrctx.fillRect(0, 159, 256, 11); // shinier metal dado rail
  wrctx.fillRect(0, 237, 256, 19); // vinyl baseboard
  const wallRoughness = finalizeTexture(wallRC, maxAniso, false, 1, 1);

  // 3. Acoustic Drop Ceiling Grid (classic stained Backrooms / 1990s office tiles)
  const [ceilC, cctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#3c3e38';
  cctx.fillRect(0, 0, 512, 512);
  const cTiles = 4;
  const cPx = 512 / cTiles;
  for (let tx = 0; tx < cTiles; tx++) {
    for (let ty = 0; ty < cTiles; ty++) {
      const x = tx * cPx;
      const y = ty * cPx;
      const tone = 64 + ((tx * 11 + ty * 17) % 12);
      cctx.fillStyle = `rgb(${tone + 2}, ${tone + 1}, ${tone - 5})`;
      cctx.fillRect(x + 4, y + 4, cPx - 8, cPx - 8);

      // Acoustic pinholes
      for (let d = 0; d < 65; d++) {
        const dx = x + 8 + ((d * 41 + tx * 13) % (cPx - 16));
        const dy = y + 8 + ((d * 67 + ty * 23) % (cPx - 16));
        cctx.fillStyle = 'rgba(18, 20, 16, 0.32)';
        cctx.fillRect(dx, dy, 2, 2);
      }

      // Occasional damp water ring stain
      if ((tx === 1 && ty === 2) || (tx === 3 && ty === 0)) {
        const rad = cctx.createRadialGradient(x + cPx * 0.5, y + cPx * 0.5, 4, x + cPx * 0.5, y + cPx * 0.5, 48);
        rad.addColorStop(0, 'rgba(54, 48, 30, 0.42)');
        rad.addColorStop(1, 'rgba(54, 48, 30, 0)');
        cctx.fillStyle = rad;
        cctx.fillRect(x + 4, y + 4, cPx - 8, cPx - 8);
      }

      // Aluminum T-bar grid
      cctx.strokeStyle = '#252826';
      cctx.lineWidth = 6;
      cctx.strokeRect(x, y, cPx, cPx);
    }
  }
  const ceilingColor = finalizeTexture(ceilC, maxAniso, true, 1, 1);

  // 4. Server Rack Front Panel (42U blades, vents, drive caddies)
  const [rackC, rctx] = makeCanvas(256, 512);
  rctx.fillStyle = '#101419';
  rctx.fillRect(0, 0, 256, 512);

  // Side vertical mounting rails
  rctx.fillStyle = '#232a32';
  rctx.fillRect(6, 6, 16, 500);
  rctx.fillRect(234, 6, 16, 500);

  // Rack screw holes
  rctx.fillStyle = '#090b0d';
  for (let y = 14; y < 500; y += 14) {
    rctx.fillRect(12, y, 4, 4);
    rctx.fillRect(240, y, 4, 4);
  }

  // Stacked 1U / 2U / 4U server blade units
  let curY = 12;
  let unitIdx = 0;
  while (curY < 492) {
    const h = unitIdx % 5 === 0 ? 44 : unitIdx % 3 === 0 ? 28 : 18;
    if (curY + h > 498) break;
    const metal = 24 + ((unitIdx * 9) % 18);
    rctx.fillStyle = `rgb(${metal}, ${metal + 4}, ${metal + 8})`;
    rctx.fillRect(24, curY + 1, 208, h - 2);

    // Bezel highlight
    rctx.fillStyle = 'rgba(255,255,255,0.06)';
    rctx.fillRect(24, curY + 1, 208, 1);

    // Drive bays / cooling mesh slots
    rctx.fillStyle = '#07090c';
    if (h >= 28) {
      for (let bx = 32; bx < 185; bx += 28) {
        rctx.fillRect(bx, curY + 5, 22, h - 10);
        rctx.fillStyle = '#2a333d';
        rctx.fillRect(bx + 2, curY + 7, 18, 2);
        rctx.fillStyle = '#07090c';
      }
    } else {
      for (let vx = 30; vx < 190; vx += 8) {
        rctx.fillRect(vx, curY + 4, 4, h - 8);
      }
    }

    // Pull handles
    rctx.fillStyle = '#3a4450';
    rctx.fillRect(26, curY + 3, 3, h - 6);
    rctx.fillRect(227, curY + 3, 3, h - 6);

    curY += h + 2;
    unitIdx++;
  }
  const rackFrontColor = finalizeTexture(rackC, maxAniso, true, 1, 1);

  // 5. Server Rack Side Panel (powder-coated dark steel with top/bottom vents)
  const [rackSC, rsctx] = makeCanvas(256, 512);
  rsctx.fillStyle = '#171c22';
  rsctx.fillRect(0, 0, 256, 512);
  rsctx.strokeStyle = '#28313b';
  rsctx.lineWidth = 4;
  rsctx.strokeRect(10, 10, 236, 492);
  rsctx.fillStyle = '#0b0e12';
  for (let y = 36; y < 110; y += 8) {
    rsctx.fillRect(32, y, 192, 3);
  }
  for (let y = 400; y < 474; y += 8) {
    rsctx.fillRect(32, y, 192, 3);
  }
  const rackSideColor = finalizeTexture(rackSC, maxAniso, true, 1, 1);

  // 6. 1997 Green Phosphor CRT Screen
  const [crtC, crtctx] = makeCanvas(256, 192);
  crtctx.fillStyle = '#04140a';
  crtctx.fillRect(0, 0, 256, 192);
  crtctx.font = '12px monospace';
  crtctx.fillStyle = '#28d868';
  const lines = [
    'SYS-NODE 97 // MEM OK',
    'MOUNT /VOL/ARCHIVE_09',
    'WARN: FAN_TRAY_04 STALL',
    'TEMP: 41.8C  HUM: 68%',
    'LINK: LOST [RETRYING...]',
    'SECTOR MAP: UNBOUNDED',
    '> _',
  ];
  lines.forEach((line, idx) => {
    crtctx.fillText(line, 14, 26 + idx * 22);
  });
  // CRT scanlines on screen
  crtctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  for (let y = 0; y < 192; y += 3) {
    crtctx.fillRect(0, y, 256, 1);
  }
  const crtScreenColor = finalizeTexture(crtC, maxAniso, true, 1, 1);

  // 7. Glowing Red EXIT Sign
  const [exitC, ectx] = makeCanvas(256, 96);
  ectx.fillStyle = '#1e0808';
  ectx.fillRect(0, 0, 256, 96);
  ectx.strokeStyle = '#551a1a';
  ectx.lineWidth = 6;
  ectx.strokeRect(4, 4, 248, 88);
  ectx.font = 'bold 54px sans-serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillStyle = '#ff3b3b';
  ectx.fillText('EXIT', 128, 50);
  const exitSignColor = finalizeTexture(exitC, maxAniso, true, 1, 1);

  // 8. Hazard Tape Stripe
  const [hazC, hctx] = makeCanvas(256, 64);
  hctx.fillStyle = '#c4961a';
  hctx.fillRect(0, 0, 256, 64);
  hctx.fillStyle = '#151719';
  for (let x = -64; x < 320; x += 48) {
    hctx.beginPath();
    hctx.moveTo(x, 64);
    hctx.lineTo(x + 24, 64);
    hctx.lineTo(x + 56, 0);
    hctx.lineTo(x + 32, 0);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripeColor = finalizeTexture(hazC, maxAniso, true, 2, 1);

  return {
    floorColor,
    floorRoughness,
    wallColor,
    wallRoughness,
    ceilingColor,
    rackFrontColor,
    rackSideColor,
    crtScreenColor,
    exitSignColor,
    hazardStripeColor,
    dispose: () => {
      floorColor.dispose();
      floorRoughness.dispose();
      wallColor.dispose();
      wallRoughness.dispose();
      ceilingColor.dispose();
      rackFrontColor.dispose();
      rackSideColor.dispose();
      crtScreenColor.dispose();
      exitSignColor.dispose();
      hazardStripeColor.dispose();
    },
  };
}
