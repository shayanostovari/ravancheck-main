import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ClipboardCheck, Send, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { date, number, Section } from "@/features/dashboard/shared";
import {
  Crumbs,
  fullDate,
  ListSkeleton,
  PageHeading,
  PageSkeleton,
  Pagination,
  QueryError,
} from "@/features/workspace/ui";
import { clinicQueries } from "@/services/clinic-api";
import type { ClinicPsychologistSummary } from "@/types/clinic";
import { EmbeddedAssignments } from "./assignments";
import { useClinic } from "./context";
import { ClinicActivityTimeline } from "./overview";
import { EmbeddedPatients } from "./patients";
import { EmbeddedResults } from "./results";
import {
  ClearFilters,
  ClinicEmptyState,
  ClinicGate,
  MEMBERSHIP_LABELS,
  MembershipStatusIndicator,
  PersonAvatar,
  ReadOnlyBadge,
  SearchBox,
  SelectFilter,
  StatCard,
  TabPanel,
  Tabs,
} from "./ui";

const listRoute = getRouteApi("/clinic/psychologists/");
const detailRoute = getRouteApi("/clinic/psychologists/$id");
const fullName = (m: ClinicPsychologistSummary) => `${m.firstName} ${m.lastName}`;

/** One member card. The only action is viewing details; there is no edit, remove or impersonate. */
export function PsychologistSummaryCard({ member: m }: { member: ClinicPsychologistSummary }) {
  return (
    <article className="ws-card cl-member">
      <header>
        <PersonAvatar photo={m.photo} initials={m.initials} />
        <div className="min-w-0">
          <h3>{fullName(m)}</h3>
          {m.licenseNumber && (
            <small>
              شماره نظام: <bdi>{m.licenseNumber}</bdi>
            </small>
          )}
        </div>
        <MembershipStatusIndicator status={m.membership.status} label={m.membership.statusLabel} />
      </header>
      <dl className="ws-mini-facts">
        <div>
          <dt>مراجعین</dt>
          <dd>{number(m.patientCount)}</dd>
        </div>
        <div>
          <dt>آزمون‌های ارسالی</dt>
          <dd>{number(m.assignedCount)}</dd>
        </div>
        <div>
          <dt>تکمیل‌شده</dt>
          <dd>{number(m.completedCount)}</dd>
        </div>
      </dl>
      <footer>
        <small>آخرین فعالیت: {m.lastActivityAt ? date(m.lastActivityAt) : "—"}</small>
        <Button asChild variant="outline" size="sm">
          <Link to="/clinic/psychologists/$id" params={{ id: m.id }} search={{ tab: "overview" }}>
            مشاهده جزئیات
          </Link>
        </Button>
      </footer>
    </article>
  );
}
export function ClinicPsychologistsPage() {
  return (
    <ClinicGate label="روان‌شناسان کلینیک" requires="canViewPsychologists">
      <PsychologistDirectory />
    </ClinicGate>
  );
}
function PsychologistDirectory() {
  const q = listRoute.useSearch();
  const navigate = listRoute.useNavigate();
  const { overview } = useClinic();
  const query = useQuery(clinicQueries.psychologists(q));
  const set = (next: Partial<typeof q>) =>
    navigate({ to: ".", search: (p) => ({ ...p, page: 1, ...next }), replace: true });
  const filtered = !!(q.search || q.status !== "all");
  const items = query.data?.items ?? [];
  const seats = overview.subscription;
  return (
    <>
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="روان‌شناسان کلینیک"
        description={
          overview.content.pageDescriptions.psychologists ??
          "روان‌شناسان عضو کلینیک و خلاصه فعالیت عملیاتی هر یک."
        }
      />
      <p className="ws-count">
        {query.data ? `${number(query.data.total)} روان‌شناس` : "—"}
        {seats.includedSeats !== null &&
          ` · ${number(seats.assignedSeats)} از ${number(seats.includedSeats)} ظرفیت اشتراک اختصاص یافته`}
      </p>
      <Section title="فهرست اعضا" action={<ReadOnlyBadge />}>
        <div className="ws-filters">
          <div className="ws-filter-fields">
            <SearchBox
              value={q.search}
              onChange={(search) => set({ search })}
              label="جستجوی نام روان‌شناس"
              placeholder="نام روان‌شناس…"
            />
            {!!query.data?.statuses.length && (
              <SelectFilter
                label="وضعیت عضویت"
                value={q.status}
                onChange={(status) => set({ status: status as typeof q.status })}
                options={[
                  ["all", "همه وضعیت‌ها"],
                  ...query.data.statuses.map((s) => [s, MEMBERSHIP_LABELS[s]] as const),
                ]}
              />
            )}
            {filtered && <ClearFilters onClear={() => set({ search: "", status: "all" })} />}
          </div>
        </div>
        {query.isPending ? (
          <ListSkeleton />
        ) : query.isError ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : !items.length ? (
          <ClinicEmptyState icon={Users}>
            {filtered
              ? "روان‌شناسی با این مشخصات پیدا نشد."
              : "هنوز روان‌شناسی به این کلینیک اختصاص نیافته است. اعضا از سوی پشتیبانی روانچک ثبت می‌شوند."}
          </ClinicEmptyState>
        ) : (
          <>
            <div className="cl-members">
              {items.map((m) => (
                <PsychologistSummaryCard key={m.id} member={m} />
              ))}
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              noun="روان‌شناس"
              onChange={(page) => navigate({ to: ".", search: (p) => ({ ...p, page }) })}
            />
          </>
        )}
      </Section>
    </>
  );
}

const DETAIL_TABS = [
  ["overview", "نمای کلی"],
  ["patients", "مراجعین"],
  ["assignments", "آزمون‌های ارسالی"],
  ["results", "نتایج و تحلیل‌ها"],
] as const;
export function ClinicPsychologistPage() {
  return (
    <ClinicGate label="جزئیات روان‌شناس" requires="canViewPsychologists">
      <PsychologistDetails />
    </ClinicGate>
  );
}
function PsychologistDetails() {
  const { id } = detailRoute.useParams();
  const { tab } = detailRoute.useSearch();
  const navigate = detailRoute.useNavigate();
  const { overview } = useClinic();
  const query = useQuery(clinicQueries.psychologist(id));
  const crumbs = (label: string) => (
    <Crumbs items={[{ label: "روان‌شناسان کلینیک", to: "/clinic/psychologists" }, { label }]} />
  );
  if (query.isPending) return <PageSkeleton label="جزئیات روان‌شناس" />;
  if (query.isError)
    return (
      <>
        {crumbs("جزئیات")}
        <Section title="جزئیات روان‌شناس">
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Section>
      </>
    );
  const m = query.data;
  const caps = overview.capabilities;
  const restricted = (label: string) => (
    <Section title={label}>
      <ClinicEmptyState>مشاهده این بخش برای حساب مدیر کلینیک فعال نشده است.</ClinicEmptyState>
    </Section>
  );
  return (
    <>
      {crumbs(fullName(m))}
      <div className="ws-card ws-profile-head">
        <div className="ws-profile-id">
          <PersonAvatar photo={m.photo} initials={m.initials} large />
          <div className="min-w-0">
            <h1>{fullName(m)}</h1>
            <p>
              {m.membership.roleLabel ?? "عضو کلینیک"}
              {m.licenseNumber && (
                <>
                  {" "}
                  · شماره نظام <bdi>{m.licenseNumber}</bdi>
                </>
              )}
            </p>
            <p className="text-muted-foreground">
              {m.membership.joinedAt && `عضویت از ${fullDate(m.membership.joinedAt)}`}
              {m.membership.endedAt && ` تا ${fullDate(m.membership.endedAt)}`}
            </p>
          </div>
        </div>
        <MembershipStatusIndicator status={m.membership.status} label={m.membership.statusLabel} />
        <div className="ws-heading-actions">
          <ReadOnlyBadge />
        </div>
      </div>
      <Tabs
        tabs={DETAIL_TABS}
        value={tab}
        onChange={(next) => navigate({ to: ".", search: { tab: next }, replace: true })}
        label="بخش‌های جزئیات روان‌شناس"
        prefix="cps"
      />
      <TabPanel prefix="cps" tab={tab}>
        {tab === "overview" && (
          <>
            <div className="dash-stats cl-stats-3">
              <StatCard label="مراجعین" value={m.patientCount} icon={UserRound} />
              <StatCard label="آزمون‌های ارسالی" value={m.assignedCount} icon={Send} />
              <StatCard
                label="آزمون‌های تکمیل‌شده"
                value={m.completedCount}
                icon={ClipboardCheck}
              />
            </div>
            <Section title="فعالیت‌های اخیر">
              <ClinicActivityTimeline items={m.recentActivity} hidePsychologist />
            </Section>
          </>
        )}
        {tab === "patients" &&
          (caps.canViewPatients ? (
            <EmbeddedPatients fixedPsychologist={m.id} title="مراجعین این روان‌شناس" />
          ) : (
            restricted("مراجعین")
          ))}
        {tab === "assignments" &&
          (caps.canViewAssignments ? (
            <EmbeddedAssignments fixedPsychologist={m.id} title="آزمون‌های ارسالی این روان‌شناس" />
          ) : (
            restricted("آزمون‌های ارسالی")
          ))}
        {tab === "results" &&
          (caps.canViewResults ? (
            <EmbeddedResults fixedPsychologist={m.id} title="نتایج مراجعین این روان‌شناس" />
          ) : (
            restricted("نتایج و تحلیل‌ها")
          ))}
      </TabPanel>
    </>
  );
}
