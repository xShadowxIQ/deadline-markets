
/** Balances of the in-app burner (a non-creator wallet) on the external market. */
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const BURNER = new PublicKey("9V1fq1uq8HEm12oewk19onZTy8D5W1z7W3fV9hEpAiBD");

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(connection, PROGRAM, USDC);
  for (const [name, mint] of [["USDC", USDC], ["YES", client.yesMint(MARKET)], ["NO", client.noMint(MARKET)]]) {
    const ata = getAssociatedTokenAddressSync(mint, BURNER, true);
    try {
      const bal = await connection.getTokenAccountBalance(ata);
      console.log(name, bal.value.amount);
    } catch { console.log(name, "no ATA"); }
  }
})().catch((e) => console.error("ERR", e.message));
