export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await globalThis.fetch(path, init ?? {});
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}
