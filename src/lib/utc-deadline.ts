/**
 * Parse a deadline the visitor typed against a field that says UTC.
 *
 * `Date.parse("2026-12-05T12:00")` reads a zone-less timestamp as LOCAL time,
 * so a visitor in EST typing a UTC deadline silently got a verdict five hours
 * off — close enough to flip a verdict near the deadline. We parse the input
 * as UTC explicitly and reject anything we cannot read.
 */
export function parseUtcDeadline(input: string): number | null {
  const text = input.trim();
  if (!text) return null;

  // Already carries a zone (Z or ±HH:MM): Date.parse is correct as-is.
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const parsed = Date.parse(text);
    return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
  }

  // "YYYY-MM-DD" -> midnight UTC that day.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) {
    const ms = Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
  }

  // "YYYY-MM-DDTHH:MM" (or with seconds) -> that time in UTC.
  const dateTime = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (dateTime) {
    const ms = Date.UTC(
      Number(dateTime[1]),
      Number(dateTime[2]) - 1,
      Number(dateTime[3]),
      Number(dateTime[4]),
      Number(dateTime[5]),
      Number(dateTime[6] ?? 0),
    );
    if (Number.isNaN(ms)) return null;
    // Reject impossible dates (e.g. 2026-02-31) that Date.UTC would roll over.
    const check = new Date(ms);
    if (check.getUTCMonth() !== Number(dateTime[2]) - 1 || check.getUTCDate() !== Number(dateTime[3])) return null;
    return Math.floor(ms / 1000);
  }

  return null;
}
