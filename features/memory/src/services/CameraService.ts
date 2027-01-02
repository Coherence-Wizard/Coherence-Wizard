export interface CapturedImage {
  file: File;
  arrayBuffer: ArrayBuffer;
  previewUrl: string;
  mimeType: string;
  extension: string;
}

export class CameraService {
  /**
   * Prompts the user to take a photo using the device camera (or select an image).
   * capture="environment" opens the native Android rear camera directly.
   */
  static async capturePhoto(useCamera = true): Promise<CapturedImage | null> {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      if (useCamera) input.setAttribute("capture", "environment");
      input.style.display = "none";

      const cleanup = () => {
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
      };

      input.oncancel = () => { cleanup(); resolve(null); };
      input.onchange = async () => {
        const file = input.files && input.files[0];
        cleanup();
        if (!file) {
          resolve(null);
          return;
        }

        try {
          const arrayBuffer = await file.arrayBuffer();
          const previewUrl = URL.createObjectURL(file);
          const extension = CameraService.getExtension(file.name, file.type);
          resolve({
            file,
            arrayBuffer,
            previewUrl,
            mimeType: file.type || "image/jpeg",
            extension,
          });
        } catch (err) {
          console.error("Error reading captured image:", err);
          resolve(null);
        }
      };

      window.addEventListener(
        "focus",
        () => {
          setTimeout(() => {
            if (!input.files || input.files.length === 0) {
              cleanup(); resolve(null);
            }
          }, 1500);
        },
        { once: true }
      );

      document.body.appendChild(input);
      input.click();
    });
  }

  private static getExtension(filename: string, mimeType: string): string {
    const dotIndex = filename.lastIndexOf(".");
    if (dotIndex !== -1 && /^(jpe?g|png|gif|webp|avif|heic|heif|bmp)$/i.test(filename.slice(dotIndex + 1))) {
      return filename.slice(dotIndex + 1).toLowerCase();
    }
    if (mimeType.includes("png")) return "png";
    if (mimeType.includes("webp")) return "webp";
    if (mimeType.includes("gif")) return "gif";
    return "jpg";
  }
}
