import { useState } from "react";
import { announcementSchema } from "@/types/content";
import { parseEach, visibleSorted } from "@/features/content/adapter";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Users,
  ClipboardCheck,
  Clock3,
  CalendarDays,
  Plus,
  ArrowUpLeft,
  LibraryBig,
  FileChartColumn,
  ArrowLeft,
  ChevronLeft,
  ShieldCheck,
  Search,
  RefreshCw,
  CircleAlert,
  CheckCheck,
  type LucideIcon,
} from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, CartesianGrid, Tooltip } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDashboard } from "./context";
import { CopyLink, date, InitialAvatar, number, PrivacyNote, Section, Status } from "./shared";
import type { DashboardAssignment } from "@/types/dashboard";
import {
  PersianDate,
  SUBSCRIPTION_STATUS_LABELS,
  SubscriptionExpirationBanner,
  SubscriptionStatusIndicator,
} from "@/features/subscriptions/components";

function Statistic({
  label,
  value,
  suffix,
  icon: Icon,
  caption,
}: {
  label: string;
  value: number | null;
  suffix?: string;
  icon: LucideIcon;
  caption: string;
}) {
  return (
    <div className="dash-stat">
      <div className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className="dash-stat-icon">
          <Icon className="size-5" />
        </span>
      </div>
      <div className="dash-stat-value">
        {number(value)}
        {suffix && <small>{suffix}</small>}
      </div>
      <p>{caption}</p>
    </div>
  );
}
function AssignmentAction({ assignment }: { assignment: DashboardAssignment }) {
  if (assignment.capabilities.canViewReport)
    return (
      <Button asChild variant="ghost" size="sm" className="text-primary">
        <Link to="/dashboard/results/$id" params={{ id: assignment.id }}>
          مشاهده نتیجه
          <ArrowUpLeft />
        </Link>
      </Button>
    );
  if (assignment.capabilities.canCopy) return <CopyLink assignment={assignment} />;
  return assignment.capabilities.canViewPatient ? (
    <Button asChild variant="ghost" size="sm">
      <Link
        to="/dashboard/patients/$id"
        params={{ id: assignment.patientId }}
        search={{ tab: "history" }}
      >
        مشاهده پرونده
        <ChevronLeft />
      </Link>
    </Button>
  ) : (
    <span className="text-xs text-muted-foreground">در دسترس نیست</span>
  );
}
export function DashboardOverviewPage() {
  const { data, subscription, state, openFeature, resetPreview } = useDashboard();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | "completed" | "pending" | "expired">("all");
  const [search, setSearch] = useState("");
  const assignments = data.assignments.filter(
    (item) =>
      (filter === "all" || item.status === filter) &&
      `${item.patientName} ${item.assessmentName} ${item.assessmentCode}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
  );
  if (state === "loading")
    return (
      <div aria-busy="true" aria-label="در حال بارگذاری داشبورد" className="dash-loading">
        <div className="dash-skeleton h-16" />
        <div className="dash-stats">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="dash-skeleton h-36" />
          ))}
        </div>
        <div className="dash-skeleton h-80" />
        <p role="status" className="text-muted-foreground text-sm">
          در حال دریافت اطلاعات حساب…
        </p>
      </div>
    );
  if (state === "error" || state === "denied")
    return (
      <div className="dash-exception">
        <CircleAlert className="size-10 text-primary" />
        <h1>{state === "denied" ? "دسترسی به اطلاعات مجاز نیست" : "اطلاعات داشبورد دریافت نشد"}</h1>
        <p>
          {state === "denied"
            ? "اجازه مشاهده این اطلاعات برای حساب شما فراهم نشده است."
            : "ارتباط با سرویس برقرار نشد. لطفاً دوباره تلاش کنید."}
        </p>
        <Button
          variant="outline"
          onClick={() => (state === "error" ? resetPreview() : openFeature("پشتیبانی"))}
        >
          {state === "denied" ? <ShieldCheck /> : <RefreshCw />}
          {state === "denied" ? "تماس با پشتیبانی" : "تلاش دوباره"}
        </Button>
      </div>
    );
  return (
    <>
      <div className="dash-page-heading">
        <div>
          <div className="dash-today">فضای کاری شما</div>
          <h1>خوش آمدید، {data.profile.name}</h1>
          <p>{data.content?.welcomeText ?? "نگاهی به ارزیابی‌ها و مراجعین شما، در یک نگاه."}</p>
        </div>
        <span className="dash-date-button">
          <CalendarDays />
          فعالیت‌های اخیر
        </span>
      </div>
      <SubscriptionExpirationBanner subscription={subscription.current} compact />
      {visibleSorted(parseEach(announcementSchema, data.content?.announcements ?? [])).map((a) => (
        <div key={a.id} className="ws-card text-sm leading-7 mb-4" role="note">
          {a.title && <strong className="ml-2">{a.title}</strong>}
          {a.text}
        </div>
      ))}
      {data.content?.helpText && (
        <p className="text-xs leading-6 text-muted-foreground mb-4">{data.content.helpText}</p>
      )}
      <div className="dash-stats">
        <Statistic
          label="تعداد مراجعین"
          value={data.statistics.patients}
          icon={Users}
          caption="پرونده‌های ثبت‌شده شما"
        />
        <Statistic
          label="آزمون‌های تکمیل‌شده"
          value={data.statistics.completed}
          icon={ClipboardCheck}
          caption="مجموع ارزیابی‌های تکمیل‌شده"
        />
        <Statistic
          label="در انتظار پاسخ"
          value={data.statistics.pending}
          icon={Clock3}
          caption="آزمون‌های ارسال‌شده به مراجعین"
        />
        <Statistic
          label="اعتبار باقی‌مانده اشتراک"
          value={subscription.current.remainingDays}
          suffix="روز"
          icon={CalendarDays}
          caption={
            subscription.current.plan?.name ??
            SUBSCRIPTION_STATUS_LABELS[subscription.current.status]
          }
        />
      </div>
      {state === "empty" ? (
        <section className="dash-first-use">
          <LibraryBig className="size-10 text-primary" />
          <h2>اولین قدم برای شناخت دقیق‌تر</h2>
          <p>هنوز مراجعی ثبت نکرده‌اید. با ثبت اولین مراجع، مسیر ارزیابی را آغاز کنید.</p>
          <Button onClick={() => navigate({ to: "/dashboard/patients" })}>
            <Plus />
            ثبت اولین مراجع
          </Button>
        </section>
      ) : (
        <div className="dash-upper-grid">
          <Section
            title="روند فعالیت آزمون‌ها"
            action={<span className="text-xs text-muted-foreground">یک هفته اخیر</span>}
            className="dash-chart-section"
          >
            <div className="dash-chart-legend">
              <span>
                <i className="dash-legend-assigned" />
                ارسال‌شده
              </span>
              <span>
                <i className="dash-legend-completed" />
                تکمیل‌شده
              </span>
            </div>
            {data.activity.length ? (
              <div className="dash-chart" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.activity}
                    barGap={5}
                    margin={{ top: 8, right: 5, left: 5, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickMargin={12}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--background)" }}
                      content={({ active, payload, label }) =>
                        active && payload?.length ? (
                          <div className="dash-chart-tooltip" dir="rtl">
                            <strong>{label}</strong>
                            {payload.map((item) => (
                              <div key={String(item.dataKey)}>
                                {item.name}:{" "}
                                {typeof item.value === "number" ? number(item.value) : "—"}
                              </div>
                            ))}
                          </div>
                        ) : null
                      }
                    />
                    <Bar
                      dataKey="assigned"
                      name="ارسال‌شده"
                      fill="var(--secondary)"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="completed"
                      name="تکمیل‌شده"
                      fill="var(--primary)"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
                {/* Text alternative of the chart for screen readers. */}
                <div className="sr-only"><table dir="rtl">
                  <caption>آزمون‌های ارسال‌شده و تکمیل‌شده در بازه زمانی</caption>
                  <thead>
                    <tr>
                      <th scope="col">بازه</th>
                      <th scope="col">ارسال‌شده</th>
                      <th scope="col">تکمیل‌شده</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.activity.map((a) => (
                      <tr key={a.label}>
                        <th scope="row">{a.label}</th>
                        <td>{number(a.assigned)}</td>
                        <td>{number(a.completed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </div>
            ) : (
              <p className="dash-empty">فعالیتی برای نمایش ثبت نشده است.</p>
            )}
          </Section>
          <section className="dash-next-action">
            <span className="dash-next-icon">
              <SendIcon />
            </span>
            <h2>ارزیابی بعدی، یک قدم نزدیک‌تر</h2>
            <p>آزمون مناسب را انتخاب کنید و لینک اختصاصی آن را در اختیار مراجع قرار دهید.</p>
            <Button
              className="w-full"
              disabled={!data.capabilities.canAssign}
              onClick={() => navigate({ to: "/dashboard/assignments/new" })}
            >
              <Plus />
              ایجاد آزمون جدید
              <ArrowLeft className="mr-auto" />
            </Button>
            <div className="dash-next-caption">
              <ShieldCheck className="size-3.5" />
              هر آزمون، یک لینک اختصاصی
            </div>
          </section>
        </div>
      )}
      <Section
        title="آخرین آزمون‌ها"
        action={
          <Button
            variant="link"
            size="sm"
            onClick={() => navigate({ to: "/dashboard/assignments" })}
          >
            همه آزمون‌ها
            <ArrowUpLeft />
          </Button>
        }
        className="dash-assignments-section"
      >
        <div className="dash-table-toolbar">
          <div role="group" aria-label="فیلتر وضعیت آزمون" className="dash-filter-tabs">
            {(
              [
                ["all", "همه"],
                ["completed", "تکمیل‌شده"],
                ["pending", "در انتظار"],
                ["expired", "منقضی‌شده"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                aria-pressed={filter === key}
                className={filter === key ? "dash-filter-active" : ""}
                onClick={() => setFilter(key)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="dash-search">
            <Search className="size-4" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="جستجوی آزمون یا مراجع"
              placeholder="جستجوی آزمون یا مراجع…"
            />
          </div>
        </div>
        {assignments.length ? (
          <>
            <div className="dash-table-wrap">
              <table className="dash-table" aria-label="آزمون‌های اخیر">
                <thead>
                  <tr>
                    <th>مراجع</th>
                    <th>آزمون</th>
                    <th>تاریخ ارسال</th>
                    <th>تاریخ تکمیل</th>
                    <th>وضعیت</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <InitialAvatar initials={item.patientInitials} small />
                          <span>{item.patientName}</span>
                        </div>
                      </td>
                      <td>
                        <span className="dash-assessment-name">{item.assessmentName}</span>
                        <small dir="ltr" className="dash-assessment-code">
                          {item.assessmentCode}
                        </small>
                      </td>
                      <td>{date(item.assignedAt)}</td>
                      <td>{item.completedAt ? date(item.completedAt) : "—"}</td>
                      <td>
                        <Status status={item.status} />
                        {item.status === "completed" && item.analysisStatus === "processing" && (
                          <small className="dash-processing">تحلیل در حال پردازش</small>
                        )}
                      </td>
                      <td>
                        <AssignmentAction assignment={item} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="dash-mobile-assignments">
              {assignments.map((item) => (
                <article key={item.id}>
                  <div className="flex justify-between gap-3">
                    <strong>{item.patientName}</strong>
                    <Status status={item.status} />
                  </div>
                  <p>
                    {item.assessmentName}{" "}
                    <bdi className="text-muted-foreground">{item.assessmentCode}</bdi>
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      ارسال: {date(item.assignedAt)}
                    </span>
                    <AssignmentAction assignment={item} />
                  </div>
                  {item.analysisStatus === "processing" && (
                    <small className="dash-processing">تحلیل در حال پردازش</small>
                  )}
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="dash-empty">
            <Search className="size-6" />
            <p>
              {data.assignments.length
                ? "آزمونی با این جستجو پیدا نشد."
                : "هنوز آزمونی ارسال نشده است."}
            </p>
            {data.assignments.length > 0 && (
              <Button
                variant="link"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        )}
        <div className="dash-table-footer">
          <span>نمایش {number(assignments.length)} آزمون اخیر</span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCheck className="size-3.5" />
            وضعیت‌ها مطابق اطلاعات دریافتی
          </span>
        </div>
      </Section>
      <div className="dash-lower-grid">
        <Section
          title="مراجعین تازه‌ثبت‌شده"
          action={
            <Button
              variant="link"
              size="sm"
              disabled={!data.capabilities.canViewPatients}
              onClick={() => navigate({ to: "/dashboard/patients" })}
            >
              همه مراجعین
              <ArrowUpLeft />
            </Button>
          }
        >
          {data.patients.length ? (
            <div className="dash-patients">
              {data.patients.map((patient) => (
                <div key={patient.id} className="dash-patient">
                  <InitialAvatar initials={patient.initials} small />
                  <div className="min-w-0 flex-1">
                    <strong>{patient.name}</strong>
                    <span>
                      <bdi>{patient.code}</bdi> · {number(patient.assessmentCount)} آزمون
                    </span>
                  </div>
                  <small>{date(patient.registeredAt)}</small>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`مشاهده پرونده ${patient.name}`}
                    title="مشاهده پرونده"
                    disabled={!data.capabilities.canViewPatients}
                    onClick={() =>
                      navigate({
                        to: "/dashboard/patients/$id",
                        params: { id: patient.id },
                        search: { tab: "info" },
                      })
                    }
                  >
                    <ChevronLeft />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="dash-empty">هنوز مراجعی ثبت نشده است.</p>
          )}
        </Section>
        <Section
          title="اشتراک شما"
          action={<SubscriptionStatusIndicator status={subscription.current.status} />}
        >
          <div className="dash-plan">
            <h3>
              {subscription.current.plan?.name ??
                SUBSCRIPTION_STATUS_LABELS[subscription.current.status]}
            </h3>
            <p>
              {subscription.current.remainingDays === null ? (
                "وضعیت اعتبار در اطلاعات بالا نمایش داده شده است"
              ) : (
                <>
                  <strong>{number(subscription.current.remainingDays)}</strong> روز از اعتبار اشتراک
                  باقی مانده
                </>
              )}
            </p>
            {subscription.current.progressPercent !== null && (
              <progress
                max={100}
                value={subscription.current.progressPercent}
                aria-label="پیشرفت دوره اشتراک"
              />
            )}
            {subscription.current.activatedAt && subscription.current.expiresAt && (
              <div className="dash-plan-dates">
                <span>شروع: <PersianDate value={subscription.current.activatedAt} /></span>
                <span>پایان: <PersianDate value={subscription.current.expiresAt} /></span>
              </div>
            )}
            <Button asChild variant="outline" className="w-full">
              <Link to="/dashboard/subscription">
                مدیریت و تمدید اشتراک
                <ArrowUpLeft />
              </Link>
            </Button>
          </div>
        </Section>
      </div>
      <div className="dash-quick-access">
        <span>دسترسی سریع</span>
        {[
          { title: "بانک آزمون‌ها", icon: LibraryBig, enabled: true, to: "/dashboard/assessments" },
          {
            title: "مراجعین",
            icon: Users,
            enabled: data.capabilities.canViewPatients,
            to: "/dashboard/patients",
          },
          {
            title: "نتایج و تحلیل‌ها",
            icon: FileChartColumn,
            enabled: data.capabilities.canViewResults,
            to: "/dashboard/results",
          },
        ].map(({ title, icon: Icon, enabled, to }) => (
          <Button
            key={title}
            variant="ghost"
            disabled={!enabled}
            onClick={() => (to ? navigate({ to: to as "/dashboard" }) : openFeature(title))}
          >
            <Icon />
            {title}
            <ArrowUpLeft />
          </Button>
        ))}
      </div>
      <footer className="dash-footer">
        <PrivacyNote />
        <span>روانچک · ارزیابی با اطمینان</span>
      </footer>
    </>
  );
}
function SendIcon() {
  return <ClipboardCheck className="size-6" />;
}
