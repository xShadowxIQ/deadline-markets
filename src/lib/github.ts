export interface IssueRef {
  owner: string;
  repo: string;
  number: number;
}

const MARKET_PREFIX = "deadline:";
const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

function validIssue(ref: IssueRef): boolean {
  return (
    OWNER_PATTERN.test(ref.owner) &&
    REPO_PATTERN.test(ref.repo) &&
    Number.isSafeInteger(ref.number) &&
    ref.number > 0
  );
}

export function parseGitHubIssue(input: string): IssueRef | null {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" || url.hostname !== "github.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 4 || parts[2] !== "issues" || !/^[1-9]\d*$/.test(parts[3])) {
      return null;
    }
    const ref = { owner: parts[0], repo: parts[1], number: Number(parts[3]) };
    return validIssue(ref) ? ref : null;
  } catch {
    return null;
  }
}

export function encodeMarketName(ref: IssueRef): string {
  if (!validIssue(ref)) throw new Error("Invalid GitHub issue identity");
  const name = `${MARKET_PREFIX}${ref.owner}/${ref.repo}#${ref.number}`;
  if (new TextEncoder().encode(name).length > 64) {
    throw new Error("Repository name is too long for the on-chain market name");
  }
  return name;
}

export function parseMarketName(name: string): IssueRef | null {
  if (!name.startsWith(MARKET_PREFIX)) return null;
  const match = /^([^/]+)\/([^#]+)#([1-9]\d*)$/.exec(name.slice(MARKET_PREFIX.length));
  if (!match) return null;
  const ref = { owner: match[1], repo: match[2], number: Number(match[3]) };
  return validIssue(ref) ? ref : null;
}
