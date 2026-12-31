/**
 * Keeps a 3D view smooth on a slow graphics card: when pictures take too long it goes one step down, first to fewer
 * pixels, then to a plainer picture without glow. When there is time again it tries one step up, and waits longer
 * each time that was too much.
 */
const STEPS = [{ scale: 1, full: true }, { scale: 0.8, full: true }, { scale: 0.66, full: true }, { scale: 0.66, full: false }, { scale: 0.5, full: false }] as const;
export class Pace {
  private at = 0; private mean = 0.016; private frames = 0; private wait = 600;
  get scale(): number { return STEPS[this.at]!.scale; }
  get full(): boolean { return STEPS[this.at]!.full; }
  /** After every picture, with the seconds since the last one. True when the size of the picture changed. */
  took(dt: number): boolean {
    if (++this.frames < 20) return false; // the first ones also build shapes and shaders
    this.mean = this.mean * 0.95 + Math.min(dt, 0.1) * 0.05;
    if (this.mean > 0.03 && this.at < STEPS.length - 1) { this.at++; if (this.up) this.wait *= 2; return this.anew(false); }
    if (this.mean < 0.0185 && this.at > 0 && this.frames > this.wait) { this.at--; return this.anew(true); }
    return false;
  }
  private up = false;
  private anew(up: boolean): boolean { this.up = up; this.frames = 0; this.mean = 0.02; return true; }
}
