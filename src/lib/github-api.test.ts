import { describe, expect, it } from "vitest";
import { fetchIssueResolution } from "./github-api";

const ref = { owner: "acme", repo: "rocket", number: 7 };
const deadline = Math.floor(Date.parse("2026-12-08T16:00:00Z") / 1000);

describe("GitHub evidence fetcher", () => {
  it("returns both the issue receipt and the deterministic resolution", async () => {
    const urls: string[] = [];
    const fetcher = async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith("/issues/7")) {
        return Response.json({
          title: "Ship the release",
          state: "closed",
          closed_at: "2026-12-08T15:59:00Z",
          html_url: "https://github.com/acme/rocket/issues/7",
          updated_at: "2026-12-08T15:59:00Z",
          user: { login: "ada" },
        });
      }
      return Response.json([{ event: "closed", created_at: "2026-12-08T15:59:00Z" }]);
    };
    const result = await fetchIssueResolution(ref, deadline, fetcher);
    expect(result.issue.title).toBe("Ship the release");
    expect(result.resolution.outcome).toBe("yes");
    expect(urls).toEqual([
      "https://api.github.com/repos/acme/rocket/issues/7",
      "https://api.github.com/repos/acme/rocket/issues/7/timeline?per_page=100&page=1",
    ]);
  });

  it("follows timeline pagination before deciding the outcome", async () => {
    const timelineUrls: string[] = [];
    const fetcher = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/issues/7")) {
        return Response.json({
          title: "Long running issue", state: "open", closed_at: null,
          html_url: "https://github.com/acme/rocket/issues/7",
          updated_at: "2026-12-08T15:30:00Z", user: { login: "ada" },
        });
      }
      timelineUrls.push(url);
      if (url.endsWith("page=1")) {
        return Response.json(Array(100).fill({ event: "commented", created_at: "2026-12-01T12:00:00Z" }), {
          headers: { link: '<https://api.github.com/repos/acme/rocket/issues/7/timeline?per_page=100&page=2>; rel="next"' },
        });
      }
      return Response.json([
        { event: "closed", created_at: "2026-12-08T15:00:00Z" },
        { event: "reopened", created_at: "2026-12-08T15:30:00Z" },
      ]);
    };
    const result = await fetchIssueResolution(ref, deadline, fetcher);
    expect(result.resolution.outcome).toBe("no");
    expect(result.resolution.reason).toContain("reopened");
    expect(timelineUrls).toHaveLength(2);
  });

  it("surfaces a shared-IP rate limit during the timeline evidence check", async () => {
    const fetcher = async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/issues/7")) {
        return Response.json({
          title: "Open issue", state: "open", closed_at: null,
          html_url: "https://github.com/acme/rocket/issues/7",
          updated_at: "2026-12-04T12:00:00Z", user: { login: "ada" },
        });
      }
      return new Response(null, { status: 403, headers: { "x-ratelimit-remaining": "0" } });
    };
    await expect(fetchIssueResolution(ref, deadline, fetcher))
      .rejects.toThrow("GitHub rate limit reached");
  });
});
