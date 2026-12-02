// Scene-only comparison: run one zero-shot model over all labeled photos with the shipped scene prompts.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const req = createRequire(ROOT + "/package.json");
const tf = await import(req.resolve("@huggingface/transformers"));
const { SCENE_PROMPTS } = await import(ROOT + "/lib/ai/categorize.ts");
const [modelId, tag] = [process.argv[2], process.argv[3]];
const ids = [...JSON.parse(readFileSync(ROOT + "/eval/manifest.json", "utf8")), ...JSON.parse(readFileSync(ROOT + "/eval/manifest2.json", "utf8"))].map((m) => m.id);
const t0 = performance.now();
const clip = await tf.pipeline("zero-shot-image-classification", modelId, { dtype: "q8", device: "cpu" });
const loadS = ((performance.now() - t0) / 1000).toFixed(1);
const out = {}; let ms = 0;
for (const id of ids) {
  const t = performance.now();
  const r = await clip(`${ROOT}/eval/images/${id}.jpg`, SCENE_PROMPTS.map((p) => p.prompt), { hypothesis_template: "{}" });
  ms += performance.now() - t;
  out[id] = r.map((x) => ({ folder: SCENE_PROMPTS.find((p) => p.prompt === x.label).folder, score: x.score }));
}
writeFileSync(`scenes-${tag}.json`, JSON.stringify(out));
console.log(JSON.stringify({ tag, modelId, load_s: loadS, ms_per_photo: Math.round(ms / ids.length), photos: ids.length }));
