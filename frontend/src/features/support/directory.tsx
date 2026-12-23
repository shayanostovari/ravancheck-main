import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useAppScope } from "@/features/shell/scope";
import { LifeBuoy, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { number, Section } from "@/features/dashboard/shared";
import { PersianDate, PersianDateTime } from "@/features/subscriptions/components";
import { Crumbs, ListSkeleton, PageHeading, Pagination, QueryError } from "@/features/workspace/ui";
import type { SupportTicketQuery, SupportTicketStatus } from "@/types/support";
import { SUPPORT_STATUS_LABELS, SupportAnnouncements, SupportHelp, SupportStatus } from "./components";

const route = getRouteApi("/dashboard/support/");
export type SupportSearch = Omit<SupportTicketQuery, "search"> & { q: string };
export function SupportPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <SupportDirectoryScreen
      search={search}
      onSearch={(next) => navigate({ to: ".", search: (previous) => ({ ...previous, ...next }), replace: !("page" in next && Object.keys(next).length === 1) })}
    />
  );
}
/** Role-aware ticket directory; the hosting route owns the URL search state. */
export function SupportDirectoryScreen(props: { search: SupportSearch; onSearch: (next: Partial<SupportSearch>) => void }) {
  const { Gate } = useAppScope();
  return (
    <Gate label="پشتیبانی" requires="support">
      <SupportDirectory {...props} />
    </Gate>
  );
}
function SupportDirectory({ search, onSearch }: { search: SupportSearch; onSearch: (next: Partial<SupportSearch>) => void }) {
  const { home, paths, previewEmpty, support: { queries: supportQueries } } = useAppScope();
  const config = useQuery(supportQueries.configuration());
  const query = useQuery(
    supportQueries.tickets({
      search: search.q,
      status: search.status,
      category: search.category,
      from: search.from,
      to: search.to,
      sort: search.sort,
      page: search.page,
    }),
  );
  const set = (next: Partial<SupportSearch>) => onSearch({ page: 1, ...next });
  const clear = () => set({ q: "", status: "all", category: "", from: "", to: "" });
  const empty = previewEmpty;
  const items = empty ? [] : (query.data?.items ?? []);
  const filtered = !!(search.q || search.category || search.status !== "all" || search.from || search.to);
  const canCreate = config.data?.capabilities.canCreateTicket ?? false;
  const summary = config.data?.summary;
  return (
    <>
      <Crumbs items={[home, { label: "پشتیبانی" }]} />
      <PageHeading
        eyebrow="حساب کاربری"
        title="پشتیبانی"
        description={config.data?.content.description ?? undefined}
        actions={
          canCreate ? (
            <Button asChild>
              <Link to={paths.supportNew as "/dashboard/support/new"}>
                <Plus />
                ثبت تیکت جدید
              </Link>
            </Button>
          ) : (
            <Button disabled title={config.data?.capabilities.createRestrictionReason ?? undefined}>
              <Plus />
              ثبت تیکت جدید
            </Button>
          )
        }
      />
      {config.data && !canCreate && config.data.capabilities.createRestrictionReason && (
        <p className="text-xs text-muted-foreground mb-4">{config.data.capabilities.createRestrictionReason}</p>
      )}
      {config.data && <SupportAnnouncements content={config.data.content} />}
      {summary && !empty && (
        <div className="sup-summary">
          {(
            [
              ["کل تیکت‌ها", summary.total],
              ["تیکت‌های باز", summary.open],
              ["در انتظار پاسخ", summary.awaitingSupport],
              ["تیکت‌های بسته‌شده", summary.closed],
            ] as const
          ).map(([label, value]) =>
            value === null ? null : (
              <div key={label} className="ws-card sup-stat">
                <span>{label}</span>
                <strong>{number(value)}</strong>
              </div>
            ),
          )}
        </div>
      )}
      <div className="sup-layout sup-layout-stack">
        <Section title="تیکت‌های شما">
          <div className="ws-filters">
            <div className="ws-filter-fields">
              <div className="dash-search ws-search">
                <Search className="size-4" />
                <Input value={search.q} onChange={(e) => set({ q: e.target.value })} aria-label="جستجوی موضوع یا شماره تیکت" placeholder="موضوع یا شماره تیکت…" />
              </div>
              <label className="ws-inline-label">
                <span>وضعیت</span>
                <select className="ws-select" value={search.status} onChange={(e) => set({ status: e.target.value as typeof search.status })}>
                  <option value="all">همه وضعیت‌ها</option>
                  {(Object.keys(SUPPORT_STATUS_LABELS) as SupportTicketStatus[]).map((s) => (
                    <option key={s} value={s}>{SUPPORT_STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </label>
              <label className="ws-inline-label">
                <span>دسته‌بندی</span>
                <select className="ws-select" value={search.category} onChange={(e) => set({ category: e.target.value })}>
                  <option value="">همه دسته‌ها</option>
                  {config.data?.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </label>
              <label className="ws-inline-label">
                <span>از تاریخ</span>
                <input type="date" className="ws-select" value={search.from} onChange={(e) => set({ from: e.target.value })} />
              </label>
              <label className="ws-inline-label">
                <span>تا تاریخ</span>
                <input type="date" className="ws-select" value={search.to} onChange={(e) => set({ to: e.target.value })} />
              </label>
              <label className="ws-inline-label">
                <span>مرتب‌سازی</span>
                <select className="ws-select" value={search.sort} onChange={(e) => set({ sort: e.target.value as typeof search.sort })}>
                  <option value="recent">جدیدترین</option>
                  <option value="oldest">قدیمی‌ترین</option>
                  <option value="updated">آخرین به‌روزرسانی</option>
                </select>
              </label>
              {filtered && (
                <Button variant="ghost" size="sm" onClick={clear}>
                  <X />
                  پاک کردن فیلترها
                </Button>
              )}
            </div>
          </div>
          {query.isPending ? (
            <ListSkeleton rows={4} />
          ) : query.isError || !query.data ? (
            <QueryError error={query.error} onRetry={() => query.refetch()} />
          ) : !items.length ? (
            <div className="dash-empty">
              <LifeBuoy className="size-7 text-primary" />
              <p>{filtered ? "تیکتی با این فیلترها پیدا نشد." : "تاکنون تیکتی ثبت نکرده‌اید."}</p>
              {filtered && <Button variant="link" onClick={clear}>پاک کردن فیلترها</Button>}
            </div>
          ) : (
            <>
              <div className="dash-table-wrap ws-desktop-only">
                <table className="dash-table ws-table" aria-label="تیکت‌های پشتیبانی">
                  <thead>
                    <tr>
                      <th>شماره تیکت</th>
                      <th>موضوع</th>
                      <th>دسته‌بندی</th>
                      <th>تاریخ ثبت</th>
                      <th>آخرین پاسخ</th>
                      <th>وضعیت</th>
                      <th>عملیات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((t) => (
                      <tr key={t.id}>
                        <td><bdi dir="ltr" className="sub-identifier">{t.reference}</bdi></td>
                        <td className="sup-subject">{t.subject}</td>
                        <td>{t.categoryTitle}</td>
                        <td><PersianDate value={t.createdAt} /></td>
                        <td><PersianDateTime value={t.lastReplyAt} /></td>
                        <td><SupportStatus ticket={t} /></td>
                        <td>
                          <Button asChild variant="ghost" size="sm">
                            <Link to={paths.supportTicket as "/dashboard/support/$id"} params={{ id: t.id }}>مشاهده تیکت</Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ws-mobile-list">
                {items.map((t) => (
                  <article key={t.id} className="ws-card sup-mobile-card">
                    <div className="flex items-start justify-between gap-3">
                      <strong className="min-w-0 break-words">{t.subject}</strong>
                      <SupportStatus ticket={t} />
                    </div>
                    <small><bdi dir="ltr">{t.reference}</bdi> · {t.categoryTitle} · <PersianDate value={t.createdAt} /></small>
                    <Button asChild variant="outline" size="sm">
                      <Link to={paths.supportTicket as "/dashboard/support/$id"} params={{ id: t.id }}>مشاهده تیکت</Link>
                    </Button>
                  </article>
                ))}
              </div>
              <Pagination page={query.data.page} pageSize={query.data.pageSize} total={query.data.total} noun="تیکت" onChange={(page) => onSearch({ page })} />
            </>
          )}
        </Section>
        {config.data && <SupportHelp content={config.data.content} />}
      </div>
    </>
  );
}
