import OpenAI from "openai";
import type { LLMProvider } from "../llmProvider";
import type { GeneratedFile } from "../../schemas/llmResponse";
import { parseDelimitedResponse } from "../../schemas/llmResponse";

export class OpenAIProvider implements LLMProvider {
  private client: OpenAI;

  constructor(apiKey: string, baseURL?: string) {
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async generateCode(params: {
    systemPrompt: string;
    penBlueprintJson: string;
    screenshotBase64?: string;
    mimeType?: string;
    isRetry?: boolean;
  }): Promise<GeneratedFile[]> {
    const model = process.env.AI_MODEL || "gpt-4o";
    const baseURL = (this.client as any).baseURL || "https://api.openai.com/v1";
    console.log("[OpenAI] Model:", model, "| BaseURL:", baseURL);

    const startTime = Date.now();

    const userContent: any[] = [
      {
        type: "text",
        text: `Here is the penBlueprint JSON representing the design structure:\n\n\`\`\`json\n${params.penBlueprintJson}\n\`\`\`\n\nGenerate the code files for this design using the ===FILE: delimiter format specified in your instructions.`,
      },
    ];

    if (params.screenshotBase64 && params.mimeType) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: `data:${params.mimeType};base64,${params.screenshotBase64}`,
        },
      });
    } else {
      console.log("[OpenAI] No screenshot provided — text-only generation.");
    }

    const response = await this.client.chat.completions.create({
      model,
      max_tokens: params.isRetry ? 16384 : 4096,
      messages: [
        {
          role: "system",
          content: params.systemPrompt,
        },
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    const elapsed = Date.now() - startTime;
    console.log("[OpenAI] Response received in", elapsed, "ms");

    // ↓ ADD THIS ↓
    const usage = (response as any).usage;
    if (usage) {
      console.log(
        `[OpenAI] Tokens: ${usage.prompt_tokens} prompt + ${usage.completion_tokens} completion = ${usage.total_tokens} total`,
      );
    }

    const text = response.choices[0]?.message?.content;
    if (!text) {
      console.error(
        "[OpenAI] Empty content. Full response:",
        JSON.stringify(
          {
            finish_reason: response.choices[0]?.finish_reason,
            content: response.choices[0]?.message?.content,
            tool_calls: response.choices[0]?.message?.tool_calls,
            role: response.choices[0]?.message?.role,
          },
          null,
          2,
        ),
      );
      throw new Error("Empty response from OpenAI");
    }

    console.log("[OpenAI] Response size:", text.length, "chars");

    return this.parseResponse(text);
  }

  private parseResponse(text: string): GeneratedFile[] {
    const files = parseDelimitedResponse(text);

    if (files.length === 0) {
      console.error(
        "[OpenAI] No files found in delimited output. Raw response (first 500):",
        text.substring(0, 500),
      );
      throw new Error("No files found in LLM response");
    }

    console.log(
      "[OpenAI] Parsed",
      files.length,
      "file(s) from delimited output",
    );
    return files;
  }
}
