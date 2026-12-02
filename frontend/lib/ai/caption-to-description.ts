// Turns a model caption into a short description that passes the same rules as manual input.
// Example: "A blue square with no lights in it." -> "blue square no lights"

import { DESCRIPTION_MAX_LENGTH } from "../photos.ts"; // relative: plain Node tests do not read the @/ alias

const FILLER = new Set([
  "a", "an", "the", "of", "in", "on", "at", "with", "and", "is", "are", "it", "there", "some", "to",
]);
const MAX_WORDS = 4;
// Degenerate outputs the model gives for flat or synthetic images (seen in testing: "unanswerable").
// A caption that is only one of these is discarded, so the photo falls back to manual entry.
const DEGENERATE = new Set(["unanswerable", "unknown", "undefined", "none", "nothing"]);

export function captionToDescription(caption: string): string {
  const words = caption
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ") // punctuation and symbols become spaces
    .split(/\s+/)
    .filter((word) => word.length > 0 && !FILLER.has(word))
    .filter((word, index, all) => all.indexOf(word) === index); // "large body of water large" -> "large body water"

  if (words.length === 1 && DEGENERATE.has(words[0])) return "";
  words.splice(MAX_WORDS);

  // Keep whole words only, within the description length limit.
  let text = "";
  for (const word of words) {
    const next = text ? `${text} ${word}` : word;
    if (next.length > DESCRIPTION_MAX_LENGTH) break;
    text = next;
  }
  return text;
}
