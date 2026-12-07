export function shortKey(value: string): string {
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short",
  }).format(new Date(timestamp * 1000));
}

export function tokens(value: number): string {
  return (value / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 3 });
}

export function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("SlippageExceeded") || message.includes("6007")) return "Price moved beyond the 1% slippage limit. Try again.";
  if (message.includes("MarketNotExpired")) return "The market deadline has not passed yet.";
  if (message.includes("Unauthorized")) return "Only this market’s creator can submit its resolution.";
  if (message.includes("exceeded CUs meter") || message.includes("ComputeBudgetExceeded") || message.includes("compute budget")) {
    return "This transaction hit Solana’s compute limit. PREDICT’s deposit_liquidity can exceed it in pools far from 50% (upstream issue #12). Trading still works; try adding liquidity to a market nearer 50%.";
  }
  if (message.startsWith("GitHub ") && (message.includes("rate limit") || message.includes("429"))) {
    return "GitHub is rate-limiting this IP. No outcome was submitted. Wait and retry, or check again from another network.";
  }
  if (message.startsWith("GitHub ") && message.includes("403")) {
    return "GitHub denied the evidence request (403). No outcome was submitted. Confirm the issue is public, then retry or try another network.";
  }
  if (message.includes("429")) return "Devnet RPC is busy. Wait a moment and retry.";
  // A failed READ is not a funding problem, and the raw message leaks a JS
  // exception and a wallet address. Say what actually happened.
  if (/failed to get balance|failed to fetch|network error|fetch failed/i.test(message)) {
    return "Could not reach Solana devnet just now, so the wallet balance is unknown. Retry in a moment — nothing was spent.";
  }
  if (/User rejected the request|user rejected|rejected/i.test(message)) {
    return "The request was rejected in your wallet.";
  }
  // Anything else: keep the message, but never a raw stack or a long RPC dump.
  const firstLine = message.split("\n")[0].slice(0, 160);
  if (/^(TypeError|ReferenceError|SyntaxError|Error):/.test(firstLine)) {
    return "Something went wrong talking to Solana devnet. Retry in a moment.";
  }
  return firstLine;
}
