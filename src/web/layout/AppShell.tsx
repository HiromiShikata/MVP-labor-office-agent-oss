import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "../components/ui/icon";
import { adminCollections, ownerAdminCollections, portalItems } from "../navigation/navigation";

const navigationIcons: Record<string, IconName> = {
  consultations: "consultations",
  procedures: "procedures",
  clients: "clients",
  subsidies: "subsidies",
  evidence: "evidence",
  employees: "employees",
  "audit-log": "evidence",
  export: "procedures",
};
type AppShellProperties = { children: ReactNode; navigation?: "office" | "client" | "none" };
const weekdayLabels = ["日", "月", "火", "水", "木", "金", "土"];
const formatToday = (date: Date) => `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${weekdayLabels[date.getDay()]}）`;
export function AppShell({ children, navigation }: AppShellProperties) {
  const [role, setRole] = useState<"office" | "client">(() => {
    const path = window.location.pathname;
    return path === "/portal" || path.startsWith("/portal/") ? "client" : "office";
  });
  const [isOwner, setIsOwner] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [wide, setWide] = useState<boolean | undefined>(() => (window.matchMedia ? window.matchMedia("(min-width: 768px)").matches : undefined));
  useEffect(() => {
    if (navigation) return;
    if (!window.matchMedia) return;
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [navigation]);
  useEffect(() => {
    if (navigation) return;
    fetch("/api/me")
      .then((response) => (response.ok ? (response.json() as Promise<{ role: "office" | "client" | "Owner" }>) : Promise.reject()))
      .then((principal) => {
        setRole(principal.role === "client" ? "client" : "office");
        setIsOwner(principal.role === "Owner");
      })
      .catch(() => undefined);
  }, [navigation]);
  const items =
    navigation === "none"
      ? []
      : navigation === "client" || (navigation === undefined && role === "client")
        ? portalItems
        : isOwner
          ? [...adminCollections, ...ownerAdminCollections]
          : adminCollections;
  const currentPath = window.location.pathname;
  const navigationLink = (item: (typeof items)[number], className: string) => (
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
  const sidebarVisible = navigation !== "none" && wide !== false && !(wide === true && navigationOpen);
  return (
    <div className="min-h-screen">
      {sidebarVisible ? (
        <aside className="fixed inset-y-0 left-0 w-[256px] border-r border-[var(--color-border)] bg-[var(--color-sidebar)] pt-6">
          <strong className="flex h-6 items-center gap-2 px-5 text-base font-semibold">
            <Icon name="clients" className="size-6" />
            労務アシスト
          </strong>
          <p className="mt-6 px-5 text-[var(--color-muted-foreground)]">
            {navigation === "client" || (navigation === undefined && role === "client") ? "顧問先ポータル" : "社労士事務所"}
          </p>
          <nav className="mt-[17px] px-2">{items.map((item) => navigationLink(item, ""))}</nav>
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
          {wide !== true && navigation !== "none" ? (
            <span className="sr-only">{navigation === "client" || (navigation === undefined && role === "client") ? "顧問先ポータル" : "社労士事務所"}</span>
          ) : null}
          <span className="text-[var(--color-muted-foreground)]">{formatToday(new Date())}</span>
        </header>
        {navigation !== "none" && wide !== true && navigationOpen ? (
          <div role="dialog" className="fixed inset-0 z-20 bg-[var(--color-card)] p-5">
            <button aria-label="メニューを閉じる" type="button" onClick={() => setNavigationOpen(false)}>
              閉じる
            </button>
            <nav className="mt-5 space-y-2">{items.map((item) => navigationLink(item, "p-2"))}</nav>
          </div>
        ) : null}
        <div className="mx-auto max-w-[1100px] p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}
