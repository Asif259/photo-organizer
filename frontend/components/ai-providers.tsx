"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { testImage } from "@/lib/ai/client";
import { complete, listModels, LOCAL_HOSTS, PRESETS, type Provider } from "@/lib/ai/providers";
import { editProvider, newProvider } from "@/lib/ai/store";

const FIELD = "w-full rounded-md border bg-background px-2 py-1";

/** Provider settings, saved in this browser. The key field always starts empty. */
export function AiProviders({ data, onChange }: { data: Provider[]; onChange: (next: Provider[]) => void }) {
  const [preset, setPreset] = useState("gemini");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [startOpen] = useState(data.length === 0); // adding the first one must not close the panel
  // Rendered only after mount (the settings come from localStorage), so `location` exists.
  const local = LOCAL_HOSTS.has(location.hostname);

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

  function move(index: number, delta: number) {
    const next = [...data];
    next.splice(Math.max(0, index + delta), 0, ...next.splice(index, 1));
    onChange(next);
  }

  return (
    <details open={startOpen} className="space-y-3 rounded-md border p-2">
      <summary className="cursor-pointer font-medium">AI providers ({data.length})</summary>
      <p className="text-xs text-muted-foreground">Tried from top to bottom. If one fails, the next one answers.</p>
      <p className="text-xs text-muted-foreground">
        Use your own API key. It stays in this browser and goes only to its provider. Any script on this page could
        read it, so use a key with a spending limit.
      </p>
      {data.map((provider, index) => (
        <ProviderRow key={provider.id} provider={provider} busy={busy} local={local} run={run} report={setMessage}
          save={(next) => onChange(data.map((p) => (p.id === next.id ? next : p)))}
          move={(delta) => move(index, delta)}
          remove={() => onChange(data.filter((p) => p.id !== provider.id))} />
      ))}
      <div className="flex gap-2">
        <select aria-label="Provider to add" className={FIELD} value={preset} onChange={(e) => setPreset(e.target.value)}>
          {Object.entries(PRESETS).filter(([, value]) => local || !value.localOnly).map(([key, value]) => (
            <option key={key} value={key}>{value.label}</option>
          ))}
        </select>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => onChange([...data, newProvider(preset)]))}>Add</Button>
      </div>
      <p role="status" className="text-xs">{message}</p>
    </details>
  );
}

type RowProps = {
  provider: Provider;
  busy: boolean;
  local: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  report: (message: string) => void;
  save: (next: Provider) => void;
  move: (delta: number) => void;
  remove: () => void;
};

function ProviderRow({ provider, busy, local, run, report, save: store, move, remove }: RowProps) {
  const [key, setKey] = useState("");
  const [name, setName] = useState(provider.label);
  const [model, setModel] = useState(provider.model);
  const [baseUrl, setBaseUrl] = useState(provider.base_url ?? "");
  const [models, setModels] = useState<string[]>([]);

  function save(patch: Partial<Provider> = {}): Provider {
    const next = editProvider(provider, { label: name.trim() || provider.label, model, base_url: baseUrl, api_key: key, ...patch });
    store(next);
    setKey("");
    return next;
  }

  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <legend className="px-1 font-medium">{provider.label}</legend>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={provider.enabled} disabled={busy}
          onChange={(e) => void run(async () => { save({ enabled: e.target.checked }); })} />
        Enabled
      </label>
      {provider.custom && (
        <Input aria-label={`${provider.label} name`} value={name} maxLength={60} placeholder="Name"
          onChange={(e) => setName(e.target.value)} />
      )}
      {(provider.custom || (local && provider.kind === "openai_compat")) && (
        <Input aria-label={`${provider.label} base URL`} value={baseUrl} placeholder="https://your-server.com/v1"
          onChange={(e) => setBaseUrl(e.target.value)} />
      )}
      {provider.custom && (
        <p className="text-xs text-muted-foreground">
          Your key and photos go to this address. It must use https and accept requests from a browser.
        </p>
      )}
      <Input type="password" autoComplete="off" aria-label={`${provider.label} API key`} value={key}
        placeholder={provider.api_key ? "Key saved. Leave empty to keep it." : "API key"}
        onChange={(e) => setKey(e.target.value)} />
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={provider.remember} disabled={busy}
          onChange={(e) => void run(async () => { save({ remember: e.target.checked }); })} />
        Remember on this device
      </label>
      <Input list={`models-${provider.id}`} aria-label={`${provider.label} model`} value={model}
        placeholder="Model that can read images" onChange={(e) => setModel(e.target.value)} />
      <datalist id={`models-${provider.id}`}>
        {models.map((name) => <option key={name} value={name} />)}
      </datalist>
      <div className="flex flex-wrap gap-1">
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => { save(); report("Saved."); })}>
          Save
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          const found = await listModels(save());
          setModels(found);
          report(`${found.length} models. Pick one in the model field.`);
        })}>
          Load models
        </Button>
        <Button variant="outline" disabled={busy || !model} onClick={() => void run(async () => {
          const reply = await complete(save(), "Answer in one word.", "What color is this image?", 1024, testImage());
          report(`${provider.label} saw a red test image and answered: ${reply.slice(0, 100)}`);
        })}>
          Test
        </Button>
        {([[-1, "Up"], [1, "Down"]] as const).map(([delta, text]) => (
          <Button key={text} variant="outline" disabled={busy} onClick={() => move(delta)}>
            {text}
          </Button>
        ))}
        <Button variant="outline" disabled={busy} onClick={remove}>
          Delete
        </Button>
      </div>
    </fieldset>
  );
}
