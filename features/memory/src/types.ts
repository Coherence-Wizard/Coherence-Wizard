export type ActiveProvider = "gemini" | "groq" | "openai" | "native" | "ollama";

export interface VisualMemorySettings {
  targetFolder: string;
  activeProvider: ActiveProvider;

  // Google Gemini (Audio transcription + Summary)
  geminiApiKey: string;
  geminiModel: string;

  // Groq (Whisper + Llama / Qwen Summary)
  groqApiKey: string;
  groqModel: string;

  // OpenAI (Whisper + GPT-4o Summary)
  openaiApiKey: string;
  openaiModel: string;

  // Ollama (Local / LAN Server)
  ollamaUrl: string;
  ollamaModel: string;

  // General configuration
  speechLanguage: string;
  summaryPrompt: string;
  autoStartVoiceRecording: boolean;
}

export const DEFAULT_PROMPT = `Please provide a concise, high-quality narrative summary of the following object description.
Highlight what the object is, its context, significance, background details, and key takeaways.
Format the summary in clean markdown bullet points or brief paragraphs.

Transcript:
{transcript}`;

export const DEFAULT_SETTINGS: VisualMemorySettings = {
  targetFolder: "Memories",
  activeProvider: "gemini",
  geminiApiKey: "",
  geminiModel: "gemini-2.0-flash",
  groqApiKey: "",
  groqModel: "qwen/qwen3.8-27b",
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  ollamaUrl: "http://127.0.0.1:11434",
  ollamaModel: "",
  speechLanguage: "en-US",
  summaryPrompt: DEFAULT_PROMPT,
  autoStartVoiceRecording: false,
};
