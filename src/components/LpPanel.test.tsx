// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LpPanel } from "./LpPanel";

const SCALE = 2n ** 48n;
const fixed = (value: number) => ({ toString: () => (BigInt(Math.round(value)) * SCALE).toString() });
const now = Math.floor(Date.now() / 1000);

function makeMarket() {
  return {
    pda: { toBase58: () => "MarketPda111111111111111111111111111111" },
    state: { price: 0.5, expired: false, resolved: false, lEff: 122_893_498 },
    account: {
      lZero: fixed(161_158),
      totalLpShares: fixed(50_000_000),
      endTs: { toNumber: () => now + 3600 },
    },
  };
}

function makeWallet(client: unknown) {
  return { client, publicKey: { toBase58: () => "Wallet1111111111111111111111111111111111" } };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LP panel", () => {
  it("funds the wallet before any chain action", async () => {
    const depositLiquidity = vi.fn(async () => "depositSignature");
    const client = {
      fetchLpPosition: vi.fn(async () => null),
      send: { depositLiquidity, accrue: vi.fn(), claimLpResiduals: vi.fn(), withdrawLiquidity: vi.fn() },
    };
    const fundIfNeeded = vi.fn(async () => true);
    render(<LpPanel
      market={makeMarket() as never}
      wallet={{ ...makeWallet(client), fundIfNeeded } as never}
      onChanged={vi.fn(async () => {})}
      notify={vi.fn()}
    />);

    fireEvent.change(screen.getByLabelText("Liquidity amount"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /add liquidity/i }));

    await waitFor(() => expect(depositLiquidity).toHaveBeenCalledTimes(1));
    expect(fundIfNeeded).toHaveBeenCalledTimes(1);
  });

  it("does not deposit when the wallet cannot be funded", async () => {
    const depositLiquidity = vi.fn(async () => "depositSignature");
    const client = {
      fetchLpPosition: vi.fn(async () => null),
      send: { depositLiquidity, accrue: vi.fn(), claimLpResiduals: vi.fn(), withdrawLiquidity: vi.fn() },
    };
    const fundIfNeeded = vi.fn(async () => false);
    render(<LpPanel
      market={makeMarket() as never}
      wallet={{ ...makeWallet(client), fundIfNeeded } as never}
      onChanged={vi.fn(async () => {})}
      notify={vi.fn()}
    />);

    fireEvent.change(screen.getByLabelText("Liquidity amount"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /add liquidity/i }));

    await waitFor(() => expect(screen.getByText(/could not be funded/i)).toBeTruthy());
    expect(depositLiquidity).not.toHaveBeenCalled();
  });

  it("deposits liquidity through PREDICT and links the transaction", async () => {
    const depositLiquidity = vi.fn(async (_pda: unknown, _amount: number) => "depositSignature");
    const client = {
      fetchLpPosition: vi.fn(async () => null),
      send: { depositLiquidity, accrue: vi.fn(), claimLpResiduals: vi.fn(), withdrawLiquidity: vi.fn() },
    };
    render(<LpPanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Liquidity amount"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /add liquidity/i }));

    await waitFor(() => expect(depositLiquidity).toHaveBeenCalledTimes(1));
    expect(depositLiquidity.mock.calls[0][1]).toBe(25);
    const link = await screen.findByRole("link", { name: /last lp transaction/i });
    expect(link.getAttribute("href")).toContain("solscan.io/tx/depositSignature");
  });

  it("triggers the permissionless dC_t accrual", async () => {
    const accrue = vi.fn(async () => "accrueSignature");
    const client = {
      fetchLpPosition: vi.fn(async () => null),
      send: { depositLiquidity: vi.fn(), accrue, claimLpResiduals: vi.fn(), withdrawLiquidity: vi.fn() },
    };
    render(<LpPanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /accrue dC_t/i }));
    await waitFor(() => expect(accrue).toHaveBeenCalledTimes(1));
  });

  it("hides withdraw when the wallet has no LP position", async () => {
    const client = {
      fetchLpPosition: vi.fn(async () => null),
      send: { depositLiquidity: vi.fn(), accrue: vi.fn(), claimLpResiduals: vi.fn(), withdrawLiquidity: vi.fn() },
    };
    render(<LpPanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);
    await waitFor(() => expect(client.fetchLpPosition).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /withdraw all/i })).toBeNull();
  });
});
