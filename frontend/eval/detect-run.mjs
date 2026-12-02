// Person detections for all labeled photos with a chosen detector. usage: node detect-run.mjs <modelId> <tag> [ids-file]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const req = createRequire(ROOT + "/package.json");
const tf = await import(req.resolve("@huggingface/transformers"));
const [modelId, tag] = [process.argv[2], process.argv[3]];
const ids = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], "utf8")) : [...JSON.parse(readFileSync(ROOT + "/eval/manifest.json", "utf8")), ...JSON.parse(readFileSync(ROOT + "/eval/manifest2.json", "utf8"))].map((m) => m.id);
const det = await tf.pipeline("object-detection", modelId, { dtype: "q8", device: "cpu" });
const out = {}; let ms = 0;
for (const id of ids) {
  const t = performance.now();
  const r = await det(`${ROOT}/eval/images/${id}.jpg`, { threshold: 0.3 });
  ms += performance.now() - t;
  out[id] = r.filter((d) => d.label === "person").map((d) => ({ score: d.score, box: d.box }));
}
writeFileSync(`persons-${tag}.json`, JSON.stringify(out));
console.log(JSON.stringify({ tag, modelId, ms_per_photo: Math.round(ms / ids.length), photos: ids.length }));
