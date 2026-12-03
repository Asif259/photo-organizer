# Portfolio Content Sheet: Photo Organizer

Prepared from the repository and checked-in project documentation. The project record still needs its Sanity legacy ID checked against the live dataset before saving.

## Quick summary

- **Project name:** Photo Organizer
- **Category:** Full Stack Development
- **Rationale:** The core Next.js browser app works independently, and the repository also includes a separate FastAPI API and Python CLI.
- **Legacy ID:** 9 (candidate; verify no collision in Sanity)
- **Slug:** `photo-organizer`
- **Display order:** 9
- **Published:** true, after verifying the record and images
- **Date:** 2026
- **Role:** Full-Stack Developer
- **Client:** Leave blank (not specified)
- **Live URL:** Leave blank (no standalone app URL is documented)
- **GitHub:** <https://github.com/Asif259/photo-organizer>

## Sanity field values

### `name`

```text
Photo Organizer
```

### `legacyId`

```text
9
```

Check uniqueness in the dataset before saving.

### `slug`

```text
photo-organizer
```

### `category`

```text
Full Stack Development
```

### `displayOrder`

```text
9
```

### `isPublished`

```text
true
```

### `date`

```text
2026
```

### `role`

```text
Full-Stack Developer
```

### `description`

```text
A privacy-focused organizer for JPEG and PNG collections. It previews date-based or AI-assisted folders and filenames, then packages the original photo bytes into a downloadable ZIP.
```

### `longDescription`

```text
Photo Organizer helps photographers and casual users turn loose JPEG and PNG libraries into reviewable collections. The browser reads EXIF capture dates, falls back to file modification time, prepares editable descriptions and destination previews, then builds a ZIP with the original file bytes preserved.

An optional browser-side AI workflow uses Florence-2 for captions, CLIP for scene labels and semantic search, and DETR for prominent-person detection. Similar-shot comparison, event and location grouping, quality indicators, and custom categories are review tools; suggestions remain editable before export. The Next.js and React frontend performs the essential workflow without an account or backend. Photos and inference stay on the device; model and runtime assets are downloaded when AI is used.

For local folder organization, a Python 3.13 CLI with Pillow previews a copy plan by default and supports explicit, checksummed copies with a recovery journal. An optional FastAPI service exposes health and sample-folder planning endpoints, but it is not required by the browser. There is no database. The design favors manual control, reviewable output, and preserving originals.
```

### `technologies`

```text
Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3, shadcn/ui, Transformers.js 4.3.2, Florence-2, CLIP, DETR, exifr 7.1.3, JSZip 3.10.2, Python 3.13, FastAPI 0.165.0, Pillow 13.0.0, Uvicorn 0.55.0
```

### `features` (structured sections)

**Browser organization**

- **Date-based sorting:** Reads EXIF capture dates, falls back to modification dates, and previews generated year/month paths and filenames.
- **Editable plan:** Users can change descriptions and folder assignments and review the full plan before export.
- **Private ZIP and report export:** Builds a ZIP from the original file bytes and a JSON report from the same plan in the browser.
- **Manual fallback:** Manual categories and descriptions work when AI is unavailable or not selected.

**Optional AI review**

- **Smart folders:** Florence-2 suggests captions, CLIP scores scenes, and DETR detects prominent people for editable organization suggestions.
- **Advanced review:** Groups similar shots, suggests events and preferred shots, ranks semantic search results, measures exposure and blur, and supports custom categories and GPS grouping.
- **User control:** Event groups and category assignments can be reviewed and edited; missing GPS is left unknown and other photographs are never automatically deleted.

**Local tools**

- **Safe local copies:** The Python CLI previews by default, copies only after explicit `--apply`, verifies SHA-256, and journals completed work.
- **Optional sample API:** FastAPI reads a server-configured sample directory; clients cannot supply filesystem paths.

### `challenges`

1. **Keep the browser workflow independent:** AI and the FastAPI service must not block the essential import, preview, and export path. The core photo workflow stays in the browser and manual controls remain available.
2. **Run large AI models without a server:** Model downloads and inference can be costly for memory and startup time. Models load lazily in a Web Worker with progress and browser caching.
3. **Keep filenames consistent across languages:** The browser and Python CLI must produce compatible names. Both use shared naming cases and validation rules.
4. **Preserve source photographs safely:** Users need to inspect outcomes before applying them. The browser ZIP contains original bytes; the CLI makes verified copies and never overwrites or removes source files.

### `solution`

```text
The Next.js application owns selection, metadata reading, previews, optional AI review, and ZIP/report export, so its essential workflow does not depend on a remote API. EXIF dates and generated names feed one editable plan used by both exports. Florence-2, CLIP, and DETR load only when requested and run in a browser Web Worker; manual organization remains available without them. Shared naming fixtures keep TypeScript and Python behavior aligned. For filesystem work, a separate FastAPI service reads only its configured sample directory, while the Python CLI defaults to a dry run and requires an explicit apply flag to create checksum-verified copies. This keeps original files intact and makes each proposed change visible before output is produced.
```

## Image uploads

Upload these repository screenshots into Sanity Studio as image assets and set the `alt` text shown below.

- **Cover:** `docs/screenshots/01-organizer-desktop.png` — “Photo Organizer desktop workspace showing the sample collection, editable descriptions, organization settings, and export preview.”
- **Gallery 1:** `docs/screenshots/03-advanced-review.png` — “Advanced photo review with semantic search, custom categories, and similar-shot, event, and location controls.”
- **Gallery 2:** `docs/screenshots/02-organizer-mobile.png` — “Photo Organizer mobile workspace showing the responsive sample collection.”

## Companion JSON

```json
{
  "name": "Photo Organizer",
  "legacyId": 9,
  "slug": { "_type": "slug", "current": "photo-organizer" },
  "category": "Full Stack Development",
  "displayOrder": 9,
  "isPublished": true,
  "date": "2026",
  "role": "Full-Stack Developer",
  "githubUrl": ["https://github.com/Asif259/photo-organizer"],
  "description": "A privacy-focused organizer for JPEG and PNG collections. It previews date-based or AI-assisted folders and filenames, then packages the original photo bytes into a downloadable ZIP.",
  "longDescription": "Photo Organizer helps photographers and casual users turn loose JPEG and PNG libraries into reviewable collections. The browser reads EXIF capture dates, falls back to file modification time, prepares editable descriptions and destination previews, then builds a ZIP with the original file bytes preserved.\n\nAn optional browser-side AI workflow uses Florence-2 for captions, CLIP for scene labels and semantic search, and DETR for prominent-person detection. Similar-shot comparison, event and location grouping, quality indicators, and custom categories are review tools; suggestions remain editable before export. The Next.js and React frontend performs the essential workflow without an account or backend. Photos and inference stay on the device; model and runtime assets are downloaded when AI is used.\n\nFor local folder organization, a Python 3.13 CLI with Pillow previews a copy plan by default and supports explicit, checksummed copies with a recovery journal. An optional FastAPI service exposes health and sample-folder planning endpoints, but it is not required by the browser. There is no database. The design favors manual control, reviewable output, and preserving originals.",
  "technologies": ["Next.js 16.4.6", "React 19.3.0", "TypeScript 5", "Tailwind CSS 4.3.3", "shadcn/ui", "Transformers.js 4.3.2", "Florence-2", "CLIP", "DETR", "exifr 7.1.3", "JSZip 3.10.2", "Python 3.13", "FastAPI 0.165.0", "Pillow 13.0.0", "Uvicorn 0.55.0"],
  "features": [
    {
      "title": "Browser organization",
      "items": [
        { "name": "Date-based sorting", "description": "Reads EXIF capture dates, falls back to modification dates, and previews generated year/month paths and filenames." },
        { "name": "Editable plan", "description": "Users can change descriptions and folder assignments and review the full plan before export." },
        { "name": "Private ZIP and report export", "description": "Builds a ZIP from original file bytes and a JSON report from the same plan in the browser." },
        { "name": "Manual fallback", "description": "Manual categories and descriptions work when AI is unavailable or not selected." }
      ]
    },
    {
      "title": "Optional AI review",
      "items": [
        { "name": "Smart folders", "description": "Florence-2 suggests captions, CLIP scores scenes, and DETR detects prominent people for editable organization suggestions." },
        { "name": "Advanced review", "description": "Groups similar shots, suggests events and preferred shots, ranks semantic search results, measures exposure and blur, and supports custom categories and GPS grouping." },
        { "name": "User control", "description": "Event groups and category assignments can be reviewed and edited; missing GPS stays unknown and other photographs are never automatically deleted." }
      ]
    },
    {
      "title": "Local tools",
      "items": [
        { "name": "Safe local copies", "description": "The Python CLI previews by default, copies only after explicit apply, verifies SHA-256, and journals completed work." },
        { "name": "Optional sample API", "description": "FastAPI reads a server-configured sample directory; clients cannot supply filesystem paths." }
      ]
    }
  ],
  "challenges": [
    { "title": "Keep the browser workflow independent", "description": "AI and the FastAPI service must not block the essential import, preview, and export path. The core photo workflow stays in the browser and manual controls remain available." },
    { "title": "Run large AI models without a server", "description": "Model downloads and inference can be costly for memory and startup time. Models load lazily in a Web Worker with progress and browser caching." },
    { "title": "Keep filenames consistent across languages", "description": "The browser and Python CLI must produce compatible names. Both use shared naming cases and validation rules." },
    { "title": "Preserve source photographs safely", "description": "Users need to inspect outcomes before applying them. The browser ZIP contains original bytes; the CLI makes verified copies and never overwrites or removes source files." }
  ],
  "solution": "The Next.js application owns selection, metadata reading, previews, optional AI review, and ZIP/report export, so its essential workflow does not depend on a remote API. EXIF dates and generated names feed one editable plan used by both exports. Florence-2, CLIP, and DETR load only when requested and run in a browser Web Worker; manual organization remains available without them. Shared naming fixtures keep TypeScript and Python behavior aligned. For filesystem work, a separate FastAPI service reads only its configured sample directory, while the Python CLI defaults to a dry run and requires an explicit apply flag to create checksum-verified copies. This keeps original files intact and makes each proposed change visible before output is produced."
}
```

The JSON omits the optional client and live URL fields. Confirm ID 9 is unused before saving.
