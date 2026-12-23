import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ReceiptText, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DashboardModal } from "@/features/dashboard/modal";
import { useDashboard } from "@/features/dashboard/context";
import { Section } from "@/features/dashboard/shared";
import {
  Crumbs,
  ListSkeleton,
  PageHeading,
  Pagination,
  ScenarioGate,
} from "@/features/workspace/ui";
import { subscriptionQueries } from "@/services/subscription-api";
import type { Transaction, TransactionStatus } from "@/types/subscription";
import {
  FinancialErrorState,
  MoneyText,
  PersianDateTime,
  TransactionStatusIndicator,
} from "./components";

const route = getRouteApi("/dashboard/transactions/");
const verificationLabels = {
  verified: "تأییدشده",
  pending: "در انتظار تأیید",
  failed: "تأیید نشده",
  cancelled: "لغوشده",
} as const;
export function TransactionsPage() {
  return (
    <ScenarioGate label="تاریخچه تراکنش‌ها">
      <Transactions />
    </ScenarioGate>
  );
}
function Transactions() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { state } = useDashboard();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const query = useQuery(
    subscriptionQueries.transactions({
      search: search.q,
      status: search.status,
      plan: search.plan,
      from: search.from,
      to: search.to,
      sort: search.sort,
      page: search.page,
    }),
  );
  const set = (next: Partial<typeof search>) =>
    navigate({ to: ".", search: (previous) => ({ ...previous, page: 1, ...next }), replace: true });
  const empty = state === "empty";
  const items = empty ? [] : (query.data?.items ?? []);
  const filtered = !!(
    search.q ||
    search.plan ||
    search.status !== "all" ||
    search.from ||
    search.to
  );
  return (
    <>
      <Crumbs items={[{ label: "داشبورد", to: "/dashboard" }, { label: "تاریخچه تراکنش‌ها" }]} />
      <PageHeading
        eyebrow="امور مالی"
        title="تاریخچه تراکنش‌ها"
        description="مشاهده سوابق خرید و وضعیت پرداخت‌های شما در روانچک"
      />
      <Section title="سوابق پرداخت">
        <div className="ws-filters">
          <div className="ws-filter-fields">
            <div className="dash-search ws-search">
              <Search className="size-4" />
              <Input
                value={search.q}
                onChange={(event) => set({ q: event.target.value })}
                aria-label="جستجوی شماره یا مرجع تراکنش"
                placeholder="شماره یا مرجع تراکنش…"
              />
            </div>
            <label className="ws-inline-label">
              <span>وضعیت</span>
              <select
                className="ws-select"
                value={search.status}
                onChange={(event) => set({ status: event.target.value as typeof search.status })}
              >
                <option value="all">همه وضعیت‌ها</option>
                {(
                  Object.keys({
                    success: 1,
                    failed: 1,
                    pending: 1,
                    cancelled: 1,
                  }) as TransactionStatus[]
                ).map((status) => (
                  <option key={status} value={status}>
                    {
                      {
                        success: "موفق",
                        failed: "ناموفق",
                        pending: "در انتظار تأیید",
                        cancelled: "لغوشده",
                      }[status]
                    }
                  </option>
                ))}
              </select>
            </label>
            <label className="ws-inline-label">
              <span>اشتراک</span>
              <select
                className="ws-select"
                value={search.plan}
                onChange={(event) => set({ plan: event.target.value })}
              >
                <option value="">همه اشتراک‌ها</option>
                {query.data?.filters.plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ws-inline-label">
              <span>از تاریخ</span>
              <input
                type="date"
                className="ws-select"
                value={search.from}
                onChange={(event) => set({ from: event.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>تا تاریخ</span>
              <input
                type="date"
                className="ws-select"
                value={search.to}
                onChange={(event) => set({ to: event.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>مرتب‌سازی</span>
              <select
                className="ws-select"
                value={search.sort}
                onChange={(event) => set({ sort: event.target.value as typeof search.sort })}
              >
                <option value="recent">جدیدترین</option>
                <option value="oldest">قدیمی‌ترین</option>
                <option value="amountAsc">کمترین مبلغ</option>
                <option value="amountDesc">بیشترین مبلغ</option>
              </select>
            </label>
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => set({ q: "", status: "all", plan: "", from: "", to: "" })}
              >
                <X />
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        </div>
        {query.isPending ? (
          <ListSkeleton rows={5} />
        ) : query.isError || !query.data ? (
          <FinancialErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : !items.length ? (
          <div className="dash-empty">
            <ReceiptText className="size-7 text-primary" />
            <p>
              {filtered
                ? "تراکنشی با این فیلترها پیدا نشد."
                : "تاکنون تراکنشی برای این حساب ثبت نشده است."}
            </p>
            {filtered && (
              <Button
                variant="link"
                onClick={() => set({ q: "", status: "all", plan: "", from: "", to: "" })}
              >
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="dash-table-wrap ws-desktop-only">
              <table className="dash-table ws-table sub-transaction-table" aria-label="تاریخچه تراکنش‌ها">
                <thead>
                  <tr>
                    <th>شماره تراکنش</th>
                    <th>نام اشتراک</th>
                    <th>تاریخ پرداخت</th>
                    <th>مبلغ اولیه</th>
                    <th>مبلغ تخفیف</th>
                    <th>مبلغ پرداختی</th>
                    <th>وضعیت</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <bdi dir="ltr" className="sub-identifier">
                          {item.id}
                        </bdi>
                      </td>
                      <td>{item.planName}</td>
                      <td>
                        <PersianDateTime value={item.paidAt} />
                      </td>
                      <td>
                        <MoneyText value={item.originalAmount} />
                      </td>
                      <td>
                        <MoneyText value={item.discountAmount} />
                      </td>
                      <td>
                        <MoneyText value={item.finalAmount} />
                      </td>
                      <td>
                        <TransactionStatusIndicator status={item.status} />
                      </td>
                      <td>
                        <Button variant="ghost" size="sm" onClick={() => setSelectedId(item.id)}>
                          جزئیات
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ws-mobile-list">
              {items.map((item) => (
                <TransactionMobileCard
                  key={item.id}
                  item={item}
                  onDetails={() => setSelectedId(item.id)}
                />
              ))}
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              noun="تراکنش"
              onChange={(page) =>
                navigate({ to: ".", search: (previous) => ({ ...previous, page }) })
              }
            />
          </>
        )}
      </Section>
      <p className="sub-transaction-note">
        اطلاعات این فهرست در حالت نمایش ساختگی است. صدور فاکتور یا رسید در مرورگر انجام نمی‌شود و
        هیچ اطلاعات کارت بانکی نمایش داده نمی‌شود.
      </p>
      {selectedId && (
        <TransactionDetailsDialog id={selectedId} onClose={() => setSelectedId(null)} />
      )}
    </>
  );
}
function TransactionMobileCard({ item, onDetails }: { item: Transaction; onDetails: () => void }) {
  return (
    <article className="ws-mobile-card sub-transaction-mobile">
      <div className="flex items-start justify-between gap-3">
        <div>
          <strong>{item.planName}</strong>
          <bdi dir="ltr" className="sub-identifier">
            {item.id}
          </bdi>
        </div>
        <TransactionStatusIndicator status={item.status} />
      </div>
      <dl>
        <div>
          <dt>تاریخ</dt>
          <dd>
            <PersianDateTime value={item.paidAt} />
          </dd>
        </div>
        <div>
          <dt>مبلغ پرداختی</dt>
          <dd>
            <MoneyText value={item.finalAmount} />
          </dd>
        </div>
      </dl>
      <Button variant="outline" size="sm" onClick={onDetails}>
        مشاهده جزئیات
      </Button>
    </article>
  );
}
function TransactionDetailsDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useQuery(subscriptionQueries.transaction(id));
  return (
    <DashboardModal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="جزئیات تراکنش"
      description="اطلاعات نمایشی ثبت‌شده برای این تراکنش؛ هیچ رسید یا سند مالی واقعی صادر نشده است."
    >
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError || !query.data ? (
        <FinancialErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="sub-transaction-details">
          <div className="sub-transaction-detail-status">
            <TransactionStatusIndicator status={query.data.status} />
            <strong>{query.data.planName}</strong>
          </div>
          <dl>
            <div>
              <dt>شناسه تراکنش</dt>
              <dd>
                <bdi dir="ltr">{query.data.id}</bdi>
              </dd>
            </div>
            <div>
              <dt>شناسه سفارش</dt>
              <dd>
                <bdi dir="ltr">{query.data.orderId}</bdi>
              </dd>
            </div>
            <div>
              <dt>مرجع پرداخت</dt>
              <dd>
                <bdi dir="ltr">{query.data.paymentReference ?? "—"}</bdi>
              </dd>
            </div>
            <div>
              <dt>شماره پیگیری</dt>
              <dd>
                <bdi dir="ltr">{query.data.trackingNumber ?? "—"}</bdi>
              </dd>
            </div>
            <div>
              <dt>مبلغ اولیه</dt>
              <dd>
                <MoneyText value={query.data.originalAmount} />
              </dd>
            </div>
            <div>
              <dt>مبلغ تخفیف</dt>
              <dd>
                <MoneyText value={query.data.discountAmount} />
              </dd>
            </div>
            <div>
              <dt>مبلغ نهایی</dt>
              <dd>
                <MoneyText value={query.data.finalAmount} />
              </dd>
            </div>
            <div>
              <dt>تاریخ پرداخت</dt>
              <dd>
                <PersianDateTime value={query.data.paidAt} />
              </dd>
            </div>
            <div>
              <dt>وضعیت تأیید</dt>
              <dd>{verificationLabels[query.data.verificationStatus]}</dd>
            </div>
          </dl>
          <Button variant="outline" className="w-full" onClick={onClose}>
            بستن
          </Button>
        </div>
      )}
    </DashboardModal>
  );
}
