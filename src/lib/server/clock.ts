// Server time. In development DEV_NOW (an ISO time) moves the app's clock so mid-challenge
// screens can be checked before the challenge starts. Ignored in production.
let devBase: number | null | undefined;
let devBootReal = 0;

export function currentTime(): number {
  if (devBase === undefined) {
    const raw = process.env.NODE_ENV !== "production" ? process.env.DEV_NOW : undefined;
    const parsed = raw ? Date.parse(raw) : NaN;
    devBase = Number.isNaN(parsed) ? null : parsed;
    devBootReal = Date.now();
  }
  return devBase === null ? Date.now() : devBase + (Date.now() - devBootReal);
}
