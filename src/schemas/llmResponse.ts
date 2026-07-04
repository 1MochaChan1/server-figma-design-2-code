import { z } from "zod";

export const generatedFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
});

export const llmResponseSchema = z.object({
  files: z.array(generatedFileSchema),
});

export type GeneratedFile = z.infer<typeof generatedFileSchema>;
export type LLMResponse = z.infer<typeof llmResponseSchema>;

const FILE_DELIMITER = "===FILE:";
const END_DELIMITER = "===END===";

export function parseDelimitedResponse(text: string): GeneratedFile[] {
  // Strip markdown code fences if present
  const cleaned = text.replace(/```[\s\S]*?```/g, "").trim();

  const files: GeneratedFile[] = [];
  const regex = new RegExp(
    `${FILE_DELIMITER}\\s*(.+?)===([\\s\\S]*?)(?=${FILE_DELIMITER}|${END_DELIMITER}|$)`,
    "g"
  );

  let match;
  while ((match = regex.exec(cleaned)) !== null) {
    const path = match[1].trim();
    const content = match[2].trim();
    if (path && content) {
      files.push({ path, content });
    }
  }

  return files;
}
