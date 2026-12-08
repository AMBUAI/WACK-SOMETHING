import { describe, expect, it } from 'vitest';
import {
  CROP_VIEWPORT_SIZE,
  MAX_ZOOM_FACTOR,
  clampOffset,
  clampScale,
  computeCropRect,
  isValidImageDataUrl,
  minCoverScale,
} from './crop';

const VIEWPORT = CROP_VIEWPORT_SIZE;
const landscape = { width: 4000, height: 3000 };
const portrait = { width: 1200, height: 2400 };
const square = { width: 800, height: 800 };

describe('zoom limits', () => {
  it('covers the square viewport for any aspect ratio', () => {
    // The shorter edge must exactly fill the viewport.
    expect(minCoverScale(landscape, VIEWPORT) * landscape.height).toBeCloseTo(VIEWPORT, 6);
    expect(minCoverScale(portrait, VIEWPORT) * portrait.width).toBeCloseTo(VIEWPORT, 6);
    expect(minCoverScale(square, VIEWPORT) * square.width).toBeCloseTo(VIEWPORT, 6);
  });

  it('clamps zoom between 1x and 3x of the cover scale', () => {
    const min = minCoverScale(landscape, VIEWPORT);
    expect(clampScale(landscape, VIEWPORT, min / 4)).toBeCloseTo(min, 6);
    expect(clampScale(landscape, VIEWPORT, min * 10)).toBeCloseTo(min * MAX_ZOOM_FACTOR, 6);
    expect(clampScale(landscape, VIEWPORT, min * 2)).toBeCloseTo(min * 2, 6);
  });

  it('survives degenerate image sizes', () => {
    expect(minCoverScale({ width: 0, height: 0 }, VIEWPORT)).toBe(1);
  });
});

describe('panning', () => {
  it('keeps the image covering the viewport', () => {
    const scale = minCoverScale(landscape, VIEWPORT);
    const drawnW = landscape.width * scale;
    const drawnH = landscape.height * scale;
    const maxX = (drawnW - VIEWPORT) / 2;
    const maxY = (drawnH - VIEWPORT) / 2;

    const clamped = clampOffset(landscape, VIEWPORT, scale, 99999, -99999);
    expect(Math.abs(clamped.offsetX)).toBeLessThanOrEqual(maxX + 1e-6);
    expect(Math.abs(clamped.offsetY)).toBeLessThanOrEqual(maxY + 1e-6);
    expect(clamped.offsetY).toBeCloseTo(-maxY, 6);
  });

  it('cannot pan along an axis that exactly fits', () => {
    const scale = minCoverScale(square, VIEWPORT);
    const clamped = clampOffset(square, VIEWPORT, scale, 200, 200);
    expect(clamped.offsetX).toBe(0);
    expect(clamped.offsetY).toBe(0);
  });
});

describe('crop rectangle', () => {
  const cases = [
    { name: 'landscape', source: landscape },
    { name: 'portrait', source: portrait },
    { name: 'square', source: square },
  ];

  for (const { name, source } of cases) {
    it(`is a square fully inside the ${name} source`, () => {
      const scale = minCoverScale(source, VIEWPORT);
      for (const offsetX of [-5000, -40, 0, 40, 5000]) {
        for (const offsetY of [-5000, -40, 0, 40, 5000]) {
          const rect = computeCropRect(source, VIEWPORT, { scale, offsetX, offsetY });
          expect(rect.size).toBeGreaterThan(0);
          expect(rect.sx).toBeGreaterThanOrEqual(0);
          expect(rect.sy).toBeGreaterThanOrEqual(0);
          expect(rect.sx + rect.size).toBeLessThanOrEqual(source.width + 1e-6);
          expect(rect.sy + rect.size).toBeLessThanOrEqual(source.height + 1e-6);
        }
      }
    });
  }

  it('returns the short edge as the crop size at minimum zoom', () => {
    const rect = computeCropRect(landscape, VIEWPORT, {
      scale: minCoverScale(landscape, VIEWPORT),
      offsetX: 0,
      offsetY: 0,
    });
    expect(rect.size).toBeCloseTo(landscape.height, 4);
    // Centred by default.
    expect(rect.sx).toBeCloseTo((landscape.width - landscape.height) / 2, 4);
    expect(rect.sy).toBeCloseTo(0, 4);
  });

  it('shrinks the crop window when zoomed in', () => {
    const min = minCoverScale(landscape, VIEWPORT);
    const wide = computeCropRect(landscape, VIEWPORT, { scale: min, offsetX: 0, offsetY: 0 });
    const zoomed = computeCropRect(landscape, VIEWPORT, {
      scale: min * MAX_ZOOM_FACTOR,
      offsetX: 0,
      offsetY: 0,
    });
    expect(zoomed.size).toBeLessThan(wide.size);
    expect(zoomed.size).toBeCloseTo(wide.size / MAX_ZOOM_FACTOR, 4);
  });

  it('follows the pan direction', () => {
    const min = minCoverScale(landscape, VIEWPORT);
    const right = computeCropRect(landscape, VIEWPORT, { scale: min, offsetX: -200, offsetY: 0 });
    const left = computeCropRect(landscape, VIEWPORT, { scale: min, offsetX: 200, offsetY: 0 });
    expect(right.sx).toBeGreaterThan(left.sx);
  });
});

describe('stored image validation', () => {
  const good = `data:image/jpeg;base64,${'A'.repeat(80)}`;

  it('accepts real image data URLs', () => {
    expect(isValidImageDataUrl(good)).toBe(true);
    expect(isValidImageDataUrl(`data:image/png;base64,${'B'.repeat(80)}`)).toBe(true);
    expect(isValidImageDataUrl(`data:image/webp;base64,${'C'.repeat(80)}`)).toBe(true);
  });

  it('rejects blank, truncated or non-image values', () => {
    expect(isValidImageDataUrl(null)).toBe(false);
    expect(isValidImageDataUrl(undefined)).toBe(false);
    expect(isValidImageDataUrl('')).toBe(false);
    expect(isValidImageDataUrl('data:image/jpeg;base64,short')).toBe(false);
    expect(isValidImageDataUrl(`data:text/html;base64,${'A'.repeat(80)}`)).toBe(false);
    expect(isValidImageDataUrl(`https://example.com/photo.jpg?${'A'.repeat(80)}`)).toBe(false);
    expect(isValidImageDataUrl(42 as unknown)).toBe(false);
  });
});
