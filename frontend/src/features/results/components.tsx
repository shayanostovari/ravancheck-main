import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle,
  CircleAlert,
  Download,
  Info,
  Loader2,
  Lock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { number } from "@/features/dashboard/shared";
import { useResultsHost } from "./host";
import { WorkspaceApiError } from "@/types/workspace";
import type { ResultStatus } from "@/types/results";
import { textBlocks, type Score } from "./adapter";

export const STATUS_LABELS: Record<ResultStatus, string> = {
  ready: "تحلیل آماده",
  processing: "در حال پردازش",
  unavailable: "تحلیل در دسترس نیست",
  failed: "خطا در تولید تحلیل",
};
export function AnalysisStatusIndicator({ status }: { status: ResultStatus | "restricted" }) {
  const label = status === "restricted" ? "تحلیل محدود شده" : STATUS_LABELS[status];
  return (
    <span className={`rp-status rp-status-${status}`}>
      {status === "processing" ? (
        <Loader2 className="size-3 animate-spin" />
      ) : (
        <span aria-hidden="true" />
      )}
      {label}
    </span>
  );
}
/** Null always renders as unavailable, never as zero. */
export function ScoreValue({ value }: { value: number | null }) {
  return value === null ? (
    <span className="rp-null" title="مقدار از سامانه دریافت نشده است">
      نامشخص
    </span>
  ) : (
    <span className="rp-num">{number(value)}</span>
  );
}
export function ScientificNotice({
  items,
  title = "ملاحظات علمی",
}: {
  items: string[];
  title?: string;
}) {
  if (!items.length) return null;
  return (
    <aside className="rp-notice" aria-label={title}>
      <Info className="size-4 shrink-0" />
      <div>
        <strong>{title}</strong>
        <ul>
          {items.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
export function ClinicalLimitationCard({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <aside className="rp-notice rp-notice-limit" aria-label="محدودیت‌ها">
      <AlertTriangle className="size-4 shrink-0" />
      <div>
        <strong>محدودیت‌های این گزارش</strong>
        <ul>
          {items.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
export function RiskFlags({ flags }: { flags: string[] | null }) {
  return (
    <aside className="rp-notice rp-notice-risk" aria-label="هشدارهای سامانه">
      <ShieldAlert className="size-4 shrink-0" />
      <div>
        <strong>هشدارهای اعلام‌شده توسط سامانه</strong>
        {flags && flags.length ? (
          <ul>
            {flags.map((f) => (
              <li key={f}>
                <bdi dir="ltr">{f}</bdi>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {flags ? "هشداری اعلام نشده است." : "اطلاعات هشدار دریافت نشده است."} نبود هشدار به
            معنای نبود خطر بالینی نیست.
          </p>
        )}
      </div>
    </aside>
  );
}
export function ScoreTable({ scales, caption }: { scales: Score[]; caption: string }) {
  const show = {
    code: scales.some((s) => s.code),
    kind: new Set(scales.map((s) => s.kindLabel)).size > 1,
    range: scales.some((s) => s.range),
    cls: scales.some((s) => s.classification),
    interp: scales.some((s) => s.interpretation),
  };
  return (
    <div className="dash-table-wrap">
      <table className="rp-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">نام مقیاس</th>
            {show.code && <th scope="col">کد مقیاس</th>}
            <th scope="col">{show.kind ? "نمره" : (scales[0]?.kindLabel ?? "نمره")}</th>
            {show.kind && <th scope="col">نوع نمره</th>}
            {show.range && <th scope="col">محدوده تعریف‌شده</th>}
            {show.cls && <th scope="col">طبقه‌بندی</th>}
            {show.interp && <th scope="col">توضیح سامانه</th>}
          </tr>
        </thead>
        <tbody>
          {scales.map((s, i) => (
            <tr key={`${s.code ?? s.name}-${i}`}>
              <th scope="row">{s.name}</th>
              {show.code && (
                <td>
                  <bdi dir="ltr" className="rp-code">
                    {s.code ?? "—"}
                  </bdi>
                </td>
              )}
              <td>
                <ScoreValue value={s.value} />
              </td>
              {show.kind && <td>{s.kindLabel}</td>}
              {show.range && <td>{s.range ?? "—"}</td>}
              {show.cls && <td>{s.classification ?? "—"}</td>}
              {show.interp && <td>{s.interpretation ?? "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Neutral bars for one group sharing a score kind; no colours imply severity, no cutoffs drawn. */
export function ProfileChart({ scales, title }: { scales: Score[]; title: string }) {
  const data = scales
    .filter((s) => s.value !== null)
    .map((s) => ({ name: s.code ? `${s.code} · ${s.name}` : s.name, value: s.value }));
  if (data.length < 2) return null;
  const missing = scales.length - data.length;
  return (
    <figure className="rp-chart" aria-label={`نمودار ${title}`}>
      <div style={{ height: Math.max(180, data.length * 38) }} dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis
              type="number"
              reversed
              allowDecimals={false}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              tickFormatter={(v: number) => number(v)}
            />
            <YAxis
              type="category"
              dataKey="name"
              orientation="right"
              width={150}
              tick={{ fontSize: 10, fill: "var(--foreground)" }}
            />
            <Tooltip
              formatter={(v: number) => [number(v), "مقدار"]}
              contentStyle={{ fontFamily: "inherit", fontSize: 11, direction: "rtl" }}
            />
            <Bar
              dataKey="value"
              fill="var(--primary)"
              radius={[3, 0, 0, 3]}
              barSize={14}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption>
        نمایش ستونی مقادیر همین گروه؛ طول ستون‌ها نشانه شدت یا وضعیت بالینی نیست. جدول بالا نسخه
        متنی همین نمودار است.
        {missing > 0 && ` ${number(missing)} مقیاس بدون مقدار در نمودار نیامده است.`}
      </figcaption>
    </figure>
  );
}
export function RichText({ text }: { text: string }) {
  return (
    <>
      {textBlocks(text).map((b, i) =>
        b.type === "p" ? (
          <p key={i}>{b.text}</p>
        ) : b.type === "ul" ? (
          <ul key={i}>
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ) : (
          <ol key={i}>
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ol>
        ),
      )}
    </>
  );
}
export function SourceBadge({ source }: { source: "ai" | "deterministic" | "unknown" }) {
  if (source === "unknown") return null;
  return (
    <span className="rp-source">
      {source === "ai" ? <Sparkles className="size-3" /> : <Info className="size-3" />}
      {source === "ai" ? "تحلیل تولیدشده با هوش مصنوعی" : "متن قاعده‌محور سامانه"}
    </span>
  );
}
type PdfState = "idle" | "preparing" | "failed" | "denied" | "unavailable";
export function PdfDownloadAction({
  id,
  allowed,
  reason,
  compact = false,
}: {
  id: string;
  allowed: boolean;
  reason?: string | undefined;
  compact?: boolean;
}) {
  const host = useResultsHost();
  const [state, setState] = useState<PdfState>("idle");
  const [message, setMessage] = useState("");
  async function download() {
    setState("preparing");
    try {
      const { blob, filename } = await (await host.api()).downloadPdf(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setState("idle");
    } catch (e) {
      const kind = e instanceof WorkspaceApiError ? e.kind : "unavailable";
      setState(kind === "denied" ? "denied" : kind === "unavailable" ? "unavailable" : "failed");
      setMessage(
        e instanceof WorkspaceApiError
          ? e.message
          : "دریافت فایل ممکن نشد. لطفاً دوباره تلاش کنید.",
      );
    }
  }
  return (
    <div className="rp-pdf">
      <Button
        variant={compact ? "ghost" : "default"}
        size={compact ? "sm" : "default"}
        onClick={download}
        disabled={!allowed || state === "preparing"}
        title={!allowed ? reason : undefined}
      >
        {state === "preparing" ? <Loader2 className="animate-spin" /> : <Download />}
        {state === "preparing" ? "در حال آماده‌سازی…" : "دانلود تحلیل PDF"}
      </Button>
      {!allowed && reason && <small>{reason}</small>}
      {state !== "idle" && state !== "preparing" && (
        <small role="alert" className="rp-pdf-error">
          {message}
        </small>
      )}
    </div>
  );
}
export function ReportPermissionState({
  title,
  message,
  renew,
  patientId,
}: {
  title: string;
  message: string;
  renew?: boolean | undefined;
  patientId?: string | undefined;
}) {
  const { links } = useResultsHost();
  return (
    <div className="dash-exception rp-permission">
      <Lock className="size-9 text-primary" />
      <h1>{title}</h1>
      <p>{message}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {renew && links.renew && (
          <Button asChild>
            <Link to={links.renew as "/dashboard/subscription/plans"} search={{ plan: "" }}>
              تمدید اشتراک
            </Link>
          </Button>
        )}
        {patientId && (
          <Button variant="outline" asChild>
            <Link
              to={links.patient as "/dashboard/patients/$id"}
              params={{ id: patientId }}
              search={{ tab: "history" }}
            >
              مشاهده پرونده مراجع
            </Link>
          </Button>
        )}
        <Button variant="ghost" asChild>
          <Link to={links.results as "/dashboard/results"}>بازگشت به نتایج</Link>
        </Button>
      </div>
    </div>
  );
}
export function StateNote({
  icon = "info",
  children,
}: {
  icon?: "info" | "error" | "wait";
  children: ReactNode;
}) {
  return (
    <div className="dash-empty rp-state" role={icon === "error" ? "alert" : "status"}>
      {icon === "wait" ? (
        <Loader2 className="size-6 animate-spin text-primary" />
      ) : icon === "error" ? (
        <CircleAlert className="size-6 text-primary" />
      ) : (
        <Info className="size-6 text-primary" />
      )}
      <p>{children}</p>
    </div>
  );
}
