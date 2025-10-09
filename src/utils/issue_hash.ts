import crypto from "crypto";
import { GitHubIssue } from "../models/github_issue";

export function generateIssueHash(issue: GitHubIssue) {
    const stringToBeHashed = `${issue.title} ${issue.body ?? ""} ${issue.state}`;

    return crypto.createHash("sha1").update(stringToBeHashed).digest("hex");
}