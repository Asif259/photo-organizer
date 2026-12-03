// Run against a local production build. Browser fixtures stay on this machine.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import JSZip from "jszip";

const port = Number(process.env.SMOKE_PORT ?? 3471);
const base = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  { stdio: "inherit" },
);
let browser;
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Production server exited");
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await delay(100);
  }
  browser = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  const requests = [];
  ctx.on("request", (req) => {
    if (/^https?:/.test(req.url()))
      requests.push([req.method(), new URL(req.url()).origin]);
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await ctx.addInitScript(() => {
    window.Worker = undefined;
  });
  await page.goto(base);
  await page.getByText(/Not available on this device/).waitFor();
  const bytes = await readFile("tests/fixtures/capture.jpg");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jv0kAAAAASUVORK5CYII=",
    "base64",
  );
  const fixtures = [
    { name: "capture.jpg", mimeType: "image/jpeg", buffer: bytes },
    { name: "empty.png", mimeType: "image/png", buffer: png },
    {
      name: "broken.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("damaged"),
    },
  ];
  const input = page.locator("input[type=file]").first();
  await input.evaluate(
    (el, entries) => {
      const transfer = new DataTransfer();
      for (const entry of entries)
        transfer.items.add(
          new File([new Uint8Array(entry.bytes)], entry.name, {
            type: entry.mimeType,
            lastModified: 1000,
          }),
        );
      transfer.items.add(transfer.files[0]);
      el.files = transfer.files;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    fixtures.map((f) => ({
      name: f.name,
      mimeType: f.mimeType,
      bytes: [...f.buffer],
    })),
  );
  await page.getByText("Skipped 1 duplicate.").waitFor();
  await page.getByText("Fixture camera", { exact: true }).waitFor();
  await page.locator("input[id^=description-]").last().scrollIntoViewIfNeeded();
  await page.getByText(/file may be corrupted/i).waitFor();
  await page.locator("#organization").selectOption("people-first");
  await page.locator("select[id^=folder-]").first().selectOption("Solo");
  await page
    .getByLabel("Rename folder Solo", { exact: true })
    .pressSequentially("Portraits");
  await page.getByLabel("Description", { exact: true }).first().fill("Trip");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    JSON.stringify(
      await page.evaluate(() =>
        Array.from(
          document.querySelectorAll("button,select,form,input,section"),
        )
          .filter((el) => el.getBoundingClientRect().right > innerWidth)
          .map((el) => [
            el.tagName,
            el.textContent.slice(0, 40),
            el.getBoundingClientRect().width,
          ]),
      ),
    ),
  );
  async function download(label) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: label, exact: true }).click();
    return readFile(await (await pending).path());
  }
  const report = JSON.parse(await download("Download JSON report"));
  assert.equal(report.length, 3);
  assert.ok(report.some((p) => p.destination.startsWith("Portraits/")));
  assert.equal(
    report.find((p) => p.originalName === "capture.jpg").dateSource,
    "exif",
  );
  assert.equal(
    report.find((p) => p.originalName === "empty.png").dateSource,
    "modified",
  );
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  const zip = await JSZip.loadAsync(await download("Download ZIP"));
  for (const row of report)
    assert.deepEqual(
      await zip.file(row.destination).async("nodebuffer"),
      fixtures.find((f) => f.name === row.originalName).buffer,
    );
  await page.getByLabel("Description", { exact: true }).first().fill("Changed");
  assert.equal(
    await page
      .getByRole("button", { name: "Download ZIP", exact: true })
      .isDisabled(),
    true,
  );
  await ctx.setOffline(true);
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  await download("Download ZIP");
  await ctx.setOffline(false);
  assert.ok(
    requests.every(([method, origin]) => method === "GET" && origin === base),
    JSON.stringify(requests),
  );
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByText("No photos yet.").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Mobile workflow, metadata, duplicates, manual correction, integrity, privacy and warm offline ZIP passed.",
  );

  // Fail the worker startup boundary deterministically, without a multi-hundred-MB network dependency.
  const fail = await browser.newPage();
  await fail.addInitScript(() => {
    window.Worker = class {
      constructor() {
        queueMicrotask(() => this.onerror?.());
      }
      postMessage() {}
      terminate() {}
    };
  });
  await fail.goto(base);
  await fail.locator("input[type=file]").first().setInputFiles([fixtures[0]]);
  await fail.getByRole("button", { name: "Analyze photos with AI" }).click();
  await fail
    .getByRole("alert")
    .filter({ hasText: /manually/ })
    .waitFor();
  await fail.getByRole("button", { name: "Organize", exact: true }).click();
  await fail.waitForFunction(() =>
    Array.from(document.querySelectorAll("button")).some(
      (b) => b.textContent === "Download ZIP" && !b.disabled,
    ),
  );
  await fail.close();

  // Count requests at the worker boundary. Real model scores are covered by the opt-in integration tests.
  const cached = await browser.newPage();
  await cached.addInitScript(() => {
    window.modelCalls = { analyze: 0, vectors: 0 };
    window.Worker = class {
      postMessage(request) {
        window.modelCalls[request.type]++;
        const result =
          request.type === "analyze"
            ? {
                type: "result",
                analysis: {
                  caption: "a photo of food",
                  embedding: [1, 0],
                  tags: ["Food"],
                  primaryByMode: {
                    "people-first": "Food",
                    "scene-first": "Food",
                  },
                  needsReview: false,
                  prominentPeople: 0,
                },
              }
            : {
                type: "vectors",
                vectors: {
                  image: [1, 0],
                  texts: request.prompts.map(() => [1, 0]),
                },
              };
        queueMicrotask(() =>
          this.onmessage({ data: { id: request.id, ...result } }),
        );
      }
      terminate() {}
    };
  });
  await cached.goto(base);
  await cached
    .locator("input[type=file]")
    .first()
    .setInputFiles(fixtures.slice(0, 2));
  await cached.getByRole("button", { name: "Analyze photos with AI" }).click();
  await cached.getByText("AI caption:", { exact: false }).first().waitFor();
  await cached.waitForFunction(() => window.modelCalls.analyze === 2);
  const review = cached.getByRole("region", { name: "Advanced photo review" });
  await review.getByLabel("Search photos by meaning").fill("food photographs");
  for (let attempt = 0; attempt < 2; attempt++) {
    await review.getByRole("button", { name: "Search photos" }).click();
    await review.getByText(/2 results, ranked/).waitFor();
  }
  assert.deepEqual(await cached.evaluate(() => window.modelCalls), {
    analyze: 2,
    vectors: 1,
  });
  assert.equal(
    await cached
      .getByRole("button", { name: "Analyze photos with AI" })
      .isDisabled(),
    true,
  );
  await cached.close();

  const collection = process.env.PHOTO_BENCH_DIR;
  const start = performance.now();
  if (collection) {
    const files = (await readdir(collection))
      .filter((n) => /\.jpe?g$/i.test(n))
      .map((n) => resolve(collection, n));
    await input.setInputFiles(files);
    await page.getByText(`${files.length} photos`, { exact: true }).waitFor();
    console.log(
      "Real collection import",
      files.length,
      "photos",
      Math.round(performance.now() - start),
      "ms",
    );
    const begin = performance.now();
    await page.getByText("Find similar shots, events and locations").click();
    await page
      .getByText(new RegExp(`Reviewed ${files.length} photos`))
      .waitFor({ timeout: 120000 });
    console.log(
      "Thumbnail, GPS and grouping",
      Math.round(performance.now() - begin),
      "ms",
    );
    const beginZip = performance.now();
    await page.getByRole("button", { name: "Organize", exact: true }).click();
    const zip = await download("Download ZIP");
    console.log(
      "ZIP build and download",
      zip.length,
      "bytes",
      Math.round(performance.now() - beginZip),
      "ms",
    );
    await page.getByRole("button", { name: "Clear", exact: true }).click();
  }
  await input.evaluate(
    (el, data) => {
      const transfer = new DataTransfer();
      for (let i = 0; i < 501; i++)
        transfer.items.add(
          new File([new Uint8Array(data)], `img-${i}.jpg`, {
            type: "image/jpeg",
          }),
        );
      el.files = transfer.files;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [...bytes],
  );
  await page.getByText(/This is a large collection/).waitFor();
  assert.equal(await page.locator("input[id^=description-]").count(), 48);
  await page.getByRole("button", { name: /Show more photo cards/ }).click();
  assert.equal(await page.locator("input[id^=description-]").count(), 96);
  assert.equal(JSON.parse(await download("Download JSON report")).length, 501);
  const perf = await (
    await ctx.newCDPSession(page)
  ).send("Runtime.getHeapUsage");
  console.log(
    "501-photo stress check passed. Renderer JS heap",
    Math.round(perf.usedSize / 1048576),
    "MiB (excludes native image and worker memory).",
  );
} finally {
  await browser?.close();
  server.kill();
}
