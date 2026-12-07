import { useMemo } from "react";
import type { DeadlineMarket } from "../lib/markets";
import { priceImpactTable } from "../lib/impact";

/**
 * "What a trade costs you here": the pm-AMM's realised price for a few sizes,
 * computed with the same curve and fee the program uses. It makes the cost of
 * size visible before the click, and it is the honest answer to "why this
 * curve": the impact is smooth and bounded, and the table says so in numbers.
 */
export function ImpactTable({ market }: { market: DeadlineMarket }) {
  const table = useMemo(() => {
    if (market.state.resolved || market.state.expired) return null;
    try {
      return priceImpactTable(market.account);
    } catch {
      return null;
    }
  }, [market.account, market.state.resolved, market.state.expired]);

  if (!table || table.rows.length === 0) return null;

  return (
    <details className="impact-table">
      <summary>
        <span>What a trade costs you here</span>
        <span className="impact-pool">pool {table.poolUsdc.toFixed(1)} mUSDC · mid {(table.price * 100).toFixed(1)}%</span>
        <span className="impact-chevron" aria-hidden="true" />
      </summary>
      <table>
        <thead>
          <tr>
            <th>Buy</th>
            <th>You get</th>
            <th>Avg price</th>
            <th>Pool moves to</th>
            <th>Fee</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.sizeUsdc}>
              <td>{row.sizeUsdc} mUSDC</td>
              <td>{(row.outRaw / 1e6).toFixed(2)} YES</td>
              <td>{(row.avgPrice * 100).toFixed(2)}%</td>
              <td>{(row.priceAfter * 100).toFixed(2)}%</td>
              <td>{row.feeUsdc.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="impact-note">
        Computed with the program&rsquo;s own curve and fee from this market&rsquo;s live reserves — the same
        numbers the quote above uses. Impact grows smoothly with size and the price stays inside 0–100%:
        that is the pm-AMM&rsquo;s shape, not a limit we impose.
      </p>
    </details>
  );
}
