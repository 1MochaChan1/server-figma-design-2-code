import * as fs from "fs";
import * as path from "path";

export function readProjectContext(clientRepoPath: string): string {
  // const contextPath = path.join(clientRepoPath, ".ai-project-context.md");
  const matchingFiles = fs.readdirSync(clientRepoPath).filter((file) => file.includes("ai-project-context"));

  if (!(matchingFiles.length > 0)) {
    throw new Error(
      `Context file not found. Create a .ai-project-context.md file in the root of your project.`
    );
  }
  const contextPath = path.join(clientRepoPath, matchingFiles[0]);
  
  if (!fs.existsSync(contextPath)) {
    throw new Error(
      `Context file not found at "${contextPath}". Create a .ai-project-context.md file in the root of your project.`
    );
  }

  return fs.readFileSync(contextPath, "utf-8");
}
