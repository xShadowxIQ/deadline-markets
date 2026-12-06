import { describe, expect, it } from "vitest";
import { TimeoutError, withRetries, withTimeout } from "./async";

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
