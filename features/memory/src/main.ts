import { FeatureStorage } from "../../storage";
import { Plugin, Modal, Notice, TFile } from "obsidian";
import { VisualMemorySettings, DEFAULT_SETTINGS } from "./types";
import { VisualMemorySettingTab } from "./settings";
import { CaptureModal } from "./modal/CaptureModal";
import { ImageMetadataService } from "./services/ImageMetadataService";

export class ImageMetadataModal extends Modal {
  private fileName: string;
  private metadataText: string;

  constructor(app: any, fileName: string, metadataText: string) {
    super(app);
    this.fileName = fileName;
    this.metadataText = metadataText;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("h2", { text: `Embedded Metadata: ${this.fileName}` });
    contentEl.createEl("p", {
      text: "This metadata is baked directly into the image's binary file (EXIF, XMP, and COM):",
      cls: "setting-item-description",
    });

    const pre = contentEl.createEl("pre", {
      cls: "vmc-metadata-preview",
    });
    pre.style.maxHeight = "350px";
    pre.style.overflowY = "auto";
    pre.style.whiteSpace = "pre-wrap";
    pre.style.padding = "10px";
    pre.style.borderRadius = "6px";
    pre.style.background = "var(--background-secondary)";
    pre.style.fontSize = "0.85em";
    pre.setText(this.metadataText);

    const btnRow = contentEl.createDiv({ cls: "modal-button-container" });
    const closeBtn = btnRow.createEl("button", { text: "Close", cls: "mod-cta" });
    closeBtn.onclick = () => this.close();
  }

  onClose() {
    this.contentEl.empty();
  }
}

export default class VisualMemoryCapturePlugin extends FeatureStorage {
  constructor(host: Plugin) { super(host, "memory-capture"); }
  settings: VisualMemorySettings;

  async onload() {
    await this.loadSettings();

    this.host.addRibbonIcon("camera", "Memory Capture", () => this.capture());

    // Command: Capture Visual Memory (Photo + Audio)
    this.host.addCommand({
      id: "capture-visual-memory",
      name: "Capture visual memory (Photo + Audio)",
      callback: () => {
        this.capture();
      },
    });

    // Command: Inspect metadata of active visual memory note's image
    this.host.addCommand({
      id: "inspect-image-metadata",
      name: "Inspect image metadata of active note",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (file && file.extension === "md") {
          if (!checking) {
            this.inspectActiveNoteImageMetadata(file);
          }
          return true;
        }
        return false;
      },
    });
  }

  private async inspectActiveNoteImageMetadata(noteFile: TFile) {
    try {
      const content = await this.app.vault.read(noteFile);
      const match = content.match(/!\[\[([^\]]+\.(?:jpg|jpeg|png|webp))\]\]/i);
      if (!match) {
        new Notice("No embedded image found in this active note.", 4000);
        return;
      }

      const imgName = match[1];
      const imgFile = this.app.metadataCache.getFirstLinkpathDest(imgName, noteFile.path);
      if (!imgFile) {
        new Notice(`Image file not found in vault: ${imgName}`, 5000);
        return;
      }

      const binary = await this.app.vault.readBinary(imgFile);
      const metadata = ImageMetadataService.extractMetadata(binary, imgFile.extension);

      if (!metadata) {
        new Notice(`No narrative metadata embedded in ${imgName}.`, 5000);
        return;
      }

      new ImageMetadataModal(this.app, imgName, metadata).open();
    } catch (err) {
      new Notice(`Failed to inspect metadata: ${(err as Error).message}`, 6000);
    }
  }

  private active?: CaptureModal;
  capture() {
    if (this.active?.modalEl.isConnected) return;
    this.active = new CaptureModal(this.app, this);
    this.active.open();
  }

  display(root: HTMLElement) {
    new VisualMemorySettingTab(root, this).display();
  }

  onunload() { if (this.active?.modalEl.isConnected) this.active.close(); }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}
