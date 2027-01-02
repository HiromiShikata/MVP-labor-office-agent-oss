import { useEffect, useState } from "react";

import type { AuthenticatedPrincipal } from "./api/principal";
import { AppShell } from "./layout/AppShell";
import { ClientDetailPage } from "./pages/client-detail";
import { ClientListPage } from "./pages/client-list";
import { ConsultationDetailPage } from "./pages/consultation-detail";
import { ConsultationListPage } from "./pages/consultation-list";
import { EvidenceListPage } from "./pages/evidence-list";
import { GrantCandidateListPage } from "./pages/grant-candidate-list";
import { LegalDocumentPage } from "./pages/legal-document";
import { LegalDocumentLinks } from "./pages/legal-document/adapter/presentation/LegalDocumentLinks";
import { legalDocumentKindOfPath } from "./pages/legal-document/domain/legal-document";
import { PortalConsultationPage } from "./pages/portal-consultation";
import { PortalConsultationDetailPage } from "./pages/portal-consultation-detail";
import { PortalEmployeePage } from "./pages/portal-employee";
import { PortalProcedurePage } from "./pages/portal-procedure";
import { PortalProcedureDetailPage } from "./pages/portal-procedure-detail";
import { ProcedureDetailPage } from "./pages/procedure-detail";
import { ProcedureListPage } from "./pages/procedure-list";
import { isWebScreensEnabled } from "./web-screens-enabled";

export function App() {
  const webScreensEnabled = isWebScreensEnabled(import.meta.env.VITE_WEB_SCREENS_ENABLED);
  const [ready, setReady] = useState(false);
  const [principal, setPrincipal] = useState<AuthenticatedPrincipal | null>(null);
  const [principalLoadFailed, setPrincipalLoadFailed] = useState(false);
  useEffect(() => {
    if (!webScreensEnabled || legalDocumentKindOfPath(window.location.pathname) !== null) return;
    fetch("/api/me")
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load principal");
        return response.json() as Promise<AuthenticatedPrincipal>;
      })
      .then((principal) => {
        if (principal.role !== null && !["office", "client", "Owner", "SuperAdmin"].includes(principal.role)) throw new Error("Unknown principal role");
        if (isClientCompanyPrincipal(principal) && (window.location.pathname === "/" || window.location.pathname.startsWith("/admin"))) {
          window.location.replace("/portal/consultations");
          return;
        }
        setPrincipal(principal);
        setReady(true);
      })
      .catch(() => {
        setPrincipalLoadFailed(true);
        setReady(true);
      });
  }, [webScreensEnabled]);
  if (!webScreensEnabled) return <h1>公開前です</h1>;
  const legalTermsKind = legalDocumentKindOfPath(window.location.pathname);
  if (legalTermsKind !== null) return <LegalDocumentPage termsKind={legalTermsKind} />;
  if (!ready) return null;
  if (principalLoadFailed)
    return (
      <>
        <h1>利用者情報を読み込めません</h1>
        <LegalDocumentLinks />
      </>
    );
  if (principal?.role === "SuperAdmin") {
    return (
      <AppShell navigation="none">
        <h1>テナントの業務画面はありません</h1>
      </AppShell>
    );
  }
  const path = window.location.pathname;
  const page = path.startsWith("/admin/consultations/") ? (
    <ConsultationDetailPage />
  ) : path === "/admin/consultations" || path === "/" ? (
    <ConsultationListPage />
  ) : path.startsWith("/admin/procedures/") ? (
    <ProcedureDetailPage />
  ) : path === "/admin/procedures" ? (
    <ProcedureListPage />
  ) : path.startsWith("/admin/clients/") ? (
    <ClientDetailPage />
  ) : path === "/admin/clients" ? (
    <ClientListPage />
  ) : path === "/admin/subsidies" ? (
    <GrantCandidateListPage />
  ) : path === "/admin/evidence" ? (
    <EvidenceListPage />
  ) : path.startsWith("/portal/consultations/") ? (
    <PortalConsultationDetailPage />
  ) : path === "/portal/consultations" ? (
    <PortalConsultationPage />
  ) : path === "/portal/employees" ? (
    <PortalEmployeePage />
  ) : path.startsWith("/portal/procedures/") ? (
    <PortalProcedureDetailPage />
  ) : path === "/portal/procedures" ? (
    <PortalProcedurePage />
  ) : (
    <ConsultationListPage />
  );
  return <AppShell navigation={principal && isClientCompanyPrincipal(principal) ? "client" : "office"}>{page}</AppShell>;
}

function isClientCompanyPrincipal(principal: AuthenticatedPrincipal): boolean {
  return principal.role === "client" || typeof principal.clientId === "string";
}
