/**
 * On-Device Local AI Service
 * Pure JavaScript, zero-external-dependencies, 100% offline.
 * Runs directly in Obsidian mobile WebView without requiring Node.js, WebAssembly threads, or external APIs.
 */
export class LocalAiService {
  /**
   * Fast, zero-RAM, 100% offline extractive narrative summarizer.
   * Analyzes sentence importance, extracts key narrative statements, context, and details.
   */
  static summarizeExtractive(transcript: string): string {
    const text = transcript.trim();
    if (!text) return "";

    // Split into sentences
    const rawSentences = text
      .replace(/([.?!])\s*(?=[A-Z0-9])/g, "$1|")
      .split("|")
      .map((s) => s.trim())
      .filter((s) => s.length > 10);

    if (rawSentences.length <= 2) {
      return `- ${text}`;
    }

    // Keyword importance scoring tailored for spoken object narratives
    const narrativeKeywords = [
      "this is", "here is", "belongs to", "bought", "found", "made of",
      "crafted", "antique", "vintage", "history", "years ago", "family",
      "used for", "remember", "special", "important", "story", "origin",
      "inherited", "color", "size", "features", "collection"
    ];

    const scored = rawSentences.map((sentence, index) => {
      let score = 0;
      const lower = sentence.toLowerCase();

      // Early sentences in spoken narratives usually define the core object
      if (index === 0) score += 3.0;
      if (index === 1) score += 1.5;

      for (const kw of narrativeKeywords) {
        if (lower.includes(kw)) score += 2.0;
      }

      // Penalize filler sentences
      if (lower.startsWith("um") || lower.startsWith("uh") || lower.startsWith("so yeah")) {
        score -= 1.5;
      }

      return { sentence, score, index };
    });

    // Pick top sentences preserving original narrative flow
    const topSentences = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(4, Math.ceil(rawSentences.length * 0.6)))
      .sort((a, b) => a.index - b.index);

    return topSentences.map((s) => `- ${s.sentence}`).join("\n");
  }
}
