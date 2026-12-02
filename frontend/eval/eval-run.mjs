// Runs every manifest photo through the three models once and saves raw outputs.
// Rules and thresholds are applied later, offline, from raw.json.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const req = createRequire(ROOT + "/package.json");
const tf = await import(req.resolve("@huggingface/transformers"));
const { loadCaptioner, captionImage } = await import(ROOT + "/lib/ai/caption-model.ts");
// Superset of candidate prompts. Each maps to a folder. Variants pick subsets later.
export const PROMPTS = [
  ["a photo of a beach with sand and sea waves", "Beach"],
  ["a photo of mountains with snowy peaks", "Mountains"],
  ["a photo of a natural landscape with forest, lake or sky", "Nature"],
  ["a photo of an animal", "Animals"],
  ["a photo of food on a plate", "Food"],
  ["a photo of a city street or buildings", "Urban"],
  ["a photo of party decorations, lights or ornaments", "Decorations"],
  ["a photo of a printed document or text page", "Documents"],
  ["a photo of a car or vehicle", "Others"],
  ["a photo of an indoor room", "Others"],
  ["a painting, drawing or illustration", "Unsupported"],
  ["a screenshot of a website", "Documents"],
];
const manifest = JSON.parse(readFileSync(ROOT + "/eval/" + (process.env.MANIFEST ?? "manifest.json"), "utf8"));
const clip = await tf.pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", { dtype: "q8", device: "cpu" });
const detect = await tf.pipeline("object-detection", "Xenova/yolos-tiny", { dtype: "q8", device: "cpu" });
const captioner = await loadCaptioner();
const out = [];
for (const item of manifest) {
  const path = `${ROOT}/eval/images/${item.id}.jpg`;
  const t0 = performance.now();
  const image = await tf.RawImage.read(path);
  const caption = await captionImage(captioner, image);
  const t1 = performance.now();
  const clipOut = await clip(path, PROMPTS.map((p) => p[0]), { hypothesis_template: "{}" });
  const t2 = performance.now();
  const dets = await detect(path, { threshold: 0.3 });
  const t3 = performance.now();
  out.push({
    id: item.id,
    caption,
    scenes: clipOut.map((r) => ({ prompt: r.label, folder: PROMPTS.find((p) => p[0] === r.label)[1], score: r.score })),
    persons: dets.filter((d) => d.label === "person").map((d) => ({ score: d.score, box: d.box })),
    ms: { caption: Math.round(t1 - t0), clip: Math.round(t2 - t1), detect: Math.round(t3 - t2) },
  });
  console.log("done", item.id, JSON.stringify(out.at(-1).ms), caption);
  writeFileSync(process.env.RAW_OUT ?? "raw.json", JSON.stringify(out));
}
console.log("ALL DONE");
