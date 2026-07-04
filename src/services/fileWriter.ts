import * as fs from "fs";
import * as path from "path";
import type { GeneratedFile } from "../schemas/llmResponse";

export function writeFiles(
  files: GeneratedFile[],
  clientRepoPath: string
): string[] {
  const written: string[] = [];

  for (const file of files) {
    const fullPath = path.join(clientRepoPath, file.path);
    const dir = path.dirname(fullPath);

    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fullPath, file.content, "utf-8");

    written.push(fullPath);
  }

  return written;
}
