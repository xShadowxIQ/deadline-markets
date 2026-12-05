import { describe, expect, it } from "vitest";
import { resolveIssueAtDeadline } from "./resolution";

const issue = {
  title: "Ship the release",
  state: "open",
  closed_at: null,
  html_url: "https://github.com/acme/rocket/issues/7",
  updated_at: "2026-12-04T12:00:00Z",
  user: { login: "ada" },
};

const deadline = Math.floor(Date.parse("2026-12-08T16:00:00Z") / 1000);

describe("deadline resolution", () => {
  it("resolves YES when the issue was closed before the deadline", () => {
    const result = resolveIssueAtDeadline(issue, [
      { event: "closed", created_at: "2026-12-08T15:59:00Z" },
    ], deadline);
    expect(result.outcome).toBe("yes");
    expect(result.closedAt).toBe("2026-12-08T15:59:00Z");
  });

  it("resolves NO when a closed issue was reopened before the deadline", () => {
    const result = resolveIssueAtDeadline(issue, [
      { event: "closed", created_at: "2026-12-08T12:00:00Z" },
      { event: "reopened", created_at: "2026-12-08T13:00:00Z" },
    ], deadline);
    expect(result.outcome).toBe("no");
    expect(result.reason).toContain("reopened");
  });

  it("counts a close exactly equal to the deadline as closed", () => {
    const result = resolveIssueAtDeadline(issue, [
      { event: "closed", created_at: "2026-12-08T16:00:00Z" },
    ], deadline);
    expect(result.outcome).toBe("yes");
    expect(result.closedAt).toBe("2026-12-08T16:00:00Z");
  });

  it("falls back to GitHub's closed_at receipt when the timeline is empty", () => {
    const result = resolveIssueAtDeadline({
      ...issue,
      state: "closed",
      closed_at: "2026-12-08T15:00:00Z",
    }, [], deadline);
    expect(result.outcome).toBe("yes");
    expect(result.closedAt).toBe("2026-12-08T15:00:00Z");
  });
});
