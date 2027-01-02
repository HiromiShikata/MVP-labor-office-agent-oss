import { type ReactElement, useEffect, useState } from "react";

import { AppShell } from "./layout/AppShell";
import { canSeeNavigationItem, firstVisibleItem, type NavigationPrincipal, navigationItemForPath, toNavigationPrincipal } from "./navigation/navigation";
import { ClientDetailPage } from "./pages/client-detail";
import { ClientListPage } from "./pages/client-list";
import { ConsultationDetailPage } from "./pages/consultation-detail";
import { ConsultationListPage } from "./pages/consultation-list";
import { EvidenceListPage } from "./pages/evidence-list";
import { GrantCandidateListPage } from "./pages/grant-candidate-list";
import { LoginPage } from "./pages/login";
import { ManageAgentRunsPage } from "./pages/manage-agent-runs";
import { ManageOrganizationAccessPage } from "./pages/manage-organization-access";
import { ManageOrganizationsPage } from "./pages/manage-organizations";
import { ManageRolesPage } from "./pages/manage-roles";
import { ManageSettingsPage } from "./pages/manage-settings";
import { ManageTenantsPage } from "./pages/manage-tenants";
import { ManageUsersPage } from "./pages/manage-users";
import { PortalConsultationPage } from "./pages/portal-consultation";
import { PortalConsultationDetailPage } from "./pages/portal-consultation-detail";
import { PortalEmployeePage } from "./pages/portal-employee";
import { PortalProcedurePage } from "./pages/portal-procedure";
import { PortalProcedureDetailPage } from "./pages/portal-procedure-detail";
import { ProcedureDetailPage } from "./pages/procedure-detail";
import { ProcedureListPage } from "./pages/procedure-list";
import { ForbiddenPage } from "./pages/shared-forbidden";
import { SessionContext } from "./session/permissions";
import { isWebScreensEnabled } from "./web-screens-enabled";

const knownPrincipalRoles: readonly (string | null)[] = ["office", "client", "Owner", "SuperAdmin", null];

const managePages: Record<string, () => ReactElement> = {
  "/manage/tenants": ManageTenantsPage,
  "/manage/users": ManageUsersPage,
  "/manage/organizations": ManageOrganizationsPage,
  "/manage/roles": ManageRolesPage,
  "/manage/organization-access": ManageOrganizationAccessPage,
  "/manage/settings": ManageSettingsPage,
  "/manage/agent-runs": ManageAgentRunsPage,
};

export function App() {
  const webScreensEnabled = isWebScreensEnabled(import.meta.env.VITE_WEB_SCREENS_ENABLED);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<NavigationPrincipal | null>(null);
  const [clientContact, setClientContact] = useState(false);
  const [tenantFreeSuperAdmin, setTenantFreeSuperAdmin] = useState(false);
  const [principalLoadFailed, setPrincipalLoadFailed] = useState(false);
  useEffect(() => {
    if (!webScreensEnabled) return;
    fetch("/api/me")
      .then((response) => {
        if (response.status === 401 && window.location.pathname === "/") {
          window.location.replace("/login");
          return null;
        }
        if (response.status === 401 && window.location.pathname === "/login") return null;
        if (!response.ok) throw new Error("Unable to load principal");
        return response.json() as Promise<{ role?: string | null; kind?: "client" | "office"; clientId?: string | null }>;
      })
      .then((principal) => {
        if (principal === null) {
          setReady(true);
          return;
        }
        if (principal.role === undefined || !knownPrincipalRoles.includes(principal.role)) throw new Error("Unknown principal role");
        const contact = principal.kind === "client" || typeof principal.clientId === "string";
        setClientContact(contact);
        if (contact && (window.location.pathname === "/" || window.location.pathname.startsWith("/admin"))) {
          window.location.replace("/portal/consultations");
          return;
        }
        if (!contact && principal.role === "client" && (window.location.pathname === "/" || window.location.pathname.startsWith("/admin"))) {
          window.location.replace("/portal/consultations");
          return;
        }
        const tenantSession = contact ? null : toNavigationPrincipal(principal);
        setTenantFreeSuperAdmin(!contact && tenantSession === null && principal.role === "SuperAdmin");
        if (tenantSession && window.location.pathname === "/") {
          const first = firstVisibleItem(tenantSession);
          if (first) {
            window.location.replace(first.path);
            return;
          }
        }
        setSession(tenantSession);
        setReady(true);
      })
      .catch(() => {
        setPrincipalLoadFailed(true);
        setReady(true);
      });
  }, [webScreensEnabled]);
  if (!webScreensEnabled) return <h1>公開前です</h1>;
  if (!ready) return null;
  if (principalLoadFailed) return <h1>利用者情報を読み込めません</h1>;
  if (tenantFreeSuperAdmin) {
    return (
      <AppShell navigation="none">
        <h1>テナントの業務画面はありません</h1>
      </AppShell>
    );
  }
  const path = window.location.pathname;
  if (path === "/login") return <LoginPage />;
  const shell = (content: ReactElement) => (
    <SessionContext.Provider value={session}>
      <AppShell>{content}</AppShell>
    </SessionContext.Provider>
  );
  if (clientContact && !path.startsWith("/portal/")) return shell(<ForbiddenPage />);
  if (session) {
    const item = navigationItemForPath(path);
    if (path.startsWith("/portal") || (item ? !canSeeNavigationItem(item, session) : session.role !== "Owner")) return shell(<ForbiddenPage />);
  }
  const ManagePage = managePages[path];
  if (ManagePage) return shell(<ManagePage />);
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
  return shell(page);
}
