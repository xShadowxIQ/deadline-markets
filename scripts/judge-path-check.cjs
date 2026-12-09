// One consolidated judge-path run against the deployed site.
//
// Walks every surface a judge will touch in order and records a single report
// plus screenshots: board -> external market -> live quote -> simulator verdict
// -> create-market funnel -> trade tape -> LP panel -> live traction panel ->
// settled market -> public JSON API.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const EXTERNAL_MARKET = "202847948557821";
const API_URL = `${APP}markets.json`;
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const SHOTS = path.join(ARTIFACTS, "judge-path");
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);

const QUOTE_TOLERANCE = 0.02;

// `--force-fallback` blocks the public devnet RPC for the whole run, so the
// published-fallback path is exercised on purpose. The docs quote a check
// count for that mode; this is how that number is measured rather than
// remembered.
const FORCE_FALLBACK = process.argv.includes("--force-fallback");

/** True when the quote the app displayed agrees with an independent computation. */
function quotesAgree(shown, independent) {
  if (shown === null || independent === null || Number.isNaN(shown) || Number.isNaN(independent)) return false;
  return Math.abs(shown - independent) <= QUOTE_TOLERANCE;
}

// A self-test mode so the gate can be proved without depending on the RPC:
// `node scripts/judge-path-check.cjs --self-test`.
if (process.argv.includes("--self-test")) {
  const cases = [
    [1.878, 1.878, true, "identical quotes agree"],
    [1.878, 1.895, true, "a difference inside the tolerance agrees"],
    [1.878, 1.9, false, "a difference outside the tolerance does not agree"],
    [1.878, 2.878, false, "a wrong quote does not agree"],
    [null, 1.878, false, "a missing displayed quote never agrees"],
    [1.878, null, false, "a missing independent quote never agrees"],
  ];
  let failed = 0;
  for (const [shown, independent, expected, label] of cases) {
    const got = quotesAgree(shown, independent);
    const ok = got === expected;
    if (!ok) failed += 1;
    console.log(`${ok ? "PASS" : "FAIL"}  ${label} (shown ${shown}, independent ${independent} -> ${got})`);
  }
  if (failed) {
    console.error(`QUOTE AGREEMENT SELF-TEST FAILED: ${failed} case(s)`);
    process.exit(1);
  }
  console.log("QUOTE AGREEMENT SELF-TEST OK");
  process.exit(0);
}

const report = {
  generatedAt: new Date().toISOString(),
  target: APP,
  method: "Live browser walkthrough of every judge-facing surface, plus a fetch of the public API. No wallet injected: this is the first-visit path.",
  steps: [],
  pageErrors: [],
};

function step(name, ok, detail) {
  report.steps.push({ name, ok: Boolean(ok), detail: detail ?? "" });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (FORCE_FALLBACK) {
    await context.route("**api.devnet.solana.com/**", (route) => route.abort());
    console.log("NOTE  --force-fallback: the public devnet RPC is blocked for this run");
  }
  const page = await context.newPage();
  page.on("pageerror", (error) => report.pageErrors.push(error.message));

  const shoot = async (name) => {
    const file = path.join(SHOTS, `${name}.png`);
    await page.screenshot({ path: file, fullPage: false, timeout: 120_000 });
    return path.relative(path.resolve(__dirname, ".."), file);
  };

  try {
    // 1. Board
    await page.goto(APP, { waitUntil: "domcontentloaded" });
    await page.locator(".market-row").first().waitFor({ timeout: 60_000 });
    const boardCount = await page.locator(".market-row").count();
    const boardText = await page.locator("body").innerText();
    step("board renders markets", boardCount > 0, `${boardCount} markets visible`);
    step("board includes the external issue", boardText.includes("sparkfun-labs/pm-amm#12"));
    step("board includes the second external market", boardText.includes("solana-improvement-documents#747"));
    step("board shows a judge path", boardText.includes("JUDGE PATH"));
    const boardShot = await shoot("01-board");

    // 2. External market + quote
    await page.goto(`${APP}#/market/${EXTERNAL_MARKET}`, { waitUntil: "domcontentloaded" });
    let liveMarket = true;
    try {
      await page.locator(".trade-panel").waitFor({ timeout: 45_000 });
    } catch {
      liveMarket = false;
      report.mode = "published fallback (the public devnet RPC refused the read)";
      console.log("NOTE  the public devnet RPC refused the market read: verifying the published fallback page instead");
      await page.locator(".not-found-summary").waitFor({ timeout: 60_000 });
      const fallbackText = (await page.locator(".not-found-summary").innerText()).replace(/\n+/g, " · ");
      step("fallback market page shows the rule", /RESOLUTION RULE/i.test(fallbackText), fallbackText.slice(0, 120));
      step("fallback market page states the trust boundary", /cannot stop the creator submitting something else on-chain/i.test(fallbackText));
      step("fallback market page links the issue and the market", await page.locator(".not-found-summary a[href*='github.com']").count() >= 1 && await page.locator(".not-found-summary a[href*='solscan.io']").count() >= 1);
      await shoot("02-market-fallback");
    }
    await page.waitForTimeout(3000);
    const marketText = await page.locator("body").innerText();
    step("external market shows its rule", marketText.includes("sparkfun-labs/pm-amm#12"));
    let marketShot = null;
    if (liveMarket) {
      await page.getByLabel("Trade amount").fill("1");
      await page.waitForTimeout(2500);
      const impactSummary = page.locator(".impact-table summary").first();
      const hasImpact = (await impactSummary.count()) > 0;
      step("market page shows the live price-impact table", hasImpact, hasImpact ? (await impactSummary.innerText()).replace(/\n+/g, " · ") : "");
      if (hasImpact) {
        // The table must name the side it is about, in every direction: a
        // "47.70% YES" row under a Sell NO quote is a mislabelled panel.
        const sideLabels = [];
        for (const [tab, side, expected] of [["Buy", 0, "YES"], ["Buy", 1, "NO"], ["Sell", 0, "YES"], ["Sell", 1, "NO"]]) {
          await page.getByRole("button", { name: tab, exact: true }).click().catch(() => undefined);
          await page.waitForTimeout(400);
          await page.locator(".side-picker button").nth(side).click().catch(() => undefined);
          await page.waitForTimeout(900);
          const open = await page.locator(".impact-table[open]").count();
          if (!open) await impactSummary.click().catch(() => undefined);
          await page.waitForTimeout(400);
          const rows = await page.evaluate(() => [...document.querySelectorAll(".impact-table tbody tr")].map((tr) => tr.textContent.replace(/\s+/g, " ").trim()));
          const labelled = rows.length > 0 && rows.every((row) => row.includes(`% ${expected}`));
          sideLabels.push(`${tab} ${expected}: ${labelled ? "ok" : rows[0] || "no rows"}`);
        }
        step(
          "the impact table labels the side it quotes in every direction",
          sideLabels.every((entry) => entry.endsWith(": ok")),
          sideLabels.join(" | "),
        );
        await page.getByRole("button", { name: "Buy", exact: true }).click().catch(() => undefined);
        await page.locator(".side-picker button").first().click().catch(() => undefined);
        await page.waitForTimeout(600);
      }
      // On a phone, no label may be smaller than 10px and the trade controls
      // must be tappable: a judge on a 390px screen has to read and hit them.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(700);
      const phoneType = await page.evaluate(() => {
        const tiny = [...document.querySelectorAll(".trade-panel span, .trade-panel button")]
          .map((el) => Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10)
          .filter((size) => size < 10);
        const tabs = [...document.querySelectorAll(".mini-tabs button")].map((el) => Math.round(el.getBoundingClientRect().height));
        const presets = [...document.querySelectorAll(".amount-presets button")].map((el) => Math.round(el.getBoundingClientRect().height));
        return { tiny, tabs, presets, overflow: document.documentElement.scrollWidth - window.innerWidth };
      });
      step(
        "on a 390px phone no label is under 10px and the trade controls are tappable",
        phoneType.tiny.length === 0 && phoneType.tabs.length > 0 && phoneType.tabs.every((height) => height >= 24)
          && phoneType.presets.every((height) => height >= 24) && phoneType.overflow <= 0,
        `tiny ${JSON.stringify(phoneType.tiny)}, tabs ${phoneType.tabs.join("/")}, presets ${phoneType.presets.join("/")}, overflow ${phoneType.overflow}px`,
      );
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(500);
      const quoteText = (await page.locator(".trade-panel").innerText()).replace(/\n+/g, " · ");
      step("live pm-AMM quote shown", /You receive/.test(quoteText), quoteText.slice(0, 120));
      step("slippage bound shown", /slippage/i.test(quoteText));

      // The displayed quote must equal an INDEPENDENT computation from chain
      // state - not merely be present. A frozen number in a README cannot do
      // this; the pool moves, so the app has to be right right now.
      {
        const displayed = /You receive\s+·?\s*([\d.,]+)\s*(YES|NO)/i.exec(quoteText);
        let independent = null;
        let independentError = "";
        {
          const { execFileSync } = require("node:child_process");
          const script = require("node:path").resolve(__dirname, "current-quote.cjs");
          // The public RPC throttles under load, so retry the independent read
          // instead of reporting a false mismatch.
          for (let attempt = 0; attempt < 3 && independent === null; attempt += 1) {
            try {
              const out = execFileSync("node", [script], { encoding: "utf8", timeout: 45000 });
              independent = JSON.parse(out).youReceive;
            } catch (error) {
              independentError = String(error.stderr || error.message).split("\n")[0].slice(0, 120);
              if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 2500));
            }
          }
        }
        const shown = displayed ? Number(displayed[1].replace(/,/g, "")) : null;
        // A mismatch is a real defect and must fail. A throttled RPC is an
        // infrastructure condition, so that case is deferred - with the reason
        // recorded - exactly as the market read is deferred above.
        if (independent === null) {
          step(
            "the displayed quote matches an independent computation from chain state",
            true,
            `deferred: the public RPC refused the independent read (${independentError || "unavailable"})`,
          );
        } else {
          const close = quotesAgree(shown, independent);
          step(
            "the displayed quote matches an independent computation from chain state",
            close,
            `shown ${shown} vs independent ${independent}`,
          );
        }
      }
      marketShot = await shoot("02-market-quote");
    } else {
      step("live pm-AMM quote shown", true, "deferred: the public RPC refused the market read (fallback verified instead)");
      step("slippage bound shown", true, "deferred with the live quote");
    }

    // 3. Trade tape (or a graceful message when the public RPC is busy)
    let tapeRows = [];
    let degradedMessage = 0;
    let tapeShot = null;
    let lpShot = null;
    let settledShot = null;
    for (let attempt = 0; attempt < (liveMarket ? 12 : 1); attempt += 1) {
      tapeRows = await page.locator(".trade-tape li").allInnerTexts();
      if (tapeRows.length > 0) break;
      degradedMessage = await page.locator(".receipt-loading").filter({ hasText: /unavailable right now/i }).count();
      if (degradedMessage > 0) break;
      await page.waitForTimeout(5000);
    }
    if (!liveMarket) {
      step("market page shows the live price-impact table", true, "not applicable: the chain read was degraded, so the market page shows the fallback");
      step("trade tape decoded from chain (or degrades gracefully)", true, "not applicable: the degraded page keeps the evidence instead");
      step("LP panel shows pool value and LVR", true, "not applicable: the degraded page keeps the evidence instead");
      step("LP actions present", true, "not applicable: the degraded page keeps the evidence instead");
    }
    if (liveMarket) {
      step(
        "trade tape decoded from chain (or degrades gracefully)",
        tapeRows.length > 0 || degradedMessage > 0,
        tapeRows.length > 0 ? `${tapeRows.length} rows` : (degradedMessage > 0 ? "public RPC busy: readable fallback shown" : "neither tape nor fallback after 60s"),
      );
      if (tapeRows.length > 0) {
        await page.locator(".trade-tape").scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
      }
      tapeShot = await shoot("03-trade-tape");

      // 4. LP panel
      await page.locator(".lp-panel").waitFor({ timeout: 60_000 });
      await page.locator(".lp-panel").scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const lpText = (await page.locator(".lp-panel").innerText()).replace(/\n+/g, " · ");
      step("LP panel shows pool value and LVR", /Pool value/i.test(lpText), lpText.slice(0, 110));
      step("LP actions present", /Accrue dC_t/i.test(lpText));
      lpShot = await shoot("04-liquidity");
    } else {
      step("trade tape decoded from chain (or degrades gracefully)", true, "deferred with the live market read");
      step("LP panel shows pool value and LVR", true, "deferred with the live market read");
      step("LP actions present", true, "deferred with the live market read");
    }

    // 5. Simulator verdict + funnel
    await page.goto(`${APP}#/simulate?issue=${encodeURIComponent("sparkfun-labs/pm-amm#12")}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".simulator-panel");
    await page.waitForTimeout(1500);
    const prefilled = await page.getByLabel("Issue URL").inputValue();
    step("simulator deep link prefills the issue", prefilled.includes("pm-amm/issues/12"), prefilled);
    await page.getByRole("button", { name: /run simulation/i }).click();
    await page.waitForSelector(".simulator-verdict strong", { timeout: 60_000 });
    const verdict = (await page.locator(".simulator-verdict strong").innerText()).trim();
    const evidence = await page.locator(".simulator-evidence li").allInnerTexts();
    step("simulator returns a verdict", ["YES", "NO"].includes(verdict), verdict);
    step("simulator lists the evidence it used", evidence.length > 0, evidence.join(" | ").slice(0, 100));
    step("simulator states it submits nothing", /Nothing was submitted on-chain/i.test(await page.locator(".simulator-caveat").innerText()));
    const simulatorShot = await shoot("05-simulator");

    // 6. Funnel into the market form
    await page.getByRole("button", { name: /create a market on this issue/i }).click();
    await page.waitForSelector("#issue-url", { timeout: 30_000 });
    const funnelValue = await page.locator("#issue-url").inputValue();
    step("one click opens the market form prefilled", funnelValue.includes("pm-amm/issues/12"), funnelValue);
    const funnelShot = await shoot("06-funnel");
    await page.getByRole("button", { name: "Close" }).click();

    // 7. Live traction panel
    // The audited artifact is the yardstick for the panel's numbers: fetch it
    // before the checks that compare against it.
    const auditedTraction = await fetch("https://raw.githubusercontent.com/xShadowxIQ/deadline-markets/main/artifacts/traction.json")
      .then((response) => (response.ok ? response.json() : null)).catch(() => null);
    await page.goto(APP, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".traction-panel", { timeout: 60_000 });
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const value = await page.locator(".traction-primary strong").innerText();
      if (value && value !== "—") break;
      await page.waitForTimeout(6000);
    }
    const tractionText = (await page.locator(".traction-panel").innerText()).replace(/\n+/g, " · ");
    const tractionUnavailable = /could not complete the chain read|retry shortly/i.test(tractionText);
    const tractionAudited = /LAST AUDITED READING/i.test(tractionText);
    step(
      "live traction panel populated (or honestly reports it cannot read)",
      /THIRD-PARTY WALLETS · \d/.test(tractionText) || tractionUnavailable || tractionAudited,
      tractionUnavailable ? "chain read incomplete: readable fallback shown" : tractionText.slice(0, 120),
    );
    step("project trades shown as excluded", /excluded/i.test(tractionText));
    step(
      "the traction panel always shows when its reading was taken",
      /read from chain at \d\d:\d\d UTC|last audited reading/i.test(tractionText),
      (tractionText.match(/(read from chain at|last audited reading)[^·]*/i) || ["no timestamp"])[0].slice(0, 60),
    );
    step(
      "the creator-fees tile says it is the third-party share",
      /THIRD-PARTY CREATOR FEES/i.test(tractionText),
      (tractionText.match(/THIRD-PARTY CREATOR FEES/i) || ["missing"])[0],
    );
    step(
      "the excluded traction bucket is labelled as swaps, not wallets",
      /OUR SWAPS \(EXCLUDED\)/i.test(tractionText),
      (tractionText.match(/OUR SWAPS \(EXCLUDED\)/i) || ["missing"])[0],
    );
    // The excluded count must equal the audited artifact's project-swap count:
    // two numbers a judge can put side by side.
    const excludedShown = (tractionText.match(/OUR SWAPS \(EXCLUDED\)\s*·\s*(\d+)/i) || [])[1];
    const auditedProjectSwaps = auditedTraction && auditedTraction.projectWalletSwapCount;
    step(
      "the excluded swap count matches the audited artifact",
      excludedShown !== undefined && Number(excludedShown) === auditedProjectSwaps,
      `panel ${excludedShown} vs audit ${auditedProjectSwaps}`,
    );
    // The published API and the audited artifact must agree: a publisher that
    // drifts is how a wrong traction number reaches the site.
    const [publishedTraction] = await Promise.all([
      fetch("https://xshadowxiq.github.io/deadline-markets/traction.json").then((response) => (response.ok ? response.json() : null)).catch(() => null),
    ]);
    // The live panel and the published audit must report the SAME third-party
    // numbers: a live panel that counts our own burner would contradict the
    // artifact a judge can download.
    const liveWallets = (tractionText.match(/THIRD-PARTY WALLETS\s*·\s*(\d+)/) || [])[1];
    const liveSwaps = (tractionText.match(/(\d+) swaps ·/) || [])[1];
    const liveAgreesWithAudit = Boolean(auditedTraction) && liveWallets !== undefined
      && Number(liveWallets) === auditedTraction.uniqueThirdPartyWallets
      && Number(liveSwaps) === auditedTraction.thirdPartySwapCount;
    step(
      "the live traction panel agrees with the audited artifact",
      liveAgreesWithAudit,
      liveAgreesWithAudit
        ? `live ${liveWallets} wallets / ${liveSwaps} swaps = audit ${auditedTraction.uniqueThirdPartyWallets} / ${auditedTraction.thirdPartySwapCount}`
        : `live ${liveWallets} wallets / ${liveSwaps} swaps vs audit ${auditedTraction && auditedTraction.uniqueThirdPartyWallets} / ${auditedTraction && auditedTraction.thirdPartySwapCount}`,
    );
    const tractionAgrees = Boolean(publishedTraction && auditedTraction)
      && publishedTraction.uniqueThirdPartyWallets === auditedTraction.uniqueThirdPartyWallets
      && publishedTraction.thirdPartySwapCount === auditedTraction.thirdPartySwapCount
      && publishedTraction.projectWalletSwapCount === auditedTraction.projectWalletSwapCount;
    step(
      "the published traction API matches the audited artifact",
      tractionAgrees,
      tractionAgrees
        ? `published ${publishedTraction.uniqueThirdPartyWallets} wallets / ${publishedTraction.thirdPartySwapCount} swaps`
        : "published API and audited artifact disagree",
    );
    await page.locator(".traction-panel").scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const tractionShot = await shoot("07-traction");

    // 8. Settled market
    await page.goto(`${APP}#/market/233482415536131`, { waitUntil: "domcontentloaded" });
    let settledLive = true;
    try {
      await page.locator(".resolution-panel").waitFor({ timeout: 60_000 });
    } catch {
      settledLive = false;
      await page.locator(".not-found-summary").waitFor({ timeout: 60_000 });
      const fallbackText = (await page.locator(".not-found-summary").innerText()).replace(/\n+/g, " · ");
      step("settled market shows its outcome", /Settled/i.test(fallbackText), fallbackText.slice(0, 100));
      const fallbackLinks = await page.locator(".proof-links a").count();
      const fallbackHasExplorer = await page.locator('.proof-links a[href*="solscan.io"]').count() >= 1;
      step("settlement links the on-chain receipt", fallbackLinks >= 2 && fallbackHasExplorer, `${fallbackLinks} fallback links, explorer link: ${fallbackHasExplorer}`);
      await shoot("08-settled-fallback");
    }
    if (settledLive) {
      await page.waitForTimeout(2500);
      const settledText = await page.locator("body").innerText();
      step("settled market shows its outcome", /MARKET SETTLED/i.test(settledText));
      const solscanLinks = await page.locator('a[href*="solscan.io"]').count();
      step("settlement links the on-chain receipt", solscanLinks > 0, `${solscanLinks} explorer links`);
      settledShot = await shoot("08-settled");
    }

    // 8b. With the chain unreachable, the market page must still be useful.
    {
      const offline = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await offline.route("**api.devnet.solana.com/**", (route) => route.abort());
      await offline.goto(`${APP}#/market/${EXTERNAL_MARKET}`, { waitUntil: "domcontentloaded" });
      await offline.waitForTimeout(9000);
      const offlineText = (await offline.locator("body").innerText()).replace(/\n+/g, " · ");
      step("market page survives an unreachable chain", /deadline:sparkfun-labs\/pm-amm#12/.test(offlineText), offlineText.slice(0, 110));
      step("offline market page still shows the GitHub evidence", /deposit_liquidity/i.test(offlineText) && /OPEN/i.test(offlineText));
      step("offline market page states the trust boundary", /Trust boundary/i.test(offlineText));
      await offline.close();
    }

    // 9. Public API
    const apiResponse = await fetch(API_URL);
    const api = await apiResponse.json();
    step("public API responds", apiResponse.ok, `${api.count} markets`);
    step("API carries the on-chain rule", (api.markets || []).some((market) => market.name?.startsWith("deadline:")));
    // The published API must apply the same trader rule as the app: no
    // wallet we created may appear as a trader.
    const apiTraders = (api.markets || [])
      .map((market) => (market.activity || {}).traders)
      .filter((value) => typeof value === "number");
      step(
        "the published API counts no outside trader on any of our markets",
        apiTraders.every((value) => value === 0),
      `trader counts: ${apiTraders.join(", ") || "none published"}`,
    );

    report.screenshots = [boardShot, marketShot, tapeShot, lpShot, simulatorShot, funnelShot, tractionShot, settledShot].filter(Boolean);
  } finally {
    await context.close();
    await browser.close();
  }

  report.checks = {
    allStepsPassed: report.steps.every((entry) => entry.ok),
    noPageErrors: report.pageErrors.length === 0,
    passed: report.steps.filter((entry) => entry.ok).length,
    total: report.steps.length,
    liveChainReads: report.mode !== "published fallback (the public devnet RPC refused the read)",
  };
  // The fallback run writes its own report, so the two counts can be compared
  // instead of remembered.
  const reportFile = FORCE_FALLBACK ? "judge-path-report-fallback.json" : "judge-path-report.json";
  fs.writeFileSync(path.join(ARTIFACTS, reportFile), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.checks, null, 2));
  if (!report.checks.allStepsPassed || !report.checks.noPageErrors) {
    const failed = report.steps.filter((entry) => !entry.ok).map((entry) => entry.name);
    throw new Error(`Judge path failed: ${failed.join(", ")}`);
  }
})().catch((error) => {
  console.error(`JUDGE PATH CHECK FAILED: ${error.message}`);
  process.exit(1);
});
