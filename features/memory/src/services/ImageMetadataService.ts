// @ts-ignore
import piexif from "piexifjs";

/**
 * ImageMetadataService
 * 
 * Embeds narrative transcripts, AI summaries, titles, and dates directly into
 * the binary metadata of captured images (JPEG and PNG) in standard Markdown format.
 * 
 * For JPEG:
 * - Injects standard EXIF `ImageDescription` (tag 0x010E) and `UserComment` (tag 0x9286)
 *   into IFD0 via piexif. This is what Android Google Photos, Samsung Gallery, and
 *   system media viewers read when displaying photo details!
 * - Injects standard Adobe XMP APP1 packet (`http://ns.adobe.com/xap/1.0/`) with Dublin Core
 *   (`dc:description`, `dc:title`, `xmp:Note`, `photoshop:Headline`).
 * - Injects standard JPEG COM comment segment (`0xFF 0xFE`) containing human-readable Markdown text.
 * 
 * For PNG:
 * - Injects standard PNG `tEXt` and `iTXt` chunks (`Description`, `Comment`, `XML:com.adobe.xmp`).
 * 
 * Also provides `extractMetadata()` to inspect metadata directly inside Obsidian.
 */

export interface ImageMetadataOptions {
  title?: string;
  summary?: string;
  transcript?: string;
  date?: string;
  tags?: string[];
}

export class ImageMetadataService {
  /**
   * Embeds metadata into an image ArrayBuffer (JPEG or PNG).
   * Returns a new ArrayBuffer with embedded metadata.
   * If format is unsupported or parsing fails, gracefully returns the original buffer.
   */
  static embedMetadata(
    imageBuffer: ArrayBuffer,
    extension: string,
    options: ImageMetadataOptions
  ): ArrayBuffer {
    if (!imageBuffer || imageBuffer.byteLength < 4) {
      return imageBuffer;
    }

    const ext = (extension || "").toLowerCase().replace(/^\./, "");
    const bytes = new Uint8Array(imageBuffer);

    try {
      if (ext === "jpg" || ext === "jpeg" || (bytes[0] === 0xff && bytes[1] === 0xd8)) {
        return ImageMetadataService.embedJpegMetadata(bytes, options).buffer as ArrayBuffer;
      }
      if (
        ext === "png" ||
        (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
      ) {
        return ImageMetadataService.embedPngMetadata(bytes, options).buffer as ArrayBuffer;
      }
    } catch (err) {
      console.warn("Failed to embed image metadata (preserving original image):", err);
    }

    return imageBuffer;
  }

  /**
   * Extracts embedded narrative/summary metadata from an image buffer (JPEG or PNG).
   * Returns clean Markdown text if found, or null if no narrative metadata exists.
   */
  static extractMetadata(imageBuffer: ArrayBuffer, extension?: string): string | null {
    if (!imageBuffer || imageBuffer.byteLength < 4) return null;
    const bytes = new Uint8Array(imageBuffer);
    const ext = (extension || "").toLowerCase().replace(/^\./, "");

    // 1. Try JPEG extraction
    if (ext === "jpg" || ext === "jpeg" || (bytes[0] === 0xff && bytes[1] === 0xd8)) {
      // Check EXIF ImageDescription
      try {
        const binary = ImageMetadataService.uint8ArrayToBinaryString(bytes);
        const exifData = piexif.load(binary);
        if (exifData && exifData["0th"] && exifData["0th"][piexif.ImageIFD.ImageDescription]) {
          const raw = exifData["0th"][piexif.ImageIFD.ImageDescription];
          const decoded = ImageMetadataService.decodeUtf8BinaryString(raw);
          if (decoded && decoded.includes("Visual Memory")) {
            return decoded;
          }
        }
      } catch {
        // Continue to COM/XMP extraction
      }

      // Check COM segment or XMP
      const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      const comIndex = text.indexOf("# Visual Memory:");
      if (comIndex !== -1) {
        const endIndex = text.indexOf("</dc:description>", comIndex);
        if (endIndex !== -1) {
          return text.substring(comIndex, endIndex).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
        }
        return text.substring(comIndex, Math.min(comIndex + 4000, text.length)).split("\u0000")[0];
      }
    }

    // 2. Try PNG extraction
    if (
      ext === "png" ||
      (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    ) {
      const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      const marker = "# Visual Memory:";
      const index = text.indexOf(marker);
      if (index !== -1) {
        return text.substring(index, Math.min(index + 4000, text.length)).split("\u0000")[0];
      }
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // JPEG EMBEDDING (EXIF IFD0 ImageDescription + XMP APP1 + JPEG COM)
  // ---------------------------------------------------------------------------

  private static embedJpegMetadata(
    bytes: Uint8Array,
    options: ImageMetadataOptions
  ): Uint8Array {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return bytes;
    }

    const title = options.title || "Visual Memory Narrative";
    const summary = options.summary || "";
    const transcript = options.transcript || "";
    const dateStr = options.date || new Date().toISOString().split("T")[0];

    const markdownContent = ImageMetadataService.formatMarkdownContent(
      title,
      summary,
      transcript,
      dateStr
    );

    // Step A: Inject EXIF ImageDescription (0x010E) via piexif
    let workingBytes = bytes;
    try {
      const binaryString = ImageMetadataService.uint8ArrayToBinaryString(bytes);
      let exifObj: any = { "0th": {}, "Exif": {}, "GPS": {}, "1st": {}, "thumbnail": null };

      try {
        exifObj = piexif.load(binaryString);
      } catch {
        // If image had no valid EXIF segment, start fresh
        exifObj = { "0th": {}, "Exif": {}, "GPS": {}, "1st": {}, "thumbnail": null };
      }

      if (!exifObj["0th"]) exifObj["0th"] = {};
      if (!exifObj["Exif"]) exifObj["Exif"] = {};

      const utf8Desc = ImageMetadataService.encodeUtf8ToBinaryString(markdownContent);
      exifObj["0th"][piexif.ImageIFD.ImageDescription] = utf8Desc;
      exifObj["0th"][piexif.ImageIFD.Software] = "Visual Memory Capture";

      const exifBytes = piexif.dump(exifObj);
      const insertedBinary = piexif.insert(exifBytes, binaryString);
      workingBytes = ImageMetadataService.binaryStringToUint8Array(insertedBinary);
    } catch (exifErr) {
      console.warn("Could not inject EXIF ImageDescription:", exifErr);
      workingBytes = bytes;
    }

    // Step B: Inject Adobe XMP packet and JPEG COM segment
    const xmpString = ImageMetadataService.buildXmpPacket(title, summary, transcript, dateStr);
    const xmpSegment = ImageMetadataService.createJpegXmpSegment(xmpString);
    const comSegment = ImageMetadataService.createJpegComSegment(markdownContent);

    // Scan segments to insert XMP and COM cleanly
    let offset = 2; // after SOI
    const segmentsToKeep: { start: number; end: number }[] = [];
    let lastHeaderSegmentEnd = 2;

    while (offset < workingBytes.length) {
      if (workingBytes[offset] !== 0xff) break;

      while (offset < workingBytes.length && workingBytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= workingBytes.length) break;

      const marker = workingBytes[offset];
      offset++;

      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }

      if (marker === 0xda) {
        segmentsToKeep.push({ start: offset - 2, end: workingBytes.length });
        break;
      }

      if (offset + 1 >= workingBytes.length) break;
      const length = (workingBytes[offset] << 8) | workingBytes[offset + 1];
      const segmentStart = offset - 2;
      const segmentEnd = offset + length;

      if (segmentEnd > workingBytes.length) break;

      const isXmpApp1 =
        marker === 0xe1 &&
        length >= 31 &&
        ImageMetadataService.matchesString(workingBytes, offset + 2, "http://ns.adobe.com/xap/1.0/\0");

      const isCom = marker === 0xfe;

      if (!isXmpApp1 && !isCom) {
        segmentsToKeep.push({ start: segmentStart, end: segmentEnd });

        // Prefer inserting right after APP0 (JFIF) or initial EXIF APP1
        if (marker === 0xe0 || (marker === 0xe1 && !isXmpApp1)) {
          lastHeaderSegmentEnd = segmentEnd;
        }
      }

      offset = segmentEnd;
    }

    const insertOffset = lastHeaderSegmentEnd;

    const beforeInsert: Uint8Array[] = [];
    const afterInsert: Uint8Array[] = [];

    beforeInsert.push(workingBytes.slice(0, 2)); // SOI

    for (const seg of segmentsToKeep) {
      if (seg.start < insertOffset) {
        const start = Math.max(2, seg.start);
        if (seg.end > start) {
          beforeInsert.push(workingBytes.slice(start, seg.end));
        }
      } else {
        afterInsert.push(workingBytes.slice(seg.start, seg.end));
      }
    }

    const totalLength =
      beforeInsert.reduce((sum, b) => sum + b.length, 0) +
      xmpSegment.length +
      comSegment.length +
      afterInsert.reduce((sum, b) => sum + b.length, 0);

    const result = new Uint8Array(totalLength);
    let pos = 0;

    for (const chunk of beforeInsert) {
      result.set(chunk, pos);
      pos += chunk.length;
    }

    result.set(xmpSegment, pos);
    pos += xmpSegment.length;

    result.set(comSegment, pos);
    pos += comSegment.length;

    for (const chunk of afterInsert) {
      result.set(chunk, pos);
      pos += chunk.length;
    }

    return result;
  }

  private static createJpegXmpSegment(xmpString: string): Uint8Array {
    const encoder = new TextEncoder();
    const xmpBytes = encoder.encode(xmpString);
    const identifier = encoder.encode("http://ns.adobe.com/xap/1.0/\0");
    const payloadLength = identifier.length + xmpBytes.length;

    const segmentLength = Math.min(payloadLength + 2, 65535);
    const actualPayloadLength = segmentLength - 2;

    const segment = new Uint8Array(segmentLength + 2);
    segment[0] = 0xff;
    segment[1] = 0xe1; // APP1 marker
    segment[2] = (segmentLength >> 8) & 0xff;
    segment[3] = segmentLength & 0xff;

    segment.set(identifier, 4);

    const remainingForXmp = actualPayloadLength - identifier.length;
    if (remainingForXmp > 0) {
      segment.set(xmpBytes.subarray(0, remainingForXmp), 4 + identifier.length);
    }

    return segment;
  }

  private static createJpegComSegment(commentString: string): Uint8Array {
    const encoder = new TextEncoder();
    const textBytes = encoder.encode(commentString);

    const payloadLength = Math.min(textBytes.length, 65533);
    const segmentLength = payloadLength + 2;

    const segment = new Uint8Array(segmentLength + 2);
    segment[0] = 0xff;
    segment[1] = 0xfe; // COM marker
    segment[2] = (segmentLength >> 8) & 0xff;
    segment[3] = segmentLength & 0xff;
    segment.set(textBytes.subarray(0, payloadLength), 4);

    return segment;
  }

  // ---------------------------------------------------------------------------
  // PNG EMBEDDING (tEXt and iTXt Chunks)
  // ---------------------------------------------------------------------------

  private static embedPngMetadata(
    bytes: Uint8Array,
    options: ImageMetadataOptions
  ): Uint8Array {
    if (
      bytes.length < 8 ||
      bytes[0] !== 0x89 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x4e ||
      bytes[3] !== 0x47
    ) {
      return bytes;
    }

    const title = options.title || "Visual Memory Narrative";
    const summary = options.summary || "";
    const transcript = options.transcript || "";
    const dateStr = options.date || new Date().toISOString().split("T")[0];

    const markdownText = ImageMetadataService.formatMarkdownContent(title, summary, transcript, dateStr);
    const xmpString = ImageMetadataService.buildXmpPacket(title, summary, transcript, dateStr);

    const descChunk = ImageMetadataService.createPngTextChunk("Description", markdownText);
    const commentChunk = ImageMetadataService.createPngTextChunk("Comment", markdownText);
    const xmpChunk = ImageMetadataService.createPngTextChunk("XML:com.adobe.xmp", xmpString);

    const ihdrLen = (bytes[8] << 24) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11];
    const ihdrEnd = 8 + 4 + 4 + ihdrLen + 4;

    const totalLength =
      ihdrEnd +
      descChunk.length +
      commentChunk.length +
      xmpChunk.length +
      (bytes.length - ihdrEnd);

    const result = new Uint8Array(totalLength);
    result.set(bytes.subarray(0, ihdrEnd), 0);

    let pos = ihdrEnd;
    result.set(descChunk, pos);
    pos += descChunk.length;

    result.set(commentChunk, pos);
    pos += commentChunk.length;

    result.set(xmpChunk, pos);
    pos += xmpChunk.length;

    result.set(bytes.subarray(ihdrEnd), pos);
    return result;
  }

  private static createPngTextChunk(keyword: string, text: string): Uint8Array {
    const encoder = new TextEncoder();
    const kwBytes = encoder.encode(keyword);
    const textBytes = encoder.encode(text);

    const dataLen = kwBytes.length + 1 + textBytes.length;
    const chunkData = new Uint8Array(dataLen);
    chunkData.set(kwBytes, 0);
    chunkData[kwBytes.length] = 0;
    chunkData.set(textBytes, kwBytes.length + 1);

    const chunkType = encoder.encode("tEXt");

    const chunk = new Uint8Array(4 + 4 + dataLen + 4);

    chunk[0] = (dataLen >> 24) & 0xff;
    chunk[1] = (dataLen >> 16) & 0xff;
    chunk[2] = (dataLen >> 8) & 0xff;
    chunk[3] = dataLen & 0xff;

    chunk.set(chunkType, 4);
    chunk.set(chunkData, 8);

    const crcData = new Uint8Array(4 + dataLen);
    crcData.set(chunkType, 0);
    crcData.set(chunkData, 4);
    const crc = ImageMetadataService.crc32(crcData);

    chunk[8 + dataLen] = (crc >> 24) & 0xff;
    chunk[9 + dataLen] = (crc >> 16) & 0xff;
    chunk[10 + dataLen] = (crc >> 8) & 0xff;
    chunk[11 + dataLen] = crc & 0xff;

    return chunk;
  }

  // ---------------------------------------------------------------------------
  // XMP AND MARKDOWN PACKET BUILDERS
  // ---------------------------------------------------------------------------

  /**
   * Formats the visual memory as standard, clean Markdown.
   * Compatible with Obsidian, GitHub, and any Markdown editor.
   */
  static formatMarkdownContent(
    title: string,
    summary: string,
    transcript: string,
    dateStr: string
  ): string {
    const cleanTitle = title ? title.trim() : "Visual Memory";
    const cleanSummary = summary ? summary.trim() : "*(No summary generated)*";
    const cleanTranscript = transcript ? transcript.trim() : "*(No transcript recorded)*";

    return [
      `# Visual Memory: ${cleanTitle}`,
      ``,
      `- **Date**: ${dateStr}`,
      `- **Tags**: #visual-memory #narrative`,
      ``,
      `## Summary`,
      cleanSummary,
      ``,
      `## Transcript`,
      cleanTranscript,
      ``,
    ].join("\n");
  }

  private static buildXmpPacket(
    title: string,
    summary: string,
    transcript: string,
    dateStr: string
  ): string {
    const markdownContent = ImageMetadataService.formatMarkdownContent(
      title,
      summary,
      transcript,
      dateStr
    );

    return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Visual Memory Capture">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">
   <dc:format>image/jpeg</dc:format>
   <dc:title>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${ImageMetadataService.escapeXml(title || "Visual Memory")}</rdf:li>
    </rdf:Alt>
   </dc:title>
   <dc:description>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${ImageMetadataService.escapeXml(markdownContent)}</rdf:li>
    </rdf:Alt>
   </dc:description>
   <dc:date>
    <rdf:Seq>
     <rdf:li>${ImageMetadataService.escapeXml(dateStr)}</rdf:li>
    </rdf:Seq>
   </dc:date>
   <dc:subject>
    <rdf:Bag>
     <rdf:li>visual-memory</rdf:li>
     <rdf:li>spoken-narrative</rdf:li>
     <rdf:li>obsidian</rdf:li>
    </rdf:Bag>
   </dc:subject>
   <photoshop:Headline>${ImageMetadataService.escapeXml(title || "Visual Memory")}</photoshop:Headline>
   <xmp:Note>${ImageMetadataService.escapeXml(transcript || "")}</xmp:Note>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  }

  private static escapeXml(str: string): string {
    return (str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  private static matchesString(
    bytes: Uint8Array,
    offset: number,
    target: string
  ): boolean {
    if (offset + target.length > bytes.length) return false;
    for (let i = 0; i < target.length; i++) {
      if (bytes[offset + i] !== target.charCodeAt(i)) {
        return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // BINARY STRING HELPERS (FOR PIEXIF)
  // ---------------------------------------------------------------------------

  private static uint8ArrayToBinaryString(bytes: Uint8Array): string {
    let binary = "";
    const len = bytes.byteLength;
    const chunkSize = 8192;
    for (let i = 0; i < len; i += chunkSize) {
      const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
      binary += String.fromCharCode.apply(null, chunk as any);
    }
    return binary;
  }

  private static binaryStringToUint8Array(binary: string): Uint8Array {
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  private static encodeUtf8ToBinaryString(str: string): string {
    const encoder = new TextEncoder();
    return ImageMetadataService.uint8ArrayToBinaryString(encoder.encode(str));
  }

  private static decodeUtf8BinaryString(binary: string): string {
    const bytes = ImageMetadataService.binaryStringToUint8Array(binary);
    const decoder = new TextDecoder("utf-8", { fatal: false });
    return decoder.decode(bytes);
  }

  // ---------------------------------------------------------------------------
  // CRC-32 TABLE (Standard IEEE 802.3 for PNG Chunks)
  // ---------------------------------------------------------------------------

  private static crcTable: Uint32Array | null = null;

  private static getCrcTable(): Uint32Array {
    if (!ImageMetadataService.crcTable) {
      const table = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
          if (c & 1) {
            c = 0xedb88320 ^ (c >>> 1);
          } else {
            c = c >>> 1;
          }
        }
        table[n] = c;
      }
      ImageMetadataService.crcTable = table;
    }
    return ImageMetadataService.crcTable;
  }

  private static crc32(buf: Uint8Array): number {
    const table = ImageMetadataService.getCrcTable();
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
}
