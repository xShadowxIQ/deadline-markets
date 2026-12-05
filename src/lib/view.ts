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
  if (message.includes("429")) return "Devnet RPC is busy. Wait a moment and retry.";
  return message.split("\n")[0].slice(0, 220);
}
