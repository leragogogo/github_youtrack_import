import axios from "axios";
import { config } from "../utils/config";
import { GitHubIssue } from "../models/github_issue";


export async function getGitHubIssues(sinceISO: string): Promise<GitHubIssue[]> {

    const params = { state: "all", since: sinceISO, per_page: 100 }

    let issues = await axios.get(
        `https://api.github.com/repos/${config.gitHub.repo}/issues`,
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