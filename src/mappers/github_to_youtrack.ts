import { GitHubIssue } from "../models/github_issue";
import { YouTrackIssue } from "../models/youtrack_issue";

export function mapGitHubIssueToYouTrack(issue: GitHubIssue, projectId: string): YouTrackIssue {
    return {
        summary: issue.title,
        description: issue.body,
        project: { id: projectId },
        customFields: [
            {
                $type: "SimpleIssueCustomField",
                name: "GitHub Issue ID",
                value: issue.id.toString()
            },
            {
                $type: "StateIssueCustomField",
                name: "State",
                value: issue.state === "open" ? { name: "To do" } : { name: "Done" }
            }
        ],
    }
}