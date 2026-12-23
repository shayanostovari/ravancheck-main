import { ProfileComparison } from "@/features/results/compare";
import { useRef, useState, type DragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ChartLine,
  ChevronLeft,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  UploadCloud,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { acceptFile } from "@/lib/files";
import { Input } from "@/components/ui/input";
import { useDashboard } from "@/features/dashboard/context";
import { date, InitialAvatar, number, PrivacyNote, Section } from "@/features/dashboard/shared";
import { workspaceApi, workspaceQueries } from "@/services/workspace-api";
import { WorkspaceApiError, type Patient } from "@/types/workspace";
import { AssignmentRows } from "./assignments";
import { PatientFormDialog } from "./patient-form";
import {
  Crumbs,
  EXPIRED_REASON,
  fileSize,
  fullDate,
  ListSkeleton,
  PageHeading,
  PageSkeleton,
  Pagination,
  QueryError,
  RestrictedNote,
  ScenarioGate,
} from "./ui";

const listRoute = getRouteApi("/dashboard/patients/");
const profileRoute = getRouteApi("/dashboard/patients/$id");
const fullName = (p: Patient) => `${p.firstName} ${p.lastName}`;

function PatientActions({ patient, onEdit }: { patient: Patient; onEdit: () => void }) {
  const { data } = useDashboard();
  return (
    <div className="ws-row-actions">
      <Button asChild variant="ghost" size="sm">
        <Link to="/dashboard/patients/$id" params={{ id: patient.id }} search={{ tab: "info" }}>
          مشاهده پرونده
        </Link>
      </Button>
      {data.capabilities.canAssign ? (
        <Button asChild variant="ghost" size="sm">
          <Link to="/dashboard/assignments/new" search={{ patient: patient.id }}>
            ایجاد آزمون
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="sm" disabled title={EXPIRED_REASON}>
          ایجاد آزمون
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={!data.capabilities.canEditPatient}
        title={data.capabilities.canEditPatient ? undefined : EXPIRED_REASON}
        onClick={onEdit}
      >
        اصلاح اطلاعات
      </Button>
    </div>
  );
}
export function PatientsPage() {
  return (
    <ScenarioGate label="فهرست مراجعین">
      <Directory />
    </ScenarioGate>
  );
}
function Directory() {
  const search = listRoute.useSearch();
  const navigate = listRoute.useNavigate();
  const { state, data: overview } = useDashboard();
  const [registering, setRegistering] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const query = useQuery(
    workspaceQueries.patients({ search: search.q, sort: search.sort, page: search.page }),
  );
  const set = (next: Partial<typeof search>) =>
    navigate({ to: ".", search: (p) => ({ ...p, page: 1, ...next }), replace: true });
  const items = state === "empty" ? [] : (query.data?.items ?? []);
  const total = state === "empty" ? 0 : (query.data?.total ?? null);
  const canRegister = overview.capabilities.canRegisterPatient;
  return (
    <>
      <PageHeading
        eyebrow="پرونده‌ها"
        title="مراجعین"
        description={<>{total === null ? "—" : number(total)} مراجع در حساب شما ثبت شده است.</>}
        actions={
          <Button disabled={!canRegister} onClick={() => setRegistering(true)}>
            <UserPlus />
            ثبت مراجع جدید
          </Button>
        }
      />
      {!canRegister && <RestrictedNote>{EXPIRED_REASON}</RestrictedNote>}
      <Section title="فهرست مراجعین">
        <div className="dash-table-toolbar">
          <div className="dash-search ws-search">
            <Search className="size-4" />
            <Input
              value={search.q}
              onChange={(e) => set({ q: e.target.value })}
              aria-label="جستجوی مراجع"
              placeholder="نام، شماره موبایل یا کد پرونده…"
            />
          </div>
          <label className="ws-inline-label">
            <span>مرتب‌سازی</span>
            <select
              className="ws-select"
              value={search.sort}
              onChange={(e) => set({ sort: e.target.value as typeof search.sort })}
            >
              <option value="recent">جدیدترین ثبت</option>
              <option value="activity">آخرین فعالیت</option>
              <option value="name">نام</option>
            </select>
          </label>
        </div>
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : query.isPending ? (
          <ListSkeleton />
        ) : items.length === 0 ? (
          <div className="dash-empty">
            <Users className="size-7" />
            <p>
              {state === "empty" || !search.q
                ? "هنوز مراجعی ثبت نکرده‌اید."
                : "مراجعی با این مشخصات پیدا نشد."}
            </p>
            {search.q ? (
              <Button variant="link" onClick={() => set({ q: "" })}>
                پاک کردن جستجو
              </Button>
            ) : (
              canRegister && (
                <Button onClick={() => setRegistering(true)}>
                  <UserPlus />
                  ثبت اولین مراجع
                </Button>
              )
            )}
          </div>
        ) : (
          <>
            <div className="dash-table-wrap ws-desktop-only">
              <table className="dash-table ws-table" aria-label="فهرست مراجعین">
                <thead>
                  <tr>
                    <th>نام و نام خانوادگی</th>
                    <th>شماره موبایل</th>
                    <th>کد پرونده</th>
                    <th>تاریخ ثبت</th>
                    <th>تعداد آزمون‌ها</th>
                    <th>آخرین فعالیت</th>
                    <th>عملیات</th>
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
                        <bdi dir="ltr">{p.mobile}</bdi>
                      </td>
                      <td>
                        <bdi>{p.code}</bdi>
                      </td>
                      <td>{date(p.registeredAt)}</td>
                      <td>{number(p.assessmentCount)}</td>
                      <td>{p.lastActivityAt ? date(p.lastActivityAt) : "—"}</td>
                      <td>
                        <PatientActions patient={p} onEdit={() => setEditing(p)} />
                      </td>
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
                        <bdi>{p.code}</bdi> · <bdi dir="ltr">{p.mobile}</bdi>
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
                  <PatientActions patient={p} onEdit={() => setEditing(p)} />
                </article>
              ))}
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              noun="مراجع"
              onChange={(page) => navigate({ to: ".", search: (p) => ({ ...p, page }) })}
            />
          </>
        )}
      </Section>
      <footer className="dash-footer">
        <PrivacyNote />
      </footer>
      <PatientFormDialog
        open={registering}
        onOpenChange={setRegistering}
        onSaved={() => setRegistering(false)}
      />
      {editing && (
        <PatientFormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          patient={editing}
          onSaved={() => setEditing(null)}
        />
      )}
    </>
  );
}
export function PatientProfilePage() {
  return (
    <ScenarioGate label="پرونده مراجع">
      <Profile />
    </ScenarioGate>
  );
}
const tabs = [
  ["info", "اطلاعات فردی"],
  ["history", "سوابق آزمون‌ها"],
  ["documents", "مستندات"],
  ["compare", "مقایسه نتایج"],
] as const;
function Profile() {
  const { id } = profileRoute.useParams();
  const { tab } = profileRoute.useSearch();
  const navigate = profileRoute.useNavigate();
  const { data: overview } = useDashboard();
  const [editing, setEditing] = useState(false);
  const query = useQuery(workspaceQueries.patient(id));
  const fields = useQuery(workspaceQueries.patientFields());
  if (query.isPending) return <PageSkeleton label="پرونده مراجع" />;
  if (query.isError)
    return (
      <>
        <Crumbs items={[{ label: "مراجعین", to: "/dashboard/patients" }, { label: "پرونده" }]} />
        <Section title="پرونده مراجع">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      </>
    );
  const p = query.data;
  const demographics = (fields.data ?? []).filter((f) => p.demographics[f.key]);
  return (
    <>
      <Crumbs items={[{ label: "مراجعین", to: "/dashboard/patients" }, { label: fullName(p) }]} />
      <div className="ws-card ws-profile-head">
        <div className="ws-profile-id">
          <span className="dash-avatar ws-avatar-large" aria-hidden="true">
            {p.initials}
          </span>
          <div className="min-w-0">
            <h1>{fullName(p)}</h1>
            <p>
              کد پرونده <bdi>{p.code}</bdi> · <bdi dir="ltr">{p.mobile}</bdi> · ثبت{" "}
              {fullDate(p.registeredAt)}
            </p>
            {demographics.length > 0 && (
              <p className="text-muted-foreground">
                {demographics.map((f) => p.demographics[f.key]).join(" · ")}
              </p>
            )}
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
          {overview.capabilities.canAssign ? (
            <Button asChild>
              <Link to="/dashboard/assignments/new" search={{ patient: p.id }}>
                <Plus />
                ایجاد آزمون جدید
              </Link>
            </Button>
          ) : (
            <Button disabled title={EXPIRED_REASON}>
              <Plus />
              ایجاد آزمون جدید
            </Button>
          )}
          <Button
            variant="outline"
            disabled={!overview.capabilities.canEditPatient}
            onClick={() => setEditing(true)}
          >
            <Pencil />
            اصلاح اطلاعات
          </Button>
        </div>
      </div>
      {!overview.capabilities.canAssign && <RestrictedNote>{EXPIRED_REASON}</RestrictedNote>}
      <div role="tablist" aria-label="بخش‌های پرونده" className="ws-tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => navigate({ to: ".", search: { tab: key }, replace: true })}
            onKeyDown={(e) => {
              const i = tabs.findIndex(([k]) => k === key);
              const dir = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
              const next = tabs[(i + dir + tabs.length) % tabs.length];
              if (dir && next) {
                navigate({ to: ".", search: { tab: next[0] }, replace: true });
                document.getElementById(`tab-${next[0]}`)?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="ws-tab-panel"
      >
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
                <dt>شماره موبایل</dt>
                <dd>
                  <bdi dir="ltr">{p.mobile}</bdi>
                </dd>
              </div>
              <div>
                <dt>کد پرونده</dt>
                <dd>
                  <bdi>{p.code}</bdi>
                </dd>
              </div>
              <div>
                <dt>تاریخ ثبت</dt>
                <dd>{fullDate(p.registeredAt)}</dd>
              </div>
              {(fields.data ?? []).map((f) => (
                <div key={f.key}>
                  <dt>{f.label}</dt>
                  <dd>{p.demographics[f.key] || "ثبت نشده"}</dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
        {tab === "history" && <AssignmentRows patientId={p.id} />}
        {tab === "documents" && <Documents patientId={p.id} />}
        {tab === "compare" && (
          <Section title="مقایسه نتایج">
            <div className="rp-pad">
              <ProfileComparison patientId={p.id} />
            </div>
          </Section>
        )}
      </div>
      <footer className="dash-footer">
        <PrivacyNote />
      </footer>
      {editing && (
        <PatientFormDialog
          open
          onOpenChange={setEditing}
          patient={p}
          onSaved={() => setEditing(false)}
        />
      )}
    </>
  );
}
function Documents({ patientId }: { patientId: string }) {
  const { data: overview, openFeature } = useDashboard();
  const queryClient = useQueryClient();
  const query = useQuery(workspaceQueries.documents(patientId));
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; percent: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const canUpload = overview.capabilities.canUploadDocuments;
  const upload = useMutation({
    mutationFn: async (file: File) => {
      setProgress({ name: file.name, percent: 0 });
      return (await workspaceApi()).uploadDocument(patientId, file, (percent) =>
        setProgress({ name: file.name, percent }),
      );
    },
    onSettled: () => setProgress(null),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["workspace", "documents", patientId] }),
  });
  function take(files: FileList | null) {
    const file = files?.[0];
    if (!file || !canUpload || upload.isPending) return;
    const rules = query.data?.policy;
    if (rules && !acceptFile(file, rules)) return;
    upload.mutate(file);
  }
  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    take(e.dataTransfer.files);
  }
  const policy = query.data?.policy;
  return (
    <Section title="مستندات">
      <div className="ws-docs">
        {canUpload ? (
          <div
            className={`ws-dropzone ${dragging ? "ws-dropzone-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
          >
            <UploadCloud className="size-7 text-primary" />
            <strong>فایل را اینجا رها کنید یا انتخاب کنید</strong>
            <span>
              {policy
                ? `${policy.acceptLabel}${policy.maxSizeBytes ? ` · حداکثر ${fileSize(policy.maxSizeBytes)}` : ""}`
                : "قالب‌ها و حجم مجاز از سامانه دریافت می‌شود."}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={upload.isPending || !policy}
              onClick={() => input.current?.click()}
            >
              انتخاب فایل
            </Button>
            <input
              ref={input}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-label="انتخاب فایل مستند"
              accept={policy?.accept}
              onChange={(e) => {
                take(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <RestrictedNote>{EXPIRED_REASON}</RestrictedNote>
        )}
        {progress && (
          <div className="ws-upload" role="status">
            <span className="truncate">{progress.name}</span>
            <progress max={100} value={progress.percent} aria-label="پیشرفت بارگذاری" />
            <span>{number(progress.percent)}٪</span>
          </div>
        )}
        {upload.isError && (
          <p className="ws-field-error" role="alert">
            {upload.error instanceof WorkspaceApiError
              ? upload.error.message
              : "بارگذاری فایل ممکن نشد."}
          </p>
        )}
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : query.isPending ? (
          <ListSkeleton rows={2} />
        ) : query.data.items.length === 0 ? (
          <div className="dash-empty">
            <FileText className="size-7" />
            <p>هنوز مستندی برای این مراجع ثبت نشده است.</p>
          </div>
        ) : (
          <ul className="ws-doc-list">
            {query.data.items.map((d) => (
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
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`مشاهده ${d.name}`}
                  disabled={!d.canView}
                  onClick={() =>
                    openFeature(
                      "مشاهده مستند",
                      "در نسخه نمایشی فایل واقعی وجود ندارد. پس از اتصال، فایل فقط از طریق دسترسی امن سامانه روانچک باز می‌شود.",
                    )
                  }
                >
                  <Eye />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`دریافت ${d.name}`}
                  disabled={!d.canDownload}
                  onClick={() => {
                    const link = document.createElement("a");
                    link.href = "/api/v1/documents/" + encodeURIComponent(d.id) + "/";
                    link.download = d.name;
                    link.rel = "noreferrer";
                    link.click();
                  }}
                >
                  <Download />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
