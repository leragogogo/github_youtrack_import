import Database from "better-sqlite3";

export type IssueLink = {
    ghId: string;
    ytId: string;
    lastHash: string;
}

export class SQLiteCache {
    private db: Database.Database;

    constructor(dbPath: string) {
        this.db = new Database(dbPath);
        this.ensureSchema();
    }

    close() {
        this.db.close();
    }

    private ensureSchema() {
        this.db.exec(
            ` CREATE TABLE IF NOT EXISTS issue_links(
                gh_id TEXT PRIMARY KEY,
                yt_id TEXT NOT NULL,
                last_hash TEXT NOT NULL
            );`
        );

        this.db.exec(
            ` CREATE TABLE IF NOT EXISTS sync_state(
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );`
        );
    }

    getIssueLinkByGhId(ghId: string): IssueLink | null {
        const row = this.db.prepare(
            `SELECT gh_id, yt_id, last_hash FROM issue_links WHERE gh_id = ?`
        ).get(ghId) as { gh_id: string; yt_id: string; last_hash: string } | undefined;

        if (!row) return null

        return {
            ghId: row.gh_id,
            ytId: row.yt_id,
            lastHash: row.last_hash,
        }
    }

    insertIssueLink(issueLink: IssueLink) {
        /** "Insert of update issue link" */
        this.db.prepare(
            ` INSERT INTO issue_links (gh_id, yt_id, last_hash)
            VALUES (@ghId, @ytId, @lastHash)
            ON CONFLICT(gh_id) DO UPDATE SET
            yt_id = EXCLUDED.yt_id,
            last_hash = EXCLUDED.last_hash
            `
        ).run(issueLink)
    }

    updateHash(ghId: string, hash: string) {
        this.db.prepare(
            ` UPDATE issue_links 
            SET last_hash = ?
            WHERE gh_id = ?
            `
        ).run(hash, ghId);
    }

    getGithubLastUpdateAt(): string | null {
        const row = this.db.prepare(
            ` SELECT value FROM sync_state 
            WHERE key = 'github_last_update_at'
            `
        ).get() as { value: string };

        return row ? row.value : null;
    }

    setGithubLastUpdateAt(timestamp: string) {
        /* Insert or update github last update timestamp */
        this.db.prepare(
            ` INSERT INTO sync_state (key, value)
            VALUES ('github_last_update_at', ?)
            ON CONFLICT(key) DO UPDATE 
            SET value = EXCLUDED.value
            `
        ).run(timestamp);
    }

    getProjectId(projectShortName: string): string | null {
        const row = this.db.prepare(
            ` SELECT value FROM sync_state 
            WHERE key = ?
            `
        ).get(`project_short_name:${projectShortName}`) as { value: string };

        return row ? row.value : null;
    }

    setProjectId(projectShortName: string, projectId: string) {
        /* Insert or update project id */
        this.db.prepare(
            ` INSERT INTO sync_state (key, value)
            VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE 
            SET value = EXCLUDED.value
            `
        ).run(`project_short_name:${projectShortName}`, projectId);
    }
}


