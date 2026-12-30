export interface MotionSample {
  x: number;
  y: number;
  z: number;
  /** True when linear acceleration exceeds shake deadzone */
  isShaking: boolean;
  /** Normalized shake magnitude 0..1 (strictly 0 when holding still) */
  intensity: number;
}

type MotionCallback = (sample: MotionSample) => void;

const GRAVITY_ALPHA = 0.72;
const SHAKE_DEADZONE = 0.85;
const SHAKE_FULL_SCALE = 6.2;

/**
 * Low-latency accelerometer reader using DeviceMotionEvent with gravity filter.
 * Strictly 0 when held still (no fake auto-shake), snappy response on real wrist shakes.
 */
class MotionManager {
  private webListener: ((event: DeviceMotionEvent) => void) | null = null;
  private gravity = { x: 0, y: 0, z: 0 };
  private gravityInitialized = false;

  async start(onSample: MotionCallback): Promise<void> {
    this.stop();
    this.gravityInitialized = false;

    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      return;
    }

    const dmEvent = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dmEvent.requestPermission === 'function') {
      try {
        const perm = await dmEvent.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }

    this.webListener = (event: DeviceMotionEvent) => {
      const lin = event.acceleration;
      const withG = event.accelerationIncludingGravity;

      let ax = 0;
      let ay = 0;
      let az = 0;

      const hasCleanLinear =
        lin &&
        (lin.x !== null || lin.y !== null || lin.z !== null) &&
        Math.hypot(lin.x ?? 0, lin.y ?? 0, lin.z ?? 0) > 0.001;

      if (hasCleanLinear && lin) {
        ax = lin.x ?? 0;
        ay = lin.y ?? 0;
        az = lin.z ?? 0;
      } else if (withG) {
        const gx = withG.x ?? 0;
        const gy = withG.y ?? 0;
        const gz = withG.z ?? 0;
        if (!this.gravityInitialized) {
          this.gravity = { x: gx, y: gy, z: gz };
          this.gravityInitialized = true;
          return;
        }
        this.gravity.x = GRAVITY_ALPHA * this.gravity.x + (1 - GRAVITY_ALPHA) * gx;
        this.gravity.y = GRAVITY_ALPHA * this.gravity.y + (1 - GRAVITY_ALPHA) * gy;
        this.gravity.z = GRAVITY_ALPHA * this.gravity.z + (1 - GRAVITY_ALPHA) * gz;
        ax = gx - this.gravity.x;
        ay = gy - this.gravity.y;
        az = gz - this.gravity.z;
      } else {
        return;
      }

      const mag = Math.hypot(ax, ay, az);
      if (mag <= SHAKE_DEADZONE) {
        onSample({ x: 0, y: 0, z: 0, isShaking: false, intensity: 0 });
        return;
      }

      const intensity = Math.min(1, (mag - SHAKE_DEADZONE) / SHAKE_FULL_SCALE);
      onSample({ x: ax, y: ay, z: az, isShaking: true, intensity });
    };

    window.addEventListener('devicemotion', this.webListener);
  }

  stop(): void {
    if (this.webListener && typeof window !== 'undefined') {
      window.removeEventListener('devicemotion', this.webListener);
      this.webListener = null;
    }
    this.gravityInitialized = false;
  }
}

export const motionManager = new MotionManager();
