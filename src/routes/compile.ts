import { Router, Request, Response } from "express";
import { z } from "zod";
import { readProjectContext } from "../services/contextReader";
import { writeFiles } from "../services/fileWriter";
import { buildSystemPrompt } from "../prompts/system";
import { llmResponseSchema } from "../schemas/llmResponse";
import type { LLMProvider } from "../services/llmProvider";
import type { GeneratedFile } from "../schemas/llmResponse";
import { AnthropicProvider } from "../services/providers/anthropic";
import { OpenAIProvider } from "../services/providers/openai";

const compileRequestSchema = z.object({
  clientRepoPath: z.string().min(1),
  penBlueprint: z.record(z.string(), z.unknown()),
  screenshotBase64: z.string().min(1).optional(),
  framework: z.enum(["auto", "react", "vue", "svelte", "angular", "flutter", "swiftui", "compose", "generic"]).default("auto"),
});

export const compileRouter = Router();

compileRouter.post("/", async (req: Request, res: Response) => {
  const startTime = Date.now();
  console.log("[d2c-bridge] ─ POST /compile received ──");

  try {
    const parsed = compileRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      console.error("[d2c-bridge] Validation failed:", parsed.error.issues);
      res.status(400).json({
        error: "Invalid request body",
        details: parsed.error.issues,
      });
      return;
    }

    const { clientRepoPath, penBlueprint, screenshotBase64, framework } = parsed.data;
    const blueprintKeys = Object.keys(penBlueprint);
    console.log("[d2c-bridge] Repo path:", clientRepoPath);
    console.log("[d2c-bridge] Blueprint keys:", blueprintKeys.join(", "));
    console.log("[d2c-bridge] Screenshot:", screenshotBase64 ? `${screenshotBase64.length} chars` : "skipped");
    console.log("[d2c-bridge] Framework:", framework);

    // Basic blueprint validation
    if (!penBlueprint.type || penBlueprint.type !== "document") {
      console.error("[d2c-bridge] Blueprint missing type:document");
      res.status(400).json({ error: "Invalid penBlueprint: missing type 'document'" });
      return;
    }
    console.log("[d2c-bridge] Blueprint valid. Design name:", penBlueprint.name || "unnamed");

    console.log("[d2c-bridge] Reading .ai-project-context.md...");
    const projectContext = readProjectContext(clientRepoPath);
    console.log("[d2c-bridge] Context loaded. Length:", projectContext.length, "chars");

    let systemPrompt = buildSystemPrompt(projectContext, framework);
    const penBlueprintJson = JSON.stringify(penBlueprint, null, 2);

    const provider = createProvider();
    const providerName = process.env.AI_PROVIDER || "anthropic";
    const modelName = process.env.AI_MODEL || "unknown";
    console.log(`[d2c-bridge] Calling LLM (${providerName}/${modelName})...`);

    // Attempt LLM call with retry on missing files
    const MAX_RETRIES = 2;
    let files: GeneratedFile[] | undefined;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        files = await provider.generateCode({
          systemPrompt,
          penBlueprintJson,
          screenshotBase64,
          mimeType: "image/png",
          isRetry: attempt > 0,
        });

        // Post-generation validation: check for missing imports AND commented-out components
        const missingFiles = findMissingImports(files, clientRepoPath);
        const commentedComponents = findCommentedComponents(files);
        
        if ((missingFiles.length > 0 || commentedComponents.length > 0) && attempt < MAX_RETRIES) {
          const issues: string[] = [];
          if (missingFiles.length > 0) {
            issues.push(`Missing files: ${missingFiles.join(", ")}`);
          }
          if (commentedComponents.length > 0) {
            issues.push(`Commented-out components (generate these fully): ${commentedComponents.join(", ")}`);
          }
          console.log(`[d2c-bridge] Incomplete output detected: ${issues.join("; ")}. Retrying with correction...`);
          systemPrompt += `\n\n## CRITICAL: Your previous response was INCOMPLETE.\n${issues.map((i) => `- ${i}`).join("\n")}\n\nYou MUST generate ALL components fully. Do NOT comment out any component imports or usage. Every component shown in the design must be generated as a complete file.`;
          continue;
        }

        break; // Success, exit retry loop
      } catch (e) {
        lastError = e as Error;
        if (e instanceof Error && e.message.includes("No files found") && attempt < MAX_RETRIES) {
          console.log(`[d2c-bridge] Parse failed, retrying with format correction (attempt ${attempt + 2}/${MAX_RETRIES + 1})...`);
          systemPrompt += "\n\n## CRITICAL: Your previous response could not be parsed. You MUST use the ===FILE: path=== delimiter format. Each file starts with ===FILE: path=== and ends at the next ===FILE: or ===END===. Write code RAW — no JSON escaping.";
        } else {
          throw e;
        }
      }
    }

    if (!files) {
      throw lastError || new Error("LLM call failed");
    }

    console.log("[d2c-bridge] LLM returned", files.length, "file(s)");
    files.forEach((f) => console.log("[d2c-bridge]   →", f.path, `(${f.content.length} chars)`));

    const validated = llmResponseSchema.parse({ files });

    console.log("[d2c-bridge] Writing files to disk...");
    const written = writeFiles(validated.files, clientRepoPath);

    const elapsed = Date.now() - startTime;
    console.log(`[d2c-bridge] Done in ${elapsed}ms. Wrote ${written.length} file(s).`);

    res.json({
      success: true,
      filesWritten: written.map((p) => p),
      count: written.length,
    });
  } catch (error) {
    console.error("[d2c-bridge] Compile error:", error);

    if (error instanceof Error && error.message.includes("Context file not found")) {
      res.status(400).json({ error: error.message });
      return;
    }

    if (error instanceof Error && error.message.includes("No files found")) {
      res.status(422).json({
        error: "LLM response could not be parsed",
        message: error.message,
      });
      return;
    }

    if (error instanceof z.ZodError) {
      res.status(422).json({
        error: "LLM response failed schema validation",
        details: error.issues,
      });
      return;
    }

    res.status(500).json({
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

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

/**
 * Finds local imports in generated files that don't have a corresponding file in the array.
 */
function findMissingImports(files: GeneratedFile[], clientRepoPath: string): string[] {
  const filePaths = new Set(files.map((f) => f.path));
  const missing: string[] = [];

  // Regex to match local imports: import ... from './path' or import ... from "../path"
  const importRegex = /(?:import|require)\s*[\s\S]*?\s*(?:from\s*['"]|['"]\s*require\s*\(\s*['"])(\.[^'"]+)['"]/g;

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
 * Finds commented-out component references in generated files.
 * Detects patterns like: {/* <ComponentName /> *\/} or {/* <ComponentName> *\/}
 */
function findCommentedComponents(files: GeneratedFile[]): string[] {
  const components: string[] = [];
  // Match JSX comments containing component tags: {/* <ComponentName ... */}
  const commentRegex = /\{\/\*\s*<([A-Z][a-zA-Z0-9]*)/g;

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
