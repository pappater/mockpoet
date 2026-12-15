import { useEffect, useMemo, useRef } from 'react';
import { allocateUniqueBitmapSeed } from '../services/bitmapCatalogService';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const LOGICAL_W = 92;
const LOGICAL_H = 76;
const DEFAULT_BUF_W = 112;
const DEFAULT_BUF_H = 84;

const VARIANT_TO_SCENE = {
  specimen: 'bayer_book',
  broadsheet: 'bayer_broadcast',
  grid: 'bayer_monolith',
  waves: 'bayer_aperture',
  pond: 'bayer_pond',
};

function posMod(value, mod) {
  return ((value % mod) + mod) % mod;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function safeArc(ctx, x, y, radius, startAngle, endAngle, counterclockwise = false) {
  const r = Number.isFinite(radius) ? Math.max(0.1, radius) : 0.1;
  ctx.arc(x, y, r, startAngle, endAngle, counterclockwise);
}

function createRng(seed) {
  let t = (Math.abs(Math.floor(Number(seed) || 0)) + 1) >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function createPondSimulation(seedNum, logicalW = LOGICAL_W, logicalH = LOGICAL_H) {
  const rand = createRng(seedNum * 7919 + 31);
  const widthFactor = Math.max(1, logicalW / LOGICAL_W);
  const turtleCount = Math.min(8, Math.round((2.6 + rand() * 1.8) * Math.sqrt(widthFactor)));
  const turtles = [];

  for (let i = 0; i < turtleCount; i += 1) {
    // Spread turtles organically across zones of the pond
    const zoneW = (logicalW - 24) / Math.max(1, turtleCount);
    const cx = 12 + zoneW * (i + 0.2 + rand() * 0.6);
    const cy = 15 + rand() * (logicalH - 30);
    const radiusX = Math.min(zoneW * 0.65, 8 + rand() * 16);
    const radiusY = 6 + rand() * 12;
    const angle = rand() * Math.PI * 2;
    turtles.push({
      id: i,
      cx,
      cy,
      radiusX,
      radiusY,
      orbitPhase: angle,
      orbitSpeed: (0.08 + rand() * 0.08) * (rand() > 0.5 ? 1 : -1),
      freqRatio: 1 + Math.floor(rand() * 2) * 0.5,
      x: clamp(cx + Math.cos(angle) * radiusX, 10, logicalW - 10),
      y: clamp(cy + Math.sin(angle) * radiusY, 10, logicalH - 10),
      heading: angle + Math.PI * 0.5,
      scale: 0.88 + rand() * 0.36,
      strokePhase: rand() * Math.PI * 2,
      scuteStyle: Math.floor(rand() * 3),
      headPeek: 0.75 + rand() * 0.35,
    });
  }

  const fishCount = Math.min(96, Math.round((28 + rand() * 16) * (0.65 + widthFactor * 0.42)));
  const fishes = [];
  for (let i = 0; i < fishCount; i += 1) {
    const x = 8 + rand() * Math.max(10, logicalW - 16);
    const y = 8 + rand() * Math.max(10, logicalH - 16);
    const angle = rand() * Math.PI * 2;
    const isCarp = i < 4 && (i < 2 || rand() > 0.45);
    const speed = isCarp ? 4.0 + rand() * 2.4 : 6.2 + rand() * 6.5;
    fishes.push({
      id: i,
      x,
      y,
      angle,
      baseSpeed: speed,
      speed,
      length: isCarp ? 4.3 + rand() * 1.2 : 2.3 + rand() * 1.6,
      thickness: isCarp ? 1.2 : 0.62 + rand() * 0.36,
      depth: isCarp ? 0.92 : 0.42 + rand() * 0.54,
      swimPhase: rand() * Math.PI * 2,
      swimFreq: 7 + rand() * 5,
      turnBias: (rand() - 0.5) * 0.9,
      schoolGroup: i % 4,
    });
  }

  const pads = [];
  const padCount = rand() > 0.3 ? 1 + Math.floor(rand() * Math.min(4, Math.ceil(widthFactor))) : 0;
  for (let i = 0; i < padCount; i += 1) {
    pads.push({
      x: 12 + rand() * Math.max(12, logicalW - 24),
      y: 12 + rand() * Math.max(12, logicalH - 24),
      r: 2.2 + rand() * 1.6,
      notchAngle: rand() * Math.PI * 2,
    });
  }

  return {
    logicalW,
    logicalH,
    turtles,
    fishes,
    pads,
    ripples: [
      {
        x: 16 + rand() * Math.max(20, logicalW - 32),
        y: 16 + rand() * Math.max(16, logicalH - 32),
        age: 0.4,
        maxAge: 3.4,
        strength: 0.6,
      },
    ],
    shadowFlip: rand() > 0.5 ? 1 : -1,
    shadowOffset: (rand() - 0.5) * logicalW * 0.2,
    wallCorner: Math.floor(rand() * 4),
    ambientTimer: 0,
  };
}

function stepPondSimulation(sim, dt, phase, pointerWorld, pointerActive) {
  if (!sim || dt <= 0) return;
  const logicalW = sim.logicalW || LOGICAL_W;
  const logicalH = sim.logicalH || LOGICAL_H;

  for (let i = sim.ripples.length - 1; i >= 0; i -= 1) {
    sim.ripples[i].age += dt;
    if (sim.ripples[i].age >= sim.ripples[i].maxAge) {
      sim.ripples.splice(i, 1);
    }
  }

  sim.ambientTimer += dt;
  if (sim.ambientTimer > 2.2 && sim.ripples.length < 6) {
    sim.ambientTimer = 0;
    const f = sim.fishes[Math.floor(Math.abs(Math.sin(phase * 13.7)) * sim.fishes.length)] || sim.fishes[0];
    if (f) {
      sim.ripples.push({
        x: f.x,
        y: f.y,
        age: 0,
        maxAge: 2.8,
        strength: 0.55,
      });
    }
  }

  for (const turtle of sim.turtles) {
    const prevX = turtle.x;
    const prevY = turtle.y;
    turtle.orbitPhase += turtle.orbitSpeed * dt;
    turtle.strokePhase += dt * (1.5 + Math.abs(turtle.orbitSpeed) * 4);
    const nx = turtle.cx + Math.cos(turtle.orbitPhase) * turtle.radiusX;
    const ny = turtle.cy + Math.sin(turtle.orbitPhase * turtle.freqRatio) * turtle.radiusY;
    turtle.x = clamp(nx, 10, logicalW - 10);
    turtle.y = clamp(ny, 10, logicalH - 10);
    const dx = turtle.x - prevX;
    const dy = turtle.y - prevY;
    if (dx * dx + dy * dy > 1e-6) {
      const targetHeading = Math.atan2(dy, dx);
      let diff = targetHeading - turtle.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turtle.heading += diff * clamp(dt * 4, 0, 1);
    }
  }

  for (const fish of sim.fishes) {
    let steerX = Math.cos(fish.angle);
    let steerY = Math.sin(fish.angle);

    const wander = Math.sin(phase * 0.9 + fish.id * 1.7 + fish.schoolGroup * 2.1) * 0.45 + fish.turnBias * 0.3;
    const wCos = Math.cos(wander * dt * 1.4);
    const wSin = Math.sin(wander * dt * 1.4);
    const rx = steerX * wCos - steerY * wSin;
    const ry = steerX * wSin + steerY * wCos;
    steerX = rx;
    steerY = ry;

    const margin = 9;
    if (fish.x < margin) steerX += (margin - fish.x) * 0.14;
    if (fish.x > logicalW - margin) steerX -= (fish.x - (logicalW - margin)) * 0.14;
    if (fish.y < margin) steerY += (margin - fish.y) * 0.14;
    if (fish.y > logicalH - margin) steerY -= (fish.y - (logicalH - margin)) * 0.14;

    for (const turtle of sim.turtles) {
      const dx = fish.x - turtle.x;
      const dy = fish.y - turtle.y;
      const d = Math.hypot(dx, dy);
      const minClear = 6.2 * turtle.scale;
      if (d > 0.01 && d < minClear) {
        const push = (minClear - d) / minClear;
        steerX += (dx / d) * push * 0.55;
        steerY += (dy / d) * push * 0.55;
      }
    }

    let speedMult = 1;
    for (const rip of sim.ripples) {
      if (rip.age < 0.7 && rip.strength >= 0.8) {
        const dx = fish.x - rip.x;
        const dy = fish.y - rip.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 16) {
          const factor = (1 - d / 16) * (1 - rip.age / 0.7);
          steerX += (dx / d) * factor * 1.4;
          steerY += (dy / d) * factor * 1.4;
          speedMult = Math.max(speedMult, 1 + factor * 0.9);
        }
      }
    }

    if (pointerActive && pointerWorld) {
      const dx = pointerWorld.x - fish.x;
      const dy = pointerWorld.y - fish.y;
      const d = Math.hypot(dx, dy);
      if (d > 5 && d < 22) {
        steerX += (dx / d) * 0.12;
        steerY += (dy / d) * 0.12;
      }
    }

    const nextAngle = Math.atan2(steerY, steerX);
    let diff = nextAngle - fish.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    fish.angle += diff * clamp(dt * 4.2, 0, 1);

    const targetSpeed = fish.baseSpeed * speedMult;
    fish.speed += (targetSpeed - fish.speed) * clamp(dt * 3, 0, 1);

    fish.x = clamp(fish.x + Math.cos(fish.angle) * fish.speed * dt, 4, logicalW - 4);
    fish.y = clamp(fish.y + Math.sin(fish.angle) * fish.speed * dt, 4, logicalH - 4);
    fish.swimPhase += dt * fish.swimFreq * speedMult;
  }
}

function drawPondScene(ctx, phase, sim, effectiveZoom) {
  const logicalW = sim.logicalW || LOGICAL_W;
  const logicalH = sim.logicalH || LOGICAL_H;

  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, logicalW, logicalH);

  const shadeGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  shadeGrad.addColorStop(0, 'rgba(0,0,0,0.13)');
  shadeGrad.addColorStop(0.55, 'rgba(0,0,0,0.06)');
  shadeGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadeGrad;
  ctx.beginPath();
  if (sim.shadowFlip > 0) {
    ctx.moveTo(0, 0);
    ctx.lineTo(logicalW * 0.62 + sim.shadowOffset, 0);
    ctx.lineTo(logicalW * 0.28 + sim.shadowOffset, logicalH);
    ctx.lineTo(0, logicalH);
  } else {
    ctx.moveTo(logicalW, 0);
    ctx.lineTo(logicalW * 0.42 + sim.shadowOffset, 0);
    ctx.lineTo(logicalW * 0.78 + sim.shadowOffset, logicalH);
    ctx.lineTo(logicalW, logicalH);
  }
  ctx.closePath();
  ctx.fill();

  ctx.save();
  const stoneGrad = ctx.createLinearGradient(logicalW - 18, logicalH - 18, logicalW, logicalH);
  stoneGrad.addColorStop(0, '#B0B0B0');
  stoneGrad.addColorStop(1, '#4C4C4C');
  ctx.fillStyle = stoneGrad;
  if (sim.wallCorner === 0) {
    ctx.beginPath();
    ctx.moveTo(logicalW - 22, logicalH);
    ctx.lineTo(logicalW, logicalH - 17);
    ctx.lineTo(logicalW, logicalH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#EFEFEF';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(logicalW - 14, logicalH - 6);
    ctx.lineTo(logicalW - 9, logicalH);
    ctx.moveTo(logicalW - 7, logicalH - 11);
    ctx.lineTo(logicalW - 2, logicalH - 6);
    ctx.stroke();
  } else if (sim.wallCorner === 1) {
    ctx.beginPath();
    ctx.moveTo(logicalW - 22, 0);
    ctx.lineTo(logicalW, 0);
    ctx.lineTo(logicalW, 17);
    ctx.closePath();
    ctx.fill();
  } else if (sim.wallCorner === 2) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 17);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, logicalH - 17);
    ctx.lineTo(22, logicalH);
    ctx.lineTo(0, logicalH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Minimal floating botanical leaf pads
  for (let padIdx = 0; padIdx < sim.pads.length; padIdx += 1) {
    const pad = sim.pads[padIdx];
    ctx.save();
    ctx.translate(pad.x, pad.y + Math.sin(phase * 0.8 + pad.x) * 0.25);
    ctx.rotate(pad.notchAngle + Math.sin(phase * 0.4 + pad.y) * 0.04);
    ctx.fillStyle = '#A8A8A8';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    safeArc(ctx, 0, 0, pad.r, 0.24, Math.PI * 2 - 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3A3A3A';
    ctx.lineWidth = Math.max(0.35, 0.55 / Math.sqrt(effectiveZoom));
    ctx.stroke();
    ctx.restore();
  }

  // Small schooling fish (drawn before surface turtles)
  for (const fish of sim.fishes) {
    ctx.save();
    ctx.translate(fish.x, fish.y);
    ctx.rotate(fish.angle);

    const wag = Math.sin(fish.swimPhase) * 0.42;
    const len = fish.length;
    const halfW = fish.thickness;
    const inkShade = Math.round(clamp(165 - fish.depth * 145, 12, 130));
    ctx.fillStyle = `rgb(${inkShade},${inkShade},${inkShade})`;

    // Streamlined tapered minnow body + flexing tail
    ctx.beginPath();
    ctx.moveTo(len * 0.55, 0);
    ctx.quadraticCurveTo(len * 0.08, -halfW, -len * 0.42, wag * 0.45);
    ctx.lineTo(-len * 0.72, wag * 1.25 - halfW * 0.82);
    ctx.lineTo(-len * 0.54, wag * 0.75);
    ctx.lineTo(-len * 0.72, wag * 1.25 + halfW * 0.82);
    ctx.lineTo(-len * 0.42, wag * 0.45);
    ctx.quadraticCurveTo(len * 0.08, halfW, len * 0.55, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle pectoral fin silhouette when magnified or larger fish
    if (fish.length > 3.2 || effectiveZoom > 1.55) {
      ctx.strokeStyle = `rgba(${inkShade},${inkShade},${inkShade},0.75)`;
      ctx.lineWidth = Math.max(0.28, 0.45 / Math.sqrt(effectiveZoom));
      ctx.beginPath();
      ctx.moveTo(len * 0.12, -halfW * 0.65);
      ctx.lineTo(-len * 0.08, -halfW * 1.55);
      ctx.moveTo(len * 0.12, halfW * 0.65);
      ctx.lineTo(-len * 0.08, halfW * 1.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Turtles gliding gently near the surface
  for (const turtle of sim.turtles) {
    ctx.save();
    ctx.translate(turtle.x, turtle.y);
    ctx.rotate(turtle.heading);
    ctx.scale(turtle.scale, turtle.scale);

    // Trailing faint wake behind turtle
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = Math.max(0.35, 0.6 / Math.sqrt(effectiveZoom));
    ctx.beginPath();
    safeArc(ctx, -1.2, 0, 4.9 + Math.sin(turtle.strokePhase) * 0.5, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();

    // Soft shadow offset below shell
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(-0.5, 0.7, 4.2, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Four paddling flippers (alternating calm stroke)
    const frontSweep = Math.sin(turtle.strokePhase) * 0.36;
    const rearSweep = -Math.sin(turtle.strokePhase + 0.8) * 0.25;
    ctx.fillStyle = '#2B2B2B';

    // Front left & right flippers
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(1.5, side * 2.5);
      ctx.rotate(side * (0.55 + frontSweep));
      ctx.beginPath();
      ctx.ellipse(0.3, side * 1.0, 1.55, 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Rear flippers
      ctx.save();
      ctx.translate(-2.4, side * 2.1);
      ctx.rotate(side * (-0.4 + rearSweep));
      ctx.beginPath();
      ctx.ellipse(-0.3, side * 0.75, 1.15, 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tiny tapered tail
    ctx.fillStyle = '#242424';
    ctx.beginPath();
    ctx.moveTo(-3.4, -0.35);
    ctx.lineTo(-4.7, 0);
    ctx.lineTo(-3.4, 0.35);
    ctx.closePath();
    ctx.fill();

    // Extended head & neck peeking gently left-right
    const headTurn = Math.sin(phase * 0.9 + turtle.id * 2.3) * 0.14;
    ctx.save();
    ctx.translate(3.4, 0);
    ctx.rotate(headTurn);
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.ellipse(0.85 * turtle.headPeek, 0, 1.45, 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Domed carapace (shell)
    const shellGrad = ctx.createRadialGradient(-0.4, -0.5, 0.6, 0, 0, 4.1);
    shellGrad.addColorStop(0, '#4E4E4E');
    shellGrad.addColorStop(0.55, '#1D1D1D');
    shellGrad.addColorStop(1, '#080808');
    ctx.fillStyle = shellGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.9, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale dorsal scute ridges (visible especially cleanly when zooming in!)
    ctx.strokeStyle = '#DEDEDE';
    ctx.lineWidth = Math.max(0.28, 0.48 / Math.sqrt(effectiveZoom));
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.55, 2.65, 0, 0, Math.PI * 2);
    // Central dorsal keel + scute segments
    ctx.moveTo(-2.7, 0);
    ctx.lineTo(2.7, 0);
    ctx.moveTo(-1.3, -2.3);
    ctx.lineTo(-0.7, 0);
    ctx.lineTo(-1.3, 2.3);
    ctx.moveTo(1.2, -2.3);
    ctx.lineTo(0.8, 0);
    ctx.lineTo(1.2, 2.3);
    if (turtle.scuteStyle > 0) {
      ctx.ellipse(0, 0, 1.9, 1.4, 0, 0, Math.PI * 2);
    }
    ctx.stroke();

    ctx.restore();
  }

  // Water surface ripples (expanding delicate concentric monochrome rings)
  for (const rip of sim.ripples) {
    const progress = clamp(rip.age / rip.maxAge, 0, 1);
    const alpha = (1 - progress) * 0.5 * rip.strength;
    if (alpha <= 0.03) continue;
    ctx.strokeStyle = `rgba(0,0,0,${alpha.toFixed(2)})`;
    ctx.lineWidth = Math.max(0.35, 0.65 / Math.sqrt(effectiveZoom));
    const r1 = 1.4 + progress * 14;
    ctx.beginPath();
    safeArc(ctx, rip.x, rip.y, r1, 0, Math.PI * 2);
    ctx.stroke();
    if (r1 > 4.5) {
      ctx.beginPath();
      safeArc(ctx, rip.x, rip.y, r1 * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function buildSceneVariants(seedNum) {
  const rand = createRng(seedNum * 1013 + 7);
  return {
    tiltOffset: (rand() - 0.5) * 0.2,
    variantInt: Math.floor(rand() * 48),
    countA: 3 + Math.floor(rand() * 6),
    countB: 2 + Math.floor(rand() * 6),
    ratioA: 0.72 + rand() * 0.56,
    ratioB: 0.72 + rand() * 0.56,
    scaleFactor: 0.9 + rand() * 0.18,
    panShiftX: (rand() - 0.5) * 7,
    panShiftY: (rand() - 0.5) * 5,
    ditherRowShift: Math.floor(rand() * 4),
    ditherColShift: Math.floor(rand() * 4),
    flip: rand() > 0.5 ? 1 : -1,
    phaseShift: rand() * Math.PI * 2,
  };
}

function drawOffscreenScene(
  ctx,
  scene,
  phase,
  mx,
  my,
  seedNum,
  printMode,
  bufW,
  bufH,
  effectiveZoom = 1,
  panX = 0,
  panY = 0,
  pondSim = null,
  variants = null
) {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, bufW, bufH);

  const v = variants || buildSceneVariants(seedNum);
  const seedAngle = ((seedNum % 13) - 6) * 0.015 + v.tiltOffset;
  const blinkRaw = Math.sin(phase * 0.85 + seedNum * 0.7);
  const blinkAmt = blinkRaw > 0.92 ? (blinkRaw - 0.92) / 0.08 : 0;
  const lookX = Math.sin(phase * 0.7 + seedNum) * 2.2;
  const lookY = Math.cos(phase * 0.55 + seedNum) * 1.4;

  const logW = pondSim?.logicalW || LOGICAL_W;
  const logH = pondSim?.logicalH || LOGICAL_H;

  ctx.save();
  // Map scene cleanly onto arbitrary buffer size + camera zoom/pan
  ctx.scale(bufW / logW, bufH / logH);
  if (scene !== 'bayer_pond') {
    ctx.translate(logW * 0.5 + v.panShiftX, logH * 0.5 + v.panShiftY);
    ctx.scale(v.scaleFactor, v.scaleFactor);
    ctx.translate(-logW * 0.5, -logH * 0.5);
  }
  if (effectiveZoom > 1 || panX !== 0 || panY !== 0) {
    ctx.translate(logW * 0.5, logH * 0.5);
    ctx.scale(effectiveZoom, effectiveZoom);
    ctx.translate(-logW * 0.5 - panX * (logW * 0.5), -logH * 0.5 - panY * (logH * 0.5));
  }

  switch (scene) {
    case 'bayer_pond': {
      if (pondSim) {
        drawPondScene(ctx, phase, pondSim, effectiveZoom);
      }
      break;
    }

    case 'bayer_rain_window': {
      ctx.translate(46 + mx * 1.4, 38 + my * 1.2);
      const cols = 2 + (v.variantInt % 2);
      const rows = 2;
      const frameW = 68;
      const frameH = 56;
      const bgGrad = ctx.createLinearGradient(0, -28, 0, 28);
      bgGrad.addColorStop(0, '#EAEAEA');
      bgGrad.addColorStop(0.65, '#B8B8B8');
      bgGrad.addColorStop(1, '#303030');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-frameW * 0.5, -frameH * 0.5, frameW, frameH);

      // Drifting raindrop streaks unique per seed
      const drops = 10 + v.countA * 2;
      for (let i = 0; i < drops; i += 1) {
        const dx = -28 + ((i * 19 + v.variantInt * 7) % 56);
        const speed = 10 + (i % 4) * 4;
        const dy = -26 + posMod(phase * speed + i * 9.3 + v.phaseShift * 5, 52);
        const len = 3.5 + (i % 3) * 1.8;
        ctx.strokeStyle = i % 3 === 0 ? '#111111' : '#3A3A3A';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx + v.flip * 0.8, dy + len);
        ctx.stroke();
      }

      // Window frame & mullions
      ctx.strokeStyle = '#0D0D0D';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-frameW * 0.5, -frameH * 0.5, frameW, frameH);
      ctx.lineWidth = 1.8;
      for (let c = 1; c < cols; c += 1) {
        const wx = -frameW * 0.5 + (frameW / cols) * c;
        ctx.beginPath();
        ctx.moveTo(wx, -frameH * 0.5);
        ctx.lineTo(wx, frameH * 0.5);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r += 1) {
        const wy = -frameH * 0.5 + (frameH / rows) * r;
        ctx.beginPath();
        ctx.moveTo(-frameW * 0.5, wy);
        ctx.lineTo(frameW * 0.5, wy);
        ctx.stroke();
      }
      break;
    }

    case 'bayer_flock': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.4);
      // Soft evening sky gradient
      const sky = ctx.createLinearGradient(0, -34, 0, 32);
      sky.addColorStop(0, '#DCDCDC');
      sky.addColorStop(0.55, '#F6F6F6');
      sky.addColorStop(1, '#4A4A4A');
      ctx.fillStyle = sky;
      ctx.fillRect(-44, -34, 88, 68);

      // Distant horizon waves
      ctx.fillStyle = '#181818';
      ctx.beginPath();
      ctx.moveTo(-44, 22);
      for (let x = -44; x <= 44; x += 8) {
        ctx.lineTo(x, 20 + Math.sin(x * 0.14 + v.phaseShift) * 2.5 * v.ratioA);
      }
      ctx.lineTo(44, 34);
      ctx.lineTo(-44, 34);
      ctx.closePath();
      ctx.fill();

      // Flying birds in seeded formation
      const birdCount = 7 + v.countA;
      ctx.strokeStyle = '#0C0C0C';
      for (let b = 0; b < birdCount; b += 1) {
        const rowOffset = b - (birdCount - 1) * 0.5;
        const bx = -28 + posMod(phase * 7 + b * 7.4 + v.variantInt * 3, 58);
        const by = -14 + Math.abs(rowOffset) * 3.1 * v.flip + Math.sin(phase * 1.7 + b) * 2.2;
        const wing = Math.sin(phase * 4.8 + b * 0.9) * 2.4;
        const span = 2.6 + (b % 3) * 0.7;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx - span, by - wing);
        ctx.quadraticCurveTo(bx - span * 0.4, by - 1.5, bx, by);
        ctx.quadraticCurveTo(bx + span * 0.4, by - 1.5, bx + span, by - wing);
        ctx.stroke();
      }
      break;
    }

    case 'bayer_terraces': {
      ctx.translate(46 + mx * 1.7, 38 + my * 1.4);
      const bandCount = 4 + (v.variantInt % 3);
      for (let i = 0; i < bandCount; i += 1) {
        const baseY = -18 + i * (48 / bandCount);
        const shade = Math.round(230 - (i / bandCount) * 185);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.moveTo(-44, 36);
        for (let x = -44; x <= 44; x += 6) {
          const wave = Math.sin(x * 0.09 * v.ratioA + i * 1.1 + phase * 0.45 + v.phaseShift) * (4.2 * v.ratioB);
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(44, 36);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#121212';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      break;
    }

    case 'bayer_broadcast': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.4);
      ctx.rotate(seedAngle * 0.45);
      const grad = ctx.createLinearGradient(-32, -22, 32, 24);
      grad.addColorStop(0, '#444444');
      grad.addColorStop(0.55, '#141414');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      const boxW = 20 + (v.variantInt % 4);
      const gap = 11 + (v.variantInt % 3);
      ctx.beginPath();
      ctx.roundRect(-gap - boxW, -12, boxW, 28, 3);
      ctx.roundRect(gap, -12, boxW, 28, 3);
      ctx.fill();

      ctx.fillStyle = '#EAEAEA';
      ctx.fillRect(-gap - boxW + 4, -8, boxW - 8, 11);
      ctx.fillRect(gap + 4, -8, boxW - 8, 11);
      ctx.fillStyle = '#0F0F0F';
      ctx.fillRect(-gap - boxW + 6, -5, Math.max(6, boxW - 12), 2);
      ctx.fillRect(-gap - boxW + 6, -1, Math.max(4, boxW - 15), 2);
      ctx.fillRect(gap + 6, -5, Math.max(6, boxW - 12), 2);
      ctx.fillRect(gap + 6, -1, Math.max(4, boxW - 14), 2);

      const arcs = 2 + (v.countB % 3);
      for (let i = 0; i < arcs; i += 1) {
        const radius = 6 + posMod(phase * 10 + i * 6 + v.phaseShift * 3, 18);
        ctx.strokeStyle = `rgba(0,0,0,${Math.max(0.25, 1 - radius / 20)})`;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        safeArc(ctx, 0, -14, radius * 0.65, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      safeArc(ctx, 0, -14, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bayer_telemetry': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.5);
      ctx.rotate(Math.sin(phase * 0.75) * 0.025 + mx * 0.025 + seedAngle * 0.5);
      const grad = ctx.createLinearGradient(-32, -24, 32, 24);
      grad.addColorStop(0, '#505050');
      grad.addColorStop(0.5, '#121212');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-33, -23, 66, 42, 4);
      ctx.fill();
      ctx.fillRect(-6, 19, 12, 11);
      ctx.fillRect(-18, 28, 36, 4);
      ctx.fillStyle = '#EFEFEF';
      ctx.fillRect(-28, -18, 56, 32);
      ctx.fillStyle = '#0D0D0D';
      const bars = 5 + (v.countA % 4);
      const barStep = 44 / bars;
      for (let i = 0; i < bars; i += 1) {
        const hBar = 7 + Math.abs(Math.sin(phase * 2.1 + i * 0.85 + seedNum * 0.4 + v.phaseShift)) * 16;
        ctx.fillRect(-22 + i * barStep, 8 - hBar, Math.max(3, barStep - 2.5), hBar);
      }
      ctx.fillRect(-22, -13, 24 + (v.variantInt % 14), 3);
      break;
    }

    case 'bayer_monolith': {
      ctx.translate(46 + mx * 2, 38 + my * 1.4);
      const monolithW = 20 + (v.variantInt % 9);
      const grad = ctx.createLinearGradient(-15, -30, 15, 30);
      grad.addColorStop(0, '#6A6A6A');
      grad.addColorStop(0.42, '#1A1A1A');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-monolithW * 0.5, -30, monolithW, 58, 2);
      ctx.fill();
      ctx.fillStyle = '#E8E8E8';
      ctx.fillRect(v.flip > 0 ? -monolithW * 0.3 : monolithW * 0.1, -23, 4, 42);

      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-29, -20);
      ctx.lineTo(-29, -29);
      ctx.lineTo(-20, -29);
      ctx.moveTo(20, -29);
      ctx.lineTo(29, -29);
      ctx.lineTo(29, -20);
      ctx.moveTo(-29, 20);
      ctx.lineTo(-29, 29);
      ctx.lineTo(-20, 29);
      ctx.moveTo(20, 29);
      ctx.lineTo(29, 29);
      ctx.lineTo(29, 20);
      ctx.stroke();

      const orbCount = 3 + (v.countA % 4);
      for (let i = 0; i < orbCount; i += 1) {
        const t = phase * 0.95 * v.flip + ((Math.PI * 2) / orbCount) * i + seedAngle * 4;
        const ox = Math.cos(t) * (28 + (v.variantInt % 5));
        const oy = Math.sin(t) * (17 + (v.variantInt % 5));
        ctx.fillStyle = '#000000';
        ctx.fillRect(ox - 2.3, oy - 2.3, 4.6, 4.6);
      }
      break;
    }

    case 'bayer_aperture': {
      ctx.translate(46 + mx * 2.2, 38 + my * 1.6);
      const grad = ctx.createLinearGradient(-22, -26, 22, 28);
      grad.addColorStop(0, '#5A5A5A');
      grad.addColorStop(0.55, '#141414');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      safeArc(ctx, 0, -4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-10, 19, 20, 11);

      const radial = ctx.createRadialGradient(-3 * v.flip, -6, 2, 0, -4, 18);
      radial.addColorStop(0, '#F5F5F5');
      radial.addColorStop(0.7, '#C2C2C2');
      radial.addColorStop(1, '#444444');
      ctx.fillStyle = radial;
      ctx.beginPath();
      safeArc(ctx, 0, -4, 17, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.quadraticCurveTo(0, -13 + blinkAmt * 13, 11, -4);
      ctx.quadraticCurveTo(0, 5 - blinkAmt * 5, -11, -4);
      ctx.stroke();

      if (blinkAmt < 0.72) {
        const px = mx !== 0 ? mx * 2.8 : lookX;
        const py = my !== 0 ? my * 1.9 : lookY;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        safeArc(ctx, px, -4 + py, 3.2 + (v.variantInt % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const ringCount = 2 + (v.countB % 2);
      for (let i = 0; i < ringCount; i += 1) {
        const arcR = 27 + posMod(phase * 8 + i * 5 + v.phaseShift * 2, 10);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        safeArc(ctx, 0, -4, arcR, -0.55, 0.55);
        safeArc(ctx, 0, -4, arcR, Math.PI - 0.55, Math.PI + 0.55);
        ctx.stroke();
      }
      break;
    }

    case 'bayer_lighthouse': {
      ctx.translate(46 + mx * 1.8 + v.flip * 3, 40 + my * 1.3);
      const sweep = Math.sin(phase * 0.85 + seedNum + v.phaseShift) * 0.25 + mx * 0.2;
      ctx.save();
      ctx.translate(0, -18);
      ctx.rotate(sweep);
      const beamL = ctx.createLinearGradient(0, 0, -44, -8);
      beamL.addColorStop(0, 'rgba(18,18,18,0.85)');
      beamL.addColorStop(1, 'rgba(200,200,200,0.08)');
      ctx.fillStyle = beamL;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-46, -15);
      ctx.lineTo(-46, 8);
      ctx.closePath();
      ctx.fill();

      const beamR = ctx.createLinearGradient(0, 0, 44, 8);
      beamR.addColorStop(0, 'rgba(18,18,18,0.85)');
      beamR.addColorStop(1, 'rgba(200,200,200,0.08)');
      ctx.fillStyle = beamR;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(46, -15);
      ctx.lineTo(46, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const towerGrad = ctx.createLinearGradient(-10, -24, 10, 22);
      towerGrad.addColorStop(0, '#555555');
      towerGrad.addColorStop(0.6, '#181818');
      towerGrad.addColorStop(1, '#000000');
      ctx.fillStyle = towerGrad;
      ctx.beginPath();
      ctx.moveTo(-5 - (v.variantInt % 2), -18);
      ctx.lineTo(5 + (v.variantInt % 2), -18);
      ctx.lineTo(12, 20);
      ctx.lineTo(-12, 20);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#EAEAEA';
      ctx.fillRect(-5, -24, 10, 6);
      ctx.fillStyle = '#0D0D0D';
      ctx.beginPath();
      safeArc(ctx, 0, -27, 6, Math.PI, 0);
      ctx.fill();

      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      const waves = 2 + (v.countB % 3);
      for (let w = 0; w < waves; w += 1) {
        const y = 20 + w * 4.6;
        ctx.beginPath();
        for (let x = -42; x <= 42; x += 6) {
          const wy = y + Math.sin(x * 0.16 * v.ratioA + phase * 1.8 + w) * 2.1;
          if (x === -42) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      break;
    }

    case 'bayer_lantern': {
      ctx.translate(46 + mx * 2.1, 38 + my * 1.5);
      ctx.rotate(Math.sin(phase * 1.05 + seedNum + v.phaseShift) * 0.055 + mx * 0.04);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.lineTo(0, -21);
      ctx.stroke();

      for (let r = 0; r < 2; r += 1) {
        const rad = Math.max(2, 23 + Math.sin(phase * 1.6 + r * 1.5 + v.phaseShift) * 3);
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        safeArc(ctx, 0, 2, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      const rx = 15 + (v.variantInt % 5);
      const ry = 20 + ((v.variantInt >> 1) % 4);
      const lGrad = ctx.createRadialGradient(-4 * v.flip, -2, 3, 0, 2, 21);
      lGrad.addColorStop(0, '#F5F5F5');
      lGrad.addColorStop(0.65, '#8A8A8A');
      lGrad.addColorStop(1, '#141414');
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0D0D0D';
      ctx.fillRect(-10, -21, 20, 5);
      ctx.fillRect(-10, 20, 20, 5);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.2;
      const ribStep = v.variantInt % 2 === 0 ? 6 : 5;
      for (let ribY = -11; ribY <= 14; ribY += ribStep) {
        ctx.beginPath();
        ctx.moveTo(-rx + 1, ribY);
        ctx.quadraticCurveTo(0, ribY + 3, rx - 1, ribY);
        ctx.stroke();
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 25);
      ctx.lineTo(Math.sin(phase * 2 + v.phaseShift) * 3, 35);
      ctx.stroke();
      break;
    }

    case 'bayer_typewriter': {
      ctx.translate(46 + mx * 1.8, 40 + my * 1.3);
      const pageOffset = Math.sin(phase * 1.2 + v.phaseShift) * 2;
      ctx.fillStyle = '#EFEFEF';
      ctx.fillRect(-20, -30 + pageOffset, 40, 26);
      ctx.strokeStyle = '#121212';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-20, -30 + pageOffset, 40, 26);
      ctx.fillStyle = '#121212';
      for (let row = 0; row < 4; row += 1) {
        const wLine = 26 - ((row + v.variantInt) % 3) * 5;
        ctx.fillRect(-15, -24 + row * 4.5 + pageOffset, wLine, 1.8);
      }

      const bodyGrad = ctx.createLinearGradient(-32, -6, 32, 26);
      bodyGrad.addColorStop(0, '#555555');
      bodyGrad.addColorStop(0.5, '#191919');
      bodyGrad.addColorStop(1, '#000000');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(-33, -6, 66, 30, 4);
      ctx.fill();

      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 6; c += 1) {
          const active = Math.floor(phase * 5 + seedNum + v.variantInt) % 12 === r * 6 + c;
          ctx.fillStyle = active ? '#FFFFFF' : '#CFCFCF';
          ctx.beginPath();
          safeArc(ctx, -22 + c * 8.8, 6 + r * 9 + (active ? 1.5 : 0), 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'bayer_astrolabe': {
      ctx.translate(46 + mx * 2, 38 + my * 1.6);
      ctx.strokeStyle = '#0D0D0D';
      ctx.lineWidth = 2;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 27, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.rotate(phase * 0.45 * v.flip + seedAngle * 6);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 19 + (v.variantInt % 3), 0, Math.PI * 2);
      ctx.moveTo(-25, 0);
      ctx.lineTo(25, 0);
      ctx.moveTo(0, -25);
      ctx.lineTo(0, 25);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-phase * 0.75 * v.flip + v.phaseShift);
      ctx.fillStyle = '#181818';
      const nodes = 2 + (v.countB % 3);
      for (let i = 0; i < nodes; i += 1) {
        const a = ((Math.PI * 2) / nodes) * i;
        ctx.beginPath();
        safeArc(ctx, Math.cos(a) * 14, Math.sin(a) * 14, 2.4 + (i === 0 ? 0.9 : 0), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const coreGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
      coreGrad.addColorStop(0, '#F4F4F4');
      coreGrad.addColorStop(1, '#121212');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 8 + (v.variantInt % 3), 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bayer_clockwork': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.4);
      const faceGrad = ctx.createRadialGradient(-4 * v.flip, -4, 3, 0, 0, 27);
      faceGrad.addColorStop(0, '#F5F5F5');
      faceGrad.addColorStop(0.75, '#C4C4C4');
      faceGrad.addColorStop(1, '#1A1A1A');
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#0A0A0A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();

      const ticks = 4 + (v.variantInt % 3) * 4;
      ctx.lineWidth = 1.3;
      for (let i = 0; i < ticks; i += 1) {
        const ta = ((Math.PI * 2) / ticks) * i;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * 21, Math.sin(ta) * 21);
        ctx.lineTo(Math.cos(ta) * 24, Math.sin(ta) * 24);
        ctx.stroke();
      }

      const minA = phase * 0.9 + seedNum + v.phaseShift;
      const hrA = phase * 0.15 + seedNum + v.phaseShift;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hrA) * 13, Math.sin(hrA) * 13);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(minA) * 19, Math.sin(minA) * 19);
      ctx.stroke();

      const pAng = Math.sin(phase * 2.2 + v.phaseShift) * 0.35;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(Math.sin(pAng) * 12, 35);
      ctx.stroke();
      break;
    }

    case 'bayer_book':
    default: {
      ctx.translate(46 + mx * 1.8, 40 + my * 1.4);
      const tilt = Math.sin(phase * 0.7 + v.phaseShift) * 0.03 + mx * 0.03 + seedAngle * 0.6;
      ctx.rotate(tilt);

      const coverGrad = ctx.createLinearGradient(-34, -22, 34, 24);
      coverGrad.addColorStop(0, '#444444');
      coverGrad.addColorStop(0.5, '#121212');
      coverGrad.addColorStop(1, '#000000');
      ctx.fillStyle = coverGrad;
      ctx.beginPath();
      ctx.roundRect(-34, -20, 68, 44, 3);
      ctx.fill();

      const leftPage = ctx.createLinearGradient(-30, 0, 0, 0);
      leftPage.addColorStop(0, '#DCDCDC');
      leftPage.addColorStop(0.85, '#F5F5F5');
      leftPage.addColorStop(1, '#777777');
      ctx.fillStyle = leftPage;
      ctx.beginPath();
      ctx.moveTo(-30, -17);
      ctx.quadraticCurveTo(-15, -21, -1, -15);
      ctx.lineTo(-1, 19);
      ctx.quadraticCurveTo(-15, 14, -30, 18);
      ctx.closePath();
      ctx.fill();

      const rightPage = ctx.createLinearGradient(0, 0, 30, 0);
      rightPage.addColorStop(0, '#777777');
      rightPage.addColorStop(0.18, '#F4F4F4');
      rightPage.addColorStop(1, '#CFCFCF');
      ctx.fillStyle = rightPage;
      ctx.beginPath();
      ctx.moveTo(1, -15);
      ctx.quadraticCurveTo(15, -21, 30, -17);
      ctx.lineTo(30, 18);
      ctx.quadraticCurveTo(15, 14, 1, 19);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#181818';
      const lineStep = 3.8 + (v.variantInt % 2) * 0.6;
      for (let y = -10; y <= 8; y += lineStep) {
        const wL = 17 + ((Math.abs(Math.round(y)) + v.variantInt) % 4);
        ctx.fillRect(-25, y, wL, 1.7);
        ctx.fillRect(6, y, 18 - (v.variantInt % 3), 1.7);
      }

      const ribbonX = Math.sin(phase * 1.9 + seedNum * 0.3) * 3.5 + mx * 2.5 + v.flip * 2;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.quadraticCurveTo(ribbonX * 0.5, 26, ribbonX, 31);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();

  if (printMode === 'misprint') {
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    for (let s = 4; s < bufH; s += 9) {
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(bufW, s);
      ctx.stroke();
    }
  }
}

export default function BitmapHalftone({
  variant = 'specimen',
  scene = null,
  seed = 0,
  printMode = 'crisp',
  width = 360,
  height = 240,
  bufferWidth = DEFAULT_BUF_W,
  bufferHeight = DEFAULT_BUF_H,
  inverted = false,
  animate = true,
  interactive = true,
  zoomable = false,
  fullBleed = false,
  zoom = 1,
  onZoomChange = null,
  className = '',
  ariaLabel = 'Animated monochrome ink illustration',
  onPulse = null,
}) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const pulseRef = useRef(1);
  const pondSimRef = useRef(null);
  const renderNowRef = useRef(null);

  const clampedControlledZoom = clamp(Number(zoom) || 1, 1, 4);
  const zoomRef = useRef(clampedControlledZoom);
  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const resolvedScene = scene || VARIANT_TO_SCENE[variant] || 'bayer_book';
  const uniqueInstanceSeed = useMemo(
    () => allocateUniqueBitmapSeed((Number(seed) || 0) + resolvedScene.length * 131),
    [resolvedScene, seed]
  );

  const bufW = Math.max(60, Math.min(320, Math.round(Number(bufferWidth) || DEFAULT_BUF_W)));
  const bufH = Math.max(34, Math.min(176, Math.round(Number(bufferHeight) || DEFAULT_BUF_H)));

  useEffect(() => {
    zoomRef.current = clampedControlledZoom;
    if (clampedControlledZoom <= 1.01) {
      panRef.current = { x: 0, y: 0 };
    } else {
      const maxPan = 1 - 1 / clampedControlledZoom;
      panRef.current = {
        x: clamp(panRef.current.x, -maxPan, maxPan),
        y: clamp(panRef.current.y, -maxPan, maxPan),
      };
    }
    renderNowRef.current?.();
  }, [clampedControlledZoom]);

  useEffect(() => {
    pulseRef.current = 1;
    panRef.current = { x: 0, y: 0 };
  }, [resolvedScene, printMode, seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) {
      return undefined;
    }

    const ctx = canvas.getContext?.('2d');
    if (!ctx) return undefined;

    const bufferCanvas = document.createElement('canvas');
    bufferCanvas.width = bufW;
    bufferCanvas.height = bufH;
    const bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });
    if (!bufferCtx) return undefined;

    let paperColor = '#FFFFFF';
    let inkColor = '#111111';

    const safeSeed = uniqueInstanceSeed;
    const sceneVariants = buildSceneVariants(safeSeed);

    const syncPalette = () => {
      const styles = getComputedStyle(document.documentElement);
      const bgHex = styles.getPropertyValue('--surface-elevated').trim() || '#FFFFFF';
      const fgHex = styles.getPropertyValue('--primary-color').trim() || '#111111';
      paperColor = inverted ? fgHex : bgHex;
      inkColor = inverted ? bgHex : fgHex;
    };

    let activeBufW = bufW;
    let activeBufH = bufH;
    let activeLogW = LOGICAL_W;
    const activeLogH = LOGICAL_H;

    let pondSim = null;
    let lastCssW = 0;
    let lastCssH = 0;
    let resizeRaf = null;

    const syncSize = (fromObserver = false) => {
      const boxEl = canvas.parentElement || canvas;
      const canvasRect = canvas.getBoundingClientRect?.();
      const boxRect = boxEl.getBoundingClientRect?.();
      const measuredW = canvasRect?.width > 0 ? canvasRect.width : boxRect?.width || 0;
      const measuredH = canvasRect?.height > 0 ? canvasRect.height : boxRect?.height || 0;

      if (fromObserver && measuredW > 0 && measuredH > 0) {
        if (Math.abs(measuredW - lastCssW) < 2 && Math.abs(measuredH - lastCssH) < 2) {
          return;
        }
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const fallbackW = Math.max(60, Number(width) || 0);
      const fallbackH = Math.max(60, Number(height) || 0);
      const cssW = measuredW > 0 ? measuredW : fallbackW;
      const cssH = measuredH > 0 ? measuredH : fallbackH;
      lastCssW = cssW;
      lastCssH = cssH;

      const targetW = Math.max(60, Math.floor(cssW * dpr));
      const targetH = Math.max(60, Math.floor(cssH * dpr));
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      if (fullBleed) {
        const cellTarget = cssW < 640 ? 4.2 : 4.8;
        const nextBW = clamp(Math.round(cssW / cellTarget), 120, 320);
        const nextBH = clamp(Math.round(cssH / cellTarget), 44, 108);
        const nextLW = Math.max(LOGICAL_W, Math.round(activeLogH * (cssW / Math.max(1, cssH))));
        if (bufferCanvas.width !== nextBW) bufferCanvas.width = nextBW;
        if (bufferCanvas.height !== nextBH) bufferCanvas.height = nextBH;
        const aspectChanged = !pondSim || Math.abs(nextLW - activeLogW) > 24;
        activeBufW = nextBW;
        activeBufH = nextBH;
        activeLogW = nextLW;
        if (resolvedScene === 'bayer_pond' && aspectChanged) {
          pondSim = createPondSimulation(safeSeed, activeLogW, activeLogH);
          pondSimRef.current = pondSim;
        }
      } else if (resolvedScene === 'bayer_pond' && !pondSim) {
        pondSim = createPondSimulation(safeSeed, activeLogW, activeLogH);
        pondSimRef.current = pondSim;
      }
    };

    syncPalette();
    syncSize(false);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (resizeRaf !== null) return;
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = null;
          syncSize(true);
        });
      });
      resizeObserver.observe(canvas.parentElement ?? canvas);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    let phase = safeSeed * 0.37;
    let lastTime = performance.now();
    let smoothX = 0;
    let smoothY = 0;
    let smoothZoom = zoomRef.current;
    let smoothPanX = panRef.current.x;
    let smoothPanY = panRef.current.y;
    let rafId = null;
    let isVisible = true;

    const renderFrame = (now) => {
      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
      lastTime = Math.max(lastTime, now);

      const rate = printMode === 'reverie' ? 0.6 : printMode === 'misprint' ? 1.28 : 1.0;
      const effectiveDt = animate && !prefersReducedMotion ? dt * rate : 0;
      phase += effectiveDt;

      pulseRef.current *= Math.exp(-dt * 2.5);
      const shock = pulseRef.current;

      const ptr = pointerRef.current;
      const targetX = ptr.active ? ptr.x : 0;
      const targetY = ptr.active ? ptr.y : 0;
      smoothX += (targetX - smoothX) * (1 - Math.exp(-Math.max(dt, 0.016) * 7));
      smoothY += (targetY - smoothY) * (1 - Math.exp(-Math.max(dt, 0.016) * 7));

      const zoomAlpha = 1 - Math.exp(-Math.max(dt, 0.016) * 14);
      smoothZoom += (zoomRef.current - smoothZoom) * zoomAlpha;
      smoothPanX += (panRef.current.x - smoothPanX) * zoomAlpha;
      smoothPanY += (panRef.current.y - smoothPanY) * zoomAlpha;
      if (Math.abs(zoomRef.current - smoothZoom) < 0.004) smoothZoom = zoomRef.current;

      if (pondSim && effectiveDt > 0) {
        const pointerWorld = ptr.active
          ? {
              x: activeLogW * 0.5 + (ptr.x * activeLogW * 0.5) / smoothZoom + smoothPanX * activeLogW * 0.5,
              y: activeLogH * 0.5 + (ptr.y * activeLogH * 0.5) / smoothZoom + smoothPanY * activeLogH * 0.5,
            }
          : null;
        stepPondSimulation(pondSim, effectiveDt, phase, pointerWorld, ptr.active);
      }

      drawOffscreenScene(
        bufferCtx,
        resolvedScene,
        phase,
        smoothX,
        smoothY,
        safeSeed,
        printMode,
        activeBufW,
        activeBufH,
        smoothZoom,
        smoothPanX,
        smoothPanY,
        pondSim,
        sceneVariants
      );

      const pixels = bufferCtx.getImageData(0, 0, activeBufW, activeBufH).data;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewW = Math.max(60, canvas.width / dpr);
      const viewH = Math.max(60, canvas.height / dpr);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = paperColor;
      ctx.fillRect(0, 0, viewW, viewH);

      const pad = fullBleed ? 0 : Math.min(viewW, viewH) < 140 ? 6 : 14;
      const cell = fullBleed
        ? Math.max(0.5, Math.max(viewW / activeBufW, viewH / activeBufH))
        : Math.max(0.5, Math.min((viewW - pad) / activeBufW, (viewH - pad) / activeBufH));
      const originX = (viewW - activeBufW * cell) * 0.5;
      const originY = (viewH - activeBufH * cell) * 0.5;
      const boilTick = printMode === 'boil' ? Math.floor(phase * 12) : 0;
      const isPondScene = resolvedScene === 'bayer_pond';

      ctx.fillStyle = inkColor;

      for (let row = 0; row < activeBufH; row += 1) {
        for (let col = 0; col < activeBufW; col += 1) {
          const pIdx = (row * activeBufW + col) * 4;
          const rVal = pixels[pIdx];
          const gVal = pixels[pIdx + 1];
          const bVal = pixels[pIdx + 2];
          const lum = 0.3 * rVal + 0.59 * gVal + 0.11 * bVal;
          let intensity = 1 - lum / 255;

          const nx = (col / activeBufW) * 2 - 1;
          const ny = (row / activeBufH) * 2 - 1;
          const dist = Math.hypot(nx - smoothX, ny - smoothY);

          if (ptr.active && !isPondScene) {
            intensity += Math.sin(dist * 14 - phase * 5) * Math.exp(-dist * 2.5) * 0.16;
          }
          if (shock > 0.03 && !isPondScene) {
            const waveFront = (1 - shock) * 1.4;
            const dWave = (dist - waveFront) * 10;
            intensity += Math.exp(-(dWave * dWave)) * shock * 0.35;
          }
          if (boilTick > 0) {
            intensity += Math.sin(col * 3.1 + row * 2.7 + boilTick) * 0.05;
          }

          const bRow = (row + sceneVariants.ditherRowShift) & 3;
          const bCol = (col + sceneVariants.ditherColShift) & 3;
          const threshold = (BAYER_4X4[bRow][bCol] + 0.5) / 16;
          const dithered = Math.max(0, Math.min(1, intensity + (threshold - 0.5) * 0.25));
          if (dithered < 0.1) continue;

          const px = originX + col * cell;
          const py = originY + row * cell;
          const half = cell * 0.5;

          if (dithered > 0.78) {
            ctx.fillRect(px, py, cell * 0.96, cell * 0.96);
          } else if (dithered > 0.48) {
            const arm = cell * 0.92;
            const thick = Math.max(1.0, cell * 0.3);
            ctx.fillRect(px + (cell - thick) * 0.5, py + (cell - arm) * 0.5, thick, arm);
            ctx.fillRect(px + (cell - arm) * 0.5, py + (cell - thick) * 0.5, arm, thick);
          } else if (dithered > 0.24) {
            const radius = Math.max(0.3, cell * (0.2 + dithered * 0.32));
            ctx.beginPath();
            safeArc(ctx, px + half, py + half, radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const micro = Math.max(0.9, cell * 0.22);
            ctx.fillRect(px + half - micro * 0.5, py + half - micro * 0.5, micro, micro);
          }
        }
      }

      ctx.restore();
    };

    renderNowRef.current = () => renderFrame(performance.now());
    renderFrame(performance.now());

    const tick = (now) => {
      if (!animate || prefersReducedMotion || !isVisible || document.hidden) {
        rafId = null;
        return;
      }
      renderFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!animate || prefersReducedMotion || rafId !== null) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let intersectionObserver = null;
    if (animate && !prefersReducedMotion && typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (isVisible) startLoop();
          else stopLoop();
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(canvas);
    } else if (animate && !prefersReducedMotion) {
      startLoop();
    }

    let themeObserver = null;
    if (typeof MutationObserver !== 'undefined') {
      themeObserver = new MutationObserver(() => {
        syncPalette();
        renderFrame(performance.now());
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    }

    const handleVisibility = () => {
      if (document.hidden) stopLoop();
      else if (isVisible) startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stopLoop();
      if (resizeRaf !== null) {
        window.cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      themeObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      pondSimRef.current = null;
      renderNowRef.current = null;
    };
  }, [resolvedScene, uniqueInstanceSeed, printMode, width, height, bufW, bufH, fullBleed, inverted, animate]);

  const getPointerCoords = (e) => ({
    cx: Number.isFinite(e?.clientX) ? e.clientX : 0,
    cy: Number.isFinite(e?.clientY) ? e.clientY : 0,
  });

  const spawnPulseAtEvent = (e) => {
    pulseRef.current = 1;
    const sim = pondSimRef.current;
    if (sim && canvasRef.current) {
      const logW = sim.logicalW || LOGICAL_W;
      const logH = sim.logicalH || LOGICAL_H;
      const { cx, cy } = getPointerCoords(e);
      const rect = canvasRef.current.getBoundingClientRect();
      const nx = ((cx - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((cy - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      const z = zoomRef.current;
      const wx = clamp(logW * 0.5 + (nx * logW * 0.5) / z + panRef.current.x * logW * 0.5, 4, logW - 4);
      const wy = clamp(logH * 0.5 + (ny * logH * 0.5) / z + panRef.current.y * logH * 0.5, 4, logH - 4);
      sim.ripples.push({ x: wx, y: wy, age: 0, maxAge: 2.8, strength: 1.0 });
    }
    onPulse?.();
  };

  const handleWheel = (e) => {
    if (!interactive || !zoomable) return;
    // Allow pinch/Ctrl+Wheel anytime, or wheel zoom once already zoomed in so normal page scrolling isn't hijacked
    if (!e.ctrlKey && !e.metaKey && zoomRef.current <= 1.01) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.35 : -0.35;
    const next = Math.round(clamp(zoomRef.current + step, 1, 4) * 20) / 20;
    zoomRef.current = next;
    if (next <= 1.01) {
      panRef.current = { x: 0, y: 0 };
    }
    onZoomChange?.(next);
  };

  const handleDoubleClick = () => {
    if (!interactive || !zoomable) return;
    const next = zoomRef.current > 1.25 ? 1 : 2.4;
    zoomRef.current = next;
    if (next <= 1.01) {
      panRef.current = { x: 0, y: 0 };
    }
    onZoomChange?.(next);
  };

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
      style={
        zoomable && clampedControlledZoom > 1
          ? { cursor: 'grab', touchAction: 'none' }
          : undefined
      }
      onWheel={zoomable ? handleWheel : undefined}
      onDoubleClick={zoomable ? handleDoubleClick : undefined}
      onPointerMove={
        interactive
          ? (e) => {
              const { cx, cy } = getPointerCoords(e);
              const rect = e.currentTarget.getBoundingClientRect();
              pointerRef.current = {
                x: ((cx - rect.left) / Math.max(1, rect.width)) * 2 - 1,
                y: ((cy - rect.top) / Math.max(1, rect.height)) * 2 - 1,
                active: true,
              };

              if (zoomable && dragRef.current.active && zoomRef.current > 1.01) {
                const dx = cx - dragRef.current.startX;
                const dy = cy - dragRef.current.startY;
                if (Math.hypot(dx, dy) > 4) {
                  dragRef.current.moved = true;
                }
                const z = zoomRef.current;
                const maxPan = 1 - 1 / z;
                const normDx = (dx / Math.max(1, rect.width)) * (2 / z);
                const normDy = (dy / Math.max(1, rect.height)) * (2 / z);
                panRef.current = {
                  x: clamp(dragRef.current.startPanX - normDx, -maxPan, maxPan),
                  y: clamp(dragRef.current.startPanY - normDy, -maxPan, maxPan),
                };
                if (!animate) renderNowRef.current?.();
              }
            }
          : undefined
      }
      onPointerLeave={
        interactive
          ? () => {
              pointerRef.current.active = false;
              dragRef.current.active = false;
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? (e) => {
              if (zoomable && zoomRef.current > 1.01) {
                const { cx, cy } = getPointerCoords(e);
                dragRef.current = {
                  active: true,
                  moved: false,
                  startX: cx,
                  startY: cy,
                  startPanX: panRef.current.x,
                  startPanY: panRef.current.y,
                };
              } else {
                spawnPulseAtEvent(e);
              }
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (e) => {
              if (zoomable && dragRef.current.active) {
                const wasDrag = dragRef.current.moved;
                dragRef.current.active = false;
                if (!wasDrag) {
                  spawnPulseAtEvent(e);
                }
              }
            }
          : undefined
      }
    />
  );
}
