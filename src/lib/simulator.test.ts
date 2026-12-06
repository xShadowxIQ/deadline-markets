import { describe, expect, it } from "vitest";
import { deadlinePresets, describeTimeline, simulateOutcome } from "./simulator";

const NOW = Math.floor(Date.parse("2026-12-01T00:00:00Z") / 1000);

describe("rule simulator", () => {
  it("lists the close/reopen transitions with their timestamps", () => {
    const transitions = describeTimeline([
      { event: "closed", created_at: "2026-12-01T10:00:00Z" },
      { event: "reopened", created_at: "2026-12-02T10:00:00Z" },
      { event: "commented" },
    ], NOW);
    expect(transitions).toHaveLength(2);
    expect(transitions[0].kind).toBe("closed");
    expect(transitions[1].kind).toBe("reopened");
    expect(transitions[1].ts).toBeGreaterThan(transitions[0].ts);
    expect(transitions.every((transition) => transition.afterDeadline)).toBe(true);
  });

  it("verdicts YES when the issue was closed at or before the deadline", () => {
    const result = simulateOutcome(
      { title: "t", state: "closed", closed_at: "2026-11-20T10:00:00Z", html_url: "u", updated_at: "u", user: null },
      [{ event: "closed", created_at: "2026-11-20T10:00:00Z" }],
      NOW,
    );
    expect(result.outcome).toBe("yes");
    expect(result.reason).toContain("closed");
  });

  it("verdicts NO when a reopen happened after the close and before the deadline", () => {
    const result = simulateOutcome(
      { title: "t", state: "open", closed_at: null, html_url: "u", updated_at: "u", user: null },
      [
        { event: "closed", created_at: "2026-11-20T10:00:00Z" },
        { event: "reopened", created_at: "2026-11-25T10:00:00Z" },
      ],
      NOW,
    );
    expect(result.outcome).toBe("no");
    expect(result.reason).toContain("reopened");
  });

  it("ignores transitions that happen after the simulated deadline", () => {
    const result = simulateOutcome(
      { title: "t", state: "closed", closed_at: "2026-12-20T10:00:00Z", html_url: "u", updated_at: "u", user: null },
      [{ event: "closed", created_at: "2026-12-20T10:00:00Z" }],
      NOW,
    );
    expect(result.outcome).toBe("no");
    expect(result.transitions).toHaveLength(1);
    expect(result.transitions[0].afterDeadline).toBe(true);
  });

  it("offers the market deadline plus relative presets", () => {
    const presets = deadlinePresets(NOW, NOW + 86_400);
    const ids = presets.map((preset) => preset.id);
    expect(ids).toContain("market");
    expect(ids).toContain("now");
    expect(ids).toContain("7d");
    expect(ids).toContain("30d");
    const market = presets.find((preset) => preset.id === "market");
    expect(market?.deadlineTs).toBe(NOW + 86_400);
  });
});
