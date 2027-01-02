export class TenantDataExportError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Tenant data export failed with status ${status}`);
    this.status = status;
  }
}

export async function fetchTenantDataExport(): Promise<Blob> {
  const response = await globalThis.fetch("/api/tenant/data-export");
  if (!response.ok) throw new TenantDataExportError(response.status);
  return response.blob();
}
