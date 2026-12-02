import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const req = createRequire(ROOT + "/package.json");
const tf = await import(req.resolve("@huggingface/transformers"));
const PEOPLE = [["a photo of one person", "Solo"], ["a photo of two people", "Duo"], ["a photo of a group of people", "Group"], ["a photo of a scene, object or animal with no people", "none"]];
const clip = await tf.pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", { dtype: "q8", device: "cpu" });
const raw = JSON.parse(readFileSync(process.env.RAW ?? "raw.json", "utf8"));
for (const r of raw) {
  const out = await clip(`${ROOT}/eval/images/${r.id}.jpg`, PEOPLE.map((p) => p[0]), { hypothesis_template: "{}" });
  r.people = Object.fromEntries(out.map((o) => [PEOPLE.find((p) => p[0] === o.label)[1], o.score]));
}
writeFileSync(process.env.RAW ?? "raw.json", JSON.stringify(raw));
console.log("people scores added:", raw.length);
