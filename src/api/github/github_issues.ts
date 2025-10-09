import { config } from "../../utils/config";
import { GitHubIssue } from "../../models/github_issue";
import { gh } from "./github_config";

// Fetch all GitHub issues since a specific timestamp
export async function getGitHubIssues(sinceISO: string): Promise<GitHubIssue[]> {
    const params = { state: "all", since: sinceISO, per_page: 100 }

    let issues = await gh.get(
        `/issues`,
        {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${config.gitHub.token}`,
            },
            params,
            validateStatus: () => true,
        }
    );

    return issues.data;
}