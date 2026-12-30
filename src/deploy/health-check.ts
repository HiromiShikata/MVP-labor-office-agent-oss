export type HealthResult = { ok: boolean; status: number | null; error: string | null };

export function isHealthyStatus(status: number): boolean {
  return status === 200;
}

export async function checkHealth(healthUrl: string): Promise<HealthResult> {
  try {
    const response = await fetch(healthUrl);
    return { ok: isHealthyStatus(response.status), status: response.status, error: null };
  } catch (error) {
    return { ok: false, status: null, error: error instanceof Error ? error.message : String(error) };
  }
}
