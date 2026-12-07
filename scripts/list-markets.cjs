
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const fs = require("fs");
(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(
    connection,
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
  );
  const bs58Module = require("bs58");
  const bs58 = bs58Module.default || bs58Module;
  const accounts = await client.program.account.market.all([
    { dataSize: 443 },
    { memcmp: { offset: 315, bytes: bs58.encode(Buffer.from("deadline:")) } },
  ]);
  console.log("total markets on chain:", accounts.length);
  for (const { publicKey, account } of accounts) {
    const name = Buffer.from(account.name).toString("utf8").replace(/\0/g, "");
    if (!name.startsWith("deadline:")) continue;
    console.log(account.marketId.toString(), "|", name, "| end", new Date(account.endTs.toNumber() * 1000).toISOString(), "| lZero", account.lZero.toString(), "| pda", publicKey.toBase58());
  }
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync("scripts/.devnet-wallet.json", "utf8"))));
  console.log("project SOL after the create:", (await connection.getBalance(wallet.publicKey)) / 1e9);
})().catch((error) => { console.error("ERR", error.message); process.exit(1); });
