import { createYouTrackIssue, findIssueByGitHubId, updateYouTrackIssue } from "../api/youtrack_issues";
import { mapGitHubIssueToYouTrack } from "../mappers/github_to_youtrack";
import { GitHubIssue } from "../models/github_issue";
import { SQLiteCache } from "../storage/sqlite_cache";
import { generateIssueHash } from "../utils/issue_hash";

export async function importFromGitHub(
    gitHubIssue: GitHubIssue,
    projectId: string,
    cache: SQLiteCache
) {
    const newHash = generateIssueHash(gitHubIssue);

    // Check if the issues in cache
    const link = cache.getIssueLinkByGhId(gitHubIssue.id.toString());
    if (link) {
        if (link.lastHash !== newHash) {
            // Hash not identical -> update 
            const patch = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
            updateYouTrackIssue(link.ytId, patch);
            cache.updateHash(gitHubIssue.id.toString(), newHash);
            console.log(`Issue ${link.ytId} was updated`)
        }
    } else {
        // No cache, YouTrack lookup by custom field first
        const existing = await findIssueByGitHubId(gitHubIssue.id.toString());
        if (existing) {
            cache.insertIssueLink(
                {
                    ghId: gitHubIssue.id.toString(),
                    ytId: existing,
                    lastHash: newHash
                }
            );
            const patch = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
            await updateYouTrackIssue(existing, patch);
            console.log(`Issue ${existing} was updated`)

        }
        else {
            // No cache, not found anything in YouTrack -> create
            const youTrackIssue = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
            const created_issue = await createYouTrackIssue(youTrackIssue);
            cache.insertIssueLink({
                ghId: gitHubIssue.id.toString(),
                ytId: created_issue.id ?? "",
                lastHash: newHash,
            });
            console.log(`Issue ${created_issue.id} was created`)
        }
    }
}