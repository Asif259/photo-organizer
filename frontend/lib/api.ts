// Set NEXT_PUBLIC_API_URL in Vercel later. Locally the FastAPI dev server is used.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

/** Ask the backend if it is up. Never throws; a slow or sleeping backend just shows "offline". */
export async function checkBackend(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
