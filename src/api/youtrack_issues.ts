import axios from "axios";
import { YouTrackIssue } from "../models/youtrack_issue";
import { config } from "../utils/config";
import { SQLiteCache } from "../storage/sqlite_cache";

// Create a preconfigured Axios instance for YouTrack REST API
const yt = axios.create({
    baseURL: config.youTrack.baseUrl,
    headers: {
        "Authorization": `Bearer ${config.youTrack.token}`,
        "Content-Type": "application/json",
    },
});

export async function getProjectId(cache: SQLiteCache): Promise<string> {
    // Look project id firstly in the cache
    const cached = cache.getProjectId(config.youTrack.projectShortName);
    if (cached) return cached;

    // Not found in the cache -> make API call
    const response = await yt.get("/admin/projects",
        {
            params: { fields: "id,shortName" },
        }
    );
    const projects = response.data as { id: string; shortName: string }[]

    // Find project id by short name 
    const matchedProject = projects.find(p => p.shortName === config.youTrack.projectShortName)
    if (!matchedProject) throw new Error(`YouTrack project ${config.youTrack.token} not found`)

    cache.setProjectId(config.youTrack.projectShortName, matchedProject.id);
    return matchedProject.id;
}

export async function getCustomFieldByName(name: string):
    Promise<{ id: string; name: string } | null> {
    const response = await yt.get("/admin/customFieldSettings/customFields", {
        params: {
            fields: "id,name",
        },
    });

    const list = response.data as { id: string; name: string }[];
    return list.find((cf) => cf.name == name) || null;
}


export async function createCustomField(name: string):
    Promise<{ id: string; name: string }> {
    const response = await yt.post("/admin/customFieldSettings/customFields", {
        name,
        fieldType: { id: "string" },
    });
    return response.data as { id: string; name: string };
}

export async function projectHasField(projectId: string, fieldName: string):
    Promise<boolean> {
    const res = await yt.get(`/admin/projects/${projectId}/customFields`, {
        params: {
            fields: "field(id,name)",
        },
    });

    const items = res.data as { field: { id: string; name: string } }[];
    return items.some(item => item.field.name === fieldName);
}

export async function attachFieldToProject(projectId: string, fieldId: string, name: string) {
    await yt.post(`/admin/projects/${projectId}/customFields`, {
        field: {
            name: name,
            id: fieldId,
            $type: "CustomField"
        },
        $type: "SimpleProjectCustomField",
        isPublic: true,
    });
}

/**
 * Ensure custom field to hold GitHub Issue id exists,
 * and attached to the project.
 * If it doesn’t exist, it will be created and attached. 
 */
export async function ensureGitHubIdField(projectId: string, fieldName: string) {
    // Global existence
    let field = await getCustomFieldByName(fieldName);
    if (field == null) {
        console.log(`Creating global custom field '${fieldName}'…`);
        field = await createCustomField(fieldName);
    }

    // Project attachment
    const attached = await projectHasField(projectId, fieldName);
    if (!attached) {
        console.log(`Attaching '${fieldName}' to project ${projectId}…`);
        await attachFieldToProject(projectId, field.id, fieldName);
    }

    console.log(`Custom field '${fieldName}' is ready to use.`);
}

export async function findIssueByGitHubId(gitHubId: string): Promise<string | null> {
    const query = `"GitHub Issue ID": ${gitHubId}`
    const response = await yt.get("/issues",
        {
            params: {
                query: query,
                fields: "id",
            }
        }
    );
    const arr = response.data as { id: string }[];
    return arr[0]?.id || null;
}

export async function createYouTrackIssue(issue: YouTrackIssue): Promise<YouTrackIssue> {
    const response = await yt.post("/issues", issue);
    return response.data;
}

export async function deleteYouTrackIssue(issueId: string) {
    await yt.delete(`/issues/${issueId}`)
}

export async function updateYouTrackIssue(ytId: string, patch: Partial<YouTrackIssue>) {
    const payload: any = {}
    if (patch.summary) payload.summary = patch.summary;
    if (patch.description) payload.description = patch.description;
    if (patch.customFields) payload.customFields = patch.customFields;

    await yt.post(`/issues/${ytId}`, payload);

}