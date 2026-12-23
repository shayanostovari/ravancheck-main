import { ChevronDown, LifeBuoy } from "lucide-react";
import { ContentLink } from "@/features/content/links";
import type { SupportConfiguration, SupportTicket, SupportTicketStatus } from "@/types/support";

// Presentation labels for backend status keys; Django may override with `statusLabel`.
export const SUPPORT_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: "باز",
  awaitingSupport: "در انتظار پاسخ پشتیبانی",
  awaitingUser: "در انتظار پاسخ شما",
  closed: "بسته‌شده",
};
export function SupportStatus({ ticket }: { ticket: Pick<SupportTicket, "status" | "statusLabel"> }) {
  return (
    <span className={`sup-status sup-status-${ticket.status}`}>
      <span className="dash-dot" aria-hidden="true" />
      {ticket.statusLabel ?? SUPPORT_STATUS_LABELS[ticket.status]}
    </span>
  );
}
/** Optional Django-managed help content; each block hides when its data is missing. */
export function SupportHelp({ content }: { content: SupportConfiguration["content"] }) {
  const has =
    content.instructions.length ||
    content.faqs.length ||
    content.contactMethods.length ||
    content.resources.length ||
    content.workingHours;
  if (!has) return null;
  return (
    <aside className="ws-card sup-help" aria-label="راهنمای پشتیبانی">
      <h2>
        <LifeBuoy className="size-4 text-primary" />
        راهنمای پشتیبانی
      </h2>
      {content.instructions.length > 0 && (
        <ul className="set-requirements">
          {content.instructions.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      )}
      {content.workingHours && <p className="text-xs leading-6">{content.workingHours}</p>}
      {content.faqs.length > 0 && (
        <div className="grid gap-2">
          {content.faqs.map((f) => (
            <details key={f.id} className="sup-faq">
              <summary>
                {f.question}
                <ChevronDown className="size-3.5" />
              </summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </div>
      )}
      {[...content.contactMethods, ...content.resources].length > 0 && (
        <ul className="sup-links">
          {[...content.contactMethods, ...content.resources].map((l) => (
            <li key={l.id}>
              <ContentLink destination={l.destination}>{l.label}</ContentLink>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
export function SupportAnnouncements({ content }: { content: SupportConfiguration["content"] }) {
  return (
    <>
      {content.announcements.map((a) => (
        <div key={a.id} className="ws-card text-sm leading-7 p-4" role="note">
          {a.title && <strong className="ml-2">{a.title}</strong>}
          {a.text}
        </div>
      ))}
    </>
  );
}
