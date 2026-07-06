import { Router, Request, Response } from "express";
import { z } from "zod";
import { readProjectContext } from "../services/contextReader";
import { writeFiles } from "../services/fileWriter";
import { buildSystemPrompt } from "../prompts/system";
import type { ColorInfo } from "../prompts/system";
import { llmResponseSchema } from "../schemas/llmResponse";
import type {
  LLMProvider,
  Message,
  MessageContent,
} from "../services/llmProvider";
import type { GeneratedFile } from "../schemas/llmResponse";
import { AnthropicProvider } from "../services/providers/anthropic";
import { OpenAIProvider } from "../services/providers/openai";

const compileRequestSchema = z.object({
  clientRepoPath: z.string().min(1),
  penBlueprint: z.record(z.string(), z.unknown()),
  screenshotBase64: z.string().min(1).optional(),
  framework: z
    .enum([
      "auto",
      "react",
      "vue",
      "svelte",
      "angular",
      "flutter",
      "swiftui",
      "compose",
      "generic",
    ])
    .default("auto"),
});

interface StoredEvent {
  event: string;
  data: unknown;
  ts: number;
}

interface CompileJob {
  id: string;
  createdAt: number;
  params: z.infer<typeof compileRequestSchema>;
  status: "pending" | "running" | "completed" | "error";
  events: StoredEvent[];
  emitter?: (event: string, data: unknown) => void;
  result?:
    | {
        success: true;
        filesWritten: string[];
        count: number;
        warnings: string[];
        elapsedMs: number;
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
      }
    | { success: false; error: string; message?: string };
}

const jobs = new Map<string, CompileJob>();

function createJob(params: z.infer<typeof compileRequestSchema>): CompileJob {
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const job: CompileJob = {
    id,
    createdAt: Date.now(),
    params,
    status: "pending",
    events: [],
  };
  jobs.set(id, job);
  return job;
}

function emitEvent(job: CompileJob, event: string, data: unknown) {
  job.events.push({ event, data, ts: Date.now() });
  try {
    job.emitter?.(event, data);
  } catch (e) {
    // Emitter may fail if client disconnected; events are still stored
  }
}

function cleanupOldJobs() {
  const cutoff = Date.now() - 30 * 60 * 1000; // 30 minutes
  for (const [id, job] of jobs) {
    if (job.createdAt < cutoff) {
      jobs.delete(id);
    }
  }
}

function setupSSEResponse(res: Response) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
}

export const compileRouter = Router();

/**
 * Start a compile job. Returns immediately with a jobId.
 * The actual generation runs in the background and can be streamed via
 * GET /compile/stream/:jobId using EventSource.
 */
compileRouter.post("/start", async (req: Request, res: Response) => {
  const parsed = compileRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid request body",
      details: parsed.error.issues,
    });
    return;
  }

  cleanupOldJobs();
  const job = createJob(parsed.data);

  console.log(
    "[d2c-bridge] Job started:",
    job.id,
    "repo:",
    job.params.clientRepoPath,
  );

  res.json({ jobId: job.id });

  // Run compilation in background after response is sent
  setImmediate(() => {
    runCompileJob(job).catch((err) => {
      console.error("[d2c-bridge] Job failed:", err);
      job.status = "error";
      job.result = {
        success: false,
        error: "Job failed",
        message: err.message,
      };
      emitEvent(job, "error", {
        error: "Internal server error",
        message: err instanceof Error ? err.message : "Unknown error",
      });
    });
  });
});

/**
 * Stream job events via Server-Sent Events for EventSource consumption.
 */
compileRouter.get("/stream/:jobId", (req: Request, res: Response) => {
  const jobId = Array.isArray(req.params.jobId)
    ? req.params.jobId[0]
    : req.params.jobId;
  const job = jobs.get(jobId);

  if (!job) {
    setupSSEResponse(res);
    res.write(
      `event: error\ndata: ${JSON.stringify({ message: "Job not found" })}\n\n`,
    );
    res.end();
    return;
  }

  setupSSEResponse(res);

  // Replay all events that were emitted before the client connected
  for (const e of job.events) {
    res.write(`event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`);
  }
  if (typeof (res as any).flush === "function") {
    (res as any).flush();
  }

  // Register emitter for future events
  job.emitter = (event, data) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    if (typeof (res as any).flush === "function") {
      (res as any).flush();
    }
  };

  // If job already finished, send done/error immediately and close
  if (job.status === "completed" || job.status === "error") {
    if (job.result?.success) {
      emitEvent(job, "done", job.result);
    } else if (job.result && !job.result.success) {
      emitEvent(job, "error", {
        error: job.result.error,
        message: job.result.message,
      });
    }
    res.end();
    job.emitter = undefined;
    return;
  }

  req.on("close", () => {
    job.emitter = undefined;
    console.log(`[d2c-bridge] Stream client disconnected from job ${job.id}`);
  });
});

/**
 * Debug endpoint: streams SSE events for 60 seconds without calling any LLM.
 */
compileRouter.post("/echo", async (req: Request, res: Response) => {
  await runEchoStream(req, res);
});

/**
 * GET version of the echo endpoint for native EventSource testing.
 */
compileRouter.get("/echo-sse", async (req: Request, res: Response) => {
  await runEchoStream(req, res);
});

async function runEchoStream(req: Request, res: Response) {
  setupSSEResponse(res);

  const startTime = Date.now();
  let clientDisconnected = false;

  console.log("[d2c-bridge] Echo connection opened");

  req.on("close", () => {
    clientDisconnected = true;
    console.log(
      `[d2c-bridge] Echo client disconnected at T+${Date.now() - startTime}ms`,
    );
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientDisconnected || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    if (typeof (res as any).flush === "function") {
      (res as any).flush();
    }
  };

  sendEvent("status", { message: "Echo stream started" });

  let elapsed = 0;
  const interval = setInterval(() => {
    if (clientDisconnected || res.writableEnded) {
      clearInterval(interval);
      return;
    }
    elapsed += 5;
    sendEvent("token", { chars: elapsed * 100, elapsedSeconds: elapsed });
    res.write(":ping\n\n");
    if (typeof (res as any).flush === "function") {
      (res as any).flush();
    }
  }, 5000);

  setTimeout(() => {
    clearInterval(interval);
    if (!clientDisconnected && !res.writableEnded) {
      sendEvent("done", {
        success: true,
        message: "Echo complete — 60s survived",
      });
    }
    res.end();
    console.log(`[d2c-bridge] Echo complete at T+${Date.now() - startTime}ms`);
  }, 60000);
}

async function runCompileJob(job: CompileJob) {
  const emit = (event: string, data: unknown) => emitEvent(job, event, data);
  const startTime = Date.now();

  job.status = "running";
  console.log("[d2c-bridge] ─ Job running:", job.id, "──");

  const { clientRepoPath, penBlueprint, screenshotBase64, framework } =
    job.params;
  const blueprintKeys = Object.keys(penBlueprint);
  console.log("[d2c-bridge] Repo path:", clientRepoPath);
  console.log("[d2c-bridge] Blueprint keys:", blueprintKeys.join(", "));
  console.log(
    "[d2c-bridge] Screenshot:",
    screenshotBase64 ? `${screenshotBase64.length} chars` : "skipped",
  );
  console.log("[d2c-bridge] Framework:", framework);

  // Basic blueprint validation
  if (!penBlueprint.type || penBlueprint.type !== "document") {
    console.error("[d2c-bridge] Blueprint missing type:document");
    emit("error", { error: "Invalid penBlueprint: missing type 'document'" });
    job.status = "error";
    job.result = {
      success: false,
      error: "Invalid penBlueprint: missing type 'document'",
    };
    return;
  }
  console.log(
    "[d2c-bridge] Blueprint valid. Design name:",
    penBlueprint.name || "unnamed",
  );

  emit("status", { message: "Reading project context..." });
  console.log("[d2c-bridge] Reading .ai-project-context.md...");
  const projectContext = readProjectContext(clientRepoPath);
  console.log(
    "[d2c-bridge] Context loaded. Length:",
    projectContext.length,
    "chars",
  );

  // Detect image nodes for asset placeholders + warnings
  const imageNodes = collectImageNodes(penBlueprint);
  if (imageNodes.length > 0) {
    console.log(
      "[d2c-bridge] Detected",
      imageNodes.length,
      "image node(s):",
      imageNodes.map((n) => n.name).join(", "),
    );
  }

  // Extract dominant colors so the LLM preserves the design palette
  const colorPalette = extractColorPalette(penBlueprint);
  if (colorPalette.length > 0) {
    console.log(
      "[d2c-bridge] Color palette:",
      colorPalette.map((c) => c.hex).join(", "),
    );
  }

  const systemPrompt = buildSystemPrompt(
    projectContext,
    framework,
    imageNodes,
    colorPalette,
  );
  const penBlueprintJson = JSON.stringify(penBlueprint, null, 2);

  const provider = createProvider();
  const providerName = process.env.AI_PROVIDER || "anthropic";
  const modelName = process.env.AI_MODEL || "unknown";
  console.log(`[d2c-bridge] Calling LLM (${providerName}/${modelName})...`);

  const messages: Message[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: buildUserContent(penBlueprintJson, screenshotBase64),
    },
  ];

  // Multi-turn generation loop: up to 3 turns, preserving conversation history
  const MAX_TURNS = 3;
  let accumulatedFiles: GeneratedFile[] = [];
  let lastError: Error | undefined;
  let totalChars = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalTokens = 0;

  emit("status", { message: "Generating code..." });

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    console.log(`[d2c-bridge] Turn ${turn + 1}/${MAX_TURNS}`);
    emit("status", {
      message: `Turn ${turn + 1}/${MAX_TURNS} — generating...`,
    });

    try {
      let turnChars = 0;
      let chunkCount = 0;
      let firstChunkReceived = false;
      let turnInputTokens = 0;
      let turnOutputTokens = 0;
      let turnTokens = 0;
      const result = await provider.generateCode(messages, (chunk) => {
        chunkCount++;
        if (!firstChunkReceived) {
          firstChunkReceived = true;
          const elapsed = Date.now() - startTime;
          console.log(
            `[d2c-bridge] First provider chunk received at T+${elapsed}ms (turn ${turn + 1})`,
          );
        }
        turnChars += chunk.length;
        totalChars += chunk.length;

        emit("token", {
          chars: totalChars,
          turnChars,
          turn: turn + 1,
        });
      });

      // Token counts are only available once the stream completes
      turnInputTokens = result.inputTokens ?? 0;
      turnOutputTokens = result.outputTokens ?? 0;
      turnTokens = result.totalTokens ?? 0;
      totalInputTokens += turnInputTokens;
      totalOutputTokens += turnOutputTokens;
      totalTokens += turnTokens;

      console.log(
        `[d2c-bridge] Turn ${turn + 1} stream complete: ${chunkCount} chunks, ${turnChars} chars, ${turnTokens} tokens`,
      );

      // Add assistant response to conversation history
      messages.push({ role: "assistant", content: result.rawOutput });

      // Merge with previously accumulated files (newer files overwrite older)
      accumulatedFiles = mergeFiles(accumulatedFiles, result.files);

      // Post-generation validation
      const missingFiles = findMissingImports(accumulatedFiles, clientRepoPath);
      const commentedComponents = findCommentedComponents(accumulatedFiles);
      const truncated = isOutputTruncated(
        result.rawOutput,
        result.finishReason,
      );

      console.log(
        `[d2c-bridge] Turn ${turn + 1} complete. Files so far: ${accumulatedFiles.length}, truncated: ${truncated}, missing: ${missingFiles.length}, commented: ${commentedComponents.length}`,
      );

      emit("turn-complete", {
        turn: turn + 1,
        filesSoFar: accumulatedFiles.length,
        truncated,
        missingFiles,
        commentedComponents,
        inputTokens: turnInputTokens,
        outputTokens: turnOutputTokens,
        totalTokens: turnTokens,
      });

      if (
        missingFiles.length === 0 &&
        commentedComponents.length === 0 &&
        !truncated
      ) {
        break; // Success
      }

      if (turn === MAX_TURNS - 1) {
        console.log(
          "[d2c-bridge] Reached max turns. Proceeding with best-effort output.",
        );
        break;
      }

      const followUp = buildContinuationPrompt(
        accumulatedFiles,
        missingFiles,
        commentedComponents,
        truncated,
      );
      messages.push({ role: "user", content: followUp });
    } catch (e) {
      lastError = e as Error;
      if (
        e instanceof Error &&
        e.message.includes("No files found") &&
        turn < MAX_TURNS - 1
      ) {
        console.log(
          `[d2c-bridge] Parse failed, asking for format correction (turn ${turn + 2}/${MAX_TURNS})...`,
        );
        emit("status", { message: "Fixing output format..." });
        messages.push({
          role: "user",
          content:
            "Your previous response could not be parsed. You MUST use the ===FILE: path=== delimiter format. Each file starts with ===FILE: path=== and ends at the next ===FILE: or ===END===. Write code RAW — no JSON escaping. Output ONLY delimited files.",
        });
      } else {
        throw e;
      }
    }
  }

  if (accumulatedFiles.length === 0) {
    throw lastError || new Error("LLM call failed");
  }

  const files = accumulatedFiles;
  console.log(
    "[d2c-bridge] LLM returned",
    files.length,
    "file(s) total (across all turns)",
  );
  files.forEach((f) =>
    console.log("[d2c-bridge]   →", f.path, `(${f.content.length} chars)`),
  );

  const validated = llmResponseSchema.parse({ files });

  emit("status", { message: "Writing files to disk..." });
  console.log("[d2c-bridge] Writing files to disk...");
  const written = writeFiles(validated.files, clientRepoPath);

  emit("files-written", {
    count: written.length,
    paths: written.map((p) => p),
  });

  const elapsed = Date.now() - startTime;
  console.log(
    `[d2c-bridge] Done in ${elapsed}ms. Wrote ${written.length} file(s).`,
  );

  const warnings = buildAssetWarnings(imageNodes);
  if (warnings.length > 0) {
    console.log("[d2c-bridge] Warnings:", warnings);
  }

  emit("warnings", { messages: warnings });

  const result = {
    success: true as const,
    filesWritten: written.map((p) => p),
    count: written.length,
    warnings,
    elapsedMs: elapsed,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    totalTokens,
  };
  job.result = result;
  job.status = "completed";
  emit("done", result);
}

function createProvider(): LLMProvider {
  const provider = process.env.AI_PROVIDER;
  const apiKey = process.env.AI_API_KEY;
  const baseURL = process.env.AI_BASE_URL || undefined;

  if (!apiKey) {
    throw new Error("AI_API_KEY is not set in .env");
  }

  switch (provider) {
    case "openai":
      return new OpenAIProvider(apiKey, baseURL);
    case "anthropic":
    default:
      return new AnthropicProvider(apiKey, baseURL);
  }
}

function buildUserContent(
  penBlueprintJson: string,
  screenshotBase64?: string,
): MessageContent[] {
  const content: MessageContent[] = [
    {
      type: "text",
      text: `Here is the penBlueprint JSON representing the design structure:\n\n\`\`\`json\n${penBlueprintJson}\n\`\`\`\n\nGenerate the code files for this design using the ===FILE: delimiter format specified in your instructions.`,
    },
  ];

  if (screenshotBase64) {
    content.push({
      type: "image_url",
      image_url: {
        url: `data:image/png;base64,${screenshotBase64}`,
      },
    });
  }

  return content;
}

/**
 * Detects truncation using both the provider's finish_reason signal and
 * the presence of the closing ===END=== delimiter.
 */
function isOutputTruncated(rawOutput: string, finishReason?: string): boolean {
  if (finishReason === "length") {
    console.log("[d2c-bridge] Provider reported finish_reason=length");
    return true;
  }

  const trimmed = rawOutput.trim();
  const endsCleanly = trimmed.endsWith("===END===");

  if (!endsCleanly) {
    console.log(
      "[d2c-bridge] Output does not end with ===END===, assuming truncated",
    );
    return true;
  }

  return false;
}

/**
 * Builds a follow-up user prompt asking the LLM to continue from previous output.
 */
function buildContinuationPrompt(
  accumulatedFiles: GeneratedFile[],
  missingFiles: string[],
  commentedComponents: string[],
  truncated: boolean,
): string {
  const issues: string[] = [];

  if (truncated) {
    issues.push(
      "Your previous response was cut off before completion. Continue from exactly where you stopped.",
    );
  }

  if (missingFiles.length > 0) {
    issues.push(`Missing files: ${missingFiles.join(", ")}`);
  }

  if (commentedComponents.length > 0) {
    issues.push(
      `Commented-out components (generate these fully): ${commentedComponents.join(", ")}`,
    );
  }

  const existingPaths = accumulatedFiles.map((f) => `- ${f.path}`).join("\n");

  return `Your previous output was incomplete. ${issues.join("; ")}.

Generate the missing/incomplete files. If a file was cut off, send its complete version again — it will overwrite the partial one.

Existing complete files (do not regenerate unless you are completing a truncated one):
${existingPaths}

Use the same framework, styling, and conventions as before. Match the screenshot. Write code RAW — no JSON escaping. Do NOT comment out any components.`;
}

/**
 * Extracts the dominant solid fill colors from the blueprint.
 */
function extractColorPalette(node: unknown): ColorInfo[] {
  const colorMap = new Map<string, ColorInfo>();

  function walk(n: any) {
    if (!n || typeof n !== "object") return;

    if (Array.isArray(n.fills)) {
      for (const fill of n.fills) {
        if (fill?.type === "solid" && fill.color) {
          const hex = rgbaToHex(
            fill.color.r,
            fill.color.g,
            fill.color.b,
            fill.color.a,
          );
          const existing = colorMap.get(hex);
          if (existing) {
            existing.count++;
            if (n.name && !existing.names.includes(n.name)) {
              existing.names.push(n.name);
            }
          } else {
            colorMap.set(hex, {
              hex,
              count: 1,
              names: n.name ? [n.name] : [],
            });
          }
        }
      }
    }

    if (Array.isArray(n.children)) {
      for (const child of n.children) {
        walk(child);
      }
    }
  }

  walk(node);

  return Array.from(colorMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function rgbaToHex(r: number, g: number, b: number, a?: number): string {
  const toHex = (n: number) =>
    Math.round(n * 255)
      .toString(16)
      .padStart(2, "0");
  if (a !== undefined && a < 1) {
    return `#${toHex(r)}${toHex(g)}${toHex(b)}${toHex(a)}`;
  }
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Recursively collects image nodes from the blueprint tree.
 */
function collectImageNodes(node: unknown): Array<{ id: string; name: string }> {
  const images: Array<{ id: string; name: string }> = [];

  if (!node || typeof node !== "object") {
    return images;
  }

  const record = node as Record<string, unknown>;

  if (record.type === "image") {
    images.push({
      id: String(record.id || ""),
      name: String(record.name || ""),
    });
  }

  if (Array.isArray(record.children)) {
    for (const child of record.children) {
      images.push(...collectImageNodes(child));
    }
  }

  return images;
}

/**
 * Builds human-readable asset export warnings.
 */
function buildAssetWarnings(
  imageNodes: Array<{ id: string; name: string }>,
): string[] {
  return imageNodes.map((img) => {
    const filename = `${toKebabCase(img.name)}.png`;
    return `Export "${img.name}" from Figma and save it as /assets/${filename}`;
  });
}

/**
 * Converts a string to kebab-case for asset filenames.
 */
function toKebabCase(str: string): string {
  return str
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .toLowerCase();
}

/**
 * Finds local imports in generated files that don't have a corresponding file in the array.
 */
function findMissingImports(
  files: GeneratedFile[],
  _clientRepoPath: string,
): string[] {
  const filePaths = new Set(files.map((f) => f.path));
  const missing: string[] = [];

  // Regex to match local imports: import ... from './path' or import ... from "../path"
  const importRegex =
    /(?:import|require)\s*[\s\S]*?\s*(?:from\s*['"]|['"]\s*require\s*\(\s*['"])(\.[^'"]+)['"]/g;

  for (const file of files) {
    let match;
    while ((match = importRegex.exec(file.content)) !== null) {
      const importPath = match[1];

      // Resolve the import path relative to the current file
      const fileDir = file.path.substring(0, file.path.lastIndexOf("/"));
      const resolvedPath = resolveImportPath(fileDir, importPath);

      // Check if the resolved path exists in the files array
      // Try with and without extensions
      const hasExtension = resolvedPath.match(/\.(tsx?|jsx?|vue|svelte)$/);
      const pathToCheck = hasExtension ? resolvedPath : `${resolvedPath}.tsx`;

      if (!filePaths.has(pathToCheck) && !filePaths.has(resolvedPath)) {
        missing.push(pathToCheck);
      }
    }
  }

  return [...new Set(missing)];
}

/**
 * Resolves an import path relative to a base directory.
 */
function resolveImportPath(baseDir: string, importPath: string): string {
  if (!baseDir) return importPath;

  const parts = baseDir.split("/");
  const importParts = importPath.split("/");

  for (const part of importParts) {
    if (part === "..") {
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }

  return parts.join("/");
}

/**
 * Merges new files into an accumulated set. Newer files overwrite older ones by path.
 */
function mergeFiles(
  accumulated: GeneratedFile[],
  newFiles: GeneratedFile[],
): GeneratedFile[] {
  const fileMap = new Map<string, GeneratedFile>();

  for (const file of accumulated) {
    fileMap.set(file.path, file);
  }
  for (const file of newFiles) {
    fileMap.set(file.path, file); // overwrites older
  }

  return Array.from(fileMap.values());
}

/**
 * Finds commented-out component references in generated files.
 * Detects patterns like: {/* <ComponentName /> *\/} or {/* <ComponentName> *\/}
 * Also detects Svelte comments: <!-- <ComponentName --> or <!-- <ComponentName /> -->
 */
function findCommentedComponents(files: GeneratedFile[]): string[] {
  const components: string[] = [];
  // Match JSX comments and Svelte HTML comments containing component tags
  const commentRegex = /(?:\{\/\*|<!--)\s*<([A-Z][a-zA-Z0-9]*)/g;

  for (const file of files) {
    let match;
    while ((match = commentRegex.exec(file.content)) !== null) {
      const componentName = match[1];
      if (!components.includes(componentName)) {
        components.push(componentName);
      }
    }
  }

  return components;
}
