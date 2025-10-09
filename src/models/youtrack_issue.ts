export interface YouTrackProject {
    id: string;
}

export interface YouTrackCustomField {
    $type: string;
    name: string;
    value: { name: string } | string;
}

export interface YouTrackIssue {
    id?: string;
    summary: string;
    description: string | null;
    project: YouTrackProject;
    customFields?: YouTrackCustomField[];
}