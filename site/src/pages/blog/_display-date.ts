/** "2026-09-01" as "September 1, 2026". The underscore keeps this out of the routes. */
export function displayDate(isoDate: string): string {
  // Read as UTC and shown as UTC, so the build machine's clock cannot move the day.
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
