import { useId, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  TriangleAlert,
} from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ContentLink } from "@/features/content/links";
import { ContentImage } from "@/features/content/media";
import { editorialQueries, submitContact } from "@/services/editorial-api";
import {
  EditorialApiError,
  type ContactField,
  type ContactPage,
  type ContactResult,
  type ContactSubmission,
} from "@/types/editorial";
import { EditorialPreviewPanel, QueryState } from "./ui";
import { toLatinDigits } from "@/lib/digits";
import { useSeo } from "./seo";

export const CONTACT_SUCCESS =
  "پیام شما با موفقیت ثبت شد. از اینکه با روانچک در ارتباط هستید سپاسگزاریم.";
const latinDigits = toLatinDigits;

/** Usability checks only; Django remains the authority on what is valid. */
export function validateContact(fields: ContactField[], values: Record<string, string>) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = (values[field.id] ?? "").trim();
    if (!value) {
      if (field.required) errors[field.id] = "تکمیل این بخش لازم است.";
      continue;
    }
    if (field.maxLength && value.length > field.maxLength)
      errors[field.id] = `حداکثر ${field.maxLength.toLocaleString("fa-IR")} نویسه مجاز است.`;
    else if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      errors[field.id] = "نشانی ایمیل را به‌درستی وارد کنید.";
    else if (field.type === "phone" && !/^\+?\d[\d\s-]{6,17}$/.test(latinDigits(value)))
      errors[field.id] = "شماره تماس را به‌درستی وارد کنید.";
    else if (field.type === "select" && !field.options.some((o) => o.value === value))
      errors[field.id] = "یکی از گزینه‌ها را انتخاب کنید.";
  }
  return errors;
}

type FormState =
  | { phase: "idle" | "submitting" | "success" }
  | { phase: "failed"; kind: "validation" | "network" | "server"; message: string };

export function ContactForm({
  form,
  submit = submitContact,
}: {
  form: NonNullable<ContactPage["form"]>;
  submit?: (request: ContactSubmission) => Promise<ContactResult>;
}) {
  const uid = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<FormState>({ phase: "idle" });
  const [successMessage, setSuccessMessage] = useState(CONTACT_SUCCESS);
  const formRef = useRef<HTMLFormElement>(null);
  const busy = state.phase === "submitting";

  const focusFirst = (found: Record<string, string>) => {
    const first = form.fields.find((f) => found[f.id]);
    if (first)
      formRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(first.id)}"]`)?.focus();
  };
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validateContact(form.fields, values);
    setErrors(found);
    if (Object.keys(found).length) {
      setState({
        phase: "failed",
        kind: "validation",
        message: "لطفاً موارد مشخص‌شده را بررسی کنید.",
      });
      focusFirst(found);
      return;
    }
    setState({ phase: "submitting" });
    try {
      const trimmed = Object.fromEntries(
        form.fields.map((f) => [f.id, (values[f.id] ?? "").trim()]).filter(([, v]) => v),
      );
      const result = await submit({ values: trimmed });
      // Success is shown only for Django's confirmed acceptance.
      if (result.status === "accepted") {
        setSuccessMessage(result.message ?? CONTACT_SUCCESS);
        setValues({});
        setState({ phase: "success" });
        return;
      }
      setErrors(result.fieldErrors);
      setState({
        phase: "failed",
        kind: "validation",
        message:
          result.message ?? "اطلاعات واردشده پذیرفته نشد. لطفاً موارد مشخص‌شده را بررسی کنید.",
      });
      focusFirst(result.fieldErrors);
    } catch (error) {
      const network =
        error instanceof EditorialApiError ? error.kind === "network" : error instanceof TypeError;
      setState(
        network
          ? {
              phase: "failed",
              kind: "network",
              message:
                "ارتباط با سرویس برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید. پیام شما هنوز ثبت نشده است.",
            }
          : {
              phase: "failed",
              kind: "server",
              message:
                error instanceof EditorialApiError && error.kind === "unavailable"
                  ? error.message
                  : "ثبت پیام در حال حاضر ممکن نیست. لطفاً کمی بعد دوباره تلاش کنید. پیام شما هنوز ثبت نشده است.",
            },
      );
    }
  }

  if (state.phase === "success")
    return (
      <div className="ed-form-success" role="status">
        <CheckCircle2 aria-hidden />
        <p>{successMessage}</p>
        <Button variant="soft" size="comfortable" onClick={() => setState({ phase: "idle" })}>
          ارسال پیام دیگر
        </Button>
      </div>
    );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => void onSubmit(e)}
      className="ed-form"
      aria-busy={busy}
    >
      {state.phase === "failed" && (
        <div className="ed-form-alert" role="alert">
          <TriangleAlert aria-hidden />
          <span>{state.message}</span>
        </div>
      )}
      {form.fields.map((field) => {
        const id = `${uid}-${field.id}`;
        const error = errors[field.id];
        const describedBy =
          [field.helpText ? `${id}-help` : "", error ? `${id}-error` : ""]
            .filter(Boolean)
            .join(" ") || undefined;
        const common = {
          id,
          name: field.id,
          value: values[field.id] ?? "",
          disabled: busy,
          required: field.required,
          "aria-required": field.required,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
          onChange: (e: { target: { value: string } }) => {
            setValues((v) => ({ ...v, [field.id]: e.target.value }));
            if (error) setErrors(({ [field.id]: _removed, ...rest }) => rest);
          },
        };
        return (
          <div
            key={field.id}
            className={`ed-field ${field.type === "textarea" ? "ed-field-wide" : ""}`}
          >
            <label htmlFor={id} className="field-label">
              {field.label}
              {field.required ? (
                <span className="ed-required"> (الزامی)</span>
              ) : (
                <span className="ed-optional"> (اختیاری)</span>
              )}
            </label>
            {field.type === "textarea" ? (
              <Textarea
                {...common}
                rows={5}
                placeholder={field.placeholder ?? undefined}
                maxLength={field.maxLength ?? undefined}
              />
            ) : field.type === "select" ? (
              <select {...common} className="ed-select">
                <option value="">{field.placeholder ?? "انتخاب کنید"}</option>
                {field.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                {...common}
                className="h-11 bg-card"
                type={field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
                inputMode={field.type === "phone" ? "tel" : undefined}
                dir={field.type === "text" ? undefined : "ltr"}
                autoComplete={
                  field.type === "email" ? "email" : field.type === "phone" ? "tel" : undefined
                }
                placeholder={field.placeholder ?? undefined}
                maxLength={field.maxLength ?? undefined}
              />
            )}
            {field.helpText && (
              <p id={`${id}-help`} className="ed-help">
                {field.helpText}
              </p>
            )}
            {error && (
              <p id={`${id}-error`} className="ed-error">
                {error}
              </p>
            )}
          </div>
        );
      })}
      <div className="ed-field-wide">
        <Button type="submit" variant="brand" size="comfortable" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {busy ? "در حال ارسال…" : (form.submitLabel ?? "ارسال پیام")}
        </Button>
      </div>
    </form>
  );
}

function Details({ page }: { page: ContactPage }) {
  const empty =
    !page.phones.length &&
    !page.emails.length &&
    !page.address &&
    !page.workingHours.length &&
    !page.social.length &&
    !page.map;
  return (
    <aside className="ed-contact-details" aria-label="اطلاعات تماس">
      {page.image && (
        <div className="ed-contact-image">
          <ContentImage media={page.image} fallback={null} />
        </div>
      )}
      {page.instructions && <p className="ed-contact-note">{page.instructions}</p>}
      {empty && !page.instructions && (
        <p className="ed-contact-note">اطلاعات تماس هنوز ثبت نشده است.</p>
      )}
      <dl>
        {page.phones.map((item) => (
          <div key={item.id}>
            <dt>
              <Phone aria-hidden />
              {item.label ?? "تلفن"}
            </dt>
            <dd dir="ltr">{item.value}</dd>
          </div>
        ))}
        {page.emails.map((item) => (
          <div key={item.id}>
            <dt>
              <Mail aria-hidden />
              {item.label ?? "ایمیل"}
            </dt>
            <dd dir="ltr">{item.value}</dd>
          </div>
        ))}
        {page.address && (
          <div>
            <dt>
              <MapPin aria-hidden />
              نشانی
            </dt>
            <dd>
              {page.address}
              {page.map && (
                <ContentLink
                  destination={{ type: "external", url: page.map.url }}
                  className="ed-inline-link"
                >
                  {page.map.label}
                </ContentLink>
              )}
            </dd>
          </div>
        )}
        {page.workingHours.length > 0 && (
          <div>
            <dt>
              <Clock3 aria-hidden />
              ساعات پاسخ‌گویی
            </dt>
            <dd>
              <ul>
                {page.workingHours.map((item) => (
                  <li key={item.id}>
                    {item.label && <span>{item.label}</span>}
                    <span>{item.value}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
      {!page.address && page.map && (
        <ContentLink
          destination={{ type: "external", url: page.map.url }}
          className="ed-inline-link"
        >
          {page.map.label}
        </ContentLink>
      )}
      {page.social.length > 0 && (
        <nav aria-label="شبکه‌های اجتماعی" className="ed-social">
          {page.social.map((item) => (
            <ContentLink key={item.id} destination={item.destination}>
              {item.label}
            </ContentLink>
          ))}
        </nav>
      )}
    </aside>
  );
}

export function ContactContent({ page }: { page: ContactPage }) {
  return (
    <>
      <div className="page-width interior-heading">
        {page.intro.eyebrow && <div className="eyebrow mb-3">{page.intro.eyebrow}</div>}
        <h1 className="section-heading break-words">{page.intro.title}</h1>
        {page.intro.description && (
          <p className="section-description max-w-xl">{page.intro.description}</p>
        )}
      </div>
      <div className="page-width ed-contact pb-20">
        <Details page={page} />
        <section className="ed-form-card" aria-labelledby="contact-form-title">
          <h2 id="contact-form-title">{page.form?.title ?? "ارسال پیام"}</h2>
          {page.form ? (
            <>
              {page.form.description && (
                <p className="section-description mb-6">{page.form.description}</p>
              )}
              <ContactForm form={page.form} />
            </>
          ) : (
            <p className="ed-form-unavailable" role="status">
              فرم تماس در حال حاضر در دسترس نیست. می‌توانید از راه‌های ارتباطی همین صفحه استفاده
              کنید.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

export function ContactPageView() {
  const query = useQuery(editorialQueries.contact());
  useSeo(query.data?.seo);
  return (
    <PublicLayout>
      <QueryState query={query}>{(page) => <ContactContent page={page} />}</QueryState>
      <EditorialPreviewPanel area="contact" />
    </PublicLayout>
  );
}
