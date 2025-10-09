import dotenv from 'dotenv'

dotenv.config()

// Raise error if any of needed environment variable is missing
function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
}

// Configurate values from .env
export const config = {
    gitHub: {
        token: requireEnv("GITHUB_TOKEN"),
        repo: requireEnv("GITHUB_REPO"),
        webHookSecret: requireEnv("WEBHOOK_SECRET"),
        webHookUrl: requireEnv("WEBHOOK_URL"),
    },
    youTrack: {
        token: requireEnv("YOUTRACK_TOKEN"),
        baseUrl: requireEnv("YOUTRACK_BASE_URL"),
        projectShortName: requireEnv("YOUTRACK_PROJECT_SHORT_NAME"),
        customFieldName: requireEnv("CUSTOM_FIELD"),
    }
}