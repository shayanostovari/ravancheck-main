import { Link } from "@tanstack/react-router";
import {
  ArrowUpLeft,
  Building2,
  ClipboardCheck,
  FileChartColumn,
  Send,
  Stethoscope,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ContentImage } from "@/features/content/media";
import { number, Section } from "@/features/dashboard/shared";
import { SubscriptionStatusIndicator } from "@/features/subscriptions/components";
import { dateTime, PageHeading } from "@/features/workspace/ui";
import type { ClinicActivity, ClinicCharts } from "@/types/clinic";
import type { ClinicOverview } from "./adapter";
import { useClinic } from "./context";
import { ClinicEmptyState, ClinicGate, StatCard } from "./ui";

const ACTIVITY: Record<ClinicActivity["type"], { label: string; icon: LucideIcon }> = {
  patientRegistered: { label: "ثبت پرونده مراجع", icon: UserPlus },
  assignmentCreated: { label: "ایجاد آزمون", icon: Send },
  assessmentCompleted: { label: "تکمیل آزمون", icon: ClipboardCheck },
  reportReady: { label: "آماده شدن گزارش تحلیل", icon: FileChartColumn },
};

export function ClinicIdentityCard({ overview }: { overview: ClinicOverview }) {
  const { clinic, manager, subscription, statistics } = overview;
  const contact = clinic.contact;
  return (
    <section className="ws-card cl-identity" aria-label="مشخصات کلینیک">
      <div className="cl-identity-logo">
        <ContentImage
          media={clinic.logo}
          eager
          fallback={
            <Building2 className="size-7 text-primary" aria-label="لوگوی کلینیک ثبت نشده است" />
          }
        />
      </div>
      <div className="min-w-0">
        <div className="dash-today">کلینیک</div>
        <h2>{clinic.name}</h2>
        <p>
          مدیر کلینیک: {manager.displayName}
          {contact?.phones[0] && (
            <>
              {" "}
              · <bdi dir="ltr">{contact.phones[0]}</bdi>
            </>
          )}
          {contact?.address && ` · ${contact.address}`}
        </p>
      </div>
      <dl className="cl-identity-facts">
        <div>
          <dt>وضعیت اشتراک</dt>
          <dd>
            <SubscriptionStatusIndicator status={subscription.status} />
          </dd>
        </div>
        <div>
          <dt>روان‌شناسان ثبت‌شده</dt>
          <dd>{number(statistics.psychologists)}</dd>
        </div>
        {subscription.includedSeats !== null && (
          <div>
            <dt>ظرفیت اشتراک</dt>
            <dd>
              {number(subscription.assignedSeats)} از {number(subscription.includedSeats)}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
export function ClinicOverviewStats({ overview }: { overview: ClinicOverview }) {
  const s = overview.statistics;
  return (
    <div className="dash-stats cl-stats">
      <StatCard label="تعداد روان‌شناسان" value={s.psychologists} icon={Stethoscope} />
      <StatCard label="کل مراجعین" value={s.patients} icon={Users} />
      <StatCard label="آزمون‌های ارسالی" value={s.assigned} icon={Send} />
      <StatCard label="آزمون‌های تکمیل‌شده" value={s.completed} icon={ClipboardCheck} />
      {s.additional.map((m) => (
        <StatCard
          key={m.id}
          label={m.label}
          value={m.value}
          icon={FileChartColumn}
          caption={m.caption}
        />
      ))}
    </div>
  );
}
/** Assigned vs completed over time, with a text table for assistive technology. */
export function ClinicActivityChart({ charts }: { charts: ClinicCharts }) {
  if (!charts.activity.length)
    return <ClinicEmptyState>داده‌ای برای نمودار فعالیت دریافت نشده است.</ClinicEmptyState>;
  return (
    <figure className="cl-figure">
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
      <div className="dash-chart" dir="ltr" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={charts.activity}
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
                        {item.name}: {typeof item.value === "number" ? number(item.value) : "—"}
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
              isAnimationActive={false}
            />
            <Bar
              dataKey="completed"
              name="تکمیل‌شده"
              fill="var(--primary)"
              radius={[3, 3, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only"><table>
        <caption>آزمون‌های ارسال‌شده و تکمیل‌شده در بازه زمانی</caption>
        <thead>
          <tr>
            <th scope="col">بازه</th>
            <th scope="col">ارسال‌شده</th>
            <th scope="col">تکمیل‌شده</th>
          </tr>
        </thead>
        <tbody>
          {charts.activity.map((a) => (
            <tr key={a.label}>
              <th scope="row">{a.label}</th>
              <td>{number(a.assigned)}</td>
              <td>{number(a.completed)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
/** Plain proportional bars; widths only visualise the supplied counts. */
function BarList({
  rows,
  empty,
}: {
  rows: {
    id: string;
    name: string;
    values: { label: string; value: number | null; tone: "a" | "b" }[];
  }[];
  empty: string;
}) {
  if (!rows.length) return <ClinicEmptyState>{empty}</ClinicEmptyState>;
  const max = Math.max(1, ...rows.flatMap((r) => r.values.map((v) => v.value ?? 0)));
  return (
    <ul className="cl-bars">
      {rows.map((r) => (
        <li key={r.id}>
          <strong>{r.name}</strong>
          {r.values.map((v) => (
            <div key={v.label} className="cl-bar">
              <span>{v.label}</span>
              <i aria-hidden="true">
                <b
                  className={`cl-bar-${v.tone}`}
                  style={{ width: `${((v.value ?? 0) / max) * 100}%` }}
                />
              </i>
              <span className="rp-num">{number(v.value)}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}
export function ClinicActivityTimeline({
  items,
  hidePsychologist = false,
}: {
  items: ClinicActivity[];
  hidePsychologist?: boolean;
}) {
  if (!items.length) return <ClinicEmptyState>فعالیتی برای نمایش ثبت نشده است.</ClinicEmptyState>;
  return (
    <ol className="cl-timeline">
      {items.map((a) => {
        const { label, icon: Icon } = ACTIVITY[a.type];
        return (
          <li key={a.id}>
            <span className="dash-stat-icon" aria-hidden="true">
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <strong>
                {label}
                {a.assessmentName && <span> · {a.assessmentName}</span>}
              </strong>
              <small>
                {!hidePsychologist && `${a.psychologistName} · `}
                <time dateTime={a.occurredAt}>{dateTime(a.occurredAt)}</time>
              </small>
            </div>
            {a.target?.kind === "result" && (
              <Button asChild variant="ghost" size="sm" className="text-primary">
                <Link to="/clinic/results/$id" params={{ id: a.target.id }}>
                  مشاهده
                  <ArrowUpLeft />
                </Link>
              </Button>
            )}
            {a.target?.kind === "patient" && (
              <Button asChild variant="ghost" size="sm">
                <Link
                  to="/clinic/patients/$id"
                  params={{ id: a.target.id }}
                  search={{ tab: "info" }}
                >
                  مشاهده
                  <ArrowUpLeft />
                </Link>
              </Button>
            )}
            {a.target?.kind === "psychologist" && (
              <Button asChild variant="ghost" size="sm">
                <Link
                  to="/clinic/psychologists/$id"
                  params={{ id: a.target.id }}
                  search={{ tab: "overview" }}
                >
                  مشاهده
                  <ArrowUpLeft />
                </Link>
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
export function ClinicOverviewPage() {
  return (
    <ClinicGate label="داشبورد کلینیک">
      <Overview />
    </ClinicGate>
  );
}
function Overview() {
  const { overview } = useClinic();
  const { content, charts, subscription, statistics } = overview;
  const noMembers = statistics.psychologists === 0;
  return (
    <>
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="داشبورد مدیریت کلینیک"
        description={content.welcomeText ?? content.pageDescriptions.overview}
      />
      {subscription.accessMessage && (
        <p className="ws-restricted mb-4" role="status">
          {subscription.accessMessage}
        </p>
      )}
      {content.announcements.map((a) => (
        <div key={a.id} className="ws-card cl-note" role="note">
          {a.title && <strong>{a.title}</strong>}
          {a.text}
        </div>
      ))}
      <ClinicIdentityCard overview={overview} />
      <ClinicOverviewStats overview={overview} />
      {content.helpText && <p className="cl-help">{content.helpText}</p>}
      {noMembers ? (
        <Section title="روان‌شناسان کلینیک">
          <ClinicEmptyState icon={Users}>
            هنوز روان‌شناسی به این کلینیک اختصاص نیافته است. اعضا از سوی پشتیبانی روانچک ثبت می‌شوند
            و پس از آن، فعالیت‌ها در این صفحه نمایش داده می‌شود.
          </ClinicEmptyState>
        </Section>
      ) : (
        <>
          <div className="cl-charts">
            <Section
              title="روند آزمون‌های ارسالی و تکمیل‌شده"
              action={
                charts.periodLabel ? (
                  <span className="rp-kind">{charts.periodLabel}</span>
                ) : undefined
              }
              className="cl-span"
            >
              <ClinicActivityChart charts={charts} />
            </Section>
            <Section title="توزیع آزمون‌ها بر اساس دسته">
              <BarList
                empty="توزیع دسته‌ها دریافت نشده است."
                rows={charts.categories.map((c) => ({
                  id: c.id,
                  name: c.name,
                  values: [{ label: "آزمون", value: c.count, tone: "b" as const }],
                }))}
              />
            </Section>
            <Section title="فعالیت آزمون‌ها به تفکیک روان‌شناس">
              <BarList
                empty="فعالیت به تفکیک روان‌شناس دریافت نشده است."
                rows={charts.psychologists.map((p) => ({
                  id: p.id,
                  name: p.name,
                  values: [
                    { label: "ارسالی", value: p.assigned, tone: "a" as const },
                    { label: "تکمیل‌شده", value: p.completed, tone: "b" as const },
                  ],
                }))}
              />
              <p className="cl-footnote">
                این نمودار فقط حجم فعالیت عملیاتی را نشان می‌دهد و معیار کیفیت بالینی یا مقایسه
                عملکرد نیست.
              </p>
            </Section>
          </div>
          <Section
            title="فعالیت‌های اخیر کلینیک"
            action={
              overview.capabilities.canViewAssignments ? (
                <Button asChild variant="link" size="sm">
                  <Link to="/clinic/assignments">
                    همه آزمون‌ها
                    <ArrowUpLeft />
                  </Link>
                </Button>
              ) : undefined
            }
          >
            <ClinicActivityTimeline items={overview.activity} />
          </Section>
        </>
      )}
      {content.sections.length > 0 && (
        <div className="cl-sections">
          {content.sections.map((s) => (
            <section key={s.id} className="ws-card cl-info">
              {s.image && <ContentImage media={s.image} fallback={null} />}
              {s.title && <h2>{s.title}</h2>}
              {s.text && <p>{s.text}</p>}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
