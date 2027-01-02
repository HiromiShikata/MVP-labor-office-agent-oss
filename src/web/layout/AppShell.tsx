import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { Icon, type IconName } from "../components/ui/icon";
import {
  adminCollections,
  managementNavigationItems,
  type NavigationPrincipal,
  portalItems,
  practiceNavigationItems,
  toNavigationPrincipal,
  visibleNavigationItems,
} from "../navigation/navigation";

const navigationIcons: Record<string, IconName> = {
  consultations: "consultations",
  procedures: "procedures",
  clients: "clients",
  subsidies: "subsidies",
  evidence: "evidence",
  employees: "employees",
  users: "users",
  organizations: "organizations",
  roles: "roles",
  "organization-access": "access",
  tenants: "tenants",
  "agent-runs": "drafted",
  settings: "roles",
};

type ShellPrincipal =
  | { mode: "loading" }
  | { mode: "legacy"; role: "office" | "client" }
  | { mode: "client-contact"; role: "client" }
  | { mode: "tenant"; principal: NavigationPrincipal };

function toShellPrincipal(body: unknown): ShellPrincipal | null {
  if (typeof body === "object" && body !== null && "kind" in body && body.kind === "client") return { mode: "client-contact", role: "client" };
  const tenant = toNavigationPrincipal(body);
  if (tenant) return { mode: "tenant", principal: tenant };
  if (typeof body !== "object" || body === null || !("role" in body)) return null;
  if (body.role === "office" || body.role === "client") return { mode: "legacy", role: body.role };
  return null;
}
type AppShellProperties = { children: ReactNode; navigation?: "none" };
const weekdayLabels = ["日", "月", "火", "水", "木", "金", "土"];
const formatToday = (date: Date) => `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${weekdayLabels[date.getDay()]}）`;
const roleOfPath = (): "office" | "client" => {
  const path = window.location.pathname;
  return path === "/portal" || path.startsWith("/portal/") ? "client" : "office";
};
export function AppShell({ children, navigation }: AppShellProperties) {
  const navigationHidden = navigation === "none";
  const [principal, setPrincipal] = useState<ShellPrincipal>({ mode: "loading" });
  const [navigationOpen, setNavigationOpen] = useState(() => new URLSearchParams(window.location.search).get("menu") === "open");
  const [wide, setWide] = useState<boolean | undefined>(() => (window.matchMedia ? window.matchMedia("(min-width: 768px)").matches : undefined));
  useEffect(() => {
    if (navigationHidden) return;
    if (!window.matchMedia) return;
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [navigationHidden]);
  useEffect(() => {
    if (navigationHidden) return;
    fetch("/api/me")
      .then((response) => {
        if (response.status === 401 && window.location.pathname !== "/login") {
          window.location.replace("/login");
          return undefined;
        }
        return response.ok ? (response.json() as Promise<unknown>) : null;
      })
      .then((body) => {
        if (body === undefined) return;
        setPrincipal((body === null ? null : toShellPrincipal(body)) ?? { mode: "legacy", role: roleOfPath() });
      })
      .catch(() => setPrincipal({ mode: "legacy", role: roleOfPath() }));
  }, [navigationHidden]);
  const currentPath = window.location.pathname;
  const navigationLink = (item: { key: string; label: string; path: string }, className: string) => (
    <a
      aria-current={
        currentPath === item.path || currentPath.startsWith(`${item.path}/`) || (currentPath === "/" && item.path === "/admin/consultations")
          ? "page"
          : undefined
      }
      className={`${className} flex h-8 items-center gap-2 rounded-md px-2 hover:bg-[var(--color-secondary)] aria-[current=page]:bg-[var(--color-accent)] aria-[current=page]:text-[var(--color-accent-foreground)]`}
      href={item.path}
      key={item.key}
    >
      <Icon name={navigationIcons[item.key]} />
      {item.label}
    </a>
  );
  const shownRole = principal.mode === "legacy" || principal.mode === "client-contact" ? principal.role : null;
  const roleLabel = shownRole === "client" ? "顧問先ポータル" : "社労士事務所";
  const groups: { title: string | null; items: readonly { key: string; label: string; path: string }[] }[] = navigationHidden
    ? []
    : principal.mode === "tenant"
      ? [
          { title: "社労士事務所", items: visibleNavigationItems(practiceNavigationItems, principal.principal) },
          { title: "管理", items: visibleNavigationItems(managementNavigationItems, principal.principal) },
        ]
      : shownRole === null
        ? []
        : [{ title: null, items: shownRole === "office" ? adminCollections : portalItems }];
  const renderGroups = (className: string) => {
    if (principal.mode === "loading")
      return (
        <p role="status" className={`${className} px-2 text-[var(--color-muted-foreground)]`}>
          読み込み中
        </p>
      );
    return groups
      .filter((group) => group.items.length > 0)
      .map((group) => (
        <div key={group.title ?? "items"}>
          {group.title ? <p className="mb-1 mt-4 px-2 text-xs font-semibold text-[var(--color-muted-foreground)]">{group.title}</p> : null}
          <nav className="space-y-1">{group.items.map((item) => navigationLink(item, className))}</nav>
        </div>
      ));
  };
  const logout = () => {
    fetch("/api/auth/logout", { method: "POST" })
      .catch(() => undefined)
      .finally(() => window.location.replace("/login"));
  };
  const sidebarVisible = !navigationHidden && wide !== false && !(wide === true && navigationOpen);
  return (
    <div className="min-h-screen">
      {sidebarVisible ? (
        <aside className="fixed inset-y-0 left-0 w-[256px] border-r border-[var(--color-border)] bg-[var(--color-sidebar)] pt-6">
          <strong className="flex h-6 items-center gap-2 px-5 text-base font-semibold">
            <Icon name="clients" className="size-6" />
            労務アシスト
          </strong>
          {shownRole !== null ? <p className="mt-6 px-5 text-[var(--color-muted-foreground)]">{roleLabel}</p> : null}
          <div className={shownRole !== null ? "mt-[17px] px-2" : "mt-4 px-2"}>{renderGroups("")}</div>
        </aside>
      ) : null}
      <main className={sidebarVisible ? "md:ml-[256px]" : ""}>
        <header className="flex h-16 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 md:px-6">
          <button
            aria-expanded={navigationOpen}
            aria-label="メニュー"
            type="button"
            className="flex size-7 items-center justify-center rounded-lg border border-[var(--color-border)]"
            onClick={() => setNavigationOpen((open) => !open)}
          >
            <Icon name="menu" />
          </button>
          {wide !== true && shownRole !== null ? <span className="sr-only">{roleLabel}</span> : null}
          <div className="ml-auto flex items-center gap-3">
            <span className="text-[var(--color-muted-foreground)]">{formatToday(new Date())}</span>
            {principal.mode === "tenant" || principal.mode === "client-contact" ? (
              <Button type="button" variant="outline" onClick={logout}>
                ログアウト
              </Button>
            ) : null}
          </div>
        </header>
        {!navigationHidden && wide !== true && navigationOpen ? (
          <div role="dialog" className="fixed inset-0 z-20 bg-[var(--color-card)] p-5">
            <button aria-label="メニューを閉じる" type="button" onClick={() => setNavigationOpen(false)}>
              閉じる
            </button>
            <div className="mt-5">{renderGroups("p-2")}</div>
          </div>
        ) : null}
        <div className="mx-auto max-w-[1100px] p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}
