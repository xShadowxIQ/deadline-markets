
import { describe, expect, it } from "vitest";
import { waitForConfirmation } from "./confirmation";

function connectionWith(statuses: Array<unknown | null>, failTimes = 0) {
  let call = 0;
  return {
    getSignatureStatuses: async () => {
      call += 1;
      if (call <= failTimes) throw new Error("429 Too Many Requests");
      return { value: [statuses[Math.min(call - 1 - failTimes, statuses.length - 1)]] };
    },
  } as never;
}

const SIGNATURE = "4xtK8YfkrXaoqW1q1sUnaSZ62JKdoPyA95evHP8Yp69hFpujVfVNbAp";

describe("waitForConfirmation", () => {
  it("reports a confirmed transaction as landed", async () => {
    const connection = connectionWith([{ err: null, confirmationStatus: "confirmed" }]);
    await expect(waitForConfirmation(connection, SIGNATURE, 5000)).resolves.toBe(true);
  });

  it("keeps polling through a throttled RPC", async () => {
    const connection = connectionWith([{ err: null, confirmationStatus: "confirmed" }], 2);
    await expect(waitForConfirmation(connection, SIGNATURE, 20_000)).resolves.toBe(true);
  });

  it("does not claim success when the transaction failed on chain", async () => {
    const connection = connectionWith([{ err: { InstructionError: [0, "Custom"] }, confirmationStatus: null }]);
    await expect(waitForConfirmation(connection, SIGNATURE, 5000)).resolves.toBe(false);
  });

  it("gives up rather than waiting forever when nothing is confirmed", async () => {
    const connection = connectionWith([null]);
    await expect(waitForConfirmation(connection, SIGNATURE, 3500)).resolves.toBe(false);
  });
});
