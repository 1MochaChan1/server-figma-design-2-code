import type { GeneratedFile } from "../schemas/llmResponse";

export type TextMessageContent = {
  type: "text";
  text: string;
};

export type ImageMessageContent = {
  type: "image_url";
  image_url: { url: string };
};

export type MessageContent = TextMessageContent | ImageMessageContent;

export type Message =
  | { role: "system"; content: string }
  | { role: "user"; content: string | MessageContent[] }
  | { role: "assistant"; content: string };

export interface GenerateCodeResult {
  files: GeneratedFile[];
  rawOutput: string;
  finishReason?: string;
  inputTokens?: number;   // NEW
  outputTokens?: number;  // NEW
  totalTokens?: number;   // NEW

}

export interface LLMProvider {
  generateCode(
    messages: Message[],
    onToken?: (chunk: string) => void,
  ): Promise<GenerateCodeResult>;
}
