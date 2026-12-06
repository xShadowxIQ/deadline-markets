
const { Connection, Keypair, LAMPORTS_PER_SOL } = require("@solana/web3.js");
(async () => {
  const wallet = Keypair.generate().publicKey;
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  // The public devnet airdrop RPC (what `solana airdrop` uses).
  try {
    const signature = await connection.requestAirdrop(wallet, 0.05 * LAMPORTS_PER_SOL);
    console.log("requestAirdrop: OK", signature);
    const balance = await connection.getBalance(wallet);
    console.log("balance lamports:", balance);
  } catch (error) {
    console.log("requestAirdrop FAILED:", String(error.message).slice(0, 200));
  }
})();
