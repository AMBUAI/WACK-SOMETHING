/**
 * Pure crop maths for turning any gallery photo into a square mole face.
 *
 * The crop viewport is a square of `viewport` CSS pixels. The image is drawn
 * scaled by `scale` and panned by (offsetX, offsetY) in viewport pixels.
 * Because `scale` is always clamped to at least "cover", the source rectangle
 * can never leave the image bounds.
 */

export interface CropSource {
  readonly width: number;
  readonly height: number;
}

export interface CropTransform {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface CropRect {
  readonly sx: number;
  readonly sy: number;
  readonly size: number;
}

/** Smallest scale that still covers a `viewport` square with the whole image. */
export function minCoverScale(source: CropSource, viewport: number): number {
  if (source.width <= 0 || source.height <= 0) return 1;
  return viewport / Math.min(source.width, source.height);
}

export const MAX_ZOOM_FACTOR = 3;

export function clampScale(source: CropSource, viewport: number, scale: number): number {
  const min = minCoverScale(source, viewport);
  return Math.min(min * MAX_ZOOM_FACTOR, Math.max(min, scale));
}

/**
 * Clamps a pan offset so the (scaled) image always covers the viewport.
 * Returns offsets in viewport pixels.
 */
export function clampOffset(
  source: CropSource,
  viewport: number,
  scale: number,
  offsetX: number,
  offsetY: number,
): { offsetX: number; offsetY: number } {
  const drawnW = source.width * scale;
  const drawnH = source.height * scale;
  const maxX = Math.max(0, (drawnW - viewport) / 2);
  const maxY = Math.max(0, (drawnH - viewport) / 2);
  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)),
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)),
  };
}

/**
 * Square source rectangle (in image pixels) that ends up as the mole face.
 * `size` is the source square edge in image pixels.
 */
export function computeCropRect(
  source: CropSource,
  viewport: number,
  transform: CropTransform,
): CropRect {
  const scale = clampScale(source, viewport, transform.scale);
  const { offsetX, offsetY } = clampOffset(
    source,
    viewport,
    scale,
    transform.offsetX,
    transform.offsetY,
  );

  const size = Math.min(viewport / scale, source.width, source.height);
  const centerX = source.width / 2 - offsetX / scale;
  const centerY = source.height / 2 - offsetY / scale;

  const sx = Math.min(Math.max(0, centerX - size / 2), Math.max(0, source.width - size));
  const sy = Math.min(Math.max(0, centerY - size / 2), Math.max(0, source.height - size));

  return { sx, sy, size };
}

/** Output size of the stored mole face (square, keeps memory small). */
export const MOLE_OUTPUT_SIZE = 320;

/** Size of the on-screen square crop viewport, in CSS pixels. */
export const CROP_VIEWPORT_SIZE = 280;

/** Rejects anything that is not a usable local image data URL. */
export function isValidImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 64 &&
    /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,/i.test(value)
  );
}
