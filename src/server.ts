import express from "express";
import crypto from "crypto";
import { config } from "./utils/config";
import { SQLiteCache } from "./storage/sqlite_cache";
import { createYouTrackIssue, deleteYouTrackIssue, ensureGitHubIdField, findIssueByGitHubId, getProjectId, updateYouTrackIssue } from "./api/youtrack_issues";
import { importFromGitHub } from "./services/import";
import { ensureWebHookExist } from "./api/github/github_webhook";
import { getGitHubIssues } from "./api/github/github_issues";
import { generateIssueHash } from "./utils/issue_hash";
import { mapGitHubIssueToYouTrack } from "./mappers/github_to_youtrack";


/**
 * GitHub requires checking HMAC SHA-256 signature:
 *   header: X-Hub-Signature-256 = sha256=<hex>
 */
function verifySignature(rawBody: Buffer, secret: string, signatureHeader?: string): boolean {
    if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
    const their = signatureHeader.slice("sha256=".length);
    const hmac = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    return crypto.timingSafeEqual(Buffer.from(their, "hex"), Buffer.from(hmac, "hex"));
}

/**
 * Fetch GitHub issues updated since last sync, 
 * and import or update them in YouTrack.
 */
async function importOrUpdateIssues(cache: SQLiteCache, projectId: string) {
    // Get timestamp of last update
    const since = cache.getGithubLastUpdateAt()
        ?? new Date("August 8, 2003 00:00:00").toISOString();

    console.log(`Fetching issues from GitHub since: ${since}...`);
    const gitHubIssues = await getGitHubIssues(since);

    let maxUpdatedAt = since;

    for (const gitHubIssue of gitHubIssues) {
        if (gitHubIssue.updatedAt > maxUpdatedAt) maxUpdatedAt = gitHubIssue.updatedAt;

        // Calculate hash for an issue to find if update is needed
        const newHash = generateIssueHash(gitHubIssue);

        // Check if the issues in cache
        const link = cache.getIssueLinkByGhId(gitHubIssue.id.toString());
        if (link) {
            if (link.lastHash !== newHash) {
                // Hash not identical -> update 
                const patch = mapGitHubIssueToYouTrack(gitHubIssue, projectId);
                await updateYouTrackIssue(link.ytId, patch);
                cache.updateHash(gitHubIssue.id.toString(), newHash);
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

            }
            else {
                // No cache, not found anything in YouTrack -> create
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

/**
 * Initialize environment before starting webhook:
 * - Open SQLite cache
 * - Resolve YouTrack project ID
 * - Ensure required custom field
 * - Ensure GitHub webhook exists
 * - Perform initial sync
 */
async function initializeEnvironment() {
    const cache = new SQLiteCache("./src/storage/cache.db");

    console.log("Resolving YouTrack project ID...");
    const projectId = await getProjectId(cache);

    console.log("Checking or creating custom field...");
    await ensureGitHubIdField(projectId, config.youTrack.customFieldName);

    console.log("Ensuring GitHub webhook is registered...");
    await ensureWebHookExist(config.gitHub.webHookUrl);

    console.log("Performing initial GitHub → YouTrack sync...");
    await importOrUpdateIssues(cache, projectId);

    return { cache, projectId };
}

/**
 * Handle incoming GitHub webhook payloads.
 */
function setupWebhookServer(cache: SQLiteCache, projectId: string) {
    const app = express();

    app.post("/webhook/github", express.raw({ type: "application/json" }), async (req, res) => {
        console.log("[REQ]", {
            event: req.get("X-GitHub-Event"),
            sig: !!req.get("X-Hub-Signature-256"),
            ct: req.get("content-type"),
        });

        try {
            const signature = req.header("X-Hub-Signature-256");
            const event = req.header("X-GitHub-Event");

            // Validate signature.
            if (!verifySignature(req.body as Buffer, config.gitHub.webHookSecret, signature)) {
                return res.status(401).send("Invalid signature");
            }

            // Respond to webhook setup verification("ping")
            if (event === "ping") {
                console.log("Webhook ping received.");
                return res.status(200).json({ ok: true });
            }

            // Ignore unrelated events
            if (event !== "issues") {
                return res.status(200).json({ ok: true, ignoredEvent: true });
            }

            const payload = JSON.parse((req.body as Buffer).toString("utf8"));
            const { action, issue } = payload;

            if (!issue) return res.status(400).json({ error: "Missing issue in payload" });

            // Handle deletion
            if (action === "deleted") {
                let ytId = cache.getIssueLinkByGhId(issue.id.toString())?.ytId ?? null;
                if (!ytId) ytId = await findIssueByGitHubId(issue.id.toString());

                if (ytId) {
                    try {
                        await deleteYouTrackIssue(ytId);
                        cache.deleteIssueLink(issue.id.toString());
                        console.log(`Deleted YouTrack issue ${ytId} for GitHub issue ${issue.id}.`);
                        return res.status(200).json({ ok: true, action });
                    } catch {
                        console.log("Failed to delete YouTrack issue.");
                        return res.status(400).json({ error: "Failed to delete YouTrack issue" });
                    }
                }
                return res.status(200).json({ ok: true, action });
            }

            // Only process relevant actions
            const relevantAction = new Set(["closed", "edited", "opened", "reopened"]);
            if (!relevantAction.has(action)) {
                return res.status(200).json({ ok: true, ignoredAction: true });
            }

            // Update or create the corresponding YouTrack issue
            const result = await importFromGitHub(issue, projectId, cache);
            return res.status(200).json({ ok: true, action, result, ghId: issue.id });
        } catch (err) {
            console.error("Webhook error:", err);
            return res.status(500).json({ error: "server_error" });
        }
    });

    const port = 3000;
    const server = app.listen(port, () => {
        console.log(`Webhook listening on http://localhost:${port}/webhook/github`);
    });

    // Shutdown to ensure DB and server closure.
    const shutdown = () => {
        cache.close();
        server.close(() => console.log("Server was shut down."));
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

/**
 * Entry point.
 * Initializes environment and starts webhook listener.
 */
async function main() {
    const { cache, projectId } = await initializeEnvironment();
    setupWebhookServer(cache, projectId);
}

main();