import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Info, LayoutGrid, List, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDashboard } from "@/features/dashboard/context";
import { number, Section } from "@/features/dashboard/shared";
import { workspaceQueries } from "@/services/workspace-api";
import type { AssessmentSummary } from "@/types/workspace";
import {
  AssessmentFacts,
  Crumbs,
  EXPIRED_REASON,
  ListSkeleton,
  MediaPlaceholder,
  PageHeading,
  PageSkeleton,
  Pagination,
  QueryError,
  RestrictedNote,
  ScenarioGate,
} from "./ui";

const libraryRoute = getRouteApi("/dashboard/assessments/");
const detailRoute = getRouteApi("/dashboard/assessments/$id");

export function AssessmentCard({
  assessment,
  list = false,
}: {
  assessment: AssessmentSummary;
  list?: boolean;
}) {
  const { data } = useDashboard();
  const canCreate = data.capabilities.canAssign && assessment.availability === "available";
  return (
    <article className={`ws-card ws-assessment ${list ? "ws-assessment-list" : ""}`}>
      <MediaPlaceholder src={assessment.imageUrl} label={assessment.title} compact={list} />
      <div className="ws-assessment-body">
        <div className="ws-assessment-meta">
          <span className="ws-chip">{assessment.categoryName}</span>
          {assessment.featured && <span className="ws-chip">ویژه</span>}
          {assessment.availability === "unavailable" && (
            <span className="ws-chip ws-chip-muted">فعلاً در دسترس نیست</span>
          )}
        </div>
        <h3>{assessment.title}</h3>
        <bdi dir="ltr" className="ws-english">
          {assessment.englishTitle
            ? `${assessment.englishTitle} · ${assessment.code}`
            : assessment.code}
        </bdi>
        <p>{assessment.description}</p>
        <AssessmentFacts assessment={assessment} />
        <div className="ws-card-actions">
          {canCreate ? (
            <Button asChild size="sm">
              <Link to="/dashboard/assignments/new" search={{ assessment: assessment.id }}>
                <Plus />
                ایجاد آزمون
              </Link>
            </Button>
          ) : (
            <Button
              size="sm"
              disabled
              title={data.capabilities.canAssign ? "این آزمون فعلاً در دسترس نیست" : EXPIRED_REASON}
            >
              <Plus />
              ایجاد آزمون
            </Button>
          )}
          <Button asChild size="sm" variant="ghost">
            <Link to="/dashboard/assessments/$id" params={{ id: assessment.id }}>
              مشاهده جزئیات
              <ArrowLeft />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
export function AssessmentLibraryPage() {
  return (
    <ScenarioGate label="بانک آزمون‌ها">
      <Library />
    </ScenarioGate>
  );
}
function Library() {
  const search = libraryRoute.useSearch();
  const navigate = libraryRoute.useNavigate();
  const { state, data: overview } = useDashboard();
  const categories = useQuery(workspaceQueries.categories());
  const list = useQuery(
    workspaceQueries.assessments({
      search: search.q,
      category: search.category,
      sort: search.sort,
      page: search.page,
    }),
  );
  const set = (next: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: 1, ...next }), replace: true });
  const items = state === "empty" ? [] : (list.data?.items ?? []);
  return (
    <>
      <PageHeading
        eyebrow="ارزیابی‌ها"
        title="بانک آزمون‌ها"
        description="آزمون مناسب را بیابید، جزئیات آن را مرور کنید و برای مراجع خود لینک اختصاصی ایجاد کنید."
      />
      {!overview.capabilities.canAssign && <RestrictedNote>{EXPIRED_REASON}</RestrictedNote>}
      <div className="ws-toolbar">
        <div className="dash-search ws-search">
          <Search className="size-4" />
          <Input
            value={search.q}
            onChange={(e) => set({ q: e.target.value })}
            aria-label="جستجوی آزمون"
            placeholder="جستجو با نام یا نام اختصاری آزمون…"
          />
        </div>
        <div className="ws-toolbar-end">
          <label className="ws-inline-label">
            <span>مرتب‌سازی</span>
            <select
              className="ws-select"
              value={search.sort}
              onChange={(e) => set({ sort: e.target.value as typeof search.sort })}
            >
              <option value="title">نام آزمون</option>
              <option value="questions">تعداد پرسش</option>
              <option value="duration">کوتاه‌ترین زمان</option>
            </select>
          </label>
          <div role="group" aria-label="نوع نمایش" className="ws-view-toggle">
            <Button
              variant="ghost"
              size="icon"
              aria-label="نمایش شبکه‌ای"
              aria-pressed={search.view === "grid"}
              onClick={() =>
                navigate({ to: ".", search: (p) => ({ ...p, view: "grid" }), replace: true })
              }
            >
              <LayoutGrid />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="نمایش فهرستی"
              aria-pressed={search.view === "list"}
              onClick={() =>
                navigate({ to: ".", search: (p) => ({ ...p, view: "list" }), replace: true })
              }
            >
              <List />
            </Button>
          </div>
        </div>
      </div>
      <div role="group" aria-label="دسته‌بندی آزمون‌ها" className="ws-categories">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!search.category}
          onClick={() => set({ category: "" })}
        >
          همه آزمون‌ها
        </Button>
        {categories.data?.map((c) => (
          <Button
            key={c.id}
            variant="ghost"
            size="sm"
            aria-pressed={search.category === c.id}
            onClick={() => set({ category: c.id })}
          >
            {c.name}
          </Button>
        ))}
      </div>
      {list.isError ? (
        <Section title="آزمون‌ها">
          <QueryError error={list.error} onRetry={() => list.refetch()} />
        </Section>
      ) : list.isPending ? (
        <div className="ws-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="dash-skeleton h-72" />
          ))}
        </div>
      ) : (
        <>
          <p className="ws-count" aria-live="polite">
            {number(state === "empty" ? 0 : list.data.total)} آزمون
          </p>
          {items.length ? (
            <div
              className={search.view === "list" ? "ws-stack" : "ws-grid"}
              aria-busy={list.isFetching}
            >
              {items.map((a) => (
                <AssessmentCard key={a.id} assessment={a} list={search.view === "list"} />
              ))}
            </div>
          ) : (
            <div className="ws-card dash-empty">
              <BookOpen className="size-7" />
              <p>
                {state === "empty"
                  ? "هنوز آزمونی در بانک آزمون‌ها منتشر نشده است."
                  : "آزمونی با این جستجو یا دسته‌بندی پیدا نشد."}
              </p>
              {state !== "empty" && (
                <Button variant="link" onClick={() => set({ q: "", category: "" })}>
                  پاک کردن فیلترها
                </Button>
              )}
            </div>
          )}
          {items.length > 0 && (
            <Pagination
              page={list.data.page}
              pageSize={list.data.pageSize}
              total={list.data.total}
              noun="آزمون"
              onChange={(page) => navigate({ to: ".", search: (p) => ({ ...p, page }) })}
            />
          )}
        </>
      )}
    </>
  );
}
export function AssessmentDetailPage() {
  return (
    <ScenarioGate label="جزئیات آزمون">
      <Detail />
    </ScenarioGate>
  );
}
function Detail() {
  const { id } = detailRoute.useParams();
  const { data: overview } = useDashboard();
  const query = useQuery(workspaceQueries.assessment(id));
  if (query.isPending) return <PageSkeleton label="جزئیات آزمون" />;
  if (query.isError)
    return (
      <>
        <Crumbs
          items={[
            { label: "بانک آزمون‌ها", to: "/dashboard/assessments" },
            { label: "جزئیات آزمون" },
          ]}
        />
        <Section title="جزئیات آزمون">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      </>
    );
  const a = query.data;
  const canCreate = overview.capabilities.canAssign && a.availability === "available";
  const block = (title: string, body: string | null) =>
    body && (
      <Section title={title}>
        <p className="ws-prose">{body}</p>
      </Section>
    );
  return (
    <>
      <Crumbs
        items={[{ label: "بانک آزمون‌ها", to: "/dashboard/assessments" }, { label: a.title }]}
      />
      <div className="ws-card ws-detail-hero">
        <MediaPlaceholder src={a.imageUrl} label={a.title} />
        <div className="min-w-0">
          <span className="ws-chip">{a.categoryName}</span>
          <h1>{a.title}</h1>
          <bdi dir="ltr" className="ws-english">
            {a.englishTitle ? `${a.englishTitle} · ${a.code}` : a.code}
          </bdi>
          <p>{a.description}</p>
          <AssessmentFacts assessment={a} />
          <div className="ws-card-actions">
            {canCreate ? (
              <Button asChild>
                <Link to="/dashboard/assignments/new" search={{ assessment: a.id }}>
                  <Plus />
                  ایجاد آزمون برای مراجع
                </Link>
              </Button>
            ) : (
              <Button disabled>
                <Plus />
                ایجاد آزمون برای مراجع
              </Button>
            )}
          </div>
          {!canCreate && (
            <RestrictedNote>
              {overview.capabilities.canAssign
                ? "این آزمون فعلاً برای ایجاد در دسترس نیست."
                : EXPIRED_REASON}
            </RestrictedNote>
          )}
        </div>
      </div>
      <div className="ws-detail-grid">
        {block("توضیحات تکمیلی", a.details)}
        {block("کاربرد آزمون", a.application)}
        {block("دستورالعمل اجرا", a.instructions)}
        {(a.references.length > 0 || a.limitations.length > 0) && (
          <Section title="منابع علمی و محدودیت‌ها">
            <div className="ws-prose">
              {a.references.length > 0 && (
                <ul>
                  {a.references.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              {a.limitations.length > 0 && (
                <ul>
                  {a.limitations.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        )}
      </div>
      <p className="ws-footnote">
        <Info className="size-3.5 shrink-0" />
        اطلاعات علمی این صفحه فقط از سامانه روانچک دریافت می‌شود. کلید نمره‌گذاری در این بخش نمایش
        داده نمی‌شود.
      </p>
    </>
  );
}
