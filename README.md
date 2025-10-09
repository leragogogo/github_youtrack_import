# Import issues from GitHub to YouTrack
A Node.js/TypeScript service that synchronizes GitHub issues into YouTrack using GitHub Webhook.

A video demonstration: https://drive.google.com/file/d/1Rl7kOTWwY4mDv2kXW_32dIMVVe1l1qYh/view?usp=sharing

## Architecture
- **SQLiteCache** — lightweight local database to map GitHub issue IDs (`gh_id`) to YouTrack issue IDs (`yt_id`), store last sync timestamp, project id and track content hashes.
- **GitHub webhook listener** — receives `issues` events (opened, edited, closed, reopened, deleted), verifies signature, and applies corresponding actions to YouTrack.
- **Import / sync module** — in first run or when server was shut down but updates have happened, fetches issues from GitHub (using the “since” parameter)
  to import or update YouTrack issues.
- **YouTrack API module** — wraps calls to YouTrack issue endpoints: create, update, delete, search by custom field.
- **Mapping layer** — maps GitHub’s issue shape to YouTrack’s issue shape (summary, description, custom fields like “GitHub Issue ID” and “State”).

Flow overview:

1. On startup: ensure YouTrack custom field exists, ensure GitHub webhook is configured, run a full import/update.
2. The import loop ensures any missed updates (e.g., service downtime or first-time import) are synced.
3. When GitHub sends a webhook event (`issues`), the server:
   - Verifies the signature.
   - For `deleted`, finds the YouTrack issue (via cache or custom field lookup) and issues a **delete** on YouTrack + removes cache entry.
   - For all other actions, calls import logic (mapping, creating, or updating YouTrack).

## Prerequisites
Before running this service, you must have:

- A **GitHub personal access token** with `repo` and `admin:repo_hook` (or equivalent) permissions.
- A **YouTrack API token** with permissions to **create, update, delete issues** in the target project.
- A **YouTrack project** already created.
- A **Webhook secret** to verify signature for each request. You can generate it with the following command:
  ```console
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- **Node.js** (>= 14, 16 or whichever version you target).
- A **tunnel / public endpoint** (I used ngrok) for receiving GitHub webhook requests.

## Configuration
The service expects the .env file:

```python
GITHUB_TOKEN=<your_token>
GITHUB_REPO=<owner/repo>
YOUTRACK_TOKEN=<your_token>
YOUTRACK_BASE_URL=https://your-instance.youtrack.cloud/api
YOUTRACK_PROJECT_SHORT_NAME=<project_short_name>
CUSTOM_FIELD=GitHub Issue ID
WEBHOOK_SECRET=<random_string>
WEBHOOK_URL=<tunnel/public url>
PORT=3000
```

## How to run

### Clone repository
```console
git clone https://github.com/leragogogo/github_youtrack_import.git
cd github_youtrack_import
```

### Install dependencies
```console
npm install
```

### Start the service
```console
npm run webhook
```

I configured this script in package.json.
```python
"scripts": {
    "webhook": "ts-node src/server.ts"
},
```

## Limitation
Although the synchronization works reliably for most scenarios, there are still some edge cases.

1. **GitHub issue deletion during downtime.**
  - If a GitHub issue is deleted while this service is not running, the webhook event won’t be delivered.
  - Since the service only imports existing issues from GitHub, the deletion will not be mirrored to YouTrack automatically.
2. **Manual deletion of YouTrack issues.**
  - If a YouTrack issue is deleted manually, its link remains in the local cache.
  - The next synchronization run will treat the issue as still existing and skip re-importing it.
  - Workaround: implement a consistency check to verify the issue's existence.
