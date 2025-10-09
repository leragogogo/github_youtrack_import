export interface GitHubLabel {
    name: string;
    color?: string;
}

export interface GitHubAsignee {
    login: string;
}

export interface GitHubIssue {
    id: number;
    number: number;
    title: string;
    body: string | null;
    state: "open" | "close";
    updatedAt: string;
}