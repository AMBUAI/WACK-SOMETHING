import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './Button';
import { useElementSize } from '../hooks/useElementSize';
import {
  clampOffset,
  clampScale,
  computeCropRect,
  CROP_VIEWPORT_SIZE,
  MAX_ZOOM_FACTOR,
  minCoverScale,
} from '../game/crop';
import { decodeImageFromDataUrl, encodeMoleFace, PhotoError } from '../native/photo';
import type { DecodedImage } from '../native/photo';

interface CropDialogProps {
  /** Raw picked photo (data URL). */
  photo: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

interface Point {
  x: number;
  y: number;
}

interface Gesture {
  startDist: number;
  startScale: number;
  startOffset: Point;
  startCenter: Point;
}

/**
 * Square/circular crop step: drag to reposition, pinch or slide to zoom.
 * Runs fully on-device; the result is a 320x320 image data URL.
 */
export function CropDialog({ photo, onCancel, onConfirm }: CropDialogProps) {
  const { ref: frameRef, size } = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const viewport = size.width > 40 ? size.width : CROP_VIEWPORT_SIZE;

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);

  // Decode the picked photo once.
  useEffect(() => {
    let cancelled = false;
    setDecoded(null);
    setError(null);

    decodeImageFromDataUrl(photo)
      .then((image) => {
        if (cancelled) {
          image.release();
          return;
        }
        setDecoded(image);
        setScale(minCoverScale(image, viewport));
        setOffset({ x: 0, y: 0 });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof PhotoError ? err.message : 'That image could not be opened.');
      });

    return () => {
      cancelled = true;
    };
    // Re-running on viewport changes would reset the gesture, so only the photo matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  useEffect(() => () => decoded?.release(), [decoded]);

  const minScale = useMemo(
    () => (decoded ? minCoverScale(decoded, viewport) : 1),
    [decoded, viewport],
  );

  const safeOffset = useMemo<{ offsetX: number; offsetY: number }>(() => {
    if (!decoded) return { offsetX: 0, offsetY: 0 };
    return clampOffset(decoded, viewport, scale, offset.x, offset.y);
  }, [decoded, viewport, scale, offset]);

  const zoomFactor = minScale > 0 ? scale / minScale : 1;

  // Paint the preview.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(viewport * dpr);
    if (canvas.width !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewport, viewport);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const drawnW = decoded.width * scale;
    const drawnH = decoded.height * scale;
    const dx = (viewport - drawnW) / 2 + safeOffset.offsetX;
    const dy = (viewport - drawnH) / 2 + safeOffset.offsetY;
    ctx.drawImage(decoded.source, dx, dy, drawnW, drawnH);
  }, [decoded, viewport, scale, safeOffset]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!decoded) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pointers.current.size === 2) {
        const [a, b] = Array.from(pointers.current.values());
        gesture.current = {
          startDist: Math.hypot(a.x - b.x, a.y - b.y),
          startScale: scale,
          startOffset: { x: safeOffset.offsetX, y: safeOffset.offsetY },
          startCenter: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        };
      } else {
        gesture.current = {
          startDist: 0,
          startScale: scale,
          startOffset: { x: safeOffset.offsetX, y: safeOffset.offsetY },
          startCenter: { x: event.clientX, y: event.clientY },
        };
      }
    },
    [decoded, scale, safeOffset],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!decoded || !pointers.current.has(event.pointerId) || !gesture.current) return;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const g = gesture.current;

      if (pointers.current.size >= 2) {
        const [a, b] = Array.from(pointers.current.values());
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const nextScale = clampScale(decoded, viewport, g.startScale * (dist / Math.max(1, g.startDist)));
        setScale(nextScale);
        return;
      }

      setOffset({
        x: g.startOffset.x + (event.clientX - g.startCenter.x),
        y: g.startOffset.y + (event.clientY - g.startCenter.y),
      });
    },
    [decoded, viewport],
  );

  const endPointer = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  }, []);

  const handleConfirm = useCallback(() => {
    if (!decoded || busy) return;
    setBusy(true);
    try {
      const rect = computeCropRect(decoded, viewport, {
        scale,
        offsetX: safeOffset.offsetX,
        offsetY: safeOffset.offsetY,
      });
      const dataUrl = encodeMoleFace(decoded, rect);
      onConfirm(dataUrl);
    } catch (err) {
      setError(err instanceof PhotoError ? err.message : 'The cropped image could not be created.');
      setBusy(false);
    }
  }, [busy, decoded, onConfirm, safeOffset, scale, viewport]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Crop your mole photo">
      <div className="modal">
        <h3 className="modal__title">Crop the mole</h3>
        <p className="modal__body">Drag to move, pinch or use the slider to zoom.</p>

        <div className="crop-stage">
          <div
            ref={frameRef}
            className="crop-frame"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
          >
            <canvas ref={canvasRef} className="crop-canvas" />
            {decoded && !error ? <div className="crop-mask" /> : null}
            {decoded && !error ? <div className="crop-guides" /> : null}
          </div>

          <label className="crop-zoom">
            <span>Zoom</span>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM_FACTOR}
              step={0.01}
              value={Math.min(MAX_ZOOM_FACTOR, Math.max(1, zoomFactor))}
              disabled={!decoded}
              onChange={(event) => {
                if (!decoded) return;
                setScale(clampScale(decoded, viewport, minScale * Number(event.target.value)));
              }}
            />
          </label>

          {error ? <p className="note">{error}</p> : null}
        </div>

        <div className="modal__actions modal__actions--split" style={{ marginTop: 16 }}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="secondary" disabled={!decoded || busy || !!error} onClick={handleConfirm}>
            Use photo
          </Button>
        </div>

        <p className="note" style={{ marginTop: 12 }}>
          Your photo stays on this device. It is never uploaded anywhere.
        </p>
      </div>
    </div>
  );
}
