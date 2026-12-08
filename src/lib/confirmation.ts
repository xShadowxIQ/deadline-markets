
import { Connection } from "@solana/web3.js";

/**
 * Wait for a transaction to be confirmed, patiently but bounded.
 *
 * The SDK gives up after 30 seconds. On a throttled public devnet RPC a
 * legitimate swap can take longer, and telling the visitor "it failed" when
 * it actually landed is the worst possible answer. Polling here lets us say
 * "confirmed" or, failing that, "sent but not confirmed yet" with the full
 * signature so it can be checked.
 */
export async function waitForConfirmation(
  connection: Connection,
  signature: string,
  timeoutMs = 90_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const statuses = await connection.getSignatureStatuses([signature]);
      const status = statuses.value[0];
      if (status) {
        if (status.err) return false; // it landed and failed - do not retry
        if (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized") return true;
      }
    } catch {
      // A throttled RPC is expected here; keep polling until the deadline.
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return false;
}
