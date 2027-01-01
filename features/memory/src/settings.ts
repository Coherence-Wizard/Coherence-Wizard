import { App, PluginSettingTab, Setting, Notice } from "obsidian";
import type VisualMemoryCapturePlugin from "./main";
import { DEFAULT_PROMPT, ActiveProvider } from "./types";
import {
  fetchGroqModels,
  fetchOpenAiModels,
  fetchGeminiModels,
  fetchOllamaModels,
} from "./services/AiSummarizer";

export class VisualMemorySettingTab {
  constructor(private containerEl: HTMLElement, private plugin: VisualMemoryCapturePlugin) {}

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Visual Memory Capture Settings" });

    // 1. Core Setup
    containerEl.createEl("h3", { text: "1. Core Setup" });

    new Setting(containerEl)
      .setName("Destination vault folder")
      .setDesc("Folder where object photos, narrative audio, and markdown notes are saved.")
      .addText((text) =>
        text
          .setPlaceholder("Memories")
          .setValue(this.plugin.settings.targetFolder)
          .onChange(async (value) => {
            this.plugin.settings.targetFolder = value.trim();
            await this.plugin.saveSettings();
          })
      );

    // Active Provider (Unified Provider for both Transcription & Summary)
    new Setting(containerEl)
      .setName("Active AI provider")
      .setDesc("A singular provider handles both audio transcription and narrative summarization.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("gemini", "Google Gemini")
          .addOption("groq", "Groq")
          .addOption("openai", "OpenAI / ChatGPT")
          .addOption("native", "Native / On-Device")
          .addOption("ollama", "Ollama")
          .setValue(this.plugin.settings.activeProvider || "gemini")
          .onChange(async (value: ActiveProvider) => {
            this.plugin.settings.activeProvider = value;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    // 2. API Keys & Endpoints (Persistent across provider switches)
    containerEl.createEl("h3", { text: "2. API Keys & Credentials" });
    containerEl.createEl("p", {
      text: "Store keys for your providers here. Keys remain saved even if you switch active providers.",
      cls: "setting-item-description",
    });

    // Google Gemini API Key
    new Setting(containerEl)
      .setName("Google Gemini API key")
      .setDesc("Free key from aistudio.google.com. Generous free limits (15 requests/min, 1,000,000 tokens/min). Transcribes audio directly and summarizes.")
      .addText((text) => {
        text
          .setPlaceholder("AIzaSy...")
          .setValue(this.plugin.settings.geminiApiKey)
          .onChange(async (value) => {
            this.plugin.settings.geminiApiKey = value.trim();
            await this.plugin.saveSettings();
          });
        text.inputEl.type = "password";
      })
      .addButton((btn) =>
        btn
          .setButtonText("Test Key & Verify")
          .setCta()
          .onClick(async () => {
            if (!this.plugin.settings.geminiApiKey) {
              new Notice("Please enter a Google Gemini API key first.");
              return;
            }
            try {
              btn.setDisabled(true);
              btn.setButtonText("Checking...");
              const models = await fetchGeminiModels(this.plugin.settings.geminiApiKey);
              new Notice(`Google Gemini API key valid! Found ${models.length} available models.`);
            } catch (err) {
              new Notice(`Gemini error: ${(err as Error).message}`, 7000);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText("Test Key & Verify");
            }
          })
      );

    // Groq API Key
    new Setting(containerEl)
      .setName("Groq API key")
      .setDesc("Free key from console.groq.com. Used for sub-second Whisper transcription and fast summarization.")
      .addText((text) => {
        text
          .setPlaceholder("gsk_...")
          .setValue(this.plugin.settings.groqApiKey)
          .onChange(async (value) => {
            this.plugin.settings.groqApiKey = value.trim();
            await this.plugin.saveSettings();
          });
        text.inputEl.type = "password";
      })
      .addButton((btn) =>
        btn
          .setButtonText("Test Key & Fetch Models")
          .setCta()
          .onClick(async () => {
            if (!this.plugin.settings.groqApiKey) {
              new Notice("Please enter a Groq API key first.");
              return;
            }
            try {
              btn.setDisabled(true);
              btn.setButtonText("Checking...");
              const models = await fetchGroqModels(this.plugin.settings.groqApiKey);
              new Notice(`Groq API key valid! Found ${models.length} available chat models.`);
              this.display();
            } catch (err) {
              new Notice(`Groq error: ${(err as Error).message}`, 7000);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText("Test Key & Fetch Models");
            }
          })
      );

    // OpenAI API Key
    new Setting(containerEl)
      .setName("OpenAI API key")
      .setDesc("API key from platform.openai.com. Used for OpenAI Whisper transcription and GPT-4o summarization.")
      .addText((text) => {
        text
          .setPlaceholder("sk-...")
          .setValue(this.plugin.settings.openaiApiKey)
          .onChange(async (value) => {
            this.plugin.settings.openaiApiKey = value.trim();
            await this.plugin.saveSettings();
          });
        text.inputEl.type = "password";
      })
      .addButton((btn) =>
        btn
          .setButtonText("Test Key & Verify")
          .setCta()
          .onClick(async () => {
            if (!this.plugin.settings.openaiApiKey) {
              new Notice("Please enter an OpenAI API key first.");
              return;
            }
            try {
              btn.setDisabled(true);
              btn.setButtonText("Checking...");
              const models = await fetchOpenAiModels(this.plugin.settings.openaiApiKey);
              new Notice(`OpenAI API key valid! Found ${models.length} available models.`);
            } catch (err) {
              new Notice(`OpenAI error: ${(err as Error).message}`, 7000);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText("Test Key & Verify");
            }
          })
      );

    // Ollama URL
    new Setting(containerEl)
      .setName("Ollama server URL")
      .setDesc("URL to local Ollama (e.g. http://127.0.0.1:11434 on desktop, or LAN IP on mobile).")
      .addText((text) =>
        text
          .setPlaceholder("http://127.0.0.1:11434")
          .setValue(this.plugin.settings.ollamaUrl)
          .onChange(async (value) => {
            this.plugin.settings.ollamaUrl = value.trim();
            await this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Test Connection")
          .setCta()
          .onClick(async () => {
            const url = this.plugin.settings.ollamaUrl || "http://127.0.0.1:11434";
            try {
              btn.setDisabled(true);
              btn.setButtonText("Checking...");
              const models = await fetchOllamaModels(url);
              if (models.length > 0) {
                new Notice(`Ollama connected! Found ${models.length} models: ${models.slice(0, 3).join(", ")}${models.length > 3 ? "..." : ""}`);
              } else {
                new Notice("Ollama connected, but no local models found. Run 'ollama pull qwen3.8' to download one.", 7000);
              }
            } catch (err) {
              new Notice(`Ollama error: ${(err as Error).message}`, 7000);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText("Test Connection");
            }
          })
      );

    // 3. Model Selection (Dynamic according to Active Provider)
    const provider = this.plugin.settings.activeProvider || "gemini";
    let providerTitle = "Google Gemini";
    if (provider === "groq") providerTitle = "Groq";
    else if (provider === "openai") providerTitle = "OpenAI / ChatGPT";
    else if (provider === "ollama") providerTitle = "Ollama";
    else if (provider === "native") providerTitle = "Native / On-Device";

    containerEl.createEl("h3", { text: `3. Model Selection (${providerTitle})` });

    if (provider === "gemini") {
      new Setting(containerEl)
        .setName("Gemini model")
        .setDesc("Model used for transcription and summarization.")
        .addDropdown((dropdown) => {
          dropdown
            .addOption("gemini-2.0-flash", "Gemini 2.0 Flash (Recommended — Fastest & Generous Free Quota)")
            .addOption("gemini-1.5-flash", "Gemini 1.5 Flash")
            .addOption("gemini-1.5-pro", "Gemini 1.5 Pro")
            .setValue(this.plugin.settings.geminiModel || "gemini-2.0-flash")
            .onChange(async (val) => {
              this.plugin.settings.geminiModel = val;
              await this.plugin.saveSettings();
            });
        });
    } else if (provider === "groq") {
      new Setting(containerEl)
        .setName("Groq summary model")
        .setDesc("Whisper Large v3 Turbo is automatically used for audio transcription, and this model is used for summarization.")
        .addDropdown((dropdown) => {
          dropdown
            .addOption("qwen/qwen3.8-27b", "Qwen 3.8 27B (Recommended — Fast & Smart)")
            .addOption("openai/gpt-oss-120b", "GPT-OSS 120B (High Quality Reasoning)")
            .addOption("openai/gpt-oss-20b", "GPT-OSS 20B (Fast)")
            .addOption("qwen/qwen3.6-27b", "Qwen 3.6 27B")
            .addOption("groq/compound", "Groq Compound")
            .setValue(this.plugin.settings.groqModel || "qwen/qwen3.8-27b")
            .onChange(async (val) => {
              this.plugin.settings.groqModel = val;
              await this.plugin.saveSettings();
            });
        });
    } else if (provider === "openai") {
      new Setting(containerEl)
        .setName("OpenAI summary model")
        .setDesc("Whisper-1 is automatically used for audio transcription, and this model is used for summarization.")
        .addDropdown((dropdown) => {
          dropdown
            .addOption("gpt-4o-mini", "GPT-4o Mini (Fast & Cost-Effective — Recommended)")
            .addOption("gpt-4o", "GPT-4o (Frontier Model)")
            .addOption("gpt-4-turbo", "GPT-4 Turbo")
            .addOption("gpt-3.5-turbo", "GPT-3.5 Turbo")
            .setValue(this.plugin.settings.openaiModel || "gpt-4o-mini")
            .onChange(async (val) => {
              this.plugin.settings.openaiModel = val;
              await this.plugin.saveSettings();
            });
        });
    } else if (provider === "ollama") {
      new Setting(containerEl)
        .setName("Ollama model")
        .setDesc("Name of Ollama model (e.g. qwen3.8:latest, llama3.2:latest).")
        .addText((text) =>
          text
            .setPlaceholder("qwen3.8:latest")
            .setValue(this.plugin.settings.ollamaModel)
            .onChange(async (value) => {
              this.plugin.settings.ollamaModel = value.trim();
              await this.plugin.saveSettings();
            })
        );
    } else if (provider === "native") {
      new Setting(containerEl)
        .setName("Native / On-Device Configuration")
        .setDesc("Uses your device's built-in Android speech typing or keyboard mic for transcription, and an extractive on-device summary algorithm. 100% offline, zero cloud calls, zero memory overhead.");
    }

    // 4. Preferences
    containerEl.createEl("h3", { text: "4. Preferences" });

    // Immediate voice recording toggle
    new Setting(containerEl)
      .setName("Immediate voice recording after photo")
      .setDesc("When enabled, automatically starts voice recording immediately after an object photo is taken. When disabled, waits for you to tap 'Start Narrative Recording'.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.autoStartVoiceRecording)
          .onChange(async (value) => {
            this.plugin.settings.autoStartVoiceRecording = value;
            await this.plugin.saveSettings();
          })
      );

    // Speech Language
    new Setting(containerEl)
      .setName("Audio language code")
      .setDesc("Spoken audio language code (e.g. en, es, fr, de, ja). Used by transcription engines.")
      .addText((text) =>
        text
          .setPlaceholder("en")
          .setValue(this.plugin.settings.speechLanguage || "en")
          .onChange(async (value) => {
            this.plugin.settings.speechLanguage = value.trim() || "en";
            await this.plugin.saveSettings();
          })
      );

    // Summary Prompt Template
    new Setting(containerEl)
      .setName("Summary prompt template")
      .setDesc("Prompt template sent to the AI. Use {transcript} as placeholder.")
      .addTextArea((text) => {
        text
          .setValue(this.plugin.settings.summaryPrompt)
          .onChange(async (value) => {
            this.plugin.settings.summaryPrompt = value;
            await this.plugin.saveSettings();
          });
        text.inputEl.rows = 5;
        text.inputEl.cols = 50;
      })
      .addExtraButton((btn) =>
        btn
          .setIcon("reset")
          .setTooltip("Reset to default")
          .onClick(async () => {
            this.plugin.settings.summaryPrompt = DEFAULT_PROMPT;
            await this.plugin.saveSettings();
            this.display();
            new Notice("Prompt reset to default.");
          })
      );
  }
}
