import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Crumbs, ListSkeleton, PageHeading, QueryError } from "@/features/workspace/ui";
import { useAppScope } from "@/features/shell/scope";
import { FormNotice, UnsavedChangesGuard, UploadProgressBar } from "@/features/settings/shared";
import { SupportApiError, type SupportConfiguration, type SupportTicket } from "@/types/support";
import { selectableCategories } from "./adapter";
import { AttachmentPicker } from "./attachments";
import { SupportHelp } from "./components";

export function validateTicket(values: { subject: string; categoryId: string; body: string }, config: SupportConfiguration) {
  const errors: Record<string, string> = {};
  if (!values.subject.trim()) errors["subject"] = "موضوع تیکت را وارد کنید.";
  if (!selectableCategories(config).some((c) => c.id === values.categoryId)) errors["categoryId"] = "یک دسته‌بندی انتخاب کنید.";
  if (!values.body.trim()) errors["body"] = "شرح درخواست را وارد کنید.";
  return errors;
}

export function NewTicketPage() {
  const { Gate } = useAppScope();
  return (
    <Gate label="ثبت تیکت" requires="support">
      <NewTicket />
    </Gate>
  );
}
function NewTicket() {
  const { paths, support } = useAppScope();
  const config = useQuery(support.queries.configuration());
  return (
    <>
      <Crumbs items={[{ label: "پشتیبانی", to: paths.support }, { label: "ثبت تیکت جدید" }]} />
      <PageHeading eyebrow="پشتیبانی" title="ثبت تیکت جدید" />
      {config.isPending ? (
        <ListSkeleton rows={4} />
      ) : config.isError ? (
        <QueryError error={config.error} onRetry={() => config.refetch()} />
      ) : (
        <TicketForm config={config.data} />
      )}
    </>
  );
}
function TicketForm({ config }: { config: SupportConfiguration }) {
  const queryClient = useQueryClient();
  const { paths, support } = useAppScope();
  const [values, setValues] = useState({ subject: "", categoryId: "", priorityId: "", body: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [created, setCreated] = useState<SupportTicket | null>(null);
  const categories = selectableCategories(config);
  const category = categories.find((c) => c.id === values.categoryId);
  const dirty = !created && (Object.values(values).some(Boolean) || files.length > 0);
  const mutation = useMutation({
    mutationFn: async () =>
      (await support.api()).createTicket(
        {
          subject: values.subject.trim(),
          categoryId: values.categoryId,
          priorityId: values.priorityId || null,
          body: values.body.trim(),
          attachments: files,
        },
        setProgress,
      ),
    onSuccess: (ticket) => {
      setCreated(ticket);
      setProgress(null);
      void queryClient.invalidateQueries({ queryKey: support.queries.root });
    },
    onError: (error) => {
      setProgress(null);
      if (error instanceof SupportApiError) setErrors(error.fieldErrors);
    },
  });
  if (!config.capabilities.canCreateTicket)
    return <FormNotice tone="error">{config.capabilities.createRestrictionReason ?? "امکان ثبت تیکت جدید برای حساب شما فعال نیست."}</FormNotice>;
  if (created)
    return (
      <div className="ws-card set-card ws-form-success" role="status">
        <CircleCheck className="size-9 text-primary" />
        <strong>تیکت شما ثبت شد.</strong>
        <p>شماره پیگیری: <bdi dir="ltr">{created.reference}</bdi></p>
        <div className="flex flex-wrap gap-2 justify-center">
          <Button asChild><Link to={paths.supportTicket as "/dashboard/support/$id"} params={{ id: created.id }}>مشاهده تیکت</Link></Button>
          <Button asChild variant="outline"><Link to={paths.support as "/dashboard/support"}>بازگشت به پشتیبانی</Link></Button>
        </div>
      </div>
    );
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = validateTicket(values, config);
    setErrors(next);
    if (Object.keys(next).length || mutation.isPending) return;
    mutation.mutate();
  }
  const err = (key: string) => errors[key] && <span id={`ticket-${key}-error`} className="ws-field-error">{errors[key]}</span>;
  const aria = (key: string) => ({ "aria-invalid": errors[key] ? true : undefined, "aria-describedby": errors[key] ? `ticket-${key}-error` : undefined, "aria-required": true });
  return (
    <div className="sup-layout">
      <form className="ws-card set-card" onSubmit={submit} noValidate>
        <UnsavedChangesGuard when={dirty && !mutation.isPending} />
        {config.content.privacyNotice && <FormNotice tone="info">{config.content.privacyNotice}</FormNotice>}
        <div className="ws-form">
          <div className="ws-field">
            <label htmlFor="ticket-subject">موضوع تیکت <span className="text-destructive" aria-hidden="true">*</span></label>
            <Input id="ticket-subject" value={values.subject} maxLength={200} onChange={(e) => setValues({ ...values, subject: e.target.value })} {...aria("subject")} />
            {err("subject")}
          </div>
          <div className={config.priorities.length ? "ws-form-row" : ""}>
            <div className="ws-field">
              <label htmlFor="ticket-categoryId">دسته‌بندی <span className="text-destructive" aria-hidden="true">*</span></label>
              <select id="ticket-categoryId" className="ws-select h-10" value={values.categoryId} onChange={(e) => setValues({ ...values, categoryId: e.target.value })} {...aria("categoryId")}>
                <option value="">انتخاب دسته‌بندی</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              {category?.description && <span className="text-[11px] text-muted-foreground leading-5">{category.description}</span>}
              {!categories.length && <span className="text-[11px] text-muted-foreground">در حال حاضر دسته‌بندی فعالی برای ثبت تیکت وجود ندارد.</span>}
              {err("categoryId")}
            </div>
            {config.priorities.length > 0 && (
              <div className="ws-field">
                <label htmlFor="ticket-priority">اولویت <span className="text-muted-foreground">(اختیاری)</span></label>
                <select id="ticket-priority" className="ws-select h-10" value={values.priorityId} onChange={(e) => setValues({ ...values, priorityId: e.target.value })}>
                  <option value="">بدون انتخاب</option>
                  {config.priorities.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="ws-field">
            <label htmlFor="ticket-body">شرح درخواست <span className="text-destructive" aria-hidden="true">*</span></label>
            <Textarea id="ticket-body" rows={7} value={values.body} onChange={(e) => setValues({ ...values, body: e.target.value })} {...aria("body")} />
            {err("body")}
          </div>
          {config.capabilities.canAttach && (
            <div className="ws-field">
              <span className="text-[11px]">پیوست‌ها <span className="text-muted-foreground">(اختیاری)</span></span>
              <AttachmentPicker files={files} onChange={setFiles} config={config.attachments} disabled={mutation.isPending} />
            </div>
          )}
        </div>
        <UploadProgressBar value={progress} />
        {mutation.isError && <FormNotice tone="error">{mutation.error instanceof Error ? mutation.error.message : "ثبت تیکت ممکن نشد."}</FormNotice>}
        <div className="set-actions">
          <Button asChild variant="ghost"><Link to={paths.support as "/dashboard/support"}>انصراف</Link></Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "در حال ارسال…" : "ارسال تیکت"}</Button>
        </div>
      </form>
      <SupportHelp content={config.content} />
    </div>
  );
}
