import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";

export async function twoFactorStatusFind(userId: string, repository: UserTwoFactorRepository) {
  const factor = await repository.findByUserId(userId);
  const enabledAt = factor?.enabledAt ?? null;
  return {
    enabled: enabledAt !== null,
    enabledAt,
    recoveryCodesRemaining: enabledAt === null ? 0 : await repository.countUnusedRecoveryCodes(userId),
  };
}
