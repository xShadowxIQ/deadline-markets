export interface GitHubIssue {
  title: string;
  state: string;
  closed_at: string | null;
  html_url: string;
  updated_at: string;
  user: { login: string } | null;
}

export interface GitHubTimelineEvent {
  event: string;
  created_at?: string;
}

export interface Resolution {
  outcome: "yes" | "no";
  closedAt: string | null;
  reason: string;
}

const epoch = (value: string) => Math.floor(Date.parse(value) / 1000);

export function resolveIssueAtDeadline(
  issue: GitHubIssue,
  events: GitHubTimelineEvent[],
  deadlineTs: number,
): Resolution {
  const relevant = events
    .filter((event) => ["closed", "reopened"].includes(event.event) && event.created_at)
    .filter((event) => epoch(event.created_at!) <= deadlineTs)
    .sort((a, b) => epoch(a.created_at!) - epoch(b.created_at!));
  const fallbackClose = issue.state === "closed" && issue.closed_at && epoch(issue.closed_at) <= deadlineTs
    ? issue.closed_at
    : null;
  let closed = relevant.length === 0 && fallbackClose !== null;
  let lastClose: string | null = fallbackClose;
  let lastTransition: GitHubTimelineEvent | null = null;
  for (const event of relevant) {
    closed = event.event === "closed";
    if (closed) lastClose = event.created_at!;
    lastTransition = event;
  }
  return {
    outcome: closed ? "yes" : "no",
    closedAt: lastClose,
    reason: closed
      ? `GitHub recorded the issue closed at ${lastClose}, before the deadline.`
      : lastTransition?.event === "reopened"
        ? `GitHub recorded the issue reopened at ${lastTransition.created_at}, before the deadline.`
        : `GitHub recorded no close at or before ${new Date(deadlineTs * 1000).toISOString()}.`,
  };
}
