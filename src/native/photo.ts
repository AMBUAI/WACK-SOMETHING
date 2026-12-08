/**
 * Photo picking + on-device cropping/encoding.
 * Everything stays on the device — no uploads, no network calls.
 */

import { MOLE_OUTPUT_SIZE } from '../game/crop';

export class PhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoError';
  }
}

export type DrawableSource = HTMLImageElement | ImageBitmap;

export interface DecodedImage {
  source: DrawableSource;
  width: number;
  height: number;
  release(): void;
}

/** Photos are downscaled immediately so huge camera shots never blow up memory. */
export const MAX_SOURCE_EDGE = 1600;

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

function isCancelError(error: unknown): boolean {
  const message = String((error as { message?: string })?.message ?? error ?? '').toLowerCase();
  return message.includes('cancel') || message.includes('dismiss') || message.includes('abort');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] ?? 'image/jpeg';
  const binary = atob(payload ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/**
 * Opens the Android photo picker / gallery.
 * Resolves with a data URL, or null when the player cancels.
 * Throws PhotoError for permission problems or unusable files.
 */
export async function pickPhotoFromDevice(): Promise<string | null> {
  const fromPlugin = await pickWithCapacitorCamera();
  if (fromPlugin !== undefined) return fromPlugin;
  return pickWithFileInput();
}

/** undefined = plugin unavailable, fall back to the DOM picker. */
async function pickWithCapacitorCamera(): Promise<string | null | undefined> {
  try {
    const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
    const photo = await Camera.getPhoto({
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Photos,
      quality: 92,
      correctOrientation: true,
      width: MAX_SOURCE_EDGE,
      promptLabelHeader: 'Choose a photo',
      promptLabelPhoto: 'From gallery',
      promptLabelPicture: 'Take a picture',
      promptLabelCancel: 'Cancel',
    });

    if (!photo || !photo.dataUrl) return null; // cancelled
    return photo.dataUrl;
  } catch (error) {
    if (isCancelError(error)) return null;
    const message = String((error as { message?: string })?.message ?? error ?? '').toLowerCase();
    if (message.includes('denied') || message.includes('permission')) {
      throw new PhotoError('Photo access was denied. Enable gallery permission in Android settings.');
    }
    // Plugin missing (desktop browser) or unsupported — use the DOM picker.
    return undefined;
  }
}

function pickWithFileInput(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = `${ACCEPTED_TYPES.join(',')},image/*`;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);

    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      input.remove();
      fn();
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(() => resolve(null));
        return;
      }
      if (file.type && !file.type.startsWith('image/')) {
        finish(() => reject(new PhotoError('That file is not an image. Pick a JPEG, PNG or WebP photo.')));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        finish(() => (result ? resolve(result) : reject(new PhotoError('That image could not be read.'))));
      };
      reader.onerror = () => finish(() => reject(new PhotoError('That image could not be read.')));
      reader.readAsDataURL(file);
    });

    // Cancel detection: 'cancel' where supported, window focus as a fallback.
    input.addEventListener('cancel', () => finish(() => resolve(null)));
    window.addEventListener(
      'focus',
      () => {
        window.setTimeout(() => {
          if (!input.files || input.files.length === 0) finish(() => resolve(null));
        }, 500);
      },
      { once: true },
    );

    input.click();
  });
}

/** Decodes + downscales a picked photo, and validates that it really is an image. */
export async function decodeImageFromDataUrl(dataUrl: string): Promise<DecodedImage> {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new PhotoError('That file is not a supported image.');
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const blob = dataUrlToBlob(dataUrl);
      const probe = await createImageBitmap(blob);
      const longest = Math.max(probe.width, probe.height);
      if (longest <= MAX_SOURCE_EDGE) {
        return {
          source: probe,
          width: probe.width,
          height: probe.height,
          release: () => probe.close(),
        };
      }
      const scale = MAX_SOURCE_EDGE / longest;
      const resized = await createImageBitmap(blob, {
        resizeWidth: Math.round(probe.width * scale),
        resizeHeight: Math.round(probe.height * scale),
        resizeQuality: 'high',
      });
      probe.close();
      return {
        source: resized,
        width: resized.width,
        height: resized.height,
        release: () => resized.close(),
      };
    } catch {
      // fall through to the <img> decoder
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new PhotoError('That image appears to be empty or damaged.'));
        return;
      }
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release: () => {
          image.src = '';
        },
      });
    };
    image.onerror = () => reject(new PhotoError('That image format is not supported on this device.'));
    image.src = dataUrl;
  });
}

let cachedMime: string | null = null;

/** WebP where supported (smaller files), JPEG otherwise. */
export function preferredOutputMime(): string {
  if (cachedMime) return cachedMime;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const webp = probe.toDataURL('image/webp').startsWith('data:image/webp');
    cachedMime = webp ? 'image/webp' : 'image/jpeg';
  } catch {
    cachedMime = 'image/jpeg';
  }
  return cachedMime;
}

/**
 * Draws the crop selection into a small square canvas and returns a data URL.
 * `rect` is in source-image pixels, `viewport` the on-screen crop square size.
 */
export function encodeMoleFace(
  decoded: DecodedImage,
  rect: { sx: number; sy: number; size: number },
  outSize: number = MOLE_OUTPUT_SIZE,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('This device could not process the image.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outSize, outSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(decoded.source, rect.sx, rect.sy, rect.size, rect.size, 0, 0, outSize, outSize);

  const dataUrl = canvas.toDataURL(preferredOutputMime(), 0.85);
  if (!dataUrl.startsWith('data:image/')) {
    throw new PhotoError('The cropped image could not be created.');
  }
  return dataUrl;
}
