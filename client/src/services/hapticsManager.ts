import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Unified haptic feedback wrapper for Android (Capacitor) with web vibration fallback.
 */
class HapticsManager {
  private readonly isNative = Capacitor.isNativePlatform();

  async shakeTick(): Promise<void> {
    if (this.isNative) {
      await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(12);
    }
  }

  async chitToss(): Promise<void> {
    if (this.isNative) {
      await Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(25);
    }
  }

  async chitUnfold(): Promise<void> {
    if (this.isNative) {
      await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(15);
    }
  }

  async shotImpact(): Promise<void> {
    if (this.isNative) {
      await Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([40, 20, 60]);
    }
  }

  async success(): Promise<void> {
    if (this.isNative) {
      await Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
    }
  }

  async error(): Promise<void> {
    if (this.isNative) {
      await Haptics.notification({ type: NotificationType.Error }).catch(() => undefined);
    }
  }
}

export const hapticsManager = new HapticsManager();
