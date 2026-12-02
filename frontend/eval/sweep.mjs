// Grid search over thresholds on the POOL only (old 47 + dev2). test2 is never read here.
import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const { categorize, DEFAULT_THRESHOLDS } = await import(ROOT + "/lib/ai/categorize.ts");
const m1 = JSON.parse(readFileSync("manifest.json", "utf8")), m2 = JSON.parse(readFileSync("manifest2.json", "utf8"));
const raw = Object.fromEntries([...JSON.parse(readFileSync("raw.json", "utf8")), ...JSON.parse(readFileSync("raw2.json", "utf8"))].map((r) => [r.id, r]));
const sizes = JSON.parse(readFileSync("sizes.json", "utf8"));
const which = process.argv[2] === "test2" ? ["test2"] : null;
const rows = [...m1, ...m2].filter((m) => (which ? which.includes(m.split) : m.split !== "test2"));
function run(t, mode = "people-first") {
  let ok = 0, review = 0, wrongAuto = 0, auto = 0, mae = [];
  const bad = [];
  for (const m of rows) {
    const r = raw[m.id], [w, h] = sizes[m.id];
    const persons = r.persons.map((p) => ({ score: p.score, area: ((p.box.xmax - p.box.xmin) * (p.box.ymax - p.box.ymin)) / (w * h) }));
    const res = categorize({ scenes: r.scenes, people: r.people, persons }, mode, t);
    const good = res.primaryFolder === m.expected; if (good) ok++; else bad.push(`${m.id}:${m.expected}->${res.primaryFolder}`);
    if (res.needsReview) review++; else { auto++; if (!good) wrongAuto++; }
    if (m.prominent !== null) mae.push(Math.abs(res.prominentPeople - m.prominent));
  }
  return { acc: ok / rows.length, ok, n: rows.length, review, wrongAuto, auto, mae: mae.reduce((a, b) => a + b, 0) / Math.max(mae.length, 1), bad };
}
if (process.argv[2] === "grid") {
  const out = [];
  for (const peopleFallback of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 2])
    for (const personMinArea of [0.02, 0.05, 0.08, 0.12])
      for (const personScore of [0.7, 0.8, 0.9])
        for (const sceneMin of [0.2, 0.3, 0.4]) {
          const t = { personScore, personMinArea, peopleFallback, sceneMin };
          const r = run(t); out.push({ t, ...r });
        }
  out.sort((a, b) => b.acc - a.acc || a.review - b.review);
  console.log("n rows", rows.length, "| default:", JSON.stringify((({ acc, ok, review, wrongAuto, mae }) => ({ acc: +acc.toFixed(3), ok, review, wrongAuto, mae: +mae.toFixed(2) }))(run(DEFAULT_THRESHOLDS))));
  for (const o of out.slice(0, 12)) console.log(o.ok + "/" + o.n, "review", o.review, "wrongAuto", o.wrongAuto, "mae", o.mae.toFixed(2), JSON.stringify(o.t));
  console.log("settings tied at best:", out.filter((o) => o.ok === out[0].ok).length, "of", out.length);
} else {
  const t = process.argv[3] ? JSON.parse(process.argv[3]) : DEFAULT_THRESHOLDS;
  const r = run(t);
  console.log(JSON.stringify({ rows: rows.length, ok: r.ok, acc: +(r.acc * 100).toFixed(1) + "%", review: r.review, wrongAuto: r.wrongAuto + "/" + r.auto, mae: +r.mae.toFixed(2), t, bad: r.bad }, null, 1));
}
