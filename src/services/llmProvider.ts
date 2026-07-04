import type { GeneratedFile } from "../schemas/llmResponse";

export interface LLMProvider {
  generateCode(params: {
    systemPrompt: string;
    penBlueprintJson: string;
    screenshotBase64?: string;
    mimeType?: string;
    isRetry?: boolean;
  }): Promise<GeneratedFile[]>;
}
