// The browser AI engine, with a fake fetch: no network, no real keys.
import { test } from "node:test";
import assert from "node:assert/strict";

import { classifyPhoto, ContentError, NoProviderAvailable, parseJson, planFolders } from "../lib/ai/engine.ts";
import { listModels, type Provider } from "../lib/ai/providers.ts";
import { editProvider, loadProviders, newProvider, saveProviders } from "../lib/ai/store.ts";

const provider = (id: string, extra: Partial<Provider> = {}): Provider => ({
  id, kind: "openai_compat", label: id, base_url: `https://${id}.example/v1`, api_key: `secret-${id}`,
  model: "m", enabled: true, remember: false, ...extra,
});

const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

function fake(reply: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return reply(url, init);
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

test("a failing provider cools down and the next one answers", async () => {
  const { calls, fetcher } = fake((url) =>
    url.includes("bad") ? new Response("no", { status: 429 }) : answer('{"folders":["Beach"]}'),
  );
  const list = [provider("bad1"), provider("good1")];
  assert.equal((await planFolders(list, "trip", fetcher)).provider, "good1");
  assert.equal((await planFolders(list, "trip", fetcher)).provider, "good1");
  assert.equal(calls.filter((c) => c.url.includes("bad1")).length, 1);
});

test("an unusable answer does not fail over", async () => {
  const { calls, fetcher } = fake(() => answer("not json"));
  await assert.rejects(planFolders([provider("c1"), provider("c2")], "x", fetcher), ContentError);
  assert.equal(calls.length, 1);
});

test("errors never contain a key or URL, and disabled providers are skipped", async () => {
  const fetcher = (async () => {
    throw new TypeError("failed https://x.example secret-e1");
  }) as unknown as typeof fetch;
  await assert.rejects(planFolders([provider("e1"), provider("off", { enabled: false })], "x", fetcher), (e: Error) => {
    assert.ok(e instanceof NoProviderAvailable);
    assert.doesNotMatch(e.message, /secret|https|off/);
    return true;
  });
});

test("plan and classify validate what the model returns", async () => {
  const plan = fake(() => answer('```json\n{"folders":["Beach","../x","beach","Needs Review","con"],"pattern":"{evil}"}\n```'));
  assert.deepEqual(await planFolders([provider("p1")], "x", plan.fetcher), {
    folders: ["Beach"], pattern: "{year}-{month}-{description}-{seq}", provider: "p1",
  });
  for (const [folder, expected] of [[" BEACH ", "Beach"], ["../etc", "Needs Review"]]) {
    const sorted = fake(() => answer(JSON.stringify({ folder, description: "red boat" })));
    const result = await classifyPhoto([provider("p2")], { prompt: "", folders: ["Beach"], image: "AAAA" }, sorted.fetcher);
    assert.equal(result.folder, expected);
  }
  assert.deepEqual(parseJson('Sure: {"a":1} done'), { a: 1 });
});

test("each kind sends the key in a header, never in the URL", async () => {
  for (const kind of ["gemini", "anthropic", "openai_compat"] as const) {
    const { calls, fetcher } = fake(() => new Response("{}"));
    await listModels(provider("k", { kind }), fetcher);
    assert.doesNotMatch(calls[0].url, /secret/);
    assert.match(JSON.stringify(calls[0].init.headers), /secret-k/);
    assert.equal(calls[0].init.redirect, "error");
  }
});

test("a key is never sent over plain http to another machine", async () => {
  const { calls, fetcher } = fake(() => new Response("{}"));
  await assert.rejects(listModels(provider("h", { base_url: "http://evil.example/v1" }), fetcher), /https/);
  assert.equal(calls.length, 0);
});

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test("keys stay in the session unless remembered, and go when the provider does", () => {
  const local = memory();
  const session = memory();
  const one = provider("s1");
  saveProviders([one], [], local, session);
  assert.doesNotMatch([...local.data.values()].join(), /secret/);
  assert.equal(loadProviders(local, session)[0].api_key, "secret-s1");

  const kept = { ...one, remember: true };
  saveProviders([kept], [one], local, session);
  assert.match([...local.data.values()].join(), /secret/);
  assert.equal(session.data.size, 0);

  saveProviders([], [kept], local, session);
  assert.doesNotMatch([...local.data.values()].join(), /secret/);
  local.setItem("photo-organizer.providers", "{broken");
  assert.deepEqual(loadProviders(local, session), []);
});

test("changing the address drops the saved key", () => {
  const one = provider("a1");
  assert.equal(editProvider(one, { model: "n", api_key: "" }).api_key, "secret-a1");
  assert.equal(editProvider(one, { base_url: "https://other.example/v1", api_key: "" }).api_key, "");
  assert.equal(newProvider("openai").base_url, "https://api.openai.com/v1");
  assert.equal(newProvider("custom").custom, true);
});
