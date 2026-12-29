import * as THREE from 'three';

export interface ProceduralTextureSet {
  courtColor: THREE.CanvasTexture;
  courtRoughness: THREE.CanvasTexture;
  carbonColor: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  netAlpha: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Sport-court / FIDA Indoor Turf Floor (16m x 7m proportions => 1024x2048 UV along Z)
  const [courtCanvas, cCtx] = makeCanvas(1024, 2048);
  cCtx.fillStyle = '#151b24';
  cCtx.fillRect(0, 0, 1024, 2048);

  // Subtle alternating turf mowing / anti-slip panel bands
  const bandCount = 16;
  const bandH = 2048 / bandCount;
  for (let i = 0; i < bandCount; i++) {
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.05)';
    cCtx.fillRect(0, i * bandH, 1024, bandH);
  }

  // Fine micro-grain noise for matte sport surface
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 2048;
    const a = 0.015 + Math.random() * 0.03;
    cCtx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    cCtx.fillRect(x, y, 2, 2);
  }

  // Subtle tactical zone tints (Attack end -Z at top of texture, Home end +Z at bottom)
  const topGrad = cCtx.createLinearGradient(0, 0, 0, 520);
  topGrad.addColorStop(0, 'rgba(6, 182, 212, 0.14)');
  topGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
  cCtx.fillStyle = topGrad;
  cCtx.fillRect(0, 0, 1024, 520);

  const botGrad = cCtx.createLinearGradient(0, 2048, 0, 1528);
  botGrad.addColorStop(0, 'rgba(245, 158, 11, 0.13)');
  botGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  cCtx.fillStyle = botGrad;
  cCtx.fillRect(0, 1528, 1024, 520);

  // Regulation perimeter & zone lines
  cCtx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  cCtx.lineWidth = 10;
  cCtx.strokeRect(36, 36, 952, 1976);

  // Center half-court line
  cCtx.beginPath();
  cCtx.moveTo(36, 1024);
  cCtx.lineTo(988, 1024);
  cCtx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  cCtx.lineWidth = 12;
  cCtx.stroke();

  // Center circle
  cCtx.beginPath();
  cCtx.arc(512, 1024, 155, 0, Math.PI * 2);
  cCtx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  cCtx.lineWidth = 10;
  cCtx.stroke();

  // Center dot
  cCtx.beginPath();
  cCtx.arc(512, 1024, 16, 0, Math.PI * 2);
  cCtx.fillStyle = 'rgba(226, 232, 240, 0.8)';
  cCtx.fill();

  // 1.8m Attack Goal plane markers (goalZ = 6.2m from center, 1.8m from back wall)
  const goalYTop = ((8.0 - 6.2) / 16.0) * 2048; // ~230px
  const goalYBot = 2048 - goalYTop; // ~1818px

  // Cyan target crease (top, -Z)
  cCtx.strokeStyle = 'rgba(6, 182, 212, 0.75)';
  cCtx.lineWidth = 9;
  cCtx.strokeRect(200, 36, 624, 410);
  cCtx.beginPath();
  cCtx.arc(512, goalYTop + 216, 185, 0, Math.PI);
  cCtx.stroke();

  // Amber home crease (bottom, +Z)
  cCtx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
  cCtx.lineWidth = 9;
  cCtx.strokeRect(200, 1602, 624, 410);
  cCtx.beginPath();
  cCtx.arc(512, goalYBot - 216, 185, Math.PI, Math.PI * 2);
  cCtx.stroke();

  // Subtle floor directional chevrons guiding FPV eye toward target goal (-Z)
  cCtx.strokeStyle = 'rgba(6, 182, 212, 0.22)';
  cCtx.lineWidth = 8;
  for (let i = 0; i < 3; i++) {
    const cy = 830 - i * 150;
    cCtx.beginPath();
    cCtx.moveTo(452, cy + 38);
    cCtx.lineTo(512, cy - 16);
    cCtx.lineTo(572, cy + 38);
    cCtx.stroke();
  }

  // Distance tick marks every 2 meters along sidelines
  cCtx.fillStyle = 'rgba(148, 163, 184, 0.5)';
  cCtx.font = 'bold 28px monospace';
  cCtx.textAlign = 'left';
  for (let m = -6; m <= 6; m += 2) {
    const py = ((m + 8) / 16) * 2048;
    cCtx.fillRect(36, py - 3, 28, 6);
    cCtx.fillRect(960, py - 3, 28, 6);
    cCtx.fillText(`${Math.abs(m)}m`, 76, py + 10);
  }

  // F9A court wordmark
  cCtx.save();
  cCtx.translate(512, 1260);
  cCtx.font = '700 44px "Chakra Petch", sans-serif';
  cCtx.fillStyle = 'rgba(226, 232, 240, 0.14)';
  cCtx.textAlign = 'center';
  cCtx.fillText('F9A CLASS 40 · 16 × 7 M', 0, 0);
  cCtx.restore();

  const courtColor = new THREE.CanvasTexture(courtCanvas);
  courtColor.colorSpace = THREE.SRGBColorSpace;
  courtColor.anisotropy = maxAnisotropy;

  // 2. Court Roughness Map (slightly shinier lines, matte turf base)
  const [crCanvas, crCtx] = makeCanvas(256, 512);
  crCtx.fillStyle = '#cfcfcf'; // ~0.81 roughness
  crCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 16; i++) {
    crCtx.fillStyle = i % 2 === 0 ? '#c4c4c4' : '#d8d8d8';
    crCtx.fillRect(0, i * 32, 256, 32);
  }
  const courtRoughness = new THREE.CanvasTexture(crCanvas);
  courtRoughness.colorSpace = THREE.NoColorSpace;
  courtRoughness.anisotropy = maxAnisotropy;

  // 3. Carbon fiber twill weave texture (albedo + bump)
  const [cbCanvas, cbCtx] = makeCanvas(256, 256);
  const [cmCanvas, cmCtx] = makeCanvas(256, 256);
  cbCtx.fillStyle = '#14171d';
  cbCtx.fillRect(0, 0, 256, 256);
  cmCtx.fillStyle = '#404040';
  cmCtx.fillRect(0, 0, 256, 256);

  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const diag = ((x + y) / cell) % 2 === 0;
      const g = cbCtx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, '#2a303b');
        g.addColorStop(0.5, '#1a1e26');
        g.addColorStop(1, '#101319');
      } else {
        g.addColorStop(0, '#101319');
        g.addColorStop(0.5, '#232934');
        g.addColorStop(1, '#151920');
      }
      cbCtx.fillStyle = g;
      cbCtx.fillRect(x, y, cell, cell);

      cmCtx.fillStyle = diag ? '#c8c8c8' : '#7a7a7a';
      cmCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const carbonColor = new THREE.CanvasTexture(cbCanvas);
  carbonColor.colorSpace = THREE.SRGBColorSpace;
  carbonColor.wrapS = carbonColor.wrapT = THREE.RepeatWrapping;
  carbonColor.repeat.set(3, 3);
  carbonColor.anisotropy = maxAnisotropy;

  const carbonBump = new THREE.CanvasTexture(cmCanvas);
  carbonBump.colorSpace = THREE.NoColorSpace;
  carbonBump.wrapS = carbonBump.wrapT = THREE.RepeatWrapping;
  carbonBump.repeat.set(3, 3);

  // 4. Braided protective Skyfence netting texture (alpha grid)
  const [netCanvas, nCtx] = makeCanvas(128, 128);
  nCtx.clearRect(0, 0, 128, 128);
  // Crisp thin diagonal diamond net mesh (high visibility without obscuring background)
  nCtx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
  nCtx.lineWidth = 4;
  for (let i = -128; i <= 256; i += 32) {
    nCtx.beginPath();
    nCtx.moveTo(i, 0);
    nCtx.lineTo(i + 128, 128);
    nCtx.stroke();

    nCtx.beginPath();
    nCtx.moveTo(i, 128);
    nCtx.lineTo(i + 128, 0);
    nCtx.stroke();
  }
  // Small knot highlights
  nCtx.fillStyle = 'rgba(241, 245, 249, 0.95)';
  for (let y = 0; y <= 128; y += 32) {
    for (let x = 0; x <= 128; x += 32) {
      nCtx.fillRect(x - 2, y - 2, 4, 4);
    }
  }
  const netAlpha = new THREE.CanvasTexture(netCanvas);
  netAlpha.colorSpace = THREE.SRGBColorSpace;
  netAlpha.wrapS = netAlpha.wrapT = THREE.RepeatWrapping;
  netAlpha.anisotropy = maxAnisotropy;

  // 5. Soft radial contact shadow beneath drone balls
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  shGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.28)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    courtColor,
    courtRoughness,
    carbonColor,
    carbonBump,
    netAlpha,
    contactShadow,
    dispose: () => {
      courtColor.dispose();
      courtRoughness.dispose();
      carbonColor.dispose();
      carbonBump.dispose();
      netAlpha.dispose();
      contactShadow.dispose();
    },
  };
}
