import Anthropic from "@anthropic-ai/sdk";
import type { LLMProvider } from "../llmProvider";
import type { GeneratedFile } from "../../schemas/llmResponse";
import { parseDelimitedResponse } from "../../schemas/llmResponse";

export class AnthropicProvider implements LLMProvider {
  private client: Anthropic;

  constructor(apiKey: string, baseURL?: string) {
    this.client = new Anthropic({ apiKey, baseURL });
  }

  async generateCode(params: {
    systemPrompt: string;
    penBlueprintJson: string;
    screenshotBase64?: string;
    mimeType?: string;
    isRetry?: boolean;
  }): Promise<GeneratedFile[]> {
    const model = process.env.AI_MODEL || "claude-3-5-sonnet-20240620";
    const baseURL = (this.client as any).baseURL || "https://api.anthropic.com";
    console.log("[Anthropic] Model:", model, "| BaseURL:", baseURL);

    const startTime = Date.now();

    const userContent: any[] = [
      {
        type: "text",
        text: `Here is the penBlueprint JSON representing the design structure:\n\n\`\`\`json\n${params.penBlueprintJson}\n\`\`\`\n\nGenerate the code files for this design using the ===FILE: delimiter format specified in your instructions.`,
      },
    ];

    if (params.screenshotBase64 && params.mimeType) {
      userContent.unshift({
        type: "image",
        source: {
          type: "base64",
          media_type: params.mimeType as "image/png" | "image/jpeg",
          data: params.screenshotBase64,
        },
      });
    } else {
      console.log("[Anthropic] No screenshot provided — text-only generation.");
    }

    const response = await this.client.messages.create({
      model,
      max_tokens: params.isRetry ? 16384 : 8192,
      system: params.systemPrompt,
      messages: [
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    const elapsed = Date.now() - startTime;
    console.log("[Anthropic] Response received in", elapsed, "ms");

    // ↓ ADD THIS ↓
    const usage = (response as any).usage;
    if (usage) {
      console.log(
        `[Anthropic] Tokens: ${usage.input_tokens} in + ${usage.output_tokens} out = ${usage.input_tokens + usage.output_tokens} total`,
      );
    }

    const text = response.content
      .filter((block) => block.type === "text")
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n");

    console.log("[Anthropic] Response size:", text.length, "chars");

    return this.parseResponse(text);
  }

  private parseResponse(text: string): GeneratedFile[] {
    const files = parseDelimitedResponse(text);

    if (files.length === 0) {
      console.error(
        "[Anthropic] No files found in delimited output. Raw response (first 500):",
        text.substring(0, 500),
      );
      throw new Error("No files found in LLM response");
    }

    console.log(
      "[Anthropic] Parsed",
      files.length,
      "file(s) from delimited output",
    );
    return files;
  }
}
