import type { LoginOutcome } from "../../domain/login";

export async function postLogin(input: { email: string; password: string }): Promise<LoginOutcome> {
  try {
    const response = await globalThis.fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.status === 401) return { outcome: "invalid-credentials" };
    if (!response.ok) return { outcome: "failed" };
    const body = (await response.json()) as { user: { role: "SuperAdmin" | "Owner" | null } };
    return { outcome: "signed-in", role: body.user.role };
  } catch {
    return { outcome: "failed" };
  }
}
