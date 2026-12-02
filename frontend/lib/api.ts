// NEXT_PUBLIC_* is inlined at BUILD time: changing it needs a rebuild or redeploy.
// Undefined means "no backend configured": the app then makes no backend calls at all.
export const API_URL: string | undefined = process.env.NEXT_PUBLIC_API_URL || undefined;

export type BackendStatus = "not-configured" | "online" | "unreachable";

/**
 * Ask the backend if it is up. Never throws and never blocks the UI.
 * A timeout is "unreachable", not "down": a serverless backend may just be cold-starting.
 */
export async function checkBackend(): Promise<BackendStatus> {
  if (!API_URL) return "not-configured";
  try {
    const response = await fetch(`${API_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? "online" : "unreachable";
  } catch {
    return "unreachable";
  }
}
