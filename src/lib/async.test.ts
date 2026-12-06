import { describe, expect, it } from "vitest";
import { TimeoutError, withTimeout } from "./async";

describe("withTimeout", () => {
  it("resolves when the promise settles in time", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
  });

  it("rejects with a TimeoutError when the promise never settles", async () => {
    const never = new Promise<string>(() => {});
    await expect(withTimeout(never, 20, "chain read")).rejects.toBeInstanceOf(TimeoutError);
    await expect(withTimeout(never, 20, "chain read")).rejects.toThrow(/chain read timed out/);
  });

  it("passes the original rejection through untouched", async () => {
    await expect(withTimeout(Promise.reject(new Error("rpc 429")), 1000)).rejects.toThrow("rpc 429");
  });
});
