/**
 * Optional: use a wallet the visitor already has (Phantom, Solflare, Backpack)
 * instead of the burner wallet.
 *
 * Why this exists: the pm-AMM devnet faucet grants test mUSDC but its devnet
 * SOL drip stops when the faucet's own reserve gets low. A visitor whose
 * browser wallet already holds devnet SOL can then trade anyway — and a visitor
 * who prefers their own keys never has to hand them to our app.
 *
 * The burner wallet stays the default: nothing is asked of the visitor, and
 * no key ever leaves their browser except inside the transaction they sign.
 */
import { Keypair, PublicKey, type Connection, type Transaction, type VersionedTransaction } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { DEVNET } from "./burner";

export interface InjectedProvider {
  publicKey?: { toString(): string } | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: { toString(): string } }>;
  signTransaction?(transaction: Transaction | VersionedTransaction): Promise<Transaction | VersionedTransaction>;
  signAllTransactions?(transactions: (Transaction | VersionedTransaction)[]): Promise<(Transaction | VersionedTransaction)[]>;
  on?(event: string, handler: (...args: unknown[]) => void): void;
  off?(event: string, handler: (...args: unknown[]) => void): void;
}

interface WalletWindow extends Window {
  solana?: InjectedProvider;
  phantom?: { solana?: InjectedProvider };
  backpack?: { solana?: InjectedProvider };
}

/** Finds an injected Solana wallet, if the visitor has one. */
export function detectInjectedProvider(scope: WalletWindow | undefined = typeof window === "undefined" ? undefined : window as WalletWindow): InjectedProvider | null {
  if (!scope) return null;
  return scope.phantom?.solana ?? scope.solana ?? scope.backpack?.solana ?? null;
}

/** Asks the injected wallet for permission and returns the address. */
export async function connectInjectedWallet(provider: InjectedProvider): Promise<string> {
  // No `onlyIfTrusted`: Phantom only auto-connects a dApp the visitor has
  // already trusted, so a first visit would be refused instead of prompted.
  const response = await provider.connect();
  const address = response?.publicKey?.toString() ?? provider.publicKey?.toString();
  if (!address) throw new Error("The wallet did not return a public key.");
  return address;
}

/**
 * Builds a pm-AMM client that asks the injected wallet to sign, so the visitor
 * approves every transaction in their own wallet UI.
 */
export function createInjectedClient(
  provider: InjectedProvider,
  address: string,
  connection: Connection,
): PmAmmClient {
  const publicKey = new PublicKey(address);
  const sign = async <T extends Transaction | VersionedTransaction>(transaction: T): Promise<T> => {
    if (!provider.signTransaction) throw new Error("This wallet cannot sign transactions.");
    return (await provider.signTransaction(transaction)) as T;
  };
  const wallet = {
    publicKey,
    // AnchorProvider wants a Keypair here; the injected wallet does the signing.
    payer: Keypair.generate(),
    signTransaction: async <T extends Transaction | VersionedTransaction>(transaction: T) => sign(transaction),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(transactions: T[]) => {
      if (provider.signAllTransactions) {
        return (await provider.signAllTransactions(transactions)) as T[];
      }
      const signed: T[] = [];
      for (const transaction of transactions) signed.push(await sign(transaction));
      return signed;
    },
  };
  return PmAmmClient.fromProvider(
    new AnchorProvider(connection, wallet, { commitment: "confirmed" }),
    DEVNET.programId,
    DEVNET.usdcMint,
  );
}
