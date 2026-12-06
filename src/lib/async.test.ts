import { describe, expect, it } from "vitest";
import { TimeoutError, mapWithConcurrency, withRetries, withTimeout } from "./async";

describe("withTimeout", () => {
  it("resolves when the promise settles in time", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
  });

  it("rejects with a TimeoutError when the promise never settles", async () => {
    const never = new Promise<string>(() => {});
    await expect(withTimeout(never, 20, "chain read")).rejects.toBeInstanceOf(TimeoutError);
    await expect(withTimeout(never, 20, "chain read")).rejects.toThrow(/chain read timed out/);
  });

  it("retries a failing read and returns the first success", async () => {
    let attempts = 0;
    const result = await withRetries(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("rpc 429");
      return "ok";
    }, 3, 1);
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("gives up after the bounded number of attempts", async () => {
    let attempts = 0;
    await expect(withRetries(async () => { attempts += 1; throw new Error("busy"); }, 3, 1)).rejects.toThrow("busy");
    expect(attempts).toBe(3);
  });

  it("passes the original rejection through untouched", async () => {
    await expect(withTimeout(Promise.reject(new Error("rpc 429")), 1000)).rejects.toThrow("rpc 429");
  });
});

describe("mapWithConcurrency", () => {
  it("keeps the results in order", async () => {
    const result = await mapWithConcurrency([1, 2, 3, 4], 2, async (value) => value * 10);
    expect(result).toEqual([10, 20, 30, 40]);
  });

  it("never runs more requests at once than the limit", async () => {
    let inFlight = 0;
    let peak = 0;
    await mapWithConcurrency([1, 2, 3, 4, 5, 6], 3, async (value) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return value;
    });
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThan(1);
  });

  it("handles an empty list", async () => {
    await expect(mapWithConcurrency([], 3, async (value) => value)).resolves.toEqual([]);
  });
});
