/**
 * Generates a clean, filesystem-safe base name for visual narrative assets.
 * Format: YYYYMMDD_HHMMSS[_Title]
 * Guaranteed to be compatible with Obsidian note titles and filesystem paths.
 */
export function generateBaseFileName(title?: string, date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  const timeStamp = `${y}${m}${d}_${hh}${mm}${ss}`;

  if (!title || !title.trim()) {
    return timeStamp;
  }

  // Sanitize title: remove Obsidian forbidden characters: : / \ ? * < > | " # ^ [ ]
  const sanitized = title
    .trim()
    .replace(/[:/\\?*<>|"#^[\]]/g, "")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);

  return sanitized ? `${timeStamp}_${sanitized}` : timeStamp;
}

/**
 * Formats a summary string cleanly for YAML frontmatter.
 * Handles both single-line and multi-line markdown strings using YAML block scalar (|).
 */
export function formatYamlSummary(summary: string): string {
  const trimmed = (summary || "").trim();
  if (!trimmed) {
    return 'summary: ""';
  }
  // Use YAML literal block scalar `|` so markdown formatting, bullets, colons, and newlines are preserved
  const indented = trimmed
    .split("\n")
    .map((line) => (line.trim().length > 0 ? `  ${line}` : ""))
    .join("\n");
  return `summary: |\n${indented}`;
}

/**
 * Builds the visual memory note containing YAML frontmatter (with summary in frontmatter),
 * image embed, audio embed, and verbatim transcript in the body.
 *
 * NOTE: The summary is placed directly into the YAML frontmatter under the `summary` key,
 * rather than in the body of the note.
 */
export function buildVisualMemoryNote(
  frontmatter: string,
  imageFileName: string,
  audioFileName: string,
  summary: string,
  transcript: string
): string {
  let fm = frontmatter ? frontmatter.trim() : "";
  const yamlSummary = formatYamlSummary(summary);

  if (fm) {
    if (fm.startsWith("---")) {
      const endMarker = fm.indexOf("\n---", 3);
      if (endMarker !== -1) {
        const header = fm.slice(0, endMarker);
        const rest = fm.slice(endMarker + 4);
        fm = `${header}\n${yamlSummary}\n---${rest}`;
      } else if (fm.endsWith("---")) {
        const inner = fm.slice(3, fm.length - 3).trim();
        fm = `---\n${inner}\n${yamlSummary}\n---`;
      } else {
        fm = `${fm}\n${yamlSummary}\n---`;
      }
    } else {
      fm = `---\n${fm}\n${yamlSummary}\n---`;
    }
  } else {
    fm = `---\n${yamlSummary}\n---`;
  }

  const parts: string[] = [fm];

  // Prepend visual image embed
  if (imageFileName) {
    parts.push(`![[${imageFileName}]]`);
  }

  // Prepend playable audio embed
  if (audioFileName) {
    parts.push(`![[${audioFileName}]]`);
  }

  // Heading 1 for Transcript (Summary is now placed into YAML frontmatter)
  if (transcript && transcript.trim()) {
    parts.push(`# Transcript\n${transcript.trim()}`);
  }

  return parts.join("\n\n") + "\n";
}
