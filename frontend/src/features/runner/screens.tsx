import type { ReactNode } from "react";
import {
  CalendarX2,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Clock,
  FileQuestion,
  Info,
  ListChecks,
  Loader2,
  ShieldAlert,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContentImage } from "@/features/content/media";
import type {
  AssessmentIntroduction,
  BlockedAccessState,
  RunnerContent,
} from "@/types/runner";
import { fa } from "./layout";

function StateScreen({
  icon: Icon,
  tone = "neutral",
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  tone?: "neutral" | "success" | "warning";
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rn-state" aria-labelledby="rn-state-title">
      <span className={`rn-state-icon rn-state-icon-${tone}`} aria-hidden="true">
        <Icon />
      </span>
      <h1 id="rn-state-title" tabIndex={-1}>
        {title}
      </h1>
      {children}
      {actions && <div className="rn-state-actions">{actions}</div>}
    </section>
  );
}
const ContactNote = ({ content }: { content: RunnerContent }) =>
  content.contactNote ? <p className="rn-state-note">{content.contactNote}</p> : null;

export function RunnerLoadingSkeleton() {
  return (
    <section className="rn-state" role="status" aria-live="polite">
      <Loader2 className="rn-spinner animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <p className="rn-loading-text">در حال آماده‌سازی آزمون...</p>
    </section>
  );
}

export function ExpiredAssessmentScreen({ content }: { content: RunnerContent }) {
  return (
    <StateScreen icon={CalendarX2} tone="warning" title="اعتبار لینک آزمون به پایان رسیده است">
      <p>برای دریافت لینک جدید، لطفاً با روان‌شناس خود در ارتباط باشید.</p>
      <ContactNote content={content} />
    </StateScreen>
  );
}
export function CompletedAssessmentScreen() {
  return (
    <StateScreen icon={ClipboardCheck} title="این آزمون قبلاً تکمیل شده است">
      <p>پاسخ‌های این آزمون قبلاً ثبت شده‌اند و امکان پاسخ‌دهی مجدد وجود ندارد.</p>
    </StateScreen>
  );
}
/** Invalid and revoked links share one neutral message so nothing about a record is revealed. */
export function InvalidAssessmentScreen({ content }: { content: RunnerContent }) {
  return (
    <StateScreen icon={ShieldAlert} title="این لینک آزمون قابل استفاده نیست">
      <p>
        ممکن است لینک کامل وارد نشده باشد یا دیگر فعال نباشد. لطفاً لینک را دوباره بررسی کنید یا از
        روان‌شناس خود لینک تازه‌ای بخواهید.
      </p>
      <ContactNote content={content} />
    </StateScreen>
  );
}
export function AssessmentUnavailableScreen({
  reason,
  content,
  onRetry,
  retrying,
}: {
  reason: "unavailable" | "temporarily_unavailable" | "unsupported" | "error";
  content?: RunnerContent;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const retry = onRetry && (
    <Button onClick={onRetry} disabled={retrying}>
      {retrying && <Loader2 className="animate-spin" />}
      تلاش دوباره
    </Button>
  );
  if (reason === "error")
    return (
      <StateScreen icon={WifiOff} tone="warning" title="آزمون بارگذاری نشد" actions={retry}>
        <p>ارتباط با سرویس روانچک برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.</p>
      </StateScreen>
    );
  if (reason === "temporarily_unavailable")
    return (
      <StateScreen icon={Clock} tone="warning" title="آزمون موقتاً در دسترس نیست" actions={retry}>
        <p>لطفاً چند دقیقه دیگر دوباره تلاش کنید. لینک شما با این پیام تغییری نمی‌کند.</p>
      </StateScreen>
    );
  if (reason === "unsupported")
    return (
      <StateScreen icon={FileQuestion} title="نمایش این آزمون در حال حاضر ممکن نیست">
        <p>
          بخشی از این آزمون در این نسخه قابل نمایش نیست و برای حفظ درستی آزمون، هیچ سؤالی نمایش داده
          نمی‌شود. لطفاً موضوع را به روان‌شناس خود اطلاع دهید.
        </p>
        {content && <ContactNote content={content} />}
      </StateScreen>
    );
  return (
    <StateScreen icon={CircleHelp} title="این آزمون در دسترس نیست">
      <p>در حال حاضر امکان پاسخ‌دهی به این آزمون وجود ندارد. لطفاً با روان‌شناس خود در ارتباط باشید.</p>
      {content && <ContactNote content={content} />}
    </StateScreen>
  );
}
/** One switch for every backend-reported blocked link state. */
export function BlockedAccessScreen({
  state,
  content,
  onRetry,
  retrying,
}: {
  state: BlockedAccessState;
  content: RunnerContent;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  switch (state) {
    case "expired":
      return <ExpiredAssessmentScreen content={content} />;
    case "completed":
      return <CompletedAssessmentScreen />;
    case "invalid":
    case "revoked":
      return <InvalidAssessmentScreen content={content} />;
    case "temporarily_unavailable":
      return (
        <AssessmentUnavailableScreen
          reason={state}
          content={content}
          {...(onRetry ? { onRetry } : {})}
          {...(retrying !== undefined ? { retrying } : {})}
        />
      );
    case "unsupported":
    case "unavailable":
      return <AssessmentUnavailableScreen reason={state} content={content} />;
  }
}

const DEFAULT_COMPLETION_TITLE = "آزمون شما با موفقیت تکمیل شد";
const DEFAULT_COMPLETION_BODY =
  "پاسخ‌های شما ثبت شدند. نتیجه آزمون توسط روان‌شناس شما بررسی خواهد شد.";
/** Shown only after Django confirms acceptance. Never shows scores, results or timings. */
export function AssessmentCompletionScreen({ content }: { content: RunnerContent }) {
  return (
    <StateScreen
      icon={CircleCheck}
      tone="success"
      title={content.completionTitle ?? DEFAULT_COMPLETION_TITLE}
    >
      <p className="rn-pre">{content.completionBody ?? DEFAULT_COMPLETION_BODY}</p>
      <p className="rn-state-note">اکنون می‌توانید این صفحه را ببندید.</p>
    </StateScreen>
  );
}

/** The outcome of sending is not known: nothing is claimed either way and nothing is re-sent. */
export function UnknownOutcomeScreen({
  checking,
  checkFailed,
  onCheck,
}: {
  checking: boolean;
  checkFailed: boolean;
  onCheck: () => void;
}) {
  return (
    <StateScreen
      icon={TriangleAlert}
      tone="warning"
      title="وضعیت ثبت پاسخ‌ها مشخص نیست"
      actions={
        <Button onClick={onCheck} disabled={checking}>
          {checking && <Loader2 className="animate-spin" />}
          {checking ? "در حال بررسی…" : "بررسی وضعیت ثبت"}
        </Button>
      }
    >
      <p>
        هنگام ارسال، پاسخی از سرویس دریافت نشد؛ بنابراین نمی‌دانیم پاسخ‌های شما ثبت شده‌اند یا نه.
        لطفاً این صفحه را نبندید و وضعیت را بررسی کنید. پاسخ‌های شما تا روشن شدن وضعیت در همین صفحه
        باقی می‌مانند و دوباره خودکار ارسال نمی‌شوند.
      </p>
      {checkFailed && (
        <p className="rn-alert" role="alert">
          بررسی وضعیت ممکن نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.
        </p>
      )}
    </StateScreen>
  );
}

export function UnsavedAnswersNotice() {
  return (
    <div className="rn-notice rn-notice-warning" role="note">
      <Info aria-hidden="true" />
      <p>
        پاسخ‌های شما تا پیش از «ثبت نهایی» ذخیره نمی‌شوند. اگر صفحه را ببندید، تازه‌سازی کنید یا از
        آن خارج شوید، پاسخ‌های داده‌شده از بین می‌رود و باید آزمون را از ابتدا شروع کنید.
      </p>
    </div>
  );
}

export function AssessmentIntroductionScreen({
  introduction,
  questionCount,
  help,
  onStart,
}: {
  introduction: AssessmentIntroduction;
  questionCount: number;
  help: string | null;
  onStart: () => void;
}) {
  const i = introduction;
  const people = [
    i.psychologist ? { label: "روان‌شناس", name: i.psychologist.name } : null,
    i.clinic ? { label: "مرکز", name: i.clinic.name } : null,
  ].filter((x) => x !== null);
  return (
    <section className="rn-intro" aria-labelledby="rn-intro-title">
      {i.cover && (
        <ContentImage media={i.cover} eager fallback={null} className="rn-intro-cover" />
      )}
      <header>
        <h1 id="rn-intro-title">{i.titleFa}</h1>
        {i.titleEn && (
          <p className="rn-intro-en" dir="ltr" lang="en">
            {i.titleEn}
          </p>
        )}
        {i.description && <p className="rn-intro-description rn-pre">{i.description}</p>}
      </header>
      <dl className="rn-facts">
        <div>
          <dt>
            <ListChecks aria-hidden="true" />
            تعداد سؤال‌ها
          </dt>
          <dd>{fa(questionCount)} سؤال</dd>
        </div>
        {i.estimatedMinutes !== null && (
          <div>
            <dt>
              <Clock aria-hidden="true" />
              زمان تقریبی
            </dt>
            <dd>حدود {fa(i.estimatedMinutes)} دقیقه</dd>
          </div>
        )}
        {people.map((p) => (
          <div key={p.label}>
            <dt>{p.label}</dt>
            <dd dir="auto">{p.name}</dd>
          </div>
        ))}
      </dl>
      {i.instructions && (
        <div className="rn-block">
          <h2>راهنمای پاسخ‌دهی</h2>
          <p className="rn-pre">{i.instructions}</p>
        </div>
      )}
      {i.notices.length > 0 && (
        <ul className="rn-notices">
          {i.notices.map((notice, index) => (
            <li key={index} className="rn-notice">
              <Info aria-hidden="true" />
              <p className="rn-pre">{notice}</p>
            </li>
          ))}
        </ul>
      )}
      <UnsavedAnswersNotice />
      {help && <p className="rn-help rn-pre">{help}</p>}
      <div className="rn-intro-action">
        <Button size="lg" className="rn-primary" onClick={onStart}>
          شروع آزمون
        </Button>
      </div>
    </section>
  );
}
