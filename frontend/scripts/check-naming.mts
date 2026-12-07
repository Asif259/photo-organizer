// Checks the frontend against shared/naming-cases.json, the same file the Python tests use.
// Run from frontend/: node scripts/check-naming.mts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { describeError, slugify, extensionOf, validPattern } from "../lib/photos.ts";

type Cases = {
  patterns: { input: string; valid: boolean }[];
  descriptions: { input: string; valid: boolean; slug?: string }[];
  filenames: { year: number; month: number; description: string; seq: number; extension: string; expected: string }[];
};

const here = dirname(fileURLToPath(import.meta.url));
const cases: Cases = JSON.parse(readFileSync(join(here, "../../shared/naming-cases.json"), "utf8"));

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${label} ${detail}`);
  }
}

for (const c of cases.descriptions) {
  const error = describeError(c.input);
  check(`describe ${JSON.stringify(c.input)}`, (error === null) === c.valid, `got: ${error}`);
  if (c.valid && c.slug !== undefined) {
    check(`slug ${JSON.stringify(c.input)}`, slugify(c.input) === c.slug, `got: ${slugify(c.input)}`);
  }
}

for (const c of cases.filenames) {
  const monthKey = `${c.year}-${String(c.month).padStart(2, "0")}`;
  const name = `${monthKey}-${slugify(c.description)}-${String(c.seq).padStart(3, "0")}${extensionOf(`x${c.extension}`)}`;
  check(`filename ${c.expected}`, name === c.expected, `got: ${name}`);
}

for (const c of cases.patterns) {
  check(`pattern ${JSON.stringify(c.input)}`, validPattern(c.input) === c.valid);
}

check("extension of hidden name", extensionOf(".jpg") === "", `got: ${extensionOf(".jpg")}`);

if (failures > 0) {
  console.error(`${failures} naming check(s) failed`);
  process.exit(1);
}
console.log(`Naming rules OK: ${cases.descriptions.length} description, ${cases.filenames.length} filename and ${cases.patterns.length} pattern cases`);
