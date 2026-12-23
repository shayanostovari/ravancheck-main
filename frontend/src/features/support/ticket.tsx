import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useAppScope } from "@/features/shell/scope";
import { Download, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Crumbs, fileSize, ListSkeleton, PageHeading, QueryError } from "@/features/workspace/ui";
import { PersianDateTime } from "@/features/subscriptions/components";
import { FormNotice, UploadProgressBar } from "@/features/settings/shared";
import type { SupportAttachment, SupportTicketDetail } from "@/types/support";
import { safeAttachmentUrl } from "./adapter";
import { AttachmentPicker } from "./attachments";
import { SupportStatus } from "./components";

export function TicketPage() {
  const { Gate } = useAppScope();
  // The ticket id comes from whichever role shell hosts this screen.
  const { id } = useParams({ strict: false });
  return (
    <Gate label="تیکت پشتیبانی" requires="support">
      {id ? <Ticket id={id} /> : null}
    </Gate>
  );
}
function Ticket({ id }: { id: string }) {
  const { paths, support } = useAppScope();
  const query = useQuery(support.queries.ticket(id));
  const config = useQuery(support.queries.configuration());
  return (
    <>
      <Crumbs items={[{ label: "پشتیبانی", to: paths.support }, { label: query.data?.reference ?? "تیکت" }]} />
      {query.isPending ? (
        <ListSkeleton rows={5} />
      ) : query.isError ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <TicketView ticket={query.data} attachments={config.data?.attachments ?? null} />
      )}
    </>
  );
}
export function TicketView({
  ticket,
  attachments,
}: {
  ticket: SupportTicketDetail;
  attachments: { accept: string | null; restrictions: string[]; maxSizeBytes: number | null; maxFiles: number | null } | null;
}) {
  return (
    <>
      <PageHeading
        eyebrow={ticket.categoryTitle}
        title={ticket.subject}
        description={<bdi dir="ltr">{ticket.reference}</bdi>}
        actions={<SupportStatus ticket={ticket} />}
      />
      <dl className="ws-card sup-meta">
        <div><dt>تاریخ ثبت</dt><dd><PersianDateTime value={ticket.createdAt} /></dd></div>
        <div><dt>آخرین به‌روزرسانی</dt><dd><PersianDateTime value={ticket.updatedAt} /></dd></div>
        <div><dt>دسته‌بندی</dt><dd>{ticket.categoryTitle}</dd></div>
        {ticket.participants.length > 0 && (
          <div><dt>شرکت‌کنندگان</dt><dd>{ticket.participants.map((p) => p.name).join("، ")}</dd></div>
        )}
      </dl>
      <ol className="sup-timeline" aria-label="گفتگوی تیکت">
        {ticket.messages.map((m) => (
          <li key={m.id} className={`ws-card sup-message ${m.author.role === "support" ? "sup-message-support" : ""}`}>
            <header>
              <strong>{m.author.role === "support" ? "پاسخ پشتیبانی" : "پیام شما"}</strong>
              <span>
                {m.author.name}
                {m.author.roleLabel ? ` · ${m.author.roleLabel}` : ""}
              </span>
              <small><PersianDateTime value={m.sentAt} /></small>
            </header>
            {/* Plain text only: user content is never interpreted as HTML. */}
            <p className="whitespace-pre-line break-words">{m.body}</p>
            {m.attachments.length > 0 && (
              <ul className="sup-files">
                {m.attachments.map((a) => <AttachmentItem key={a.id} attachment={a} />)}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <ReplyComposer ticket={ticket} attachments={attachments} />
    </>
  );
}
function AttachmentItem({ attachment }: { attachment: SupportAttachment }) {
  const url = safeAttachmentUrl(attachment.url);
  return (
    <li>
      <Paperclip className="size-3.5 shrink-0" />
      <bdi className="min-w-0 truncate">{attachment.name}</bdi>
      <small>{fileSize(attachment.sizeBytes)}</small>
      {url ? (
        <a href={url} rel="noopener noreferrer" className="text-primary" aria-label={`دریافت ${attachment.name}`}>
          <Download className="size-4" />
        </a>
      ) : (
        <small className="text-muted-foreground">پیوند دریافت در دسترس نیست</small>
      )}
    </li>
  );
}
function ReplyComposer({ ticket, attachments }: Parameters<typeof TicketView>[0]) {
  const queryClient = useQueryClient();
  const { support } = useAppScope();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => (await support.api()).reply(ticket.id, { body: body.trim(), attachments: files }, setProgress),
    onSuccess: (data) => {
      setBody("");
      setFiles([]);
      setProgress(null);
      setSent(true);
      queryClient.setQueryData(support.queries.ticket(ticket.id).queryKey, data);
      void queryClient.invalidateQueries({ queryKey: [...support.queries.root, "tickets"] });
    },
    onError: () => setProgress(null),
  });
  if (!ticket.capabilities.canReply)
    return <FormNotice tone="info">{ticket.capabilities.replyRestrictionReason ?? "امکان ارسال پاسخ برای این تیکت فعال نیست."}</FormNotice>;
  function submit(event: FormEvent) {
    event.preventDefault();
    setSent(false);
    if (!body.trim()) return setError("متن پاسخ را وارد کنید.");
    setError(null);
    if (!mutation.isPending) mutation.mutate();
  }
  return (
    <form className="ws-card set-card" onSubmit={submit} noValidate aria-label="ارسال پاسخ">
      <div className="ws-field">
        <label htmlFor="reply-body">پاسخ شما</label>
        <Textarea id="reply-body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "reply-error" : undefined} />
        {error && <span id="reply-error" className="ws-field-error">{error}</span>}
      </div>
      {ticket.capabilities.canAttach && attachments && (
        <AttachmentPicker files={files} onChange={setFiles} config={attachments} disabled={mutation.isPending} />
      )}
      <UploadProgressBar value={progress} />
      {mutation.isError && <FormNotice tone="error">{mutation.error instanceof Error ? mutation.error.message : "ارسال پاسخ ممکن نشد."}</FormNotice>}
      {sent && <FormNotice tone="success">پاسخ شما ارسال شد.</FormNotice>}
      <div className="set-actions">
        <span>&nbsp;</span>
        <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "در حال ارسال…" : "ارسال پاسخ"}</Button>
      </div>
    </form>
  );
}
