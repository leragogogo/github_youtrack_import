import { config } from "../../utils/config";
import { gh } from "./github_config";

// Structure of repo webhook
type RepoHook = {
    id: number;
    active: boolean;
    events: string[];
    config: { url?: string; content_type?: string; insecure_ssl?: string };
};

async function listWebHooks(): Promise<RepoHook[]> {
    const res = await gh.get(`/hooks`);
    return res.data as RepoHook[];
}

async function createWebHook(webHookUrl: string, events: string[]): Promise<number> {
    const body = {
        name: "web",
        active: true,
        events,
        config: {
            url: webHookUrl,
            secret: config.gitHub.webHookSecret,
            content_type: "json",
            insecure_ssl: "0",
        },
    };
    const res = await gh.post(`/hooks`, body);
    return res.data.id as number;
}

/**
 * Ensure there is a webhook pointing to `webHookUrl`,
 * subscribed to the provided `events` (default: ["issues"]),
 * active, and with the right content type + secret.
 * If it doesn’t exist, it will be created.
 */
export async function ensureWebHookExist(
    webHookUrl: string,
    events: string[] = ["issues"]
): Promise<number> {
    const hooks = await listWebHooks();

    // Find an existing hook by URL
    const existing = hooks.find(h => h.config?.url === webHookUrl);
    if (existing) return existing.id;

    // Create new if none
    const id = await createWebHook(webHookUrl, events);
    return id;
}
