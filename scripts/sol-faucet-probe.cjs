
const { Connection, Keypair, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const wallet = Keypair.generate().publicKey.toBase58();
const targets = [
  ["solfaucet", "https://solfaucet.com/api/tfaucet", { action: "fund", wallet }],
  ["pozo", "https://pozo.dev/api/faucet", { wallet, solanaNetwork: "devnet" }],
  ["chainstack", "https://faucet.chainstack.com/api/v1/faucet/sol", { address: wallet, chain: "devnet" }],
];
(async () => {
  for (const [name, url, body] of targets) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const text = await res.text();
      console.log(name, res.status, text.slice(0, 220).replace(/\n/g, " "));
    } catch (error) {
      console.log(name, "FAILED", String(error.message).slice(0, 120));
    }
  }
  console.log("probe wallet:", wallet);
})();
