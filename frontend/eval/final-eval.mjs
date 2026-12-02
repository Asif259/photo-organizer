// Frozen thresholds, shipped categorize(), two detectors, on the clean held-out sets (test2 + test3).
import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const { categorize } = await import(ROOT + "/lib/ai/categorize.ts");
const sizes = JSON.parse(readFileSync("sizes.json", "utf8"));
const detrOld = JSON.parse(readFileSync("persons-detr.json", "utf8"));
const raw2 = Object.fromEntries(JSON.parse(readFileSync("raw2.json", "utf8")).map((r) => [r.id, r]));
const raw3 = Object.fromEntries(JSON.parse(readFileSync("raw3.json", "utf8")).map((r) => [r.id, r]));
const m2 = JSON.parse(readFileSync("manifest2.json", "utf8")).filter((m) => m.split === "test2");
const m3 = JSON.parse(readFileSync("manifest3.json", "utf8"));
const rows = [
  ...m2.map((m) => ({ m, set: "test2", scenes: raw2[m.id].scenes, people: raw2[m.id].people, yolos: raw2[m.id].persons, detr: detrOld[m.id] })),
  ...m3.map((m) => ({ m, set: "test3", scenes: raw3[m.id].scenes, people: raw3[m.id].people, yolos: raw3[m.id].persons, detr: raw3[m.id].personsDetr })),
];
function score(sel, det) {
  const R = rows.filter(sel); let ok = 0, review = 0, auto = 0, wrongAuto = 0, pOk = 0, pN = 0, sOk = 0, sN = 0; const mae = [], per = {}, bad = [];
  for (const r of R) {
    const [w, h] = sizes[r.m.id];
    const persons = r[det].map((p) => ({ score: p.score, area: ((p.box.xmax - p.box.xmin) * (p.box.ymax - p.box.ymin)) / (w * h) }));
    const res = categorize({ scenes: r.scenes, people: r.people, persons });
    const good = res.primaryFolder === r.m.expected; if (good) ok++; else bad.push(`${r.m.id}:${r.m.expected}->${res.primaryFolder}`);
    if (res.needsReview) review++; else { auto++; if (!good) wrongAuto++; }
    const isP = ["Solo", "Duo", "Group"].includes(r.m.expected); if (isP) { pN++; if (good) pOk++; } else { sN++; if (good) sOk++; }
    if (r.m.prominent !== null) mae.push(Math.abs(res.prominentPeople - r.m.prominent));
    per[r.m.expected] ??= [0, 0]; per[r.m.expected][1]++; if (good) per[r.m.expected][0]++;
  }
  return { n: R.length, ok, acc: (100 * ok / R.length).toFixed(1) + "%", people: `${pOk}/${pN}`, scene: `${sOk}/${sN}`, wrongAuto: `${wrongAuto}/${auto}`, review: `${review}/${R.length}`, mae: (mae.reduce((a, b) => a + b, 0) / mae.length).toFixed(2), maeN: mae.length, per: Object.entries(per).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(", "), bad };
}
const wilson = (k, n, z = 1.96) => { const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), mm = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return `${((c - mm) / d * 100).toFixed(0)}-${((c + mm) / d * 100).toFixed(0)}%`; };
for (const [label, sel] of [["test2", (r) => r.set === "test2"], ["test3", (r) => r.set === "test3"], ["test2+test3", () => true]])
  for (const det of ["yolos", "detr"]) {
    const s = score(sel, det);
    console.log(`${label.padEnd(11)} ${det.padEnd(5)} ${s.ok}/${s.n} ${s.acc} (95% ${wilson(s.ok, s.n)}) | people ${s.people} scene ${s.scene} | wrongAuto ${s.wrongAuto} review ${s.review} | prominentMAE ${s.mae} (n=${s.maeN})`);
    if (label !== "test2+test3" || det === "detr") console.log("     per:", s.per, "\n     wrong:", s.bad.join(" "));
  }
