import { describe, expect, it } from "vitest";
import { encodeMarketName, parseGitHubIssue, parseMarketName } from "./github";

describe("GitHub issue identity", () => {
  it("parses a canonical public issue URL without accepting lookalikes", () => {
    expect(parseGitHubIssue("https://github.com/sparkfun-labs/pm-amm/issues/42")).toEqual({
      owner: "sparkfun-labs",
      repo: "pm-amm",
      number: 42,
    });
    expect(parseGitHubIssue("https://github.com.evil.test/a/b/issues/42")).toBeNull();
    expect(parseGitHubIssue("https://github.com/a/b/pull/42")).toBeNull();
    expect(parseGitHubIssue("https://github.com/a/b/issues/0")).toBeNull();
  });

  it("round-trips issue identity through the 64-byte on-chain name", () => {
    const name = encodeMarketName({ owner: "solana", repo: "solana", number: 123 });
    expect(name).toBe("deadline:solana/solana#123");
    expect(new TextEncoder().encode(name)).toHaveLength(26);
    expect(parseMarketName(name)).toEqual({ owner: "solana", repo: "solana", number: 123 });
    expect(parseMarketName("Some unrelated market")).toBeNull();
  });
});
