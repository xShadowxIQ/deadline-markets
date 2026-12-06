export type Route = { view: "home" } | { view: "market"; id: string } | { view: "simulate" };

export function readRoute(hash = window.location.hash): Route {
  const market = /^#\/market\/(\d+)$/.exec(hash);
  if (market) return { view: "market", id: market[1] };
  if (/^#\/simulate(\?.*)?$/.test(hash)) return { view: "simulate" };
  return { view: "home" };
}

export function marketRoute(id: bigint | number | string): string {
  return `#/market/${id.toString()}`;
}

export function simulateRoute(): string {
  return "#/simulate";
}
