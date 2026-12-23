import { useEffect, useRef, useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { openAssessment, submitAssessment } from "@/services/runner-api";
import {
  RunnerApiError,
  type AssessmentRunnerContext,
  type AssignedAssessmentVersion,
  type BlockedAccessState,
  type RunnerAnswers,
  type RunnerContent,
  type RunnerSubmission,
  type SubmissionResult,
} from "@/types/runner";
import { AssessmentRunnerLayout, fa } from "./layout";
import { QuestionImage, QuestionRenderer, type MediaStatus } from "./questions";
import {
  AssessmentCompletionScreen,
  AssessmentIntroductionScreen,
  AssessmentUnavailableScreen,
  BlockedAccessScreen,
  RunnerLoadingSkeleton,
  UnknownOutcomeScreen,
} from "./screens";
import {
  EMPTY_ANSWERS,
  answerIssue,
  answeredCount,
  buildSubmission,
  firstIssueIndex,
  progressPercent,
  requiredImageUrls,
  selected,
  toggleOption,
  type AnswerIssue,
} from "./state";

export interface RunnerServices {
  open: (token: string) => Promise<AssessmentRunnerContext>;
  submit: (token: string, submission: RunnerSubmission) => Promise<SubmissionResult>;
}
const defaultServices: RunnerServices = { open: openAssessment, submit: submitAssessment };
export type LeaveGuard = ComponentType<{ when: boolean }>;

export function AssessmentProgressBar({ index, total }: { index: number; total: number }) {
  const label = `سؤال ${fa(index + 1)} از ${fa(total)}`;
  return (
    <div className="rn-progress">
      <p>{label}</p>
      <div
        className="rn-progress-track"
        role="progressbar"
        aria-label="پیشرفت آزمون"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={index + 1}
        aria-valuetext={label}
      >
        <span style={{ width: `${progressPercent(index, total)}%` }} />
      </div>
    </div>
  );
}

const ISSUE_TEXT: Record<AnswerIssue, (min: number | null, max: number | null) => string> = {
  required: () => "برای ادامه، به این سؤال پاسخ دهید.",
  min: (min) => `برای ادامه، دست‌کم ${fa(min ?? 1)} گزینه را انتخاب کنید.`,
  max: (_, max) => `حداکثر ${fa(max ?? 1)} گزینه قابل انتخاب است.`,
};

type SubmitNotice =
  | { kind: "validation"; message: string | null }
  | { kind: "temporary" | "network" | "notRecorded" };
const NOTICE_TEXT: Record<Exclude<SubmitNotice["kind"], "validation">, string> = {
  temporary: "ثبت پاسخ‌ها به دلیل اختلال موقت سرویس انجام نشد. پاسخ‌های شما در این صفحه باقی مانده است؛ کمی بعد دوباره تلاش کنید.",
  network: "ارتباط برقرار نشد و پاسخ‌ها ارسال نشدند. اتصال اینترنت را بررسی کنید و دوباره ثبت نهایی را انجام دهید. پاسخ‌های شما در این صفحه باقی مانده است.",
  notRecorded: "پاسخ‌های شما هنوز ثبت نشده‌اند. می‌توانید دوباره ثبت نهایی را انجام دهید.",
};
const VALIDATION_TEXT = "سرویس روانچک پاسخ‌ها را کامل ندانست. لطفاً پاسخ سؤال‌ها را بازبینی و دوباره ثبت کنید.";

type Phase = "intro" | "questions" | "submitting" | "unknown";
type Final = { kind: "done"; content: RunnerContent } | { kind: "blocked"; state: BlockedAccessState };

/** One active, in-memory attempt at a valid assessment. Unmounting it discards every answer. */
function RunnerSession({
  token,
  assessment,
  content,
  services,
  Guard,
}: {
  token: string;
  assessment: AssignedAssessmentVersion;
  content: RunnerContent;
  services: RunnerServices;
  Guard: LeaveGuard | undefined;
}) {
  const { questions } = assessment;
  const total = questions.length;
  const [phase, setPhase] = useState<Phase>("intro");
  const [final, setFinal] = useState<Final | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<RunnerAnswers>(EMPTY_ANSWERS);
  const [issue, setIssue] = useState<AnswerIssue | null>(null);
  const [notice, setNotice] = useState<SubmitNotice | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [media, setMedia] = useState<MediaStatus>({});
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const sending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const question = questions[index];
  const submitting = phase === "submitting";
  useEffect(() => {
    if (phase === "questions") heading.current?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  }, [index, phase]);

  if (final?.kind === "done") return <AssessmentCompletionScreen content={final.content} />;
  if (final?.kind === "blocked") return <BlockedAccessScreen state={final.state} content={content} />;

  const finish = (next: Final) => {
    // Definitive terminal state: temporary answers are dropped from memory.
    setAnswers(EMPTY_ANSWERS);
    setConfirmOpen(false);
    setFinal(next);
  };

  async function submit() {
    if (sending.current) return;
    sending.current = true;
    setPhase("submitting");
    setNotice(null);
    try {
      const result = await services.submit(token, buildSubmission(assessment, answers));
      if (result.outcome === "accepted")
        return finish({ kind: "done", content: result.content ?? content });
      if (result.outcome === "validation_error" || result.outcome === "temporary_failure") {
        setNotice(
          result.outcome === "validation_error"
            ? { kind: "validation", message: result.message }
            : { kind: "temporary" },
        );
        setConfirmOpen(false);
        setPhase("questions");
        return;
      }
      finish({ kind: "blocked", state: result.outcome });
    } catch (error) {
      const kind = error instanceof RunnerApiError ? error.kind : "unknown";
      setConfirmOpen(false);
      if (kind === "unknown") {
        setCheckFailed(false);
        setPhase("unknown");
      } else {
        setNotice({ kind: "network" });
        setPhase("questions");
      }
    } finally {
      sending.current = false;
    }
  }
  /** Unknown outcome: ask Django for the authoritative link state instead of re-sending. */
  async function checkStatus() {
    if (checking) return;
    setChecking(true);
    setCheckFailed(false);
    try {
      const current = await services.open(token);
      if (current.state === "valid") {
        setNotice({ kind: "notRecorded" });
        setPhase("questions");
      } else finish({ kind: "blocked", state: current.state });
    } catch {
      setCheckFailed(true);
    } finally {
      setChecking(false);
    }
  }

  const guard = Guard && <Guard when={phase !== "intro" && answeredCount(questions, answers) > 0} />;

  if (phase === "intro")
    return (
      <AssessmentIntroductionScreen
        introduction={assessment.introduction}
        questionCount={total}
        help={content.help}
        onStart={() => setPhase("questions")}
      />
    );
  if (phase === "unknown")
    return (
      <>
        {guard}
        <UnknownOutcomeScreen checking={checking} checkFailed={checkFailed} onCheck={checkStatus} />
      </>
    );
  if (!question) return <AssessmentUnavailableScreen reason="unsupported" content={content} />;

  const required = requiredImageUrls(question);
  const mediaFailed = required.some((url) => media[url] === "failed");
  const mediaReady = required.every((url) => media[url] === "loaded");
  const last = index === total - 1;
  const titleId = `rn-question-${index}`;
  const errorId = issue ? "rn-question-error" : undefined;

  function go(to: number) {
    setIssue(null);
    setIndex(to);
  }
  function next() {
    if (!question || !mediaReady) return;
    const current = answerIssue(question, answers);
    if (current) return setIssue(current);
    if (!last) return go(index + 1);
    // Usability check of the whole set before the confirmation; Django validates again.
    const firstIssue = firstIssueIndex(questions, answers);
    if (firstIssue !== -1) {
      setIndex(firstIssue);
      const target = questions[firstIssue];
      setIssue(target ? answerIssue(target, answers) : null);
      return;
    }
    setConfirmOpen(true);
  }
  const mark = (url: string, state: "loaded" | "failed") =>
    setMedia((m) => (m[url] === state ? m : { ...m, [url]: state }));
  const questionMedia = {
    status: media,
    attempt,
    onLoad: (url: string) => mark(url, "loaded"),
    onError: (url: string) => mark(url, "failed"),
  };
  function retryImages() {
    setMedia((m) => Object.fromEntries(Object.entries(m).filter(([, s]) => s !== "failed")));
    setAttempt((n) => n + 1);
  }

  return (
    <section className="rn-runner" aria-label={assessment.introduction.titleFa}>
      {guard}
      <p className="rn-runner-title">{assessment.introduction.titleFa}</p>
      <AssessmentProgressBar index={index} total={total} />
      {notice && (
        <p className="rn-alert" role="alert">
          {notice.kind === "validation" ? (notice.message ?? VALIDATION_TEXT) : NOTICE_TEXT[notice.kind]}
        </p>
      )}
      <div className="rn-question" key={question.id}>
        <h1 id={titleId} ref={heading} tabIndex={-1} className="rn-question-text" dir="auto">
          {question.text ?? "به تصویر زیر نگاه کنید و پاسخ خود را انتخاب کنید."}
          {!question.required && <small> (اختیاری)</small>}
        </h1>
        {question.instructions && <p className="rn-question-help rn-pre">{question.instructions}</p>}
        {question.image && (
          <div className="rn-question-image">
            <QuestionImage image={question.image} media={questionMedia} />
          </div>
        )}
        {mediaFailed ? (
          <div className="rn-alert rn-alert-media" role="alert">
            <p>
              تصویر این سؤال بارگذاری نشد. تا زمانی که تصویر نمایش داده نشود، امکان پاسخ‌دهی و ادامه
              وجود ندارد.
            </p>
            <Button variant="outline" size="sm" onClick={retryImages}>
              بارگذاری دوباره تصویر
            </Button>
          </div>
        ) : (
          !mediaReady && (
            <p className="rn-guidance" role="status">
              در حال بارگذاری تصویر…
            </p>
          )
        )}
        <QuestionRenderer
          question={question}
          value={selected(answers, question.id)}
          disabled={submitting || !mediaReady}
          labelledBy={titleId}
          describedBy={errorId}
          media={questionMedia}
          onToggle={(optionId) => {
            if (submitting) return;
            setIssue(null);
            setAnswers((current) => toggleOption(question, current, optionId));
          }}
        />
        {issue && (
          <p className="rn-alert" role="alert" id="rn-question-error">
            {ISSUE_TEXT[issue](question.selectionMin, question.selectionMax)}
          </p>
        )}
      </div>
      <nav className="rn-nav" aria-label="جابه‌جایی بین سؤال‌ها">
        <Button
          variant="outline"
          size="lg"
          disabled={index === 0 || submitting}
          onClick={() => go(index - 1)}
        >
          <ArrowRight />
          سؤال قبلی
        </Button>
        <Button size="lg" className="rn-primary" disabled={!mediaReady || submitting} onClick={next}>
          {last ? "پایان و ثبت پاسخ‌ها" : "سؤال بعدی"}
          {!last && <ArrowLeft />}
        </Button>
      </nav>
      <FinalSubmissionDialog
        open={confirmOpen}
        submitting={submitting}
        answered={answeredCount(questions, answers)}
        total={total}
        onCancel={() => !submitting && setConfirmOpen(false)}
        onConfirm={submit}
      />
    </section>
  );
}

export function FinalSubmissionDialog({
  open,
  submitting,
  answered,
  total,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  submitting: boolean;
  answered: number;
  total: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent className="rn-dialog">
        <AlertDialogHeader className="text-right sm:text-right">
          <AlertDialogTitle>آیا از ثبت نهایی پاسخ‌های خود اطمینان دارید؟</AlertDialogTitle>
          <AlertDialogDescription>
            پس از ثبت نهایی موفق، پاسخ‌ها قابل تغییر نیستند و این لینک دیگر قابل استفاده نخواهد بود.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="rn-dialog-count">
          به {fa(answered)} سؤال از {fa(total)} سؤال پاسخ داده‌اید.
        </p>
        {submitting && (
          <p className="rn-dialog-loading" role="status">
            <Loader2 className="animate-spin" aria-hidden="true" />
            در حال ثبت پاسخ‌ها… لطفاً صفحه را نبندید.
          </p>
        )}
        <AlertDialogFooter className="rn-dialog-actions">
          <Button variant="outline" size="lg" disabled={submitting} onClick={onCancel}>
            بازگشت به سؤالات
          </Button>
          <Button size="lg" disabled={submitting} onClick={onConfirm}>
            ثبت نهایی آزمون
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Patient entry point for one assessment link. Nothing is rendered about the assessment until
 * the service returns Django's authoritative state; failures never fall back to fixtures.
 */
export function AssessmentRunnerPage({
  token,
  services = defaultServices,
  leaveGuard,
}: {
  token: string;
  services?: RunnerServices;
  leaveGuard?: LeaveGuard;
}) {
  const access = useQuery({
    queryKey: ["runner", "access", token],
    queryFn: () => services.open(token),
    // One authoritative load per visit: a background refetch must never reset an attempt.
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  });
  const data = access.data;
  const introduction = data && data.state === "valid" ? data.assessment.introduction : null;
  const valid = introduction !== null;
  const brand = introduction ? (introduction.clinic ?? introduction.psychologist) : null;
  const retry = () => void access.refetch();
  return (
    <AssessmentRunnerLayout brand={brand}>
      {access.isPending || (access.isFetching && !valid) ? (
        <RunnerLoadingSkeleton />
      ) : access.isError || !data ? (
        <AssessmentUnavailableScreen reason="error" onRetry={retry} />
      ) : data.state === "valid" ? (
        <RunnerSession
          token={token}
          assessment={data.assessment}
          content={data.content}
          services={services}
          Guard={leaveGuard}
        />
      ) : (
        <BlockedAccessScreen state={data.state} content={data.content} onRetry={retry} />
      )}
    </AssessmentRunnerLayout>
  );
}
