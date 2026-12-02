// Compare person detectors on the POOL (old 47 + dev2). test2 is not read.
import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const { categorize, DEFAULT_THRESHOLDS } = await import(ROOT + "/lib/ai/categorize.ts");
const man = [...JSON.parse(readFileSync("manifest.json", "utf8")), ...JSON.parse(readFileSync("manifest2.json", "utf8"))].filter((m) => m.split !== "test2");
const raw = Object.fromEntries([...JSON.parse(readFileSync("raw.json", "utf8")), ...JSON.parse(readFileSync("raw2.json", "utf8"))].map((r) => [r.id, r]));
const sizes = JSON.parse(readFileSync("sizes.json", "utf8"));
const detr = JSON.parse(readFileSync("persons-detr.json", "utf8"));
const sources = { yolos: (id) => raw[id].persons, detr: (id) => detr[id] };
function run(src, t) {
  let ok = 0, pOk = 0, pN = 0, mae = [], bad = [];
  for (const m of man) {
    const [w, h] = sizes[m.id];
    const persons = sources[src](m.id).map((p) => ({ score: p.score, area: ((p.box.xmax - p.box.xmin) * (p.box.ymax - p.box.ymin)) / (w * h) }));
    const res = categorize({ scenes: raw[m.id].scenes, people: raw[m.id].people, persons }, "people-first", t);
    const good = res.primaryFolder === m.expected; if (good) ok++; else bad.push(`${m.id}:${m.expected}->${res.primaryFolder}`);
    if (["Solo", "Duo", "Group"].includes(m.expected)) { pN++; if (good) pOk++; }
    if (m.prominent !== null) mae.push(Math.abs(res.prominentPeople - m.prominent));
  }
  return { ok, n: man.length, pOk, pN, mae: mae.reduce((a, b) => a + b, 0) / mae.length, bad };
}
console.log("pool n =", man.length);
for (const src of ["yolos", "detr"]) for (const personScore of [0.7, 0.8, 0.9, 0.95]) for (const personMinArea of [0.03, 0.05, 0.08]) {
  const r = run(src, { ...DEFAULT_THRESHOLDS, personScore, personMinArea });
  console.log(src.padEnd(6), `score>=${personScore} area>=${personMinArea}`.padEnd(26), `all ${r.ok}/${r.n}`, ` people-photos ${r.pOk}/${r.pN}`, ` prominentMAE ${r.mae.toFixed(2)}`);
}
