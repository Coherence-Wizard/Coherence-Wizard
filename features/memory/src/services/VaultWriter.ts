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

    const hasImage = image.arrayBuffer.byteLength > 0;
    const hasAudio = audio.arrayBuffer.byteLength > 0;
    const makePaths = (name: string) => ({
      imageFileName: hasImage ? name + "." + (image.extension || "jpg") : "",
      audioFileName: hasAudio ? name + "." + (audio.extension || "m4a") : "",
      notePath: normalizePath(folderPrefix + name + ".md"),
    });
    let paths = makePaths(baseFileName);
    let counter = 1;
    while (app.vault.getAbstractFileByPath(paths.notePath) ||
      [paths.imageFileName, paths.audioFileName].some(filename => filename && app.vault.getAbstractFileByPath(normalizePath(folderPrefix + filename)))) {
      paths = makePaths(baseFileName + "-" + ++counter);
    }
    const {imageFileName, audioFileName, notePath} = paths;
    const imagePath = hasImage ? normalizePath(folderPrefix + imageFileName) : "";
    const audioPath = hasAudio ? normalizePath(folderPrefix + audioFileName) : "";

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

    if (hasImage) await app.vault.createBinary(imagePath, finalImageBuffer);
    if (hasAudio) await app.vault.createBinary(audioPath, audio.arrayBuffer);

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

    const noteFile = await app.vault.create(notePath, noteContent);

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
