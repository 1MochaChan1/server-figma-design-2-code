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

### `POST /compile`

Receives design data from the Figma plugin and generates code files.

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
  "success": true,
  "filesWritten": ["/abs/path/src/components/Hero.tsx", "..."],
  "count": 5
}
```

### `GET /health`

Returns `{ "status": "ok" }`.

## Architecture

```
POST /compile
  → Validate request (Zod)
  → Read .ai-project-context.md from client repo
  → Build system prompt (framework-aware)
  → Call LLM (Anthropic or OpenAI SDK)
  → Parse delimiter-based output
  → Validate with Zod
  → Write files to client repo
  → Return response
```

## Files

| File | Purpose |
|------|---------|
| `src/index.ts` | Express server entry point |
| `src/routes/compile.ts` | POST /compile handler + retry logic |
| `src/prompts/system.ts` | System prompt builder (framework-aware) |
| `src/prompts/frameworkExamples.ts` | Framework-specific examples and rules |
| `src/schemas/penBlueprint.ts` | Zod schemas for design blueprint |
| `src/schemas/llmResponse.ts` | Zod schemas + delimiter parser |
| `src/services/contextReader.ts` | Reads .ai-project-context.md |
| `src/services/fileWriter.ts` | Writes files to disk |
| `src/services/llmProvider.ts` | Provider interface |
| `src/services/providers/anthropic.ts` | Anthropic SDK implementation |
| `src/services/providers/openai.ts` | OpenAI SDK implementation |
