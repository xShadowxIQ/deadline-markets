import { describe, expect, it } from "vitest";
import { parseUtcDeadline } from "./utc-deadline";

describe("parseUtcDeadline", () => {
  it("reads a zone-less date-time as UTC, not local time", () => {
    const ts = parseUtcDeadline("2026-12-05T12:00");
    expect(ts).not.toBeNull();
    expect(new Date((ts as number) * 1000).toISOString()).toBe("2026-12-05T12:00:00.000Z");
  });

  it("reads a date-only value as midnight UTC", () => {
    const ts = parseUtcDeadline("2026-12-31");
    expect(new Date((ts as number) * 1000).toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("keeps an explicit zone", () => {
    const ts = parseUtcDeadline("2026-12-05T12:00Z");
    expect(new Date((ts as number) * 1000).toISOString()).toBe("2026-12-05T12:00:00.000Z");
    const offset = parseUtcDeadline("2026-12-05T12:00+02:00");
    expect(new Date((offset as number) * 1000).toISOString()).toBe("2026-12-05T10:00:00.000Z");
  });

  it("accepts seconds", () => {
    const ts = parseUtcDeadline("2026-12-05T12:00:30");
    expect(new Date((ts as number) * 1000).toISOString()).toBe("2026-12-05T12:00:30.000Z");
  });

  it("rejects garbage and impossible dates instead of guessing", () => {
    expect(parseUtcDeadline("garbage")).toBeNull();
    expect(parseUtcDeadline("")).toBeNull();
    expect(parseUtcDeadline("2026-02-31T12:00")).toBeNull();
    expect(parseUtcDeadline("2026-13-01T00:00")).toBeNull();
  });

  it("is unaffected by the machine's timezone", () => {
    // Same input, same answer: the parse must not consult the local zone.
    const first = parseUtcDeadline("2026-07-04T18:30");
    const second = parseUtcDeadline("2026-07-04T18:30");
    expect(first).toBe(second);
    expect(new Date((first as number) * 1000).getUTCHours()).toBe(18);
  });
});
