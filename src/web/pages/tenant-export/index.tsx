import { useState } from "react";
import { PageTitle } from "../shared";
import { saveDownloadedFile } from "./adapter/presentation/saveDownloadedFile";
import { TenantExportForbiddenView, TenantExportView } from "./adapter/presentation/TenantExportView";
import { fetchTenantDataExport, TenantDataExportError } from "./adapter/repository/fetch-tenant-data-export";
import { type TenantExportPhase, tenantExportFilename } from "./domain/types";

const phaseForError = (error: unknown): TenantExportPhase => {
  if (!(error instanceof TenantDataExportError)) return "failed";
  if (error.status === 409) return "unavailable";
  if (error.status === 403) return "forbidden";
  if (error.status === 404) return "not-found";
  return "failed";
};

export function TenantExportPage({ canExport }: { canExport: boolean }) {
  const [phase, setPhase] = useState<TenantExportPhase>("idle");
  const exportData = async () => {
    setPhase("exporting");
    try {
      const blob = await fetchTenantDataExport();
      saveDownloadedFile(blob, tenantExportFilename(new Date()));
      setPhase("saved");
    } catch (error) {
      setPhase(phaseForError(error));
    }
  };
  return (
    <>
      <PageTitle>データのエクスポート</PageTitle>
      {canExport ? <TenantExportView phase={phase} onExport={exportData} /> : <TenantExportForbiddenView />}
    </>
  );
}
