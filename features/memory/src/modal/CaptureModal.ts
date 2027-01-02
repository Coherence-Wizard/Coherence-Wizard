import { App, Modal, Notice, Platform } from "obsidian";
import type VisualMemoryCapturePlugin from "../main";
import { CameraService, CapturedImage } from "../services/CameraService";
import { AudioRecorder, RecordedAudio } from "../services/AudioRecorder";
import { LiveSpeechRecognizer, Transcriber } from "../services/Transcriber";
import { generateSummary } from "../services/AiSummarizer";
import { LocalAiService } from "../services/LocalAiService";
import { generateBaseFileName } from "../processor";
import { VaultWriter } from "../services/VaultWriter";
import { ActiveProvider } from "../types";

export class CaptureModal extends Modal {
  plugin: VisualMemoryCapturePlugin;

  private capturedImage: CapturedImage | null = null;
  private recordedAudio: RecordedAudio | null = null;
  private audioRecorder: AudioRecorder;
  private speechRecognizer: LiveSpeechRecognizer | null = null;

  private objectTitle: string = "";
  private transcriptText: string = "";
  private summaryText: string = "";

  private photoSectionEl: HTMLElement | null = null;
  private audioSectionEl: HTMLElement | null = null;
  private aiSectionEl: HTMLElement | null = null;
  private saveSectionEl: HTMLElement | null = null;

  private recordBtnEl: HTMLButtonElement | null = null;
  private timerEl: HTMLElement | null = null;
  private visualizerBarEl: HTMLElement | null = null;
  private transcriptAreaEl: HTMLTextAreaElement | null = null;
  private summaryAreaEl: HTMLTextAreaElement | null = null;
  private summarizeBtnEl: HTMLButtonElement | null = null;
  private saveBtnEl: HTMLButtonElement | null = null;
  private saveAndNewBtnEl: HTMLButtonElement | null = null;

  constructor(app: App, plugin: VisualMemoryCapturePlugin) {
    super(app);
    this.plugin = plugin;
    this.audioRecorder = new AudioRecorder();
  }

  async onOpen() {
    await this.plugin.loadSettings();
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("vmc-modal-container");

    const headerEl = contentEl.createDiv({ cls: "vmc-header" });
    headerEl.createEl("h2", { text: "Visual Memory Capture" });
    headerEl.createEl("p", {
      text: "Take or choose a photo, record or attach audio, or type a memory. You can save without AI.",
      cls: "vmc-subtitle",
    });

    this.photoSectionEl = contentEl.createDiv({ cls: "vmc-section vmc-photo-section" });
    this.audioSectionEl = contentEl.createDiv({ cls: "vmc-section vmc-audio-section" });
    this.aiSectionEl = contentEl.createDiv({ cls: "vmc-section vmc-ai-section" });
    this.saveSectionEl = contentEl.createDiv({ cls: "vmc-section vmc-save-section" });

    this.renderPhotoSection();
    this.renderAudioSection();
    this.renderAiSection();
    this.renderSaveSection();
  }

  onClose() {
    this.cleanupMedia();
    const { contentEl } = this;
    contentEl.empty();
  }

  private cleanupMedia() {
    if (this.audioRecorder.isRecording) {
      this.audioRecorder.cancel();
    }
    if (this.speechRecognizer) {
      this.speechRecognizer.stop();
    }
    if (this.capturedImage && this.capturedImage.previewUrl) {
      URL.revokeObjectURL(this.capturedImage.previewUrl);
    }
    if (this.recordedAudio && this.recordedAudio.previewUrl) {
      URL.revokeObjectURL(this.recordedAudio.previewUrl);
    }
  }

  private resetForNewCapture() {
    this.cleanupMedia();
    this.capturedImage = null;
    this.recordedAudio = null;
    this.objectTitle = "";
    this.transcriptText = "";
    this.summaryText = "";
    this.audioRecorder = new AudioRecorder();

    this.renderPhotoSection();
    this.renderAudioSection();
    this.renderAiSection();
    this.renderSaveSection();

    if (Platform.isMobile) return; // Mobile pickers require a direct tap.
    // Trigger camera immediately for the next object!
    setTimeout(async () => {
      const result = await CameraService.capturePhoto();
      if (result) {
        this.capturedImage = result;
        this.renderPhotoSection();
        this.renderSaveSection();

        if (this.plugin.settings.autoStartVoiceRecording && !this.recordedAudio) {
          setTimeout(() => {
            this.startAudioRecording();
          }, 300);
        }
      }
    }, 200);
  }

  // 1. PHOTO
  private renderPhotoSection() {
    if (!this.photoSectionEl) return;
    this.photoSectionEl.empty();

    const titleRow = this.photoSectionEl.createDiv({ cls: "vmc-section-title-row" });
    titleRow.createEl("h3", { text: "1. Object Photo" });

    if (!this.capturedImage) {
      const snapContainer = this.photoSectionEl.createDiv({ cls: "vmc-snap-container" });
      const snapBtn = snapContainer.createEl("button", {
        cls: "mod-cta vmc-large-btn",
        text: "📷 Take Photo of Object",
      });

      const choosePhoto = async (useCamera: boolean) => {
        snapBtn.disabled = true;
        snapBtn.setText("Opening…");
        const result = await CameraService.capturePhoto(useCamera);
        if (!this.modalEl.isConnected) {
          if (result) URL.revokeObjectURL(result.previewUrl);
          return;
        }
        snapBtn.disabled = false;
        snapBtn.setText("📷 Take Photo of Object");

        if (result) {
          this.capturedImage = result;
          this.renderPhotoSection();
          this.renderSaveSection();

          // Check if setting for immediate voice recording is enabled
          if (this.plugin.settings.autoStartVoiceRecording && !this.recordedAudio) {
            setTimeout(() => {
              this.startAudioRecording();
            }, 300);
          }
        }
      };
      snapBtn.onclick = () => choosePhoto(true);
      snapContainer.createEl("button", {text: "Choose photo", cls: "vmc-large-btn"}).onclick = () => choosePhoto(false);
    } else {
      const previewContainer = this.photoSectionEl.createDiv({ cls: "vmc-photo-preview-box" });
      const img = previewContainer.createEl("img", { cls: "vmc-preview-img" });
      img.src = this.capturedImage.previewUrl;

      const metaBox = previewContainer.createDiv({ cls: "vmc-photo-meta" });
      metaBox.createEl("label", { text: "Object Name / Title (optional):" });
      const titleInput = metaBox.createEl("input", {
        type: "text",
        cls: "vmc-input",
        placeholder: "e.g. Antique Pocket Watch",
        value: this.objectTitle,
      });
      titleInput.oninput = () => {
        this.objectTitle = titleInput.value;
      };

      const retakeBtn = metaBox.createEl("button", {
        cls: "vmc-btn-secondary",
        text: "🔄 Retake Photo",
      });
      retakeBtn.onclick = async () => {
        const result = await CameraService.capturePhoto();
        if (result) {
          if (this.capturedImage && this.capturedImage.previewUrl) {
            URL.revokeObjectURL(this.capturedImage.previewUrl);
          }
          this.capturedImage = result;
          this.renderPhotoSection();
        }
      };
    }
  }

  // 2. AUDIO
  private renderAudioSection() {
    if (!this.audioSectionEl) return;
    this.audioSectionEl.empty();

    const titleRow = this.audioSectionEl.createDiv({ cls: "vmc-section-title-row" });
    titleRow.createEl("h3", { text: "2. Spoken Narrative" });

    const container = this.audioSectionEl.createDiv({ cls: "vmc-audio-box" });

    const visualizerRow = container.createDiv({ cls: "vmc-visualizer-row" });
    this.timerEl = visualizerRow.createDiv({ cls: "vmc-timer", text: "00:00" });

    const visualizerTrack = visualizerRow.createDiv({ cls: "vmc-visualizer-track" });
    this.visualizerBarEl = visualizerTrack.createDiv({ cls: "vmc-visualizer-bar" });

    this.audioRecorder.onVisualizer = (level: number) => {
      if (this.visualizerBarEl) {
        this.visualizerBarEl.style.width = `${level}%`;
      }
    };

    this.audioRecorder.onTimer = (elapsedFormatted: string) => {
      if (this.timerEl) {
        this.timerEl.setText(elapsedFormatted);
      }
    };

    const controlsRow = container.createDiv({ cls: "vmc-audio-controls" });

    this.recordBtnEl = controlsRow.createEl("button", {
      cls: "mod-cta vmc-record-btn",
      text: "🎙️ Start Narrative Recording",
    });

    this.recordBtnEl.onclick = async () => {
      if (!this.audioRecorder.isRecording) {
        await this.startAudioRecording();
      } else {
        await this.stopAudioRecording();
      }
    };

    if (Platform.isMobile) {
      const fileInput = controlsRow.createEl("input", {type: "file"});
      fileInput.accept = "audio/*";
      fileInput.hidden = true;
      const pick = controlsRow.createEl("button", {text: "Choose audio"});
      pick.onclick = () => { if (!this.audioRecorder.isRecording) fileInput.click(); };
      fileInput.onchange = async () => {
        const file = fileInput.files?.[0];
        if (!file || this.audioRecorder.isRecording) return;
        const extension = file.name.split(".").pop()?.toLowerCase() || "";
        if (!/^(m4a|mp3|wav|webm|ogg|opus|aac|mp4|flac|caf|3gp)$/.test(extension) || !file.size) {
          new Notice("Choose a supported recording such as M4A, MP3 or WAV.");
          return;
        }
        try {
          const arrayBuffer = await file.arrayBuffer();
          if (!this.modalEl.isConnected) return;
          if (this.recordedAudio) URL.revokeObjectURL(this.recordedAudio.previewUrl);
          this.recordedAudio = {blob: file, mimeType: file.type, durationSeconds: 0, extension, arrayBuffer, previewUrl: URL.createObjectURL(file)};
          this.renderAudioSection();
          this.renderAiSection();
          this.renderSaveSection();
        } catch { new Notice("Could not read the recording."); }
      };
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        this.recordBtnEl.disabled = true;
        this.recordBtnEl.setText("Recording unavailable");
      }
    }

    if (this.recordedAudio) {
      const playerRow = container.createDiv({ cls: "vmc-audio-player-row" });
      const audioEl = playerRow.createEl("audio", { cls: "vmc-audio-player" });
      audioEl.controls = true;
      audioEl.src = this.recordedAudio.previewUrl;

      const rerecordBtn = playerRow.createEl("button", {
        cls: "vmc-btn-secondary",
        text: "🔄 Re-record Narrative",
      });
      rerecordBtn.onclick = async () => {
        await this.startAudioRecording();
      };
    }
  }

  private async startAudioRecording() {
    try {
      if (!this.modalEl.isConnected || this.audioRecorder.isRecording) return;
      if (this.recordBtnEl) this.recordBtnEl.disabled = true;
      await this.audioRecorder.start();
      if (!this.modalEl.isConnected) { this.audioRecorder.cancel(); return; }
      if (this.recordBtnEl) this.recordBtnEl.disabled = false;
      this.updateSaveState();

      if (this.recordBtnEl) {
        this.recordBtnEl.addClass("recording");
        this.recordBtnEl.setText("⏹️ Stop Recording");
      }

      if (this.plugin.settings.activeProvider === "native" && LiveSpeechRecognizer.isSupported()) {
        this.speechRecognizer = new LiveSpeechRecognizer();
        this.speechRecognizer.start(
          this.plugin.settings.speechLanguage,
          (interim: string) => {
            this.transcriptText = interim;
            if (this.transcriptAreaEl) this.transcriptAreaEl.value = interim;
          },
          (finalText: string) => {
            this.transcriptText = finalText;
            if (this.transcriptAreaEl) this.transcriptAreaEl.value = finalText;
          }
        );
      }
    } catch (err) {
      this.audioRecorder.cancel();
      if (this.recordBtnEl) this.recordBtnEl.disabled = false;
      this.updateSaveState();
      new Notice(`Failed to start microphone: ${(err as Error).message}`, 6000);
    }
  }

  private async stopAudioRecording() {
    try {
      if (this.recordBtnEl) {
        this.recordBtnEl.disabled = true;
        this.recordBtnEl.setText("Saving audio...");
      }

      if (this.speechRecognizer) {
        const spoken = this.speechRecognizer.stop();
        if (spoken && !this.transcriptText) {
          this.transcriptText = spoken;
        }
      }

      const recording = await this.audioRecorder.stop();
      if (this.recordedAudio) URL.revokeObjectURL(this.recordedAudio.previewUrl);
      this.recordedAudio = recording;

      if (this.visualizerBarEl) {
        this.visualizerBarEl.style.width = "0%";
      }

      this.renderAudioSection();
      this.renderAiSection();
      this.renderSaveSection();

      // On mobile, only send recorded audio when the user taps Transcribe.
      if (Platform.isMobile) return;
      const provider = this.plugin.settings.activeProvider || "gemini";
      if (provider === "native" || provider === "ollama") {
        if (this.transcriptText) {
          await this.runSummarize();
        }
      } else {
        await this.runProviderTranscription();
      }
    } catch (err) {
      new Notice(`Error stopping audio: ${(err as Error).message}`, 6000);
      this.renderAudioSection();
    }
  }

  // 3. TRANSCRIPTION & SUMMARY
  private renderAiSection() {
    if (!this.aiSectionEl) return;
    this.aiSectionEl.empty();

    const titleRow = this.aiSectionEl.createDiv({ cls: "vmc-section-title-row" });
    titleRow.createEl("h3", { text: "3. Transcription & Summary" });

    const provider = this.plugin.settings.activeProvider || "gemini";
    let shortName = "Gemini";
    if (provider === "groq") shortName = "Groq";
    else if (provider === "openai") shortName = "ChatGPT";
    else if (provider === "ollama") shortName = "Ollama";
    else if (provider === "native") shortName = "On-Device";

    // Compact Provider Switcher in the modal header
    const providerSelectBox = titleRow.createDiv({ cls: "vmc-provider-select-box" });
    const select = providerSelectBox.createEl("select", { cls: "dropdown vmc-provider-dropdown" });
    const providerOptions: { id: ActiveProvider; label: string }[] = [
      { id: "gemini", label: "Gemini" },
      { id: "groq", label: "Groq" },
      { id: "openai", label: "ChatGPT" },
      { id: "native", label: "On-Device" },
      { id: "ollama", label: "Ollama" },
    ];
    for (const p of providerOptions) {
      const opt = select.createEl("option", { value: p.id, text: p.label });
      if (p.id === provider) {
        opt.selected = true;
      }
    }
    select.onchange = async () => {
      this.plugin.settings.activeProvider = select.value as ActiveProvider;
      await this.plugin.saveSettings();
      new Notice(`Switched AI provider to ${select.options[select.selectedIndex].text}`);
      this.renderAiSection();
    };

    // Transcript Box
    const transBox = this.aiSectionEl.createDiv({ cls: "vmc-field-box" });
    const transLabelRow = transBox.createDiv({ cls: "vmc-label-row" });
    transLabelRow.createEl("label", { text: "Narrative Transcript:" });

    const btnGroup = transLabelRow.createDiv({ cls: "vmc-btn-group" });

    if (this.recordedAudio && provider !== "native" && provider !== "ollama") {
      const transcribeBtn = btnGroup.createEl("button", {
        cls: "vmc-btn-tiny",
        text: `⚡ Transcribe (${shortName})`,
      });
      transcribeBtn.onclick = async () => {
        await this.runProviderTranscription();
      };
    }

    const dictateBtn = btnGroup.createEl("button", {
      cls: "vmc-btn-tiny",
      text: "🎤 Keyboard Mic",
    });
    dictateBtn.onclick = () => {
      if (this.transcriptAreaEl) {
        this.transcriptAreaEl.focus();
        new Notice("Tap microphone on your keyboard to dictate.", 4000);
      }
    };

    this.transcriptAreaEl = transBox.createEl("textarea", {
      cls: "vmc-textarea",
      placeholder: "Transcript will appear here...",
    });
    this.transcriptAreaEl.rows = 3;
    this.transcriptAreaEl.value = this.transcriptText;
    this.transcriptAreaEl.oninput = () => {
      this.transcriptText = this.transcriptAreaEl!.value;
      this.updateSaveState();
    };

    // Quick API Key Input if active provider needs one and it's empty
    let missingPrompt: string | null = null;
    let placeholder = "";
    let keyProperty: "geminiApiKey" | "groqApiKey" | "openaiApiKey" | null = null;

    if (provider === "gemini" && !this.plugin.settings.geminiApiKey) {
      missingPrompt = "Enable Instant AI (Free Gemini Key from aistudio.google.com):";
      placeholder = "Paste Gemini key (AIzaSy...)";
      keyProperty = "geminiApiKey";
    } else if (provider === "groq" && !this.plugin.settings.groqApiKey) {
      missingPrompt = "Enable Instant AI (Free Groq Key from console.groq.com):";
      placeholder = "Paste Groq key (gsk_...)";
      keyProperty = "groqApiKey";
    } else if (provider === "openai" && !this.plugin.settings.openaiApiKey) {
      missingPrompt = "Enable Instant AI (OpenAI Key from platform.openai.com):";
      placeholder = "Paste OpenAI key (sk-...)";
      keyProperty = "openaiApiKey";
    }

    if (missingPrompt && keyProperty) {
      const keyBox = this.aiSectionEl.createDiv({ cls: "vmc-key-setup-box" });
      keyBox.createEl("span", {
        text: `⚡ ${missingPrompt}`,
        cls: "vmc-key-label",
      });
      const row = keyBox.createDiv({ cls: "vmc-key-input-row" });
      const input = row.createEl("input", {
        type: "password",
        placeholder,
        cls: "vmc-input vmc-input-inline",
      });
      const saveBtn = row.createEl("button", {
        cls: "mod-cta vmc-btn-tiny",
        text: "Save & Transcribe",
      });
      saveBtn.onclick = async () => {
        const val = input.value.trim();
        if (val) {
          (this.plugin.settings as any)[keyProperty!] = val;
          await this.plugin.saveSettings();
          new Notice(`${shortName} key saved!`);
          this.renderAiSection();
          if (this.recordedAudio) {
            await this.runProviderTranscription();
          }
        }
      };
    }

    // Summary Box
    const sumBox = this.aiSectionEl.createDiv({ cls: "vmc-field-box" });
    const sumLabelRow = sumBox.createDiv({ cls: "vmc-label-row" });
    sumLabelRow.createEl("label", { text: "AI Summary:" });

    this.summarizeBtnEl = sumLabelRow.createEl("button", {
      cls: "mod-cta vmc-btn-tiny",
      text: `✨ Summarize (${shortName})`,
    });
    this.summarizeBtnEl.onclick = async () => {
      await this.runSummarize();
    };

    this.summaryAreaEl = sumBox.createEl("textarea", {
      cls: "vmc-textarea",
      placeholder: "AI summary will appear here...",
    });
    this.summaryAreaEl.rows = 3;
    this.summaryAreaEl.value = this.summaryText;
    this.summaryAreaEl.oninput = () => {
      this.summaryText = this.summaryAreaEl!.value;
      this.updateSaveState();
    };
  }

  private async runProviderTranscription() {
    await this.plugin.loadSettings();
    if (!this.recordedAudio) {
      new Notice("No audio recorded yet.");
      return;
    }

    const provider = this.plugin.settings.activeProvider || "gemini";
    let providerName = "Google Gemini";
    if (provider === "groq") providerName = "Groq Whisper";
    else if (provider === "openai") providerName = "OpenAI Whisper";

    if (provider === "gemini" && !this.plugin.settings.geminiApiKey) {
      new Notice("Google Gemini API key missing. Please enter your Gemini key.", 6000);
      return;
    }
    if (provider === "groq" && !this.plugin.settings.groqApiKey) {
      new Notice("Groq API key missing. Please enter your Groq key.", 6000);
      return;
    }
    if (provider === "openai" && !this.plugin.settings.openaiApiKey) {
      new Notice("OpenAI API key missing. Please enter your OpenAI key.", 6000);
      return;
    }

    try {
      new Notice(`Transcribing audio with ${providerName}...`, 4000);
      const text = await Transcriber.transcribeAudio(
        this.recordedAudio.blob,
        this.recordedAudio.extension,
        this.plugin.settings
      );
      this.transcriptText = text;
      if (this.transcriptAreaEl) {
        this.transcriptAreaEl.value = text;
      }
      new Notice(`Transcription complete (${providerName})!`);
      await this.runSummarize();
    } catch (err) {
      new Notice(`Transcription failed: ${(err as Error).message}`, 7000);
    }
  }

  private async runSummarize() {
    await this.plugin.loadSettings();
    if (!this.transcriptText.trim()) {
      new Notice("Transcript is empty. Please record audio or enter text first.");
      return;
    }

    const provider = this.plugin.settings.activeProvider || "gemini";
    let providerLabel = "Gemini";
    let modelName = this.plugin.settings.geminiModel || "gemini-2.0-flash";
    if (provider === "groq") {
      providerLabel = "Groq";
      modelName = this.plugin.settings.groqModel || "qwen/qwen3.8-27b";
    } else if (provider === "openai") {
      providerLabel = "ChatGPT";
      modelName = this.plugin.settings.openaiModel || "gpt-4o-mini";
    } else if (provider === "native") {
      providerLabel = "On-Device";
      modelName = "Extractive";
    } else if (provider === "ollama") {
      providerLabel = "Ollama";
      modelName = this.plugin.settings.ollamaModel || "local";
    }

    if (provider === "gemini" && !this.plugin.settings.geminiApiKey) {
      new Notice("Google Gemini API key missing. Please enter your Gemini key in settings.", 6000);
      return;
    }
    if (provider === "openai" && !this.plugin.settings.openaiApiKey) {
      new Notice("OpenAI API key missing. Please enter your OpenAI key in settings.", 6000);
      return;
    }
    if (provider === "groq" && !this.plugin.settings.groqApiKey) {
      new Notice("Groq API key missing. Please enter your Groq key in settings or select another provider.", 6000);
      return;
    }

    try {
      if (this.summarizeBtnEl) {
        this.summarizeBtnEl.disabled = true;
        this.summarizeBtnEl.setText(`Summarizing (${providerLabel} - ${modelName})...`);
      }

      const summary = await generateSummary(this.plugin.settings, this.transcriptText.trim());
      this.summaryText = summary;
      if (this.summaryAreaEl) {
        this.summaryAreaEl.value = summary;
      }
      new Notice(`Summary generated with ${providerLabel} (${modelName})!`, 5000);
    } catch (err) {
      new Notice(`Summarization failed: ${(err as Error).message}`, 8000);
    } finally {
      if (this.summarizeBtnEl) {
        this.summarizeBtnEl.disabled = false;
        this.summarizeBtnEl.setText(`✨ Summarize (${providerLabel})`);
      }
    }
  }

  // 4. SAVE
  private renderSaveSection() {
    if (!this.saveSectionEl) return;
    this.saveSectionEl.empty();

    const targetFolder = this.plugin.settings.targetFolder || "Memories";

    const infoRow = this.saveSectionEl.createDiv({ cls: "vmc-save-info" });
    infoRow.createEl("span", {
      text: `Folder: ${targetFolder}`,
      cls: "vmc-folder-badge",
    });

    const actionRow = this.saveSectionEl.createDiv({ cls: "vmc-action-row" });

    // Primary: Save Visual Memory
    this.saveBtnEl = actionRow.createEl("button", {
      cls: "mod-cta vmc-save-btn",
      text: "💾 Save Memory",
    });

    // Secondary: Save and Start New
    this.saveAndNewBtnEl = actionRow.createEl("button", {
      cls: "vmc-save-new-btn",
      text: "➕ Save & Start New",
    });

    this.updateSaveState();

    this.saveBtnEl.onclick = async () => {
      await this.saveToVault(targetFolder, false);
    };

    this.saveAndNewBtnEl.onclick = async () => {
      await this.saveToVault(targetFolder, true);
    };
  }

  private updateSaveState() {
    const enabled = !this.audioRecorder.isRecording && !!(this.capturedImage || this.recordedAudio || this.transcriptText.trim() || this.summaryText.trim());
    if (this.saveBtnEl) this.saveBtnEl.disabled = !enabled;
    if (this.saveAndNewBtnEl) this.saveAndNewBtnEl.disabled = !enabled;
    return enabled;
  }

  private async saveToVault(targetFolder: string, startNew: boolean = false) {
    if (!this.updateSaveState()) return;
    try {
      if (this.saveBtnEl) {
        this.saveBtnEl.disabled = true;
        this.saveBtnEl.setText("Saving...");
      }
      if (this.saveAndNewBtnEl) {
        this.saveAndNewBtnEl.disabled = true;
      }

      const baseName = generateBaseFileName(this.objectTitle);

      const imageBuffer = this.capturedImage
        ? this.capturedImage.arrayBuffer
        : new ArrayBuffer(0);
      const imageExt = this.capturedImage ? this.capturedImage.extension : "jpg";

      const audioBuffer = this.recordedAudio
        ? this.recordedAudio.arrayBuffer
        : new ArrayBuffer(0);
      const audioExt = this.recordedAudio ? this.recordedAudio.extension : "m4a";

      const result = await VaultWriter.saveVisualMemory({
        app: this.app,
        folderPath: targetFolder,
        baseFileName: baseName,
        objectTitle: this.objectTitle,
        image: { arrayBuffer: imageBuffer, extension: imageExt },
        audio: { arrayBuffer: audioBuffer, extension: audioExt },
        summary: this.summaryText,
        transcript: this.transcriptText,
      });

      new Notice(`Saved visual memory: ${result.notePath}`, 5000);

      if (startNew) {
        this.resetForNewCapture();
      } else {
        const leaf = this.app.workspace.getLeaf(false);
        if (leaf) {
          await leaf.openFile(result.noteFile);
        }
        this.close();
      }
    } catch (err) {
      new Notice(`Failed to save: ${(err as Error).message}`, 7000);
      if (this.saveBtnEl) {
        this.saveBtnEl.disabled = false;
        this.saveBtnEl.setText("💾 Save Memory");
      }
      if (this.saveAndNewBtnEl) {
        this.saveAndNewBtnEl.disabled = false;
      }
    }
  }
}
