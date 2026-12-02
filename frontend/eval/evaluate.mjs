// Evaluates the SHIPPED categorize() on the labeled set. usage: node evaluate.mjs <dev,tune,test> [people-first|scene-first]
import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const { categorize } = await import(ROOT + "/lib/ai/categorize.ts");
const splits = (process.argv[2] ?? "test").split(",");
const mode = process.argv[3] ?? "people-first";
const manifest = JSON.parse(readFileSync(ROOT + "/eval/" + (process.env.MANIFEST ?? "manifest.json"), "utf8"));
const raw = Object.fromEntries(JSON.parse(readFileSync(process.env.RAW ?? "raw.json", "utf8")).map((r) => [r.id, r]));
const sizes = JSON.parse(readFileSync("sizes.json", "utf8"));
const rows = manifest.filter((m) => splits.includes(m.split)).map((m) => {
  const r = raw[m.id]; const [w, h] = sizes[m.id];
  const persons = r.persons.map((p) => ({ score: p.score, area: ((p.box.xmax - p.box.xmin) * (p.box.ymax - p.box.ymin)) / (w * h) }));
  const result = categorize({ scenes: r.scenes, people: r.people, persons }, mode);
  return { m, result, detected: r.persons.filter((p) => p.score >= 0.8).length, all: r.persons.length };
});
const n = rows.length, pct = (x, d) => (d ? ((100 * x) / d).toFixed(1) + "%" : "n/a");
const mean = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : "n/a");
let ok = 0, auto = 0, wrongAuto = 0, review = 0; const perCat = {}; const maeAll = [], maeProm = []; const ms = [];
for (const { m, result, all, detected } of rows) {
  const pred = result.primaryFolder; const good = pred === m.expected; if (good) ok++;
  if (result.needsReview) review++; else { auto++; if (!good) wrongAuto++; }
  perCat[m.expected] ??= { n: 0, ok: 0 }; perCat[m.expected].n++; if (good) perCat[m.expected].ok++;
  if (m.visible !== null) maeAll.push(Math.abs(detected - m.visible));
  if (m.prominent !== null) maeProm.push(Math.abs(result.prominentPeople - m.prominent));
  ms.push(Object.values(raw[m.id].ms).reduce((a, b) => a + b, 0));
}
console.log(JSON.stringify({ splits, mode, n,
  primary_accuracy: pct(ok, n), correct: ok,
  per_category: Object.fromEntries(Object.entries(perCat).map(([k, v]) => [k, `${v.ok}/${v.n}`])),
  incorrect_automatic: `${wrongAuto}/${auto}`, needs_review_pct: pct(review, n),
  count_MAE_all_detected_vs_visible: mean(maeAll), count_n: maeAll.length,
  count_MAE_prominent_vs_prominent: mean(maeProm), prominent_n: maeProm.length,
  mean_model_ms_per_photo_node_cpu: Math.round(ms.reduce((a, b) => a + b, 0) / n),
}, null, 1));
if (process.env.DETAIL) for (const { m, result } of rows) console.log(m.id, m.split.padEnd(5), m.expected.padEnd(11), "->", result.primaryFolder.padEnd(16), "prom", result.prominentPeople, "vis", m.visible, "| tags", result.tags.join(","));
