import OpenAI from "openai";
import type { LLMProvider, Message, GenerateCodeResult } from "../llmProvider";
import type { GeneratedFile } from "../../schemas/llmResponse";
import { parseDelimitedResponse } from "../../schemas/llmResponse";

export class OpenAIProvider implements LLMProvider {
  private client: OpenAI;

  constructor(apiKey: string, baseURL?: string) {
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async generateCode(
    messages: Message[],
    onToken?: (chunk: string) => void,
  ): Promise<GenerateCodeResult> {
    const model = process.env.AI_MODEL || "gpt-4o";
    const baseURL = (this.client as any).baseURL || "https://api.openai.com/v1";
    console.log("[OpenAI] Model:", model, "| BaseURL:", baseURL);

    const startTime = Date.now();

    const openAIMessages = messages.map((msg) => {
      if (msg.role === "system") {
        return { role: "system" as const, content: msg.content };
      }
      if (msg.role === "assistant") {
        return { role: "assistant" as const, content: msg.content };
      }
      // user
      if (typeof msg.content === "string") {
        return { role: "user" as const, content: msg.content };
      }
      return {
        role: "user" as const,
        content: msg.content.map((part) => {
          if (part.type === "text") {
            return { type: "text" as const, text: part.text };
          }
          return {
            type: "image_url" as const,
            image_url: { url: part.image_url.url },
          };
        }),
      };
    });

    const stream = await this.client.chat.completions.create({
      model,
      max_tokens: 32768,
      messages: openAIMessages as any,
      stream: true,
      stream_options: {
        include_usage: true,
      },
    });

    let text = "";
    let finishReason: string | undefined;
    let inputTokens = 0;
    let outputTokens = 0;
    let totalTokens = 0;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      const chunkFinishReason = chunk.choices[0]?.finish_reason;
      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens ?? inputTokens;
        outputTokens = chunk.usage.completion_tokens ?? outputTokens;
        totalTokens = chunk.usage.total_tokens ?? totalTokens;
      }

      if (delta) {
        text += delta;
        onToken?.(delta);
      }

      if (chunkFinishReason) {
        finishReason = chunkFinishReason;
      }
    }

    const elapsed = Date.now() - startTime;
    console.log("[OpenAI] Stream complete in", elapsed, "ms");
    console.log("[OpenAI] Response size:", text.length, "chars");
    console.log("[OpenAI] Finish reason:", finishReason);
    console.log("[OpenAI] Input tokens:", inputTokens);
    console.log("[OpenAI] Output tokens:", outputTokens);
    console.log("[OpenAI] Total tokens:", totalTokens);

    if (!text) {
      console.error("[OpenAI] Empty response stream");
      throw new Error("Empty response from OpenAI");
    }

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
