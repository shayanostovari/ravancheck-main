import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/features/dashboard/context";
import { InitialAvatar, number, Section } from "@/features/dashboard/shared";
import {
  Crumbs,
  fullDate,
  PageHeading,
  PageSkeleton,
  QueryError,
  ScenarioGate,
} from "@/features/workspace/ui";
import { resultQueries } from "@/services/results-api";
import type { ComparisonInstrument } from "@/types/results";
import { ClinicalLimitationCard, ScientificNotice, ScoreValue, StateNote } from "./components";
import { ComparisonPreviewNotice } from "./comparison-preview-notice";
import { hostQueries, useResultsHost } from "./host";

const route = getRouteApi("/dashboard/patients/$id_/compare");
// Neutral palette; line colours identify scales only, never improvement or deterioration.
const LINE_COLORS = ["var(--primary)", "var(--ocean)", "var(--mint)", "var(--muted-foreground)"];

export function ComparePage() {
  return (
    <ScenarioGate label="مقایسه نتایج" requires="comparison">
      <CompareRoute />
    </ScenarioGate>
  );
}
function CompareRoute() {
  const { id } = route.useParams();
  const s = route.useSearch();
  const navigate = route.useNavigate();
  const query = useQuery(resultQueries.comparison(id));
  if (query.isPending) return <PageSkeleton label="مقایسه نتایج" />;
  return (
    <>
      <Crumbs
        items={[
          { label: "مراجعین", to: "/dashboard/patients" },
          ...(query.data
            ? [{ label: query.data.patient.name, to: `/dashboard/patients/${id}` }]
            : []),
          { label: "مقایسه نتایج" },
        ]}
      />
      <PageHeading
        eyebrow="پرونده مراجع"
        title="مقایسه نتایج آزمون‌ها"
        description="نتایج سازگار یک آزمون را در تاریخ‌های مختلف کنار هم ببینید. این مقایسه درباره بهبود یا وخامت قضاوتی نمی‌کند."
      />
      {query.isError ? (
        <Section title="مقایسه نتایج">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      ) : (
        <ComparisonView
          patientId={id}
          test={s.test}
          dates={s.dates}
          onChange={(next) =>
            navigate({ to: ".", search: (p) => ({ ...p, ...next }), replace: true })
          }
        />
      )}
    </>
  );
}
/** Profile-tab variant keeps selections in memory; the full page keeps them in the URL. */
export function ProfileComparison({ patientId }: { patientId: string }) {
  const [sel, setSel] = useState<{ test: string; dates: string }>({ test: "", dates: "" });
  const { subscription } = useDashboard();
  if (!subscription.current.capabilities.canCompareResults)
    return (
      <div className="dash-empty">
        <p>دسترسی به مقایسه نتایج برای این حساب فعلاً فعال نیست.</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
            تمدید اشتراک
          </Link>
        </Button>
      </div>
    );
  return (
    <>
      <div className="flex justify-end mb-3">
        <Button asChild variant="outline" size="sm">
          <Link
            to="/dashboard/patients/$id/compare"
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
        onChange={(n) => setSel((p) => ({ ...p, ...n }))}
      />
    </>
  );
}
export function ComparisonView({
  patientId,
  test,
  dates,
  onChange,
}: {
  patientId: string;
  test: string;
  dates: string;
  onChange: (next: { test?: string; dates?: string }) => void;
}) {
  const host = useResultsHost();
  const query = useQuery(hostQueries(host).comparison(patientId));
  if (query.isPending) return <StateNote icon="wait">در حال دریافت نتایج قابل مقایسه…</StateNote>;
  if (query.isError) return <QueryError error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data;
  if (!data.canCompare)
    return (
      <StateNote>{data.restriction ?? "مقایسه نتایج برای این پرونده در دسترس نیست."}</StateNote>
    );
  if (!data.instruments.length)
    return <StateNote>هنوز نتیجه تکمیل‌شده‌ای برای مقایسه در این پرونده وجود ندارد.</StateNote>;
  const inst = data.instruments.find((i) => i.assessmentId === test) ?? data.instruments[0];
  if (!inst) return null;
  const compatibleIds = inst.results.filter((r) => r.compatible).map((r) => r.resultId);
  const chosen = dates ? dates.split(",").filter((d) => compatibleIds.includes(d)) : compatibleIds;
  const toggle = (rid: string) => {
    const next = chosen.includes(rid) ? chosen.filter((d) => d !== rid) : [...chosen, rid];
    onChange({ test: inst.assessmentId, dates: next.join(",") });
  };
  return (
    <div className="rp-stack">
      <div className="ws-card rp-compare-patient">
        <InitialAvatar initials={data.patient.initials} />
        <div className="min-w-0">
          <strong>{data.patient.name}</strong>
          <small>
            کد پرونده <bdi>{data.patient.code}</bdi>
          </small>
        </div>
        <ComparisonPreviewNotice />
      </div>
      <Section title="انتخاب آزمون">
        <div
          role="group"
          aria-label="آزمون‌ها"
          className="ws-categories ws-categories-tight rp-pad"
        >
          {data.instruments.map((i) => (
            <Button
              key={i.assessmentId}
              size="sm"
              variant="ghost"
              aria-pressed={i.assessmentId === inst.assessmentId}
              onClick={() => onChange({ test: i.assessmentId, dates: "" })}
            >
              {i.name} ({number(i.results.length)})
            </Button>
          ))}
        </div>
        <fieldset className="rp-dates rp-pad">
          <legend>تاریخ‌های تکمیل</legend>
          {inst.results.map((r) => (
            <label key={r.resultId} className={r.compatible ? "" : "rp-date-off"}>
              <input
                type="checkbox"
                disabled={!r.compatible}
                checked={chosen.includes(r.resultId)}
                onChange={() => toggle(r.resultId)}
              />
              <span>{fullDate(r.completedAt)}</span>
              {r.formVersion && (
                <bdi dir="ltr" className="rp-code">
                  {r.formVersion}
                </bdi>
              )}
              {!r.compatible && <small>{r.incompatibilityReason ?? "غیرقابل مقایسه"}</small>}
            </label>
          ))}
        </fieldset>
      </Section>
      <Comparison inst={inst} chosen={chosen} />
    </div>
  );
}
function Comparison({ inst, chosen }: { inst: ComparisonInstrument; chosen: string[] }) {
  const { links } = useResultsHost();
  if (!inst.comparable)
    return (
      <Section title="مقایسه در دسترس نیست">
        <StateNote>
          {inst.unavailableReason ?? "سامانه مقایسه این نتایج را مجاز ندانسته است."}
        </StateNote>
        <ClinicalLimitationCard items={inst.limitations} />
      </Section>
    );
  const results = inst.results.filter((r) => chosen.includes(r.resultId));
  if (results.length < 2)
    return (
      <Section title="مقایسه نتایج">
        <StateNote>برای مقایسه، دست‌کم دو تاریخ سازگار انتخاب کنید.</StateNote>
      </Section>
    );
  const chart = results.map((r) => ({ date: fullDate(r.completedAt), ...r.values }));
  return (
    <>
      <Section
        title="تاریخچه نمرات"
        action={
          inst.scoreKindLabel ? <span className="rp-kind">{inst.scoreKindLabel}</span> : undefined
        }
      >
        <div className="dash-table-wrap">
          <table className="rp-table">
            <thead>
              <tr>
                <th scope="col">مقیاس</th>
                {results.map((r) => (
                  <th scope="col" key={r.resultId}>
                    <Link
                      to={links.result as "/dashboard/results/$id"}
                      params={{ id: r.resultId }}
                      className="rp-link"
                    >
                      {fullDate(r.completedAt)}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inst.scales.map((s) => (
                <tr key={s.code}>
                  <th scope="row">
                    {s.name}{" "}
                    <bdi dir="ltr" className="rp-code">
                      {s.code}
                    </bdi>
                  </th>
                  {results.map((r) => (
                    <td key={r.resultId}>
                      <ScoreValue value={r.values[s.code] ?? null} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <figure className="rp-chart" aria-label="نمودار روند مقادیر در طول زمان">
          <div style={{ height: 260 }} dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickFormatter={(v: number) => number(v)}
                  width={32}
                />
                <Tooltip
                  contentStyle={{ fontFamily: "inherit", fontSize: 11, direction: "rtl" }}
                  formatter={(v: number) => number(v)}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {inst.scales.map((s, i) => (
                  <Line
                    key={s.code}
                    type="linear"
                    dataKey={s.code}
                    name={s.name}
                    stroke={LINE_COLORS[i % LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <figcaption>
            زمان از چپ به راست پیش می‌رود. رنگ خطوط فقط مقیاس‌ها را از هم جدا می‌کند و نشانه بهبود
            یا وخامت نیست. جدول بالا نسخه متنی همین نمودار است.
          </figcaption>
        </figure>
      </Section>
      <ScientificNotice title="یادداشت‌های سامانه" items={inst.notes} />
      <ClinicalLimitationCard items={inst.limitations} />
    </>
  );
}
