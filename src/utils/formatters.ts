/**
 * Shared pure formatting and date helpers used across client UI and server routes.
 */

export function formatDuration(seconds?: number | null, fallback = '0:00'): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return fallback;
  }
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats an optional positive track duration: returns `fallback` when missing or <= 0.
 */
export function formatPositiveDuration(seconds?: number | null, fallback = ''): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return fallback;
  }
  return formatDuration(seconds, fallback);
}

export function formatMoney(cents: number, currency = 'CAD'): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  return `$${(safeCents / 100).toFixed(2)} ${currency || 'CAD'}`;
}

/**
 * Returns the ISO date (YYYY-MM-DD) for the upcoming Sunday at least 6 days away
 * (used for Sunday Studio session booking lead time).
 */
export function getNextWeekSundayIso(now: Date = new Date()): string {
  const day = now.getDay();
  let daysUntilSunday = (7 - day) % 7;
  if (daysUntilSunday < 6) {
    daysUntilSunday += 7;
  }
  const target = new Date(now.getTime() + daysUntilSunday * 86400000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
