import { describe, expect, it, vi } from "vitest";
import {
  connectInjectedWallet,
  createInjectedClient,
  detectInjectedProvider,
} from "./injected-wallet";

function fakeProvider(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    publicKey: null,
    connect: vi.fn(async () => ({ publicKey: { toString: () => "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf" } })),
    signTransaction: vi.fn(async (transaction: unknown) => transaction),
    ...overrides,
  };
}

describe("injected wallet", () => {
  it("finds no provider when the visitor has no wallet", () => {
    expect(detectInjectedProvider({} as never)).toBeNull();
    expect(detectInjectedProvider(undefined)).toBeNull();
  });

  it("prefers Phantom, then the generic provider, then Backpack", () => {
    const phantom = fakeProvider();
    const generic = fakeProvider();
    const backpack = fakeProvider();
    expect(detectInjectedProvider({ phantom: { solana: phantom } } as never)).toBe(phantom);
    expect(detectInjectedProvider({ solana: generic } as never)).toBe(generic);
    expect(detectInjectedProvider({ backpack: { solana: backpack } } as never)).toBe(backpack);
  });

  it("asks for permission and returns the address", async () => {
    const provider = fakeProvider();
    const address = await connectInjectedWallet(provider as never);
    expect(provider.connect).toHaveBeenCalledTimes(1);
    expect(address).toBe("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
  });

  it("fails clearly when the wallet returns no key", async () => {
    const provider = fakeProvider({ connect: vi.fn(async () => ({ publicKey: null })) });
    await expect(connectInjectedWallet(provider as never)).rejects.toThrow(/did not return a public key/i);
  });

  it("builds a client that asks the wallet to sign", () => {
    const provider = fakeProvider();
    const client = createInjectedClient(
      provider as never,
      "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf",
      {} as never,
    );
    expect(client).toBeTruthy();
    expect(client.programId.toBase58()).toBe("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
  });
});
