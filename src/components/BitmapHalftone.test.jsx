import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import BitmapHalftone from './BitmapHalftone';
import { allocateUniqueBitmapSeed } from '../services/bitmapCatalogService';

const ALL_SCENES = [
  'bayer_broadcast',
  'bayer_telemetry',
  'bayer_monolith',
  'bayer_aperture',
  'bayer_lighthouse',
  'bayer_lantern',
  'bayer_typewriter',
  'bayer_pond',
  'bayer_astrolabe',
  'bayer_clockwork',
  'bayer_book',
  'bayer_rain_window',
  'bayer_flock',
  'bayer_terraces',
];

function createStrict2dContext(arcSpy) {
  const gradStub = { addColorStop: vi.fn() };
  return {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    roundRect: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    createLinearGradient: vi.fn(() => gradStub),
    createRadialGradient: vi.fn(() => gradStub),
    getImageData: vi.fn((_x, _y, w, h) => ({
      data: new Uint8ClampedArray(w * h * 4).fill(110),
    })),
    arc: vi.fn((x, y, radius, startAngle, endAngle, counterclockwise) => {
      if (!Number.isFinite(radius) || radius <= 0) {
        throw new DOMException(
          `Failed to execute 'arc' on 'CanvasRenderingContext2D': The radius provided (${radius}) is negative.`,
          'IndexSizeError'
        );
      }
      arcSpy(x, y, radius, startAngle, endAngle, counterclockwise);
    }),
  };
}

describe('BitmapHalftone canvas geometry safety', () => {
  const originalUserAgent = navigator.userAgent;
  let arcCalls;
  let ctxSpy;

  beforeEach(() => {
    arcCalls = [];
    Object.defineProperty(window.navigator, 'userAgent', {
      value: 'mockpoet-test-browser',
      configurable: true,
    });
    ctxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() =>
      createStrict2dContext((...args) => arcCalls.push(args))
    );
  });

  afterEach(() => {
    ctxSpy.mockRestore();
    Object.defineProperty(window.navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
    });
  });

  it('renders all 14 scenes including Courtyard Pond with negative seeds and zero dimensions without negative arc radius', () => {
    for (const scene of ALL_SCENES) {
      const { container, unmount } = render(
        <BitmapHalftone
          scene={scene}
          seed={-4521}
          printMode="crisp"
          width={0}
          height={0}
          animate={false}
        />
      );
      const canvas = container.querySelector('canvas');
      expect(canvas).toBeTruthy();
      expect(canvas.width).toBeGreaterThanOrEqual(60);
      expect(canvas.height).toBeGreaterThanOrEqual(60);
      unmount();
    }

    expect(arcCalls.length).toBeGreaterThan(0);
    for (const call of arcCalls) {
      expect(call[2]).toBeGreaterThan(0);
    }
  });

  it('handles boil/misprint modes, pointer events, and pulse without throwing IndexSizeError', () => {
    const onPulse = vi.fn();
    const { container } = render(
      <BitmapHalftone
        scene="bayer_broadcast"
        seed={-17}
        printMode="boil"
        width={360}
        height={240}
        animate={false}
        onPulse={onPulse}
      />
    );
    const canvas = container.querySelector('canvas');
    fireEvent.pointerMove(canvas, { clientX: 40, clientY: 30 });
    fireEvent.pointerDown(canvas);
    fireEvent.pointerLeave(canvas);

    expect(onPulse).toHaveBeenCalledTimes(1);
    for (const call of arcCalls) {
      expect(call[2]).toBeGreaterThan(0);
    }
  });

  it('supports pond zoom, double-click toggle, wheel zoom, and pan without breaking geometry', () => {
    const onZoomChange = vi.fn();
    const onPulse = vi.fn();
    const { container } = render(
      <BitmapHalftone
        scene="bayer_pond"
        seed={4242}
        width={560}
        height={340}
        bufferWidth={132}
        bufferHeight={82}
        zoomable={true}
        zoom={2.4}
        onZoomChange={onZoomChange}
        onPulse={onPulse}
        animate={false}
      />
    );
    const canvas = container.querySelector('canvas');
    const makePointerEvt = (type, clientX, clientY) =>
      Object.assign(new Event(type, { bubbles: true }), { clientX, clientY });

    fireEvent(canvas, makePointerEvt('pointerdown', 120, 90));
    fireEvent(canvas, makePointerEvt('pointermove', 150, 110));
    fireEvent(canvas, makePointerEvt('pointerup', 150, 110));
    expect(onPulse).not.toHaveBeenCalled();

    // Quick tap without dragging still spawns a ripple
    fireEvent(canvas, makePointerEvt('pointerdown', 120, 90));
    fireEvent(canvas, makePointerEvt('pointerup', 120, 90));
    expect(onPulse).toHaveBeenCalledTimes(1);

    fireEvent.wheel(canvas, { deltaY: -120 });
    expect(onZoomChange).toHaveBeenCalled();

    fireEvent.doubleClick(canvas);
    expect(onZoomChange).toHaveBeenCalledWith(1);
  });

  it('renders fullBleed wide bottom pond safely without negative radii', () => {
    const { container } = render(
      <BitmapHalftone
        scene="bayer_pond"
        seed={9876}
        fullBleed={true}
        zoomable={true}
        zoom={1.5}
        width={1280}
        height={220}
        animate={false}
      />
    );
    const canvas = container.querySelector('canvas');
    expect(canvas).toBeTruthy();
    expect(canvas.width).toBeGreaterThanOrEqual(1280);
    for (const call of arcCalls) {
      expect(call[2]).toBeGreaterThan(0);
    }
  });

  it('allocates strictly unique non-repeating bitmap seeds across rapid invocations', () => {
    const seen = new Set();
    for (let i = 0; i < 150; i += 1) {
      const s = allocateUniqueBitmapSeed(42);
      expect(Number.isInteger(s)).toBe(true);
      expect(seen.has(s)).toBe(false);
      seen.add(s);
    }
    expect(seen.size).toBe(150);
  });

  it('does not inflate canvas size recursively under high-DPR ResizeObserver updates', () => {
    const originalDpr = window.devicePixelRatio;
    const originalRO = window.ResizeObserver;
    const originalRaf = window.requestAnimationFrame;
    const originalCancelRaf = window.cancelAnimationFrame;

    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
    let observerCb = null;
    window.ResizeObserver = class MockRO {
      constructor(cb) {
        observerCb = cb;
      }
      observe() {}
      disconnect() {}
    };
    window.requestAnimationFrame = (cb) => {
      cb(performance.now());
      return 1;
    };
    window.cancelAnimationFrame = vi.fn();

    try {
      const { container } = render(
        <BitmapHalftone
          scene="bayer_book"
          seed={123}
          width={420}
          height={230}
          animate={false}
        />
      );
      const canvas = container.querySelector('canvas');
      canvas.getBoundingClientRect = () => ({ width: 420, height: 224 });

      observerCb?.([]);
      const firstWidth = canvas.width;
      const firstHeight = canvas.height;

      // Subsequent observer callback with the same CSS box (< 2px change) must be a no-op
      observerCb?.([]);
      expect(canvas.width).toBe(firstWidth);
      expect(canvas.height).toBe(firstHeight);
      expect(firstHeight).toBe(448);
    } finally {
      Object.defineProperty(window, 'devicePixelRatio', { value: originalDpr, configurable: true });
      window.ResizeObserver = originalRO;
      window.requestAnimationFrame = originalRaf;
      window.cancelAnimationFrame = originalCancelRaf;
    }
  });
});
