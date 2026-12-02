// Runs the three models on one image and returns the categorization.
// Runs inside the Web Worker in the app. Photos are read locally and never uploaded.
import { pipeline, type RawImage } from "@huggingface/transformers";

import type { Analysis } from "../photos.ts";
import { captionImage, loadCaptioner, type Captioner } from "./caption-model";
import { categorize, PEOPLE_PROMPTS, SCENE_PROMPTS, type CategorizeInput } from "./categorize";

import { getClip, clipVectors } from "./clip";
type Detection = { label: string; score: number; box: { xmin: number; ymin: number; xmax: number; ymax: number } };
type Clip = Awaited<ReturnType<typeof getClip>>;
type Detector = (image: RawImage, options: { threshold: number }) => Promise<Detection[]>;

export type Models = { captioner: Captioner; clip: Clip; detector: Detector };
export type ModelName = "florence" | "clip" | "detr";

/** Loads each model once, in order. Only called when the user starts AI analysis. */
export async function loadModels(onProgress: (model: ModelName, percent: number) => void): Promise<Models> {
  const captioner = await loadCaptioner((percent) => onProgress("florence", percent));
  const progressFor = (model: ModelName) => (info: { status: string; progress?: number }) => {
    if (info.status === "progress" && info.progress !== undefined) onProgress(model, Math.round(info.progress));
  };
  const clip = await getClip(percent => onProgress("clip", percent));
  const detector = (await pipeline("object-detection", "Xenova/detr-resnet-50", {
    dtype: "q8",
    progress_callback: progressFor("detr"),
  })) as unknown as Detector;
  return { captioner, clip, detector };
}

/** One photo in, one structured analysis out. The categorization rules live in categorize.ts. */
export async function analyzeImage(models: Models, image: RawImage): Promise<Analysis> {
  const caption = await captionImage(models.captioner, image);

  const vectors = await clipVectors(models.clip, image, SCENE_PROMPTS.map(p => p.prompt));
  const scenes = SCENE_PROMPTS.map((p, i) => ({ folder: p.folder, score: vectors.scores[i] }));

  const peopleScores = await models.clip(image, PEOPLE_PROMPTS.map((p) => p.prompt), { hypothesis_template: "{}" });
  const people = Object.fromEntries(
    peopleScores.map((s) => [PEOPLE_PROMPTS.find((p) => p.prompt === s.label)!.folder, s.score]),
  );

  const detections = await models.detector(image, { threshold: 0.3 });
  const imageArea = image.width * image.height;
  const persons = detections
    .filter((d) => d.label === "person")
    .map((d) => ({ score: d.score, area: ((d.box.xmax - d.box.xmin) * (d.box.ymax - d.box.ymin)) / imageArea }));

  const input: CategorizeInput = { scenes, people, persons };
  const peopleFirst = categorize(input, "people-first");
  const sceneFirst = categorize(input, "scene-first");

  return {
    caption,
    embedding: vectors.image,
    primaryByMode: { "people-first": peopleFirst.primaryFolder, "scene-first": sceneFirst.primaryFolder },
    tags: peopleFirst.tags,
    needsReview: peopleFirst.needsReview,
    prominentPeople: peopleFirst.prominentPeople,
  };
}
