import { requestUrl, Notice } from "obsidian";
import { VisualMemorySettings } from "../types";
import { LocalAiService } from "./LocalAiService";

export function cleanAiResponse(text: string): string {
  if (!text) return "";
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  cleaned = cleaned.replace(/<think>[\s\S]*$/gi, "");
  return cleaned.trim();
}

export function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Universal HTTP JSON requester that works reliably on both Desktop (Electron)
 * and Mobile (Android/iOS). Tries standard fetch first, then Obsidian requestUrl.
 */
async function postJson(
  url: string,
  headers: Record<string, string>,
  body: any
): Promise<any> {
  // 1. Try standard fetch first (Electron desktop has direct net access without CORS)
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });

    if (resp.ok) {
      return await resp.json();
    }

    let errDetail = "";
    try {
      const errJson = await resp.json();
      errDetail = errJson.error?.message || errJson.message || JSON.stringify(errJson);
    } catch {
      errDetail = await resp.text();
    }
    throw new Error(`HTTP ${resp.status}: ${errDetail || resp.statusText}`);
  } catch (fetchErr: any) {
    // If fetch failed due to network / CORS (common on Android mobile), fallback to requestUrl
    if (typeof requestUrl === "function") {
      try {
        const reqResp = await requestUrl({
          url,
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...headers,
          },
          body: JSON.stringify(body),
          throw: false,
        });

        if (reqResp.status >= 200 && reqResp.status < 300) {
          return reqResp.json;
        }

        let errDetail = "";
        try {
          errDetail = reqResp.json?.error?.message || reqResp.json?.message || JSON.stringify(reqResp.json);
        } catch {
          errDetail = reqResp.text;
        }
        throw new Error(`HTTP ${reqResp.status}: ${errDetail || "Request failed"}`);
      } catch (reqErr: any) {
        throw new Error(reqErr.message || fetchErr.message);
      }
    }
    throw fetchErr;
  }
}

async function getJson(
  url: string,
  headers: Record<string, string> = {}
): Promise<any> {
  try {
    const resp = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...headers,
      },
    });

    if (resp.ok) {
      return await resp.json();
    }

    let errDetail = "";
    try {
      const errJson = await resp.json();
      errDetail = errJson.error?.message || errJson.message || JSON.stringify(errJson);
    } catch {
      errDetail = await resp.text();
    }
    throw new Error(`HTTP ${resp.status}: ${errDetail || resp.statusText}`);
  } catch (fetchErr: any) {
    if (typeof requestUrl === "function") {
      try {
        const reqResp = await requestUrl({
          url,
          method: "GET",
          headers: {
            Accept: "application/json",
            ...headers,
          },
          throw: false,
        });

        if (reqResp.status >= 200 && reqResp.status < 300) {
          return reqResp.json;
        }

        let errDetail = "";
        try {
          errDetail = reqResp.json?.error?.message || reqResp.json?.message || JSON.stringify(reqResp.json);
        } catch {
          errDetail = reqResp.text;
        }
        throw new Error(`HTTP ${reqResp.status}: ${errDetail || "Request failed"}`);
      } catch (reqErr: any) {
        throw new Error(reqErr.message || fetchErr.message);
      }
    }
    throw fetchErr;
  }
}

/**
 * Fetches and verifies active models from Groq
 */
export async function fetchGroqModels(apiKey: string): Promise<string[]> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Groq API Key is empty.");
  }
  const url = "https://api.groq.com/openai/v1/models";
  const json = await getJson(url, {
    Authorization: `Bearer ${apiKey.trim()}`,
  });

  if (json && Array.isArray(json.data)) {
    return json.data
      .map((m: any) => m.id)
      .filter((id: string) => !id.includes("whisper") && !id.includes("guard"));
  }
  return ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"];
}

/**
 * Fetches and verifies active models from OpenAI
 */
export async function fetchOpenAiModels(apiKey: string): Promise<string[]> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("OpenAI API Key is empty.");
  }
  const url = "https://api.openai.com/v1/models";
  const json = await getJson(url, {
    Authorization: `Bearer ${apiKey.trim()}`,
  });

  if (json && Array.isArray(json.data)) {
    const chatModels = json.data
      .map((m: any) => m.id)
      .filter((id: string) => id.includes("gpt") || id.includes("o1") || id.includes("o3"));
    return chatModels.length > 0 ? chatModels : ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo"];
  }
  return ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo"];
}

/**
 * Fetches and verifies active models from Google Gemini
 */
export async function fetchGeminiModels(apiKey: string): Promise<string[]> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Google Gemini API Key is empty.");
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey.trim()}`;
  const json = await getJson(url);

  if (json && Array.isArray(json.models)) {
    return json.models
      .map((m: any) => (m.name || "").replace(/^models\//, ""))
      .filter((name: string) => name.includes("gemini") && !name.includes("embedding"));
  }
  return ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"];
}

/**
 * Fetches and verifies active models from local Ollama
 */
export async function fetchOllamaModels(baseUrl: string): Promise<string[]> {
  const url = `${normalizeUrl(baseUrl)}/api/tags`;
  const json = await getJson(url);

  if (json && Array.isArray(json.models)) {
    return json.models.map((m: any) => m.name || m.model).filter(Boolean);
  }
  return [];
}

/**
 * Generates summary using Groq chat completions
 */
export async function generateGroqSummary(
  apiKey: string,
  model: string,
  promptTemplate: string,
  transcript: string
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Groq API Key is missing. Please enter your Groq key.");
  }

  const prompt = promptTemplate.replace("{transcript}", transcript);
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const primaryModel = model || "qwen/qwen3.8-27b";

  // List of high-speed, available Groq models to try in sequence
  const modelsToTry = [
    primaryModel,
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ].filter((m, i, arr) => arr.indexOf(m) === i);

  let lastError: any = null;

  for (const candidateModel of modelsToTry) {
    const requestBody = {
      model: candidateModel,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.5,
    };

    try {
      const data = await postJson(
        url,
        { Authorization: `Bearer ${apiKey.trim()}` },
        requestBody
      );

      const responseText =
        data.choices && data.choices[0] && data.choices[0].message
          ? data.choices[0].message.content
          : "";

      const cleaned = cleanAiResponse(responseText);
      if (cleaned) {
        if (candidateModel !== primaryModel) {
          console.log(`Generated summary using fallback Groq model: ${candidateModel}`);
        }
        return cleaned;
      }
    } catch (error: any) {
      lastError = error;
      const errMsg = error?.message || "";
      const isRateLimit = errMsg.includes("429");
      const isNotFound = errMsg.includes("404") || errMsg.includes("model_not_found");
      if (isRateLimit || isNotFound) {
        console.warn(`Groq model ${candidateModel} error (${errMsg}), trying fallback model...`);
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error("All Groq summary models failed.");
}

/**
 * Generates summary using OpenAI / ChatGPT API
 */
export async function generateOpenAiSummary(
  apiKey: string,
  model: string,
  promptTemplate: string,
  transcript: string
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("OpenAI API Key is missing. Please enter your OpenAI key in settings.");
  }

  const prompt = promptTemplate.replace("{transcript}", transcript);
  const url = "https://api.openai.com/v1/chat/completions";
  const selectedModel = model || "gpt-4o-mini";

  const requestBody = {
    model: selectedModel,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
    temperature: 0.5,
  };

  const data = await postJson(
    url,
    { Authorization: `Bearer ${apiKey.trim()}` },
    requestBody
  );

  const responseText =
    data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";

  const cleaned = cleanAiResponse(responseText);
  if (!cleaned) {
    throw new Error("Received empty response from OpenAI.");
  }
  return cleaned;
}

/**
 * Generates summary using Google Gemini API
 */
export async function generateGeminiSummary(
  apiKey: string,
  model: string,
  promptTemplate: string,
  transcript: string
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Gemini API Key is missing. Please enter your Gemini key in settings.");
  }

  const prompt = promptTemplate.replace("{transcript}", transcript);
  const selectedModel = model || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${apiKey.trim()}`;

  const requestBody = {
    contents: [
      {
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.5,
    },
  };

  const data = await postJson(url, {}, requestBody);

  const responseText =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0]
      ? data.candidates[0].content.parts[0].text
      : "";

  const cleaned = cleanAiResponse(responseText);
  if (!cleaned) {
    throw new Error("Received empty response from Gemini.");
  }
  return cleaned;
}

/**
 * Generates summary using local Ollama
 */
export async function generateOllamaSummary(
  baseUrl: string,
  model: string,
  promptTemplate: string,
  transcript: string
): Promise<string> {
  if (!model) {
    throw new Error("No Ollama model selected. Please configure one in settings.");
  }

  const prompt = promptTemplate.replace("{transcript}", transcript);
  const url = `${normalizeUrl(baseUrl)}/api/generate`;

  const requestBody = {
    model,
    prompt,
    stream: false,
  };

  const data = await postJson(url, {}, requestBody);
  const responseText = data.response || "";

  const cleaned = cleanAiResponse(responseText);
  if (!cleaned) {
    throw new Error("Received empty summary from Ollama.");
  }
  return cleaned;
}

/**
 * Unified summarizer routing to Groq, Gemini, OpenAI, On-Device, or Ollama
 */
export async function generateSummary(
  settings: VisualMemorySettings,
  transcript: string
): Promise<string> {
  const provider = settings.activeProvider;

  if (provider === "native") {
    return LocalAiService.summarizeExtractive(transcript);
  }

  if (provider === "gemini") {
    try {
      return await generateGeminiSummary(
        settings.geminiApiKey,
        settings.geminiModel || "gemini-2.0-flash",
        settings.summaryPrompt,
        transcript
      );
    } catch (err: any) {
      throw new Error(`[Google Gemini] ${err.message}`);
    }
  }

  if (provider === "openai") {
    try {
      return await generateOpenAiSummary(
        settings.openaiApiKey,
        settings.openaiModel || "gpt-4o-mini",
        settings.summaryPrompt,
        transcript
      );
    } catch (err: any) {
      throw new Error(`[OpenAI / ChatGPT] ${err.message}`);
    }
  }

  if (provider === "groq") {
    try {
      return await generateGroqSummary(
        settings.groqApiKey,
        settings.groqModel || "qwen/qwen3.8-27b",
        settings.summaryPrompt,
        transcript
      );
    } catch (err: any) {
      const errMsg = err?.message || "";
      if (errMsg.includes("429")) {
        console.warn("Groq rate limit (429) hit. Using on-device local summarizer as fallback.");
        new Notice("Groq rate limit reached (429). Used on-device local summarizer as fallback.", 6000);
        return LocalAiService.summarizeExtractive(transcript);
      }
      throw new Error(`[Groq] ${err.message}`);
    }
  }

  if (provider === "ollama") {
    try {
      return await generateOllamaSummary(
        settings.ollamaUrl,
        settings.ollamaModel,
        settings.summaryPrompt,
        transcript
      );
    } catch (err: any) {
      throw new Error(`[Ollama] ${err.message}`);
    }
  }

  return LocalAiService.summarizeExtractive(transcript);
}
