import { getGitHubIssues } from "./api/github";
import { ensureGitHubIdField, findIssueByGitHubId, getProjectId, updateYouTrackIssue } from "./api/youtrack";
import { createYouTrackIssue } from "./api/youtrack";
import { mapGitHubIssueToYouTrack } from "./mappers/github_to_youtrack";
import { SQLiteCache } from "./storage/sqlite_cache";
import { generateIssueHash } from "./utils/issue_hash";

async function main() {
    const cache = new SQLiteCache("./src/storage/cache.db")
    try {
        console.log("Resolving YouTrack project id...");
        const projectId = await getProjectId(cache);

        console.log("Checking if custom field exists...");
        await ensureGitHubIdField(projectId, "GitHub Issue ID");

        const since = cache.getGithubLastUpdateAt()
            ?? new Date("August 8, 2003 00:00:00").toISOString();
        console.log(`Fetching issues from GitHub since: ${since}...`);
        const gitHubIssues = await getGitHubIssues(since);

        let maxUpdatedAt = since;

        for (const gitHubIssue of gitHubIssues) {
            if (gitHubIssue.updatedAt > maxUpdatedAt) maxUpdatedAt = gitHubIssue.updatedAt;

            const newHash = generateIssueHash(gitHubIssue);

            const link = cache.getIssueLinkByGhId(gitHubIssue.id.toString());
            if (link) {
                if (link.lastHash !== newHash) {
                    // hash not identical -> update 
                    const patch = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
                    updateYouTrackIssue(link.ytId, patch);
                    cache.updateHash(gitHubIssue.id.toString(), newHash);
                }
            } else {
                // no cache, YouTrack lookup by custom field first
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

                }
                else {
                    // no cache, not found anything in YouTrack -> create
                    const issue = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
                    const created_issue = await createYouTrackIssue(issue);
                    cache.insertIssueLink({
                        ghId: gitHubIssue.id.toString(),
                        ytId: created_issue.id,
                        lastHash: newHash,
                    });
                }
            }
        }
        cache.setGithubLastUpdateAt(maxUpdatedAt);
        console.log("GitHub issues are imported to YouTrack")
    }
    catch (e: any) {
        console.error("Failed:", e.response?.status, e.response?.data || e.message);
    }
    finally {
        cache.close();
    }
}

main();