"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { aiFetch, type Provider, type Providers } from "@/lib/ai/client";

const FIELD = "w-full rounded-md border bg-background px-2 py-1";

/** Provider settings. The backend never returns a saved key, and the key field always starts empty. */
export function AiProviders({ data, onChange }: { data: Providers; onChange: (data: Providers) => void }) {
  const [preset, setPreset] = useState("gemini");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [startOpen] = useState(data.providers.length === 0); // adding the first one must not close the panel

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  function add() {
    const chosen = data.presets[preset];
    if (!chosen) return;
    const { kind, label, base_url = "" } = chosen;
    void run(async () => onChange(await aiFetch<Providers>("/providers", { body: { kind, label, base_url } })));
  }

  return (
    <details open={startOpen} className="space-y-3 rounded-md border p-2">
      <summary className="cursor-pointer font-medium">AI providers ({data.providers.length})</summary>
      <p className="text-xs text-muted-foreground">Tried from top to bottom. If one fails, the next one answers.</p>
      {data.providers.map((provider) => (
        <ProviderRow key={provider.id} provider={provider} busy={busy} run={run} onChange={onChange} report={setMessage} />
      ))}
      <div className="flex gap-2">
        <select aria-label="Provider to add" className={FIELD} value={preset} onChange={(e) => setPreset(e.target.value)}>
          {Object.entries(data.presets).map(([key, value]) => (
            <option key={key} value={key}>{value.label}</option>
          ))}
        </select>
        <Button variant="outline" disabled={busy} onClick={add}>Add</Button>
      </div>
      <p role="status" className="text-xs">{message}</p>
    </details>
  );
}

type RowProps = {
  provider: Provider;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  onChange: (data: Providers) => void;
  report: (message: string) => void;
};

function ProviderRow({ provider, busy, run, onChange, report }: RowProps) {
  const [key, setKey] = useState("");
  const [model, setModel] = useState(provider.model);
  const [baseUrl, setBaseUrl] = useState(provider.base_url ?? "");
  const [models, setModels] = useState<string[]>([]);
  const path = `/providers/${provider.id}`;

  async function save(patch: Partial<Provider> = {}) {
    const { id, kind, label, enabled } = provider;
    const body = { id, kind, label, enabled, model, base_url: baseUrl, api_key: key, ...patch };
    onChange(await aiFetch<Providers>("/providers", { body }));
    setKey("");
  }

  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <legend className="px-1 font-medium">{provider.label}</legend>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={provider.enabled} disabled={busy}
          onChange={(e) => void run(() => save({ enabled: e.target.checked }))} />
        Enabled
      </label>
      {provider.kind === "openai_compat" && (
        <Input aria-label={`${provider.label} base URL`} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
      )}
      <Input type="password" autoComplete="off" aria-label={`${provider.label} API key`} value={key}
        placeholder={provider.has_key ? "Key saved. Leave empty to keep it." : "API key (local servers need none)"}
        onChange={(e) => setKey(e.target.value)} />
      <Input list={`models-${provider.id}`} aria-label={`${provider.label} model`} value={model}
        placeholder="Model that can read images" onChange={(e) => setModel(e.target.value)} />
      <datalist id={`models-${provider.id}`}>
        {models.map((name) => <option key={name} value={name} />)}
      </datalist>
      <div className="flex flex-wrap gap-1">
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => { await save(); report("Saved."); })}>
          Save
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          await save();
          const found = (await aiFetch<{ models: string[] }>(`${path}/models`)).models;
          setModels(found);
          report(`${found.length} models. Pick one in the model field.`);
        })}>
          Load models
        </Button>
        <Button variant="outline" disabled={busy || !model} onClick={() => void run(async () => {
          await save();
          const { reply } = await aiFetch<{ reply: string }>(`${path}/test`, { method: "POST" });
          report(`${provider.label} saw a red test image and answered: ${reply}`);
        })}>
          Test
        </Button>
        {([[-1, "Up"], [1, "Down"]] as const).map(([delta, text]) => (
          <Button key={text} variant="outline" disabled={busy}
            onClick={() => void run(async () => onChange(await aiFetch<Providers>(`${path}/move`, { body: { delta } })))}>
            {text}
          </Button>
        ))}
        <Button variant="outline" disabled={busy}
          onClick={() => void run(async () => onChange(await aiFetch<Providers>(path, { method: "DELETE" })))}>
          Delete
        </Button>
      </div>
    </fieldset>
  );
}
