import Anthropic from "@anthropic-ai/sdk";
import type { LLMProvider, Message, GenerateCodeResult } from "../llmProvider";
import type { GeneratedFile } from "../../schemas/llmResponse";
import { parseDelimitedResponse } from "../../schemas/llmResponse";

export class AnthropicProvider implements LLMProvider {
  private client: Anthropic;

  constructor(apiKey: string, baseURL?: string) {
    this.client = new Anthropic({ apiKey, baseURL });
  }

  async generateCode(
    messages: Message[],
    onToken?: (chunk: string) => void,
  ): Promise<GenerateCodeResult> {
    const model = process.env.AI_MODEL || "claude-3-5-sonnet-20240620";
    const baseURL = (this.client as any).baseURL || "https://api.anthropic.com";
    console.log("[Anthropic] Model:", model, "| BaseURL:", baseURL);

    const startTime = Date.now();

    // Extract system message(s) into Anthropic's top-level `system` param
    const systemParts: string[] = [];
    const nonSystemMessages: Message[] = [];

    for (const msg of messages) {
      if (msg.role === "system") {
        systemParts.push(msg.content);
      } else {
        nonSystemMessages.push(msg);
      }
    }

    const system = systemParts.join("\n\n");

    const anthropicMessages = nonSystemMessages.map((msg) => {
      if (msg.role === "assistant") {
        return {
          role: "assistant" as const,
          content: msg.content,
        };
      }

      // user
      if (typeof msg.content === "string") {
        return {
          role: "user" as const,
          content: msg.content,
        };
      }

      return {
        role: "user" as const,
        content: msg.content.map((part) => {
          if (part.type === "text") {
            return { type: "text" as const, text: part.text };
          }

          const parsed = parseDataUrl(part.image_url.url);
          return {
            type: "image" as const,
            source: {
              type: "base64" as const,
              media_type: parsed.mediaType as "image/png" | "image/jpeg",
              data: parsed.data,
            },
          };
        }),
      };
    });

    const stream = await this.client.messages.create({
      model,
      max_tokens: 32768,
      system,
      messages: anthropicMessages as any,
      stream: true,
    });

    let text = "";
    let finishReason: string | undefined;
    let inputTokens = 0;
    let outputTokens = 0;

    for await (const event of stream) {
      if (event.type === "message_start") {
        const msg = (event as any).message;
        inputTokens = msg?.usage?.input_tokens || 0;
      }
      if (event.type === "content_block_delta") {
        const delta = (event.delta as any).text;
        if (delta) {
          text += delta;
          onToken?.(delta);
        }
      } else if (event.type === "message_delta") {
        const stopReason = (event.delta as any).stop_reason;
        if (stopReason) {
          finishReason = stopReason;
        }
        const usage = (event as any).usage;
        outputTokens = usage?.output_tokens || outputTokens;
      } else if ((event as any).stop_reason) {
        // Fallback for some SDK versions
        finishReason = (event as any).stop_reason;
      }
    }

    const totalTokens = inputTokens + outputTokens;

    const elapsed = Date.now() - startTime;
    console.log("[Anthropic] Stream complete in", elapsed, "ms");
    console.log("[Anthropic] Response size:", text.length, "chars");
    console.log("[Anthropic] Stop reason:", finishReason);
    console.log("[Anthropic] Input tokens:", inputTokens);
    console.log("[Anthropic] Output tokens:", outputTokens);
    console.log("[Anthropic] Total tokens:", totalTokens);

    return {
      files: this.parseResponse(text),
      rawOutput: text,
      finishReason: finishReason ?? undefined,
      inputTokens,
      outputTokens,
      totalTokens,
    };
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

function parseDataUrl(dataUrl: string): { mediaType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid data URL format for image");
  }
  return { mediaType: match[1], data: match[2] };
}
