// Folder decisions from model outputs. Pure functions: no model code, no browser APIs.
// Thresholds were chosen on the dev and tune splits of the labeled evaluation set (see eval/RESULTS.md).
// CLIP scores are NOT calibrated probabilities. They are relative scores from a softmax over the label list.

export type PeopleFolder = "Solo" | "Duo" | "Group";
export type PersonBox = { score: number; area: number }; // area = box area / image area

// Scene prompts for CLIP (one softmax over these). Several prompts can map to one folder.
export const SCENE_PROMPTS = [
  { prompt: "a photo of a beach with sand and sea waves", folder: "Beach" },
  { prompt: "a photo of mountains with snowy peaks", folder: "Mountains" },
  { prompt: "a photo of a natural landscape with forest, lake or sky", folder: "Nature" },
  { prompt: "a photo of an animal", folder: "Animals" },
  { prompt: "a photo of food on a plate", folder: "Food" },
  { prompt: "a photo of a city street or buildings", folder: "Urban" },
  { prompt: "a photo of party decorations, lights or ornaments", folder: "Decorations" },
  { prompt: "a photo of a printed document or text page", folder: "Documents" },
  { prompt: "a photo of a car or vehicle", folder: "Others" },
  { prompt: "a photo of an indoor room", folder: "Others" },
  { prompt: "a painting, drawing or illustration", folder: "Unsupported" },
  { prompt: "a screenshot of a website", folder: "Documents" },
] as const;

// Separate softmax: people prompts plus one "no people" prompt. The fallback fires only when a people prompt wins.
export const PEOPLE_PROMPTS = [
  { prompt: "a photo of one person", folder: "Solo" },
  { prompt: "a photo of two people", folder: "Duo" },
  { prompt: "a photo of a group of people", folder: "Group" },
  { prompt: "a photo of a scene, object or animal with no people", folder: "none" },
] as const;

export const PERSON_SCORE = 0.8; // DETR confidence needed for a person box (chosen on the design pool; see eval/RESULTS.md)
export const PERSON_MIN_AREA = 0.05; // box must cover >= 5% of the image to count as prominent
export const PEOPLE_FALLBACK = 0.7; // CLIP people probability needed when no prominent person box exists
export const SCENE_MIN = 0.3; // best scene score below this goes to Needs Review
export const TAG_SCORE = 0.15; // scene scores at or above this are kept as tags

export type Thresholds = {
  personScore: number;
  personMinArea: number;
  peopleFallback: number;
  sceneMin: number;
};
// The shipped values. Tests and the evaluation can pass others; the app always uses these.
export const DEFAULT_THRESHOLDS: Thresholds = {
  personScore: PERSON_SCORE,
  personMinArea: PERSON_MIN_AREA,
  peopleFallback: PEOPLE_FALLBACK,
  sceneMin: SCENE_MIN,
};

/** 0 people → null; 1 → Solo; 2 → Duo (not assumed to be a couple); 3+ → Group. */
export function peopleFolder(count: number): PeopleFolder | null {
  if (count <= 0) return null;
  if (count === 1) return "Solo";
  if (count === 2) return "Duo";
  return "Group";
}

export type CategorizeInput = {
  scenes: { folder: string; score: number }[]; // one entry per scene prompt
  people: Record<string, number>; // PEOPLE_PROMPTS folder -> score
  persons: PersonBox[]; // every detected person above 0.3
};

export type Categorization = {
  primaryFolder: string; // exactly one destination
  tags: string[]; // multi-label: scenes above TAG_SCORE and the people folder
  needsReview: boolean;
  prominentPeople: number;
};

/** People-first (default): a prominent person decides the folder. Scene-first: scene decides, people nest under it. */
export function categorize(
  input: CategorizeInput,
  mode: "people-first" | "scene-first" = "people-first",
  t: Thresholds = DEFAULT_THRESHOLDS,
): Categorization {
  const prominent = input.persons.filter((p) => p.score >= t.personScore && p.area >= t.personMinArea).length;

  let people = peopleFolder(prominent);
  if (!people) {
    const [top, value] = Object.entries(input.people).sort((a, b) => b[1] - a[1])[0] ?? ["none", 0];
    if (top !== "none" && value >= t.peopleFallback) people = top as PeopleFolder;
  }

  // Best score per scene folder (max over its prompts). "Unsupported" is never a destination.
  const best = new Map<string, number>();
  for (const scene of input.scenes) best.set(scene.folder, Math.max(best.get(scene.folder) ?? 0, scene.score));
  const ranked = [...best.entries()].filter(([folder]) => folder !== "Unsupported").sort((a, b) => b[1] - a[1]);
  const [topScene, topScore] = ranked[0] ?? ["Needs Review", 0];
  const sceneOk = topScore >= t.sceneMin;

  const tags = ranked.filter(([, score]) => score >= TAG_SCORE).map(([folder]) => folder);
  if (people) tags.push(people);

  let primaryFolder: string;
  if (mode === "people-first") {
    primaryFolder = people ?? (sceneOk ? topScene : "Needs Review");
  } else {
    primaryFolder = !sceneOk ? "Needs Review" : people ? `${topScene}/${people}` : topScene;
  }
  return { primaryFolder, tags, needsReview: primaryFolder === "Needs Review", prominentPeople: prominent };
}
