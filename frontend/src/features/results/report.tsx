import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowRight, ImageIcon, ListTree, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { number, Section } from "@/features/dashboard/shared";
import {
  Crumbs,
  dateTime,
  ListSkeleton,
  PageSkeleton,
  Pagination,
  QueryError,
  ScenarioGate,
} from "@/features/workspace/ui";
import { hostQueries, useResultsHost } from "./host";
import { normalizeReport, type ReportModel } from "./adapter";
import {
  AnalysisStatusIndicator,
  ClinicalLimitationCard,
  PdfDownloadAction,
  ProfileChart,
  ReportPermissionState,
  RichText,
  RiskFlags,
  ScientificNotice,
  ScoreTable,
  ScoreValue,
  SourceBadge,
  StateNote,
} from "./components";

const route = getRouteApi("/dashboard/results/$id");
export const REPORT_TABS = [
  ["summary", "خلاصه نتایج"],
  ["scores", "نمرات و نمودارها"],
  ["interpretation", "تحلیل تخصصی"],
  ["answers", "پاسخ‌های مراجع"],
  ["science", "اطلاعات علمی آزمون"],
] as const;
type Tab = (typeof REPORT_TABS)[number][0];
export const AI_NOTICE =
  "این تحلیل ابزار کمکی برای بررسی تخصصی است و به‌تنهایی جایگزین ارزیابی و تشخیص روان‌شناس نمی‌شود.";

export interface ReportSearch {
  tab: Tab;
  aq: string;
  ap: number;
}
type OnSearch = (next: Partial<ReportSearch>, replace?: boolean) => void;
export function ReportPage() {
  const { id } = route.useParams();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <ScenarioGate label="گزارش تحلیل" requires="results">
      <ReportScreen
        id={id}
        search={search}
        onSearch={(next, replace = true) =>
          navigate({ to: ".", search: (p) => ({ ...p, ...next }), replace })
        }
      />
    </ScenarioGate>
  );
}
/** The single clinical report renderer. The hosting role shell supplies data, links and URL state. */
export function ReportScreen({
  id,
  search,
  onSearch,
}: {
  id: string;
  search: ReportSearch;
  onSearch: OnSearch;
}) {
  const host = useResultsHost();
  const query = useQuery(hostQueries(host).report(id));
  const model = useMemo(() => (query.data ? normalizeReport(query.data) : null), [query.data]);
  if (query.isPending) return <PageSkeleton label="گزارش تحلیل" />;
  if (query.isError || !model)
    return (
      <>
        <Crumbs
          items={[{ label: host.links.resultsLabel, to: host.links.results }, { label: "گزارش" }]}
        />
        <Section title="گزارش تحلیل">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      </>
    );
  return <ReportView m={model} search={search} onSearch={onSearch} />;
}
export function ReportView({
  m,
  search,
  onSearch,
}: {
  m: ReportModel;
  search: ReportSearch;
  onSearch: OnSearch;
}) {
  const { links } = useResultsHost();
  if (m.restriction || !m.capabilities.canViewReport)
    return (
      <ReportPermissionState
        title={
          m.restriction?.kind === "subscription"
            ? "دسترسی به این گزارش فعلاً ممکن نیست"
            : "اجازه مشاهده این گزارش را ندارید"
        }
        message={m.restriction?.message ?? "اجازه مشاهده این گزارش برای حساب شما فراهم نشده است."}
        renew={m.restriction?.kind === "subscription"}
        patientId={m.capabilities.canViewPatient ? m.patient.id : undefined}
      />
    );
  const hasScores = !!(m.primary || m.groups.length || m.validity);
  const tabs = REPORT_TABS.filter(([k]) =>
    k === "scores" ? hasScores : k === "answers" ? m.capabilities.canViewAnswers : true,
  );
  const tab: Tab = tabs.some(([k]) => k === search.tab) ? search.tab : "summary";
  const go = (t: Tab) => onSearch({ tab: t });
  const pdfReason =
    m.interpretationState !== "ready"
      ? "فایل PDF پس از آماده شدن تحلیل در دسترس قرار می‌گیرد."
      : "دانلود این گزارش برای حساب شما فعال نیست.";
  return (
    <>
      <Crumbs
        items={[
          { label: links.resultsLabel, to: links.results },
          { label: m.instrument.name ?? "گزارش" },
        ]}
      />
      <header className="ws-card rp-header">
        <div className="min-w-0">
          <div className="dash-today">گزارش تحلیل · فقط خواندنی</div>
          <h1>{m.instrument.name ?? "نام آزمون دریافت نشده"}</h1>
          {(m.instrument.englishName || m.instrument.code) && (
            <p className="rp-english">
              <bdi dir="ltr">
                {[m.instrument.englishName, m.instrument.code].filter(Boolean).join(" · ")}
              </bdi>
            </p>
          )}
          {m.assessment && <p className="rp-english">نسخهٔ تخصیص‌یافته: <bdi dir="ltr">{m.assessment.versionLabel}</bdi></p>}
          <dl className="rp-meta">
            <div>
              <dt>مراجع</dt>
              <dd>
                {m.patient.name} <bdi className="text-muted-foreground">{m.patient.code}</bdi>
              </dd>
            </div>
            {m.psychologist && (
              <div>
                <dt>روان‌شناس مسئول</dt>
                <dd>{m.psychologist.name}</dd>
              </div>
            )}
            <div>
              <dt>تکمیل آزمون</dt>
              <dd>{dateTime(m.completedAt)}</dd>
            </div>
            {m.generatedAt && (
              <div>
                <dt>تولید گزارش</dt>
                <dd>{dateTime(m.generatedAt)}</dd>
              </div>
            )}
            {m.submission && <div><dt>پاسخ‌های ثبت‌شده</dt><dd>{number(m.submission.answeredQuestionCount)} از {number(m.submission.questionCount)} پرسش</dd></div>}
            <div>
              <dt>وضعیت تحلیل</dt>
              <dd>
                <AnalysisStatusIndicator
                  status={
                    m.interpretationState === "restricted" ? "restricted" : m.interpretationState
                  }
                />
              </dd>
            </div>
          </dl>
        </div>
        <div className="rp-header-actions">
          <PdfDownloadAction id={m.id} allowed={m.capabilities.canDownloadPdf} reason={pdfReason} />
          {m.capabilities.canViewPatient && (
            <Button variant="outline" asChild>
              <Link
                to={links.patient as "/dashboard/patients/$id"}
                params={{ id: m.patient.id }}
                search={{ tab: "history" }}
              >
                <UserRound />
                مشاهده پرونده مراجع
              </Link>
            </Button>
          )}
        </div>
      </header>
      <div role="tablist" aria-label="بخش‌های گزارش" className="ws-tabs rp-tabs">
        {tabs.map(([key, label], i) => (
          <button
            key={key}
            role="tab"
            id={`rtab-${key}`}
            aria-selected={tab === key}
            aria-controls={`rpanel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => go(key)}
            onKeyDown={(e) => {
              const dir = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
              const next = tabs[(i + dir + tabs.length) % tabs.length];
              if (dir && next) {
                go(next[0]);
                document.getElementById(`rtab-${next[0]}`)?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`rpanel-${tab}`}
        aria-labelledby={`rtab-${tab}`}
        className="rp-panel"
      >
        {tab === "summary" && <Overview m={m} />}
        {tab === "scores" && <Scores m={m} />}
        {tab === "interpretation" && <Interpretation m={m} />}
        {tab === "answers" && <Answers id={m.id} search={search} onSearch={onSearch} />}
        {tab === "science" && <Science m={m} />}
      </div>
      <Link to={links.results as "/dashboard/results"} className="rp-back">
        <ArrowRight className="size-4" />
        بازگشت به {links.resultsLabel}
      </Link>
    </>
  );
}
function PrimaryResult({ m }: { m: ReportModel }) {
  if (!m.analysisAvailable)
    return (
      <div className="rp-primary">
        <span>وضعیت تحلیل</span>
        <strong className="rp-primary-text">تحلیل تخصصی تولید نشده است</strong>
        <p>پاسخ‌های ثبت‌شده و مشخصات نسخه در این صفحه نمایش داده می‌شود. هیچ نمره یا تفسیر بالینی در دسترس نیست.</p>
      </div>
    );
  if (m.personality)
    return (
      <div className="rp-primary">
        <span>تیپ شخصیتی اعلام‌شده توسط سامانه</span>
        <strong dir="ltr">{m.personality.code ?? "—"}</strong>
        {m.personality.label && <p>{m.personality.label}</p>}
        {m.personality.description && <small>{m.personality.description}</small>}
      </div>
    );
  if (m.primary)
    return (
      <div className="rp-primary">
        <span>{m.primary.name}</span>
        <strong>
          <ScoreValue value={m.primary.value} />
        </strong>
        <p>{m.primary.kindLabel}</p>
        {m.primary.classification && <small>طبقه‌بندی سامانه: {m.primary.classification}</small>}
      </div>
    );
  if (m.groups.length)
    return (
      <div className="rp-primary">
        <span>{m.resultTypeLabel}</span>
        <strong className="rp-primary-text">
          {number(m.groups.reduce((n, g) => n + g.scales.length, 0))} مقدار در{" "}
          {number(m.groups.length)} گروه
        </strong>
        <p>
          برای این آزمون نمره کل ارائه نمی‌شود؛ مقادیر هر مقیاس را در بخش «نمرات و نمودارها» ببینید.
        </p>
      </div>
    );
  return (
    <div className="rp-primary">
      <span>{m.resultTypeLabel}</span>
      <p>این گزارش نمره عددی ندارد و فقط شامل تحلیل متنی است.</p>
    </div>
  );
}
function Overview({ m }: { m: ReportModel }) {
  const facts: [string, string][] = [
    ["نوع نتیجه", m.resultTypeLabel],
    ["وضعیت آزمون", "تکمیل‌شده"],
    ["وضعیت نمره‌گذاری", m.scoringLabel],
    [
      "پرسش‌های پاسخ‌داده‌شده",
      m.responses?.total == null ? "اعلام نشده" : number(m.responses.total),
    ],
    ...(m.classification ? ([["طبقه‌بندی سامانه", m.classification]] as [string, string][]) : []),
    [
      "منبع تحلیل",
      m.interpretation
        ? { ai: "هوش مصنوعی", deterministic: "قاعده‌محور", unknown: "اعلام نشده" }[
            m.interpretation.source
          ]
        : "—",
    ],
    ...(m.validity
      ? ([["اعتبار پروفایل", m.validity.label ?? validityLabel(m.validity.status)]] as [
          string,
          string,
        ][])
      : []),
  ];
  return (
    <div className="rp-overview">
      <div className="ws-card rp-overview-main">
        <PrimaryResult m={m} />
        <dl className="rp-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {m.responses && m.responses.items.length > 0 && (
          <dl className="rp-facts rp-facts-inline">
            {m.responses.items.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>
                  <ScoreValue value={r.value} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="rp-overview-side">
        <ScientificNotice items={m.notices} />
        <ClinicalLimitationCard items={m.limitations} />
        <RiskFlags flags={m.riskFlags} />
      </div>
    </div>
  );
}
const validityLabel = (s: NonNullable<ReportModel["validity"]>["status"]) =>
  ({
    valid: "معتبر (اعلام سامانه)",
    invalid: "نامعتبر (اعلام سامانه)",
    undetermined: "تعیین نشده",
    unavailable: "اطلاعات اعتبار در دسترس نیست",
  })[s];
function Scores({ m }: { m: ReportModel }) {
  return (
    <div className="rp-stack">
      <ScientificNotice items={m.notices} />
      {m.primary && m.groups.length > 0 && (
        <Section title="نتیجه اصلی">
          <ScoreTable scales={[m.primary]} caption="نتیجه اصلی" />
        </Section>
      )}
      {m.groups.map((g) => (
        <Section
          key={g.id}
          title={g.title}
          action={g.kindLabel ? <span className="rp-kind">{g.kindLabel}</span> : undefined}
        >
          <ScoreTable scales={g.scales} caption={g.title} />
          {g.chart && <ProfileChart scales={g.scales} title={g.title} />}
        </Section>
      ))}
      {!m.groups.length && m.primary && (
        <Section title="نتیجه اصلی">
          <ScoreTable scales={[m.primary]} caption="نتیجه اصلی" />
        </Section>
      )}
      {m.validity && (
        <Section
          title="مقیاس‌های اعتبار"
          action={
            <span className={`rp-validity rp-validity-${m.validity.status}`}>
              {m.validity.label ?? validityLabel(m.validity.status)}
            </span>
          }
        >
          {m.validity.scales.length ? (
            <ScoreTable scales={m.validity.scales} caption="مقیاس‌های اعتبار" />
          ) : (
            <StateNote>نمرات مقیاس‌های اعتبار از سامانه دریافت نشده است.</StateNote>
          )}
          <p className="rp-footnote">
            وضعیت اعتبار فقط از سامانه دریافت می‌شود و از روی نمرات این مقیاس‌ها برداشت نمی‌شود.
          </p>
        </Section>
      )}
    </div>
  );
}
function Interpretation({ m }: { m: ReportModel }) {
  const st = m.interpretationState;
  if (st === "processing")
    return (
      <StateNote icon="wait">
        تحلیل تخصصی این آزمون در حال آماده‌سازی است. نمرات قابل نمایش در بخش‌های دیگر در دسترس‌اند؛
        پس از آماده شدن، متن تحلیل در همین بخش نمایش داده می‌شود.
      </StateNote>
    );
  if (st === "failed")
    return (
      <StateNote icon="error">
        تولید تحلیل تخصصی برای این آزمون با خطا روبه‌رو شد. نتایج نمره‌گذاری‌شده همچنان قابل مشاهده
        است. در صورت نیاز با پشتیبانی روانچک تماس بگیرید.
      </StateNote>
    );
  if (st === "restricted")
    return (
      <StateNote>
        {m.interpretationMessage ?? "تحلیل تخصصی برای این آزمون محدود شده است."}
      </StateNote>
    );
  if (!m.analysisAvailable)
    return (
      <StateNote>
        ثبت پاسخ‌ها از تکمیل آزمون مستقل است. تحلیل تخصصی برای این ارسال در سامانه موجود نیست؛ این صفحه نمره، تشخیص یا توصیه ایجاد نمی‌کند.
      </StateNote>
    );
  if (!m.interpretation)
    return (
      <StateNote>
        {m.interpretationMessage ??
          "تحلیل تخصصی برای این آزمون در دسترس نیست. نتایج موجود در بخش‌های دیگر قابل مشاهده است."}
      </StateNote>
    );
  const { sections, source } = m.interpretation;
  const titled = sections.filter((s) => s.title);
  return (
    <div className="rp-reading">
      {titled.length > 2 && (
        <>
          <nav className="rp-toc rp-toc-desktop" aria-label="فهرست بخش‌های تحلیل">
            <strong>
              <ListTree className="size-4" />
              فهرست بخش‌ها
            </strong>
            <ol>
              {titled.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <details className="rp-toc rp-toc-mobile">
            <summary>فهرست بخش‌ها ({number(titled.length)})</summary>
            <ol>
              {titled.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
      <article className="rp-article">
        <div className="rp-article-head">
          <SourceBadge source={source} />
        </div>
        {source !== "deterministic" && <p className="rp-ai-notice">{AI_NOTICE}</p>}
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="rp-article-section">
            {s.title && <h2>{s.title}</h2>}
            <RichText text={s.body} />
          </section>
        ))}
      </article>
    </div>
  );
}
function Answers({ id, search: s, onSearch }: { id: string; search: ReportSearch; onSearch: OnSearch }) {
  const host = useResultsHost();
  const query = useQuery(hostQueries(host).answers(id, { search: s.aq, page: s.ap }));
  const set = (next: { aq?: string; ap?: number }) => onSearch({ ap: 1, ...next });
  return (
    <Section
      title="پاسخ‌های مراجع"
      action={
        query.data && (
          <span className="rp-kind">
            {number(query.data.answeredCount)} پاسخ ثبت‌شده از {number(query.data.questionCount)}{" "}
            پرسش
          </span>
        )
      }
    >
      <div className="ws-filters">
        <div className="dash-search ws-search">
          <Search className="size-4" />
          <Input
            value={s.aq}
            onChange={(e) => set({ aq: e.target.value })}
            aria-label="جستجو در متن یا شماره پرسش"
            placeholder="متن یا شماره پرسش…"
          />
        </div>
      </div>
      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data.items.length ? (
        <StateNote>پرسشی با این جستجو پیدا نشد.</StateNote>
      ) : (
        <>
          <div className="dash-table-wrap">
            <table className="rp-table rp-answers">
              <thead>
                <tr>
                  <th scope="col">شماره سؤال</th>
                  <th scope="col">متن سؤال</th>
                  <th scope="col">پاسخ ثبت‌شده</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((a) => (
                  <tr key={a.questionId ?? a.number}>
                    <td className="rp-num">{number(a.number)}</td>
                    <th scope="row">
                      <div className="flex items-center gap-3">
                        {(a.kind === "image" || a.imageUrl) &&
                          (a.imageUrl ? (
                            <img
                              src={a.imageUrl}
                              alt={a.imageAlt || `تصویر پرسش ${number(a.number)}`}
                              className="rp-qimg"
                              loading="lazy"
                            />
                          ) : (
                            <span className="rp-qimg" aria-hidden="true">
                              <ImageIcon className="size-4" />
                            </span>
                          ))}
                        <span>{a.question}</span>
                      </div>
                    </th>
                    <td>
                      {a.selectedOptions?.length ? (
                        <ul className="space-y-2">
                          {a.selectedOptions.map((option) => <li key={option.id} className="flex items-center gap-2">
                            {option.imageUrl && <img src={option.imageUrl} alt={option.imageAlt} className="rp-qimg" loading="lazy" />}
                            <span>{option.text || option.imageAlt || "گزینهٔ تصویری انتخاب‌شده"}</span>
                          </li>)}
                        </ul>
                      ) : a.answers.length ? (
                        a.answers.join("، ")
                      ) : (
                        <span className="rp-null">بدون پاسخ</span>
                      )}
                      {a.kind === "multiple" && (
                        <small className="block text-muted-foreground">چندگزینه‌ای</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            noun="پرسش"
            onChange={(ap) => onSearch({ ap }, false)}
          />
        </>
      )}
    </Section>
  );
}
function Science({ m }: { m: ReportModel }) {
  return (
    <div className="rp-stack">
      <Section title="اطلاعات علمی آزمون">
        {m.scientific.length ? (
          <dl className="ws-info-grid">
            {m.scientific.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{/^[\x20-\x7E]+$/.test(r.value) ? <bdi dir="ltr">{r.value}</bdi> : r.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <StateNote>اطلاعات علمی این آزمون از سامانه دریافت نشده است.</StateNote>
        )}
      </Section>
      <ScientificNotice items={m.notices} />
      <ClinicalLimitationCard items={m.limitations} />
      <Section title="منابع علمی">
        {m.references.length ? (
          <ol className="rp-refs">
            {m.references.map((r) => (
              <li key={r.citation}>
                <bdi>{r.citation}</bdi>
                {r.doi && (
                  <a
                    href={`https://doi.org/${r.doi}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    dir="ltr"
                  >
                    DOI: {r.doi}
                  </a>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <StateNote>منبع علمی برای این گزارش از سامانه دریافت نشده است.</StateNote>
        )}
      </Section>
      {(m.technical.length > 0 || m.conflicts.length > 0 || m.unknownFields.length > 0) && (
        <details className="ws-card rp-tech">
          <summary>جزئیات فنی (برای بررسی همکار فنی)</summary>
          <dl>
            <div>
              <dt>منبع قرارداد</dt>
              <dd>
                {
                  {
                    top: "clinician_contract",
                    nested: "result.clinician_contract",
                    none: "دریافت نشده",
                  }[m.contractSource]
                }
              </dd>
            </div>
            {m.technical.map((t) => (
              <div key={t.label}>
                <dt dir="ltr">{t.label}</dt>
                <dd dir="ltr">{t.value}</dd>
              </div>
            ))}
            {m.conflicts.length > 0 && (
              <div>
                <dt>فیلدهای ناهمخوان (مقدار قرارداد نمایش داده شد)</dt>
                <dd dir="ltr">{m.conflicts.join(", ")}</dd>
              </div>
            )}
            {m.unknownFields.length > 0 && (
              <div>
                <dt>فیلدهای اضافه دریافت‌شده</dt>
                <dd dir="ltr">{m.unknownFields.join(", ")}</dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </div>
  );
}
