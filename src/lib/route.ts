export type Route = { view: "home" } | { view: "market"; id: string };

export function readRoute(hash = window.location.hash): Route {
  const match = /^#\/market\/(\d+)$/.exec(hash);
  return match ? { view: "market", id: match[1] } : { view: "home" };
}

export function marketRoute(id: bigint | number | string): string {
  return `#/market/${id.toString()}`;
}
