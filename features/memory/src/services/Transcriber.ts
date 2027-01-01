export class LiveSpeechRecognizer {
  private recognition: any = null;
  private finalTranscript: string = "";
  private interimTranscript: string = "";
  private isListening: boolean = false;
  private onInterimCallback: ((text: string) => void) | null = null;
  private onFinalCallback: ((text: string) => void) | null = null;

  static isSupported(): boolean {
    return typeof window !== "undefined" &&
      !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  start(language: string = "en-US", onInterim?: (text: string) => void, onFinal?: (text: string) => void): boolean {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return false;
    }

    this.onInterimCallback = onInterim || null;
    this.onFinalCallback = onFinal || null;
    this.finalTranscript = "";
    this.interimTranscript = "";

    try {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = language || "en-US";

      this.recognition.onresult = (event: any) => {
        let currentInterim = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcriptPiece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            this.finalTranscript += (this.finalTranscript ? " " : "") + transcriptPiece.trim();
          } else {
            currentInterim += transcriptPiece;
          }
        }
        this.interimTranscript = currentInterim;
        const combined = (this.finalTranscript + (currentInterim ? " " + currentInterim : "")).trim();
        if (this.onInterimCallback) {
          this.onInterimCallback(combined);
        }
      };

      this.recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event.error);
      };

      this.recognition.onend = () => {
        this.isListening = false;
        if (this.onFinalCallback) {
          this.onFinalCallback(this.finalTranscript.trim());
        }
      };

      this.recognition.start();
      this.isListening = true;
      return true;
    } catch (err) {
      console.warn("Failed to start speech recognition:", err);
      return false;
    }
  }

  stop(): string {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.isListening = false;
    return (this.finalTranscript + (this.interimTranscript ? " " + this.interimTranscript : "")).trim();
  }
}

import { requestUrl } from "obsidian";
import { VisualMemorySettings } from "../types";

async function blobToBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = "";
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as any);
  }
  return btoa(binary);
}

export class Transcriber {
  /**
   * Unified transcription entrypoint routing automatically to activeProvider
   */
  static async transcribeAudio(
    audioBlob: Blob,
    audioExtension: string,
    settings: VisualMemorySettings
  ): Promise<string> {
    const provider = settings.activeProvider;

    if (provider === "gemini") {
      return Transcriber.transcribeWithGemini(
        audioBlob,
        audioExtension,
        settings.geminiApiKey,
        settings.geminiModel || "gemini-2.0-flash"
      );
    }

    if (provider === "openai") {
      if (!settings.openaiApiKey) {
        throw new Error("OpenAI API key missing. Please enter your OpenAI key in settings.");
      }
      return Transcriber.transcribeWithWhisperApi(
        audioBlob,
        audioExtension,
        settings.openaiApiKey,
        "https://api.openai.com/v1/audio/transcriptions",
        settings.speechLanguage
      );
    }

    if (provider === "groq") {
      if (!settings.groqApiKey) {
        throw new Error("Groq API key missing. Please enter your Groq key in settings.");
      }
      return Transcriber.transcribeWithWhisperApi(
        audioBlob,
        audioExtension,
        settings.groqApiKey,
        "https://api.groq.com/openai/v1/audio/transcriptions",
        settings.speechLanguage
      );
    }

    throw new Error(`Provider "${provider}" uses on-device dictation. Tap the Keyboard Mic button to dictate.`);
  }

  /**
   * Transcribes audio using Google Gemini multimodal audio recognition
   */
  static async transcribeWithGemini(
    audioBlob: Blob,
    audioExtension: string,
    apiKey: string,
    model: string = "gemini-2.0-flash"
  ): Promise<string> {
    if (!apiKey || !apiKey.trim()) {
      throw new Error("Gemini API Key is missing. Please enter your Gemini key in settings.");
    }

    const base64Data = await blobToBase64(audioBlob);
    const ext = (audioExtension || "m4a").toLowerCase().replace(/^\./, "");
    let mimeType = "audio/mp4";
    if (ext === "webm") mimeType = "audio/webm";
    else if (ext === "mp3") mimeType = "audio/mp3";
    else if (ext === "wav") mimeType = "audio/wav";
    else if (ext === "ogg") mimeType = "audio/ogg";

    const selectedModel = model || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${apiKey.trim()}`;

    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: "Please transcribe the spoken narrative in this audio verbatim. Output only the exact spoken words without any timestamps, titles, introductory remarks, or commentary."
            },
            {
              inlineData: {
                mimeType,
                data: base64Data
              }
            }
          ]
        }
      ]
    };

    let responseText = "";
    if (typeof requestUrl === "function") {
      const resp = await requestUrl({
        url,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const data = resp.json;
      responseText =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0]
          ? data.candidates[0].content.parts[0].text
          : "";
    } else {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      if (!resp.ok) {
        const err = await resp.text();
        throw new Error(`Gemini audio transcription failed (${resp.status}): ${err}`);
      }
      const data = await resp.json();
      responseText =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0]
          ? data.candidates[0].content.parts[0].text
          : "";
    }

    return responseText.trim();
  }

  /**
   * Transcribes an audio blob using Whisper API (Groq or OpenAI).
   */
  static async transcribeWithWhisperApi(
    audioBlob: Blob,
    audioExtension: string,
    apiKey: string,
    apiUrl: string = "https://api.groq.com/openai/v1/audio/transcriptions",
    language: string = "en"
  ): Promise<string> {
    if (!apiKey || !apiKey.trim()) {
      throw new Error("Whisper API Key is missing. Please enter your API key in settings.");
    }

    const formData = new FormData();
    const fileName = `audio_${Date.now()}.${audioExtension || "m4a"}`;
    formData.append("file", audioBlob, fileName);

    const model = apiUrl.includes("groq.com") ? "whisper-large-v3-turbo" : "whisper-1";
    formData.append("model", model);
    if (language) {
      formData.append("language", language.split("-")[0]);
    }

    const response = await fetch(apiUrl.trim(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Whisper API error (${response.status}): ${errorText}`);
    }

    const json = await response.json();
    return (json.text || "").trim();
  }
}
