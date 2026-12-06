import { resolveIssueAtDeadline } from "./resolution";
import type { GitHubIssue, GitHubTimelineEvent } from "./resolution";

export interface TimelineTransition {
  kind: "closed" | "reopened";
  at: string;
  ts: number;
  afterDeadline: boolean;
}

export interface SimulationResult {
  outcome: "yes" | "no";
  reason: string;
  closedAt: string | null;
  transitions: TimelineTransition[];
  issueState: string;
}

export interface DeadlinePreset {
  id: "market" | "now" | "7d" | "30d";
  label: string;
  deadlineTs: number;
}

const epoch = (value: string) => Math.floor(Date.parse(value) / 1000);

export function describeTimeline(events: GitHubTimelineEvent[], deadlineTs: number): TimelineTransition[] {
  return events
    .filter((event) => (event.event === "closed" || event.event === "reopened") && event.created_at)
    .map((event) => ({
      kind: event.event as "closed" | "reopened",
      at: event.created_at!,
      ts: epoch(event.created_at!),
      afterDeadline: epoch(event.created_at!) > deadlineTs,
    }))
    .sort((a, b) => a.ts - b.ts);
}

export function simulateOutcome(
  issue: GitHubIssue,
  events: GitHubTimelineEvent[],
  deadlineTs: number,
): SimulationResult {
  const resolution = resolveIssueAtDeadline(issue, events, deadlineTs);
  return {
    outcome: resolution.outcome,
    reason: resolution.reason,
    closedAt: resolution.closedAt,
    transitions: describeTimeline(events, deadlineTs),
    issueState: issue.state,
  };
}

export function deadlinePresets(now: number, marketDeadlineTs?: number): DeadlinePreset[] {
  const presets: DeadlinePreset[] = [];
  if (marketDeadlineTs) {
    presets.push({ id: "market", label: "Market deadline", deadlineTs: marketDeadlineTs });
  }
  presets.push({ id: "now", label: "Right now", deadlineTs: now });
  presets.push({ id: "7d", label: "7 days ago", deadlineTs: now - 7 * 86_400 });
  presets.push({ id: "30d", label: "30 days ago", deadlineTs: now - 30 * 86_400 });
  return presets;
}
