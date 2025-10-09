import axios from "axios";
import { config } from "../../utils/config";

// Create a preconfigured Axios instance for GitHub REST API
export const gh = axios.create({
    baseURL: `https://api.github.com/repos/${config.gitHub.repo}`,
    headers: {
        "Authorization": `token ${config.gitHub.token}`,
        "Accept": "application/vnd.github.v3+json",
        "User-Agent": "yt-sync-bot",
        "Content-Type": "application/json",
    },
});
