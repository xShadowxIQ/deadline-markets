
const { Keypair } = require("@solana/web3.js");
(async () => {
  const wallet = Keypair.generate().publicKey.toBase58();
  const res = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet, role: "player" }),
  });
  let body;
  try { body = await res.json(); } catch { body = await res.text(); }
  console.log("status:", res.status);
  console.log("retry-after:", res.headers.get("retry-after"));
  console.log("body:", JSON.stringify(body).slice(0, 400));
})();
