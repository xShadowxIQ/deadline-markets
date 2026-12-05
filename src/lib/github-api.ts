import type { IssueRef } from "./github";
import { resolveIssueAtDeadline } from "./resolution";
import type { GitHubIssue, GitHubTimelineEvent, Resolution } from "./resolution";

export type Fetcher = (input: RequestInfo | URL) => Promise<Response>;

const apiRoot = "https://api.github.com/repos";
const issuePath = (ref: IssueRef) =>
  `${apiRoot}/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/issues/${ref.number}`;

function responseError(res: Response, label: string): Error {
  const remaining = res.headers.get("x-ratelimit-remaining");
  const suffix = (res.status === 403 || res.status === 429) && remaining === "0"
    ? " (GitHub rate limit reached; try again shortly)"
    : "";
  return new Error(`${label} returned ${res.status}${suffix}`);
}

async function json<T>(response: Promise<Response>, label: string): Promise<T> {
  const res = await response;
  if (!res.ok) throw responseError(res, label);
  return await res.json() as T;
}

export async function fetchGitHubIssue(
  ref: IssueRef,
  fetcher: Fetcher = fetch,
): Promise<GitHubIssue> {
  return json<GitHubIssue>(fetcher(issuePath(ref)), "GitHub issue");
}

async function fetchTimeline(ref: IssueRef, fetcher: Fetcher): Promise<GitHubTimelineEvent[]> {
  const events: GitHubTimelineEvent[] = [];
  let next: string | undefined = `${issuePath(ref)}/timeline?per_page=100&page=1`;
  for (let page = 0; page < 20 && next; page += 1) {
    const response = await fetcher(next);
    if (!response.ok) throw responseError(response, "GitHub issue timeline");
    const batch = await response.json() as GitHubTimelineEvent[];
    events.push(...batch);
    const link = response.headers.get("link") ?? "";
    next = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];
    if (next && new URL(next).origin !== "https://api.github.com") {
      throw new Error("GitHub returned an unexpected timeline pagination URL");
    }
    if (batch.length < 100) return events;
  }
  if (next) throw new Error("Issue timeline is too long to verify safely (over 2,000 events)");
  return events;
}

export async function fetchIssueResolution(
  ref: IssueRef,
  deadlineTs: number,
  fetcher: Fetcher = fetch,
): Promise<{ issue: GitHubIssue; events: GitHubTimelineEvent[]; resolution: Resolution }> {
  const issue = await fetchGitHubIssue(ref, fetcher);
  const events = await fetchTimeline(ref, fetcher);
  return { issue, events, resolution: resolveIssueAtDeadline(issue, events, deadlineTs) };
}
