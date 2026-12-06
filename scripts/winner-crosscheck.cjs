
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(
    connection,
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
  );
  const index = await (await fetch("https://xshadowxiq.github.io/deadline-markets/markets.json")).json();
  for (const entry of index.markets) {
    const account = await client.fetchMarket(new PublicKey(entry.pda));
    console.log(entry.id, "resolved=", account.resolved, "winningSide=", account.winningSide);
  }
})();
