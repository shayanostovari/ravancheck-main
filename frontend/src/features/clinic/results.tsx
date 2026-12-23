import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InitialAvatar, Section } from "@/features/dashboard/shared";
import { ComparisonView } from "@/features/results/compare";
import {
  AnalysisStatusIndicator,
  PdfDownloadAction,
  STATUS_LABELS,
} from "@/features/results/components";
import { ReportScreen } from "@/features/results/report";
import {
  Crumbs,
  dateTime,
  ListSkeleton,
  PageHeading,
  PageSkeleton,
  Pagination,
  QueryError,
} from "@/features/workspace/ui";
import { clinicQueries } from "@/services/clinic-api";
import type { ClinicAssessmentResult, ClinicResultQuery } from "@/types/clinic";
import type { ResultStatus } from "@/types/results";
import { useClinic } from "./context";
import { resultSearch } from "./search";
import {
  ClearFilters,
  ClinicEmptyState,
  ClinicGate,
  ClinicPermissionState,
  DateRange,
  PsychologistFilter,
  ReadOnlyBadge,
  SearchBox,
  SelectFilter,
  StatCard,
} from "./ui";

const listRoute = getRouteApi("/clinic/results/");
const reportRoute = getRouteApi("/clinic/results/$id");
const compareRoute = getRouteApi("/clinic/patients/$id_/compare");
export const DEFAULT_RESULT_QUERY = resultSearch({});

function Actions({ r, hidePatient }: { r: ClinicAssessmentResult; hidePatient: boolean }) {
  return (
    <div className="ws-row-actions">
      {r.capabilities.canViewReport ? (
        <Button asChild variant="ghost" size="sm" className="text-primary">
          <Link to="/clinic/results/$id" params={{ id: r.id }}>
            مشاهده نتیجه
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="sm" disabled title={r.restrictionReason ?? undefined}>
          مشاهده نتیجه
        </Button>
      )}
      {!hidePatient && r.capabilities.canViewPatient && (
        <Button asChild variant="ghost" size="sm">
          <Link to="/clinic/patients/$id" params={{ id: r.patientId }} search={{ tab: "history" }}>
            مشاهده پرونده مراجع
          </Link>
        </Button>
      )}
      {/* PDF is offered only when Django explicitly allows it for this result. */}
      {r.capabilities.canDownloadPdf && <PdfDownloadAction id={r.id} allowed compact />}
    </div>
  );
}
const analysis = (r: ClinicAssessmentResult) => (
  <AnalysisStatusIndicator status={r.restrictionReason ? "restricted" : r.analysisStatus} />
);
export function ClinicResultsTable({
  q,
  onChange,
  fixedPsychologist,
  fixedPatient,
  title = "فهرست نتایج",
}: {
  q: ClinicResultQuery;
  onChange: (next: Partial<ClinicResultQuery>) => void;
  fixedPsychologist?: string | undefined;
  fixedPatient?: string | undefined;
  title?: string;
}) {
  const query = useQuery(
    clinicQueries.results({
      ...q,
      psychologist: fixedPsychologist ?? q.psychologist,
      patient: fixedPatient ?? q.patient,
    }),
  );
  const set = (next: Partial<ClinicResultQuery>) => onChange({ page: 1, ...next });
  const filtered = !!(
    q.search ||
    q.status !== "all" ||
    q.assessment ||
    q.from ||
    q.to ||
    (!fixedPsychologist && q.psychologist) ||
    (!fixedPatient && q.patient)
  );
  const clear = () =>
    set({
      search: "",
      status: "all",
      assessment: "",
      from: "",
      to: "",
      psychologist: "",
      patient: "",
    });
  const items = query.data?.items ?? [];
  const f = query.data?.filters;
  const restricted = items.find((r) => r.restrictionReason)?.restrictionReason;
  return (
    <Section title={title} action={<ReadOnlyBadge />}>
      <div className="ws-filters">
        <div className="ws-filter-fields">
          <SearchBox
            value={q.search}
            onChange={(search) => set({ search })}
            label="جستجوی نام مراجع، آزمون یا کد پرونده"
            placeholder="نام مراجع، آزمون یا کد پرونده…"
          />
          {!fixedPsychologist && (
            <PsychologistFilter
              value={q.psychologist}
              onChange={(psychologist) => set({ psychologist })}
              options={f?.psychologists ?? []}
            />
          )}
          {!fixedPatient && !!f?.patients.length && (
            <SelectFilter
              label="مراجع"
              value={q.patient}
              onChange={(patient) => set({ patient })}
              all="همه مراجعین"
              options={f.patients.map((p) => [p.id, p.name] as const)}
            />
          )}
          {!!f?.assessments.length && (
            <SelectFilter
              label="آزمون"
              value={q.assessment}
              onChange={(assessment) => set({ assessment })}
              all="همه آزمون‌ها"
              options={f.assessments.map((a) => [a.id, a.name] as const)}
            />
          )}
          <SelectFilter
            label="وضعیت تحلیل"
            value={q.status}
            onChange={(status) => set({ status: status as ClinicResultQuery["status"] })}
            options={[
              ["all", "همه"],
              ...(Object.keys(STATUS_LABELS) as ResultStatus[]).map(
                (k) => [k, STATUS_LABELS[k]] as const,
              ),
            ]}
          />
          <DateRange from={q.from} to={q.to} onChange={set} />
          <SelectFilter
            label="مرتب‌سازی"
            value={q.sort}
            onChange={(sort) => set({ sort: sort as ClinicResultQuery["sort"] })}
            options={[
              ["recent", "جدیدترین"],
              ["oldest", "قدیمی‌ترین"],
              ["patient", "نام مراجع"],
            ]}
          />
          {filtered && <ClearFilters onClear={clear} />}
        </div>
      </div>
      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : !items.length ? (
        <ClinicEmptyState icon={ClipboardCheck}>
          {filtered
            ? "نتیجه‌ای با این فیلترها پیدا نشد."
            : "هنوز آزمون تکمیل‌شده‌ای در این محدوده ثبت نشده است."}
        </ClinicEmptyState>
      ) : (
        <>
          {restricted && <p className="ws-restricted mx-5 mb-3">{restricted}</p>}
          <div className="dash-table-wrap ws-desktop-only">
            <table className="dash-table ws-table" aria-label="نتایج و تحلیل‌های کلینیک">
              <thead>
                <tr>
                  {!fixedPatient && <th scope="col">نام مراجع</th>}
                  {!fixedPsychologist && <th scope="col">روان‌شناس مسئول</th>}
                  <th scope="col">نام آزمون</th>
                  <th scope="col">تاریخ تکمیل</th>
                  <th scope="col">وضعیت تحلیل</th>
                  <th scope="col">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    {!fixedPatient && (
                      <td>
                        <div className="rp-person">
                          <InitialAvatar initials={r.patientInitials} small />
                          <div className="min-w-0">
                            <strong>{r.patientName}</strong>
                            <small>
                              <bdi>{r.patientCode}</bdi>
                            </small>
                          </div>
                        </div>
                      </td>
                    )}
                    {!fixedPsychologist && <td>{r.psychologist.name}</td>}
                    <td>
                      {r.assessmentName}
                      <small className="block text-muted-foreground">
                        <bdi dir="ltr">{r.assessmentCode}</bdi>
                      </small>
                    </td>
                    <td>{dateTime(r.completedAt)}</td>
                    <td>{analysis(r)}</td>
                    <td>
                      <Actions r={r} hidePatient={!!fixedPatient} />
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
                    <strong>{fixedPatient ? r.assessmentName : r.patientName}</strong>
                    <small>
                      {fixedPatient ? "" : `${r.assessmentName} · `}
                      {dateTime(r.completedAt)}
                    </small>
                    {!fixedPsychologist && <small>روان‌شناس مسئول: {r.psychologist.name}</small>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">{analysis(r)}</div>
                <Actions r={r} hidePatient={!!fixedPatient} />
              </article>
            ))}
          </div>
          <Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            noun="نتیجه"
            onChange={(page) => onChange({ page })}
          />
        </>
      )}
    </Section>
  );
}
export function EmbeddedResults(props: { fixedPsychologist?: string | undefined; title?: string }) {
  const [q, setQ] = useState(DEFAULT_RESULT_QUERY);
  return <ClinicResultsTable q={q} onChange={(n) => setQ((p) => ({ ...p, ...n }))} {...props} />;
}
export function ClinicResultsPage() {
  return (
    <ClinicGate label="نتایج و تحلیل‌های کلینیک" requires="canViewResults">
      <Results />
    </ClinicGate>
  );
}
function Results() {
  const q = listRoute.useSearch();
  const navigate = listRoute.useNavigate();
  const { overview } = useClinic();
  const summary = useQuery(clinicQueries.results(q)).data?.summary;
  return (
    <>
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="نتایج و تحلیل‌های کلینیک"
        description={
          overview.content.pageDescriptions.results ??
          "نتایج آزمون‌های تکمیل‌شده مراجعین روان‌شناسان کلینیک، فقط برای مشاهده."
        }
      />
      <div className="dash-stats">
        <StatCard
          label="کل آزمون‌های تکمیل‌شده"
          value={summary?.completed ?? null}
          icon={ClipboardCheck}
        />
        <StatCard label="تحلیل‌های آماده" value={summary?.ready ?? null} icon={CheckCircle2} />
        <StatCard
          label="تحلیل‌های در حال پردازش"
          value={summary?.processing ?? null}
          icon={Loader2}
        />
        <StatCard label="تحلیل‌های ناموفق" value={summary?.failed ?? null} icon={AlertTriangle} />
      </div>
      <ClinicResultsTable
        q={q}
        onChange={(next) =>
          navigate({
            to: ".",
            search: (p) => ({ ...p, ...next }),
            replace: !("page" in next && Object.keys(next).length === 1),
          })
        }
      />
    </>
  );
}
/** Clinic report viewer: the same Phase 3 renderer, fed by the clinic-scoped results host. */
export function ClinicReportPage() {
  const { id } = reportRoute.useParams();
  const search = reportRoute.useSearch();
  const navigate = reportRoute.useNavigate();
  return (
    <ClinicGate label="گزارش تحلیل" requires="canViewReports">
      <ReportScreen
        id={id}
        search={search}
        onSearch={(next, replace = true) =>
          navigate({ to: ".", search: (p) => ({ ...p, ...next }), replace })
        }
      />
    </ClinicGate>
  );
}
export function ClinicComparePage() {
  return (
    <ClinicGate label="مقایسه نتایج" requires="canCompareResults">
      <Compare />
    </ClinicGate>
  );
}
function Compare() {
  const { id } = compareRoute.useParams();
  const s = compareRoute.useSearch();
  const navigate = compareRoute.useNavigate();
  const patient = useQuery(clinicQueries.patient(id));
  if (patient.isPending) return <PageSkeleton label="مقایسه نتایج" />;
  const crumbs = (
    <Crumbs
      items={[
        { label: "مراجعین کلینیک", to: "/clinic/patients" },
        ...(patient.data
          ? [
              {
                label: `${patient.data.firstName} ${patient.data.lastName}`,
                to: `/clinic/patients/${id}`,
              },
            ]
          : []),
        { label: "مقایسه نتایج" },
      ]}
    />
  );
  if (patient.isError)
    return (
      <>
        {crumbs}
        <Section title="مقایسه نتایج">
          <QueryError error={patient.error} onRetry={() => patient.refetch()} />
        </Section>
      </>
    );
  // The per-record capability from Django decides, in addition to the clinic-wide one.
  if (!patient.data.capabilities.canCompareResults)
    return (
      <ClinicPermissionState
        title="مقایسه نتایج برای این پرونده فعال نیست"
        message="دسترسی به مقایسه نتایج این پرونده از سوی سرویس روانچک برای حساب شما فراهم نشده است."
      >
        <Button asChild variant="outline">
          <Link to="/clinic/patients/$id" params={{ id }} search={{ tab: "history" }}>
            بازگشت به پرونده
          </Link>
        </Button>
      </ClinicPermissionState>
    );
  return (
    <>
      {crumbs}
      <PageHeading
        eyebrow={`روان‌شناس مسئول: ${patient.data.psychologist.name}`}
        title="مقایسه نتایج آزمون‌ها"
        description="نتایج سازگار یک آزمون از همین پرونده را در تاریخ‌های مختلف کنار هم ببینید. این مقایسه درباره بهبود یا وخامت قضاوتی نمی‌کند."
        actions={<ReadOnlyBadge />}
      />
      <ComparisonView
        patientId={id}
        test={s.test}
        dates={s.dates}
        onChange={(next) =>
          navigate({ to: ".", search: (p) => ({ ...p, ...next }), replace: true })
        }
      />
    </>
  );
}
