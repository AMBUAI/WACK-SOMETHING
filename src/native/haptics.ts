import { Capacitor } from '@capacitor/core';

export type HapticKind = 'hit' | 'miss' | 'ui' | 'gameover';

/** Short vibration patterns used on web / when the native plugin is unavailable. */
const WEB_PATTERNS: Record<HapticKind, number | number[]> = {
  hit: 18,
  miss: 8,
  ui: 10,
  gameover: [40, 60, 40, 60, 90],
};

function webVibrate(kind: HapticKind): void {
  try {
    navigator.vibrate?.(WEB_PATTERNS[kind]);
  } catch {
    /* unsupported — silently ignore */
  }
}

export function vibrationSupported(): boolean {
  if (isNative()) return true;
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function haptic(kind: HapticKind, enabled: boolean): Promise<void> {
  if (!enabled) return;

  if (!isNative()) {
    webVibrate(kind);
    return;
  }

  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'gameover') {
      await Haptics.notification({ type: NotificationType.Success });
      return;
    }
    await Haptics.impact({
      style: kind === 'hit' ? ImpactStyle.Medium : kind === 'ui' ? ImpactStyle.Light : ImpactStyle.Light,
    });
  } catch {
    webVibrate(kind);
  }
}
