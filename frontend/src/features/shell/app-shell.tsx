import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LogOut, Menu, PanelRightClose, PanelRightOpen, type LucideIcon } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import logo from "@/assets/ravancheck-logo.jpg.asset.json";
import { DashboardModal } from "@/features/dashboard/modal";

export interface ShellNavItem {
  title: string;
  icon: LucideIcon;
  to: string;
}
export interface ShellNavGroup {
  label: string;
  items: ShellNavItem[];
}
/**
 * Shared private application frame (right sidebar, header, mobile drawer) used by every role
 * shell. Each role passes its own navigation and header content; nothing here grants access.
 */
export function AppShell({
  home,
  brandCaption,
  footerCaption,
  navGroups,
  rootLabel,
  defaultTitle,
  sidebarExtra,
  onLogout,
  headerActions,
  account,
  previewBar,
  drawerDescription,
  mainId,
  overlays,
  children,
}: {
  /** Shell root path; its nav item is active only on an exact match. */
  home: string;
  brandCaption: string;
  footerCaption: string;
  navGroups: ShellNavGroup[];
  rootLabel: string;
  defaultTitle: string;
  sidebarExtra?: ReactNode;
  onLogout: () => void;
  headerActions?: ReactNode;
  account: ReactNode;
  previewBar?: ReactNode;
  drawerDescription: string;
  mainId: string;
  overlays?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [brandLogoFailed, setBrandLogoFailed] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname }).replace(/\/$/, "");
  const isActive = (to: string) =>
    to === home ? pathname === home : pathname === to || pathname.startsWith(`${to}/`);
  const current = navGroups.flatMap((g) => g.items).find((n) => n.to !== home && isActive(n.to));
  function sidebar(compact: boolean) {
    return (
      <>
        <Link to="/" className="dash-brand" aria-label="روانچک، صفحه اصلی">
          {brandLogoFailed ? (
            <span className="dash-brand-mark" aria-hidden="true">ر</span>
          ) : (
            <img src={logo.url} width={42} height={42} alt="" onError={() => setBrandLogoFailed(true)} />
          )}
          {!compact && (
            <div>
              <strong>
                روانچک<span className="text-primary">.</span>
              </strong>
              <small>{brandCaption}</small>
            </div>
          )}
        </Link>
        <div className="dash-nav-groups">
          {navGroups.map((group) => (
            <nav key={group.label} aria-label={group.label} className="dash-nav-group">
              {group.items.map(({ title, icon: Icon, to }) => (
                <Button
                  key={title}
                  asChild
                  variant="ghost"
                  className={`dash-nav-item ${isActive(to) ? "dash-nav-active" : ""}`}
                  title={compact ? title : undefined}
                >
                  {/* Paths come from each shell's fixed navigation list, never from CMS content. */}
                  <Link
                    to={to as "/dashboard"}
                    aria-label={title}
                    aria-current={isActive(to) ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon />
                    {!compact && <span>{title}</span>}
                  </Link>
                </Button>
              ))}
            </nav>
          ))}
        </div>
        <div className="dash-sidebar-bottom">
          {!compact && sidebarExtra}
          <Button
            variant="ghost"
            className="dash-nav-item"
            title="خروج از حساب"
            onClick={() => {
              setMobileOpen(false);
              onLogout();
            }}
          >
            <LogOut />
            {!compact && "خروج از حساب"}
          </Button>
          {!compact && <div className="dash-sidebar-caption">{footerCaption}</div>}
        </div>
      </>
    );
  }
  return (
    <div className={`dash-shell ${collapsed ? "dash-shell-collapsed" : ""}`}>
      <aside className="dash-sidebar">
        {sidebar(collapsed)}
        <Button
          variant="outline"
          size="icon"
          className="dash-collapse"
          aria-label={collapsed ? "گسترش منو" : "جمع کردن منو"}
          title={collapsed ? "گسترش منو" : "جمع کردن منو"}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <PanelRightOpen /> : <PanelRightClose />}
        </Button>
      </aside>
      <div className="dash-workspace">
        <header className="dash-header">
          <div className="flex items-center gap-3">
            <Button
              className="lg:hidden"
              variant="ghost"
              size="icon"
              aria-label="باز کردن منوی داشبورد"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <div className="dash-breadcrumb">
              <span>{rootLabel}</span>
              <span aria-hidden="true">/</span>
              <strong>{current?.title ?? defaultTitle}</strong>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {headerActions}
            {headerActions && <span className="dash-header-divider" />}
            {account}
          </div>
        </header>
        {previewBar}
        <main id={mainId} className="dash-main">
          {children}
        </main>
      </div>
      <DashboardModal
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        title="منوی روانچک"
        description={drawerDescription}
        drawer
      >
        <div className="dash-mobile-sidebar">{sidebar(false)}</div>
      </DashboardModal>
      {overlays}
      <Toaster dir="rtl" position="bottom-left" />
    </div>
  );
}
