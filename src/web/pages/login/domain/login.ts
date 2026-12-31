export type LoginFailure = "invalid-credentials" | "failed";
export type LoginOutcome = { outcome: "signed-in"; role: "SuperAdmin" | "Owner" | null } | { outcome: LoginFailure };

export function destinationAfterLogin(role: "SuperAdmin" | "Owner" | null): string {
  if (role === "SuperAdmin") return "/manage/tenants";
  return role === "Owner" ? "/manage/users" : "/";
}

export function loginFailureMessage(failure: LoginFailure): string {
  return failure === "invalid-credentials" ? "メールアドレスかパスワードが正しくありません" : "ログインできません。時間をおいて、もう一度お試しください";
}
