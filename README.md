# D2C Bridge Server

Local Express server that orchestrates the Figma-to-code compilation pipeline.

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your API key and model preferences
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `AI_PROVIDER` | `anthropic` | `"anthropic"` or `"openai"` |
| `AI_MODEL` | `claude-3-5-sonnet-20240620` | Model name |
| `AI_API_KEY` | — | API key (required) |
| `AI_BASE_URL` | — | Optional custom endpoint for proxies |

## Running

```bash
npm run dev     # Development with hot-reload
npm run start   # Production
```

Server starts at `http://localhost:3000`.

## API

### `POST /compile/start`

Creates a compile job and returns a `jobId`. The actual generation runs in the background so the HTTP response is immediate.

**Request:**
```json
{
  "clientRepoPath": "/absolute/path/to/client-repo",
  "penBlueprint": { "type": "document", "name": "...", "children": [...] },
  "screenshotBase64": "iVBOR... (optional)",
  "framework": "react"
}
```

**Response:**
```json
{
  "jobId": "abc123..."
}
```

### `GET /compile/stream/:jobId`

Server-Sent Events endpoint for streaming job progress. Connect with `EventSource`.

**Events:**

| Event | Data | Description |
|-------|------|-------------|
| `status` | `{ message: "Turn 1/3 — generating..." }` | Current phase |
| `token` | `{ chars: 4200, turnChars: 1400, turn: 1 }` | Running character count |
| `turn-complete` | `{ turn: 1, filesSoFar: 7 }` | Finished a generation turn |
| `files-written` | `{ count: 9, paths: [...] }` | Files saved to disk |
| `warnings` | `{ messages: [...] }` | Asset export reminders |
| `done` | `{ success: true, filesWritten: [...], count: 9 }` | Job complete |
| `error` | `{ message: "..." }` | Job failed |

Events are replayed when a client reconnects, so temporary disconnects don't lose progress.

### `POST /compile` (legacy)

Single-request synchronous endpoint. Kept for backward compatibility, but new clients should use `/compile/start` + `/compile/stream/:jobId`.

### `GET /health`

Returns `{ "status": "ok" }`.

## Architecture

```
POST /compile/start
  → Validate request (Zod)
  → Create in-memory compile job
  → Return { jobId }
  → (background) Read .ai-project-context.md from client repo
  → (background) Build system prompt (framework-aware + color palette)
  → (background) Stream LLM tokens (Anthropic or OpenAI SDK)
  → (background) Multi-turn conversation (up to 3 turns)
  → (background) Parse delimiter-based output
  → (background) Validate with Zod
  → (background) Write files to client repo
  → (background) Emit SSE events

GET /compile/stream/:jobId
  → Replay stored events
  → Stream new events as they are emitted
```

## Files

| File | Purpose |
|------|---------|
| `src/index.ts` | Express server entry point |
| `src/routes/compile.ts` | /compile/start + /compile/stream + legacy POST /compile handlers |
| `src/prompts/system.ts` | System prompt builder (framework-aware) |
| `src/prompts/frameworkExamples.ts` | Framework-specific examples and rules |
| `src/schemas/penBlueprint.ts` | Zod schemas for design blueprint |
| `src/schemas/llmResponse.ts` | Zod schemas + delimiter parser |
| `src/services/contextReader.ts` | Reads .ai-project-context.md |
| `src/services/fileWriter.ts` | Writes files to disk |
| `src/services/llmProvider.ts` | Provider interface |
| `src/services/providers/anthropic.ts` | Anthropic SDK implementation |
| `src/services/providers/openai.ts` | OpenAI SDK implementation |
