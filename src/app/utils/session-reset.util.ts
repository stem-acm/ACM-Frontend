/**
 * Sessions of the `checkin` role end every day at 12:00 AM UTC+3 (21:00 UTC), the same rule as
 * the backend: a kiosk left signed in must sign in again each day.
 */
export const CHECKIN_SESSION_RESET_UTC_OFFSET_MINUTES = 3 * 60;

const DAY_MS = 24 * 60 * 60 * 1000;
const OFFSET_MS = CHECKIN_SESSION_RESET_UTC_OFFSET_MINUTES * 60 * 1000;

/** The next daily reset of check-in sessions after `now`. */
export function nextCheckinSessionReset(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + OFFSET_MS);
  const localMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(localMidnight - OFFSET_MS + DAY_MS);
}
