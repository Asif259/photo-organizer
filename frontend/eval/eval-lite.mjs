// Folder-decision inputs only (no captions): CLIP scenes + CLIP people + YOLOS persons + DETR persons.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const req = createRequire(ROOT + "/package.json");
const tf = await import(req.resolve("@huggingface/transformers"));
const { SCENE_PROMPTS, PEOPLE_PROMPTS } = await import(ROOT + "/lib/ai/categorize.ts");
const manifest = JSON.parse(readFileSync(ROOT + "/eval/" + (process.env.MANIFEST ?? "manifest3.json"), "utf8"));
const clip = await tf.pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", { dtype: "q8", device: "cpu" });
const yolos = await tf.pipeline("object-detection", "Xenova/yolos-tiny", { dtype: "q8", device: "cpu" });
const detr = await tf.pipeline("object-detection", "Xenova/detr-resnet-50", { dtype: "q8", device: "cpu" });
const persons = (r) => r.filter((d) => d.label === "person").map((d) => ({ score: d.score, box: d.box }));
const out = [];
for (const m of manifest) {
  const path = `${ROOT}/eval/images/${m.id}.jpg`;
  const s = await clip(path, SCENE_PROMPTS.map((p) => p.prompt), { hypothesis_template: "{}" });
  const p = await clip(path, PEOPLE_PROMPTS.map((q) => q.prompt), { hypothesis_template: "{}" });
  out.push({
    id: m.id,
    scenes: s.map((x) => ({ folder: SCENE_PROMPTS.find((q) => q.prompt === x.label).folder, score: x.score })),
    people: Object.fromEntries(p.map((x) => [PEOPLE_PROMPTS.find((q) => q.prompt === x.label).folder, x.score])),
    persons: persons(await yolos(path, { threshold: 0.3 })),
    personsDetr: persons(await detr(path, { threshold: 0.3 })),
  });
}
writeFileSync(process.env.RAW_OUT ?? "raw3.json", JSON.stringify(out));
console.log("done", out.length);
