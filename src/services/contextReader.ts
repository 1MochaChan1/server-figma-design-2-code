import * as fs from "fs";
import * as path from "path";

export function readProjectContext(clientRepoPath: string): string {
  const contextPath = path.join(clientRepoPath, ".ai-project-context.md");

  if (!fs.existsSync(contextPath)) {
    throw new Error(
      `Context file not found at "${contextPath}". Create a .ai-project-context.md file in the root of your project.`
    );
  }

  return fs.readFileSync(contextPath, "utf-8");
}
