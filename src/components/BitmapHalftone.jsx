import { useEffect, useRef } from 'react';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const BUFFER_W = 92;
const BUFFER_H = 76;

const VARIANT_TO_SCENE = {
  specimen: 'bayer_book',
  broadsheet: 'bayer_broadcast',
  grid: 'bayer_monolith',
  waves: 'bayer_aperture',
};

function posMod(value, mod) {
  return ((value % mod) + mod) % mod;
}

function safeArc(ctx, x, y, radius, startAngle, endAngle, counterclockwise = false) {
  const r = Number.isFinite(radius) ? Math.max(0.1, radius) : 0.1;
  ctx.arc(x, y, r, startAngle, endAngle, counterclockwise);
}

function drawOffscreenScene(ctx, scene, phase, mx, my, seedNum, printMode) {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, BUFFER_W, BUFFER_H);

  const seedAngle = ((seedNum % 13) - 6) * 0.015;
  const blinkRaw = Math.sin(phase * 0.85 + seedNum * 0.7);
  const blinkAmt = blinkRaw > 0.92 ? (blinkRaw - 0.92) / 0.08 : 0;
  const lookX = Math.sin(phase * 0.7 + seedNum) * 2.2;
  const lookY = Math.cos(phase * 0.55 + seedNum) * 1.4;

  ctx.save();

  switch (scene) {
    case 'bayer_broadcast': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.4);
      ctx.rotate(seedAngle * 0.5);
      const grad = ctx.createLinearGradient(-32, -22, 32, 24);
      grad.addColorStop(0, '#444444');
      grad.addColorStop(0.55, '#141414');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-34, -12, 22, 28, 3);
      ctx.roundRect(12, -12, 22, 28, 3);
      ctx.fill();

      ctx.fillStyle = '#EAEAEA';
      ctx.fillRect(-30, -8, 14, 11);
      ctx.fillRect(16, -8, 14, 11);
      ctx.fillStyle = '#0F0F0F';
      ctx.fillRect(-28, -5, 10, 2);
      ctx.fillRect(-28, -1, 7, 2);
      ctx.fillRect(18, -5, 10, 2);
      ctx.fillRect(18, -1, 8, 2);

      for (let i = 0; i < 3; i += 1) {
        const radius = 6 + posMod(phase * 10 + i * 6, 18);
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
      ctx.rotate(Math.sin(phase * 0.75) * 0.025 + mx * 0.025 + seedAngle * 0.6);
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
      for (let i = 0; i < 6; i += 1) {
        const hBar = 8 + Math.abs(Math.sin(phase * 2.1 + i * 0.85 + seedNum * 0.4)) * 15;
        ctx.fillRect(-22 + i * 8, 8 - hBar, 5, hBar);
      }
      ctx.fillRect(-22, -13, 30, 3);
      break;
    }

    case 'bayer_monolith': {
      ctx.translate(46 + mx * 2, 38 + my * 1.4);
      const grad = ctx.createLinearGradient(-15, -30, 15, 30);
      grad.addColorStop(0, '#6A6A6A');
      grad.addColorStop(0.42, '#1A1A1A');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-13, -30, 26, 58, 2);
      ctx.fill();
      ctx.fillStyle = '#E8E8E8';
      ctx.fillRect(-8, -23, 4, 42);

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

      for (let i = 0; i < 4; i += 1) {
        const t = phase * 0.95 + Math.PI * 0.5 * i + seedAngle * 4;
        const ox = Math.cos(t) * 32;
        const oy = Math.sin(t) * 20;
        ctx.fillStyle = '#000000';
        ctx.fillRect(ox - 2.4, oy - 2.4, 4.8, 4.8);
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

      const radial = ctx.createRadialGradient(-3, -6, 2, 0, -4, 18);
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
        safeArc(ctx, px, -4 + py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 2; i += 1) {
        const arcR = 28 + posMod(phase * 8 + i * 5, 10);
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
      ctx.translate(46 + mx * 1.8, 40 + my * 1.3);
      // Sweeping beam
      const sweep = Math.sin(phase * 0.85 + seedNum) * 0.25 + mx * 0.2;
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

      // Tower
      const towerGrad = ctx.createLinearGradient(-10, -24, 10, 22);
      towerGrad.addColorStop(0, '#555555');
      towerGrad.addColorStop(0.6, '#181818');
      towerGrad.addColorStop(1, '#000000');
      ctx.fillStyle = towerGrad;
      ctx.beginPath();
      ctx.moveTo(-6, -18);
      ctx.lineTo(6, -18);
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

      // Sea waves
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      for (let w = 0; w < 3; w += 1) {
        const y = 20 + w * 5;
        ctx.beginPath();
        for (let x = -40; x <= 40; x += 6) {
          const wy = y + Math.sin(x * 0.16 + phase * 1.8 + w) * 2.1;
          if (x === -40) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      break;
    }

    case 'bayer_lantern': {
      ctx.translate(46 + mx * 2.1, 38 + my * 1.5);
      ctx.rotate(Math.sin(phase * 1.05 + seedNum) * 0.055 + mx * 0.04);
      // Hanging wire
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.lineTo(0, -21);
      ctx.stroke();

      // Glow rings
      for (let r = 0; r < 2; r += 1) {
        const rad = Math.max(2, 24 + Math.sin(phase * 1.6 + r * 1.5) * 3);
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        safeArc(ctx, 0, 2, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Paper lantern body
      const lGrad = ctx.createRadialGradient(-4, -2, 3, 0, 2, 21);
      lGrad.addColorStop(0, '#F5F5F5');
      lGrad.addColorStop(0.65, '#8A8A8A');
      lGrad.addColorStop(1, '#141414');
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, 18, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ribs + caps
      ctx.fillStyle = '#0D0D0D';
      ctx.fillRect(-10, -22, 20, 5);
      ctx.fillRect(-10, 21, 20, 5);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.2;
      for (let ry = -11; ry <= 14; ry += 6) {
        ctx.beginPath();
        ctx.moveTo(-17, ry);
        ctx.quadraticCurveTo(0, ry + 3, 17, ry);
        ctx.stroke();
      }
      // Tassel
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(Math.sin(phase * 2) * 3, 35);
      ctx.stroke();
      break;
    }

    case 'bayer_typewriter': {
      ctx.translate(46 + mx * 1.8, 40 + my * 1.3);
      // Sheet rising
      const pageOffset = Math.sin(phase * 1.2) * 2;
      ctx.fillStyle = '#EFEFEF';
      ctx.fillRect(-20, -30 + pageOffset, 40, 26);
      ctx.strokeStyle = '#121212';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-20, -30 + pageOffset, 40, 26);
      ctx.fillStyle = '#121212';
      for (let row = 0; row < 4; row += 1) {
        const wLine = 26 - (row === 3 ? 10 : 0);
        ctx.fillRect(-15, -24 + row * 4.5 + pageOffset, wLine, 1.8);
      }

      // Body
      const bodyGrad = ctx.createLinearGradient(-32, -6, 32, 26);
      bodyGrad.addColorStop(0, '#555555');
      bodyGrad.addColorStop(0.5, '#191919');
      bodyGrad.addColorStop(1, '#000000');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(-33, -6, 66, 30, 4);
      ctx.fill();

      // Animated key rows
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 6; c += 1) {
          const active = Math.floor(phase * 5 + seedNum) % 12 === r * 6 + c;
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
      ctx.rotate(phase * 0.45 + seedAngle * 6);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 20, 0, Math.PI * 2);
      ctx.moveTo(-25, 0);
      ctx.lineTo(25, 0);
      ctx.moveTo(0, -25);
      ctx.lineTo(0, 25);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-phase * 0.75);
      ctx.fillStyle = '#181818';
      ctx.beginPath();
      safeArc(ctx, 0, -13, 3.2, 0, Math.PI * 2);
      safeArc(ctx, 0, 13, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const coreGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
      coreGrad.addColorStop(0, '#F4F4F4');
      coreGrad.addColorStop(1, '#121212');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      safeArc(ctx, 0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bayer_clockwork': {
      ctx.translate(46 + mx * 1.8, 38 + my * 1.4);
      const faceGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 27);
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

      // Hands
      const minA = phase * 0.9 + seedNum;
      const hrA = phase * 0.15 + seedNum;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hrA) * 13, Math.sin(hrA) * 13);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(minA) * 19, Math.sin(minA) * 19);
      ctx.stroke();

      // Pendulum arc below
      const pAng = Math.sin(phase * 2.2) * 0.35;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(Math.sin(pAng) * 12, 35);
      ctx.stroke();
      break;
    }

    case 'bayer_book':
    default: {
      ctx.translate(46 + mx * 1.8, 40 + my * 1.4);
      const tilt = Math.sin(phase * 0.7) * 0.03 + mx * 0.03 + seedAngle;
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
      for (let y = -10; y <= 8; y += 4.2) {
        ctx.fillRect(-25, y, 19, 1.8);
        ctx.fillRect(6, y, 18, 1.8);
      }

      const ribbonX = Math.sin(phase * 1.9 + seedNum * 0.3) * 3.5 + mx * 2.5;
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
    for (let s = 4; s < BUFFER_H; s += 9) {
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(BUFFER_W, s);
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
  inverted = false,
  animate = true,
  interactive = true,
  className = '',
  ariaLabel = 'Animated monochrome ink illustration',
  onPulse = null,
}) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const pulseRef = useRef(1);
  const resolvedScene = scene || VARIANT_TO_SCENE[variant] || 'bayer_book';

  useEffect(() => {
    pulseRef.current = 1;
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
    bufferCanvas.width = BUFFER_W;
    bufferCanvas.height = BUFFER_H;
    const bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });
    if (!bufferCtx) return undefined;

    let paperColor = '#FAFAF7';
    let inkColor = '#0E0E0E';

    const syncPalette = () => {
      const styles = getComputedStyle(document.documentElement);
      const bgHex = styles.getPropertyValue('--surface-elevated').trim() || '#FAFAF7';
      const fgHex = styles.getPropertyValue('--primary-color').trim() || '#0E0E0E';
      paperColor = inverted ? fgHex : bgHex;
      inkColor = inverted ? bgHex : fgHex;
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect?.();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const minW = Math.max(60, Number(width) || 0);
      const minH = Math.max(60, Number(height) || 0);
      const targetW = Math.max(minW, Math.floor((rect?.width || minW) * dpr));
      const targetH = Math.max(minH, Math.floor((rect?.height || minH) * dpr));
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;
    };

    syncPalette();
    syncSize();

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncSize());
      resizeObserver.observe(canvas.parentElement ?? canvas);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const safeSeed = Math.abs(Number(seed) || 0);
    let phase = safeSeed * 0.37;
    let lastTime = performance.now();
    let smoothX = 0;
    let smoothY = 0;
    let rafId = null;
    let isVisible = true;

    const renderFrame = (now) => {
      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
      lastTime = Math.max(lastTime, now);

      if (animate && !prefersReducedMotion) {
        const rate = printMode === 'reverie' ? 0.6 : printMode === 'misprint' ? 1.28 : 1.0;
        phase += dt * rate;
      }

      pulseRef.current *= Math.exp(-dt * 2.5);
      const shock = pulseRef.current;

      const ptr = pointerRef.current;
      const targetX = ptr.active ? ptr.x : 0;
      const targetY = ptr.active ? ptr.y : 0;
      smoothX += (targetX - smoothX) * (1 - Math.exp(-dt * 7));
      smoothY += (targetY - smoothY) * (1 - Math.exp(-dt * 7));

      drawOffscreenScene(
        bufferCtx,
        resolvedScene,
        phase,
        smoothX,
        smoothY,
        safeSeed,
        printMode
      );

      const pixels = bufferCtx.getImageData(0, 0, BUFFER_W, BUFFER_H).data;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewW = Math.max(60, canvas.width / dpr);
      const viewH = Math.max(60, canvas.height / dpr);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = paperColor;
      ctx.fillRect(0, 0, viewW, viewH);

      const pad = Math.min(viewW, viewH) < 140 ? 6 : 16;
      const cell = Math.max(0.5, Math.min((viewW - pad) / BUFFER_W, (viewH - pad) / BUFFER_H));
      const originX = (viewW - BUFFER_W * cell) * 0.5;
      const originY = (viewH - BUFFER_H * cell) * 0.5;
      const boilTick = printMode === 'boil' ? Math.floor(phase * 12) : 0;

      ctx.fillStyle = inkColor;

      for (let row = 0; row < BUFFER_H; row += 1) {
        for (let col = 0; col < BUFFER_W; col += 1) {
          let intensity = 1 - pixels[(row * BUFFER_W + col) * 4] / 255;
          const nx = (col / BUFFER_W) * 2 - 1;
          const ny = (row / BUFFER_H) * 2 - 1;
          const dist = Math.hypot(nx - smoothX, ny - smoothY);

          if (ptr.active) {
            intensity += Math.sin(dist * 14 - phase * 5) * Math.exp(-dist * 2.5) * 0.16;
          }
          if (shock > 0.03) {
            const waveFront = (1 - shock) * 1.4;
            const dWave = (dist - waveFront) * 10;
            intensity += Math.exp(-(dWave * dWave)) * shock * 0.35;
          }
          if (boilTick > 0) {
            intensity += Math.sin(col * 3.1 + row * 2.7 + boilTick) * 0.05;
          }

          const threshold = (BAYER_4X4[row & 3][col & 3] + 0.5) / 16;
          const dithered = Math.max(0, Math.min(1, intensity + (threshold - 0.5) * 0.22));
          if (dithered < 0.11) continue;

          const px = originX + col * cell;
          const py = originY + row * cell;
          const half = cell * 0.5;

          if (dithered > 0.85) {
            ctx.fillRect(px, py, cell * 0.95, cell * 0.95);
          } else if (dithered > 0.54) {
            const arm = cell * 0.92;
            const thick = Math.max(1.05, cell * 0.32);
            ctx.fillRect(px + (cell - thick) * 0.5, py + (cell - arm) * 0.5, thick, arm);
            ctx.fillRect(px + (cell - arm) * 0.5, py + (cell - thick) * 0.5, arm, thick);
          } else if (dithered > 0.28) {
            const radius = Math.max(0.3, cell * (0.2 + dithered * 0.34));
            ctx.beginPath();
            safeArc(ctx, px + half, py + half, radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const micro = Math.max(1.0, cell * 0.22);
            ctx.fillRect(px + half - micro * 0.5, py + half - micro * 0.5, micro, micro);
          }
        }
      }

      ctx.restore();
    };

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
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      themeObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [resolvedScene, seed, printMode, width, height, inverted, animate]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
      onPointerMove={
        interactive
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              pointerRef.current = {
                x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
                y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1,
                active: true,
              };
            }
          : undefined
      }
      onPointerLeave={
        interactive
          ? () => {
              pointerRef.current.active = false;
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? () => {
              pulseRef.current = 1;
              onPulse?.();
            }
          : undefined
      }
    />
  );
}
