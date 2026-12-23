import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDashboard } from "@/features/dashboard/context";
import { InitialAvatar, number, Section } from "@/features/dashboard/shared";
import {
  dateTime,
  ListSkeleton,
  PageHeading,
  Pagination,
  QueryError,
  ScenarioGate,
} from "@/features/workspace/ui";
import { resultQueries } from "@/services/results-api";
import type { ResultRow, ResultStatus } from "@/types/results";
import { AnalysisStatusIndicator, PdfDownloadAction, STATUS_LABELS } from "./components";

const route = getRouteApi("/dashboard/results/");
export function ResultsDirectoryPage() {
  return (
    <ScenarioGate label="نتایج و تحلیل‌ها" requires="results">
      <Directory />
    </ScenarioGate>
  );
}
function Actions({ r }: { r: ResultRow }) {
  return (
    <div className="ws-row-actions">
      {r.capabilities.canViewReport ? (
        <Button asChild variant="ghost" size="sm" className="text-primary">
          <Link to="/dashboard/results/$id" params={{ id: r.id }}>
            مشاهده نتیجه و پاسخ‌ها
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="sm" disabled title={r.restrictionReason ?? undefined}>
          مشاهده نتیجه
        </Button>
      )}
      {r.capabilities.canViewPatient && (
        <Button asChild variant="ghost" size="sm">
          <Link
            to="/dashboard/patients/$id"
            params={{ id: r.patientId }}
            search={{ tab: "history" }}
          >
            مشاهده پرونده مراجع
          </Link>
        </Button>
      )}
    </div>
  );
}
function Directory() {
  const s = route.useSearch();
  const navigate = route.useNavigate();
  const { state } = useDashboard();
  const query = useQuery(
    resultQueries.list({
      search: s.q,
      assessment: s.assessment,
      patient: s.patient,
      status: s.status,
      from: s.from,
      to: s.to,
      sort: s.sort,
      page: s.page,
    }),
  );
  const set = (next: Partial<typeof s>) =>
    navigate({ to: ".", search: (p) => ({ ...p, page: 1, ...next }), replace: true });
  const empty = state === "empty";
  const items = empty ? [] : (query.data?.items ?? []);
  const sum = query.data?.summary;
  const filtered = !!(s.q || s.assessment || s.patient || s.status !== "all" || s.from || s.to);
  const stat = (label: string, v: number | null | undefined, Icon: typeof Search) => (
    <div className="dash-stat">
      <div className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className="dash-stat-icon">
          <Icon className="size-5" />
        </span>
      </div>
      <div className="dash-stat-value">{empty ? number(0) : number(v ?? null)}</div>
    </div>
  );
  const restricted = items.find((r) => r.restrictionReason)?.restrictionReason;
  return (
    <>
      <PageHeading
        eyebrow="ارزیابی‌ها"
        title="نتایج و تحلیل‌ها"
        description="مشاهده و مدیریت نتایج آزمون‌های تکمیل‌شده مراجعین"
      />
      <div className="dash-stats">
        {stat("کل آزمون‌های تکمیل‌شده", sum?.completed, ClipboardCheck)}
        {stat("تحلیل‌های آماده", sum?.ready, CheckCircle2)}
        {stat("تحلیل‌های در حال پردازش", sum?.processing, Loader2)}
        {stat("تحلیل‌های ناموفق", sum?.failed, AlertTriangle)}
      </div>
      <Section title="فهرست نتایج">
        <div className="ws-filters">
          <div className="ws-filter-fields">
            <div className="dash-search ws-search">
              <Search className="size-4" />
              <Input
                value={s.q}
                onChange={(e) => set({ q: e.target.value })}
                aria-label="جستجوی نام مراجع، آزمون یا کد پرونده"
                placeholder="نام مراجع، آزمون یا کد پرونده…"
              />
            </div>
            <label className="ws-inline-label">
              <span>آزمون</span>
              <select
                className="ws-select"
                value={s.assessment}
                onChange={(e) => set({ assessment: e.target.value })}
              >
                <option value="">همه آزمون‌ها</option>
                {query.data?.filters.assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ws-inline-label">
              <span>مراجع</span>
              <select
                className="ws-select"
                value={s.patient}
                onChange={(e) => set({ patient: e.target.value })}
              >
                <option value="">همه مراجعین</option>
                {query.data?.filters.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ws-inline-label">
              <span>وضعیت تحلیل</span>
              <select
                className="ws-select"
                value={s.status}
                onChange={(e) => set({ status: e.target.value as "all" | ResultStatus })}
              >
                <option value="all">همه</option>
                {(Object.keys(STATUS_LABELS) as ResultStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="ws-inline-label">
              <span>از تاریخ</span>
              <input
                type="date"
                className="ws-select"
                value={s.from}
                onChange={(e) => set({ from: e.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>تا تاریخ</span>
              <input
                type="date"
                className="ws-select"
                value={s.to}
                onChange={(e) => set({ to: e.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>مرتب‌سازی</span>
              <select
                className="ws-select"
                value={s.sort}
                onChange={(e) => set({ sort: e.target.value as typeof s.sort })}
              >
                <option value="recent">جدیدترین</option>
                <option value="oldest">قدیمی‌ترین</option>
                <option value="patient">نام مراجع</option>
              </select>
            </label>
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  set({ q: "", assessment: "", patient: "", status: "all", from: "", to: "" })
                }
              >
                <X />
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        </div>
        {query.isPending ? (
          <ListSkeleton />
        ) : query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : !items.length ? (
          <div className="dash-empty">
            <ClipboardCheck className="size-7 text-primary" />
            <p>
              {filtered
                ? "نتیجه‌ای با این فیلترها پیدا نشد."
                : "هنوز آزمون تکمیل‌شده‌ای ثبت نشده است. نتایج پس از تکمیل آزمون توسط مراجع در این بخش نمایش داده می‌شود."}
            </p>
          </div>
        ) : (
          <>
            {restricted && <p className="ws-restricted mx-5 mb-3">{restricted}</p>}
            <div className="dash-table-wrap ws-desktop-only">
              <table className="dash-table ws-table" aria-label="نتایج و تحلیل‌ها">
                <thead>
                  <tr>
                    <th>نام مراجع</th>
                    <th>نام آزمون</th>
                    <th>تاریخ تکمیل</th>
                    <th>وضعیت تحلیل</th>
                    <th>نوع نتیجه</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="rp-person">
                          <InitialAvatar initials={r.patientInitials} small />
                          <div className="min-w-0">
                            <strong>{r.patientName}</strong>
                            {r.patientCode && (
                              <small>
                                <bdi>{r.patientCode}</bdi>
                              </small>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        {r.assessmentName}
                        <small className="block text-muted-foreground">
                          <bdi dir="ltr">{r.assessmentCode}</bdi>
                        </small>
                      </td>
                      <td>{dateTime(r.completedAt)}</td>
                      <td>
                        {r.restrictionReason ? (
                          <AnalysisStatusIndicator status="restricted" />
                        ) : (
                          <AnalysisStatusIndicator status={r.analysisStatus} />
                        )}
                      </td>
                      <td>{r.resultTypeLabel ?? "—"}</td>
                      <td>
                        <Actions r={r} />
                        {r.capabilities.canDownloadPdf && (
                          <PdfDownloadAction id={r.id} allowed compact />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ws-mobile-list">
              {items.map((r) => (
                <article key={r.id} className="ws-mobile-card">
                  <div className="rp-person">
                    <InitialAvatar initials={r.patientInitials} small />
                    <div className="min-w-0">
                      <strong>{r.patientName}</strong>
                      <small>
                        {r.assessmentName} · {dateTime(r.completedAt)}
                      </small>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {r.restrictionReason ? (
                      <AnalysisStatusIndicator status="restricted" />
                    ) : (
                      <AnalysisStatusIndicator status={r.analysisStatus} />
                    )}
                    {r.resultTypeLabel && (
                      <span className="text-muted-foreground">{r.resultTypeLabel}</span>
                    )}
                  </div>
                  <Actions r={r} />
                </article>
              ))}
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              noun="نتیجه"
              onChange={(page) => navigate({ to: ".", search: (p) => ({ ...p, page }) })}
            />
          </>
        )}
      </Section>
    </>
  );
}
