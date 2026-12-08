import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import BitmapHalftone from './BitmapHalftone';

const ALL_SCENES = [
  'bayer_broadcast',
  'bayer_telemetry',
  'bayer_monolith',
  'bayer_aperture',
  'bayer_lighthouse',
  'bayer_lantern',
  'bayer_typewriter',
  'bayer_astrolabe',
  'bayer_clockwork',
  'bayer_book',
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

  it('renders all 10 bayer scenes with negative seeds and zero dimensions without negative arc radius', () => {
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
});
