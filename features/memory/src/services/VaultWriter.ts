import { App, TFile, TFolder, normalizePath } from "obsidian";
import { buildVisualMemoryNote } from "../processor";
import { ImageMetadataService } from "./ImageMetadataService";

export interface SaveMemoryParams {
  app: App;
  folderPath: string;
  baseFileName: string;
  objectTitle?: string;
  image: {
    arrayBuffer: ArrayBuffer;
    extension: string;
  };
  audio: {
    arrayBuffer: ArrayBuffer;
    extension: string;
  };
  summary: string;
  transcript: string;
  customFrontmatter?: string;
}

export interface SaveMemoryResult {
  noteFile: TFile;
  notePath: string;
  imagePath: string;
  audioPath: string;
  imageFileName: string;
  audioFileName: string;
}

export class VaultWriter {
  static async ensureFolderExists(app: App, folderPath: string): Promise<TFolder> {
    const normalized = normalizePath(folderPath.trim());
    if (!normalized || normalized === "/" || normalized === ".") {
      return app.vault.getRoot();
    }

    const existing = app.vault.getAbstractFileByPath(normalized);
    if (existing instanceof TFolder) {
      return existing;
    }

    const parts = normalized.split("/");
    let currentPath = "";

    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const check = app.vault.getAbstractFileByPath(currentPath);
      if (!check) {
        await app.vault.createFolder(currentPath);
      }
    }

    const created = app.vault.getAbstractFileByPath(normalized);
    if (created instanceof TFolder) {
      return created;
    }

    return app.vault.getRoot();
  }

  static async saveVisualMemory(params: SaveMemoryParams): Promise<SaveMemoryResult> {
    const { app, folderPath, baseFileName, image, audio, summary, transcript } = params;

    await VaultWriter.ensureFolderExists(app, folderPath);
    const cleanFolder = normalizePath(folderPath.trim());
    const folderPrefix = cleanFolder && cleanFolder !== "." ? `${cleanFolder}/` : "";

    const imageFileName = `${baseFileName}.${image.extension || "jpg"}`;
    const audioFileName = `${baseFileName}.${audio.extension || "m4a"}`;
    const noteFileName = `${baseFileName}.md`;

    const imagePath = normalizePath(`${folderPrefix}${imageFileName}`);
    const audioPath = normalizePath(`${folderPrefix}${audioFileName}`);
    const notePath = normalizePath(`${folderPrefix}${noteFileName}`);

    // Build simple date for note and metadata
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const simpleDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    // Enrich image binary with narrative transcript & AI summary metadata
    let finalImageBuffer = image.arrayBuffer;
    if (image.arrayBuffer && image.arrayBuffer.byteLength > 0) {
      finalImageBuffer = ImageMetadataService.embedMetadata(
        image.arrayBuffer,
        image.extension || "jpg",
        {
          title: params.objectTitle || baseFileName,
          summary: summary,
          transcript: transcript,
          date: simpleDate,
          tags: ["visual-memory"],
        }
      );
    }

    // Write image file
    const existingImage = app.vault.getAbstractFileByPath(imagePath);
    if (existingImage) {
      await app.vault.delete(existingImage);
    }
    await app.vault.createBinary(imagePath, finalImageBuffer);

    // Write audio file
    const existingAudio = app.vault.getAbstractFileByPath(audioPath);
    if (existingAudio) {
      await app.vault.delete(existingAudio);
    }
    await app.vault.createBinary(audioPath, audio.arrayBuffer);

    // Build Markdown note
    const frontmatter =
      params.customFrontmatter !== undefined
        ? params.customFrontmatter
        : `---\ndate: ${simpleDate}\ntags:\n  - visual-memory\n---\n`;

    const noteContent = buildVisualMemoryNote(
      frontmatter,
      imageFileName,
      audioFileName,
      summary,
      transcript
    );

    const existingNote = app.vault.getAbstractFileByPath(notePath);
    let noteFile: TFile;
    if (existingNote instanceof TFile) {
      await app.vault.modify(existingNote, noteContent);
      noteFile = existingNote;
    } else {
      noteFile = await app.vault.create(notePath, noteContent);
    }

    return {
      noteFile,
      notePath,
      imagePath,
      audioPath,
      imageFileName,
      audioFileName,
    };
  }
}
