import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ClipboardCheck, Clock3, Hourglass, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { date, InitialAvatar, Section, Status } from "@/features/dashboard/shared";
import {
  dateTime,
  ListSkeleton,
  PageHeading,
  Pagination,
  QueryError,
} from "@/features/workspace/ui";
import { clinicQueries } from "@/services/clinic-api";
import type { ClinicAssessmentAssignment, ClinicAssignmentQuery } from "@/types/clinic";
import { useClinic } from "./context";
import { assignmentSearch } from "./search";
import {
  ClearFilters,
  ClinicEmptyState,
  ClinicGate,
  DateRange,
  PsychologistFilter,
  ReadOnlyBadge,
  SearchBox,
  SelectFilter,
  StatCard,
} from "./ui";

const route = getRouteApi("/clinic/assignments/");
export const DEFAULT_ASSIGNMENT_QUERY = assignmentSearch({});
const STATUS_OPTIONS = [
  ["all", "همه وضعیت‌ها"],
  ["pending", "در انتظار پاسخ"],
  ["completed", "تکمیل‌شده"],
  ["expired", "منقضی‌شده"],
] as const;

// Read-only actions only. There is deliberately no create, copy-link, resend, expiry or cancel
// control here, and the clinic assignment model carries no access link or token.
function RowActions({
  item,
  hidePatient,
}: {
  item: ClinicAssessmentAssignment;
  hidePatient: boolean;
}) {
  const none =
    (hidePatient || !item.capabilities.canViewPatient) && !item.capabilities.canViewReport;
  return (
    <div className="ws-row-actions">
      {!hidePatient && item.capabilities.canViewPatient && (
        <Button asChild variant="ghost" size="sm">
          <Link
            to="/clinic/patients/$id"
            params={{ id: item.patientId }}
            search={{ tab: "history" }}
          >
            مشاهده پرونده مراجع
          </Link>
        </Button>
      )}
      {item.capabilities.canViewReport && item.resultId && (
        <Button asChild variant="ghost" size="sm" className="text-primary">
          <Link to="/clinic/results/$id" params={{ id: item.resultId }}>
            مشاهده نتیجه آزمون
          </Link>
        </Button>
      )}
      {item.status === "completed" && item.analysisStatus === "processing" && (
        <small className="dash-processing">تحلیل در حال پردازش</small>
      )}
      {none && item.status !== "completed" && (
        <span className="text-xs text-muted-foreground">—</span>
      )}
    </div>
  );
}
export function ClinicAssignmentsTable({
  q,
  onChange,
  fixedPsychologist,
  fixedPatient,
  title = "فهرست آزمون‌ها",
}: {
  q: ClinicAssignmentQuery;
  onChange: (next: Partial<ClinicAssignmentQuery>) => void;
  fixedPsychologist?: string | undefined;
  fixedPatient?: string | undefined;
  title?: string;
}) {
  const query = useQuery(
    clinicQueries.assignments({
      ...q,
      psychologist: fixedPsychologist ?? q.psychologist,
      patient: fixedPatient ?? q.patient,
    }),
  );
  const set = (next: Partial<ClinicAssignmentQuery>) => onChange({ page: 1, ...next });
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
  return (
    <Section title={title} action={<ReadOnlyBadge />}>
      <div className="ws-filters">
        <div className="ws-filter-fields">
          <SearchBox
            value={q.search}
            onChange={(search) => set({ search })}
            label="جستجوی مراجع، آزمون یا روان‌شناس"
            placeholder="جستجوی مراجع، آزمون یا روان‌شناس…"
          />
          {!fixedPsychologist && (
            <PsychologistFilter
              value={q.psychologist}
              onChange={(psychologist) => set({ psychologist })}
              options={f?.psychologists ?? []}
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
          {!fixedPatient && !!f?.patients.length && (
            <SelectFilter
              label="مراجع"
              value={q.patient}
              onChange={(patient) => set({ patient })}
              all="همه مراجعین"
              options={f.patients.map((p) => [p.id, p.name] as const)}
            />
          )}
          <SelectFilter
            label="وضعیت"
            value={q.status}
            onChange={(status) => set({ status: status as ClinicAssignmentQuery["status"] })}
            options={STATUS_OPTIONS}
          />
          <DateRange from={q.from} to={q.to} onChange={set} />
          <SelectFilter
            label="مرتب‌سازی"
            value={q.sort}
            onChange={(sort) => set({ sort: sort as ClinicAssignmentQuery["sort"] })}
            options={[
              ["recent", "جدیدترین ارسال"],
              ["oldest", "قدیمی‌ترین ارسال"],
              ["expires", "تاریخ انقضا"],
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
            ? "آزمونی با این فیلترها پیدا نشد."
            : "هنوز آزمونی در این محدوده ارسال نشده است."}
        </ClinicEmptyState>
      ) : (
        <>
          <div className="dash-table-wrap ws-desktop-only">
            <table className="dash-table ws-table" aria-label="آزمون‌های کلینیک">
              <thead>
                <tr>
                  {!fixedPatient && <th scope="col">نام مراجع</th>}
                  {!fixedPsychologist && <th scope="col">روان‌شناس مسئول</th>}
                  <th scope="col">نام آزمون</th>
                  <th scope="col">تاریخ ارسال</th>
                  <th scope="col">تاریخ انقضا</th>
                  <th scope="col">تاریخ تکمیل</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    {!fixedPatient && (
                      <td>
                        <div className="flex items-center gap-3">
                          <InitialAvatar initials={a.patientInitials} small />
                          <span>{a.patientName}</span>
                        </div>
                      </td>
                    )}
                    {!fixedPsychologist && <td>{a.psychologist.name}</td>}
                    <td>
                      <span className="dash-assessment-name">{a.assessmentName}</span>
                      <small dir="ltr" className="dash-assessment-code">
                        {a.assessmentCode}
                      </small>
                    </td>
                    <td>{date(a.assignedAt)}</td>
                    <td>{dateTime(a.expiresAt)}</td>
                    <td>{a.completedAt ? date(a.completedAt) : "—"}</td>
                    <td>
                      <Status status={a.status} />
                    </td>
                    <td>
                      <RowActions item={a} hidePatient={!!fixedPatient} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ws-mobile-list">
            {items.map((a) => (
              <article key={a.id} className="ws-mobile-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {!fixedPatient && <strong className="block truncate">{a.patientName}</strong>}
                    <span className="text-sm">
                      {a.assessmentName}{" "}
                      <bdi className="text-muted-foreground">{a.assessmentCode}</bdi>
                    </span>
                    {!fixedPsychologist && (
                      <small className="block text-muted-foreground">
                        روان‌شناس مسئول: {a.psychologist.name}
                      </small>
                    )}
                  </div>
                  <Status status={a.status} />
                </div>
                <dl className="ws-mini-facts">
                  <div>
                    <dt>ارسال</dt>
                    <dd>{date(a.assignedAt)}</dd>
                  </div>
                  <div>
                    <dt>انقضا</dt>
                    <dd>{date(a.expiresAt)}</dd>
                  </div>
                  <div>
                    <dt>تکمیل</dt>
                    <dd>{a.completedAt ? date(a.completedAt) : "—"}</dd>
                  </div>
                </dl>
                <RowActions item={a} hidePatient={!!fixedPatient} />
              </article>
            ))}
          </div>
          <Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            noun="آزمون"
            onChange={(page) => onChange({ page })}
          />
        </>
      )}
    </Section>
  );
}
/** Embedded variant (psychologist details, patient history) keeps its filters in memory. */
export function EmbeddedAssignments(props: {
  fixedPsychologist?: string | undefined;
  fixedPatient?: string | undefined;
  title?: string;
}) {
  const [q, setQ] = useState(DEFAULT_ASSIGNMENT_QUERY);
  return (
    <ClinicAssignmentsTable q={q} onChange={(n) => setQ((p) => ({ ...p, ...n }))} {...props} />
  );
}
export function ClinicAssignmentsPage() {
  return (
    <ClinicGate label="آزمون‌های کلینیک" requires="canViewAssignments">
      <Assignments />
    </ClinicGate>
  );
}
function Assignments() {
  const q = route.useSearch();
  const navigate = route.useNavigate();
  const { overview } = useClinic();
  // Summary numbers are Django aggregates for the clinic scope, not counts of loaded rows.
  const summary = useQuery(clinicQueries.assignments(q)).data?.summary;
  return (
    <>
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="آزمون‌های کلینیک"
        description={
          overview.content.pageDescriptions.assignments ??
          "وضعیت آزمون‌های ارسال‌شده توسط روان‌شناسان کلینیک را دنبال کنید."
        }
      />
      <div className="dash-stats">
        <StatCard label="کل آزمون‌های ارسالی" value={summary?.total ?? null} icon={Send} />
        <StatCard label="در انتظار پاسخ" value={summary?.pending ?? null} icon={Clock3} />
        <StatCard label="تکمیل‌شده" value={summary?.completed ?? null} icon={ClipboardCheck} />
        <StatCard label="منقضی‌شده" value={summary?.expired ?? null} icon={Hourglass} />
      </div>
      <ClinicAssignmentsTable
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
