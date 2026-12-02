// Top-1 scene accuracy on scene-type photos (everything not expected Solo/Duo/Group). Scale-free.
import { readFileSync } from "node:fs";
const ROOT = "/Users/ashrafulasif/My projects/photo-organizer/frontend";
const man = [...JSON.parse(readFileSync(ROOT + "/eval/manifest.json", "utf8")), ...JSON.parse(readFileSync(ROOT + "/eval/manifest2.json", "utf8"))]
  .filter((m) => !["Solo", "Duo", "Group"].includes(m.expected));
for (const tag of process.argv.slice(2)) {
  const sc = JSON.parse(readFileSync(`scenes-${tag}.json`, "utf8"));
  let ok = 0; const bad = []; const per = {};
  for (const m of man) {
    const best = new Map();
    for (const s of sc[m.id]) if (s.folder !== "Unsupported") best.set(s.folder, Math.max(best.get(s.folder) ?? 0, s.score));
    const [top] = [...best.entries()].sort((a, b) => b[1] - a[1])[0];
    const good = top === m.expected; if (good) ok++; else bad.push(`${m.id}:${m.expected}->${top}`);
    per[m.expected] ??= [0, 0]; per[m.expected][1]++; if (good) per[m.expected][0]++;
  }
  console.log(tag.padEnd(7), `${ok}/${man.length}`, (100 * ok / man.length).toFixed(1) + "%", "| wrong:", bad.join(" "));
  console.log("       per:", Object.entries(per).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(", "));
}
