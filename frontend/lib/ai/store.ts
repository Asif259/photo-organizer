// Provider settings in this browser. A key lives in sessionStorage (gone with the tab), or in
// localStorage only when the visitor ticks "Remember on this device".

import { PRESETS, type Provider } from "./providers.ts";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const LIST = "photo-organizer.providers";
const keyName = (id: string) => `photo-organizer.key.${id}`;

export function newProvider(preset: string): Provider {
  const { kind, label, base_url = "" } = PRESETS[preset];
  const id = Math.random().toString(36).slice(2, 10);
  return { id, kind, label, base_url, api_key: "", model: "", enabled: true, remember: false, custom: preset === "custom" };
}

/** A blank key keeps the saved one, unless it would now go to a different address. */
export function editProvider(old: Provider, patch: Partial<Provider>): Provider {
  const next = { ...old, ...patch };
  if (!patch.api_key) next.api_key = next.base_url === old.base_url ? old.api_key : "";
  return next;
}

export function loadProviders(local: Store = localStorage, session: Store = sessionStorage): Provider[] {
  try {
    const list: unknown = JSON.parse(local.getItem(LIST) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((p) => typeof p?.id === "string" && typeof p.label === "string"
        && ["gemini", "anthropic", "openai_compat"].includes(p.kind))
      .map((p) => ({ ...p, api_key: (p.remember ? local : session).getItem(keyName(p.id)) ?? "" }));
  } catch {
    return []; // storage blocked or damaged
  }
}

export function saveProviders(
  next: Provider[],
  previous: Provider[],
  local: Store = localStorage,
  session: Store = sessionStorage,
): void {
  for (const { id } of [...previous, ...next]) {
    local.removeItem(keyName(id));
    session.removeItem(keyName(id));
  }
  for (const p of next) if (p.api_key) (p.remember ? local : session).setItem(keyName(p.id), p.api_key);
  local.setItem(LIST, JSON.stringify(next.map((p) => ({ ...p, api_key: undefined }))));
}
