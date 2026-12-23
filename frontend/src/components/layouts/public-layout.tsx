import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, Menu, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiConfig } from "@/config/api";
import approvedLogo from "@/assets/ravancheck-logo.jpg.asset.json";
import { usePublicContent } from "@/features/public/use-public-content";
import { ContentLink } from "@/features/content/links";
import { ContentImage } from "@/features/content/media";
import type { PublicContent } from "@/types/public";
import type { NavigationItem } from "@/types/content";

type Site = PublicContent["site"] | undefined;
// The approved logo is the bundled brand asset used whenever Django supplies no logo.
const fallbackLogo = { url: approvedLogo.url, alt: "نشان روانچک", width: 48, height: 48 };
function navigationGroups(items: NavigationItem[]) {
  return items.filter((item) => !item.parentId).map((parent) => ({
    parent,
    children: items.filter((item) => item.parentId === parent.id),
  }));
}

export function Brand({ site }: { site?: Site }) {
  const logo = site?.logo ?? fallbackLogo;
  return (
    <Link to="/" aria-label={site ? `${site.brandNameFa}، صفحه اصلی` : "صفحه اصلی"} className="flex items-center gap-3 shrink-0 min-w-0">
      <ContentImage
        media={{ ...logo, width: 48, height: 48 }}
        eager
        className="size-10 md:size-12 object-contain"
        fallback={<span className="text-ocean font-bold text-xs">{site?.brandNameFa || "روانچک"}</span>}
      />
      {site && (
        <div className="min-w-0">
          <div className="brand-name truncate">
            {site.brandNameFa}
            <span className="text-primary">.</span>
          </div>
          {site.tagline && <div className="brand-subtitle hidden truncate md:block">{site.tagline}</div>}
        </div>
      )}
    </Link>
  );
}
export const FALLBACK_NAV: NavigationItem[] = [
  { id: "fallback-home", label: "صفحه اصلی", destination: { type: "route", route: "home" }, order: 0, visible: true },
];
export function PublicLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const content = usePublicContent();
  const site = content.data?.site;
  // When live content is unavailable, keep a minimal fixed shell of real routes only.
  // Valid CMS content (including an intentionally empty menu) is always respected.
  const nav = site?.headerNavigation ?? (content.isError ? FALLBACK_NAV : []);
  const headerGroups = navigationGroups(nav);
  const footerGroups = navigationGroups(site?.footerNavigation ?? []);
  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-50 bg-card p-3"
        href="#main-content"
      >
        رفتن به محتوای اصلی
      </a>
      <header className="site-header">
        <div className="page-width flex h-full items-center justify-between gap-4">
          <Brand site={site} />
          <nav className="main-nav hidden items-center gap-10 lg:flex" aria-label="منوی اصلی">
            {headerGroups.map(({ parent, children }) => (
              <div key={parent.id} className="flex items-center gap-3">
                <ContentLink destination={parent.destination}>{parent.label}</ContentLink>
                {children.map((item) => <ContentLink key={item.id} destination={item.destination} className="text-sm text-muted-foreground">{item.label}</ContentLink>)}
              </div>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="brand"
              size="comfortable"
              className="max-md:px-4 max-md:text-xs"
            >
              <Link to="/login">
                ورود به روانچک <ArrowUpLeft />
              </Link>
            </Button>
            <Button
              className="lg:hidden"
              variant="ghost"
              size="icon"
              aria-label={menuOpen ? "بستن منو" : "باز کردن منو"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
      </header>
      {menuOpen && (
        <nav
          id="mobile-nav"
          className="main-nav flex flex-col gap-1 border-b bg-card px-6 pb-4 lg:hidden"
          aria-label="منوی موبایل"
        >
          {headerGroups.flatMap(({ parent, children }) => [parent, ...children]).map((item) => (
            <ContentLink key={item.id} destination={item.destination} onClick={() => setMenuOpen(false)} {...(item.parentId ? { className: "pr-6 text-sm text-muted-foreground" } : {})}>
              {item.label}
            </ContentLink>
          ))}
        </nav>
      )}
      {site?.announcements.map((a) => (
        <div key={a.id} className="border-b bg-surface-mint text-xs leading-6" role="note">
          <div className="page-width py-2 text-center">
            {a.title && <strong className="ml-2">{a.title}</strong>}
            {a.text}
            {a.link && (
              <ContentLink destination={a.link.destination} className="mr-2 text-primary">
                {a.link.label}
              </ContentLink>
            )}
          </div>
        </div>
      ))}
      <main id="main-content">{children}</main>
      <footer className="site-footer border-t">
        <div className="page-width flex flex-wrap items-center justify-between gap-6">
          {site && (
            <div className="flex flex-wrap items-center gap-5 min-w-0">
              <span className="font-bold text-ocean text-lg">{site.brandNameFa}</span>
              {site.footerTagline && <span>{site.footerTagline}</span>}
            </div>
          )}
          {site && (site.footerNavigation.length > 0 || site.social.length > 0) && (
            <nav aria-label="پیوندهای پانویس" className="flex flex-wrap items-center gap-4">
              {footerGroups.map(({ parent, children }) => (
                <div key={parent.id} className="flex flex-col gap-2">
                  <ContentLink destination={parent.destination}>{parent.label}</ContentLink>
                  {children.map((item) => <ContentLink key={item.id} destination={item.destination} className="text-sm text-muted-foreground">{item.label}</ContentLink>)}
                </div>
              ))}
              {site.social.map((item) => <ContentLink key={item.id} destination={item.destination}>{item.label}</ContentLink>)}
            </nav>
          )}
          {site?.contact.emails.map((email) => (
            <span key={email} dir="ltr">{email}</span>
          ))}
          {site?.contact.phones.map((phone) => (
            <span key={phone} dir="ltr">{phone}</span>
          ))}
          {site?.contact.supportPhone && <a href={`tel:${site.contact.supportPhone}`} dir="ltr">پشتیبانی: {site.contact.supportPhone}</a>}
          {site?.contact.businessHours.map((hours) => (
            <span key={hours.day}>{hours.day}: {hours.closed ? "تعطیل" : [hours.opens, hours.closes].filter(Boolean).join(" تا ")}</span>
          ))}
          {site?.footerNote && (
            <div className="flex items-center gap-4">
              <ShieldCheck className="size-4" />
              <span>{site.footerNote}</span>
            </div>
          )}
          {site?.copyright && <span className="w-full text-xs">{site.copyright}</span>}
          {apiConfig.useMocks && (
            <span className="preview-label">نسخه نمایشی · داده‌های نمونه</span>
          )}
        </div>
      </footer>
    </>
  );
}
