import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  Hourglass,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dashboardConfig } from "@/config/dashboard";
import { useDashboard } from "@/features/dashboard/context";
import { date, InitialAvatar, number, Section, Status } from "@/features/dashboard/shared";
import { workspaceApi, workspaceQueries } from "@/services/workspace-api";
import { WorkspaceApiError, type Assignment, type AssignmentQuery } from "@/types/workspace";
import { PatientFormDialog } from "./patient-form";
import {
  AssessmentFacts,
  CopyAssignmentLink,
  PreviewRunnerLink,
  dateTime,
  EXPIRED_REASON,
  ListSkeleton,
  PageHeading,
  Pagination,
  QueryError,
  RestrictedNote,
  ScenarioGate,
} from "./ui";

const listRoute = getRouteApi("/dashboard/assignments/");
const newRoute = getRouteApi("/dashboard/assignments/new");

function RowActions({ item, inProfile }: { item: Assignment; inProfile: boolean }) {
  return (
    <div className="ws-row-actions">
      <CopyAssignmentLink assignment={item} />
      <PreviewRunnerLink assignment={item} />
      {!inProfile && item.capabilities.canViewPatient && (
        <Button asChild variant="ghost" size="sm">
          <Link
            to="/dashboard/patients/$id"
            params={{ id: item.patientId }}
            search={{ tab: "history" }}
          >
            مشاهده پرونده
          </Link>
        </Button>
      )}
      {item.capabilities.canViewReport && (
        <Button asChild variant="ghost" size="sm" className="text-primary">
          <Link to="/dashboard/results/$id" params={{ id: item.id }}>
            مشاهده نتیجه و پاسخ‌ها
          </Link>
        </Button>
      )}
      {item.status === "completed" && item.analysisStatus === "processing" && (
        <small className="dash-processing">تحلیل در حال پردازش</small>
      )}
    </div>
  );
}
function Table({ items, inProfile = false }: { items: Assignment[]; inProfile?: boolean }) {
  return (
    <>
      <div className="dash-table-wrap ws-desktop-only">
        <table className="dash-table ws-table" aria-label="آزمون‌های ارسالی">
          <thead>
            <tr>
              {!inProfile && <th>نام مراجع</th>}
              <th>نام آزمون</th>
              <th>تاریخ ارسال</th>
              <th>تاریخ انقضا</th>
              <th>تاریخ تکمیل</th>
              <th>وضعیت</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                {!inProfile && (
                  <td>
                    <div className="flex items-center gap-3">
                      <InitialAvatar initials={a.patientInitials} small />
                      <span>{a.patientName}</span>
                    </div>
                  </td>
                )}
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
                  <RowActions item={a} inProfile={inProfile} />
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
                {!inProfile && <strong className="block truncate">{a.patientName}</strong>}
                <span className="text-sm">
                  {a.assessmentName} <bdi className="text-muted-foreground">{a.assessmentCode}</bdi>
                </span>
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
            <RowActions item={a} inProfile={inProfile} />
          </article>
        ))}
      </div>
    </>
  );
}
/** Patient-profile history tab, sharing the assignments service and table. */
export function AssignmentRows({ patientId }: { patientId: string }) {
  const [page, setPage] = useState(1);
  const query = useQuery(
    workspaceQueries.assignments({
      search: "",
      status: "all",
      assessment: "",
      from: "",
      to: "",
      sort: "recent",
      page,
      patientId,
    }),
  );
  return (
    <Section title="سوابق آزمون‌ها">
      {query.isError ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.data.items.length === 0 ? (
        <div className="dash-empty">
          <ClipboardCheck className="size-7" />
          <p>هنوز آزمونی برای این مراجع ایجاد نشده است.</p>
        </div>
      ) : (
        <>
          <Table items={query.data.items} inProfile />
          <Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            noun="آزمون"
            onChange={setPage}
          />
        </>
      )}
    </Section>
  );
}
export function AssignmentsPage() {
  return (
    <ScenarioGate label="آزمون‌های ارسالی">
      <AssignmentsList />
    </ScenarioGate>
  );
}
function AssignmentsList() {
  const search = listRoute.useSearch();
  const navigate = listRoute.useNavigate();
  const { state, data: overview } = useDashboard();
  const assessments = useQuery(
    workspaceQueries.assessments({ search: "", category: "", sort: "title", page: 1 }),
  );
  const q: AssignmentQuery = {
    search: search.q,
    status: search.status,
    assessment: search.assessment,
    from: search.from,
    to: search.to,
    sort: search.sort,
    page: search.page,
  };
  const query = useQuery(workspaceQueries.assignments(q));
  const set = (next: Partial<typeof search>) =>
    navigate({ to: ".", search: (p) => ({ ...p, page: 1, ...next }), replace: true });
  const empty = state === "empty";
  const items = empty ? [] : (query.data?.items ?? []);
  const summary = query.data?.summary;
  const stat = (label: string, value: number | null | undefined, Icon: typeof Send) => (
    <div className="dash-stat">
      <div className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className="dash-stat-icon">
          <Icon className="size-5" />
        </span>
      </div>
      <div className="dash-stat-value">{empty ? number(0) : number(value ?? null)}</div>
    </div>
  );
  const filtered =
    search.q || search.status !== "all" || search.assessment || search.from || search.to;
  return (
    <>
      <PageHeading
        eyebrow="ارزیابی‌ها"
        title="آزمون‌های ارسالی"
        description="وضعیت لینک‌های ارسال‌شده و آزمون‌های تکمیل‌شده مراجعین را دنبال کنید."
        actions={
          overview.capabilities.canAssign ? (
            <Button asChild>
              <Link to="/dashboard/assignments/new">
                <Send />
                ایجاد آزمون جدید
              </Link>
            </Button>
          ) : (
            <Button disabled title={EXPIRED_REASON}>
              <Send />
              ایجاد آزمون جدید
            </Button>
          )
        }
      />
      {!overview.capabilities.canAssign && (
        <RestrictedNote>
          {EXPIRED_REASON} لینک‌هایی که پیش‌تر ساخته‌اید همچنان قابل تکمیل هستند.
        </RestrictedNote>
      )}
      <div className="dash-stats">
        {stat("کل آزمون‌های ارسالی", summary?.total, Send)}
        {stat("در انتظار پاسخ", summary?.pending, Clock3)}
        {stat("تکمیل‌شده", summary?.completed, ClipboardCheck)}
        {stat("منقضی‌شده", summary?.expired, Hourglass)}
      </div>
      <Section title="فهرست آزمون‌ها">
        <div className="ws-filters">
          <div role="group" aria-label="فیلتر وضعیت" className="dash-filter-tabs">
            {(
              [
                ["all", "همه"],
                ["pending", "در انتظار پاسخ"],
                ["completed", "تکمیل‌شده"],
                ["expired", "منقضی‌شده"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                aria-pressed={search.status === key}
                className={search.status === key ? "dash-filter-active" : ""}
                onClick={() => set({ status: key })}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="ws-filter-fields">
            <div className="dash-search ws-search">
              <Search className="size-4" />
              <Input
                value={search.q}
                onChange={(e) => set({ q: e.target.value })}
                aria-label="جستجوی مراجع یا آزمون"
                placeholder="جستجوی مراجع یا آزمون…"
              />
            </div>
            <label className="ws-inline-label">
              <span>آزمون</span>
              <select
                className="ws-select"
                value={search.assessment}
                onChange={(e) => set({ assessment: e.target.value })}
              >
                <option value="">همه آزمون‌ها</option>
                {assessments.data?.items.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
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
                onChange={(e) => set({ from: e.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>تا تاریخ</span>
              <input
                type="date"
                className="ws-select"
                value={search.to}
                onChange={(e) => set({ to: e.target.value })}
              />
            </label>
            <label className="ws-inline-label">
              <span>مرتب‌سازی</span>
              <select
                className="ws-select"
                value={search.sort}
                onChange={(e) => set({ sort: e.target.value as typeof search.sort })}
              >
                <option value="recent">جدیدترین ارسال</option>
                <option value="oldest">قدیمی‌ترین ارسال</option>
                <option value="expires">دیرترین انقضا</option>
              </select>
            </label>
          </div>
        </div>
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : query.isPending ? (
          <ListSkeleton />
        ) : items.length === 0 ? (
          <div className="dash-empty">
            <Send className="size-7" />
            <p>
              {empty || !filtered
                ? "هنوز آزمونی ارسال نکرده‌اید."
                : "آزمونی با این فیلترها پیدا نشد."}
            </p>
            {filtered && !empty && (
              <Button
                variant="link"
                onClick={() => set({ q: "", status: "all", assessment: "", from: "", to: "" })}
              >
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        ) : (
          <>
            <Table items={items} />
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              noun="آزمون"
              onChange={(page) => navigate({ to: ".", search: (p) => ({ ...p, page }) })}
            />
          </>
        )}
        <div className="dash-table-footer">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" />
            وضعیت و اعتبار لینک‌ها مطابق اطلاعات دریافتی از سامانه روانچک است.
          </span>
        </div>
      </Section>
    </>
  );
}
export function NewAssignmentPage() {
  return (
    <ScenarioGate label="ایجاد آزمون">
      <Wizard />
    </ScenarioGate>
  );
}
const steps = ["انتخاب آزمون", "انتخاب مراجع", "بررسی و تأیید", "لینک آزمون"] as const;
function Wizard() {
  const search = newRoute.useSearch();
  const navigate = newRoute.useNavigate();
  const { data: overview } = useDashboard();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<Assignment | null>(null);
  const [registering, setRegistering] = useState(false);
  const [assessmentSearch, setAssessmentSearch] = useState("");
  const [category, setCategory] = useState("");
  const [patientSearch, setPatientSearch] = useState("");
  const step = created
    ? 4
    : !search.assessment
      ? 1
      : !search.patient || search.step === "patient"
        ? 2
        : 3;
  const categories = useQuery(workspaceQueries.categories());
  const assessments = useQuery(
    workspaceQueries.assessments({ search: assessmentSearch, category, sort: "title", page: 1 }),
  );
  const patients = useQuery(
    workspaceQueries.patients({ search: patientSearch, sort: "recent", page: 1 }),
  );
  const assessment = useQuery({
    ...workspaceQueries.assessment(search.assessment),
    enabled: Boolean(search.assessment),
  });
  const patient = useQuery({
    ...workspaceQueries.patient(search.patient),
    enabled: Boolean(search.patient),
  });
  const create = useMutation({
    mutationFn: async () =>
      (await workspaceApi()).createAssignment({
        assessmentId: search.assessment,
        patientId: search.patient,
      }),
    onSuccess: async (result) => {
      setCreated(result);
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const go = (next: Partial<typeof search>) =>
    navigate({ to: ".", search: (p) => ({ ...p, ...next }), replace: true });
  if (!overview.capabilities.canAssign && !created)
    return (
      <>
        <PageHeading eyebrow="ارزیابی‌ها" title="ایجاد آزمون" />
        <div className="ws-card dash-empty">
          <CircleAlert className="size-8 text-primary" />
          <p>{EXPIRED_REASON}</p>
          <Button asChild variant="outline">
            <Link to="/dashboard/assignments">مشاهده آزمون‌های ارسالی</Link>
          </Button>
        </div>
      </>
    );
  return (
    <>
      <PageHeading
        eyebrow="ارزیابی‌ها"
        title="ایجاد آزمون"
        description="هر آزمون، یک لینک اختصاصی برای یک مراجع است."
      />
      <ol className="ws-steps" aria-label="مراحل ایجاد آزمون">
        {steps.map((label, i) => (
          <li
            key={label}
            className={i + 1 === step ? "ws-step-current" : i + 1 < step ? "ws-step-done" : ""}
            aria-current={i + 1 === step ? "step" : undefined}
          >
            <span>{i + 1 < step ? <Check className="size-3.5" /> : number(i + 1)}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 1 && (
        <Section title="انتخاب آزمون">
          <div className="ws-step-tools">
            <div className="dash-search ws-search">
              <Search className="size-4" />
              <Input
                value={assessmentSearch}
                onChange={(e) => setAssessmentSearch(e.target.value)}
                aria-label="جستجوی آزمون"
                placeholder="جستجوی آزمون…"
              />
            </div>
            <div role="group" aria-label="دسته‌بندی" className="ws-categories ws-categories-tight">
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={!category}
                onClick={() => setCategory("")}
              >
                همه
              </Button>
              {categories.data?.map((c) => (
                <Button
                  key={c.id}
                  variant="ghost"
                  size="sm"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.name}
                </Button>
              ))}
            </div>
          </div>
          {assessments.isError ? (
            <QueryError error={assessments.error} onRetry={() => assessments.refetch()} />
          ) : assessments.isPending ? (
            <ListSkeleton />
          ) : assessments.data.items.length === 0 ? (
            <p className="dash-empty">آزمونی پیدا نشد.</p>
          ) : (
            <div className="ws-pick-grid">
              {assessments.data.items.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="ws-pick"
                  disabled={a.availability !== "available"}
                  onClick={() => go({ assessment: a.id, step: "" })}
                >
                  <span className="ws-chip">{a.categoryName}</span>
                  <strong>{a.title}</strong>
                  <bdi dir="ltr" className="ws-english">
                    {a.code}
                  </bdi>
                  <AssessmentFacts assessment={a} />
                  {a.availability !== "available" && <small>فعلاً در دسترس نیست</small>}
                </button>
              ))}
            </div>
          )}
          {assessments.data && assessments.data.total > assessments.data.items.length && (
            <p className="ws-footnote">برای یافتن آزمون‌های بیشتر، نام آزمون را جستجو کنید.</p>
          )}
        </Section>
      )}
      {step === 2 && (
        <Section
          title="انتخاب مراجع"
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={!overview.capabilities.canRegisterPatient}
              onClick={() => setRegistering(true)}
            >
              <UserPlus />
              ثبت مراجع جدید
            </Button>
          }
        >
          {assessment.data && (
            <p className="ws-step-context">
              آزمون انتخاب‌شده: <strong>{assessment.data.title}</strong>
            </p>
          )}
          <div className="ws-step-tools">
            <div className="dash-search ws-search">
              <Search className="size-4" />
              <Input
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                aria-label="جستجوی مراجع با نام یا شماره موبایل"
                placeholder="نام یا شماره موبایل مراجع…"
              />
            </div>
          </div>
          {patients.isError ? (
            <QueryError error={patients.error} onRetry={() => patients.refetch()} />
          ) : patients.isPending ? (
            <ListSkeleton />
          ) : patients.data.items.length === 0 ? (
            <p className="dash-empty">مراجعی پیدا نشد. می‌توانید مراجع جدید ثبت کنید.</p>
          ) : (
            <div className="ws-pick-list" role="radiogroup" aria-label="مراجع">
              {patients.data.items.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={search.patient === p.id}
                  className="ws-pick-row"
                  onClick={() => go({ patient: p.id, step: "" })}
                >
                  <InitialAvatar initials={p.initials} small />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">
                      {p.firstName} {p.lastName}
                    </strong>
                    <small>
                      <bdi>{p.code}</bdi> · <bdi dir="ltr">{p.mobile}</bdi>
                    </small>
                  </span>
                  {search.patient === p.id && <Check className="size-4 text-primary" />}
                </button>
              ))}
            </div>
          )}
          <div className="ws-step-nav">
            <Button variant="outline" onClick={() => go({ assessment: "", step: "" })}>
              <ArrowRight />
              بازگشت
            </Button>
          </div>
        </Section>
      )}
      {step === 3 && (
        <Section title="بررسی و تأیید">
          {assessment.isPending || patient.isPending ? (
            <ListSkeleton rows={3} />
          ) : assessment.isError || patient.isError ? (
            <QueryError
              error={assessment.error ?? patient.error}
              onRetry={() => {
                assessment.refetch();
                patient.refetch();
              }}
            />
          ) : (
            <div className="ws-review">
              <div className="ws-review-grid">
                <div className="ws-review-item">
                  <span>آزمون</span>
                  <strong>{assessment.data.title}</strong>
                  <bdi dir="ltr" className="ws-english">
                    {assessment.data.code}
                  </bdi>
                  <AssessmentFacts assessment={assessment.data} />
                  <Button variant="link" size="sm" onClick={() => go({ assessment: "", step: "" })}>
                    تغییر آزمون
                  </Button>
                </div>
                <div className="ws-review-item">
                  <span>مراجع</span>
                  <strong>
                    {patient.data.firstName} {patient.data.lastName}
                  </strong>
                  <small>
                    <bdi>{patient.data.code}</bdi> · <bdi dir="ltr">{patient.data.mobile}</bdi>
                  </small>
                  <Button variant="link" size="sm" onClick={() => go({ step: "patient" })}>
                    تغییر مراجع
                  </Button>
                </div>
              </div>
              <div className="dash-access-banner" role="note">
                <Clock3 className="size-5 shrink-0 text-primary" />
                <p>
                  لینک اختصاصی آزمون برای مدت محدودی معتبر است؛ زمان پایان اعتبار پس از ایجاد لینک
                  نمایش داده می‌شود.
                </p>
              </div>
              {create.isError && (
                <div className="ws-form-alert" role="alert">
                  <CircleAlert className="size-4 shrink-0" />
                  {create.error instanceof WorkspaceApiError
                    ? create.error.message
                    : "ایجاد لینک آزمون ممکن نشد. دوباره تلاش کنید."}
                </div>
              )}
              <div className="ws-step-nav">
                <Button variant="outline" onClick={() => go({ step: "patient" })}>
                  <ArrowRight />
                  بازگشت
                </Button>
                <Button disabled={create.isPending} onClick={() => create.mutate()}>
                  {create.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                  {create.isPending ? "در حال ایجاد لینک…" : "ایجاد لینک آزمون"}
                </Button>
              </div>
            </div>
          )}
        </Section>
      )}
      {step === 4 && created && (
        <section className="ws-card ws-success">
          <CheckCircle2 className="size-10 text-primary" />
          <h2>لینک آزمون ایجاد شد</h2>
          <p>لینک را کپی کنید و خودتان برای مراجع بفرستید.</p>
          {created.url && (
            <div className="ws-link-box" dir="ltr">
              <code>{created.url}</code>
            </div>
          )}
          <dl className="ws-info-grid ws-success-facts">
            <div>
              <dt>مراجع</dt>
              <dd>{created.patientName}</dd>
            </div>
            <div>
              <dt>آزمون</dt>
              <dd>{created.assessmentName}</dd>
            </div>
            <div>
              <dt>تاریخ ایجاد</dt>
              <dd>{dateTime(created.assignedAt)}</dd>
            </div>
            <div>
              <dt>اعتبار تا</dt>
              <dd>{dateTime(created.expiresAt)}</dd>
            </div>
          </dl>
          <div className="ws-card-actions justify-center">
            <CopyAssignmentLink assignment={created} label="کپی لینک آزمون" primary />
            <PreviewRunnerLink assignment={created} />
            <Button asChild variant="outline">
              <Link to="/dashboard/assignments">
                مشاهده آزمون‌های ارسالی
                <ArrowLeft />
              </Link>
            </Button>
          </div>
          {dashboardConfig.preview && (
            <small className="text-muted-foreground">
              در نسخه نمایشی، این لینک نمونه است و برای مراجع واقعی قابل استفاده نیست؛ «صفحه نمونه مراجع» همان مسیر را با پرسش‌های ساختگی باز می‌کند.
            </small>
          )}
        </section>
      )}
      <PatientFormDialog
        open={registering}
        onOpenChange={setRegistering}
        onSaved={(p) => {
          setRegistering(false);
          go({ patient: p.id, step: "" });
        }}
      />
    </>
  );
}
