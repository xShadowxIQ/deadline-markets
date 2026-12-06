export class TimeoutError extends Error {
  constructor(message = "Timed out") {
    super(message);
    this.name = "TimeoutError";
  }
}

/**
 * Retries a read a bounded number of times with a delay between attempts.
 * The public devnet RPC rate-limits bursts; a retry usually clears it, and the
 * bound keeps a permanently busy endpoint from hanging the page.
 */
export async function withRetries<T>(
  operation: () => Promise<T>,
  attempts = 3,
  delayMs = 12_000,
): Promise<T> {
  let lastError: unknown = new Error("no attempt made");
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

/**
 * Maps items with a bounded number of requests in flight at once.
 * The public devnet RPC rate-limits bursts, so firing one request per item
 * at the same time is the fastest way to get a 429.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  operation: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await operation(items[index], index);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

/**
 * Rejects with a TimeoutError if the promise has not settled in time.
 * Used for chain reads that can hang behind a rate-limited public RPC: the UI
 * should degrade to a readable message instead of a spinner that never ends.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = "request"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}
