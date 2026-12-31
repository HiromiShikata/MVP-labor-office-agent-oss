export const PRODUCTION_DEPLOY_CONFIRMATION = "DEPLOY_PRODUCTION";

export type DeployMode = "production" | "dry-run";

export function resolveDeployMode(confirmationInput: string | undefined): DeployMode {
  return confirmationInput === PRODUCTION_DEPLOY_CONFIRMATION ? "production" : "dry-run";
}
