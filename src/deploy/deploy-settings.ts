export type DeploySettings = { tenantAuthEnabled: boolean; customRoute: string | null };

const resolveBooleanSetting = (input: string, variable: string): boolean => {
  const value = input || variable;
  if (value === "") return false;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Invalid tenant auth flag: ${value}`);
};

const resolveHostnameSetting = (input: string, variable: string): string | null => {
  const value = input || variable;
  if (value === "") return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(value)) {
    throw new Error(`Invalid custom route: ${value}`);
  }
  return value;
};

export function resolveDeploySettings(input: {
  tenantAuthEnabledInput: string;
  tenantAuthEnabledVariable: string;
  customRouteInput: string;
  customRouteVariable: string;
}): DeploySettings {
  return {
    tenantAuthEnabled: resolveBooleanSetting(input.tenantAuthEnabledInput, input.tenantAuthEnabledVariable),
    customRoute: resolveHostnameSetting(input.customRouteInput, input.customRouteVariable),
  };
}
