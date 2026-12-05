// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ShareButtons, buildShareLinks } from "./ShareButtons";

const marketUrl = "https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821";
const text = "Will sparkfun-labs/pm-amm#12 close by Dec 12, 2026? Trading on PREDICT's pm-AMM — Solana devnet, test funds only.";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("market sharing", () => {
  it("builds encoded X and Telegram share links", () => {
    const links = buildShareLinks(marketUrl, text);
    expect(links.x).toContain("twitter.com/intent/tweet");
    expect(links.x).toContain(encodeURIComponent(marketUrl));
    expect(links.telegram).toContain("t.me/share/url");
    expect(links.telegram).toContain(encodeURIComponent(text));
  });

  it("copies the canonical market link", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareButtons marketUrl={marketUrl} text={text} />);
    fireEvent.click(screen.getByRole("button", { name: /copy link/i }));
    expect(writeText).toHaveBeenCalledWith(marketUrl);
    expect(await screen.findByRole("button", { name: /copied/i })).toBeTruthy();
  });

  it("exposes share links that need no account from the sharer", () => {
    render(<ShareButtons marketUrl={marketUrl} text={text} />);
    expect(screen.getByRole("link", { name: /share on x/i }).getAttribute("href")).toContain("twitter.com/intent/tweet");
    expect(screen.getByRole("link", { name: /share on telegram/i }).getAttribute("href")).toContain("t.me/share/url");
  });
});
