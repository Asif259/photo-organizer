# Smart organization: evaluation results

Labeled set: 47 public-license photographs (`eval/manifest.json`). Images are git-ignored; re-fetch from the `source_page` links in the manifest.

## Ground truth and splits

- Labels were assigned by one person looking at each photo. Model output was not used as ground truth. No second annotator. Ambiguous photos are flagged `ambiguous: true` in the manifest.
- Excluded from the set: paintings, engravings, illustrations (not photographs).
- Split by position in the list: **dev 24**, **tune 12**, **test 11**. Settings were chosen on dev + tune together. Test was run once, after the settings were frozen.
- Per-category counts are very small (Duo 2, Documents 1, Solo 4). Per-category accuracy is not reliable at this size.

## Held-out test result (frozen settings, run once)

| Measure | Result |
|---|---|
| Primary-folder accuracy | **72.7%** (8/11) |
| Incorrect automatic classifications | 3 of 11 automatic |
| Photos needing manual review (Needs Review) | 0% |
| Person-count MAE, all detected people vs visible people | **0.60** (n=10) |
| Person-count MAE, prominent people vs labeled prominent | **0.20** (n=10) |
| Mean model time per photo (Node, CPU) | ~2.7 s (all three models) |

Per category (test): Group 2/3, Beach 1/1, Nature 0/1, Food 1/2, Animals 1/1, Urban 1/1, Documents 1/1, Others 1/1.

Confusions (test): Nature → Beach (rocks in water), Food → Others (open fridge), Group → Solo (a crowd of children the detector counted as one prominent person).

## Baseline comparison (same test set)

| Rules | Test accuracy | Count MAE (all) | Count MAE (prominent) |
|---|---|---|---|
| Without CLIP people fallback | 72.7% | 0.90 | 0.40 |
| Frozen (with fallback) | 72.7% | 0.60 | 0.20 |

The fallback did not change test accuracy. It reduced person-count error. This is a small sample.

## Development results (not held out)

Dev was used to design the rules, so this row is optimistic.

| Rules | Dev accuracy |
|---|---|
| Without fallback (default thresholds) | 66.7% |
| Frozen | 79.2% (19/24) |

Tune (12 photos) was 100% for almost every setting, so it could not separate settings. Most of its photos are clear scenery.

## Browser end-to-end check (production build, 5 photos)

People-first results for 5 photos through the real Web Worker: 2 of 5 correct. Correct: a duo (007), a beach (018). Wrong: the close-up of a face (005, detector finds no person and the CLIP people probability for "one person" is 0.687, just below the 0.7 threshold), a fridge (028), a children's crowd (045). The browser and Node results match.

Browser time per photo was not measured cleanly (model loads overlap the first photo). Node CPU time is the only timing figure.

## What the results show

- **Scenery is the strongest area.** Beach, mountains, food, animals and urban photos mostly land in the right folder.
- **Face close-ups and crowds are the weakest.** The person detector misses tight face crops, and it can miscount crowds.
- **The 0.7 people threshold is fragile.** A 0.02 change flips 005. The rule is brittle near the boundary.
- **Caption accuracy was not measured.** Captions are used only as text for the description. Several captions were wrong on real photos (for example, "a cartoon image of a car" for a street scene).
- **Scene-first mode was implemented but not evaluated.**

## Not done

- Accuracy measured on 117 photos in total (54 clean held-out), one annotator. Intervals are wide.
- No measurement of WebGPU, unsupported devices, or out-of-memory handling.
- No evaluation of Florence caption accuracy beyond the examples above.


## Second labeled set (31 photos) and held-out check

Collected after the first round, to test the weak spots (face close-ups, crowds, people in scenery, animal faces). Same method: labeled by eye before any model ran, Wikimedia Commons, free licenses (`eval/manifest2.json`). Excluded: paintings and a photo of a framed picture. Split: **dev2 16** and **test2 15**.

Frozen shipped rules (no change from the first round), never tuned on these photos:

| Set | n | Primary accuracy | Incorrect automatic | Needs Review | Prominent-count MAE |
|---|---|---|---|---|---|
| test2 (held out) | 15 | **66.7%** (10/15) | 4/14 | 6.7% | 0.15 |
| dev2 | 16 | 87.5% (14/16) | 2/16 | 0.0% | 0.00 |
| all new photos | 31 | 77.4% (24/31) | 6/30 | 3.2% | 0.08 |

**Pooled held-out accuracy: 18/26 = 69.2%** (old test 8/11 + test2 10/15). 95% Wilson interval: **50–83%**. With 26 photos the data cannot separate a ~55% classifier from an ~80% one.

What worked on the new weak-spot photos: both human face close-ups became Solo (one via the detector, one via the CLIP people fallback), and the animal face close-ups (gull, two sheep) stayed Animals, so the fallback did not fire on them.

What failed: costumed dancers → Animals (n13), church with a far crowd → Group (n12), pub with a crowd → Duo (n14), palm-framed beach with two far people → Animals (n18), a person at a waterfall → Others (n30), a historical flower-decoration photo → Others (n33), one face close-up → Needs Review (n20). Most are scene-classification mistakes, not person-count mistakes.

## Threshold search and why nothing changed

Search space: 252 combinations (person score, minimum box area, people fallback, scene minimum) on a pool of 63 photos (the first 47 plus dev2). test2 was not read.

- Shipped defaults: 53/63 (84.1%) on the pool.
- Best setting: 55/63. Two photos better, and every top setting sets the scene minimum to 0.2, which routes nothing to Needs Review.
- Minimum box area 0.08 alone: 54/63 and prominent-count MAE 0.09 vs 0.20. One photo better, within noise.
- Decision: no change. Choosing the best of 252 settings on 63 photos mostly fits noise. The remaining errors are scene misclassifications that no person threshold changes.

Next real improvement options (not done): a larger label set; a better scene model or prompt set; a different detector. Each needs a new held-out set.


## Third round: scene model check, detector swap, and a larger held-out set

### Scene model comparison (design pool, 78 photos)

Top-1 scene accuracy on the 53 scene-type photos, same prompts (scale-free, so thresholds do not matter):

| Model | Top-1 | Node CPU per photo | q8 download |
|---|---|---|---|
| CLIP B/32 (shipped) | 48/53 = 90.6% | 82 ms | ~154 MB |
| CLIP B/16 | 49/53 = 92.5% | 128 ms | ~152 MB |
| SigLIP base | 49/53 = 92.5% | 388 ms | ~211 MB |

One photo apart, with the same photos failing in all three. Not enough to justify a change. (The Hugging Face page for CLIP B/16 has no license tag; SigLIP upstream is Apache-2.0. Neither was adopted.)

Where the errors were (shipped rules, all 78 photos): people photos 18/25 (72%), scene photos 45/53 (85%). The weaker side was person detection and counting.

### Detector comparison (design pool = first 47 + dev2, 63 photos; test2 not read)

Same thresholds grid (person score 0.7–0.95, minimum area 0.03–0.08), fallback 0.7, scene minimum 0.3:

| Detector | Overall (63) | People photos (21) | Prominent-count MAE |
|---|---|---|---|
| YOLOS-tiny | 50–54 | 12–16 | 0.09–0.44 |
| DETR-ResNet-50 | 55–57 | 18–19 | 0.07–0.17 |

DETR was better at every setting in the grid, not only at one. Decision made before looking at new data: **swap the detector to DETR-ResNet-50 (q8, ~43 MB, Apache-2.0 upstream; the Xenova port has no license tag) and keep every threshold unchanged** (person score 0.8, minimum area 0.05, fallback 0.7, scene minimum 0.3).

### New held-out set test3 (39 photos) and test2 (15), frozen thresholds

test3: new Wikimedia Commons photos, never used for any choice. Labeled by eye before any model ran. Mix is uneven (Duo 10, Group 5, Others 5, Urban 5, Food 4, Nature 4, Mountains 3, Solo 1, Beach 1, Animals 1, Documents 0). Many are historical or black-and-white. Eight thumbnails failed to download and were dropped; negatives, paintings and near-duplicates were excluded.

| Held-out set | Detector | Accuracy | People photos | Scene photos | Incorrect automatic | Prominent MAE |
|---|---|---|---|---|---|---|
| test2 (15) | YOLOS | 10/15 = 66.7% | 3/4 | 7/11 | 4/14 | 0.15 |
| test2 (15) | **DETR** | 10/15 = 66.7% | 3/4 | 7/11 | 5/15 | 0.15 |
| test3 (39) | YOLOS | 22/39 = 56.4% | 8/16 | 14/23 | 16/38 | 0.10 |
| test3 (39) | **DETR** | 27/39 = 69.2% | 14/16 | 13/23 | 11/38 | 0.07 |
| **test2 + test3 (54)** | YOLOS | 32/54 = 59.3% (95% 46–71%) | 11/20 | 21/34 | 20/52 | 0.12 |
| **test2 + test3 (54)** | **DETR** | **37/54 = 68.5%** (95% 55–79%) | 17/20 | 20/34 | 16/53 | 0.10 |

Why DETR helped: on test3, YOLOS turned 7 of 10 Duo photos into Group (extra boxes); DETR got all 10 Duos right (Duo 3/10 → 10/10). The people-photo gain is the whole improvement; scene photos did not change.

Detector speed (Node CPU, indicative only, measured in different runs): DETR 528 ms per photo, YOLOS-tiny 933 ms.

### The scene side is weaker than the design pool suggested

On held-out photos, scene photos scored 20/34 (59%), against 85–90% on the design pool. The failures cluster:
- Sand dunes (Nature) → Beach or Others: 3 of 4 Nature photos; the Nature prompt ("a natural landscape with forest, lake or sky") does not describe dunes or sunsets.
- An old hand-colored palm-beach photo → Documents; a horse motion-study plate → Documents.
- A Christmas dinner table → Decorations (ambiguous label).

The scene prompts were written while looking at the earlier photos, so they fit those photos better than new ones. This is the overfitting this evaluation was meant to expose. The errors were seen, so test3 is now spent for any prompt change. Fixing prompts needs a new held-out set.

### Browser check (production build, DETR, 4 held-out photos)

Two Duos, one Group, one food photo: all four folders correct. The family photo (labeled 4 people) was counted as 5. No alerts; model label shows "person model (DETR)".

### Still not done

- Prompt/label-set improvement, and its own fresh held-out set.
- Scene-first mode is still unevaluated.
- One annotator; the uneven test3 mix (Solo 1, Documents 0) means per-category rates are not meaningful.
- Browser end-to-end timing per photo.

## Reproduce

Run from the scratchpad-equivalent working folder with `frontend/` installed. Writes `raw.json` (model outputs) and `sizes.json` (image pixel sizes, from the eval images).

```
RAW_OUT=raw.json node eval/eval-run.mjs     # Florence caption, CLIP scenes, YOLOS persons (slow: ~2-3 min)
node eval/people-clip.mjs                   # CLIP people prompts, added to raw.json
node eval/evaluate.mjs dev,tune             # shipped categorize() metrics
node eval/evaluate.mjs test                 # held-out test, run once
```

`sizes.json` needs a short Python step (PIL, image width and height per file id). `evaluate.mjs` reads `raw.json` and `sizes.json` from the current folder.
