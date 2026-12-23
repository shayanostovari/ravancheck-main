import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ChartLine, Eye, FileText, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { date, InitialAvatar, number, PrivacyNote, Section } from "@/features/dashboard/shared";
import { ComparisonView } from "@/features/results/compare";
import {
  Crumbs,
  fileSize,
  fullDate,
  ListSkeleton,
  PageHeading,
  PageSkeleton,
  Pagination,
  QueryError,
  RestrictedNote,
} from "@/features/workspace/ui";
import { clinicQueries } from "@/services/clinic-api";
import type { ClinicPatientQuery, ClinicPatientRecord } from "@/types/clinic";
import { EmbeddedAssignments } from "./assignments";
import { useClinic } from "./context";
import { patientSearch } from "./search";
import {
  ClearFilters,
  ClinicEmptyState,
  ClinicGate,
  DateRange,
  PsychologistFilter,
  ReadOnlyBadge,
  SearchBox,
  SelectFilter,
  TabPanel,
  Tabs,
} from "./ui";

const listRoute = getRouteApi("/clinic/patients/");
const profileRoute = getRouteApi("/clinic/patients/$id");
export const DEFAULT_PATIENT_QUERY = patientSearch({});
const fullName = (p: ClinicPatientRecord) => `${p.firstName} ${p.lastName}`;

/**
 * Explicit read-only directory. It has no register, edit, archive, transfer, assign or export
 * control and imports no mutation component; each row keeps its own owner and backend id.
 */
export function ReadOnlyPatientDirectory({
  q,
  onChange,
  fixedPsychologist,
  title = "فهرست مراجعین",
}: {
  q: ClinicPatientQuery;
  onChange: (next: Partial<ClinicPatientQuery>) => void;
  fixedPsychologist?: string | undefined;
  title?: string;
}) {
  const { overview } = useClinic();
  const query = useQuery(
    clinicQueries.patients({ ...q, psychologist: fixedPsychologist ?? q.psychologist }),
  );
  const set = (next: Partial<ClinicPatientQuery>) => onChange({ page: 1, ...next });
  const filtered = !!(q.search || q.from || q.to || (!fixedPsychologist && q.psychologist));
  const clear = () => set({ search: "", from: "", to: "", psychologist: "" });
  const items = query.data?.items ?? [];
  // Contact details appear only when Django authorizes them and actually supplies a value.
  const showContact = overview.capabilities.canViewPatientContact && items.some((p) => p.mobile);
  const open = (p: ClinicPatientRecord) => (
    <Button asChild variant="ghost" size="sm" className="text-primary">
      <Link to="/clinic/patients/$id" params={{ id: p.id }} search={{ tab: "info" }}>
        مشاهده پرونده
      </Link>
    </Button>
  );
  return (
    <Section title={title} action={<ReadOnlyBadge />}>
      <div className="ws-filters">
        <div className="ws-filter-fields">
          <SearchBox
            value={q.search}
            onChange={(search) => set({ search })}
            label="جستجوی نام مراجع یا کد پرونده"
            placeholder="نام مراجع یا کد پرونده…"
          />
          {!fixedPsychologist && (
            <PsychologistFilter
              value={q.psychologist}
              onChange={(psychologist) => set({ psychologist })}
              options={query.data?.filters.psychologists ?? []}
            />
          )}
          <DateRange from={q.from} to={q.to} onChange={set} />
          <SelectFilter
            label="مرتب‌سازی"
            value={q.sort}
            onChange={(sort) => set({ sort: sort as ClinicPatientQuery["sort"] })}
            options={[
              ["recent", "جدیدترین ثبت"],
              ["activity", "آخرین فعالیت"],
              ["name", "نام"],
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
        <ClinicEmptyState icon={Users}>
          {filtered ? "مراجعی با این مشخصات پیدا نشد." : "هنوز مراجعی در این محدوده ثبت نشده است."}
        </ClinicEmptyState>
      ) : (
        <>
          <div className="dash-table-wrap ws-desktop-only">
            <table className="dash-table ws-table" aria-label="مراجعین کلینیک">
              <thead>
                <tr>
                  <th scope="col">نام مراجع</th>
                  <th scope="col">کد پرونده</th>
                  {!fixedPsychologist && <th scope="col">روان‌شناس مسئول</th>}
                  {showContact && <th scope="col">شماره موبایل</th>}
                  <th scope="col">تاریخ ثبت</th>
                  <th scope="col">تعداد آزمون‌ها</th>
                  <th scope="col">آخرین فعالیت</th>
                  <th scope="col">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <InitialAvatar initials={p.initials} small />
                        <span>{fullName(p)}</span>
                      </div>
                    </td>
                    <td>
                      <bdi>{p.code}</bdi>
                    </td>
                    {!fixedPsychologist && <td>{p.psychologist.name}</td>}
                    {showContact && <td>{p.mobile ? <bdi dir="ltr">{p.mobile}</bdi> : "—"}</td>}
                    <td>{date(p.registeredAt)}</td>
                    <td>{number(p.assessmentCount)}</td>
                    <td>{p.lastActivityAt ? date(p.lastActivityAt) : "—"}</td>
                    <td>{open(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ws-mobile-list">
            {items.map((p) => (
              <article key={p.id} className="ws-mobile-card">
                <div className="flex items-center gap-3">
                  <InitialAvatar initials={p.initials} small />
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate">{fullName(p)}</strong>
                    <small className="text-muted-foreground">
                      <bdi>{p.code}</bdi>
                      {!fixedPsychologist && ` · ${p.psychologist.name}`}
                    </small>
                  </div>
                </div>
                <dl className="ws-mini-facts">
                  <div>
                    <dt>ثبت</dt>
                    <dd>{date(p.registeredAt)}</dd>
                  </div>
                  <div>
                    <dt>آزمون‌ها</dt>
                    <dd>{number(p.assessmentCount)}</dd>
                  </div>
                  <div>
                    <dt>آخرین فعالیت</dt>
                    <dd>{p.lastActivityAt ? date(p.lastActivityAt) : "—"}</dd>
                  </div>
                </dl>
                <div className="ws-row-actions">{open(p)}</div>
              </article>
            ))}
          </div>
          <Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            noun="مراجع"
            onChange={(page) => onChange({ page })}
          />
        </>
      )}
    </Section>
  );
}
export function EmbeddedPatients(props: { fixedPsychologist: string; title?: string }) {
  const [q, setQ] = useState(DEFAULT_PATIENT_QUERY);
  return (
    <ReadOnlyPatientDirectory q={q} onChange={(n) => setQ((p) => ({ ...p, ...n }))} {...props} />
  );
}
export function ClinicPatientsPage() {
  return (
    <ClinicGate label="مراجعین کلینیک" requires="canViewPatients">
      <Patients />
    </ClinicGate>
  );
}
function Patients() {
  const q = listRoute.useSearch();
  const navigate = listRoute.useNavigate();
  const { overview } = useClinic();
  return (
    <>
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="مراجعین کلینیک"
        description={
          overview.content.pageDescriptions.patients ??
          "پرونده‌های مراجعین روان‌شناسان کلینیک، فقط برای مشاهده."
        }
      />
      <ReadOnlyPatientDirectory
        q={q}
        onChange={(next) =>
          navigate({
            to: ".",
            search: (p) => ({ ...p, ...next }),
            replace: !("page" in next && Object.keys(next).length === 1),
          })
        }
      />
      <footer className="dash-footer">
        <PrivacyNote />
      </footer>
    </>
  );
}

const PROFILE_TABS = [
  ["info", "اطلاعات فردی"],
  ["history", "سوابق آزمون‌ها"],
  ["documents", "مستندات"],
  ["compare", "مقایسه نتایج"],
] as const;
export function ClinicPatientProfilePage() {
  return (
    <ClinicGate label="پرونده مراجع" requires="canViewPatients">
      <ProfileRoute />
    </ClinicGate>
  );
}
function ProfileRoute() {
  const { id } = profileRoute.useParams();
  const { tab } = profileRoute.useSearch();
  const navigate = profileRoute.useNavigate();
  const query = useQuery(clinicQueries.patient(id));
  if (query.isPending) return <PageSkeleton label="پرونده مراجع" />;
  if (query.isError)
    return (
      <>
        <Crumbs
          items={[{ label: "مراجعین کلینیک", to: "/clinic/patients" }, { label: "پرونده" }]}
        />
        <Section title="پرونده مراجع">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      </>
    );
  return (
    <ReadOnlyPatientProfile
      patient={query.data}
      tab={tab}
      onTab={(next) => navigate({ to: ".", search: { tab: next }, replace: true })}
    />
  );
}
/**
 * Explicit read-only profile variant for the clinic manager. No edit dialog, assignment
 * action, link copying or upload exists in this component tree.
 */
export function ReadOnlyPatientProfile({
  patient: p,
  tab,
  onTab,
}: {
  patient: ClinicPatientRecord;
  tab: (typeof PROFILE_TABS)[number][0];
  onTab: (tab: (typeof PROFILE_TABS)[number][0]) => void;
}) {
  const { overview } = useClinic();
  const contact = overview.capabilities.canViewPatientContact ? p.mobile : null;
  return (
    <>
      <Crumbs
        items={[{ label: "مراجعین کلینیک", to: "/clinic/patients" }, { label: fullName(p) }]}
      />
      <div className="ws-card ws-profile-head">
        <div className="ws-profile-id">
          <span className="dash-avatar ws-avatar-large" aria-hidden="true">
            {p.initials}
          </span>
          <div className="min-w-0">
            <h1>{fullName(p)}</h1>
            <p>
              کد پرونده <bdi>{p.code}</bdi> · ثبت {fullDate(p.registeredAt)}
            </p>
            <p className="text-muted-foreground">
              روان‌شناس مسئول:{" "}
              {overview.capabilities.canViewPsychologists ? (
                <Link
                  to="/clinic/psychologists/$id"
                  params={{ id: p.psychologist.id }}
                  search={{ tab: "overview" }}
                  className="rp-link"
                >
                  {p.psychologist.name}
                </Link>
              ) : (
                p.psychologist.name
              )}
            </p>
          </div>
        </div>
        <dl className="ws-profile-counts">
          <div>
            <dt>آزمون‌های ارسالی</dt>
            <dd>{number(p.assessmentCount)}</dd>
          </div>
          <div>
            <dt>تکمیل‌شده</dt>
            <dd>{number(p.completedCount)}</dd>
          </div>
        </dl>
        <div className="ws-heading-actions">
          <ReadOnlyBadge />
        </div>
      </div>
      <Tabs tabs={PROFILE_TABS} value={tab} onChange={onTab} label="بخش‌های پرونده" prefix="cpt" />
      <TabPanel prefix="cpt" tab={tab}>
        {tab === "info" && (
          <Section title="اطلاعات فردی">
            <dl className="ws-info-grid">
              <div>
                <dt>نام</dt>
                <dd>{p.firstName}</dd>
              </div>
              <div>
                <dt>نام خانوادگی</dt>
                <dd>{p.lastName}</dd>
              </div>
              <div>
                <dt>کد پرونده</dt>
                <dd>
                  <bdi>{p.code}</bdi>
                </dd>
              </div>
              <div>
                <dt>روان‌شناس مسئول</dt>
                <dd>{p.psychologist.name}</dd>
              </div>
              <div>
                <dt>تاریخ ثبت</dt>
                <dd>{fullDate(p.registeredAt)}</dd>
              </div>
              {contact && (
                <div>
                  <dt>شماره موبایل</dt>
                  <dd>
                    <bdi dir="ltr">{contact}</bdi>
                  </dd>
                </div>
              )}
              {p.details.map((d) => (
                <div key={d.label}>
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
            </dl>
            {!contact && (
              <div className="px-5 pb-5">
                <RestrictedNote>
                  اطلاعات تماس مراجع برای حساب مدیر کلینیک نمایش داده نمی‌شود.
                </RestrictedNote>
              </div>
            )}
          </Section>
        )}
        {tab === "history" &&
          (overview.capabilities.canViewAssignments ? (
            <EmbeddedAssignments
              fixedPatient={p.id}
              fixedPsychologist={p.psychologist.id}
              title="سوابق آزمون‌ها"
            />
          ) : (
            <Section title="سوابق آزمون‌ها">
              <ClinicEmptyState>
                مشاهده سوابق آزمون‌ها برای حساب شما فعال نشده است.
              </ClinicEmptyState>
            </Section>
          ))}
        {tab === "documents" && <ReadOnlyDocuments patient={p} />}
        {tab === "compare" && (
          <Section title="مقایسه نتایج">
            <div className="rp-pad">
              {overview.capabilities.canCompareResults && p.capabilities.canCompareResults ? (
                <ProfileCompare patientId={p.id} />
              ) : (
                <ClinicEmptyState>
                  مقایسه نتایج این پرونده برای حساب مدیر کلینیک فعال نشده است.
                </ClinicEmptyState>
              )}
            </div>
          </Section>
        )}
      </TabPanel>
      <footer className="dash-footer">
        <PrivacyNote />
      </footer>
    </>
  );
}
function ProfileCompare({ patientId }: { patientId: string }) {
  const [sel, setSel] = useState({ test: "", dates: "" });
  return (
    <>
      <div className="flex justify-end mb-3">
        <Button asChild variant="outline" size="sm">
          <Link
            to="/clinic/patients/$id/compare"
            params={{ id: patientId }}
            search={{ test: sel.test, dates: sel.dates }}
          >
            <ChartLine />
            باز کردن در صفحه مقایسه
          </Link>
        </Button>
      </div>
      <ComparisonView
        patientId={patientId}
        test={sel.test}
        dates={sel.dates}
        onChange={(n) => setSel((prev) => ({ ...prev, ...n }))}
      />
    </>
  );
}
/** Document metadata only; no upload or delete, and files open only through Django access. */
function ReadOnlyDocuments({ patient }: { patient: ClinicPatientRecord }) {
  const { overview, notify } = useClinic();
  const allowed = overview.capabilities.canViewDocuments && patient.capabilities.canViewDocuments;
  const query = useQuery({ ...clinicQueries.documents(patient.id), enabled: allowed });
  if (!allowed)
    return (
      <Section title="مستندات">
        <ClinicEmptyState icon={FileText}>
          مشاهده مستندات این پرونده برای حساب مدیر کلینیک فعال نشده است.
        </ClinicEmptyState>
      </Section>
    );
  return (
    <Section title="مستندات" action={<ReadOnlyBadge />}>
      <div className="ws-docs">
        {query.isPending ? (
          <ListSkeleton rows={2} />
        ) : query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : !query.data.length ? (
          <ClinicEmptyState icon={FileText}>مستندی برای این مراجع در دسترس نیست.</ClinicEmptyState>
        ) : (
          <ul className="ws-doc-list">
            {query.data.map((d) => (
              <li key={d.id}>
                <span className="ws-doc-icon">
                  <FileText className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="block truncate">{d.name}</strong>
                  <small>
                    {d.typeLabel} · {fileSize(d.sizeBytes)} · {date(d.uploadedAt)}
                  </small>
                </div>
                {d.canView ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`مشاهده ${d.name}`}
                    onClick={() =>
                      notify(
                        "مشاهده مستند",
                        "در نسخه نمایشی فایل واقعی وجود ندارد. پس از اتصال، فایل فقط از طریق دسترسی امن و موقت سامانه روانچک باز می‌شود.",
                      )
                    }
                  >
                    <Eye />
                  </Button>
                ) : (
                  <small className="text-muted-foreground">در دسترس نیست</small>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
