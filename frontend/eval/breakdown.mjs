import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const { categorize } = await import(ROOT + "/lib/ai/categorize.ts");
const man = [...JSON.parse(readFileSync("manifest.json", "utf8")), ...JSON.parse(readFileSync("manifest2.json", "utf8"))];
const raw = Object.fromEntries([...JSON.parse(readFileSync("raw.json", "utf8")), ...JSON.parse(readFileSync("raw2.json", "utf8"))].map((r) => [r.id, r]));
const sizes = JSON.parse(readFileSync("sizes.json", "utf8"));
const g = { people: { n: 0, ok: 0, bad: [] }, scene: { n: 0, ok: 0, bad: [] } };
for (const m of man) {
  const r = raw[m.id], [w, h] = sizes[m.id];
  const persons = r.persons.map((p) => ({ score: p.score, area: ((p.box.xmax - p.box.xmin) * (p.box.ymax - p.box.ymin)) / (w * h) }));
  const res = categorize({ scenes: r.scenes, people: r.people, persons });
  const kind = ["Solo", "Duo", "Group"].includes(m.expected) ? "people" : "scene";
  g[kind].n++; if (res.primaryFolder === m.expected) g[kind].ok++; else g[kind].bad.push(`${m.id}:${m.expected}->${res.primaryFolder}`);
}
for (const [k, v] of Object.entries(g)) console.log(k.padEnd(7), `${v.ok}/${v.n}`, (100 * v.ok / v.n).toFixed(1) + "%", "|", v.bad.join(" "));
