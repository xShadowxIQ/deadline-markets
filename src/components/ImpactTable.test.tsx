// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ImpactTable } from "./ImpactTable";
import type { DeadlineMarket } from "../lib/markets";

function market(overrides: Partial<DeadlineMarket> = {}): DeadlineMarket {
  return {
    pda: "pda",
    name: "deadline:test#1",
    state: { resolved: false, expired: false, price: 0.5, secondsLeft: 1000 },
    account: {
      endTs: { toNumber: () => Math.floor(Date.now() / 1000) + 1000 },
      startTs: { toNumber: () => Math.floor(Date.now() / 1000) - 10 },
      lastAccrualTs: { toNumber: () => Math.floor(Date.now() / 1000) },
      lZero: { toString: () => String(Math.round(100 / Math.sqrt(1000) * 2 ** 48)) },
      reserveYes: { toString: () => String(BigInt(50 * 1e6) * (BigInt(2) ** BigInt(48))) },
      reserveNo: { toString: () => String(BigInt(50 * 1e6) * (BigInt(2) ** BigInt(48))) },
      resolved: false,
      winningSide: 0,
    },
    ...overrides,
  } as unknown as DeadlineMarket;
}

describe("ImpactTable", () => {
  it("shows the cost of size for an open market", () => {
    render(<ImpactTable market={market()} />);
    expect(screen.getByText("What a trade costs you here")).toBeTruthy();
    expect(screen.getByText(/pool .* mUSDC/)).toBeTruthy();
    expect(screen.getByText("1 mUSDC")).toBeTruthy();
    expect(screen.getByText("25 mUSDC")).toBeTruthy();
  });

  it("shows nothing for a resolved market", () => {
    const resolved = market();
    resolved.state = { ...resolved.state, resolved: true };
    const { container } = render(<ImpactTable market={resolved} />);
    expect(container.innerHTML).toBe("");
  });
});
