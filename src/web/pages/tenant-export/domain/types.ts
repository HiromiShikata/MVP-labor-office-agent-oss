export type TenantExportPhase = "idle" | "exporting" | "saved" | "unavailable" | "forbidden" | "not-found" | "failed";

export const tenantExportFilename = (today: Date): string => `labor-office-agent-data-${today.toISOString().slice(0, 10)}.json`;
